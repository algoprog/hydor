// The answer UI for a cycle: steps that repeat in a loop, drawn around a circle with an arrow from each to the next
// (shared/answer-ui/learn.ts has what it takes). On a narrow card, or with more than eight steps, a numbered list with a
// loop-back arrow. Tap a step, or step through with Next and Back.
import { useMemo } from 'react';
import { ChevronLeft, ChevronRight, LogOut, Repeat, RotateCcw } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Head, isObj, Md, num, Section, str, TONE_FILL, toneOf, useKept, type Data, type Tone } from '../kit';
import { useWidth } from '../charts';
import { fill } from './data-math';
import { iconByName } from './learn-icons';

interface Step {
  name: string;
  text: string;
  icon: string;
  details: string;
  tone: Tone | null;
}

interface Exit {
  /** The step it leaves from, 0-based, or -1 when it does not name one that is there. */
  from: number;
  label: string;
  text: string;
}

function readSteps(data: Data): Step[] {
  return arr(data.steps ?? data.stages ?? data.items)
    .map((s) => (isObj(s) ? s : { name: s }))
    .map((s) => ({ name: str(s.name ?? s.title ?? s.label).trim(), text: str(s.text ?? s.line ?? s.description ?? s.summary), icon: str(s.icon), details: str(s.details ?? s.detail ?? s.more), tone: s.tone ? toneOf(s.tone) : null }))
    .filter((s) => s.name);
}

function readExits(data: Data, steps: Step[]): Exit[] {
  return arr(data.exits ?? data.exit)
    .map((e) => (isObj(e) ? e : { label: e }))
    .map((e) => {
      const f = e.from ?? e.step ?? e.at;
      const named = steps.findIndex((s) => s.name.toLowerCase() === str(f).trim().toLowerCase());
      const n = num(f);
      const from = named >= 0 ? named : n !== null && Number.isInteger(n) && n >= 1 && n <= steps.length ? n - 1 : -1;
      return { from, label: str(e.label ?? e.name ?? e.to).trim(), text: str(e.text ?? e.details ?? e.note) };
    })
    .filter((e) => e.label);
}

/** The step's circle: its icon, or its number. */
function Badge({ step, i, active, size = 44 }: { step: Step; i: number; active: boolean; size?: number }) {
  const Icon = iconByName(step.icon);
  const color = step.tone && step.tone !== 'neutral' ? TONE_FILL[step.tone] : 'var(--accent)';
  return (
    <span
      className={cx('grid shrink-0 place-items-center rounded-full border-2 font-semibold transition-colors duration-200', active ? 'text-accent-fg shadow-md' : 'bg-panel text-fg')}
      style={{ width: size, height: size, borderColor: color, background: active ? color : undefined }}
      aria-hidden
    >
      {Icon ? <Icon size={Math.round(size * 0.45)} /> : <span className="text-[14px] tabular-nums">{i + 1}</span>}
    </span>
  );
}

/** The loop around a circle. */
function Ring({ steps, exits, active, pick, width, center, showText }: { steps: Step[]; exits: Exit[]; active: number | null; pick: (i: number) => void; width: number; center: string; showText: boolean }) {
  const n = steps.length;
  const node = 44;
  const label = width >= 520 ? 120 : 96;
  const R = Math.min((width - 2 * (label + 8) - node) / 2, 190);
  const top = 46;
  const W = width;
  const H = 2 * R + node + 2 * top;
  const cx0 = W / 2;
  const cy0 = H / 2;
  const at = (i: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { a, x: cx0 + R * Math.cos(a), y: cy0 + R * Math.sin(a) };
  };
  // The arc from one node to the next, leaving a gap at each end for the node and its arrowhead.
  const margin = (node / 2 + 5) / R;
  const arcs = steps.map((_, i) => {
    const a1 = at(i).a + margin;
    let a2 = at((i + 1) % n).a - margin;
    if (a2 < a1) a2 += 2 * Math.PI;
    const p1 = { x: cx0 + R * Math.cos(a1), y: cy0 + R * Math.sin(a1) };
    const p2 = { x: cx0 + R * Math.cos(a2), y: cy0 + R * Math.sin(a2) };
    // The arrowhead points along the circle (clockwise) at its end.
    const t = a2 + Math.PI / 2;
    const tip = { x: p2.x + 4 * Math.cos(t), y: p2.y + 4 * Math.sin(t) };
    const h = 7;
    const left = { x: tip.x - h * Math.cos(t - 0.5), y: tip.y - h * Math.sin(t - 0.5) };
    const right = { x: tip.x - h * Math.cos(t + 0.5), y: tip.y - h * Math.sin(t + 0.5) };
    const large = a2 - a1 > Math.PI ? 1 : 0;
    return { d: `M${p1.x} ${p1.y}A${R} ${R} 0 ${large} 1 ${p2.x} ${p2.y}`, head: `${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`, ok: a2 - a1 > 0.05 };
  });
  return (
    <div className="relative mx-auto" style={{ width: W, height: H }}>
      <svg width={W} height={H} className="absolute inset-0" aria-hidden>
        {arcs.map((a, i) =>
          a.ok ? (
            <g key={i} className={cx('transition-colors duration-200', active === i ? 'text-accent' : 'text-fg-3')} style={{ opacity: active === i ? 1 : 0.7 }}>
              <path d={a.d} fill="none" stroke="currentColor" strokeWidth={active === i ? 2.5 : 1.75} strokeLinecap="round" />
              <polygon points={a.head} fill="currentColor" />
            </g>
          ) : null,
        )}
      </svg>
      {center && (
        <div className="absolute grid place-items-center text-center" style={{ left: cx0 - R * 0.55, top: cy0 - R * 0.35, width: R * 1.1, height: R * 0.7 }}>
          <span className="text-[15px] leading-tight font-semibold tracking-tight text-fg-2">{center}</span>
        </div>
      )}
      {steps.map((s, i) => {
        const p = at(i);
        const c = Math.cos(p.a);
        const side = c > 0.3 ? 'right' : c < -0.3 ? 'left' : p.y < cy0 ? 'above' : 'below';
        const exit = exits.some((e) => e.from === i);
        return (
          <div key={i}>
            <button
              type="button"
              onClick={() => pick(i)}
              aria-pressed={active === i}
              aria-label={`${i + 1}. ${s.name}`}
              className="absolute rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              style={{ left: p.x - node / 2, top: p.y - node / 2, width: node, height: node }}
            >
              <Badge step={s} i={i} active={active === i} size={node} />
              {exit && (
                <span className="absolute -right-1 -bottom-1 grid h-[18px] w-[18px] place-items-center rounded-full border border-line bg-panel text-fg-2" title={tr('A way out of the loop')}>
                  <LogOut size={10} aria-hidden />
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => pick(i)}
              tabIndex={-1}
              className={cx('absolute text-[12.5px] leading-snug', side === 'left' ? 'text-right' : side === 'right' ? 'text-left' : 'text-center')}
              style={{
                width: label,
                ...(side === 'right' ? { left: p.x + node / 2 + 8, top: p.y - 20 } : side === 'left' ? { left: p.x - node / 2 - 8 - label, top: p.y - 20 } : side === 'above' ? { left: p.x - label / 2, bottom: H - (p.y - node / 2 - 4) } : { left: p.x - label / 2, top: p.y + node / 2 + 4 }),
              }}
            >
              <span className={cx('block font-semibold', active === i ? 'text-accent' : 'text-fg')}>{s.name}</span>
              {showText && s.text && <span className="block text-[11.5px] leading-tight text-fg-3">{s.text}</span>}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** The steps as a list, a line down them, and an arrow back to the first at the end. */
function List({ steps, exits, active, pick, done }: { steps: Step[]; exits: Exit[]; active: number | null; pick: (i: number) => void; done: boolean }) {
  return (
    <ol className="m-0 list-none p-0">
      {steps.map((s, i) => {
        const open = active === i;
        const mine = exits.filter((e) => e.from === i);
        return (
          <li key={i} className="relative flex gap-3 pb-3">
            {(i < steps.length - 1 || done) && <span className="absolute top-9 bottom-0 left-[17px] w-0.5 bg-line" aria-hidden />}
            <button type="button" onClick={() => pick(i)} aria-pressed={open} aria-label={`${i + 1}. ${s.name}`} className="relative z-[1] shrink-0 self-start rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              <Badge step={s} i={i} active={open} size={36} />
            </button>
            <div className="min-w-0 flex-1 pt-1">
              <button type="button" onClick={() => pick(i)} className="block w-full text-left">
                <span className={cx('block text-[14px] font-semibold', open && 'text-accent')}>{s.name}</span>
                {s.text && <span className="block text-[13px] text-fg-2">{s.text}</span>}
              </button>
              {open && s.details && <Md text={s.details} className="mt-1.5 text-[13.5px] text-fg-2" />}
              {mine.map((e, k) => (
                <div key={k} className="mt-1.5 flex items-start gap-1.5 text-[12.5px] text-fg-2">
                  <LogOut size={13} className="mt-0.5 shrink-0 text-fg-3" aria-hidden />
                  <span className="min-w-0">
                    <b className="font-semibold">{e.label}</b>
                    {e.text && open && <Md text={e.text} className="text-fg-2" />}
                  </span>
                </div>
              ))}
            </div>
          </li>
        );
      })}
      {steps.length > 1 && done && (
        <li className="flex items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-dashed border-line text-fg-3" aria-hidden>
            <Repeat size={16} />
          </span>
          <button type="button" onClick={() => pick(0)} className="min-w-0 text-left text-[13px] font-medium text-accent">
            {fill(tr('Back to step 1: {0}'), steps[0].name)}
          </button>
        </li>
      )}
    </ol>
  );
}

export function Cycle({ data, done }: { data: Data; done: boolean }) {
  const steps = useMemo(() => readSteps(data), [data]);
  const exits = useMemo(() => readExits(data, steps), [data, steps]);
  const [ref, width] = useWidth<HTMLDivElement>();
  const [at, setAt] = useKept<number | null>('step', null);
  const active = at !== null && at >= 0 && at < steps.length ? at : null;
  const n = steps.length;
  // The circle needs room for a name beside each step: more steps need a wider card.
  const ring = n >= 2 && n <= 8 && width >= (n <= 4 ? 380 : n <= 6 ? 460 : 560);
  const pick = (i: number) => setAt(active === i ? null : i);
  const go = (by: number) => setAt(active === null ? (by > 0 ? 0 : n - 1) : (active + by + n) % n);
  const step = active !== null ? steps[active] : null;
  const center = str(data.center ?? data.label ?? data.middle).trim();
  const note = str(data.note);
  const exitsOf = (i: number) => exits.filter((e) => e.from === i);
  return (
    <Card>
      <Head title={data.title} sub={data.subtitle ?? data.intro} />
      <div ref={ref} className="min-w-0">
        {n === 0 ? (
          <div className="py-6 text-center text-[13px] text-fg-3">{tr('The steps are still being written.')}</div>
        ) : ring ? (
          <Ring steps={steps} exits={exits} active={active} pick={pick} width={width} center={center} showText={width >= 520} />
        ) : (
          <>
            {center && <div className="mb-2 text-[13px] font-semibold text-fg-2">{center}</div>}
            <List steps={steps} exits={exits} active={active} pick={pick} done={done} />
          </>
        )}
      </div>
      {n > 1 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Btn onClick={() => go(-1)} icon={<ChevronLeft size={14} />} title={tr('Back')}>
            {tr('Back')}
          </Btn>
          <Btn primary onClick={() => go(1)} title={tr('Next')}>
            {tr('Next')}
            <ChevronRight size={14} />
          </Btn>
          <span className="text-[12.5px] text-fg-3 tabular-nums" aria-live="polite">
            {active !== null ? fill(tr('Step {0} of {1}'), String(active + 1), String(n)) : tr('Tap a step, or press Next')}
          </span>
          {active !== null && (
            <button type="button" onClick={() => setAt(null)} className="ml-auto inline-flex min-h-6 items-center gap-1 text-[12.5px] font-medium text-fg-3 hover:text-fg">
              <RotateCcw size={12} aria-hidden />
              {tr('Clear')}
            </button>
          )}
        </div>
      )}
      {ring && step && (
        <div className="mt-3 rounded-xl border border-line bg-bg-1 p-3.5" aria-live="polite">
          <div className="flex items-center gap-2.5">
            <Badge step={step} i={active as number} active size={32} />
            <div className="min-w-0">
              <div className="text-[14.5px] leading-tight font-semibold">{step.name}</div>
              {step.text && <div className="text-[13px] text-fg-2">{step.text}</div>}
            </div>
          </div>
          {step.details && <Md text={step.details} className="mt-2 text-[13.5px] text-fg-2" />}
          {exitsOf(active as number).map((e, k) => (
            <div key={k} className="mt-2 flex items-start gap-1.5 rounded-lg bg-bg-2 px-2.5 py-1.5 text-[13px]">
              <LogOut size={14} className="mt-0.5 shrink-0 text-fg-3" aria-hidden />
              <span className="min-w-0">
                <b className="font-semibold">{tr('Way out')}: </b>
                {e.label}
                {e.text && <Md text={e.text} className="text-fg-2" />}
              </span>
            </div>
          ))}
        </div>
      )}
      {ring && !step && exits.length > 0 && (
        <Section title={tr('Ways out of the loop')} className="mt-3">
          <ul className="m-0 list-none space-y-1 p-0 text-[13px]">
            {exits.map((e, k) => (
              <li key={k} className="flex items-start gap-1.5">
                <LogOut size={14} className="mt-0.5 shrink-0 text-fg-3" aria-hidden />
                <span className="min-w-0">
                  {e.from >= 0 && <span className="text-fg-3">{fill(tr('After {0}'), steps[e.from].name)}: </span>}
                  <b className="font-semibold">{e.label}</b>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {note && <Md text={note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
