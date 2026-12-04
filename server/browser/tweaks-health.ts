// What your tabs counted for site tweaks and search layouts, kept as the last eight counts of each rule (numbers only: no address, no text).
// The desktop app hands them on in batches (desktop/tweaks.cjs); a tab that is private reports nothing. The Keep step of Change this site…
// and the Stopped matching mark read them, and so does Browser settings' May be out of date for a search engine's layout. They go with
// Clear browsing data's history, since they say when you visited sites that have tweaks.
import { HEALTH_WINDOW, isStaleCounts, isStaleLayout, type TweakHealthReport } from '../../shared/tweaks.ts';
import type { DB } from '../db.ts';

const ready = new WeakSet<DB>();
export function table(db: DB) {
  if (ready.has(db)) return;
  db.exec(`create table if not exists browser_tweak_health (
    tweak text not null,
    rule integer not null,
    counts text not null,
    at integer not null,
    primary key (tweak, rule)
  )`);
  ready.add(db);
}

const idOk = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 120;

/** Adds what tabs counted: each rule keeps its last eight counts. Anything that is not a count is dropped. Returns how many rules it touched. */
export function recordHealth(db: DB, reports: unknown, now = Date.now()): number {
  table(db);
  if (!Array.isArray(reports)) return 0;
  const get = db.prepare('select counts from browser_tweak_health where tweak = ? and rule = ?');
  const put = db.prepare('insert into browser_tweak_health (tweak, rule, counts, at) values (?, ?, ?, ?) on conflict(tweak, rule) do update set counts = excluded.counts, at = excluded.at');
  let n = 0;
  db.transaction(() => {
    for (const r of reports.slice(0, 500) as Partial<TweakHealthReport>[]) {
      if (!r || !idOk(r.id) || !Number.isInteger(r.rule) || (r.rule as number) < 0 || (r.rule as number) > 1000 || !Array.isArray(r.counts)) continue;
      const add = r.counts.filter((c) => Number.isInteger(c) && c >= 0 && c <= 1e6).slice(-HEALTH_WINDOW);
      if (!add.length) continue;
      const had = get.get(r.id, r.rule) as { counts: string } | undefined;
      let old: number[] = [];
      try {
        old = had ? (JSON.parse(had.counts) as number[]) : [];
      } catch {}
      put.run(r.id, r.rule as number, JSON.stringify([...old, ...add].slice(-HEALTH_WINDOW)), now);
      n++;
    }
  })();
  return n;
}

/** A rule's last counts, oldest first. */
export function healthOf(db: DB, id: string, rule: number): number[] {
  table(db);
  const row = db.prepare('select counts from browser_tweak_health where tweak = ? and rule = ?').get(id, rule) as { counts: string } | undefined;
  try {
    return row ? (JSON.parse(row.counts) as number[]) : [];
  } catch {
    return [];
  }
}

/** The rules of a tweak that have stopped matching (see isStaleCounts). */
export function staleRules(db: DB, id: string): number[] {
  table(db);
  const rows = db.prepare('select rule, counts from browser_tweak_health where tweak = ? order by rule').all(id) as { rule: number; counts: string }[];
  const out: number[] = [];
  for (const r of rows) {
    try {
      if (isStaleCounts(JSON.parse(r.counts) as number[])) out.push(r.rule);
    } catch {}
  }
  return out;
}

/** Whether a search engine's layout may be out of date: its last three pages found no results. */
export function layoutStale(db: DB, engine: string): boolean {
  return isStaleLayout(healthOf(db, `serp:${engine}`, 0));
}

/** Forgets a tweak's counts (when it is deleted or written again). */
export function forgetHealth(db: DB, id: string): void {
  table(db);
  db.prepare('delete from browser_tweak_health where tweak = ?').run(id);
}

/** Forgets the counts from `since` (ms) on, or all of them (Clear browsing data with the history ticked). */
export function clearHealth(db: DB, since = 0): void {
  table(db);
  db.prepare('delete from browser_tweak_health where at >= ?').run(since);
}
