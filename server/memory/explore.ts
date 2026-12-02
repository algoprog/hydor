// Logged exploration, so that a gate learned later has unbiased data. What memory gives without asking is chosen by a
// bar, so only notes above it are ever seen, and whether a note just under it would have helped is never known. With
// memoryTuning.explore > 0 each note in the pointer band (just under the bar: pointers.ts) is shown as a pointer anyway
// with that chance, and every note considered is logged with the chance it had: that propensity is what lets the
// effect of showing such a note be estimated later without bias (inverse-propensity weighting), whether it was shown
// or not. The draws go note after note, best first, until one is shown (at most one a delivery), so the chance of the
// i-th (from 0) is explore·(1 − explore)^i, shown or not. Nothing is logged with explore at 0.
import type { DB } from '../db.ts';
import { memorySchema } from './store.ts';

/** keepDays: how long a logged draw is kept (the evaluation reads the log within this; older rows go in the daily sweep). */
export const exploreTuning = { keepDays: 180 };

const DAY = 86400_000;
const made = new WeakSet<DB>();

/** Makes the log's table (once per connection): the session, the note, when, how far its z stood from the bar, its propensity, shown 0/1. */
export function exploreSchema(db: DB) {
  if (made.has(db)) return;
  memorySchema(db);
  db.exec(`
    create table if not exists memory_explore (
      id integer primary key autoincrement,
      key text not null,
      entry integer not null,
      at integer not null,
      z real,
      p real not null,
      shown integer not null
    );
    create index if not exists memory_explore_at on memory_explore(at);
  `);
  made.add(db);
}

/** The random numbers of the draws: Math.random, or a seeded stand-in for the evaluation and the tests. */
let random: () => number = Math.random;
export const setExploreRandom = (fn: (() => number) | null) => void (random = fn ?? Math.random);

export interface Candidate {
  entry: number;
  z?: number;
}

export interface Draw extends Candidate {
  /** The chance this note had of being shown. */
  p: number;
  shown: boolean;
}

/** The propensity of the candidate at this place (from 0) of the list, for chance `explore`. */
export const propensity = (explore: number, place: number) => explore * (1 - explore) ** place;

/**
 * Draws which of the candidates (best first) is shown: the first whose draw succeeds, none after it. Pure apart from
 * the random numbers; `u` gives them (the evaluation passes its own).
 */
export function draw(cands: Candidate[], explore: number, u: () => number = random): Draw[] {
  let shown = false;
  return cands.map((c, i) => {
    const hit = !shown && u() < explore;
    if (hit) shown = true;
    return { ...c, p: propensity(explore, i), shown: hit };
  });
}

/** Logs the draws of a delivery: `key` the session ('' for none), with `shown` as it turned out (a pointer that did not fit is not shown). */
export function logExplore(db: DB, key: string, draws: Draw[], at = Date.now()) {
  if (!draws.length) return;
  exploreSchema(db);
  const put = db.prepare('insert into memory_explore (key, entry, at, z, p, shown) values (?, ?, ?, ?, ?, ?)');
  db.transaction(() => draws.forEach((d) => put.run(key, d.entry, at, d.z ?? null, d.p, d.shown ? 1 : 0)))();
}

/** The log, for the evaluation: its rows from `since`. */
export function exploreLog(db: DB, since = 0): { key: string; entry: number; at: number; z: number | null; p: number; shown: boolean }[] {
  exploreSchema(db);
  return (db.prepare('select key, entry, at, z, p, shown from memory_explore where at >= ? order by id').all(since) as { key: string; entry: number; at: number; z: number | null; p: number; shown: number }[]).map((r) => ({ ...r, shown: !!r.shown }));
}

/** Takes the log's rows older than exploreTuning.keepDays away (the daily sweep); returns how many. */
export function sweepExplore(db: DB, now = Date.now()): number {
  exploreSchema(db);
  return Number(db.prepare('delete from memory_explore where at < ?').run(now - exploreTuning.keepDays * DAY).changes);
}
