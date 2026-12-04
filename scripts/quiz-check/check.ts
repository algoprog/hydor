// Quiz me on this page measured on real articles with a real model: the app's own pipeline (reader view's Readability in a
// headless Chromium, the passages, Quizzes.start with its checks) over twenty articles in several languages, asked through the
// Claude Code CLI as scripts/simplify-check/check.ts asks (`claude -p`), never the live app. Reports how many items the model
// made, how many were dropped because their quote is not in their passage, how many were not items at all, and writes every kept
// item with the passage it names to OUT/results-<model>.json, for someone to judge whether each can be answered from its passage
// alone (read an evenly spaced sample of the kept cards: card k of n sampled is number floor(k * all / n)). A run costs under its cap
// (CAP_USD, 3).
//   OUTDIR=dist/dev node scripts/build-server.mjs scripts/quiz-check/check.ts
//   DATA_DIR=/tmp/hydor-quiz-check/data node dist/dev/check.js [--model haiku] [--only 20] [--urls <address>,<address>]
// --urls checks those addresses instead (YouTube watch pages are read through their captions, and wait for the page to build).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { youtubeWatchId } from '../../shared/youtube.ts';
import { openDb } from '../../server/db.ts';
import { Cdp } from '../../server/browser/cdp.ts';
import { findChromes, launchChrome } from '../../server/browser/chrome.ts';
import { ReadingJobs, type ModelQuestion } from '../../server/browser/reading/job.ts';
import { Quizzes, type QuizTab } from '../../server/browser/reading/quiz.ts';

/** Public articles (none of them anyone's personal page); the first twenty that load and have an article are used. */
const ARTICLES: string[] = [
  'https://en.wikipedia.org/wiki/Roman_Republic',
  'https://en.wikipedia.org/wiki/Mitochondrion',
  'https://en.wikipedia.org/wiki/Transformer_(deep_learning_architecture)',
  'https://en.wikipedia.org/wiki/Great_Depression',
  'https://en.wikipedia.org/wiki/Plate_tectonics',
  'https://en.wikipedia.org/wiki/Fermat%27s_Last_Theorem',
  'https://en.wikipedia.org/wiki/Coffee',
  'https://www.who.int/news-room/fact-sheets/detail/tuberculosis',
  'https://www.who.int/news-room/fact-sheets/detail/healthy-diet',
  'https://science.nasa.gov/jupiter/jupiter-facts/',
  'https://oceanservice.noaa.gov/facts/tides.html',
  'https://plato.stanford.edu/entries/turing-machine/',
  'https://en.wikipedia.org/wiki/Python_(programming_language)',
  'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching',
  'https://de.wikipedia.org/wiki/Kernfusion',
  'https://fr.wikipedia.org/wiki/R%C3%A9volution_fran%C3%A7aise',
  'https://es.wikipedia.org/wiki/Fotos%C3%ADntesis',
  'https://el.wikipedia.org/wiki/%CE%91%CE%B8%CE%AE%CE%BD%CE%B1',
  'https://en.wikipedia.org/wiki/Hubble_Space_Telescope',
  'https://en.wikipedia.org/wiki/Gradient_descent',
  'https://en.wikipedia.org/wiki/Industrial_Revolution',
  'https://en.wikipedia.org/wiki/Cholera',
  'https://ja.wikipedia.org/wiki/%E5%85%89%E5%90%88%E6%88%90',
  'https://en.wikipedia.org/wiki/Aqueduct_(water_supply)',
];

const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const OUT = process.env.OUT ?? '/tmp/hydor-quiz-check';
const CAP = Number(process.env.CAP_USD ?? 3);
const MODEL = arg('model', 'haiku');
const WANT = Number(arg('only', '20'));
const URLS = arg('urls', '') ? arg('urls', '').split(',') : ARTICLES;
assert.ok(process.env.DATA_DIR?.startsWith('/tmp/'), 'Run with DATA_DIR=/tmp/…');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(process.env.DATA_DIR!, { recursive: true });

let cost = 0;
let calls = 0;
const models = new Set<string>();
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-quiz-claude-'));

/** One question to the model, as scripts/i18n-translate.mjs asks it. */
function ask(q: ModelQuestion): Promise<string> {
  if (cost >= CAP) return Promise.reject(new Error(`the cost cap of $${CAP} is reached`));
  return new Promise((resolve, reject) => {
    const child = spawn('claude', ['-p', '--model', MODEL, '--effort', 'low', '--system-prompt', q.system, '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands', '--output-format', 'json'], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 180_000);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      clearTimeout(timer);
      let json: any = null;
      try {
        json = JSON.parse(out);
      } catch {}
      cost += Number(json?.total_cost_usd) || 0;
      calls++;
      for (const m of Object.keys(json?.modelUsage ?? {})) models.add(m);
      if (code !== 0 || !json || json.is_error) reject(new Error(`claude: ${json?.result ?? err.slice(0, 300) ?? code}`));
      else resolve(String(json.result ?? ''));
    });
    child.stdin.end(q.prompt);
  });
}

async function main() {
  const chrome = findChromes().find((c) => c.source !== 'desktop');
  assert.ok(chrome, 'no Chromium found');
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-quiz-chrome-'));
  const { proc, wsUrl } = await launchChrome(chrome, { userDataDir, headless: true });
  const cdp = await Cdp.connect(wsUrl);
  const db = openDb(path.join(process.env.DATA_DIR!, 'check.db'), { cacheMb: 8 });
  const jobs = new ReadingJobs(db, { ask, model: () => MODEL, parallel: () => 3 });
  const quizzes = new Quizzes(jobs, { langName: (l) => new Intl.DisplayNames(['en'], { type: 'language' }).of(l.split('-')[0]) ?? l });
  const results: any[] = [];
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (m: string, p: Record<string, unknown> = {}) => cdp.send(m, p, sessionId, 60_000);
    await send('Page.enable');
    const evaluate = async <T>(expression: string): Promise<T> => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value as T;
    };
    const go = async (url: string) => {
      await send('Page.navigate', { url: 'about:blank' });
      await send('Page.navigate', { url });
      for (let i = 0; i < 300; i++) {
        if (await evaluate<boolean>('location.href !== "about:blank" && document.readyState !== "loading" && !!document.body').catch(() => false)) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      await new Promise((r) => setTimeout(r, youtubeWatchId(url) ? 7000 : 1500));
    };

    for (const url of URLS) {
      if (results.length >= WANT) break;
      if (cost >= CAP) break;
      try {
        await go(url);
        const lang = await evaluate<string>('document.documentElement.lang || ""');
        const tab: QuizTab = {
          targetId: `t${results.length}`,
          url,
          loadedAt: 1,
          closed: false,
          incognito: false,
          title: await evaluate<string>('document.title'),
          lang: lang || undefined,
          readerOn: false,
          reading: undefined,
          owner: { changed: () => {} },
          evaluate,
        } as QuizTab;
        const t0 = Date.now();
        const result = await quizzes.start(tab).result;
        if (!result) throw new Error('no result');
        const broken = (result as any).broken ?? { cards: 0, questions: 0 };
        results.push({ url, lang: lang || '?', title: tab.title, seconds: (Date.now() - t0) / 1000, parts: result.parts, asked: result.asked, dropped: result.dropped, broken, kept: { cards: result.cards.length, questions: result.questions.length }, cards: result.cards, questions: result.questions });
        console.log(`step ${results.length}/${WANT}: ${lang || '?'} ${url}: asked ${result.asked.cards}+${result.asked.questions}, dropped ${result.dropped.cards}+${result.dropped.questions}, kept ${result.cards.length}+${result.questions.length}, parts ${result.parts}, $${cost.toFixed(3)}`);
      } catch (e) {
        console.log(`skipped ${url}: ${(e as Error).message.slice(0, 160)}`);
      }
      fs.writeFileSync(path.join(OUT, `results-${MODEL}.json`), JSON.stringify(results, null, 1));
    }
  } finally {
    cdp.close();
    proc.kill('SIGKILL');
    await new Promise((r) => (proc.exitCode !== null || proc.signalCode ? r(null) : proc.once('exit', r)));
    db.close();
    summary(results);
    await new Promise((r) => setTimeout(r, 800));
    for (const d of [userDataDir, cwd]) {
      try {
        fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      } catch {
        console.log(`left behind: ${d}`);
      }
    }
  }
}

function summary(results: any[]) {
  const sum = (f: (r: any) => number) => results.reduce((n, r) => n + f(r), 0);
  const askedC = sum((r) => r.asked.cards);
  const askedQ = sum((r) => r.asked.questions);
  const dropC = sum((r) => r.dropped.cards);
  const dropQ = sum((r) => r.dropped.questions);
  const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)} %` : 'n/a');
  console.log(`\nmodel ${[...models].join(', ') || MODEL}, ${calls} calls, $${cost.toFixed(3)}, ${results.length} articles`);
  const keptC = sum((r) => r.kept.cards);
  const keptQ = sum((r) => r.kept.questions);
  console.log(`cards: ${askedC} well formed, ${dropC} dropped for a missing quote (${pct(dropC, askedC)}); ${keptC} kept after the caps (10 cards an article) and duplicates`);
  console.log(`questions: ${askedQ} well formed, ${dropQ} dropped for a missing quote (${pct(dropQ, askedQ)}); ${keptQ} kept after the cap (5 an article)`);
  console.log(`not items at all (no front or back, a gap-less cloze, bad options): ${sum((r) => r.broken.cards)} cards, ${sum((r) => r.broken.questions)} questions`);
  console.log(`all items: ${pct(dropC + dropQ, askedC + askedQ)} dropped for a missing quote`);
}

void main();
