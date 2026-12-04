// What a watch reads on a loaded page: the part its locator remembers, found again, or the price and stock the page
// publishes about its product.
import { formatMoney } from '../../../shared/money.ts';
import { mainOffer, productKey, type Product, type ProductOffer } from '../../../shared/product.ts';
import type { WatchLocator } from '../../../shared/watch.ts';
import { productOfHtml } from '../../web/product-data.ts';
import { elText, locate, readDoc } from './dom.ts';
import type { Reading } from './judge.ts';

type ProductLocator = Extract<WatchLocator, { kind: 'product' }>;

/** Which of a page's offers a product watch follows: the one picked when it was made, else the page's main one. */
export function offerFor(p: Product, url: string, want?: ProductLocator['offer']): ProductOffer | undefined {
  if (!want) return mainOffer(p, url);
  // One offer left on the page is the one, unless it names another size or colour than the one picked.
  if (p.offers.length === 1) {
    const o = p.offers[0];
    return (['sku', 'variant'] as const).some((key) => want[key] && o[key] && o[key] !== want[key]) ? undefined : o;
  }
  let pool = p.offers;
  for (const key of ['sku', 'variant', 'url'] as const) {
    if (!want[key]) continue;
    const same = pool.filter((o) => o[key] === want[key]);
    if (same.length) pool = same;
    // The size or colour picked is no longer offered: another's price is not it.
    else if (key !== 'url' && pool.some((o) => o[key])) return undefined;
  }
  return pool.length < p.offers.length ? pool[0] : undefined;
}

/** schema.org's availability in the app's words. */
export function stockWords(a: string | undefined): string {
  if (!a) return '';
  if (/^(?:InStock|OnlineOnly|InStoreOnly)$/.test(a)) return 'In stock';
  if (a === 'LimitedAvailability') return 'Few left';
  if (a === 'PreOrder' || a === 'PreSale') return 'Pre-order';
  if (a === 'BackOrder') return 'On back order';
  if (a === 'SoldOut') return 'Sold out';
  return a === 'Discontinued' ? 'No longer sold' : 'Out of stock';
}

export function offerReading(o: ProductOffer): Reading {
  const price = o.price === undefined ? '' : formatMoney(o.price, o.currency);
  return { value: [price, stockWords(o.availability)].filter(Boolean).join(' · '), product: { price: o.price, currency: o.currency, availability: o.availability } };
}

function readProductWatch(html: string, url: string, locator: ProductLocator): Reading | null {
  const product = productOfHtml(html, url);
  if (!product) return null;
  // Another product at this address now (a shop that reuses them) is not the one watched.
  const key = productKey(product, url);
  if (locator.key.startsWith('gtin:') && product.gtin && key !== locator.key && !locator.offer) return null;
  const offer = offerFor(product, url, locator.offer);
  if (!offer) return null;
  const r = offerReading(offer);
  if (locator.field === 'price' ? offer.price === undefined : !offer.availability) return null;
  return r;
}

/** The reading of a locator on a page; null when the part cannot be found. */
export function readWatched(html: string, locator: WatchLocator, url = ''): Reading | null {
  if (locator.kind === 'product') return readProductWatch(html, url, locator);
  const doc = readDoc(html);
  const found = locate(doc, locator);
  if (!found || !found.value.trim()) return null;
  const el = locator.kind === 'page' ? doc.root : found.el;
  const unstruck = el ? elText(el, true) : undefined;
  return { value: found.value, ...(unstruck && unstruck !== found.value ? { unstruck } : {}) };
}
