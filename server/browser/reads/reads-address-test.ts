// Script tests for where the pages read show: the address bar's passage line (history.ts suggest), the search box's Pages you read
// group (search.ts findBrowsing), the routes of Remember what pages say (reads/routes.ts: the padlock's row and switch, a page's
// text, Forget this page's text, the state for Browser settings), and that agents are refused all of them.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reads/reads-address-test.ts
//   DATA_DIR=/tmp/hydor-test-reads-address node dist/dev/reads-address-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { Suggestion } from '../../../shared/browser.ts';
import type { ReadCopy, ReadResult, ReadsSite, ReadsStatus } from '../../../shared/reads.ts';
import { HttpError } from '../../auth.ts';
import { openDb, kvSet, type DB } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { ruleFor } from '../../guide/api.ts';
import { setEmbedderForTests } from '../../memory/embed.ts';
import { addVisit, clearSuggestCache, suggest, type SuggestInput } from '../history.ts';
import { fillBrowserVectors } from '../meaning.ts';
import { findBrowsing } from '../search.ts';
import { setReadSwitch } from '../site-memory.ts';
import { readsRoutes, siteState } from './routes.ts';
import { keptHistoryIds, saveRead } from './store.ts';
import { PREFS_KEY } from './switch.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.HYDOR_EMBED = 'off';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-reads-address-test-'));
let n = 0;
const setReads = (db: DB, on: boolean, never: string[] = []) => kvSet(db, PREFS_KEY, JSON.stringify({ rememberPages: on, rememberNever: never }));
const fresh = (on = true): DB => {
  const db = openDb(path.join(home, `t${n++}.db`));
  setReads(db, on);
  return db;
};
const T0 = Date.parse('2026-12-03T10:00:00Z');
const FILLER = 'The page goes on for a while with ordinary sentences about the weather, the timetable and a long list of other things. ';
const text = (detail: string) => `${FILLER.repeat(6)}\n${detail}\n${FILLER.repeat(6)}`;
const BLOOM = 'A bloom filter with 10 bits per key reaches a false-positive rate of about one percent; the table lists rates for 8, 10 and 12 bits.';

function seed(db: DB) {
  addVisit(db, 'https://blog.example.org/filters', 'Probabilistic structures', false, T0);
  saveRead(db, { url: 'https://blog.example.org/filters', title: 'Probabilistic structures', text: text(BLOOM), why: 'dwell' }, T0);
  addVisit(db, 'https://docs.example.com/rust', 'The Rust Book', false, T0 + 1);
  saveRead(db, { url: 'https://docs.example.com/rust', title: 'The Rust Book', text: text('Every value has one owner, and when the owner goes out of scope the value is dropped.'), why: 'dwell' }, T0 + 1000);
}
const input = (q: string, o: Partial<SuggestInput> = {}): SuggestInput => ({ q, address: null, tabs: [], bookmarks: [], prefs: { engine: 'google', suggest: false }, now: T0 + 10_000, ...o });
const pageItems = (items: Suggestion[]) => items.filter((i): i is Extract<Suggestion, { kind: 'page' }> => i.kind === 'page');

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

await test('the address bar shows a page whose body has the words: its title, a line of the passage and when it was read; after the history rows', async () => {
  clearSuggestCache();
  const db = fresh();
  seed(db);
  const r = await suggest(db, input('false-positive rates bloom'));
  const pages = pageItems(r.items);
  assert.equal(pages.length, 1);
  assert.deepEqual([pages[0].url, pages[0].title, pages[0].readAt], ['https://blog.example.org/filters', 'Probabilistic structures', T0]);
  assert.match(pages[0].passage, /false-positive rate/);
  // A history row that holds the words in its title comes first, then the page by passage (not twice when it is the same page).
  addVisit(db, 'https://news.example.net/rates', 'False-positive rates in practice', false, T0 + 5);
  const both = (await suggest(db, input('false-positive rates'))).items;
  assert.deepEqual(both.map((i) => `${i.kind}:${'url' in i ? i.url : ''}`), ['history:https://news.example.net/rates', 'page:https://blog.example.org/filters']);
  // The page that is both a history row (title has the words) and has the passage is shown once.
  const same = (await suggest(db, input('probabilistic structures bloom'))).items;
  assert.equal(same.filter((i) => 'url' in i && i.url === 'https://blog.example.org/filters').length, 1);
});

await test('with the setting off, from a site switched off, one on the never list, or one the engine’s own leave-out hides: no passage line', async () => {
  clearSuggestCache();
  const db = fresh();
  seed(db);
  const q = input('false-positive rates bloom');
  assert.equal(pageItems((await suggest(db, q)).items).length, 1);
  assert.equal(pageItems((await suggest(db, { ...q, leaveOut: (u) => u.includes('blog.example.org') })).items).length, 0);
  setReadSwitch(db, 'blog.example.org', false);
  assert.equal(pageItems((await suggest(db, q)).items).length, 0, 'the site is off');
  setReadSwitch(db, 'blog.example.org', null);
  setReads(db, true, ['example.org']);
  assert.equal(pageItems((await suggest(db, q)).items).length, 0, 'on the never list');
  setReads(db, false);
  assert.equal(pageItems((await suggest(db, q)).items).length, 0, 'the setting is off');
  // An address typed, or a search typed as words the engine would take (too short): no lookup.
  setReads(db, true);
  assert.equal(pageItems((await suggest(db, input('ab'))).items).length, 0);
  assert.equal(pageItems((await suggest(db, input('https://blog.example.org/filters', { address: 'https://blog.example.org/filters' }))).items).length, 0);
});

await test('the pages take at most two places, and leave room for the engine’s suggestions', async () => {
  clearSuggestCache();
  const db = fresh();
  for (let i = 0; i < 5; i++) {
    const url = `https://blog.example.org/post-${i}`;
    addVisit(db, url, `Post ${i}`, false, T0 + i);
    saveRead(db, { url, title: `Post ${i}`, text: text(`The marmalade recipe number ${i} uses bitter oranges and a long slow simmer.`), why: 'dwell' }, T0 + i);
  }
  const r = await suggest(db, input('marmalade recipe bitter'));
  assert.equal(pageItems(r.items).length, 2);
  assert.ok(r.items.length <= 10);
});

await test('the search box’s Pages you read group: kind page, with its title, address, line and day; only while the setting is on', async () => {
  const db = fresh();
  seed(db);
  const found = await findBrowsing(db, 'false-positive rates bloom', { vector: null });
  const page = found.filter((f) => f.kind === 'page');
  assert.equal(page.length, 1);
  assert.deepEqual([page[0].title, page[0].url, page[0].at], ['Probabilistic structures', 'https://blog.example.org/filters', T0]);
  assert.match(page[0].line!, /false-positive rate/);
  setReads(db, false);
  assert.equal((await findBrowsing(db, 'false-positive rates bloom', { vector: null })).filter((f) => f.kind === 'page').length, 0);
  // By meaning too (a made-up embedder).
  setReads(db, true);
  setEmbedderForTests(async (texts) => texts.map((t) => {
    const v = new Float32Array(768);
    for (const w of t.toLowerCase().match(/[a-z]{5,}/g) ?? []) if (!FILLER.includes(w)) v[[...w].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 768] += 1;
    const norm = Math.hypot(...v) || 1;
    return v.map((x) => x / norm) as Float32Array;
  }));
  while ((await fillBrowserVectors(db, { wait: true })) > 0);
  const byMeaning = await findBrowsing(db, 'owner scope dropped value', { kinds: ['passage'] });
  assert.equal(byMeaning[0]?.url, 'https://docs.example.com/rust');
  setEmbedderForTests(null);
});

await test('the padlock: a site is on, off by its switch, on the never list (and back on by its own switch), or has none (private, not a website, setting off)', () => {
  const db = fresh();
  assert.deepEqual(siteState(db, 'https://www.example.org/a'), { host: 'example.org', remembered: true, state: 'on', mine: null });
  setReadSwitch(db, 'example.org', false);
  assert.deepEqual(siteState(db, 'https://example.org/a'), { host: 'example.org', remembered: false, state: 'site-off', mine: false });
  const bank = siteState(db, 'https://www.chase.com/personal');
  assert.deepEqual([bank.remembered, bank.state, bank.group], [false, 'never', 'banking']);
  setReadSwitch(db, 'chase.com', true);
  assert.deepEqual([siteState(db, 'https://www.chase.com/personal').remembered, siteState(db, 'https://www.chase.com/personal').mine], [true, true]);
  assert.equal(siteState(db, 'https://example.net/a', true).state, 'private');
  assert.equal(siteState(db, 'about:blank').state, 'page');
  setReads(db, false);
  assert.equal(siteState(db, 'https://example.net/a').state, 'setting-off');
  setReads(db, true);
  assert.equal(siteState(db, 'http://localhost:3000/').group, 'local');
});

await test('the routes: state, the site’s switch, results, a page’s text, Forget this page’s text; agents are refused all of them', async () => {
  for (const [m, p] of [
    ['GET', '/api/browser/browsing/reads'],
    ['GET', '/api/browser/browsing/reads/status'],
    ['GET', '/api/browser/browsing/reads/site'],
    ['PUT', '/api/browser/browsing/reads/site'],
    ['GET', '/api/browser/browsing/reads/1'],
    ['DELETE', '/api/browser/browsing/reads'],
    ['DELETE', '/api/browser/browsing/reads/1'],
    ['POST', '/api/browser/browsing/reads/forget'],
  ])
    assert.equal(ruleFor(m, p).level, 'refuse', `${m} ${p}`);
  const db = fresh();
  seed(db);
  const app = Fastify();
  app.setErrorHandler((e, _req, reply) => reply.code(e instanceof HttpError ? e.status : 500).send({ error: (e as Error).message }));
  let told = 0;
  readsRoutes({ app, db, broadcast: () => {} } as unknown as Deps, { changed: () => told++ });
  const call = async <T>(method: 'GET' | 'PUT' | 'DELETE' | 'POST', url: string, body?: object) => {
    const r = await app.inject({ method, url, ...(body ? { payload: body } : {}) });
    return { status: r.statusCode, body: r.json() as T };
  };
  const st = (await call<ReadsStatus>('GET', '/api/browser/browsing/reads/status')).body;
  assert.deepEqual([st.on, st.pages, st.withText, st.passages > 0, st.vectorsWaiting > 0], [true, 2, 2, true, true]);
  assert.ok(st.never.groups.some((g) => g.id === 'banking' && g.sites > 5));
  assert.deepEqual(st.never.added, []);
  assert.equal((await call<ReadsSite>('GET', '/api/browser/browsing/reads/site?url=' + encodeURIComponent('https://www.chase.com/x'))).body.state, 'never');
  const put = await call<ReadsStatus>('PUT', '/api/browser/browsing/reads/site', { host: 'blog.example.org', on: false });
  assert.deepEqual(put.body.sites, [{ host: 'blog.example.org', on: false }]);
  assert.equal(told, 1);
  assert.equal((await call('PUT', '/api/browser/browsing/reads/site', { host: 'x.test', on: 'yes' })).status, 400);
  assert.equal((await call('PUT', '/api/browser/browsing/reads/site', { on: true })).status, 400);
  assert.deepEqual((await call<ReadsStatus>('PUT', '/api/browser/browsing/reads/site', { host: 'blog.example.org', on: null })).body.sites, []);
  const found = (await call<{ pages: ReadResult[] }>('GET', '/api/browser/browsing/reads?q=' + encodeURIComponent('false-positive rates'))).body.pages;
  assert.equal(found.length, 1);
  assert.ok(!('text' in found[0]), 'a line, not the page');
  const copy = (await call<ReadCopy>('GET', `/api/browser/browsing/reads/${found[0].id}`)).body;
  assert.equal(copy.read.url, 'https://blog.example.org/filters');
  assert.match(copy.text, /bloom filter with 10 bits per key/);
  assert.equal((await call('GET', '/api/browser/browsing/reads/9999')).status, 404);
  assert.equal((await call('GET', '/api/browser/browsing/reads/abc')).status, 404);
  assert.ok(keptHistoryIds(db, [1, 2, 3]).has(1));
  assert.equal((await call('DELETE', `/api/browser/browsing/reads/${found[0].id}`)).status, 200);
  assert.equal((await call('GET', `/api/browser/browsing/reads/${found[0].id}`)).status, 404);
  assert.equal((await call('DELETE', `/api/browser/browsing/reads/${found[0].id}`)).status, 404);
  assert.equal(keptHistoryIds(db, [1, 2]).has(1), false);
  const f = (await call<{ had: boolean; pages: number }>('POST', '/api/browser/browsing/reads/forget', { url: 'https://docs.example.com/rust' })).body;
  assert.deepEqual([f.had, f.pages], [true, 0]);
  assert.equal((await call('POST', '/api/browser/browsing/reads/forget', {})).status, 400);
  await app.close();
});

await test('Forget all the page text: every page’s text goes, the history stays, the reader starts over', async () => {
  const db = fresh();
  seed(db);
  const app = Fastify();
  let cleared = 0;
  readsRoutes({ app, db, broadcast: () => {} } as unknown as Deps, { changed: () => {}, cleared: () => cleared++ });
  const r = await app.inject({ method: 'DELETE', url: '/api/browser/browsing/reads' });
  const body = r.json() as { removed: number; pages: number; passages: number };
  assert.deepEqual([r.statusCode, body.removed, body.pages, body.passages, cleared], [200, 2, 0, 0, 1]);
  assert.equal((db.prepare('select count(*) as n from browser_history').get() as { n: number }).n, 2, 'the history stays');
  await app.close();
});

setEmbedderForTests(null);
fs.rmSync(home, { recursive: true, force: true });
if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log('all passed');
