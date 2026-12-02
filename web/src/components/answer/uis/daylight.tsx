// The answer UI for the Sun's day at a place: every time on it is worked out here from the place and the date
// (science-math.ts; shared/answer-ui/science.ts has what it takes).
import { useMemo, useState } from 'react';
import { Sunrise, Sunset } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Card, Chip, Copy, fmtDate, fmtMinutes, fmtNum, Head, isObj, Md, NameLink, num, str, textOf, useAui, useNow, type Data } from '../kit';
import { fill } from './data-math';
import { addDays, dateIn, dayNumber, knownZone, lightAt, sunDay, sunPosition, type Light, type SunDay } from './science-math';

const DAY = 86_400_000;

/** The sky's colours through the day, as the night sky's card has them (the same in both themes), and golden light. */
const COLOR: Record<Light, string> = { day: '#8fbbe8', golden: 'var(--viz-4)', blue: '#4f7fd6', nautical: '#34508a', astro: '#1d2c5a', night: '#0c1430' };
const NAME: Record<Light, () => string> = { day: () => tr('Daylight'), golden: () => tr('Golden hour'), blue: () => tr('Blue hour'), nautical: () => tr('Nautical twilight'), astro: () => tr('Astronomical twilight'), night: () => tr('Night') };
const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const compass = (deg: number) => POINTS[Math.round(deg / 22.5) % 16];
const bearing = (deg: number) => `${fmtNum(deg, { maximumFractionDigits: 0 })}° ${compass(deg)}`;
/** How high the Sun stands, or how far under the horizon. */
const height = (deg: number, digits = 0) => fill(deg < 0 && Math.round(-deg * 10 ** digits) > 0 ? tr('sun {0}° below the horizon') : tr('sun {0}° high'), fmtNum(Math.abs(deg), { maximumFractionDigits: digits }));

const hours = (() => {
  try {
    return new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', timeZone: 'UTC' });
  } catch {
    return new Intl.DateTimeFormat('en', { hour: 'numeric', timeZone: 'UTC' });
  }
})();

const formats = new Map<string, Intl.DateTimeFormat>();
/** A time of day at the place, as the app's language writes it, to the nearest minute. */
function clockAt(ms: number, zone: string): string {
  let f = formats.get(zone);
  if (!f) {
    const o: Intl.DateTimeFormatOptions = { timeZone: zone, hour: 'numeric', minute: '2-digit' };
    try {
      f = new Intl.DateTimeFormat(LOCALE, o);
    } catch {
      f = new Intl.DateTimeFormat('en', o);
    }
    formats.set(zone, f);
  }
  return f.format(ms + 30_000);
}

/** A time of a date's day at the place, saying so when it falls on the day before or after. */
function when(ms: number | null, day: SunDay, zone: string): string {
  if (ms === null) return '—';
  const on = dateIn(ms + 30_000, zone);
  return `${clockAt(ms, zone)}${on > day.date ? ' (+1)' : on < day.date ? ' (−1)' : ''}`;
}

const lengthText = (ms: number) => fmtMinutes(Math.round(ms / 60_000));

/** How much longer or shorter than the day before: "+1 min 12 s". */
function change(ms: number): string {
  const s = Math.round(Math.abs(ms) / 1000);
  const m = Math.floor(s / 60);
  return `${ms >= 0 ? '+' : '−'}${m ? `${m} min ` : ''}${s % 60} s`;
}

interface Plan {
  time: string;
  label: string;
  at: number;
}

/** The civil day as a band of its light, with now, the plans and a time to read on it. */
function Band({ day, zone, now, plans, at, thin }: { day: SunDay; zone: string; now: number; plans?: Plan[]; at?: number | null; thin?: boolean }) {
  const x = (t: number) => `${((t - day.start) / (day.end - day.start)) * 100}%`;
  const showNow = now >= day.start && now < day.end;
  const low: boolean[] = [];
  (plans ?? []).forEach((p, i) => (low[i] = i > 0 && p.at - (plans as Plan[])[i - 1].at < (day.end - day.start) / 18 && !low[i - 1]));
  return (
    <div className={cx('relative w-full', thin ? 'h-2.5' : 'h-9')}>
      <div className={cx('absolute inset-0 overflow-hidden', thin ? 'rounded-full' : 'rounded-lg')} role="img" aria-label={day.spans.map((s) => `${NAME[s.light]()} ${clockAt(s.from, zone)}`).join(', ')}>
        {day.spans.map((s, i) => (
          <span key={i} title={`${NAME[s.light]()} ${clockAt(s.from, zone)} – ${clockAt(s.to, zone)}`} className="absolute inset-y-0" style={{ left: x(s.from), width: `calc(${x(s.to)} - ${x(s.from)} + 0.5px)`, background: COLOR[s.light] }} />
        ))}
      </div>
      {!thin &&
        plans?.map((p, i) => (
          // A moment close after the one before sits under the band, so neither hides the other.
          <span key={i} title={`${clockAt(p.at, zone)} ${p.label}`} className={cx('absolute grid h-[18px] w-[18px] -translate-x-1/2 place-items-center rounded-full border-2 border-panel bg-accent text-[10px] font-bold text-accent-fg', low[i] ? '-bottom-1.5' : '-top-1.5')} style={{ left: x(p.at) }}>
            {i + 1}
          </span>
        ))}
      {!thin && at !== null && at !== undefined && <span className="pointer-events-none absolute -inset-y-1 w-[3px] -translate-x-1/2 rounded-full border border-panel bg-fg" style={{ left: x(at) }} />}
      {showNow && <span title={tr('Now')} className={cx('pointer-events-none absolute w-0.5 -translate-x-1/2 bg-err', thin ? '-inset-y-0.5' : '-inset-y-1.5')} style={{ left: x(now) }} />}
    </div>
  );
}

/** The day's band large, with a slider over it to read the Sun at any time of the day. */
function Reader({ day, zone, now, lat, lng, plans }: { day: SunDay; zone: string; now: number; lat: number; lng: number; plans: Plan[] }) {
  const [minute, setMinute] = useState<number | null>(null);
  const minutes = Math.round((day.end - day.start) / 60_000);
  const today = now >= day.start && now < day.end;
  const t = minute !== null ? day.start + Math.min(minutes - 1, minute) * 60_000 : today ? now : (day.rise.down ?? day.noon);
  const sun = sunPosition(t, lat, lng);
  const next = today ? nextEvent(day, now) : null;
  return (
    <div>
      <div className="relative pt-1.5">
        <Band day={day} zone={zone} now={now} plans={plans} at={minute !== null ? t : null} />
        <input
          type="range"
          min={0}
          max={minutes - 1}
          step={1}
          value={Math.round((t - day.start) / 60_000)}
          onChange={(e) => setMinute(Number(e.target.value))}
          aria-label={tr('Time of day')}
          aria-valuetext={clockAt(t, zone)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 focus-visible:opacity-40"
        />
      </div>
      <div className="relative mt-1 h-4 text-[11px] text-fg-3 tabular-nums" aria-hidden>
        {[0, 6, 12, 18, 24].map((h) => (
          <span key={h} className={cx('absolute whitespace-nowrap', h === 0 ? '' : h === 24 ? '-translate-x-full' : '-translate-x-1/2')} style={{ left: `${(h / 24) * 100}%` }}>
            {hours.format(Date.UTC(2000, 0, 1, h % 24))}
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]" aria-live="off">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR[lightAt(sun.altitude)] }} />
          <b className="font-semibold tabular-nums">{minute === null && today ? fill(tr('Now, {0}'), clockAt(now, zone)) : fill(tr('At {0}'), clockAt(t, zone))}</b>
          <span>{NAME[lightAt(sun.altitude)]()}</span>
        </span>
        <span className="text-fg-3 tabular-nums">
          {height(sun.altitude)}, {fill(tr('toward {0}'), bearing(sun.azimuth))}
        </span>
        {minute === null && next && <Chip tone="accent">{fill(tr('{0} in {1}'), next.name, lengthText(Math.max(60_000, next.at - now)))}</Chip>}
        {minute !== null && (
          <button type="button" onClick={() => setMinute(null)} className="text-[12px] font-medium text-accent">
            {today ? tr('Back to now') : tr('Reset the time')}
          </button>
        )}
        {minute === null && !today && <span className="text-[12px] text-fg-3">{tr('Drag along the band for another time.')}</span>}
      </div>
    </div>
  );
}

/** What comes next today. */
function nextEvent(day: SunDay, now: number): { name: string; at: number } | null {
  const list = [
    { name: tr('Sunrise'), at: day.rise.up },
    { name: tr('Morning golden hour ends'), at: day.golden.up },
    { name: tr('Golden hour'), at: day.golden.down },
    { name: tr('Sunset'), at: day.rise.down },
    { name: tr('Blue hour'), at: day.blue.down },
    { name: tr('Dark'), at: day.astro.down },
  ].filter((x): x is { name: string; at: number } => x.at !== null && x.at > now);
  return list.sort((a, b) => a.at - b.at)[0] ?? null;
}

interface Row {
  light: Light;
  name: string;
  text: string;
  strong?: boolean;
}

/** A stretch of one light from two crossings, either of which may not happen. */
function stretch(a: number | null, b: number | null, day: SunDay, zone: string): string {
  if (a !== null && b !== null) return `${when(a, day, zone)} – ${when(b, day, zone)}`;
  if (a !== null) return fill(tr('from {0}'), when(a, day, zone));
  if (b !== null) return fill(tr('until {0}'), when(b, day, zone));
  return '—';
}

function rowsOf(day: SunDay, zone: string): { morning: Row[]; evening: Row[] } {
  const t = (x: number | null) => when(x, day, zone);
  return {
    morning: [
      { light: 'astro', name: tr('Astronomical dawn'), text: t(day.astro.up) },
      { light: 'nautical', name: tr('Nautical dawn'), text: t(day.nautical.up) },
      { light: 'blue', name: tr('Civil dawn'), text: t(day.civil.up) },
      { light: 'blue', name: tr('Blue hour'), text: stretch(day.civil.up, day.blue.up, day, zone), strong: true },
      { light: 'golden', name: tr('Golden hour'), text: stretch(day.blue.up, day.golden.up, day, zone), strong: true },
      { light: 'golden', name: tr('Sunrise'), text: t(day.rise.up), strong: true },
    ],
    evening: [
      { light: 'golden', name: tr('Golden hour'), text: stretch(day.golden.down, day.blue.down, day, zone), strong: true },
      { light: 'golden', name: tr('Sunset'), text: t(day.rise.down), strong: true },
      { light: 'blue', name: tr('Blue hour'), text: stretch(day.blue.down, day.civil.down, day, zone), strong: true },
      { light: 'blue', name: tr('Civil dusk'), text: t(day.civil.down) },
      { light: 'nautical', name: tr('Nautical dusk'), text: t(day.nautical.down) },
      { light: 'astro', name: tr('Astronomical dusk'), text: t(day.astro.down) },
    ],
  };
}

function Times({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <div className="min-w-0">
      <h4 className="aui-h4 mb-1">{title}</h4>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2 border-b border-line/60 py-1 text-[13px] last:border-b-0">
          <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: COLOR[r.light] }} />
          <span className={cx('min-w-0 flex-1', r.strong ? 'font-medium' : 'text-fg-2')}>{r.name}</span>
          <span className={cx('shrink-0 text-right tabular-nums', r.strong ? 'font-semibold' : 'text-fg-2')}>{r.text}</span>
        </div>
      ))}
    </div>
  );
}

/** Where on the horizon the Sun comes up and goes down, north at the top. */
function Compass({ rise, set }: { rise: number | null; set: number | null }) {
  const c = 50;
  const point = (deg: number, r: number) => [c + r * Math.sin((deg * Math.PI) / 180), c - r * Math.cos((deg * Math.PI) / 180)];
  const arm = (deg: number, color: string) => {
    const [x, y] = point(deg, 34);
    return (
      <g>
        <line x1={c} y1={c} x2={x} y2={y} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
        <circle cx={x} cy={y} r={4} fill={color} />
      </g>
    );
  };
  return (
    <svg width={112} height={112} viewBox="0 0 100 100" className="shrink-0" role="img" aria-label={`${tr('Sunrise')} ${rise === null ? '—' : bearing(rise)}, ${tr('Sunset')} ${set === null ? '—' : bearing(set)}`}>
      <circle cx={c} cy={c} r={38} fill="var(--bg-1)" stroke="var(--line-2)" />
      {Array.from({ length: 8 }, (_, i) => {
        const [x1, y1] = point(i * 45, 38);
        const [x2, y2] = point(i * 45, i % 2 ? 35 : 33);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--fg-3)" strokeWidth={1} />;
      })}
      {(['N', 'E', 'S', 'W'] as const).map((l, i) => {
        const [x, y] = point(i * 90, 45);
        return (
          <text key={l} x={x} y={y} dy="0.35em" textAnchor="middle" className="fill-fg-3 text-[9.5px] font-semibold">
            {l}
          </text>
        );
      })}
      {rise !== null && arm(rise, 'var(--viz-4)')}
      {set !== null && arm(set, 'var(--viz-2)')}
      <circle cx={c} cy={c} r={2.5} fill="var(--fg)" />
    </svg>
  );
}

function Detail({ day, prev, zone, now, lat, lng, plans, place }: { day: SunDay; prev: SunDay; zone: string; now: number; lat: number; lng: number; plans: Plan[]; place: string }) {
  const rows = rowsOf(day, zone);
  const polar = day.rise.stays;
  const text = () => [`${place} · ${fmtDate(day.date, 'long')}`, ...[...rows.morning, { name: tr('Solar noon'), text: when(day.noon, day, zone) }, ...rows.evening].map((r) => `${r.name}: ${r.text}`), `${tr('Day length')}: ${lengthText(day.length)}`].join('\n');
  const tile = (icon: 'rise' | 'set') => {
    const at = icon === 'rise' ? day.rise.up : day.rise.down;
    const az = icon === 'rise' ? day.riseAzimuth : day.setAzimuth;
    const Icon = icon === 'rise' ? Sunrise : Sunset;
    return (
      <div className="min-w-0 rounded-xl bg-bg-1 px-3 py-2">
        <div className="flex items-center gap-1.5 text-[12px] text-fg-3">
          <Icon size={14} style={{ color: icon === 'rise' ? 'var(--viz-4)' : 'var(--viz-2)' }} />
          {icon === 'rise' ? tr('Sunrise') : tr('Sunset')}
        </div>
        <div className="text-[21px] leading-tight font-semibold tracking-tight tabular-nums">{when(at, day, zone)}</div>
        <div className="text-[12px] text-fg-3 tabular-nums">{az === null ? '' : fill(tr('toward {0}'), bearing(az))}</div>
      </div>
    );
  };
  return (
    <>
      {polar && <div className="mb-2.5 rounded-lg bg-info/12 px-3 py-1.5 text-[13px] text-info">{polar === 'above' ? tr('The sun does not set on this day.') : tr('The sun does not rise on this day.')}</div>}
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="grid min-w-0 flex-1 basis-60 grid-cols-2 gap-2">
          {tile('rise')}
          {tile('set')}
          <div className="min-w-0 rounded-xl bg-bg-1 px-3 py-2">
            <div className="text-[12px] text-fg-3">{tr('Day length')}</div>
            <div className="text-[17px] leading-tight font-semibold tabular-nums">{lengthText(day.length)}</div>
            <div className="text-[12px] text-fg-3 tabular-nums">{fill(tr('{0} from the day before'), change(day.length - prev.length))}</div>
          </div>
          <div className="min-w-0 rounded-xl bg-bg-1 px-3 py-2">
            <div className="text-[12px] text-fg-3">{tr('Solar noon')}</div>
            <div className="text-[17px] leading-tight font-semibold tabular-nums">{when(day.noon, day, zone)}</div>
            <div className="text-[12px] text-fg-3 tabular-nums">{height(day.noonAltitude, 1)}</div>
          </div>
        </div>
        {(day.riseAzimuth !== null || day.setAzimuth !== null) && (
          <div className="mx-auto">
            <Compass rise={day.riseAzimuth} set={day.setAzimuth} />
          </div>
        )}
      </div>
      <Reader key={day.date} day={day} zone={zone} now={now} lat={lat} lng={lng} plans={plans} />
      {plans.length > 0 && (
        <ol className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
          {plans.map((p, i) => {
            const sun = sunPosition(p.at, lat, lng);
            return (
              <li key={i} className="flex items-start gap-2 text-[13px]">
                <span className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-accent text-[10px] font-bold text-accent-fg">{i + 1}</span>
                <span className="shrink-0 font-semibold tabular-nums">{clockAt(p.at, zone)}</span>
                <span className="min-w-0 flex-1">
                  <span translate="no">{p.label}</span>
                  <span className="ml-1.5 text-[12px] text-fg-3">
                    {NAME[lightAt(sun.altitude)]()} · {height(sun.altitude)}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <div className="mt-3.5 grid gap-x-6 gap-y-3 @xl:grid-cols-2">
        <Times title={tr('Morning')} rows={rows.morning} />
        <Times title={tr('Evening')} rows={rows.evening} />
      </div>
      <div className="mt-2 flex items-start justify-between gap-3 text-[11.5px] leading-snug text-fg-3">
        <span>{tr('Computed here with NOAA’s solar equations for a flat horizon: hills and buildings change what you see. Golden hour: the sun from −4° to 6°; blue hour: from −6° to −4°.')}</span>
        <span className="shrink-0">
          <Copy text={text} label={tr('Copy the times')} />
        </span>
      </div>
    </>
  );
}

export function Daylight({ data }: { data: Data }) {
  const { done } = useAui();
  const now = useNow(30_000);
  const lat = num(data.lat ?? data.latitude);
  const lng = num(data.lng ?? data.lon ?? data.longitude);
  const zone = str(data.timezone ?? data.time_zone ?? data.tz).trim();
  const placed = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const zoned = knownZone(zone);
  const given = arr(data.dates)
    .map((d) => str(d).slice(0, 10))
    .filter((d) => dayNumber(d) !== null);
  const first = dayNumber(str(data.date)) !== null ? str(data.date).slice(0, 10) : zoned ? dateIn(now, zone) : '';
  const count = Math.max(1, Math.min(31, Math.round(num(data.days) ?? 1)));
  const dates = given.length ? [...new Set(given)].slice(0, 31) : first ? Array.from({ length: count }, (_, i) => addDays(first, i)) : [];
  // While it streams, a date or a time zone may be half there: drawn once the block is whole.
  const ready = done && placed && zoned && dates.length > 0;
  const key = ready ? `${lat},${lng},${zone},${dates.join()}` : '';
  const days = useMemo(() => (key ? dates.map((d) => ({ day: sunDay(d, lat as number, lng as number, zone), prev: sunDay(addDays(d, -1), lat as number, lng as number, zone) })) : []), [key]);
  const [picked, setPicked] = useState<string | null>(null);
  const today = zoned ? dateIn(now, zone) : '';
  const current = days.find((d) => d.day.date === picked) ?? days.find((d) => d.day.date === today) ?? days[0];
  const plans: Plan[] = current
    ? arr(data.plans)
        .filter(isObj)
        .flatMap((p): Plan[] => {
          const m = /^(\d{1,2}):(\d{2})/.exec(str(p.time).trim());
          const date = str(p.date).slice(0, 10) || dates[0];
          if (!m || date !== current.day.date || Number(m[1]) > 23 || Number(m[2]) > 59) return [];
          // The clock's time on that date: from midnight, put right where the clocks change that night.
          let at = current.day.start + (Number(m[1]) * 60 + Number(m[2])) * 60_000;
          const length = current.day.end - current.day.start;
          if (length !== DAY && Number(m[1]) >= 4) at += length - DAY;
          return [{ time: str(p.time), label: textOf(p, 'label', 'name', 'title'), at }];
        })
        .sort((a, b) => a.at - b.at)
    : [];
  const place = textOf(data.place, 'name') || str(data.place);
  const coords = placed ? `${fmtNum(Math.abs(lat), { maximumFractionDigits: 3 })}° ${lat >= 0 ? 'N' : 'S'}, ${fmtNum(Math.abs(lng), { maximumFractionDigits: 3 })}° ${lng >= 0 ? 'E' : 'W'}` : '';
  return (
    <Card>
      <Head
        kicker={str(data.title) ? place : undefined}
        title={str(data.title) || place}
        url={str(data.title) ? undefined : data.url}
        aside={current ? <Chip>{current.day.date === today ? tr('Today') : fmtDate(current.day.date, 'dayMonth')}</Chip> : undefined}
      />
      {(coords || zone) && (
        <div className="-mt-2 mb-3 text-[12.5px] text-fg-3">
          {str(data.title) && str(data.url) && (
            <>
              <NameLink url={data.url}>{place}</NameLink> ·{' '}
            </>
          )}
          <span translate="no">{[coords, zone].filter(Boolean).join(' · ')}</span>
        </div>
      )}
      {done && !placed && <div className="text-[13px] text-warn">{tr('A latitude and longitude are needed to work out the sun’s times.')}</div>}
      {done && placed && !zoned && <div className="text-[13px] text-warn">{fill(tr('The time zone “{0}” is not known, so no times are shown.'), zone)}</div>}
      {days.length > 1 && (
        <div className="mb-4 flex max-h-72 flex-col gap-0.5 overflow-y-auto">
          {days.map(({ day }) => {
            const on = day.date === current?.day.date;
            return (
              <button key={day.date} type="button" aria-pressed={on} onClick={() => setPicked(day.date)} className={cx('grid shrink-0 grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-3 rounded-lg px-2 py-1.5 text-left @xl:grid-cols-[6.5rem_minmax(0,1fr)_14rem]', on ? 'bg-accent-soft' : 'hover:bg-bg-1')}>
                <span className="text-[12.5px] font-medium">{fmtDate(day.date, 'dayMonth')}</span>
                <Band day={day} zone={zone} now={now} thin />
                <span className="col-start-2 text-[12px] text-fg-3 tabular-nums @xl:col-start-3 @xl:text-right">
                  {day.rise.stays ? (day.rise.stays === 'above' ? tr('Sun all day') : tr('No sunrise')) : `${when(day.rise.up, day, zone)} – ${when(day.rise.down, day, zone)}`} · {lengthText(day.length)}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {current && <Detail day={current.day} prev={current.prev} zone={zone} now={now} lat={lat as number} lng={lng as number} plans={plans} place={place} />}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
