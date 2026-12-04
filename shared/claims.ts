// Check this page's claims (server/browser/reading/claims.ts): what the column beside the page shows of a check, as the
// server and the page share it. A check picks the claims of an article worth checking, searches other sites for evidence
// and says what the sources show. The label of a claim is never the model's: code sets it from quotes found in the evidence.
// Nothing here is a rating, a leaning or a ruling, and the answer has no field for one.

/** The most claims one check takes, the most evidence it weighs for each, the most of the article one call reads (characters). */
export const CLAIMS_MAX = 8;
export const EVIDENCE_MAX = 6;
export const CLAIMS_CHARS = 12_000;
/** How many sites a claim needs for Supported. */
export const SUPPORT_SITES = 2;
/** A run of this many words in common makes a result a copy of the article, or of another result. */
export const COPY_WORDS = 25;
/** How many of the claims' searches run at once. */
export const SEARCHES_AT_ONCE = 3;

/** A check is kept on this computer for this long, for this many pages. */
export const CLAIMS_KEPT_MS = 30 * 86_400_000;
export const CLAIMS_KEPT_PAGES = 20;

/**
 * Whether the column offers How others cover it. It was tried on ten news pages first (scripts/claims-check/): the button
 * stays out while the lines it gave there were poor, and the code stays.
 */
export const COVERAGE_BUTTON = false;
/** The most outlets it lists, and the most words of a line and of the quote under it. */
export const COVERAGE_MAX = 6;
export const COVERAGE_LINE_WORDS = 25;
export const COVERAGE_QUOTE_WORDS = 15;
/** The days on either side of the article's date in which the same story is looked for. */
export const COVERAGE_DAYS = 7;

/** The kinds of claim worth checking: a figure, a date, an event, a scientific or medical statement, an attributed quote. */
export const CLAIM_KINDS = ['figure', 'date', 'event', 'science', 'medical', 'quote'] as const;
export type ClaimKind = (typeof CLAIM_KINDS)[number];

/**
 * What the sources show. The words follow FEVER's Supported, Refuted and Not Enough Info, with "Disputed" for "Refuted":
 * a web search shows that sources disagree, not that a claim is false.
 */
export type ClaimLabel = 'supported' | 'disputed' | 'unclear';
export const CLAIM_LABEL_WORDS: Record<ClaimLabel, string> = { supported: 'Supported', disputed: 'Disputed', unclear: 'Not enough evidence' };

/** What one result says of a claim, once its quote was found in it. */
export type Stance = 'for' | 'against';

export interface ClaimEvidence {
  /** The number the model weighed it under. */
  n: number;
  /** The site as a person knows it ("reuters.com"). */
  site: string;
  title: string;
  /** From the search, never from the page or the model. */
  url: string;
  /** YYYY-MM-DD, when the search said. */
  date?: string;
  /** The sentences of the page that answer the query (or its own snippet). */
  text: string;
  /** What it says of the claim, only when `quote` was found in `text`. */
  stance?: Stance;
  quote?: string;
}

export interface ClaimMark {
  text: string;
  prefix: string;
  suffix: string;
}

/** Why a claim got its label: `sites` are those whose quotes decided it. */
export interface ClaimWhy {
  id: 'supported' | 'disputed' | 'disputed-and-supported' | 'one-site' | 'few-results' | 'no-quotes';
  sites: string[];
}

export type ClaimState = 'waiting' | 'searching' | 'weighing' | 'done' | 'unchecked';

export interface CheckedClaim {
  /** c1, c2… in the order of the article. */
  id: string;
  /** The claim in a sentence of its own: who, what, when. */
  claim: string;
  /** The article's words (found in its passage), and the passage's number. */
  quote: string;
  passage: string;
  kind: ClaimKind;
  state: ClaimState;
  /** Set by code from `evidence`; absent until the claim is weighed. */
  label?: ClaimLabel;
  /** Why, as code worked it out from the evidence (never the model's words): the page writes it. */
  why?: ClaimWhy;
  /** The model's one line on a dispute, in its own words, shown as such. */
  note?: string;
  /** The results that could be used: other sites, not copies. Those with a stance carry the quote they rest on. */
  evidence: ClaimEvidence[];
  /** How many usable results had no quote that held, and how many results were left out (the page's own site, copies). */
  quoteless: number;
  left: { own: number; copies: number };
  /** Where it is underlined in the page. */
  mark?: ClaimMark;
  /** Why it was not checked (the allowance ran out, a search failed). */
  unchecked?: string;
}

export interface CoverageItem {
  site: string;
  title: string;
  /** From the search. */
  url: string;
  date?: string;
  /** What this outlet stresses, at most COVERAGE_LINE_WORDS words. */
  line: string;
  /** Words of its excerpt the line rests on, at most COVERAGE_QUOTE_WORDS, found in it. */
  quote: string;
}

/** The same story on other sites. It has no rating, no leaning and nothing about what was left out. */
export interface Coverage {
  state: 'working' | 'done' | 'failed';
  items: CoverageItem[];
  /** What was looked for, and how many results were read. */
  story: string;
  results: number;
  error?: string;
}

export interface ClaimCheck {
  /** The page's key (shared/highlights.ts highlightKey). */
  page: string;
  url: string;
  title: string;
  /** The page's own site: left out of every search. */
  site: string;
  /** The article's date, when it has one. */
  published?: string;
  at: number;
  running: boolean;
  /** Step by name, for the panel's line: reading, picking, searching, weighing. */
  step?: 'reading' | 'picking' | 'searching' | 'weighing';
  done?: number;
  total?: number;
  /** The article in a few words, for a news search. */
  story: string;
  claims: CheckedClaim[];
  /** The model and the search provider it used. */
  model: string;
  search: string;
  /** Why it stopped before every claim was checked ("credits": the provider's allowance ran out). */
  stopped?: 'credits' | 'search';
  stoppedWhy?: string;
  /** What the searches took of the provider's allowance, when it says. */
  credits?: number;
  /** How many model calls and searches it made. */
  used: { calls: number; searches: number };
  /** A hash of the article's text it read: another press on the same words asks nothing. */
  hash: string;
  coverage?: Coverage;
}

/** What a press sends where, as the card and the line beside the button say. */
export interface ClaimSends {
  model: string;
  search: string;
  /** The page's site, left out of the searches. */
  site: string;
}

export interface ClaimsAnswer {
  check: ClaimCheck | null;
  sends: ClaimSends;
}

/** The kind of search each kind of claim gets: news and reference for events and figures, academic added for science and medicine. */
export function categoriesFor(kind: ClaimKind): string[] {
  return kind === 'science' || kind === 'medical' ?['news', 'reference', 'academic'] : ['news', 'reference'];
}

/** What Dig deeper hands the Deep research report app (POST /api/apps/tpl:deep-research/runs, `inputs`). */
export function digInputs(check: Pick<ClaimCheck, 'title' | 'site' | 'published'>, claim: Pick<CheckedClaim, 'claim'>): Record<string, string> {
  const where = [check.title && `“${check.title}”`, check.site, check.published].filter(Boolean).join(', ');
  return {
    topic: `${claim.claim}${where ? ` (from ${where})` : ''}`,
    focus: `Check this claim against independent sources; leave out ${check.site}`,
    depth: 'Thorough',
    review: 'No',
  };
}
