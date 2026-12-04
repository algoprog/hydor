// Script tests for You've seen this before (seen/): the decision with made-up vectors (floor, stand-out, small sources, one chip,
// the setting's levels), what is kept (Not useful, the counts, the tuning), the matching of a page against notes, documents,
// wiki and highlights with a made-up embedder and the network made to fail, the watch on fake tabs (what never shows a chip: a
// private tab, a switched-off site, a search results page, the same address), and the routes, which agents are refused.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/seen/seen-test.ts
//   DATA_DIR=/tmp/hydor-test-seen node dist/dev/seen-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { SeenSource } from '../../../shared/seen.ts';
import { kvSet, openDb, type DB } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { ruleFor } from '../../guide/api.ts';
import { fillVectors } from '../../knowledge/indexer.ts';
import { createBase, saveDoc } from '../../knowledge/store.ts';
import { setEmbedderForTests } from '../../memory/embed.ts';
import { addEntry, words } from '../../memory/store.ts';
import * as vec from '../../memory/vectors.ts';
import { createSpace } from '../../spaces/index.ts';
import { browsingPrefs, setBrowsingPrefs } from '../browsing.ts';
import { addHighlight, clearHighlights, removeHighlight, setNote } from '../highlights.ts';
import { browserVectorCounts, fillBrowserVectors } from '../meaning.ts';
import type { Match } from '../local-match.ts';
import { rememberableSeen } from '../rememberable.ts';
import { seenSwitch, setSeenSwitch } from '../site-memory.ts';
import { barsFor, decide, FEW, passes } from './decide.ts';
import { seenMatches, viewOf as columnRow } from './match.ts';
import { isHomePage, isResultsPage, probeScript, type Probe } from './page.ts';
import { seenRoutes } from './routes.ts';
import { dropMutes, dropStats, MAX_STEPS, mute, muted, muteKey, pruneMute, record, stats, tuning, WEEK_MS, WINDOW } from './store.ts';
import { allProvisional, PROVISIONAL, setThresholdsForTests, thresholdFor } from './thresholds.ts';
import { SeenWatch, type WatchTab } from './watch.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.HYDOR_EMBED = 'off';
// Nothing here may reach the network.
let fetched = 0;
globalThis.fetch = (async () => {
  fetched++;
  throw new Error('no network in You’ve seen this before');
}) as typeof fetch;

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-seen-test-'));
let n = 0;
function fresh(on = true): DB {
  const db = openDb(path.join(home, `t${n++}.db`));
  kvSet(db, 'memory.meaning', '1');
  if (on) setBrowsingPrefs(db, { seenBefore: true });
  return db;
}
const by = { source: 'user' } as const;

// ---- a made-up embedder: each word a fixed random direction, a text the sum of its words ---------------------------------

function direction(w: string): Float32Array {
  let s = 0;
  for (const ch of w) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const v = new Float32Array(vec.DIM);
  for (let i = 0; i < vec.DIM; i++) {
    let h = (s ^ Math.imul(i + 1, 0x9e3779b9)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    v[i] = (h / 0xffffffff) * 2 - 1;
  }
  return v;
}
const fake = (text: string): Float32Array => {
  const v = new Float32Array(vec.DIM);
  for (const w of words(text)) {
    const d = direction(w);
    for (let i = 0; i < vec.DIM; i++) v[i] += d[i];
  }
  const len = Math.hypot(...v) || 1;
  return v.map((x) => x / len);
};
vec.setCodebookForTests(new Float32Array(vec.DIM * 16).map((_, i) => -0.12 + ((i % 16) * 0.24) / 15));
setEmbedderForTests(async (texts) => texts.map(fake));

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

/** A match as matchLocal makes it, for the decision's tests. */
const m = (source: SeenSource, o: Partial<Match> = {}): Match => ({ source, ref: o.ref ?? `${source}-1`, title: 'A', place: 'Notes', passage: 'text', score: 1, stand: 5, cosine: 0.8, n: 100, ...o });

// ---- the decision -------------------------------------------------------------------------------------------------------

test('the bar: a cosine of at least T and a stand-out of at least Z; words alone never pass; a small source needs only its floor', () => {
  const t = thresholdFor('notes');
  assert.equal(t.provisional, true, 'the shipped thresholds are provisional');
  assert.ok(passes(m('notes', { cosine: t.T, stand: t.Z }), t));
  assert.ok(!passes(m('notes', { cosine: t.T - 0.01, stand: 50 }), t), 'a high stand-out is not enough under the floor');
  assert.ok(!passes(m('notes', { cosine: 0.99, stand: t.Z - 0.1 }), t), 'a high cosine is not trusted without standing out');
  assert.ok(!passes(m('notes', { cosine: undefined, stand: 40 }), t), 'found by its words alone: no cosine');
  assert.ok(!passes(m('notes', { cosine: 0.99, stand: null }), t), 'a source with a bulk and no stand-out measured');
  assert.ok(passes(m('notes', { cosine: t.T, stand: null, n: FEW - 1 }), t), 'fewer than 12 items: the floor alone decides');
  assert.ok(!passes(m('notes', { cosine: t.T - 0.01, stand: null, n: FEW - 1 }), t));
  assert.ok(!passes(m('notes', { cosine: 0.99, stand: 99 }), { ...t, off: true }), 'a source that is off shows nothing');
});

test('one chip: the source that stands out most names it, the others are listed in the column', () => {
  const v = decide([m('notes', { stand: 6, place: 'Project X', ref: 'a' }), m('notes', { stand: 5, place: 'Project X', ref: 'b' }), m('docs', { stand: 9, place: 'Papers', ref: 'kb:1', path: 'a.pdf' }), m('highlights', { cosine: 0.4, stand: 50 })]);
  assert.deepEqual(v.chip, { count: 1, source: 'docs', place: 'Papers', also: ['notes'] });
  assert.equal(v.shown.length, 3, 'the highlight under its floor is not there');
  const notes = decide([m('notes', { stand: 6, place: 'Project X', ref: 'a' }), m('notes', { stand: 5, place: 'Project X', ref: 'b' })]);
  assert.deepEqual(notes.chip, { count: 2, source: 'notes', place: 'Project X' });
  const saved = decide([m('docs', { url: 'https://example.com/x', place: 'Papers' })]);
  assert.equal(saved.chip?.saved, true, 'a saved page is named as one');
  assert.equal(decide([]).chip, null);
  assert.equal(decide([m('notes', { stand: 1 })]).chip, null);
  const many = decide(Array.from({ length: 9 }, (_, i) => m('notes', { ref: `n${i}`, stand: 5 + i })));
  assert.equal(many.shown.length, 5, 'at most five a source');
  assert.equal(many.shown[0].ref, 'n8', 'strongest first');
});

test('Show fewer and Show more move every bar; the labelled set’s file replaces a source’s guess, a source that failed it is off', () => {
  const base = thresholdFor('wiki');
  const fewer = thresholdFor('wiki', 'fewer');
  const more = thresholdFor('wiki', 'more');
  assert.ok(fewer.T > base.T && fewer.Z > base.Z && more.T < base.T && more.Z < base.Z);
  assert.equal(Math.round((fewer.T - base.T) * 100) / 100, 0.04);
  assert.equal(thresholdFor('wiki', 'default', 2).T, Math.round((base.T + 0.04) * 1000) / 1000, 'two dismissal steps');
  assert.ok(allProvisional());
  setThresholdsForTests({ version: 1, sources: { notes: { T: 0.7, Z: 3, provisional: false, shown: 60, useful: 55, lower: 0.82 }, wiki: { T: 0.9, Z: 9, provisional: false, off: true } } });
  assert.deepEqual(thresholdFor('notes'), { T: 0.7, Z: 3, provisional: false });
  assert.equal(thresholdFor('wiki').off, true);
  assert.deepEqual(thresholdFor('docs'), { T: PROVISIONAL.docs.T, Z: PROVISIONAL.docs.Z, provisional: true }, 'a source the file leaves out keeps its guess');
  assert.ok(!allProvisional());
  assert.equal(decide([m('wiki', { stand: 99, cosine: 0.99 })], barsFor()).chip, null, 'an off source never shows');
  setThresholdsForTests(undefined);
});

// ---- what is kept -------------------------------------------------------------------------------------------------------

test('Not useful: the pair stays out on that site; three in a week turn the chip off for the site', () => {
  const db = fresh();
  const t0 = Date.parse('2026-12-04T10:00:00Z');
  assert.equal(mute(db, 'www.example.com', 'notes', '7', t0).silenced, false);
  assert.ok(muted(db, 'example.com').has('notes:7'));
  assert.ok(!muted(db, 'other.org').has('notes:7'), 'only on that site');
  assert.equal(mute(db, 'example.com', 'docs', 'a.md', t0 + 1000).silenced, false);
  assert.equal(seenSwitch(db, 'example.com'), undefined);
  assert.equal(mute(db, 'example.com', 'highlights', 'h1', t0 + 2000).silenced, true);
  assert.equal(seenSwitch(db, 'example.com'), false, 'the site’s switch is off now');
  // Three over more than a week do not.
  mute(db, 'slow.net', 'notes', '1', t0);
  mute(db, 'slow.net', 'notes', '2', t0 + WEEK_MS / 2);
  assert.equal(mute(db, 'slow.net', 'notes', '3', t0 + WEEK_MS + 1000).silenced, false);
  assert.equal(muteKey({ source: 'docs', ref: 'kb:9', path: 'papers/a.pdf' }), 'papers/a.pdf', 'a document is muted by its path: its passages’ numbers change');
  assert.equal(muteKey({ source: 'notes', ref: '4' }), '4');
});

test('the pairs of items that are gone, and of a time range or a site, are forgotten', () => {
  const db = fresh();
  mute(db, 'a.com', 'notes', '1', 1000);
  mute(db, 'a.com', 'notes', '2', 5000);
  mute(db, 'docs.a.com', 'docs', 'x.md', 5000);
  mute(db, 'b.com', 'highlights', 'h', 9000);
  pruneMute(db, (s, k) => !(s === 'notes' && k === '1'));
  assert.deepEqual([...muted(db, 'a.com')], ['notes:2']);
  dropMutes(db, { since: 6000 });
  assert.equal(muted(db, 'b.com').size, 0, 'the history cleared from then on');
  assert.equal(muted(db, 'a.com').size, 1);
  dropMutes(db, { site: 'a.com' });
  assert.equal(muted(db, 'a.com').size + muted(db, 'docs.a.com').size, 0, 'a site’s data, with its subdomains');
});

test('the counts: shown, opened, dismissed, ignored a day and a source; cleared from a time on', () => {
  const db = fresh();
  const d1 = Date.parse('2026-12-01T12:00:00Z');
  const d2 = Date.parse('2026-12-03T12:00:00Z');
  for (let i = 0; i < 4; i++) record(db, 'notes', 'shown', d1);
  record(db, 'notes', 'opened', d1);
  record(db, 'docs', 'shown', d2);
  record(db, 'docs', 'dismissed', d2);
  record(db, 'docs', 'ignored', d2);
  const s = stats(db);
  assert.deepEqual([s.shown, s.opened, s.dismissed, s.ignored], [5, 1, 1, 1]);
  assert.deepEqual(s.bySource.notes, { shown: 4, opened: 1, dismissed: 0, ignored: 0 });
  dropStats(db, Date.parse('2026-12-02T00:00:00Z'));
  assert.equal(stats(db).shown, 4, 'the days from then on went');
  dropStats(db);
  assert.equal(stats(db).shown, 0);
});

test('tuning: more than a quarter of a source’s last 40 chips marked not useful raises its cosine bar one step; a quarter does not', () => {
  const db = fresh();
  /** A window of chips, the first `bad` of them marked not useful as they were shown. */
  const window = (source: SeenSource, bad: number) => {
    for (let i = 0; i < WINDOW; i++) {
      if (i < bad) record(db, source, 'dismissed');
      record(db, source, 'shown');
    }
  };
  window('notes', WINDOW / 4);
  assert.deepEqual(tuning(db), {}, 'exactly a quarter (10 of 40) is not too many');
  window('docs', WINDOW / 4 + 1);
  assert.deepEqual(tuning(db), { docs: 1 });
  assert.equal(barsFor('default', tuning(db))('docs').T, Math.round((PROVISIONAL.docs.T + 0.02) * 1000) / 1000);
  assert.equal(barsFor('default', tuning(db))('notes').T, PROVISIONAL.notes.T, 'the other sources keep theirs');
  for (let round = 0; round < 8; round++) window('docs', WINDOW / 2);
  assert.equal(tuning(db).docs, MAX_STEPS, 'it rises only so far');
});

// ---- the page's own kind ------------------------------------------------------------------------------------------------

test('search results pages and home pages are told by their shape', () => {
  for (const u of ['https://www.google.com/search?q=sourdough', 'https://duckduckgo.com/?q=sourdough', 'https://www.bing.com/search?q=a', 'https://en.wikipedia.org/w/index.php?search=bread&title=Special:Search', 'https://github.com/search?q=hydor', 'https://example.com/search/?q=x'])
    assert.ok(isResultsPage(u) || /wikipedia/.test(u), u);
  for (const u of ['https://example.com/blog/sourdough', 'https://example.com/search-engines-explained', 'https://www.google.com/maps'])
    assert.ok(!isResultsPage(u), u);
  assert.ok(isHomePage('https://example.com/') && isHomePage('https://example.com'));
  assert.ok(!isHomePage('https://example.com/?ref=a') && !isHomePage('https://example.com/blog'));
});

test('rememberable: a private tab, another kind of address, the setting off, a switched-off or never-listed site, a password in view', () => {
  const db = fresh(false);
  const tab = { url: 'https://example.com/post', incognito: false };
  assert.deepEqual(rememberableSeen(db, tab), { ok: false, why: 'off' });
  setBrowsingPrefs(db, { seenBefore: true });
  assert.deepEqual(rememberableSeen(db, tab), { ok: true, host: 'example.com' });
  assert.deepEqual(rememberableSeen(db, { ...tab, incognito: true }), { ok: false, why: 'private' });
  assert.deepEqual(rememberableSeen(db, { url: 'file:///home/a/b.html', incognito: false }), { ok: false, why: 'page' });
  assert.deepEqual(rememberableSeen(db, { url: 'about:blank', incognito: false }), { ok: false, why: 'page' });
  assert.deepEqual(rememberableSeen(db, tab, { sensitive: true }), { ok: false, why: 'sensitive' });
  assert.deepEqual(rememberableSeen(db, tab, { error: true }), { ok: false, why: 'error' });
  setSeenSwitch(db, 'example.com', false);
  assert.deepEqual(rememberableSeen(db, { ...tab, url: 'https://docs.example.com/x' }), { ok: false, why: 'site' }, 'a site covers its subdomains');
  setSeenSwitch(db, 'example.com', null);
  assert.equal(rememberableSeen(db, { url: 'http://localhost:3000/', incognito: false }).ok, false);
  assert.equal(rememberableSeen(db, { url: 'https://mail.google.com/mail/u/0/', incognito: false }).ok, false, 'mail is on the never list');
  assert.equal(rememberableSeen(db, { url: 'https://claude.ai/chat/1', incognito: false }).ok, false, 'the AI sites are kept apart');
  setSeenSwitch(db, 'mail.google.com', true);
  assert.equal(rememberableSeen(db, { url: 'https://mail.google.com/mail/u/0/', incognito: false }).ok, true, 'a site’s own switch on turns a listed site back on');
  setSeenSwitch(db, 'claude.ai', true);
  setSeenSwitch(db, 'localhost', true);
  assert.equal(rememberableSeen(db, { url: 'https://claude.ai/chat/1', incognito: false }).ok, false, 'but never the AI sites');
  assert.equal(rememberableSeen(db, { url: 'http://localhost:3000/', incognito: false }).ok, false, 'nor a local address');
});

// ---- matching, end to end -----------------------------------------------------------------------------------------------

const STARTER = 'Sourdough starter: feed it at 100% hydration every twelve hours and keep it at 24 degrees';
const PAGE_TEXT = 'Sourdough starter feeding guide\nHow to feed a sourdough starter at 100% hydration every twelve hours, kept at 24 degrees. A healthy starter doubles within a few hours.';

/** How many things about nothing alike each source holds: a bulk to stand out from (with a dozen, the match itself is most of the spread). */
const NOISE = 80;

/** A made-up library: one thing about sourdough in each place, among twelve and more that are about nothing alike. */
async function library(db: DB) {
  const project = path.join(home, 'bakery-notes');
  const ids: Record<string, number> = {};
  ids.starter = addEntry(db, { scope: 'repo', scopeKey: project, text: STARTER, title: 'Starter schedule' }, by).id;
  const noise: { id: number; text: string }[] = [];
  for (let i = 0; i < NOISE; i++) {
    const text = `Unrelated thought ${i}: ${['tulip', 'granite', 'regatta', 'sonata', 'quasar', 'lichen', 'pelican'].map((w, j) => `${w}${i * 7 + j}`).join(' ')}`;
    noise.push({ id: addEntry(db, { scope: 'global', scopeKey: '', text }, by).id, text });
  }
  vec.setVectors(db, [{ id: ids.starter, vector: fake(STARTER) }, ...noise.map((x) => ({ id: x.id, vector: fake(x.text) }))]);
  // Documents: a paper and a saved copy of the very page, among others.
  fs.mkdirSync(path.join(home, `baking${n}`), { recursive: true });
  const space = createSpace(db, { name: 'Baking', folder: path.join(home, `baking${n}`) });
  const base = createBase(db, { name: 'Baking papers', space: space.id });
  const doc = (p: string, title: string, text: string) => saveDoc(db, { base: base.id, source: 'src', path: p, title, format: 'md', size: text.length, mtime: 1, status: 'indexed', chunks: [{ text }] });
  doc('papers/starter.md', 'Feeding a starter', 'A sourdough starter should be fed at 100% hydration every twelve hours at 24 degrees, which keeps the yeast and the bacteria in balance.');
  doc('pages/saved.md', 'Sourdough starter feeding guide', '# Sourdough starter feeding guide\n\nSaved from https://bread.example/starter on 2026-12-03\n\nHow to feed a sourdough starter at 100% hydration every twelve hours.');
  for (let i = 0; i < NOISE; i++) doc(`other/${i}.md`, `Other ${i}`, `Quarterly ${i}: ${['marmot', 'cobalt', 'tundra', 'fjord', 'lantern', 'ember'].map((w, j) => `${w}${i * 5 + j}`).join(' ')}`);
  await fillVectors(db);
  // Highlights on other pages and on this one.
  addHighlight(db, { url: 'https://other.example/crumb', title: 'Crumb', text: 'feed a sourdough starter at 100% hydration every twelve hours, kept at 24 degrees' });
  addHighlight(db, { url: 'https://bread.example/starter', title: 'Starter guide', text: 'a sourdough starter at 100% hydration every twelve hours' });
  for (let i = 0; i < NOISE; i++) addHighlight(db, { url: `https://n${i}.example/p`, title: `Page ${i}`, text: `Highlight ${i}: ${['walrus', 'cypress', 'basalt', 'trellis'].map((w, j) => `${w}${i * 4 + j}`).join(' ')}` });
  while ((await fillBrowserVectors(db, { limit: 64 })) > 0);
  return { ids, project, base };
}

test('a page is matched against notes, documents, saved pages and highlights; the same address and what was marked stay out', async () => {
  const db = fresh();
  const { ids } = await library(db);
  assert.equal(browserVectorCounts(db).highlight, NOISE + 2, 'every highlight has a vector');
  const url = 'https://bread.example/starter';
  const q = { text: PAGE_TEXT, vector: fake(PAGE_TEXT), url, site: 'bread.example', level: 'default' as const };
  const r = await seenMatches(db, q);
  const found = r.found.map((x) => `${x.source}:${x.title}`);
  assert.ok(found.includes('notes:Starter schedule'), found.join(' | '));
  assert.ok(found.includes('docs:Feeding a starter'));
  assert.ok(!found.some((f) => f.includes('Sourdough starter feeding guide')), 'its own saved copy would only say "you have this"');
  const lights = r.found.filter((x) => x.source === 'highlights');
  assert.deepEqual(lights.map((x) => x.page), ['https://other.example/crumb'], 'and its own highlights');
  assert.deepEqual(r.shown.map((x) => x.source).sort(), ['docs', 'highlights', 'notes']);
  assert.ok(r.chip && r.chip.count >= 1);
  assert.equal(r.shown.find((x) => x.source === 'notes')!.place, 'bakery-notes', 'a project’s notes name the project');
  // Marked Not useful on this site: the pair never shows again here, and on another site it does.
  mute(db, 'bread.example', 'notes', String(ids.starter));
  const after = await seenMatches(db, q);
  assert.ok(!after.shown.some((x) => x.source === 'notes'));
  assert.ok((await seenMatches(db, { ...q, site: 'else.example' })).shown.some((x) => x.source === 'notes'));
  // A saved copy of another address is a match, and is a saved page.
  const other = await seenMatches(db, { ...q, url: 'https://elsewhere.example/starter' });
  assert.ok(other.found.some((x) => x.url === 'https://bread.example/starter'), 'a saved page of another address matches, with where it came from');
  // A page about nothing the library holds shows nothing.
  const away = 'Regional tram timetables\nThe tram lines of the old harbour district run every ten minutes on weekdays.';
  assert.equal((await seenMatches(db, { ...q, text: away, vector: fake(away), url: 'https://trams.example/', site: 'trams.example' })).chip, null);
});

test('a match makes no model call, no network request and no record that a note was used', async () => {
  const db = fresh();
  await library(db);
  const memory = () => JSON.stringify([db.prepare('select id, hits, hit_at, uses, given, updated_at from memory_entries order by id').all(), db.prepare('select * from memory_given').all()]);
  const before = memory();
  let embedded = 0;
  setEmbedderForTests(async (texts) => (embedded++, texts.map(fake)));
  fetched = 0;
  const r = await seenMatches(db, { text: PAGE_TEXT, vector: fake(PAGE_TEXT), url: 'https://x.example/a', site: 'x.example', level: 'default' });
  assert.ok(r.chip, 'something matched');
  assert.equal(embedded, 0, 'the page’s vector was given; matching embeds nothing');
  assert.equal(fetched, 0, 'no network');
  assert.equal(memory(), before, 'a note seen is not a note used: no note and no given row changed');
  assert.equal((db.prepare('select count(*) as n from memory_given').get() as { n: number }).n, 0, 'opening the column logs no memory_given row');
  setEmbedderForTests(async (texts) => texts.map(fake));
});

test('a highlight’s vector goes when the highlight goes or its note changes', async () => {
  const db = fresh();
  const h = addHighlight(db, { url: 'https://a.example/x', title: 'T', text: 'the words that were marked on the page' })!;
  addHighlight(db, { url: 'https://a.example/y', title: 'T', text: 'other words that were marked on the page' });
  await fillBrowserVectors(db);
  assert.equal(browserVectorCounts(db).highlight, 2);
  setNote(db, h.id, 'my note');
  assert.equal(browserVectorCounts(db).highlight, 1, 'a changed note: made again');
  await fillBrowserVectors(db);
  assert.equal(browserVectorCounts(db).highlight, 2);
  removeHighlight(db, h.id);
  assert.equal(browserVectorCounts(db).highlight, 1);
  clearHighlights(db);
  assert.equal(browserVectorCounts(db).highlight, 0);
  assert.equal((db.prepare("select count(*) as n from browser_vectors where kind = 'highlight'").get() as { n: number }).n, 0, 'none in the table either');
});

// ---- the watch ----------------------------------------------------------------------------------------------------------

class FakeTab implements WatchTab {
  closed = false;
  navigating = false;
  loadedAt = 1;
  seen: WatchTab['seen'];
  readerable = false;
  evaluated = 0;
  reads = 0;
  changes = 0;
  owner = { changed: () => void this.changes++ };
  constructor(
    public targetId: string,
    public url: string,
    public text = PAGE_TEXT,
    public incognito = false,
    public probe: Partial<Probe> = {},
    public title = 'Sourdough starter feeding guide',
  ) {}
  async evaluate<T>(): Promise<T> {
    this.evaluated++;
    return { title: this.title, description: '', sensitive: false, typing: false, linky: false, chars: 5000, ...this.probe } as T;
  }
  async reader() {
    return null;
  }
  async readable() {
    this.reads++;
    return this.text;
  }
}
const viewOf = (tabs: FakeTab[], active: FakeTab | null) => ({ open: true, tabs: tabs.map((t) => ({ id: t.targetId, url: t.url, active: t === active, loading: t.navigating, loadedAt: t.loadedAt, private: t.incognito })) });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const watchOf = (db: DB, tabs: FakeTab[], o: ConstructorParameters<typeof SeenWatch>[2] = {}) => new SeenWatch(db, () => tabs, { delayMs: 15, gapMs: 0, ...o });

test('a page in front for the delay, that may be read, gets its chip; the page is looked at once', async () => {
  const db = fresh();
  await library(db);
  const tab = new FakeTab('t1', 'https://blog.example/sourdough');
  const w = watchOf(db, [tab]);
  w.seen(viewOf([tab], tab));
  assert.equal(tab.seen, undefined, 'not at once');
  await sleep(120);
  const chip = tab.seen as WatchTab['seen'];
  assert.ok(chip && chip.count >= 1, JSON.stringify(chip));
  assert.equal(tab.evaluated, 1);
  assert.equal(stats(db).shown, 1);
  const col = w.resultFor('t1')!;
  assert.ok(col.matches.length >= 1 && col.site === 'blog.example');
  assert.ok(col.matches.every((x) => x.passage.length <= 401));
  // The view changing again, with the same page, looks at nothing more.
  w.seen(viewOf([tab], tab));
  await sleep(60);
  assert.equal(tab.evaluated, 1, 'a page is looked at once');
  assert.equal(stats(db).shown, 1);
  // It goes with the page: counted as ignored, since nothing was done with it.
  tab.url = 'https://blog.example/other';
  tab.seen = undefined;
  w.seen(viewOf([tab], tab));
  assert.equal(stats(db).ignored, 1);
  assert.equal(w.resultFor('t1'), null);
  w.close();
});

test('a chip that was opened or marked is not ignored when it goes', async () => {
  const db = fresh();
  await library(db);
  const tab = new FakeTab('t1', 'https://blog.example/sourdough');
  const w = watchOf(db, [tab]);
  w.seen(viewOf([tab], tab));
  await sleep(120);
  assert.ok(tab.seen);
  w.acted('t1');
  tab.url = 'https://blog.example/else';
  w.seen(viewOf([tab], tab));
  assert.equal(stats(db).ignored, 0);
  w.close();
});

test('no chip, and nothing read from the page: a private tab, a site switched off, the setting off, a never-listed site', async () => {
  for (const [name, url, set, priv] of [
    ['a private tab', 'https://blog.example/sourdough', () => {}, true],
    ['a site switched off', 'https://blog.example/sourdough', (db: DB) => setSeenSwitch(db, 'blog.example', false), false],
    ['the setting off', 'https://blog.example/sourdough', (db: DB) => setBrowsingPrefs(db, { seenBefore: false }), false],
    ['mail', 'https://mail.google.com/mail/u/0/#inbox/abc', () => {}, false],
    ['a local page', 'http://localhost:8080/sourdough', () => {}, false],
    ['an AI site', 'https://claude.ai/chat/abc', () => {}, false],
  ] as [string, string, (db: DB) => void, boolean][]) {
    const db = fresh();
    await library(db);
    set(db);
    const tab = new FakeTab('t1', url, PAGE_TEXT, priv);
    const w = watchOf(db, [tab]);
    w.seen(viewOf([tab], tab));
    await sleep(100);
    assert.equal(tab.seen, undefined, name);
    assert.equal(tab.reads, 0, `${name}: its text was not read`);
    assert.equal(tab.evaluated, 0, `${name}: no script ran in the page at all`);
    w.close();
  }
});

test('no chip on a search results page, a home page, a page with a password in view, a page that is mostly links, or while typing', async () => {
  const db = fresh();
  await library(db);
  const cases: [string, FakeTab][] = [
    ['results', new FakeTab('a', 'https://www.google.com/search?q=sourdough+starter')],
    ['home', new FakeTab('b', 'https://blog.example/')],
    ['password', new FakeTab('c', 'https://blog.example/login-and-sourdough', PAGE_TEXT, false, { sensitive: true })],
    ['links', new FakeTab('d', 'https://blog.example/feed', PAGE_TEXT, false, { linky: true })],
    ['typing', new FakeTab('e', 'https://blog.example/comments', PAGE_TEXT, false, { typing: true })],
    ['empty', new FakeTab('f', 'https://blog.example/blank', PAGE_TEXT, false, { chars: 20 })],
  ];
  for (const [name, tab] of cases) {
    const w = watchOf(db, [tab], { delayMs: 10, typingMs: 20 });
    w.seen(viewOf([tab], tab));
    await sleep(name === 'typing' ? 250 : 90);
    assert.equal(tab.seen, undefined, name);
    assert.equal(tab.reads, 0, `${name}: the text was not read`);
    w.close();
  }
  assert.equal(cases[0][1].evaluated + cases[1][1].evaluated, 0, 'a results page and a home page are told by their address: the page is not looked at');
  assert.ok(cases[4][1].evaluated >= 2 && cases[4][1].evaluated <= 4, `typing: looked at again a few times, then left (${cases[4][1].evaluated})`);
});

test('no chip for the same address: a page’s own saved copy and its own highlights are not offered back', async () => {
  const db = fresh();
  await library(db);
  const own = new FakeTab('t1', 'https://bread.example/starter', 'Sourdough starter feeding guide\nHow to feed a sourdough starter at 100% hydration every twelve hours.');
  const w = watchOf(db, [own]);
  w.seen(viewOf([own], own));
  await sleep(120);
  const got = w.resultFor('t1')?.matches ?? [];
  assert.ok(!got.some((x) => x.url === 'https://bread.example/starter' || x.page === 'https://bread.example/starter'), JSON.stringify(got.map((x) => [x.source, x.title])));
  w.close();
});

test('a page not in front for the delay is not looked at; the page in a background tab waits for its turn at the front', async () => {
  const db = fresh();
  await library(db);
  const a = new FakeTab('a', 'https://blog.example/one');
  const b = new FakeTab('b', 'https://blog.example/two');
  const w = watchOf(db, [a, b], { delayMs: 40 });
  w.seen(viewOf([a, b], a));
  await sleep(15);
  w.seen(viewOf([a, b], b));
  await sleep(25);
  assert.equal(a.evaluated, 0, 'the first left the front before its delay');
  await sleep(60);
  assert.equal(b.evaluated, 1);
  assert.equal(a.evaluated, 0, 'and was never looked at in the background');
  w.close();
});

test('two tabs are not looked at within the gap of each other', async () => {
  const db = fresh();
  await library(db);
  const a = new FakeTab('a', 'https://blog.example/one');
  const b = new FakeTab('b', 'https://blog.example/two');
  const w = watchOf(db, [a, b], { delayMs: 10, gapMs: 400 });
  w.seen(viewOf([a, b], a));
  await sleep(100);
  assert.equal(a.evaluated, 1);
  w.seen(viewOf([a, b], b));
  await sleep(100);
  assert.equal(b.evaluated, 0, 'matched less than the gap ago: it waits');
  w.close();
});

test('the model not at hand in time: no chip and no second try for the page; the text it embeds is the title, the description and the start of the article', async () => {
  const db = fresh();
  await library(db);
  const tab = new FakeTab('t1', 'https://blog.example/sourdough', `${'Word '.repeat(600)}`);
  let asked = 0;
  let sent = '';
  const w = watchOf(db, [tab], { vector: async (_db, text) => (asked++, (sent = text), null) });
  w.seen(viewOf([tab], tab));
  await sleep(100);
  assert.equal(tab.seen, undefined);
  assert.equal(asked, 1);
  w.seen(viewOf([tab], tab));
  await sleep(60);
  assert.equal(asked, 1, 'no retry for that page');
  assert.ok(sent.startsWith('Sourdough starter feeding guide\nWord Word'), sent.slice(0, 80));
  assert.ok(sent.length <= 'Sourdough starter feeding guide\n'.length + 1400, `${sent.length} characters`);
  w.close();
});

test('turned on or off, or a site switched: chips are looked for again, or go', async () => {
  const db = fresh();
  await library(db);
  const tab = new FakeTab('t1', 'https://blog.example/sourdough');
  const w = watchOf(db, [tab]);
  w.seen(viewOf([tab], tab));
  await sleep(120);
  assert.ok(tab.seen);
  setSeenSwitch(db, 'blog.example', false);
  w.recheck();
  assert.equal(tab.seen, undefined, 'a site switched off: the chip goes at once');
  setSeenSwitch(db, 'blog.example', null);
  w.recheck();
  await sleep(120);
  assert.ok(tab.seen, 'and it is looked for again when the site is back on');
  setBrowsingPrefs(db, { seenBefore: false });
  w.recheck();
  assert.equal(tab.seen, undefined, 'the setting off: every chip goes');
  w.close();
});

test('the page code: a password in view, one in a hidden popup, words being typed, a page of links, the description', async () => {
  const { withPage } = await import('../reading/page-for-tests.ts');
  const html = (body: string, head = '') => `<html><head><title>T</title>${head}</head><body>${body}</body></html>`;
  const long = '<p>' + 'A paragraph of words that a person reads on this page. '.repeat(10) + '</p>';
  const ran = await withPage('seen-probe', {
    '/plain': html(long, '<meta name="description" content="About starters"><meta property="og:description" content="x">'),
    '/login': html(`${long}<form><input type="password" name="p"></form>`),
    '/popup': html(`${long}<div style="display:none"><input type="password"></div><div style="visibility:hidden"><input name="otp"></div>`),
    '/card': html(`${long}<input autocomplete="cc-number">`),
    '/typing': html(`${long}<textarea id="t"></textarea><script>document.getElementById('t').focus()</script>`),
    '/links': html(Array.from({ length: 20 }, (_, i) => `<p><a href="/x${i}">Headline number ${i} of the day</a></p>`).join('')),
  }, async (tab) => {
    const probe = async (p: string) => {
      await tab.load(p);
      return tab.evaluate<Probe>(probeScript());
    };
    const plain = await probe('/plain');
    assert.deepEqual([plain.sensitive, plain.typing, plain.linky, plain.description, plain.title], [false, false, false, 'About starters', 'T']);
    assert.equal((await probe('/login')).sensitive, true, 'a password in view');
    assert.equal((await probe('/popup')).sensitive, false, 'a hidden sign-in popup does not count');
    assert.equal((await probe('/card')).sensitive, true, 'a card number in view');
    assert.equal((await probe('/typing')).typing, true);
    assert.equal((await probe('/links')).linky, true);
  });
  if (ran === null) console.log('  (no Chromium found: the page code was not run)');
});

// ---- the routes ---------------------------------------------------------------------------------------------------------

test('the routes: the column, Not useful, opened, the counts and the sites; a private tab is refused; agents are refused all of it', async () => {
  const db = fresh();
  const { ids } = await library(db);
  const tab = new FakeTab('t1', 'https://blog.example/sourdough');
  const priv = new FakeTab('t2', 'https://blog.example/sourdough', PAGE_TEXT, true);
  const w = watchOf(db, [tab, priv]);
  const app = Fastify();
  app.setErrorHandler((e: Error & { status?: number }, _req, reply) => reply.code(e.status ?? 500).send({ error: e.message }));
  seenRoutes({ app, db, broadcast: () => {} } as unknown as Deps, w, () => [tab, priv]);
  const call = async (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => {
    const r = await app.inject({ method, url, payload });
    return { status: r.statusCode, body: r.json() as any };
  };
  w.seen(viewOf([tab, priv], tab));
  // The column: what the chip counted, asked for by the tab (the page sends nothing).
  const col = await call('POST', '/api/browser/browsing/seen/match', { tab: 't1' });
  assert.equal(col.status, 200);
  assert.ok(col.body.matches.some((x: { source: string }) => x.source === 'notes'), JSON.stringify(col.body));
  assert.ok(tab.seen, 'asking made the chip too');
  assert.equal((await call('POST', '/api/browser/browsing/seen/match', { tab: 't2' })).status, 409, 'a private tab');
  assert.equal((await call('POST', '/api/browser/browsing/seen/match', { tab: 'nope' })).status, 404);
  assert.equal((await call('POST', '/api/browser/browsing/seen/match', {})).status, 400);
  assert.equal((await call('POST', '/api/browser/browsing/seen/mute', { tab: 't2', source: 'notes', ref: '1' })).status, 409);
  // Opened is counted.
  assert.equal((await call('POST', '/api/browser/browsing/seen/opened', { tab: 't1', source: 'notes' })).status, 200);
  assert.equal((await call('POST', '/api/browser/browsing/seen/opened', { tab: 't1', source: 'nonsense' })).status, 400);
  // Not useful: counted, the pair is gone from the column, the chip is looked at again.
  const bad = await call('POST', '/api/browser/browsing/seen/mute', { tab: 't1', source: 'notes', ref: String(ids.starter) });
  assert.deepEqual(bad.body, { silenced: false, site: 'blog.example' });
  const again = await call('POST', '/api/browser/browsing/seen/match', { tab: 't1' });
  assert.ok(!again.body.matches.some((x: { source: string }) => x.source === 'notes'));
  const s = (await call('GET', '/api/browser/browsing/seen/stats')).body;
  assert.deepEqual([s.opened, s.dismissed], [1, 1]);
  // Sites.
  assert.deepEqual((await call('PUT', '/api/browser/browsing/seen/sites', { host: 'https://www.Blog.example', on: false, tab: 't1' })).body.sites, [{ host: 'blog.example', on: false }]);
  assert.equal(tab.seen, undefined, 'the chip goes with the site’s switch');
  assert.deepEqual((await call('PUT', '/api/browser/browsing/seen/sites', { host: 'blog.example', on: null })).body.sites, []);
  assert.equal((await call('PUT', '/api/browser/browsing/seen/sites', { host: 'blog.example', on: 'yes' })).status, 400);
  assert.equal((await call('PUT', '/api/browser/browsing/seen/sites', { on: true })).status, 400);
  for (const [m, u] of [['POST', '/api/browser/browsing/seen/match'], ['POST', '/api/browser/browsing/seen/mute'], ['POST', '/api/browser/browsing/seen/opened'], ['GET', '/api/browser/browsing/seen/stats'], ['GET', '/api/browser/browsing/seen/sites'], ['PUT', '/api/browser/browsing/seen/sites']])
    assert.equal(ruleFor(m, u).level, 'refuse', `${m} ${u}`);
  await app.close();
  w.close();
  assert.equal(fetched, 0, 'the routes asked the network for nothing');
});

test('the settings: off at first, a level of three, and nothing else changes with them', () => {
  const db = fresh(false);
  assert.deepEqual([browsingPrefs(db).seenBefore, browsingPrefs(db).seenLevel], [false, 'default']);
  assert.equal(setBrowsingPrefs(db, { seenBefore: true, seenLevel: 'fewer' }).seenLevel, 'fewer');
  assert.throws(() => setBrowsingPrefs(db, { seenLevel: 'lots' }), /seenLevel/);
  assert.throws(() => setBrowsingPrefs(db, { seenBefore: 'yes' }), /true or false/);
  assert.equal(browsingPrefs(db).seenLevel, 'fewer', 'a refused change keeps nothing');
});

test('the column reads a saved page by its own title, and a place is named only when every match is from it', () => {
  const saved = columnRow(m('docs', { title: 'milky-way.md', place: 'Papers', url: 'https://astro.example.net/milky-way', passage: '# Photographing the Milky Way\n\nSaved from https://astro.example.net/milky-way on 2026-12-03\n\nA star tracker turns the camera with the sky.' }));
  assert.equal(saved.title, 'Photographing the Milky Way', 'not the name of the file it was kept in');
  assert.equal(saved.passage, 'A star tracker turns the camera with the sky.', 'without its heading and the line that says where it came from');
  assert.equal(saved.saved, true);
  const plain = columnRow(m('docs', { title: 'cv.md', passage: '# CV\n\nPhD student in information retrieval.' }));
  assert.deepEqual([plain.title, plain.passage], ['cv.md', 'PhD student in information retrieval.'], 'a document keeps its own title');
  assert.equal(columnRow(m('notes', { title: '', passage: 'a note\nof two lines' })).passage, 'a note of two lines');
  const two = decide([m('notes', { place: 'bakery', ref: 'a' }), m('notes', { place: 'Notes', ref: 'b' })]);
  assert.equal(two.chip!.place, '', 'one note from a project and one about you: no place on the chip');
  assert.equal(decide([m('notes', { place: 'bakery', ref: 'a' }), m('notes', { place: 'bakery', ref: 'b' })]).chip!.place, 'bakery');
});

test('the code asks the network for nothing and calls no model', () => {
  for (const f of ['decide.ts', 'match.ts', 'page.ts', 'store.ts', 'thresholds.ts', 'watch.ts', 'routes.ts']) {
    const file = path.join(process.cwd(), 'server', 'browser', 'seen', f);
    if (!fs.existsSync(file)) continue;
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /\bfetch\s*\(|node:https?|safeFetch|WebSocket|helper(Json)?\(|from '\.\.\/\.\.\/helper/, f);
  }
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}`);
    throw e;
  }
}
setEmbedderForTests(null);
fs.rmSync(home, { recursive: true, force: true });
console.log(`ok ${passed} tests`);
process.exit(0);
