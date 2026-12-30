import type { AcpAgentDef, SessionSummary } from '@shared/types';

/**
 * The program a session runs on, as the key the sessions filter keeps: 'claude', 'codex', or `acp:<id>` for an agent of
 * Settings → More agents (Custom, Antigravity CLI, Grok Build, one the user added). 'all' is the filter's own, for every program.
 */
export type Program = 'all' | 'claude' | 'codex' | `acp:${string}`;

/** The program a session runs on. A session that lost its agent id keeps the name it was started with. */
export function programOf(s: Pick<SessionSummary, 'agent' | 'acpAgent' | 'acpName'>): Exclude<Program, 'all'> {
  return s.agent === 'acp' ? `acp:${s.acpAgent ?? s.acpName ?? ''}` : s.agent;
}

/**
 * What a program is called: Claude Code, Codex, an ACP agent by its current name in Settings, else by the name a session
 * of it carries (`seen`, one of the sessions), else its id.
 */
export function programName(key: Program, defs: AcpAgentDef[] | undefined, seen?: string): string {
  if (key === 'claude') return 'Claude Code';
  if (key === 'codex') return 'Codex';
  if (key === 'all') return 'Any';
  const id = key.slice(4);
  return defs?.find((d) => d.id === id)?.name ?? seen ?? id;
}

/**
 * Whether the sidebar leaves a session out: a program's subagent (it shows under its lead), and one started to resolve
 * comments, whose work shows where the comments are, until you pin it or put it in a folder. Search finds both.
 */
export const offSidebar = (s: Pick<SessionSummary, 'subagentOf' | 'extra' | 'pinned'>): boolean => !!s.subagentOf || (s.extra?.comments === true && !s.pinned && typeof s.extra.folder !== 'string');

/** The three picks of the sessions filter: an assistant (null for any), a program ('all' for any) and a project (null for any). */
export interface FilterPicks {
  agent: string | null;
  program: Program;
  space: string | null;
}

/**
 * One section's numbers: sessions per option at all (`total`), per option with the other two sections' picks (`count`), and
 * how many "All" would show with those picks (`all`). The menu shows the counts so a pick says what it leaves, and dims an
 * option that leaves none.
 */
export interface Facet {
  total: Map<string, number>;
  count: Map<string, number>;
  all: number;
}

export interface FilterCounts {
  agent: Facet;
  program: Facet;
  space: Facet;
  /** How many sessions pass all three picks: what the filter's list shows. */
  matching: number;
}

/** Which of a list's values a session has: the number of sessions per value, for those that pass `ok`. */
function tally(base: SessionSummary[], of: (s: SessionSummary) => string | null, ok: (s: SessionSummary) => boolean): Map<string, number> {
  const n = new Map<string, number>();
  for (const s of base) {
    const k = of(s);
    if (k && ok(s)) n.set(k, (n.get(k) ?? 0) + 1);
  }
  return n;
}

/**
 * Counts what the sessions filter's menu shows, from all the sessions of the list. The sessions the list could show are
 * those not archived and not left out of it (offSidebar): the options come from them alone, so they do not come and go while a pick is
 * made. Each section counts its options with the other two sections' picks, so a chip shows what it would leave; the
 * totals ignore the picks, so an option that nothing matches now can still be told apart from one that has no sessions.
 */
export function filterCounts(sessions: SessionSummary[], picks: FilterPicks): FilterCounts {
  const base = sessions.filter((s) => !s.archived && !offSidebar(s));
  const agentOf = (s: SessionSummary) => (typeof s.extra?.assistant === 'string' ? s.extra.assistant : null);
  const spaceOf = (s: SessionSummary) => (typeof s.extra?.space === 'string' ? s.extra.space : null);
  const okAgent = (s: SessionSummary) => !picks.agent || agentOf(s) === picks.agent;
  const okProgram = (s: SessionSummary) => picks.program === 'all' || programOf(s) === picks.program;
  const okSpace = (s: SessionSummary) => !picks.space || spaceOf(s) === picks.space;

  const facet = (of: (s: SessionSummary) => string | null, others: (s: SessionSummary) => boolean): Facet => ({
    total: tally(base, of, () => true),
    count: tally(base, of, others),
    all: base.filter(others).length,
  });

  return {
    agent: facet(agentOf, (s) => okProgram(s) && okSpace(s)),
    program: facet(programOf, (s) => okAgent(s) && okSpace(s)),
    space: facet(spaceOf, (s) => okAgent(s) && okProgram(s)),
    matching: base.filter((s) => okAgent(s) && okProgram(s) && okSpace(s)).length,
  };
}
