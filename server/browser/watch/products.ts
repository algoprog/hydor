// Product pages in your own browsing: the price and stock a page publishes are recorded when you visit it (never in a
// private tab), read in the tab in a world of its own by the shared product reader (shared/product.ts), at the load and
// 1.5 s later as reader view looks. The address bar shows a chip only once there is something to act on: two different
// prices recorded, or a watch of the product.
import { highlightKey } from '../../../shared/highlights.ts';
import { findPrices } from '../../../shared/money.ts';
import { mainOffer, priceChoices, productKey, type Product, type ProductOffer } from '../../../shared/product.ts';
import type { PageProduct, PickedProduct, PriceChip, PricePoint, ProductChoice, ProductState } from '../../../shared/prices.ts';
import type { Watch } from '../../../shared/watch.ts';
import type { DB } from '../../db.ts';
import { productOfTab, TAB_SCRIPT } from '../../web/product-data.ts';
import { cheaperElsewhere, type Elsewhere } from '../product/store.ts';
import { addPoint, createPriceTables, pointsOf, productAtPage, savePage } from './prices.ts';
import { offerReading } from './read.ts';
import { createWatchTables, hostOfWatch, listWatches } from './store.ts';

const CHOICES_MAX = 30;

const selector = (o: ProductOffer): ProductChoice['offer'] => {
  const s = { ...(o.variant ? { variant: o.variant } : {}), ...(o.sku ? { sku: o.sku } : {}), ...(o.url ? { url: o.url } : {}) };
  return Object.keys(s).length ? s : undefined;
};

/** A product as the app offers it: its different prices, and the one the page is about. */
export function pageProduct(p: Product, url: string): PageProduct {
  const main = mainOffer(p, url);
  let offers = priceChoices(p);
  if (main && !offers.includes(main)) offers = [main, ...offers];
  offers = offers.slice(0, CHOICES_MAX);
  const at = main ? Math.max(0, offers.indexOf(main)) : 0;
  const choices = offers.map((o): ProductChoice => {
    const label = o.variant ?? (offers.length > 1 ? o.seller : undefined);
    return {
      value: offerReading(o).value,
      ...(o.price !== undefined ? { price: o.price } : {}),
      ...(o.from ? { from: true } : {}),
      ...(o.currency ? { currency: o.currency } : {}),
      ...(o.availability ? { availability: o.availability } : {}),
      ...(label ? { label } : {}),
      ...(offers.length > 1 && selector(o) ? { offer: selector(o) } : {}),
    };
  });
  return { key: productKey(p, url) ?? url, name: p.name.slice(0, 300), choices, main: at };
}

/** The markup can be stale or show another variant: the price in the picked part is compared with the shop's data. */
export function pickedProduct(p: Product, url: string, partText: string): PickedProduct {
  const product = pageProduct(p, url);
  const shown = findPrices(partText).filter((f) => !f.old);
  if (shown.length !== 1) return product;
  const same = (c: ProductChoice) => c.price !== undefined && Math.abs(c.price - shown[0].value) < 0.005 && (!c.currency || c.currency === shown[0].currency);
  const matched = same(product.choices[product.main] ?? { value: '' }) ? product.main : product.choices.findIndex(same);
  return matched >= 0 ? { ...product, matched } : { ...product, shown: { value: shown[0].value, currency: shown[0].currency } };
}

/** A visit to a product page: kept for the chip, its price a point of the history. True when a point was added. */
export function seeProduct(db: DB, url: string, p: Product, now: number): boolean {
  const page = highlightKey(url);
  if (!page) return false;
  const product = pageProduct(p, url);
  const o = product.choices[product.main];
  if (!o) return false;
  savePage(db, page, url, product, now);
  return addPoint(db, { key: product.key, at: now, price: o.price, currency: o.currency, availability: o.availability, host: hostOfWatch(url), source: 'visit' });
}

const productWatches = (db: DB, key: string): Watch[] => listWatches(db).map((s) => s.watch).filter((w) => w.locator.kind === 'product' && w.locator.key === key);

/** The chip: a watch at work, else two different prices recorded (what it is now, and how it moved), else the same item cheaper elsewhere. */
export function chipOf(points: PricePoint[], watches: Watch[], now: { price?: number; currency?: string }, elsewhere: Elsewhere | null = null): PriceChip | null {
  const active = watches.find((w) => w.state === 'watching' || w.state === 'waiting');
  if (active) return { kind: 'watching', watch: active };
  const priced = points.filter((x) => x.price !== undefined && (!now.currency || x.currency === now.currency));
  const price = now.price ?? priced.at(-1)?.price;
  const before = price === undefined ? undefined : [...priced].reverse().find((x) => x.price !== price);
  if (before) return { kind: 'price', price: price!, ...(now.currency ? { currency: now.currency } : {}), change: Math.round((price! - before.price!) * 100) / 100 };
  return elsewhere ? { kind: 'elsewhere', ...elsewhere } : null;
}

/** What is known of the product at an address; null when none is. */
export function productState(db: DB, url: string, now = Date.now()): ProductState | null {
  createWatchTables(db);
  const page = highlightKey(url);
  if (!page) return null;
  let known = productAtPage(db, page);
  if (!known) {
    // A watched product whose visits were cleared, or one watched from elsewhere.
    const w = listWatches(db).map((s) => s.watch).find((x) => x.locator.kind === 'product' && highlightKey(x.url) === page);
    if (!w || w.locator.kind !== 'product') return null;
    known = { url: w.url, product: { key: w.locator.key, name: w.title, choices: [], main: 0 } };
  }
  const { product } = known;
  const points = pointsOf(db, product.key);
  const current = product.choices[product.main] ?? points.at(-1) ?? {};
  const priced = points.filter((x) => x.price !== undefined && (!current.currency || x.currency === current.currency));
  const by = (better: (a: number, b: number) => boolean) => priced.reduce<PricePoint | undefined>((m, x) => (!m || better(x.price!, m.price!) ? x : m), undefined);
  const visits = points.filter((x) => x.source === 'visit');
  const watches = productWatches(db, product.key);
  const low = by((a, b) => a < b);
  const high = by((a, b) => a > b);
  return {
    ...product,
    url: known.url,
    points,
    ...(low ? { low } : {}),
    ...(high ? { high } : {}),
    visits: visits.length,
    ...(visits[0] ? { since: visits[0].at } : {}),
    watches,
    chip: chipOf(points, watches, current, cheaperElsewhere(db, product.key, current.price, current.currency, now)),
  };
}

// ---- the visits ----------------------------------------------------------------------------------------------

export interface ShopTab {
  targetId: string;
  url: string;
  closed?: boolean;
  /** A private tab: nothing of it is read. */
  incognito?: boolean;
  evaluate<T>(expression: string): Promise<T>;
}

/** When, after a page has loaded, it is read (ms): the later reading counts, the first one when there is no other. */
export const READ_AT = [0, 1500];

interface Seen {
  page: string | null;
  loading: boolean;
  loadedAt?: number;
}

const isWeb = (url: string) => /^https?:\/\//i.test(url);

export class ProductVisits {
  private tabsSeen = new Map<string, Seen>();
  private timers = new Map<string, ReturnType<typeof setTimeout>[]>();

  constructor(
    private db: DB,
    private tabs: () => ShopTab[],
    private changed: (url: string) => void,
    private at: number[] = READ_AT,
    private now: () => number = Date.now,
  ) {
    createPriceTables(db);
  }

  private tab(id: string) {
    return this.tabs().find((t) => t.targetId === id && !t.closed);
  }

  /** The view of your browsing changed: a page that has just loaded, or moved without loading, is read. */
  seen(view: { open: boolean; tabs: { id: string; url: string; loading?: boolean; loadedAt?: number }[] }) {
    if (!view.open) return this.stop();
    const live = new Set<string>();
    for (const t of view.tabs) {
      live.add(t.id);
      const page = isWeb(t.url) ? t.url.split('#')[0] : null;
      const loading = t.loading === true;
      const prev = this.tabsSeen.get(t.id);
      const fresh = !prev || prev.page !== page || (prev.loading && !loading) || (!loading && t.loadedAt !== prev.loadedAt);
      this.tabsSeen.set(t.id, { page, loading, loadedAt: t.loadedAt });
      if (!fresh) continue;
      this.clear(t.id);
      if (page && !loading) this.schedule(t.id, page);
    }
    for (const id of [...this.tabsSeen.keys()]) if (!live.has(id)) (this.clear(id), this.tabsSeen.delete(id));
  }

  private schedule(id: string, page: string) {
    let found: { url: string; product: Product } | null = null;
    const timers = this.at.map((ms, i) =>
      setTimeout(async () => {
        const t = this.tab(id);
        if (t && !t.incognito && t.url.split('#')[0] === page) {
          try {
            const url = t.url;
            const product = productOfTab(await t.evaluate(TAB_SCRIPT), url);
            if (product && t.url.split('#')[0] === page) found = { url, product };
          } catch {
            // The page moved on under the script: its own reading is on its way.
          }
        }
        if (i === this.at.length - 1 && found) this.record(found.url, found.product);
      }, ms),
    );
    this.timers.set(id, timers);
  }

  private record(url: string, product: Product) {
    try {
      seeProduct(this.db, url, product, this.now());
      this.changed(url);
    } catch (e) {
      console.error('[watch] a price could not be kept:', (e as Error).message);
    }
  }

  private clear(id: string) {
    for (const t of this.timers.get(id) ?? []) clearTimeout(t);
    this.timers.delete(id);
  }

  stop() {
    for (const id of [...this.tabsSeen.keys()]) this.clear(id);
    this.tabsSeen.clear();
  }
}
