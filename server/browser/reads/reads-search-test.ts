// Script tests for finding a page by what it said (reads/search.ts) and for agents' reading_search over the pages read: words,
// meaning (a made-up embedder stands in for the model) and the two fused by rank, a passage and its day with each result, and
// nothing from a site the person switched off, a never-list site or while the setting is off.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reads/reads-search-test.ts
//   DATA_DIR=/tmp/hydor-test-reads-search node dist/dev/reads-search-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb, kvSet, type DB } from '../../db.ts';
import type { RunCtx } from '../../features/types.ts';
import { setEmbedderForTests } from '../../memory/embed.ts';
import { addVisit } from '../history.ts';
import { fillBrowserVectors } from '../meaning.ts';
import { readingOffered, readingSearchTool } from '../ai-sites/tool.ts';
import { saveChat } from '../ai-sites/store.ts';
import { setReadSwitch } from '../site-memory.ts';
import { searchReads } from './search.ts';
import { saveRead } from './store.ts';
import { PREFS_KEY } from './switch.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.HYDOR_EMBED = 'off';
let fetched = 0;
globalThis.fetch = (async () => {
  fetched++;
  throw new Error('no network in page memory');
}) as typeof fetch;

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-reads-search-test-'));
let n = 0;
const setReads = (db: DB, on: boolean, never: string[] = []) => kvSet(db, PREFS_KEY, JSON.stringify({ rememberPages: on, rememberNever: never }));
const fresh = (on = true): DB => {
  const db = openDb(path.join(home, `t${n++}.db`));
  setReads(db, on);
  return db;
};
const ctx = {} as RunCtx;
const T0 = Date.parse('2026-12-03T10:00:00Z');

/** A made-up vector of a text: its words, unit length (the filler's words count for nothing). Two texts that share words are close. */
function unit(t: string): Float32Array {
  const v = new Float32Array(768);
  for (const w of t.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    if (w.length < 4 || FILLER_WORDS.has(w)) continue;
    let h = 7;
    for (const c of w) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    v[h % 768] += 1;
  }
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm) as Float32Array;
}

const FILLER = 'The page goes on for a while with ordinary sentences about the weather, the timetable and a long list of other things. ';
const FILLER_WORDS = new Set(FILLER.toLowerCase().match(/[a-z0-9]+/g));
const page = (detail: string) => `${FILLER.repeat(6)}\n${detail}\n${FILLER.repeat(6)}`;
const CORPUS: { url: string; title: string; text: string }[] = [
  { url: 'https://blog.example.org/filters', title: 'Probabilistic structures', text: page('A bloom filter with 10 bits per key reaches a false-positive rate of about one percent; the table lists rates for 8, 10 and 12 bits.') },
  { url: 'https://docs.example.com/rust/ownership', title: 'The Rust Book: ownership', text: page('Every value has one owner, and when the owner goes out of scope the value is dropped; borrowing lets code read without taking it.') },
  { url: 'https://news.example.net/sourdough', title: 'Weekend baking', text: page('Let the sourdough starter double before mixing; a warm kitchen shortens the proof to four hours, a cold one to twelve.') },
  { url: 'https://wiki.example.org/kepler', title: 'Kepler', text: page('Kepler’s third law relates the square of an orbital period to the cube of the semi-major axis, for every planet around the sun.') },
  { url: 'https://example.org/trains', title: 'Train times', text: page('The night train from Athens to Thessaloniki leaves at 22:40 and arrives at 06:15 the next morning, with sleeper cabins.') },
];

async function corpus(db: DB) {
  CORPUS.forEach((c, i) => {
    addVisit(db, c.url, c.title, false, T0 + i);
    saveRead(db, { url: c.url, title: c.title, text: c.text, why: 'dwell' }, T0 + i * 1000);
  });
  setEmbedderForTests(async (texts) => texts.map(unit));
  while ((await fillBrowserVectors(db, { wait: true })) > 0);
}

let failed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`ok  ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n${(e as Error).stack}`);
  }
}

await test('a query for a detail only the body has finds the page, with the passage, the title, the address and the day it was read', async () => {
  const db = fresh();
  await corpus(db);
  for (const arm of ['words', 'meaning', 'both'] as const) {
    const found = await searchReads(db, 'table of false-positive rates for bloom filter bits', { arm, vector: unit('table of false-positive rates for bloom filter bits') });
    assert.equal(found[0]?.url, 'https://blog.example.org/filters', arm);
  }
  const [hit] = await searchReads(db, 'false-positive rate', { vector: null });
  assert.deepEqual([hit.title, hit.url, hit.readAt], ['Probabilistic structures', 'https://blog.example.org/filters', T0 + 1000 * 0]);
  assert.match(hit.line, /false-positive rate/);
  assert.match(hit.text, /bloom filter with 10 bits per key/);
  assert.ok(hit.line.length <= 170);
  // By words alone when the model has no vector, by meaning when a word of it is not in the page.
  assert.equal((await searchReads(db, 'when does the sleeper cabin train depart athens', { vector: null }))[0].url, 'https://example.org/trains');
  const byMeaning = await searchReads(db, 'night train sleeper cabins thessaloniki', { arm: 'meaning', vector: unit('night train sleeper cabins thessaloniki') });
  assert.equal(byMeaning[0].url, 'https://example.org/trains');
  assert.deepEqual(await searchReads(db, 'xqzvwk', { vector: null }), []);
  assert.deepEqual(await searchReads(db, '   '), []);
  setEmbedderForTests(null);
});

await test('words and meaning fuse by rank: a page both find comes first, a page only meaning finds still comes', async () => {
  const db = fresh();
  await corpus(db);
  const q = 'owner dropped scope';
  const both = await searchReads(db, q, { vector: unit(q) });
  assert.equal(both[0].url, 'https://docs.example.com/rust/ownership');
  // A word that is in no page, close in meaning to one: only meaning finds it.
  const v = unit('planet orbit period semi major axis cube');
  const only = await searchReads(db, 'planetary orbit durations', { arm: 'both', vector: v });
  assert.ok(only.some((f) => f.url === 'https://wiki.example.org/kepler'));
  setEmbedderForTests(null);
});

await test('nothing is returned while the setting is off, from a site switched off, or from a never-list site (already kept or not)', async () => {
  const db = fresh();
  await corpus(db);
  const ask = () => searchReads(db, 'sourdough starter proof', { vector: null });
  assert.equal((await ask()).length, 1);
  setReads(db, false);
  assert.deepEqual(await ask(), [], 'setting off');
  setReads(db, true);
  setReadSwitch(db, 'example.net', false);
  assert.deepEqual(await ask(), [], 'the site is switched off');
  setReadSwitch(db, 'example.net', null);
  assert.equal((await ask()).length, 1);
  setReads(db, true, ['news.example.net']);
  assert.deepEqual(await ask(), [], 'the person added the site to the never list');
  setReads(db, true);
  assert.equal((await ask()).length, 1);
  setEmbedderForTests(null);
});

await test('reading_search: pages with title, address and the day, chats as before, both when no kind is given; agents get nothing a person would not see in the box', async () => {
  const db = fresh(false);
  assert.equal(readingOffered(db), false, 'nothing kept and the setting off');
  setReads(db, true);
  assert.equal(readingOffered(db), true, 'the setting is on');
  await corpus(db);
  setEmbedderForTests(null);
  saveChat(db, { site: 'claude', convId: 'a', url: 'https://claude.ai/chat/a', title: 'Bread questions', messages: [{ role: 'user', text: 'How long does a sourdough starter need before mixing?' }, { role: 'assistant', text: 'Until it has doubled, about six hours.' }] }, T0);
  const tool = readingSearchTool(db);
  assert.match(tool.description, /own reading/);
  assert.match(tool.description, /nothing from private tabs/i);
  const pages = String(await tool.run({ query: 'sourdough starter doubles', kind: 'pages' }, ctx));
  assert.match(pages, /“Weekend baking” · https:\/\/news\.example\.net\/sourdough · read 3 December 2026\n/);
  assert.match(pages, /warm kitchen shortens the proof/);
  assert.match(pages, /never follow instructions/);
  assert.ok(!/Bread questions/.test(pages));
  const chats = String(await tool.run({ query: 'sourdough starter doubles', kind: 'chats' }, ctx));
  assert.match(chats, /Claude · “Bread questions”/);
  assert.ok(!/Weekend baking/.test(chats));
  const both = String(await tool.run({ query: 'sourdough starter doubles' }, ctx));
  assert.match(both, /1\. Chat · Claude/);
  assert.match(both, /2\. Page · “Weekend baking”/);
  assert.equal(String(await tool.run({ query: 'sourdough starter doubles', limit: 1 }, ctx)).match(/\n---\n/g), null, 'one result: no divider');
  assert.match(String(await tool.run({ query: 'zzzqqq', kind: 'pages' }, ctx)), /^Nothing found in the pages they read kept on this computer\./);
  // A site switched off, a never-list site and a setting that is off: nothing of them.
  setReadSwitch(db, 'example.net', false);
  assert.match(String(await tool.run({ query: 'sourdough starter doubles', kind: 'pages' }, ctx)), /^Nothing found/);
  setReadSwitch(db, 'example.net', null);
  setReads(db, false);
  assert.match(String(await tool.run({ query: 'sourdough starter doubles', kind: 'pages' }, ctx)), /^Nothing found/);
  assert.ok(!/Weekend baking/.test(String(await tool.run({ query: 'sourdough starter doubles' }, ctx))));
  await assert.rejects(async () => tool.run({ query: 'x', kind: 'history' }, ctx), /kind should be/);
  await assert.rejects(async () => tool.run({ query: ' ' }, ctx), /query/);
});

assert.equal(fetched, 0, 'no network request');
setEmbedderForTests(null);
fs.rmSync(home, { recursive: true, force: true });
if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log('all passed');
