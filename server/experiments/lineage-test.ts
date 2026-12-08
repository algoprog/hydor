// Checks for experiments built on one another: storing a parent, what it changes and what it showed (an existing
// parent, no loops, the lengths), who may set them (agents, the person's route, never the helper), the gain of a
// finished run over its parent (which way is better, the best run as the reference, runs put aside, seeds), and the
// line a session is told when a run ends. Records are put in directly: no job runs. Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/experiments/lineage-test.ts
//   DATA_DIR="$(mktemp -d)" CUDA_VISIBLE_DEVICES= node dist/dev/lineage-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { RunGain, RunRecord, RunStatus } from '../../shared/experiments.ts';
import { HttpError } from '../auth.ts';
import { openDb } from '../db.ts';
import type { Deps, RunCtx } from '../features/types.ts';
import { describeGroup, parseInfo } from './describe.ts';
import { experiments } from './index.ts';
import { childrenOf, gainOf, lineageOf, referenceRun } from './lineage.ts';
import { noticeText, overPhrase } from './notices.ts';
import { reportOf } from './queue.ts';
import { getInfo, getRun, insertRun, markRun, runFolder, saveInfo, updateRun } from './records.ts';
import { experimentTools } from './tools.ts';

if (!process.env.DATA_DIR?.startsWith(os.tmpdir() + path.sep)) {
  console.error('Run with DATA_DIR in the temporary folder, so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-lineage-test-'));
const db = openDb(path.join(tmp, 'test.db'));
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const sessions = Object.assign(new EventEmitter(), { summary: () => null, adapterByRun: () => null, deliverOrQueue: async () => {} });
const http = Fastify();
http.setErrorHandler((err: Error, _req, reply) => reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
const deps = { app: http, db, sessions: sessions as any, scheduler: null as any, models: null as any, broadcast: () => {}, toSubscribers: () => {}, publicBase: () => 'http://test.local' } as unknown as Deps;
experiments.routes!(deps);
await http.ready();

let clock = 1_000_000;
function made(id: string, group: string | undefined, last: Record<string, number> | undefined, o: { status?: RunStatus; better?: Record<string, 'max' | 'min'>; seed?: number; name?: string; command?: string } = {}): RunRecord {
  const at = (clock += 100);
  const status = o.status ?? 'done';
  insertRun(db, { id, status, createdAt: at, info: { folder: runFolder(id) }, spec: { command: o.command ?? `python train.py --run ${id}`, cwd: tmp, group, name: o.name ?? id, better: o.better, seed: o.seed } });
  updateRun(db, id, { startedAt: at + 1, ...(status === 'done' || status === 'failed' ? { endedAt: at + 50 } : {}), ...(last ? { metrics: { last } } : {}) });
  return getRun(db, id)!;
}
const ctx = { runId: 'run1', key: 'claude:s1', agent: 'claude', cwd: tmp, deps } as RunCtx;
const call = async (name: string, a: Record<string, unknown>) => {
  const out = await experimentTools(ctx)
    .find((t) => t.name === name)!
    .run(a, ctx);
  return typeof out === 'string' ? { text: out, isError: false } : { text: out.text, isError: !!out.isError };
};
const put = (payload: Record<string, unknown>) => http.inject({ method: 'PUT', url: '/api/experiments/groups', payload });
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

// ---- storing ---------------------------------------------------------------------------------------------------------

test('a parent must be an experiment that exists; not itself, and no loop through its parents', async () => {
  made('s1', 'base', { ndcg: 0.4 });
  made('s2', 'wider', { ndcg: 0.41 });
  made('s3', 'deeper', { ndcg: 0.42 });
  assert.equal((await put({ name: 'wider', parent: 'base', changes: 'width 256 → 512' })).statusCode, 200);
  assert.equal(getInfo(db, 'wider')!.parent, 'base');
  const gone = await put({ name: 'wider', parent: 'nothing-like-it' });
  assert.equal(gone.statusCode, 400);
  assert.match(gone.json().error, /There is no experiment “nothing-like-it”/);
  assert.equal(getInfo(db, 'wider')!.parent, 'base', 'a refused change leaves what was');
  const self = await put({ name: 'wider', parent: 'wider' });
  assert.equal(self.statusCode, 400);
  assert.match(self.json().error, /cannot be built on itself/);
  const loop = await put({ name: 'base', parent: 'wider' });
  assert.equal(loop.statusCode, 400);
  assert.match(loop.json().error, /would make a loop/);
  // Through two parents.
  assert.equal((await put({ name: 'deeper', parent: 'wider' })).statusCode, 200);
  assert.deepEqual(childrenOf(db, 'wider'), ['deeper']);
  const long = await put({ name: 'base', parent: 'deeper' });
  assert.equal(long.statusCode, 400);
  assert.match(long.json().error, /“deeper” is already built on “base”, directly or through other experiments/);
  assert.equal(getInfo(db, 'base'), null, 'nothing was kept');
  // Only a name the experiment's runs (or its kept info) carry exists.
  saveInfo(db, 'planned', { title: 'Planned, no runs yet' }, 'user');
  assert.equal((await put({ name: 'deeper', parent: 'planned' })).statusCode, 200);
  assert.equal((await put({ name: 'deeper', parent: '' })).statusCode, 200, 'an empty parent clears it');
  assert.equal(getInfo(db, 'deeper')?.parent, undefined);
});

test('changes are kept to 200 characters and learned to 400; the other fields stay when one is given', async () => {
  made('l1', 'lim-parent', {});
  made('l2', 'lim', {});
  const r = await put({ name: 'lim', title: 'Limits', parent: 'lim-parent', changes: 'c'.repeat(300), learned: 'x '.repeat(300) });
  assert.equal(r.statusCode, 200);
  const g = r.json().group;
  assert.equal(g.changes.length, 200);
  assert.ok(g.learned.length <= 400 && g.learned.length > 300);
  const again = await put({ name: 'lim', learned: 'nDCG@10 0.43 against 0.42: the wider model wins on long queries' });
  const g2 = again.json().group;
  assert.deepEqual([g2.title, g2.parent, g2.changes?.length, g2.learned, g2.by], ['Limits', 'lim-parent', 200, 'nDCG@10 0.43 against 0.42: the wider model wins on long queries', 'user']);
  assert.equal((await put({ name: 'lim', parent: 3 })).statusCode, 400, 'text only');
  const listed = (await http.inject({ method: 'GET', url: '/api/experiments/groups' })).json().groups.find((x: { name: string }) => x.name === 'lim');
  assert.deepEqual([listed.parent, listed.changes.length, listed.learned.slice(0, 5)], ['lim-parent', 200, 'nDCG@']);
});

test('a person who clears every field leaves nothing; one who clears the text but keeps the parent leaves the row', async () => {
  made('c1', 'clr-parent', {});
  made('c2', 'clr', {});
  await put({ name: 'clr', title: 'T', parent: 'clr-parent', changes: 'one thing', learned: 'it did' });
  await put({ name: 'clr', title: '', changes: '', learned: '' });
  assert.equal(getInfo(db, 'clr')!.parent, 'clr-parent');
  await put({ name: 'clr', parent: '' });
  assert.equal(getInfo(db, 'clr'), null);
});

test('the agents’ tool sets them, refuses what the person’s route refuses, and the helper never writes them', async () => {
  made('a1', 'ag-parent', {});
  made('a2', 'ag', {});
  const ok = await call('experiment_describe', { group: 'ag', parent: 'ag-parent', changes: 'learning rate 1e-3 → 3e-4' });
  assert.equal(ok.isError, false);
  assert.deepEqual([JSON.parse(ok.text).parent, JSON.parse(ok.text).changes, JSON.parse(ok.text).by], ['ag-parent', 'learning rate 1e-3 → 3e-4', 'agent']);
  const bad = await call('experiment_describe', { group: 'ag', parent: 'no-such' });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /There is no experiment “no-such”/);
  const loop = await call('experiment_describe', { group: 'ag-parent', parent: 'ag' });
  assert.equal(loop.isError, true);
  assert.match(loop.text, /loop/);
  assert.equal((await call('experiment_describe', { group: 'ag', learned: 7 })).isError, true);
  assert.equal((await call('experiment_describe', { group: 'ag' })).isError, true);
  assert.match((await call('experiment_describe', { group: 'ag' })).text, /parent, changes and learned/);
  // The helper’s answer carries no lineage, even when it makes some up.
  assert.deepEqual(parseInfo('{"title":"T","description":"D","category":"C","parent":"ag-parent","changes":"x","learned":"y"}'), { title: 'T', description: 'D', category: 'C' });
  // An experiment that has only a parent and changes still gets its title written, and keeps them.
  const wrote = await describeGroup(deps, 'ag', {}, (async () => '{"title":"Written by the helper","description":"d","category":"c","parent":"hijack","learned":"made up"}') as any);
  assert.equal(wrote?.title, 'Written by the helper');
  assert.deepEqual([getInfo(db, 'ag')!.parent, getInfo(db, 'ag')!.changes, getInfo(db, 'ag')!.learned], ['ag-parent', 'learning rate 1e-3 → 3e-4', undefined]);
  // Then it is not written over again by the helper on its own.
  assert.equal(await describeGroup(deps, 'ag', {}, (async () => '{"title":"Again"}') as any), null);
});

// ---- the gain --------------------------------------------------------------------------------------------------------

test('the reference is the parent’s best finished run on the metric; failed, unfinished and archived runs are not', () => {
  made('gpr1', 'gp', { ndcg: 0.40, loss: 1.2 });
  made('gpr2', 'gp', { ndcg: 0.43, loss: 1.5 });
  made('gpr3', 'gp', { ndcg: 0.50, loss: 0.1 }, { status: 'failed' });
  made('gpr4', 'gp', { ndcg: 0.60, loss: 0.2 }, { status: 'running' });
  made('gpr5', 'gp', { ndcg: 0.70, loss: 0.3 });
  markRun(db, 'gpr5', { archived: true });
  assert.equal(referenceRun(db, 'gp', 'ndcg')!.id, 'gpr2', 'best of the finished ones that are not put aside');
  assert.equal(referenceRun(db, 'gp', 'loss')!.id, 'gpr1', 'lower is better for a loss, by its name');
  assert.equal(referenceRun(db, 'gp', 'ndcg', { ndcg: 'min' })!.id, 'gpr1', 'the run’s own say wins over the name');
  assert.equal(referenceRun(db, 'gp', 'missing'), null);
  assert.equal(referenceRun(db, 'no-runs', 'ndcg'), null);
});

test('the gain: per metric its value, the parent’s, the difference and whether it is better, with the reference run', () => {
  saveInfo(db, 'gc', { title: 'Child', parent: 'gp' }, 'agent');
  const r = made('gch1', 'gc', { ndcg: 0.431, loss: 1.0, steps: 100 });
  const gain = gainOf(db, r, ['ndcg', 'loss', 'steps'])!;
  assert.equal(gain.parent, 'gp');
  assert.equal(gain.reference, 'gpr2');
  assert.deepEqual(gain.metrics.map((m) => [m.metric, m.direction, m.better]), [['ndcg', 'max', true], ['loss', 'min', true]], 'a metric the parent does not have is left out');
  near(gain.metrics[0].diff, 0.001);
  near(gain.metrics[0].parent, 0.43);
  near(gain.metrics[1].diff, -0.5);
  const worse = made('gch2', 'gc', { ndcg: 0.42, loss: 2.0 });
  assert.deepEqual(gainOf(db, worse, ['ndcg', 'loss'])!.metrics.map((m) => [m.better, Math.sign(m.diff)]), [[false, -1], [false, 1]]);
  const same = made('gch3', 'gc', { ndcg: 0.43 });
  assert.equal(gainOf(db, same, ['ndcg'])!.metrics[0].better, false, 'the same is not better');
  const flipped = made('gch4', 'gc', { ndcg: 0.39 }, { better: { ndcg: 'min' } });
  assert.deepEqual([gainOf(db, flipped, ['ndcg'])!.reference, gainOf(db, flipped, ['ndcg'])!.metrics[0].better], ['gpr1', true], 'by the run’s better: the reference is the lowest, 0.40');
});

test('no gain for a run that did not finish, with no experiment, no parent, or a parent with no number to compare', () => {
  assert.equal(gainOf(db, made('nog1', 'gc', { ndcg: 0.9 }, { status: 'failed' }), ['ndcg']), null);
  assert.equal(gainOf(db, made('nog2', undefined, { ndcg: 0.9 }), ['ndcg']), null);
  assert.equal(gainOf(db, made('nog3', 'bare', { ndcg: 0.9 }), ['ndcg']), null, 'bare has no parent');
  saveInfo(db, 'lonely', { parent: 'planned' }, 'agent');
  assert.equal(gainOf(db, made('nog4', 'lonely', { ndcg: 0.9 }), ['ndcg']), null, 'the parent has no run');
  assert.equal(gainOf(db, made('nog5', 'gc', { other: 1 }), ['other']), null, 'the parent has no run with that metric');
  assert.equal(gainOf(db, made('nog6', 'gc', {}), []), null);
});

test('the reference is the first key metric the parent has; a gain is found in the cache of a long list', () => {
  const cache = new Map();
  const a = gainOf(db, getRun(db, 'gch1')!, ['other', 'ndcg'], cache)!;
  assert.equal(a.metrics[0].metric, 'ndcg');
  assert.ok(cache.has('gp'));
  assert.equal(gainOf(db, getRun(db, 'gch1')!, ['ndcg'], cache)!.reference, a.reference);
});

test('the run’s page and the agents’ answers carry the gain, the parent and what it learned', async () => {
  saveInfo(db, 'gc', { changes: 'depth 100 → 200', learned: 'ndcg 0.431 against 0.43' }, 'agent');
  const view = (await http.inject({ method: 'GET', url: '/api/experiments/runs/gch1?log=0' })).json();
  assert.equal(view.gain.reference, 'gpr2');
  assert.equal(view.gain.parentTitle, undefined, 'gp has no title, so the page says its name');
  assert.ok(view.gain.metrics.some((m: RunGain['metrics'][number]) => m.metric === 'ndcg' && m.better));
  assert.equal((await http.inject({ method: 'GET', url: '/api/experiments/runs/gpr2?log=0' })).json().gain, undefined);
  const got = JSON.parse((await call('experiment_get', { id: 'gch1', lines: 0 })).text);
  assert.deepEqual([got.experiment.parent, got.experiment.changes, got.experiment.learned], ['gp', 'depth 100 → 200', 'ndcg 0.431 against 0.43']);
  assert.equal(got.gainOverParent.reference, 'gpr2');
  const list = JSON.parse((await call('experiment_list', { group: 'gc' })).text);
  assert.equal(list.experiments.gc.parent, 'gp');
  assert.equal(list.runs.find((r: { id: string }) => r.id === 'gch1').gainOverParent.reference, 'gpr2');
  assert.equal(list.runs.find((r: { id: string }) => r.id === 'nog1').gainOverParent, undefined, 'a failed run has none');
  const parentList = JSON.parse((await call('experiment_list', { group: 'gp' })).text);
  assert.deepEqual(parentList.experiments.gp.builtOnThis, ['gc']);
  assert.deepEqual(lineageOf(db, 'gp'), { builtOnThis: ['gc'] });
  assert.equal(lineageOf(db, 'bare'), undefined, 'the others have none');
});

// ---- the line a session is told --------------------------------------------------------------------------------------

test('the run-end line says how far the first key number is over the parent’s best run', () => {
  saveInfo(db, 'bm25', { title: 'BM25 base' }, 'agent');
  saveInfo(db, 'nl', { parent: 'bm25' }, 'agent');
  made('b1', 'bm25', { 'nDCG@10': 0.419, MRR: 0.5 });
  made('b2', 'bm25', { 'nDCG@10': 0.3 });
  const r = made('nl1', 'nl', { 'nDCG@10': 0.431, MRR: 0.52 });
  const line = reportOf(db, r).line;
  assert.match(line, /nDCG@10 0\.431 \(\+0\.012 over its parent “BM25 base”\), MRR 0\.52$/);
  const loss = made('nl2', 'nl', { 'val loss': 0.9 });
  saveInfo(db, 'bm25', {}, 'agent');
  made('b3', 'bm25', { 'val loss': 1.0 });
  assert.match(reportOf(db, loss).line, /val loss 0\.9 \(-0\.1 under its parent “BM25 base”, better\)/);
  const worse = made('nl3', 'nl', { 'nDCG@10': 0.4 });
  assert.match(reportOf(db, worse).line, /nDCG@10 0\.4 \(-0\.019 under its parent “BM25 base”, worse\)/);
  const failed = made('nl4', 'nl', { 'nDCG@10': 0.4 }, { status: 'failed' });
  assert.doesNotMatch(reportOf(db, failed).line, /parent/);
  assert.doesNotMatch(reportOf(db, getRun(db, 'b1')!).line, /parent/, 'a run of an experiment with no parent');
  assert.equal(overPhrase({ title: 'T', metric: 'm', reference: 0.5, direction: 'max' }, 0.5), 'level with its parent “T”');
  assert.equal(overPhrase({ title: 'T', metric: 'm', reference: 1000, direction: 'max' }, 1500), '+500 over its parent “T”');
});

test('runs that differ only in their seed make one line: the mean against the reference', () => {
  made('sp1', 'sd-parent', { acc: 0.8 });
  made('sp2', 'sd-parent', { acc: 0.7 });
  saveInfo(db, 'sd', { title: 'Seeded', parent: 'sd-parent' }, 'agent');
  const runs = [1, 2, 3].map((s) => made(`sd${s}`, 'sd', { acc: [0.81, 0.83, 0.85][s - 1] }, { seed: s, name: `child seed ${s}`, command: `python t.py --seed ${s}` }));
  const text = noticeText(runs.map((r, i) => ({ ...reportOf(db, r), at: i })));
  const rows = text.split('\n').filter((l) => l.startsWith('- '));
  assert.equal(rows.length, 1);
  assert.match(rows[0], /acc 0\.83 ± 0\.02 \(\+0\.03 over its parent “sd-parent”\)/);
});

// ---- run ----------------------------------------------------------------------------------------------------------------

let passed = 0;
let failedTests = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`✓ ${name}`);
  } catch (e) {
    failedTests++;
    console.error(`✗ ${name}\n  ${(e as Error).stack ?? e}`);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failedTests} failed`);
process.exit(failedTests ? 1 : 0);
