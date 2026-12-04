// Script tests for How others cover it (coverage.ts), with a stand-in model and search: a line whose quote is not in the
// result's excerpt is dropped, and so are a line over 25 words and a quote over 15; the page's own site and results outside
// the days either side of the article's date are left out; one line for each site; the answer has no rating, no leaning and
// nothing about what was left out; the search carries the story, the page's own site and the window; the claims come first;
// a spent allowance is told as such.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reading/coverage-test.ts
//   DATA_DIR=/tmp/hydor-claims-t node dist/dev/coverage-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import { COVERAGE_MAX, type ClaimsAnswer } from '../../../shared/claims.ts';
import { HttpError } from '../../auth.ts';
import { openDb } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import type { SearchResult } from '../../search/types.ts';
import { readerScript } from '../reader-script.ts';
import { ClaimChecks, OutOfCredits, type ClaimSearch, type ClaimsEnv, type ClaimsTab } from './claims.ts';
import { claimsRoutes } from './claims-routes.ts';
import { candidatesOf, coverageItems, windowOf } from './coverage.ts';
import { ReadingJobs, type ModelQuestion } from './job.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
let failed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
    process.exitCode = 1;
  }
};
const until = async (what: string, fn: () => boolean, ms = 8000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error(`timed out waiting for ${what}`);
};

fs.mkdirSync(process.env.DATA_DIR!, { recursive: true });
const db = openDb(path.join(process.env.DATA_DIR!, `coverage-${process.pid}.db`), { cacheMb: 8 });

const res = (url: string, title: string, snippet: string, date?: string): SearchResult => ({ url, title, snippet, ...(date ? { date } : {}) });
const CITY = res('https://city-news.com/a', 'Council shuts the bridge for 14 months', 'The council voted to shut the Harbour Bridge for 14 months, the mayor said, and promised a free shuttle ferry for commuters during repairs.', '2026-11-20');
const PORT = res('https://port-times.org/b', 'Bridge closure: what it costs', 'The closure will cost the city 12 million euros, according to figures shown to councillors on Tuesday night in a long meeting.', '2026-11-21');
const OWN = res('https://www.dailyport.example/earlier', 'Our own story', 'The council voted to shut the Harbour Bridge for 14 months.', '2026-11-19');
const OLD = res('https://old-news.net/c', 'The bridge in 2019', 'A history of the Harbour Bridge and its repairs over the years, from the first stone to the last coat of paint.', '2019-05-02');
const CITY2 = res('https://www.city-news.com/other', 'A second story', 'Another page from the same outlet about the Harbour Bridge closure and what commuters will do.', '2026-11-22');
const OTHER = res('https://zoo-news.org/z', 'A zoo opens', 'The new zoo opens next week with a tiger and a pair of otters in the park by the sea.', '2026-11-20');

const WINDOW = { from: '2026-11-13', to: '2026-11-27' };
const cands = () => candidatesOf([CITY, OWN, OLD, CITY2, PORT, OTHER], { site: 'dailyport.example', pageUrl: 'https://www.dailyport.example/news/bridge', window: WINDOW });

async function main() {
  await check('window: seven days either side of the article’s date; none when it has no date', () => {
    assert.deepEqual(windowOf('2026-11-20T10:00:00Z'), WINDOW);
    assert.equal(windowOf(undefined), null);
    assert.equal(windowOf('last Tuesday'), null);
  });

  await check('candidates: the page’s own site, results outside the window and a second result of one site are left out', () => {
    assert.deepEqual(cands().map((c) => c.url), [CITY.url, PORT.url, OTHER.url]);
    assert.equal(candidatesOf([OLD], { site: 'x.example', pageUrl: 'https://x.example/', window: null }).length, 1, 'with no window the date decides nothing');
  });

  await check('lines: a line whose quote is not in the excerpt is dropped; so are a line over 25 words, a quote over 15 and a result that is not the story', () => {
    const c = cands();
    const long = Array.from({ length: 26 }, (_, i) => `word${i}`).join(' ');
    const items = coverageItems(
      [
        { n: 1, same: true, line: 'leads with the shuttle ferry; adds a promise to commuters', quote: 'promised a free shuttle ferry for commuters' },
        { n: 2, same: true, line: 'leads with the cost', quote: 'will cost the city 20 million euros' },
        { n: 2, same: true, line: long, quote: 'cost the city 12 million euros' },
        { n: 2, same: true, line: 'leads with the cost', quote: 'The closure will cost the city 12 million euros, according to figures shown to councillors on Tuesday night' },
        { n: 3, same: false, line: 'a zoo', quote: 'a tiger and a pair of otters' },
        { n: 9, same: true, line: 'nothing', quote: 'nothing' },
        { n: 2, same: true, line: 'leads with the cost to the city', quote: '“cost the city 12  million euros”' },
      ],
      c,
    );
    assert.deepEqual(items.map((i) => [i.site, i.line]), [['city-news.com', 'leads with the shuttle ferry; adds a promise to commuters'], ['port-times.org', 'leads with the cost to the city']]);
    assert.equal(items[0].quote, 'promised a free shuttle ferry for commuters');
    assert.equal(items[1].quote, 'cost the city 12  million euros'.replace('  ', ' '), 'the excerpt’s own words');
    assert.equal(items[0].url, CITY.url, 'the address is the search’s');
    assert.equal(items[0].date, '2026-11-20');
  });

  await check('lines: at most six outlets and no address in a line; the answer has no rating, leaning, or left-out field', () => {
    const many = Array.from({ length: 10 }, (_, i) => res(`https://outlet${i}-news.com/s`, `Story ${i}`, `Outlet ${i} reports on the Harbour Bridge closure and what it means for the city this winter.`));
    const c = candidatesOf(many, { site: 'x.example', pageUrl: 'https://x.example/', window: null });
    const items = coverageItems(c.map((_, i) => ({ n: i + 1, same: true, line: `stresses point ${i}, see https://evil.example/x`, quote: `reports on the Harbour Bridge closure` })), c);
    assert.equal(items.length, COVERAGE_MAX);
    assert.ok(items.every((i) => !/https?:|evil/.test(i.line)));
    const fields = new Set(items.flatMap((i) => Object.keys(i)));
    assert.deepEqual([...fields].sort(), ['date', 'line', 'quote', 'site', 'title', 'url'].filter((f) => f !== 'date' || fields.has('date')));
    for (const bad of ['rating', 'bias', 'leaning', 'lean', 'score', 'factuality', 'left', 'leftOut', 'omitted', 'missing']) assert.ok(!fields.has(bad), bad);
  });

  // ---- a run -----------------------------------------------------------------------------------------------------------------
  const ARTICLE = `<article><h1>Harbour Bridge to close</h1><p>The city council voted on Tuesday to close the Harbour Bridge for repairs that will last 14 months, according to the mayor’s office, and a spokesperson said the council spent 12 million euros on the survey that found the cracks in the steel deck.</p><p>The weather stayed mild and the boats waited in the harbour for the water to turn, as they always do at that time of year, said an old sailor on the quay.</p></article>`;
  const searches: ClaimSearch[] = [];
  const asked: ModelQuestion[] = [];
  let out: Error | null = null;
  const env: ClaimsEnv = {
    provider: () => 'Test Search',
    categories: async () => ['news', 'reference'],
    search: async (q) => {
      searches.push(q);
      if (out && q.categories.join() === 'news' && q.text.startsWith('Harbour Bridge to close')) throw out;
      if (q.text.startsWith('Harbour Bridge to close')) return { results: [CITY, OWN, OLD, PORT], credits: 1 };
      return { results: [], credits: 0 };
    },
  };
  const jobs = new ReadingJobs(db, {
    model: () => 'Test model',
    parallel: () => 1,
    ask: async (q) => {
      asked.push(q);
      if (q.system.includes('pick the claims')) return JSON.stringify({ story: 'Harbour Bridge to close for 14 months', claims: [{ claim: 'The Harbour Bridge will close for 14 months.', passage: 'p1', quote: 'close the Harbour Bridge for repairs', kind: 'event', queries: ['bridge'] }] });
      if (q.system.includes('compare one claim')) return '{"items":[]}';
      return JSON.stringify({ items: [{ n: 1, same: true, line: 'leads with the shuttle ferry', quote: 'promised a free shuttle ferry for commuters' }, { n: 2, same: true, line: 'leads with the cost', quote: 'cost the city 20 million euros' }] });
    },
  });
  const checks = new ClaimChecks(db, jobs, env);
  const tab = {
    targetId: 'tab1',
    url: 'https://www.dailyport.example/news/coverage',
    closed: false,
    navigating: false,
    loadedAt: 1,
    incognito: false,
    readerOn: false,
    reading: undefined,
    owner: { changed: () => {} },
    evaluate: async (e: string) => (e === readerScript() ? { title: 'Harbour Bridge to close', lang: 'en', publishedTime: '2026-11-20', content: ARTICLE, length: ARTICLE.replace(/<[^>]*>/g, '').length } : { ids: [] }),
  } as unknown as ClaimsTab;
  const app = Fastify();
  app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
  claimsRoutes({ app, db, broadcast: () => {} } as unknown as Deps, checks, jobs, env, () => [tab]);
  await app.ready();
  const call = async (method: 'GET' | 'POST', url: string) => app.inject({ method, url, payload: method === 'POST' ? {} : undefined });
  const base = '/api/browser/browsing/tabs/tab1/claims';

  await check('run: the claims come first (409 before them), then one news search on the story and one model call', async () => {
    assert.equal((await call('POST', `${base}/coverage`)).statusCode, 409);
    await call('POST', base);
    await until('claims', () => !checks.get(tab.url)?.running);
    const before = searches.length;
    const a = (await call('POST', `${base}/coverage`)).json() as ClaimsAnswer;
    assert.equal(a.check!.coverage!.state, 'working');
    await until('coverage', () => checks.get(tab.url)?.coverage?.state === 'done');
    assert.equal(searches.length - before, 1);
    const q = searches.at(-1)!;
    assert.deepEqual([q.text, q.excludeSite, q.categories, q.from, q.to, q.k, q.filtered], ['Harbour Bridge to close for 14 months', 'dailyport.example', ['news'], '2026-11-13', '2026-11-27', 15, false]);
    const c = checks.get(tab.url)!.coverage!;
    assert.equal(c.results, 2, 'the page’s own site and the 2019 story were left out');
    assert.deepEqual(c.items.map((i) => [i.site, i.line]), [['city-news.com', 'leads with the shuttle ferry']], 'the line whose quote is not in the excerpt is dropped');
    const call2 = asked.filter((x) => x.system.includes('how other outlets report it'));
    assert.equal(call2.length, 1);
    assert.ok(/<<<results [0-9a-f]{8}>>>/.test(call2[0].prompt) && !/https?:\/\//.test(call2[0].prompt), 'results are content, and no address goes to the model');
    assert.ok(call2[0].system.includes('Do not rate the outlet'));
  });

  await check('run: it is kept with the check; a spent allowance is told as such, and the first result stays', async () => {
    const kept = (await call('GET', base)).json() as ClaimsAnswer;
    assert.equal(kept.check!.coverage!.items.length, 1);
    out = new OutOfCredits('used up');
    await call('POST', `${base}/coverage`);
    await until('failed', () => checks.get(tab.url)?.coverage?.state === 'failed');
    assert.equal(checks.get(tab.url)!.coverage!.error, 'credits');
    out = null;
  });

  await app.close();
  jobs.close();
  db.close();
  console.log(`\n${passed} passed, ${failed} failed`);
}

void main();
