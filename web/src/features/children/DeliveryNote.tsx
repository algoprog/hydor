// The app's note to a session whose message to another session stopped on an error or a usage limit (shared/app-notice.ts
// deliveryNoteOf): one quiet row in the conversation, its text a click away; and the same words for it in the queue.
import { useState } from 'react';
import { ChevronRight, Send } from 'lucide-react';
import { cx } from '../../components/ui';
import { clockTime } from '../../lib/format';

export function DeliveryNoteLabel() {
  return (
    <>
      <span className="font-medium text-fg">Message to another session</span>
      {' · '}
      <span>How it went</span>
    </>
  );
}

export function DeliveryNote({ ts, body }: { ts?: number; body: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="tl-item">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cx('group flex min-h-8 w-full items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-bg-2', open && 'bg-bg-2')}
      >
        <Send size={14} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate text-[13px] text-fg-2">
          <DeliveryNoteLabel />
        </span>
        {ts != null && <span className="shrink-0 text-[11px] text-fg-3">{clockTime(ts)}</span>}
        <ChevronRight size={14} className={cx('shrink-0 text-fg-3 transition-transform duration-200', open && 'rotate-90')} />
      </button>
      {open && (
        <div className="mt-1 mb-2 ml-[15px] border-l border-accent/30 pl-4">
          <div className="text-[11.5px] text-fg-3">Sent by the app: a message you sent another session stopped</div>
          <div translate="no" className="mt-1 text-[13px] leading-relaxed whitespace-pre-wrap text-fg-2">
            {body.replace(/\s*\(message pm-[0-9a-f]{8}\)\s*$/, '').trim()}
          </div>
        </div>
      )}
    </div>
  );
}
