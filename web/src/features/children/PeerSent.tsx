// A message_session step in the sending conversation: who it went to and how it begins, the text a click away, and under it
// the live mark of how far the message has got (PeerMark). Shown with the reply, not folded into the work, since what became of
// the message is something to see.
import { useState } from 'react';
import { ChevronRight, Send } from 'lucide-react';
import { peerIdOf, stateFromOutput } from '@shared/peer-marks';
import type { ToolItem } from '@shared/types';
import { cx } from '../../components/ui';
import { clockTime } from '../../lib/format';
import { openSession } from '../../lib/nav';
import { useSessions } from '../../lib/store';
import { PeerMark, type MarkOf } from './PeerMark';
import { usePeerMessage } from './peerMarks';

/** What the call's own answer says of the message when the record has none (an older conversation, a record lost). */
function fromOutput(output: string | undefined, to: string): MarkOf | null {
  const state = stateFromOutput(output);
  return state ? { to, state } : null;
}

export function PeerSentRow({ item, sessionKey }: { item: ToolItem; sessionKey: string }) {
  const t = item.tool;
  const input = (t.input ?? {}) as { key?: string; text?: string; status?: string };
  const link = /\/s\/([^/?#\s]+)/.exec(input.key ?? '')?.[1];
  const to = link ? decodeURIComponent(link) : (input.key ?? '');
  const id = peerIdOf(t.output);
  const rec = usePeerMessage(sessionKey, id);
  const title = useSessions((x) => x.byKey[to]?.title) || rec?.toTitle || to;
  const [open, setOpen] = useState(false);
  const text = (input.text ?? '').trim();
  // A call that only asked how earlier messages fared, or only listed sessions, has no message of its own.
  if (!text) return <div className="tl-item px-2 py-1 text-[13px] text-fg-3">{input.status ? 'Checked how messages to other sessions fared' : 'Looked at which sessions it can write to'}</div>;
  const running = t.status === 'running' || t.status === 'pending';
  const mark: MarkOf | null = rec ?? (running ? null : fromOutput(t.output, to));
  const head = text.split('\n').find((l) => l.trim()) ?? '';
  return (
    <div data-tip="peer-sent" data-tool-id={item.id} className="tl-item">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cx('group flex min-h-8 w-full items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-bg-2', open && 'bg-bg-2')}
      >
        <Send size={14} className="shrink-0 text-accent" />
        <span className="max-w-[50%] min-w-0 truncate text-[13px] text-fg-2 max-sm:max-w-none max-sm:flex-1">
          Message to{' '}
          <span
            role="link"
            tabIndex={0}
            translate="no"
            onClick={(e) => {
              e.stopPropagation();
              openSession(to);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.stopPropagation();
                openSession(to);
              }
            }}
            className="font-medium text-fg hover:text-accent hover:underline"
          >
            {title}
          </span>
        </span>
        <span translate="no" className="min-w-0 flex-1 truncate text-[12.5px] text-fg-3 max-sm:hidden">{!open && head && `· ${head}`}</span>
        <span className="shrink-0 text-[11px] text-fg-3">{clockTime(item.ts)}</span>
        <ChevronRight size={14} className={cx('shrink-0 text-fg-3 transition-transform duration-200', open && 'rotate-90')} />
      </button>
      {open && (
        <div className="mt-1 mb-1 ml-[15px] border-l border-accent/30 pl-4">
          <div translate="no" className="max-h-72 overflow-auto text-[13px] leading-relaxed whitespace-pre-wrap text-fg-2">
            {text}
          </div>
        </div>
      )}
      {mark && <PeerMark m={mark} named={false} className="mt-0.5 mb-1 ml-[17px] pl-0.5" />}
    </div>
  );
}
