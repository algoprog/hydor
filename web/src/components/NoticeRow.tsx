// A message the app itself put into a conversation, drawn as one quiet row: no bubble, nothing to edit, its text a click away.
import { useState, type ReactNode } from 'react';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { clockTime } from '../lib/format';
import { cx } from './ui';

export function NoticeRow({ icon: Icon, label, from, ts, body }: { icon: LucideIcon; label: ReactNode; from: ReactNode; ts?: number; body: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="tl-item">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cx('group flex min-h-8 w-full items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-bg-2', open && 'bg-bg-2')}
      >
        <Icon size={14} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate text-[13px] text-fg-2">{label}</span>
        {ts != null && <span className="shrink-0 text-[11px] text-fg-3">{clockTime(ts)}</span>}
        <ChevronRight size={14} className={cx('shrink-0 text-fg-3 transition-transform duration-200', open && 'rotate-90')} />
      </button>
      {open && (
        <div className="mt-1 mb-2 ml-[15px] border-l border-accent/30 pl-4">
          <div className="text-[11.5px] text-fg-3">{from}</div>
          <pre translate="no" className="mt-1 max-h-72 overflow-auto rounded-lg bg-bg-1 px-3 py-2 font-mono text-[11.5px] whitespace-pre-wrap text-fg-3">
            {body.trim()}
          </pre>
        </div>
      )}
    </div>
  );
}
