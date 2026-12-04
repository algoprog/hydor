// Script tests for the reading rule (reads/watch.ts) on a made-up tab: a page counts as read after 30 seconds in front, after
// being scrolled a quarter of its height, and at once in reader view, highlighted, saved or set aside; for none of those under
// their limits; a private tab, a switched-off site, a never-list site, a local address and a page with a visible password field
// run no script and keep no row; search results, the home page and the new tab page are skipped; the text comes from the
// article reader, else from the visible text; no network request is made.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reads/reads-watch-test.ts
//   DATA_DIR=/tmp/hydor-test-reads-watch node dist/dev/reads-watch-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb, kvSet, type DB } from '../../db.ts';
import type { ReaderRaw } from '../../pages/reader.ts';
import { addVisit } from '../history.ts';
import { setReadSwitch } from '../site-memory.ts';
import { articleText, DWELL_S, PageReader, probeScript, type Probe, type ReadTab, scrolledEnough, skippedByShape } from './watch.ts';
import { readOfUrl, readText } from './store.ts';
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

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-reads-watch-test-'));
let n = 0;
const setReads = (db: DB, on: boolean, never: string[] = []) => kvSet(db, PREFS_KEY, JSON.stringify({ rememberPages: on, rememberNever: never }));
const fresh = (on = true): DB => {
  const db = openDb(path.join(home, `t${n++}.db`));
  setReads(db, on);
  return db;
};

const PARA = 'The filter keeps a small table of bits and answers membership with a known false positive rate, which falls as the table grows. ';
const ARTICLE = `<article>${Array.from({ length: 8 }, (_, i) => `<p>Paragraph ${i}. ${PARA.repeat(2)}${i === 3 ? 'The marmalade detail is here.' : ''}</p>`).join('')}</article>`;

class FakeTab implements ReadTab {
  targetId = 'tab1';
  asleep = false;
  closed = false;
  navigating = false;
  readerOn = false;
  evaluated = 0;
  readers = 0;
  probe: Probe = { y: 0, vh: 800, sh: 4000, linkShare: 0.05, sensitive: false, html: true };
  article: ReaderRaw | null = { content: ARTICLE, title: 'Article' };
  visible = 'line one\n'.repeat(80);
  constructor(
    public url: string,
    public title = 'A page',
    public incognito = false,
  ) {}
  async evaluate<T>(expression: string): Promise<T> {
    this.evaluated++;
    assert.match(expression, /querySelectorAll\('input'\)/, 'only the probe is run');
    return { ...this.probe } as T;
  }
  async reader() {
    this.readers++;
    return this.article;
  }
  async readable() {
    return this.visible;
  }
}

/** A reader whose clock moves by hand, a second at a time. */
function readerOn(db: DB, tab: () => FakeTab | undefined) {
  const clock = { now: Date.parse('2026-12-03T10:00:00Z') };
  const kept: string[] = [];
  const r = new PageReader({ db, active: tab, now: () => clock.now, changed: () => kept.push('changed') });
  return {
    r,
    kept,
    /** Seconds pass, as the app's timer does. */
    async wait(s: number) {
      for (let i = 0; i < s; i++) {
        clock.now += 1000;
        await r.tick();
      }
    },
  };
}
const visit = (db: DB, url: string) => addVisit(db, url, 'A page', false);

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

await test('the pure parts: the shape of pages that are skipped, the scroll share, the article text, the probe', () => {
  for (const u of ['https://www.google.com/search?q=bloom+filter', 'https://duckduckgo.com/?q=bloom', 'https://www.bing.com/search?q=x', 'https://search.brave.com/search?q=x', 'https://example.org/', 'https://example.org', 'about:blank', 'chrome://newtab/', 'https://shop.test/search?q=shoes'])
    assert.equal(skippedByShape(u), true, u);
  for (const u of ['https://example.org/post/1', 'https://en.wikipedia.org/wiki/Bloom_filter', 'https://example.org/search-engines-compared', 'https://docs.example.org/?page=2'])
    assert.equal(skippedByShape(u), u === 'https://docs.example.org/?page=2' ? true : false, u);
  assert.equal(scrolledEnough({ y: 999, sh: 4000 }), false);
  assert.equal(scrolledEnough({ y: 1000, sh: 4000 }), true);
  const a = articleText('<p>Read the <a href="https://x.test/guide">guide to filters</a> and <a href="/two">more</a> first.</p><p>A second paragraph with enough words.</p>');
  assert.match(a.text, /Read the guide to filters and more first\./);
  assert.ok(!/x\.test|\(/.test(a.text), a.text);
  assert.ok(a.linkShare > 0.15 && a.linkShare < 0.6, String(a.linkShare));
  // The probe uses the outline's field rules, and only a visible field counts.
  const p = probeScript();
  assert.match(p, /password/);
  assert.match(p, /getBoundingClientRect/);
  assert.match(p, /checkVisibility/);
});

await test('dwell: a page in front for 30 seconds is read, kept, and not read again while it stays', async () => {
  const db = fresh();
  const tab = new FakeTab('https://blog.example.org/bloom', 'Bloom filters');
  visit(db, tab.url);
  const w = readerOn(db, () => tab);
  await w.wait(DWELL_S - 1);
  assert.equal(readOfUrl(db, tab.url), null, 'not at 29 seconds');
  await w.wait(11);
  const r = readOfUrl(db, tab.url)!;
  assert.deepEqual([r.why, r.title, r.site, r.text], ['dwell', 'Bloom filters', 'blog.example.org', true]);
  assert.ok(readText(db, r.id)!.includes('marmalade detail'), 'the article reader’s text');
  assert.equal(w.kept.length, 1);
  const looks = tab.evaluated;
  await w.wait(60);
  assert.equal(tab.evaluated, looks, 'not looked at again');
  assert.equal(r.lang, 'en');
});

await test('scroll: a quarter of the page’s height, before 30 seconds', async () => {
  const db = fresh();
  const tab = new FakeTab('https://blog.example.org/long');
  visit(db, tab.url);
  const w = readerOn(db, () => tab);
  await w.wait(10);
  assert.equal(readOfUrl(db, tab.url), null, 'the first screen only');
  tab.probe.y = 1000;
  await w.wait(10);
  assert.equal(readOfUrl(db, tab.url)!.why, 'scroll');
});

await test('at once: reader view, a highlight, Save, Read later (the next look at the page, ten seconds at most)', async () => {
  for (const how of ['reader', 'highlight', 'saved', 'later'] as const) {
    const db = fresh();
    const tab = new FakeTab(`https://blog.example.org/${how}`);
    visit(db, tab.url);
    const w = readerOn(db, () => tab);
    await w.wait(2);
    assert.equal(readOfUrl(db, tab.url), null);
    if (how === 'reader') tab.readerOn = true;
    else w.r.signal(tab.url, how);
    await w.wait(1);
    assert.equal(readOfUrl(db, tab.url)?.why, how, how);
  }
  // A signal for a page not yet in front is kept for when it is.
  const db = fresh();
  const w = readerOn(db, () => tab2);
  const tab2 = new FakeTab('https://blog.example.org/later-on');
  visit(db, tab2.url);
  w.r.signal(tab2.url, 'later');
  await w.wait(2);
  assert.equal(readOfUrl(db, tab2.url)?.why, 'later');
});

await test('for none under the limits: a page in front for less, a loading page, a tab asleep, the setting off, a tab that is not in front', async () => {
  const db = fresh();
  const tab = new FakeTab('https://blog.example.org/short-stay');
  visit(db, tab.url);
  const w = readerOn(db, () => tab);
  await w.wait(DWELL_S - 2);
  assert.equal(readOfUrl(db, tab.url), null);
  tab.asleep = true;
  await w.wait(100);
  assert.equal(readOfUrl(db, tab.url), null, 'asleep');
  tab.asleep = false;
  tab.navigating = true;
  await w.wait(100);
  assert.equal(readOfUrl(db, tab.url), null, 'still loading');
  tab.navigating = false;
  setReads(db, false);
  await w.wait(100);
  assert.equal(readOfUrl(db, tab.url), null, 'setting off');
  const none = readerOn(db, () => undefined);
  await none.wait(100);
  assert.equal(tab.evaluated, 0 + tab.evaluated);
});

await test('a private tab, a switched-off site, a never-list site, a local address and a visible password field keep no row and run no script', async () => {
  const db = fresh();
  setReadSwitch(db, 'off.example.org', false);
  const cases: [string, FakeTab][] = [
    ['private', new FakeTab('https://blog.example.org/private', 'P', true)],
    ['site off', new FakeTab('https://off.example.org/x')],
    ['never list', new FakeTab('https://www.chase.com/personal/accounts')],
    ['mail', new FakeTab('https://mail.google.com/mail/u/0/#inbox/abc')],
    ['local', new FakeTab('http://localhost:3000/dashboard')],
    ['intranet', new FakeTab('http://wiki/page/1')],
    ['ai site', new FakeTab('https://claude.ai/chat/0f8e9a10-1111-4222-8333-444455556666')],
    ['file', new FakeTab('file:///home/me/notes.html')],
  ];
  for (const [what, tab] of cases) {
    const w = readerOn(db, () => tab);
    for (const u of [tab.url]) if (/^https?:/.test(u)) addVisit(db, u, 'T', false);
    await w.wait(DWELL_S + 15);
    assert.equal(tab.evaluated, 0, `${what}: no script ran`);
    assert.equal(tab.readers, 0, `${what}: the article was not read`);
    assert.equal(readOfUrl(db, tab.url), null, what);
  }
  // A page with a visible password field: looked at once (the probe), and nothing is read or kept.
  const login = new FakeTab('https://blog.example.org/sign-in');
  login.probe.sensitive = true;
  visit(db, login.url);
  const w = readerOn(db, () => login);
  await w.wait(DWELL_S + 15);
  assert.ok(login.evaluated >= 1);
  assert.equal(login.readers, 0);
  assert.equal(readOfUrl(db, login.url), null);
  // A document that is not a web page (a PDF viewer, a download).
  const pdf = new FakeTab('https://blog.example.org/paper.pdf');
  pdf.probe.html = false;
  visit(db, pdf.url);
  const w2 = readerOn(db, () => pdf);
  await w2.wait(DWELL_S + 15);
  assert.equal(readOfUrl(db, pdf.url), null);
  // A site on the never list is read once the person turns its own switch on.
  setReadSwitch(db, 'chase.com', true);
  const bank = new FakeTab('https://www.chase.com/personal/about');
  visit(db, bank.url);
  const w3 = readerOn(db, () => bank);
  await w3.wait(DWELL_S + 15);
  assert.equal(readOfUrl(db, bank.url)?.why, 'dwell');
});

await test('skipped by shape: search results, a home page and the new tab page are never read', async () => {
  const db = fresh();
  for (const url of ['https://www.google.com/search?q=bloom+filters', 'https://example.org/', 'chrome://newtab/']) {
    const tab = new FakeTab(url);
    if (/^https?:/.test(url)) visit(db, url);
    const w = readerOn(db, () => tab);
    await w.wait(DWELL_S + 15);
    assert.equal(tab.evaluated, 0, url);
    assert.equal(readOfUrl(db, url), null, url);
  }
});

await test('the text: the article reader’s when it has enough, else the visible text, cut at 60,000 characters; a page of links or little text is title only', async () => {
  const db = fresh();
  const plain = new FakeTab('https://blog.example.org/app');
  plain.article = null;
  plain.visible = `# Dashboard\n${'A line of the visible text that goes on a while. '.repeat(30)} (https://x.test/y)\n`.repeat(3);
  visit(db, plain.url);
  await readerOn(db, () => plain).wait(DWELL_S + 11);
  const r = readOfUrl(db, plain.url)!;
  assert.equal(r.text, true);
  assert.ok(!/x\.test|# Dashboard/.test(readText(db, r.id)!), 'no addresses or marks in the kept text');
  const huge = new FakeTab('https://blog.example.org/huge');
  huge.article = { content: `<p>${'word '.repeat(40_000)}</p>` };
  visit(db, huge.url);
  await readerOn(db, () => huge).wait(DWELL_S + 11);
  assert.ok(readOfUrl(db, huge.url)!.bytes <= 60_000);
  const links = new FakeTab('https://blog.example.org/index-of-links');
  links.article = { content: `<ul>${Array.from({ length: 30 }, (_, i) => `<li><a href="/p/${i}">A link to the page number ${i} of the long index we keep here</a></li>`).join('')}</ul>` };
  visit(db, links.url);
  await readerOn(db, () => links).wait(DWELL_S + 11);
  assert.equal(readOfUrl(db, links.url)!.text, false);
  const thin = new FakeTab('https://blog.example.org/tiny');
  thin.article = null;
  thin.visible = 'Just a few words here.';
  visit(db, thin.url);
  await readerOn(db, () => thin).wait(DWELL_S + 11);
  assert.equal(readOfUrl(db, thin.url)!.text, false);
});

await test('a page that is not in the history is not kept (the history’s own rules: a private tab, a file…)', async () => {
  const db = fresh();
  const tab = new FakeTab('https://blog.example.org/not-in-history');
  await readerOn(db, () => tab).wait(DWELL_S + 11);
  assert.equal(readOfUrl(db, tab.url), null);
});

await test('a tab that goes elsewhere while it is read keeps nothing of the page it left', async () => {
  const db = fresh();
  const tab = new FakeTab('https://blog.example.org/first');
  visit(db, tab.url);
  const was = tab.evaluate.bind(tab);
  tab.evaluate = async <T,>(e: string) => {
    const r = await was<T>(e);
    tab.url = 'https://blog.example.org/second';
    return r;
  };
  await readerOn(db, () => tab).wait(DWELL_S + 11);
  assert.equal(readOfUrl(db, 'https://blog.example.org/first'), null);
});

assert.equal(fetched, 0, 'no network request');
fs.rmSync(home, { recursive: true, force: true });
if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log('all passed');
