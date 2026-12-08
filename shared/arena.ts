// The model arena: one prompt to two or three models at once, their answers side by side, and the one you
// keep. Every pick counts toward which models win on your own tasks. What the server and the pages share.
import type { Agent } from './types.ts';

/** One of the models in a match: an agent and, unless it is the agent's default, its model. */
export interface Contender {
  agent: Agent;
  /** For agent "acp": which one ("console" is Custom). */
  acpAgent?: string;
  model?: string;
}

/**
 * On the start page, in the new session's settings: the models to run the same prompt on beside it. `debate`: the
 * rounds (1 to DEBATE_ROUNDS_MAX) to run once every model has answered, then the merge, by itself.
 */
export interface ArenaStart {
  with: Contender[];
  debate?: number;
}

export interface ArenaEntry extends Contender {
  key: string;
  /** The merged answer: a session of its own, written from the others' (see ArenaMerge); it counts as one entry, "Merged", in the ratings. */
  merged?: boolean;
}

/** The most rounds of a debate. */
export const DEBATE_ROUNDS_MAX = 3;
/** What a debate starts with when the person does not say. */
export const DEBATE_ROUNDS_DEFAULT = 2;

/** A comment on another model's changes, from a code debate's review. */
export interface ArenaComment {
  /** The session whose changes it is about. */
  on: string;
  file: string;
  line?: number;
  text: string;
}

/** What one model said in one round, split into where it disagrees, what it now stands by and (for code) its review comments. */
export interface DebateReply {
  key: string;
  /** Its answer after the round. */
  text: string;
  /** Where it disagreed with the others, and why. */
  disagrees?: string;
  comments?: ArenaComment[];
  /** Why it said nothing this round (it stopped with an error): its last answer stands. */
  failed?: string;
}

/** A point of a debate: what is agreed has only its text, what is disputed also says who holds which view. */
export interface DebatePoint {
  text: string;
  views?: { key: string; view: string }[];
}

export interface DebateRound {
  n: number;
  replies: DebateReply[];
  agreed: string[];
  disputed: DebatePoint[];
  /** Why the lists are empty when they could not be worked out (no helper model answered). */
  pointsError?: string;
}

/** A debate on a match: each model reads the others' answers and revises its own, up to a number of rounds. */
export interface ArenaDebate {
  /** The rounds asked for. */
  rounds: number;
  status: 'running' | 'done' | 'stopped' | 'failed';
  /** Started by the start page's Debate choice, which also merges by itself. */
  auto?: boolean;
  /** In a repository with a worktree for each model: the rounds are reviews of each other's changes. */
  review?: boolean;
  startedAt: number;
  endedAt?: number;
  /** Each model's answer before the first round. */
  start: { key: string; text: string }[];
  history: DebateRound[];
  /** The round being asked now (1 from the first). */
  working?: number;
  /** Models that dropped out, and why: the others went on. */
  out: { key: string; why: string }[];
  /** Why it ended before the rounds asked for: nothing was disputed any more, or no answer changed. */
  early?: 'agreed' | 'settled';
  error?: string;
}

/** The merged answer: one model writes a single answer from the best of each, in a session of its own (the entry marked merged). */
export interface ArenaMerge {
  /** The model that wrote it, and its session in the match. */
  by: Contender;
  byKey: string;
  /** The merged entry's session, once started. */
  key?: string;
  status: 'running' | 'done' | 'failed';
  startedAt: number;
  endedAt?: number;
  error?: string;
  /** What it listed as still disputed. */
  disputed?: string[];
}

export interface ArenaMatch {
  id: string;
  prompt: string;
  createdAt: number;
  entries: ArenaEntry[];
  /** The session kept, once picked; the others were archived. */
  winner?: string;
  decidedAt?: number;
  debate?: ArenaDebate;
  merge?: ArenaMerge;
}

/** A model's record over the matches decided: its rating (Elo, from 1000), wins and matches. */
export interface ArenaStanding extends Contender {
  id: string;
  rating: number;
  wins: number;
  played: number;
  /** The row for merged answers, whichever model wrote them. */
  merged?: boolean;
}

export interface ArenaState {
  matches: ArenaMatch[];
  board: ArenaStanding[];
}

/** The most models in one match, the one started from the start page's row among them. */
export const ARENA_MAX = 3;

/** A model's identity across matches. */
export const contenderId = (c: Contender) => `${c.agent === 'acp' ? `acp:${c.acpAgent ?? ''}` : c.agent}|${c.model ?? ''}`;

/** The id a model has in the ratings: its own, or one shared by every merged answer. */
export const entryId = (e: ArenaEntry) => (e.merged ? MERGED_ID : contenderId(e));
export const MERGED_ID = 'merged';

/** The models a start page's settings ask for besides its own, when they make sense (an arena at most ARENA_MAX). */
export function arenaOf(extra: { arena?: unknown } | null | undefined): Contender[] | null {
  const a = extra?.arena as Partial<ArenaStart> | undefined;
  if (!a || typeof a !== 'object' || !Array.isArray(a.with)) return null;
  const out = a.with
    .filter((c): c is Contender => !!c && (c.agent === 'claude' || c.agent === 'codex' || (c.agent === 'acp' && typeof c.acpAgent === 'string')))
    .map((c) => ({ agent: c.agent, ...(c.agent === 'acp' ? { acpAgent: String(c.acpAgent) } : {}), ...(c.model ? { model: String(c.model) } : {}) }))
    .slice(0, ARENA_MAX - 1);
  return out.length ? out : null;
}

/** The model that writes the merge when none is picked: the one rated highest in the arena (the first of the match on a tie or when none is rated yet). */
export function defaultMerger<E extends ArenaEntry>(list: E[], board: ArenaStanding[]): E {
  const rating = (e: E) => board.find((s) => s.id === contenderId(e))?.rating ?? 1000;
  return list.reduce((best, e) => (rating(e) > rating(best) ? e : best), list[0]);
}

/** The rounds a start page's settings ask a debate for (1 to DEBATE_ROUNDS_MAX), or null when it asks for none. */
export function debateOf(extra: { arena?: unknown } | null | undefined): number | null {
  const a = extra?.arena as Partial<ArenaStart> | undefined;
  if (!a || typeof a !== 'object' || a.debate === undefined || a.debate === null) return null;
  const n = Math.round(Number(a.debate));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, DEBATE_ROUNDS_MAX) : null;
}

/** An answer's letter in a debate's messages (models read "Answer A", never who wrote it): A, B, C. */
export const letterOf = (i: number) => String.fromCharCode(65 + i);

/** The models of a match that wrote their own answer, not the merged one. */
export const authors = (m: Pick<ArenaMatch, 'entries'>) => m.entries.filter((e) => !e.merged);

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * An answer's parts (its paragraphs, lists and code blocks) with whether each is new since `before`: a part that
 * was not in the answer before, word for word (spaces and capitals aside). The compare page marks what changed.
 */
export function markChanges(before: string | undefined, after: string): { text: string; changed: boolean }[] {
  const blocks = (t: string) => {
    const out: string[] = [];
    let cur: string[] = [];
    let fence = false;
    for (const line of t.replace(/\r\n/g, '\n').split('\n')) {
      if (/^\s*```/.test(line)) fence = !fence;
      if (!fence && !line.trim() && !/^\s*```/.test(line)) {
        if (cur.length) out.push(cur.join('\n'));
        cur = [];
      } else cur.push(line);
    }
    if (cur.length) out.push(cur.join('\n'));
    return out;
  };
  const seen = new Set(blocks(before ?? '').map(norm));
  return blocks(after).map((text) => ({ text, changed: before !== undefined && !seen.has(norm(text)) }));
}

/** What the merged answer says of itself: its text without the closing list, the points it lists as still disputed, and where each part came from. */
export function splitMerged(text: string): { body: string; disputed: string[] } {
  const m = /^#{1,4}\s*still disputed\b.*$/im.exec(text);
  if (!m) return { body: text.trim(), disputed: [] };
  const rest = text.slice(m.index + m[0].length);
  const disputed = rest
    .split('\n')
    .map((l) => /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/.exec(l)?.[1]?.trim())
    .filter((l): l is string => !!l && !/^(nothing|none)\.?$/i.test(l));
  return { body: text.slice(0, m.index).trim(), disputed };
}

/** The merged answer's source marks ("[from A, C]", "[new]") with each letter's model named: `names` in the order of the match's authors. */
export function nameSources(text: string, names: string[], words = { from: 'from', new: 'new', all: 'all' }): string {
  return text
    .replace(/\[from ([A-C](?:\s*(?:,|and|&)\s*[A-C])*)\]/gi, (_, list: string) => {
      const letters = [...new Set((list.match(/[A-C]/gi) ?? []).map((l) => l.toUpperCase().charCodeAt(0) - 65))].filter((i) => names[i]);
      if (!letters.length) return '';
      return `\`${words.from} ${letters.length > 2 && letters.length === names.length ? words.all : letters.map((i) => names[i]).join(', ')}\``;
    })
    .replace(/\[new\]/gi, `\`${words.new}\``);
}
