// One shopping check, four parts side by side: the same item at other shops (the shared product reader), what owners and
// reviewers say and the known faults (searches, pages read, and one question to the helper model, every point quoting its
// source), the US recall list, and the review signals counted here. It may use at most 5 searches, 8 shop pages, 6 pages
// of owners and reviewers, 2 helper calls and 1 recall request. The page's own shop is never searched for or read.
import { mainOffer, type Product } from '../../../shared/product.ts';
import { CHECK_LIMITS, type CheckedProduct, type CheckPart, type CheckSignals, type CheckSource, type PartId, type ShopCheck, type ShopFound } from '../../../shared/shop-check.ts';
import type { SearchResult } from '../../search/types.ts';
import { htmlMarkdown } from '../../web/fetch.ts';
import { gatherData, productOfHtml } from '../../web/product-data.ts';
import { cleanUrl, isAffiliateHop } from './clean-url.ts';
import { idKey, matchOf, nearName, sameShop, siteOf, speaksOf, type Match } from './match.ts';
import { batches, keepPoints, pointsAnswer, pointsPrompt, type PointSource, type RawPoint } from './points.ts';
import { queriesFor, shortName } from './queries.ts';
import { matchingRecalls, recallsUrl } from './recalls.ts';
import { reviewScores, starsOf } from './signals.ts';

export interface Loaded {
  /** Where it landed. */
  url: string;
  html: string;
}

export interface CheckEnv {
  /** One search through the app's search service. `credits`: what the provider charged, when it says. */
  search(text: string, o: { categories: string[]; k: number; signal: AbortSignal }): Promise<{ results: SearchResult[]; credits?: number }>;
  /** The categories the search provider's live list has. */
  categories(): Promise<string[]>;
  /** A page fetched by this server, public addresses only. */
  load(url: string, signal: AbortSignal): Promise<Loaded>;
  /** The parts of a page's text that answer a question. */
  passages(question: string, text: string, signal: AbortSignal): Promise<string>;
  /** The recall list's answer. */
  recalls(url: string, signal: AbortSignal): Promise<unknown>;
  /** One question to the helper model. */
  ask(q: { system: string; prompt: string; maxTokens: number; signal: AbortSignal }): Promise<string>;
}

export interface CheckInput {
  product: CheckedProduct;
  /** The signals counted from the product's own page. */
  local: Pick<CheckSignals, 'spread' | 'burst' | 'incentive'>;
  country?: { code: string; name: string };
  /** The language points are written in, by its English name. */
  language: string;
}

const AT_ONCE = 4;
const OWNER_POINTS = 7;
const FAULT_POINTS = 6;
const PASSAGE_MAX = 7000;
const EXCERPTS = 8;

/** Sites that are no shops. */
const NO_SHOP = /(^|\.)(reddit\.com|youtube\.com|youtu\.be|wikipedia\.org|facebook\.com|x\.com|twitter\.com|tiktok\.com|instagram\.com|pinterest\.[a-z.]+|quora\.com|stackexchange\.com|medium\.com|linkedin\.com)$/;
/** Sites whose pages say nothing in their words to a server, and whose posts are not quoted from the search either. */
const NO_WORDS = /(^|\.)(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|pinterest\.[a-z.]+|x\.com|twitter\.com)$/;

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

const webPage = (url: string) => /^https?:\/\//i.test(url) && !/\.pdf($|[?#])/i.test(url);

/** A page's words from its Markdown: links as their words, no marks of emphasis or headings. */
export const plainWords = (markdown: string): string =>
  markdown
    .replace(/!\[[^\]]*\]\((?:[^()]|\([^()]*\))*\)/g, ' ')
    .replace(/\[((?:[^[\]]|\[[^\]]*\])*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1')
    .replace(/^\s{0,3}(?:#{1,6}|>)\s+/gm, '')
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/(?<![\p{L}\p{N}*])\*(?=\S)([^*\n]*\S)\*(?![\p{L}\p{N}*])/gu, '$1')
    .replace(/`/g, '');

async function pool<T, R>(items: T[], at: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(at, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

const why = (e: unknown) => ((e as Error)?.message ?? String(e)).slice(0, 300);

export async function runCheck(input: CheckInput, env: CheckEnv, o: { now: number; signal: AbortSignal; onChange?: (c: ShopCheck) => void }): Promise<ShopCheck> {
  const p = input.product;
  const own = siteOf(p.url);
  /** The page's own shop, which is neither another shop nor an independent voice. */
  const theirs = (address: string) => sameShop(address, p.url);
  const { signal } = o;
  const check: ShopCheck = {
    key: p.key,
    at: o.now,
    running: true,
    product: p,
    parts: { shops: { state: 'working', step: 'search' }, owners: { state: 'working', step: 'search' }, faults: { state: 'working', step: 'search' }, signals: { state: 'working', step: 'count' } },
    shops: [],
    owners: [],
    faults: [],
    recalls: [],
    sources: [],
    signals: { ...input.local },
    dropped: { quote: 0, rules: 0 },
    used: { searches: 0, fetches: 0, models: 0, recalls: 0 },
  };
  const tell = () => {
    if (!signal.aborted) o.onChange?.(structuredClone(check));
  };
  const part = (id: PartId, v: CheckPart) => {
    check.parts[id] = v;
    tell();
  };
  tell();

  const queries = queriesFor(p, input.country?.name);
  const categories = env.categories().catch(() => [] as string[]);
  const keptTo = async (id: string) => ((await categories).includes(id) ? [id] : []);

  async function search(text: string, category: string, k: number): Promise<SearchResult[]> {
    if (check.used.searches >= CHECK_LIMITS.searches) return [];
    check.used.searches++;
    const cats = await keptTo(category);
    signal.throwIfAborted();
    const r = await env.search(text, { categories: cats, k, signal });
    if (r.credits !== undefined) check.used.credits = (check.used.credits ?? 0) + r.credits;
    // The page's own shop is not another shop, nor an independent voice.
    return r.results.filter((x) => webPage(x.url) && !theirs(x.url));
  }

  /** Pages fetched once each, however many parts want them; each fetch counts against one of the two allowances. */
  const pages = new Map<string, Promise<Loaded | null>>();
  const spent = { shop: 0, read: 0 };
  function load(url: string, kind: 'shop' | 'read'): Promise<Loaded | null> {
    let got = pages.get(url);
    if (got) return got;
    if (spent[kind] >= (kind === 'shop' ? CHECK_LIMITS.shopPages : CHECK_LIMITS.readPages)) return Promise.resolve(null);
    spent[kind]++;
    check.used.fetches++;
    got = env.load(url, AbortSignal.any([signal, AbortSignal.timeout(15_000)])).catch(() => null);
    pages.set(url, got);
    return got;
  }

  const ratings: { shops: { host: string; value: number; count?: number }[]; reviewers: { host: string; value: number }[] } = { shops: [], reviewers: [] };
  /** A page that rates the item and sells nothing in its data counts as a reviewer. */
  function reviewer(host: string, product: Product | null, html: string) {
    const score = product?.rating?.value ?? reviewScores(gatherData(html).jsonld)[0];
    if (score !== undefined && !theirs(host) && !ratings.reviewers.some((r) => siteOf(r.host) === siteOf(host))) ratings.reviewers.push({ host, value: score });
  }

  const titleMatch = (r: SearchResult) => matchOf(p, { name: '', title: r.title });
  /** A site named like the maker or the page's own shop but one letter off. */
  const oneOff = (url: string) => nearName(url, [p.brand, own.split('.')[0]]);

  // ---- the same item elsewhere --------------------------------------------------------------------------------

  let chosenSites!: (sites: Set<string>) => void;
  const shopSites = new Promise<Set<string>>((r) => (chosenSites = r));

  async function shops() {
    const plausible = (r: SearchResult) => (!!p.gtin && `${r.title} ${r.snippet}`.includes(p.gtin)) || !!titleMatch(r);
    const usable = (list: SearchResult[]) => list.filter((r) => !NO_SHOP.test(hostOf(r.url)) && !oneOff(r.url));
    let found = usable(await search(queries.shops[0], 'commerce', 10));
    if (new Set(found.filter(plausible).map((r) => siteOf(r.url))).size < 3 && queries.shops[1] !== queries.shops[0]) {
      found = [...found, ...usable(await search(queries.shops[1], 'commerce', 10).catch(() => []))];
    }
    const cc = input.country?.code.toLowerCase().replace(/^gb$/, 'uk');
    const local = (r: SearchResult) => !!cc && hostOf(r.url).endsWith(`.${cc}`);
    const rank = (r: SearchResult) => (plausible(r) ? 0 : 2) + (local(r) ? 0 : 1);
    const seen = new Set<string>();
    const chosen = [...found]
      .sort((a, b) => rank(a) - rank(b))
      .filter((r) => !seen.has(siteOf(r.url)) && !!seen.add(siteOf(r.url)))
      .slice(0, CHECK_LIMITS.shopPages);
    chosenSites(new Set(chosen.map((r) => siteOf(r.url))));
    let done = 0;
    part('shops', { state: 'working', step: 'read', done, total: chosen.length });
    const bySite = new Map<string, ShopFound & { local: boolean }>();
    const keep = (s: ShopFound) => {
      const site = siteOf(s.url);
      const had = bySite.get(site);
      const better = (x: ShopFound) => (x.match === 'same' ? 0 : 2) + (x.read ? 0 : 1);
      if (!had || better(s) < better(had)) bySite.set(site, { ...s, local: !!cc && s.host.endsWith(`.${cc}`) });
      check.shops = [...bySite.values()]
        .sort((a, b) => Number(!a.read) - Number(!b.read) || (a.match === 'same' ? 0 : 1) - (b.match === 'same' ? 0 : 1) || Number(!a.local) - Number(!b.local) || Number(a.currency !== p.currency) - Number(b.currency !== p.currency) || (a.price ?? Infinity) - (b.price ?? Infinity))
        .map(({ local: _, ...s2 }) => s2);
    };
    await pool(chosen, AT_ONCE, async (r) => {
      const address = cleanUrl(r.url);
      const page = address ? await load(address, 'shop') : null;
      part('shops', { state: 'working', step: 'read', done: ++done, total: chosen.length });
      if (!address || (page && (theirs(page.url) || oneOff(page.url)))) return;
      /** The link shown: the search's own address, unless the page moved to another shop or the address was a redirect. */
      const link = (landed: boolean) => {
        const to = page ? cleanUrl(page.url) : null;
        const shown = to && (isAffiliateHop(address) || (landed && siteOf(to) !== siteOf(address))) ? to : address;
        return isAffiliateHop(shown) || theirs(shown) ? null : shown;
      };
      const unread = (match: Match | null) => {
        const url = link(false);
        if (url && match) keep({ url, host: hostOf(url), title: r.title.slice(0, 200), match: 'probably', read: false });
      };
      if (!page) return unread(titleMatch(r));
      const product = productOfHtml(page.html, page.url);
      if (!product) return unread(titleMatch(r) ?? (p.gtin && page.html.includes(p.gtin) ? 'probably' : null));
      const match = matchOf(p, { name: product.name, brand: product.brand, gtin: product.gtin, mpn: product.mpn, title: r.title });
      // A look-alike: another item, however alike its title.
      if (!match) return;
      const offer = mainOffer(product, page.url);
      const url = link(true);
      if (!url) return;
      if (!offer) return reviewer(hostOf(url), product, page.html);
      if (product.rating && !ratings.shops.some((s) => siteOf(s.host) === siteOf(url))) ratings.shops.push({ host: hostOf(url), value: product.rating.value, count: product.rating.count });
      keep({
        url,
        host: hostOf(url),
        title: product.name.slice(0, 200),
        match,
        read: offer.price !== undefined,
        ...(offer.price !== undefined ? { price: offer.price } : {}),
        ...(offer.from ? { from: true } : {}),
        ...(offer.currency ? { currency: offer.currency } : {}),
        ...(offer.availability ? { availability: offer.availability } : {}),
        ...(offer.condition && offer.condition !== 'New' ? { condition: offer.condition } : {}),
      });
    });
    part('shops', { state: 'done' });
  }

  // ---- owners, reviewers, faults and recalls ------------------------------------------------------------------

  const question = `What do owners and reviewers say about the ${shortName(p)}: problems, faults, defects, recall, reliability, quality, battery, noise, strengths and weaknesses?`;

  /** Whether a search result speaks of this product: only such a one is read or quoted. */
  const about = (r: SearchResult) => speaksOf(p, `${r.title} ${r.snippet} ${r.url}`);

  async function ownerPages(): Promise<{ sources: (PointSource & { url: string })[]; error?: string }> {
    const searches = await Promise.allSettled([search(queries.discussions, 'discussion', 8), search(queries.reviews, 'review', 8)]);
    const lists = searches.map((s) => (s.status === 'fulfilled' ? s.value : []));
    if (searches.every((s) => s.status === 'rejected')) return { sources: [], error: why((searches[0] as PromiseRejectedResult).reason) };
    const taken = await shopSites;
    const sites = new Map<string, number>();
    const chosen: SearchResult[] = [];
    // Discussions and reviews by turns.
    for (let i = 0; i < 8 && chosen.length < CHECK_LIMITS.readPages; i++)
      for (const r of [lists[0][i], lists[1][i]]) {
        if (!r || chosen.length >= CHECK_LIMITS.readPages || NO_WORDS.test(hostOf(r.url)) || chosen.some((c) => c.url === r.url) || !about(r) || oneOff(r.url)) continue;
        const site = siteOf(r.url);
        if (taken.has(site) || (sites.get(site) ?? 0) >= 2) continue;
        sites.set(site, (sites.get(site) ?? 0) + 1);
        chosen.push(r);
      }
    let done = 0;
    part('owners', { state: 'working', step: 'read', done, total: chosen.length });
    const read = await pool(chosen, AT_ONCE, async (r) => {
      const url = cleanUrl(r.url);
      const page = url ? await load(url, 'read') : null;
      part('owners', { state: 'working', step: 'read', done: ++done, total: chosen.length });
      if (!url || !page || theirs(page.url)) return null;
      const product = productOfHtml(page.html, page.url);
      const same = matchOf(p, { name: product?.name ?? '', brand: product?.brand, gtin: product?.gtin, mpn: product?.mpn, title: r.title });
      if (same && !product?.offers.length) reviewer(hostOf(url), product, page.html);
      const text = plainWords(htmlMarkdown(page.html, page.url).markdown).slice(0, 200_000);
      if (text.length < 200) return null;
      const passage = (await env.passages(question, text, signal).catch(() => '')).trim() || text.slice(0, 4000);
      return { kind: 'owners' as const, url, host: hostOf(url), title: r.title.slice(0, 200), passage: passage.slice(0, PASSAGE_MAX), text };
    });
    return { sources: read.filter((s) => s !== null).map((s, i) => ({ ...s, n: i + 1 })) };
  }

  async function recallList() {
    if (!p.brand) {
      check.recallList = 'no-brand';
      return;
    }
    check.used.recalls++;
    try {
      check.recalls = matchingRecalls(await env.recalls(recallsUrl(p.brand), AbortSignal.any([signal, AbortSignal.timeout(20_000)])), p);
      check.recallList = 'asked';
    } catch {
      check.recallList = 'failed';
    }
    tell();
  }

  async function voices(pagesRead: ReturnType<typeof ownerPages>) {
    const recalls = recallList();
    const [owners, faults] = await Promise.all([
      pagesRead,
      search(queries.faults, '', 8).then(
        (results) => ({ results, error: undefined as string | undefined }),
        (e) => ({ results: [] as SearchResult[], error: why(e) }),
      ),
    ]);
    signal.throwIfAborted();
    const excerpts = faults.results
      .filter((r) => r.snippet.length >= 40 && about(r) && !NO_WORDS.test(hostOf(r.url)))
      .map((r) => ({ r, url: cleanUrl(r.url) }))
      .filter((x): x is { r: SearchResult; url: string } => !!x.url && !isAffiliateHop(x.url) && !owners.sources.some((s) => s.url === x.url))
      .slice(0, EXCERPTS)
      .map(({ r, url }, i) => {
        const text = `${r.title}\n${r.filtered || r.snippet}`.slice(0, 1500);
        return { kind: 'faults' as const, n: owners.sources.length + i + 1, url, host: hostOf(url), title: r.title.slice(0, 200), passage: text, text };
      });
    const sources = [...owners.sources, ...excerpts];
    const groups = batches(sources);
    const found: { owners: RawPoint[]; faults: RawPoint[] } = { owners: [], faults: [] };
    let failed: string | undefined;
    if (groups.length) {
      part('owners', { state: 'working', step: 'write' });
      part('faults', { state: 'working', step: 'write' });
      const one = async (group: PointSource[]) => {
        check.used.models++;
        const q = pointsPrompt(shortName(p), input.language, group);
        const answer = pointsAnswer(await env.ask({ ...q, maxTokens: 2500, signal }));
        if (!answer) throw new Error('The helper model did not answer with points');
        found.owners.push(...answer.owners);
        found.faults.push(...answer.faults);
      };
      const asked = await Promise.allSettled(groups.map(one));
      const rejected = asked.filter((a): a is PromiseRejectedResult => a.status === 'rejected');
      // With one call made and unanswered, there is room to ask once more.
      if (rejected.length && groups.length === 1 && !signal.aborted) {
        await one(groups[0]).catch((e) => (failed = why(e)));
      } else if (rejected.length) failed = why(rejected[0].reason);
    }
    signal.throwIfAborted();
    const seen = new Set<string>();
    const a = keepPoints(found.owners, sources, OWNER_POINTS, seen);
    const b = keepPoints(found.faults, sources, FAULT_POINTS, seen);
    check.owners = a.points;
    check.faults = b.points;
    check.dropped = { quote: a.dropped.quote + b.dropped.quote, rules: a.dropped.rules + b.dropped.rules };
    const used = new Set([...a.points, ...b.points].map((x) => x.source));
    check.sources = sources.filter((s) => used.has(s.n)).map((s): CheckSource => ({ n: s.n, url: s.url, host: s.host, title: s.title, ...(s.kind === 'faults' ? { excerpt: true } : {}) }));
    const noModel = failed && !found.owners.length && !found.faults.length ? failed : undefined;
    part('owners', owners.error ? { state: 'failed', error: owners.error } : noModel ? { state: 'failed', error: noModel } : { state: 'done', total: owners.sources.length });
    await recalls;
    part('faults', noModel ? { state: 'failed', error: noModel } : faults.error ? { state: 'failed', error: faults.error } : { state: 'done' });
  }

  const shopsDone = shops().catch((e) => {
    chosenSites(new Set());
    if (!signal.aborted) part('shops', { state: 'failed', error: why(e) });
  });
  const pagesRead = ownerPages().catch((e) => ({ sources: [], error: why(e) }));
  const voicesDone = voices(pagesRead).catch((e) => {
    if (signal.aborted) return;
    check.parts.owners = { state: 'failed', error: why(e) };
    part('faults', { state: 'failed', error: why(e) });
  });
  const starsDone = Promise.all([shopsDone, pagesRead]).then(() => {
    check.signals.stars = starsOf(p.rating, ratings.shops, ratings.reviewers);
    part('signals', { state: 'done' });
  });
  await Promise.all([shopsDone, voicesDone, starsDone]);
  signal.throwIfAborted();
  check.running = false;
  tell();
  return check;
}
