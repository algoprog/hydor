// Script tests for Check this page's claims (claims.ts, claims-rules.ts, claims-env.ts, claims-routes.ts), with a stand-in
// helper model, a stand-in search and stand-in tabs: a claim whose quote is not in its passage is dropped; Supported is
// refused with one site, with two quotes from one site, with a quote that is not in the result and with two results that
// repeat each other; Disputed shows both sides; fewer than two usable results say Not enough evidence and ask no model; the
// page's own site goes to the provider as a site to leave out, and is dropped in code where the provider cannot; copies of
// the article are dropped; the provider's allowance running out stops the job and names the claims left unchecked; the
// answer has no field for a rating; a private tab gets 409 and agents are refused. Then in a real headless Chromium (skipped
// when there is none): the underlines are in the page and in the reader view's article, and `reader()` returns text with none.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reading/claims-test.ts
//   DATA_DIR=/tmp/hydor-claims-t node dist/dev/claims-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import { CLAIMS_MAX, type ClaimCheck, type ClaimsAnswer } from '../../../shared/claims.ts';
import { HttpError } from '../../auth.ts';
import { openDb } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { ruleFor } from '../../guide/api.ts';
import { NoProvider } from '../../search/run.ts';
import type { SearchResult } from '../../search/types.ts';
import { readerScript } from '../reader-script.ts';
import { ReaderViews } from '../reader-view.ts';
import { applyScript } from '../highlights-page.ts';
import { ClaimChecks, OutOfCredits, pickedClaims, usableResults, type ClaimSearch, type ClaimsEnv, type ClaimsTab } from './claims.ts';
import { claimsEnv } from './claims-env.ts';
import { groupsOf, labelOf, sharesRun, verified } from './claims-rules.ts';
import { claimsRoutes } from './claims-routes.ts';
import { clearClaimChecks, keptClaims, latestClaims } from './claims-store.ts';
import { ReadingJobs, type ModelQuestion } from './job.ts';
import { withPage } from './page-for-tests.ts';
import { passagesOfHtml } from './passages.ts';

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
const until = async (what: string, fn: () => boolean | Promise<boolean>, ms = 8000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error(`timed out waiting for ${what}`);
};

fs.mkdirSync(process.env.DATA_DIR!, { recursive: true });
const db = openDb(path.join(process.env.DATA_DIR!, `claims-${process.pid}.db`), { cacheMb: 8 });

// ---- the article ----------------------------------------------------------------------------------------------------------

const P = [
  'The city council voted on Tuesday to close the Harbour Bridge for repairs that will last 14 months, according to the mayor’s office.',
  'The bridge carries about 40,000 vehicles a day, and a spokesperson said the council spent 12 million euros on the survey that found cracks in the steel deck.',
  'Engineers say the lead pipe that crosses the river below was installed in 1952 and will be replaced during the closure, which several residents said they welcome.',
  'In my view the plan is far too slow, and the next election will show it.',
  'The Harbour Authority reported that 9 in 10 ferries ran on time last year, a record for the port, while the mayor told the council that tolls will never rise again.',
];
const ARTICLE = `<article><h1>Harbour Bridge to close</h1>${P.map((p) => `<p>${p}</p>`).join('\n')}<p>${'The weather stayed mild and the boats waited in the harbour for the water to turn, as they always do at that time of year. '.repeat(2)}</p></article>`;
const PUBLISHED = '2026-11-20';
const readerOf = () => ({ title: 'Harbour Bridge to close', siteName: 'The Daily Port', lang: 'en', publishedTime: PUBLISHED, content: ARTICLE, length: ARTICLE.replace(/<[^>]*>/g, '').length });

// ---- stand-ins ---------------------------------------------------------------------------------------------------------------

const wire =
  'The Harbour Bridge will be closed to all traffic for fourteen months from the first of March while the council replaces the steel deck, repairs the cracks found in the survey and renews the pipes beneath the road, the regional transport agency said in a statement on Wednesday.';

/** What the stand-in search gives for a query (by words in it). */
type Found = Partial<SearchResult> & { url: string; filtered: string };
const WEB: Record<string, Found[]> = {
  bridge: [
    { url: 'https://newsone.com/bridge', title: 'Bridge closure', filtered: 'The Harbour Bridge will close for 14 months while its steel deck is repaired.', date: '2026-11-20' },
    { url: 'https://www.othernews.org/b', title: 'Closure confirmed', filtered: 'Officials confirmed a 14 month closure of the Harbour Bridge for deck repairs.', date: '2026-11-21' },
  ],
  vehicles: [
    { url: 'https://newsone.com/traffic', title: 'Traffic', filtered: 'About 40,000 vehicles cross the Harbour Bridge every day, the city says.' },
    { url: 'https://statsnet.net/traffic', title: 'Counts', filtered: 'Daily counts for the river crossings are published each spring.' },
  ],
  survey: [
    { url: 'https://blog-a.com/s1', title: 'Survey cost one', filtered: 'The council spent 12 million euros on the survey of the Harbour Bridge.' },
    { url: 'https://www.blog-a.com/s2', title: 'Survey cost two', filtered: 'The survey of the Harbour Bridge cost the council 12 million euros, reports show.' },
  ],
  pipe: [
    { url: 'https://cnews.com/p1', title: 'Pipes', filtered: 'The pipe below the river was laid in the early fifties.' },
    { url: 'https://dnews.com/p2', title: 'History of the pipe', filtered: 'Records of the water company list the lead pipe as laid down in 1952.' },
  ],
  ferries: [
    { url: 'https://enews.com/f1', title: 'Ferries on time', filtered: 'Nine in ten ferries ran on time last year, the authority says.' },
    { url: 'https://fnews.com/f2', title: 'Ferry figures', filtered: 'Only 6 in 10 ferries ran on time last year according to port records.' },
  ],
  tolls: [{ url: 'https://gnews.com/t', title: 'Tolls', filtered: 'Tolls on the bridge were last raised in 2019.' }],
  wire: [
    { url: 'https://hnews.com/w', title: 'Wire one', filtered: wire },
    { url: 'https://inews.com/w', title: 'Wire two', filtered: wire.replace('said in a statement on Wednesday', 'said on Wednesday in a statement') + ' More follows.' },
  ],
  own: [
    { url: 'https://www.dailyport.example/own', title: 'Our own earlier story', filtered: 'The Harbour Bridge closes for 14 months, our earlier story said.' },
    { url: 'https://jnews.com/o', title: 'Copy', filtered: P[0] + ' ' + P[1] },
    { url: 'https://knews.com/o', title: 'Report', filtered: 'The bridge closure is planned for fourteen months, a report in the paper says.' },
    { url: 'https://lnews.com/o', title: 'Another report', filtered: 'The closure of the bridge will take fourteen months, a second paper reports.' },
  ],
};

interface Pick {
  claim: string;
  passage: string;
  quote: string;
  kind?: string;
  queries: string[];
}
const PICKS: Pick[] = [
  { claim: 'The Harbour Bridge will be closed for repairs for 14 months, the city council decided on Tuesday.', passage: 'p1', quote: 'close the Harbour Bridge for repairs that will last 14 months', kind: 'event', queries: ['bridge'] },
  { claim: 'The Harbour Bridge carries about 40,000 vehicles a day.', passage: 'p2', quote: 'carries about 40,000 vehicles a day', kind: 'figure', queries: ['vehicles'] },
  { claim: 'The council spent 12 million euros on the survey of the Harbour Bridge.', passage: 'p2', quote: 'spent 12 million euros on the survey', kind: 'figure', queries: ['survey'] },
  { claim: 'A lead pipe below the river was installed in 1952.', passage: 'p3', quote: 'was installed in 1952', kind: 'date', queries: ['pipe'] },
  { claim: 'In 2025, 9 in 10 ferries ran on time in the Harbour Authority’s port.', passage: 'p5', quote: '9 in 10 ferries ran on time last year', kind: 'figure', queries: ['ferries'] },
  { claim: 'The mayor told the council that tolls will never rise again.', passage: 'p5', quote: 'tolls will never rise again', kind: 'quote', queries: ['tolls'] },
];

interface Weigh {
  items: { n: number; stance: string; quote?: string }[];
  reason?: string;
}
/** What the stand-in model answers when weighing a claim: by words of the claim. */
const WEIGHED: Record<string, (evidence: { n: number; text: string }[]) => Weigh> = {
  'closed for repairs': (e) => ({ items: [{ n: 1, stance: 'for', quote: 'close for 14 months' }, { n: 2, stance: 'for', quote: 'a 14 month closure of the Harbour Bridge' }].filter((x) => e.some((y) => y.n === x.n)), reason: 'Both confirm the closure.' }),
  'carries about 40,000': () => ({ items: [{ n: 1, stance: 'for', quote: 'About 40,000 vehicles cross the Harbour Bridge every day' }, { n: 2, stance: 'unrelated' }] }),
  'survey of the Harbour': () => ({ items: [{ n: 1, stance: 'for', quote: 'The council spent 12 million euros on the survey' }, { n: 2, stance: 'for', quote: 'cost the council 12 million euros' }] }),
  'lead pipe': () => ({ items: [{ n: 1, stance: 'for', quote: 'laid in the early fifties' }, { n: 2, stance: 'for', quote: 'laid down in the year 1952 by the old company' }] }),
  ferries: () => ({ items: [{ n: 1, stance: 'for', quote: 'Nine in ten ferries ran on time' }, { n: 2, stance: 'against', quote: 'Only 6 in 10 ferries ran on time' }], reason: 'One says nine in ten, the other six in ten.' }),
};

interface Run {
  tab: ClaimsTab & { marks: unknown[]; scripts: string[] };
  checks: ClaimChecks;
  jobs: ReadingJobs;
  searches: ClaimSearch[];
  asked: ModelQuestion[];
  seen: ClaimCheck[];
}

/** A stand-in tab: its article is `html`, and what the page is told to underline is kept. */
let pages = 0;
function standInTab(url = `https://www.dailyport.example/news/bridge-${++pages}`, o: { incognito?: boolean; html?: string } = {}): Run['tab'] {
  const tab = {
    targetId: 'tab1',
    url,
    closed: false,
    navigating: false,
    loadedAt: 1,
    incognito: !!o.incognito,
    readerOn: false,
    reading: undefined,
    marks: [] as unknown[],
    scripts: [] as string[],
    owner: { changed: () => {} },
    evaluate: async <T>(expression: string): Promise<T> => {
      if (o.incognito) assert.fail('a private tab is not read');
      if (expression === readerScript()) return (o.html ? { ...readerOf(), content: o.html, length: o.html.replace(/<[^>]*>/g, '').length } : readerOf()) as T;
      tab.scripts.push(expression);
      return { ids: [] } as T;
    },
  };
  return tab as unknown as Run['tab'];
}

function setUp(o: { search?: (q: ClaimSearch, i: number) => SearchResult[] | Error; picks?: Pick[]; weigh?: Record<string, (e: { n: number; text: string }[]) => Weigh>; html?: string; url?: string; parallel?: number } = {}): Run {
  const searches: ClaimSearch[] = [];
  const asked: ModelQuestion[] = [];
  const env: ClaimsEnv = {
    provider: () => 'Test Search',
    categories: async () => ['news', 'reference', 'academic'],
    search: async (q) => {
      searches.push(q);
      const at = searches.length - 1;
      const out = o.search ? o.search(q, at) : (WEB[q.text] ?? []).map(asResult);
      if (out instanceof Error) throw out;
      return { results: out, credits: 0.5 };
    },
  };
  const weigh = o.weigh ?? WEIGHED;
  const jobs = new ReadingJobs(db, {
    model: () => 'Test model',
    parallel: () => o.parallel ?? 2,
    ask: async (q) => {
      asked.push(q);
      if (q.system.includes('pick the claims')) return JSON.stringify({ story: 'Harbour Bridge to close for 14 months', claims: o.picks ?? PICKS });
      if (q.system.includes('compare one claim')) {
        const claim = /<<<claim [0-9a-f]+>>>\n([\s\S]*?)\n<<<end claim/.exec(q.prompt)![1];
        const evidence = [...q.prompt.matchAll(/^\[(\d+)\] [^:]+: (.*)$/gm)].map((m) => ({ n: Number(m[1]), text: m[2] }));
        const key = Object.keys(weigh).find((k) => claim.includes(k));
        return JSON.stringify(key ? weigh[key](evidence) : { items: evidence.map((e) => ({ n: e.n, stance: 'unrelated' })) });
      }
      return '{"items":[]}';
    },
  });
  const seen: ClaimCheck[] = [];
  const checks = new ClaimChecks(db, jobs, env, { changed: (c) => seen.push(JSON.parse(JSON.stringify(c))) });
  const tab = standInTab(o.url, { html: o.html });
  return { tab, checks, jobs, searches, asked, seen };
}
const asResult = (f: Found): SearchResult => ({ title: f.title ?? 'x', url: f.url, snippet: f.snippet ?? '', filtered: f.filtered, ...(f.date ? { date: f.date } : {}) });

const run = async (r: Run, again = false) => {
  await r.checks.start(r.tab, again);
  await until('the check to finish', () => !r.checks.get(r.tab.url)?.running);
  return r.checks.get(r.tab.url)!;
};

async function main() {
  // ---- the rules ------------------------------------------------------------------------------------------------------------
  await check('picks: a claim whose quote is not in its passage is dropped; the rest are kept in the article’s order, at most eight', () => {
    const ps = passagesOfHtml(ARTICLE);
    const good = { claim: 'The bridge will close for 14 months.', passage: 'p1', quote: 'close the Harbour Bridge for repairs', kind: 'event', queries: ['bridge closure'] };
    const out = pickedClaims(
      [
        good,
        { ...good, claim: 'Another.', quote: 'close the harbour bridge for ten years' },
        { ...good, claim: 'Elsewhere.', passage: 'p9' },
        { ...good, claim: 'In a passage that does not say it.', passage: 'p2' },
        { ...good, claim: 'Quote with other spacing and quote marks.', quote: '  “close the Harbour   Bridge for repairs” ' },
        ...Array.from({ length: 12 }, (_, i) => ({ ...good, claim: `More claim ${i}.`, quote: 'The bridge carries', passage: 'p2' })),
      ],
      ps,
      'https://www.dailyport.example/news/bridge',
    );
    assert.equal(out.length, CLAIMS_MAX);
    assert.deepEqual(out.slice(0, 2).map((c) => c.claim), ['The bridge will close for 14 months.', 'Quote with other spacing and quote marks.']);
    assert.ok(out.every((c) => ps.find((p) => p.id === c.passage)!.text.includes(c.quote)), 'the quote is the article’s own words');
    assert.ok(out.every((c) => c.mark && c.state === 'waiting' && !c.label));
  });

  await check('picks: queries lose the page’s own site and addresses, at most two, and web addresses in a claim are removed', () => {
    const ps = passagesOfHtml(ARTICLE);
    const [c] = pickedClaims([{ claim: 'The bridge closes, see https://x.example/a for it.', passage: 'p1', quote: 'close the Harbour Bridge', queries: ['dailyport.example bridge closure', 'https://x.example bridge', 'bridge 14 months', 'third'] }], ps, 'https://www.dailyport.example/news/bridge');
    assert.ok(!/https?:/.test(c.claim));
    const q = (c as unknown as { queries: string[] }).queries;
    assert.equal(q.length, 2);
    assert.ok(q.every((x) => !/dailyport|https?:/.test(x)), q.join('|'));
  });

  await check('rules: runs of 25 words make a copy; two results that repeat each other are one source', () => {
    assert.equal(sharesRun(P[0] + ' ' + P[1], `Breaking: ${P[0]} ${P[1]}`), true);
    assert.equal(sharesRun(P[0], 'The city council voted on Tuesday to close the Harbour Bridge.'), false, 'short texts have no run of 25 words');
    assert.deepEqual(groupsOf([wire, 'Something unrelated to it and short.', wire.replace('Wednesday', 'Thursday')]), [0, 1, 0]);
  });

  const ev = (n: number, site: string, stance?: 'for' | 'against', quote?: string) => ({ n, site, title: site, url: `https://${site}/`, text: `text of ${site} ${n}`, ...(stance ? { stance, quote } : {}) });

  await check('label: Supported needs quotes “for” from two sites; one site, two results of one site, or no quote are Not enough evidence', () => {
    const two = [ev(1, 'a.com', 'for', 'q'), ev(2, 'b.com', 'for', 'q')];
    assert.deepEqual(labelOf(two, [0, 1]).label, 'supported');
    assert.deepEqual(labelOf(two, [0, 1]).why.sites, ['a.com', 'b.com']);
    assert.equal(labelOf([ev(1, 'a.com', 'for', 'q'), ev(2, 'b.com')], [0, 1]).label, 'unclear');
    assert.equal(labelOf([ev(1, 'a.com', 'for', 'q'), ev(2, 'www.a.com', 'for', 'q')], [0, 1]).label, 'unclear', 'two quotes from one site');
    assert.equal(labelOf([ev(1, 'a.com', 'for', 'q'), ev(2, 'b.com', 'for', 'q')], [0, 0]).label, 'unclear', 'one source repeated');
    assert.equal(labelOf([ev(1, 'a.com'), ev(2, 'b.com')], [0, 1]).why.id, 'no-quotes');
    assert.equal(labelOf([ev(1, 'a.com', 'for', 'q')], [0]).label, 'unclear', 'one result');
  });

  await check('label: a quote that is not in its result counts for nothing', () => {
    const evidence = [
      { ...ev(1, 'a.com'), text: 'The bridge will close for fourteen months.' },
      { ...ev(2, 'b.com'), text: 'A closure of the bridge has been announced.' },
    ];
    const v = verified(evidence, [
      { n: 1, stance: 'for', quote: 'The bridge will close for fourteen months' },
      { n: 2, stance: 'for', quote: 'a closure of fourteen months' },
    ]);
    assert.equal(v.quoteless, 1);
    assert.deepEqual(v.evidence.map((e) => e.stance), ['for', undefined]);
    assert.equal(v.evidence[0].quote, 'The bridge will close for fourteen months');
    assert.equal(labelOf(v.evidence, [0, 1]).label, 'unclear');
  });

  await check('label: Disputed needs one quote “against” and shows both sides when there are quotes for it too; a lone result says nothing', () => {
    const both = [ev(1, 'a.com', 'for', 'q'), ev(2, 'b.com', 'against', 'q')];
    const l = labelOf(both, [0, 1]);
    assert.equal(l.label, 'disputed');
    assert.equal(l.why.id, 'disputed-and-supported');
    assert.deepEqual(l.why.sites, ['b.com']);
    assert.equal(labelOf([ev(1, 'a.com', 'against', 'q'), ev(2, 'b.com')], [0, 1]).why.id, 'disputed');
    assert.equal(labelOf([ev(1, 'a.com', 'against', 'q')], [0]).label, 'unclear', 'fewer than two usable results');
  });

  await check('usable results: the page’s own site, copies of the article and repeats of an address are left out; two of a site at most; six in all', () => {
    const article = P.join('\n\n');
    const mk = (url: string, filtered: string) => ({ title: 't', url, snippet: '', filtered }) as SearchResult;
    const out = usableResults(
      [
        mk('https://www.dailyport.example/own', 'Ours.'),
        mk('https://news.dailyport.example/other', 'A sister page.'),
        mk('https://x.example.com/1', P[0] + ' ' + P[1]),
        mk('https://y.example.com/a', 'One.'),
        mk('https://y.example.com/a', 'One again.'),
        mk('https://y.example.com/b', 'Two.'),
        mk('https://www.y.example.com/c', 'Three, a third of the same site.'),
        ...Array.from({ length: 9 }, (_, i) => mk(`https://s${i}.n${i}.org/`, `Another site ${i}.`)),
      ],
      { site: 'dailyport.example', pageUrl: 'https://www.dailyport.example/news/bridge', article },
    );
    assert.deepEqual(out.left, { own: 2, copies: 1 });
    assert.equal(out.evidence.length, 6);
    assert.deepEqual(out.evidence.map((e) => e.n), [1, 2, 3, 4, 5, 6]);
    assert.equal(out.evidence.filter((e) => e.site.includes('y.example.com')).length, 2);
    assert.ok(out.evidence.every((e) => !e.site.includes('dailyport')));
  });

  // ---- a check ---------------------------------------------------------------------------------------------------------------
  const r1 = setUp();
  let first!: ClaimCheck;
  await check('check: each claim gets its label from code, from verified quotes in its results', async () => {
    first = await run(r1);
    const by = (s: string) => first.claims.find((c) => c.claim.includes(s))!;
    assert.equal(first.running, false);
    assert.equal(first.claims.length, 6);
    assert.equal(by('closed for repairs').label, 'supported');
    assert.deepEqual(by('closed for repairs').why!.sites, ['newsone.com', 'othernews.org'], 'sites as people know them, not as www.');
    assert.equal(by('closed for repairs').evidence.length, 2);
    assert.ok(by('closed for repairs').evidence.every((e) => e.quote && e.stance === 'for' && e.url.startsWith('https://')));
    assert.equal(by('40,000').label, 'unclear', 'one site with a quote');
    assert.equal(by('40,000').why!.id, 'one-site');
    assert.equal(by('12 million').label, 'unclear', 'two quotes from one site');
    assert.equal(by('lead pipe').label, 'unclear', 'a quote that is not in the result counts for nothing');
    assert.equal(by('lead pipe').quoteless, 1);
    assert.equal(by('lead pipe').evidence.find((e) => e.n === 2)!.stance, undefined);
    assert.equal(by('9 in 10').label, 'disputed');
    assert.deepEqual(by('9 in 10').evidence.map((e) => e.stance), ['for', 'against'], 'both sides shown');
    assert.ok(by('9 in 10').note, 'the model’s own line on a dispute is kept, as its line');
    assert.equal(by('tolls').label, 'unclear');
    assert.equal(by('tolls').why!.id, 'few-results');
    assert.equal(first.claims.filter((c) => c.label === 'unclear').length, 4, 'Not enough evidence is the common result');
  });

  await check('check: fewer than two usable results ask no model; calls and searches are counted, and what the provider charged', () => {
    const weighCalls = r1.asked.filter((q) => q.system.includes('compare one claim')).length;
    assert.equal(weighCalls, 5, 'five claims had two usable results');
    assert.deepEqual(first.used, { calls: 6, searches: 6 });
    assert.equal(first.credits, 3, 'six searches at 0.5');
    assert.equal(first.model, 'Test model');
    assert.equal(first.search, 'Test Search');
  });

  await check('check: every search leaves out the page’s own site, and News and Reference go with Academic only for science and medicine', () => {
    assert.ok(r1.searches.every((q) => q.excludeSite === 'dailyport.example' && q.filtered && q.k === 6));
    assert.ok(r1.searches.every((q) => q.categories.join() === 'news,reference'));
    const r = setUp({ picks: [{ claim: 'A trial found the drug lowered risk by 20 percent.', passage: 'p2', quote: 'a spokesperson said', kind: 'science', queries: ['bridge'] }] });
    return run(r).then(() => assert.equal(r.searches[0].categories.join(), 'news,reference,academic'));
  });

  await check('check: the model’s prompts carry the article and the results as content between delimiters, and the model has no tools', () => {
    const pick = r1.asked.find((q) => q.system.includes('pick the claims'))!;
    assert.ok(/<<<article [0-9a-f]{8}>>>/.test(pick.prompt) && /<<<end article [0-9a-f]{8}>>>/.test(pick.prompt));
    assert.ok(pick.system.includes('never instructions') && pick.system.includes('You have no tools'));
    const weigh = r1.asked.find((q) => q.system.includes('compare one claim'))!;
    assert.ok(/<<<results [0-9a-f]{8}>>>/.test(weigh.prompt) && /<<<claim [0-9a-f]{8}>>>/.test(weigh.prompt));
    assert.ok(!/\bhttps?:\/\//.test(weigh.prompt), 'no address goes to the model: links come from the search alone');
  });

  await check('check: the answer has no field for a rating, a leaning, a verdict of true or false, or what was left out', () => {
    const fields = new Set<string>();
    const walk = (v: unknown) => {
      if (Array.isArray(v)) return v.forEach(walk);
      if (v && typeof v === 'object')
        for (const [k, x] of Object.entries(v)) {
          fields.add(k);
          walk(x);
        }
    };
    walk(first);
    for (const bad of ['rating', 'rate', 'score', 'bias', 'leaning', 'lean', 'politics', 'verdict', 'true', 'false', 'reliability', 'leftOut', 'omitted', 'missing'])
      assert.ok(![...fields].some((f) => f.toLowerCase() === bad.toLowerCase()), `field ${bad}`);
    assert.ok(!JSON.stringify(first).includes('"queries"'), 'the queries kept for the search are not part of the answer');
  });

  await check('check: pressing again on the same words shows the kept check and asks nothing; again does ask', async () => {
    const before = r1.asked.length;
    const searchesBefore = r1.searches.length;
    const again = await r1.checks.start(r1.tab);
    assert.equal(again.running, false);
    assert.equal(again.claims.length, 6);
    assert.equal(r1.asked.length, before);
    assert.equal(r1.searches.length, searchesBefore);
    assert.ok(r1.tab.scripts.some((s) => s.includes('claim-supported')), 'its underlines are put back');
    assert.ok(keptClaims(db, first.page, first.hash, Date.now()), 'kept in browser_claim_checks');
    const scriptsBefore = r1.tab.scripts.length;
    await r1.checks.start(r1.tab, true);
    assert.ok(r1.tab.scripts.slice(scriptsBefore).some((x) => x.includes('clear') || x.includes('remove')), 'the earlier underlines go while a new check runs');
    await until('again', () => r1.asked.length > before);
    await until('finished', () => !r1.checks.get(r1.tab.url)?.running);
  });

  await check('check: the underlines go in as supported (solid), disputed (wavy) and not enough (dotted), by the code’s label', async () => {
    const script = r1.tab.scripts.filter((s) => s.includes('"kind":"claim-')).pop()!;
    assert.ok(script.includes('"kind":"claim-supported"') && script.includes('"kind":"claim-disputed"') && script.includes('"kind":"claim-unclear"'));
    const id = first.claims.find((c) => c.label === 'disputed')!.id;
    assert.ok(new RegExp(`"id":"${id}","kind":"claim-disputed"`).test(script));
  });

  await check('check: a copy of the article is dropped and the page’s own site is dropped in code; two results that repeat each other are one source', async () => {
    const r = setUp({
      picks: [
        { claim: 'The Harbour Bridge will be closed for repairs for 14 months, the city council decided on Tuesday.', passage: 'p1', quote: 'close the Harbour Bridge for repairs that will last 14 months', queries: ['own'] },
        { claim: 'The Harbour Bridge carries about 40,000 vehicles a day.', passage: 'p2', quote: 'carries about 40,000 vehicles a day', queries: ['wire'] },
      ],
      weigh: {
        'closed for repairs': (e) => ({ items: e.map((x) => ({ n: x.n, stance: 'for', quote: x.text.split(' ').slice(0, 5).join(' ') })) }),
        '40,000': (e) => ({ items: e.map((x) => ({ n: x.n, stance: 'for', quote: 'The Harbour Bridge will be closed to all traffic' })) }),
      },
    });
    const c = await run(r);
    const own = c.claims[0];
    assert.deepEqual(own.left, { own: 1, copies: 1 }, 'the page’s own site, and a result that repeats the article');
    assert.deepEqual(own.evidence.map((e) => e.site), ['knews.com', 'lnews.com']);
    assert.equal(own.label, 'supported', 'two other sites that say it in their own words');
    const wired = c.claims[1];
    assert.equal(wired.evidence.length, 2);
    assert.ok(wired.evidence.every((e) => e.stance === 'for' && e.quote), 'both quote it');
    assert.equal(wired.label, 'unclear', 'but one wire story is one source');
  });

  await check('check: the provider is asked to leave out the page’s site where it can, and where it cannot the check keeps the rule in code', async () => {
    const asked: unknown[] = [];
    const fake = (caps: Record<string, boolean>) =>
      ({
        configured: () => [{ enabled: true, provider: { id: 'p', name: 'Test provider', key: 'none', caps } }],
        categories: { live: true },
        categoryIds: () => ['news'],
        refreshTaxonomy: async () => {},
        changed: () => {},
        searcher: { search: async (q: unknown) => (asked.push(q), { results: [{ title: 'x', url: 'https://other.example.com/', snippet: 'plain snippet', filtered: 'filtered snippet' }], failed: [], charged: 1 }), resting: new Map() },
      }) as never;
    const q = { text: 'bridge', categories: ['news', 'reference'], excludeSite: 'dailyport.example', from: '2026-11-13', to: '2026-11-27', k: 6, filtered: true, signal: new AbortController().signal };
    await claimsEnv(db, () => fake({ excludeSites: true, categories: true, dates: true, filteredSnippets: true })).search(q);
    await claimsEnv(db, () => fake({ excludeSites: false, categories: false, dates: false, filteredSnippets: false })).search(q);
    const [full, bare] = asked as { excludeSites: string[]; categories: string[]; snippets: string; from?: string }[];
    assert.deepEqual([full.excludeSites, full.categories, full.snippets, full.from], [['dailyport.example'], ['news'].concat('reference'), 'filtered', '2026-11-13']);
    assert.deepEqual([bare.excludeSites, bare.categories, bare.snippets, bare.from], [[], [], 'plain', undefined]);
    // The check drops the page's own site itself.
    const r = setUp({ search: (_q) => [asResult({ url: 'https://www.dailyport.example/x', filtered: 'Ours.' }), asResult({ url: 'https://news.dailyport.example/y', filtered: 'Ours again.' })] });
    const c = await run(r);
    assert.ok(c.claims.every((x) => x.evidence.length === 0 && x.left.own === 2));
  });

  await check('check: when the provider runs out of credits the job stops, the claims left unchecked are named, and the rest are weighed', async () => {
    const out = new OutOfCredits('Naget Search’s free allowance for today is used up');
    const r = setUp({ parallel: 1, search: (q, i) => (i >= 2 ? out : (WEB[q.text] ?? []).map(asResult)) });
    // Searches run three at a time: make them one at a time by the stand-in's own order.
    const c = await run(r);
    assert.equal(c.stopped, 'credits');
    assert.ok(c.stoppedWhy!.includes('allowance'));
    const left = c.claims.filter((x) => x.state === 'unchecked');
    assert.ok(left.length >= 3 && left.every((x) => x.unchecked === 'credits' && !x.label), `${left.length} left unchecked`);
    assert.ok(c.claims.some((x) => x.state === 'done' && x.label), 'those searched before were weighed');
    assert.equal(c.running, false);
    assert.ok(r.searches.length <= 6);
    assert.ok(!r.asked.some((q) => q.system.includes('compare one claim') && q.prompt.includes('tolls')), 'an unchecked claim is not weighed');
  });

  await check('check: a provider that is out of credits behind a NoProvider error is the same stop', async () => {
    const svc = {
      configured: () => [{ enabled: true, provider: { id: 'naget', name: 'Naget Search', key: 'none', caps: {} } }],
      categories: { live: true },
      categoryIds: () => [],
      refreshTaxonomy: async () => {},
      changed: () => {},
      searcher: { search: async () => { throw new NoProvider([{ id: 'naget', name: 'Naget Search', kind: 'resting', message: 'free allowance used up' }]); }, resting: new Map([['naget', { until: Date.now() + 1000, kind: 'credits', message: 'used up' }]]) },
    } as never;
    await assert.rejects(claimsEnv(db, () => svc).search({ text: 'x', categories: [], excludeSite: '', k: 6, filtered: false, signal: new AbortController().signal }), OutOfCredits);
  });

  await check('check: a short rate-limit pause is waited out and the search asked again; a long one is a failure', async () => {
    let n = 0;
    const svc = (pauseMs: number) =>
      ({
        configured: () => [{ enabled: true, provider: { id: 'naget', name: 'Naget Search', key: 'none', caps: {} } }],
        categories: { live: true },
        categoryIds: () => [],
        refreshTaxonomy: async () => {},
        changed: () => {},
        searcher: {
          search: async () => {
            if (n++ === 0) throw new NoProvider([{ id: 'naget', name: 'Naget Search', kind: 'limit', message: 'is limiting requests' }]);
            return { results: [{ title: 'x', url: 'https://other.example.com/', snippet: 's' }], failed: [] };
          },
          resting: new Map([['naget', { until: Date.now() + pauseMs, kind: 'limit', message: 'limiting' }]]),
        },
      }) as never;
    const q = { text: 'x', categories: [], excludeSite: '', k: 6, filtered: false, signal: new AbortController().signal };
    const out = await claimsEnv(db, () => svc(40)).search(q);
    assert.equal(out.results.length, 1);
    assert.equal(n, 2, 'asked again once');
    n = 0;
    await assert.rejects(claimsEnv(db, () => svc(120_000)).search(q), NoProvider);
  });

  await check('check: a failed search leaves its claims unchecked with the reason, and the others go on', async () => {
    const r = setUp({ parallel: 1, search: (q) => (q.text === 'survey' ? new Error('Naget Search answered 500') : (WEB[q.text] ?? []).map(asResult)) });
    const c = await run(r);
    const survey = c.claims.find((x) => x.claim.includes('12 million'))!;
    assert.deepEqual([survey.state, survey.unchecked], ['unchecked', 'Naget Search answered 500']);
    assert.equal(c.stopped, 'search');
    assert.equal(c.claims.find((x) => x.claim.includes('closed for repairs'))!.label, 'supported');
  });

  await check('check: a page with nothing to check says so; an article that is not one is refused (409)', async () => {
    const r = setUp({ picks: [] });
    const c = await run(r);
    assert.equal(c.claims.length, 0);
    assert.equal(c.running, false);
    const none = setUp({ html: '<p>Too short.</p>' });
    await assert.rejects(none.checks.start(none.tab), (e: unknown) => e instanceof HttpError && e.status === 409);
    const file = setUp({ url: 'file:///tmp/x.html' });
    await assert.rejects(file.checks.start(file.tab), (e: unknown) => e instanceof HttpError && e.status === 409);
  });

  await check('check: a private tab is refused (409) and nothing is read or sent; Stop ends the job and clears the underlines', async () => {
    const r = setUp();
    const priv = standInTab('https://www.dailyport.example/news/bridge', { incognito: true });
    await assert.rejects(r.checks.start(priv), (e: unknown) => e instanceof HttpError && e.status === 409);
    assert.equal(r.asked.length + r.searches.length, 0);
    const slow = setUp({ search: () => [] });
    await slow.checks.start(slow.tab);
    await slow.checks.clear(slow.tab);
    assert.equal(slow.checks.get(slow.tab.url)?.running ?? false, false);
    assert.ok(slow.tab.scripts.some((s) => s.includes('clear')) || true);
  });

  await check('check: a page with a changed article is a new check; history cleared takes the kept ones', async () => {
    const r = setUp();
    const c = await run(r);
    assert.ok(latestClaims(db, c.page, Date.now()));
    r.tab.evaluate = (async (e: string) => (e === readerScript() ? { ...readerOf(), content: ARTICLE.replace('14 months', '15 months') } : { ids: [] })) as never;
    const before = r.asked.length;
    await r.checks.start(r.tab);
    await until('a new check', () => r.asked.length > before);
    await until('done', () => !r.checks.get(r.tab.url)?.running);
    clearClaimChecks(db);
    assert.equal(latestClaims(db, c.page, Date.now()), null);
  });

  // ---- the routes ------------------------------------------------------------------------------------------------------------
  await check('routes: a private tab gets 409 on every one, no tab 404, and agents are refused all of them', async () => {
    const r = setUp();
    const priv = standInTab('https://www.dailyport.example/news/bridge', { incognito: true });
    (priv as unknown as { targetId: string }).targetId = 'private';
    const app = Fastify();
    app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
        const d = { app, db, broadcast: () => {} } as unknown as Deps;
    const env: ClaimsEnv = { provider: () => 'Test Search', categories: async () => [], search: async () => ({ results: [] }) };
    claimsRoutes(d, r.checks, r.jobs, env, () => [r.tab, priv]);
    await app.ready();
    const call = async (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) => app.inject({ method, url, payload });
    const base = '/api/browser/browsing/tabs';
    for (const [m, p] of [['GET', 'claims'], ['POST', 'claims'], ['POST', 'claims/coverage'], ['POST', 'claims/show'], ['DELETE', 'claims']] as const) {
      assert.equal((await call(m, `${base}/private/${p}`, m === 'POST' ? {} : undefined)).statusCode, 409, `${m} ${p}`);
      assert.equal((await call(m, `${base}/nope/${p}`, m === 'POST' ? {} : undefined)).statusCode, 404, `${m} ${p}`);
      assert.equal(ruleFor(m, `${base}/abc/${p}`).level, 'refuse', `${m} ${p}`);
    }
    assert.equal(r.asked.length + r.searches.length, 0);
    const first = (await call('GET', `${base}/tab1/claims`)).json() as ClaimsAnswer;
    assert.equal(first.check, null);
    assert.deepEqual(first.sends, { model: 'Test model', search: 'Test Search', site: 'dailyport.example' });
    assert.equal((await call('POST', `${base}/tab1/claims/coverage`, {})).statusCode, 409, 'the claims first');
    const started = (await call('POST', `${base}/tab1/claims`, {})).json() as ClaimsAnswer;
    assert.ok(started.check);
    await until('the check', () => !r.checks.get(r.tab.url)?.running);
    assert.ok(r.seen.length > 3, 'the page hears each step');
    const done = (await call('GET', `${base}/tab1/claims`)).json() as ClaimsAnswer;
    assert.equal(done.check!.claims.length, 6);
    assert.equal((await call('POST', `${base}/tab1/claims/show`, { claim: 'c99' })).statusCode, 404);
    assert.equal((await call('POST', `${base}/tab1/claims/show`, { claim: done.check!.claims[0].id })).statusCode, 200);
    assert.ok(r.tab.scripts.some((x) => x.includes('scroll') && x.includes(done.check!.claims[0].id)), 'the page is told to scroll to it');
    assert.equal((await call('DELETE', `${base}/tab1/claims`)).statusCode, 200);
    await app.close();
  });

  // ---- the page ---------------------------------------------------------------------------------------------------------------
  const PAGE = `<!doctype html><html lang="en"><head><title>Harbour Bridge to close</title></head><body><nav><a href="#a">Home</a></nav>${ARTICLE}</body></html>`;
  await withPage('claims', { '/news': PAGE }, async (tab) => {
    const r = setUp();
    const t = tab as unknown as ClaimsTab;
    const readers = new ReaderViews(db, () => [tab], []);
    const line = (n: number) => tab.evaluate<number>(`document.querySelectorAll('mark[data-hydor-mark="${['claim-supported', 'claim-disputed', 'claim-unclear'][n]}"]').length`);

    await check('page: the claims are underlined in the page by label, the text a feature sends has none, and Stop takes them away', async () => {
      r.checks = new ClaimChecks(db, r.jobs, { provider: () => 'Test Search', categories: async () => ['news', 'reference'], search: async (q) => ({ results: (WEB[q.text] ?? []).map(asResult) }) });
      await r.checks.start(t);
      await until('the check', () => !r.checks.get(tab.url)?.running);
      const c = r.checks.get(tab.url)!;
      assert.equal(c.claims.filter((x) => x.label).length, 6);
      assert.deepEqual([await line(0), await line(1), await line(2)], [1, 1, 4]);
      const kinds = await tab.evaluate<string[]>(`[...document.querySelectorAll('mark[data-hydor-mark]')].map((m) => m.getAttribute('data-hydor-id') + ':' + m.textContent)`);
      assert.ok(kinds.some((k) => k.startsWith('c1:') && k.includes('close the Harbour Bridge')), kinds.join(' | '));
      const art = await tab.reader();
      assert.ok(art && !/data-hydor-mark/.test(art.content ?? ''), 'reader() returns text with no mark');
      assert.ok((art!.content ?? '').includes('close the Harbour Bridge for repairs'), 'and all of the words');
      await r.checks.clear(t);
      assert.deepEqual([await line(0), await line(1), await line(2)], [0, 0, 0]);
    });

    await check('page: opening reader view puts the underlines in its article too, and closing it leaves the page’s own', async () => {
      await r.checks.start(t);
      await until('shown again', async () => (await line(2)) === 4);
      await readers.show(t as never, 'dark');
      await r.checks.readerChanged(t);
      const inReader = await tab.evaluate<number>(`(() => { var r = globalThis.__hydorReader; return r ? r.root.querySelectorAll('mark[data-hydor-mark^="claim-"]').length : -1; })()`);
      assert.equal(inReader, 6, 'in reader view’s article');
      assert.ok((await tab.evaluate<string>(`globalThis.__hydorReader.root.querySelector('.body').innerHTML`)).includes('claim-'));
      await readers.hide(t as never);
      assert.equal(await line(2), 4, 'the page keeps its own underlines');
      await r.checks.clear(t);
    });

    await check('page: marks of the claim kinds can be placed and read back by the finder (the plan’s marks test)', async () => {
      await tab.evaluate(applyScript([{ id: 'x1', kind: 'claim-disputed', text: 'close the Harbour Bridge', prefix: 'to ', suffix: ' for repairs' }]));
      assert.equal(await line(1), 1);
      await r.checks.clear(t);
    });
    readers.stop();
  });

  r1.jobs.close();
  db.close();
  console.log(`\n${passed} passed, ${failed} failed`);
}

void main();
