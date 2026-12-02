// Shared by the memory evaluation v2 (README.md): where the data is, the shapes of its files, and small helpers.
// Data lives only under OUT (default /tmp/memory-eval2); nothing of it goes into the repository.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const OUT = process.env.MEMORY_EVAL2_OUT ?? '/tmp/memory-eval2';
export const DB_COPY = process.env.MEMORY_EVAL2_DB ?? path.join(OUT, 'copy.db');
/** The copy without its big tables: what a replay copies and writes to (make-base.sh). */
export const DB_BASE = process.env.MEMORY_EVAL2_BASE ?? path.join(OUT, 'base.db');
/** Where the audit's data lives (research/memory-audit: delivery-sample.json, delivery-judgments.jsonl, repeat-cases.jsonl, store-notes.jsonl, store.md); not part of the repository. */
export const AUDIT = process.env.MEMORY_EVAL2_AUDIT ?? path.join(process.cwd(), 'research/memory-audit');

/** The name a session's project goes by in the files: the folders given or found (extract.ts) are "project 1", "project 2"; everything else "other". */
export const projectName = (folders: string[], cwd: string) => {
  const i = folders.findIndex((f) => cwd === f || cwd.startsWith(`${f}/`));
  return i >= 0 ? `project ${i + 1}` : 'other';
};

/** Refuses the live data folder: this evaluation only ever reads and writes copies. */
export function assertCopy(file: string) {
  const live = path.join(os.homedir(), '.web-agent');
  const r = path.resolve(file);
  if (r === path.join(live, 'web-agent.db') || r.startsWith(path.join(live, 'web-agent.db'))) throw new Error('memory-eval2 works on a copy of the database, not on the live one');
}

export const sha = (t: string) => crypto.createHash('sha1').update(t).digest('hex').slice(0, 20);
export const readJson = <T>(f: string): T => JSON.parse(fs.readFileSync(f, 'utf8'));
export const writeJson = (f: string, v: unknown) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
};
export const readJsonl = <T>(f: string): T[] =>
  fs
    .readFileSync(f, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T);
export const writeJsonl = (f: string, rows: unknown[]) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
};

/** Small deterministic generator (mulberry32) for the fixed-seed draws. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(xs: T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- what the extraction writes -------------------------------------------------------------------------------

/** dev and test are the two judged sets; extra holds the other sessions the user's repeats happened in (their commands only). */
export type SetName = 'dev' | 'test' | 'extra' | 'child';

/** How a message came into the session. */
export type Origin =
  /** The first message the person typed. */
  | 'first'
  /** A later message they typed. */
  | 'later'
  /** A click on an option card ("I’ll go with: …"): typed text, but made by a card. */
  | 'option'
  /** "Continue where you left off", or a usage-limit/account-switch notice ending with it (under 300 characters). */
  | 'resume'
  /** Put into the session by the app or another session: a subagent's reply, a task notification, a swarm post… */
  | 'injected';

export const ORIGINS: Origin[] = ['first', 'later', 'option', 'resume', 'injected'];

/** What Hydor itself delivered at a message in the past, parsed from the reminders in the transcript. */
export interface HistDelivery {
  /** 'start': the block that comes with a session's first message (a resume too); 'turn': "newly relevant to this message". */
  kind: 'start' | 'turn' | 'none';
  notes: number[];
  wiki: string[];
  skills: string[];
  chars: number;
}

export interface Msg {
  /** Position among the session's messages (every user line that is not a tool result). */
  i: number;
  /** Position among typed messages (first, later, option), -1 for the others. */
  typedNo: number;
  ts: number;
  origin: Origin;
  /** For injected messages: what kind. */
  sub?: string;
  /** What the app saw: the message without the reminders it put in itself (cut to 20,000 characters). */
  raw: string;
  /** The typed part (cleanUser), '' when nothing was typed. */
  typed: string;
  /** How the app would call memory for it: spawn (a start, a resume) or aboutMessage (every other message). */
  via: 'spawn' | 'about';
  hist: HistDelivery;
}

export interface Cmd {
  ts: number;
  id: string;
  tool: string;
  /** Bash: the command. Other tools: a short JSON of the input. */
  command: string;
  cwd: string;
  /** Position of the message it followed. */
  after: number;
  bg?: boolean;
  /** Its result was an error. */
  error?: boolean;
}

export interface RememberCall {
  ts: number;
  id: string;
  after: number;
  input: Record<string, unknown>;
  result: string;
  error: boolean;
}

export interface RecallCall {
  ts: number;
  id: string;
  after: number;
  query: string;
  result: string;
  /** The ids listed in its result, in order. */
  shown: number[];
  /** Notes of the result the agent named as "#id" in its text or in a memory tool call afterwards, in the session. */
  cited: number[];
  /** Notes of the result whose backticked spans appear in a command afterwards in the session. */
  used: number[];
}

export interface SessionRec {
  /** Short stable label (the first 8 characters of the id), used in files and tables. */
  label: string;
  key: string;
  set: SetName;
  path: string;
  cwd: string;
  repo: string;
  project: string;
  title: string;
  created: number;
  msgs: Msg[];
  cmds: Cmd[];
  remembers: RememberCall[];
  recalls: RecallCall[];
  forgets: { ts: number; id: string; input: Record<string, unknown> }[];
  /** Counts of the tool calls not kept in `cmds` (Read, Edit, Write, Grep…). */
  other: Record<string, number>;
  /** For a Hydor subagent (set 'child'): the session that started it, and the notes that session had been given before this one began. */
  lead?: string;
  leadGiven?: { ts: number; id: number }[];
}

export interface NoteVersion {
  at: number;
  text: string;
}

export interface NoteRec {
  id: number;
  scope: 'global' | 'repo' | 'session';
  scopeKey: string;
  kind: 'note' | 'topic' | 'finding' | 'profile';
  created: number;
  /** When it was deleted (null: it was not). */
  deleted: number | null;
  expires: number | null;
  title: string | null;
  basis: string | null;
  source: string;
  /** Counters at the time the copy was made (hits: looked up with recall, uses: cited); the replay spreads them over the note's life. */
  hits?: number;
  uses?: number;
  hitAt?: number | null;
  /** Texts over time, oldest first. */
  versions: NoteVersion[];
  children: number[];
}

export const versionAt = (n: NoteRec, ts: number) => {
  let i = 0;
  n.versions.forEach((v, j) => {
    if (v.at <= ts) i = j;
  });
  return i;
};
export const textAt = (n: NoteRec, ts: number) => n.versions[versionAt(n, ts)].text;
/** In the store at a time: made before it and not deleted before it. */
export const aliveAt = (n: NoteRec, ts: number) => n.created <= ts && (n.deleted == null || n.deleted > ts);

/** One delivered item, as the replay records it. */
export interface Item {
  /** 'n:<id>' for a note, 'p:<id>' for a pointer to one (a line `#id · title`), 'w:<path>' for a wiki line, 's:<name>' for a skill hint. */
  key: string;
  type: 'note' | 'pointer' | 'wiki' | 'skill';
  /** The text as the agent reads it (a note's line without its trailing [#id] mark). */
  text: string;
  id?: number;
  /** Scope of a note: global, repo or session. */
  scope?: string;
}

/** What one variant delivered at one message. */
export interface Delivery {
  /** The message: `${session label}:${i}`. */
  mid: string;
  items: Item[];
  /** Characters of the text delivered with the message (request part, wiki, skills). */
  chars: number;
  /** The text as returned, for checking. */
  raw?: string;
  error?: string;
}

export const mid = (label: string, i: number) => `${label}:${i}`;
