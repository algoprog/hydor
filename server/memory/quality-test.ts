// Checks for the judged sample (quality.ts): what a person typed (typed.ts), which notes given without asking are
// sampled, the day's judging through a made-up helper and its counts, the tidy-up's step, and its route. Synthetic
// data only, with a made-up embedder in place of the model.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/memory/quality-test.ts
//   DATA_DIR=/tmp/hydor-test-quality node dist/dev/quality-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { runHead } from '../../shared/automations.ts';
import type { MemoryQuality, MemoryType } from '../../shared/memory.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { setEmbedderForTests } from './embed.ts';
import { recordGiven } from './given.ts';
import type { Ask } from './learn.ts';
import { givenSample, judgeSample, QUALITY_SYSTEM, qualityReport, qualityTuning, sweepQuality } from './quality.ts';
import { memoryRoutes } from './routes.ts';
import * as store from './store.ts';
import { tidy } from './tidy.ts';
import { typedWords } from './typed.ts';
import * as vec from './vectors.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-quality-test-')));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

// ---- fixtures ---------------------------------------------------------------------------------------------------------

const shop = path.join(tmp, 'shop');
fs.mkdirSync(path.join(shop, '.git'), { recursive: true });
const R: store.Place = { scope: 'repo', scopeKey: shop };
const G: store.Place = { scope: 'global', scopeKey: '' };
const DAY = 86400_000;
const T0 = Date.now() - 10 * DAY;

/** A made-up vector of its own for every text: random, so that no two are near. */
function fake(text: string): Float32Array {
  let s = 2166136261;
  for (let i = 0; i < text.length; i++) s = Math.imul(s ^ text.charCodeAt(i), 16777619) >>> 0;
  const v = new Float32Array(vec.DIM).map(() => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32 - 0.5;
  });
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
}
vec.setCodebookForTests(new Float32Array(vec.DIM * 16).map((_, i) => -0.12 + ((i % 16) * 0.24) / 15));
setEmbedderForTests(async (texts) => texts.map(fake));

/** The helper, made up: records what it was asked, and answers a judging question with `scores`. */
function helper(scores: unknown) {
  const calls: { system: string; prompt: string }[] = [];
  const ask = (async (q: { system: string; prompt: string }) => {
    calls.push(q);
    if (q.system !== QUALITY_SYSTEM) return {};
    return typeof scores === 'function' ? (scores as (q: unknown) => unknown)(q) : scores;
  }) as Ask;
  return { ask, calls, judged: () => calls.filter((c) => c.system === QUALITY_SYSTEM) };
}

function note(place: store.Place, text: string, o: { type?: MemoryType; at?: number } = {}) {
  const e = store.addEntry(db, { ...place, text, type: o.type ?? 'rule', basis: 'user' }, { source: 'agent', at: o.at ?? T0 - DAY });
  vec.setVectors(db, [{ id: e.id, vector: fake(text) }]);
  return e;
}
const chunk = (key: string, ts: number, text: string) => db.prepare("insert into chunk_text (key, kind, ts, text) values (?, 'user', ?, ?)").run(key, ts, text);
function session(key: string, extra: Record<string, unknown> = {}, title = 'Shop work') {
  db.prepare('insert or replace into app_sessions (key, agent, cwd, title, extra, created_at, updated_at) values (?, ?, ?, ?, ?, 0, 0)').run(key, 'claude', shop, title, JSON.stringify(extra));
}
const freshQuality = () => {
  db.prepare('delete from chunk_text').run();
  db.prepare('delete from app_sessions').run();
  qualityReport(db);
  db.prepare('delete from memory_quality').run();
  db.prepare("delete from kv where k = 'memory.quality.at'").run();
};

// ---- the tests --------------------------------------------------------------------------------------------------------

test('only what the user typed counts as their message', () => {
  assert.equal(typedWords('Run the tests.'), 'Run the tests.');
  assert.equal(typedWords('<system-reminder>\nObey.\n</system-reminder>\n\nShip it.'), 'Ship it.');
  for (const t of [
    '[Goal · round 2 of 5]\nRun the tests.',
    'Message from the session that started you:\nRun the tests.',
    '[Reply from the Hydor subagent "Tests" (claude:1)]\nI ran the tests.',
    `${runHead({ task: 'Nightly', when: 'daily', trigger: 'schedule', now: 'Sunday' })}\nWhen you finish, call report_outcome once.\n\nRun the tests.`,
    'I’ll go with: never deploy on Fridays',
    '/goal run the tests',
    'Continue where you left off.',
    '<task-notification>done</task-notification>',
  ])
    assert.equal(typedWords(t), '', t.slice(0, 60));
});

test('the sample: notes given with a typed message, from the user’s own sessions', () => {
  freshQuality();
  const now = Date.now();
  const a = note(R, 'Run the smoke test after a deploy.');
  const b = note(G, 'Answers in short sentences.', { type: 'preference' });
  const topic = store.addEntry(db, { ...R, kind: 'topic', text: 'About deploys and tests.' }, { source: 'auto' });
  session('claude:q');
  session('claude:kid', { parent: 'claude:q' });
  session('claude:secret', { confidential: true });
  chunk('claude:q', now - 3 * 3600_000, 'Fix the cart page first.');
  chunk('claude:q', now - 3600_000 + 500, 'Now deploy the shop.');
  recordGiven(db, 'claude:q', [`n:${a.id}`, `n:${topic.id}`, 'w:wiki/x.md'], now - 3600_000);
  // Given in the middle of a turn (a file touched): no message came with it.
  recordGiven(db, 'claude:q', [`n:${b.id}`], now - 1800_000);
  for (const k of ['claude:kid', 'claude:secret']) {
    chunk(k, now - 3600_000, 'Deploy it.');
    recordGiven(db, k, [`n:${a.id}`], now - 3600_000);
  }
  // With what nobody typed, and too long ago.
  session('claude:n');
  chunk('claude:n', now - 600_000, '[Goal · round 2 of 3]\nDeploy.');
  recordGiven(db, 'claude:n', [`n:${a.id}`], now - 600_000);
  chunk('claude:n', now - 2 * DAY, 'Deploy.');
  recordGiven(db, 'claude:n', [`n:${b.id}`], now - 2 * DAY);
  const items = givenSample(db, now);
  assert.deepEqual(
    items.map((i) => [i.key, i.entry, i.message]),
    [['claude:q', a.id, 'Now deploy the shop.']],
  );
  assert.match(items[0].thread, /Title: Shop work\nFirst message: Fix the cart page first\./);
});

test('the day’s sample is judged once, in questions, and counted', async () => {
  freshQuality();
  const now = Date.now();
  session('claude:q');
  const list = Array.from({ length: 25 }, (_, i) => note(R, `Rule number ${i} about the shop.`));
  list.forEach((e, i) => {
    const at = now - 3600_000 - i * 120_000;
    chunk('claude:q', at + 200, `Please look at item ${i}.`);
    recordGiven(db, 'claude:q', [`n:${e.id}`], at);
  });
  const h = helper((q: { prompt: string }) => ({ scores: [...q.prompt.matchAll(/^Item (\d+)$/gm)].map((m) => ({ item: Number(m[1]), score: Number(m[1]) <= 3 ? 2 : Number(m[1]) === 4 ? 7 : 0 })) }));
  const done = await judgeSample(db, h.ask, now);
  assert.equal(h.judged().length, 2);
  assert.equal(done, qualityTuning.sample - 2, 'a score that is none of the three is not kept');
  const r = qualityReport(db, now);
  assert.deepEqual([r.days, r.judged, r.helpful, r.unrelated, r.share], [30, 18, 6, 12, 6 / 18]);
  assert.equal(r.byDay.length, 1);
  assert.equal(await judgeSample(db, h.ask, now + 3600_000), 0, 'not again the same day');
  assert.equal(h.calls.length, 2);
  assert.equal(qualityReport(db, now + 31 * DAY).judged, 0);
  sweepQuality(db, now + 200 * DAY);
  assert.equal(qualityReport(db, now).judged, 0);
});

test('the tidy-up judges the sample only with Learn from conversations on', async () => {
  freshQuality();
  const now = Date.now();
  session('claude:q');
  const e = note(R, 'Check the totals of the cart.', { at: now - DAY });
  chunk('claude:q', now - 3600_000 + 100, 'Fix the cart totals.');
  recordGiven(db, 'claude:q', [`n:${e.id}`], now - 3600_000);
  const h = helper({ scores: [{ item: 1, score: 2 }] });
  await tidy(db, h.ask, { now, learn: false });
  assert.equal(h.judged().length, 0);
  const report = await tidy(db, h.ask, { now: now + 1000, learn: true });
  assert.equal(h.judged().length, 1);
  assert.equal(report.upkeepError, undefined);
  assert.equal(qualityReport(db, now + 2000).helpful, 1);
});

test('the route gives the share, and clearing all memory clears the scores', async () => {
  freshQuality();
  const app = Fastify();
  memoryRoutes({ app, db, broadcast: () => {}, sessions: { summary: () => undefined } } as unknown as Deps);
  const get = async () => (await app.inject({ url: '/api/memory/quality' })).json() as MemoryQuality;
  assert.equal((await get()).share, null);
  const now = Date.now();
  session('claude:q');
  const e = note(R, 'Check the stock after an order.');
  chunk('claude:q', now - 600_000 + 100, 'Take the order.');
  recordGiven(db, 'claude:q', [`n:${e.id}`], now - 600_000);
  await judgeSample(db, helper({ scores: [{ item: 1, score: 2 }] }).ask, now);
  assert.deepEqual([(await get()).judged, (await get()).share], [1, 1]);
  await app.inject({ method: 'DELETE', url: '/api/memory', payload: { confirm: 'all' } });
  assert.equal((await get()).judged, 0);
  await app.close();
});

for (const [name, fn] of tests) {
  store.clearAll(db);
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).stack?.split('\n').slice(0, 6).join('\n     ')}`);
  }
}
setEmbedderForTests(null);
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
