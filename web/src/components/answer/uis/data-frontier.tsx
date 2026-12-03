// The answer UI for a trade-off frontier: options as points on two measures, the Pareto frontier worked out and drawn as
// a step line (frontier-math.ts), the options it leaves behind dimmed. shared/answer-ui/data.ts has what it takes.
import { useMemo, useState } from 'react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { logTicks } from './effects-math';
import { frontierOf, lineBoxes, placeLabels2D, stepPoints, type Way } from './frontier-math';
import { niceTicks, useWidth } from '../charts';
import { arr, Card, Chip, compact, fmtNum, Head, isObj, Md, NameLink, num, offUnlessTouch, seriesColor, str, textOf, useKept, withUnit, yes, type Data } from '../kit';

interface Axis {
  label: string;
  better: Way;
  unit: string;
  prefix: string;
  log: boolean;
}

const wayOf = (v: unknown, fallback: Way): Way => (/^(lower|down|less|low|smaller|fewer|min)/i.test(str(v).trim()) ? 'lower' : /^(higher|up|more|high|greater|bigger|max)/i.test(str(v).trim()) ? 'higher' : fallback);

function readAxis(data: Data, k: 'x' | 'y'): Axis {
  const a = data[k];
  const o = isObj(a) ? a : { label: str(a) };
  const flat = (name: string) => data[`${k}_${name}`];
  return {
    label: str(o.label ?? o.name ?? flat('label')),
    better: wayOf(o.better ?? flat('better'), k === 'x' ? 'lower' : 'higher'),
    unit: str(o.unit ?? flat('unit')),
    prefix: str(o.prefix ?? flat('prefix')),
    log: yes(o.log ?? flat('log')) || /^log/i.test(str(o.scale ?? flat('scale'))),
  };
}

const MARGIN = { l: 44, r: 14, t: 12, b: 24 };

export function Frontier({ data }: { data: Data }) {
  const ax = [readAxis(data, 'x'), readAxis(data, 'y')];
  const points = useMemo(
    () =>
      arr(data.points ?? data.options ?? data.items)
        .filter(isObj)
        .map((p, i) => ({ name: textOf(p, 'name', 'label', 'title') || `${tr('Option')} ${i + 1}`, x: num(p.x), y: num(p.y), group: str(p.group ?? p.kind ?? p.category), note: str(p.note), url: str(p.url ?? p.link) }))
        .filter((p): p is typeof p & { x: number; y: number } => p.x !== null && p.y !== null)
        .slice(0, 80),
    [data.points, data.options, data.items],
  );
  const positive = points.length > 0 && points.every((p) => p.x > 0 && p.y > 0);
  const posX = points.length > 0 && points.every((p) => p.x > 0);
  const posY = points.length > 0 && points.every((p) => p.y > 0);
  const [logs, setLogs] = useKept<{ x?: boolean; y?: boolean }>('log', {});
  const logX = posX && (logs.x ?? ax[0].log);
  const logY = posY && (logs.y ?? ax[1].log);
  const [sel, setSel] = useState<number | null>(null);
  const [tip, setTip] = useState<number | null>(null);
  const f = useMemo(() => frontierOf(points, ax[0].better, ax[1].better), [points, ax[0].better, ax[1].better]);
  const groups = useMemo(() => [...new Set(points.map((p) => p.group).filter(Boolean))], [points]);
  const colorOf = (i: number) => (groups.length ? seriesColor(groups.indexOf(points[i].group) < 0 ? 0 : groups.indexOf(points[i].group)) : seriesColor(0));
  const [ref, width] = useWidth<HTMLDivElement>();
  const w = Math.max(220, width);
  const h = Math.round(Math.min(380, Math.max(240, w * 0.7)));
  const plotW = w - MARGIN.l - MARGIN.r;
  const plotH = h - MARGIN.t - MARGIN.b;

  const dom = (vals: number[], log: boolean) => {
    const t = (v: number) => (log ? Math.log(v) : v);
    let a = Math.min(...vals.map(t));
    let b = Math.max(...vals.map(t));
    if (!(b - a > 1e-12)) {
      a -= 1;
      b += 1;
    }
    const pad = (b - a) * 0.07;
    return { a: a - pad, b: b + pad, t };
  };
  const dx = useMemo(() => dom(points.map((p) => p.x), logX), [points, logX]);
  const dy = useMemo(() => dom(points.map((p) => p.y), logY), [points, logY]);
  const sx = (v: number) => MARGIN.l + ((dx.t(v) - dx.a) / (dx.b - dx.a)) * plotW;
  const sy = (v: number) => MARGIN.t + (1 - (dy.t(v) - dy.a) / (dy.b - dy.a)) * plotH;
  const back = (log: boolean, v: number) => (log ? Math.exp(v) : v);
  const ticksOf = (d: { a: number; b: number }, log: boolean, n: number) => (log ? logTicks(back(true, d.a), back(true, d.b)) : niceTicks(d.a, d.b, n)).filter((v) => v >= back(log, d.a) - 1e-9 && v <= back(log, d.b) + 1e-9);
  const xt = ticksOf(dx, logX, Math.max(3, Math.floor(plotW / 70)));
  const yt = ticksOf(dy, logY, 6);
  const fmtTick = (v: number) => (Math.abs(v) >= 10000 ? compact(v) : fmtNum(v, { maximumFractionDigits: 3 }));

  // Labels: the frontier's first, then the others, wherever they fit.
  const labels = useMemo(() => {
    if (!width || points.length > 40) return points.map(() => null);
    const order = points.map((_, i) => i).sort((a, b) => Number(f.on[b]) - Number(f.on[a]));
    const items = order.map((i) => ({ x: sx(points[i].x), y: sy(points[i].y), w: Math.min(150, points[i].name.length * 6.3 + 4), h: 14 }));
    const avoid = [...lineBoxes(stepPoints(points, f.order).map((p) => ({ x: sx(p.x), y: sy(p.y) }))), { x: 0, y: 0, w: MARGIN.l - 2, h: MARGIN.t + plotH + 30 }];
    const placed = placeLabels2D(items, { w: MARGIN.l + plotW + MARGIN.r, h: MARGIN.t + plotH }, 7, avoid);
    const out: ((typeof placed)[number])[] = points.map(() => null);
    order.forEach((i, k) => (out[i] = placed[k]));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, f, width, logX, logY, plotW, plotH]);

  const steps = stepPoints(points, f.order);
  const path = steps.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(' ');
  const bestRight = ax[0].better === 'higher';
  const bestTop = ax[1].better === 'higher';
  const val = (a: Axis, v: number) => withUnit(v, a.unit, a.prefix, { maximumFractionDigits: 3 });
  const shown = sel ?? tip;
  const dominated = points.map((_, i) => i).filter((i) => !f.on[i]);
  const wayText = (a: Axis) => (a.better === 'lower' ? tr('lower is better') : tr('higher is better'));
  const axisTitle = (a: Axis, fallback: string) => `${a.label || fallback}${a.unit && !/^[%°]/.test(a.unit) ? ` (${a.unit.trim()})` : a.unit ? ` (${a.unit})` : ''}`;
  const pick = (i: number) => setSel((s) => (s === i ? null : i));

  return (
    <Card>
      <Head
        title={data.title}
        aside={
          positive || posX || posY ? (
            <div className="flex flex-wrap gap-1">
              {posX && (
                <button type="button" aria-pressed={logX} onClick={() => setLogs({ ...logs, x: !logX })} className={cx('min-h-6 rounded-md px-2 text-[12px] font-medium transition-colors', logX ? 'bg-bg-2 text-fg' : 'text-fg-3 hover:text-fg')}>
                  {tr('Log x')}
                </button>
              )}
              {posY && (
                <button type="button" aria-pressed={logY} onClick={() => setLogs({ ...logs, y: !logY })} className={cx('min-h-6 rounded-md px-2 text-[12px] font-medium transition-colors', logY ? 'bg-bg-2 text-fg' : 'text-fg-3 hover:text-fg')}>
                  {tr('Log y')}
                </button>
              )}
            </div>
          ) : undefined
        }
      />
      {points.length > 0 && (
        <div className="mb-1 text-[12px] text-fg-3">
          ↑ <span translate="no">{axisTitle(ax[1], 'y')}</span> · {wayText(ax[1])}
        </div>
      )}
      <div ref={ref}>
        {width > 0 && points.length > 0 && (
          <svg width={w} height={h} className="block max-w-full overflow-visible" role="img" aria-label={str(data.title) || tr('Trade-off frontier')}>
            {yt.map((v) => (
              <g key={`y${v}`}>
                <line x1={MARGIN.l} x2={MARGIN.l + plotW} y1={sy(v)} y2={sy(v)} stroke="var(--line)" strokeWidth={1} />
                <text x={MARGIN.l - 6} y={sy(v)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--fg-3)" className="tabular-nums">
                  {fmtTick(v)}
                </text>
              </g>
            ))}
            {xt.map((v) => (
              <text key={`x${v}`} x={sx(v)} y={MARGIN.t + plotH + 16} textAnchor="middle" fontSize={11} fill="var(--fg-3)" className="tabular-nums">
                {fmtTick(v)}
              </text>
            ))}
            <text x={bestRight ? MARGIN.l + plotW - 2 : MARGIN.l + 2} y={bestTop ? MARGIN.t + 11 : MARGIN.t + plotH - 4} textAnchor={bestRight ? 'end' : 'start'} fontSize={11} fill="var(--fg-3)" opacity={0.8}>
              {tr('Better')} {bestTop ? (bestRight ? '↗' : '↖') : bestRight ? '↘' : '↙'}
            </text>
            {path && f.order.length > 1 && <path d={path} fill="none" stroke="var(--fg-2)" strokeWidth={2} strokeLinejoin="round" strokeDasharray="1 0" opacity={0.85} />}
            {points.map((p, i) => {
              const on = f.on[i];
              const cx0 = sx(p.x);
              const cy0 = sy(p.y);
              const chosen = shown === i;
              return (
                <g key={i} onPointerEnter={() => setTip(i)} onPointerLeave={offUnlessTouch(() => setTip(null))} onClick={() => pick(i)} style={{ cursor: 'pointer' }}>
                  <circle cx={cx0} cy={cy0} r={13} fill="transparent" />
                  {chosen && <circle cx={cx0} cy={cy0} r={on ? 10 : 8.5} fill="none" stroke="var(--fg)" strokeWidth={1.5} />}
                  <circle cx={cx0} cy={cy0} r={on ? 6 : 4.5} fill={colorOf(i)} fillOpacity={on ? 1 : 0.3} stroke={on ? 'var(--panel)' : colorOf(i)} strokeWidth={on ? 2 : 1.5} />
                  {labels[i] && (
                    <text x={labels[i]!.x} y={labels[i]!.y + 11} fontSize={11} fill={on ? 'var(--fg)' : 'var(--fg-3)'} fontWeight={on ? 600 : 400} {...{ translate: "no" }} style={{ paintOrder: 'stroke', stroke: 'var(--panel)', strokeWidth: 3 }}>
                      {p.name.length > 24 ? `${p.name.slice(0, 23)}…` : p.name}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
      {points.length > 0 && (
        <div className="-mt-0.5 text-right text-[12px] text-fg-3">
          {ax[0].better === 'lower' ? '← ' : ''}
          <span translate="no">{axisTitle(ax[0], 'x')}</span> · {wayText(ax[0])}
          {ax[0].better === 'higher' ? ' →' : ''}
        </div>
      )}
      {points.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-fg-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-fg-2" /> {tr('On the frontier')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-fg-2 bg-fg-2/30" /> {tr('Beaten by another')}
          </span>
          {groups.map((g, i) => (
            <span key={g} className="inline-flex items-center gap-1.5" translate="no">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: seriesColor(i) }} />
              {g}
            </span>
          ))}
        </div>
      )}
      <div className="mt-2 min-h-[2.75rem] rounded-xl bg-bg-1 px-3 py-2 text-[13px]" aria-live="polite">
        {shown !== null && points[shown] ? (
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold" translate="no">
                {points[shown].url ? <NameLink url={points[shown].url}>{points[shown].name}</NameLink> : points[shown].name}
              </span>
              <span className="text-fg-2 tabular-nums">
                {val(ax[0], points[shown].x)} · {val(ax[1], points[shown].y)}
              </span>
              {f.on[shown] ? <Chip tone="good">{tr('On the frontier')}</Chip> : <Chip tone="neutral">{tr('Beaten by another')}</Chip>}
            </div>
            {!f.on[shown] && (
              <div className="mt-0.5 text-fg-2">
                {tr('Beaten by')}{' '}
                <span translate="no">
                  {f.beatenBy[shown]
                    .slice(0, 3)
                    .map((j) => points[j].name)
                    .join(', ')}
                  {f.beatenBy[shown].length > 3 ? ` +${f.beatenBy[shown].length - 3}` : ''}
                </span>
                : {tr('as good on both measures and better on one')}
              </div>
            )}
            {points[shown].note && (
              <div className="mt-0.5 text-fg-2" translate="no">
                {points[shown].note}
              </div>
            )}
          </div>
        ) : (
          <span className="text-fg-3">{points.length ? tr('Tap an option to see why it is, or is not, on the frontier.') : ''}</span>
        )}
      </div>
      {f.order.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 text-[12px] font-semibold tracking-wide text-fg-3 uppercase">{tr('On the frontier')}</div>
          <div className="divide-y divide-line/70">
            {[...f.order].reverse().map((i) => (
              <button key={i} type="button" onClick={() => pick(i)} className={cx('flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5 text-left text-[13px]', sel === i && 'bg-bg-1')}>
                <span className="inline-flex min-w-0 grow basis-40 items-center gap-2 font-medium" translate="no">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf(i) }} />
                  <span className="min-w-0 break-words">{points[i].name}</span>
                </span>
                <span className="text-fg-2 tabular-nums">
                  {val(ax[0], points[i].x)} · {val(ax[1], points[i].y)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {dominated.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 text-[12px] font-semibold tracking-wide text-fg-3 uppercase">{tr('Beaten by another')}</div>
          <div className="flex flex-wrap gap-1.5">
            {dominated.map((i) => (
              <button key={i} type="button" onClick={() => pick(i)} className={cx('min-h-6 rounded-full border px-2.5 py-0.5 text-[12px] text-fg-2 transition-colors hover:bg-bg-1', sel === i ? 'border-fg-2 bg-bg-1' : 'border-line')} translate="no">
                {points[i].name}
              </button>
            ))}
          </div>
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
