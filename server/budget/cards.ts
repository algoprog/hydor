// The card a spending checkpoint or a budget's limit shows: Keep going, Raise the cap, Switch to a cheaper model, Stop. It is
// an approval card of the conversation (answered there, in the Inbox, in a notification's buttons or a chat app), and a
// notice that says what is asked.
import { usd } from '../../shared/budget.ts';
import { heldQuick } from '../../shared/inbox.ts';
import type { ApprovalOption, ApprovalRequest, NotifyEvent, Agent } from '../../shared/types.ts';
import type { Deps } from '../features/types.ts';

export const KEEP = 'keep';
export const RAISE = 'raise';
export const CHEAPER = 'cheaper';
export const STOP = 'stop';
export const DECISIONS = [KEEP, RAISE, CHEAPER, STOP];

export interface CardWords {
  id: string;
  title: string;
  /** In Markdown. */
  detail: string;
  /** What Raise says, with the new amount ("Raise the cap to $10.00"); none: it is not offered. */
  raise?: string;
  /** What the cheaper move says ("Switch to Standard (Sonnet 5.5)"); none: there is no cheaper model to move to. */
  cheaper?: string;
  keep?: string;
  stop?: string;
}

/** The card, with the answers that make sense now. */
export function checkpointCard(w: CardWords): ApprovalRequest {
  const options: ApprovalOption[] = [{ id: KEEP, label: w.keep ?? 'Keep going', style: 'primary' }];
  if (w.raise) options.push({ id: RAISE, label: w.raise });
  if (w.cheaper) options.push({ id: CHEAPER, label: w.cheaper });
  options.push({ id: STOP, label: w.stop ?? 'Stop', style: 'danger' });
  return { id: w.id, title: w.title, detail: w.detail, kind: 'other', prose: true, options, createdAt: Date.now() } as ApprovalRequest;
}

/** Tells the person (push, desktop, chat apps, the pages) that a card waits for them. */
export function announce(d: Deps, o: { key: string; title: string; body: string; agent: Agent; url: string; card: ApprovalRequest; ownWords?: boolean }) {
  d.sessions.emit('notify', { key: o.key, kind: 'waiting', title: o.title, body: o.body, agent: o.agent, at: Date.now(), url: o.url, approval: heldQuick(o.card) ?? undefined, ...(o.ownWords ? { ownWords: true } : {}) } satisfies NotifyEvent);
}

/** The cap or budget that "Raise" moves to: twice what it is, to the cent. */
export const raisedTo = (n: number): number => Math.min(100_000, Math.round(n * 200) / 100);

export const money = usd;
