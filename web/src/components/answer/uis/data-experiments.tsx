// The answer UIs for experiments and surveys: a classifier's confusion matrix, an A/B test and answers on an agreement
// scale. Their numbers are worked out here from the counts (data-math.ts); shared/answer-ui/data.ts has what each takes.
import { useMemo, useState } from 'react';
import { CircleHelp, Equal, Trophy } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { niceTicks, useWidth } from '../charts';
import { arr, Card, Chip, fmtNum, Head, isObj, Md, NameLink, num, Seg, str, textOf, useAui, useKept, yes, type Data } from '../kit';
import { abTest, confusion, diverging, fill, likertRow, worstConfusion, type AbResult, type Arm, type LikertRow } from './data-math';

/** A share as a percentage with one decimal: 0.9123 as 91.2%. */
const share1 = (x: number | null) => (x === null ? '—' : `${fmtNum(x * 100, { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`);
const whole = (x: number) => `${fmtNum(x * 100, { maximumFractionDigits: x > 0 && x < 0.095 ? 1 : 0 })}%`;

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-bg-1 px-3 py-2">
      <div className="truncate text-[12px] text-fg-3">{label}</div>
      <div className="text-[19px] leading-tight font-semibold tracking-tight tabular-nums">{value}</div>
      {sub && <div className="truncate text-[11.5px] text-fg-3 tabular-nums">{sub}</div>}
    </div>
  );
}

// ---- a confusion matrix ---------------------------------------------------------------------------------------------

/** A cell's fill by its share of its true class: right answers on the first hue, mistakes on the second. */
function cellFill(share: number, right: boolean): string {
  if (!(share > 0)) return 'var(--bg-1)';
  const strength = right ? 8 + share * 50 : 10 + Math.sqrt(share) * 48;
  return `color-mix(in oklab, var(${right ? '--viz-1' : '--viz-2'}) ${Math.round(strength)}%, var(--panel))`;
}

export function ConfusionMatrix({ data }: { data: Data }) {
  const rows: number[][] = (Array.isArray(data.matrix) ? data.matrix : []).map((r: unknown) => (Array.isArray(r) ? r.map((v) => Math.max(0, num(v) ?? 0)) : []));
  const given = arr(data.classes ?? data.labels).map((c) => textOf(c, 'name', 'label'));
  const n = Math.min(20, Math.max(given.length, rows.length));
  const names = Array.from({ length: n }, (_, i) => given[i] || fill(tr('Class {0}'), String(i + 1)));
  const stats = useMemo(() => confusion(rows, n), [data.matrix, n]);
  const [mode, setMode] = useKept<'counts' | 'percent'>('mode', /percent|%|row/i.test(str(data.show)) ? 'percent' : 'counts');
  const [picked, setPicked] = useState<{ r: number; c: number } | null>(null);
  // Many classes, or long names: the columns go by number, which the rows spell out.
  const numbered = n > 12 || (n > 6 && names.some((x) => x.length > 9)) || (n > 3 && names.some((x) => x.length > 16));
  const worst = worstConfusion(rows, n);
  const lowest = stats.classes.reduce((m, c, i) => (c.f1 !== null && (m < 0 || c.f1 < (stats.classes[m].f1 as number)) ? i : m), -1);
  const sel = picked && picked.r < n && picked.c < n ? picked : null;
  const sentence = (r: number, c: number) => {
    const count = rows[r]?.[c] ?? 0;
    const s = stats.classes[r];
    const p = stats.classes[c];
    const of = s.support ? share1(count / s.support) : '—';
    const among = p.predicted ? share1(count / p.predicted) : '—';
    return r === c
      ? fill(tr('{0} of the {1} that are {2} were predicted right: recall {3}, precision {4}.'), fmtNum(count), fmtNum(s.support), names[r], of, among)
      : fill(tr('{0} that are {1} were predicted as {2}: {3} of that class, {4} of all predicted as {2}.'), fmtNum(count), names[r], names[c], of, among);
  };
  return (
    <Card>
      <Head
        title={data.title}
        aside={
          n > 0 ? (
            <Seg
              size="sm"
              options={[
                { value: 'counts', label: tr('Counts') },
                { value: 'percent', label: tr('Row %') },
              ]}
              value={mode}
              onChange={setMode}
            />
          ) : undefined
        }
      />
      {stats.total > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2 @md:grid-cols-4">
          <Tile label={tr('Accuracy')} value={share1(stats.accuracy)} sub={fill(tr('{0} of {1} right'), fmtNum(stats.correct), fmtNum(stats.total))} />
          <Tile label={tr('Macro F1')} value={share1(stats.macro.f1)} sub={tr('every class alike')} />
          <Tile label={tr('Weighted F1')} value={share1(stats.weighted.f1)} sub={tr('by class size')} />
          <Tile label={tr('Classes')} value={fmtNum(n)} sub={fill(tr('{0} examples'), fmtNum(stats.total))} />
        </div>
      )}
      {n > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-[2px] text-[12.5px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-[1] bg-panel px-1 text-left align-bottom text-[11px] font-medium text-fg-3">{tr('True ↓')}</th>
                <th colSpan={n} className="pb-0.5 text-left text-[11px] font-medium text-fg-3">
                  {tr('Predicted →')}
                </th>
              </tr>
              <tr>
                <th className="sticky left-0 z-[1] bg-panel" />
                {names.map((c, i) => (
                  <th key={i} scope="col" title={c} className="px-1 pb-1 text-center align-bottom text-[12px] leading-tight font-medium text-fg-2">
                    <span className="mx-auto line-clamp-2 max-w-[7rem] break-words">{numbered ? fmtNum(i + 1) : c}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {names.map((name, r) => (
                <tr key={r}>
                  <th scope="row" title={name} className="sticky left-0 z-[1] max-w-[8.5rem] min-w-[4.5rem] bg-panel py-0.5 pr-2 pl-1 text-left text-[12px] leading-tight font-medium text-fg-2">
                    <span className="line-clamp-2 break-words">
                      {numbered && <span className="mr-1 text-fg-3 tabular-nums">{fmtNum(r + 1)}</span>}
                      {name}
                    </span>
                  </th>
                  {names.map((_, c) => {
                    const count = rows[r]?.[c] ?? 0;
                    const share = stats.classes[r].support ? count / stats.classes[r].support : 0;
                    const on = sel?.r === r && sel.c === c;
                    return (
                      <td key={c} className="p-0">
                        <button
                          type="button"
                          onClick={() => setPicked(on ? null : { r, c })}
                          aria-pressed={on}
                          aria-label={`${name} → ${names[c]}: ${fmtNum(count)}`}
                          title={`${name} → ${names[c]}`}
                          className={cx('block h-10 w-full min-w-[2.75rem] rounded-md px-1 text-center tabular-nums outline-offset-1', r === c ? 'font-semibold text-fg' : count ? 'text-fg' : 'text-fg-3', on && 'outline-2 outline-accent')}
                          style={{ background: cellFill(share, r === c), boxShadow: r === c ? 'inset 0 0 0 1.5px var(--viz-1)' : undefined }}
                        >
                          {mode === 'percent' ? (stats.classes[r].support ? whole(share) : '—') : fmtNum(count)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {n > 0 && (
        <div className="mt-1.5 min-h-5 text-[12.5px] text-fg-2" aria-live="polite">
          {sel ? (
            <span translate="no">{sentence(sel.r, sel.c)}</span>
          ) : worst ? (
            <span>
              <span className="text-fg-3">{tr('Most confused:')} </span>
              <span translate="no">{fill(tr('{0} predicted as {1} ({2} times)'), names[worst.truth], names[worst.predicted], fmtNum(worst.count))}</span>
            </span>
          ) : null}
        </div>
      )}
      {stats.total > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-line text-fg-3">
                <th className="py-1 pr-2 text-left font-medium">{tr('Class')}</th>
                <th className="px-1.5 py-1 text-right font-medium">{tr('Precision')}</th>
                <th className="px-1.5 py-1 text-right font-medium">{tr('Recall')}</th>
                <th className="px-1.5 py-1 text-right font-medium">F1</th>
                <th className="py-1 pl-1.5 text-right font-medium">{tr('Support')}</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {stats.classes.map((c, i) => (
                <tr key={i} className="border-b border-line/60">
                  <th scope="row" className="py-1 pr-2 text-left font-medium break-words text-fg">
                    {names[i]}
                  </th>
                  <td className="px-1.5 py-1 text-right">{share1(c.precision)}</td>
                  <td className="px-1.5 py-1 text-right">{share1(c.recall)}</td>
                  <td className={cx('px-1.5 py-1 text-right font-semibold', n > 2 && i === lowest && 'text-warn')} title={n > 2 && i === lowest ? tr('The weakest class') : undefined}>
                    {share1(c.f1)}
                  </td>
                  <td className="py-1 pl-1.5 text-right text-fg-2">{fmtNum(c.support)}</td>
                </tr>
              ))}
              {[
                { label: tr('Macro average'), a: stats.macro },
                { label: tr('Weighted average'), a: stats.weighted },
              ].map(({ label, a }) => (
                <tr key={label} className="text-fg-2">
                  <th scope="row" className="py-1 pr-2 text-left font-medium text-fg-3">
                    {label}
                  </th>
                  <td className="px-1.5 py-1 text-right">{share1(a.precision)}</td>
                  <td className="px-1.5 py-1 text-right">{share1(a.recall)}</td>
                  <td className="px-1.5 py-1 text-right">{share1(a.f1)}</td>
                  <td className="py-1 pl-1.5 text-right">{fmtNum(stats.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

// ---- an A/B test ------------------------------------------------------------------------------------------------------

const pText = (p: number | null) => (p === null ? '—' : p < 0.001 ? 'p < 0.001' : `p = ${fmtNum(p, { maximumSignificantDigits: 2, maximumFractionDigits: 4 })}`);
const signed = (x: number) => (!Number.isFinite(x) ? '∞' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${fmtNum(Math.abs(x) * 100, { maximumFractionDigits: Math.abs(x) < 0.0995 ? 1 : 0 })}%`);
const rateText = (x: number | null) => (x === null ? '—' : `${fmtNum(x * 100, { maximumFractionDigits: x < 0.0995 ? 2 : 1, minimumFractionDigits: x < 0.0995 ? 2 : 1 })}%`);
const pointsText = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${fmtNum(Math.abs(d) * 100, { maximumFractionDigits: 2 })}`;

type Variant = Arm & { name: string; note: string; url: string; control: boolean };

function verdictOf(r: AbResult, v: Variant[]): { tone: 'good' | 'info' | 'neutral'; title: string; text: string } {
  const arm = (i: number) => r.arms[i];
  const name = (i: number) => v[i].name;
  if (r.winner !== null && r.winner !== r.control) {
    const a = arm(r.winner);
    const others = r.better.length - 1;
    const lift = a.lift === null ? '' : signed(a.lift);
    const text = [lift ? fill(tr('{0} over {1} ({2}).'), lift, name(r.control), pText(a.p)) : fill(tr('Clearly above {0} ({1}).'), name(r.control), pText(a.p))];
    if (others > 0) text.push(fill(tr('{0} others also beat the control: this one has the highest rate.'), fmtNum(others)));
    return { tone: 'good', title: fill(tr('{0} wins'), name(r.winner)), text: text.join(' ') };
  }
  if (r.winner === r.control && r.comparisons > 0) return { tone: 'info', title: fill(tr('Keep {0}'), name(r.control)), text: r.comparisons === 1 ? tr('The variant does clearly worse than the control.') : tr('Every variant does clearly worse than the control.') };
  const text: string[] = [];
  if (r.lead) {
    const a = arm(r.lead.i);
    if (a.lift !== null && a.lift > 0) text.push(fill(tr('{0} is ahead ({1}, {2}), but that could be chance.'), name(r.lead.i), signed(a.lift), pText(a.p)));
    else text.push(fill(tr('No variant is clearly different from {0}.'), name(r.control)));
    if (r.lead.needed !== null && r.lead.needed > Math.max(v[r.lead.i].visitors, v[r.control].visitors)) text.push(fill(tr('A difference this size would take about {0} in each to show reliably (80% power).'), fmtNum(r.lead.needed, { maximumSignificantDigits: 3 })));
  } else if (r.worse.length) text.push(tr('No variant beats the control.'));
  for (const i of r.worse) text.push(fill(tr('{0} does clearly worse.'), name(i)));
  return { tone: 'neutral', title: tr('No clear winner yet'), text: text.join(' ') };
}

export function AbTest({ data, done }: { data: Data; done: boolean }) {
  const variants: Variant[] = arr(data.variants ?? data.arms)
    .filter(isObj)
    .slice(0, 8)
    .map((o, i) => ({
      name: textOf(o, 'name', 'label', 'title') || fill(tr('Variant {0}'), String(i + 1)),
      visitors: num(o.visitors ?? o.users ?? o.total ?? o.n) ?? 0,
      conversions: num(o.conversions ?? o.converted ?? o.successes) ?? -1,
      note: str(o.note),
      url: str(o.url),
      control: yes(o.control) || yes(o.baseline),
    }));
  const control = Math.max(0, variants.findIndex((v) => v.control));
  const asked = num(data.confidence);
  const start = asked === null ? 95 : Math.round((asked <= 1 ? asked * 100 : asked));
  const [level, setLevel] = useKept<number>('confidence', [90, 95, 99].includes(start) ? start : 95);
  const result = abTest(variants, control, level / 100);
  const unit = str(data.unit) || tr('visitors');
  const ends = result.arms.flatMap((a) => (a.interval ? a.interval : []));
  const lo = ends.length ? Math.min(...ends) : 0;
  const hi = ends.length ? Math.max(...ends) : 1;
  const pad = (hi - lo) * 0.08 || 0.01;
  const from = Math.max(0, lo - pad);
  const to = Math.min(1, hi + pad);
  const [axisRef, axisW] = useWidth<HTMLDivElement>();
  const ticks = niceTicks(from * 100, to * 100, axisW && axisW < 400 ? 3 : 5).filter((t) => t >= from * 100 - 1e-9 && t <= to * 100 + 1e-9);
  const x = (r: number) => `${((r - from) / (to - from || 1)) * 100}%`;
  const verdict = done && result.comparisons > 0 ? verdictOf(result, variants) : null;
  const controlRate = result.arms[control]?.rate ?? null;
  const broken = done ? variants.filter((v) => !(v.visitors > 0) || v.conversions < 0 || v.conversions > v.visitors) : [];
  const Icon = verdict?.tone === 'good' ? Trophy : verdict?.tone === 'info' ? Equal : CircleHelp;
  return (
    <Card>
      <Head
        title={data.title}
        sub={str(data.metric) ? fill(tr('Converted: {0}'), str(data.metric)) : undefined}
        aside={
          variants.length > 0 ? (
            <Seg size="sm" options={[90, 95, 99].map((c) => ({ value: c, label: `${c}%` }))} value={level} onChange={setLevel} />
          ) : undefined
        }
      />
      {verdict && (
        <div className={cx('mb-3 flex gap-3 rounded-xl px-3.5 py-3', verdict.tone === 'good' ? 'bg-ok/12' : verdict.tone === 'info' ? 'bg-info/12' : 'bg-bg-1')}>
          <Icon size={18} className={cx('mt-0.5 shrink-0', verdict.tone === 'good' ? 'text-ok' : verdict.tone === 'info' ? 'text-info' : 'text-fg-3')} />
          <div className="min-w-0">
            <div className="font-semibold">{verdict.title}</div>
            {verdict.text && <div className="text-[13px] text-fg-2">{verdict.text}</div>}
          </div>
        </div>
      )}
      <div className="flex flex-col">
        {variants.map((v, i) => {
          const a = result.arms[i];
          const isControl = i === control;
          const color = a.clear > 0 ? 'var(--ok)' : a.clear < 0 ? 'var(--err)' : isControl ? 'var(--fg-3)' : 'var(--viz-1)';
          return (
            <div key={i} className="border-t border-line/70 py-2.5 first:border-t-0 first:pt-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold">
                      <NameLink url={v.url}>{v.name}</NameLink>
                    </span>
                    {isControl && <Chip>{tr('Control')}</Chip>}
                    {done && result.winner === i && (
                      <Chip tone="good">
                        <Trophy size={11} />
                        {tr('Winner')}
                      </Chip>
                    )}
                  </div>
                  {v.note && <Md text={v.note} inline className="text-[12.5px] text-fg-3" />}
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[19px] leading-tight font-semibold tracking-tight tabular-nums">{rateText(a.rate)}</div>
                  <div className="text-[11.5px] text-fg-3 tabular-nums">{a.rate === null ? '' : fill(tr('{0} of {1} {2}'), fmtNum(v.conversions), fmtNum(v.visitors), unit)}</div>
                </div>
              </div>
              <div className="relative mt-1 h-5" aria-hidden>
                <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
                {ticks.map((t) => (
                  <span key={t} className="absolute inset-y-0.5 w-px" style={{ left: x(t / 100), background: 'var(--viz-grid)' }} />
                ))}
                {controlRate !== null && <span className="absolute inset-y-0 w-0 border-l border-dashed border-fg-3" style={{ left: x(controlRate) }} />}
                {a.interval && <span className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full" style={{ left: x(a.interval[0]), width: `calc(${x(a.interval[1])} - ${x(a.interval[0])})`, background: `color-mix(in oklab, ${color} 42%, var(--panel))` }} />}
                {a.rate !== null && <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-panel" style={{ left: x(a.rate), background: color }} />}
              </div>
              {a.interval && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-fg-3 tabular-nums">
                  {isControl ? (
                    <span>{fill(tr('{0}% interval: {1} to {2}'), String(level), rateText(a.interval[0]), rateText(a.interval[1]))}</span>
                  ) : (
                    <>
                      <span>
                        {tr('Lift')} <b className={cx('font-semibold', a.clear > 0 ? 'text-ok' : a.clear < 0 ? 'text-err' : 'text-fg')}>{a.lift === null ? '—' : signed(a.lift)}</b>
                        {a.liftInterval && ` (${fill(tr('{0}% interval {1} to {2}'), String(level), signed(a.liftInterval[0]), signed(a.liftInterval[1]))})`}
                      </span>
                      {controlRate !== null && a.rate !== null && <span>{fill(tr('{0} points'), pointsText(a.rate - controlRate))}</span>}
                      <Chip tone={a.clear > 0 ? 'good' : a.clear < 0 ? 'bad' : 'neutral'}>{pText(a.p)}</Chip>
                      {a.thin && <Chip tone="warn">{tr('Very few conversions: rough')}</Chip>}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {ends.length > 0 && (
        <div ref={axisRef} className="relative h-4 text-[11px] text-fg-3 tabular-nums" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `clamp(1.2rem, ${x(t / 100)}, calc(100% - 1.2rem))` }}>
              {fmtNum(t, { maximumFractionDigits: 2 })}%
            </span>
          ))}
        </div>
      )}
      {broken.length > 0 && <div className="mt-2 text-[12.5px] text-warn">{fill(tr('Check the counts of {0}: conversions must be between 0 and the number who saw it.'), broken.map((v) => v.name).join(', '))}</div>}
      {done && result.comparisons > 0 && (
        <div className="mt-2.5 text-[11.5px] leading-snug text-fg-3">
          {tr('Two-sided two-proportion z-test against the control; lift intervals by the score method, rate intervals by Wilson’s.')}
          {result.comparisons > 1 && ` ${fill(tr('With {0} comparisons, a p-value counts as clear under {1} (Bonferroni).'), fmtNum(result.comparisons), fmtNum(result.alpha, { maximumSignificantDigits: 2, maximumFractionDigits: 4 }))}`}
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

// ---- answers on a scale ----------------------------------------------------------------------------------------------

/** The colour of the i-th of k answers: the lower half on one hue, the upper on another, stronger toward the ends. */
function answerColor(i: number, k: number): string {
  const half = Math.floor(k / 2);
  if (k % 2 && i === half) return 'color-mix(in oklab, var(--fg-3) 30%, var(--panel))';
  const out = i < half ? half - i : i - (k - half) + 1;
  const strength = half <= 1 ? 72 : 46 + ((out - 1) / (half - 1)) * 34;
  return `color-mix(in oklab, var(${i < half ? '--viz-2' : '--viz-1'}) ${Math.round(strength)}%, var(--panel))`;
}

interface Question {
  i: number;
  text: string;
  group: string;
  counts: number[];
  row: LikertRow;
}

function LikertLine({ q, scale, mode, extent, percent, agreeLabel }: { q: Question; scale: string[]; mode: 'percent' | 'counts'; extent: [number, number]; percent: boolean; agreeLabel: string }) {
  const [bar, width] = useWidth<HTMLDivElement>();
  const [open, setOpen] = useState(false);
  const weights = mode === 'counts' ? q.counts : q.row.shares;
  const [left, right] = extent;
  const span = left + right || 1;
  const parts = diverging(weights);
  const mean = q.row.mean === null ? '' : fmtNum(q.row.mean, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  return (
    <div className="border-t border-line/60 py-2 first:border-t-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="grid w-full items-center gap-x-3 gap-y-1 text-left @xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_6.5rem]">
        <span className="min-w-0 text-[13px] leading-snug" translate="no">
          {q.text}
        </span>
        <span ref={bar} className="relative block h-8">
          {/* The middle: marks above and below the bar, so no figure on it is crossed out. */}
          {['top-0', 'bottom-0'].map((at) => (
            <span key={at} className={cx('absolute h-1 w-px -translate-x-1/2 bg-fg-2', at)} style={{ left: `${(left / span) * 100}%` }} />
          ))}
          {q.row.n > 0 &&
            parts.map((p, i) => {
              const w = (p.to - p.from) / span;
              if (!(w > 0)) return null;
              const label = mode === 'counts' ? fmtNum(q.counts[i]) : whole(q.row.shares[i]);
              return (
                <span key={i} title={`${scale[i]}: ${label}`} className="absolute inset-y-1 grid place-items-center overflow-hidden text-[11px] text-fg tabular-nums" style={{ left: `${((p.from + left) / span) * 100}%`, width: `${w * 100}%`, background: answerColor(i, scale.length), boxShadow: 'inset -1px 0 0 var(--panel)' }}>
                  {w * width >= label.length * 6.5 + 6 ? label : ''}
                </span>
              );
            })}
        </span>
        <span className="flex flex-wrap items-baseline gap-x-2 text-[12px] text-fg-3 tabular-nums @xl:block @xl:text-right">
          <span className="font-semibold text-fg @xl:block">{q.row.n > 0 ? `${whole(q.row.agree)} ${agreeLabel}` : '—'}</span>
          <span>
            {mean && fill(tr('mean {0}'), mean)}
            {!percent && q.row.n > 0 && ` · n ${fmtNum(q.row.n)}`}
          </span>
        </span>
      </button>
      {open && (
        <div className="mt-2 grid gap-x-6 gap-y-0.5 rounded-lg bg-bg-1 px-3 py-2 text-[12.5px] @xl:grid-cols-2">
          {scale.map((s, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: answerColor(i, scale.length) }} />
              <span className="min-w-0 flex-1 text-fg-2" translate="no">
                {s}
              </span>
              <span className="shrink-0 tabular-nums">
                {!percent && <span className="mr-2 text-fg-3">{fmtNum(q.counts[i])}</span>}
                {share1(q.row.n ? q.row.shares[i] : null)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Likert({ data }: { data: Data }) {
  const { done } = useAui();
  const raw = arr(data.questions ?? data.items).filter(isObj);
  const labels = arr(data.scale ?? data.options).map((s) => textOf(s, 'label', 'name'));
  const k = Math.max(2, Math.min(7, labels.length || raw.reduce((m, q) => Math.max(m, arr(q.counts ?? q.values).length), 0) || 5));
  const scale = Array.from({ length: k }, (_, i) => labels[i] || fmtNum(i + 1));
  const percent = str(data.unit).trim() === '%';
  const agreeLabel = str(data.agree_label) || tr('agree');
  const questions: Question[] = raw.map((q, i) => {
    const list = Array.isArray(q.counts ?? q.values) ? ((q.counts ?? q.values) as unknown[]) : [];
    const counts = Array.from({ length: k }, (_, j) => Math.max(0, num(list[j]) ?? 0));
    return { i, text: textOf(q, 'text', 'question', 'label'), group: str(q.group), counts, row: likertRow(counts, k) };
  });
  const [mode, setMode] = useKept<'percent' | 'counts'>('mode', 'percent');
  const [sort, setSort] = useKept<'asked' | 'most' | 'least'>('sort', 'asked');
  const shown = percent ? 'percent' : mode;
  const sorted = sort === 'asked' || !done ? questions : [...questions].sort((a, b) => ((b.row.agree - a.row.agree) || (b.row.mean ?? 0) - (a.row.mean ?? 0)) * (sort === 'most' ? 1 : -1));
  // One scale for every row, so the middle lines up: as far as the widest row reaches on each side.
  const extent = questions.reduce<[number, number]>(
    (m, q) => {
      const parts = diverging(shown === 'counts' ? q.counts : q.row.shares);
      return [Math.max(m[0], -(parts[0]?.from ?? 0)), Math.max(m[1], parts[parts.length - 1]?.to ?? 0)];
    },
    [0, 0],
  );
  let lastGroup = '';
  return (
    <Card>
      <Head title={data.title} />
      {questions.length > 0 && (
        <>
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            {questions.length > 1 && (
              <Seg
                size="sm"
                options={[
                  { value: 'asked', label: tr('As asked') },
                  { value: 'most', label: fill(tr('Most {0}'), agreeLabel) },
                  { value: 'least', label: fill(tr('Least {0}'), agreeLabel) },
                ]}
                value={sort}
                onChange={setSort}
              />
            )}
            {!percent && (
              <Seg
                size="sm"
                options={[
                  { value: 'percent', label: '%' },
                  { value: 'counts', label: tr('Counts') },
                ]}
                value={mode}
                onChange={setMode}
              />
            )}
          </div>
          <div className="mb-1.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-fg-2">
            {scale.map((s, i) => (
              <span key={i} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: answerColor(i, k) }} />
                <span translate="no">{s}</span>
              </span>
            ))}
          </div>
          <div>
            {sorted.map((q) => {
              const head = (sort === 'asked' || !done) && q.group && q.group !== lastGroup;
              if (q.group) lastGroup = q.group;
              return (
                <div key={q.i}>
                  {head && (
                    <h4 className="aui-h4 pt-2.5" translate="no">
                      {q.group}
                    </h4>
                  )}
                  <LikertLine q={q} scale={scale} mode={shown} extent={extent} percent={percent} agreeLabel={agreeLabel} />
                </div>
              );
            })}
          </div>
        </>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
