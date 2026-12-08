// A column's stats in the Columns panel: its type, how many are empty and how many different, a small histogram of its
// numbers or dates (or its commonest values), and, opened, the smallest, the largest and the mean.
import { useEffect, useRef, useState } from 'react';
import { Binary, Braces, Calendar, CalendarClock, ChevronDown, ChevronRight, Clock, Hash, ToggleLeft, TriangleAlert, Type } from 'lucide-react';
import type { ColumnStats, ColumnType, TableColumn } from '@shared/tables';
import { cx, Throbber } from '../../../components/ui';
import { useColumnStats } from './data';
import { count, dateEdge, short, TYPE_NAME } from './format';

export function TypeIcon({ type, size = 13 }: { type: ColumnType; size?: number }) {
  const p = { size, className: 'shrink-0 text-fg-3', 'aria-hidden': true } as const;
  switch (type) {
    case 'integer':
    case 'number':
      return <Hash {...p} />;
    case 'boolean':
      return <ToggleLeft {...p} />;
    case 'date':
      return <Calendar {...p} />;
    case 'datetime':
      return <CalendarClock {...p} />;
    case 'time':
      return <Clock {...p} />;
    case 'nested':
      return <Braces {...p} />;
    case 'binary':
      return <Binary {...p} />;
    default:
      return <Type {...p} />;
  }
}

/** Bars of a histogram, each as tall as its count; the edges below. */
export function Histogram({ stats, height = 36 }: { stats: ColumnStats; height?: number }) {
  const h = stats.histogram;
  if (!h) return null;
  const max = Math.max(1, ...h.counts);
  const span = h.to - h.from;
  return (
    <div>
      <div className="flex items-end gap-px" style={{ height }} role="img" aria-label="Histogram">
        {h.counts.map((c, i) => (
          <div key={i} className="min-w-0 flex-1 rounded-t-[2px] bg-accent/70" style={{ height: `${Math.max(c ? 6 : 0, (c / max) * 100)}%` }} title={c.toLocaleString()} />
        ))}
      </div>
      <div translate="no" className="mt-0.5 flex justify-between text-[10.5px] text-fg-3 tabular-nums">
        <span>{h.dates ? dateEdge(h.from, span) : short(h.from)}</span>
        <span>{h.dates ? dateEdge(h.to, span) : short(h.to)}</span>
      </div>
    </div>
  );
}

/** The commonest values, each with a bar for its share. */
function Top({ stats }: { stats: ColumnStats }) {
  const top = stats.top;
  if (!top?.length) return null;
  const most = Math.max(1, ...top.map((t) => t.count));
  return (
    <div className="space-y-1">
      {top.map((t) => (
        <div key={t.value} className="relative flex h-[18px] items-center overflow-hidden rounded text-[11.5px]">
          <div className="absolute inset-y-0 left-0 rounded bg-accent/25" style={{ width: `${(t.count / most) * 100}%` }} />
          <span translate="no" className="relative min-w-0 flex-1 truncate px-1.5">
            {t.value === '' ? '(empty text)' : t.value}
          </span>
          <span className="relative shrink-0 pr-1.5 text-fg-3 tabular-nums">{count(t.count)}</span>
        </div>
      ))}
    </div>
  );
}

const pct = (n: number, of: number) => (of ? (n / of) * 100 : 0);
const percent = (p: number) => (p === 0 ? '0%' : p < 0.1 ? '<0.1%' : p >= 99.95 && p < 100 ? '99.9%' : `${p < 10 ? p.toFixed(1) : Math.round(p)}%`);

function Figures({ s }: { s: ColumnStats }) {
  const cell = (label: string, value: string, title?: string) => (
    <div className="min-w-0" title={title}>
      <div className="text-[10.5px] text-fg-3">{label}</div>
      <div translate="no" className="truncate text-[12px] tabular-nums">
        {value}
      </div>
    </div>
  );
  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-1.5">
      {cell('Empty', `${count(s.empty)} · ${percent(pct(s.empty, s.rows))}`)}
      {cell('Different', `${s.distinctExact ? '' : '≥ '}${count(s.distinct)}`, s.distinctExact ? undefined : 'Counted as far as 100,000 different values')}
      {s.mean !== undefined && cell('Mean', short(s.mean))}
    </div>
  );
}

/** One column of the Columns panel: its name and type; its stats are read when the row comes into view. */
export function ColumnRow({ column, path, version, open, onToggle, onFilter, children }: { column: TableColumn; path: string; version: number; open: boolean; onToggle: () => void; onFilter?: () => void; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const { stats, error } = useColumnStats(path, column.name, version, seen && column.type !== 'null');
  const nonEmpty = stats ? stats.rows - stats.empty : 0;
  return (
    <div ref={ref} className="border-b border-line px-3 py-2">
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-1.5 text-left" aria-expanded={open}>
        {open ? <ChevronDown size={13} className="shrink-0 text-fg-3" /> : <ChevronRight size={13} className="shrink-0 text-fg-3" />}
        <TypeIcon type={column.type} />
        <span translate="no" className="min-w-0 flex-1 truncate text-[13px] font-medium">
          {column.name}
        </span>
        <span className="shrink-0 text-[11.5px] text-fg-3" title={column.physical}>
          {TYPE_NAME[column.type]}
        </span>
      </button>
      <div className="mt-1.5 pl-[19px]">
        {!stats && !error && column.type !== 'null' && (
          <div className="flex h-9 items-center text-fg-3">
            <Throbber size={16} />
          </div>
        )}
        {error && (
          <div className="flex items-center gap-1 text-[11.5px] text-warn">
            <TriangleAlert size={12} /> {error}
          </div>
        )}
        {column.type === 'null' && <div className="text-[11.5px] text-fg-3">Every value is empty.</div>}
        {stats && (
          <div className="space-y-2">
            {stats.histogram ? <Histogram stats={stats} height={open ? 56 : 30} /> : stats.top && !open ? <Top stats={{ ...stats, top: stats.top.slice(0, 3) }} /> : null}
            <div className={cx('flex flex-wrap gap-x-3 text-[11.5px] text-fg-3', nonEmpty === 0 && 'text-fg-2')}>
              <span>{stats.empty === stats.rows ? 'Every value is empty' : `${percent(pct(stats.empty, stats.rows))} empty`}</span>
              <span>
                {stats.distinctExact ? '' : '≥ '}
                {count(stats.distinct)} different
              </span>
            </div>
            {open && (
              <div className="space-y-2 pt-1">
                <Figures s={stats} />
                {(stats.min !== undefined || stats.max !== undefined) && (
                  <div className="grid grid-cols-2 gap-x-3 text-[12px]">
                    <div className="min-w-0">
                      <div className="text-[10.5px] text-fg-3">Smallest</div>
                      <div translate="no" className="truncate tabular-nums" title={String(stats.min)}>
                        {String(stats.min ?? '')}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10.5px] text-fg-3">Largest</div>
                      <div translate="no" className="truncate tabular-nums" title={String(stats.max)}>
                        {String(stats.max ?? '')}
                      </div>
                    </div>
                  </div>
                )}
                {stats.top && <Top stats={stats} />}
                {stats.maxLength !== undefined && <div className="text-[11.5px] text-fg-3">Longest text: {count(stats.maxLength)} characters</div>}
                {stats.sampled && (
                  <div className="flex items-start gap-1 text-[11.5px] text-fg-3">
                    <TriangleAlert size={12} className="mt-px shrink-0" />
                    <span>
                      Read from {count(stats.rows)} of {count(stats.of)} rows, spread through the file where it has parts, else the first ones.
                    </span>
                  </div>
                )}
                {children}
                {onFilter && (
                  <button type="button" onClick={onFilter} className="text-[12px] text-accent hover:underline">
                    Filter this column…
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
