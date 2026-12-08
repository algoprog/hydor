// The quiet line a Block or an Ask leaves in the session, under the turn that made the step (as the Outbox's lines are).
import type { RuleVerdict } from '../../shared/rules.ts';
import type { Deps } from '../features/types.ts';
import { opensTurn } from '../opinion/turns.ts';
import { noteVerdict } from './store.ts';

export async function ruleLine(d: Pick<Deps, 'db' | 'sessions'>, key: string | undefined, v: RuleVerdict, via?: string): Promise<void> {
  if (!key || !v.rule || (v.action !== 'block' && v.action !== 'ask')) return;
  let anchor: string | undefined;
  try {
    const items = (await d.sessions.timeline(key)).parser.items;
    for (let j = items.length - 1; j >= 0 && !anchor; j--) if (opensTurn(items[j])) anchor = items[j].id;
  } catch {}
  noteVerdict(d.db, key, v, { via, anchor });
}
