// A child session's mode: the parent's, never freer. Each agent names its modes differently, so they are
// compared by how far they let the agent go without asking: plan < ask < edits < auto < full.
import { agentMode, type Assistant } from '../../shared/assistants.ts';
import type { Agent } from '../../shared/types.ts';
import { CONSOLE_ID } from '../agents/acp.ts';

const PLAN = 0;
const ASK = 1;
const EDITS = 2;
const AUTO = 3;
/** Never asks at all. */
const BYPASS = 5;

const LEVELS: Record<string, Record<string, number>> = {
  claude: { plan: PLAN, default: ASK, acceptEdits: EDITS, auto: AUTO, bypassPermissions: BYPASS },
  // Codex has no "edits": Auto also runs commands (in its sandbox) without asking.
  codex: { plan: PLAN, 'read-only': ASK, auto: AUTO, 'auto-review': AUTO, full: BYPASS },
  custom: { plan: PLAN, ask: ASK, edits: EDITS, auto: AUTO, full: BYPASS },
  // The app's own among them (agents/acp-modes.ts). Grok Build's Plan is one it goes into by itself.
  'acp:antigravity': { plan: PLAN, default: ASK, 'accept-edits': EDITS, auto: AUTO, bypass: BYPASS },
  'acp:grok': { plan: PLAN, default: ASK, edits: EDITS, bypass: BYPASS },
};

/** Whose mode names a session uses: claude, codex, custom, or an ACP agent's own (acp:<id>). */
export const modeFamily = (agent: Agent, acpAgent?: string): string | null => (agent === 'acp' ? (acpAgent === CONSOLE_ID ? 'custom' : acpAgent ? `acp:${acpAgent}` : null) : agent);

/** How free a mode is; ask when it is not known. */
export const modeLevel = (family: string | null, mode: string | undefined): number => (family && mode ? (LEVELS[family]?.[mode] ?? ASK) : ASK);

/** Whether a mode lets the agent run anything without asking (Bypass, or Codex's and Custom's Full access); not when it is not known. */
export const neverAsks = (family: string | null, mode: string | undefined): boolean => modeLevel(family, mode) >= BYPASS;

/**
 * The mode for a child of agent family `child`: the parent's own when they run the same program, else the freest of the
 * child's modes that is no freer than the parent's. None for an ACP agent whose modes are not known here (its default).
 */
export function childMode(parent: { family: string | null; mode?: string }, child: string | null): string | undefined {
  if (!child) return undefined;
  const table = LEVELS[child];
  if (!table) return parent.family === child ? parent.mode : undefined;
  const level = modeLevel(parent.family, parent.mode);
  if (parent.family === child && parent.mode && parent.mode in table) return parent.mode;
  let best: string | undefined;
  for (const [m, l] of Object.entries(table)) if (l <= level && (best === undefined || l > table[best])) best = m;
  return best;
}

/**
 * The effective mode for a Hydor subagent: the parent's (translated across programs, never freer), capped by a named
 * assistant's own mode when that is stricter than the parent's.
 */
export function effectiveChildMode(
  parent: { family: string | null; mode?: string },
  child: { agent: Agent; acpAgent?: string; namedMode?: Assistant['mode'] },
): string | undefined {
  const fam = modeFamily(child.agent, child.acpAgent);
  const parentMode = childMode(parent, fam);
  const namedMode = child.namedMode ? agentMode(child.namedMode, child.agent, child.acpAgent) : undefined;
  return namedMode && (!parentMode || modeLevel(fam, namedMode) < modeLevel(fam, parentMode)) ? namedMode : parentMode;
}
