// Script tests for page memory (Remember what pages say): the store (reads/store.ts), its passages, and the rules that decide
// what is kept (rememberable.ts, never.ts, the sites' switches). A private tab, a switched-off site, a never-list site, a local
// address and a page with a visible password field make no row; a page read again moves or replaces its text; and every path
// that deletes history (a page removed, Clear browsing data for a time range, the trim at 20,000) takes the text, passages, words
// and vectors with it, so that a word only the page had is not in the database file afterwards.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reads/reads-test.ts
//   DATA_DIR=/tmp/hydor-test-reads node dist/dev/reads-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb, kvSet, type DB } from '../../db.ts';
import { setEmbedderForTests } from '../../memory/embed.ts';
import { PREFS_KEY as BROWSING_PREFS_KEY } from '../browsing.ts';
import { addVisit, clearHistory, MAX_HISTORY, mergeHistory, removeHistory, table as historyTable } from '../history.ts';
import { browserVectorCounts, fillBrowserVectors } from '../meaning.ts';
import { rememberablePage, readVisible } from '../rememberable.ts';
import { dropSiteMemory, readSwitch, readSwitches, setReadSwitch } from '../site-memory.ts';
import { neverWhy, shippedNever } from './never.ts';
import { cutPassages, MAX_PASSAGES, MAX_TEXT, MIN_PASSAGE } from './passages.ts';
import { clearReads, forgetRead, forgetReadOfUrl, isForgotten, readById, readOfUrl, readsStatus, readText, saveRead, MIN_BODY } from './store.ts';
import { PREFS_KEY } from './switch.ts';
import { VECTOR_MODEL } from '../../memory/vectors.ts';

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

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-reads-test-'));
let n = 0;
function fresh(on = true): DB {
  const db = openDb(path.join(home, `t${n++}.db`));
  if (on) setReads(db, true);
  return db;
}
const setReads = (db: DB, on: boolean, never: string[] = []) => kvSet(db, PREFS_KEY, JSON.stringify({ rememberPages: on, rememberNever: never }));
/** Whether a word is in the database file or its log: its last nine letters, since the index stores a word after the start it shares with the one before. */
const inFile = (db: DB, w: string) => onDisk(db).includes(w.slice(-9));
const onDisk = (db: DB) =>
  [db.name, `${db.name}-wal`]
    .filter((f) => fs.existsSync(f))
    .map((f) => fs.readFileSync(f).toString('latin1').toLowerCase())
    .join('\n');

/** A page's text of some paragraphs, each of a few sentences. */
const para = (word: string, i: number) => `Paragraph ${i} about ${word}. ${'The filter keeps a small table of bits and answers membership with a known false positive rate. '.repeat(3)}`;
const body = (word: string, paragraphs = 8) => Array.from({ length: paragraphs }, (_, i) => para(i === 2 ? word : 'bits', i)).join('\n');
const DAY = 86_400_000;
const T0 = Date.parse('2026-12-01T10:00:00Z');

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

await test('the setting is the one the Browser keeps', () => {
  assert.equal(PREFS_KEY, BROWSING_PREFS_KEY);
});

await test('passages: places in the text, about a thousand characters, overlapping, at most 60, none under 40 characters', () => {
  const text = body('zebra', 30);
  const spans = cutPassages(text);
  assert.ok(spans.length > 5 && spans.length <= MAX_PASSAGES, String(spans.length));
  for (const s of spans) {
    assert.ok(s.end - s.start >= MIN_PASSAGE);
    assert.ok(s.end - s.start <= 1300, `${s.end - s.start}`);
  }
  // Each opens inside the one before (a few words repeated), and none is out of order.
  for (let i = 1; i < spans.length; i++) {
    assert.ok(spans[i].start > spans[i - 1].start && spans[i].end > spans[i - 1].end);
    assert.ok(spans[i].start < spans[i - 1].end, 'overlaps');
  }
  assert.deepEqual(cutPassages('short'), []);
  const one = cutPassages('x'.repeat(5000) + ' ' + 'y'.repeat(3000));
  assert.ok(one.length >= 5 && one.every((s) => s.end - s.start <= 1001));
  assert.ok(cutPassages('a long sentence. '.repeat(20_000)).length <= MAX_PASSAGES);
  assert.ok(MAX_TEXT === 60_000);
});

await test('rememberablePage: private, not a website, setting off, switched-off site, never list, local, AI site, password field, error page', () => {
  const db = fresh();
  const t = (url: string, incognito = false) => ({ url, incognito });
  const ok = (url: string, facts = {}) => rememberablePage(db, t(url), facts);
  assert.deepEqual(ok('https://www.example.org/post/1'), { ok: true, host: 'example.org' });
  assert.deepEqual(rememberablePage(db, t('https://example.org/', true)), { ok: false, why: 'private' });
  for (const u of ['about:blank', 'file:///home/a.html', 'chrome://settings', 'data:text/html,hi', 'view-source:https://example.org', 'https://']) assert.equal((ok(u) as { why: string }).why, 'page', u);
  setReads(db, false);
  assert.equal((ok('https://example.org/') as { why: string }).why, 'off');
  setReads(db, true);
  setReadSwitch(db, 'example.org', false);
  assert.equal((ok('https://docs.example.org/x') as { why: string }).why, 'site', 'a site covers its subdomains');
  assert.deepEqual(readSwitches(db), [{ host: 'example.org', on: false }]);
  setReadSwitch(db, 'example.org', null);
  assert.equal(ok('https://docs.example.org/x').ok, true);
  for (const u of ['https://mail.google.com/mail/u/0/', 'https://www.chase.com/personal', 'https://irs.gov/refunds', 'https://web.whatsapp.com/', 'https://vault.bitwarden.com/#/vault', 'https://accounts.google.com/signin', 'https://discord.com/channels/1/2'])
    assert.equal((ok(u) as { why: string }).why, 'never', u);
  assert.equal(ok('https://discord.com/blog/x').ok, true, 'a path pattern covers one part of a site');
  assert.equal(ok('https://x.com/messages/12').ok, false);
  assert.equal(ok('https://x.com/someone/status/1').ok, true);
  for (const u of ['http://localhost:3000/', 'http://192.168.1.5/admin', 'http://10.0.0.1/', 'http://[::1]/', 'http://intranet/wiki', 'https://nas.local/', 'https://app.corp/x', 'http://127.0.0.1:8790/'])
    assert.deepEqual([(ok(u) as { why: string }).why, (ok(u) as { group?: string }).group], ['never', 'local'], u);
  for (const u of ['https://chatgpt.com/c/abc', 'https://claude.ai/chat/x', 'https://gemini.google.com/app/1']) assert.deepEqual([(ok(u) as { why: string }).why, (ok(u) as { group?: string }).group], ['never', 'ai'], u);
  assert.equal((ok('https://example.org/login', { sensitive: true }) as { why: string }).why, 'sensitive');
  assert.equal((ok('https://example.org/oops', { error: true }) as { why: string }).why, 'error');
  // A shipped site is read only when its own switch is on; a local address and an AI site never are.
  setReadSwitch(db, 'chase.com', true);
  assert.equal(ok('https://www.chase.com/personal').ok, true);
  setReadSwitch(db, 'localhost', true);
  setReadSwitch(db, 'chatgpt.com', true);
  assert.equal(ok('http://localhost:3000/').ok, false);
  assert.equal(ok('https://chatgpt.com/c/1').ok, false);
  // Sites the person added to the never list.
  setReads(db, true, ['blog.example.net']);
  assert.deepEqual([(ok('https://blog.example.net/a') as { why: string }).why, (ok('https://blog.example.net/a') as { group?: string }).group], ['never', 'person']);
  assert.equal(ok('https://example.net/a').ok, true);
  assert.equal(readVisible(db, 'https://blog.example.net/a'), false);
  assert.equal(readVisible(db, 'https://example.net/a'), true);
});

await test('the never list that ships: valid, hosts in lower case without www, no host in two groups', () => {
  const list = shippedNever();
  assert.ok(list.groups.length >= 6);
  const seen = new Map<string, string>();
  for (const g of list.groups) {
    assert.ok(g.id && g.name);
    for (const h of g.hosts) {
      assert.match(h, /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/, h);
      assert.ok(!h.startsWith('www.'), h);
      assert.ok(!seen.has(h), `${h} is in ${seen.get(h)} and ${g.id}`);
      seen.set(h, g.id);
    }
    for (const p of g.paths ?? []) new RegExp(p.path);
  }
  assert.equal(neverWhy('https://mail.google.com/'), 'mail');
  assert.equal(neverWhy('https://en.wikipedia.org/wiki/Bloom_filter'), null);
});

await test('the sites’ switches: the nearest entry up the host counts, and go with the site’s data', () => {
  const db = fresh();
  setReadSwitch(db, 'example.org', false);
  setReadSwitch(db, 'docs.example.org', true);
  assert.equal(readSwitch(db, 'a.docs.example.org'), true);
  assert.equal(readSwitch(db, 'blog.example.org'), false);
  assert.equal(readSwitch(db, 'example.com'), undefined);
  dropSiteMemory(db, 'example.org');
  assert.deepEqual(readSwitches(db), []);
});

await test('saveRead keeps a page of the history: text once, passages as places, words in the index', () => {
  const db = fresh();
  assert.equal(saveRead(db, { url: 'https://example.org/bloom', title: 'Bloom', text: body('quokkaword'), why: 'dwell' }, T0), null, 'not in the history: not kept');
  addVisit(db, 'https://example.org/bloom', 'Bloom filters', false, T0);
  const s = saveRead(db, { url: 'https://example.org/bloom#top', title: 'Bloom filters', text: body('quokkaword'), why: 'scroll', lang: 'en' }, T0 + 1000)!;
  assert.equal(s.change, 'new');
  assert.ok(s.passages >= 2);
  const r = readOfUrl(db, 'https://example.org/bloom')!;
  assert.deepEqual([r.title, r.site, r.why, r.lang, r.text, r.readAt], ['Bloom filters', 'example.org', 'scroll', 'en', true, T0 + 1000]);
  assert.ok(readText(db, r.id)!.includes('quokkaword'));
  const st = readsStatus(db, VECTOR_MODEL);
  assert.deepEqual([st.pages, st.withText, st.passages, st.vectorsWaiting > 0], [1, 1, s.passages, true]);
  // A page of too little text, or mostly links, is title and address only.
  addVisit(db, 'https://example.org/short', 'Short', false, T0);
  assert.equal(saveRead(db, { url: 'https://example.org/short', title: 'Short', text: 'x'.repeat(MIN_BODY - 1), why: 'dwell' })!.passages, 0);
  addVisit(db, 'https://example.org/links', 'Links', false, T0);
  assert.equal(saveRead(db, { url: 'https://example.org/links', title: 'Links', text: body('mostlinks'), linkShare: 0.7, why: 'dwell' })!.passages, 0);
  assert.equal(readOfUrl(db, 'https://example.org/short')!.text, false);
  assert.equal(readsStatus(db, VECTOR_MODEL).pages, 3);
});

await test('a page read again moves its read time; its text is replaced only when more than a tenth of it changed', () => {
  const db = fresh();
  addVisit(db, 'https://example.org/a', 'A', false, T0);
  const text = body('firstword', 20);
  const first = saveRead(db, { url: 'https://example.org/a', title: 'A', text, why: 'dwell' }, T0)!;
  const id = first.read;
  // One word changed in one paragraph: only the time moves.
  const again = saveRead(db, { url: 'https://example.org/a', title: 'A', text: text.replace('firstword', 'otherword'), why: 'dwell' }, T0 + DAY)!;
  assert.deepEqual([again.change, again.read], ['moved', id]);
  assert.equal(readById(db, id)!.readAt, T0 + DAY);
  assert.ok(readText(db, id)!.includes('firstword'), 'the text kept is the first');
  // Most of it new: replaced.
  const replaced = saveRead(db, { url: 'https://example.org/a', title: 'A', text: body('thirdword', 20).replace(/bits/g, 'cells'), why: 'dwell' }, T0 + 2 * DAY)!;
  assert.equal(replaced.change, 'text');
  assert.ok(readText(db, replaced.read)!.includes('thirdword'));
  assert.equal(readById(db, id), null, 'the old read is gone');
  assert.equal(readsStatus(db, VECTOR_MODEL).pages, 1);
  assert.ok(!inFile(db, 'firstword'));
});

await test('after clearing the history for the last hour, no text, passage, word or vector of those pages is left, and the file does not hold a word only they had', async () => {
  const db = fresh();
  setEmbedderForTests(async (texts) => texts.map((t) => unit(t)));
  const now = Date.now();
  addVisit(db, 'https://example.org/old', 'Old page', false, now - 3 * DAY);
  addVisit(db, 'https://example.org/new', 'New page', false, now - 10 * 60_000);
  saveRead(db, { url: 'https://example.org/old', title: 'Old page', text: body('oldwordxylophone'), why: 'dwell' }, now - 3 * DAY);
  saveRead(db, { url: 'https://example.org/new', title: 'New page', text: body('uniquewordzzyzx'), why: 'dwell' }, now - 10 * 60_000);
  while ((await fillBrowserVectors(db, { wait: true })) > 0);
  assert.ok(browserVectorCounts(db).passage >= 4);
  assert.ok(inFile(db, 'uniquewordzzyzx'), 'the word is in the index before');
  const before = browserVectorCounts(db).passage;
  assert.equal(clearHistory(db, now - 60 * 60_000), 1);
  assert.equal(readOfUrl(db, 'https://example.org/new'), null);
  assert.ok(readOfUrl(db, 'https://example.org/old'));
  assert.ok(browserVectorCounts(db).passage < before && browserVectorCounts(db).passage > 0);
  const left = (t: string) => (db.prepare(`select count(*) as n from ${t}`).get() as { n: number }).n;
  assert.equal(left('browser_reads'), 1);
  assert.equal(left('browser_read_passages'), readsStatus(db, VECTOR_MODEL).passages);
  assert.equal((db.prepare("select count(*) as n from browser_vectors where kind = 'passage' and ref not in (select read_id || ':' || seq from browser_read_passages)").get() as { n: number }).n, 0);
  assert.equal((db.prepare("select count(*) as n from browser_read_fts where browser_read_fts match 'uniquewordzzyzx'").get() as { n: number }).n, 0);
  assert.ok(!inFile(db, 'uniquewordzzyzx'), 'the word is not in the database file or its log');
  assert.equal((db.prepare("select count(*) as n from browser_read_fts where browser_read_fts match 'oldwordxylophone'").get() as { n: number }).n, 1, 'what was not cleared is still found');
  // All of it.
  clearHistory(db);
  assert.equal(left('browser_reads') + left('browser_read_passages'), 0);
  assert.equal(browserVectorCounts(db).passage, 0);
  assert.ok(!inFile(db, 'oldwordxylophone'));
  setEmbedderForTests(null);
});

/** A made-up vector of a text, unit length (768 numbers, as the model gives). */
function unit(t: string): Float32Array {
  const v = new Float32Array(768);
  let h = 7;
  for (const w of t.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    h = 7;
    for (const c of w) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    v[h % 768] += 1;
  }
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm) as Float32Array;
}

await test('a page removed from the history takes its text with it; so does the oldest page when the history is trimmed, and a trimmed import', () => {
  const db = fresh();
  addVisit(db, 'https://example.org/gone', 'Gone', false, T0);
  addVisit(db, 'https://example.org/stay', 'Stay', false, T0 + 5000);
  saveRead(db, { url: 'https://example.org/gone', title: 'Gone', text: body('removedwordqq'), why: 'dwell' }, T0);
  saveRead(db, { url: 'https://example.org/stay', title: 'Stay', text: body('stayingwordqq'), why: 'dwell' }, T0 + 5000);
  const gone = readOfUrl(db, 'https://example.org/gone')!;
  assert.equal(removeHistory(db, gone.historyId), true);
  assert.equal(readOfUrl(db, 'https://example.org/gone'), null);
  assert.ok(!inFile(db, 'removedwordqq'));
  assert.ok(readOfUrl(db, 'https://example.org/stay'));
  // The trim at 20,000 pages: the oldest go, with their text.
  const ins = db.prepare('insert into browser_history (url, title, hay, at, visits, typed) values (?, ?, ?, ?, 1, 0)');
  db.transaction(() => {
    for (let i = 0; i < MAX_HISTORY - 1; i++) ins.run(`https://filler.test/${i}`, '', `filler.test/${i}`, T0 + 10_000 + i);
  })();
  // 'stay' is now the oldest; one more visit is the 20,001st page.
  assert.equal((db.prepare('select count(*) as n from browser_history').get() as { n: number }).n, MAX_HISTORY);
  addVisit(db, 'https://example.org/newest', 'Newest', false, T0 + 99_000_000);
  assert.equal(readOfUrl(db, 'https://example.org/stay'), null, 'trimmed with its history row');
  assert.ok(!inFile(db, 'stayingwordqq'), 'not in the file or the log after a trim either');
});

await test('a trimmed import takes the text of the pages it pushes out', () => {
  const db = fresh();
  historyTable(db);
  const ins = db.prepare('insert into browser_history (url, title, hay, at, visits, typed) values (?, ?, ?, ?, 1, 0)');
  db.transaction(() => {
    for (let i = 0; i < MAX_HISTORY - 1; i++) ins.run(`https://filler.test/${i}`, '', `filler.test/${i}`, T0 + i);
  })();
  addVisit(db, 'https://example.org/imp', 'Imp', false, T0 - 1_000_000);
  saveRead(db, { url: 'https://example.org/imp', title: 'Imp', text: body('importwordqq'), why: 'dwell' }, T0);
  assert.ok(readOfUrl(db, 'https://example.org/imp'));
  assert.deepEqual(mergeHistory(db, [{ url: 'https://newer.test/x', at: T0 + 5 * DAY }], T0 + 6 * DAY).added, 1);
  assert.equal(readOfUrl(db, 'https://example.org/imp'), null);
  assert.ok(!inFile(db, 'importwordqq'));
});

await test('Forget this page’s text: it goes, the history row stays, and the page is not kept again; Clear browsing data → all time lets it be', () => {
  const db = fresh();
  addVisit(db, 'https://example.org/f', 'F', false, T0);
  const s = saveRead(db, { url: 'https://example.org/f', title: 'F', text: body('forgetmequickly'), why: 'dwell' }, T0)!;
  assert.equal(forgetRead(db, s.read), true);
  assert.equal(readOfUrl(db, 'https://example.org/f'), null);
  assert.ok(!inFile(db, 'forgetmequickly'));
  assert.equal((db.prepare('select count(*) as n from browser_history').get() as { n: number }).n, 1);
  assert.equal(isForgotten(db, 'https://example.org/f'), true);
  assert.equal(saveRead(db, { url: 'https://example.org/f', title: 'F', text: body('forgetmequickly'), why: 'dwell' }), null);
  // A page with no text yet can be told not to be kept either.
  addVisit(db, 'https://example.org/g', 'G', false, T0);
  assert.equal(forgetReadOfUrl(db, 'https://example.org/g'), false);
  assert.equal(saveRead(db, { url: 'https://example.org/g', title: 'G', text: body('gword'), why: 'dwell' }), null);
  clearReads(db);
  assert.equal(isForgotten(db, 'https://example.org/f'), false);
  assert.ok(saveRead(db, { url: 'https://example.org/f', title: 'F', text: body('forgetmequickly'), why: 'dwell' }));
});

await test('clearReads takes the pages read since a time, and only those', () => {
  const db = fresh();
  for (const [u, at] of [['a', T0], ['b', T0 + 2 * DAY]] as const) {
    addVisit(db, `https://example.org/${u}`, u, false, at);
    saveRead(db, { url: `https://example.org/${u}`, title: u, text: body(`word${u}${u}${u}`), why: 'dwell' }, at);
  }
  assert.equal(clearReads(db, T0 + DAY), 1);
  assert.ok(readOfUrl(db, 'https://example.org/a'));
  assert.equal(readOfUrl(db, 'https://example.org/b'), null);
  assert.equal(clearReads(db), 1);
});

assert.equal(fetched, 0, 'no network request');
fs.rmSync(home, { recursive: true, force: true });
if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log('all passed');
