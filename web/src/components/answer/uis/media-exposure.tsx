// The exposure calculator (media.tsx's `exposure`): aperture, shutter and ISO stepped in full or third stops, the
// exposure value, other settings that give the same exposure, what an ND filter makes of the shutter, and, for stars, the
// longest shutter before they trail. All worked out here (exposure-math.ts) from the settings.
import { useId, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, Sparkles } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { Btn, Card, Chip, fmtNum, Head, isObj, Md, num, Section, Seg, str, useKept, yes, type Data } from '../kit';
import { apertureStep, apertureText, clampStep, durationText, ev100, fNumber, isoStep, isoText, pixelPitch, RANGE, readShutter, rule500, ruleNpf, SENSORS, sensorOf, shutterAtMost, shutterSeconds, shutterStep, shutterText, stopsBrighter, type Part, type Sensor } from './exposure-math';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

interface Settings {
  aperture: number;
  shutter: number;
  iso: number;
}

/** The kind of light an exposure value is right for. */
function lightOf(ev: number): string {
  if (ev >= 14) return tr('Bright sun');
  if (ev >= 12) return tr('Hazy sun or bright cloud');
  if (ev >= 10) return tr('Overcast or open shade');
  if (ev >= 7) return tr('Sunset, or a bright interior');
  if (ev >= 4) return tr('Indoors, or a lit street at night');
  if (ev >= 0) return tr('City lights at night');
  if (ev >= -4) return tr('A moonlit landscape');
  return tr('A starry sky');
}

/** Stops as thirds are said: "1", "⅓", "2⅔". */
function stopsText(x: number): string {
  const thirds = Math.round(Math.abs(x) * 3);
  const whole = Math.floor(thirds / 3);
  const part = ['', '⅓', '⅔'][thirds % 3];
  return `${whole || !part ? whole : ''}${part}`;
}

const ND = [0, 1, 2, 3, 4, 6, 10, 15];
const ndName = (n: number) => `ND${n === 10 ? '1000' : n === 15 ? '32000' : fmtNum(2 ** n, { useGrouping: false })}`;

function Stepper({ label, value, onStep, canDown, canUp, disabled }: { label: string; value: string; onStep: (brighter: number) => void; canDown: boolean; canUp: boolean; disabled: boolean }) {
  const id = useId();
  const onKey = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    if (by > 0 ? canUp : canDown) onStep(by);
  };
  const btn = 'grid h-9 min-w-0 flex-1 place-items-center border-line text-fg transition-colors hover:bg-bg-2 disabled:pointer-events-none disabled:opacity-35';
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-bg-1">
      <div className="px-1.5 pt-2 text-center">
        <div id={id} className="truncate text-[11.5px] font-semibold tracking-wide text-fg-3 uppercase">
          {label}
        </div>
        <div role="spinbutton" tabIndex={disabled ? -1 : 0} aria-labelledby={id} aria-valuetext={value} onKeyDown={onKey} className="my-1 rounded-md py-0.5 text-[17px] leading-tight font-semibold whitespace-nowrap tabular-nums @md:text-[22px]">
          {value}
        </div>
      </div>
      <div className="flex border-t border-line bg-panel">
        <button type="button" className={cx(btn, 'border-r')} disabled={disabled || !canDown} onClick={() => onStep(-1)} aria-label={fill(tr('{0}: darker'), label)} title={tr('Darker')}>
          <ChevronLeft size={16} />
        </button>
        <button type="button" className={btn} disabled={disabled || !canUp} onClick={() => onStep(1)} aria-label={fill(tr('{0}: brighter'), label)} title={tr('Brighter')}>
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

/** Which way each setting's step goes to let in more light: a smaller f-number, a longer shutter, a higher ISO. */
const BRIGHTER: Record<Part, number> = { aperture: -1, shutter: 1, iso: 1 };

export function Exposure({ data, done }: { data: Data; done: boolean }) {
  const start: Settings = {
    aperture: apertureStep(num(str(data.aperture).replace(/^\s*f\s*\/?\s*/i, '')) ?? 8)!,
    shutter: shutterStep(readShutter(data.shutter) ?? 1 / 125)!,
    iso: isoStep(num(data.iso) ?? 100)!,
  };
  const [kept, setKept] = useKept<Settings | null>('settings', null);
  const [stops, setStops] = useKept<number>('stops', 1);
  const [pairs, setPairs] = useKept<'aperture' | 'iso'>('pairs', 'aperture');
  const [ndKept, setNd] = useKept<number | null>('nd', null);
  const [focalKept, setFocal] = useKept<string | null>('focal', null);
  const [sensorKept, setSensor] = useKept<Sensor | null>('sensor', null);
  const [mpKept, setMp] = useKept<string | null>('mp', null);
  const [decKept, setDec] = useKept<string | null>('dec', null);
  const now: Settings = isObj(kept) ? { aperture: clampStep('aperture', num(kept.aperture) ?? start.aperture), shutter: clampStep('shutter', num(kept.shutter) ?? start.shutter), iso: clampStep('iso', num(kept.iso) ?? start.iso) } : start;
  const third = stops === 1;
  const changed = now.aperture !== start.aperture || now.shutter !== start.shutter || now.iso !== start.iso;
  const set = (s: Partial<Settings>) => setKept({ ...now, ...s });

  /** The step after this one, `brighter` +1 or −1: a third of a stop on, or on to the next full stop. */
  const next = (part: Part, brighter: number) => {
    const way = brighter * BRIGHTER[part];
    const v = now[part];
    const to = third ? v + way : way > 0 ? Math.floor(v / 3) * 3 + 3 : Math.ceil(v / 3) * 3 - 3;
    return clampStep(part, to);
  };
  const stepper = (part: Part, label: string, text: string) => (
    <Stepper label={label} value={text} disabled={!done} canDown={next(part, -1) !== now[part]} canUp={next(part, 1) !== now[part]} onStep={(b) => set({ [part]: next(part, b) })} />
  );

  const ev = ev100(now.aperture, now.shutter, now.iso);
  const diff = stopsBrighter([now.aperture, now.shutter, now.iso], [start.aperture, start.shutter, start.iso]);
  const suggestedGiven = data.aperture !== undefined || data.shutter !== undefined || data.iso !== undefined;

  // Other settings with the same exposure: full stops of one of the aperture or ISO, the shutter making up for each.
  const part: 'aperture' | 'iso' = pairs === 'iso' ? 'iso' : 'aperture';
  const same: Settings[] = [];
  for (let d = -12; d <= 12; d += 3) {
    const v = now[part] + d;
    // A step less light from the aperture (a bigger number) or from ISO (a smaller one) is made up by the shutter.
    const shutter = now.shutter + (part === 'aperture' ? d : -d);
    if (v < RANGE[part][0] || v > RANGE[part][1] || shutter < RANGE.shutter[0] || shutter > RANGE.shutter[1]) continue;
    same.push({ ...now, [part]: v, shutter });
  }
  const near = Math.max(0, same.findIndex((x) => x.shutter === now.shutter));
  const from = Math.max(0, Math.min(near - 3, same.length - 6));
  const shownSame = same.slice(from, from + 6);

  const nd = Math.max(0, Math.min(20, num(ndKept) ?? Math.round(num(data.nd) ?? 0)));
  const ndList = ND.includes(nd) ? ND : [...ND, nd].sort((a, b) => a - b);
  const base = shutterSeconds(now.shutter);
  const withNd = now.shutter + nd * 3 <= 15 ? shutterText(now.shutter + nd * 3) : durationText(base * 2 ** nd);
  const ndLong = base * 2 ** nd > 31;

  const stars = data.stars === undefined ? num(data.focal) !== null : yes(data.stars);
  const focalText = focalKept ?? (str(num(data.focal)) || '24');
  const mpText = mpKept ?? (str(num(data.megapixels)) || '24');
  const decText = decKept ?? (str(num(data.declination)) || '0');
  const sensor: Sensor = sensorKept && sensorKept in SENSORS ? sensorKept : sensorOf(data.sensor);
  const focal = num(focalText);
  const mp = num(mpText);
  const dec = num(decText) ?? 0;
  const goodStars = focal !== null && focal > 0 && focal <= 5000;
  const t500 = goodStars ? rule500(focal, sensor) : null;
  const tNpf = goodStars && mp !== null && mp >= 1 && mp <= 500 ? ruleNpf(focal, fNumber(now.aperture), pixelPitch(sensor, mp), dec) : null;
  const trails = (limit: number) => base > limit * 1.05;
  const useStep = tNpf !== null ? shutterAtMost(tNpf) : null;
  const field = 'mt-0.5 h-8 w-full min-w-0 rounded-lg border border-line-2 bg-bg-1 px-2.5 text-[13.5px] text-fg tabular-nums outline-none focus:border-accent disabled:opacity-60';

  return (
    <Card>
      <Head title={data.title} sub={data.scene} />
      <div className="grid grid-cols-3 gap-2">
        {stepper('aperture', tr('Aperture'), apertureText(now.aperture))}
        {stepper('shutter', tr('Shutter'), shutterText(now.shutter))}
        {stepper('iso', 'ISO', isoText(now.iso))}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <Seg
          size="sm"
          options={[
            { value: 1, label: tr('Third stops') },
            { value: 3, label: tr('Full stops') },
          ]}
          value={third ? 1 : 3}
          onChange={setStops}
        />
        <span className="text-[12px] text-fg-3">{tr('‹ darker · brighter ›')}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-bg-1 px-3.5 py-3">
        <div className="shrink-0">
          <div className="text-[24px] leading-none font-semibold tabular-nums">
            <span className="mr-1 text-[13px] font-semibold text-fg-3">EV</span>
            {fmtNum(Math.round(ev * 10) / 10, { maximumFractionDigits: 1 }).replace('-', '−')}
          </div>
          <div className="mt-1 text-[11.5px] text-fg-3">{tr('at ISO 100')}</div>
        </div>
        <div className="min-w-0 grow basis-40">
          <div className="text-[13.5px] font-medium">{lightOf(ev)}</div>
          <div className="text-[12px] text-fg-3">{tr('The light these settings suit')}</div>
        </div>
        {changed && suggestedGiven && (
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={Math.abs(diff) < 0.1 ? 'good' : 'warn'}>
              {Math.abs(diff) < 0.1
                ? tr('Same exposure as suggested')
                : fill(Math.abs(diff) < 1.1 ? (diff > 0 ? tr('{0} stop brighter than suggested') : tr('{0} stop darker than suggested')) : diff > 0 ? tr('{0} stops brighter than suggested') : tr('{0} stops darker than suggested'), stopsText(diff))}
            </Chip>
            <Btn icon={<RotateCcw size={13} />} onClick={() => setKept(null)}>
              {tr('Suggested')}
            </Btn>
          </div>
        )}
      </div>

      <Section
        className="mt-4"
        title={tr('Same exposure')}
        aside={
          <Seg
            size="sm"
            options={[
              { value: 'aperture', label: tr('Aperture') },
              { value: 'iso', label: 'ISO' },
            ]}
            value={part}
            onChange={(v) => setPairs(v as 'aperture' | 'iso')}
          />
        }
      >
        <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5">
          {shownSame.map((x) => {
            const on = x.shutter === now.shutter;
            return (
              <button
                key={x.shutter}
                type="button"
                disabled={!done}
                aria-pressed={on}
                onClick={() => setKept(x)}
                className={cx('min-w-0 rounded-lg border px-1.5 py-1.5 text-center leading-tight tabular-nums transition-colors disabled:cursor-default', on ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-2 hover:bg-bg-1')}
              >
                <span className="block text-[13px] font-semibold">{part === 'aperture' ? apertureText(x.aperture) : `ISO ${isoText(x.iso)}`}</span>
                <span className="block text-[12px] text-fg-3">{shutterText(x.shutter)}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section className="mt-4" title={tr('ND filter')}>
        <div className="flex flex-wrap gap-1.5">
          {ndList.map((n) => (
            <button
              key={n}
              type="button"
              disabled={!done}
              aria-pressed={n === nd}
              title={n ? (n === 1 ? tr('1 stop') : fill(tr('{0} stops'), n)) : undefined}
              onClick={() => setNd(n)}
              className={cx('rounded-full border px-2.5 py-1 text-[12.5px] font-medium tabular-nums transition-colors disabled:cursor-default', n === nd ? 'border-accent bg-accent-soft text-accent' : 'border-line text-fg-2 hover:bg-bg-2')}
            >
              {n ? ndName(n) : tr('None')}
            </button>
          ))}
        </div>
        {nd > 0 && (
          <div className="mt-2 rounded-xl border border-line px-3.5 py-2.5">
            <div className="flex flex-wrap items-baseline gap-x-2 text-[13.5px]">
              <span className="text-fg-3 tabular-nums">{shutterText(now.shutter)}</span>
              <span className="text-fg-3" aria-hidden>
                →
              </span>
              <span className="text-[19px] font-semibold tabular-nums">{withNd}</span>
              <span className="text-[12px] text-fg-3">{nd === 1 ? tr('with 1 stop less light') : fill(tr('with {0} stops less light'), nd)}</span>
            </div>
            {ndLong && <div className="mt-1 text-[12px] text-fg-3">{tr('Longer than 30 s: use bulb mode with a remote or a timer.')}</div>}
          </div>
        )}
      </Section>

      {stars && (
        <Section className="mt-4" title={tr('Sharp stars')}>
          <div className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
            <label className="min-w-0 text-[12px] text-fg-3">
              {tr('Focal length (mm)')}
              <input inputMode="decimal" value={focalText} disabled={!done} onChange={(e) => setFocal(e.target.value)} className={field} />
            </label>
            <label className="min-w-0 text-[12px] text-fg-3">
              {tr('Sensor')}
              <select value={sensor} disabled={!done} onChange={(e) => setSensor(e.target.value as Sensor)} className={cx(field, 'cursor-pointer px-1.5')}>
                {(Object.keys(SENSORS) as Sensor[]).map((k) => (
                  <option key={k} value={k}>
                    {k === 'full-frame' ? tr('Full frame') : SENSORS[k].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-0 text-[12px] text-fg-3">
              {tr('Megapixels')}
              <input inputMode="decimal" value={mpText} disabled={!done} onChange={(e) => setMp(e.target.value)} className={field} />
            </label>
            <label className="min-w-0 text-[12px] text-fg-3">
              {tr('Declination (°)')}
              <input inputMode="text" value={decText} disabled={!done} onChange={(e) => setDec(e.target.value)} className={field} />
            </label>
          </div>
          <div className="mt-2 grid gap-2 @md:grid-cols-2">
            {[
              { name: tr('NPF rule'), t: tNpf, how: tr('Counts aperture and pixel size: stars stay points up close.') },
              { name: tr('500 rule'), t: t500, how: tr('The older rule of thumb, from focal length alone: more lenient.') },
            ].map((r) => (
              <div key={r.name} className="min-w-0 rounded-xl border border-line px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold">{r.name}</span>
                  {r.t !== null && <Chip tone={trails(r.t) ? 'warn' : 'good'}>{trails(r.t) ? fill(tr('{0} trails'), shutterText(now.shutter)) : fill(tr('{0} is fine'), shutterText(now.shutter))}</Chip>}
                </div>
                <div className="mt-0.5 text-[19px] font-semibold tabular-nums">{r.t === null ? '—' : fill(tr('up to {0}'), r.t < 100 ? `${fmtNum(r.t, { maximumFractionDigits: 1 })} s` : durationText(r.t))}</div>
                <div className="text-[12px] text-fg-3">{r.how}</div>
              </div>
            ))}
          </div>
          {done && useStep !== null && useStep !== now.shutter && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Btn icon={<Sparkles size={13} />} onClick={() => set({ shutter: useStep })}>
                {fill(tr('Use {0}'), shutterText(useStep))}
              </Btn>
              {clampStep('iso', now.iso + now.shutter - useStep) === now.iso + now.shutter - useStep && (
                <Btn className="h-auto min-h-8 max-w-full py-1 text-left" onClick={() => set({ shutter: useStep, iso: now.iso + now.shutter - useStep })}>{fill(tr('Use {0} at ISO {1}, same brightness'), shutterText(useStep), isoText(now.iso + now.shutter - useStep))}</Btn>
              )}
            </div>
          )}
        </Section>
      )}
      {str(data.tip) && <Md text={data.tip} className="mt-3.5 border-t border-line pt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
