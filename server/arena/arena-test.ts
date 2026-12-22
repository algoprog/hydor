// Script tests for the model arena: what a start page asks for, a match started beside the first session (the
// same prompt and folder, each model in a session of its own), keeping one answer (the others archived), and
// the ratings over decided matches. Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/arena/arena-test.ts
//   DATA_DIR=/tmp/hydor-test-arena node dist/dev/arena-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { arenaOf, authors, debateOf, markChanges, nameSources, splitMerged, type ArenaEntry, type ArenaMatch } from '../../shared/arena.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { sessionExtra } from '../sessionExtra.ts';
import type { CreateOpts } from '../sessions.ts';
import type { TimelineItem } from '../../shared/types.ts';
import { arena, arenaState, debateAnswers, defaultMerger, getMatch, idle, pickWinner, resume, setArenaIO, setArenaTimes, standings, startDebate, startMatch, startMerge, stopRun, type ArenaIO } from './index.ts';
import { commentsOf, mergeMessage, pointsPrompt, readPoints, readReply, roundMessage } from './debate.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-arena-test-'));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const made: CreateOpts[] = [];
const flags = new Map<string, boolean>();
let n = 0;
const sessions = {
  async create(o: CreateOpts) {
    if (o.agent === 'acp' && o.acpAgent === 'broken') throw new Error('Broken is not installed here');
    made.push(o);
    const key = `${o.agent}:s${++n}`;
    db.prepare('insert or ignore into app_sessions (key, agent, created_at, updated_at, extra) values (?, ?, ?, ?, ?)').run(key, o.agent, Date.now(), Date.now(), JSON.stringify(o.extra ?? {}));
    return key;
  },
  setFlags: (key: string, f: { archived?: boolean }) => void flags.set(key, !!f.archived),
  queueSummary: () => {},
  /** What each program offers: Codex's model up to xhigh, Claude Code's with one that takes no effort, Custom's with a level of its own. */
  async catalog(agent: string, acpAgent?: string) {
    if (acpAgent === 'mute') throw new Error('It did not start');
    const models: Record<string, { value: string; efforts: string[]; isDefault?: boolean }[]> = {
      claude: [{ value: 'opus', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] }, { value: 'haiku', efforts: [] }],
      codex: [{ value: 'gpt-x', efforts: ['low', 'medium', 'high', 'xhigh'] }],
      console: [{ value: 'local/q', efforts: ['medium', 'high'] }],
      grok: [{ value: 'grok-old', efforts: ['low'] }, { value: 'grok-new', efforts: ['low', 'high'], isDefault: true }],
    };
    return { models: models[acpAgent ?? agent] ?? [], modes: [], defaultMode: '' };
  },
};
const toasts: string[] = [];
const d = { db, sessions, broadcast: (e: { t: string; text?: string }) => void (e.t === 'toast' && toasts.push(e.text ?? '')) } as unknown as Deps;

test('what the start page asks for: up to two more models, each an agent and maybe a model', () => {
  assert.equal(arenaOf({}), null);
  assert.equal(arenaOf({ arena: 'ar123' }), null);
  assert.deepEqual(arenaOf({ arena: { with: [{ agent: 'codex', model: 'gpt-x' }, { agent: 'acp', acpAgent: 'console', model: 'openrouter/q' }, { agent: 'claude' }] } }), [
    { agent: 'codex', model: 'gpt-x' },
    { agent: 'acp', acpAgent: 'console', model: 'openrouter/q' },
  ]);
  assert.equal(arenaOf({ arena: { with: [{ agent: 'nobody' }] } }), null);
});

let match: ArenaMatch;
test('a match: the same prompt, folder and settings to each model; one that cannot start is left out, with a word why', async () => {
  db.prepare('insert into app_sessions (key, agent, created_at, updated_at) values (?, ?, ?, ?)').run('claude:main', 'claude', Date.now(), Date.now());
  const opts: CreateOpts = { agent: 'claude', cwd: tmp, prompt: 'Which is faster, A or B?', model: 'opus', effort: 'max', worktree: true, extra: { memory: false, arena: { with: [] } } };
  match = await startMatch(d, { agent: 'claude', model: 'opus' }, async () => 'claude:main', opts, [{ agent: 'codex', model: 'gpt-x' }, { agent: 'acp', acpAgent: 'broken' }]);
  assert.equal(match.entries.length, 2);
  assert.deepEqual(match.entries.map((e) => e.agent), ['claude', 'codex']);
  assert.equal(made.length, 1);
  assert.equal(made[0].prompt, 'Which is faster, A or B?');
  assert.equal(made[0].cwd, tmp);
  assert.equal(made[0].worktree, true);
  assert.equal(made[0].model, 'gpt-x');
  // The effort picked goes to the others too: Codex's model has no max, so it gets the highest it has.
  assert.equal(made[0].effort, 'xhigh');
  // No permissions were named: each program's own usual ones.
  assert.equal(made[0].mode, undefined);
  assert.deepEqual(made[0].extra, { memory: false, arena: match.id });
  // The app's own start of a match (no person there) is no person's session for the other models either.
  assert.equal(made[0].person, undefined);
  assert.equal(sessionExtra(db, 'claude:main').arena, match.id);
  assert.match(toasts[0], /Arena: Broken is not installed/);
  assert.equal(getMatch(db, match.id)?.prompt, 'Which is faster, A or B?');
});

test('keeping one answer: it wins, and the others are archived', () => {
  const m = pickWinner(d, match.id, match.entries[1].key);
  assert.equal(m.winner, match.entries[1].key);
  assert.equal(flags.get(match.entries[0].key), true);
  assert.equal(flags.get(match.entries[1].key), false);
  assert.throws(() => pickWinner(d, match.id, 'claude:stranger'), /not in this match/);
  const st = arenaState(db);
  assert.equal(st.matches.length, 1);
  assert.equal(st.board[0].agent, 'codex');
  assert.equal(st.board[0].wins, 1);
  assert.ok(st.board[0].rating > 1000 && st.board[1].rating < 1000);
});

test('the settings picked on the start page go to every model: effort as each takes it, permissions in each program’s names and never freer, the account on the same program', async () => {
  const start = async (opts: Partial<CreateOpts>, others: { agent: 'claude' | 'codex' | 'acp'; acpAgent?: string; model?: string }[]) => {
    const from = made.length;
    const main = `claude:set-${from}`;
    db.prepare('insert into app_sessions (key, agent, created_at, updated_at) values (?, ?, ?, ?)').run(main, 'claude', Date.now(), Date.now());
    const o: CreateOpts = { agent: 'claude', cwd: tmp, prompt: 'Go', model: 'opus', ...opts };
    await startMatch(d, { agent: o.agent, model: o.model }, async () => main, o, others);
    return made.slice(from).map(({ agent, effort, mode, account, remember }) => ({ agent, effort, mode, account, remember }));
  };
  const codex = { agent: 'codex' as const, model: 'gpt-x' };
  const custom = { agent: 'acp' as const, acpAgent: 'console', model: 'local/q' };
  // Bypass permissions, high effort and an account of Claude Code's: Codex and Custom get Full access, and no account that is not theirs.
  assert.deepEqual(await start({ effort: 'high', mode: 'bypassPermissions', account: 'work' }, [codex, custom]), [
    { agent: 'codex', effort: 'high', mode: 'full', account: undefined, remember: false },
    { agent: 'acp', effort: 'high', mode: 'full', account: undefined, remember: false },
  ]);
  // Another model of the same program: the same permissions and account; one with no choice of effort gets none.
  assert.deepEqual(await start({ effort: 'high', mode: 'acceptEdits', account: 'work' }, [{ agent: 'claude', model: 'haiku' }, { agent: 'claude', model: 'opus' }]), [
    { agent: 'claude', effort: undefined, mode: 'acceptEdits', account: 'work', remember: false },
    { agent: 'claude', effort: 'high', mode: 'acceptEdits', account: 'work', remember: false },
  ]);
  // Never freer: Codex has no "accept edits", so it asks. An effort below a model's lowest is its lowest.
  assert.deepEqual(await start({ effort: 'low', mode: 'acceptEdits' }, [codex, custom]), [
    { agent: 'codex', effort: 'low', mode: 'read-only', account: undefined, remember: false },
    { agent: 'acp', effort: 'medium', mode: 'edits', account: undefined, remember: false },
  ]);
  // Plan stays Plan. An agent added with no model named goes by its default model's efforts.
  assert.deepEqual(await start({ effort: 'medium', mode: 'plan' }, [codex, { agent: 'acp', acpAgent: 'grok' }]), [
    { agent: 'codex', effort: 'medium', mode: 'plan', account: undefined, remember: false },
    { agent: 'acp', effort: 'low', mode: 'plan', account: undefined, remember: false },
  ]);
  // A program that cannot say its models still starts, on its own effort; a level only the first model names goes to no other.
  assert.deepEqual((await start({ effort: 'high' }, [{ agent: 'acp', acpAgent: 'mute' }])).map((x) => x.effort), [undefined]);
  assert.deepEqual((await start({ agent: 'acp', acpAgent: 'console', effort: 'turbo' }, [codex])).map((x) => x.effort), [undefined]);
});

test('every model of a match starts at once: none waits for another, the first one included', async () => {
  const all = 3;
  let begun = 0;
  let open = () => {};
  const together = new Promise<void>((res) => (open = res));
  // Each start is over only once all three have begun: one after another, this would never end.
  const begin = async () => {
    if (++begun === all) open();
    await Promise.race([together, new Promise((_, no) => setTimeout(() => no(new Error(`only ${begun} of ${all} had begun`)), 2000))]);
  };
  const d4 = { ...d, sessions: { ...sessions, create: async (o: CreateOpts) => (await begin(), sessions.create(o)) } } as unknown as Deps;
  db.prepare('insert into app_sessions (key, agent, created_at, updated_at) values (?, ?, ?, ?)').run('claude:par', 'claude', Date.now(), Date.now());
  const m = await startMatch(d4, { agent: 'claude', model: 'opus' }, async () => (await begin(), 'claude:par'), { agent: 'claude', cwd: tmp, prompt: 'Go', model: 'opus' }, [{ agent: 'codex', model: 'gpt-x' }, { agent: 'claude', model: 'haiku' }]);
  assert.deepEqual(m.entries.map((e) => e.model), ['opus', 'gpt-x', 'haiku']);
  assert.equal(m.entries[0].key, 'claude:par');
});

test('the start page’s own model does not start: its error at once, no match, and the models begun beside it are taken back with their worktrees', async () => {
  const gone: string[] = [];
  const dropped: string[] = [];
  let slow = () => {};
  const wait = new Promise<void>((res) => (slow = res));
  const d5 = {
    ...d,
    sessions: {
      ...sessions,
      create: async (o: CreateOpts) => (await wait, sessions.create(o)),
      worktreeOf: (k: string) => (k.startsWith('codex:') ? { path: tmp } : null),
      dropWorktree: async (k: string, o: object) => void dropped.push(`${k.split(':')[0]} ${JSON.stringify(o)}`),
      remove: async (k: string) => void gone.push(k.split(':')[0]),
    },
  } as unknown as Deps;
  const before = arenaState(db).matches.length;
  await assert.rejects(
    startMatch(d5, { agent: 'claude' }, async () => Promise.reject(new Error('Claude Code is signed out')), { agent: 'claude', cwd: tmp, prompt: 'Go', worktree: true }, [{ agent: 'codex', model: 'gpt-x' }, { agent: 'claude', model: 'haiku' }]),
    /signed out/,
  );
  // The error did not wait for them; once they have started, they go.
  assert.deepEqual(gone, []);
  slow();
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(gone.sort(), ['claude', 'codex']);
  assert.deepEqual(dropped, ['codex {"force":true,"deleteBranch":true}']);
  assert.equal(arenaState(db).matches.length, before);
});

test('ratings: a model that keeps winning rises; open matches do not count; a model is the same model across matches', () => {
  const e = (key: string, model: string) => ({ key, agent: 'claude' as const, model });
  const m = (i: number, entries: ReturnType<typeof e>[], winner?: string): ArenaMatch => ({ id: `m${i}`, prompt: '', createdAt: i, entries, ...(winner ? { winner, decidedAt: i } : {}) });
  const list = [
    m(1, [e('a1', 'opus'), e('b1', 'sonnet')], 'a1'),
    m(2, [e('a2', 'opus'), e('b2', 'sonnet'), e('c2', 'haiku')], 'a2'),
    m(3, [e('a3', 'opus'), e('c3', 'haiku')], 'c3'),
    m(4, [e('a4', 'opus'), e('b4', 'sonnet')]),
  ];
  const s = standings(list);
  assert.deepEqual(s.map((x) => x.model), ['opus', 'haiku', 'sonnet']);
  const opus = s.find((x) => x.model === 'opus')!;
  assert.equal(opus.wins, 2);
  assert.equal(opus.played, 3);
  assert.equal(s.find((x) => x.model === 'sonnet')!.played, 2);
});

// ---- debate and merge, with the sessions and the helper stood in for -----------------------------------------------

/** A match of `n` sessions in the database, each with the answer it gave. */
function seed(id: string, models: string[], opts: { worktree?: boolean; prompt?: string } = {}): { m: ArenaMatch; keys: string[] } {
  const keys = models.map((x, i) => `claude:${id}-${i}`);
  const entries: ArenaEntry[] = models.map((model, i) => ({ key: keys[i], agent: 'claude', model }));
  for (const k of keys) db.prepare('insert or replace into app_sessions (key, agent, created_at, updated_at, extra) values (?, ?, ?, ?, ?)').run(k, 'claude', Date.now(), Date.now(), JSON.stringify({ arena: id }));
  db.prepare('insert into arena_matches (id, prompt, created_at, entries) values (?, ?, ?, ?)').run(id, opts.prompt ?? 'Is A faster than B?', Date.now(), JSON.stringify(entries));
  return { m: getMatch(db, id)!, keys };
}

interface World {
  /** What each session's latest reply is. */
  said: Map<string, string>;
  working: Set<string>;
  asks: { key: string; text: string }[];
  /** A model's reply to a round message (an Error: it fails). */
  script: (key: string, text: string, n: number) => string | Error;
  points: (answers: { letter: string; text: string }[], n: number) => unknown;
  diffs: Map<string, string | null>;
  merges: { by: string; message: string; key: string }[];
  mergeReply: string;
  interrupted: string[];
  pointCalls: number;
}
const world = (): World => ({ said: new Map(), working: new Set(), asks: [], script: () => '## Where I disagree\nNothing\n\n## My answer\nSame.', points: () => ({ agreed: [], disputed: [] }), diffs: new Map(), merges: [], mergeReply: 'Merged text [from A]\n\n## Still disputed\nNothing', interrupted: [], pointCalls: 0 });
let w = world();
const stub = (): ArenaIO => ({
  look: async (key) => ({ reply: w.said.get(key) ?? '', working: w.working.has(key) }),
  ask: async (key, text) => {
    w.asks.push({ key, text });
    const n = w.asks.filter((a) => a.key === key).length;
    const r = w.script(key, text, n);
    if (r instanceof Error) throw r;
    w.said.set(key, r);
    return r;
  },
  firstReply: async (key) => {
    if (!w.said.get(key)) throw new Error('It gave no answer');
    return w.said.get(key)!;
  },
  settle: async () => w.mergeReply,
  diff: async (key) => (w.diffs.has(key) ? w.diffs.get(key)! : null),
  points: async (_r, answers) => {
    w.pointCalls++;
    const r = w.points(answers, w.pointCalls);
    if (r instanceof Error) throw r;
    return r;
  },
  startMerge: async (id, by, _t, message) => {
    const key = `claude:merge-${w.merges.length}-${id}`;
    db.prepare('insert or replace into app_sessions (key, agent, created_at, updated_at, extra) values (?, ?, ?, ?, ?)').run(key, 'claude', Date.now(), Date.now(), JSON.stringify({ arena: id }));
    w.merges.push({ by: by.key, message, key });
    return key;
  },
  interrupt: async (key) => void w.interrupted.push(key),
});
setArenaIO(() => stub());
setArenaTimes({ pollMs: 20, turnLimitMs: 2000 });
const full = d as unknown as import('../features/types.ts').Deps;
const events: string[] = [];
const dd = { ...d, broadcast: (e: { t: string; data?: { changed?: string } }) => void (e.t === 'feature' && events.push(e.data?.changed ?? '')) } as unknown as import('../features/types.ts').Deps;

test('reading a reply: where it disagrees, review comments by answer, and its answer; a reply out of form is taken whole', () => {
  const ids = [{ letter: 'A', key: 'k-a' }, { letter: 'C', key: 'k-c' }];
  const r = readReply('## Where I disagree\n- A: it ignores caching\n\n## Review comments\n- A: `src/x.ts:42` — off by one\n- C: lib/y.py - no tests\n- not a comment\n\n## My answer\nUse B.\n\nBecause caching.', ids);
  assert.equal(r.text, 'Use B.\n\nBecause caching.');
  assert.match(r.disagrees!, /ignores caching/);
  assert.deepEqual(r.comments, [{ on: 'k-a', file: 'src/x.ts', line: 42, text: 'off by one' }, { on: 'k-c', file: 'lib/y.py', text: 'no tests' }]);
  const none = readReply('## Where I disagree\nNothing\n\n## Review comments\nNothing.\n\n## My answer\nSame.', ids);
  assert.deepEqual(none, { text: 'Same.' });
  assert.deepEqual(readReply('Just an answer.', ids), { text: 'Just an answer.' });
  assert.deepEqual(commentsOf('- src/a.ts:3 — only one other model', [{ letter: 'B', key: 'k-b' }]), [{ on: 'k-b', file: 'src/a.ts', line: 3, text: 'only one other model' }]);
});

test('the round message: the others’ answers under letters, never whose; diffs for code; the merge message marks sources', () => {
  const t = roundMessage({ n: 1, rounds: 2, request: 'Q?', others: [{ letter: 'B', text: 'Answer of B' }, { letter: 'C', text: 'Answer of C' }], review: false });
  assert.match(t, /^\[Arena debate · round 1 of 2\]/);
  assert.match(t, /### Answer B\n\nAnswer of B/);
  assert.doesNotMatch(t, /Review comments|opus|gpt/i);
  const code = roundMessage({ n: 1, rounds: 1, request: 'Fix it', others: [{ letter: 'B', text: 'did x', diff: '+added' }], review: true });
  assert.match(code, /```diff\n\+added\n```/);
  assert.match(code, /## Review comments/);
  const big = roundMessage({ n: 1, rounds: 1, request: 'Fix it', others: [{ letter: 'B', text: 'x', diff: 'y'.repeat(30_000) }], review: true });
  assert.match(big, /more characters cut/);
  const merge = mergeMessage({ request: 'Q?', answers: [{ letter: 'A', text: 'a' }, { letter: 'B', text: 'b' }], agreed: ['X holds'], disputed: [{ text: 'Y?', views: [{ key: 'k', view: 'A says y' }] }] });
  assert.match(merge, /^\[Arena merge\]/);
  assert.match(merge, /\[from A\], \[from B, C\]/);
  assert.match(merge, /Still disputed:\n- Y\? \(A says y\)/);
  assert.match(merge, /## Still disputed/);
  assert.match(mergeMessage({ request: 'Q', answers: [{ letter: 'A', text: 'a', diff: '' }], agreed: [], disputed: [], folder: 'A' }), /holds the changes of answer A/);
  assert.match(pointsPrompt('Q', [{ letter: 'A', text: 'a' }]), /### Answer A/);
});

test('the helper’s points are checked: short strings, at most eight, views by session', () => {
  const ids = [{ letter: 'A', key: 'k-a' }, { letter: 'B', key: 'k-b' }];
  const p = readPoints({ agreed: ['one', 7, '  two  ', ...Array(10).fill('x')], disputed: [{ point: 'P', views: { A: 'for', B: 'against', Z: 'ghost' } }, { point: '' }, 'Plain'] }, ids);
  assert.equal(p.agreed.length, 8);
  assert.deepEqual(p.agreed.slice(0, 2), ['one', 'two']);
  assert.deepEqual(p.disputed, [{ text: 'P', views: [{ key: 'k-a', view: 'for' }, { key: 'k-b', view: 'against' }] }, { text: 'Plain' }]);
  assert.deepEqual(readPoints('nonsense', ids), { agreed: [], disputed: [] });
});

test('what changed since the round before is marked by part; the merged answer’s sources are named and its disputed list read', () => {
  const marks = markChanges('First part.\n\nSecond part.\n\n```\ncode\n\nmore\n```', 'First  part.\n\nSecond part, changed.\n\n```\ncode\n\nmore\n```\n\nA new part.');
  assert.deepEqual(marks.map((x) => x.changed), [false, true, false, true]);
  assert.ok(markChanges(undefined, 'a\n\nb').every((x) => !x.changed));
  const s = splitMerged('Use B [from B].\n\n## Still disputed\n- Whether C scales\n- Cost\n');
  assert.equal(s.body, 'Use B [from B].');
  assert.deepEqual(s.disputed, ['Whether C scales', 'Cost']);
  assert.deepEqual(splitMerged('All settled.\n\n## Still disputed\nNothing').disputed, []);
  assert.equal(nameSources('X [from A, C]. Y [new]. Z [from A, B, C].', ['Opus', 'Sonnet', 'Haiku']), 'X `from Opus, Haiku`. Y `new`. Z `from all`.');
  assert.equal(nameSources('[from A, B]', ['Opus', 'Sonnet']), '`from Opus, Sonnet`');
  assert.equal(debateOf({ arena: { with: [], debate: 2 } }), 2);
  assert.equal(debateOf({ arena: { with: [], debate: 9 } }), 3);
  assert.equal(debateOf({ arena: { with: [] } }), null);
  assert.equal(debateOf({ arena: { with: [], debate: 0 } }), null);
});

test('a two-model debate: each reads the other’s answer, revises it, and the strip lists agreed and disputed points', async () => {
  w = world();
  const { keys } = seed('ard2', ['opus', 'gpt']);
  w.said.set(keys[0], 'A is faster.\n\nIt caches.');
  w.said.set(keys[1], 'B is faster.');
  w.script = (key, text, n) => {
    if (key === keys[0]) return n === 1 ? '## Where I disagree\n- B: ignores caching\n\n## My answer\nA is faster.\n\nIt caches, and B does not.' : '## Where I disagree\nNothing\n\n## My answer\nA is faster in both cases.';
    return n === 1 ? '## Where I disagree\n- A: assumes a warm cache\n\n## My answer\nB is faster when the cache is cold.' : '## Where I disagree\nNothing\n\n## My answer\nA is faster in both cases.';
  };
  w.points = (answers, n) => (n === 1 ? { agreed: ['Caching matters'], disputed: [{ point: 'Which is faster', views: { A: 'A', B: 'B' } }] } : { agreed: ['A is faster'], disputed: [] });
  events.length = 0;
  const started = await startDebate(dd, 'ard2', 3);
  assert.equal(started.debate?.status, 'running');
  await idle('ard2');
  const m = getMatch(db, 'ard2')!;
  const deb = m.debate!;
  assert.equal(deb.status, 'done');
  // Round 2 found nothing disputed: it stopped there, with the third round unasked.
  assert.equal(deb.history.length, 2);
  assert.equal(deb.early, 'agreed');
  assert.equal(w.asks.length, 4);
  assert.deepEqual(deb.start.map((s) => s.text), ['A is faster.\n\nIt caches.', 'B is faster.']);
  // Each model got the OTHER's latest answer, under a letter.
  assert.match(w.asks[0].text, /### Answer B\n\nB is faster\./);
  assert.match(w.asks[1].text, /### Answer A\n\nA is faster\.\n\nIt caches\./);
  assert.doesNotMatch(w.asks[0].text, /gpt|opus/);
  // The second round shows the revised answers from the first.
  assert.match(w.asks[2].text, /B is faster when the cache is cold/);
  assert.match(w.asks[3].text, /It caches, and B does not/);
  const r1 = deb.history[0];
  assert.match(r1.replies[0].disagrees!, /ignores caching/);
  assert.deepEqual(r1.agreed, ['Caching matters']);
  assert.deepEqual(r1.disputed[0].views?.map((v) => v.key), keys);
  assert.deepEqual(deb.history[1].disputed, []);
  assert.ok(events.includes('ard2'));
  assert.equal(debateAnswers(deb).get(keys[1]), 'A is faster in both cases.');
});

test('an early end: after a round nothing is disputed, the debate ends there; or no answer changed', async () => {
  w = world();
  const { keys } = seed('ardE', ['opus', 'gpt']);
  keys.forEach((k) => w.said.set(k, 'Same answer.'));
  w.script = () => '## Where I disagree\nNothing\n\n## My answer\nSame answer.';
  w.points = () => ({ agreed: ['All of it'], disputed: [] });
  await startDebate(dd, 'ardE', 3);
  await idle('ardE');
  assert.equal(getMatch(db, 'ardE')!.debate!.history.length, 1);
  assert.equal(getMatch(db, 'ardE')!.debate!.early, 'agreed');
  // Still disputed but nobody moved: settled.
  w = world();
  const t = seed('ardS', ['opus', 'gpt']);
  t.keys.forEach((k, i) => w.said.set(k, `Mine ${i}.`));
  w.script = (key) => `## Where I disagree\n- Everything\n\n## My answer\nMine ${key === t.keys[0] ? 0 : 1}.`;
  w.points = () => ({ agreed: [], disputed: [{ point: 'All' }] });
  await startDebate(dd, 'ardS', 3);
  await idle('ardS');
  assert.equal(getMatch(db, 'ardS')!.debate!.early, 'settled');
  assert.equal(getMatch(db, 'ardS')!.debate!.history.length, 1);
});

test('a three-model debate: each reads the two others; one that fails drops out and the other two go on; no helper, no lists, said so', async () => {
  w = world();
  const { keys } = seed('ard3', ['opus', 'gpt', 'qwen']);
  keys.forEach((k, i) => w.said.set(k, `Answer of ${i}.`));
  w.script = (key, _t, n) => (key === keys[2] && n === 1 ? new Error('Qwen is out of credit') : `## Where I disagree\n- A: nope\n\n## My answer\nRevised ${key.slice(-1)} round ${n}.`);
  w.points = (_a, n) => (n === 1 ? new Error('No model could answer') : { agreed: ['x'], disputed: [{ point: 'y' }] });
  await startDebate(dd, 'ard3', 2);
  await idle('ard3');
  const deb = getMatch(db, 'ard3')!.debate!;
  assert.equal(deb.status, 'done');
  // Round 1: three models asked, each shown the other two.
  assert.match(w.asks[0].text, /### Answer B[\s\S]*### Answer C/);
  assert.doesNotMatch(w.asks[0].text, /### Answer A/);
  assert.deepEqual(deb.out, [{ key: keys[2], why: 'Qwen is out of credit' }]);
  assert.equal(deb.history[0].replies.find((r) => r.key === keys[2])?.failed, 'Qwen is out of credit');
  assert.match(deb.history[0].pointsError!, /No model could answer/);
  assert.deepEqual(deb.history[0].agreed, []);
  // Round 2: only the two left, one answer each to read.
  assert.equal(deb.history[1].replies.length, 2);
  assert.doesNotMatch(w.asks.at(-1)!.text, /Answer C/);
  assert.deepEqual(deb.history[1].agreed, ['x']);
});

test('a debate that leaves fewer than two models fails with a word why, and a debate needs every model to have answered', async () => {
  w = world();
  const { keys } = seed('ardF', ['opus', 'gpt']);
  keys.forEach((k, i) => w.said.set(k, `Answer ${i}.`));
  w.script = (key) => (key === keys[1] ? new Error('stopped') : 'My answer\n\n## My answer\nx');
  await startDebate(dd, 'ardF', 1);
  await idle('ardF');
  assert.equal(getMatch(db, 'ardF')!.debate!.status, 'failed');
  assert.match(getMatch(db, 'ardF')!.debate!.error!, /Fewer than two/);
  // A model still at work, or without an answer, is refused with a message.
  const b = seed('ardW', ['opus', 'gpt']);
  w.said.set(b.keys[0], 'one');
  await assert.rejects(startDebate(dd, 'ardW', 1), /Every model needs an answer/);
  w.said.set(b.keys[1], 'two');
  w.working.add(b.keys[1]);
  await assert.rejects(startDebate(dd, 'ardW', 1), /finished answering/);
  w.working.clear();
  await assert.rejects(startDebate(dd, 'ardW', 7), /Rounds: 1 to 3/);
  await assert.rejects(startDebate(dd, 'nope', 1), /No such match/);
});

test('a code debate is a review: each model reads the others’ diffs and comments on them by file and line', async () => {
  w = world();
  const { keys } = seed('ardC', ['opus', 'gpt'], { prompt: 'Fix the parser' });
  keys.forEach((k, i) => w.said.set(k, `Fixed it (${i}).`));
  w.diffs.set(keys[0], '--- a/p.ts\n+++ b/p.ts\n+return 0;');
  w.diffs.set(keys[1], '--- a/p.ts\n+++ b/p.ts\n+return 1;');
  w.script = (key) => `## Where I disagree\n- ${key === keys[0] ? 'B' : 'A'}: wrong value\n\n## Review comments\n- ${key === keys[0] ? 'B' : 'A'}: src/p.ts:${key === keys[0] ? 12 : 30} — returns the wrong value\n\n## My answer\nFixed again.`;
  w.points = () => ({ agreed: [], disputed: [{ point: 'The right return value' }] });
  await startDebate(dd, 'ardC', 1);
  await idle('ardC');
  const deb = getMatch(db, 'ardC')!.debate!;
  assert.equal(deb.review, true);
  assert.match(w.asks[0].text, /Changes B made to the code\n\n```diff\n--- a\/p\.ts\n\+\+\+ b\/p\.ts\n\+return 1;/);
  assert.match(w.asks[1].text, /\+return 0;/);
  assert.doesNotMatch(w.asks[0].text, /\+return 0;/);
  assert.deepEqual(deb.history[0].replies[0].comments, [{ on: keys[1], file: 'src/p.ts', line: 12, text: 'returns the wrong value' }]);
  assert.deepEqual(deb.history[0].replies[1].comments, [{ on: keys[0], file: 'src/p.ts', line: 30, text: 'returns the wrong value' }]);
  // Without worktrees it is not a review.
  w = world();
  const p = seed('ardP', ['opus', 'gpt']);
  p.keys.forEach((k) => w.said.set(k, 'x'));
  await startDebate(dd, 'ardP', 1);
  await idle('ardP');
  assert.equal(getMatch(db, 'ardP')!.debate!.review, undefined);
});

test('the merge: the model rated highest writes it, in a session of its own that is one more entry; what it lists as disputed is kept', async () => {
  w = world();
  const { keys } = seed('arm1', ['opus', 'gpt']);
  keys.forEach((k, i) => w.said.set(k, `Answer ${i}.`));
  // Ratings: gpt has won before.
  const board = [{ id: 'claude|gpt', agent: 'claude' as const, model: 'gpt', rating: 1100, wins: 3, played: 4 }, { id: 'claude|opus', agent: 'claude' as const, model: 'opus', rating: 990, wins: 1, played: 4 }];
  assert.equal(defaultMerger([{ key: 'k0', agent: 'claude', model: 'opus' }, { key: 'k1', agent: 'claude', model: 'gpt' }], board).model, 'gpt');
  assert.equal(defaultMerger([{ key: 'k0', agent: 'claude', model: 'opus' }, { key: 'k1', agent: 'claude', model: 'gpt' }], []).model, 'opus');
  w.mergeReply = 'Merged: use A [from A].\n\nAnd B too [from B].\n\n## Still disputed\n- The cost\n';
  await startMerge(dd, 'arm1', keys[1]);
  await idle('arm1');
  const m = getMatch(db, 'arm1')!;
  assert.equal(m.merge?.status, 'done');
  assert.deepEqual(m.merge?.disputed, ['The cost']);
  assert.equal(m.merge?.byKey, keys[1]);
  assert.equal(m.entries.length, 3);
  const merged = m.entries[2];
  assert.equal(merged.merged, true);
  assert.equal(merged.key, m.merge?.key);
  assert.equal(authors(m).length, 2);
  assert.match(w.merges[0].message, /### Answer A\n\nAnswer 0\.\n\n### Answer B\n\nAnswer 1\./);
  // Merging again with another model puts the first merge away (archived) and writes a new one.
  const first = merged.key;
  await startMerge(dd, 'arm1', keys[0]);
  await idle('arm1');
  const again = getMatch(db, 'arm1')!;
  assert.equal(again.entries.filter((e) => e.merged).length, 1);
  assert.notEqual(again.entries.at(-1)!.key, first);
  assert.equal(flags.get(first), true);
  assert.equal(again.merge?.byKey, keys[0]);
});

test('a merge after a debate starts from where the debate left the answers, with what it agreed and disputed', async () => {
  w = world();
  const { keys } = seed('arm2', ['opus', 'gpt']);
  keys.forEach((k, i) => w.said.set(k, `Original ${i}.`));
  w.script = (key) => `## Where I disagree\n- x: y\n\n## My answer\nDebated ${key === keys[0] ? 0 : 1}.`;
  w.points = () => ({ agreed: ['Agreed thing'], disputed: [{ point: 'Disputed thing', views: { A: 'for' } }] });
  await startDebate(dd, 'arm2', 1);
  await idle('arm2');
  await assert.rejects(startDebate(dd, 'arm2', 1), /already debated/);
  await startMerge(dd, 'arm2');
  await idle('arm2');
  const msg = w.merges.at(-1)!.message;
  assert.match(msg, /### Answer A\n\nDebated 0\./);
  assert.match(msg, /Agreed:\n- Agreed thing/);
  assert.match(msg, /Still disputed:\n- Disputed thing \(for\)/);
  assert.doesNotMatch(msg, /Where I disagree/);
  await assert.rejects(startDebate(dd, 'arm2', 1), /merged answer|already debated/);
});

test('a code merge: the session continues in the folder of the model that writes it, and the others’ changes are in its message', async () => {
  w = world();
  const { keys } = seed('arm3', ['opus', 'gpt']);
  keys.forEach((k, i) => w.said.set(k, `Did ${i}.`));
  w.diffs.set(keys[0], '+zero');
  w.diffs.set(keys[1], '+one');
  await startMerge(dd, 'arm3', keys[0]);
  await idle('arm3');
  assert.match(w.merges[0].message, /holds the changes of answer A/);
  assert.match(w.merges[0].message, /```diff\n\+one\n```/);
});

test('the merged entry counts in the ratings as its own: "Merged" beats the others when kept, and loses to a model kept over it', async () => {
  const e = (key: string, model: string, merged?: boolean): ArenaEntry => ({ key, agent: 'claude', model, ...(merged ? { merged } : {}) });
  const m = (i: number, entries: ArenaEntry[], winner: string): ArenaMatch => ({ id: `r${i}`, prompt: '', createdAt: i, entries, winner, decidedAt: i });
  const s = standings([m(1, [e('a', 'opus'), e('b', 'gpt'), e('c', 'opus', true)], 'c'), m(2, [e('a2', 'opus'), e('b2', 'gpt'), e('c2', 'gpt', true)], 'a2')]);
  const merged = s.find((x) => x.merged)!;
  assert.equal(merged.id, 'merged');
  assert.equal(merged.played, 2);
  assert.equal(merged.wins, 1);
  // The model that wrote the merge is still the model: its own entry and the merged one are two.
  assert.equal(s.find((x) => x.model === 'opus')!.played, 2);
  assert.ok(s.every((x) => x.merged || !!x.model));
  // And in the app's own state: a merged answer kept archives the rest.
  w = world();
  const t = seed('arm4', ['opus', 'gpt']);
  t.keys.forEach((k, i) => w.said.set(k, `A${i}.`));
  await startMerge(dd, 'arm4');
  await idle('arm4');
  const mm = getMatch(db, 'arm4')!;
  const key = mm.entries.find((x) => x.merged)!.key;
  pickWinner(dd, 'arm4', key);
  assert.equal(flags.get(key), false);
  assert.equal(flags.get(t.keys[0]), true);
  const board = arenaState(db).board;
  assert.ok(board.find((x) => x.merged)!.wins >= 1);
  assert.equal(arenaState(db).matches.find((x) => x.id === 'arm4')?.debate, undefined);
});

test('the Debate choice at the start: it waits for the first answers, debates, then merges by itself; a model with no first answer is out', async () => {
  w = world();
  const s1 = 'claude:auto-main';
  db.prepare('insert or replace into app_sessions (key, agent, created_at, updated_at) values (?, ?, ?, ?)').run(s1, 'claude', Date.now(), Date.now());
  w.said.set(s1, 'Main first.');
  const opts: CreateOpts = { agent: 'claude', cwd: tmp, prompt: 'Auto question', extra: { arena: { with: [], debate: 1 } } };
  const sessionsHere = { ...sessions, create: async (o: CreateOpts) => { const k = await sessions.create(o); if (o.agent === 'codex') w.said.set(k, 'Codex first.'); return k; } };
  const m = await startMatch({ db, sessions: sessionsHere, broadcast: dd.broadcast } as never, { agent: 'claude' }, async () => s1, opts, [{ agent: 'codex', model: 'gpt-y' }], 1);
  await idle(m.id);
  const after = getMatch(db, m.id)!;
  assert.equal(after.debate?.status, 'done');
  assert.equal(after.debate?.auto, true);
  assert.equal(after.merge?.status, 'done');
  assert.equal(after.entries.filter((x) => x.merged).length, 1);
  assert.equal(w.merges.length, 1);
  // Nothing was kept by itself: the person still decides.
  assert.equal(after.winner, undefined);
  // One that has no answer is out, and with fewer than two the debate fails without a merge.
  w = world();
  db.prepare('insert or replace into app_sessions (key, agent, created_at, updated_at) values (?, ?, ?, ?)').run('claude:auto-2', 'claude', Date.now(), Date.now());
  w.said.set('claude:auto-2', 'Only me.');
  const m2 = await startMatch({ db, sessions, broadcast: dd.broadcast } as never, { agent: 'claude' }, async () => 'claude:auto-2', opts, [{ agent: 'codex', model: 'gpt-z' }], 2);
  await idle(m2.id);
  const f = getMatch(db, m2.id)!;
  assert.equal(f.debate?.status, 'failed');
  assert.equal(f.debate?.out.length, 1);
  assert.equal(f.merge, undefined);
});

test('stopping: the models’ turns are interrupted, what was done stays, and nothing can be kept while it runs', async () => {
  w = world();
  const { keys } = seed('arS', ['opus', 'gpt']);
  keys.forEach((k) => w.said.set(k, 'x'));
  let release!: () => void;
  const hold = new Promise<void>((r) => (release = r));
  const base = stub();
  setArenaIO(() => ({ ...base, ask: async (key, text, marker, signal) => { w.asks.push({ key, text }); await Promise.race([hold, new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('Stopped'))))]); return 'never'; } }));
  await startDebate(dd, 'arS', 2);
  await new Promise((r) => setTimeout(r, 30));
  assert.throws(() => pickWinner(dd, 'arS', keys[0]), /still going/);
  await assert.rejects(startMerge(dd, 'arS'), /debate is going on/);
  await stopRun(dd, 'arS');
  await idle('arS');
  assert.deepEqual(w.interrupted.sort(), [...keys].sort());
  assert.equal(getMatch(db, 'arS')!.debate!.status, 'stopped');
  await assert.rejects(stopRun(dd, 'arS'), /Nothing is running/);
  release();
  // A stopped debate can be started again; and after a restart a debate that was going is marked stopped.
  setArenaIO(() => stub());
  seed('arR', ['opus', 'gpt']);
  db.prepare('update arena_matches set debate = ? where id = ?').run(JSON.stringify({ rounds: 2, status: 'running', startedAt: 1, start: [], history: [], out: [], working: 1 }), 'arR');
  resume(dd);
  assert.equal(getMatch(db, 'arR')!.debate?.status, 'stopped');
  assert.match(getMatch(db, 'arR')!.debate!.error!, /restarted/);
});

test('the real waiting: a turn is the one that began with the marker, finished, with the session no longer at work; an error ends it with its message', async () => {
  setArenaIO(null);
  const items: TimelineItem[] = [];
  let seq = 0;
  const user = (text: string): TimelineItem => ({ kind: 'user', id: `u${++seq}`, seq, ts: seq, text });
  const said = (text: string): TimelineItem => ({ kind: 'assistant', id: `a${++seq}`, seq, text });
  const end = (status = 'completed'): TimelineItem => ({ kind: 'turn', id: `e${++seq}`, seq, status });
  items.push(user('Original'), said('First answer.'), end());
  const sent: string[] = [];
  let busy = false;
  const fake = {
    ...sessions,
    timeline: async () => ({ parser: { items } }),
    atWork: () => busy,
    deliverOrQueue: async (_k: string, text: string) => {
      sent.push(text);
      busy = true;
      // The turn runs for a moment, then ends: its end wakes the wait.
      setTimeout(() => {
        items.push(user(text), said('## My answer\nRevised.'), end());
        busy = false;
        void arena.turnEnd?.({ key: 'k', agent: 'claude', status: 'idle', startedAt: 0, endedAt: 0, external: false }, full);
      }, 40);
    },
    summary: () => ({ cwd: tmp }),
    worktreeOf: () => undefined,
    interrupt: async () => {},
  };
  const key = 'claude:real-0';
  db.prepare('insert or replace into app_sessions (key, agent, created_at, updated_at) values (?, ?, ?, ?)').run(key, 'claude', Date.now(), Date.now());
  // Drive the real IO through a debate of one session pair: the other session answers at once.
  const other = 'claude:real-1';
  db.prepare('insert or replace into app_sessions (key, agent, created_at, updated_at) values (?, ?, ?, ?)').run(other, 'claude', Date.now(), Date.now());
  db.prepare('insert or replace into arena_matches (id, prompt, created_at, entries) values (?, ?, ?, ?)').run('arReal', 'Original', Date.now(), JSON.stringify([{ key, agent: 'claude' }, { key: other, agent: 'claude' }]));
  const byKey = new Map<string, TimelineItem[]>([[key, items], [other, [user('Original'), said('Other first.'), end()]]]);
  const d2 = {
    ...dd,
    sessions: {
      ...fake,
      timeline: async (k: string) => ({ parser: { items: byKey.get(k)! } }),
      deliverOrQueue: async (k: string, text: string) => {
        sent.push(text);
        busy = true;
        setTimeout(() => {
          const list = byKey.get(k)!;
          if (k === other) list.push(user(text), { kind: 'turn', id: `e${++seq}`, seq, status: 'failed' } as TimelineItem, { kind: 'system', id: `s${++seq}`, seq, level: 'error', text: 'Rate limit reached' } as TimelineItem);
          else list.push(user(text), said('## My answer\nRevised.'), end());
          busy = false;
          void arena.turnEnd?.({ key: k, agent: 'claude', status: 'idle', startedAt: 0, endedAt: 0, external: false }, full);
        }, 40);
      },
    },
  } as unknown as import('../features/types.ts').Deps;
  setArenaTimes({ pollMs: 1000, turnLimitMs: 3000 });
  const t0 = Date.now();
  await startDebate(d2, 'arReal', 1);
  await idle('arReal');
  const deb = getMatch(db, 'arReal')!.debate!;
  // The turn end woke the wait: far sooner than the one-second poll.
  assert.ok(Date.now() - t0 < 900, `took ${Date.now() - t0} ms`);
  assert.equal(sent.length, 2);
  assert.match(sent[0], /^\[Arena debate · round 1 of 1\]/);
  assert.equal(deb.history[0].replies.find((r) => r.key === key)?.text, 'Revised.');
  // The one whose turn failed dropped out with the program's own message, and so the debate could not go on.
  assert.match(deb.out[0].why, /Rate limit reached/);
  assert.equal(deb.status, 'failed');
  setArenaIO(() => stub());
  setArenaTimes({ pollMs: 20, turnLimitMs: 2000 });
});

test('the merge’s session goes on with the settings of the model that writes it, as they are now', async () => {
  const { keys } = seed('armSet', ['opus', 'gpt']);
  const turn = (text: string, reply: string) => [{ kind: 'user', id: 'u', seq: 1, text }, { kind: 'assistant', id: 'a', seq: 2, text: reply }, { kind: 'turn', id: 'e', seq: 3, status: 'completed' }] as TimelineItem[];
  let message = '';
  const from = made.length;
  const d3 = {
    ...dd,
    sessions: {
      ...sessions,
      create: async (o: CreateOpts) => ((message = o.prompt ?? ''), sessions.create(o)),
      atWork: () => false,
      worktreeOf: () => null,
      timeline: async (k: string) => ({ parser: { items: keys.includes(k) ? turn('Is A faster than B?', 'Yes.') : turn(message, 'Merged.') } }),
      // The permissions were changed in the session since it started: what it runs with counts.
      summary: () => ({ cwd: tmp, prefs: { effort: 'max', mode: 'default' }, live: { mode: 'bypassPermissions' } }),
      pickedAccount: () => 'work',
    },
  } as unknown as Deps;
  setArenaIO(null);
  try {
    await startMerge(d3, 'armSet', keys[0]);
    await idle('armSet');
  } finally {
    setArenaIO(() => stub());
  }
  assert.equal(getMatch(db, 'armSet')!.merge?.status, 'done');
  const [o] = made.slice(from);
  assert.deepEqual([o.model, o.effort, o.mode, o.account, o.remember], ['opus', 'max', 'bypassPermissions', 'work', false]);
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
}
console.log(`\n${passed}/${tests.length} passed`);
fs.rmSync(tmp, { recursive: true, force: true });
