// What a claims check found, kept on this computer so that pressing again on the same words costs nothing: the last 20 pages,
// for 30 days (`browser_claim_checks`: the page's key, a hash of the article's text, the check as JSON, when). It is your
// browsing, so it goes with your history (all of it, or what was checked since the time chosen).
import { CLAIMS_KEPT_MS, CLAIMS_KEPT_PAGES, type ClaimCheck } from '../../../shared/claims.ts';
import type { DB } from '../../db.ts';

export function createClaimTables(db: DB) {
  db.exec('create table if not exists browser_claim_checks (page text not null, hash text not null, json text not null, at integer not null, primary key (page, hash))');
  db.exec('create index if not exists browser_claim_checks_at on browser_claim_checks (at)');
}

/** When your history was last cleared, and from when: a check under way then is not kept. */
let cleared: { at: number; since: number } | null = null;
export const clearedSince = (startedAt: number) => !!cleared && cleared.at >= startedAt && startedAt >= cleared.since;

export function saveClaims(db: DB, check: ClaimCheck) {
  createClaimTables(db);
  db.prepare('insert into browser_claim_checks (page, hash, json, at) values (?, ?, ?, ?) on conflict(page, hash) do update set json = excluded.json, at = excluded.at').run(check.page, check.hash, JSON.stringify(check), check.at);
  db.prepare('delete from browser_claim_checks where at < ?').run(check.at - CLAIMS_KEPT_MS);
  // The last pages only: one row of a page's latest check stays for each.
  db.prepare('delete from browser_claim_checks where page not in (select page from browser_claim_checks group by page order by max(at) desc limit ?)').run(CLAIMS_KEPT_PAGES);
}

function read(row: { json: string; at: number } | undefined, now: number): ClaimCheck | null {
  if (!row || now - row.at > CLAIMS_KEPT_MS) return null;
  try {
    const c = JSON.parse(row.json) as ClaimCheck;
    return { ...c, running: false };
  } catch {
    return null;
  }
}

/** The check of this page with exactly these words, while it is kept. */
export function keptClaims(db: DB, page: string, hash: string, now: number): ClaimCheck | null {
  createClaimTables(db);
  return read(db.prepare('select json, at from browser_claim_checks where page = ? and hash = ?').get(page, hash) as { json: string; at: number } | undefined, now);
}

/** The latest check of a page, whatever its words were. */
export function latestClaims(db: DB, page: string, now: number): ClaimCheck | null {
  createClaimTables(db);
  return read(db.prepare('select json, at from browser_claim_checks where page = ? order by at desc limit 1').get(page) as { json: string; at: number } | undefined, now);
}

/** Cleared with your history. */
export function clearClaimChecks(db: DB, since?: number, now = Date.now()) {
  createClaimTables(db);
  cleared = { at: now, since: since ?? 0 };
  db.prepare('delete from browser_claim_checks where at >= ?').run(since ?? 0);
}
