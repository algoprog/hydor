// When a session's "Finished" notice may go out, and whether it is one for the person at all (server/sessions.ts sends it).
// A turn's end is not the end of what was asked: the session may wait for something, or go on by itself in a moment. And a
// turn that nobody asked for (a subagent's, which reports to its lead; one that another session's message began) is no
// news on a phone.
import type { SessionState } from '../shared/session-dependencies.ts';
import { peerMessageOf } from '../shared/peer-message.ts';
import type { PeerFrom, TimelineItem, UserItem } from '../shared/types.ts';
import { isTypedPrompt } from './history/common.ts';
import { opensTurn } from './opinion/turns.ts';

/** The messages the latest turn began with or took in, the latest first: those after the end of the turn before it. */
export function openersOf(items: TimelineItem[]): UserItem[] {
  let i = items.length - 1;
  // The turn's own end, when it is written down already, and what was noted after it.
  while (i >= 0 && !opensTurn(items[i]) && items[i].kind !== 'assistant' && items[i].kind !== 'tool') i--;
  const out: UserItem[] = [];
  for (; i >= 0 && items[i].kind !== 'turn'; i--) {
    const it = items[i];
    if (opensTurn(it)) out.push(it);
  }
  return out;
}

const sender = (it: UserItem): PeerFrom | undefined => it.peer ?? peerMessageOf(it.text)?.from;

/**
 * Whether the person hears that the latest turn finished. `child`: a Hydor subagent's turn is its lead's work, so only one
 * the person typed a message into (its first message is its brief). Any other session's counts unless nothing but other
 * sessions' agents' messages began it; an answer to a message this session sent (`answers`) is what it waited for, and a
 * copy the person sent with & is their own request.
 */
export function personHears(items: TimelineItem[], o: { child?: boolean; answers?: (messageId: string) => boolean } = {}): boolean {
  const openers = openersOf(items);
  if (o.child) {
    const brief = items.find(opensTurn);
    return openers.some((it) => it !== brief && !sender(it) && isTypedPrompt(it.text));
  }
  return !openers.length || openers.some((it) => {
    const from = sender(it);
    return !from || !!from.copy || (!!from.messageId && !!o.answers?.(from.messageId));
  });
}

/** Whether the session said it waits for another session, a job or an answer (session_dependencies), and that is still to come. Sessions that wait for each other never end by themselves, so they hold nothing. */
export const waitsOnOthers = (state: SessionState | undefined): boolean =>
  state?.kind === 'waiting-dependency' && !state.issues.includes('cycle') && state.dependencies.some((d) => d.condition === 'pending');

/** Whether the latest turn was cut short (stopped by someone), as its end says. */
export function cutShort(items: TimelineItem[]): boolean {
  const end = items.findLast((it) => it.kind === 'turn' || opensTurn(it));
  return end?.kind === 'turn' && end.status === 'interrupted';
}
