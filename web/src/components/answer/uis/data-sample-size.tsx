// The answer UI for sample size and power: how many people a test of two rates or two means, or a survey, needs. The
// maths is power-math.ts; every input changes everything at once. shared/answer-ui/data.ts has what it takes.
import { useId, useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { logTicks } from './effects-math';
import { daysFor, geometric, marginOf, nMeans, nProportions, nSurvey, rateAfter, weeksAndDays, type Needed, type Test } from './power-math';
import { fill } from './data-math';
import { niceTicks, useWidth } from '../charts';
import { Btn, Card, fmtNum, Head, Md, num, Seg, str, useKept, type Data } from '../kit';

type Mode = 'proportions' | 'means' | 'survey';

const modeOf = (v: unknown): Mode => (/mean|continuous|average/i.test(str(v)) ? 'means' : /survey|poll|margin|sample/i.test(str(v)) ? 'survey' : 'proportions');

/** A percentage the agent wrote as 12, "12%" or 0.12 (below 1, when it is not marked %), as the percent text a box shows. */
function percentText(v: unknown, fallback: string, fractionIf1 = true): string {
  const n = num(v);
  if (n === null) return fallback;
  const marked = typeof v === 'string' && v.includes('%');
  return String(+(fractionIf1 && !marked && n > 0 && n < 1 ? n * 100 : n).toPrecision(6));
}

const plainText = (v: unknown, fallback: string) => (num(v) === null ? fallback : String(num(v)));

function Field({ label, value, onChange, unit, hint, className }: { label: string; value: string; onChange: (v: string) => void; unit?: string; hint?: string; className?: string }) {
  const id = useId();
  const bad = value.trim() !== '' && num(value) === null;
  return (
    <div className={cx('min-w-0', className)}>
      <label htmlFor={id} className="mb-0.5 block text-[12px] leading-tight text-fg-3">
        {label}
      </label>
      <div className={cx('flex h-8 items-center gap-1 rounded-lg border bg-bg-1 px-2 focus-within:border-accent', bad ? 'border-err' : 'border-line')}>
        <input id={id} type="text" inputMode="decimal" value={value} aria-invalid={bad} onChange={(e) => onChange(e.target.value)} className="min-w-0 flex-1 bg-transparent text-[13.5px] font-semibold tabular-nums outline-none" />
        {unit && <span className="shrink-0 text-[12px] text-fg-3">{unit}</span>}
      </div>
      {hint && <div className="mt-0.5 text-[11.5px] leading-tight text-fg-3">{hint}</div>}
    </div>
  );
}

const pct1 = (x: number) => `${fmtNum(x * 100, { maximumFractionDigits: 2 })}%`;

export function SampleSize({ data }: { data: Data }) {
  const first = modeOf(data.mode ?? data.kind ?? data.type);
  const [mode, setMode] = useKept<Mode>('mode', first);
  const defaults: Record<string, string> = {
    baseline: percentText(data.baseline ?? data.baseline_rate, '10'),
    effect: plainText(data.effect ?? data.mde, '2'),
    kind: /rel/i.test(str(data.effect_type ?? data.mde_type)) ? 'relative' : 'absolute',
    sd: plainText(data.sd ?? data.std ?? data.standard_deviation, '10'),
    delta: plainText(data.difference ?? data.delta, '5'),
    alpha: percentText(data.alpha ?? data.significance, '5'),
    power: percentText(data.power, '80'),
    sides: str(data.sides ?? data.tails) === '1' || /one/i.test(str(data.sides ?? data.tails)) ? '1' : '2',
    ratio: plainText(data.ratio, '1'),
    perDay: plainText(data.per_day ?? data.visitors_per_day ?? data.daily, ''),
    confidence: percentText(data.confidence, '95'),
    margin: percentText(data.margin ?? data.margin_of_error, '5'),
    share: percentText(data.proportion ?? data.expected, '50'),
    population: plainText(data.population, ''),
    responses: plainText(data.responses ?? data.n, ''),
  };
  const [mine, setMine] = useKept<Record<string, string>>('v', {});
  const v = (k: string) => mine[k] ?? defaults[k];
  const set = (k: string) => (x: string) => setMine((m) => ({ ...m, [k]: x }));
  const changed = Object.keys(mine).length > 0;
  const unit = str(data.unit) || tr('people');

  const alpha = (num(v('alpha')) ?? NaN) / 100;
  const power = (num(v('power')) ?? NaN) / 100;
  const sides: 1 | 2 = v('sides') === '1' ? 1 : 2;
  const ratio = num(v('ratio')) ?? NaN;
  const test: Test = { alpha, power, sides, ratio };
  const perDay = num(v('perDay'));

  const calc = useMemo(() => {
    const at = (effect: number): Needed | null => {
      if (mode === 'proportions') {
        const p1 = (num(v('baseline')) ?? NaN) / 100;
        const k = v('kind') === 'relative' ? 'relative' : 'absolute';
        return nProportions(p1, rateAfter(p1, effect / 100, k), test);
      }
      return nMeans(num(v('sd')) ?? NaN, effect, test);
    };
    return { at };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, mine, data]);

  let needed: Needed | null = null;
  let survey: ReturnType<typeof nSurvey> = null;
  const conf = (num(v('confidence')) ?? NaN) / 100;
  const marginNow = (num(v('margin')) ?? NaN) / 100;
  const share = (num(v('share')) ?? NaN) / 100;
  const population = num(v('population'));
  const effectNow = mode === 'proportions' ? num(v('effect')) : num(v('delta'));
  if (mode === 'survey') survey = nSurvey(conf, marginNow, share, population);
  else if (effectNow !== null) needed = calc.at(effectNow);
  const days = needed ? daysFor(needed.total, perDay) : null;
  const responses = num(v('responses'));
  const moe = mode === 'survey' && responses ? marginOf(conf, responses, share, population) : null;

  // n against the effect: from a third of it to three times it.
  const curve = useMemo(() => {
    if (mode === 'survey') {
      if (!(marginNow > 0)) return [];
      return geometric(Math.max(0.002, marginNow / 3), Math.min(0.5, marginNow * 3), 28).map((m) => ({ x: m * 100, n: nSurvey(conf, m, share, population)?.n ?? null }));
    }
    if (!effectNow || effectNow <= 0) return [];
    return geometric(effectNow / 3, effectNow * 3, 28).map((e) => ({ x: e, n: calc.at(e)?.n1 ?? null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, mine, data, calc]);
  const nowN = mode === 'survey' ? survey?.n ?? null : needed?.n1 ?? null;
  const nowX = mode === 'survey' ? marginNow * 100 : effectNow;
  const half = mode === 'survey' ? nSurvey(conf, marginNow / 2, share, population)?.n ?? null : effectNow ? calc.at(effectNow / 2)?.n1 ?? null : null;
  const double = mode === 'survey' ? nSurvey(conf, Math.min(0.49, marginNow * 2), share, population)?.n ?? null : effectNow ? calc.at(effectNow * 2)?.n1 ?? null : null;

  const [ref, width] = useWidth<HTMLDivElement>();
  const days_ = days === null ? null : weeksAndDays(days);
  const xName = mode === 'survey' ? tr('Margin of error (±%)') : mode === 'means' ? tr('Difference to detect') : v('kind') === 'relative' ? tr('Relative change (%)') : tr('Change (points)');

  const problem = (() => {
    if (mode === 'survey') return survey ? '' : tr('Check the confidence (50–99.9%), the margin (above 0) and the share (between 0 and 100%).');
    if (needed) return '';
    if (!(alpha > 0 && alpha < 1) || !(power > 0 && power < 1)) return tr('The significance and the power are percentages between 0 and 100.');
    if (!(ratio > 0)) return tr('The ratio of the group sizes must be above 0.');
    if (mode === 'proportions') return tr('The baseline and the rate after the change must both be between 0% and 100%, and differ.');
    return tr('Give a standard deviation and a difference above 0.');
  })();

  return (
    <Card>
      <Head
        title={data.title}
        sub={data.subtitle ?? data.sub}
        aside={
          <Seg
            size="sm"
            options={[
              { value: 'proportions', label: tr('Two rates') },
              { value: 'means', label: tr('Two means') },
              { value: 'survey', label: tr('Survey') },
            ]}
            value={mode}
            onChange={setMode}
          />
        }
      />
      <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 @md:grid-cols-3">
        {mode === 'proportions' && (
          <>
            <Field label={tr('Baseline rate')} value={v('baseline')} onChange={set('baseline')} unit="%" />
            <Field label={v('kind') === 'relative' ? tr('Smallest relative change to detect') : tr('Smallest change to detect')} value={v('effect')} onChange={set('effect')} unit={v('kind') === 'relative' ? '%' : tr('points')} />
            <div className="col-span-2 @md:col-span-1">
              <div className="mb-0.5 text-[12px] leading-tight text-fg-3">{tr('The change is')}</div>
              <Seg
                size="sm"
                options={[
                  { value: 'absolute', label: tr('Absolute') },
                  { value: 'relative', label: tr('Relative') },
                ]}
                value={v('kind')}
                onChange={set('kind')}
              />
            </div>
          </>
        )}
        {mode === 'means' && (
          <>
            <Field label={tr('Standard deviation')} value={v('sd')} onChange={set('sd')} />
            <Field label={tr('Difference to detect')} value={v('delta')} onChange={set('delta')} />
          </>
        )}
        {mode !== 'survey' && (
          <>
            <Field label={tr('Significance level α')} value={v('alpha')} onChange={set('alpha')} unit="%" />
            <Field label={tr('Power')} value={v('power')} onChange={set('power')} unit="%" />
            <div>
              <div className="mb-0.5 text-[12px] leading-tight text-fg-3">{tr('Test')}</div>
              <Seg
                size="sm"
                options={[
                  { value: '2', label: tr('Two-sided') },
                  { value: '1', label: tr('One-sided') },
                ]}
                value={v('sides')}
                onChange={set('sides')}
              />
            </div>
            <Field label={tr('Second group’s size ÷ first’s')} value={v('ratio')} onChange={set('ratio')} />
            <Field label={tr('Arriving a day, in total')} value={v('perDay')} onChange={set('perDay')} unit={unit} />
          </>
        )}
        {mode === 'survey' && (
          <>
            <div className="col-span-2 @md:col-span-1">
              <div className="mb-0.5 text-[12px] leading-tight text-fg-3">{tr('Confidence')}</div>
              <Seg
                size="sm"
                options={[
                  { value: '90', label: '90%' },
                  { value: '95', label: '95%' },
                  { value: '99', label: '99%' },
                ]}
                value={['90', '95', '99'].includes(v('confidence')) ? v('confidence') : ''}
                onChange={set('confidence')}
              />
            </div>
            <Field label={tr('Margin of error (±)')} value={v('margin')} onChange={set('margin')} unit="%" />
            <Field label={tr('Share you expect')} value={v('share')} onChange={set('share')} unit="%" hint={tr('50% is the safest guess')} />
            <Field label={tr('Whole population (optional)')} value={v('population')} onChange={set('population')} unit={unit} />
            <Field label={tr('Responses you have (optional)')} value={v('responses')} onChange={set('responses')} />
          </>
        )}
      </div>
      {changed && (
        <div className="mt-2">
          <Btn icon={<RotateCcw size={13} />} onClick={() => setMine({})}>
            {tr('Reset')}
          </Btn>
        </div>
      )}

      <div className="mt-3 rounded-xl bg-bg-1 px-3.5 py-3" aria-live="polite">
        {mode !== 'survey' && needed ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-[28px] leading-none font-semibold tracking-tight tabular-nums">{fmtNum(needed.n1)}</span>
              <span className="text-[13px] text-fg-2">{ratio === 1 ? tr('in each group') : tr('in the first group')}</span>
              {ratio !== 1 && (
                <span className="text-[13px] text-fg-2">
                  + <span className="font-semibold tabular-nums">{fmtNum(needed.n2)}</span> {tr('in the second')}
                </span>
              )}
            </div>
            <div className="mt-1 text-[13px] text-fg-2">
              <span className="font-semibold tabular-nums">{fmtNum(needed.total)}</span> {unit} {tr('in total')}
              {days_ && days !== null && (
                <>
                  {' · '}
                  {fill(tr('about {0} days'), fmtNum(days))}
                  {days_.weeks > 0 && days > 13 ? ` (${fill(tr('{0} weeks'), fmtNum(Math.round((days / 7) * 10) / 10))})` : ''}
                </>
              )}
            </div>
            <div className="mt-1.5 text-[12.5px] text-fg-3">
              {mode === 'proportions'
                ? fill(tr('To tell {0} from {1} with {2} power at {3} significance.'), pct1((num(v('baseline')) ?? 0) / 100), pct1(rateAfter((num(v('baseline')) ?? 0) / 100, (effectNow ?? 0) / 100, v('kind') === 'relative' ? 'relative' : 'absolute')), pct1(power), pct1(alpha))
                : fill(tr('To detect a difference of {0} when the standard deviation is {1}, with {2} power at {3} significance.'), fmtNum(effectNow), fmtNum(num(v('sd'))), pct1(power), pct1(alpha))}{' '}
              {sides === 1 ? tr('One-sided.') : tr('Two-sided.')}
            </div>
          </>
        ) : mode === 'survey' && survey ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-[28px] leading-none font-semibold tracking-tight tabular-nums">{fmtNum(survey.n)}</span>
              <span className="text-[13px] text-fg-2">{tr('responses')}</span>
            </div>
            <div className="mt-1.5 text-[12.5px] text-fg-3">
              {fill(tr('For a margin of error of ±{0} at {1} confidence, if about {2} of people answer yes.'), pct1(marginNow), pct1(conf), pct1(share))}
              {population && population > 1 && survey.n < survey.infinite ? ` ${fill(tr('A population of {0} needs fewer than the {1} an unlimited one does.'), fmtNum(population), fmtNum(survey.infinite))}` : ''}
            </div>
            {moe !== null && responses && (
              <div className="mt-1 text-[13px] text-fg-2">
                {fill(tr('Your {0} responses give a margin of ±{1}.'), fmtNum(responses), pct1(moe))}
              </div>
            )}
          </>
        ) : (
          <div className="text-[13px] text-warn">{problem}</div>
        )}
      </div>

      {curve.some((c) => c.n !== null) && nowN !== null && nowX !== null && (
        <div ref={ref} className="mt-3">
          <div className="mb-0.5 text-[12px] text-fg-3">
            {mode === 'survey' ? tr('Responses needed against the margin of error') : mode === 'proportions' ? tr('People per group against the change to detect') : tr('People per group against the difference to detect')}
          </div>
          {width > 0 && <Curve width={width} points={curve} now={{ x: nowX, n: nowN }} xName={xName} />}
          {half !== null && double !== null && (
            <div className="mt-1 text-[12.5px] text-fg-2">
              {mode === 'survey' ? fill(tr('Half the margin: {0}. Double it: {1}.'), fmtNum(half), fmtNum(double)) : fill(tr('Half that effect needs {0} per group; twice it, {1}.'), fmtNum(half), fmtNum(double))}
            </div>
          )}
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
      <div className="mt-2 text-[11.5px] text-fg-3">{mode === 'survey' ? tr('Normal approximation, with the finite-population correction.') : tr('Normal approximation; a t-test needs a person or two more at small sizes.')}</div>
    </Card>
  );
}

/** n against the effect, on a logarithmic n axis, with the current setting marked. */
function Curve({ width, points, now, xName }: { width: number; points: { x: number; n: number | null }[]; now: { x: number; n: number }; xName: string }) {
  const m = { l: 44, r: 12, t: 10, b: 36 };
  const h = 150;
  const pts = points.filter((p): p is { x: number; n: number } => p.n !== null && p.n > 0);
  if (pts.length < 2) return null;
  const xs = pts.map((p) => p.x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const lo = Math.min(...pts.map((p) => p.n), now.n);
  const hi = Math.max(...pts.map((p) => p.n), now.n);
  const ly0 = Math.log(lo) - 0.08 * (Math.log(hi) - Math.log(lo) || 1);
  const ly1 = Math.log(hi) + 0.08 * (Math.log(hi) - Math.log(lo) || 1);
  const sx = (x: number) => m.l + ((x - x0) / (x1 - x0 || 1)) * (width - m.l - m.r);
  const sy = (n: number) => m.t + (1 - (Math.log(n) - ly0) / (ly1 - ly0)) * (h - m.t - m.b);
  const yt = logTicks(Math.exp(ly0), Math.exp(ly1));
  const xt = niceTicks(x0, x1, Math.max(3, Math.floor(width / 80))).filter((t) => t >= x0 - 1e-9 && t <= x1 + 1e-9);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(p.n).toFixed(1)}`).join(' ');
  const cx0 = sx(Math.min(x1, Math.max(x0, now.x)));
  const label = fmtNum(now.n);
  const flip = cx0 > width * 0.6;
  return (
    <svg width={width} height={h} className="block max-w-full" role="img" aria-label={xName}>
      {yt.map((t) => (
        <g key={t}>
          <line x1={m.l} x2={width - m.r} y1={sy(t)} y2={sy(t)} stroke="var(--line)" />
          <text x={m.l - 6} y={sy(t)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--fg-3)" className="tabular-nums">
            {fmtNum(t, { notation: t >= 10000 ? 'compact' : 'standard' })}
          </text>
        </g>
      ))}
      {xt.map((t) => (
        <text key={t} x={sx(t)} y={h - m.b + 14} textAnchor="middle" fontSize={11} fill="var(--fg-3)" className="tabular-nums">
          {fmtNum(t, { maximumFractionDigits: 3 })}
        </text>
      ))}
      <text x={(m.l + width - m.r) / 2} y={h - 4} textAnchor="middle" fontSize={11} fill="var(--fg-3)">
        {xName}
      </text>
      <path d={d} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeLinejoin="round" />
      <line x1={cx0} x2={cx0} y1={sy(now.n)} y2={h - m.b} stroke="var(--viz-1)" strokeDasharray="3 3" opacity={0.6} />
      <circle cx={cx0} cy={sy(now.n)} r={5} fill="var(--viz-1)" stroke="var(--panel)" strokeWidth={2} />
      <text x={flip ? cx0 - 9 : cx0 + 9} y={sy(now.n) - 8} textAnchor={flip ? 'end' : 'start'} fontSize={11.5} fontWeight={600} fill="var(--fg)" style={{ paintOrder: 'stroke', stroke: 'var(--panel)', strokeWidth: 3 }}>
        {label}
      </text>
    </svg>
  );
}
