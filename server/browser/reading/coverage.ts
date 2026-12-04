// How others cover it: one news search on the article's story with the page's own site left out and a window of seven days
// either side of its date, then one helper call that marks which results are the same story and writes one line each on
// what that outlet stresses, with a short quote of the result's own excerpt that the line rests on. A line whose quote is
// not in its excerpt is dropped (quoteIn), and so is one that is too long. The answer has no rating, no leaning and no "left
// out" claims: only lines that quote what the outlet wrote, with the address the search gave.
import { COVERAGE_DAYS, COVERAGE_LINE_WORDS, COVERAGE_MAX, COVERAGE_QUOTE_WORDS, type ClaimCheck, type CoverageItem } from '../../../shared/claims.ts';
import type { SearchResult } from '../../search/types.ts';
import { siteOf as registrable } from '../product/match.ts';
import { OutOfCredits, type ClaimChecks, type ClaimsEnv, type ClaimsTab } from './claims.ts';
import { onSite, siteName } from './claims-rules.ts';
import { type JobContext, type ReadingJobs, type Schema } from './job.ts';
import { quoteIn } from './passages.ts';
import { delimit } from './prompt.ts';

/** The results the model sees. */
const CANDIDATES = 10;

export function coverageSystem(): string {
  return [
    'You compare search results with the story of an article, for a reader who wants to see how other outlets report it.',
    'For each result [n] say whether it reports the same story ("same": true) or another one ("same": false).',
    `For each that does, write "line": at most ${COVERAGE_LINE_WORDS} words on what that outlet stresses or adds (for example: "leads with the cost; adds a quote from the mayor"), in the language of the story, as a plain description. Do not rate the outlet, do not say what it leans towards, and do not say what it leaves out.`,
    `"quote": at most ${COVERAGE_QUOTE_WORDS} words copied exactly from that result's text, which the line rests on.`,
    'Answer with JSON alone: {"items": [{"n": 1, "same": true, "line": "…", "quote": "…"}]}.',
  ].join(' ');
}

export const COVERAGE_SCHEMA: Schema = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      drop: true,
      max: 20,
      items: { type: 'object', properties: { n: { type: 'integer' }, same: { type: 'boolean' }, line: { type: 'string', max: 400 }, quote: { type: 'string', max: 300 } }, required: ['n', 'same'] },
    },
  },
  required: ['items'],
};

const wordCount = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const noUrls = (s: string) => s.replace(/https?:\/\/\S+|www\.\S+/gi, ' ').replace(/\s+/g, ' ').trim();

/** The days a story is looked for: `published` ± COVERAGE_DAYS as YYYY-MM-DD, or none when the article has no date. */
export function windowOf(published: string | undefined): { from: string; to: string } | null {
  const t = published ? Date.parse(`${published.slice(0, 10)}T00:00:00Z`) : NaN;
  if (!Number.isFinite(t)) return null;
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { from: day(t - COVERAGE_DAYS * 86_400_000), to: day(t + COVERAGE_DAYS * 86_400_000) };
}

/** The results that may be compared: not the page's own site, inside the window when both dates are known, one for each site. */
export function candidatesOf(results: SearchResult[], o: { site: string; pageUrl: string; window: { from: string; to: string } | null }): (SearchResult & { text: string })[] {
  const seen = new Set<string>();
  const out: (SearchResult & { text: string })[] = [];
  for (const r of results) {
    if (out.length >= CANDIDATES) break;
    if (!/^https?:\/\//i.test(r.url) || onSite(r.url, o.site) || r.url.split('#')[0] === o.pageUrl) continue;
    const site = registrable(siteName(r.url));
    if (seen.has(site)) continue;
    // A provider that cannot keep to dates gives results of any time: the date it says decides.
    const d = r.date?.slice(0, 10);
    if (o.window && d && (d < o.window.from || d > o.window.to)) continue;
    const text = (r.filtered || r.snippet || '').replace(/\s+/g, ' ').trim().slice(0, 700);
    if (!text) continue;
    seen.add(site);
    out.push({ ...r, text });
  }
  return out;
}

/** The model's lines that may be shown: the result is a candidate that reports the story, the line is short, the quote is short and is in its excerpt. */
export function coverageItems(list: { n: number; same: boolean; line?: string; quote?: string }[], candidates: (SearchResult & { text: string })[]): CoverageItem[] {
  const out: CoverageItem[] = [];
  const sites = new Set<string>();
  for (const it of list) {
    if (out.length >= COVERAGE_MAX) break;
    const c = candidates[it.n - 1];
    if (!c || it.same !== true) continue;
    const line = noUrls(it.line ?? '');
    if (!line || wordCount(line) > COVERAGE_LINE_WORDS) continue;
    // A line whose quote is not in the excerpt is dropped, and a quote that is long is no quote of one thought.
    const found = it.quote ? quoteIn(c.text, it.quote) : null;
    if (!found || wordCount(found.text) > COVERAGE_QUOTE_WORDS) continue;
    const site = siteName(c.url);
    if (sites.has(registrable(site))) continue;
    sites.add(registrable(site));
    out.push({ site, title: c.title.replace(/\s+/g, ' ').trim().slice(0, 200), url: c.url, ...(c.date ? { date: c.date.slice(0, 10) } : {}), line, quote: found.text });
  }
  return out;
}

/** Looks for the same story elsewhere, for the check of a tab's page (a job of kind `coverage`). */
export function startCoverage(checks: ClaimChecks, jobs: ReadingJobs, env: ClaimsEnv, tab: ClaimsTab, check: ClaimCheck): ClaimCheck {
  const hold = checks.live(check.page) ?? check;
  hold.coverage = { state: 'working', items: [], story: hold.story, results: 0 };
  const { result } = jobs.start(tab, 'coverage', async (ctx) => {
    await run(ctx, env, hold);
  });
  result.then(
    () => {
      // Stopped, or its page went away: nothing of it is kept.
      if (hold.coverage?.state === 'working') hold.coverage = undefined;
      checks.update(hold);
    },
    (e) => {
      hold.coverage = { state: 'failed', items: [], story: hold.story, results: 0, error: e instanceof OutOfCredits ? 'credits' : (e as Error).message || 'The search failed' };
      checks.update(hold);
    },
  );
  checks.update(hold);
  return hold;
}

async function run(ctx: JobContext, env: ClaimsEnv, check: ClaimCheck): Promise<void> {
  ctx.progress('searching', 0, 1);
  const window = windowOf(check.published);
  const cats = await env.categories().catch(() => [] as string[]);
  const found = await env.search({ text: check.story, categories: cats.includes('news') ? ['news'] : [], excludeSite: check.site, ...(window ?? {}), k: CANDIDATES + 5, filtered: false, signal: ctx.signal });
  check.used.searches++;
  if (found.credits !== undefined) check.credits = (check.credits ?? 0) + found.credits;
  ctx.check();
  const candidates = candidatesOf(found.results, { site: check.site, pageUrl: check.url, window });
  let items: CoverageItem[] = [];
  if (candidates.length) {
    ctx.progress('comparing', 0, 1);
    const tag = Math.random().toString(16).slice(2, 10);
    const block = candidates.map((c, i) => `[${i + 1}] ${c.title}${c.date ? `, ${c.date}` : ''} (${siteName(c.url)}): ${c.text}`).join('\n\n');
    const answer = await ctx.json<{ items: { n: number; same: boolean; line?: string; quote?: string }[] }>(
      { system: coverageSystem(), prompt: `${delimit('story', check.story, tag)}\n\n${delimit('results', block, tag)}`, maxTokens: 2500 },
      COVERAGE_SCHEMA,
      'lines on the results',
    );
    check.used.calls++;
    items = coverageItems(answer.items, candidates);
  }
  ctx.check();
  check.coverage = { state: 'done', items, story: check.story, results: candidates.length };
}
