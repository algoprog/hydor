// Filters of a table: the chips of those in use, and the window to add one (a column, what to ask of it, the value).
import { useEffect, useState, type RefObject } from 'react';
import { X } from 'lucide-react';
import { filterOpsOf, type FilterOp, type TableColumn, type TableFilter } from '@shared/tables';
import { Button, inputCls, Popover } from '../../../components/ui';
import { filterText, needsValue, opWord } from './format';

export function FilterChips({ filters, columns, onRemove }: { filters: TableFilter[]; columns: TableColumn[]; onRemove: (i: number) => void }) {
  return (
    <>
      {filters.map((f, i) => (
        <span key={i} className="inline-flex h-7 max-w-full items-center gap-1 rounded-full bg-bg-3 pr-1 pl-2.5 text-[12.5px]">
          <span translate="no" className="truncate">
            {filterText(f, columns.find((c) => c.name === f.col)?.type ?? 'text')}
          </span>
          <button type="button" aria-label="Remove filter" title="Remove filter" onClick={() => onRemove(i)} className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-fg-3 hover:bg-bg-2 hover:text-fg">
            <X size={12} />
          </button>
        </span>
      ))}
    </>
  );
}

/** The window to add a filter; `column` is the one it starts with (from a column's menu). */
export function FilterEditor({ anchor, open, onClose, columns, column, onAdd }: { anchor: RefObject<HTMLElement | null>; open: boolean; onClose: () => void; columns: TableColumn[]; column?: string; onAdd: (f: TableFilter) => void }) {
  const [col, setCol] = useState(column ?? columns[0]?.name ?? '');
  const type = columns.find((c) => c.name === col)?.type ?? 'text';
  const ops = filterOpsOf(type);
  const [op, setOp] = useState<FilterOp>(ops[0]);
  const [value, setValue] = useState('');
  useEffect(() => {
    if (open) {
      setCol(column ?? columns[0]?.name ?? '');
      setValue('');
    }
  }, [open, column, columns]);
  useEffect(() => {
    if (!filterOpsOf(type).includes(op)) setOp(filterOpsOf(type)[0]);
  }, [type, op]);
  const ready = !needsValue(op) || value.trim() !== '';
  const add = () => {
    if (!ready) return;
    onAdd({ col, op, value: needsValue(op) ? value : undefined });
    onClose();
  };
  return (
    <Popover anchor={anchor} open={open} onClose={onClose} width={340} title="Add a filter">
      <form
        className="space-y-2.5 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-[12px] text-fg-3">Column</span>
          <select translate="no" className={inputCls} value={col} onChange={(e) => setCol(e.target.value)}>
            {columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] text-fg-3">Keep the rows where it</span>
          <select className={inputCls} value={op} onChange={(e) => setOp(e.target.value as FilterOp)}>
            {ops.map((o) => (
              <option key={o} value={o}>
                {opWord(o, type)}
              </option>
            ))}
          </select>
        </label>
        {needsValue(op) && (
          <label className="block">
            <span className="mb-1 block text-[12px] text-fg-3">Value</span>
            <input
              translate="no"
              autoFocus
              className={inputCls}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={type === 'date' || type === 'datetime' ? '2024-03-05' : type === 'integer' || type === 'number' ? '100' : 'text'}
              inputMode={type === 'integer' || type === 'number' ? 'decimal' : undefined}
            />
          </label>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button size="sm" variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" type="submit" disabled={!ready}>
            Add filter
          </Button>
        </div>
      </form>
    </Popover>
  );
}
