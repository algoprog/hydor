// The step-0 scripts of Search everything you've read (scripts/browser-read-eval): the statistics and the go rule, and the
// whole of eval.ts on a made-up corpus of 60 pages and 20 questions: GO where bodies hold what titles lack, STOP where the
// full text cannot help.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reads/reads-eval-test.ts
//   DATA_DIR=/tmp/hydor-test-reads-eval node dist/dev/reads-eval-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../../db.ts';
import { setEmbedderForTests } from '../../memory/embed.ts';
import { bootstrap, checkQuestions, goRule, metricsOf, mulberry32, pageKey, runEval, summary } from '../../../scripts/browser-read-eval/eval.ts';
import { loadMadeUp, setMadeUpEmbedder } from '../../../scripts/browser-read-eval/made-up.ts';
import { captureAll, chromeDriver, copyHistory, looksLikeAction, mayOpen, report, type Driver } from '../../../scripts/browser-read-eval/capture.ts';
import { findChromes } from '../../browser/chrome.ts';
import { addVisit } from '../history.ts';
import { readOfUrl, readText } from './store.ts';
import { probeScript, readPage, type Probe } from './watch.ts';
import http from 'node:http';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.HYDOR_EMBED = 'off';
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-reads-eval-test-'));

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

await test('pageKey: one page however its address is written', () => {
  assert.equal(pageKey('https://www.Example.com/a/#top'), pageKey('http://example.com/a'));
  assert.equal(pageKey('https://example.com/a/'), pageKey('https://example.com/a'));
  assert.notEqual(pageKey('https://example.com/a?x=1'), pageKey('https://example.com/a'));
});

await test('metricsOf: recall@5 and MRR@10', () => {
  const ans = new Set(['example.com/x']);
  const list = (n: number) => Array.from({ length: 12 }, (_, i) => (i === n ? 'https://example.com/x' : `https://e.org/${i}`));
  assert.deepEqual(metricsOf(list(0), ans), { recall5: 1, rr10: 1 });
  assert.deepEqual(metricsOf(list(4), ans), { recall5: 1, rr10: 0.2 });
  assert.deepEqual(metricsOf(list(5), ans), { recall5: 0, rr10: 1 / 6 });
  assert.deepEqual(metricsOf(list(10), ans), { recall5: 0, rr10: 0 });
  assert.deepEqual(metricsOf([], ans), { recall5: 0, rr10: 0 });
});

await test('bootstrap: seeded, the interval holds the mean, and it tightens when the pairs agree', () => {
  const a = mulberry32(7);
  const b = mulberry32(7);
  assert.equal(a(), b());
  assert.deepEqual(bootstrap([1, 1, 1, 1], 1000), { mean: 1, lo: 1, hi: 1 });
  assert.deepEqual(bootstrap([0, 0, 0], 1000), { mean: 0, lo: 0, hi: 0 });
  const mixed = [1, 1, 1, 0, 0, 0, 0, 0, -1, 1];
  const r = bootstrap(mixed, 10_000, mulberry32(3));
  assert.ok(Math.abs(r.mean - 0.3) < 1e-9 && r.lo < 0.3 && r.hi > 0.3 && r.lo > -0.3 && r.hi < 0.9, JSON.stringify(r));
  assert.deepEqual(bootstrap(mixed, 10_000, mulberry32(3)), r);
  assert.deepEqual(bootstrap([]), { mean: 0, lo: 0, hi: 0 });
});

await test('the go rule: each part of it can stop it', () => {
  const g = (mean: number, lo: number, n = 20) => ({ mean, lo, hi: mean + 0.1, n });
  assert.equal(goRule(g(0.2, 0.05), { body: g(0.4, 0.1), topic: g(0, 0) }).verdict, 'GO');
  const gain = goRule(g(0.1, 0.05), {});
  assert.equal(gain.verdict, 'STOP');
  assert.match(gain.reasons.join(), /under \+0\.15/);
  const lo = goRule(g(0.2, 0), {});
  assert.equal(lo.verdict, 'STOP');
  assert.match(lo.reasons.join(), /lower end/);
  const worse = goRule(g(0.2, 0.05), { vague: g(-0.1, -0.3, 10) });
  assert.equal(worse.verdict, 'STOP');
  assert.match(worse.reasons.join(), /vague questions/);
  const topic = goRule(g(0.2, 0.05), { topic: g(-0.03, -0.2, 15) });
  assert.equal(topic.verdict, 'STOP');
  assert.match(topic.reasons.join(), /topic questions/);
  // A kind of question nobody asked cannot stop it.
  assert.equal(goRule(g(0.2, 0.05), { language: g(-1, -1, 0) }).verdict, 'GO');
});

await test('checkQuestions: asks for what is missing', () => {
  const ok = { id: 'a', stratum: 'body', text: ' what was it ', answers: ['https://example.com/x'] };
  assert.equal(checkQuestions([ok])[0].text, 'what was it');
  assert.throws(() => checkQuestions([]), /list of/);
  assert.throws(() => checkQuestions([ok, ok]), /different id/);
  assert.throws(() => checkQuestions([{ ...ok, stratum: 'odd' }]), /stratum/);
  assert.throws(() => checkQuestions([{ ...ok, text: ' ' }]), /write the question/);
  assert.throws(() => checkQuestions([{ ...ok, answers: [] }]), /answer pages/);
  assert.throws(() => checkQuestions([{ ...ok, answers: ['a', 'b', 'c', 'd'].map((x) => `https://example.com/${x}`) }]), /answer pages/);
  assert.throws(() => checkQuestions([{ ...ok, answers: ['not an address'] }]), /answer pages/);
});

async function made(variant: 'bodies' | 'titles') {
  const db = openDb(path.join(home, `${variant}.db`));
  const { questions, pages } = loadMadeUp(db, variant);
  setMadeUpEmbedder();
  const report = await runEval(db, questions, { min: 0.1, resamples: 2000 });
  setEmbedderForTests(null);
  return { report, pages, questions };
}

await test('made-up corpus, bodies: 60 pages and 20 questions run end to end and the verdict is GO', async () => {
  const { report, pages, questions } = await made('bodies');
  assert.equal(pages.length, 60);
  assert.equal(questions.length, 20);
  assert.deepEqual(report.byStratum, { body: 8, topic: 6, vague: 4, language: 2 });
  assert.equal(report.coverage.share, 1);
  assert.equal(report.coverage.notInCorpus, 0);
  assert.equal(report.timing.pages, 60);
  assert.ok(report.timing.passages >= 60);
  // Titles hold none of the body questions' words; words in the passages find all of them.
  assert.equal(report.recall5ByStratum.body.A, 0);
  assert.equal(report.recall5ByStratum.body.B, 1);
  assert.equal(report.recall5ByStratum.body.D, 1);
  assert.equal(report.recall5ByStratum.language.D, 1);
  assert.equal(report.recall5ByStratum.topic.D, 1);
  assert.ok(report.arms.C.recall5 > report.arms.A.recall5, 'meaning alone finds more than the titles');
  assert.ok(report.arms.D.recall5 >= report.arms.B.recall5 - 0.05);
  assert.ok(report.arms.Dprime.recall5 >= report.arms.D.recall5 - 0.05);
  assert.ok(report.gaps['D-A'].mean >= 0.15 && report.gaps['D-A'].lo > 0, JSON.stringify(report.gaps['D-A']));
  assert.equal(report.verdict.verdict, 'GO', report.verdict.reasons.join('; '));
  assert.equal(report.meaning, true);
  assert.ok(report.timing.scanMs !== null && report.timing.embedSeconds >= 0);
  const text = summary(report);
  assert.match(text, /Verdict: GO/);
  assert.match(text, /20 questions \(8 body, 6 topic, 4 vague, 2 language\)/);
  assert.match(text, /D − A in recall@5: \+/);
  assert.equal(report.perQuestion.length, 20);
});

await test('made-up corpus, titles only: the words are in the titles and the bodies add nothing, so the gain is nil and the verdict is STOP', async () => {
  const { report } = await made('titles');
  // A passage is searched with its page's title, so full text finds what titles do, and no more.
  assert.ok(report.arms.A.recall5 > 0.9, `A ${report.arms.A.recall5}`);
  assert.ok(report.gaps['D-A'].mean <= 0.05, JSON.stringify(report.gaps['D-A']));
  assert.equal(report.verdict.verdict, 'STOP');
  assert.match(report.verdict.reasons.join(), /under \+0\.15/);
  assert.match(summary(report), /Verdict: STOP/);
});

await test('with no vector from the model the meaning arms are not measured and the answer is STOP, not a guess', async () => {
  const db = openDb(path.join(home, 'novector.db'));
  const { questions } = loadMadeUp(db, 'bodies');
  setEmbedderForTests(null);
  // Pages and questions are there, but no model can answer: fillBrowserVectors reports it.
  await assert.rejects(runEval(db, questions, { min: 0.1, resamples: 100, vectorWaitMs: 50 }), /could not answer|embedding model/);
});

// ---- capture.ts ----

const ARTICLE = `<p>${'The harbour wall was rebuilt in 1894 after the storm, using granite from the quarry at Lindos. '.repeat(10)}</p>`;
const longText = 'The harbour wall was rebuilt in 1894 after the storm, using granite from the quarry at Lindos. '.repeat(10);

await test('looksLikeAction: sign-out, unsubscribe, confirm, tokens and one-time links are never opened', () => {
  for (const u of ['https://a.com/logout', 'https://a.com/account/sign-out', 'https://a.com/unsubscribe?id=1', 'https://a.com/confirm/abc', 'https://a.com/x?token=abc', 'https://a.com/oauth/callback?code=1', 'https://a.com/delete/5', 'https://a.com/invite/xyz'])
    assert.ok(looksLikeAction(u), u);
  for (const u of ['https://a.com/blog/harbour-wall', 'https://en.wikipedia.org/wiki/Tide', 'https://a.com/docs/guide?page=2']) assert.ok(!looksLikeAction(u), u);
});

await test('capture: history copied read-only, the rules decide what is opened, the rest is read by the feature\'s own code', async () => {
  const source = path.join(home, 'source.db');
  const src = openDb(source);
  const T = Date.parse('2026-12-01T10:00:00Z');
  const pages = [
    ['https://blog.example.org/harbour', 'The harbour'],
    ['https://blog.example.org/short', 'A short page'],
    ['https://blog.example.org/links', 'A page of links'],
    ['https://mail.google.com/mail/u/0/#inbox', 'Inbox'],
    ['https://www.chase.com/account/overview', 'Overview'],
    ['http://localhost:3000/dev', 'Dev'],
    ['https://blog.example.org/logout', 'Logout'],
    ['https://blog.example.org/signin', 'Sign in'],
    ['https://blog.example.org/broken', 'Broken'],
    ['https://blog.example.org/goes-to-bank', 'Redirects'],
    ['https://www.google.com/search?q=harbour', 'harbour - Google'],
    ['https://blog.example.org/', 'Home'],
  ];
  pages.forEach(([u, t], i) => addVisit(src, u, t, false, T + i));
  addVisit(src, 'https://blog.example.org/ancient', 'Ancient', false, T - 200 * 86_400_000);
  src.close();
  const before = fs.readFileSync(source);
  const db = openDb(path.join(home, 'corpus.db'));
  assert.equal(copyHistory(source, db, 60, T + 1000), pages.length);
  assert.deepEqual(fs.readFileSync(source), before, 'the source database is only read');

  const opened: string[] = [];
  const driver: Driver = {
    async open(url) {
      opened.push(url);
      const answers = (expr: string): unknown => {
        const probe = (o: Partial<Probe>): Probe => ({ y: 0, vh: 800, sh: 2000, linkShare: 0.1, sensitive: false, html: true, ...o });
        if (expr.includes('checkVisibility')) return url.endsWith('/signin') ? probe({ sensitive: true }) : url.endsWith('/links') ? probe({ linkShare: 0.9 }) : url.endsWith('/broken') ? probe({ html: false }) : probe({});
        if (expr.includes("'SCRIPT'")) return url.endsWith('/short') ? 'Hello.' : longText;
        return null; // the article script finds no article
      };
      if (url.endsWith('/goes-to-bank')) return { url: 'https://www.chase.com/login', title: 'Bank', evaluate: async <T>(e: string) => answers(e) as T };
      return { url, title: 'T', evaluate: async <T>(e: string) => answers(e) as T };
    },
    async close() {},
  };
  assert.deepEqual(mayOpen(db, 'https://mail.google.com/x'), { ok: false, why: 'never', group: 'mail' });
  const c = await captureAll(db, driver, { pauseMs: 0, now: T + 5000 });
  assert.deepEqual(opened.sort(), ['https://blog.example.org/broken', 'https://blog.example.org/goes-to-bank', 'https://blog.example.org/harbour', 'https://blog.example.org/links', 'https://blog.example.org/short', 'https://blog.example.org/signin']);
  assert.equal(c.history, pages.length);
  assert.equal(c.captured, 1);
  assert.equal(c.thin, 2, 'a short page and a page of links are kept as title and address');
  assert.equal(c.sensitive, 1);
  assert.equal(c.error, 1);
  assert.equal(c.action, 1);
  assert.equal(c.shape, 2, 'search results and a home page');
  assert.deepEqual(c.never, { mail: 1, banking: 2, local: 1 }, 'the bank was found again after the redirect, and local counts as never');
  assert.equal(c.redirected, 1);
  const harbour = readOfUrl(db, 'https://blog.example.org/harbour');
  assert.ok(harbour && readText(db, harbour.id)?.includes('Lindos'));
  assert.ok(!readOfUrl(db, 'https://www.chase.com/account/overview'));
  assert.match(report(c), /captured with text:\s+1/);
});

await test('chromeDriver: a real headless Chromium opens a page and the feature\'s own scripts read it (skipped when no Chromium is installed)', async () => {
  if (!findChromes().some((c) => c.source !== 'desktop')) return console.log('    (no Chromium here: skipped)');
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(req.url === '/login' ? '<title>Sign in</title><form><input type="password" name="p"></form>' : `<title>Harbour</title><article><h1>The harbour</h1>${ARTICLE}</article>`);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const driver = await chromeDriver(15_000, 300);
  try {
    const a = await driver.open(`${base}/harbour`);
    assert.equal(a.title, 'Harbour');
    const probe = await a.evaluate<Probe>(probeScript());
    assert.equal(probe.html, true);
    assert.equal(probe.sensitive, false);
    const got = await readPage({ reader: () => a.evaluate<any>("null"), readable: (max) => a.evaluate<string>(`document.body.innerText.slice(0, ${max ?? 1000})`) }, probe);
    assert.ok(got.text.includes('Lindos'));
    const b = await driver.open(`${base}/login`);
    assert.equal((await b.evaluate<Probe>(probeScript())).sensitive, true);
  } finally {
    await driver.close();
    server.close();
  }
});

fs.rmSync(home, { recursive: true, force: true });
if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
console.log('\nall passed');
