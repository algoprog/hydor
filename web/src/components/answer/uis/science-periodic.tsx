// The answer UI for the periodic table: all 118 elements in their places, coloured by category or by a property with a
// scale, the elements an answer is about marked with its notes, and a card for the one that is tapped
// (shared/answer-ui/science.ts has what it takes; science-elements.ts the data).
import { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, fmtNum, Head, isObj, KeyValues, Md, Section, str, useKept, type Data } from '../kit';
import { useWidth } from '../charts';
import { fill } from './data-math';
import { cellOf, ELEMENTS, findElement, position, valueOf, type Category, type Element, type Property } from './science-elements';

type Colour = Property;

const COLOURS: Colour[] = ['category', 'mass', 'en', 'mp', 'bp', 'density', 'year', 'state'];
const COLOUR_NAME: Record<Colour, () => string> = {
  category: () => tr('Category'),
  mass: () => tr('Atomic mass'),
  en: () => tr('Electronegativity'),
  mp: () => tr('Melting point'),
  bp: () => tr('Boiling point'),
  density: () => tr('Density'),
  year: () => tr('Year of discovery'),
  state: () => tr('State at room temperature'),
};

/** What agents call each way of colouring. */
function colourOf(v: unknown): Colour {
  const s = str(v).toLowerCase().replace(/[\s_-]+/g, '');
  if (/^(mass|atomicmass|weight|atomicweight)/.test(s)) return 'mass';
  if (/^(en|electroneg|pauling)/.test(s)) return 'en';
  if (/^(mp|melt)/.test(s)) return 'mp';
  if (/^(bp|boil)/.test(s)) return 'bp';
  if (/^dens/.test(s)) return 'density';
  if (/^(year|discover|date)/.test(s)) return 'year';
  if (/^(state|phase)/.test(s)) return 'state';
  return 'category';
}

const CAT_NAME: Record<Category, () => string> = {
  alkali: () => tr('Alkali metal'),
  alkaline: () => tr('Alkaline earth metal'),
  transition: () => tr('Transition metal'),
  post: () => tr('Post-transition metal'),
  metalloid: () => tr('Metalloid'),
  nonmetal: () => tr('Reactive nonmetal'),
  halogen: () => tr('Halogen'),
  noble: () => tr('Noble gas'),
  lanthanide: () => tr('Lanthanide'),
  actinide: () => tr('Actinide'),
};
const CAT_COLOUR: Record<Category, string> = {
  alkali: 'var(--viz-8)',
  alkaline: 'var(--viz-2)',
  transition: 'var(--viz-1)',
  post: 'var(--viz-3)',
  metalloid: 'var(--viz-6)',
  nonmetal: 'var(--viz-4)',
  halogen: 'var(--viz-5)',
  noble: 'var(--viz-7)',
  lanthanide: 'color-mix(in oklab, var(--viz-3) 55%, var(--viz-1))',
  actinide: 'color-mix(in oklab, var(--viz-1) 50%, var(--viz-7))',
};
const CATEGORIES = Object.keys(CAT_NAME) as Category[];
const STATE_NAME = { solid: () => tr('Solid'), liquid: () => tr('Liquid'), gas: () => tr('Gas') };
const STATE_COLOUR = { solid: 'var(--viz-1)', liquid: 'var(--viz-3)', gas: 'var(--viz-2)' };
const BLOCK_NAME = { s: 's', p: 'p', d: 'd', f: 'f' };

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** "[Ne]3s2 3p5" as "[Ne] 3s² 3p⁵". */
const configText = (c: string) => c.replace(/(\d[spdf])(\d+)/g, (_, o: string, n: string) => o + [...n].map((d) => SUP[Number(d)]).join('')).replace(/\](?=\S)/, '] ');

const kelvin = (k: number) => `${fmtNum(k, { maximumFractionDigits: 2 })} K (${fmtNum(k - 273.15, { maximumFractionDigits: 1 })} °C)`;
const densityText = (d: number) => (d < 0.01 ? `${fmtNum(d * 1000, { maximumSignificantDigits: 4 })} g/L` : `${fmtNum(d, { maximumSignificantDigits: 4 })} g/cm³`);
/** The value of the property the table is coloured by, as short text. */
function shortValue(e: Element, p: Colour): string {
  const v = valueOf(e, p);
  if (p === 'year') return e.year === null ? tr('ancient') : String(e.year);
  if (v === null) return '—';
  if (p === 'density') return v < 0.01 ? fmtNum(v * 1000, { maximumSignificantDigits: 3 }) : fmtNum(v, { maximumSignificantDigits: 3 });
  if (p === 'mass') return fmtNum(v, { maximumFractionDigits: 2 });
  return fmtNum(v, { maximumFractionDigits: 2 });
}
const UNIT: Partial<Record<Colour, string>> = { mass: 'u', mp: 'K', bp: 'K', density: 'g/cm³' };

/** The element's background: its category's colour, or a place on the property's scale. */
function fillOf(e: Element, by: Colour): { background: string; borderColor: string; none: boolean } {
  if (by === 'category') {
    const c = CAT_COLOUR[e.cat];
    return { background: `color-mix(in oklab, ${c} 26%, var(--panel))`, borderColor: `color-mix(in oklab, ${c} 55%, var(--panel))`, none: false };
  }
  if (by === 'state') {
    const c = STATE_COLOUR[e.state];
    return { background: `color-mix(in oklab, ${c} 28%, var(--panel))`, borderColor: `color-mix(in oklab, ${c} 55%, var(--panel))`, none: false };
  }
  const pos = position(by, valueOf(e, by));
  if (pos === null) return { background: 'var(--bg-2)', borderColor: 'var(--line)', none: true };
  const share = Math.round(10 + 80 * pos);
  return { background: `color-mix(in oklab, var(--accent) ${share}%, var(--panel))`, borderColor: `color-mix(in oklab, var(--accent) ${Math.min(100, share + 15)}%, var(--panel))`, none: false };
}

interface Mark {
  el: Element;
  note: string;
}

function readMarks(data: Data): Mark[] {
  const seen = new Set<number>();
  return arr(data.highlight ?? data.elements ?? data.highlighted).flatMap((h): Mark[] => {
    const o = isObj(h) ? h : { element: h };
    const el = findElement(o.element ?? o.symbol ?? o.name ?? o.number ?? o.z);
    if (!el || seen.has(el.z)) return [];
    seen.add(el.z);
    return [{ el, note: str(o.note ?? o.text ?? o.why) }];
  });
}

const unstable = (e: Element) => e.z === 43 || e.z === 61 || (e.z >= 84 && e.z !== 90 && e.z !== 91 && e.z !== 92);

function ElementCard({ e, note, go }: { e: Element; note: string; go: (by: number) => void }) {
  const c = CAT_COLOUR[e.cat];
  const rows: { label: string; value: string; note?: string }[] = [
    { label: tr('Atomic mass'), value: `${fmtNum(e.mass, { maximumFractionDigits: 4 })} u`, note: unstable(e) ? tr('Mass number of its longest-lived isotope') : undefined },
    { label: tr('Electron configuration'), value: configText(e.config) },
    { label: tr('Group, period, block'), value: `${e.group ?? tr('f-block')} · ${e.period} · ${BLOCK_NAME[e.block]}` },
    { label: tr('State at room temperature'), value: STATE_NAME[e.state](), note: e.z >= 104 ? tr('Predicted: too few atoms have been made to know') : undefined },
    { label: tr('Melting point'), value: e.mp !== null ? kelvin(e.mp) : '—' },
    { label: tr('Boiling point'), value: e.bp !== null ? kelvin(e.bp) : '—' },
    { label: tr('Density'), value: e.density !== null ? densityText(e.density) : '—' },
    { label: tr('Electronegativity'), value: e.en !== null ? fmtNum(e.en, { maximumFractionDigits: 2 }) : '—', note: e.en !== null ? tr('Pauling scale') : undefined },
    { label: tr('Discovered'), value: e.year === null ? tr('Known since antiquity') : String(e.year), note: e.by || undefined },
  ];
  return (
    <div className="rounded-xl border border-line bg-bg-1 p-3.5" aria-live="polite">
      <div className="flex flex-wrap items-center gap-3">
        <div className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-xl border-2 text-center" style={{ borderColor: c, background: `color-mix(in oklab, ${c} 22%, var(--panel))` }}>
          <div>
            <div className="text-[11px] leading-none text-fg-2 tabular-nums">{e.z}</div>
            <div className="text-[28px] leading-none font-bold" translate="no">
              {e.sym}
            </div>
          </div>
        </div>
        <div className="min-w-0 grow basis-40">
          <h4 className="m-0 text-[20px] leading-tight font-semibold">{e.name}</h4>
          <Chip className="mt-1">{CAT_NAME[e.cat]()}</Chip>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <Btn onClick={() => go(-1)} icon={<ChevronLeft size={14} />} title={tr('Previous element')} />
          <Btn onClick={() => go(1)} icon={<ChevronRight size={14} />} title={tr('Next element')} />
        </div>
      </div>
      {note && <Md text={note} className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-[13.5px]" />}
      <KeyValues className="mt-3" cols={2} rows={rows} />
    </div>
  );
}

/** The scale under the table: the categories (a tap picks one out), a gradient, or the three states. */
function Legend({ by, focus, setFocus, present }: { by: Colour; focus: string | null; setFocus: (v: string | null) => void; present: Set<string> }) {
  if (by === 'category' || by === 'state') {
    const items: { key: string; name: string; colour: string }[] = by === 'category' ? CATEGORIES.map((c) => ({ key: c, name: CAT_NAME[c](), colour: CAT_COLOUR[c] })) : (['solid', 'liquid', 'gas'] as const).map((s) => ({ key: s, name: STATE_NAME[s](), colour: STATE_COLOUR[s] }));
    return (
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr('Legend')}>
        {items
          .filter((i) => present.has(i.key))
          .map((i) => (
            <button key={i.key} type="button" aria-pressed={focus === i.key} onClick={() => setFocus(focus === i.key ? null : i.key)} className={cx('inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px]', focus === i.key ? 'border-accent bg-accent-soft font-semibold' : 'border-line bg-panel text-fg-2')}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.colour }} aria-hidden />
              {i.name}
            </button>
          ))}
      </div>
    );
  }
  const vals = ELEMENTS.map((e) => valueOf(e, by)).filter((v): v is number => v !== null);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const text = (v: number) => (by === 'year' ? String(v) : by === 'density' ? densityText(v) : by === 'mp' || by === 'bp' ? `${fmtNum(v, { maximumFractionDigits: 0 })} K` : fmtNum(v, { maximumFractionDigits: 1 }));
  return (
    <div className="max-w-md">
      <div className="h-2.5 rounded-full" style={{ background: 'linear-gradient(to right, color-mix(in oklab, var(--accent) 10%, var(--panel)), var(--accent))' }} role="img" aria-label={`${text(lo)} → ${text(hi)}`} />
      <div className="mt-1 flex items-start justify-between gap-3 text-[12px] text-fg-3 tabular-nums">
        <span>{text(lo)}</span>
        {by === 'density' && <span className="text-center">{tr('log scale')}</span>}
        <span>{text(hi)}</span>
      </div>
      <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-fg-3">
        <span className="h-2.5 w-2.5 rounded-sm border border-line bg-bg-2" aria-hidden />
        {tr('no data')}
      </div>
    </div>
  );
}

export function PeriodicTable({ data, done }: { data: Data; done: boolean }) {
  const marks = useMemo(() => readMarks(data), [data]);
  const given = colourOf(data.color_by ?? data.colour_by ?? data.colour ?? data.color ?? data.by);
  const [picked, setPicked] = useKept<Colour | null>('colour', null);
  const by = picked ?? given;
  const first = findElement(data.select ?? data.selected ?? data.open) ?? marks[0]?.el ?? null;
  const [sel, setSel] = useKept<number | null>('element', null);
  const current = sel !== null ? ELEMENTS[sel - 1] : first;
  const [focus, setFocus] = useKept<string | null>('focus', null);
  const [ref, width] = useWidth<HTMLDivElement>();
  const marked = new Map(marks.map((m) => [m.el.z, m]));
  const dim = (e: Element) => (marks.length > 0 && !marked.has(e.z)) || (focus !== null && (by === 'category' ? e.cat : e.state) !== focus);
  // A card of 600 px or more fits the table whole; narrower, the table keeps cells a finger can hit and scrolls sideways.
  const fits = width >= 600;
  const cell = fits ? (width - 17 * 3) / 18 : 38;
  const roomy = cell >= 50;
  const present = new Set<string>(ELEMENTS.map((e) => (by === 'category' ? e.cat : e.state)));
  const go = (step: number) => setSel((((current?.z ?? 1) - 1 + step + 118) % 118) + 1);
  return (
    <Card>
      <Head title={data.title} sub={data.subtitle ?? data.intro} />
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-[12.5px] text-fg-2">
          {tr('Colour by')}
          <select value={by} onChange={(e) => setPicked(e.target.value as Colour)} className="h-8 rounded-lg border border-line bg-bg-1 px-2 text-[12.5px] outline-none focus:border-accent">
            {COLOURS.map((c) => (
              <option key={c} value={c}>
                {COLOUR_NAME[c]()}
              </option>
            ))}
          </select>
        </label>
        <Legend by={by} focus={focus} setFocus={setFocus} present={present} />
      </div>
      <div ref={ref} className="min-w-0">
        <div className={cx(!fits && 'overflow-x-auto pb-2')} role="group" aria-label={tr('The periodic table')}>
          <div className="grid" style={{ gridTemplateColumns: `repeat(18, ${cell}px)`, gridTemplateRows: `repeat(7, ${cell}px) 10px repeat(2, ${cell}px)`, gap: 3, width: 18 * cell + 17 * 3 }}>
            {ELEMENTS.map((e) => {
              const p = cellOf(e);
              const f = fillOf(e, by);
              const on = current?.z === e.z;
              const mark = marked.get(e.z);
              return (
                <button
                  key={e.z}
                  type="button"
                  onClick={() => setSel(e.z)}
                  aria-label={`${e.name} (${e.sym}), ${e.z}${mark ? `, ${tr('highlighted')}` : ''}`}
                  aria-pressed={on}
                  title={e.name}
                  className={cx('relative flex min-w-0 flex-col items-center justify-center overflow-hidden rounded-[5px] border text-center leading-none transition-opacity', on ? 'z-[1] outline-2 outline-offset-1 outline-fg' : '', mark && 'ring-2 ring-accent ring-offset-1 ring-offset-panel', dim(e) && !on ? 'opacity-50' : '')}
                  style={{ gridColumn: p.col + 1, gridRow: p.row + 1, background: f.background, borderColor: f.borderColor }}
                >
                  <span className="text-[10px] text-fg-2 tabular-nums">{e.z}</span>
                  <span className={cx('font-bold', cell >= 36 ? 'text-[14px]' : 'text-[12px]')} translate="no">
                    {e.sym}
                  </span>
                  {roomy && <span className="max-w-full truncate text-[10px] text-fg-2">{e.name}</span>}
                  {by !== 'category' && by !== 'state' && cell >= 34 && <span className="text-[10px] text-fg-2 tabular-nums">{shortValue(e, by)}</span>}
                </button>
              );
            })}
            {[
              [5, '57–71'],
              [6, '89–103'],
            ].map(([row, text]) => (
              <div key={row} className="grid place-items-center rounded-[5px] border border-dashed border-line text-[10px] text-fg-3" style={{ gridColumn: 3, gridRow: Number(row) + 1 }} aria-hidden>
                {text}
              </div>
            ))}
          </div>
        </div>
        {!fits && <div className="mt-1 text-[12px] text-fg-3">{tr('Swipe the table sideways to see all of it.')}</div>}
      </div>
      {by !== 'category' && by !== 'state' && UNIT[by] && <div className="mt-1 text-[12px] text-fg-3">{fill(tr('Each element shows its value in {0}.'), UNIT[by] as string)}</div>}
      {current && done && (
        <div className="mt-3">
          <ElementCard e={current} note={marked.get(current.z)?.note ?? ''} go={go} />
        </div>
      )}
      {!current && done && <div className="mt-3 text-[13px] text-fg-3">{tr('Tap an element for its card.')}</div>}
      {marks.length > 0 && (
        <Section title={tr('In this answer')} className="mt-4">
          <ul className="m-0 list-none space-y-1.5 p-0">
            {marks.map((m) => (
              <li key={m.el.z}>
                <button type="button" onClick={() => setSel(m.el.z)} className={cx('flex w-full items-start gap-2.5 rounded-lg px-1 py-1 text-left', current?.z === m.el.z && 'bg-accent-soft')}>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border text-[13px] font-bold" style={{ borderColor: CAT_COLOUR[m.el.cat], background: `color-mix(in oklab, ${CAT_COLOUR[m.el.cat]} 24%, var(--panel))` }} translate="no">
                    {m.el.sym}
                  </span>
                  <span className="min-w-0 flex-1 text-[13.5px]">
                    <b className="font-semibold">{m.el.name}</b> <span className="text-fg-3">{m.el.z}</span>
                    {m.note && <Md text={m.note} className="text-fg-2" />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
