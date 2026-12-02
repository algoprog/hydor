// Checks for what memory gives without asking and what recall shows: the stand-out bar that scales with the number of
// notes (zMin), the cosine floor of unasked delivery, the hubness correction, what a message is searched with (only what
// was typed, with the conversation around it) and recall's full part, titles, archived notes and numbers. Build and run
// with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/memory/precision-test.ts
//   DATA_DIR=/tmp/hydor-test-memory-precision node dist/dev/precision-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TimelineItem } from '../../shared/types.ts';
import { openDb } from '../db.ts';
import type { Deps, RunCtx } from '../features/types.ts';
import { backfill, setEmbedderForTests } from './embed.ts';
import { HUB_MAX_AGE_MS, hubOffsets, refreshHubness } from './hub.ts';
import { memory as memoryFeature } from './index.ts';
import { RECALL_FULL } from './recall.ts';
import { findNotes, memoryTuning, normalQuantile, zMin } from './search.ts';
import * as store from './store.ts';
import { forgetTyped, messageQuery, mixVectors } from './thread.ts';
import { memoryTools } from './tools.ts';
import { transcriptSchema } from './transcripts.ts';
import { cleanUser, requestText } from './typed.ts';
import * as vec from './vectors.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-precision-test-'));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const repo = path.join(tmp, 'shop');
fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
const R = { scope: 'repo' as const, scopeKey: repo };
const add = (text: string) => store.addEntry(db, { ...R, text }, { source: 'user' });
const fillers = (n: number) => {
  for (let i = 0; i < n; i++) add(`Filler note ${i}: the catalogue pages list products${i} by season${i}, with photos${i} taken in the studio${i} on Fridays${i}.`);
};

// A made-up embedder: each word is a fixed random direction, a text the sum of its words' (as in memory-test.ts).
const directions = new Map<string, Float32Array>();
function direction(c: string): Float32Array {
  let v = directions.get(c);
  if (v) return v;
  let s = 0;
  for (const ch of c) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = (i: number) => {
    let h = (s ^ Math.imul(i + 1, 0x9e3779b9)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32 - 0.5;
  };
  v = new Float32Array(vec.DIM).map((_, i) => rnd(3 * i) + rnd(3 * i + 1) + rnd(3 * i + 2));
  directions.set(c, v);
  return v;
}
function fake(text: string): Float32Array {
  const v = new Float32Array(vec.DIM);
  for (const w of store.words(text)) {
    const d = direction(w);
    for (let i = 0; i < vec.DIM; i++) v[i] += d[i];
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}
let embedded = 0;
const useFakeEmbedder = () =>
  setEmbedderForTests(async (texts) => {
    embedded += texts.length;
    return texts.map(fake);
  });
vec.setCodebookForTests(new Float32Array(vec.DIM * 16).map((_, i) => -0.12 + ((i % 16) * 0.24) / 15));

let seq = 0;
const user = (text: string): TimelineItem => ({ kind: 'user', id: `u${++seq}`, seq, text });
const depsWith = (o: { items?: TimelineItem[]; title?: string } = {}) =>
  ({
    db,
    broadcast() {},
    sessions: {
      timeline: async () => ({ parser: { items: o.items ?? [] }, readMore: async () => {} }),
      summary: () => ({ agent: 'claude', cwd: repo, title: o.title ?? '' }),
      runOf: () => undefined,
    },
  }) as unknown as Deps;
const toolCtx = (key: string): RunCtx => ({ runId: 'r', key, agent: 'claude', cwd: repo, deps: { db, broadcast() {}, sessions: { summary: () => null } } as unknown as RunCtx['deps'] });
const recall = (query: string) => memoryTools(toolCtx('claude:recall')).find((t) => t.name === 'recall')!.run({ query }, toolCtx('claude:recall')).then(String);

// ---- the bar ----------------------------------------------------------------------------------------------

test('zMin: the bar at which alpha notes pass by chance, at least 2.0; the normal quantile is right', () => {
  assert.ok(Math.abs(normalQuantile(0.975) - 1.959964) < 1e-5);
  assert.ok(Math.abs(normalQuantile(0.5)) < 1e-9);
  assert.ok(Math.abs(normalQuantile(0.001) + 3.090232) < 1e-5);
  assert.ok(Math.abs(zMin(60, 0.6) - 2.326) < 0.01, 'today’s bar at 60 notes');
  assert.ok(Math.abs(zMin(500, 0.6) - 3.04) < 0.01, 'and higher with more notes');
  assert.ok(Math.abs(zMin(60, 0.08) - 3.0) < 0.01, 'a later message’s');
  assert.equal(zMin(12, 0.6), 2.0, 'never lower than 2.0');
  assert.ok(zMin(5000, 0.6) > zMin(500, 0.6) && zMin(500, 0.6) > zMin(60, 0.6));
  // The tuning is read when a bar is asked for.
  const was = memoryTuning.alphaStart;
  memoryTuning.alphaStart = 0.06;
  try {
    assert.ok(Math.abs(zMin(60, memoryTuning.alphaStart) - 3.09) < 0.01);
  } finally {
    memoryTuning.alphaStart = was;
  }
});

test('unasked delivery needs a cosine of startFloor besides standing out; a look-up does not', async () => {
  useFakeEmbedder();
  fillers(40);
  const note = add('alpha one two three four');
  await backfill(db);
  // One word in five shared: a cosine near 0.2, far above the bulk of the rest (near 0).
  const query = 'alpha five six seven eight';
  const asked = await findNotes(db, { places: [R], query, now: Date.now() });
  const hit = asked.find((f) => f.entry.id === note.id)!;
  assert.ok(hit.meaning! > 0.15 && hit.meaning! < memoryTuning.startFloor, `cosine ${hit.meaning}`);
  assert.ok(hit.relevant && (hit.z ?? 0) > 3, 'it stands out');
  const unasked = await findNotes(db, { places: [R], query, now: Date.now(), unasked: true });
  assert.ok(!unasked.find((f) => f.entry.id === note.id)!.relevant, 'but not alike enough to be given unasked');
  // An exact name still passes.
  const named = add('The config is in server/pay.ts and nowhere else.');
  await backfill(db);
  const byName = await findNotes(db, { places: [R], query: 'what is in server/pay.ts', now: Date.now(), unasked: true });
  assert.ok(byName.find((f) => f.entry.id === named.id)?.relevant);
  // A stricter alpha asks for more.
  const strict = await findNotes(db, { places: [R], query, now: Date.now(), alpha: 1e-12 });
  assert.ok(!strict.find((f) => f.entry.id === note.id)!.relevant);
});

// ---- hubness ----------------------------------------------------------------------------------------------

test('hubness: made for notes from the user’s past messages, off at weight 0, taken off the similarity at weight above 0', async () => {
  useFakeEmbedder();
  fillers(20);
  const hubby = add('common deploy words everywhere');
  const lone = add('zebra yak giraffe okapi');
  await backfill(db);
  transcriptSchema(db);
  const put = db.prepare('insert into session_vectors (chunk, key, hash, model, code) values (?, ?, ?, ?, ?)');
  for (let i = 0; i < 30; i++) put.run(i + 1, `claude:s${i}`, `h${i}`, vec.VECTOR_MODEL, Buffer.from(vec.quantize(fake(`common deploy words message${i}`))));
  assert.equal(hubOffsets(db, [R], 0), null, 'off at weight 0');
  const now = Date.now();
  assert.ok(refreshHubness(db, { now }) >= 2);
  assert.equal(refreshHubness(db, { now: now + 1000 }), 0, 'not again within a day');
  assert.ok(refreshHubness(db, { now: now + HUB_MAX_AGE_MS + 1000 }) >= 2, 'a day old: made again');
  const off = hubOffsets(db, [R], 0.5)!;
  assert.ok(off(hubby.id) > 0.05 && off(lone.id) < off(hubby.id), `hubby ${off(hubby.id)}, lone ${off(lone.id)}`);
  const query = 'common deploy words yak';
  const plain = (await findNotes(db, { places: [R], query, now })).find((f) => f.entry.id === hubby.id)!;
  memoryTuning.hubWeight = 0.5;
  try {
    const fixed = (await findNotes(db, { places: [R], query, now })).find((f) => f.entry.id === hubby.id)!;
    assert.equal(fixed.meaning, plain.meaning, 'the cosine itself is the same');
    assert.ok(fixed.z! < plain.z!, `z ${fixed.z} below ${plain.z}`);
  } finally {
    memoryTuning.hubWeight = 0;
  }
  db.prepare('delete from session_vectors').run();
});

// ---- what a message is searched with ------------------------------------------------------------------

test('what is searched: what was typed, a lead’s brief, a subagent’s reply and a finished task by what they say; not a continuation or an empty notice', () => {
  assert.equal(requestText('Fix the build please'), 'Fix the build please');
  assert.equal(requestText('[Reply from the Hydor subagent “x”] it is done'), 'x\nit is done', 'a subagent’s reply: its title and what it says');
  assert.equal(
    requestText('<task-notification>\n<task-id>b1</task-id>\n<status>completed</status>\n<summary>Background command "Run the whole test suite" completed (exit code 0)</summary>\n</task-notification>'),
    'Background command "Run the whole test suite" completed (exit code 0)',
    'a task that ended: what ended',
  );
  assert.equal(requestText('<task-notification>\n<summary>Agent "Fix the build" finished</summary>\n<note>A task-notification fires…</note>\n<result>All tests pass.</result>\n</task-notification>'), 'Agent "Fix the build" finished\nAll tests pass.');
  assert.equal(requestText('[Reply from the Hydor subagent “x” (claude:1, Claude Code · sonnet)]\n(It wrote no reply. child_sessions shows how it stands.)'), '', 'a reply with nothing in it');
  assert.equal(requestText('[Reply from the Hydor subagent “Fix the build” (claude:1, Claude Code · sonnet)]\nIts reply is long (9 characters), so here is a summary.\nAll tests pass.'), 'Fix the build\nAll tests pass.');
  assert.equal(requestText('<task-notification>done</task-notification>'), '');
  assert.equal(requestText('Continue where you left off.'), '');
  assert.equal(requestText('Switched to the account a@b.c after its limit. Continue where you left off.'), '');
  const long = `${'Please review the payment retries and the refund flow in detail. '.repeat(6)}Continue where you left off.`;
  assert.ok(long.length > 300 && requestText(long) === long.trim(), 'a long message that ends so was typed');
  assert.equal(requestText('I’ll go with: the second design'), 'I’ll go with: the second design');
  assert.equal(requestText('<system-reminder>notes</system-reminder>how do refunds work'), 'how do refunds work');
  // A message from the session that started this one is a request to work on (only learning from typing leaves it out).
  assert.equal(requestText('Message from the session that started you:\n\nNow items 5 and 6 of the retry work.'), 'Now items 5 and 6 of the retry work.');
  assert.equal(cleanUser('Message from the session that started you:\n\nNow items 5 and 6.'), '');
  assert.equal(requestText('[Coordination note] the others are done'), '');
  assert.equal(requestText('[The Hydor subagent "x" stopped]'), '');
  assert.equal(requestText('Message from the session that started you:\n'), '');
});

test('a later message is searched with its conversation: its vector is mixed with the title, the first message and the one before', async () => {
  useFakeEmbedder();
  forgetTyped();
  const items = [user('how do the stripe webhooks retry')];
  const d = depsWith({ items, title: 'Stripe webhooks retry' });
  const msg = 'and what about after that fails please';
  const alone = await messageQuery(db, d, 'claude:thread-a', msg);
  assert.equal(alone.typed, msg);
  const note = fake('Stripe webhooks retry for three days.');
  const cos = (v: Float32Array) => vec.dot(v, note);
  const own = fake(msg);
  const was = memoryTuning.ctxWeight;
  try {
    memoryTuning.ctxWeight = 1;
    assert.ok(Math.abs(cos((await messageQuery(db, d, 'claude:thread-b', msg)).vector!) - cos(own)) < 1e-4, 'weight 1: the message alone');
    memoryTuning.ctxWeight = 0.6;
    const mixed = (await messageQuery(db, d, 'claude:thread-c', msg)).vector!;
    assert.ok(Math.abs(Math.hypot(...mixed) - 1) < 1e-4, 'of length one');
    assert.ok(cos(mixed) > 0.3 && cos(own) < 0.1, `mixed ${cos(mixed)}, alone ${cos(own)}`);
  } finally {
    memoryTuning.ctxWeight = was;
  }
  // The previous typed message is the one seen before (kept in memory by session).
  const first = await messageQuery(db, depsWith(), 'claude:thread-d', 'how do the stripe webhooks retry');
  assert.ok(first.vector);
  const second = await messageQuery(db, depsWith(), 'claude:thread-d', msg);
  assert.ok(cos(second.vector!) > 0.2, `from the message before: ${cos(second.vector!)}`);
  assert.equal((await messageQuery(db, d, 'claude:thread-e', 'Continue where you left off.')).vector, null);
  assert.equal((await messageQuery(db, d, 'claude:thread-e', 'ok thanks')).vector, null, 'under three words: no meaning');
  assert.ok(Math.abs(Math.hypot(...mixVectors(fake('apple banana'), fake('cherry damson'), 0.5)) - 1) < 1e-4);
});

test('with a message: only what was typed finds notes; the conversation lifts a short follow-up; under three words only an exact name', async () => {
  useFakeEmbedder();
  forgetTyped();
  fillers(40);
  const retry = add('Stripe webhooks retry for three days.');
  const pay = add('Payments are configured in server/pay.ts only.');
  await backfill(db);
  const key = 'claude:about';
  const d = depsWith({ items: [user('how do the stripe webhooks retry')], title: 'Stripe webhooks retry' });
  const about = (text: string, k = key) => memoryFeature.aboutMessage!(text, k, d);
  const before = embedded;
  assert.ok(!(await about('Continue where you left off.', 'claude:a1')), 'a continuation: nothing');
  assert.equal(embedded, before, 'it was not embedded');
  const reply = await about('[Reply from the Hydor subagent “x”] stripe webhooks retry for three days, all done', 'claude:a2');
  assert.ok(reply?.includes(`[#${retry.id}]`), `a subagent’s reply is searched by what it says: ${reply}`);
  const later = await about('and what about after that fails please', 'claude:a3');
  assert.ok(later?.includes(`[#${retry.id}]`), `the conversation lifts it: ${later}`);
  memoryTuning.ctxWeight = 1;
  try {
    assert.ok(!(await about('and what about after that fails please', 'claude:a4')), 'the message alone says nothing');
  } finally {
    memoryTuning.ctxWeight = 0.6;
  }
  assert.ok(!(await about('stripe webhooks', 'claude:a5')), 'under three words: no meaning');
  const named = await about('server/pay.ts', 'claude:a6');
  assert.ok(named?.includes(`[#${pay.id}]`), `an exact name in a short message: ${named}`);
});

// ---- recall --------------------------------------------------------------------------------------------

test('recall: the best notes in full, a number gives one, archived ones as titles last', async () => {
  useFakeEmbedder();
  fillers(400);
  const many = Array.from({ length: 15 }, (_, i) => add(`Stripe webhooks retry rule${i} variant${i}.`));
  await backfill(db);
  const out = await recall('stripe webhooks retry');
  const lines = out.split('\n');
  const full = lines.filter((l) => /^#\d+ · /.test(l));
  assert.ok(full.length <= RECALL_FULL, out);
  const shown = full.map((l) => Number(/^#(\d+)/.exec(l)![1]));
  assert.ok(many.every((e) => shown.includes(e.id)), 'every note that bears on it is in full');
  assert.ok(!out.includes('Less likely'), 'no titles-only part');
  // Only those that bear on it count as looked up.
  assert.ok(many.every((e) => store.getEntry(db, e.id)!.hits === 1));
  assert.ok(shown.filter((id) => !many.some((e) => e.id === id)).every((id) => store.getEntry(db, id)!.hits === 0), 'the others shown are not look-ups');
  // By number: one in full.
  const one = await recall(`#${many[14].id}`);
  assert.ok(one.includes(`#${many[14].id} · `) && !one.includes('Less likely'));
  assert.equal((await recall(String(many[14].id))).split('\n').length, 2);
  assert.match(await recall('#999999'), /^No note #999999 here\.$/);
  // Archived: never in full unless asked by number; by title, last, when it bears on the query.
  const old = add('Stripe webhooks retry was once five minutes apart.');
  await backfill(db);
  db.prepare("update memory_entries set status = 'archived' where id = ?").run(old.id);
  const archived = await recall('stripe webhooks retry');
  assert.ok(!archived.split('\n').some((l) => l.startsWith(`#${old.id} · `)), 'not in full');
  assert.ok(archived.split('\n').pop()!.startsWith(`Archived: #${old.id} `), archived.split('\n').pop());
  assert.ok((await recall(`#${old.id}`)).includes(`#${old.id} · `), 'by number, in full');
  assert.ok(!(await recall('catalogue studio photos')).includes('Archived:'), 'only when it bears on the query');
});

test('recall: when none bears on the query, what it found is still shown in full', async () => {
  useFakeEmbedder();
  fillers(30);
  const zebras = Array.from({ length: 8 }, (_, i) => add(`zebra ${Array.from({ length: 11 }, (_, j) => `n${i}x${j}`).join(' ')}`));
  await backfill(db);
  // One word in twelve shared: found by its word, too far in meaning to bear on the query.
  const out = (await recall(`zebra ${Array.from({ length: 11 }, (_, j) => `q${j}`).join(' ')}`)).split('\n');
  assert.ok(zebras.every((z) => out.some((l) => l.startsWith(`#${z.id} · `))), out.join('\n'));
  assert.ok(zebras.every((z) => store.getEntry(db, z.id)!.hits === 0), 'not looked up: none bears on the query');
  assert.equal(await recall('quokka'), 'No notes match.');
});

for (const [name, fn] of tests) {
  store.clearAll(db);
  setEmbedderForTests(null);
  vec.dropVectorCache(db);
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).stack?.split('\n').slice(0, 5).join('\n     ')}`);
  }
}
setEmbedderForTests(null);
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
