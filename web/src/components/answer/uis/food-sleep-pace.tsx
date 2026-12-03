// The answer UIs sleep and pace (shared/answer-ui/food.ts has what each takes); registered with the others in food.tsx.
import { useRef } from 'react';
import { Check, Minus, Moon, Plus, RotateCcw, Sunrise } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, fmtNum, fmtTime, Head, isObj, Md, More, num, Seg, str, textOf, useKept, useNow, type AnswerUiView, type Data } from '../kit';
import { convertDistance, convertPace, formatDuration, parseDistance, parseDuration, predictions, setupOf, solve, splitsOf, type Setup, type Sport, type System } from './pace-math';
import { bedtimesFor, clock, DEFAULT_CYCLE, DEFAULT_FALL_ASLEEP, hoursText, limited, parseClock, wakeTimesFor, type SleepOption } from './sleep-math';

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const clockText = (m: number) => fmtTime(hhmm(clock(m)));
const hours = (m: number) => hoursText(m, tr('h'), tr('min'));

// ---- sleep times --------------------------------------------------------------------------------------------------------------

type SleepMode = 'wake' | 'now' | 'at';

function Stepper({ label, value, unit, step, min, max, onChange }: { label: string; value: number; unit: string; step: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="min-w-0 grow basis-28 text-[12.5px] text-fg-3">{label}</span>
      <span className="inline-flex items-center rounded-lg border border-line">
        <button type="button" aria-label={tr('Less')} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} className="flex h-7 w-7 items-center justify-center rounded-l-lg text-fg-2 hover:bg-bg-2 disabled:opacity-40">
          <Minus size={13} />
        </button>
        <span className="min-w-[4.5rem] px-1 text-center text-[13px] font-medium tabular-nums">{`${value} ${unit}`}</span>
        <button type="button" aria-label={tr('More')} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} className="flex h-7 w-7 items-center justify-center rounded-r-lg text-fg-2 hover:bg-bg-2 disabled:opacity-40">
          <Plus size={13} />
        </button>
      </span>
    </div>
  );
}

function Sleep({ data }: { data: Data }) {
  const initial = {
    mode: (['wake', 'now', 'at'].includes(str(data.mode)) ? str(data.mode) : str(data.bed) && !str(data.wake) ? 'at' : 'wake') as SleepMode,
    wake: parseClock(str(data.wake ?? data.wakeUp ?? data.wake_up)) !== null ? hhmm(parseClock(str(data.wake ?? data.wakeUp ?? data.wake_up))!) : '07:00',
    bed: parseClock(str(data.bed ?? data.bedtime)) !== null ? hhmm(parseClock(str(data.bed ?? data.bedtime))!) : '23:00',
    cycle: limited(data.cycleMinutes ?? data.cycle, DEFAULT_CYCLE, 60, 120),
    fall: limited(data.fallAsleepMinutes ?? data.fallAsleep ?? data.fall, DEFAULT_FALL_ASLEEP, 0, 60),
  };
  const [s, setS] = useKept('settings', initial);
  const now = useNow(15_000);
  const nowDate = new Date(now);
  const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();
  const wake = parseClock(s.wake) ?? 7 * 60;
  const bed = parseClock(s.bed) ?? 23 * 60;
  const options: SleepOption[] = s.mode === 'wake' ? bedtimesFor(wake, s.cycle, s.fall) : wakeTimesFor(s.mode === 'now' ? nowMin : bed, s.cycle, s.fall);
  const set = (p: Partial<typeof initial>) => setS((x) => ({ ...x, ...p }));
  const changed = s.cycle !== initial.cycle || s.fall !== initial.fall;
  const bedTime = s.mode === 'now' ? nowMin : bed;
  return (
    <Card>
      <Head title={data.title ?? tr('Sleep times')} />
      <Seg
        value={s.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: 'wake', label: tr('I need to wake up at…') },
          { value: 'now', label: tr('I go to sleep now') },
          { value: 'at', label: tr('I go to sleep at…') },
        ]}
        className="mb-3"
      />
      {s.mode !== 'now' ? (
        <label className="mb-4 flex flex-wrap items-center gap-3">
          <span className="text-[13px] font-medium">{s.mode === 'wake' ? tr('Wake up at') : tr('Fall asleep at')}</span>
          <input type="time" value={s.mode === 'wake' ? s.wake : s.bed} onChange={(e) => e.target.value && set(s.mode === 'wake' ? { wake: e.target.value } : { bed: e.target.value })} className="h-9 rounded-lg border border-line bg-panel px-2.5 text-[15px] font-semibold tabular-nums" />
        </label>
      ) : (
        <div className="mb-4 flex items-center gap-2 text-[13px]">
          <Moon size={15} className="text-fg-3" />
          <span className="text-fg-3">{tr('It is now')}</span>
          <span className="font-semibold tabular-nums">{clockText(nowMin)}</span>
        </div>
      )}
      <div className="mb-1 text-[12.5px] text-fg-3">
        {s.mode === 'wake'
          ? tr('To wake up at {0} at the end of a cycle, go to bed at one of these times:').replace('{0}', clockText(wake))
          : tr('If you fall asleep at {0}, the best times to wake up are:').replace('{0}', clockText(bedTime + s.fall))}
      </div>
      <ul className="m-0 grid list-none gap-2 p-0 @md:grid-cols-3">
        {options.map((o) => (
          <li key={o.cycles} className={cx('flex flex-col gap-1 rounded-xl border px-3 py-3', o.recommended ? 'border-accent/40 bg-accent-soft' : 'border-line')}>
            <div className="flex items-center gap-2">
              {s.mode === 'wake' ? <Moon size={16} className="shrink-0 text-fg-3" /> : <Sunrise size={16} className="shrink-0 text-fg-3" />}
              <span className="text-[24px] leading-none font-semibold tabular-nums">{clockText(o.at)}</span>
            </div>
            <div className="text-[12.5px] text-fg-2 tabular-nums">{`${o.cycles} ${tr('cycles')} · ${tr('{0} of sleep').replace('{0}', hours(o.sleepMinutes))}`}</div>
            {s.mode === 'wake' && s.fall > 0 && <div className="text-[11.5px] text-fg-3 tabular-nums">{tr('asleep by {0}').replace('{0}', clockText(o.at + s.fall))}</div>}
            <div className="mt-auto pt-1">
              {o.recommended ? (
                <Chip tone="good">
                  <Check size={11} strokeWidth={2.5} />
                  {tr('Recommended')}
                </Chip>
              ) : (
                <span className="text-[11.5px] text-fg-3">{tr('Less than the 7 to 9 hours adults need')}</span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid gap-2 rounded-xl bg-bg-1 px-3 py-2.5 @md:grid-cols-2 @md:gap-x-6">
        <Stepper label={tr('One sleep cycle')} value={s.cycle} unit={tr('min')} step={5} min={60} max={120} onChange={(cycle) => set({ cycle })} />
        <Stepper label={tr('Time to fall asleep')} value={s.fall} unit={tr('min')} step={5} min={0} max={60} onChange={(fall) => set({ fall })} />
        {changed && (
          <div className="@md:col-span-2">
            <Btn icon={<RotateCcw size={13} />} onClick={() => set({ cycle: initial.cycle, fall: initial.fall })}>
              {tr('Reset')}
            </Btn>
          </div>
        )}
      </div>
      {str(data.note) && <Md text={data.note} className="mt-3 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

// ---- pace calculator ----------------------------------------------------------------------------------------------------------

type Field = 'distance' | 'time' | 'pace';
interface PaceState {
  sport: Sport;
  system: System;
  distance: string;
  time: string;
  pace: string;
  /** The two fields last typed in: the third is worked out. */
  order: Field[];
}

const DEFAULT_DISTANCE: Record<Sport, Record<System, string>> = { run: { metric: '10', imperial: '6.2' }, bike: { metric: '40', imperial: '25' }, swim: { metric: '1500', imperial: '1650' } };

/** What a field holds as a number (distance in the setup's unit, time in seconds, pace as the setup has it); null when it is not one. */
function readField(f: Field, text: string, s: Setup): number | null {
  const t = text.trim();
  if (!t) return null;
  if (f === 'distance') {
    const d = parseDistance(t);
    return d ? (d.unit && d.unit !== s.distUnit ? convertDistance(d.value, d.unit, s.distUnit) : d.value) : null;
  }
  if (f === 'time') return parseDuration(t);
  return s.paceOver === 0 ? num(t.replace(',', '.')) : parseDuration(t);
}

/** A field's number as text. */
function writeField(f: Field, v: number, s: Setup): string {
  if (f === 'distance') return String(Math.round(v * 100) / 100);
  if (f === 'time') return formatDuration(v);
  return s.paceOver === 0 ? String(Math.round(v * 10) / 10) : formatDuration(v);
}

function initialPace(data: Data): PaceState {
  const sport: Sport = ['run', 'bike', 'swim'].includes(str(data.sport)) ? (str(data.sport) as Sport) : 'run';
  const system: System = str(data.units ?? data.system) === 'imperial' ? 'imperial' : 'metric';
  const s = setupOf(sport, system);
  const raw: Record<Field, string> = { distance: str(data.distance), time: str(data.time), pace: str(data.pace ?? data.speed) };
  const given = (['distance', 'time', 'pace'] as Field[]).filter((f) => readField(f, raw[f], s) !== null);
  const order: Field[] = given.length >= 3 ? ['distance', 'time'] : given;
  if (!order.length) {
    raw.distance = DEFAULT_DISTANCE[sport][system];
    order.push('distance');
  }
  const keep = (f: Field) => (order.includes(f) ? raw[f] : '');
  return { sport, system, distance: keep('distance'), time: keep('time'), pace: keep('pace'), order };
}

const RACE_NAME: Record<string, () => string> = { '1 mile': () => tr('1 mile'), '10 miles': () => tr('10 miles'), 'Half marathon': () => tr('Half marathon'), Marathon: () => tr('Marathon') };

function Pace({ data }: { data: Data }) {
  const init = useRef(initialPace(data)).current;
  const [st, setSt] = useKept<PaceState>('calc', init);
  const setup = setupOf(st.sport, st.system);
  const open = setup.paceOver === 0;
  const text: Record<Field, string> = { distance: st.distance, time: st.time, pace: st.pace };
  const values = { distance: readField('distance', st.distance, setup), time: readField('time', st.time, setup), pace: readField('pace', st.pace, setup) };
  // The two fields typed last are the inputs; the third is worked out from them.
  const inputs = st.order.slice(0, 2);
  const derived = (['distance', 'time', 'pace'] as Field[]).find((f) => !inputs.includes(f))!;
  const ready = inputs.length === 2 && inputs.every((f) => values[f] !== null && values[f]! > 0);
  const solved = ready ? solve(setup, { distance: inputs.includes('distance') ? values.distance : null, time: inputs.includes('time') ? values.time : null, pace: inputs.includes('pace') ? values.pace : null }) : null;
  const full = solved && solved.distance !== null && solved.time !== null && solved.pace !== null && solved.distance > 0 && solved.time > 0 && solved.pace > 0 ? { distance: solved.distance, time: solved.time, pace: solved.pace } : null;
  const shown = (f: Field) => (f === derived ? (solved && solved[f] !== null && Number.isFinite(solved[f]!) ? writeField(f, solved[f]!, setup) : '') : text[f]);
  const edit = (f: Field, v: string) => setSt((x) => ({ ...x, [f]: v, order: [f, ...x.order.filter((o) => o !== f)].slice(0, 2) as Field[] }));
  const derivedKeep = (x: PaceState): PaceState => ({ ...x, [derived]: '' });
  const setSystem = (system: System) =>
    setSt((x) => {
      if (x.system === system) return x;
      const from = setupOf(x.sport, x.system);
      const to = setupOf(x.sport, system);
      const next: PaceState = { ...derivedKeep(x), system };
      const d = readField('distance', x.distance, from);
      if (d !== null && x.order.includes('distance')) next.distance = String(Math.round(convertDistance(d, from.distUnit, to.distUnit) * 100) / 100);
      const p = readField('pace', x.pace, from);
      if (p !== null && x.order.includes('pace')) next.pace = writeField('pace', convertPace(p, from, to), to);
      return next;
    });
  const setSport = (sport: Sport) => setSt((x) => (x.sport === sport ? x : { sport, system: x.system, distance: DEFAULT_DISTANCE[sport][x.system], time: x.order.includes('time') ? x.time : '', pace: '', order: x.order.includes('time') && readField('time', x.time, setupOf(sport, x.system)) !== null ? (['distance', 'time'] as Field[]) : (['distance'] as Field[]) }));
  const distUnit = { km: tr('km'), mi: tr('mi'), m: tr('m'), yd: tr('yd') }[setup.distUnit];
  const paceUnit = open ? (setup.distUnit === 'mi' ? tr('mph') : tr('km/h')) : st.sport === 'swim' ? `${tr('min')} / 100 ${distUnit}` : `${tr('min')} / ${distUnit}`;
  const labels: Record<Field, string> = { distance: `${tr('Distance')} (${distUnit})`, time: tr('Time'), pace: open ? `${tr('Speed')} (${paceUnit})` : `${tr('Pace')} (${paceUnit})` };
  const placeholder: Record<Field, string> = { distance: st.sport === 'swim' ? '1500' : '10', time: '50:00', pace: open ? '30' : '5:00' };
  const reset = () => setSt(init);
  const splits = full ? splitsOf(setup, full.distance, full.time) : [];
  const preds = full && st.sport !== 'bike' ? predictions(st.sport, setup, full.distance, full.time) : [];
  const other = full && !open ? (st.sport === 'run' ? setupOf('run', st.system === 'metric' ? 'imperial' : 'metric') : null) : null;
  const speed = full && st.sport === 'run' ? (full.distance / full.time) * 3600 : null;
  const splitHead = open ? `${tr('Every')} ${setup.split} ${distUnit}` : st.sport === 'swim' ? `${tr('Every')} 100 ${distUnit}` : `${tr('Every')} ${distUnit}`;
  const changedAny = JSON.stringify(st) !== JSON.stringify(init);
  const training = arr(data.training ?? data.paces).map((t) => (isObj(t) ? t : { label: str(t), pace: '' })).filter((t) => str(t.label ?? t.name));
  const initSetup = setupOf(init.sport, init.system);
  /** A training pace written "5:50–6:20", its times changed to the unit now shown. */
  const trainPace = (p: string) => (initSetup.distUnit === setup.distUnit || st.sport !== init.sport ? p : p.replace(/(\d{1,2}):(\d{2})/g, (_, a, b) => formatDuration(convertPace(Number(a) * 60 + Number(b), initSetup, setup))));
  return (
    <Card>
      <Head title={data.title ?? tr('Pace calculator')} aside={changedAny ? <Btn icon={<RotateCcw size={13} />} onClick={reset}>{tr('Reset')}</Btn> : undefined} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Seg
          value={st.sport}
          onChange={setSport}
          options={[
            { value: 'run', label: tr('Running') },
            { value: 'bike', label: tr('Cycling') },
            { value: 'swim', label: tr('Swimming') },
          ]}
        />
        <Seg
          value={st.system}
          onChange={setSystem}
          options={[
            { value: 'metric', label: st.sport === 'swim' ? tr('Metres') : tr('Kilometres') },
            { value: 'imperial', label: st.sport === 'swim' ? tr('Yards') : tr('Miles') },
          ]}
        />
      </div>
      <div className="grid gap-3 @sm:grid-cols-3">
        {(['distance', 'time', 'pace'] as Field[]).map((f) => {
          const calc = f === derived;
          const bad = !calc && text[f].trim() !== '' && values[f] === null;
          return (
            <label key={f} className="block min-w-0">
              <span className="mb-1 flex items-center justify-between gap-2 text-[12px] font-medium text-fg-3">
                <span className="min-w-0 break-words">{labels[f]}</span>
                {calc && <span className="shrink-0 text-[10.5px] font-normal tracking-wide uppercase">{tr('worked out')}</span>}
              </span>
              <input
                value={shown(f)}
                onChange={(e) => edit(f, e.target.value)}
                inputMode={f === 'distance' || open ? 'decimal' : 'text'}
                placeholder={placeholder[f]}
                aria-invalid={bad}
                className={cx('h-10 w-full rounded-lg border px-3 text-[16px] font-semibold tabular-nums', calc ? 'border-accent/40 bg-accent-soft' : 'border-line bg-panel', bad && 'border-err')}
              />
            </label>
          );
        })}
      </div>
      <div className="mt-1 text-[11.5px] text-fg-3">{tr('Fill in any two; the third is worked out. Times as 25:30 or 1:45:30.')}</div>
      {full ? (
        <>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 rounded-xl bg-bg-1 px-3 py-2.5 text-[13px] tabular-nums">
            <span className="font-semibold">{`${fmtNum(Math.round(full.distance * 100) / 100)} ${distUnit} · ${formatDuration(full.time)}`}</span>
            <span>{open ? `${fmtNum(Math.round(full.pace * 10) / 10)} ${paceUnit}` : `${formatDuration(full.pace)} ${st.sport === 'swim' ? `${tr('per')} 100 ${distUnit}` : `${tr('per')} ${distUnit}`}`}</span>
            {other && <span className="text-fg-3">{`${formatDuration(convertPace(full.pace, setup, other))} ${tr('per')} ${other.distUnit === 'mi' ? tr('mi') : tr('km')}`}</span>}
            {speed !== null && <span className="text-fg-3">{`${fmtNum(Math.round(speed * 10) / 10)} ${setup.distUnit === 'mi' ? tr('mph') : tr('km/h')}`}</span>}
          </div>
          {splits.length > 1 && (
            <div className="mt-4">
              <div className="aui-h4 mb-1.5">{`${tr('Splits')} · ${splitHead}`}</div>
              <More
                items={splits}
                n={8}
                className="overflow-hidden rounded-xl border border-line text-[13px]"
                render={(r, i) => (
                  <div key={i} className="flex items-baseline gap-3 border-b border-line/70 px-3 py-1.5 last:border-b-0 tabular-nums">
                    <span className="w-16 shrink-0 text-fg-3">{`${fmtNum(r.at, { maximumFractionDigits: 2 })} ${distUnit}`}</span>
                    <span className="grow font-medium">{formatDuration(r.seconds)}</span>
                    <span className="text-fg-3">{formatDuration(r.total)}</span>
                  </div>
                )}
              />
            </div>
          )}
          {preds.length > 0 && (
            <div className="mt-4">
              <div className="aui-h4 mb-1.5">{tr('Predicted times for other distances')}</div>
              <div className="overflow-hidden rounded-xl border border-line text-[13px]">
                {preds.map((p, i) => (
                  <div key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line/70 px-3 py-1.5 last:border-b-0 tabular-nums">
                    <span className="min-w-0 grow basis-28 break-words">{(RACE_NAME[p.race.name] ?? (() => p.race.name))()}</span>
                    <span className="font-semibold">{formatDuration(p.seconds)}</span>
                    <span className="w-20 text-right text-fg-3">{`${formatDuration((p.seconds / p.race.distance) * (st.sport === 'run' ? (setup.distUnit === 'mi' ? 1.609344 : 1) : 100 * (setup.distUnit === 'yd' ? 0.9144 : 1) ))}`}</span>
                  </div>
                ))}
              </div>
              <div className="mt-1 text-[11.5px] text-fg-3">{tr('Estimates with Riegel\'s formula (time × (distance ratio)^1.06). They assume you have trained for the longer distance.')}</div>
            </div>
          )}
        </>
      ) : (
        <div className="mt-4 rounded-xl bg-bg-1 px-3 py-3 text-[13px] text-fg-3">{tr('Enter two of the three to see the third, the splits and the predicted times.')}</div>
      )}
      {training.length > 0 && (
        <div className="mt-4">
          <div className="aui-h4 mb-1.5">{tr('Training paces')}</div>
          <ul className="m-0 list-none divide-y divide-line/70 overflow-hidden rounded-xl border border-line p-0 text-[13px]">
            {training.map((t, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-1.5">
                <span className="min-w-0 grow basis-32">
                  <span className="font-medium" translate="no">
                    {textOf(t, 'label', 'name')}
                  </span>
                  {str(t.note) && (
                    <span className="block text-[12px] text-fg-3" translate="no">
                      {str(t.note)}
                    </span>
                  )}
                </span>
                <span className="font-semibold tabular-nums">{`${trainPace(str(t.pace))}${str(t.pace) ? ` ${open ? '' : st.sport === 'swim' ? `/ 100 ${distUnit}` : `/ ${distUnit}`}` : ''}`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

export const FOOD_SLEEP_PACE_UIS: Record<string, AnswerUiView> = {
  sleep: Sleep,
  pace: Pace,
};
