// Prices recorded as you browse (the Browser page): what a product page publishes, the history of the prices you saw on
// it, and what the address bar's price chip says. Yours alone, like the watches (the routes are under
// /api/browser/browsing/).
import type { Watch } from './watch.ts';

/** One price a product page offers: a variant, a seller. */
export interface ProductChoice {
  price?: number;
  /** The lowest of a range ("from €289"). */
  from?: boolean;
  currency?: string;
  /** schema.org's word (InStock, OutOfStock…). */
  availability?: string;
  /** The variant or the seller, when the page names them. */
  label?: string;
  /** Which offer it is, for a watch of it (only when the page has several). */
  offer?: { variant?: string; sku?: string; url?: string };
  /** As a check of it reads: "€289 · In stock". */
  value: string;
}

/** The product a page publishes. */
export interface PageProduct {
  key: string;
  name: string;
  choices: ProductChoice[];
  /** The one the page is about. */
  main: number;
}

/** What a pick on a product page says besides the part: the product, and whether the part's price is the shop's. */
export interface PickedProduct extends PageProduct {
  /** The choice whose price is the one in the picked part. */
  matched?: number;
  /** The price the part shows, when it is none of the shop's data. */
  shown?: { value: number; currency: string };
}

export interface PricePoint {
  at: number;
  price?: number;
  currency?: string;
  availability?: string;
  host: string;
  source: 'visit' | 'watch';
}

export type PriceChip =
  | { kind: 'watching'; watch: Watch }
  | { kind: 'price'; price: number; currency?: string; change: number }
  /** A check of the last week found the same item cheaper at another shop. */
  | { kind: 'elsewhere'; price: number; currency: string; host: string };

export interface ProductState extends PageProduct {
  /** The page's address, as the product is watched at. */
  url: string;
  points: PricePoint[];
  low?: PricePoint;
  high?: PricePoint;
  /** Your visits recorded, and since when. */
  visits: number;
  since?: number;
  watches: Watch[];
  /** The chip in the address bar: only with two different prices, or a watch. */
  chip: PriceChip | null;
}

/** The price a new price alert starts with: 5 % under today's. */
export function fiveUnder(price: number): number {
  const p = price * 0.95;
  return p >= 20 ? Math.floor(p) : Math.round(p * 100) / 100;
}
