// The answer UI "spectrum": things placed along a line between two named ends, or on several such lines (one for each
// aspect); a tap lights a thing on every line with its note (shared/answer-ui/compare.ts has what it takes).
import { useMemo, useState } from 'react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { useWidth } from '../charts';
import { arr, Card, fmtNum, Head, isObj, Md, NameLink, num, Pic, seriesColor, str, textOf, usePicOk, type AnswerUiView, type Data } from '../kit';
import { along, placeLabels } from './spectrum-layout';

interface Axis {
  name: string;
  low: string;
  high: string;
  min: number;
  max: number;
}
interface Thing {
  name: string;
  note: string;
  image: unknown;
  url: unknown;
  /** Its value on each axis (null: not on that line). */
  at: (number | null)[];
}

const lineOf = (o: Data, name: string): Axis => {
  const min = num(o.min ?? o.from) ?? 0;
  let max = num(o.max ?? o.to) ?? 100;
  if (max === min) max = min + 100;
  return { name, low: str(o.low ?? o.left ?? o.start), high: str(o.high ?? o.right ?? o.end), min, max };
};

/** The lines, and the things with a value on each. A single line may be given by the data's own low, high, min and max. */
function read(data: Data): { axes: Axis[]; things: Thing[] } {
  const given = arr(data.axes ?? data.aspects ?? data.lines).map((a, i) => (isObj(a) ? lineOf(a, textOf(a, 'name', 'label', 'title')) : { ...lineOf({}, str(a)), name: str(a) }));
  const ends = isObj(data.ends) ? data.ends : data;
  const axes = given.length ? given : [lineOf({ ...ends, min: data.min, max: data.max }, '')];
  const things = arr(data.items ?? data.things ?? data.points)
    .map((x): Thing => {
      const o = isObj(x) ? x : { name: str(x) };
      const vals = o.values ?? o.positions;
      const at = axes.map((a, i) => {
        if (Array.isArray(vals)) return num(vals[i]);
        if (isObj(vals)) return num(vals[a.name]) ?? num(vals[Object.keys(vals).find((k) => k.toLowerCase() === a.name.toLowerCase()) ?? '']);
        return i === 0 ? num(o.value ?? o.position ?? o.at ?? o.x) : null;
      });
      return { name: textOf(o, 'name', 'title', 'label'), note: str(o.note ?? o.description), image: o.image, url: o.url, at };
    })
    .filter((t) => t.name);
  return { axes, things };
}

const colorOf = (i: number) => (i < 8 ? seriesColor(i) : 'var(--fg-3)');
/** About how wide a label is in 12 px text, and how many lines it takes in a box of `max`. */
const labelBox = (name: string, max: number) => {
  const raw = name.length * 7.6 + 16;
  const w = Math.min(raw, max);
  return { w, lines: Math.max(1, Math.min(6, Math.ceil((name.length * 7.6) / Math.max(20, w - 16)))) };
};

function Line({ axis, things, index, sel, onSel, single }: { axis: Axis; things: Thing[]; index: number; sel: number | null; onSel: (i: number | null) => void; single: boolean }) {
  const [ref, measured] = useWidth<HTMLDivElement>();
  const width = measured || 300;
  const on = things.map((t, i) => ({ t, i })).filter(({ t }) => t.at[index] !== null);
  const pos = on.map(({ t }) => along(t.at[index] as number, axis.min, axis.max) * width);
  const max = Math.min(120, width * 0.45);
  const boxes = on.map(({ t }) => labelBox(t.name, max));
  const placed = placeLabels(pos, boxes.map((b) => b.w), width);
  const lanes = placed.reduce((m, p) => Math.max(m, p.lane + 1), 0);
  const laneH = Math.max(...boxes.map((b) => b.lines), 1) * 15 + 6;
  const top = 34;
  return (
    <section className={cx(!single && 'border-t border-line/70 pt-3 first:border-t-0 first:pt-0')}>
      {axis.name && <h4 className="aui-h4 mb-1">{axis.name}</h4>}
      <div className="flex items-baseline justify-between gap-3 text-[12px] font-semibold text-fg-2">
        <span className="min-w-0 break-words" translate="no">
          {axis.low}
        </span>
        <span className="min-w-0 text-right break-words" translate="no">
          {axis.high}
        </span>
      </div>
      <div ref={ref} className="relative mt-1" style={{ height: top + lanes * laneH }}>
        <div className="absolute inset-x-0 h-1.5 rounded-full" style={{ top: 11, background: 'linear-gradient(to right, color-mix(in srgb, var(--accent) 8%, var(--bg-2)), color-mix(in srgb, var(--accent) 45%, var(--bg-2)))' }} />
        {on.map(({ t, i }, k) => {
          const lit = sel === i;
          const dim = sel !== null && !lit;
          const p = placed[k];
          return (
            <div key={i} className={cx('transition-opacity', dim && 'opacity-45')}>
              <span className="absolute w-px" style={{ left: pos[k], top: 20, height: top - 20 + p.lane * laneH, background: lit ? colorOf(i) : 'var(--line-2)' }} />
              <button
                type="button"
                aria-label={`${t.name}: ${fmtNum(t.at[index])}`}
                aria-pressed={lit}
                onClick={() => onSel(lit ? null : i)}
                className="absolute grid h-6 w-6 place-items-center"
                style={{ left: pos[k] - 12, top: 2, zIndex: lit ? 3 : 1 }}
              >
                <span className={cx('block rounded-full border-2 border-panel transition-all', lit ? 'h-4.5 w-4.5 ring-2 ring-fg' : 'h-3.5 w-3.5')} style={{ background: colorOf(i) }} />
              </button>
              <span
                aria-hidden
                onClick={() => onSel(lit ? null : i)}
                className={cx('absolute cursor-pointer rounded px-1 text-center text-[12px] leading-[15px] break-words [overflow-wrap:anywhere]', lit ? 'bg-bg-2 font-semibold text-fg' : 'text-fg-2')}
                style={{ left: p.left, top: top + p.lane * laneH, width: boxes[k].w }}
                translate="no"
              >
                {t.name}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Detail({ t, axes }: { t: Thing; axes: Axis[] }) {
  const ok = usePicOk(t.image);
  return (
    <div className="mt-3 flex min-w-0 gap-3 rounded-xl border border-line bg-bg-1 p-3">
      {ok && str(t.image) && <Pic src={t.image} alt={t.name} className="h-14 w-14 shrink-0 rounded-lg" />}
      <div className="min-w-0 flex-1">
        <NameLink url={t.url} className="font-semibold">
          {t.name}
        </NameLink>
        {t.note && <Md text={t.note} className="mt-0.5 text-[13px] text-fg-2" />}
        <dl className="m-0 mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[12px] text-fg-3">
          {axes.map((a, i) =>
            t.at[i] === null ? null : (
              <div key={i} className="flex gap-1">
                <dt translate="no">{a.name || `${a.low} ↔ ${a.high}`}</dt>
                <dd className="m-0 font-semibold text-fg-2 tabular-nums">{fmtNum(t.at[i])}</dd>
              </div>
            ),
          )}
        </dl>
      </div>
    </div>
  );
}

function Spectrum({ data }: { data: Data; done: boolean }) {
  const { axes, things } = useMemo(() => read(data), [data]);
  const [sel, setSel] = useState<number | null>(null);
  const at = sel !== null && sel < things.length ? sel : null;
  return (
    <Card>
      <Head title={data.title} sub={data.subtitle} />
      <div className="space-y-3">
        {axes.map((a, i) => (
          <Line key={i} axis={a} things={things} index={i} sel={at} onSel={setSel} single={axes.length === 1} />
        ))}
      </div>
      {at !== null ? <Detail t={things[at]} axes={axes} /> : things.length > 0 && <div className="mt-2 text-[12px] text-fg-3">{tr('Tap a name for its note.')}</div>}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

export const COMPARE_SPECTRUM_UIS: Record<string, AnswerUiView> = {
  spectrum: Spectrum,
};
