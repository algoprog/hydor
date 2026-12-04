// What a shopping check found, kept on this computer for 7 days for each product, so that pressing again costs nothing.
// It is your browsing: it goes with your history (all of it, or what was checked since the time chosen).
import { highlightKey } from '../../../shared/highlights.ts';
import { CHECK_KEPT_MS, type ShopCheck } from '../../../shared/shop-check.ts';
import type { DB } from '../../db.ts';

const KEPT_MAX = 500;
/** The availability words of an item that can be bought now. */
const SELLS = new Set(['InStock', 'LimitedAvailability', 'OnlineOnly', 'InStoreOnly']);

export function createCheckTables(db: DB) {
  db.exec('create table if not exists browser_shop_checks (key text primary key, page text not null, at integer not null, result text not null)');
  db.exec('create index if not exists browser_shop_checks_page on browser_shop_checks (page)');
}

/** When your history was last cleared, and from when: a check under way then is not kept. */
let cleared: { at: number; since: number } | null = null;
export const clearedSince = (startedAt: number) => !!cleared && cleared.at >= startedAt && startedAt >= cleared.since;

export function saveCheck(db: DB, check: ShopCheck) {
  createCheckTables(db);
  db.prepare('insert into browser_shop_checks (key, page, at, result) values (?, ?, ?, ?) on conflict(key) do update set page = excluded.page, at = excluded.at, result = excluded.result').run(check.key, highlightKey(check.product.url) ?? check.product.url, check.at, JSON.stringify(check));
  db.prepare('delete from browser_shop_checks where at < ?').run(check.at - CHECK_KEPT_MS);
  db.prepare('delete from browser_shop_checks where key not in (select key from browser_shop_checks order by at desc limit ?)').run(KEPT_MAX);
}

function read(row: { result: string; at: number } | undefined, now: number): ShopCheck | null {
  if (!row || now - row.at > CHECK_KEPT_MS) return null;
  try {
    return JSON.parse(row.result) as ShopCheck;
  } catch {
    return null;
  }
}

/** A product's check, while it is kept. */
export function keptCheck(db: DB, key: string, now: number): ShopCheck | null {
  createCheckTables(db);
  return read(db.prepare('select result, at from browser_shop_checks where key = ?').get(key) as { result: string; at: number } | undefined, now);
}

/** The check made on the page at an address. */
export function checkAtPage(db: DB, url: string, now: number): ShopCheck | null {
  createCheckTables(db);
  const page = highlightKey(url);
  if (!page) return null;
  return read(db.prepare('select result, at from browser_shop_checks where page = ? order by at desc limit 1').get(page) as { result: string; at: number } | undefined, now);
}

export function forgetCheck(db: DB, key: string): boolean {
  createCheckTables(db);
  return db.prepare('delete from browser_shop_checks where key = ?').run(key).changes > 0;
}

/** Cleared with your history. */
export function clearShopChecks(db: DB, since?: number, now = Date.now()) {
  createCheckTables(db);
  cleared = { at: now, since: since ?? 0 };
  db.prepare('delete from browser_shop_checks where at >= ?').run(since ?? 0);
}

export interface Elsewhere {
  price: number;
  currency: string;
  host: string;
}

/** The same item (never one that is only probably it), new and to be had, cheaper at another shop than here. */
export function cheaperElsewhere(db: DB, key: string, price: number | undefined, currency: string | undefined, now: number): Elsewhere | null {
  const check = price !== undefined && currency ? keptCheck(db, key, now) : null;
  if (!check) return null;
  const cheaper = check.shops
    .filter((s) => s.match === 'same' && s.read && !s.from && !s.condition && s.currency === currency && s.price !== undefined && s.price < price! - 0.004 && (!s.availability || SELLS.has(s.availability)))
    .sort((a, b) => a.price! - b.price!)[0];
  return cheaper ? { price: cheaper.price!, currency: currency!, host: cheaper.host } : null;
}
