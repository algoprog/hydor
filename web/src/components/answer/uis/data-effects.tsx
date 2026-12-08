// The answer UI for estimates with intervals: a forest plot of before/after metrics, differences, coefficients or the
// studies of a meta-analysis, each row's verdict worked out from its interval (effects-math.ts). shared/answer-ui/data.ts
// has what it takes.
import { useMemo } from 'react';
import { ArrowDown, ArrowUp, CircleCheck, CircleHelp, CircleMinus, CircleX } from 'lucide-react';
import { tr, trIn } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { logTicks, axisOf, pool, tally, verdictOf, workRow, zForLevel, type Better, type Verdict } from './effects-math';
import { niceTicks, useWidth } from '../charts';
import { arr, Card, Chip, fmtNum, Head, isObj, Md, NameLink, num, Seg, str, textOf, TONE_FILL, useKept, withUnit, yes, type Data, type Tone } from '../kit';

interface Row {
  label: string;
  url: string;
  note: string;
  unit: string;
  better: Better;
  estimate: number | null;
  low: number | null;
  high: number | null;
  before: number | null;
  after: number | null;
  change: number | null;
  percent: number | null;
  /** The share of the weight (0..1), when the rows carry weights. */
  weight: number | null;
  pooled: boolean;
  verdict: Verdict;
}

const betterOf = (v: unknown, fallback: Better): Better => {
  const s = str(v).trim().toLowerCase();
  if (/^(higher|up|more|increase|greater|high|bigger)/.test(s)) return 'higher';
  if (/^(lower|down|less|decrease|smaller|low|fewer)/.test(s)) return 'lower';
  if (/^(neither|none|either|no|neutral)/.test(s)) return 'neither';
  return fallback;
};

const VERDICT: Record<Verdict, { tone: Tone; icon: typeof CircleCheck }> = {
  better: { tone: 'good', icon: CircleCheck },
  worse: { tone: 'bad', icon: CircleX },
  noise: { tone: 'neutral', icon: CircleMinus },
  up: { tone: 'info', icon: ArrowUp },
  down: { tone: 'info', icon: ArrowDown },
  untested: { tone: 'neutral', icon: CircleHelp },
};
const verdictWord = (v: Verdict) => ({ better: tr('Better'), worse: tr('Worse'), noise: tr('Within noise'), up: tr('Higher'), down: tr('Lower'), untested: tr('No interval') })[v];

/** Decimals that keep about three figures: 1,282 · 12.8 · 1.28 · 0.128. */
const digitsOf = (n: number) => (Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : Math.abs(n) >= 1 ? 2 : 3);
const plain = (n: number) => fmtNum(n, { maximumFractionDigits: digitsOf(n) });
const signed = (n: number | null, unit: string) => (n === null ? '—' : `${n > 0 ? '+' : ''}${withUnit(n, unit, '', { maximumFractionDigits: digitsOf(n) })}`);

export function Effects({ data }: { data: Data }) {
  const log = /log|ratio/i.test(str(data.scale));
  const level = num(data.level ?? data.confidence);
  const z = zForLevel(level);
  const levelText = fmtNum(level === null ? 95 : level <= 1 ? level * 100 : level, { maximumFractionDigits: 1 });
  const defaultBetter = betterOf(data.better, 'neither');
  const baseUnit = str(data.unit);
  const listed = arr(data.rows ?? data.effects ?? data.estimates ?? data.studies).filter((r) => isObj(r));
  const pairs = listed.length > 0 && listed.every((r) => num(r.before) !== null && num(r.after) !== null);
  const units = new Set(listed.map((r) => str(r.unit) || baseUnit));
  const [pick, setPick] = useKept<'' | 'estimate' | 'percent'>('plot', '');
  // Metrics in different units go on one axis as % change; a pair of values can always be plotted that way.
  const wantPercent = !log && pairs && (pick ? pick === 'percent' : /percent|%/i.test(str(data.plot)) || units.size > 1);
  const zero = log ? num(data.zero ?? data.null) ?? 1 : wantPercent ? 0 : num(data.zero ?? data.null) ?? 0;

  const { rows, pooledRow } = useMemo(() => {
    const worked = listed.map((r) => {
      const w = workRow({ estimate: num(r.estimate ?? r.effect ?? r.diff ?? r.difference ?? r.coefficient ?? r.value), low: num(r.low ?? r.lower ?? r.ci_low ?? r.lo), high: num(r.high ?? r.upper ?? r.ci_high ?? r.hi), se: num(r.se ?? r.stderr ?? r.std_error), before: num(r.before), after: num(r.after) }, z, log);
      return { r, w };
    });
    const doPool = yes(data.pool) || /fixed|pool/i.test(str(data.pool));
    const p = doPool ? pool(worked.map(({ w }) => ({ estimate: w.estimate ?? NaN, se: w.se ?? 0 })), z, log) : null;
    const given = worked.map(({ r }) => num(r.weight));
    const givenTotal = given.reduce<number>((a, b) => a + (b ?? 0), 0);
    const out: Row[] = worked.map(({ r, w }, i) => {
      // In % change, the interval is the interval of the change as a share of |before|.
      const k = wantPercent && num(r.before) ? 100 / Math.abs(num(r.before) as number) : null;
      const scale = (x: number | null) => (x === null ? null : k !== null ? x * k : x);
      let estimate = w.estimate;
      let low = w.low;
      let high = w.high;
      if (wantPercent) {
        estimate = w.percent ?? scale(w.estimate);
        low = scale(w.low);
        high = scale(w.high);
        if (k === null || (w.low === null && w.high === null)) low = high = null;
      }
      const better = betterOf(r.better, defaultBetter);
      const unit = wantPercent ? '%' : str(r.unit) || baseUnit;
      return {
        label: textOf(r, 'label', 'name', 'metric', 'study') || `${tr('Row')} ${i + 1}`,
        url: str(r.url ?? r.link),
        note: str(r.note),
        unit,
        better,
        estimate,
        low,
        high,
        before: num(r.before),
        after: num(r.after),
        change: w.change,
        percent: w.percent,
        weight: p ? p.shares[i] : given[i] !== null && givenTotal > 0 ? (given[i] as number) / givenTotal : null,
        pooled: yes(r.pooled) || yes(r.summary) || yes(r.overall),
        verdict: verdictOf(low, high, zero, better),
      };
    });
    const pr: Row | null = p
      ? { label: str(data.pooled_label) || tr('Pooled (fixed effect)'), url: '', note: '', unit: baseUnit, better: defaultBetter, estimate: p.estimate, low: p.low, high: p.high, before: null, after: null, change: null, percent: null, weight: null, pooled: true, verdict: verdictOf(p.low, p.high, zero, defaultBetter) }
      : null;
    return { rows: out, pooledRow: pr };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.rows, data.effects, data.estimates, data.studies, data.pool, data.better, data.unit, data.scale, data.level, data.confidence, wantPercent, zero, z, log]);

  const all = pooledRow ? [...rows, pooledRow] : rows;
  const [ref, width] = useWidth<HTMLDivElement>();
  const wide = width >= 560;
  const axis = useMemo(() => {
    const vs = all.flatMap((r) => [r.low, r.high, r.estimate].filter((v): v is number => v !== null));
    return axisOf(vs, zero, log);
  }, [all, zero, log]);
  const ticks = useMemo(() => {
    if (log) return logTicks(axis.lo, axis.hi).filter((t) => axis.at(t) >= 0.03 && axis.at(t) <= 0.97 && Math.abs(axis.at(t) - axis.at(zero)) > 0.1);
    const t = niceTicks(axis.lo, axis.hi, wide ? 6 : 5).filter((v) => axis.at(v) >= 0.04 && axis.at(v) <= 0.96 && Math.abs(axis.at(v) - axis.at(zero)) > 0.1);
    return t;
  }, [axis, log, wide, zero]);
  const maxShare = Math.max(0, ...all.map((r) => r.weight ?? 0));
  const counts = tally(all.filter((r) => !r.pooled).map((r) => r.verdict));
  const dirs = new Set(all.filter((r) => !r.pooled && r.verdict !== 'untested').map((r) => r.better));
  const oneDir = dirs.size === 1 ? [...dirs][0] : null;
  const axisUnit = wantPercent ? '%' : baseUnit;
  const tickText = (v: number) => withUnit(v, /^[%°]/.test(axisUnit) ? axisUnit : '', '', { maximumFractionDigits: 3 });
  const zeroAt = axis.at(zero) * 100;
  const hasWeights = all.some((r) => r.weight !== null);

  const lane = (r: Row) => {
    const tone = VERDICT[r.verdict].tone;
    const fill = TONE_FILL[tone];
    const lo = r.low !== null ? axis.at(r.low) * 100 : null;
    const hi = r.high !== null ? axis.at(r.high) * 100 : null;
    const at = r.estimate !== null ? axis.at(r.estimate) * 100 : null;
    const side = r.weight !== null && maxShare > 0 ? 8 + 8 * Math.sqrt(r.weight / maxShare) : 9;
    return (
      <div className="relative mx-3 h-9" aria-hidden>
        <div className="absolute inset-y-0 w-px border-l border-dashed border-fg-3/60" style={{ left: `${zeroAt}%` }} />
        {lo !== null && hi !== null && !r.pooled && <div className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded-full" style={{ left: `${lo}%`, width: `${Math.max(0.4, hi - lo)}%`, background: fill }} />}
        {lo !== null && hi !== null && !r.pooled && (
          <>
            <div className="absolute top-1/2 h-2.5 w-0.5 -translate-y-1/2" style={{ left: `${lo}%`, background: fill }} />
            <div className="absolute top-1/2 h-2.5 w-0.5 -translate-y-1/2" style={{ left: `calc(${hi}% - 2px)`, background: fill }} />
          </>
        )}
        {r.pooled && lo !== null && hi !== null && at !== null && <div className="absolute top-1/2 h-4 -translate-y-1/2" style={{ left: `${lo}%`, width: `${Math.max(1, hi - lo)}%`, background: fill, clipPath: `polygon(0 50%, ${(at - lo) / Math.max(0.01, hi - lo) * 100}% 0, 100% 50%, ${(at - lo) / Math.max(0.01, hi - lo) * 100}% 100%)` }} />}
        {!r.pooled && at !== null && <div className={cx('absolute top-1/2 -translate-x-1/2 -translate-y-1/2 border-2 border-panel', r.weight !== null ? 'rounded-[2px]' : 'rounded-full')} style={{ left: `${at}%`, width: side, height: side, background: fill }} />}
      </div>
    );
  };

  const numbers = (r: Row) => (
    <div className="min-w-0 text-[12.5px] tabular-nums">
      <div className="break-words">
        <span className="font-semibold">{r.estimate === null ? '—' : signed(r.estimate, r.unit)}</span>
        {r.low !== null && r.high !== null && (
          <span className="text-fg-3">
            {' '}
            [{plain(r.low)}, {plain(r.high)}]
          </span>
        )}
      </div>
      {!wantPercent && r.before !== null && r.after !== null && (
        <div className="text-fg-3">
          {withUnit(r.before, r.unit)} → {withUnit(r.after, r.unit)}
          {r.percent !== null && <> ({signed(r.percent, '%')})</>}
        </div>
      )}
      {wantPercent && r.before !== null && r.after !== null && (
        <div className="text-fg-3">
          {plain(r.before)} → {plain(r.after)}
          {r.unit === '%' && unitOf(listed, r.label, baseUnit) ? ` ${unitOf(listed, r.label, baseUnit)}` : ''}
        </div>
      )}
      {r.weight !== null && !r.pooled && (
        <div className="text-fg-3">
          {tr('Weight')} {fmtNum(r.weight * 100, { maximumFractionDigits: 1 })}%
        </div>
      )}
    </div>
  );

  const verdictChip = (r: Row) => {
    const v = VERDICT[r.verdict];
    const Icon = v.icon;
    return (
      <Chip tone={v.tone} className="shrink-0">
        <Icon size={12} aria-hidden />
        {verdictWord(r.verdict)}
      </Chip>
    );
  };

  const labelOf = (r: Row) => (
    <div className="min-w-0">
      <div className={cx('text-[13.5px] leading-snug break-words', r.pooled ? 'font-semibold' : 'font-medium')} translate="no">
        {r.url ? <NameLink url={r.url}>{r.label}</NameLink> : r.label}
      </div>
      {r.note && (
        <div className="text-[12px] break-words text-fg-3" translate="no">
          {r.note}
        </div>
      )}
    </div>
  );

  return (
    <Card>
      <Head
        title={data.title}
        sub={data.subtitle ?? data.sub}
        aside={
          pairs && !log ? (
            <Seg
              size="sm"
              options={[
                { value: 'estimate', label: trIn('data', 'Change') },
                { value: 'percent', label: tr('% change') },
              ]}
              value={wantPercent ? 'percent' : 'estimate'}
              onChange={setPick}
            />
          ) : undefined
        }
      />
      {all.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {(['better', 'worse', 'noise', 'up', 'down'] as Verdict[]).filter((v) => counts[v] > 0).map((v) => (
            <Chip key={v} tone={VERDICT[v].tone}>
              {fmtNum(counts[v])} {verdictWord(v).toLowerCase()}
            </Chip>
          ))}
          <span className="text-[12px] text-fg-3">
            {levelText}% {tr('interval')}
            {str(data.measure) ? ` · ${str(data.measure)}` : ''}
          </span>
        </div>
      )}
      <div ref={ref}>
        {wide && all.length > 0 && (
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_6.5rem] items-end gap-x-3 border-b border-line pb-1 text-[11.5px] font-medium text-fg-3">
            <span>{str(data.row_label) || tr('Row')}</span>
            <span className="text-center">{str(data.measure)}</span>
            <span>
              {tr('Estimate')} [{levelText}%]
            </span>
            <span>{tr('Verdict')}</span>
          </div>
        )}
        {all.map((r, i) =>
          wide ? (
            <div key={i} className={cx('grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_6.5rem] items-center gap-x-3 border-b border-line/60 py-1', r.pooled && 'bg-bg-1/60')}>
              {labelOf(r)}
              {lane(r)}
              {numbers(r)}
              <div>
                {verdictChip(r)}
              </div>
            </div>
          ) : (
            <div key={i} className={cx('border-b border-line/60 py-2', r.pooled && 'bg-bg-1/60')}>
              <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                <div className="min-w-0 grow basis-40">
                  {labelOf(r)}
                </div>
                {verdictChip(r)}
              </div>
              {lane(r)}
              {numbers(r)}
            </div>
          ),
        )}
        {all.length > 0 && (
          <div className={cx('grid items-start gap-x-3', wide ? 'grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_6.5rem]' : 'grid-cols-1')}>
            {wide && <span />}
            <div className="relative mx-3 mt-1 h-10 text-[11.5px] text-fg-3" aria-hidden>
              <div className="absolute inset-x-0 top-0 border-t border-line" />
              {ticks.map((t) => (
                <span key={t} className="absolute top-1 -translate-x-1/2 tabular-nums" style={{ left: `${axis.at(t) * 100}%` }}>
                  {tickText(t)}
                </span>
              ))}
              <span className="absolute top-1 -translate-x-1/2 font-medium text-fg-2 tabular-nums" style={{ left: `${zeroAt}%` }}>
                {tickText(zero)}
              </span>
              {oneDir ? (
                <>
                  <span className="absolute bottom-0 left-0">← {oneDir === 'higher' ? tr('worse') : tr('better')}</span>
                  <span className="absolute right-0 bottom-0">{oneDir === 'higher' ? tr('better') : tr('worse')} →</span>
                </>
              ) : (
                <span className="absolute bottom-0 -translate-x-1/2 text-center whitespace-nowrap" style={{ left: `${Math.min(80, Math.max(20, zeroAt))}%` }}>
                  {tr('no effect')}
                </span>
              )}
            </div>
            {wide && <span />}
            {wide && <span />}
          </div>
        )}
      </div>
      {hasWeights && <div className="mt-1 text-[11.5px] text-fg-3">{tr('Square size shows each study’s weight.')}</div>}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

/** A row's own unit, for its before/after values when they are drawn as % change. */
function unitOf(rows: Data[], label: string, base: string): string {
  const r = rows.find((x) => textOf(x, 'label', 'name', 'metric', 'study') === label);
  return str(r?.unit) || base;
}
