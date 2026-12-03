// The family tree (people.tsx's `family-tree`): people across generations, partners side by side and children under
// them, a tap on someone showing their details and lighting up their ancestors and descendants; a list by generation
// where there is little room. The layout is worked out in family-layout.ts.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { useWidth } from '../charts';
import { arr, Avatar, Btn, Card, Chip, fmtNum, Head, isObj, Md, NameLink, num, Seg, str, textOf, words, type Data } from '../kit';
import { layoutFamily, lineOf, relate, siblingsOf, type Family, type Layout, type Relations } from './family-layout';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

interface Person {
  id: string;
  name: string;
  born: string;
  died: string;
  role: string;
  parents: string[];
  partners: string[];
  image: string;
  note: string;
  url: string;
}

const refs = (...v: unknown[]) => v.flatMap((x) => (Array.isArray(x) ? x.map((y) => textOf(y, 'id', 'name')) : words(x))).filter(Boolean);

function peopleOf(data: Data): Person[] {
  return arr(data.people ?? data.members ?? data.nodes)
    .map((p) => (isObj(p) ? p : { name: str(p) }))
    .slice(0, 250)
    .map((p) => ({
      id: str(p.id),
      name: textOf(p, 'name', 'label'),
      born: str(p.born ?? p.birth),
      died: str(p.died ?? p.death),
      role: str(p.role ?? p.title ?? p.occupation),
      // "father" and "mother" are read as one name each: a name may hold a comma.
      parents: [...refs(p.parents), ...[p.father, p.mother].map((x) => str(x)).filter(Boolean)],
      partners: refs(p.partners ?? p.spouses ?? p.partner ?? p.spouse),
      image: str(p.image ?? p.photo ?? p.picture),
      note: str(p.note ?? p.bio),
      url: str(p.url ?? p.link),
    }))
    .filter((p) => p.name);
}

const years = (p: Person) => (p.born && p.died ? `${p.born}–${p.died}` : p.born ? fill(tr('born {0}'), p.born) : p.died ? fill(tr('died {0}'), p.died) : '');
/** How long someone lived, or has: from plain years only, give or take the birthday. */
function age(p: Person): string {
  const [b, d] = [p.born, p.died].map((s) => (/^\d{3,4}(-\d{2}-\d{2})?$/.test(s) ? num(s.slice(0, 4)) : null));
  return b !== null && d !== null && d >= b && d - b < 130 ? fill(tr('lived about {0} years'), fmtNum(d - b)) : '';
}

const SIZES = { boxW: 164, boxH: 66, pairGap: 22, gap: 26, lane: 9 };

/** The lines of a family, and of those the ones on the way to someone lit: up through their ancestors or down through their descendants. */
function paths(f: Family, l: Layout, lit: { up: Set<number>; down: Set<number> } | null): { base: string[]; hot: string[]; dashed: boolean } {
  const mid = (i: number) => l.x[i] + SIZES.boxW / 2;
  const base: string[] = [];
  const hot: string[] = [];
  const pairLine = () => {
    const [a, b] = l.x[f.parents[0]] <= l.x[f.parents[1]] ? f.parents : [f.parents[1], f.parents[0]];
    return `M${l.x[a] + SIZES.boxW} ${l.y[a] + SIZES.boxH / 2}H${l.x[b]}`;
  };
  if (f.adjacent) base.push(pairLine());
  if (f.laneY !== null) {
    const xs = [...f.from.map((p) => p.x), ...f.kids.map(mid)];
    for (const p of f.from) base.push(`M${p.x} ${p.y}V${f.laneY}`);
    base.push(`M${Math.min(...xs)} ${f.laneY}H${Math.max(...xs)}`);
    for (const c of f.kids) base.push(`M${mid(c)} ${f.laneY}V${l.y[c]}`);
    if (lit)
      for (const c of f.kids) {
        const on = (set: Set<number>) => set.has(c) && f.parents.some((p) => set.has(p));
        if (!on(lit.up) && !on(lit.down)) continue;
        const through = on(lit.up) ? lit.up : lit.down;
        const from = f.adjacent ? f.from : f.from.filter((p) => through.has(p.parent));
        for (const p of from) hot.push(`M${p.x} ${p.y}V${f.laneY}H${mid(c)}V${l.y[c]}`);
        if (f.adjacent) hot.push(pairLine());
      }
  }
  return { base, hot, dashed: !f.kids.length && !f.adjacent };
}

function Box({ p, on, dim, kin, onClick, style }: { p: Person; on: boolean; dim: boolean; kin: string; onClick: () => void; style: React.CSSProperties }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={[p.name, years(p), p.role, kin].filter(Boolean).join(', ')}
      title={p.name}
      onClick={onClick}
      style={style}
      className={cx('absolute flex items-center gap-1.5 overflow-hidden rounded-xl border px-1.5 text-left transition-opacity', on ? 'border-accent bg-accent-soft ring-1 ring-accent' : kin ? 'border-accent/55 bg-bg-1' : 'border-line bg-bg-1 hover:border-line-2', dim && 'opacity-40')}
    >
      <Avatar name={p.name} image={p.image} className="h-8 w-8 text-[11px]" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[12px] leading-[1.25] font-semibold text-fg [overflow-wrap:anywhere]">{p.name}</span>
        {(p.born || p.died) && <span className="block truncate text-[10.5px] leading-[1.35] text-fg-3 tabular-nums">{years(p)}</span>}
        {!p.born && !p.died && p.role && <span className="line-clamp-2 text-[10.5px] leading-[1.3] text-fg-3">{p.role}</span>}
      </span>
    </button>
  );
}

interface Lit {
  i: number;
  up: Set<number>;
  down: Set<number>;
}

const kinOf = (lit: Lit | null, i: number) => (!lit || i === lit.i ? '' : lit.up.has(i) ? tr('Ancestor') : lit.down.has(i) ? tr('Descendant') : '');

function Chart({ people, rel, layout, lit, pick, room }: { people: Person[]; rel: Relations; layout: Layout; lit: Lit | null; pick: (i: number) => void; room: number }) {
  const [zoom, setZoom] = useState<'auto' | 'fit' | 'full'>('auto');
  const pad = 2;
  const width = layout.width + pad * 2;
  const height = layout.height + pad * 2;
  const fit = room > 0 ? Math.min(1, (room - 2) / width) : 1;
  // Left to itself a wide tree shrinks no further than its names stay easy to read, and scrolls beyond that.
  const scale = zoom === 'fit' ? Math.max(0.2, fit) : zoom === 'full' ? 1 : Math.max(0.84, fit);
  const up = lit ? new Set([lit.i, ...lit.up]) : new Set<number>();
  const down = lit ? new Set([lit.i, ...lit.down]) : new Set<number>();
  const lines = layout.families.map((f) => paths(f, layout, lit ? { up, down } : null));
  const near = (i: number) => !lit || up.has(i) || down.has(i) || rel.partners[lit.i].includes(i);
  // A tree that scrolls opens on the middle of its oldest generation, not on an empty corner.
  const scroller = useRef<HTMLDivElement>(null);
  const top = (layout.rows[0] ?? []).map((i) => layout.x[i]);
  const middle = top.length ? pad + (Math.min(...top) + Math.max(...top) + SIZES.boxW) / 2 : width / 2;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = middle * scale - el.clientWidth / 2;
  }, [middle, scale, room]);
  return (
    <div>
      {/* Only for a tree that, left to itself, scrolls: a little too wide, it just shrinks to fit. */}
      {fit < 0.84 && (
        <div className="mb-1.5 flex justify-end">
          <Btn icon={zoom === 'fit' ? <Maximize2 size={13} /> : <Minimize2 size={13} />} onClick={() => setZoom(zoom === 'fit' ? 'full' : 'fit')}>
            {zoom === 'fit' ? tr('Full size') : tr('Fit it all')}
          </Btn>
        </div>
      )}
      <div ref={scroller} className="overflow-x-auto pb-1">
        <div className="relative mx-auto overflow-hidden" style={{ width: Math.ceil(width * scale), height: Math.ceil(height * scale) }}>
          <div className="absolute top-0 left-0 origin-top-left" style={{ width, height, transform: `scale(${scale})` }}>
            <div className="absolute" style={{ left: pad, top: pad, width: layout.width, height: layout.height }}>
              <svg width={layout.width} height={layout.height} className="absolute top-0 left-0 overflow-visible" fill="none" aria-hidden>
                {lines.map((l, k) => (
                  <path key={k} d={l.base.join('')} stroke="var(--fg-3)" strokeOpacity={lit ? 0.25 : 0.55} strokeWidth={1.2} strokeDasharray={l.dashed ? '4 3' : undefined} />
                ))}
                {lines.map((l, k) => (l.hot.length ? <path key={`h${k}`} d={l.hot.join('')} stroke="var(--accent)" strokeWidth={2.2} strokeLinejoin="round" /> : null))}
              </svg>
              {people.map((p, i) => (
                <Box key={i} p={p} on={lit?.i === i} dim={!near(i)} kin={kinOf(lit, i)} onClick={() => pick(i)} style={{ left: layout.x[i], top: layout.y[i], width: SIZES.boxW, height: SIZES.boxH }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const names = (people: Person[], list: number[]) => list.map((i) => people[i].name);
const andList = (l: string[]) => (l.length < 2 ? (l[0] ?? '') : fill(tr('{0} and {1}'), l.slice(0, -1).join(', '), l[l.length - 1]));

/** Someone's details: who they are, and their closest relations, each a tap away. */
function Detail({ people, rel, i, pick, close, bare }: { people: Person[]; rel: Relations; i: number; pick: (i: number) => void; close: () => void; bare?: boolean }) {
  const p = people[i];
  const up = lineOf(rel, i, true).size;
  const down = lineOf(rel, i, false).size;
  const group = (label: string, list: number[]) =>
    list.length ? (
      <div className="flex flex-wrap items-baseline gap-1.5">
        <span className="min-w-16 text-[12px] text-fg-3">{label}</span>
        {list.map((k) => (
          <button key={k} type="button" onClick={() => pick(k)} className="inline-flex min-h-6 max-w-full items-center rounded-full border border-line bg-panel px-2.5 py-0.5 text-left text-[12px] font-medium hover:bg-bg-2">
            {people[k].name}
          </button>
        ))}
      </div>
    ) : null;
  return (
    <div className={cx(!bare && 'mt-3 rounded-xl border border-line bg-bg-1 p-3')} role="region" aria-label={p.name}>
      {!bare && (
        <div className="flex items-start gap-3">
          <Avatar name={p.name} image={p.image} className="h-14 w-14 text-[16px]" />
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold">
              <NameLink url={p.url}>{p.name}</NameLink>
            </div>
            <div className="text-[12.5px] text-fg-3">{[years(p), age(p), p.role].filter(Boolean).join(' · ')}</div>
          </div>
          <Btn icon={<X size={14} />} title={tr('Close')} onClick={close} />
        </div>
      )}
      {bare && (age(p) || p.url) && (
        <div className="text-[12.5px] text-fg-3">
          {age(p)} {p.url && <NameLink url={p.url}>{tr('Read more')}</NameLink>}
        </div>
      )}
      {p.note && <Md text={p.note} className="mt-2 text-[13px] text-fg-2" />}
      <div className="mt-2 space-y-1.5">
        {group(tr('Parents'), rel.parents[i])}
        {group(tr('Partners'), rel.partners[i])}
        {group(tr('Siblings'), siblingsOf(rel, i))}
        {group(tr('Children'), rel.children[i])}
      </div>
      {(up > 0 || down > 0) && <div className="mt-2 text-[12px] text-fg-3">{[up ? (up === 1 ? tr('1 ancestor here') : fill(tr('{0} ancestors here'), up)) : '', down ? (down === 1 ? tr('1 descendant here') : fill(tr('{0} descendants here'), down)) : ''].filter(Boolean).join(' · ')}</div>}
    </div>
  );
}

function List({ people, rel, layout, lit, pick }: { people: Person[]; rel: Relations; layout: Layout; lit: Lit | null; pick: (i: number | null) => void }) {
  const gens = [...new Set(layout.gen)].sort((a, b) => a - b);
  return (
    <div className="space-y-3.5">
      {gens.map((g, n) => {
        const here = layout.rows.flat().filter((i) => layout.gen[i] === g);
        return (
          <section key={g}>
            <h4 className="aui-h4 mb-1.5">{fill(tr('Generation {0}'), n + 1)}</h4>
            <ul className="m-0 list-none space-y-1.5 p-0">
              {here.map((i) => {
                const p = people[i];
                const on = lit?.i === i;
                const kin = kinOf(lit, i);
                const line: ReactNode[] = [];
                if (rel.parents[i].length) line.push(fill(tr('Child of {0}'), andList(names(people, rel.parents[i]))));
                if (rel.partners[i].length) line.push(fill(tr('Partner of {0}'), andList(names(people, rel.partners[i]))));
                return (
                  <li key={i} className={cx('rounded-xl border', on ? 'border-accent bg-accent-soft' : kin ? 'border-accent/55' : 'border-line', lit && !on && !kin && !rel.partners[lit.i].includes(i) && 'opacity-55')}>
                    <button type="button" aria-expanded={on} onClick={() => pick(on ? null : i)} className="flex w-full items-start gap-2.5 p-2 text-left">
                      <Avatar name={p.name} image={p.image} className="h-9 w-9 text-[12px]" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="min-w-0 text-[13.5px] leading-snug font-semibold [overflow-wrap:anywhere]">{p.name}</span>
                          {kin && <Chip tone="accent">{kin}</Chip>}
                        </span>
                        {(p.born || p.died || p.role) && <span className="block text-[12px] text-fg-3">{[years(p), p.role].filter(Boolean).join(' · ')}</span>}
                        {line.map((t, k) => (
                          <span key={k} className="block text-[12px] text-fg-3">
                            {t}
                          </span>
                        ))}
                      </span>
                    </button>
                    {on && (
                      <div className="border-t border-line/70 px-2.5 pt-2 pb-2.5">
                        <Detail people={people} rel={rel} i={i} pick={pick} close={() => pick(null)} bare />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function FamilyTree({ data, done }: { data: Data; done: boolean }) {
  const people = peopleOf(data);
  const rel = relate(people);
  const layout = layoutFamily(rel, SIZES);
  const [ref, room] = useWidth<HTMLDivElement>();
  const [view, setView] = useState<'chart' | 'list' | null>(null);
  const shown = view ?? (room && room < 520 ? 'list' : 'chart');
  const focus = str(data.focus).trim().toLowerCase();
  const first = focus ? people.findIndex((p) => p.id.toLowerCase() === focus || p.name.toLowerCase() === focus) : -1;
  const [sel, setSel] = useState<number | null | undefined>(undefined);
  const at = sel === undefined ? (done && first >= 0 ? first : null) : sel !== null && sel < people.length ? sel : null;
  const lit: Lit | null = at === null ? null : { i: at, up: new Set(lineOf(rel, at, true).keys()), down: new Set(lineOf(rel, at, false).keys()) };
  const generations = new Set(layout.gen).size;
  return (
    <Card>
      <Head
        title={data.title}
        sub={data.note}
        aside={
          people.length > 1 ? (
            <Seg
              size="sm"
              value={shown}
              onChange={setView}
              options={[
                { value: 'chart', label: tr('Tree') },
                { value: 'list', label: tr('List') },
              ]}
            />
          ) : undefined
        }
      />
      <div ref={ref}>
        {people.length > 0 &&
          (shown === 'chart' ? (
            <>
              <Chart people={people} rel={rel} layout={layout} lit={lit} pick={(i) => setSel(at === i ? null : i)} room={room} />
              {at !== null && <Detail people={people} rel={rel} i={at} pick={setSel} close={() => setSel(null)} />}
            </>
          ) : (
            <List people={people} rel={rel} layout={layout} lit={lit} pick={setSel} />
          ))}
      </div>
      {done && people.length > 1 && (
        <div className="mt-2.5 text-[11.5px] text-fg-3">
          {[fill(tr('{0} people'), people.length), generations > 1 ? fill(tr('{0} generations'), generations) : '', at === null ? tr('Tap someone to light up their ancestors and descendants.') : ''].filter(Boolean).join(' · ')}
        </div>
      )}
    </Card>
  );
}
