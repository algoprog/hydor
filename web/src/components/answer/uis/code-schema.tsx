// The database schema (code.tsx's `schema`): tables with their columns, keys, defaults and indexes, the relations between
// them listed and, where there is room, drawn; a search; and the CREATE TABLE statements made here (schema-sql.ts) for
// PostgreSQL, MySQL or SQLite.
import { useId, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Code2, Copy as CopyIcon, KeyRound, Link2, Search, Waypoints } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { CodeBlock } from '../../Markdown';
import { cx } from '../../ui';
import { Btn, Card, Head, Md, Seg, str, useKept, type Data } from '../kit';
import { DIALECTS, dialectOf, readTables, relationsOf, toSql, type Column, type Dialect, type Relation, type Table } from './schema-sql';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

async function copyText(t: string) {
  try {
    await navigator.clipboard.writeText(t);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = t;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

// ---- the diagram -------------------------------------------------------------------------------------------------------

const BOX_W = 168;
const HEAD_H = 28;
const ROW_H = 19;
const GAP_X = 52;
const GAP_Y = 16;
const SHOWN = 7;

interface Box {
  t: Table;
  x: number;
  y: number;
  h: number;
  rows: Column[];
  more: number;
}

/** Tables in columns, those pointed to on the left of those that point to them. */
function arrange(tables: Table[], relations: Relation[]) {
  const names = new Set(tables.map((t) => t.name));
  const depth = new Map<string, number>();
  const depthOf = (name: string, seen: Set<string>): number => {
    const known = depth.get(name);
    if (known !== undefined) return known;
    if (seen.has(name)) return 0;
    seen.add(name);
    const to = relations.filter((r) => r.from === name && r.to !== name && names.has(r.to));
    const d = to.length ? 1 + Math.max(...to.map((r) => depthOf(r.to, seen))) : 0;
    seen.delete(name);
    depth.set(name, d);
    return d;
  };
  tables.forEach((t) => depthOf(t.name, new Set()));
  // A table that points nowhere moves right to sit beside the first that points to it, so its lines cross no other table.
  for (const t of tables) {
    if (relations.some((r) => r.from === t.name && r.to !== t.name && names.has(r.to))) continue;
    const from = relations.filter((r) => r.to === t.name && r.from !== t.name && names.has(r.from)).map((r) => depth.get(r.from)!);
    if (from.length) depth.set(t.name, Math.max(0, Math.min(...from) - 1));
  }
  const layers: Table[][] = [];
  for (const t of tables) (layers[depth.get(t.name)!] ??= []).push(t);
  const boxes = new Map<string, Box>();
  let x = 0;
  let height = 0;
  for (const layer of layers.filter(Boolean)) {
    // Each near the tables it points to, so the lines cross less.
    const pull = (t: Table) => {
      const ys = relations.filter((r) => r.from === t.name).flatMap((r) => (boxes.has(r.to) ? [boxes.get(r.to)!.y] : []));
      return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : Infinity;
    };
    let y = 0;
    for (const t of [...layer].sort((a, b) => pull(a) - pull(b) || 0)) {
      const keys = t.columns.filter((c) => c.pk || c.fk || relations.some((r) => r.to === t.name && r.target === c.name));
      const rows = t.columns.length <= SHOWN ? t.columns : t.columns.filter((c) => keys.includes(c) || t.columns.indexOf(c) < SHOWN - keys.length);
      const more = t.columns.length - rows.length;
      const h = HEAD_H + (rows.length + (more ? 1 : 0)) * ROW_H + 6;
      boxes.set(t.name, { t, x, y, h, rows, more });
      y += h + GAP_Y;
    }
    height = Math.max(height, y - GAP_Y);
    x += BOX_W + GAP_X;
  }
  return { boxes, width: x - GAP_X, height };
}

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function Diagram({ tables, relations, picked, pick }: { tables: Table[]; relations: Relation[]; picked: string; pick: (t: string) => void }) {
  const id = useId().replace(/:/g, '');
  const { boxes, width, height } = useMemo(() => arrange(tables, relations), [tables, relations]);
  const rowY = (b: Box, column: string) => {
    const i = b.rows.findIndex((c) => c.name === column);
    return b.y + (i < 0 ? HEAD_H / 2 : HEAD_H + i * ROW_H + ROW_H / 2 + 2);
  };
  // Room on both sides for lines that loop round (a table pointing to itself, or into its own column).
  const pad = 30;
  const w = width + pad * 2;
  const h = height + 4;
  return (
    // Never drawn smaller than it is made: the labels stay 10 px and more, and a narrow card scrolls the diagram sideways.
    <div className="overflow-x-auto rounded-xl border border-line bg-bg-1 p-2">
      <svg viewBox={`${-pad} -2 ${w} ${h}`} className="mx-auto block h-auto" style={{ width: '100%', maxWidth: w, minWidth: w }} role="img" aria-label={tr('How the tables relate')}>
        <defs>
          {[false, true].map((on) => (
            <marker key={String(on)} id={`${id}${on ? 'on' : 'off'}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill={on ? 'var(--accent)' : 'var(--fg-3)'} />
            </marker>
          ))}
        </defs>
        {relations.map((r, i) => {
          const a = boxes.get(r.from);
          const b = boxes.get(r.to);
          if (!a || !b) return null;
          const y1 = rowY(a, r.column);
          const y2 = rowY(b, r.target);
          let d: string;
          if (b.x < a.x) d = `M${a.x},${y1} C${a.x - GAP_X * 0.7},${y1} ${b.x + BOX_W + GAP_X * 0.7},${y2} ${b.x + BOX_W},${y2}`;
          else if (b.x > a.x) d = `M${a.x + BOX_W},${y1} C${a.x + BOX_W + GAP_X * 0.7},${y1} ${b.x - GAP_X * 0.7},${y2} ${b.x},${y2}`;
          else d = `M${a.x + BOX_W},${y1} C${a.x + BOX_W + 34},${y1} ${b.x + BOX_W + 34},${a === b && y1 === y2 ? y2 - 14 : y2} ${b.x + BOX_W},${a === b && y1 === y2 ? y2 - 6 : y2}`;
          const on = picked === r.from || picked === r.to;
          return <path key={i} d={d} fill="none" stroke={on ? 'var(--accent)' : 'var(--fg-3)'} strokeWidth={on ? 1.8 : 1.1} strokeDasharray={r.optional ? '4 3' : undefined} opacity={picked && !on ? 0.3 : 0.85} markerEnd={`url(#${id}${on ? 'on' : 'off'})`} />;
        })}
        {[...boxes.values()].map((b) => {
          const on = picked === b.t.name;
          return (
            <g key={b.t.name} onClick={() => pick(b.t.name)} className="cursor-pointer">
              <rect x={b.x} y={b.y} width={BOX_W} height={b.h} rx={8} fill="var(--panel)" stroke={on ? 'var(--accent)' : 'var(--line-2)'} strokeWidth={on ? 1.6 : 1} />
              <path d={`M${b.x},${b.y + HEAD_H} h${BOX_W}`} stroke="var(--line)" />
              <text x={b.x + 10} y={b.y + 18} fontSize={12.5} fontWeight={650} fill={on ? 'var(--accent)' : 'var(--fg)'}>
                {cut(b.t.name, 22)}
              </text>
              {b.rows.map((c, i) => {
                const y = b.y + HEAD_H + i * ROW_H + ROW_H / 2 + 6;
                const name = cut(c.name, 16);
                return (
                  <g key={c.name} fontSize={11}>
                    <text x={b.x + 10} y={y} fill={c.pk ? 'var(--fg)' : 'var(--fg-2)'} fontWeight={c.pk ? 600 : 400}>
                      {name}
                    </text>
                    <text x={b.x + BOX_W - 8} y={y} textAnchor="end" fontSize={10.5} fill={c.pk ? 'var(--warn)' : c.fk ? 'var(--accent)' : 'var(--fg-3)'}>
                      {c.pk ? 'PK' : c.fk ? 'FK' : cut(c.type, Math.max(4, 22 - name.length))}
                    </text>
                  </g>
                );
              })}
              {b.more > 0 && (
                <text x={b.x + 10} y={b.y + HEAD_H + b.rows.length * ROW_H + ROW_H / 2 + 6} fontSize={10.5} fill="var(--fg-3)">
                  {fill(tr('+ {0} more'), b.more)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ---- the tables --------------------------------------------------------------------------------------------------------

function Flag({ children, className, title }: { children: React.ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx('inline-flex items-center gap-1 rounded px-1.5 text-[10.5px] leading-[1.6] font-semibold tracking-wide', className ?? 'bg-bg-2 text-fg-3')}>
      {children}
    </span>
  );
}

function TableView({ t, needle, on, pick, setRef }: { t: Table; needle: string; on: boolean; pick: (name: string) => void; setRef: (el: HTMLElement | null) => void }) {
  const keys = t.columns.filter((c) => c.pk).length;
  return (
    <section ref={setRef} className={cx('min-w-0 overflow-hidden rounded-xl border transition-colors', on ? 'border-accent ring-1 ring-accent' : 'border-line')}>
      <div className="border-b border-line bg-bg-1 px-3 py-2">
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          <h4 className="m-0 min-w-0 font-mono text-[13.5px] font-semibold break-all">{t.name}</h4>
          <span className="shrink-0 text-[11.5px] text-fg-3">{t.columns.length === 1 ? tr('1 column') : fill(tr('{0} columns'), t.columns.length)}</span>
        </div>
        {t.note && <Md text={t.note} className="text-[12px] text-fg-3" />}
      </div>
      <ul className="m-0 list-none p-0">
        {t.columns.map((c) => {
          const hit = !!needle && `${c.name} ${c.type}`.toLowerCase().includes(needle);
          return (
            <li key={c.name} className={cx('border-b border-line/60 px-3 py-1.5 last:border-b-0', hit && 'bg-accent-soft')}>
              <div className="flex min-w-0 items-baseline justify-between gap-3">
                <span className={cx('relative min-w-0 pl-[17px] font-mono text-[12.5px] break-all', c.pk && 'font-semibold')}>
                  {c.pk ? <KeyRound size={11} className="absolute top-[4px] left-0 text-warn" aria-label={tr('Primary key')} /> : c.fk ? <Link2 size={11} className="absolute top-[4px] left-0 text-accent" aria-label={tr('Foreign key')} /> : null}
                  {c.name}
                </span>
                <span className="max-w-[55%] shrink-0 text-right font-mono text-[12px] break-words text-fg-3 [overflow-wrap:anywhere]">{c.type}</span>
              </div>
              {(c.pk || c.unique || c.nullable || c.def !== null || c.fk || c.note) && (
                <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1 pl-[17px]">
                  {c.pk && <Flag className="bg-warn/12 text-warn">{keys > 1 ? tr('PART OF KEY') : 'PK'}</Flag>}
                  {c.unique && !c.pk && <Flag title={tr('Unique')}>UNIQUE</Flag>}
                  {c.nullable && <Flag title={tr('May be empty')}>NULL</Flag>}
                  {c.def !== null && <span className="min-w-0 font-mono text-[11.5px] break-all text-fg-3">= {String(c.def)}</span>}
                  {c.fk && (
                    <button type="button" onClick={() => pick(c.fk!.table)} className="inline-flex min-h-6 min-w-0 items-center gap-1 rounded bg-accent-soft px-1.5 font-mono text-[11.5px] leading-[1.6] break-all text-accent hover:underline" title={fill(tr('Go to {0}'), c.fk.table)}>
                      <ArrowRight size={11} className="shrink-0" />
                      {c.fk.table}.{c.fk.column}
                    </button>
                  )}
                  {c.note && <span className="min-w-0 text-[12px] text-fg-3">{c.note}</span>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {t.indexes.length > 0 && (
        <div className="border-t border-line bg-bg-1/60 px-3 py-1.5">
          {t.indexes.map((x, i) => (
            <div key={i} className="flex min-w-0 flex-wrap items-center gap-1.5 py-px text-[11.5px]">
              <Flag>{x.unique ? 'UNIQUE INDEX' : 'INDEX'}</Flag>
              <span className="min-w-0 font-mono break-all text-fg-2">({x.columns.join(', ')})</span>
              {x.name && <span className="min-w-0 font-mono break-all text-fg-3">{x.name}</span>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function Schema({ data, done }: { data: Data; done: boolean }) {
  const sig = JSON.stringify(data.tables ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tables = useMemo(() => readTables(data.tables), [sig]);
  const relations = useMemo(() => relationsOf(tables), [tables]);
  const [dialectKept, setDialect] = useKept<Dialect | ''>('dialect', '');
  const dialect: Dialect = DIALECTS.some((d) => d.id === dialectKept) ? (dialectKept as Dialect) : dialectOf(data.dialect);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState('');
  const [showSql, setShowSql] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [copied, setCopied] = useState(false);
  const refs = useRef(new Map<string, HTMLElement>());
  const sql = useMemo(() => (done ? toSql(tables, dialect) : ''), [tables, dialect, done]);
  const needle = q.trim().toLowerCase();
  const shown = needle ? tables.filter((t) => t.name.toLowerCase().includes(needle) || t.columns.some((c) => `${c.name} ${c.type}`.toLowerCase().includes(needle))) : tables;
  const listed = needle ? relations.filter((r) => `${r.from}.${r.column} ${r.to}.${r.target}`.toLowerCase().includes(needle)) : relations;
  const pick = (name: string) => {
    setQ('');
    setPicked((p) => (p === name ? '' : name));
    requestAnimationFrame(() => refs.current.get(name)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };
  const copy = () => {
    void copyText(sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const columns = tables.reduce((n, t) => n + t.columns.length, 0);
  return (
    <Card>
      <Head title={data.title} sub={data.note} aside={tables.length ? <span className="text-[12px] whitespace-nowrap text-fg-3">{tables.length === 1 ? tr('1 table') : fill(tr('{0} tables'), tables.length)}</span> : undefined} />
      {done && tables.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Seg size="sm" options={DIALECTS.map((d) => ({ value: d.id, label: d.label }))} value={dialect} onChange={(v) => setDialect(v as Dialect)} />
          <Btn primary icon={copied ? <Check size={13} /> : <CopyIcon size={13} />} onClick={copy}>
            {copied ? tr('Copied') : tr('Copy as SQL')}
          </Btn>
          <Btn icon={<Code2 size={13} />} onClick={() => setShowSql((v) => !v)}>
            {showSql ? tr('Hide SQL') : tr('Show SQL')}
          </Btn>
        </div>
      )}
      {showSql && done && (
        <div className="mb-3 max-h-96 overflow-auto">
          <CodeBlock code={sql} lang="sql" />
        </div>
      )}
      {relations.length > 0 && (
        <div className="mb-3">
          <Btn icon={<Waypoints size={13} />} onClick={() => setDrawn((v) => !v)} className="mb-2 @2xl:hidden">
            {drawn ? tr('Hide diagram') : tr('Show diagram')}
          </Btn>
          <div className={cx('@2xl:block', drawn ? 'block' : 'hidden')}>
            <Diagram tables={tables} relations={relations} picked={picked} pick={pick} />
          </div>
        </div>
      )}
      {done && (tables.length > 3 || columns > 20) && (
        <div className="relative mb-3">
          <Search size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search tables and columns')} aria-label={tr('Search tables and columns')} className="h-8 w-full rounded-lg border border-line bg-bg-1 pr-2 pl-8 text-[13px] outline-none focus:border-accent" />
        </div>
      )}
      <div className="grid items-start gap-2.5 @2xl:grid-cols-2">
        {shown.map((t) => (
          <TableView
            key={t.name}
            t={t}
            needle={needle}
            on={picked === t.name}
            pick={pick}
            setRef={(el) => {
              if (el) refs.current.set(t.name, el);
              else refs.current.delete(t.name);
            }}
          />
        ))}
      </div>
      {needle && !shown.length && <div className="py-3 text-center text-[13px] text-fg-3">{fill(tr('Nothing matches “{0}”'), str(q))}</div>}
      {listed.length > 0 && (
        <div className="mt-3.5 border-t border-line pt-3">
          <h4 className="aui-h4 mb-1.5">{tr('Relations')}</h4>
          <ul className="m-0 list-none space-y-1 p-0">
            {listed.map((r, i) => (
              <li key={i} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px]">
                <button type="button" onClick={() => pick(r.from)} className="min-h-6 min-w-0 font-mono break-all hover:text-accent">
                  {r.from}.{r.column}
                </button>
                <ArrowRight size={12} className="shrink-0 text-fg-3" aria-label={tr('points to')} />
                <button type="button" onClick={() => pick(r.to)} className="min-h-6 min-w-0 font-mono break-all hover:text-accent">
                  {r.to}.{r.target}
                </button>
                <span className="text-[12px] text-fg-3">
                  {r.one ? tr('one to one') : tr('many to one')}
                  {r.optional ? ` · ${tr('optional')}` : ''}
                  {r.onDelete ? ` · ON DELETE ${r.onDelete}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
