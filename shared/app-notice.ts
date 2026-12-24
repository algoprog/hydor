// A message the app itself sends a session as a notice, not the person: Experiments' that runs ended, the goal loop's, the
// pull request watch's, a worktree's setup that failed,
// and memory's reminder of what a rule asks before a turn is done (Codex and ACP agents: server/memory/end.ts). What goes
// with a person's message because of what it says (memory's notes and the wiki's articles that bear on it, the app that
// does what it asks) does not go with these.
import { experimentNoticeOf } from './experiments.ts';
import { goalMessageOf } from './goals.ts';
import { prNoticeOf } from './pr-watch.ts';
import { setupNoticeOf } from './worktree-setup.ts';

/** The first line of memory's end-of-turn reminder, when the agent has no hook that can stop its turn once. */
export const MEMORY_END_HEAD = '[Memory · before you finish]';

/** Memory's end-of-turn reminder: its text after the head line, or null for any other message. */
export function memoryEndNoticeOf(text: string): { body: string } | null {
  const t = text.trimStart();
  return t.startsWith(`${MEMORY_END_HEAD}\n`) ? { body: t.slice(MEMORY_END_HEAD.length + 1) } : null;
}

/** The first line of the app's note to a session whose message to another session stopped on an error or a usage limit (server/children/peer-log.ts). */
export const DELIVERY_HEAD = '[Delivery note]';

/** The app's note on how a message the session sent another fared: its text after the head line, or null for any other message. */
export function deliveryNoteOf(text: string): { body: string } | null {
  const t = text.trimStart();
  return t.startsWith(`${DELIVERY_HEAD}\n`) ? { body: t.slice(DELIVERY_HEAD.length + 1) } : null;
}

export const isAppNotice = (text: string): boolean => !!experimentNoticeOf(text.trimStart()) || !!goalMessageOf(text.trimStart()) || !!memoryEndNoticeOf(text) || !!deliveryNoteOf(text) || !!prNoticeOf(text.trimStart()) || !!setupNoticeOf(text.trimStart());
