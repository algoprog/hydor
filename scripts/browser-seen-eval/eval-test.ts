// Tests for the labelling scripts of You've seen this before: the Wilson bound, the choice of thresholds (never on fewer than 50
// shown pages), the sample of pages and the pairs asked about, the labelling page over HTTP, and all of it end to end on made-up
// pages, a made-up library and made-up labels: pairs.ts → label.ts → choose.ts → the file the app reads.
//   OUTDIR=dist/dev node scripts/build-server.mjs scripts/browser-seen-eval/eval-test.ts
//   DATA_DIR=/tmp/hydor-seen-eval-test node dist/dev/eval-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { kvSet, openDb } from '../../server/db.ts';
import { setEmbedderForTests } from '../../server/memory/embed.ts';
import { addEntry, words } from '../../server/memory/store.ts';
import * as vec from '../../server/memory/vectors.ts';
import { addVisit } from '../../server/browser/history.ts';
import { addHighlight } from '../../server/browser/highlights.ts';
import { fillBrowserVectors } from '../../server/browser/meaning.ts';
import { setThresholdsForTests, thresholdFor } from '../../server/browser/seen/thresholds.ts';
import { SEEN_SOURCES } from '../../shared/seen.ts';
import { buildPairs } from './pairs.ts';
import { startLabelServer, orderOf } from './label.ts';
import { choose, fileOf, table } from './choose.ts';
import { assertOutside, chooseFor, covered, evaluate, idOf, MIN_SHOWN, pickPairs, readLabels, REPO_ROOT, sampleHistory, wilsonLower, writeLabels, type Labels, type Pair, type PairsFile } from './lib.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.HYDOR_EMBED = 'off';
let fetched = 0;
globalThis.fetch = (async () => {
  fetched++;
  throw new Error('no network in the labelling scripts');
}) as typeof fetch;

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-seen-eval-'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

/** A made-up pair of the source, for the choice's tests. */
const pair = (i: number, source: Pair['source'], cosine: number, stand: number | null, n = 100): Pair => ({ id: `${source}-${i}`, page: `page-${source}-${i}`, source, ref: String(i), title: 't', place: 'p', passage: 'x', cosine, stand, n });

// ---- the numbers --------------------------------------------------------------------------------------------------------

test('the lower 95% Wilson bound: 46 of 50 is about 0.81, 45 of 50 about 0.79, nothing for no trials', () => {
  assert.ok(Math.abs(wilsonLower(46, 50) - 0.81) < 0.01, String(wilsonLower(46, 50)));
  assert.ok(wilsonLower(45, 50) < 0.8 && wilsonLower(45, 50) > 0.77, String(wilsonLower(45, 50)));
  assert.equal(wilsonLower(0, 0), 0);
  assert.ok(wilsonLower(50, 50) > 0.92 && wilsonLower(50, 50) < 1);
  assert.ok(wilsonLower(5, 5) < 0.6, 'five of five says little');
});

/** Pairs of one source: `good` pairs with a cosine of 0.8 (useful), `bad` pairs with a cosine of 0.5 (not), all standing out. */
function synthetic(source: Pair['source'], good: number, bad: number, goodUseful = good): { pairs: Pair[]; labels: Labels } {
  const pairs: Pair[] = [];
  const labels: Labels = {};
  for (let i = 0; i < good; i++) {
    const p = pair(i, source, 0.8, 6);
    pairs.push(p);
    labels[p.id] = i < goodUseful ? 'useful' : 'not';
  }
  for (let i = 0; i < bad; i++) {
    const p = pair(good + i, source, 0.5, 6);
    pairs.push(p);
    labels[p.id] = 'not';
  }
  return { pairs, labels };
}

test('the choice: the lowest cosine at which 50 labelled pages show and the lower bound reaches 0.8', () => {
  const { pairs, labels } = synthetic('notes', 60, 40);
  const c = chooseFor(pairs, labels, 'notes');
  assert.ok(c.T !== undefined && c.T > 0.5 && c.T <= 0.8, `T ${c.T}: above the bad pairs' 0.5, so they are not shown`);
  assert.equal(c.shown, 60);
  assert.equal(c.useful, 60);
  assert.ok(c.lower! >= 0.8);
  assert.equal(c.recall, 1);
  // The bar below it would have shown the bad ones too and would not do.
  const low = evaluate(pairs, labels, 'notes', 0.45, 2);
  assert.equal(low.shown, 100);
  assert.ok(low.lower < 0.8);
});

test('never on fewer than 50 shown pages, whatever the precision', () => {
  const few = synthetic('docs', 49, 30);
  const c = chooseFor(few.pairs, few.labels, 'docs');
  assert.equal(c.T, undefined, 'a perfect 49 of 49 is not enough');
  assert.match(c.reason!, /50/);
  const exactly = synthetic('docs', MIN_SHOWN, 30);
  assert.ok(chooseFor(exactly.pairs, exactly.labels, 'docs').T !== undefined, 'and 50 of 50 is');
  // A caller cannot lower the floor.
  assert.equal(chooseFor(few.pairs, few.labels, 'docs', undefined, { minShown: 10 }).T, undefined);
  // Fewer than 50 labelled at all.
  const tiny = synthetic('wiki', 10, 5);
  assert.match(chooseFor(tiny.pairs, tiny.labels, 'wiki').reason!, /only 15 pairs/);
  assert.match(chooseFor([], {}, 'highlights').reason!, /only 0 pairs/);
});

test('a source whose matches are not useful enough stays off; the others are chosen on their own', () => {
  const noisy = synthetic('wiki', 100, 0, 70);
  assert.match(chooseFor(noisy.pairs, noisy.labels, 'wiki').reason!, /lower bound/);
  const all = [...synthetic('notes', 60, 40).pairs, ...noisy.pairs];
  const labels = { ...synthetic('notes', 60, 40).labels, ...noisy.labels };
  const file = { pairs: all, coverage: pickPairs(all).coverage };
  const { chosen } = { chosen: SEEN_SOURCES.map((s) => chooseFor(all, labels, s, file.coverage[s])) };
  assert.deepEqual(chosen.map((c) => [c.source, c.T !== undefined]), [['notes', true], ['docs', false], ['wiki', false], ['highlights', false]]);
  const out = fileOf(chosen, 'm');
  assert.equal(out.sources.notes!.provisional, false);
  assert.equal(out.sources.wiki!.off, true);
  assert.match(table(chosen), /wiki\s+off/);
});

test('a page shows the chip when one of its pairs passes, and is right when a passing pair is useful', () => {
  const a = { ...pair(1, 'notes', 0.9, 8), page: 'p' };
  const b = { ...pair(2, 'notes', 0.6, 5), page: 'p' };
  const labels: Labels = { [a.id]: 'not', [b.id]: 'useful' };
  assert.deepEqual([evaluate([a, b], labels, 'notes', 0.8, 4).shown, evaluate([a, b], labels, 'notes', 0.8, 4).useful], [1, 0], 'only the strong one passes, and it is not useful');
  assert.deepEqual([evaluate([a, b], labels, 'notes', 0.5, 4).shown, evaluate([a, b], labels, 'notes', 0.5, 4).useful], [1, 1], 'a page counts once');
  assert.equal(evaluate([a, b], labels, 'notes', 0.8, 4).recall, 0, 'the useful match was missed');
});

test('a small source needs only the floor; a bar below what the labelling kept is not chosen when pairs were left out', () => {
  const small = [pair(1, 'notes', 0.7, null, 5)];
  assert.equal(evaluate(small, { 'notes-1': 'useful' }, 'notes', 0.6, 9).shown, 1);
  const cov = { found: 500, kept: 300, truncated: true, minStand: 5 };
  assert.equal(covered(cov, 0.5, 5), false, 'the weakest stand-out kept is 5: pairs at 4 were never asked about');
  assert.equal(covered(cov, 0.5, 5.25), true);
  assert.equal(covered({ found: 3, kept: 3, truncated: false }, 0.1, 0), true);
  // The choice honours it: all 100 pairs stand out by 6, but only those above 6 were kept, so no Z at or below 6 is chosen.
  const { pairs, labels } = synthetic('notes', 100, 0);
  const c = chooseFor(pairs, labels, 'notes', { found: 400, kept: 100, truncated: true, minStand: 6 });
  assert.equal(c.T, undefined, 'every bar that would pass these pairs is looser than what was labelled');
});

test('the pairs asked about: at most 300, each source its share, the strongest kept, the rest said to be left out', () => {
  const all: Pair[] = [];
  for (let i = 0; i < 400; i++) all.push(pair(i, 'notes', 0.8, 3 + i / 100));
  for (let i = 0; i < 400; i++) all.push(pair(i, 'docs', 0.8, 3 + i / 100));
  for (let i = 0; i < 20; i++) all.push(pair(i, 'wiki', 0.8, 5));
  const { pairs, coverage } = pickPairs(all, 300);
  assert.equal(pairs.length, 300);
  assert.equal(pairs.filter((p) => p.source === 'wiki').length, 20, 'a small source keeps all');
  assert.equal(pairs.filter((p) => p.source === 'notes').length, 140, 'what it leaves goes to the others');
  assert.equal(coverage.notes.truncated, true);
  assert.equal(coverage.wiki.truncated, false);
  assert.equal(coverage.highlights.found, 0);
  assert.ok(Math.min(...pairs.filter((p) => p.source === 'notes').map((p) => p.stand!)) >= coverage.notes.minStand! - 1e-9);
  assert.ok(coverage.notes.minStand! > 5.5, 'the strongest were kept');
});

test('the sample of pages: spread over sites and weeks, none twice, none that looks like an action or is never remembered', () => {
  const day = 86_400_000;
  const rows = [];
  for (let s = 0; s < 10; s++) for (let i = 0; i < 40; i++) rows.push({ url: `https://s${s}.example/p${i}`, title: `Page ${s} ${i}`, at: 1_700_000_000_000 + i * 2 * day });
  rows.push({ url: 'https://s0.example/p1', title: 'dup', at: 1 }, { url: 'https://s0.example/logout', title: 'Log out', at: 1 }, { url: 'https://bank.example/p', title: 'Bank', at: 1 }, { url: 'https://s1.example/p?token=abc', title: 'T', at: 1 }, { url: 'ftp://x/y', title: 'F', at: 1 }, { url: 'https://s2.example/np', title: '', at: 1 });
  const got = sampleHistory(rows, 50, (u) => u.includes('bank.example'));
  assert.equal(got.length, 50);
  assert.equal(new Set(got.map((r) => r.url)).size, 50);
  assert.ok(!got.some((r) => /logout|bank|token|ftp|np$/.test(r.url)));
  assert.equal(new Set(got.map((r) => new URL(r.url).host)).size, 10, 'every site is in it');
  assert.equal(sampleHistory(rows.slice(0, 5), 1000).length, 5, 'fewer pages than asked for: all of them');
});

test('labels stay outside the repository and the live data folder', () => {
  assert.throws(() => assertOutside(path.join(REPO_ROOT, 'labels')), /inside the repository/);
  assert.throws(() => assertOutside(REPO_ROOT), /inside the repository/);
  assert.throws(() => assertOutside(path.join(os.homedir(), '.web-agent', 'x')), /live data/);
  assert.equal(assertOutside(path.join(home, 'ok')), path.join(home, 'ok'));
});

// ---- the labelling page -------------------------------------------------------------------------------------------------

const call = (port: number, method: string, url: string, body?: unknown, host = `127.0.0.1:${port}`) =>
  new Promise<{ code: number; text: string }>((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: url, headers: { host, 'content-type': 'application/json' } }, (res) => {
      let t = '';
      res.on('data', (c) => (t += c));
      res.on('end', () => resolve({ code: res.statusCode ?? 0, text: t }));
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });

function smallFile(): PairsFile {
  const pairs = [pair(1, 'notes', 0.8, 6), pair(2, 'notes', 0.7, 5), pair(3, 'docs', 0.75, 5)];
  return { version: 1, model: vec.VECTOR_MODEL, pages: pairs.map((p) => ({ id: p.page, url: `https://x.example/${p.id}`, title: `Page ${p.id}`, site: 'x.example', text: 'words', from: 'title' as const })), pairs, coverage: pickPairs(pairs).coverage };
}

test('the labelling page: one pair at a time, saved at once outside the repository, resumable, back and skip, this computer only', async () => {
  const dir = path.join(home, 'label');
  fs.mkdirSync(dir, { recursive: true });
  const file = smallFile();
  fs.writeFileSync(path.join(dir, 'pairs.json'), JSON.stringify(file));
  const s = await startLabelServer(dir, 0);
  try {
    const page = await call(s.port, 'GET', '/');
    assert.equal(page.code, 200);
    assert.match(page.text, /Useful to see when I open this page\?/);
    assert.match(page.text, /color-scheme:dark/, 'dark by default');
    assert.equal((await call(s.port, 'GET', '/api/state', undefined, 'evil.example')).code, 403, 'a page on the web may not ask it');
    let st = JSON.parse((await call(s.port, 'GET', '/api/state')).text);
    assert.deepEqual([st.total, st.done], [3, 0]);
    const first = st.pair.id;
    assert.equal((await call(s.port, 'POST', '/api/label', { id: first, label: 'maybe' })).code, 400);
    assert.equal((await call(s.port, 'POST', '/api/label', { id: 'nope', label: 'useful' })).code, 400);
    assert.equal((await call(s.port, 'POST', '/api/label', { id: first, label: 'useful' })).code, 200);
    assert.deepEqual(readLabels(dir), { [first]: 'useful' }, 'saved at once');
    st = JSON.parse((await call(s.port, 'GET', '/api/state')).text);
    assert.equal(st.done, 1);
    assert.notEqual(st.pair.id, first);
    // Skip: the next one now, this one later.
    const second = st.pair.id;
    await call(s.port, 'POST', '/api/skip');
    st = JSON.parse((await call(s.port, 'GET', '/api/state')).text);
    assert.notEqual(st.pair.id, second);
    // Back takes the last answer away.
    await call(s.port, 'POST', '/api/back');
    assert.deepEqual(readLabels(dir), {});
    await call(s.port, 'POST', '/api/label', { id: first, label: 'not' });
    assert.deepEqual(readLabels(dir), { [first]: 'not' });
  } finally {
    await s.close();
  }
  // Resumed: what was labelled stays labelled.
  const again = await startLabelServer(dir, 0);
  try {
    const st = JSON.parse((await call(again.port, 'GET', '/api/state')).text);
    assert.equal(st.done, 1);
    assert.ok(orderOf(file).length === 3);
  } finally {
    await again.close();
  }
});

// ---- all of it, end to end ----------------------------------------------------------------------------------------------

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

test('end to end on made-up pages and labels: pairs, labelling, choice, and the app reads the thresholds', async () => {
  vec.setCodebookForTests(new Float32Array(vec.DIM * 16).map((_, i) => -0.12 + ((i % 16) * 0.24) / 15));
  setEmbedderForTests(async (texts) => texts.map(fake));
  fetched = 0;
  const db = openDb(path.join(home, 'copy.db'));
  kvSet(db, 'memory.meaning', '1');
  const by = { source: 'user' } as const;
  // Sixty topics, each with a note and a highlight about it, among eighty notes about nothing alike.
  const topic = (k: number) => [`alpha${k}`, `bravo${k}`, `charlie${k}`, `delta${k}`, `echo${k}`, `foxtrot${k}`];
  const ids: { id: number; text: string }[] = [];
  for (let k = 0; k < 60; k++) {
    const text = `Topic ${k}: ${topic(k).join(' ')}`;
    ids.push({ id: addEntry(db, { scope: 'global', scopeKey: '', text, title: `Topic ${k}` }, by).id, text });
    addHighlight(db, { url: `https://elsewhere${k}.example/x`, title: `Saved ${k}`, text: topic(k).join(' ') });
  }
  for (let i = 0; i < 80; i++) {
    const text = `Unrelated ${i}: ${['tulip', 'granite', 'regatta', 'sonata', 'quasar', 'lichen'].map((w, j) => `${w}${i * 6 + j}`).join(' ')}`;
    ids.push({ id: addEntry(db, { scope: 'global', scopeKey: '', text }, by).id, text });
  }
  vec.setVectors(db, ids.map((x) => ({ id: x.id, vector: fake(x.text) })));
  while ((await fillBrowserVectors(db, { limit: 64 })) > 0);
  // A hundred pages visited: seventy are about a topic (useful), thirty only share half of its words (not useful).
  const truth = new Map<string, number>();
  for (let k = 0; k < 70; k++) {
    const t = k % 60;
    const url = `https://site${k}.example/page${k}`;
    addVisit(db, url, `Topic ${t} ${topic(t).join(' ')}`, false, 1_700_000_000_000 + k * 86_400_000);
    truth.set(url, t);
  }
  for (let k = 0; k < 30; k++) {
    const url = `https://decoy${k}.example/page${k}`;
    addVisit(db, url, `Notes ${[...topic(k).slice(0, 4), `zulu${k}`, `yankee${k}`].join(' ')}`, false, 1_700_000_000_000 + k * 86_400_000);
  }
  const model = vec.VECTOR_MODEL;
  const file = await buildPairs(db, { n: 1000, max: 300, model });
  assert.equal(fetched, 0, 'no network');
  assert.ok(file.pairs.length > 100 && file.pairs.length <= 300, String(file.pairs.length));
  assert.deepEqual(file.pairs.filter((p) => p.source === 'docs' || p.source === 'wiki'), [], 'this library has no documents');
  const dir = path.join(home, 'out');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'pairs.json'), JSON.stringify(file));
  // Labelled over HTTP by a rule of the person's: useful when the match is about the topic the page is about.
  const pages = new Map(file.pages.map((p) => [p.id, p]));
  const s = await startLabelServer(dir, 0);
  try {
    for (;;) {
      const st = JSON.parse((await call(s.port, 'GET', '/api/state')).text);
      if (!st.pair) break;
      const url = pages.get(st.pair.page)!.url;
      const t = truth.get(url);
      const mine = t !== undefined && (st.pair.title === `Topic ${t}` || st.pair.title === `Saved ${t}`);
      await call(s.port, 'POST', '/api/label', { id: st.pair.id, label: mine ? 'useful' : 'not' });
    }
  } finally {
    await s.close();
  }
  const labels = readLabels(dir);
  assert.equal(Object.keys(labels).length, file.pairs.length, 'every pair labelled');
  const r = choose(file, labels);
  const byId = Object.fromEntries(r.chosen.map((c) => [c.source, c]));
  assert.ok(byId.notes.T !== undefined, `notes were chosen: ${JSON.stringify(byId.notes)}`);
  assert.ok(byId.notes.shown! >= MIN_SHOWN && byId.notes.lower! >= 0.8, JSON.stringify(byId.notes));
  assert.equal(byId.docs.T, undefined, 'no documents: off');
  assert.equal(byId.wiki.T, undefined);
  // The decoys' pairs were below the bar that was chosen: they would not show.
  const decoy = file.pairs.filter((p) => p.source === 'notes' && pages.get(p.page)!.url.includes('decoy'));
  assert.ok(decoy.length > 0, 'decoys were asked about');
  // The lowest bar that holds a lower bound of 0.8 may let a few decoys in (that is what the bound allows), not most of them.
  const letIn = new Set(decoy.filter((p) => p.cosine >= byId.notes.T!).map((p) => p.page)).size;
  assert.ok(letIn <= 0.15 * byId.notes.shown!, `${letIn} decoy pages would show among ${byId.notes.shown}`);
  // The file the app reads: provisional no more, a source that could not pass is off.
  setThresholdsForTests(r.file);
  assert.equal(thresholdFor('notes').provisional, false);
  assert.equal(thresholdFor('notes').T, byId.notes.T);
  assert.equal(thresholdFor('docs').off, true);
  assert.equal(r.file.model, model);
  // Pairs made with another model are refused: thresholds do not carry over.
  assert.throws(() => choose({ ...file, model: 'another-model' }, labels), /another-model/);
  setThresholdsForTests(undefined);
  db.close();
});

test('the labels file is written whole and nothing in the scripts reaches the network', () => {
  const dir = path.join(home, 'w');
  fs.mkdirSync(dir);
  writeLabels(dir, { a: 'useful' });
  writeLabels(dir, { a: 'useful', b: 'not' });
  assert.deepEqual(readLabels(dir), { a: 'useful', b: 'not' });
  assert.deepEqual(fs.readdirSync(dir), ['labels.json'], 'no temporary file is left');
  for (const f of ['lib.ts', 'pairs.ts', 'label.ts', 'choose.ts']) {
    // label.ts's page calls its own server on this computer with fetch (in the page's script); nothing else may call out.
    const code = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'browser-seen-eval', f), 'utf8');
    assert.doesNotMatch(f === 'label.ts' ? code.replace(/await fetch\(\x27\/api[^\n]*/g, '').replace(/await \(await fetch\(\x27\/api[^\n]*/g, '') : code, /\bfetch\s*\(|node:https:|helper\(/, f);
  }
  assert.equal(idOf('a'), idOf('a'));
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
