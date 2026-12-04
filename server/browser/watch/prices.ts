// The prices you saw, and those your watches read: a point for each product (by its GTIN, so two shops share one
// history, each point with its shop). A visit adds one at most every 6 hours unless something changed; after 90 days
// they are thinned to one a day. At most 2,000 points a product and 5,000 products. Visit points go with your history;
// a watch's points go with the watch.
import type { PageProduct, PricePoint } from '../../../shared/prices.ts';
import type { DB } from '../../db.ts';
import { forgetCheck } from '../product/store.ts';

export const VISIT_GAP = 6 * 3_600_000;
export const THIN_AFTER = 90 * 86_400_000;
export const MAX_POINTS = 2000;
export const MAX_PRODUCTS = 5000;

export function createPriceTables(db: DB) {
  db.exec('create table if not exists browser_prices (key text not null, at integer not null, price integer, currency text, availability text, host text not null, source text not null, watch text)');
  db.exec('create index if not exists browser_prices_key on browser_prices (key, at)');
  db.exec('create table if not exists browser_product_pages (page text primary key, key text not null, url text not null, product text not null, at integer not null)');
}

export interface NewPoint {
  key: string;
  at: number;
  price?: number;
  currency?: string;
  availability?: string;
  host: string;
  source: 'visit' | 'watch';
  watch?: string;
}

interface Row {
  at: number;
  price: number | null;
  currency: string | null;
  availability: string | null;
  host: string;
  source: 'visit' | 'watch';
}

const point = (r: Row): PricePoint => ({
  at: r.at,
  host: r.host,
  source: r.source,
  ...(r.price !== null ? { price: r.price / 100 } : {}),
  ...(r.currency ? { currency: r.currency } : {}),
  ...(r.availability ? { availability: r.availability } : {}),
});

/** A product's points, the oldest first. */
export const pointsOf = (db: DB, key: string): PricePoint[] => (db.prepare('select at, price, currency, availability, host, source from browser_prices where key = ? order by at, rowid').all(key) as Row[]).map(point);

/** Records a price, unless the same was recorded for this shop in the last 6 hours (by you, or by the same watch). */
export function addPoint(db: DB, p: NewPoint): boolean {
  if (p.price === undefined && !p.availability) return false;
  const price = p.price === undefined ? null : Math.round(p.price * 100);
  const last = db.prepare('select at, price, currency, availability from browser_prices where key = ? and host = ? and source = ? and watch is ? order by at desc, rowid desc limit 1').get(p.key, p.host, p.source, p.watch ?? null) as Row | undefined;
  if (last && p.at - last.at < VISIT_GAP && last.price === price && last.currency === (p.currency ?? null) && last.availability === (p.availability ?? null)) return false;
  const fresh = !db.prepare('select 1 from browser_prices where key = ? limit 1').get(p.key);
  db.prepare('insert into browser_prices (key, at, price, currency, availability, host, source, watch) values (?, ?, ?, ?, ?, ?, ?, ?)').run(p.key, p.at, price, p.currency ?? null, p.availability ?? null, p.host, p.source, p.watch ?? null);
  thin(db, p.key, p.at);
  if (fresh) trimProducts(db);
  return true;
}

/** Older than 90 days: the last of each day for each shop and source. No more than 2,000 points a product. */
export function thin(db: DB, key: string, now: number) {
  db.prepare(
    `delete from browser_prices where key = @key and at < @old and rowid not in (
       select rowid from (select rowid, max(at) from browser_prices where key = @key and at < @old group by host, source, watch, cast(at / 86400000 as integer)))`,
  ).run({ key, old: now - THIN_AFTER });
  db.prepare('delete from browser_prices where key = ? and rowid not in (select rowid from browser_prices where key = ? order by at desc, rowid desc limit ?)').run(key, key, MAX_POINTS);
}

/** No more than 5,000 products: those seen longest ago go. */
export function trimProducts(db: DB, max = MAX_PRODUCTS) {
  const over = (db.prepare('select count(distinct key) n from browser_prices').get() as { n: number }).n - max;
  if (over <= 0) return;
  const gone = db.prepare('select key from browser_prices group by key order by max(at) limit ?').all(over) as { key: string }[];
  for (const { key } of gone) forgetProduct(db, key);
}

export function forgetProduct(db: DB, key: string): boolean {
  const checked = forgetCheck(db, key);
  const pages = db.prepare('delete from browser_product_pages where key = ?').run(key).changes;
  return db.prepare('delete from browser_prices where key = ?').run(key).changes + pages > 0 || checked;
}

/** Cleared with your history: your visits (all, or those since a time) and the pages seen then. Watches' points stay. */
export function clearVisitPrices(db: DB, since?: number) {
  createPriceTables(db);
  db.prepare("delete from browser_prices where source = 'visit' and at >= ?").run(since ?? 0);
  db.prepare('delete from browser_product_pages where at >= ?').run(since ?? 0);
}

/** A deleted watch's points. */
export const dropWatchPoints = (db: DB, watch: string) => void db.prepare('delete from browser_prices where watch = ?').run(watch);

export function savePage(db: DB, page: string, url: string, product: PageProduct, at: number) {
  db.prepare('insert into browser_product_pages (page, key, url, product, at) values (?, ?, ?, ?, ?) on conflict(page) do update set key = excluded.key, url = excluded.url, product = excluded.product, at = excluded.at').run(page, product.key, url, JSON.stringify(product), at);
  db.prepare('delete from browser_product_pages where page not in (select page from browser_product_pages order by at desc limit ?)').run(MAX_PRODUCTS);
}

export function productAtPage(db: DB, page: string): { url: string; product: PageProduct } | null {
  const r = db.prepare('select url, product from browser_product_pages where page = ?').get(page) as { url: string; product: string } | undefined;
  if (!r) return null;
  try {
    return { url: r.url, product: JSON.parse(r.product) as PageProduct };
  } catch {
    return null;
  }
}
