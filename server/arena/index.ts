// The model arena: a session started with other models picked under the start page's Options becomes a
// match. The same prompt goes to each model, in a session of its own (with the same folder, files and
// settings, the effort and permissions picked among them: `picksFor`); the pages show their answers side by
// side, and the one the user keeps wins: the others are archived. Every decided match counts toward a rating
// per model (Elo), so the Arena tab shows which models win on the user's own tasks.
//
// Before one is kept, a match may be debated (each model reads the others' answers, says where it disagrees and
// revises its own, for one to three rounds: in a worktree match each reviews the others' changes) and merged (one
// model writes a single answer from the best of each, in a session of its own, which is one more entry: it can be
// kept like the others and counts in the ratings as "Merged"). Both run in the background and only ever send to the
// match's own sessions, so everything is in their conversations too; nothing is kept, merged into a repository or
// archived without a press. The model calls are the sessions' own, but for the list of agreed and disputed points,
// which the helper model writes.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { authors, defaultMerger, DEBATE_ROUNDS_DEFAULT, DEBATE_ROUNDS_MAX, entryId, letterOf, splitMerged, type ArenaDebate, type ArenaEntry, type ArenaMatch, type ArenaStanding, type ArenaState, type Contender, type DebateReply, type DebateRound } from '../../shared/arena.ts';
import { nearestEffort } from '../../shared/tiers.ts';
import { HttpError } from '../auth.ts';
import { childMode, modeFamily } from '../children/modes.ts';
import type { DB } from '../db.ts';
import type { Deps, Feature } from '../features/types.ts';
import { git } from '../git.ts';
import { helperJson } from '../helper.ts';
import { lastTurn, turnsOf } from '../opinion/turns.ts';
import { sessionExtra, setSessionExtra } from '../sessionExtra.ts';
import type { CreateOpts } from '../sessions.ts';
import { mergeMessage, MERGE_MARKER, pointsPrompt, POINTS_SYSTEM, readPoints, readReply, roundMarker, roundMessage, type Shown } from './debate.ts';

/** What the engine needs of the app: the database, the sessions and the pages' channel. */
type D = Pick<Deps, 'db' | 'sessions' | 'broadcast'>;

const made = new WeakSet<DB>();
function tables(db: DB) {
  if (made.has(db)) return;
  db.exec(`create table if not exists arena_matches (id text primary key, prompt text not null, created_at integer not null, entries text not null, winner text, decided_at integer)`);
  // A debate and a merge came later: their state is kept as JSON beside the match.
  const have = (db.prepare('pragma table_info(arena_matches)').all() as { name: string }[]).map((c) => c.name);
  for (const c of ['debate', 'merge']) if (!have.includes(c)) db.exec(`alter table arena_matches add column ${c} text`);
  made.add(db);
}

interface Row {
  id: string;
  prompt: string;
  created_at: number;
  entries: string;
  winner: string | null;
  decided_at: number | null;
  debate: string | null;
  merge: string | null;
}

const toMatch = (r: Row): ArenaMatch => ({
  id: r.id,
  prompt: r.prompt,
  createdAt: r.created_at,
  entries: JSON.parse(r.entries),
  ...(r.winner ? { winner: r.winner, decidedAt: r.decided_at ?? undefined } : {}),
  ...(r.debate ? { debate: JSON.parse(r.debate) } : {}),
  ...(r.merge ? { merge: JSON.parse(r.merge) } : {}),
});

export function getMatch(db: DB, id: string): ArenaMatch | null {
  tables(db);
  const r = db.prepare('select * from arena_matches where id = ?').get(id) as Row | undefined;
  return r ? toMatch(r) : null;
}

export function matches(db: DB, limit = 100): ArenaMatch[] {
  tables(db);
  return (db.prepare('select * from arena_matches order by created_at desc limit ?').all(limit) as Row[]).map(toMatch);
}

/** The match of a session, when it is one of its models' (or its merged answer). */
export function matchOf(db: DB, key: string): ArenaMatch | null {
  const id = sessionExtra(db, key).arena;
  return typeof id === 'string' ? getMatch(db, id) : null;
}

function save(db: DB, m: ArenaMatch) {
  db.prepare('update arena_matches set entries = ?, debate = ?, merge = ? where id = ?').run(JSON.stringify(m.entries), m.debate ? JSON.stringify(m.debate) : null, m.merge ? JSON.stringify(m.merge) : null, m.id);
}

/**
 * What was picked for the first model, as another model of the match takes it. The effort: the same, or the nearest the
 * model takes (none for a model with no choice of it). The permissions: the same, in its program's own names, never freer.
 * The account: where it runs on the same program (another program has none of its accounts, so it stays on Automatic).
 */
async function picksFor(d: D, opts: CreateOpts, c: Contender): Promise<Pick<CreateOpts, 'effort' | 'mode' | 'account'>> {
  const family = modeFamily(c.agent, c.acpAgent);
  const own = modeFamily(opts.agent, opts.acpAgent);
  let effort: string | undefined;
  if (opts.effort) {
    const { models } = await d.sessions.catalog(c.agent, c.acpAgent).catch(() => ({ models: [] }));
    const m = models.find((x) => (c.model ? x.value === c.model : x.isDefault));
    effort = m && nearestEffort(m, opts.effort);
  }
  return { effort, mode: opts.mode ? childMode({ family: own, mode: opts.mode }, family) : undefined, account: family === own ? opts.account : undefined };
}

/**
 * Starts a match: the start page's session (`main`, which `first` starts) and the other models, all at once, so none waits
 * for another's program to start. The others get its prompt, folder and settings (picksFor), and each session's settings
 * name the match. Models that fail to start are left out; when the start page's own does, there is no match: the others
 * are taken back, and its error is the start's, with the message back in the box.
 * `debate`: the rounds the start page's Debate choice asks for; the match then debates and merges by itself.
 */
export async function startMatch(d: D, main: Contender, first: () => Promise<string>, opts: CreateOpts, others: Contender[], debate?: number | null): Promise<ArenaMatch> {
  tables(d.db);
  const id = `ar${crypto.randomBytes(5).toString('hex')}`;
  const { arena: _a, ...extra } = opts.extra ?? {};
  const starting = first();
  const beside = Promise.all(
    others.map(async (c): Promise<ArenaEntry | null> => {
      try {
        // The person picked these models for the match, so each is a session they started as their own is (Antigravity CLI takes part).
        const key = await d.sessions.create({ ...opts, agent: c.agent, acpAgent: c.acpAgent, model: c.model, ...(await picksFor(d, opts, c)), remember: false, extra: { ...extra, arena: id } });
        return { ...c, key };
      } catch (e) {
        d.broadcast({ t: 'toast', level: 'error', text: `Arena: ${(e as Error).message}` });
        return null;
      }
    }),
  );
  let key: string;
  try {
    key = await starting;
  } catch (e) {
    void beside.then((list) => Promise.all(list.map((x) => x && takeBack(d, x.key))));
    throw e;
  }
  const entries = [{ ...main, key }, ...(await beside).filter((x): x is ArenaEntry => !!x)];
  setSessionExtra(d.db, key, { arena: id });
  d.sessions.queueSummary(key);
  d.db.prepare('insert into arena_matches (id, prompt, created_at, entries) values (?, ?, ?, ?)').run(id, (opts.prompt ?? '').slice(0, 2000), Date.now(), JSON.stringify(entries));
  d.broadcast({ t: 'feature', id: 'arena', data: { changed: id } });
  // The Debate choice: once every model has answered, the rounds and then the merge, with no press.
  if (debate && entries.length >= 2) {
    const rounds = Math.min(debate, DEBATE_ROUNDS_MAX);
    change(d, id, (m) => (m.debate = freshDebate(rounds, true)));
    begin(d, id, 'debate', async (signal) => runDebate(d, id, rounds, signal, true));
  }
  return getMatch(d.db, id)!;
}

/** A model's session of a match that did not come about: it stops and goes, with the worktree just made for it. */
async function takeBack(d: D, key: string) {
  try {
    if (d.sessions.worktreeOf(key)) await d.sessions.dropWorktree(key, { force: true, deleteBranch: true });
    await d.sessions.remove(key);
  } catch (e) {
    console.warn(`[arena] ${key} was not taken back: ${(e as Error).message}`);
  }
}

/** The user keeps one answer: it wins the match, and the other sessions are archived (still there to look at). */
export function pickWinner(d: D, id: string, key: string): ArenaMatch {
  const m = getMatch(d.db, id);
  if (!m) throw new HttpError(404, 'No such match');
  if (!m.entries.some((e) => e.key === key)) throw new HttpError(400, 'That session is not in this match');
  if (runs.has(id)) throw new HttpError(409, m.merge?.status === 'running' ? 'The merge is still being written: wait for it, or stop it, before you keep an answer' : 'The debate is still going: wait for it, or stop it, before you keep an answer');
  d.db.prepare('update arena_matches set winner = ?, decided_at = ? where id = ?').run(key, Date.now(), id);
  for (const e of m.entries) d.sessions.setFlags(e.key, { archived: e.key !== key });
  d.broadcast({ t: 'feature', id: 'arena', data: { changed: id } });
  return getMatch(d.db, id)!;
}

/**
 * Each model's rating over the decided matches, in the order they were decided: the kept one beat each of the others.
 * Merged answers share one row, "Merged", whichever model wrote them: it shows whether merging pays.
 */
export function standings(list: ArenaMatch[]): ArenaStanding[] {
  const K = 24;
  const by = new Map<string, ArenaStanding>();
  const of = (e: ArenaEntry) => {
    const id = entryId(e);
    let s = by.get(id);
    if (!s) by.set(id, (s = e.merged ? { id, agent: e.agent, merged: true, rating: 1000, wins: 0, played: 0 } : { id, agent: e.agent, ...(e.acpAgent ? { acpAgent: e.acpAgent } : {}), ...(e.model ? { model: e.model } : {}), rating: 1000, wins: 0, played: 0 }));
    return s;
  };
  for (const m of list.filter((x) => x.winner).sort((a, b) => (a.decidedAt ?? 0) - (b.decidedAt ?? 0))) {
    const w = m.entries.find((e) => e.key === m.winner);
    if (!w) continue;
    const ws = of(w);
    ws.wins++;
    for (const e of m.entries) {
      const s = of(e);
      s.played++;
      if (e === w || entryId(e) === ws.id) continue;
      const expect = 1 / (1 + 10 ** ((s.rating - ws.rating) / 400));
      ws.rating += K * (1 - expect);
      s.rating -= K * (1 - expect);
    }
  }
  return [...by.values()].map((s) => ({ ...s, rating: Math.round(s.rating) })).sort((a, b) => b.rating - a.rating || b.wins - a.wins);
}

export function arenaState(db: DB): ArenaState {
  tables(db);
  const all = (db.prepare('select * from arena_matches order by created_at desc').all() as Row[]).map(toMatch);
  // The list is the board's: a debate's rounds are read with the match itself (GET /api/arena/:id).
  return { matches: all.slice(0, 100).map(({ debate: _d, ...m }) => m), board: standings(all) };
}

// ---- how the engine talks to sessions ------------------------------------------------------------------------

/** What a debate and a merge need of the sessions and the helper, so tests can stand in for them. */
export interface ArenaIO {
  /** A session's latest finished reply, and whether it is at work. */
  look(key: string): Promise<{ reply: string; working: boolean }>;
  /** Sends `text` (it begins with `marker`) and returns the reply of the turn it began; rejects when that turn fails or `signal` is aborted. */
  ask(key: string, text: string, marker: string, signal: AbortSignal): Promise<string>;
  /** The reply of a session's first turn, once it is over (the match's models answering). */
  firstReply(key: string, signal: AbortSignal): Promise<string>;
  /** The reply of the turn that began with `marker`, once it is over (a merge being written). */
  settle(key: string, marker: string, signal: AbortSignal): Promise<string>;
  /** The changes a session made in its worktree, or null when it has none. */
  diff(key: string): Promise<string | null>;
  /** The helper's JSON listing what the answers agree and dispute (what it answered, unchecked). */
  points(request: string, answers: { letter: string; text: string }[]): Promise<unknown>;
  /** Starts the merge session beside `by`'s, in its folder, and returns its key. */
  startMerge(matchId: string, by: ArenaEntry, title: string, message: string): Promise<string>;
  /** Stops a session's turn (a debate stopped). */
  interrupt(key: string): Promise<void>;
}

/** How long one model has for a round or the merge, and how often a wait looks again when no turn ended to wake it. */
let turnLimitMs = 40 * 60_000;
let pollMs = 5000;
export const setArenaTimes = (t: { turnLimitMs?: number; pollMs?: number } | null) => {
  turnLimitMs = t?.turnLimitMs ?? 40 * 60_000;
  pollMs = t?.pollMs ?? 5000;
};

const waiters = new Set<() => void>();
const wake = () => [...waiters].forEach((w) => w());

class Stopped extends Error {
  constructor() {
    super('Stopped');
  }
}

/** Waits until `ready` gives a value (it looks again when a turn ends or every few seconds), or throws what `ready` throws. */
async function until<T>(ready: () => Promise<T | undefined>, signal: AbortSignal, what: string): Promise<T> {
  const end = Date.now() + turnLimitMs;
  for (;;) {
    if (signal.aborted) throw new Stopped();
    const v = await ready();
    if (v !== undefined) return v;
    if (Date.now() > end) throw new Error(`No ${what} in ${Math.round(turnLimitMs / 60_000)} minutes`);
    await new Promise<void>((res) => {
      const done = () => {
        clearTimeout(t);
        waiters.delete(done);
        signal.removeEventListener('abort', done);
        res();
      };
      const t = setTimeout(done, pollMs);
      waiters.add(done);
      signal.addEventListener('abort', done, { once: true });
    });
  }
}

function realIO(d: D): ArenaIO {
  const itemsOf = async (key: string) => (await d.sessions.timeline(key)).parser.items;
  /** A finished turn's reply, or what stopped it. `marker`: the turn must have begun with it. */
  const turnDone = async (key: string, marker?: string): Promise<string | undefined> => {
    const items = await itemsOf(key);
    const t = marker ? turnsOf(items).filter((x) => x.prompt?.text.includes(marker)).at(-1) : lastTurn(items);
    if (!t?.prompt || !t.status || d.sessions.atWork(key)) return undefined;
    if (t.status === 'failed' || (t.error && !t.reply)) throw new Error(t.error ? t.error.slice(0, 300) : 'It stopped with an error');
    if (t.status === 'interrupted' && !t.reply) throw new Error('Its turn was stopped');
    if (!t.reply) throw new Error('It gave no answer');
    return t.reply;
  };
  const io: ArenaIO = {
    async look(key) {
      const t = lastTurn(await itemsOf(key));
      return { reply: t?.reply ?? '', working: d.sessions.atWork(key) };
    },
    async ask(key, text, marker, signal) {
      await d.sessions.deliverOrQueue(key, text, { person: true });
      return io.settle(key, marker, signal);
    },
    firstReply: (key, signal) => until(() => turnDone(key), signal, 'answer'),
    settle: (key, marker, signal) => until(() => turnDone(key, marker), signal, 'answer'),
    async diff(key) {
      const w = d.sessions.worktreeOf(key);
      if (!w || !fs.existsSync(w.path)) return null;
      return worktreeDiff(w.path, w.base);
    },
    points: (request, answers) => helperJson<unknown>(d.db, { system: POINTS_SYSTEM, prompt: pointsPrompt(request, answers), maxTokens: 1500, timeoutMs: 120_000, task: 'listing what the arena models agree on' }, 'the points'),
    async startMerge(matchId, by, title, message) {
      const s = d.sessions.summary(by.key);
      if (!s?.cwd) throw new Error('The model’s session is gone');
      // It carries on as that model's session is set now: its effort, permissions and account.
      const set = { effort: s.prefs?.effort, mode: s.live?.mode ?? s.prefs?.mode, account: d.sessions.pickedAccount(by.key) };
      const key = await d.sessions.create({ agent: by.agent, acpAgent: by.acpAgent, model: by.model, ...set, cwd: s.cwd, prompt: message, title, remember: false, person: true, extra: { ...sessionExtra(d.db, by.key), arena: matchId } });
      // In a worktree match it writes in the folder of the model it takes over from, where that model's changes already are.
      const w = d.sessions.worktreeOf(by.key);
      if (w) d.db.prepare('update app_sessions set worktree = ? where key = ?').run(JSON.stringify(w), key);
      d.sessions.queueSummary(key);
      return key;
    },
    async interrupt(key) {
      await d.sessions.interrupt(key);
    },
  };
  return io;
}

let ioOverride: ((d: D) => ArenaIO) | null = null;
/** Tests: sessions and the helper stood in for (null puts the real ones back). */
export const setArenaIO = (f: ((d: D) => ArenaIO) | null) => (ioOverride = f);
const ioOf = (d: D) => (ioOverride ?? realIO)(d);

/** Everything a worktree holds that its branch does not, uncommitted and untracked files included, as one diff (a scratch index: nothing in the repository changes). */
export async function worktreeDiff(dir: string, base: string): Promise<string> {
  const index = path.join(os.tmpdir(), `wa-arena-${crypto.randomBytes(6).toString('hex')}`);
  const env = { GIT_INDEX_FILE: index };
  try {
    const from = (await git(dir, ['merge-base', base, 'HEAD'])).out.trim() || 'HEAD';
    if (!(await git(dir, ['read-tree', 'HEAD'], 30_000, env)).ok) return '';
    await git(dir, ['add', '-A', '.'], 60_000, env);
    return (await git(dir, ['diff', '--cached', '--no-color', '--no-ext-diff', from], 60_000, env)).out;
  } finally {
    fs.rmSync(index, { force: true });
  }
}

// ---- the runs ---------------------------------------------------------------------------------------------------

/** A debate or a merge at work, by match: what stops it. */
const runs = new Map<string, { stop: AbortController; keys: Set<string>; done?: Promise<void> }>();

/** Resolves when no debate or merge is running in the match (tests wait on it). */
export const idle = async (id: string) => {
  while (runs.has(id)) await runs.get(id)!.done;
};

/** Changes a match in the list and tells the pages. */
function change(d: D, id: string, f: (m: ArenaMatch) => void): ArenaMatch {
  const m = getMatch(d.db, id);
  if (!m) throw new HttpError(404, 'No such match');
  f(m);
  save(d.db, m);
  d.broadcast({ t: 'feature', id: 'arena', data: { changed: id } });
  return m;
}

/** Runs `job` in the background as the match's one debate or merge. */
function begin(d: D, id: string, what: 'debate' | 'merge', job: (signal: AbortSignal) => Promise<void>) {
  const run: { stop: AbortController; keys: Set<string>; done?: Promise<void> } = { stop: new AbortController(), keys: new Set<string>() };
  runs.set(id, run);
  run.done = job(run.stop.signal)
    .catch((e) => {
      if (!(e instanceof Stopped)) console.error(`[arena] ${what} of ${id}: ${(e as Error).message}`);
      change(d, id, (m) => {
        const why = (e as Error).message;
        if (what === 'debate' && m.debate && m.debate.status === 'running') Object.assign(m.debate, e instanceof Stopped ? { status: 'stopped' } : { status: 'failed', error: why }, { working: undefined, endedAt: Date.now() });
        if (what === 'merge' && m.merge && m.merge.status === 'running') Object.assign(m.merge, e instanceof Stopped ? { status: 'failed', error: 'Stopped' } : { status: 'failed', error: why }, { endedAt: Date.now() });
      });
    })
    .finally(() => {
      if (runs.get(id) === run) runs.delete(id);
    });
}

const refuseIfNot = (m: ArenaMatch | null, d: D): ArenaMatch => {
  if (!m) throw new HttpError(404, 'No such match');
  if (m.winner) throw new HttpError(409, 'An answer was already kept in this match');
  if (runs.has(m.id)) throw new HttpError(409, m.merge?.status === 'running' ? 'The merge is still being written' : 'A debate is going on in this match');
  if (m.entries.some((e) => sessionExtra(d.db, e.key).confidential === true)) throw new HttpError(400, 'A confidential session’s answers are not sent to other models');
  return m;
};

/** What each model of the match has answered, for starting a debate or a merge on it; throws what is missing. */
async function answered(d: D, io: ArenaIO, list: ArenaEntry[]): Promise<{ key: string; text: string }[]> {
  const out: { key: string; text: string }[] = [];
  for (const e of list) {
    const s = await io.look(e.key);
    if (s.working) throw new HttpError(409, 'Wait until every model has finished answering');
    if (!s.reply.trim()) throw new HttpError(409, 'Every model needs an answer first: one has none yet');
    out.push({ key: e.key, text: s.reply });
  }
  return out;
}

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();

/** A debate just begun, before the models' answers are read: the pages show it running at once. */
const freshDebate = (rounds: number, auto = false): ArenaDebate => ({ rounds, status: 'running', ...(auto ? { auto } : {}), startedAt: Date.now(), start: [], history: [], out: [] });

/**
 * A debate on a match: the models answered; now, round after round, each reads the others' answers (under letters), says
 * where it disagrees and why, and answers again, in its own session. After each round the helper lists what is agreed and
 * what is still disputed. It ends at the rounds asked for, early when nothing is disputed or no answer changed, and a
 * model that fails drops out while the others go on. `auto`: the start page's Debate choice, which waits for the first
 * answers and merges at the end.
 */
export async function runDebate(d: D, id: string, rounds: number, signal: AbortSignal, auto = false) {
  const io = ioOf(d);
  const run = runs.get(id);
  const m0 = getMatch(d.db, id)!;
  const list = authors(m0);
  const letter = new Map(list.map((e, i) => [e.key, letterOf(i)]));
  const drop = new Map<string, string>();
  let latest: Map<string, string>;
  if (auto) {
    // Each model's first answer; one that cannot give one is out from the start.
    const first = await Promise.all(list.map((e) => io.firstReply(e.key, signal).then((text) => ({ e, text }), (err: Error) => ({ e, err }))));
    if (signal.aborted) throw new Stopped();
    latest = new Map();
    for (const f of first) if ('err' in f) drop.set(f.e.key, f.err.message);
    else latest.set(f.e.key, f.text);
  } else latest = new Map((await answered(d, io, list)).map((a) => [a.key, a.text]));
  const live = () => list.filter((e) => !drop.has(e.key));
  const review = (await Promise.all(live().map((e) => io.diff(e.key)))).every((x) => x !== null);
  const debate: ArenaDebate = { ...freshDebate(rounds, auto), ...(review ? { review } : {}), start: [...latest].map(([key, text]) => ({ key, text })), out: [...drop].map(([key, why]) => ({ key, why })) };
  change(d, id, (m) => (m.debate = debate));
  const stopped = () => {
    if (signal.aborted) throw new Stopped();
  };
  for (let n = 1; n <= rounds; n++) {
    if (live().length < 2) break;
    change(d, id, (m) => (m.debate!.working = n));
    const now = live();
    const diffs = review ? new Map(await Promise.all(now.map(async (e) => [e.key, (await io.diff(e.key)) ?? ''] as const))) : new Map<string, string>();
    const marker = roundMarker(n, rounds);
    const replies: DebateReply[] = await Promise.all(
      now.map(async (e): Promise<DebateReply> => {
        const others: Shown[] = now.filter((o) => o.key !== e.key).map((o) => ({ letter: letter.get(o.key)!, text: latest.get(o.key) ?? '', ...(review ? { diff: diffs.get(o.key) ?? '' } : {}) }));
        const ids = others.map((o) => ({ letter: o.letter, key: now.find((x) => letter.get(x.key) === o.letter)!.key }));
        run?.keys.add(e.key);
        try {
          const raw = await io.ask(e.key, roundMessage({ n, rounds, request: m0.prompt, others, review }), marker, signal);
          return { key: e.key, ...readReply(raw, ids) };
        } catch (err) {
          if (signal.aborted) throw new Stopped();
          return { key: e.key, text: latest.get(e.key) ?? '', failed: (err as Error).message };
        } finally {
          run?.keys.delete(e.key);
        }
      }),
    );
    stopped();
    for (const r of replies) if (r.failed) drop.set(r.key, r.failed);
    const before = new Map(latest);
    for (const r of replies) if (!r.failed) latest.set(r.key, r.text);
    // What is agreed and disputed, by the helper, from the answers as they stand now.
    const standing = replies.filter((r) => !r.failed);
    const ids = standing.map((r) => ({ letter: letter.get(r.key)!, key: r.key }));
    const round: DebateRound = { n, replies, agreed: [], disputed: [] };
    if (standing.length >= 2) {
      try {
        Object.assign(round, readPoints(await io.points(m0.prompt, standing.map((r) => ({ letter: letter.get(r.key)!, text: r.text }))), ids));
      } catch (err) {
        round.pointsError = (err as Error).message;
      }
    }
    change(d, id, (m) => {
      m.debate!.history.push(round);
      m.debate!.out = [...drop].map(([key, why]) => ({ key, why }));
    });
    stopped();
    if (live().length < 2) break;
    if (n < rounds) {
      if (!round.pointsError && !round.disputed.length) {
        change(d, id, (m) => (m.debate!.early = 'agreed'));
        break;
      }
      if (standing.every((r) => same(r.text, before.get(r.key) ?? ''))) {
        change(d, id, (m) => (m.debate!.early = 'settled'));
        break;
      }
    }
  }
  const ok = live().length >= 2;
  change(d, id, (m) => {
    Object.assign(m.debate!, { status: ok ? 'done' : 'failed', working: undefined, endedAt: Date.now(), ...(ok ? {} : { error: 'Fewer than two models were left to debate' }) });
  });
  if (auto && ok) await runMerge(d, id, undefined, signal);
}

/** Each model's answer as a debate left it: its last round's, or the one it began with. */
export function debateAnswers(deb: ArenaDebate): Map<string, string> {
  const out = new Map(deb.start.map((s) => [s.key, s.text]));
  for (const r of deb.history) for (const x of r.replies) if (!x.failed) out.set(x.key, x.text);
  return out;
}

/**
 * The merge: one model (`byKey`, else the one rated highest) writes a single answer from the best of each, marking where each
 * part came from and listing what is still disputed, in a session of its own beside the match's others. In a worktree match
 * that session works in the folder of the model it takes over from, applying the best ideas of the others' changes.
 */
export async function runMerge(d: D, id: string, byKey: string | undefined, signal: AbortSignal) {
  const io = ioOf(d);
  const m0 = getMatch(d.db, id)!;
  const list = authors(m0).filter((e) => !m0.debate?.out.some((o) => o.key === e.key));
  const by = byKey ? list.find((e) => e.key === byKey) : defaultMerger(list, arenaState(d.db).board);
  if (!by) throw new Error('That model is not in this match');
  const deb = m0.debate?.status === 'done' ? m0.debate : undefined;
  const lastRound = deb?.history.at(-1);
  // After a debate the answers are where it left them: the latest a model gave (one that failed a round keeps its earlier one); else what each session replied.
  const now = new Map((await answered(d, io, list)).map((a) => [a.key, a.text]));
  if (deb) for (const [key, text] of debateAnswers(deb)) if (now.has(key)) now.set(key, text);
  const letter = new Map(authors(m0).map((e, i) => [e.key, letterOf(i)]));
  const review = (await Promise.all(list.map((e) => io.diff(e.key)))).every((x) => x !== null);
  const answers: Shown[] = [];
  for (const e of list) answers.push({ letter: letter.get(e.key)!, text: now.get(e.key) ?? '', ...(review ? { diff: (await io.diff(e.key)) ?? '' } : {}) });
  const message = mergeMessage({ request: m0.prompt, answers, agreed: lastRound?.agreed ?? [], disputed: lastRound?.disputed ?? [], ...(review ? { folder: letter.get(by.key)! } : {}) });
  // A merge written before (it failed, or the person asks another model) is put away; its session stays, archived.
  const old = m0.entries.find((e) => e.merged);
  change(d, id, (m) => {
    m.entries = m.entries.filter((e) => !e.merged);
    m.merge = { by: { agent: by.agent, ...(by.acpAgent ? { acpAgent: by.acpAgent } : {}), ...(by.model ? { model: by.model } : {}) }, byKey: by.key, status: 'running', startedAt: Date.now() };
  });
  if (old) d.sessions.setFlags(old.key, { archived: true });
  let key: string;
  try {
    key = await io.startMerge(id, by, `Merged · ${m0.prompt.replace(/\s+/g, ' ').slice(0, 60)}`, message);
  } catch (e) {
    throw new Error(`The merge could not start: ${(e as Error).message}`);
  }
  runs.get(id)?.keys.add(key);
  change(d, id, (m) => {
    m.entries.push({ key, agent: by.agent, ...(by.acpAgent ? { acpAgent: by.acpAgent } : {}), ...(by.model ? { model: by.model } : {}), merged: true });
    m.merge!.key = key;
  });
  await waitMerge(d, id, key, signal);
}

/** The merge's session writes its answer: then the match says what it lists as still disputed. */
async function waitMerge(d: D, id: string, key: string, signal: AbortSignal) {
  const io = ioOf(d);
  const reply = await io.settle(key, MERGE_MARKER, signal);
  change(d, id, (m) => {
    Object.assign(m.merge!, { status: 'done', endedAt: Date.now(), disputed: splitMerged(reply).disputed });
  });
}

/** Starts a debate on a match whose models have all answered (the compare page's Debate). */
export async function startDebate(d: D, id: string, rounds: number): Promise<ArenaMatch> {
  const m = refuseIfNot(getMatch(d.db, id), d);
  if (authors(m).length < 2) throw new HttpError(409, 'A debate needs at least two models');
  if (m.merge) throw new HttpError(409, 'This match already has a merged answer: debate first, then merge');
  if (m.debate?.status === 'done') throw new HttpError(409, 'This match was already debated');
  const n = Math.round(rounds);
  if (!(n >= 1 && n <= DEBATE_ROUNDS_MAX)) throw new HttpError(400, `Rounds: 1 to ${DEBATE_ROUNDS_MAX}`);
  await answered(d, ioOf(d), authors(m));
  change(d, id, (x) => (x.debate = freshDebate(n)));
  begin(d, id, 'debate', (signal) => runDebate(d, id, n, signal));
  return getMatch(d.db, id)!;
}

/** Starts the merge (the compare page's Merge): `byKey` is the match's session of the model that writes it, else the one rated highest. */
export async function startMerge(d: D, id: string, byKey?: string): Promise<ArenaMatch> {
  const m = refuseIfNot(getMatch(d.db, id), d);
  if (authors(m).length < 2) throw new HttpError(409, 'A merge needs at least two models');
  if (m.debate?.status === 'running') throw new HttpError(409, 'A debate is going on in this match');
  if (byKey && !authors(m).some((e) => e.key === byKey && !m.debate?.out.some((o) => o.key === e.key))) throw new HttpError(400, 'That session is not one of the match’s models');
  const list = authors(m).filter((e) => !m.debate?.out.some((o) => o.key === e.key));
  await answered(d, ioOf(d), list);
  const by = (byKey ? list.find((e) => e.key === byKey) : defaultMerger(list, arenaState(d.db).board)) ?? list[0];
  change(d, id, (x) => (x.merge = { by: { agent: by.agent, ...(by.acpAgent ? { acpAgent: by.acpAgent } : {}), ...(by.model ? { model: by.model } : {}) }, byKey: by.key, status: 'running', startedAt: Date.now() }));
  begin(d, id, 'merge', (signal) => runMerge(d, id, by.key, signal));
  return getMatch(d.db, id)!;
}

/** Stops the debate or the merge: its models' turns end, and what was done stays. */
export async function stopRun(d: D, id: string): Promise<ArenaMatch> {
  const r = runs.get(id);
  if (!r) throw new HttpError(409, 'Nothing is running in this match');
  r.stop.abort();
  const io = ioOf(d);
  await Promise.all([...r.keys].map((k) => io.interrupt(k).catch(() => {})));
  return getMatch(d.db, id)!;
}

/** After a restart: a debate that was going is marked stopped, a merge whose session exists carries on waiting for it. */
export function resume(d: D) {
  tables(d.db);
  for (const m of matches(d.db, 1000)) {
    if (m.debate?.status === 'running')
      change(d, m.id, (x) => Object.assign(x.debate!, { status: 'stopped', working: undefined, endedAt: Date.now(), error: 'Hydor restarted while it was going' }));
    if (m.merge?.status === 'running') {
      const key = m.merge.key;
      if (key && !m.winner) begin(d, m.id, 'merge', (signal) => waitMerge(d, m.id, key, signal));
      else change(d, m.id, (x) => Object.assign(x.merge!, { status: 'failed', endedAt: Date.now(), error: 'Hydor restarted while it was going' }));
    }
  }
}

export { defaultMerger };

export const arena: Feature = {
  id: 'arena',
  start: (d) => resume(d),
  turnEnd: () => wake(),
  routes(d) {
    d.app.get('/api/arena', async () => arenaState(d.db));
    d.app.get('/api/arena/:id', async (req) => {
      const m = getMatch(d.db, (req.params as { id: string }).id);
      if (!m) throw new HttpError(404, 'No such match');
      return m;
    });
    d.app.post('/api/arena/:id/winner', async (req) => pickWinner(d, (req.params as { id: string }).id, String((req.body as { key?: string } | undefined)?.key ?? '')));
    d.app.post('/api/arena/:id/debate', async (req) => {
      const rounds = (req.body as { rounds?: unknown } | undefined)?.rounds;
      return startDebate(d, (req.params as { id: string }).id, rounds === undefined ? DEBATE_ROUNDS_DEFAULT : Number(rounds));
    });
    d.app.post('/api/arena/:id/merge', async (req) => {
      const key = (req.body as { key?: unknown } | undefined)?.key;
      return startMerge(d, (req.params as { id: string }).id, typeof key === 'string' && key ? key : undefined);
    });
    d.app.post('/api/arena/:id/stop', async (req) => stopRun(d, (req.params as { id: string }).id));
  },
};
