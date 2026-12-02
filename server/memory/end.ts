// The end of a task. Some rules cannot be given before a command: they are about what an agent leaves undone (finishing
// without committing, without shipping, a time given as a clock time and not as a time from now). A rule or pitfall note
// names such an obligation with an end item in `when` (triggers.ts: end:uncommitted, end:eta, end:after <act> [unless
// <act>]). When a turn ends, a probe checks that the obligation is open, from facts the app can read: the commands, tool
// calls and edits of the turn (`turnFacts`), `git status` of the repositories it edited files in, the words of its final
// reply. Only when the probe holds does the note come back, with what is open ("3 files you changed are not committed: a,
// b, c"), so nothing is said when all is well. Claude Code's Stop hook blocks the stop once with it (`decision: "block"`),
// Custom is given it as a note before its turn ends, and Codex and ACP agents get it as a message of the app (an app
// notice) right after the turn. Each obligation comes once a turn; never for a Hydor subagent, a confidential session, a
// session with memory off, or one run outside the app. Plain code and one git call: no model.
import { execFile } from 'node:child_process';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { joinedNews } from '../../shared/children.ts';
import type { MemoryEntry } from '../../shared/memory.ts';
import { isAppNotice } from '../../shared/app-notice.ts';
import type { TimelineItem } from '../../shared/types.ts';
import { parentOf } from '../children/family.ts';
import type { DB } from '../db.ts';
import { runOf } from '../mcp.ts';
import { sessionExtra } from '../sessionExtra.ts';
import type { SessionManager } from '../sessions.ts';
import { ADD_BUDGET, memClass, windowOf, type MemClass } from './deliver.ts';
import { checkoutOf } from './given.ts';
import { memoryHookRunOf } from './hook-auth.ts';
import { actProjects, openProjects, projectOfFile } from './other.ts';
import { entries, placeSql, placesOf, repoRoot, sessionMemoryOn, type Place } from './store.ts';
import { endFormOf, fires, inProject, triggersSchema, whenText, type EndAct, type EndForm, type Trigger } from './triggers.ts';

// ---- what can be tuned ------------------------------------------------------------------------------------------------

/**
 * Every number that decides what the end of a turn does, read when a turn ends (the evaluation changes them).
 *   on          false: no end check anywhere (no hook added at the start, none answered).
 *   maxNotes    notes one reminder holds, and maxChars its characters in all (head, lines and tail).
 *   leanNotes / leanChars  the same for Custom with a model of a small context; none for a tiny one.
 *   gitTimeoutMs  how long `git status` of one repository may take; a repository that does not answer in time counts as clean.
 *   maxRepos    repositories looked at for uncommitted files, the first ones the turn edited in.
 *   replyChars  how much of the final reply the probes read.
 *   deadlineMs  how long a hook or Custom waits for the answer at most before the turn is let end.
 */
export const endTuning = { on: true, maxNotes: 3, maxChars: 1200, leanNotes: 1, leanChars: 600, gitTimeoutMs: 2000, maxRepos: 5, replyChars: 6000, deadlineMs: 4500, etaUnderway: false };

export const END_HEAD = 'From memory, before you finish:';
export const END_TAIL = 'If the work is not finished, the user asked otherwise, or you are waiting for them, say so in one line and stop.';

// ---- what a turn did ----------------------------------------------------------------------------------------------------

/** One thing a turn did: a command (with the folder it ran in), a tool call, or a file edited; `at` is its order. */
export interface TurnAct {
  at: number;
  command?: string;
  tool?: string;
  /** An absolute path. */
  edit?: string;
  cwd: string;
}

export interface TurnFacts {
  /** The id of the typed message the turn answers (its identity for "once per turn"), null when none is known. */
  turn: string | null;
  /** In the order they ran; calls that failed or were declined are not in it. */
  acts: TurnAct[];
  /** The files the turn changed (absolute), once each. */
  edited: string[];
  /** The final reply. */
  reply: string;
  /** The session's folder. */
  cwd: string;
  /**
   * Why the turn is not really over though it ended, from its own items (null: it is): `asks` its last tool call asks the
   * user (a question, a plan to approve, a form, a secret, a signature) or a call is still pending; `background` a task it
   * started in the turn was not seen ending (the app may not have read the last lines of the transcript yet).
   */
  waiting: 'asks' | 'background' | null;
}

/** Tools that ask the user something and wait: Claude Code's own, and the app's (by their end: mcp__server__ask_form). */
export const ASKING_TOOLS = ['AskUserQuestion', 'ExitPlanMode', 'ask_form', 'browser_ask_user', 'request_secret', 'ask_signature'];
const asking = (t: { name: string; questions?: unknown[] }) => !!t.questions?.length || ASKING_TOOLS.some((n) => t.name === n || t.name.endsWith(`__${n}`));
/** A step still waiting for its result. */
const PENDING = new Set(['pending', 'running', 'waiting']);
/** What a program says when a task it ran in the background has ended. */
const TASK_ENDED = /\b(?:completed|finished|failed|killed|stopped|exited|terminated|cancel(?:l)?ed)\b/i;

/** The index of the message the turn answers: the last one a person typed (not the app's notices, a subagent's reply, a harness note). */
export function turnStart(items: TimelineItem[]): number {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.kind === 'user' && !it.meta?.match(/^(note|command-output)$/) && !isAppNotice(it.text) && !joinedNews(it)) return i;
  }
  return -1;
}

const NOT_COMMANDS = /^(Read output of|Stop task|Poll process|stdin →)/;

/** A step that did not happen: declined, failed or stopped. */
const failed = (t: { status: string; exitCode?: number | null; error?: string }) => t.status === 'declined' || t.status === 'error' || t.status === 'interrupted' || (typeof t.exitCode === 'number' && t.exitCode !== 0);

/**
 * What a turn did, from its timeline items since the last message a person typed: the commands (with the folder each ran
 * in), tool calls, and files edited, in order, and the final reply (`reply` when the agent says it, else the last thing
 * it wrote). Calls that failed or were declined did not happen. Pure: the evaluation calls it on recorded turns.
 */
export function turnFacts(items: TimelineItem[], o: { cwd: string; reply?: string; taskEnded?: (id: string) => boolean | undefined }): TurnFacts {
  const start = turnStart(items);
  const acts: TurnAct[] = [];
  const edited = new Set<string>();
  let last = '';
  const add = (a: Omit<TurnAct, 'at'>) => acts.push({ ...a, at: acts.length });
  for (const it of items.slice(start + 1)) {
    if (it.kind === 'assistant') {
      if (it.text.trim()) last = it.text;
      continue;
    }
    if (it.kind !== 'tool') continue;
    const t = it.tool;
    if (failed(t)) continue;
    const base = t.cwd ? path.resolve(o.cwd, t.cwd) : o.cwd;
    if (t.category === 'command' && typeof t.title === 'string' && t.title.trim() && !NOT_COMMANDS.test(t.title)) add({ command: t.title.slice(0, 8000), cwd: base });
    else if (t.category === 'mcp' && t.name) add({ tool: t.name, cwd: o.cwd });
    else if (t.category === 'edit' || t.files?.length) {
      const files = new Set<string>();
      for (const f of t.files ?? []) for (const p of [f.path, f.movePath]) if (typeof p === 'string' && p.trim() && p.length < 1000 && !/[\n\0]/.test(p)) files.add(path.resolve(o.cwd, p.trim()));
      if (!files.size) {
        const i = (t.input ?? {}) as Record<string, unknown>;
        const p = i.file_path ?? i.notebook_path ?? i.path ?? i.filePath;
        if (typeof p === 'string' && p.trim() && p.length < 1000 && !/[\n\0]/.test(p)) files.add(path.resolve(o.cwd, p.trim()));
      }
      for (const f of files) {
        edited.add(f);
        add({ edit: f, cwd: o.cwd });
      }
    }
  }
  const reply = (o.reply?.trim() ? o.reply : last).slice(-endTuning.replyChars);
  // Not really over: the last tool call asks the user or has no result yet, or a background task it started was not seen ending.
  const turnItems = items.slice(start + 1);
  const tools = turnItems.filter((x): x is Extract<TimelineItem, { kind: 'tool' }> => x.kind === 'tool');
  const lastTool = tools[tools.length - 1]?.tool;
  let waiting: TurnFacts['waiting'] = lastTool && (asking(lastTool) || PENDING.has(lastTool.status)) ? 'asks' : null;
  if (!waiting)
    turnItems.forEach((it, i) => {
      if (it.kind !== 'tool' || !it.tool.background || !it.tool.taskId || failed(it.tool)) return;
      const id = it.tool.taskId;
      // The app's live state knows best (Claude Code's notice of a task's end is an attachment the timeline does not show);
      // a task it has not seen yet is taken as running, and the timeline's own word as a fallback (replays).
      const known = o.taskEnded?.(id);
      const ended =
        known ??
        turnItems.slice(i + 1).some((x) => (x.kind === 'system' || x.kind === 'user' ? x.text.includes(id) && TASK_ENDED.test(x.text) : x.kind === 'tool' && x.tool.taskId === id && (/^Stop task/.test(x.tool.title ?? '') || x.tool.exitCode != null)));
      if (!ended) waiting = 'background';
    });
  const startItem = start >= 0 ? items[start] : undefined;
  return { turn: startItem ? startItem.id : null, acts, edited: [...edited], reply, cwd: o.cwd, waiting };
}

// ---- the probes ---------------------------------------------------------------------------------------------------------

/** Files still showing in `git status` of one repository: the repository (its top folder) and the absolute paths. */
export interface Uncommitted {
  repo: string;
  files: string[];
}

/** `git status` of a repository, limited to these paths (relative to it): those that still show, or null when git did not answer. */
export type GitRun = (repo: string, files: string[]) => Promise<string[] | null>;

/** The paths `git status --porcelain=v1 -z` lists (a renamed file's old name too is skipped). */
export function porcelainPaths(out: string): string[] {
  const parts = out.split('\0');
  const paths: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.length < 4 || p[2] !== ' ') continue;
    paths.push(p.slice(3));
    if (p[0] === 'R' || p[0] === 'C' || p[1] === 'R' || p[1] === 'C') i++;
  }
  return paths;
}

/** The real thing: one `git status`, which never writes (no optional locks) and never asks for anything. */
export const gitStatus: GitRun = (repo, files) =>
  new Promise((resolve) => {
    execFile(
      'git',
      ['--no-optional-locks', '--literal-pathspecs', '-c', 'core.quotepath=off', '-C', repo, 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--', ...files],
      { timeout: endTuning.gitTimeoutMs, maxBuffer: 4 << 20, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' } },
      (err, out) => resolve(err ? null : porcelainPaths(String(out))),
    );
  });

/**
 * Probe `uncommitted`: of the files a turn edited, those inside a git repository that still show in its `git status` (not
 * committed; an ignored file never shows). At most `endTuning.maxRepos` repositories, each limited to `gitTimeoutMs`; one
 * that does not answer counts as having nothing. `git` can be replaced (tests, replays).
 */
export async function uncommittedFiles(files: string[], git: GitRun = gitStatus): Promise<Uncommitted[]> {
  const byRepo = new Map<string, string[]>();
  for (const f of files) {
    if (/(?:^|[\\/])\.git[\\/]/.test(f)) continue;
    const top = checkoutOf(f);
    if (!top) continue;
    if (!byRepo.has(top) && byRepo.size >= endTuning.maxRepos) continue;
    const list = byRepo.get(top) ?? [];
    if (list.length < 200) list.push(f);
    byRepo.set(top, list);
  }
  const done = await Promise.all(
    [...byRepo].map(async ([repo, list]): Promise<Uncommitted | null> => {
      const rels = list.map((f) => path.relative(repo, f).split(path.sep).join('/'));
      const shown = await git(repo, rels).catch(() => null);
      if (!shown?.length) return null;
      const set = new Set(shown.map((p) => p.replace(/\/$/, '')));
      const open = list.filter((f, i) => set.has(rels[i]) || [...set].some((p) => rels[i].startsWith(`${p}/`)));
      return open.length ? { repo, files: open } : null;
    }),
  );
  return done.filter((x): x is Uncommitted => !!x);
}

// Probe `eta`: the final reply names a clock time (14:30, 3 pm, "by noon"), or says work is still under way or will end later,
// and gives no time from now anywhere (in 20 minutes, ~2 h, about an hour).
const NUMBER_WORD = '(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|several|a few|a couple of|couple of|half an?)';
const DURATION_UNIT = '(?:sec(?:ond)?s?|min(?:ute)?s?|h(?:ou)?rs?|hours?|h|days?|weeks?)';
/** A time from now: a number and a unit ("20 minutes", "2h", "~2 h"), "an hour", "from now", "half an hour". */
const FROM_NOW = [
  new RegExp(`(?<![\\w.])(?:~\\s?)?\\d+(?:[.,]\\d+)?\\s?-?\\s?${DURATION_UNIT}(?![a-z])`, 'i'),
  // "2h", "30m", "2h30m": the unit written against the number.
  /(?<![\w.])\d+(?:[.,]\d+)?(?:h|m|min|hr|hrs)(?![a-z])/i,
  new RegExp(`\\b(?:in|within|after|another|about|around|roughly|approximately|nearly|almost|next|for)\\s+(?:the\\s+next\\s+)?(?:about\\s+|around\\s+|roughly\\s+)?${NUMBER_WORD}\\s+(?:more\\s+)?${DURATION_UNIT}\\b`, 'i'),
  /\b(?:an?|one)\s+(?:hour|minute|day)\b/i,
  /\bhalf an hour\b/i,
  /\bfrom now\b/i,
];
const CLOCK = [
  /(?<![\d:.])(?:[01]?\d|2[0-3]):[0-5]\d(?!\d|:\d|\.\d)(?:\s?(?:am|pm|a\.m\.|p\.m\.))?/i,
  /(?<![\w.:])(?:1[0-2]|0?[1-9])\s?(?:am|pm|a\.m\.|p\.m\.)(?![a-z])/i,
  /\b(?:by|at|around|before|until|till|about)\s+(?:noon|midnight|eod|end of (?:the )?day)\b/i,
  /\b(?:1[0-2]|[1-9])\s?o['’]clock\b/i,
];
/** What makes a sentence with a clock time a promise of a time (not a log line or "committed at 14:30"). */
const FORWARD = /\b(?:eta|will|should|expect(?:ed|s)?|until|till|by|finish(?:es)?|complete[sd]? by|ready by|ends?|resumes?|due|remaining|plan(?:s|ned)? to|aim(?:s|ed)? (?:for|to))\b|'ll|going to/i;

/** A reply without its code (fenced blocks, spans) and log timestamps, which are not promises. */
function prose(reply: string): string {
  return reply
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/\d{4}-\d{2}-\d{2}[T ]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s?(?:Z|UTC|[+-]\d{2}:?\d{2}))?/g, ' ');
}

/**
 * Work that is still under way or ends later, said in a sentence: "still running", "is queued", "in progress", "will
 * finish/complete/end/be done/be ready" (not of the agent itself: "I will finish" is a plan), "until/once/when it finishes",
 * "results will come". Past tense ("finished", "completed", "done") matches none.
 */
const UNDERWAY = [
  /\b(?:still|currently|now)\s+(?:running|training|processing|evaluating|building|syncing|downloading|uploading|indexing|compiling|working|in progress|queued|pending|going)\b/i,
  /\b(?:is|are|remains?)\s+(?:in progress|queued|pending)\b|\bqueued (?:up|behind)\b|\bnot (?:done|finished|complete|completed) yet\b/i,
  /\b(?:is|are)\s+(?:running|training|processing|evaluating|building)\s+in the background\b|\bin the background\b.*\b(?:running|training)\b/i,
  /(?<!\b(?:I|we|you)\s)\b(?:will|'ll|should|is going to|are going to)\s+(?:finish|complete|end|be (?:done|ready|finished|completed))\b/i,
  /\b(?:until|once|when|after)\s+(?:it|they|this|that|the [\w-]+(?:\s[\w-]+)?)\s+(?:finish(?:es)?|ends?|completes?|is done|are done|is finished|are finished)\b/i,
  /\bresults?\s+(?:will|should)\s+(?:come|arrive|land|be (?:in|ready|available))\b/i,
];
/** A job that does not end (a server, a watcher), whose "still running" promises nothing. */
const NEVER_ENDS = /\b(?:servers?|watchers?|daemons?|services?|listening|localhost|ports?|watch mode|hot[- ]reload|dev mode|serving)\b/i;
/** A plan or a question for the user, whose "will finish" is not a report of work under way. */
const A_PLAN = /\b(?:plan|proposal|propose[sd]?|approve|approval|shall I|should I|want me to|would you like|do you want|go ahead|let me know)\b/i;

/**
 * Probe `eta`: what the final reply leaves open about time, else null: `clock`, the clock time it gives (a sentence with
 * one must say something about the future: will, should, by, until, ETA…), or, only with `endTuning.etaUnderway` (off as
 * shipped: replayed, it caught none of the user's ETA repeats and its firings were never judged a real omission), `underway`,
 * work it says is still under way or will end later (see UNDERWAY; not a server or a watcher, a past-tense report or a plan
 * for the user). Any time from now anywhere in the reply ("in 20 minutes", "~2 h", "about an hour from now") means the
 * reply gave one: null.
 */
export function etaProbe(reply: string): { clock?: string; underway?: true } | null {
  const text = prose(reply);
  if (!text.trim()) return null;
  if (FROM_NOW.some((re) => re.test(text))) return null;
  const sentences = text.split(/(?<=[.!?])\s+|\n+/);
  for (const sentence of sentences) {
    for (const re of CLOCK) {
      const m = re.exec(sentence);
      if (m && FORWARD.test(sentence)) return { clock: m[0].trim() };
    }
  }
  if (!endTuning.etaUnderway || A_PLAN.test(text)) return null;
  if (sentences.some((x) => UNDERWAY.some((re) => re.test(x)) && !NEVER_ENDS.test(x))) return { underway: true };
  return null;
}

// Probe `after`/`unless`: an act ran this turn and no `unless` act ran after it.

/** One name against a glob of one name: `*` any characters, `?` one. Greedy with one place to go back to: linear in name times glob. */
function nameMatches(g: string, n: string): boolean {
  let gi = 0;
  let ni = 0;
  let star = -1;
  let mark = 0;
  while (ni < n.length) {
    if (gi < g.length && (g[gi] === '?' || g[gi] === n[ni]) && g[gi] !== '*') (gi++, ni++);
    else if (gi < g.length && g[gi] === '*') (star = gi++, (mark = ni));
    else if (star >= 0) (gi = star + 1, (ni = ++mark));
    else return false;
  }
  while (gi < g.length && g[gi] === '*') gi++;
  return gi === g.length;
}

/**
 * Whether a path (with `/`) matches a glob: a name of the glob is `*` and `?` as in nameMatches, a name that is exactly `**`
 * stands for any number of folders (none too), and `**` inside a name is a `*`. Repeated `**` names are one. Matched by names,
 * going back only to the last `**`: time linear in the path's names times the glob's (a regular expression of the glob backtracks
 * for ever on a glob of many `**` names).
 */
export function globMatches(glob: string, file: string): boolean {
  const gs: string[] = [];
  for (const x of glob.split('/')) if (x !== '**' || gs[gs.length - 1] !== '**') gs.push(x);
  const ps = file.split('/');
  let gi = 0;
  let pi = 0;
  let star = -1;
  let mark = 0;
  while (pi < ps.length) {
    if (gi < gs.length && gs[gi] === '**') (star = gi++, (mark = pi));
    else if (gi < gs.length && nameMatches(gs[gi], ps[pi])) (gi++, pi++);
    else if (star >= 0) (gi = star + 1, (pi = ++mark));
    else return false;
  }
  while (gi < gs.length && gs[gi] === '**') gi++;
  return gi === gs.length;
}

/** Where an act belongs: the project note's own project (a worktree's counts as its main repository's), and the session's. */
interface Scope {
  root: string | null;
  here: boolean;
  /** The note is another project's than the session's: only what ran in that project counts. */
  within: boolean;
}

/** Whether one act of a turn is the act an end item names. */
export function actMatches(p: EndAct, a: TurnAct, s: Scope, home?: string): boolean {
  if (p.kind === 'edit') {
    if (!a.edit) return false;
    if (s.root && s.within && projectOfFile(a.edit) !== s.root) return false;
    const top = checkoutOf(a.edit) ?? a.cwd;
    const rel = path.relative(top, a.edit).split(path.sep).join('/');
    if (s.here && s.root && !inProject(path.dirname(a.edit), s.root)) return false;
    return globMatches(p.pattern, rel) || globMatches(p.pattern, a.edit) || (!p.pattern.includes('/') && globMatches(p.pattern, path.basename(a.edit)));
  }
  if (p.kind === 'tool') return !!a.tool && fires({ kind: 'tool', pattern: p.pattern, here: s.here }, { tool: a.tool, cwd: a.cwd }, s.root, home, false);
  if (!a.command) return false;
  return fires({ kind: 'cmd', pattern: p.pattern, here: s.here }, { command: a.command, cwd: a.cwd }, s.root, home, s.within);
}

const shorten = (s: string, n = 70) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** An act as a phrase for what is open. */
function actPhrase(p: EndAct, a?: TurnAct): string {
  if (p.kind === 'tool') return `the tool ${p.pattern}`;
  if (p.kind === 'edit') return a?.edit ? `your edit of ${path.basename(a.edit)}` : `an edit of ${p.pattern}`;
  return a?.command ? `\`${shorten(a.command)}\`` : `\`${p.pattern}\``;
}

/** Probe `after`/`unless`: what is open, or null. The last matching act decides: an `unless` act must follow it. */
export function afterProbe(form: Extract<EndForm, { form: 'after' }>, acts: TurnAct[], s: Scope, home?: string): string | null {
  let last = -1;
  for (const a of acts) if (actMatches(form.act, a, s, home)) last = a.at;
  if (last < 0) return null;
  const did = acts.find((a) => a.at === last);
  // The step that settles it counts wherever it ran (a ship from a build folder under /tmp): @project, and another
  // project's scope, bind only the act that opens the obligation.
  const anywhere: Scope = { root: s.root, here: false, within: false };
  if (form.unless) for (const a of acts) if (a.at >= last && actMatches(form.unless, a, anywhere, home)) return null;
  const what = form.act.kind === 'edit' ? `You edited ${did?.edit ? path.basename(did.edit) : form.act.pattern}` : `${actPhrase(form.act, did)} ran this turn`;
  return form.unless ? `${what} and nothing like ${actPhrase(form.unless)} ran after it` : `${what}, and the rule asks for something after it`;
}

// ---- which notes, and what is open --------------------------------------------------------------------------------------

/** An obligation that is open: a note, the end item that named it, and what is open in words. */
export interface EndFiring {
  entry: MemoryEntry;
  trigger: Trigger;
  open: string;
  /** The obligation's identity for "once a turn": the note and its item. */
  id: string;
}

/** The places a turn's end looks in: the user's, the session's project and session, and the project of every repository the turn edited files or ran commands in. */
export function endPlaces(o: { cwd: string; key?: string; facts: TurnFacts; db?: DB }): Place[] {
  const places = placesOf({ cwd: o.cwd, key: o.key });
  const have = new Set(places.map((p) => `${p.scope}\u0000${p.scopeKey}`));
  const own = repoRoot(o.cwd);
  const extra = new Set<string>();
  const tops = new Set<string>();
  for (const f of o.facts.edited) {
    const top = checkoutOf(f);
    if (top && !tops.has(top)) {
      tops.add(top);
      const r = repoRoot(top);
      if (r && r !== own) extra.add(r);
    }
  }
  for (const a of o.facts.acts) if (a.command) for (const r of actProjects({ command: a.command, cwd: a.cwd }, own)) extra.add(r);
  // Not another project that keeps its memory to itself.
  for (const root of (o.db ? openProjects(o.db, [...extra]) : [...extra]).slice(0, endTuning.maxRepos))
    if (!have.has(`repo\u0000${root}`)) places.push({ scope: 'repo', scopeKey: root });
  return places;
}

/** Notes with an end item at all (a cheap look, so a turn's end costs nothing for a store without any). */
export function hasEndItems(db: DB): boolean {
  triggersSchema(db);
  return !!db.prepare("select 1 from memory_triggers where kind = 'end' limit 1").get();
}

// Once a turn: the obligations already raised in a turn, by session.
const raised = new Map<string, { turn: string; ids: Set<string> }>();
const MAX_RAISED = 500;

export const raisedAlready = (key: string, turn: string | null, id: string) => {
  const r = raised.get(key);
  return !!r && r.turn === (turn ?? '') && r.ids.has(id);
};

/** These obligations were raised in this turn of a session: not again until a message is typed. */
export function noteRaised(key: string, turn: string | null, ids: string[]) {
  const r = raised.get(key);
  const t = turn ?? '';
  if (r && r.turn === t) for (const id of ids) r.ids.add(id);
  else raised.set(key, { turn: t, ids: new Set(ids) });
  while (raised.size > MAX_RAISED) raised.delete(raised.keys().next().value as string);
}

export const forgetRaised = (key?: string) => (key ? void raised.delete(key) : raised.clear());

/** How files read in a sentence: `a.ts, b.ts, c.ts and 2 more`, relative to their repository. */
function fileList(u: Uncommitted[]): string {
  const names = u.flatMap((x) => x.files.map((f) => (u.length > 1 ? `${path.basename(x.repo)}/` : '') + path.relative(x.repo, f).split(path.sep).join('/')));
  const shown = names.slice(0, 5).join(', ');
  return names.length > 5 ? `${shown} and ${names.length - 5} more` : shown;
}

/**
 * The notes whose end probe holds for a turn, each with what is open, the user's own first, then those most used. `places`:
 * where to look (endPlaces); `facts`: turnFacts; `uncommitted`: the files still showing in git (read with git when not
 * given, and only when a note asks); `key`: a session, whose obligations already raised this turn are left out. `project`:
 * the session's own project (other projects' notes count only what ran in them). Pure apart from the one git call.
 */
export async function endFirings(
  db: DB,
  o: { key?: string; places: Place[]; facts: TurnFacts; uncommitted?: Uncommitted[]; project?: string | null; now?: number; git?: GitRun; home?: string },
): Promise<EndFiring[]> {
  triggersSchema(db);
  const now = o.now ?? Date.now();
  const where = placeSql(o.places, 'e');
  const rows = db
    .prepare(
      `select t.entry as entry, t.kind as kind, t.pattern as pattern, t.here as here, e.scope as scope, e.scope_key as scope_key
       from memory_triggers t join memory_entries e on e.id = t.entry
       where t.kind = 'end' and e.status = 'active' and e.kind = 'note' and (e.expires_at is null or e.expires_at > ?) and ${where.sql}
       order by t.rowid`,
    )
    .all(now, ...where.args) as { entry: number; kind: 'end'; pattern: string; here: number; scope: string; scope_key: string }[];
  if (!rows.length) return [];
  const project = o.project !== undefined ? o.project : repoRoot(o.facts.cwd);
  let unc = o.uncommitted;
  const found: { entry: number; trigger: Trigger; open: string; id: string }[] = [];
  for (const r of rows) {
    const trigger: Trigger = { kind: 'end', pattern: r.pattern, here: !!r.here };
    const form = endFormOf(r.pattern);
    if (!form) continue;
    const root = r.scope === 'repo' ? r.scope_key : null;
    // @project belongs to a project's note: a user's own has no folder, so it never holds.
    if (trigger.here && !root) continue;
    const id = `${r.entry}|${whenText(trigger)}`;
    if (o.key && raisedAlready(o.key, o.facts.turn, id)) continue;
    let open: string | null = null;
    if (form.form === 'uncommitted') {
      if (!o.facts.edited.length) continue;
      unc ??= await uncommittedFiles(o.facts.edited, o.git);
      const mine = unc
        .map((u) => ({
          repo: u.repo,
          files: u.files.filter((f) => !root || (projectOfFile(f) === root && (!trigger.here || inProject(path.dirname(f), root)))),
        }))
        .filter((u) => u.files.length);
      const n = mine.reduce((s, u) => s + u.files.length, 0);
      if (n) open = `${n} file${n === 1 ? '' : 's'} you changed ${n === 1 ? 'is' : 'are'} not committed: ${fileList(mine)}`;
    } else if (form.form === 'eta') {
      if (trigger.here && root && !inProject(o.facts.cwd, root)) continue;
      const eta = etaProbe(o.facts.reply);
      if (eta) open = eta.clock ? `your reply names a clock time (${eta.clock}) and no time from now` : 'your reply says work is still under way and gives no time from now';
    } else {
      open = afterProbe(form, o.facts.acts, { root, here: trigger.here, within: !!root && root !== project }, o.home);
    }
    if (open) found.push({ entry: r.entry, trigger, open, id });
  }
  if (!found.length) return [];
  const list = entries(db, { ids: [...new Set(found.map((f) => f.entry))], live: now, limit: found.length });
  const byId = new Map(list.map((e) => [e.id, e]));
  return found
    .flatMap((f) => (byId.has(f.entry) ? [{ entry: byId.get(f.entry)!, trigger: f.trigger, open: f.open, id: f.id }] : []))
    .sort((a, b) => Number(b.entry.basis === 'user') - Number(a.entry.basis === 'user') || b.entry.uses - a.entry.uses || b.entry.id - a.entry.id);
}

// ---- what the agent is told -------------------------------------------------------------------------------------------

/**
 * The reminder for these firings: the notes (a note once, with all its open items), at most `notes` and `chars` in all, under
 * END_HEAD and ending with END_TAIL. Null when none fits.
 */
export function endReminder(firings: EndFiring[], o: { notes?: number; chars?: number } = {}): { text: string; ids: number[]; obligations: string[] } | null {
  const maxNotes = o.notes ?? endTuning.maxNotes;
  let room = (o.chars ?? endTuning.maxChars) - END_HEAD.length - END_TAIL.length - 2;
  const groups = new Map<number, EndFiring[]>();
  for (const f of firings) groups.set(f.entry.id, [...(groups.get(f.entry.id) ?? []), f]);
  const lines: string[] = [];
  const ids: number[] = [];
  const obligations: string[] = [];
  for (const [id, list] of groups) {
    if (ids.length >= maxNotes) break;
    const e = list[0].entry;
    const tail = ` [#${id}${e.basis === 'inferred' ? ', unchecked' : ''}]`;
    const open = `\n  Open now: ${list.map((f) => f.open).join('; ')}`;
    const text = e.text.replace(/\s+/g, ' ');
    const full = `- ${text}${tail}${open}`;
    let l: string | null = full.length + 1 <= room ? full : null;
    if (!l) {
      const keep = room - tail.length - open.length - 6;
      if (keep >= 120) l = `- ${text.slice(0, keep).trimEnd()}…${tail}${open}`;
    }
    if (!l) continue;
    lines.push(l);
    ids.push(id);
    obligations.push(...list.map((f) => f.id));
    room -= l.length + 1;
  }
  if (!ids.length) return null;
  return { text: [END_HEAD, ...lines, END_TAIL].join('\n'), ids, obligations };
}

/** Whether this session's end is checked at all: memory on for it, not confidential, not a Hydor subagent. */
export function endChecked(db: DB, key: string): boolean {
  return endTuning.on && sessionMemoryOn(db, key) && sessionExtra(db, key).confidential !== true && !parentOf(db, key);
}

/** What the end of a turn says: the reminder, the notes in it, and the obligations it raises (for `raise`) in the turn it belongs to. */
export interface EndAnswer {
  text: string;
  ids: number[];
  obligations: string[];
  turn: string | null;
}

/**
 * The agent was told this (the route sent it, the notice went out): its obligations are not raised again in the same turn.
 * Called by whoever delivers an answer, never by endCheck: a check that came too late to be sent has told nobody.
 */
export const raise = (key: string, a: EndAnswer) => noteRaised(key, a.turn, a.obligations);

/**
 * The end of a turn: what the agent is told before it stops, or null when every obligation is closed. `items`: the session's
 * timeline; `reply`: the final reply when the caller has it already (the timeline may not yet). It records nothing: the
 * caller that delivers the answer calls `raise`, so the same obligation does not come twice in a turn, and one that was not
 * delivered (the check took too long) still comes at the next end.
 */
export async function endCheck(
  db: DB,
  o: { key: string; cwd: string; items: TimelineItem[]; reply?: string; cls?: MemClass; now?: number; uncommitted?: Uncommitted[]; git?: GitRun; home?: string; atWork?: boolean; taskEnded?: (id: string) => boolean | undefined },
): Promise<EndAnswer | null> {
  const cls = o.cls ?? 'full';
  if (cls === 'tiny' || !ADD_BUDGET[cls].touch.notes || !endChecked(db, o.key) || !hasEndItems(db)) return null;
  // Still at work (jobs, background tasks, Hydor subagents: `atWork`, the session manager's word) or waiting for the user
  // (the turn's own items): the turn is not really over, and what a rule asks of its end is not due yet.
  if (o.atWork) return null;
  const facts = turnFacts(o.items, { cwd: o.cwd, reply: o.reply, taskEnded: o.taskEnded });
  if (facts.waiting) return null;
  const firings = await endFirings(db, { key: o.key, places: endPlaces({ cwd: o.cwd, key: o.key, facts, db }), facts, uncommitted: o.uncommitted, now: o.now, git: o.git, home: o.home });
  if (!firings.length) return null;
  const lean = cls === 'lean';
  const r = endReminder(firings, { notes: lean ? endTuning.leanNotes : endTuning.maxNotes, chars: lean ? endTuning.leanChars : endTuning.maxChars });
  if (!r) return null;
  return { text: r.text, ids: r.ids, obligations: r.obligations, turn: facts.turn };
}

// ---- the agents' routes ------------------------------------------------------------------------------------------------

const absolute = (v: unknown) => (typeof v === 'string' && v.length < 4096 && (v.startsWith('/') || /^[a-z]:[\\/]/i.test(v)) ? v : undefined);

/** What the end routes need of the sessions: who runs, and a session's timeline. */
export type EndSessions = Pick<SessionManager, 'liveByRun' | 'timeline'> & Partial<Pick<SessionManager, 'summary' | 'stillAtWork'>>;

/**
 * Whether a background task the turn started has ended, by the session's live state: true or false when the app knows the
 * task, undefined when it has not seen it (yet).
 */
export function taskEndedIn(sessions: Pick<EndSessions, 'summary'>, key: string): (id: string) => boolean | undefined {
  const tasks = sessions.summary?.(key)?.live?.backgroundTasks ?? [];
  return (id) => {
    const t = tasks.find((x) => x.id === id || x.toolUseId === id);
    return t ? t.status !== 'running' : undefined;
  };
}

/** The turn ended because it was interrupted: the last item of the timeline says so (a turn marked interrupted, or a step that was). */
export function endsInterrupted(items: TimelineItem[]): boolean {
  const last = items[items.length - 1];
  return !!last && ((last.kind === 'turn' && last.status === 'interrupted') || (last.kind === 'tool' && last.tool.status === 'interrupted'));
}

/** Whether the session is still at work: jobs, background tasks it started, Hydor subagents (the session manager's stillAtWork). */
export function atWork(sessions: Pick<EndSessions, 'summary' | 'stillAtWork'>, key: string): boolean {
  const s = sessions.summary?.(key);
  return !!s && !!sessions.stillAtWork?.(s);
}

/** The check, within the deadline: a turn is never held up by it (null when it takes too long or fails). */
async function within<T>(work: Promise<T>): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([work, new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), endTuning.deadlineMs)))]);
  } catch (e) {
    console.warn(`[memory] end of a turn: ${(e as Error).message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** A session's items, read up to now. */
async function itemsOf(sessions: EndSessions, key: string): Promise<TimelineItem[]> {
  const tl = await sessions.timeline(key);
  await tl.readMore();
  return tl.parser.items;
}

/** Claude Code's Stop hook (claude.ts) and Custom's runtime. */
export function endRoutes(app: FastifyInstance, d: { db: DB; sessions: EndSessions }) {
  const { db, sessions } = d;

  /**
   * Claude Code's Stop hook: the agent is about to stop. Its bearer is signed for this run's memory hook alone. Body:
   * `{ session_id, stop_hook_active, cwd?, last_assistant_message? }`. `stop_hook_active` (the hook already stopped this
   * stop once) answers `{}`. Otherwise `{}`, or `{ decision: "block", reason }`: the notes whose obligation is open and
   * what is open, ending with END_TAIL. Never for a Hydor subagent, a confidential session or one with memory off.
   */
  app.post('/agent/claude/memory-end', { bodyLimit: 128 * 1024 }, async (req, reply) => {
    const match = /^Bearer ([a-f0-9]{12}\.[A-Za-z0-9_-]{22})$/.exec(String(req.headers.authorization ?? ''));
    const runId = match ? memoryHookRunOf(match[1]) : null;
    const live = runId ? sessions.liveByRun(runId) : null;
    const b = (req.body ?? {}) as { session_id?: unknown; stop_hook_active?: unknown; cwd?: unknown; last_assistant_message?: unknown };
    if (!live || live.agent !== 'claude' || typeof b.session_id !== 'string' || live.key !== `claude:${b.session_id}`) return reply.code(403).send({});
    if (b.stop_hook_active === true || !endChecked(db, live.key)) return {};
    const said = typeof b.last_assistant_message === 'string' ? b.last_assistant_message.slice(-20_000) : undefined;
    const r = await within(
      (async () => {
        if (!hasEndItems(db)) return null;
        return endCheck(db, { key: live.key, cwd: absolute(b.cwd) ?? live.cwd, items: await itemsOf(sessions, live.key), reply: said, cls: 'full', atWork: atWork(sessions, live.key), taskEnded: taskEndedIn(sessions, live.key) });
      })(),
    );
    if (!r) return {};
    raise(live.key, r);
    return { decision: 'block', reason: r.text };
  });

  /**
   * Custom is about to end its turn. Body: `{ reply, window?, lean? }`. Answers `{ text }`: the reminder to push as a note
   * and go on with, or `{ text: '' }` (most turns).
   */
  app.post('/agent/run/:token/memory-end', { bodyLimit: 128 * 1024 }, async (req, reply) => {
    const runId = runOf((req.params as { token: string }).token);
    const live = runId ? sessions.liveByRun(runId) : null;
    if (!runId || !live) return reply.code(403).send({ error: 'Not a running agent' });
    const b = (req.body ?? {}) as { reply?: unknown; window?: unknown; lean?: unknown };
    if (!endChecked(db, live.key)) return { text: '' };
    const cls = memClass({ window: windowOf(b.window), lean: b.lean === true || b.lean === '1' });
    const said = typeof b.reply === 'string' ? b.reply.slice(-20_000) : undefined;
    const r = await within(
      (async () => {
        if (!hasEndItems(db)) return null;
        return endCheck(db, { key: live.key, cwd: live.cwd, items: await itemsOf(sessions, live.key), reply: said, cls, atWork: atWork(sessions, live.key), taskEnded: taskEndedIn(sessions, live.key) });
      })(),
    );
    if (!r) return { text: '' };
    raise(live.key, r);
    return { text: r.text };
  });
}
