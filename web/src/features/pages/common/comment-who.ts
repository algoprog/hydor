// Who resolves comments with AI, and which conversation a request goes to. Nothing picked: the place's own (the
// conversation a page is beside, the one open in the Ask panel, else the agent picked last on the start page). An agent
// and model picked (WhoPicker in commentAi.tsx): a conversation that runs on them, the one their last request went to
// first, else a new one. So comments sent to two models each go on in their own conversation.
import { agentMode, NEVER_ASKS } from '@shared/assistants';
import { parseAgentKey } from '@shared/programs';
import type { SessionSummary, StartSettings } from '@shared/types';
import type { RunPick } from '../../guide/ask';

export type KeptPick = NonNullable<StartSettings['comments']>;

/** A pick as it is kept: the agent by the start page's name for it. */
export const keptPick = (p: RunPick): KeptPick => ({ agent: p.agent === 'acp' ? `acp:${p.acp ?? ''}` : p.agent, model: p.model });

/** A kept pick read back; none when it is no agent, or one of the added agents removed since. */
export function readPick(k: unknown, acpAgents: { id: string }[] | undefined): RunPick | null {
  if (!k || typeof k !== 'object') return null;
  const { agent, model } = k as { agent?: unknown; model?: unknown };
  const a = parseAgentKey(typeof agent === 'string' ? agent : undefined);
  if (!a || (a.agent === 'acp' && acpAgents && !acpAgents.some((x) => x.id === a.acp))) return null;
  return { ...a, model: typeof model === 'string' && model ? model : null };
}

/** The conversations a place's requests went to, by what was picked for them ('' : nothing). */
export type Went = Record<string, string>;

export const pickId = (p: RunPick | null): string => (p ? `${keptPick(p).agent}|${p.model ?? ''}` : '');

/** Whether a conversation was started for a pick (it is that pick's, not the place's own). */
const ofPick = (went: Went, key: string) => went[''] !== key && Object.entries(went).some(([id, k]) => id && k === key);

/** What is kept once a request went to `key`. A pick that went on in the place's own conversation leaves it the place's own. */
export function wentTo(went: Went, pick: RunPick | null, key: string, started: boolean): Went {
  const own = !!pick && !started && !ofPick(went, key);
  return { ...went, [pickId(pick)]: key, ...(own ? { '': key } : {}) };
}

/**
 * The conversation a request goes on in; null: a new one. `current` is the one the place shows, `runs` says whether a
 * conversation still runs on the pick (its model may have been changed in it).
 */
export function goesOnIn(pick: RunPick | null, current: string | null, went: Went, runs: (key: string) => boolean): string | null {
  if (pick) {
    const last = went[pickId(pick)];
    if (last && runs(last)) return last;
    return current && runs(current) ? current : null;
  }
  // One a pick started is that pick's: with nothing picked, the place's own from before it.
  return current && !ofPick(went, current) ? current : (went[''] ?? null);
}

/** The mode a session started for comments runs in: full access; undefined, as the agent usually does (`ask`, or an agent without one). */
export const commentMode = (p: Pick<RunPick, 'agent' | 'acp'>, ask: boolean): string | undefined => (ask ? undefined : agentMode('full', p.agent, p.acp ?? undefined));

/**
 * Whether a conversation has the access comments are to be resolved with now. Only one started for comments is asked:
 * one of the person's own keeps the access they gave it. A switch turned since means a new one.
 */
export function accessFits(s: Pick<SessionSummary, 'agent' | 'acpAgent' | 'extra' | 'live' | 'prefs'> | undefined, ask: boolean): boolean {
  if (!s || s.extra?.comments !== true) return true;
  const mode = s.live?.mode ?? s.prefs?.mode;
  return !mode || NEVER_ASKS.has(mode) === !!commentMode({ agent: s.agent, acp: s.acpAgent ?? null }, ask);
}
