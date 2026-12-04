// The honest shopping check of a product page in your own browser: the same item at other shops, what owners and
// reviewers say (each point with its source and a quoted line), known faults and recalls, and signals about the reviews,
// which are numbers and what they can mean, never a score. The routes are under /api/browser/browsing/products/, yours alone.

/** What one check may use. */
export const CHECK_LIMITS = { searches: 5, shopPages: 8, readPages: 6, models: 2 } as const;
/** How long a result is kept, and answers a new press without searching again. */
export const CHECK_KEPT_MS = 7 * 86_400_000;
/** The longest quote under a point, in words. */
export const QUOTE_WORDS = 25;
export const QUOTE_LEAST_WORDS = 3;
/** Signals say nothing under these: ratings of the shop and of each shop beside it, ratings to compare with, reviews listed in the page's data, reviews shown on the page. */
export const ENOUGH = { ratings: 20, compared: 2, listed: 30, shown: 20 } as const;
/** A gap between the shop's stars and others' that is worth a word, in stars. */
export const STAR_GAP = 0.5;
/** A burst: this many days, holding at least this share and this number of the dated reviews, of reviews spread over at least this many days. */
export const BURST = { days: 3, share: 0.3, least: 10, span: 30 } as const;

export interface CheckedProduct {
  key: string;
  name: string;
  brand?: string;
  gtin?: string;
  mpn?: string;
  url: string;
  host: string;
  price?: number;
  currency?: string;
  rating?: { value: number; count?: number };
}

/** Another shop's page of the item. `same`: its GTIN, or its part number and brand; `probably`: only brand and model words. */
export interface ShopFound {
  url: string;
  host: string;
  title: string;
  match: 'same' | 'probably';
  /** False: the shop gives no data Hydor can read ("price not read"). */
  read: boolean;
  price?: number;
  from?: boolean;
  currency?: string;
  /** schema.org's word. */
  availability?: string;
  /** Used, Refurbished or Damaged (New is not said). */
  condition?: string;
}

export interface CheckSource {
  n: number;
  url: string;
  host: string;
  title: string;
  /** A page read, or only the search's excerpt of it. */
  excerpt?: boolean;
}

/** A point a model wrote from the sources, shown only with words found in its source. */
export interface CheckPoint {
  text: string;
  /** The source's own words. */
  quote: string;
  source: number;
}

/** A recall in the US Consumer Product Safety Commission's list whose brand and model words are the product's. */
export interface CheckRecall {
  title: string;
  date?: string;
  url: string;
  hazard?: string;
}

export interface StarsSignal {
  shop?: { value: number; count?: number };
  /** Other shops with enough ratings. */
  shops: { host: string; value: number; count: number }[];
  /** Pages that rate the item and sell nothing in their data. */
  reviewers: { host: string; value: number }[];
}

export interface SpreadSignal {
  /** Reviews with stars listed in the page's data. */
  listed: number;
  /** One star to five. */
  stars: [number, number, number, number, number];
}

export interface BurstSignal {
  /** Reviews with a date listed in the page's data. */
  dated: number;
  /** The fullest few days, when they hold enough to name. */
  burst?: { count: number; from: string; to: string };
  /** The days the dates span. */
  span: number;
}

export interface IncentiveSignal {
  /** Reviews the tab showed. */
  shown: number;
  /** Of those, the ones saying they were free, rewarded or not verified. Absent when there are no phrases for the page's language. */
  said?: number;
}

/** What each signal counted. A signal not yet there is still being counted (stars wait for the other shops). */
export interface CheckSignals {
  stars?: StarsSignal;
  spread: SpreadSignal;
  burst: BurstSignal;
  /** Absent when the page was not open in a tab to read what it shows. */
  incentive?: IncentiveSignal;
}

export type PartId = 'shops' | 'owners' | 'faults' | 'signals';
export type PartStep = 'search' | 'read' | 'write' | 'recalls' | 'count';

export interface CheckPart {
  state: 'working' | 'done' | 'failed';
  step?: PartStep;
  done?: number;
  total?: number;
  /** Why it failed, or what could not be done. */
  error?: string;
}

export interface ShopCheck {
  key: string;
  /** When it was run. */
  at: number;
  running: boolean;
  product: CheckedProduct;
  parts: Record<PartId, CheckPart>;
  shops: ShopFound[];
  owners: CheckPoint[];
  faults: CheckPoint[];
  recalls: CheckRecall[];
  /** Whether the US recall list was asked: not without a brand, or when it did not answer. */
  recallList?: 'asked' | 'no-brand' | 'failed';
  sources: CheckSource[];
  signals: CheckSignals;
  /** Points the model wrote that are not shown: no matching quote in the source, or against the column's rules. */
  dropped: { quote: number; rules: number };
  /** What it used. `credits`: what Naget Search charged, when it answered. */
  used: { searches: number; fetches: number; models: number; recalls: number; credits?: number };
}

/** What a press sends where: the search provider, the helper model, and the country (its English name) in the searches. */
export interface CheckSends {
  search: string;
  model: string;
  country?: string;
}

export interface CheckAnswer {
  check: ShopCheck | null;
  sends: CheckSends;
}
