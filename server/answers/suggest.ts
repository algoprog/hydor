// The answer UIs a message of the user's may want, named with it. Agents hear only the kinds of UI there are
// (server/formatting) and find the ones that fit with find_ui, but one that does not think of searching writes text: a
// program explained "step by step" went out without its trace. So with each message the app names the few UIs its words
// find (search.ts), as it names the skills that fit a session's first message. In real sessions the agents used the
// ones that fitted and passed over the others: none put a card in a short answer, a poem or a code change.
//
// Not for a message of a few words or a command, nor for work no person reads as it comes (an app's own run, a
// subagent's, a research's or a swarm's parts). Claude Code, Codex and the other agents' programs hear it with the
// message (aboutMessage); Custom with its turn (turnNotes), unless its model is a small one, told nothing of UIs.
import type { SessionExtra } from '../../shared/features.ts';
import type { DB } from '../db.ts';
import { terms } from '../find/bm25.ts';
import { findUis } from './search.ts';

/** How many UIs a message is given, and the fewest words it needs to be given any. */
export const SUGGEST_K = 3;
const MIN_WORDS = 4;

/** Whether a session's messages get UIs named: not one whose replies go to another agent or an app rather than a person. */
export function suggestsFor(extra: SessionExtra): boolean {
  const app = extra.app as { run?: unknown } | undefined;
  return !(app && typeof app === 'object' && typeof app.run === 'string') && !extra.parent && !extra.research && !extra.swarm;
}

/** The note for a message: the few UIs its words find, or null. */
export async function suggestUis(db: DB, text: string): Promise<string | null> {
  const t = text.trim();
  if (!t || t.startsWith('/') || terms(t).length < MIN_WORDS) return null;
  const { found } = await findUis(db, t.slice(0, 500), SUGGEST_K);
  if (!found.length) return null;
  return `Answer UIs that may fit parts of the answer to this message, found by its words: ${found.map((f) => `${f.spec.id} (${f.spec.title})`).join(', ')}. Where a part of your answer is something to look at, compare, choose from, follow, try or practise, look the one that fits up with find_ui (names, or queries for others) and use it; a short answer, plain conversation or a code change needs none.`;
}
