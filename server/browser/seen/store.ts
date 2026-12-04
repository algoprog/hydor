// What You've seen this before keeps, all on this computer, in the app's database and under /api/browser/browsing/ only:
//  - `browser_seen_mute (site, source, ref, at)`: the pairs marked Not useful, which never show again on that site. A site's
//    host and an item's number, no address of a page. Three on one site in a week turn the chip off for the site.
//  - `browser_seen_stats (day, source, shown, opened, dismissed, ignored)`: counts a day, to show "Shown 41 times, opened 9, not
//    useful 3" and to tune: when more than a quarter of the last 40 chips a source showed were marked not useful, that
//    source's cosine bar rises a step (0.02), up to MAX_STEPS.
// Cleared with Clear browsing data (for its time range) and with a site's data.
import { kvGet, kvSet, type DB } from '../../db.ts';
import { SEEN_SOURCES, type SeenSource, type SeenStats } from '../../../shared/seen.ts';
import { seenSwitches, setSeenSwitch } from '../site-memory.ts';

/** Not useful this many times on a site within a week turns the chip off there. */
export const MUTES_TO_SILENCE = 3;
export const WEEK_MS = 7 * 86_400_000;
/** The chips a source shows before its dismissals are looked at, and the share above which its bar rises. */
export const WINDOW = 40;
export const TOO_MANY = 0.25;
export const MAX_STEPS = 5;

const ready = new WeakSet<DB>();
function tables(db: DB) {
  if (ready.has(db)) return;
  db.exec(`create table if not exists browser_seen_mute (
    site text not null, source text not null, ref text not null, at integer not null,
    primary key (site, source, ref)
  )`);
  db.exec('create index if not exists browser_seen_mute_at on browser_seen_mute(at)');
  db.exec(`create table if not exists browser_seen_stats (
    day text not null, source text not null,
    shown integer not null default 0, opened integer not null default 0, dismissed integer not null default 0, ignored integer not null default 0,
    primary key (day, source)
  )`);
  ready.add(db);
}

const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);

// ---- Not useful --------------------------------------------------------------------------------------------------------

/** The key a match is muted by: a note's or highlight's id, a document's path (its passages' numbers change when it is read again). */
export const muteKey = (m: { source: string; ref: string; path?: string }) => (m.source === 'docs' || m.source === 'wiki') && m.path ? m.path : m.ref;

/** Marks a pair Not useful. Returns whether this turned the chip off for the site. */
export function mute(db: DB, site: string, source: SeenSource, key: string, now = Date.now()): { silenced: boolean } {
  tables(db);
  const host = site.toLowerCase().replace(/^www\./, '');
  db.prepare('insert or replace into browser_seen_mute (site, source, ref, at) values (?, ?, ?, ?)').run(host, source, key, now);
  const n = (db.prepare('select count(*) as n from browser_seen_mute where site = ? and at > ?').get(host, now - WEEK_MS) as { n: number }).n;
  const silenced = n >= MUTES_TO_SILENCE;
  if (silenced) setSeenSwitch(db, host, false);
  return { silenced };
}

/** What is marked Not useful on a site: its keys by source. */
export function muted(db: DB, site: string): Set<string> {
  tables(db);
  const host = site.toLowerCase().replace(/^www\./, '');
  return new Set((db.prepare('select source, ref from browser_seen_mute where site = ?').all(host) as { source: string; ref: string }[]).map((r) => `${r.source}:${r.ref}`));
}

/** Pairs about items that are gone (a note deleted, a highlight taken away) go. `alive` says whether an item is still there. */
export function pruneMute(db: DB, alive: (source: SeenSource, key: string) => boolean) {
  tables(db);
  const gone = (db.prepare('select site, source, ref from browser_seen_mute').all() as { site: string; source: SeenSource; ref: string }[]).filter((r) => !alive(r.source, r.ref));
  const del = db.prepare('delete from browser_seen_mute where site = ? and source = ? and ref = ?');
  db.transaction(() => {
    for (const r of gone) del.run(r.site, r.source, r.ref);
  })();
}

/** Every pair marked Not useful, for a site data clearing (`site`) or all. */
export function dropMutes(db: DB, o: { site?: string; since?: number } = {}) {
  tables(db);
  const host = o.site?.toLowerCase().replace(/^www\./, '');
  if (host) db.prepare('delete from browser_seen_mute where site = ? or site like ?').run(host, `%.${host}`);
  else if (o.since !== undefined) db.prepare('delete from browser_seen_mute where at >= ?').run(o.since);
  else db.prepare('delete from browser_seen_mute').run();
}

// ---- counts ------------------------------------------------------------------------------------------------------------

export type SeenEvent = 'shown' | 'opened' | 'dismissed' | 'ignored';

const TUNE_KEY = 'browser.seen.tuning';
interface Tune {
  steps: number;
  shown: number;
  dismissed: number;
}
const readTune = (db: DB): Record<string, Tune> => {
  try {
    const v = JSON.parse(kvGet(db, TUNE_KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};

/** The steps each source's cosine bar has risen. */
export function tuning(db: DB): Partial<Record<SeenSource, number>> {
  const t = readTune(db);
  return Object.fromEntries(SEEN_SOURCES.filter((s) => t[s]?.steps).map((s) => [s, Math.min(MAX_STEPS, Math.max(0, t[s].steps))]));
}

/** Counts one event for a source today; a source whose last WINDOW chips were more than a quarter dismissed rises a step. */
export function record(db: DB, source: SeenSource, event: SeenEvent, now = Date.now()) {
  tables(db);
  db.prepare(`insert into browser_seen_stats (day, source, ${event}) values (?, ?, 1) on conflict(day, source) do update set ${event} = ${event} + 1`).run(dayOf(now), source);
  if (event !== 'shown' && event !== 'dismissed') return;
  const all = readTune(db);
  const t = (all[source] ??= { steps: 0, shown: 0, dismissed: 0 });
  if (event === 'shown') t.shown++;
  else t.dismissed++;
  if (t.shown >= WINDOW) {
    if (t.dismissed / t.shown > TOO_MANY) t.steps = Math.min(MAX_STEPS, t.steps + 1);
    t.shown = 0;
    t.dismissed = 0;
  }
  kvSet(db, TUNE_KEY, JSON.stringify(all));
}

const zero = () => ({ shown: 0, opened: 0, dismissed: 0, ignored: 0 });

export function stats(db: DB): SeenStats {
  tables(db);
  const bySource = Object.fromEntries(SEEN_SOURCES.map((s) => [s, zero()])) as SeenStats['bySource'];
  for (const r of db.prepare('select source, sum(shown) as shown, sum(opened) as opened, sum(dismissed) as dismissed, sum(ignored) as ignored from browser_seen_stats group by source').all() as ({ source: SeenSource } & ReturnType<typeof zero>)[])
    if (bySource[r.source]) bySource[r.source] = { shown: r.shown, opened: r.opened, dismissed: r.dismissed, ignored: r.ignored };
  const total = zero();
  for (const s of SEEN_SOURCES) for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += bySource[s][k];
  return { ...total, bySource, sites: seenSwitches(db) };
}

/** The counts of days from `since` on (all of them without it) go: they say when the person browsed. */
export function dropStats(db: DB, since?: number) {
  tables(db);
  if (since === undefined) db.prepare('delete from browser_seen_stats').run();
  else db.prepare('delete from browser_seen_stats where day >= ?').run(dayOf(since));
}
