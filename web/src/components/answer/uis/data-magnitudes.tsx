// The answer UIs for magnitudes: a back-of-envelope estimate worked out step by step, and things placed on one
// logarithmic axis (data-math.ts has the maths; shared/answer-ui/data.ts what each takes).
import { useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { niceTicks, useWidth } from '../charts';
import { arr, Btn, Card, Chip, compact, fmtNum, Head, isObj, Md, NameLink, num, obj, Pic, str, textOf, useAui, useKept, usePicsOk, yes, type Data } from '../kit';
import { combine, decades, estimate, factorValues, fill, opOf, placeLabels, scaled, type Factor, type Op } from './data-math';

const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const power = (e: number) => `10${e < 0 ? '⁻' : ''}${String(Math.abs(e)).replace(/\d/g, (d) => SUPER[Number(d)])}`;

/** A number of any size, to three figures: "0.7", "56", "12,500" as "12.5K", past what has a name as 1.4×10¹⁶. */
function sized(v: number): string {
  if (!Number.isFinite(v)) return '∞';
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e15 || a < 1e-4)) {
    let e = Math.floor(Math.log10(a));
    let m = a / 10 ** e;
    if (Number(m.toPrecision(3)) >= 10) {
      m /= 10;
      e++;
    }
    const body = Number(m.toPrecision(3)) === 1 ? power(e) : `${fmtNum(m, { maximumSignificantDigits: 3 })}×${power(e)}`;
    return `${v < 0 ? '−' : ''}${body}`;
  }
  const s = a >= 10_000 ? fmtNum(a, { notation: 'compact', maximumSignificantDigits: 3 }) : fmtNum(a, { maximumSignificantDigits: 3, maximumFractionDigits: 6 });
  return `${v < 0 ? '−' : ''}${s}`;
}

/** A value with its unit, metric units and seconds with the prefix that fits ("1.2 µm", "3.5 days"), money before. */
function amount(v: number, unit = '', prefix = ''): string {
  const u = unit.trim();
  if (u === '%') return `${prefix}${sized(v)}%`;
  const s = prefix ? null : scaled(v, u);
  const n = s ? sized(s.value) : sized(v);
  const shownUnit = s ? s.unit : u;
  const sign = n.startsWith('−') ? '−' : '';
  return `${sign}${prefix}${sign ? n.slice(1) : n}${shownUnit ? (/^[°×′″]/.test(shownUnit) ? shownUnit : ` ${shownUnit}`) : ''}`;
}

/** A range of amounts, its unit said once where both ends are written with the same one. */
function range(a: number, b: number, unit = '', prefix = ''): string {
  const one = !prefix && !!unit.trim() && !scaled(a, unit.trim()) && !scaled(b, unit.trim());
  return `${one ? sized(a) : amount(a, unit, prefix)} – ${amount(b, unit, prefix)}`;
}

// ---- an estimate ------------------------------------------------------------------------------------------------------

type Pick = 'low' | 'value' | 'high';

interface Part extends Factor {
  label: string;
  unit: string;
  prefix: string;
  source: string;
  url: string;
  gives: string;
  /** The values as written (a percentage as 12, not 0.12). */
  shown: { low: number; value: number; high: number };
}

function partsOf(list: unknown): Part[] {
  return arr(list)
    .filter(isObj)
    .slice(0, 20)
    .flatMap((o): Part[] => {
      const v = factorValues(num(o.low ?? o.min), num(o.value ?? o.likely), num(o.high ?? o.max));
      if (!v) return [];
      const unit = str(o.unit);
      const k = unit.trim() === '%' ? 0.01 : 1;
      return [{ op: opOf(o.op), low: v.low * k, value: v.value * k, high: v.high * k, label: textOf(o, 'label', 'name'), unit, prefix: str(o.prefix), source: str(o.source), url: str(o.url), gives: str(o.gives), shown: v }];
    });
}

/** The estimate's result on an axis: the furthest it can go, the likelier range, the likely value, a pick and checks. */
function ResultAxis({ low, high, likely, typical, picked, checks, unit, prefix }: { low: number; high: number; likely: number; typical: { low: number; high: number } | null; picked: number | null; checks: { label: string; value: number }[]; unit: string; prefix: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const all = [low, high, likely, ...(picked !== null ? [picked] : []), ...checks.map((c) => c.value)];
  const log = all.every((v) => v > 0);
  const min = Math.min(...all);
  const max = Math.max(...all);
  let at: (v: number) => number;
  let ticks: { at: number; text: string }[];
  if (log) {
    const d = decades(min / 1.15, max * 1.15, width && width < 420 ? 4 : 7);
    at = (v) => (Math.log10(v) - d.from) / (d.to - d.from);
    const minor = d.to - d.from <= 2 ? [2, 5] : [];
    ticks = d.ticks.flatMap((e) => [1, ...(e < d.to ? minor : [])].map((m) => ({ at: at(m * 10 ** e), text: sized(m * 10 ** e) })));
  } else {
    const round = niceTicks(min, max, width && width < 420 ? 3 : 5);
    const a = round[0];
    const b = round[round.length - 1];
    at = (v) => (v - a) / (b - a || 1);
    ticks = round.map((t) => ({ at: at(t), text: sized(t) }));
  }
  const x = (v: number) => `${at(v) * 100}%`;
  const span = (a: number, b: number) => `max(3px, calc(${x(b)} - ${x(a)}))`;
  return (
    <div ref={ref}>
      <div className="relative h-9" role="img" aria-label={range(low, high, unit, prefix)}>
        {ticks.map((t, i) => (
          <span key={i} className="absolute inset-y-0 w-px" style={{ left: `${t.at * 100}%`, background: 'var(--viz-grid)' }} />
        ))}
        <span className="absolute inset-x-0 top-1/2 h-px" style={{ background: 'var(--viz-axis)' }} />
        <span className="absolute top-1/2 h-4 -translate-y-1/2 rounded-full" style={{ left: x(low), width: span(low, high), background: 'color-mix(in oklab, var(--viz-1) 28%, var(--panel))' }} />
        {typical && <span className="absolute top-1/2 h-4 -translate-y-1/2 rounded-full" style={{ left: x(typical.low), width: span(typical.low, typical.high), background: 'color-mix(in oklab, var(--viz-1) 62%, var(--panel))' }} />}
        <span className="absolute top-1/2 h-6 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg" style={{ left: x(likely) }} />
        {checks.map((c, i) => (
          <span key={i} title={c.label} className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] border-2 border-panel" style={{ left: x(c.value), background: 'var(--viz-4)' }} />
        ))}
        {picked !== null && <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-fg bg-accent" style={{ left: x(picked) }} />}
      </div>
      <div className="relative h-4 text-[11px] text-fg-3 tabular-nums" aria-hidden>
        {ticks.map((t, i) => (
          <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `clamp(1rem, ${t.at * 100}%, calc(100% - 1rem))` }}>
            {t.text}
          </span>
        ))}
      </div>
    </div>
  );
}

const OP_NAME: Record<Op, () => string> = { '×': () => tr('Times'), '÷': () => tr('Divided by'), '+': () => tr('Plus'), '−': () => tr('Minus') };

export function Estimate({ data }: { data: Data }) {
  const { done } = useAui();
  const parts = partsOf(data.factors ?? data.steps);
  const [picks, setPicks] = useKept<Record<string, Pick>>('picks', {});
  const res = obj(data.result);
  const unit = str(res.unit ?? data.unit);
  const prefix = str(res.prefix ?? data.prefix);
  const label = textOf(res, 'label', 'name') || (typeof data.result === 'string' ? data.result : '') || tr('Result');
  const e = estimate(parts);
  const changed = parts.some((_, i) => picks[i] && picks[i] !== 'value');
  const mine = combine(parts, (f, i) => f[picks[i] ?? 'value']);
  const mineEnd = mine.length ? mine[mine.length - 1] : null;
  const maxSwing = Math.max(0, ...e.swing);
  const biggest = maxSwing > 0 ? e.swing.indexOf(maxSwing) : -1;
  const checks = arr(data.checks)
    .filter(isObj)
    .map((c) => ({ label: textOf(c, 'label', 'name'), value: num(c.value), url: str(c.url) }))
    .filter((c): c is { label: string; value: number; url: string } => c.value !== null);
  // What money a running result is in: that of the last factor with a sign it was multiplied by (dividing by money ends it).
  const money: string[] = [];
  parts.forEach((p, i) => (money[i] = p.prefix ? (i && p.op === '÷' ? '' : p.prefix) : (money[i - 1] ?? '')));
  const r = e.result;
  const wide = !!r && r.high - r.low > 1e-9 * Math.abs(r.likely || 1);
  return (
    <Card>
      <Head title={data.title} sub={data.question} />
      {r && done && (
        <div className="mb-4">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <div className="min-w-0">
              <div className="text-[12.5px] text-fg-3" translate="no">
                {label}
              </div>
              <div className="text-[28px] leading-tight font-semibold tracking-tight tabular-nums">
                <span className="mr-1 text-fg-3">≈</span>
                {amount(r.likely, unit, prefix)}
              </div>
            </div>
            {wide && (
              <div className="text-[12.5px] text-fg-3 tabular-nums @md:text-right">
                {e.typical && (
                  <div>
                    {tr('Likely within')}{' '}
                    <b className="font-semibold text-fg">{range(e.typical.low, e.typical.high, unit, prefix)}</b>
                  </div>
                )}
                <div>
                  {tr('At the very ends')} {range(r.low, r.high, unit, prefix)}
                </div>
              </div>
            )}
          </div>
          <div className="mt-1.5">
            <ResultAxis low={r.low} high={r.high} likely={r.likely} typical={e.typical} picked={changed && mineEnd !== null && Number.isFinite(mineEnd) ? mineEnd : null} checks={checks} unit={unit} prefix={prefix} />
          </div>
          {checks.length > 0 && (
            <ul className="m-0 mt-1.5 flex list-none flex-col gap-0.5 p-0 text-[12.5px]">
              {checks.map((c, i) => (
                <li key={i} className="flex items-baseline gap-2">
                  <span className="h-2 w-2 shrink-0 rotate-45 self-center rounded-[1px]" style={{ background: 'var(--viz-4)' }} />
                  <span className="min-w-0 flex-1 text-fg-2" translate="no">
                    <NameLink url={c.url}>{c.label}</NameLink>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{amount(c.value, unit, prefix)}</span>
                  {c.value > 0 && r.likely > 0 && <span className="shrink-0 text-fg-3 tabular-nums">{fill(tr('estimate is ×{0}'), sized(r.likely / c.value))}</span>}
                </li>
              ))}
            </ul>
          )}
          {changed && mineEnd !== null && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-accent-soft px-3 py-1.5 text-[13px]">
              <span>
                {tr('With your picks:')} <b className="font-semibold tabular-nums">{amount(mineEnd, unit, prefix)}</b>
              </span>
              <Btn icon={<RotateCcw size={13} />} onClick={() => setPicks({})} className="ml-auto !h-7">
                {tr('Reset')}
              </Btn>
            </div>
          )}
        </div>
      )}
      <ol className="m-0 flex list-none flex-col p-0">
        {parts.map((p, i) => {
          const pick = picks[i] ?? 'value';
          const certain = p.low === p.high;
          const running = mine[i];
          return (
            <li key={i} className="border-t border-line/70 py-2.5">
              <div className="flex gap-2.5">
                <span title={i ? OP_NAME[p.op]() : tr('Start')} className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-bg-2 text-[14px] font-semibold text-fg-2">
                  {i ? p.op : '1'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                    <div className="min-w-0 flex-1 basis-40">
                      <div className="text-[13.5px] leading-snug font-medium" translate="no">
                        {p.label}
                      </div>
                      {(p.source || p.url) && (
                        <div className="text-[12px] leading-snug text-fg-3" translate="no">
                          <NameLink url={p.url}>{p.source || p.label}</NameLink>
                        </div>
                      )}
                    </div>
                    {certain ? (
                      <span className="rounded-lg bg-bg-1 px-2.5 py-1 text-[13px] font-semibold tabular-nums">{amount(p.shown.value, p.unit, p.prefix)}</span>
                    ) : (
                      <div role="group" aria-label={p.label} className="inline-flex max-w-full overflow-x-auto rounded-lg bg-bg-2 p-0.5">
                        {(['low', 'value', 'high'] as const).map((k) => (
                          <button
                            key={k}
                            type="button"
                            aria-pressed={pick === k}
                            disabled={!done}
                            onClick={() => setPicks((s) => ({ ...s, [i]: k }))}
                            className={cx('min-w-14 rounded-md px-2 py-0.5 text-center leading-tight tabular-nums transition-colors', pick === k ? 'bg-panel text-fg shadow-sm' : 'text-fg-3 hover:text-fg')}
                          >
                            <span className="block text-[10px] tracking-wide uppercase">{k === 'low' ? tr('Low') : k === 'high' ? tr('High') : tr('Likely')}</span>
                            <span className="block text-[13px] font-semibold whitespace-nowrap">{amount(p.shown[k], p.unit, p.prefix)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    {!certain && done && maxSwing > 0 ? (
                      <span className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-fg-3" title={tr('How far the result moves when this alone goes from low to high')}>
                        <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-bg-3">
                          <span className="block h-full rounded-full" style={{ width: `${(e.swing[i] / maxSwing) * 100}%`, background: i === biggest ? 'var(--warn)' : 'var(--fg-3)' }} />
                        </span>
                        {i === biggest && parts.length > 1 && <span className="text-warn">{tr('Matters most')}</span>}
                      </span>
                    ) : (
                      <span />
                    )}
                    {(i > 0 || p.gives) && running !== undefined && Number.isFinite(running) && (
                      <span className="ml-auto text-[12.5px] text-fg-3 tabular-nums">
                        = <b className={cx('font-semibold', p.gives ? 'text-accent' : 'text-fg-2')}>{amount(running, i === parts.length - 1 ? unit : '', i === parts.length - 1 ? prefix : money[i])}</b>
                        {p.gives && (
                          <span className="ml-1 font-medium text-accent" translate="no">
                            {p.gives}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {str(data.note) && <Md text={data.note} className="mt-2 border-t border-line/70 pt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

// ---- things on a logarithmic axis ---------------------------------------------------------------------------------------

interface Thing {
  i: number;
  name: string;
  value: number;
  label: string;
  note: string;
  image: string;
  url: string;
  highlight: boolean;
}

/** "×1,300" or "÷1,300": how many times more, or less, than the one compared with. */
function times(r: number): string {
  const more = r >= 1;
  const k = more ? r : 1 / r;
  return `${more ? '×' : '÷'}${k < 100 ? fmtNum(k, { maximumSignificantDigits: 3 }) : k < 1e6 ? fmtNum(k, { maximumSignificantDigits: 3, maximumFractionDigits: 0 }) : k < 1e15 ? compact(k) : sized(k)}`;
}

/** The axis' column: the ticks' words, the axis, then the leaders out to the cards. */
const AXIS = 62;
const LEAD = 24;

export function Scale({ data }: { data: Data }) {
  const unit = str(data.unit);
  const prefix = str(data.prefix);
  const all: Thing[] = arr(data.items ?? data.things)
    .filter(isObj)
    .slice(0, 40)
    .flatMap((o, i) => {
      const value = num(o.value);
      const name = textOf(o, 'name', 'label', 'title');
      return value === null || !name ? [] : [{ i, name, value, label: str(o.name) ? str(o.label) : '', note: str(o.note), image: str(o.image), url: str(o.url), highlight: yes(o.highlight) }];
    });
  const things = all.filter((t) => t.value > 0).sort((a, b) => b.value - a.value);
  const left = all.filter((t) => !(t.value > 0));
  const [ref, setRef] = useState<number | null>(null);
  const reference = things.find((t) => t.i === ref) ?? null;
  const pictures = usePicsOk(things.map((t) => t.image));
  const [box, width] = useWidth<HTMLDivElement>();
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const [heights, setHeights] = useState<number[]>([]);
  // Each card's height as drawn, so none is laid over the next.
  useLayoutEffect(() => {
    const got = things.map((_, k) => cards.current[k]?.offsetHeight ?? 0);
    if (got.length !== heights.length || got.some((h, k) => Math.abs(h - heights[k]) > 0.5)) setHeights(got);
  });
  const n = things.length;
  const hs = things.map((_, k) => heights[k] || 48);
  const stacked = hs.reduce((a, h) => a + h + 6, 0);
  const d = n ? decades(things[n - 1].value, things[0].value, 12) : null;
  const plot = Math.max(300, Math.min(1600, stacked * 1.15));
  const pad = 12;
  const y = (v: number) => pad + (d ? (d.to - Math.log10(v)) / (d.to - d.from) : 0) * plot;
  const tops = placeLabels(
    things.map((t) => y(t.value)),
    hs,
    6,
    0,
  );
  const height = Math.max(plot + pad * 2, n ? tops[n - 1] + hs[n - 1] + 4 : 0);
  const span = n > 1 ? things[0].value / things[n - 1].value : 1;
  return (
    <Card>
      <Head title={data.title} sub={data.quantity} />
      {n > 1 && (
        <div className="mb-2 flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-fg-3">
          {reference ? (
            <>
              <span>
                {fill(tr('Compared with {0}: × is that many times more, ÷ that many times less.'), reference.name)}
              </span>
              <Btn icon={<RotateCcw size={13} />} onClick={() => setRef(null)} className="!h-7">
                {tr('Clear')}
              </Btn>
            </>
          ) : (
            <span>
              {fill(tr('The largest is {0} times the smallest ({1} orders of magnitude). Tap one to compare the rest with it.'), times(span).slice(1), fmtNum(Math.log10(span), { maximumFractionDigits: 1 }))}
            </span>
          )}
        </div>
      )}
      <div ref={box} className="relative" style={{ height: n ? height : 0 }}>
        {d && width > 0 && (
          <svg width={width} height={height} className="pointer-events-none absolute inset-0" aria-hidden>
            {d.ticks.map((e) => (
              <g key={e}>
                <line x1={AXIS - 5} x2={AXIS} y1={y(10 ** e)} y2={y(10 ** e)} stroke="var(--viz-axis)" />
                <text x={AXIS - 8} y={y(10 ** e)} dy="0.35em" textAnchor="end" className="fill-fg-3 text-[10.5px] tabular-nums">
                  {amount(10 ** e, unit, prefix)}
                </text>
              </g>
            ))}
            <line x1={AXIS} x2={AXIS} y1={pad} y2={pad + plot} stroke="var(--viz-axis)" strokeWidth={1.5} />
            {things.map((t, k) => {
              const on = reference?.i === t.i || t.highlight;
              const to = tops[k] + Math.min(24, hs[k] / 2);
              return (
                <g key={t.i}>
                  <path d={`M${AXIS},${y(t.value)}C${AXIS + LEAD / 2},${y(t.value)} ${AXIS + LEAD / 2},${to} ${AXIS + LEAD},${to}`} fill="none" stroke={on ? 'var(--accent)' : 'var(--line-2)'} strokeWidth={on ? 1.5 : 1} />
                  <circle cx={AXIS} cy={y(t.value)} r={on ? 4.5 : 3.5} fill={on ? 'var(--accent)' : 'var(--viz-1)'} stroke="var(--panel)" strokeWidth={1.5} />
                </g>
              );
            })}
          </svg>
        )}
        {things.map((t, k) => {
          const on = reference?.i === t.i;
          const written = t.label || amount(t.value, unit, prefix);
          return (
            <div
              key={t.i}
              ref={(el) => void (cards.current[k] = el)}
              onClick={() => setRef(on ? null : t.i)}
              className={cx('absolute right-0 flex cursor-pointer gap-2.5 rounded-xl border px-2.5 py-1.5 transition-[top,border-color] duration-200', on ? 'border-accent bg-accent-soft' : t.highlight ? 'border-accent/60 bg-bg-1' : 'border-line bg-bg-1 hover:border-line-2')}
              style={{ top: tops[k], left: AXIS + LEAD }}
            >
              {t.image && (
                <span className={cx('shrink-0 self-center', !pictures[k] && 'hidden')} onClick={(e) => e.stopPropagation()}>
                  <Pic src={t.image} alt={t.name} className="h-11 w-11 rounded-lg" group={things.map((x) => x.image).filter(Boolean)} />
                </span>
              )}
              <div className="min-w-0 flex-1 self-center">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="min-w-0 text-[13.5px] leading-snug font-semibold" translate="no">
                    <NameLink url={t.url}>{t.name}</NameLink>
                  </span>
                  <span className="flex items-baseline gap-1.5">
                    {reference && !on && <Chip tone="accent">{times(t.value / reference.value)}</Chip>}
                    <button type="button" aria-pressed={on} title={tr('Compare the others with this')} className="text-[13px] whitespace-nowrap text-fg-2 tabular-nums">
                      {written}
                    </button>
                  </span>
                </div>
                {t.note && <Md text={t.note} inline className="block text-[12px] leading-snug text-fg-3" />}
              </div>
            </div>
          );
        })}
      </div>
      {left.length > 0 && <div className="mt-2 text-[12px] text-fg-3">{fill(tr('Not on the axis (zero or below): {0}'), left.map((t) => t.name).join(', '))}</div>}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
