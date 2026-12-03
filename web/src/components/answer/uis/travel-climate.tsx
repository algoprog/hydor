// The answer UI climate (shared/answer-ui/travel.ts has what it takes); registered with the others in travel.tsx.
import { useState } from 'react';
import { Star } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { niceTicks, useWidth } from '../charts';
import { arr, Card, Chip, fmtNum, Head, isObj, Md, NameLink, seriesColor, Seg, str, textOf, useKept, type AnswerUiView, type Data } from '../kit';
import { monthsOf, pickMonths, rainIn, temp, twelve, yearOf } from './climate-math';

const lang = () => LOCALE ?? (typeof navigator !== 'undefined' ? navigator.language : 'en');
const monthName = (i: number, style: 'long' | 'short' | 'narrow') => {
  try {
    return new Intl.DateTimeFormat(lang(), { month: style }).format(new Date(2026, i, 15));
  } catch {
    return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][i].slice(0, style === 'long' ? 20 : style === 'short' ? 3 : 1);
  }
};

type Level = 'low' | 'medium' | 'high';
const LEVELS: Record<string, Level> = { low: 'low', quiet: 'low', cheap: 'low', medium: 'medium', moderate: 'medium', mid: 'medium', high: 'high', busy: 'high', peak: 'high', expensive: 'high' };
const levelOf = (v: unknown): Level | null => LEVELS[str(v).trim().toLowerCase()] ?? null;
const levelList = (v: unknown): (Level | null)[] | null => {
  const a = Array.isArray(v) ? v.slice(0, 12).map(levelOf) : [];
  return a.some(Boolean) ? Array.from({ length: 12 }, (_, i) => a[i] ?? null) : null;
};
const LEVEL_WORD: Record<Level, () => string> = { low: () => tr('low'), medium: () => tr('medium'), high: () => tr('high') };

interface PlaceData {
  name: string;
  high: (number | null)[] | null;
  low: (number | null)[] | null;
  rain: (number | null)[] | null;
  rainDays: (number | null)[] | null;
  sun: (number | null)[] | null;
  sea: (number | null)[] | null;
  humidity: (number | null)[] | null;
  crowds: (Level | null)[] | null;
  prices: (Level | null)[] | null;
  best: { months: number[]; why: string }[];
  auto: boolean;
  note: string;
}

function placeOf(p: Data, unit: { t: 'C' | 'F' }): PlaceData {
  const toC = (l: (number | null)[] | null) => (l && unit.t === 'F' ? l.map((v) => temp(v, 'F', 'C')) : l);
  const high = twelve(p.high ?? p.highs ?? p.max);
  const low = twelve(p.low ?? p.lows ?? p.min);
  const rain = twelve(p.rain ?? p.rainfall ?? p.precipitation);
  const sun = twelve(p.sun ?? p.sunshine);
  const best = arr(p.best ?? p.bestMonths).map((b) => (isObj(b) ? { months: monthsOf(b.months ?? b.month ?? b.when), why: str(b.why ?? b.reason ?? b.note) } : { months: monthsOf(b), why: '' })).filter((b) => b.months.length);
  let auto = false;
  let picks = best;
  if (!best.length && high) {
    auto = true;
    const why = (k: string) => ({ warm: tr('warm days'), mild: tr('mild days'), dry: tr('little rain'), sunny: tr('lots of sun') })[k] ?? k;
    picks = pickMonths(toC(high), toC(low), rain, sun).map((x) => ({ months: [x.month], why: x.why.map(why).join(', ') }));
  }
  return { name: textOf(p, 'name', 'place', 'title'), high, low, rain, rainDays: twelve(p.rainDays ?? p.rain_days ?? p.wetDays), sun, sea: twelve(p.sea ?? p.seaTemp ?? p.sea_temperature), humidity: twelve(p.humidity), crowds: levelList(p.crowds), prices: levelList(p.prices), best: picks, auto, note: str(p.note) };
}

const PAD_L = 38;
const PAD_R = 6;

/** The columns of a year's chart: a month's x at its middle. */
function useCols(width: number) {
  const plot = Math.max(60, width - PAD_L - PAD_R);
  const col = plot / 12;
  return { col, x: (i: number) => PAD_L + col * (i + 0.5) };
}

/** Average highs and lows as bars from the low to the high, the sea's temperature as a line, the best months behind them. */
function TempChart({ high, low, sea, best, sel, onSel, unit, tint }: { high: (number | null)[] | null; low: (number | null)[] | null; sea: (number | null)[] | null; best: Set<number>; sel: number; onSel: (i: number) => void; unit: string; tint: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const { col, x } = useCols(width);
  const hs = high ?? low ?? [];
  const ls = low ?? high ?? [];
  const all = [...hs, ...ls, ...(sea ?? [])].filter((v): v is number => v !== null);
  if (!all.length) return null;
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const ticks = niceTicks(lo - (hi - lo) * 0.05, hi + (hi - lo) * 0.08, 4);
  const top = ticks[ticks.length - 1];
  const bot = ticks[0];
  const H = 180;
  const y = (v: number) => 8 + (1 - (v - bot) / (top - bot || 1)) * (H - 16);
  const bw = Math.max(6, Math.min(26, col * 0.52));
  const seaPts = sea ? sea.map((v, i) => (v === null ? null : [x(i), y(v)] as const)) : null;
  let d = '';
  seaPts?.forEach((p) => p && (d += `${d ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`));
  return (
    <div ref={ref}>
      {width > 0 && (
        <svg width={width} height={H} className="block" role="img" aria-label={tr('Average high and low temperatures by month')}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD_L} x2={width - PAD_R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} strokeDasharray={t === 0 ? undefined : '2 3'} />
              <text x={PAD_L - 6} y={y(t) + 3.5} textAnchor="end" fontSize={10.5} fill="var(--fg-3)">{`${fmtNum(t)}°`}</text>
            </g>
          ))}
          {Array.from({ length: 12 }, (_, i) => (
            <g key={i} onClick={() => onSel(i)} style={{ cursor: 'pointer' }}>
              <rect x={x(i) - col / 2} y={0} width={col} height={H} fill={i === sel ? 'var(--accent)' : best.has(i) ? 'var(--accent)' : 'transparent'} opacity={i === sel ? 0.16 : best.has(i) ? 0.07 : 0} />
              {hs[i] !== null && ls[i] !== null && hs[i] !== undefined && ls[i] !== undefined && <rect x={x(i) - bw / 2} y={y(hs[i]!)} width={bw} height={Math.max(4, y(ls[i]!) - y(hs[i]!))} rx={bw / 2} fill={tint} opacity={i === sel ? 1 : 0.8} />}
            </g>
          ))}
          {d && <path d={d} fill="none" stroke="var(--info)" strokeWidth={1.75} strokeDasharray="4 3" strokeLinecap="round" />}
          {seaPts?.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r={i === sel ? 3.5 : 2.5} fill="var(--panel)" stroke="var(--info)" strokeWidth={1.5} />)}
          {high && high[sel] !== null && <text x={x(sel)} y={Math.max(10, y(high[sel]!) - 4)} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="var(--fg)">{`${fmtNum(Math.round(high[sel]!))}°`}</text>}
        </svg>
      )}
      <div className="sr-only">{unit}</div>
    </div>
  );
}

/** Monthly values as bars from a baseline. */
function BarChart({ values, tint, unit, sel, onSel, label, max }: { values: (number | null)[]; tint: string; unit: string; sel: number; onSel: (i: number) => void; label: string; max?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const { col, x } = useCols(width);
  const nums = values.filter((v): v is number => v !== null);
  if (!nums.length) return null;
  const ticks = niceTicks(0, Math.max(max ?? 0, ...nums), 3);
  const top = ticks[ticks.length - 1] || 1;
  const H = 86;
  const y = (v: number) => 14 + (1 - v / top) * (H - 18);
  const bw = Math.max(6, Math.min(26, col * 0.52));
  return (
    <div ref={ref}>
      {width > 0 && (
        <svg width={width} height={H} className="block" role="img" aria-label={label}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD_L} x2={width - PAD_R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} strokeDasharray={t === 0 ? undefined : '2 3'} />
              <text x={PAD_L - 6} y={y(t) + 3.5} textAnchor="end" fontSize={10.5} fill="var(--fg-3)">{fmtNum(t)}</text>
            </g>
          ))}
          {values.map((v, i) => (
            <g key={i} onClick={() => onSel(i)} style={{ cursor: 'pointer' }}>
              <rect x={x(i) - col / 2} y={0} width={col} height={H} fill={i === sel ? 'var(--accent)' : 'transparent'} opacity={0.16} />
              {v !== null && <rect x={x(i) - bw / 2} y={y(v)} width={bw} height={Math.max(1, y(0) - y(v))} rx={2} fill={tint} opacity={i === sel ? 1 : 0.8} />}
            </g>
          ))}
          {values[sel] !== null && <text x={x(sel)} y={Math.max(10, y(values[sel]!) - 4)} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="var(--fg)">{fmtNum(Math.round(values[sel]! * 10) / 10)}</text>}
        </svg>
      )}
      <div className="sr-only">{unit}</div>
    </div>
  );
}

/** A level as one to three bars of a rising height: the shape says it as well as the shade. */
function LevelGlyph({ level }: { level: Level | null }) {
  const n = level === 'low' ? 1 : level === 'medium' ? 2 : level === 'high' ? 3 : 0;
  return (
    <span className="inline-flex h-3.5 items-end gap-px" role="img" aria-label={level ? LEVEL_WORD[level]() : tr('no data')}>
      {[1, 2, 3].map((k) => (
        <span key={k} className={cx('w-[3px] rounded-sm', k <= n ? 'bg-fg-2' : 'bg-bg-3')} style={{ height: `${k * 4 + 2}px` }} />
      ))}
    </span>
  );
}

/** A row of twelve small values, one under each month. */
function MonthRow({ title, cells, sel, onSel }: { title: string; cells: React.ReactNode[]; sel: number; onSel: (i: number) => void }) {
  return (
    <div className="mt-3">
      <div className="mb-0.5 text-[11.5px] text-fg-3" style={{ paddingLeft: 4 }}>
        {title}
      </div>
      <div className="grid grid-cols-12 text-center text-[11px] tabular-nums" style={{ paddingLeft: PAD_L, paddingRight: PAD_R }}>
        {cells.map((c, i) => (
          <button key={i} type="button" tabIndex={-1} onClick={() => onSel(i)} className={cx('flex h-6 items-center justify-center rounded', i === sel && 'bg-accent-soft font-semibold')}>
            {c}
          </button>
        ))}
      </div>
    </div>
  );
}

function PlaceClimate({ p, units, setSel, sel }: { p: PlaceData; units: { t: 'C' | 'F'; r: 'mm' | 'in' }; sel: number; setSel: (i: number) => void }) {
  const [wide, wideW] = useWidth<HTMLDivElement>();
  const nameStyle: 'short' | 'narrow' = wideW > 0 && wideW < 420 ? 'narrow' : 'short';
  const dataT = (l: (number | null)[] | null) => (l ? l.map((v) => temp(v, 'C', units.t)) : null);
  const high = dataT(p.high);
  const low = dataT(p.low);
  const sea = dataT(p.sea);
  const rain = p.rain ? p.rain.map((v) => rainIn(v, 'mm', units.r)) : null;
  const best = new Set(p.best.flatMap((b) => b.months));
  const round = (v: number | null, d = 0) => (v === null ? '' : fmtNum(Math.round(v * 10 ** d) / 10 ** d));
  const y = yearOf(high, low, rain, p.sun);
  const unitT = `°${units.t}`;
  const detail: { label: string; value: string }[] = [];
  if (high && high[sel] !== null) detail.push({ label: tr('High'), value: `${round(high[sel])}${unitT}` });
  if (low && low[sel] !== null) detail.push({ label: tr('Low'), value: `${round(low[sel])}${unitT}` });
  if (rain && rain[sel] !== null) detail.push({ label: tr('Rain'), value: `${round(rain[sel], units.r === 'in' ? 1 : 0)} ${units.r}` });
  if (p.rainDays && p.rainDays[sel] !== null) detail.push({ label: tr('Rainy days'), value: round(p.rainDays[sel]) });
  if (p.sun && p.sun[sel] !== null) detail.push({ label: tr('Sunshine'), value: `${round(p.sun[sel], 1)} ${tr('h a day')}` });
  if (sea && sea[sel] !== null) detail.push({ label: tr('Sea'), value: `${round(sea[sel])}${unitT}` });
  if (p.humidity && p.humidity[sel] !== null) detail.push({ label: tr('Humidity'), value: `${round(p.humidity[sel])}%` });
  const cr = p.crowds?.[sel];
  const pr = p.prices?.[sel];
  if (cr) detail.push({ label: tr('Crowds'), value: LEVEL_WORD[cr]() });
  if (pr) detail.push({ label: tr('Prices'), value: LEVEL_WORD[pr]() });
  const why = p.best.filter((b) => b.months.includes(sel)).map((b) => b.why).filter(Boolean);
  const runText = (months: number[]) => {
    const sorted = [...months].sort((a, b) => a - b);
    // A run of consecutive months (also across the new year) as "May–Sep".
    const wraps = sorted.length > 1 && sorted[0] === 0 && sorted[sorted.length - 1] === 11;
    const list = wraps ? [...sorted.filter((m) => m >= 6), ...sorted.filter((m) => m < 6)] : sorted;
    const contiguous = list.every((m, i) => i === 0 || m === (list[i - 1] + 1) % 12);
    return list.length > 2 && contiguous ? `${monthName(list[0], 'short')}–${monthName(list[list.length - 1], 'short')}` : list.map((m) => monthName(m, 'short')).join(', ');
  };
  return (
    <div ref={wide}>
      {p.best.length > 0 && (
        <div className="mb-3 rounded-xl bg-accent-soft px-3 py-2.5">
          <div className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-accent uppercase">
            <Star size={13} fill="currentColor" />
            {p.auto ? tr('Best months, from the numbers') : tr('Best months to go')}
          </div>
          <ul className="m-0 list-none space-y-0.5 p-0 text-[13px]">
            {p.best.map((b, i) => (
              <li key={i}>
                <span className="font-semibold">{runText(b.months)}</span>
                {b.why && <span className="text-fg-2">{` · ${b.why}`}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {(high || low) && (
        <div className="mb-1 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="aui-h4">{tr('Temperature')}</span>
          <span className="text-[11.5px] text-fg-3">{tr('average daily high and low, {0}').replace('{0}', unitT)}</span>
          {sea && <span className="text-[11.5px] text-info">{`- - ${tr('sea')}`}</span>}
        </div>
      )}
      <TempChart high={high} low={low} sea={sea} best={best} sel={sel} onSel={setSel} unit={unitT} tint={seriesColor(1)} />
      <div className="grid grid-cols-12 text-center text-[11.5px]" style={{ paddingLeft: PAD_L, paddingRight: PAD_R }} role="tablist" aria-label={tr('Months')}>
        {Array.from({ length: 12 }, (_, i) => (
          <button key={i} type="button" role="tab" aria-selected={i === sel} aria-label={`${monthName(i, 'long')}${best.has(i) ? `, ${tr('a good month to go')}` : ''}`} onClick={() => setSel(i)} className={cx('flex min-h-7 flex-col items-center justify-center rounded-md px-0 leading-none', i === sel ? 'bg-accent text-accent-fg font-semibold' : best.has(i) ? 'font-semibold text-accent' : 'text-fg-2')}>
            <span>{monthName(i, nameStyle)}</span>
            {best.has(i) && <Star size={8} fill="currentColor" className="mt-0.5" />}
          </button>
        ))}
      </div>
      {rain && (
        <div className="mt-4">
          <div className="mb-1 flex flex-wrap items-baseline gap-x-3">
            <span className="aui-h4">{tr('Rainfall')}</span>
            <span className="text-[11.5px] text-fg-3">{tr('per month, {0}').replace('{0}', units.r)}</span>
          </div>
          <BarChart values={rain} tint={seriesColor(0)} unit={units.r} sel={sel} onSel={setSel} label={tr('Rainfall by month')} />
          {p.rainDays && <MonthRow title={tr('Rainy days')} cells={p.rainDays.map((v) => (v === null ? '' : round(v)))} sel={sel} onSel={setSel} />}
        </div>
      )}
      {p.sun && (
        <div className="mt-4">
          <div className="mb-1 flex flex-wrap items-baseline gap-x-3">
            <span className="aui-h4">{tr('Sunshine')}</span>
            <span className="text-[11.5px] text-fg-3">{tr('hours a day')}</span>
          </div>
          <BarChart values={p.sun} tint={seriesColor(2)} unit={tr('hours')} sel={sel} onSel={setSel} label={tr('Sunshine by month')} max={12} />
        </div>
      )}
      {p.humidity && <MonthRow title={tr('Humidity, %')} cells={p.humidity.map((v) => (v === null ? '' : round(v)))} sel={sel} onSel={setSel} />}
      {p.crowds && <MonthRow title={tr('Crowds')} cells={p.crowds.map((l, i) => <LevelGlyph key={i} level={l} />)} sel={sel} onSel={setSel} />}
      {p.prices && <MonthRow title={tr('Prices')} cells={p.prices.map((l, i) => <LevelGlyph key={i} level={l} />)} sel={sel} onSel={setSel} />}
      <div className="mt-4 rounded-xl border border-line px-3 py-2.5">
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-semibold">{monthName(sel, 'long')}</span>
          {best.has(sel) && (
            <Chip tone="accent">
              <Star size={10} fill="currentColor" />
              {tr('A good month to go')}
            </Chip>
          )}
        </div>
        {detail.length > 0 && (
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1.5 @sm:grid-cols-3 @lg:grid-cols-4">
            {detail.map((d, i) => (
              <div key={i} className="min-w-0">
                <dt className="text-[11.5px] text-fg-3">{d.label}</dt>
                <dd className="m-0 text-[13.5px] font-semibold tabular-nums">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {why.length > 0 && <div className="mt-1.5 text-[12.5px] text-fg-2">{why.join(' · ')}</div>}
      </div>
      {(y.hottest !== null || y.wettest !== null) && (
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-fg-2">
          {y.hottest !== null && <span>{tr('Warmest: {0}').replace('{0}', monthName(y.hottest, 'long'))}</span>}
          {y.coolest !== null && y.coolest !== y.hottest && <span>{tr('Coolest: {0}').replace('{0}', monthName(y.coolest, 'long'))}</span>}
          {y.wettest !== null && rain && y.wettest !== y.driest && <span>{tr('Wettest: {0}').replace('{0}', monthName(y.wettest, 'long'))}</span>}
          {y.driest !== null && rain && y.driest !== y.wettest && <span>{tr('Driest: {0}').replace('{0}', monthName(y.driest, 'long'))}</span>}
          {y.rainTotal !== null && <span>{tr('{0} {1} of rain a year').replace('{0}', fmtNum(Math.round(y.rainTotal))).replace('{1}', units.r)}</span>}
        </div>
      )}
      {p.note && <Md text={p.note} className="mt-2 text-[12.5px] text-fg-3" />}
    </div>
  );
}

function Climate({ data }: { data: Data }) {
  const u0 = isObj(data.units) ? data.units : {};
  const fromF = /f/i.test(str(u0.temp ?? u0.temperature ?? data.unit));
  const rainIn0 = /^in/i.test(str(u0.rain ?? u0.rainfall));
  const [units, setUnits] = useKept('units', { t: (/f/i.test(str(u0.temp ?? u0.temperature ?? data.unit)) ? 'F' : 'C') as 'C' | 'F', r: (rainIn0 ? 'in' : 'mm') as 'mm' | 'in' });
  const raw = arr(data.places).filter(isObj);
  const placesRaw = raw.length ? raw : isObj(data) && (data.high || data.low) ? [data] : [];
  // The numbers are stored in the units the data gave: celsius and millimetres are the working units, so those given in fahrenheit or inches are turned first.
  const places = placesRaw.map((p) => {
    const q = placeOf(p, { t: fromF ? 'F' : 'C' });
    if (fromF) for (const k of ['high', 'low', 'sea'] as const) if (q[k]) q[k] = q[k]!.map((v) => temp(v, 'F', 'C'));
    if (rainIn0 && q.rain) q.rain = q.rain.map((v) => rainIn(v, 'in', 'mm'));
    return q;
  });
  const [tab, setTab] = useState(0);
  const p = places[Math.min(tab, places.length - 1)];
  const first = p?.best[0]?.months[0] ?? new Date().getMonth();
  const [sels, setSels] = useState<Record<number, number>>({});
  const idx = Math.min(tab, places.length - 1);
  const sel = sels[idx] ?? first;
  const src = isObj(data.source) ? data.source : null;
  if (!p) return null;
  return (
    <Card>
      <Head
        title={data.title}
        aside={
          <span className="flex flex-wrap justify-end gap-1.5">
            <Seg size="sm" value={units.t} onChange={(t) => setUnits((u) => ({ ...u, t }))} options={[{ value: 'C', label: '°C' }, { value: 'F', label: '°F' }]} />
            <Seg size="sm" value={units.r} onChange={(r) => setUnits((u) => ({ ...u, r }))} options={[{ value: 'mm', label: tr('mm') }, { value: 'in', label: tr('in') }]} />
          </span>
        }
      />
      {places.length > 1 && <Seg value={String(idx)} onChange={(v) => setTab(Number(v))} options={places.map((x, i) => ({ value: String(i), label: <span translate="no">{x.name}</span> }))} className="mb-3" />}
      {places.length === 1 && p.name && (
        <h4 className="aui-h4 mb-2" translate="no">
          {p.name}
        </h4>
      )}
      <PlaceClimate key={idx} p={p} units={units} sel={sel} setSel={(i) => setSels((s) => ({ ...s, [idx]: i }))} />
      {src && str(src.name) && <div className="mt-3 text-[11.5px] text-fg-3">{src.url ? <NameLink url={src.url}>{str(src.name)}</NameLink> : str(src.name)}</div>}
      {str(data.note) && <Md text={data.note} className="mt-2 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

export const TRAVEL_CLIMATE_UIS: Record<string, AnswerUiView> = {
  climate: Climate,
};
