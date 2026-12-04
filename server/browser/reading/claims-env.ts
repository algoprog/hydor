// What a claims check works with, as the app has it: the search service with the provider set in Settings → Search (Naget
// Search at first), asked from the server the way the shopping check asks, and what the provider's `caps` allow: the page's
// own site left out by the provider, categories, a window of dates, the sentences of each page that answer the query. Where
// the provider cannot do one, the check keeps the same rule in code (claims.ts drops the page's own site and copies itself).
import type { DB } from '../../db.ts';
import { searchService } from '../../search/index.ts';
import { missing, NoProvider } from '../../search/run.ts';
import type { SearchService } from '../../search/service.ts';
import { SearchError, type SearchQuery } from '../../search/types.ts';
import { OutOfCredits, type ClaimsEnv } from './claims.ts';

/** How long (ms) until a provider that is limiting requests may be asked again, when that is short and every other one is no help. */
function rateLimitPause(e: NoProvider, s: SearchService): number {
  let longest = 0;
  for (const f of e.failed) {
    const rest = s.searcher.resting.get(f.id);
    if (f.kind === 'limit' || (f.kind === 'resting' && rest?.kind === 'limit')) longest = Math.max(longest, (rest?.until ?? Date.now() + 5000) - Date.now());
  }
  return longest > 0 && longest <= 30_000 ? longest + 250 : 0;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => (clearTimeout(t), reject(signal.reason)), { once: true });
  });

export function claimsEnv(_db: DB, service: () => SearchService | null = searchService): ClaimsEnv {
  const svc = () => {
    const s = service();
    if (!s) throw new Error('Search is not set up');
    return s;
  };
  const first = (s: SearchService | null) => s?.configured().find((c) => c.enabled && !missing(c));
  return {
    provider: () => first(service())?.provider.name ?? 'your search provider',
    async categories() {
      const s = svc();
      // The live list, read once when it never was (it carries no word of any search).
      if (!s.categories.live) await s.refreshTaxonomy();
      return s.categories.live ? s.categoryIds() : [];
    },
    async search(q) {
      const s = svc();
      const caps = first(s)?.provider.caps;
      const query = (cats: string[]): SearchQuery => ({
        text: q.text,
        k: q.k,
        sites: [],
        excludeSites: caps?.excludeSites && q.excludeSite ? [q.excludeSite] : [],
        categories: caps?.categories ? cats : [],
        ...(caps?.dates && q.from ? { from: q.from } : {}),
        ...(caps?.dates && q.to ? { to: q.to } : {}),
        languages: [],
        fileTypes: [],
        homepagesOnly: false,
        snippets: q.filtered && caps?.filteredSnippets ? 'filtered' : 'plain',
      });
      const run = (cats: string[]) => s.searcher.search(query(cats), s.configured(), { signal: AbortSignal.any([q.signal, AbortSignal.timeout(150_000)]) });
      try {
        // Three claims search at once, and a provider may ask for a pause (a rate limit): a short one is waited out, four times at most.
        for (let wait = 0; ; wait++) {
          try {
            let out;
            try {
              out = await run(q.categories);
            } catch (e) {
              // A category the provider no longer takes: the words alone.
              if (!(e instanceof SearchError && e.kind === 'invalid' && q.categories.length)) throw e;
              out = await run([]);
            }
            if (out.failed.length) s.changed();
            return { results: out.results, ...(out.charged !== undefined ? { credits: out.charged } : {}) };
          } catch (e) {
            const pause = e instanceof NoProvider && wait < 4 ? rateLimitPause(e, s) : 0;
            if (!pause) throw e;
            await sleep(pause, q.signal);
          }
        }
      } catch (e) {
        if (e instanceof SearchError && e.kind === 'credits') throw new OutOfCredits(e.message);
        if (e instanceof NoProvider) {
          const credits = e.failed.find((f) => f.kind === 'credits' || (f.kind === 'resting' && s.searcher.resting.get(f.id)?.kind === 'credits'));
          if (credits) throw new OutOfCredits(credits.message);
        }
        throw e;
      }
    },
  };
}
