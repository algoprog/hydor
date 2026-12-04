// Check this page's claims, as a reading job of kind `claims`: one helper call picks the claims of an article worth
// checking (each with the article's own words, found again in its passage), the search provider is asked about each
// without the page's own site, and one helper call per claim weighs the results. The label of a claim is set by code
// (claims-rules.ts) from quotes found in the results, never by the model, and a quote that is not in its source counts for
// nothing. A result that repeats the article is dropped, and two that repeat each other are one voice. When the provider's
// allowance runs out the job stops and the column names the claims left unchecked. The answer says what the sources
// show, never "true" or "false", and has no rating, no leaning and no "left out" field. The page's text and the results sit
// between delimiters as content, the model has no tools, and a link comes only from a search result.
import crypto from 'node:crypto';
import {
  categoriesFor,
  CLAIM_KINDS,
  CLAIMS_CHARS,
  CLAIMS_MAX,
  EVIDENCE_MAX,
  SEARCHES_AT_ONCE,
  type CheckedClaim,
  type ClaimCheck,
  type ClaimEvidence,
  type ClaimKind,
  type ClaimLabel,
  type ClaimSends,
} from '../../../shared/claims.ts';
import { highlightKey } from '../../../shared/highlights.ts';
import { HttpError } from '../../auth.ts';
import type { DB } from '../../db.ts';
import type { ReaderRaw } from '../../pages/reader.ts';
import type { SearchResult } from '../../search/types.ts';
import { applyScript, clearScript } from '../highlights-page.ts';
import { readerScript } from '../reader-script.ts';
import { withoutOwn } from '../product/queries.ts';
import { siteOf as registrable } from '../product/match.ts';
import { groupsOf, labelOf, onSite, sharesRun, siteName, verified, type Weighed } from './claims-rules.ts';
import { clearedSince, keptClaims, latestClaims, saveClaims } from './claims-store.ts';
import { type JobContext, type ReadingJobs, type ReadingTab, type Schema } from './job.ts';
import { anchorOf, fit, passagesOfHtml, quoteIn, type Passage } from './passages.ts';
import { delimit, passageBlock } from './prompt.ts';

/** The provider's allowance is used up: the job stops, and the claims not yet checked are named. */
export class OutOfCredits extends Error {
  constructor(message = 'The search allowance is used up') {
    super(message);
  }
}

export interface ClaimSearch {
  text: string;
  categories: string[];
  /** The page's own site: never in a result. */
  excludeSite: string;
  from?: string;
  to?: string;
  k: number;
  /** The sentences of each page that answer the query, where the provider can give them. */
  filtered: boolean;
  signal: AbortSignal;
}

/** What a check works with: the app's search service (with the provider set in Settings → Search) and the helper model's name. */
export interface ClaimsEnv {
  /** One search; throws OutOfCredits when the allowance is gone. `credits`: what the provider charged, when it says. */
  search(q: ClaimSearch): Promise<{ results: SearchResult[]; credits?: number }>;
  /** The category ids the provider knows (a check asks only for those). */
  categories(): Promise<string[]>;
  /** The provider that would answer now, as the card names it. */
  provider(): string;
}

/** What this needs of a tab (server/browser/tab.ts Tab). */
export interface ClaimsTab extends ReadingTab {
  readerOn: boolean;
}

/** The article as a check reads it. */
export interface Article {
  title: string;
  site: string;
  published?: string;
  lang: string;
  /** All of its passages, and the first ones a call can hold. */
  passages: Passage[];
  sent: Passage[];
  hash: string;
}

const MIN_ARTICLE = 200;

/** What the tab's article is, for a check (409 when there is none). */
export async function readArticle(tab: ReadingTab, url = tab.url): Promise<Article> {
  const art = await tab.evaluate<ReaderRaw | null>(readerScript());
  const length = art?.length ?? (art?.content ?? '').replace(/<[^>]*>/g, '').length;
  if (!art?.content || length < MIN_ARTICLE) throw new HttpError(409, 'This page has no article to check');
  const lang = (art.lang ?? '').trim();
  const passages = passagesOfHtml(art.content, { lang });
  if (!passages.length) throw new HttpError(409, 'This page has no article to check');
  const sent = fit(passages, CLAIMS_CHARS).passages;
  const hash = crypto.createHash('sha1').update(sent.map((p) => p.text).join('\n')).digest('hex');
  let host = '';
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch {}
  return { title: (art.title ?? '').trim().slice(0, 300), site: host, ...(art.publishedTime ? { published: art.publishedTime.slice(0, 10) } : {}), lang, passages, sent, hash };
}

// ---- 1. picking ---------------------------------------------------------------------------------------------------------

export function pickSystem(): string {
  return [
    'You pick the claims of a news or reference article that are worth fact-checking against other websites.',
    `A claim states a checkable fact: a figure, a date, an event, a scientific or medical statement, or a quote attributed to a named person. Pick at most ${CLAIMS_MAX}, the ones that matter most to the article.`,
    'Leave out opinions, forecasts and predictions, what the author says they saw or felt, and anything the article already backs with a source it names (a study, a report, a link).',
    'Write each claim to stand alone, in a sentence or two in the language of the article: say who, what and when, with no pronouns and no "the article says", so that someone who has not read the article understands it.',
    'For each claim give "passage" (the number of the passage that states it, like p3), "quote" (the article\'s own words for it, copied exactly from that passage, a sentence or part of one, at most 200 characters), "kind" (one of figure, date, event, science, medical, quote) and "queries" (one or two web search queries of a few keywords each that would find independent pages confirming or contradicting it; no site names and no addresses).',
    '"story" is the whole article in at most 12 words, as a news search would find other reports of the same story.',
    'Answer with JSON alone: {"story": "…", "claims": [{"claim": "…", "passage": "p3", "quote": "…", "kind": "figure", "queries": ["…"]}]}.',
  ].join(' ');
}

export interface Picked {
  claim: string;
  passage: string;
  quote: string;
  kind?: string;
  queries?: string[];
}

export const PICK_SCHEMA: Schema = {
  type: 'object',
  properties: {
    story: { type: 'string', max: 200 },
    claims: {
      type: 'array',
      drop: true,
      max: 40,
      items: {
        type: 'object',
        properties: {
          claim: { type: 'string', max: 400 },
          passage: { type: 'string', max: 12 },
          quote: { type: 'string', max: 400 },
          kind: { type: 'string', max: 20 },
          queries: { type: 'array', drop: true, max: 4, items: { type: 'string', max: 200 } },
        },
        required: ['claim', 'passage', 'quote'],
      },
    },
  },
  required: ['claims'],
};

const noUrls = (s: string) => s.replace(/https?:\/\/\S+|www\.\S+/gi, ' ').replace(/\s+/g, ' ').trim();

/** The claims the model picked that may be checked: each quote is in its passage (else the claim is dropped), at most CLAIMS_MAX. */
export function pickedClaims(list: Picked[], passages: Passage[], page: string): CheckedClaim[] {
  const out: CheckedClaim[] = [];
  const seen = new Set<string>();
  for (const p of list) {
    if (out.length >= CLAIMS_MAX) break;
    const claim = noUrls(p.claim);
    const passage = passages.find((x) => x.id === String(p.passage).trim().toLowerCase());
    if (!claim || !passage) continue;
    // A quote that is not in its passage drops the claim.
    const anchor = anchorOf(passage, p.quote);
    const found = quoteIn(passage, p.quote);
    if (!anchor || !found) continue;
    const key = claim.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = (CLAIM_KINDS as readonly string[]).includes(p.kind ?? '') ? (p.kind as ClaimKind) : 'event';
    const queries = [...new Set((p.queries ?? []).map((q) => withoutOwn(noUrls(q), page)).filter((q) => q.length >= 3))].slice(0, 2);
    out.push({
      id: `c${out.length + 1}`,
      claim,
      quote: found.text,
      passage: passage.id,
      kind,
      state: 'waiting',
      evidence: [],
      quoteless: 0,
      left: { own: 0, copies: 0 },
      mark: anchor,
      // Kept for the search; not shown as it is.
      ...(queries.length ? { queries } : {}),
    } as CheckedClaim & { queries?: string[] });
  }
  return out;
}

// ---- 2. searching -------------------------------------------------------------------------------------------------------

/** The sentences a result gives for weighing: the ones that answered the query, else its snippet. */
const evidenceText = (r: SearchResult) => (r.filtered || r.snippet || '').replace(/\s+/g, ' ').trim().slice(0, 900);

/**
 * The usable results of a claim's searches: not the page's own site, not copies of the article, each address once, at most
 * two of one site, at most EVIDENCE_MAX in all. `left` says how many were left out for being the page's own or a copy.
 */
export function usableResults(results: SearchResult[], o: { site: string; pageUrl: string; article: string }): { evidence: ClaimEvidence[]; left: { own: number; copies: number } } {
  const left = { own: 0, copies: 0 };
  const seen = new Set<string>();
  const perSite = new Map<string, number>();
  const evidence: ClaimEvidence[] = [];
  for (const r of results) {
    if (!/^https?:\/\//i.test(r.url) || seen.has(r.url)) continue;
    seen.add(r.url);
    if (onSite(r.url, o.site) || highlightKey(r.url) === highlightKey(o.pageUrl)) {
      left.own++;
      continue;
    }
    const text = evidenceText(r);
    if (!text) continue;
    if (sharesRun(o.article, text)) {
      left.copies++;
      continue;
    }
    const site = siteName(r.url);
    const key = registrable(site);
    if ((perSite.get(key) ?? 0) >= 2) continue;
    if (evidence.length >= EVIDENCE_MAX) continue;
    perSite.set(key, (perSite.get(key) ?? 0) + 1);
    evidence.push({ n: evidence.length + 1, site, title: r.title.replace(/\s+/g, ' ').trim().slice(0, 200), url: r.url, ...(r.date ? { date: r.date.slice(0, 10) } : {}), text });
  }
  return { evidence, left };
}

// ---- 3. weighing --------------------------------------------------------------------------------------------------------

export function weighSystem(): string {
  return [
    'You compare one claim with the texts of search results from other websites.',
    'For each result [n] say whether its text states the same fact as the claim ("for"), states something that contradicts it ("against"), or says nothing about it, or something that cannot be compared ("unrelated"). Be strict: a result on the same topic that does not state the fact is "unrelated". A figure or a date must agree for "for": a different figure or date is "against".',
    'For "for" and "against" give "quote": words copied exactly from that result\'s text (at most 25 words) that carry the fact. A result without such words is "unrelated".',
    '"reason" is one sentence of at most 25 words on how the results compare with the claim. Do not say whether the claim is true.',
    'Answer with JSON alone: {"items": [{"n": 1, "stance": "for", "quote": "…"}], "reason": "…"}.',
  ].join(' ');
}

export const WEIGH_SCHEMA: Schema = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      drop: true,
      max: 20,
      items: { type: 'object', properties: { n: { type: 'integer' }, stance: { type: 'string', enum: ['for', 'against', 'unrelated'] }, quote: { type: 'string', max: 400 } }, required: ['n', 'stance'] },
    },
    reason: { type: 'string', max: 400 },
  },
  required: ['items'],
};

export function weighPrompt(claim: string, evidence: ClaimEvidence[]): string {
  const tag = crypto.randomBytes(4).toString('hex');
  const block = evidence.map((e) => `[${e.n}] ${e.site}${e.date ? `, ${e.date}` : ''}: ${e.text}`).join('\n\n');
  return `${delimit('claim', claim, tag)}\n\n${delimit('results', block, tag)}`;
}

/** The model's one line on how the results compare, for a dispute: no addresses, a sentence. */
const noteOf = (s: string | undefined) => (s ? noUrls(s).slice(0, 300) : undefined);

/** What a claim's searches brought. */
export interface ClaimSearched {
  results: SearchResult[];
  searches: number;
  credits?: number;
  /** At least one of its searches was answered. */
  reached: boolean;
  /** Why the last one that failed failed (not for credits). */
  failure: string;
  /** The provider's allowance ran out: its message. */
  outOfCredits?: string;
}

/**
 * The searches for one claim: its one or two queries, with the page's own site left out, News and Reference (and Academic for
 * science and medicine) where the provider has them, the sentences of each page that answer the query where it can give them.
 * Stops at once when the allowance runs out (`stopped`: another claim's search found it so).
 */
export async function searchClaim(
  env: ClaimsEnv,
  c: { claim: string; kind: ClaimKind; queries?: string[] },
  o: { site: string; cats: string[]; signal: AbortSignal; check?: () => void; stopped?: () => boolean },
): Promise<ClaimSearched> {
  const out: ClaimSearched = { results: [], searches: 0, reached: false, failure: '' };
  for (const q of c.queries?.length ? c.queries : [c.claim.slice(0, 200)]) {
    if (o.stopped?.() || out.outOfCredits) break;
    try {
      const wanted = categoriesFor(c.kind).filter((id) => o.cats.includes(id));
      const r = await env.search({ text: q, categories: wanted, excludeSite: o.site, k: EVIDENCE_MAX, filtered: true, signal: o.signal });
      out.searches++;
      if (r.credits !== undefined) out.credits = (out.credits ?? 0) + r.credits;
      out.reached = true;
      out.results.push(...r.results);
    } catch (e) {
      o.check?.();
      if (e instanceof OutOfCredits) out.outOfCredits = e.message;
      else out.failure = (e as Error).message || 'The search failed';
    }
  }
  return out;
}

/** What the weighing of a claim's evidence comes to: quotes checked against the results, and the label code sets from them. */
export function judge(evidence: ClaimEvidence[], weighed: Weighed[]) {
  const v = verified(evidence, weighed);
  return { ...v, ...labelOf(v.evidence, groupsOf(v.evidence.map((e) => e.text))) };
}

// ---- the check ----------------------------------------------------------------------------------------------------------

const KIND_OF: Record<ClaimLabel, 'claim-supported' | 'claim-disputed' | 'claim-unclear'> = { supported: 'claim-supported', disputed: 'claim-disputed', unclear: 'claim-unclear' };
export const MARK_KINDS = Object.values(KIND_OF);

type WithQueries = CheckedClaim & { queries?: string[] };

/** The claim as the panel gets it: without the queries kept for the search. */
function shown(c: CheckedClaim): CheckedClaim {
  const { queries: _q, ...rest } = c as WithQueries;
  return rest;
}

export interface ClaimChecksOptions {
  now?: () => number;
  /** Told when a check changes (a page's own key and the check as it stands). */
  changed?: (check: ClaimCheck) => void;
}

export class ClaimChecks {
  /** The checks of the pages open or lately open, by page key. */
  private memory = new Map<string, ClaimCheck>();
  private now: () => number;

  constructor(
    private db: DB,
    private jobs: ReadingJobs,
    private env: ClaimsEnv,
    private o: ClaimChecksOptions = {},
  ) {
    this.now = o.now ?? Date.now;
  }

  sends(site: string): ClaimSends {
    return { model: this.jobs.model(), search: this.env.provider(), site };
  }

  /** A page's check: the one in memory, else the last one kept. */
  get(url: string): ClaimCheck | null {
    const page = highlightKey(url);
    if (!page) return null;
    return this.copy(this.memory.get(page) ?? latestClaims(this.db, page, this.now()));
  }

  private copy(c: ClaimCheck | null): ClaimCheck | null {
    return c ? { ...c, claims: c.claims.map(shown) } : null;
  }

  private tell(check: ClaimCheck) {
    this.o.changed?.(this.copy(check)!);
  }

  private keep(check: ClaimCheck) {
    this.memory.set(check.page, check);
    while (this.memory.size > 20) this.memory.delete(this.memory.keys().next().value as string);
  }

  /**
   * Presses Check claims on a tab: a check kept for these very words is shown again (its underlines come back) and asks nothing,
   * unless `again`; else a job reads, picks, searches and weighs. Returns the check as it stands.
   */
  async start(tab: ClaimsTab, again = false): Promise<ClaimCheck> {
    const page = highlightKey(tab.url);
    if (tab.incognito) throw new HttpError(409, 'Nothing is read or sent from a private tab');
    if (!page || !/^https?:/i.test(tab.url)) throw new HttpError(409, 'Only a web page can be checked');
    const article = await readArticle(tab);
    const here = this.memory.get(page);
    // One that is running goes on; pressing again does not start another.
    if (here?.running && this.jobs.running(tab) === 'claims' && !again) return this.copy(here)!;
    if (!again) {
      const kept = here && !here.running && here.hash === article.hash ? here : keptClaims(this.db, page, article.hash, this.now());
      if (kept) {
        this.keep(kept);
        // Its underlines come back.
        await this.place(tab, kept).catch(() => {});
        return this.copy(kept)!;
      }
    }
    const check: ClaimCheck = {
      page,
      url: tab.url.split('#')[0],
      title: article.title,
      site: article.site,
      ...(article.published ? { published: article.published } : {}),
      at: this.now(),
      running: true,
      step: 'reading',
      story: article.title,
      claims: [],
      model: this.jobs.model(),
      search: this.env.provider(),
      used: { calls: 0, searches: 0 },
      hash: article.hash,
    };
    const started = this.now();
    this.keep(check);
    // The underlines of an earlier check go while a new one runs.
    await tab.evaluate(clearScript(MARK_KINDS)).catch(() => {});
    const { result } = this.jobs.start(tab, 'claims', (ctx) => this.run(tab, ctx, check, article));
    result.then(
      () => {
        if (this.memory.get(page) !== check) return;
        // Stopped, or its page went away: what is half done is not shown or kept.
        if (check.running) {
          this.memory.delete(page);
          return;
        }
        if (!clearedSince(started)) saveClaims(this.db, { ...check, claims: check.claims.map(shown) });
        this.tell(check);
      },
      (e) => {
        if (this.memory.get(page) !== check) return;
        check.running = false;
        check.step = undefined;
        check.stoppedWhy = check.stoppedWhy ?? (e as Error).message;
        this.tell(check);
      },
    );
    this.tell(check);
    return this.copy(check)!;
  }

  private step(ctx: JobContext, check: ClaimCheck, step: NonNullable<ClaimCheck['step']>, done: number, total: number) {
    ctx.progress(step, done, total);
    Object.assign(check, { step, done, total });
    this.tell(check);
  }

  private async run(tab: ClaimsTab, ctx: JobContext, check: ClaimCheck, article: Article): Promise<void> {
    // The article may have changed while the press was read: the job reads what it sends from `article`.
    this.step(ctx, check, 'picking', 0, 1);
    const asked = await ctx.json<{ story?: string; claims: Picked[] }>({ system: pickSystem(), prompt: `${delimit('title', article.title)}\n\n${passageBlock(article.sent)}`, maxTokens: 3500 }, PICK_SCHEMA, 'a list of claims');
    check.used.calls++;
    check.story = noUrls(asked.story ?? '').slice(0, 160) || article.title;
    const claims = pickedClaims(asked.claims, article.passages, tab.url) as WithQueries[];
    check.claims = claims;
    this.tell(check);
    if (claims.length) await this.searching(ctx, check, claims, article);
    if (claims.some((c) => c.state === 'weighing' || c.state === 'searching')) await this.weighing(ctx, check, claims);
    check.running = false;
    check.step = undefined;
    check.done = undefined;
    check.total = undefined;
    check.at = this.now();
    ctx.check();
    await this.place(tab, check);
  }

  private async searching(ctx: JobContext, check: ClaimCheck, claims: WithQueries[], article: Article) {
    const all = article.passages.map((p) => p.text).join('\n\n');
    const cats = await this.env.categories().catch(() => [] as string[]);
    let done = 0;
    let out = false;
    const results = new Map<string, SearchResult[]>();
    this.step(ctx, check, 'searching', 0, claims.length);
    const pool = async (c: WithQueries) => {
      ctx.check();
      if (out) {
        c.state = 'unchecked';
        c.unchecked = 'credits';
        return;
      }
      c.state = 'searching';
      this.tell(check);
      const r = await searchClaim(this.env, c, { site: check.site, cats, signal: ctx.signal, check: () => ctx.check(), stopped: () => out });
      check.used.searches += r.searches;
      if (r.credits !== undefined) check.credits = (check.credits ?? 0) + r.credits;
      if (r.outOfCredits) {
        out = true;
        check.stopped = 'credits';
        check.stoppedWhy = r.outOfCredits;
      }
      const { results: found, reached, failure } = r;
      results.set(c.id, found);
      if (!reached) {
        c.state = 'unchecked';
        c.unchecked = out ? 'credits' : failure || 'The search failed';
        if (!out && failure) check.stopped = check.stopped ?? 'search';
      } else c.state = 'weighing';
      this.step(ctx, check, 'searching', ++done, claims.length);
    };
    await pool_(claims, SEARCHES_AT_ONCE, pool, ctx);
    for (const c of claims) {
      if (c.state !== 'weighing') continue;
      const u = usableResults(results.get(c.id) ?? [], { site: check.site, pageUrl: check.url, article: all });
      c.evidence = u.evidence;
      c.left = u.left;
    }
  }

  private async weighing(ctx: JobContext, check: ClaimCheck, claims: WithQueries[]) {
    const todo = claims.filter((c) => c.state === 'weighing');
    let done = 0;
    let first: unknown;
    this.step(ctx, check, 'weighing', 0, todo.length);
    await ctx.each(todo, async (c) => {
      // Fewer than two usable results say nothing, whoever weighs them: no call is made.
      let weighed: Weighed[] = [];
      let note: string | undefined;
      if (c.evidence.length >= 2) {
        try {
          const a = await ctx.json<{ items: Weighed[]; reason?: string }>({ system: weighSystem(), prompt: weighPrompt(c.claim, c.evidence), maxTokens: 1500 }, WEIGH_SCHEMA, 'a weighing of the results');
          check.used.calls++;
          weighed = a.items;
          note = noteOf(a.reason);
        } catch (e) {
          ctx.check();
          first ??= e;
          c.state = 'unchecked';
          c.unchecked = (e as Error).message || 'The model could not weigh it';
          this.step(ctx, check, 'weighing', ++done, todo.length);
          return;
        }
      }
      const { evidence, quoteless, label, why } = judge(c.evidence, weighed);
      c.evidence = evidence;
      c.quoteless = quoteless;
      c.label = label;
      c.why = why;
      // The model's own line only where sources disagree, and shown as its line.
      if (label === 'disputed' && note) c.note = note;
      c.state = 'done';
      this.step(ctx, check, 'weighing', ++done, todo.length);
    });
    // Every weighing failed: the model is not answering, and that is the job's failure.
    if (todo.length && todo.every((c) => c.state === 'unchecked') && first) throw first;
  }

  // ---- underlines ----------------------------------------------------------------------------------------------------------

  /** Underlines the claims in the page (and in reader view, when it shows), solid for supported, wavy for disputed, dotted for not enough. */
  async place(tab: Pick<ClaimsTab, 'evaluate' | 'readerOn'>, check: ClaimCheck): Promise<void> {
    const items = check.claims.filter((c) => c.label && c.mark).map((c) => ({ id: c.id, kind: KIND_OF[c.label!], text: c.mark!.text, prefix: c.mark!.prefix, suffix: c.mark!.suffix }));
    await tab.evaluate(clearScript(MARK_KINDS));
    if (!items.length) return;
    await tab.evaluate(applyScript(items));
    if (tab.readerOn) await tab.evaluate(applyScript(items, undefined, 'reader'));
  }

  /** Reader view opened or closed on a tab: its article gets the underlines of the page's check, if it has one. */
  async readerChanged(tab: ClaimsTab): Promise<void> {
    if (tab.incognito || tab.closed) return;
    const page = highlightKey(tab.url);
    const check = page ? this.memory.get(page) : undefined;
    if (!check || check.running || !check.claims.some((c) => c.label)) return;
    await this.place(tab, check).catch(() => {});
  }

  /** Takes the underlines away and stops a check that is running; what was found stays kept. */
  async clear(tab: ClaimsTab): Promise<void> {
    this.jobs.stop(tab, 'claims');
    this.jobs.stop(tab, 'coverage');
    const page = highlightKey(tab.url);
    const c = page ? this.memory.get(page) : undefined;
    if (c?.running) this.memory.delete(c.page);
    if (!tab.closed) await tab.evaluate(clearScript(MARK_KINDS)).catch(() => {});
  }

  /** A page's check as it is held (the latest kept one is brought into memory): the coverage adds to it. */
  live(page: string): ClaimCheck | undefined {
    let c = this.memory.get(page);
    if (!c) {
      c = latestClaims(this.db, page, this.now()) ?? undefined;
      if (c) this.keep(c);
    }
    return c;
  }

  /** Saves what a check holds now (coverage was added), and tells. */
  update(check: ClaimCheck) {
    if (!check.running) saveClaims(this.db, { ...check, claims: check.claims.map(shown) });
    this.tell(check);
  }

  /** Forgets what is in memory (history cleared). */
  forget() {
    this.memory.clear();
  }
}

/** Runs `fn` over the items, `n` at a time, in order of start. */
async function pool_<T>(items: T[], n: number, fn: (x: T) => Promise<void>, ctx: JobContext): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      ctx.check();
      await fn(items[next++]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}

