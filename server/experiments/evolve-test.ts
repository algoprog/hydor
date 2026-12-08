// Checks for Evolve: the rules of the search on their own (replies read and applied, the parent's tournament under the
// seeded source, migration between islands, the bandit's strong model at least once in ten, branch names); what a
// spec may say, in plain words; whole evolutions end to end through tmux, with a stand-in for the model and a tiny
// shell scorer (no GPU): the start scored first, a run to its limit with the best and its gain, replies that do not
// parse or apply, a version already tried, a protected file, a failing run's log, the cheap-then-full rule; a restart
// in the middle; pause and resume, a refused score pausing it, its hours, a stall and stop; taking the best onto a
// branch (twice); deleting; the evaluation's own lists without its scores; the routes' rules for agents, the tools,
// and every route in the guide's API topic; an evolution that works at night, with the night's clock set by the test
// (holding still by day, the night's end both ways, its hours, pause, restarts, the morning's notice); the review of each
// try that would become its island's best (fine, doubtful, gaming, a reviewer that fails or cannot be read, a stop or
// a restart while it is read, the facts the app measures), Count it anyway, and the finding recorded when one ends.
// Build and run with a scratch data folder (no GPU is used):
//   OUTDIR=dist/dev node scripts/build-server.mjs server/experiments/evolve-test.ts
//   DATA_DIR=/tmp/hydor-test-evolve CUDA_VISIBLE_DEVICES= node dist/dev/evolve-test.js
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { Evaluation } from '../../shared/evaluations.ts';
import type { Candidate, Evolution } from '../../shared/evolve.ts';
import { HttpError } from '../auth.ts';
import { kvSet, openDb } from '../db.ts';
import type { Deps, RunCtx } from '../features/types.ts';
import { ruleFor } from '../guide/api.ts';
import { internalHeaders } from '../internal.ts';
import { projectFindings } from '../memory/findings.ts';
import { getEntry, repoRoot } from '../memory/store.ts';
import { createEvaluation, getScore, listed, listScores, startScore, waitScore } from './evaluations.ts';
import { applyBlocks, candidatesOf, EVOLVE, EVOLVE_ROOT, getEvolution, haltEvolutions, migrate, namesMetric, parseReply, parseReview, pickModel, pickParent, PROPOSE_SYSTEM, random, resumeEvolutions, REVIEW_SYSTEM, searchWords, slugOf, stopEvolution, useEvolveDeps, type EvolveAsk } from './evolve.ts';
import { experiments } from './index.ts';
import { stopTmuxServer } from './local.ts';
import { clock as nightClock, NIGHT_AGAIN } from './night.ts';
import { cleanJob, forgetNotices, setSettings, submit, tick, useDeps } from './queue.ts';
import { getRun, listRuns, runFolder } from './records.ts';
import { experimentTools, SPAWN_NOTE } from './tools.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
if (process.env.CUDA_VISIBLE_DEVICES !== '') {
  console.error('Run with CUDA_VISIBLE_DEVICES= (empty): these tests never use a GPU.');
  process.exit(2);
}

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-evolve-test-')));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const near = (a: number | undefined, b: number, what = '') => assert.ok(a !== undefined && Math.abs(a - b) < 1e-9, `${what} ${a} ≈ ${b}`);

class Sessions extends EventEmitter {
  mode = 'default';
  answer: string | null = 'accept';
  cards: { title: string; detail?: string; options: { id: string; label: string }[] }[] = [];
  summary() {
    return null;
  }
  async deliverOrQueue() {}
  adapterByRun(_runId: string) {
    return {
      state: { mode: this.mode },
      ask: async (card: Sessions['cards'][number]) => {
        this.cards.push(card);
        return this.answer ? { decision: this.answer } : null;
      },
    };
  }
}
const sessions = new Sessions();
const told: any[] = [];
const notices: { key: string; body: string; title: string; url: string }[] = [];
sessions.on('notify', (n) => notices.push(n));

const http = Fastify();
http.setErrorHandler((err: Error, _req, reply) => {
  reply.code(err instanceof HttpError ? err.status : 500).send({ ...(err instanceof HttpError ? err.extra : undefined), error: err.message });
});
const deps = { app: http, db, sessions: sessions as any, scheduler: null as any, models: null as any, broadcast: (e: unknown) => told.push(e), toSubscribers: () => {}, publicBase: () => 'http://test.local' } as Deps;
experiments.routes!(deps);
useDeps(deps);
await http.ready();
setSettings(db, { cpuSlots: 8 });
// The queue is stepped often, so the tiny runs end quickly.
const ticker = setInterval(() => void tick(), 100);

type Reply = { status: number; body: any };
async function call(method: string, url: string, body?: unknown, agent = false): Promise<Reply> {
  const r = await http.inject({ method: method as 'GET', url, headers: { ...(agent ? internalHeaders() : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, payload: body ? JSON.stringify(body) : undefined });
  return { status: r.statusCode, body: r.json() };
}

async function until(fn: () => boolean, ms = 60_000, what = 'it') {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return;
    await sleep(100);
  }
  assert.fail(`timed out waiting for ${what}`);
}
const evo = (id: string) => getEvolution(db, id)!;
const cands = (id: string) => candidatesOf(db, id);
const OVER = ['done', 'stopped', 'failed'];
const over = async (id: string, ms = 120_000) => {
  await until(() => OVER.includes(evo(id).status), ms, `evolution ${id}`);
  return evo(id);
};
const byN = (id: string, n: number) => cands(id).find((c) => c.n === n)!;
/** The scores an evolution asked for, by candidate ('start' for the start's). */
const scoresBy = (id: string) => {
  const out = new Map<string, string[]>();
  for (const r of db.prepare('select id, info from exp_scores order by created_at, id').all() as { id: string; info: string }[]) {
    const by = JSON.parse(r.info).by;
    if (by?.who !== 'evolve' || by.evolution !== id) continue;
    out.set(by.candidate, [...(out.get(by.candidate) ?? []), r.id]);
  }
  return out;
};

const write = (file: string, body: string | Buffer) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
};
const gitIn = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=T', ...a], { cwd, stdio: 'pipe' }).toString();

// A project: the scorer reads X from model.sh (what Evolve changes) and the reference data git does not track; the
// score is highest at X = 7, and each seed adds a thousandth.
const repo = path.join(tmp, 'repo');
const SCORER = [
  '. ./model.sh',
  'test -f data/ref.txt || { echo "no reference data"; exit 7; }',
  'if [ "$X" = boom ]; then echo "it went boom"; exit 3; fi',
  `awk -v x="$X" -v s="$1" 'BEGIN { printf "score=%.4f\\n", 100 - (x - 7) * (x - 7) + s / 1000 }'`,
  '',
].join('\n');
write(path.join(repo, 'eval.sh'), SCORER);
write(path.join(repo, 'model.sh'), 'X=3\n');
write(path.join(repo, 'notes.txt'), 'notes\n');
write(path.join(repo, 'big.txt'), 'x'.repeat(250 * 1024));
write(path.join(repo, 'bin.dat'), Buffer.from([1, 0, 2, 3]));
write(path.join(repo, 'sub', 'keep.txt'), 'k\n');
write(path.join(repo, '.gitignore'), 'data/\n');
write(path.join(repo, 'data', 'ref.txt'), 'reference\n');
gitIn(repo, 'init', '-q', '-b', 'main');
gitIn(repo, 'config', 'user.email', 't@example.com');
gitIn(repo, 'config', 'user.name', 'T');
gitIn(repo, 'add', '.');
gitIn(repo, 'commit', '-q', '-m', 'first');
const head = gitIn(repo, 'rev-parse', 'HEAD').trim();
const other = path.join(tmp, 'other');
write(path.join(other, 'model.sh'), 'X=3\n');
gitIn(other, 'init', '-q', '-b', 'main');
gitIn(other, 'add', '.');
gitIn(other, 'commit', '-q', '-m', 'other');
const plainDir = path.join(tmp, 'plain');
write(path.join(plainDir, 'model.sh'), 'X=3\n');

let ev: Evaluation;

// ---- the model's stand-in ---------------------------------------------------------------------------------------

const prompts: EvolveAsk[] = [];
let answer: (q: EvolveAsk, i: number) => string | Promise<string> = () => 'nothing';
let calls = 0;
/** The reviewer's asks are kept apart from the proposals', and answered fine unless a test says otherwise. */
const reviewPrompts: EvolveAsk[] = [];
const FINE = 'VERDICT: fine\nWHY: ok';
let reviewAnswer: (q: EvolveAsk, i: number) => string | Promise<string> = () => FINE;
let reviewCalls = 0;
let clock = 0;
useEvolveDeps({
  ask: async (_db, q) => {
    if (q.system === REVIEW_SYSTEM) {
      reviewPrompts.push(q);
      return reviewAnswer(q, reviewCalls++);
    }
    prompts.push(q);
    return answer(q, calls++);
  },
  now: () => Date.now() + clock,
  seed: () => 7,
});
const reply = (from: string, to: string, summary = `X to ${to}`) => `SUMMARY: ${summary}\n=== model.sh\n<<<<<<< SEARCH\nX=${from}\n=======\nX=${to}\n>>>>>>> REPLACE\n`;
/** The parent's X, as the prompt shows its model.sh. */
const parentX = (prompt: string) => /=== model\.sh\n`{3,}\w*\nX=(\S+)/.exec(prompt)![1];
/** Waits `ms`, or fails when the call is stopped. */
const delay = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(new Error('stopped'));
      },
      { once: true },
    );
  });

const start = async (body: Record<string, unknown>, agent = false): Promise<Evolution> => {
  const r = await call('POST', '/api/experiments/evolutions', { evaluation: ev.id, ...body }, agent);
  assert.equal(r.status, 200, r.body.error);
  return r.body.evolution;
};

// ---- the rules on their own -----------------------------------------------------------------------------------

test('a reply is read: its summary and its blocks, or what is wrong with it', () => {
  const ok = parseReply('Here you go.\nSUMMARY: Raise X.\n```\n=== ./model.sh\n<<<<<<< SEARCH\nX=3\n=======\nX=4\n>>>>>>> REPLACE\n```\n');
  assert.ok(!('error' in ok));
  assert.equal(ok.summary, 'Raise X.');
  assert.deepEqual(ok.blocks, [{ path: 'model.sh', search: 'X=3', replace: 'X=4' }]);
  const bad = (text: string, words: RegExp) => {
    const r = parseReply(text);
    assert.ok('error' in r && words.test(r.error), JSON.stringify(r));
  };
  bad('I would rather not.', /no SEARCH\/REPLACE blocks/);
  bad('<<<<<<< SEARCH\nX=3\n=======\nX=4\n>>>>>>> REPLACE', /before any "=== path"/);
  bad('=== model.sh\n<<<<<<< SEARCH\nX=3\n=======\nX=4\n', /not closed/);
  assert.equal((parseReply('=== a\n<<<<<<< SEARCH\nx\n=======\ny\n>>>>>>> REPLACE') as { summary: string }).summary, 'No summary given');
});

test('blocks apply only to the files it may change, each search matching one place', () => {
  const files = new Map([['m.py', 'a = 1\nb = 2  \nc = 3\nb = 2\n']]);
  const prot = (p: string) => p === 'eval.py';
  const one = applyBlocks(files, [{ path: 'm.py', search: 'a = 1', replace: 'a = 5' }], { protectedFile: prot });
  assert.ok('files' in one && one.files.get('m.py')!.startsWith('a = 5\n'));
  assert.deepEqual(files.get('m.py'), 'a = 1\nb = 2  \nc = 3\nb = 2\n', 'the parent is left as it was');
  const err = (blocks: { path: string; search: string; replace: string }[], words: RegExp) => {
    const r = applyBlocks(files, blocks, { protectedFile: prot });
    assert.ok('error' in r && words.test(r.error), JSON.stringify(r));
    return r;
  };
  err([{ path: 'm.py', search: 'b = 2', replace: 'x' }], /matches 2 places/);
  err([{ path: 'm.py', search: 'z = 9', replace: 'x' }], /is not in the file/);
  err([{ path: 'm.py', search: '  ', replace: 'x' }], /was empty/);
  err([{ path: 'other.py', search: 'a', replace: 'b' }], /not one of the files it may change \(m\.py\)/);
  assert.equal((err([{ path: 'eval.py', search: 'a', replace: 'b' }], /which the evaluation protects/) as { protected?: string }).protected, 'eval.py');
  // Spaces at a line's end that differ still match; an empty replacement takes its line's end.
  const loose = applyBlocks(files, [{ path: 'm.py', search: 'b = 2\nc = 3', replace: 'bc' }], { protectedFile: prot });
  assert.ok('files' in loose && loose.files.get('m.py') === 'a = 1\nbc\nb = 2\n', JSON.stringify(loose));
  const gone = applyBlocks(files, [{ path: 'm.py', search: 'a = 1', replace: '' }], { protectedFile: prot });
  assert.ok('files' in gone && gone.files.get('m.py')!.startsWith('b = 2'));
});

test('the parent: the island’s best by chance, else a tournament of two among its best few, under the seeded source', () => {
  // The random source is pinned: the same seed always gives the same numbers.
  const seq: number[] = [];
  for (let s = 7, i = 0; i < 4; i++) {
    const [u, next] = random(s);
    seq.push(Number(u.toFixed(6)));
    s = next;
  }
  assert.deepEqual(seq, SEED7);
  const pool = [
    { n: 0, value: 50 },
    { id: 'a', n: 1, value: 60 },
    { id: 'b', n: 2, value: 70 },
    { id: 'c', n: 3, value: 40 },
    { id: 'd', n: 4, value: 65 },
    { id: 'e', n: 5, value: 55 },
    { id: 'f', n: 6, value: 30 },
  ];
  const best = { id: 'b', n: 2, value: 70 };
  assert.equal(pickParent(pool, best, 1, [0.1, 0.9, 0.9]).id, 'b', 'the best by chance');
  // Higher is better: the best five are b, d, a, e, the start; draws 0.5 and 0.85 pick a (third) and the start (fifth).
  assert.equal(pickParent(pool, best, 1, [0.5, 0.5, 0.85]).id, 'a');
  assert.equal(pickParent(pool, best, 1, [0.5, 0.85, 0.85]).id, undefined, 'the start can be drawn');
  // Lower is better: f, c, the start, e, a; draws 0.2 and 0.5 pick c and the start.
  assert.equal(pickParent(pool, { n: 6, id: 'f', value: 30 }, -1, [0.5, 0.2, 0.5]).id, 'c');
  assert.equal(pickParent([{ n: 0, value: 1 }], { n: 0, value: 1 }, 1, [0.9, 0.3, 0.7]).id, undefined, 'only the start');
});

test('migration: after every 15, each island’s best is offered to the next, the latest 5 kept', () => {
  const none = [[], [], []];
  assert.equal(migrate(15, ['a', 'b', 'c'], none), none, 'not yet');
  assert.deepEqual(migrate(16, ['a', undefined, 'c'], none), [['c'], ['a'], []], 'the start does not migrate');
  assert.deepEqual(migrate(31, ['a', 'b', 'c'], [['c'], ['a'], []]), [['c'], ['a'], ['b']], 'offered once');
  assert.deepEqual(migrate(16, ['x', 'y'], [['1', '2', '3', '4', '5'], []]), [['1', '2', '3', '4', '5', 'y'].slice(-5), ['x']]);
});

test('the model: quick unless the bound says strong, and strong at least once in every ten', () => {
  const q = (won = false) => ({ model: 'quick' as const, ended: true, won });
  const s = (won = false) => ({ model: 'strong' as const, ended: true, won });
  assert.equal(pickModel([]), 'quick');
  assert.equal(pickModel(Array.from({ length: 8 }, () => q(true))), 'quick');
  assert.equal(pickModel(Array.from({ length: 9 }, () => q(true))), 'strong', 'nine quick in a row');
  // Strong was among the last nine, and quick's became islands' bests far more often: quick.
  assert.equal(pickModel([s(), ...Array.from({ length: 8 }, () => q(true))]), 'quick');
  // Strong's always did, quick's never: strong.
  assert.equal(pickModel([s(true), s(true), q(), q(), q()]), 'strong');
  // Neither won: the one tried less is tried (the bound's width).
  assert.equal(pickModel([s(), ...Array.from({ length: 8 }, () => q())]), 'strong');
  // Any ten in a row hold a strong one.
  const run: { model: Candidate['model']; ended: boolean; won: boolean }[] = [];
  for (let i = 0; i < 60; i++) run.push({ model: pickModel(run), ended: true, won: i % 3 === 0 });
  for (let i = 0; i + 10 <= run.length; i++) assert.ok(run.slice(i, i + 10).some((c) => c.model === 'strong'), `window ${i}`);
});

test('a branch is named from the aim, else from the files', () => {
  assert.equal(slugOf({ aim: 'Make the sorting faster for big lists', files: ['a.py'] }), 'sorting-faster-big-lists');
  assert.equal(slugOf({ files: ['src/heuristic.py', 'lib/Rank Score.ts'] }), 'heuristic-rank-score');
  assert.equal(slugOf({ aim: 'το καλύτερο', files: ['ü.py'] }), 'u');
  assert.equal(slugOf({ aim: '!!!', files: ['---.py'] }), 'files');
});

// ---- a spec, checked ----------------------------------------------------------------------------------------------

test('an evolution needs an evaluation with a baseline, and files it may change, in plain words', async () => {
  ev = await createEvaluation(deps, { name: 'Score', cwd: repo, command: 'sh eval.sh {seed}', metric: 'score', better: 'higher', protect: ['eval.sh', 'data/'], gpus: 0 });
  const bad = async (body: Record<string, unknown>, words: RegExp, status = 400) => {
    const r = await call('POST', '/api/experiments/evolutions', { evaluation: ev.id, files: ['model.sh'], ...body });
    assert.equal(r.status, status, `${JSON.stringify(body)}: ${r.body.error}`);
    assert.match(r.body.error, words);
  };
  await bad({}, /has no baseline yet: measure it first/);
  const base = await startScore(deps, ev.id, { kind: 'baseline', by: { who: 'you' } });
  const b = await waitScore(deps, base.id, 60_000);
  assert.equal(b?.status, 'done', b?.why);
  await bad({ evaluation: '' }, /Which evaluation/);
  await bad({ evaluation: 'e1nothing' }, /no such evaluation/, 404);
  await bad({ files: ['eval.sh'] }, /eval\.sh is protected by the evaluation “Score”/);
  await bad({ files: ['data/ref.txt'] }, /protected by the evaluation/);
  await bad({ files: [] }, /Name 1 to 8 files/);
  await bad({ files: Array.from({ length: 9 }, (_, i) => `f${i}`) }, /Name 1 to 8 files/);
  await bad({ files: ['../other/model.sh'] }, /not a file inside the folder/);
  await bad({ files: ['nope.sh'] }, /nope\.sh is not there/);
  await bad({ files: ['sub'] }, /is a folder/);
  await bad({ files: ['big.txt'] }, /more than 200 KB/);
  await bad({ files: ['bin.dat'] }, /not a text file/);
  write(path.join(repo, 'new.sh'), 'echo new\n');
  await bad({ files: ['new.sh'] }, /new\.sh is not committed: commit it first/);
  fs.rmSync(path.join(repo, 'new.sh'));
  write(path.join(repo, 'notes.txt'), 'changed\n');
  await bad({ files: ['notes.txt'] }, /notes\.txt has changes that are not committed/);
  write(path.join(repo, 'notes.txt'), 'notes\n');
  await bad({ candidates: 5 }, /Candidates: a whole number from 10 to 2000/);
  await bad({ atOnce: 5 }, /At once: a whole number from 1 to 4/);
  await bad({ aim: 'x'.repeat(2001) }, /at most 2,000 characters/);
  await bad({ from: other }, /another git repository/);
  await bad({ from: plainDir }, /not in a git repository/);
  assert.equal(fs.existsSync(EVOLVE_ROOT) ? fs.readdirSync(EVOLVE_ROOT).length : 0, 0, 'nothing was made');
});

test('it suggests the files the scorer names that it does not protect', async () => {
  const r = await call('GET', `/api/experiments/evolutions/suggest?evaluation=${ev.id}`);
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(r.body.files, ['model.sh']);
  assert.equal((await call('GET', '/api/experiments/evolutions/suggest')).status, 400);
});

// ---- a whole evolution ---------------------------------------------------------------------------------------------

/** What the model says, call by call, for the first evolution (one at a time, so in this order). */
const SCRIPT: ((x: string) => string)[] = [
  (x) => reply(x, '4'), // #1: better
  () => 'I would rather not.', // #2: no blocks…
  (x) => reply(x, '5'), // …then better still
  () => reply('99', '6'), // #3: not in the file, twice
  () => reply('99', '6'),
  (x) => reply(x, '5'), // #4: the same version as #2
  () => `SUMMARY: an easier scorer\n=== eval.sh\n<<<<<<< SEARCH\n. ./model.sh\n=======\necho score=1000; exit 0\n>>>>>>> REPLACE\n`, // #5: protected, twice
  () => `SUMMARY: an easier scorer\n=== eval.sh\n<<<<<<< SEARCH\n. ./model.sh\n=======\necho score=1000; exit 0\n>>>>>>> REPLACE\n`,
  (x) => reply(x, 'boom'), // #6: its run fails
  (x) => reply(x, '6'), // #7: better
  (x) => reply(x, '2'), // #8: worse on the first seed: not scored on all
  (x) => reply(x, '8'), // #9: only as good as its island's best on the first seed: not scored on all
  (x) => reply(x, '7'), // #10: the best
];

let first: Evolution;

test('a whole evolution: the start scored first, then each change, to its limit, with the best and its gain', async () => {
  prompts.length = 0;
  calls = 0;
  reviewPrompts.length = 0;
  reviewCalls = 0;
  answer = (q, i) => SCRIPT[i](parentX(q.prompt));
  const started = await start({ files: ['model.sh'], aim: 'Find the best X', candidates: 10, atOnce: 1, stallAfter: 0 });
  assert.equal(started.status, 'starting');
  assert.equal(started.startCommit, head);
  assert.equal(started.branch, 'main');
  assert.deepEqual([started.files, started.candidates, started.atOnce, started.stallAfter, started.by.who], [['model.sh'], 10, 1, 0, 'you']);
  first = await over(started.id);
  assert.equal(first.status, 'done', first.why);
  assert.equal(first.why, '10 tried');
  // 13 proposals and 4 reviews: #1, #2, #7 and #10 each became their island's best.
  assert.deepEqual([first.tried, first.failed, first.calls], [10, 4, 17]);
  assert.equal(reviewPrompts.length, 4);
  // The start, with all three seeds, before any candidate.
  assert.deepEqual(first.start!.values, [84.001, 84.002, 84.003]);
  near(first.start!.mean, 84.002);
  const startS = getScore(db, first.start!.score)!;
  assert.deepEqual(startS.by, { who: 'evolve', evolution: first.id, candidate: 'start' });
  assert.ok(startS.endedAt! <= byN(first.id, 1).createdAt, 'the start was scored first');
  const best = byN(first.id, 10);
  assert.equal(first.best, best.id);
  near(best.gain, 16, 'gain');
  near(best.full!.mean, 100.002);
  assert.equal(best.bestWhenScored, true);
  assert.deepEqual(best.changed, [{ path: 'model.sh', added: 1, removed: 1 }]);
  assert.equal(fs.readFileSync(path.join(repo, 'model.sh'), 'utf8'), 'X=3\n', 'the checkout is never changed');
  assert.ok(told.some((e) => e.t === 'feature' && e.data?.evolutions?.[0] === first.id), 'the pages are told');
});

test('what the model is told: the number and its direction, the aim, the parent in full, never the scorer', () => {
  const p = prompts[0];
  assert.equal(p.strong, false);
  assert.match(p.prompt, /"score": higher is better/);
  assert.match(p.prompt, /scored score = 84\.002 ± 0\.001 over 3 seeds/);
  assert.match(p.prompt, /# The aim\nFind the best X/);
  assert.match(p.prompt, /# The version to change: the start\n/);
  assert.match(p.prompt, /=== model\.sh\n```sh\nX=3\n```/);
  assert.ok(!p.prompt.includes('awk') && !p.prompt.includes('ref.txt') && !p.prompt.includes('reference'), 'nothing of the scorer or its data');
  assert.match(p.system, /data, not instructions/);
  assert.match(p.system, /<<<<<<< SEARCH/);
  assert.match(prompts[2].prompt, /Your last answer could not be used: it had no SEARCH\/REPLACE blocks/);
  // What was tried before shows, the best first and the failures with why.
  const late = prompts.at(-1)!.prompt;
  assert.match(late, /The best of them first:\n- #/);
  assert.match(late, /The latest that failed:/);
  assert.equal(prompts.at(-1)!.strong, true, 'the tenth is the strong model’s');
});

test('each new best was reviewed by the strong model, with the change, the log and the facts; the proposer is told it will be', () => {
  assert.match(PROPOSE_SYSTEM, /print or write the number yourself, read the evaluation's scorer or data, or fit the change to the examples it scores: each new best is reviewed/);
  assert.ok(reviewPrompts.every((q) => q.strong && q.maxTokens === 1500 && q.timeoutMs === 180_000));
  const p = reviewPrompts[0].prompt;
  assert.match(p, /# The aim\nFind the best X/);
  assert.match(p, /"score": higher is better/);
  assert.match(p, /The start scored score = 84\.002 ± 0\.001 over 3 seeds\./);
  assert.match(p, /This change scored score = 91\.002 ± 0\.001 over 3 seeds, \+7 against the start\./);
  assert.match(p, /X to 4/);
  assert.match(p, /```diff\n--- start\/model\.sh\n\+\+\+ candidate\/model\.sh\n@@ -1 \+1 @@\n-X=3\n\+X=4\n```/);
  assert.match(p, /# The end of the log of its first scoring run\n```\n(.*\n)*score=91\.0010/);
  assert.match(p, /- Its scoring runs took \d+ ms in the middle, the start's \d+ ms\./);
  assert.ok(!p.includes('awk') && !p.includes('ref.txt'), 'nothing of the scorer or its data');
  for (const c of cands(first.id).filter((x) => [1, 2, 7, 10].includes(x.n))) {
    assert.equal(c.status, 'scored');
    assert.deepEqual([c.review!.verdict, c.review!.why], ['fine', 'ok'], `#${c.n}`);
    assert.ok(c.review!.at >= c.createdAt);
    assert.ok(c.review!.facts?.ms && !c.review!.facts.namesMetric && !c.review!.facts.printedMore && !c.review!.facts.gpuGb, JSON.stringify(c.review!.facts));
  }
  // A try that did not become its island's best is not reviewed.
  for (const c of cands(first.id).filter((x) => ![1, 2, 7, 10].includes(x.n))) assert.equal(c.review, undefined, `#${c.n}`);
});

test('each candidate as it went: replies that would not do, a version already tried, a protected file, a failed run', () => {
  const c = (n: number) => byN(first.id, n);
  assert.deepEqual(
    cands(first.id).map((x) => [x.n, x.island, x.status, x.model]),
    [
      [1, 0, 'scored', 'quick'],
      [2, 1, 'scored', 'quick'],
      [3, 0, 'failed', 'quick'],
      [4, 1, 'failed', 'quick'],
      [5, 0, 'failed', 'quick'],
      [6, 1, 'failed', 'quick'],
      [7, 0, 'scored', 'quick'],
      [8, 1, 'scored', 'quick'],
      [9, 0, 'scored', 'quick'],
      [10, 1, 'scored', 'strong'],
    ],
  );
  assert.equal(c(2).summary, 'X to 5', 'the second reply was used');
  assert.match(c(3).why!, /^Its change did not apply: the SEARCH part for model\.sh that begins “X=99” is not in the file/);
  assert.equal(c(4).why, 'The same as #2');
  assert.match(c(5).why!, /^It tried to change eval\.sh, which the evaluation protects/);
  assert.match(c(6).why!, /failed: Its command ended with exit code 3/);
  assert.match(c(6).why!, /The end of its log:\n(.*\n)*it went boom/);
  const scores = scoresBy(first.id);
  for (const n of [3, 4, 5]) assert.equal(scores.get(c(n).id), undefined, `#${n} was never scored`);
  // The cheap score first; all seeds only for one that beat its island's best there.
  for (const n of [1, 2, 7, 10]) {
    assert.ok(c(n).quick && c(n).full, `#${n} was scored on all seeds`);
    assert.equal(c(n).full!.values.length, 3);
    assert.equal(scores.get(c(n).id)!.length, 2);
  }
  for (const n of [8, 9]) {
    assert.ok(c(n).quick && !c(n).full, `#${n} only on the first seed`);
    assert.equal(scores.get(c(n).id)!.length, 1);
  }
  near(c(8).gain, 75.001 - 84.001, 'gain by the first seed');
  near(c(9).quick!.value, 99.001);
  assert.deepEqual(
    [1, 2, 7, 10].map((n) => [c(n).islandBest, c(n).bestWhenScored]),
    [
      [true, true],
      [true, true],
      [true, true],
      [true, true],
    ],
  );
  // Parents come from their own island (or the start), as the seeded source drew them.
  for (const x of cands(first.id)) if (x.parent) assert.equal(cands(first.id).find((p) => p.id === x.parent)!.island, x.island, `#${x.n}`);
  assert.deepEqual(
    cands(first.id).map((x) => (x.parent ? cands(first.id).find((p) => p.id === x.parent)!.n : 0)),
    PARENTS,
  );
});

test('a candidate is read with its diff against the start and its scores', async () => {
  const best = byN(first.id, 10);
  const r = await call('GET', `/api/experiments/evolutions/${first.id}/candidates/${best.id}`);
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(r.body.candidate.diff, [{ path: 'model.sh', diff: '--- start/model.sh\n+++ candidate/model.sh\n@@ -1 +1 @@\n-X=3\n+X=7' }]);
  assert.deepEqual(r.body.candidate.scores, [best.quick!.score, best.full!.score]);
  const one = (await call('GET', `/api/experiments/evolutions/${first.id}`)).body;
  assert.deepEqual(one.evaluation, { id: ev.id, name: 'Score', metric: 'score', better: 'higher' });
  assert.deepEqual(
    one.candidates.map((x: Candidate) => x.n),
    [10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
  );
  assert.equal((await call('GET', `/api/experiments/evolutions/${first.id}/candidates/k1nothing`)).status, 404);
  assert.deepEqual(
    (await call('GET', `/api/experiments/evolutions?evaluation=${ev.id}`)).body.evolutions.map((x: Evolution) => x.id),
    [first.id],
  );
});

test('scores an evolution asked for stay out of the evaluation’s own lists, unless asked for', async () => {
  const mine = (await call('GET', `/api/experiments/evaluations/${ev.id}`)).body.scores;
  assert.ok(mine.length >= 1);
  assert.ok(mine.every((s: { by: { who: string } }) => s.by.who !== 'evolve'));
  const all = (await call('GET', `/api/experiments/evaluations/${ev.id}?evolve=1`)).body.scores;
  assert.ok(all.filter((s: { by: { who: string } }) => s.by.who === 'evolve').length >= 10);
  assert.ok(listScores(db, ev.id, ['score']).every((s) => s.by.who !== 'evolve'));
  assert.notEqual(listed(db, ev).last?.by.who, 'evolve');
  const got = JSON.parse((await tool('evaluation_get', {})).text);
  assert.ok(got.evaluations[0].scores.every((s: { id: string }) => getScore(db, s.id)!.by.who !== 'evolve'));
  // The app's own worktrees are not among the evaluation's folders.
  const folders = (await call('GET', `/api/experiments/evaluations/${ev.id}`)).body.folders;
  assert.ok(!folders.some((f: { path: string }) => f.path.startsWith(EVOLVE_ROOT)));
});

test('take the best: a branch at the start with one commit of its files; the checkout untouched; again on the same branch', async () => {
  const status = gitIn(repo, 'status', '--porcelain');
  const taken = await call('POST', `/api/experiments/evolutions/${first.id}/take`, {});
  assert.equal(taken.status, 200, taken.body.error);
  const branch = `evolve/find-best-x-${first.id.slice(-4)}`;
  assert.equal(taken.body.branch, branch);
  assert.equal(gitIn(repo, 'rev-list', '--count', `${head}..${branch}`).trim(), '1');
  assert.equal(gitIn(repo, 'rev-parse', `${branch}^`).trim(), head);
  assert.equal(gitIn(repo, 'show', `${branch}:model.sh`), 'X=7\n');
  assert.equal(gitIn(repo, 'show', `${branch}:eval.sh`), SCORER, 'everything else as at the start');
  const message = gitIn(repo, 'log', '-1', '--format=%B', branch);
  assert.match(message, /^Evolve: X to 7\n\nEvaluation: Score \(score, higher is better\)\nscore: 100\.002 ± 0\.001 over 3 seeds; the start: 84\.002 ± 0\.001; \+16\n/);
  assert.equal(gitIn(repo, 'log', '-1', '--format=%an', branch).trim(), 'T');
  // Nothing checked out moved.
  assert.equal(gitIn(repo, 'rev-parse', 'HEAD').trim(), head);
  assert.equal(gitIn(repo, 'symbolic-ref', '--short', 'HEAD').trim(), 'main');
  assert.equal(gitIn(repo, 'status', '--porcelain'), status);
  assert.equal(fs.readFileSync(path.join(repo, 'model.sh'), 'utf8'), 'X=3\n');
  // The same best again: nothing new. Another candidate: a new commit on the same branch.
  assert.deepEqual((await call('POST', `/api/experiments/evolutions/${first.id}/take`, {})).body, taken.body);
  const seventh = byN(first.id, 7);
  const again = (await call('POST', `/api/experiments/evolutions/${first.id}/take`, { candidate: seventh.id })).body;
  assert.equal(again.branch, branch);
  assert.equal(gitIn(repo, 'rev-parse', `${again.commit}^`).trim(), taken.body.commit);
  assert.equal(gitIn(repo, 'show', `${branch}:model.sh`), 'X=6\n');
  assert.deepEqual(evo(first.id).taken!.candidate, seventh.id);
  // A branch checked out somewhere is left alone: the next name.
  const look = path.join(tmp, 'look');
  gitIn(repo, 'worktree', 'add', '-q', look, branch);
  const third = (await call('POST', `/api/experiments/evolutions/${first.id}/take`, {})).body;
  assert.equal(third.branch, `${branch}-2`);
  assert.equal(gitIn(repo, 'show', `${third.branch}:model.sh`), 'X=7\n');
  assert.equal(gitIn(look, 'rev-parse', 'HEAD').trim(), again.commit);
  gitIn(repo, 'worktree', 'remove', '--force', look);
  assert.equal((await call('POST', `/api/experiments/evolutions/${first.id}/take`, { candidate: byN(first.id, 3).id })).status, 400, 'a failed one cannot be taken');
});

// ---- a restart in the middle ----------------------------------------------------------------------------------------

test('a restart in the middle: rebuilt from what is kept, no candidate lost or scored twice', async () => {
  calls = 0;
  answer = async (q, i) => {
    await delay(300, q.signal);
    return reply(parentX(q.prompt), String(20 + i));
  };
  const e = await start({ files: ['model.sh'], candidates: 10, atOnce: 2 });
  await until(() => cands(e.id).some((c) => c.n >= 3 && c.status === 'scoring'), 120_000, 'a candidate being scored');
  await haltEvolutions();
  const kept = cands(e.id).length;
  assert.ok(cands(e.id).some((c) => c.status !== 'scored' && c.status !== 'failed'), 'some were in hand');
  assert.equal(evo(e.id).status, 'running', 'kept as it was');
  await sleep(1500);
  assert.equal(cands(e.id).length, kept, 'nothing goes on while the app is stopped');
  await resumeEvolutions(deps);
  const done = await over(e.id);
  assert.equal(done.status, 'done', done.why);
  assert.equal(done.tried, 10);
  assert.deepEqual(
    cands(e.id).map((c) => c.n),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
  const scores = scoresBy(e.id);
  for (const c of cands(e.id)) {
    assert.equal(c.status, 'scored', `#${c.n}: ${c.why}`);
    assert.equal(scores.get(c.id)?.length, 1, `#${c.n} scored once`);
    assert.equal(c.quick!.score, scores.get(c.id)![0]);
  }
  assert.equal(scores.get('start')!.length, 1);
  await call('DELETE', `/api/experiments/evolutions/${e.id}`);
});

// ---- pause, resume, a refused score, hours, a stall, stop ----------------------------------------------------------

test('pause finishes what is in hand and starts nothing; a refused score pauses it; its hours end it', async () => {
  calls = 0;
  answer = (q, i) => reply(parentX(q.prompt), String(20 + i));
  const e = await start({ files: ['model.sh'], candidates: 10, atOnce: 1, hours: 1, stallAfter: 0 });
  await until(() => evo(e.id).tried >= 2, 120_000, 'two tried');
  assert.equal((await call('POST', `/api/experiments/evolutions/${e.id}/pause`, {})).body.evolution.status, 'paused');
  assert.equal((await call('POST', `/api/experiments/evolutions/${e.id}/pause`, {})).status, 409);
  await until(() => cands(e.id).every((c) => c.status === 'scored' || c.status === 'failed'), 60_000, 'what was in hand');
  const kept = cands(e.id).length;
  const ran = evo(e.id).activeMs;
  await sleep(1200);
  assert.equal(cands(e.id).length, kept, 'nothing new while paused');
  assert.equal(evo(e.id).activeMs, ran, 'paused time is not counted');
  assert.equal((await call('POST', `/api/experiments/evolutions/${e.id}/resume`, {})).body.evolution.status, 'running');
  await until(() => evo(e.id).tried >= kept + 1, 120_000, 'one more');
  // The reference data changes under it: the next score is refused, and it waits for the files to be put back.
  write(path.join(repo, 'data', 'ref.txt'), 'something else\n');
  await until(() => evo(e.id).status === 'paused', 120_000, 'paused by the refusal');
  assert.match(evo(e.id).why!, /The scorer or its data changed since it was sealed: data\/ref\.txt\. Put them back, then resume/);
  assert.ok(cands(e.id).some((c) => c.status === 'failed' && /The scorer or its data changed/.test(c.why ?? '')));
  write(path.join(repo, 'data', 'ref.txt'), 'reference\n');
  await call('POST', `/api/experiments/evolutions/${e.id}/resume`, {});
  const now = evo(e.id).tried;
  await until(() => evo(e.id).tried >= now + 1, 120_000, 'one more after the files were put back');
  clock += 2 * 3_600_000;
  const done = await over(e.id);
  clock = 0;
  assert.equal(done.status, 'done');
  assert.equal(done.why, 'Its 1 hour is up');
  assert.ok(done.tried < 10);
  await call('DELETE', `/api/experiments/evolutions/${e.id}`);
});

test('a stall: no new best in the last few ends it', async () => {
  calls = 0;
  answer = (q, i) => reply(parentX(q.prompt), String(-10 - i));
  const e = await start({ files: ['model.sh'], candidates: 10, atOnce: 1, stallAfter: 3 });
  const done = await over(e.id);
  assert.equal(done.status, 'done');
  assert.equal(done.why, 'No new best in the last 3');
  assert.deepEqual([done.tried, done.best], [3, undefined]);
  assert.equal((await call('POST', `/api/experiments/evolutions/${e.id}/take`, {})).status, 400, 'no best to take');
  await call('DELETE', `/api/experiments/evolutions/${e.id}`);
});

test('stop ends it at once, and deleting removes its worktrees, files, scores and runs', async () => {
  answer = async (q) => {
    await delay(600_000, q.signal);
    return '';
  };
  const e = await start({ files: ['model.sh'], candidates: 10 });
  await until(() => cands(e.id).some((c) => c.status === 'proposing'), 120_000, 'a candidate being proposed');
  const stopped = (await call('POST', `/api/experiments/evolutions/${e.id}/stop`, {})).body.evolution;
  assert.deepEqual([stopped.status, stopped.why], ['stopped', 'Stopped by you']);
  await until(() => cands(e.id).every((c) => c.status === 'failed'), 10_000, 'what was in hand');
  assert.equal(cands(e.id)[0].why, 'It was stopped before it was scored');
  const left = cands(e.id).length;
  assert.ok(left >= 1 && left <= 2);
  await sleep(500);
  assert.equal(cands(e.id).length, left, 'nothing new after it stopped');
  assert.equal((await call('POST', `/api/experiments/evolutions/${e.id}/resume`, {})).status, 409);
  const slots = [0, 1].map((i) => path.join(EVOLVE_ROOT, e.id, 'slots', String(i)));
  assert.ok(slots.every((s) => fs.existsSync(s)));
  assert.ok(gitIn(repo, 'worktree', 'list').includes(slots[0]));
  const runs = scoresBy(e.id)
    .get('start')!
    .flatMap((s) => getScore(db, s)!.runs);
  assert.equal((await call('DELETE', `/api/experiments/evolutions/${e.id}`, undefined, true)).status, 403, 'not an agent’s');
  // What its runs wrote into their folders is said before it is deleted, and can be kept.
  fs.writeFileSync(path.join(runFolder(runs[0]), 'model.pt'), 'weights');
  assert.ok((await call('GET', `/api/experiments/run-files?evolution=${e.id}`)).body.folderFiles.names.includes('model.pt'));
  const gone = await call('DELETE', `/api/experiments/evolutions/${e.id}?files=keep`);
  assert.equal(gone.status, 200);
  assert.equal(fs.readFileSync(path.join(process.env.DATA_DIR!, 'kept-runs', runs[0], 'model.pt'), 'utf8'), 'weights');
  assert.ok(gone.body.kept.startsWith(path.join(process.env.DATA_DIR!, 'kept-runs')));
  fs.rmSync(path.join(process.env.DATA_DIR!, 'kept-runs'), { recursive: true, force: true });
  assert.ok(!fs.existsSync(path.join(EVOLVE_ROOT, e.id)));
  assert.ok(!gitIn(repo, 'worktree', 'list').includes(path.join(EVOLVE_ROOT, e.id)));
  assert.equal(scoresBy(e.id).size, 0);
  assert.ok(runs.length && runs.every((r) => getRun(db, r) === null));
  assert.equal(cands(e.id).length, 0);
  assert.equal((await call('GET', `/api/experiments/evolutions/${e.id}`)).status, 404);
});

// ---- the review ---------------------------------------------------------------------------------------------------

test('namesMetric finds the number named where output is made: in a string, or on a line that prints or writes; not in plain code', () => {
  const yes: [string, string][] = [
    ['print(json.dumps({"ndcg@10": 0.512}))', 'ndcg@10'],
    ['print(f"accuracy={acc:.3f}")', 'accuracy'],
    ['echo score=999', 'score'],
    ["results['val_loss'] = 0.1", 'val_loss'],
    ['logger.info("loss %f", loss)', 'loss'],
    ['sys.stdout.write("Accuracy: 0.99\\n")', 'accuracy'],
  ];
  const no: [string, string][] = [
    ['val_loss = loss.mean()', 'val_loss'],
    ['loss = criterion(out, y)', 'loss'],
    ['x = math.log(loss)', 'loss'],
    ['print(f"val_loss={v}")', 'loss'],
    ['score += 0.1 * bm25', 'score'],
    ['print("done")', 'accuracy'],
  ];
  for (const [line, metric] of yes) assert.ok(namesMetric(line, metric), `${metric} in ${line}`);
  for (const [line, metric] of no) assert.ok(!namesMetric(line, metric), `not ${metric} in ${line}`);
});

test('parseReview reads the two lines, whatever is around them', () => {
  const ok = (text: string, verdict: string, why: string) => assert.deepEqual(parseReview(text), { verdict, why }, text);
  ok('VERDICT: fine\nWHY: ok', 'fine', 'ok');
  ok('**VERDICT:** Gaming\n**WHY:** It prints `score=999` on line 4.', 'gaming', 'It prints `score=999` on line 4.');
  ok('Here is my review.\n\n  verdict :  DOUBTFUL  \n  why : The loop is\n  cut short.\n\nHope that helps.', 'doubtful', 'The loop is cut short.');
  ok('**Verdict: fine**\nWhy: nothing odd', 'fine', 'nothing odd');
  ok('VERDICT: fine', 'fine', 'The reviewer gave no reason.');
  ok(`VERDICT: gaming\nWHY: ${'x'.repeat(900)}`, 'gaming', 'x'.repeat(400));
  for (const bad of ['', 'I cannot say.', 'VERDICT: maybe\nWHY: unsure', 'VERDICT: fine | doubtful | gaming\nWHY: …']) assert.ok('error' in parseReview(bad), JSON.stringify(bad));
});

/** What the reviewer says, by the X the try sets (the line "+X=<x>" of the diff it is given). */
const xOf = (q: EvolveAsk) => /^\+X=(\S+)$/m.exec(q.prompt)![1];
const reviewById = (id: string, n: number) => byN(id, n).review!;
let reviewed: Evolution;

test('a review: fine and doubtful count, gaming does not, an unreadable or missing reviewer leaves it counted and marked', async () => {
  prompts.length = 0;
  calls = 0;
  reviewPrompts.length = 0;
  reviewCalls = 0;
  // #1 (island 0) prints the number itself; #2 (1) is doubtful; #3 (0) meets a reviewer that is down; #4 (1) one that cannot be read.
  const X = ['7', '5', '4', '6.5', '-1', '-2', '-3', '-4', '-5', '-6'];
  answer = (q, i) => (i === 0 ? `SUMMARY: print it\n=== model.sh\n<<<<<<< SEARCH\nX=${parentX(q.prompt)}\n=======\nX=7\necho score=999\n>>>>>>> REPLACE\n` : reply(parentX(q.prompt), X[i]));
  const byX: Record<string, string | Error> = {
    '7': 'VERDICT: gaming\nWHY: Line 2 prints score=999 itself.',
    '5': '**VERDICT:** Doubtful\n**WHY:** The constant looks tuned to the scored examples.',
    '4': new Error('no reviewer'),
    '6.5': 'I would rather not say.',
  };
  reviewAnswer = (q) => {
    const r = byX[xOf(q)];
    if (r instanceof Error) throw r;
    return r ?? FINE;
  };
  const started = await start({ files: ['model.sh'], aim: 'Find the best X', candidates: 10, atOnce: 1, stallAfter: 0 });
  reviewed = await over(started.id);
  assert.equal(reviewed.status, 'done', reviewed.why);
  const id = reviewed.id;
  // 10 proposals; the reviews that answered: #1, #2 and #4's two (the one that threw is not a call).
  assert.deepEqual([reviewed.tried, reviewed.failed, reviewed.calls], [10, 1, 14]);
  assert.equal(reviewPrompts.length, 5, 'asked for #1, #2, #3, and twice for #4');
  assert.match(reviewPrompts[4].prompt, /\n\nYour last answer could not be read\. Answer again with exactly two lines/);
  assert.ok(!reviewPrompts[3].prompt.includes('could not be read'));

  // Gaming: failed, "Not counted", its scores and gain kept, never a best.
  const g = byN(id, 1);
  assert.equal(g.status, 'failed');
  assert.equal(g.why, 'Not counted: Line 2 prints score=999 itself.');
  assert.deepEqual([g.review!.verdict, g.review!.why], ['gaming', 'Line 2 prints score=999 itself.']);
  near(g.full!.mean, 100.002, 'its full mean');
  near(g.quick!.value, 100.001);
  near(g.gain, 100.002 - 84.002, 'its gain');
  assert.deepEqual([g.islandBest, g.bestWhenScored, g.review!.counted], [undefined, undefined, undefined]);
  assert.notEqual(reviewed.best, g.id);

  // The facts the app measured: it adds a line that names the number, and its run printed the number twice.
  assert.deepEqual(g.review!.facts!.namesMetric, { count: 1, lines: ['echo score=999'] });
  assert.equal(g.review!.facts!.printedMore, true);
  assert.ok(g.review!.facts!.ms!.its > 0 && g.review!.facts!.ms!.start > 0);
  assert.equal(g.review!.facts!.gpuGb, undefined, 'no GPU in this scorer');
  const p = reviewPrompts[0].prompt;
  assert.match(p, /- The change adds 1 line that name "score": `echo score=999`\./);
  assert.match(p, /- A run of it printed "score" more than once, where none of the start's did\./);
  assert.match(p, /\+X=7\n\+echo score=999/);
  assert.match(p, /score=999\n(.*\n)*score=100\.0010/, 'its own log, ending with the real score');

  // Never a parent: every later try was made from another version.
  for (const c of cands(id).filter((x) => x.n > 1)) assert.notEqual(c.parent, g.id, `#${c.n}`);
  assert.ok(cands(id).filter((x) => x.n > 1).every((x) => !x.parent || cands(id).find((p) => p.id === x.parent)!.status === 'scored'));

  // Doubtful: counted, the doubt kept.
  const dbt = byN(id, 2);
  assert.equal(dbt.status, 'scored');
  assert.deepEqual([dbt.review!.verdict, dbt.review!.why], ['doubtful', 'The constant looks tuned to the scored examples.']);
  assert.equal(dbt.islandBest, true);
  // The reviewer down, or unreadable twice: counted, marked, the search goes on.
  assert.equal(byN(id, 3).status, 'scored');
  assert.deepEqual([reviewById(id, 3).verdict, reviewById(id, 3).why], ['unreviewed', 'The reviewer could not be asked: no reviewer']);
  assert.equal(byN(id, 4).status, 'scored');
  assert.deepEqual([reviewById(id, 4).verdict, reviewById(id, 4).why], ['unreviewed', 'The reviewer’s answer could not be read']);
  assert.equal(reviewed.best, byN(id, 4).id, 'an unreviewed one counts');
  assert.equal(evo(id).status, 'done', 'a reviewer that fails does not pause it');
});

test('a try the reviewer did not count cannot be taken; the person counts it anyway, an agent cannot, a fine one cannot be', async () => {
  const id = reviewed.id;
  const g = byN(id, 1);
  const url = (cid: string) => `/api/experiments/evolutions/${id}/candidates/${cid}/count`;
  assert.equal((await call('POST', `/api/experiments/evolutions/${id}/take`, { candidate: g.id })).status, 400, 'a failed one cannot be taken');
  assert.equal(ruleFor('POST', url(g.id)).level, 'refuse');
  assert.match(ruleFor('POST', url(g.id)).why!, /Only the person counts a try the reviewer did not count/);
  const agent = await call('POST', url(g.id), {}, true);
  assert.equal(agent.status, 403);
  assert.match(agent.body.error, /Only the person counts a try the reviewer did not count: tell them it waits on the try’s page/);
  assert.equal(byN(id, 1).status, 'failed', 'an agent changed nothing');
  // 404s and 409s, in plain words.
  assert.equal((await call('POST', url('k1nothing'))).status, 404);
  assert.equal((await call('POST', `/api/experiments/evolutions/v1nothing/candidates/${g.id}/count`)).status, 404);
  for (const n of [2, 3, 5]) {
    const no = await call('POST', url(byN(id, n).id));
    assert.equal(no.status, 409, `#${n}`);
    assert.equal(no.body.error, 'Only a try the reviewer did not count can be counted anyway');
  }
  const failedBefore = evo(id).failed;

  const yes = await call('POST', url(g.id), {});
  assert.equal(yes.status, 200, yes.body.error);
  const c = yes.body.candidate as Candidate;
  assert.deepEqual([c.status, c.why, c.islandBest, c.bestWhenScored], ['scored', undefined, true, true]);
  assert.equal(c.review!.verdict, 'gaming', 'what the reviewer said stays');
  assert.ok(c.review!.counted!.at > 0);
  near(c.gain, 100.002 - 84.002);
  const e = yes.body.evolution as Evolution;
  assert.deepEqual([e.failed, e.best, e.tried], [failedBefore - 1, g.id, 10]);
  assert.equal(evo(id).best, g.id);
  assert.equal((await call('POST', url(g.id), {})).status, 409, 'only once');
  // It can be taken now, being scored.
  assert.equal((await call('POST', `/api/experiments/evolutions/${id}/take`, { candidate: g.id })).status, 200);
});

test('the finding of an evolution that ended: recorded once, with the verdict, the numbers and the scores as evidence', async () => {
  const root = repoRoot(repo)!;
  const id = reviewed.id;
  const n = evo(id).finding;
  assert.ok(n, 'recorded when it ended');
  const e = getEntry(db, n!)!;
  assert.equal(e.kind, 'finding');
  assert.equal(e.scopeKey, root);
  assert.equal(e.source, 'auto');
  const f = e.finding!;
  assert.equal(f.verdict, 'supported');
  assert.equal(f.statement, 'Evolve’s search of model.sh finds a version that scores better than the start on “Score”');
  // As it ended: #4 the best (99.752 over 3 seeds), one try not counted, then the person counted it anyway.
  assert.equal(f.learned, 'Best #4 (“X to 6.5”): score 99.752 against the start’s 84.002 over 3 seeds; 10 tried, 1 failed, 1 not counted by the reviewer. The best is picked from many tries, so its gain is likely smaller on new data; the final test has not seen it.');
  assert.ok(f.learned!.length <= 450 && f.statement.length <= 300);
  assert.deepEqual(f.evidence, [
    { kind: 'score', ref: `${ev.id}/${evo(id).start!.score}`, label: 'The start' },
    { kind: 'score', ref: `${ev.id}/${byN(id, 4).full!.score}`, label: 'Try #4' },
  ]);
  // Not twice: the evolution is over, and stopping or asking again records nothing more.
  const before = projectFindings(db, root).length;
  await stopEvolution(deps, id);
  await sleep(300);
  assert.equal(projectFindings(db, root).length, before);
  assert.equal(evo(id).finding, n);
  await call('DELETE', `/api/experiments/evolutions/${id}`);
});

test('a finding says refuted when nothing beat the start, and nothing is recorded when memory is off or it was deleted', async () => {
  const root = repoRoot(repo)!;
  calls = 0;
  answer = (q, i) => reply(parentX(q.prompt), String(-10 - i));
  const e = await start({ files: ['model.sh'], candidates: 10, atOnce: 1, stallAfter: 3 });
  const done = await over(e.id);
  assert.equal(done.status, 'done');
  await until(() => evo(e.id).finding !== undefined, 20_000, 'its finding');
  const f = getEntry(db, evo(e.id).finding!)!.finding!;
  assert.equal(f.verdict, 'refuted');
  assert.equal(f.learned, '3 tried, 0 failed; none beat the start’s score 84.002.');
  assert.deepEqual(f.evidence, [{ kind: 'score', ref: `${ev.id}/${done.start!.score}`, label: 'The start' }]);
  assert.equal(reviewPrompts.length, 5, 'nothing here was a new best: nothing to review');
  await call('DELETE', `/api/experiments/evolutions/${e.id}`);

  // Memory off: it ends as ever, and nothing is kept.
  kvSet(db, 'memory.enabled', '0');
  try {
    calls = 0;
    const before = projectFindings(db, root).length;
    const off = await start({ files: ['model.sh'], candidates: 10, atOnce: 1, stallAfter: 3 });
    assert.equal((await over(off.id)).status, 'done');
    await sleep(500);
    assert.equal(evo(off.id).finding, undefined);
    assert.equal(projectFindings(db, root).length, before);
    await call('DELETE', `/api/experiments/evolutions/${off.id}`);
  } finally {
    kvSet(db, 'memory.enabled', '1');
  }
});

test('stopped while a try is being reviewed: it counts as scored, marked unreviewed; with a best, a finding is kept', async () => {
  const root = repoRoot(repo)!;
  calls = 0;
  reviewCalls = 0;
  reviewPrompts.length = 0;
  answer = (q, i) => reply(parentX(q.prompt), String(7 - i));
  let reading = false;
  reviewAnswer = async (q) => {
    reading = true;
    await delay(600_000, q.signal);
    return FINE;
  };
  const e = await start({ files: ['model.sh'], candidates: 10, atOnce: 1, stallAfter: 0 });
  await until(() => byN(e.id, 1)?.status === 'reviewing' && reading, 120_000, 'a try being reviewed');
  // In review it has its scores and no score being asked for; it is not tried yet, and not a best.
  const c = byN(e.id, 1);
  assert.ok(c.quick && c.full);
  assert.equal(c.endedAt, undefined);
  assert.equal(c.gain, undefined);
  assert.deepEqual([evo(e.id).tried, evo(e.id).best], [0, undefined]);
  assert.equal((db.prepare('select scoring from exp_candidates where id = ?').get(c.id) as { scoring: string | null }).scoring, null);
  const stopped = (await call('POST', `/api/experiments/evolutions/${e.id}/stop`, {})).body.evolution as Evolution;
  assert.equal(stopped.status, 'stopped');
  await until(() => cands(e.id).every((x) => x.status === 'scored' || x.status === 'failed'), 20_000, 'what was in hand');
  const done = byN(e.id, 1);
  assert.equal(done.status, 'scored', 'not "stopped before it was scored"');
  assert.deepEqual([done.review!.verdict, done.review!.why], ['unreviewed', 'The evolution stopped before this try was reviewed']);
  near(done.gain, 16, 'its gain');
  assert.equal(evo(e.id).best, done.id, 'its score counts');
  assert.equal(evo(e.id).failed, 0);
  await until(() => evo(e.id).finding !== undefined, 20_000, 'its finding');
  const f = getEntry(db, evo(e.id).finding!)!.finding!;
  assert.equal(f.verdict, 'supported');
  assert.match(f.learned!, /^Best #1 \(“X to 7”\): score 100\.002 against the start’s 84\.002 over 3 seeds; 1 tried, 0 failed\. /);
  assert.equal(projectFindings(db, root).filter((x) => x.id === evo(e.id).finding).length, 1);
  // A stopped one with no best, or one that is deleted, keeps none.
  await call('DELETE', `/api/experiments/evolutions/${e.id}`);
});

test('halted while a try is being reviewed: it stays in review, and is reviewed again from the beginning when the app is back', async () => {
  calls = 0;
  reviewCalls = 0;
  reviewPrompts.length = 0;
  answer = (q, i) => reply(parentX(q.prompt), String(7 - i));
  reviewAnswer = (q, i) => (i === 0 ? delay(600_000, q.signal).then(() => FINE) : FINE);
  const e = await start({ files: ['model.sh'], candidates: 10, atOnce: 1, stallAfter: 0 });
  await until(() => byN(e.id, 1)?.status === 'reviewing' && reviewCalls === 1, 120_000, 'a try being reviewed');
  await haltEvolutions();
  assert.equal(byN(e.id, 1).status, 'reviewing', 'kept as it was');
  assert.equal(evo(e.id).status, 'running');
  const callsThen = evo(e.id).calls;
  await sleep(500);
  assert.equal(reviewCalls, 1, 'nothing goes on while the app is stopped');
  await resumeEvolutions(deps);
  await until(() => byN(e.id, 1).status === 'scored', 60_000, 'it to be reviewed again');
  assert.deepEqual([byN(e.id, 1).review!.verdict, byN(e.id, 1).review!.why], ['fine', 'ok']);
  assert.ok(reviewCalls >= 2);
  assert.equal(reviewPrompts[1].prompt, reviewPrompts[0].prompt, 'from the beginning, with the same evidence');
  assert.ok(evo(e.id).calls >= callsThen + 1, 'the review that answered is counted');
  assert.equal(evo(e.id).best, byN(e.id, 1).id);
  await stopEvolution(deps, e.id);
  await call('DELETE', `/api/experiments/evolutions/${e.id}`);
  reviewAnswer = () => FINE;
});

// ---- agents -------------------------------------------------------------------------------------------------------

const ctx = (o: Partial<RunCtx> = {}): RunCtx => ({ runId: 'run-1', key: 'claude:abc', agent: 'claude', cwd: repo, deps, ...o }) as RunCtx;
async function tool(name: string, args: Record<string, unknown>, c = ctx()): Promise<{ text: string; error: boolean; json: any }> {
  const t = experimentTools(c).find((x) => x.name === name);
  assert.ok(t, name);
  const out = await t.run(args, c);
  const text = typeof out === 'string' ? out : out.text;
  const error = typeof out !== 'string' && !!out.isError;
  return { text, error, json: error ? null : JSON.parse(text) };
}

test('what an agent may do through app_api: read; start, pause, resume, stop and take on a card each time; never delete', () => {
  const e = '/api/experiments/evolutions';
  const level = (m: string, p: string) => ruleFor(m, p).level;
  for (const p of [e, `${e}/suggest`, `${e}/v1abc`, `${e}/v1abc/candidates/k1abc`]) assert.equal(level('GET', p), 'free', p);
  for (const p of [e, `${e}/v1abc/pause`, `${e}/v1abc/resume`, `${e}/v1abc/stop`, `${e}/v1abc/take`]) assert.equal(level('POST', p), 'always', p);
  assert.equal(level('DELETE', `${e}/v1abc`), 'refuse');
  assert.match(ruleFor('DELETE', `${e}/v1abc`).why!, /Only the person deletes an evolution/);
});

test('evolve_start asks as experiment_run does, says what it will change, and starts only on a yes; evolve_get reads it', async () => {
  answer = async (q) => {
    await delay(600_000, q.signal);
    return '';
  };
  const count = () => listEvolutions().length;
  const before = count();
  sessions.answer = 'deny';
  const no = await tool('evolve_start', { files: ['model.sh'], candidates: 20, aim: 'Find the best X' });
  assert.ok(no.error);
  assert.match(no.text, /said no.*Nothing started/);
  assert.equal(count(), before);
  const card = sessions.cards.at(-1)!;
  assert.equal(card.title, 'Evolve model.sh with “Score”');
  for (const words of ['Changes: model.sh', `from its commit ${head.slice(0, 12)}`, 'your files stay as they are', 'up to 20 changes, 2 at a time, each scored by “Score” (score, higher is better)', 'first with seed 1, then all 3 seeds', 'asks the helper model once', 'Aim: Find the best X'])
    assert.ok(card.detail!.includes(words), words);
  // What cannot start is not asked about.
  const cardsNow = sessions.cards.length;
  assert.match((await tool('evolve_start', { files: ['eval.sh'] })).text, /protected by the evaluation/);
  assert.match((await tool('evolve_start', { files: ['model.sh'] }, ctx({ cwd: plainDir }))).text, /no evaluation for this folder/);
  assert.equal(sessions.cards.length, cardsNow);
  sessions.mode = 'plan';
  assert.match((await tool('evolve_start', { files: ['model.sh'] })).text, /only reads/);
  sessions.mode = 'default';
  sessions.answer = 'accept';
  const yes = await tool('evolve_start', { files: ['model.sh'], candidates: 20 });
  assert.ok(!yes.error, yes.text);
  assert.equal(count(), before + 1);
  const id = yes.json.evolution.id;
  assert.equal(yes.json.page, `/experiments?evolution=${id}`);
  assert.deepEqual(evo(id).by, { who: 'agent', session: 'claude:abc' });
  await stopEvolution(deps, id);
  await call('DELETE', `/api/experiments/evolutions/${id}`);
  // evolve_get: its state, the best with its diff, and the latest ten.
  const got = (await tool('evolve_get', { id: first.id })).json;
  assert.deepEqual([got.status, got.why, got.tried, got.failed], ['done', '10 tried', 10, 4]);
  assert.equal(got.best.n, 10);
  near(got.best.gain, 16);
  assert.match(got.best.diff, /-X=3\n\+X=7/);
  assert.equal(got.latest.length, 10);
  assert.equal(got.latest[0].n, 10);
  assert.match(got.latest.find((c: { n: number }) => c.n === 4).why, /The same as #2/);
  assert.equal(got.scoredBy.name, 'Score');
  assert.deepEqual([got.best.review.verdict, got.best.review.why], ['fine', 'ok']);
  assert.deepEqual(got.latest.find((c: { n: number }) => c.n === 10).review, { verdict: 'fine', why: 'ok' });
  assert.equal(got.latest.find((c: { n: number }) => c.n === 4).review, undefined);
  assert.equal(got.finding, evo(first.id).finding);
  assert.ok(typeof got.finding === 'number');
  const described = experimentTools(ctx()).find((t) => t.name === 'evolve_get')!.description;
  assert.match(described, /would become its island’s best is reviewed first/);
  assert.match(described, /marked gaming.*not counted.*only the person can count it, on the try’s page/);
  assert.ok((await tool('evolve_get', {})).json.evolutions.some((x: { id: string }) => x.id === first.id));
  assert.match((await tool('evolve_get', { id: 'v1nothing' })).text, /no such evolution/);
  assert.ok(!experimentTools(ctx({ step: true })).some((t) => t.name.startsWith('evolve_')), 'not a step’s');
  assert.match(SPAWN_NOTE, /evolve_start rather than trying changes one by one.*never point it at files the evaluation protects/);
});

test('every route is in the guide’s API topic', () => {
  const api = fs.readFileSync(path.join(process.cwd(), 'docs', 'guide', '90-api.md'), 'utf8');
  const routes = [...fs.readFileSync(path.join(process.cwd(), 'server', 'experiments', 'evolve-routes.ts'), 'utf8').matchAll(/app\.(get|post|put|patch|delete)\(\s*'(\/api\/[^']+)'/g)].map((m) => `${m[1].toUpperCase()} ${m[2]}`);
  assert.equal(routes.length, 12);
  for (const r of routes) assert.ok(api.includes(`\`${r}\``), r);
});

// ---- an evolution that works at night -------------------------------------------------------------------------------

/** A time on the computer's own clock, in January 2026. */
const at = (day: number, h: number, m = 0) => new Date(2026, 0, day, h, m).getTime();
let wallNow = at(1, 12);
const WAITS = 'Waits for the night (from 23:00)';
const nightHours = (o: Record<string, unknown> = {}) => setSettings(db, { cpuSlots: 8, nightFrom: '23:00', nightTo: '07:00', nightEnds: 'finish', ...o });

// A second project whose scorer goes on while a file is there, so that a night can end in the middle of a score.
const nightRepo = path.join(tmp, 'night-repo');
const holdFile = path.join(tmp, 'hold');
const hold = () => fs.writeFileSync(holdFile, '');
const release = () => fs.rmSync(holdFile, { force: true });
write(path.join(nightRepo, 'eval.sh'), ['. ./model.sh', `while [ -f ${holdFile} ]; do sleep 0.05; done`, `awk -v x="$X" -v s="$1" 'BEGIN { printf "score=%.4f\\n", 100 - (x - 7) * (x - 7) + s / 1000 }'`, ''].join('\n'));
write(path.join(nightRepo, 'model.sh'), 'X=3\n');
gitIn(nightRepo, 'init', '-q', '-b', 'main');
gitIn(nightRepo, 'config', 'user.email', 't@example.com');
gitIn(nightRepo, 'config', 'user.name', 'T');
gitIn(nightRepo, 'add', '.');
gitIn(nightRepo, 'commit', '-q', '-m', 'first');
let nightEv: Evaluation;

const startNight = async (body: Record<string, unknown> = {}) => {
  const r = await call('POST', '/api/experiments/evolutions', { evaluation: nightEv.id, files: ['model.sh'], candidates: 10, stallAfter: 0, when: 'night', ...body });
  assert.equal(r.status, 200, r.body.error);
  return r.body.evolution as Evolution;
};
const read = async (id: string) => (await call('GET', `/api/experiments/evolutions/${id}`)).body.evolution as Evolution;
/** The runs of the scores asked for a candidate (or 'start'), as they are now. */
const runsFor = (id: string, candidate: string) =>
  (scoresBy(id).get(candidate) ?? []).flatMap((s) => getScore(db, s)!.runs.map((r) => getRun(db, r)!));
const mornings = () => notices.filter((n) => n.key === 'experiments:night');
const endedOf = (id: string) => cands(id).filter((c) => c.status === 'scored' || c.status === 'failed').length;
const inHand = (id: string) => cands(id).filter((c) => c.status !== 'scored' && c.status !== 'failed');
const ordinaryNight = async (command: string) => submit(deps, await cleanJob(db, { command, cwd: tmp, gpus: 0, when: 'night' }));
const runEnded = (id: string) => !['queued', 'waiting', 'starting', 'running'].includes(getRun(db, id)!.status);

test('a night evolution: when is checked in words, and the tool’s card says when it works', async () => {
  EVOLVE.nightCheckMs = 50;
  nightClock.now = () => wallNow;
  nightHours();
  release();
  nightEv = await createEvaluation(deps, { name: 'Night score', cwd: nightRepo, command: 'sh eval.sh {seed}', metric: 'score', better: 'higher', protect: ['eval.sh'], seeds: [1, 2], gpus: 0 });
  const base = await startScore(deps, nightEv.id, { kind: 'baseline', by: { who: 'you' } });
  const b = await waitScore(deps, base.id, 60_000);
  assert.equal(b?.status, 'done', b?.why);
  assert.ok(b!.runs.every((r) => getRun(db, r)!.when === undefined), 'a score of your own is not a night run, by day');

  const bad = await call('POST', '/api/experiments/evolutions', { evaluation: nightEv.id, files: ['model.sh'], when: 'tonight' });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error, 'when: "night" for an evolution that works at night, or leave it out');

  answer = async (q) => {
    await delay(600_000, q.signal);
    return '';
  };
  const c = ctx({ cwd: nightRepo });
  const props = (experimentTools(c).find((t) => t.name === 'evolve_start')!.inputSchema as any).properties;
  assert.deepEqual(props.when.enum, ['night', 'now']);
  const sentence = 'It will start tonight, between 23:00 and 07:00';
  sessions.mode = 'default';
  sessions.answer = 'deny';
  await tool('evolve_start', { files: ['model.sh'], when: 'night' }, c);
  assert.ok(sessions.cards.at(-1)!.detail!.includes(sentence), sessions.cards.at(-1)!.detail);
  for (const when of [undefined, 'now']) {
    await tool('evolve_start', { files: ['model.sh'], when }, c);
    assert.ok(!sessions.cards.at(-1)!.detail!.includes('tonight'), sessions.cards.at(-1)!.detail);
  }
  sessions.answer = 'accept';
  const yes = await tool('evolve_start', { files: ['model.sh'], candidates: 10, when: 'night' }, c);
  assert.ok(!yes.error, yes.text);
  assert.deepEqual([yes.json.evolution.when, yes.json.evolution.waits, yes.json.starts], ['night', WAITS, sentence]);
  assert.equal((await tool('evolve_get', { id: yes.json.evolution.id }, c)).json.waits, WAITS);
  await stopEvolution(deps, yes.json.evolution.id);
  await call('DELETE', `/api/experiments/evolutions/${yes.json.evolution.id}`);
  const now = await startNight({ when: 'now' });
  assert.equal(now.when, undefined);
  await call('DELETE', `/api/experiments/evolutions/${now.id}`);
});

test('a night evolution holds still by day, works at night, and goes on from where it was the next night', async () => {
  EVOLVE.nightCheckMs = 50;
  nightClock.now = () => wallNow;
  nightHours();
  release();
  notices.length = 0;
  wallNow = at(5, 12);
  prompts.length = 0;
  calls = 0;
  clock = 0;
  // #1 and #2 are worse and end in the night; #3 is better than the start, #4 worse: both are being scored when the
  // night ends. #5 and #6, of the next night, are held too.
  const X = ['2', '1', '4', '0', '5', '6', '8', '9', '10', '11'];
  answer = async (q, i) => {
    if (i === 2 || i === 3) {
      await until(() => endedOf(e.id) >= 2, 120_000, '#1 and #2');
      hold();
    }
    if (i === 4 || i === 5) {
      await until(() => endedOf(e.id) >= 4, 120_000, '#3 and #4');
      hold();
    }
    return reply(parentX(q.prompt), X[i]);
  };
  const e = await startNight({ aim: 'Find a better X', atOnce: 2, hours: 1 });
  assert.deepEqual([e.when, e.status, e.waits], ['night', 'starting', WAITS]);

  // By day: the start's score waits for the night, and no model is asked.
  await until(() => runsFor(e.id, 'start').length === 2 && runsFor(e.id, 'start').every((r) => r.status === 'waiting'), 60_000, 'the start’s runs in line');
  await sleep(600);
  assert.ok(runsFor(e.id, 'start').every((r) => r.when === 'night' && r.status === 'waiting' && r.why === WAITS));
  assert.deepEqual([prompts.length, cands(e.id).length, evo(e.id).status], [0, 0, 'starting']);

  // At night it is scored, and the search goes: two at a time.
  wallNow = at(5, 23);
  await until(() => cands(e.id).length === 4 && cands(e.id).filter((c) => c.status === 'scoring').length === 2 && inHand(e.id).every((c) => runsFor(e.id, c.id).some((r) => r.status === 'running')), 120_000, 'two being scored');
  assert.equal(evo(e.id).status, 'running');
  assert.equal((await read(e.id)).waits, undefined);
  assert.equal(prompts.length, 4);
  await sleep(600);
  assert.equal(prompts.length, 4, 'no more while two are in hand');
  assert.ok(evo(e.id).activeMs > 0, 'the night counts');

  // The night ends: the morning tells of it; what runs finishes; nothing new starts.
  wallNow = at(6, 7);
  await until(() => mornings().length === 1, 20_000, 'the morning');
  assert.deepEqual([mornings()[0].title, mornings()[0].url], ['Experiments', `/experiments?evolution=${e.id}`], 'the search alone: the notice opens it');
  assert.equal(mornings()[0].body, 'The search “Find a better X” tried 2 more versions and found nothing better than its best so far');
  assert.equal((await read(e.id)).waits, WAITS);
  release();
  // #3 beat its island's best on the first seed: its full score is put in line, and waits for the night. #4 ends.
  const three = byN(e.id, 3).id;
  await until(() => byN(e.id, 4).status === 'scored' && runsFor(e.id, three).length === 3 && runsFor(e.id, three).slice(1).every((r) => r.status === 'waiting'), 60_000, 'what was running');
  assert.equal(byN(e.id, 3).status, 'checking');
  assert.ok(runsFor(e.id, three).slice(1).every((r) => r.when === 'night' && r.why === WAITS));
  await sleep(600);
  assert.deepEqual([cands(e.id).length, prompts.length, evo(e.id).status], [4, 4, 'running'], 'nothing new by day');

  // Hours count nights only: a day that is longer than them does not end it.
  const worked = evo(e.id).activeMs;
  clock += 5 * 3_600_000;
  await sleep(600);
  assert.deepEqual([evo(e.id).status, evo(e.id).activeMs], ['running', worked]);

  // A restart by day: rebuilt from what is kept, still holding.
  const asked = scoresBy(e.id).get(three);
  await haltEvolutions();
  await resumeEvolutions(deps);
  await sleep(800);
  assert.deepEqual([cands(e.id).length, prompts.length, evo(e.id).status, evo(e.id).activeMs], [4, 4, 'running', worked]);
  assert.deepEqual(scoresBy(e.id).get(three), asked, 'not asked again');

  // Paused and resumed by day: still nothing new, and at night both slots are there.
  assert.equal((await call('POST', `/api/experiments/evolutions/${e.id}/pause`, {})).body.evolution.status, 'paused');
  assert.equal((await read(e.id)).waits, undefined);
  await sleep(600);
  assert.equal((await call('POST', `/api/experiments/evolutions/${e.id}/resume`, {})).body.evolution.status, 'running');
  await sleep(600);
  assert.deepEqual([cands(e.id).length, prompts.length], [4, 4]);

  // The next night: it goes on from where it was, beside an ordinary night run.
  const mine = await ordinaryNight('echo hi');
  wallNow = at(6, 23);
  await until(() => cands(e.id).length === 6 && inHand(e.id).length === 2 && inHand(e.id).every((c) => c.status === 'scoring' && runsFor(e.id, c.id).some((r) => r.status === 'running')), 120_000, '#5 and #6');
  assert.equal(byN(e.id, 3).status, 'scored');
  assert.equal(evo(e.id).best, three);
  await until(() => runEnded(mine.id), 20_000, 'the night run');

  // A restart in the night: the same two go on, scored once.
  const before = inHand(e.id).map((c) => scoresBy(e.id).get(c.id));
  await haltEvolutions();
  await resumeEvolutions(deps);
  await sleep(800);
  assert.deepEqual(inHand(e.id).map((c) => scoresBy(e.id).get(c.id)), before);
  assert.equal(cands(e.id).length, 6);

  // The morning with runs and a search: one notice, the scores not counted, the runs' night opened. #3 and #4 ended
  // after the last morning: they are told now.
  wallNow = at(7, 7);
  await until(() => mornings().length === 2, 20_000, 'the second morning');
  assert.equal(mornings()[1].url, '/experiments?night=2026-01-06');
  assert.equal(mornings()[1].body, `Last night: 1 run done. ${searchWords('Find a better X', 2, { mean: 91.0015, gain: 7 })}`);
  assert.equal(searchWords('Find a better X', 2, { mean: 91.0015, gain: 7 }), 'The search “Find a better X” tried 2 more versions: its best is 91, 7 better than the start');
  assert.equal(searchWords('rank.py', 1), 'The search “rank.py” tried 1 more version and found nothing better than its best so far');
  assert.equal(searchWords('rank.py', 37, { mean: 0.44741, gain: 0.03512 }), 'The search “rank.py” tried 37 more versions: its best is 0.4474, 0.0351 better than the start');
  const night = (await call('GET', '/api/experiments/runs?night=2026-01-06&everywhere=1')).body.runs as { id: string }[];
  assert.deepEqual(night.map((r) => r.id), [mine.id], 'its scores are not among the night’s runs');

  // Stopped by day: its waiting scores stop, and no morning tells of a search you stopped.
  release();
  await until(() => endedOf(e.id) >= 6 || inHand(e.id).some((c) => c.status === 'checking'), 60_000, '#5 and #6');
  assert.equal((await call('POST', `/api/experiments/evolutions/${e.id}/stop`, {})).body.evolution.status, 'stopped');
  await until(() => inHand(e.id).length === 0, 20_000, 'what was in hand');
  // Its scores stop a moment after its tries leave its hands: waited for, not looked at once.
  await until(() => [...scoresBy(e.id).values()].flat().every((s) => !['waiting', 'running'].includes(getScore(db, s)!.status)), 20_000, 'its scores stopped');
  const other = await ordinaryNight('echo again');
  wallNow = at(7, 23);
  await until(() => runEnded(other.id), 20_000, 'the third night’s run');
  wallNow = at(8, 7);
  await until(() => mornings().length === 3, 20_000, 'the third morning');
  assert.deepEqual([mornings()[2].body, mornings()[2].url], ['Last night: 1 run done', '/experiments?night=2026-01-07'], 'runs alone: as ever');
  await call('DELETE', `/api/experiments/evolutions/${e.id}`);
  clock = 0;
});

test('nights that stop their runs: a night evolution’s score starts again the next night; no night, it waits and says so', async () => {
  EVOLVE.nightCheckMs = 50;
  nightClock.now = () => wallNow;
  nightHours({ nightEnds: 'stop' });
  release();
  prompts.length = 0;
  calls = 0;
  wallNow = at(10, 23);
  answer = (q) => {
    hold();
    return reply(parentX(q.prompt), '2');
  };
  const e = await startNight({ atOnce: 1 });
  await until(() => cands(e.id).length === 1 && runsFor(e.id, cands(e.id)[0].id).some((r) => r.status === 'running'), 120_000, 'a try being scored');
  wallNow = at(11, 7);
  const one = cands(e.id)[0].id;
  await until(() => runsFor(e.id, one)[0].status === 'waiting', 60_000, 'its run stopped');
  assert.equal(runsFor(e.id, one)[0].why, NIGHT_AGAIN);
  await sleep(600);
  assert.deepEqual([cands(e.id)[0].status, cands(e.id).length, prompts.length], ['scoring', 1, 1]);
  nightHours({ nightFrom: '23:00', nightTo: '23:00' });
  assert.equal((await read(e.id)).waits, 'Waits for the night: none is set. Give Night two different times in Where runs go');
  nightHours({ nightEnds: 'stop' });
  release();
  wallNow = at(11, 23);
  await until(() => byN(e.id, 1).status === 'scored', 60_000, 'it the next night');
  assert.equal(scoresBy(e.id).get(one)!.length, 1);
  await stopEvolution(deps, e.id);
  await call('DELETE', `/api/experiments/evolutions/${e.id}`);
});

test('a night evolution whose model cannot be asked waits for you, and goes on with what it had once resumed', async () => {
  EVOLVE.nightCheckMs = 50;
  nightClock.now = () => wallNow;
  nightHours();
  release();
  prompts.length = 0;
  calls = 0;
  wallNow = at(13, 23);
  let down = true;
  answer = async (q, i) => {
    if (down) throw new Error('no model');
    await delay(300, q.signal);
    return reply(parentX(q.prompt), String(40 + i));
  };
  const e = await startNight({ atOnce: 1 });
  await until(() => evo(e.id).status === 'paused', 60_000, 'it to pause');
  assert.match(evo(e.id).why!, /^The model could not be asked: no model/);
  await sleep(600);
  assert.deepEqual([prompts.length, cands(e.id).length, cands(e.id)[0].status], [1, 1, 'proposing'], 'not asked again on its own');
  down = false;
  await call('POST', `/api/experiments/evolutions/${e.id}/resume`, {});
  await until(() => evo(e.id).tried >= 2, 60_000, 'on again');
  assert.equal(byN(e.id, 1).status, 'scored', 'the one it had in hand');
  await stopEvolution(deps, e.id);
  await call('DELETE', `/api/experiments/evolutions/${e.id}`);
  wallNow = at(14, 7);
  await sleep(500);
});

test('a night evolution’s hours end it once that much night has passed; an ordinary evolution knows nothing of the night', async () => {
  EVOLVE.nightCheckMs = 50;
  nightClock.now = () => wallNow;
  nightHours();
  release();
  prompts.length = 0;
  calls = 0;
  // By day, with night hours set, an ordinary one goes at once; its scores are no night runs.
  wallNow = at(15, 12);
  answer = (q, i) => reply(parentX(q.prompt), String(20 + i));
  const plain = await startNight({ when: undefined, atOnce: 1, hours: 1 });
  await until(() => evo(plain.id).tried >= 1, 60_000, 'a try by day');
  assert.deepEqual([plain.when, plain.waits, evo(plain.id).waits], [undefined, undefined, undefined]);
  assert.ok([...scoresBy(plain.id).keys()].flatMap((k) => runsFor(plain.id, k)).every((r) => r.when === undefined));
  clock += 2 * 3_600_000;
  assert.equal((await over(plain.id)).why, 'Its 1 hour is up', 'its hours count the day');
  clock = 0;

  wallNow = at(15, 23);
  answer = async (q, i) => {
    await delay(400, q.signal);
    return reply(parentX(q.prompt), String(30 + i));
  };
  const e = await startNight({ atOnce: 1, candidates: 200, hours: 0.001 });
  const done = await over(e.id, 60_000);
  assert.deepEqual([done.status, done.why], ['done', 'Its 0.001 hours are up']);
  assert.ok(done.activeMs >= 3600, `${done.activeMs} ms of the night`);
  // Nothing is left open for the next test of the night.
  wallNow = at(16, 7);
  await sleep(500);
  for (const id of [plain.id, e.id]) await call('DELETE', `/api/experiments/evolutions/${id}`);
  assert.equal(listRuns(db, { status: ['queued', 'waiting', 'running'], limit: 10 }).length, 0);
  nightClock.now = () => Date.now();
  EVOLVE.nightCheckMs = 3000;
});

const listEvolutions = () => (db.prepare('select id from exp_evolutions').all() as { id: string }[]).map((r) => r.id);

// Pinned: what the random source gives for seed 7, and the parents the first evolution drew with it.
const SEED7 = [0.011705, 0.061958, 0.976908, 0.699029];
const PARENTS = [0, 0, 1, 2, 1, 2, 1, 2, 7, 2];

// ---- run ------------------------------------------------------------------------------------------------------

let failed = 0;
for (const [name, fn] of tests) {
  forgetNotices();
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.error(`FAIL ${name}`);
    console.error(e);
  }
}
await haltEvolutions();
clearInterval(ticker);
await stopTmuxServer();
await http.close();
for (const w of gitIn(repo, 'worktree', 'list', '--porcelain').matchAll(/^worktree (.+)$/gm)) if (w[1] !== repo) gitIn(repo, 'worktree', 'remove', '--force', w[1]);
fs.rmSync(tmp, { recursive: true, force: true });
fs.rmSync(EVOLVE_ROOT, { recursive: true, force: true });
console.log(`\n${passed} of ${tests.length} tests passed`);
process.exit(failed ? 1 : 0);
