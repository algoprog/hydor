// Memory across sessions, as the server keeps it and the pages show it: notes about the user (global),
// about a project (repo: a repository's root, or a folder outside git) and about one session, and the
// user's profile. Agents and the user write notes and the profile; agents start with the profile, the
// notes that bear most on the request and an index of the rest. The tidy-up, about once a day, merges near-copies,
// titles notes for that index and, where a place's notes no longer fit, sums related notes up in topics,
// and writes a project's short profile; with Learn from conversations on, it first reads the conversations
// since the last one, to correct the notes they show wrong, check the unchecked and keep what none saved.

import type { FindingData } from './findings.ts';

export type MemoryScope = 'global' | 'repo' | 'session';
export const MEMORY_SCOPES: MemoryScope[] = ['global', 'repo', 'session'];

/**
 * A note; a topic, which sums up related notes (they stay, for recall); a profile, which agents always get:
 * the user's own (about the user: one at most, kept by agents and the user) or a project's (the tidy-up's); or a
 * finding: one thing a project tried and what came of it, kept with its evidence (shared/findings.ts), dead ends
 * included. The tidy-up never merges, sums up, moves or removes findings.
 */
export type MemoryKind = 'note' | 'topic' | 'profile' | 'finding';

/** A topic or a profile: it sums up other notes. A note and a finding stand for themselves. */
export const isSummary = (e: { kind?: MemoryKind }) => e.kind === 'topic' || e.kind === 'profile';

/** How long the user's profile may grow, in words (Settings → Memory): unless changed, what Settings offers, and the most. */
export const PROFILE_WORDS_DEFAULT = 1000;
export const PROFILE_WORDS_CHOICES = [250, 500, 1000, 2000];
export const PROFILE_WORDS_MIN = 50;
export const PROFILE_WORDS_MAX = 5000;

/** A text's words, as the profile's length counts them: runs of letters between spaces, and in Chinese and Japanese each character. */
export const wordCount = (t: string) => (t.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu) ?? []).length;

/** How many notes about the user and the project agents start with (Settings → Memory), unless changed, and the most. */
export const TOP_K_DEFAULT = 10;
export const TOP_K_MAX = 50;
/** What Settings offers. */
export const TOP_K_CHOICES = [5, 10, 20, 40];

/** Who made a change: the helper model (the tidy-up, or an expiry), an agent with its tools, or the user. */
export type MemorySource = 'auto' | 'agent' | 'user';

/**
 * How a note is known: the user said so, it was checked (a test, a command, a file, or the tidy-up found
 * a conversation that shows it), or an agent concluded it without checking yet. Notes from before this was
 * kept have none. Agents are told which notes are not checked yet, and the tidy-up checks those first.
 */
export type MemoryBasis = 'user' | 'checked' | 'inferred';
export const MEMORY_BASES: MemoryBasis[] = ['user', 'checked', 'inferred'];

/**
 * What a note is: a preference or a rule (how the user wants things done), a decision (what was chosen and why), a pitfall
 * (what goes wrong), a fact (how things are), or an event (what happened once: the changelog and git hold it, so it is
 * archived after 14 days). Old notes have none until the tidy-up types them.
 */
export type MemoryType = 'preference' | 'rule' | 'decision' | 'pitfall' | 'fact' | 'event';
export const MEMORY_TYPES: MemoryType[] = ['preference', 'rule', 'decision', 'pitfall', 'fact', 'event'];
export const memoryType = (v: unknown): MemoryType | undefined => (MEMORY_TYPES.includes(v as MemoryType) ? (v as MemoryType) : undefined);

/** An entry's life: agents get active ones; a deleted one stays 30 days; an archived one is kept for good, found by recall and restorable. */
export type MemoryStatus = 'active' | 'archived' | 'deleted';

export interface MemoryEntry {
  id: number;
  scope: MemoryScope;
  /** The folder for "repo", the session's key for "session", empty for "global". */
  scopeKey: string;
  kind: MemoryKind;
  text: string;
  /** A few words naming what it is about, for the index agents start with (the tidy-up writes it). */
  title?: string;
  /** How it is known (none: from before this was kept). */
  basis?: MemoryBasis;
  /** What kind of note it is (none: not typed yet). */
  type?: MemoryType;
  /** The part of the project or the user's life it is about: a wiki area's name, or the first folders it names (the tidy-up gives it). */
  area?: string;
  status: MemoryStatus;
  createdAt: number;
  updatedAt: number;
  /** When it stops being true: from then on agents no longer get it, and it is deleted. */
  expiresAt?: number;
  /** When an agent last used it, and how often: looked it up with recall, cited it in a turn (#123), or worked on a file
   * it is about (its anchored file, or a name it writes in backticks) after it was given. */
  usedAt?: number;
  uses: number;
  /** When an agent last got it without asking (at the start of a session, with a message, on touching a file), and how
   * often: given is not used, only what an agent did with it says that. */
  givenAt?: number;
  given: number;
  /** When an agent last looked it up (recall found it, or it was corrected), and how often: what ranking weighs,
   * since being given at the start says only that the ranking picked it. */
  hitAt?: number;
  hits: number;
  /** A topic's or a profile's: how many notes it sums up. */
  covers?: number;
  /** The session, and the reply in it, that wrote it or changed it last. */
  session?: string;
  turn?: string;
  source: MemorySource;
  /** The files and folders (repo-relative, a folder ends in "/") of the project it names: kept by memory/anchors.ts. */
  anchors?: string[];
  /** Set once files it is anchored to changed after it was written or last checked: which, since which commit, and when. */
  drift?: MemoryDrift;
  /** A finding's own: what was tried, what came of it and its evidence. Its text is written from it. */
  finding?: FindingData;
}

/** Files a note names that changed in the project since the commit its anchors were taken at. */
export interface MemoryDrift {
  paths: string[];
  since: string;
  at: number;
}

/**
 * One step in an entry's life. "expiry": its end date was set (`after` holds it as a date) or taken away;
 * "basis": how it is known changed (`before` and `after` hold the bases, none as empty).
 */
export interface MemoryHistoryRow {
  id: number;
  entry: number;
  at: number;
  action: 'added' | 'updated' | 'deleted' | 'restored' | 'expiry' | 'basis' | 'moved' | 'archived';
  before?: string;
  after?: string;
  why?: string;
  session?: string;
  turn?: string;
  source: MemorySource;
}

/**
 * A change a turn or a tidy-up made, as the note under a reply and Settings show it. "checked": the tidy-up
 * pass found a conversation that shows a note not checked before to be true.
 */
export interface MemoryChange {
  entry: number;
  action: 'added' | 'updated' | 'deleted' | 'expiry' | 'checked' | 'moved' | 'archived' | 'typed';
  scope: MemoryScope;
  scopeKey: string;
  kind?: MemoryKind;
  before?: string;
  after?: string;
  /** For "expiry": the end date set (none: taken away), and the one before. */
  expiresAt?: number;
  expiredBefore?: number;
  /** For "checked", and an "updated" that may have changed it: how it was known before (null: it did not say). */
  basisBefore?: MemoryBasis | null;
  /** For "checked" against the code: the drift and the commit it had, to put back when undone. */
  driftBefore?: MemoryDrift;
  commitBefore?: string;
  /** For "moved" and "typed": the note's text (for "moved" before and after hold the place names, for "typed" the type before, empty for none, and after). */
  text?: string;
  /** For "moved" (from About you to a project): the topics' links taken away (parent, child), to put back when undone. */
  links?: [number, number][];
  /** For an "updated" that only gave a rule triggers (the tidy-up): the `when` items added, taken away again when undone. */
  triggers?: string[];
  why?: string;
  /** The conversation it was learned from, or that showed it wrong or true (the tidy-up). */
  session?: string;
  /** For "archived" because a later note replaced it: that note. */
  supersededBy?: number;
  source: MemorySource;
  /** Undone since. */
  undone?: boolean;
}

/** The data of a note of kind "memory". */
export interface MemoryNoteData {
  changes: MemoryChange[];
}

/** Search by meaning: notes and queries as vectors from an embedding model that runs on this computer. */
export interface MeaningState {
  /** Turned on in Settings. */
  on: boolean;
  /** off: not turned on; setting-up: installing its Python libraries and (the first time) downloading the model; starting: loading the model; ready; failed. */
  status: 'off' | 'setting-up' | 'starting' | 'ready' | 'failed';
  /** Progress while setting up, or why it failed. */
  detail?: string;
  model: string;
  /** Active notes with a vector, of all of them. */
  embedded: number;
  total: number;
}

/** Crowler, another app on this computer that searches: while it runs, it finds things for this one too, and makes the vectors of search by meaning. */
export interface CrowlerState {
  /** Turned on in Settings (it is, unless it was turned off there). */
  on: boolean;
  /**
   * absent: Crowler was never on this computer (Settings does not show the switch); off: it, or search by meaning, is
   * turned off; away: Crowler does not run now; getting-ready: it is learning what there is to find here; in-use; shut-out:
   * this app is switched off in Crowler's settings; elsewhere: Crowler uses a model on a server, and nothing from here goes
   * there; unfit: its search by meaning is off, or its model is one this app cannot work with.
   */
  status: 'absent' | 'off' | 'away' | 'getting-ready' | 'in-use' | 'shut-out' | 'elsewhere' | 'unfit';
}

/** Why search by meaning cannot make vectors now: it is setting itself up, its model is starting (downloading the first time), too little memory is free, or it stopped. */
export interface MeaningHeld {
  why: 'setting-up' | 'starting' | 'memory' | 'failed';
  /** What it is doing (setting up, starting), or why it stopped. */
  detail?: string;
  /** Too little memory: how much is free, and how much it needs to start (MB). */
  freeMb?: number;
  needMb?: number;
}

/** The latest tidy-up: what it changed (each can be undone), or why it stopped. */
export interface TidyReport {
  at: number;
  running?: boolean;
  /** The latest tidy-up's changes; when it found nothing to change, those of the one before that did. */
  changes: MemoryChange[];
  /** When those earlier changes were made. */
  changesAt?: number;
  /** Notes looked at, and places summed up. */
  checked: number;
  /** Conversations read to learn from (Learn from conversations), and why that part stopped when it did. */
  sessions?: number;
  learnError?: string;
  /** A step after the near-copies (checking against the code, moving notes, notes into the wiki, AGENTS.md) that stopped, and why. */
  upkeepError?: string;
  error?: string;
  /** Rewrites the helper wrote that were not applied: each would have lost something the note says that must be kept. */
  kept?: KeptRewrite[];
  /** The pairs of notes asked about for one replacing the other, and those left because the older is known better. */
  supersede?: { pairs: number; held: number };
}

/** A helper's rewrite of a note that was not applied, and what it would have lost. */
export interface KeptRewrite {
  entry: number;
  /** The step that wrote it: tidy, learn, drift, supersede, agentsmd. */
  step: string;
  missing: string[];
}

export interface MemoryState {
  /** Memory at all: agents get it, and can write it. */
  enabled: boolean;
  counts: Record<MemoryScope, number>;
  /** The user's profile, when there is one, and how many words it may have. */
  profile: MemoryListEntry | null;
  profileWords: number;
  /** The helper model shortening a profile that is longer than that, or why it could not lately. */
  profileFit?: ProfileFit;
  /** How many notes about the user and the project agents start with: those bearing most on the request, then the latest. */
  topK: number;
  meaning: MeaningState;
  /** Search with Crowler, another app on this computer. */
  crowler: CrowlerState;
  /** The tidy-up runs by itself (about once a day, when there is something new), and how the latest went. */
  tidyOn: boolean;
  /** The tidy-up also reads the conversations since the last one: it corrects notes they show wrong, checks
   * those not checked yet, and keeps (at most a few a day) what no agent saved. */
  learnOn: boolean;
  tidy?: TidyReport;
  /** Notes no agent has needed for a long while (suggested for removal in Settings). */
  stale: number;
}

/** A rewrite of the user's profile to fit its words, in the background: running, or why the latest failed. */
export interface ProfileFit {
  running: boolean;
  at: number;
  error?: string;
}

/** An entry as Settings and notes list it, with names for its place and the session that wrote it. */
export interface MemoryListEntry extends MemoryEntry {
  /** "About you", the project's folder name, or the session's title. */
  scopeLabel: string;
  sessionTitle?: string;
}

/** A plain-words name for a scope ("About you", "Project", "This session"). */
export const scopeName = (s: MemoryScope) => (s === 'global' ? 'About you' : s === 'repo' ? 'Project' : 'Session');

/** The user's profile (a profile about the user), as opposed to a project's or a note. */
export const isUserProfile = (e: { scope: MemoryScope; kind?: MemoryKind }) => e.scope === 'global' && e.kind === 'profile';

/** "2 added, 1 updated": what a note's changes did, the undone ones left out. */
export function changeSummary(changes: MemoryChange[]): string {
  const live = changes.filter((c) => !c.undone);
  const n = (a: MemoryChange['action']) => live.filter((c) => c.action === a).length;
  const parts = [
    n('added') && `${n('added')} added`,
    n('updated') && `${n('updated')} updated`,
    n('deleted') && `${n('deleted')} removed`,
    n('expiry') && `${n('expiry')} given an end date`,
    n('checked') && `${n('checked')} checked`,
    n('moved') && `${n('moved')} moved`,
    n('archived') && `${n('archived')} archived`,
    n('typed') && `${n('typed')} classified`,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'undone';
}

/** A sentence for AGENTS.md the tidy-up suggests from a note (a lasting convention of the repository), and what became of it. */
export interface AgentsSuggestion {
  id: number;
  /** The note it came from (it stays until the sentence is added). */
  entry: number;
  /** The project's folder. */
  repo: string;
  text: string;
  at: number;
  status: 'pending' | 'applied' | 'dismissed';
}

/** The helper's judgement of notes given without asking: counts over the last `days`, by day too. */
export interface MemoryQuality {
  days: number;
  judged: number;
  /** Judged clearly helpful (2), related but not needed (1) and unrelated (0). */
  helpful: number;
  related: number;
  unrelated: number;
  /** helpful / judged, or null with nothing judged. */
  share: number | null;
  byDay: { day: string; judged: number; helpful: number }[];
}
