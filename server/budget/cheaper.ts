// "A cheaper model": the next tier down from the tier a session thinks with now (a checkpoint's answer), or a budget's
// chosen tier when the session is above it. The tiers (Settings → Models → Tiers) say which model each is.
import { prevTier, tierLabel, tierProgram, tierRank, type Tier, type TierPick } from '../../shared/tiers.ts';
import { thinksWith } from '../assistants/auto.ts';
import { tierPick, tierOf } from '../assistants/tiers.ts';
import type { Deps } from '../features/types.ts';

export interface Cheaper {
  tier: Tier;
  pick: TierPick;
  /** "Sonnet 5.5": the model it would think with, as people read it. */
  name: string;
}

/**
 * The tier a session would move to and what that means for its program, or null when it cannot move: its program has no
 * tiers (an agent that keeps its own model), it is on the lowest tier already (or the one asked for), or that tier has no
 * model set. A model the tiers do not know counts as Best, as it does for a team's lead. `to`: a budget's tier, from which
 * a session on that tier or below stays as it is; unset, one step down.
 */
export function cheaperFor(d: Deps, key: string, to?: Tier): Cheaper | null {
  const s = d.sessions.summary(key);
  if (!s || !tierProgram(s.agent, s.acpAgent)) return null;
  const model = s.live?.model ?? s.prefs?.model ?? s.model ?? undefined;
  const effort = s.live?.effort ?? s.prefs?.effort ?? undefined;
  const now = tierOf(d.db, { agent: s.agent, acpAgent: s.acpAgent, model, effort }) ?? 'best';
  const tier = to ? (tierRank(now) > tierRank(to) ? to : undefined) : prevTier(now);
  if (!tier) return null;
  const pick = tierPick(d.db, tier, s.agent, s.acpAgent);
  if (!pick || (!pick.model && !pick.effort)) return null;
  const name = thinksWith(d.db, { agent: s.agent, acpAgent: s.acpAgent, model: pick.model ?? model, effort: pick.model && pick.model !== model ? undefined : pick.effort }) || tierLabel(tier);
  return { tier, pick, name };
}

/** Moves a session to its cheaper model; false when it cannot (no tier below, a confidential session that may not switch). */
export async function moveCheaper(d: Deps, key: string, why: string, to?: Tier): Promise<Cheaper | null> {
  const c = cheaperFor(d, key, to);
  if (!c) return null;
  try {
    await d.sessions.moveToTier(key, c.tier, c.pick, { event: 'cheaper', why });
  } catch {
    return null;
  }
  return c;
}
