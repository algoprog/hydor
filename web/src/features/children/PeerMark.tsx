// The mark under a message one session sent another (message_session; later also the copies a person sends with &): how far
// it has got, live. ✓ Queued, ✓✓ Delivered, a pulsing "Working on it: …", Answered (a link to the answer), Done with no reply,
// a red Stopped with the error, an amber Usage limit with when it goes on. It takes any message between two sessions with a
// state (shared/peer-marks.ts), so every place that shows one (the step, a copy sent with &) draws the same mark.
import type { ReactNode } from 'react';
import { Check, CheckCheck, CircleAlert, Hourglass, MessageSquareReply } from 'lucide-react';
import type { PeerMessage } from '@shared/peer-marks';
import { cx } from '../../components/ui';
import { clockTime } from '../../lib/format';
import { openSession } from '../../lib/nav';
import { useSessions } from '../../lib/store';
import { tr, trWith } from '../../i18n/runtime';
import { showPeerMessage } from './peerMarks';

/** The part of a message a mark needs: also what a step knows of a message the record has lost (only its state). */
export type MarkOf = Pick<PeerMessage, 'to' | 'state'> & Partial<Pick<PeerMessage, 'toTitle' | 'detail' | 'until' | 'answer' | 'stateAt'>>;

/** The session's name as the sidebar has it now, else the title it had when the message went; a click opens it. */
export function PeerName({ to, title }: { to: string; title?: string }) {
  const live = useSessions((x) => x.byKey[to]?.title);
  return (
    <button type="button" onClick={() => openSession(to)} translate="no" className="max-w-[16em] truncate align-bottom font-medium text-fg-2 hover:text-accent hover:underline">
      {live || title || to}
    </button>
  );
}

/** `named: false` where the message's own line already names the session (the step). */
export function PeerMark({ m, className, named = true }: { m: MarkOf; className?: string; named?: boolean }) {
  let icon = <Check size={13} className="text-fg-3" />;
  let tone = 'text-fg-3';
  let words: ReactNode;
  switch (m.state) {
    case 'queued':
      words = <span>Queued</span>;
      break;
    case 'delivered':
      icon = <CheckCheck size={13} className="text-accent" />;
      tone = 'text-fg-2';
      words = <span>Delivered</span>;
      break;
    case 'working':
      icon = <span className="mx-[3px] h-[7px] w-[7px] shrink-0 animate-pulse rounded-full bg-busy" aria-hidden />;
      tone = 'text-fg-2';
      words = (
        <span className="animate-pulse">
          {m.detail ? (
            <>
              {tr('Working on it')}: <span translate="no">{m.detail}</span>
            </>
          ) : (
            tr('Working on it')
          )}
        </span>
      );
      break;
    case 'answered':
      icon = <MessageSquareReply size={13} className="text-accent" />;
      tone = 'text-fg-2';
      words = m.answer ? (
        <button type="button" onClick={() => showPeerMessage(m.answer!)} className="font-medium text-accent hover:underline">
          Answered
        </button>
      ) : (
        <span className="font-medium text-accent">Answered</span>
      );
      break;
    case 'done':
      icon = <CheckCheck size={13} className="text-fg-3" />;
      words = <span>Done, no reply</span>;
      break;
    case 'stopped':
      icon = <CircleAlert size={13} className="text-err" />;
      tone = 'text-err';
      words = (
        <span>
          {tr('Stopped')}: <span translate="no">{m.detail || tr('it stopped on an error')}</span>
        </span>
      );
      break;
    case 'limit':
      icon = <Hourglass size={13} className="text-warn" />;
      tone = 'text-warn';
      words = m.until ? <span>{trWith('Usage limit, back ~{0}', clockTime(m.until))}</span> : <span>Usage limit, not continued by itself</span>;
      break;
  }
  return (
    <div data-peer-state={m.state} role="status" className={cx('flex min-w-0 items-center gap-1.5 text-[12px]', tone, className)}>
      <span className="flex w-4 shrink-0 items-center justify-center">{icon}</span>
      <span className="min-w-0 truncate">{words}</span>
      {named && (
        <>
          <span className="text-fg-3">·</span>
          <PeerName to={m.to} title={m.toTitle} />
        </>
      )}
    </div>
  );
}
