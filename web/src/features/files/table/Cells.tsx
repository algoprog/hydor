// A table's cells: a value as its column's type shows it, a nested value folded to a line (opened in a window as a tree
// of folds), and the window a cell opens to read all of it, copy it, or filter the table by it.
import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, ListFilter } from 'lucide-react';
import type { ColumnType } from '@shared/tables';
import { Button, cx } from '../../../components/ui';
import { toast } from '../../../lib/store';
import { fold, isNumber } from './format';

/** A cell in the grid: one line, cut by the column's width. */
export function CellText({ v, type }: { v: unknown; type: ColumnType }) {
  if (v === null || v === undefined) return <span className="text-fg-3/60">null</span>;
  if (typeof v === 'object') {
    const f = fold(v);
    return (
      <span translate="no" className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 rounded bg-bg-3 px-1 text-[11px] leading-[16px] text-fg-2 tabular-nums">{f.size}</span>
        <span className="min-w-0 truncate text-fg-2">{f.text}</span>
      </span>
    );
  }
  if (typeof v === 'boolean') return <span className={v ? 'text-ok' : 'text-fg-3'}>{String(v)}</span>;
  if (v === '') return <span className="text-fg-3/60">empty</span>;
  const s = String(v);
  return (
    <span translate="no" className={cx('block truncate', isNumber(type) && 'tabular-nums', type === 'binary' && 'text-fg-3')}>
      {s}
    </span>
  );
}

/** A nested value as a tree: each list and record folds and unfolds; the first level is open. */
export function JsonTree({ v, name, depth = 0 }: { v: unknown; name?: string; depth?: number }) {
  const nested = v !== null && typeof v === 'object';
  const [open, setOpen] = useState(depth < 2);
  const label = name !== undefined && <span className="text-fg-2">{name}: </span>;
  if (!nested) {
    const text = typeof v === 'string' ? JSON.stringify(v) : String(v);
    return (
      <div className="py-px pl-4 break-words whitespace-pre-wrap">
        {label}
        <span className={cx(typeof v === 'string' ? 'text-ok' : v === null ? 'text-fg-3' : typeof v === 'number' ? 'text-accent' : 'text-warn')}>{text}</span>
      </div>
    );
  }
  const entries = Array.isArray(v) ? v.map((x, i) => [String(i), x] as const) : Object.entries(v as object);
  const list = Array.isArray(v);
  return (
    <div>
      <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-0.5 rounded py-px text-left hover:bg-bg-2" aria-expanded={open}>
        {open ? <ChevronDown size={13} className="shrink-0 text-fg-3" /> : <ChevronRight size={13} className="shrink-0 text-fg-3" />}
        <span>
          {label}
          <span className="text-fg-3">{list ? '[' : '{'}</span>
          {!open && <span className="text-fg-3">{entries.length ? ` ${entries.length} ${list ? (entries.length === 1 ? 'item' : 'items') : entries.length === 1 ? 'key' : 'keys'} ` : ''}</span>}
          {!open && <span className="text-fg-3">{list ? ']' : '}'}</span>}
        </span>
      </button>
      {open && (
        <div className="ml-[7px] border-l border-line pl-2">
          {entries.length === 0 && <div className="pl-4 text-fg-3">{list ? 'empty list' : 'empty record'}</div>}
          {entries.map(([k, x]) => (
            <JsonTree key={k} v={x} name={list ? undefined : k} depth={depth + 1} />
          ))}
        </div>
      )}
      {open && <div className="pl-[7px] text-fg-3">{list ? ']' : '}'}</div>}
    </div>
  );
}

/** What a cell opens to: its value in full (nested ones as the tree), copy, and a filter by it. */
export function CellDetail({ column, type, v, onFilter }: { column: string; type: ColumnType; v: unknown; onFilter?: (equal: boolean) => void }) {
  const nested = v !== null && typeof v === 'object';
  const text = nested ? JSON.stringify(v, null, 2) : v === null || v === undefined ? '' : String(v);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      toast('Could not copy');
    }
  };
  return (
    <div className="flex max-h-[60dvh] min-w-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
        <span translate="no" className="min-w-0 flex-1 truncate text-[13px] font-medium">
          {column}
        </span>
        <Button size="sm" variant="ghost" icon={copied ? <Check size={13} /> : <Copy size={13} />} onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <div translate="no" className="min-h-0 flex-1 overflow-auto p-3 font-mono text-[12.5px] leading-relaxed">
        {nested ? <JsonTree v={v} /> : v === null || v === undefined ? <span className="text-fg-3">null</span> : <div className="break-words whitespace-pre-wrap">{text}</div>}
      </div>
      {onFilter && !nested && v !== null && v !== undefined && type !== 'binary' && (
        <div className="flex shrink-0 gap-1.5 border-t border-line p-2">
          <Button size="sm" variant="subtle" icon={<ListFilter size={13} />} onClick={() => onFilter(true)}>
            Show only this value
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onFilter(false)}>
            Hide this value
          </Button>
        </div>
      )}
    </div>
  );
}
