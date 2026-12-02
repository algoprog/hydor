// Hubness correction for search by meaning (CSLS-style). Some notes (and skills) are alike to nearly everything a
// person writes: general rules, long briefs. Such a "hub" stands out for many requests by chance. A note's hubness `r`
// is its mean cosine to its HUB_NEAREST nearest among a reference set of what the user wrote (the latest HUB_REFERENCE
// chunks of session_vectors); with memoryTuning.hubWeight above 0 a note's similarity loses
// hubWeight · (r − the pool's mean r) before the stand-out test (search.ts). Off while hubWeight is 0: nothing is
// computed then. Kept in memory_hub(entry, r, at), made again after HUB_MAX_AGE_MS in the ten-minute upkeep
// (refreshHubness); a skill's or other text's, by its text hash, in memory_hub_text.
import type { DB } from '../db.ts';
import { dequantize, queryTable, scale, scoreAt, BYTES, VECTOR_MODEL } from './vectors.ts';
import { memorySchema, placeSql, type Place } from './store.ts';

/** How many of the reference messages nearest a note count for its hubness. */
export const HUB_NEAREST = 10;
/** How many of the user's latest message chunks are the reference set. */
export const HUB_REFERENCE = 1000;
/** A hubness older than this is made again. */
export const HUB_MAX_AGE_MS = 24 * 3600_000;
/** Most notes whose hubness one upkeep makes. */
export const HUB_BATCH = 300;

const ready = new WeakSet<DB>();

/** The tables (its own schema function: the hubness is a cache, nothing else reads it). */
export function hubSchema(db: DB) {
  if (ready.has(db)) return;
  memorySchema(db);
  db.exec(`
    create table if not exists memory_hub (entry integer primary key, r real not null, at integer not null);
    create table if not exists memory_hub_text (hash text primary key, r real not null, at integer not null);
  `);
  ready.add(db);
}

/** The reference set: the latest chunks of the user's own messages as stored vectors, one after another. */
export function referenceCodes(db: DB, limit = HUB_REFERENCE): Uint8Array {
  let rows: { code: Buffer }[] = [];
  try {
    rows = db.prepare('select code from session_vectors where model = ? and length(code) = ? order by chunk desc limit ?').all(VECTOR_MODEL, BYTES, limit) as { code: Buffer }[];
  } catch {
    // No session vectors yet.
  }
  const out = new Uint8Array(rows.length * BYTES);
  rows.forEach((r, i) => out.set(r.code, i * BYTES));
  return out;
}

/** The mean cosine of a stored vector to its `k` nearest in the reference set; null when the set is empty. */
export function hubnessOf(code: Uint8Array, refs: Uint8Array, k = HUB_NEAREST): number | null {
  const n = Math.floor(refs.length / BYTES);
  if (!n) return null;
  const t = queryTable(dequantize(code));
  const top: number[] = [];
  for (let i = 0; i < n; i++) {
    const s = scoreAt(t, refs, i * BYTES) * scale(refs, i * BYTES);
    if (top.length < k) {
      top.push(s);
      if (top.length === k) top.sort((a, b) => a - b);
    } else if (s > top[0]) {
      top[0] = s;
      top.sort((a, b) => a - b);
    }
  }
  return top.reduce((a, b) => a + b, 0) / top.length;
}

/**
 * Makes the hubness of notes without one, or with one older than HUB_MAX_AGE_MS (at most `limit` a time, the oldest
 * first). Returns how many were made.
 */
export function refreshHubness(db: DB, o: { now?: number; limit?: number } = {}): number {
  hubSchema(db);
  const now = o.now ?? Date.now();
  const refs = referenceCodes(db);
  if (!refs.length) return 0;
  const rows = db
    .prepare(
      `select e.id as id, v.code as code from memory_vectors v join memory_entries e on e.id = v.entry left join memory_hub h on h.entry = v.entry
       where e.status = 'active' and v.model = ? and (h.entry is null or h.at < ?) order by coalesce(h.at, 0) limit ?`,
    )
    .all(VECTOR_MODEL, now - HUB_MAX_AGE_MS, o.limit ?? HUB_BATCH) as { id: number; code: Buffer }[];
  const put = db.prepare('insert into memory_hub (entry, r, at) values (?, ?, ?) on conflict(entry) do update set r = excluded.r, at = excluded.at');
  let made = 0;
  db.transaction(() => {
    for (const row of rows) {
      if (row.code.length !== BYTES) continue;
      const r = hubnessOf(row.code, refs);
      if (r == null) continue;
      put.run(row.id, r, now);
      made++;
    }
  })();
  // What no longer exists has no hubness to keep.
  db.prepare('delete from memory_hub where not exists (select 1 from memory_entries e where e.id = memory_hub.entry)').run();
  return made;
}

/**
 * Each note's offset for search (nearest's `adjust`): weight · (its r − the mean r of the notes of these places that have
 * one), 0 for a note without one. Null while `weight` is 0 or no note of the places has a hubness.
 */
export function hubOffsets(db: DB, places: Place[] | 'all', weight: number): ((id: number) => number) | null {
  if (!(weight > 0)) return null;
  hubSchema(db);
  const where = placeSql(places);
  const rows = db
    .prepare(`select h.entry as id, h.r as r from memory_hub h join memory_entries e on e.id = h.entry where e.status = 'active' and ${where.sql}`)
    .all(...where.args) as { id: number; r: number }[];
  if (!rows.length) return null;
  const mean = rows.reduce((a, r) => a + r.r, 0) / rows.length;
  const by = new Map(rows.map((r) => [r.id, r.r]));
  return (id) => {
    const r = by.get(id);
    return r == null ? 0 : weight * (r - mean);
  };
}

/** The reference set while a run of texts is made (a minute). */
const refsHeld = new WeakMap<DB, { at: number; refs: Uint8Array }>();

/** A text's hubness by its hash (a skill's text), kept for HUB_MAX_AGE_MS. Null when there is no reference set. */
export function textHubness(db: DB, hash: string, code: Uint8Array, now = Date.now()): number | null {
  hubSchema(db);
  const have = db.prepare('select r, at from memory_hub_text where hash = ?').get(hash) as { r: number; at: number } | undefined;
  if (have && now - have.at < HUB_MAX_AGE_MS) return have.r;
  let held = refsHeld.get(db);
  if (!held || now - held.at > 60_000) refsHeld.set(db, (held = { at: now, refs: referenceCodes(db) }));
  const r = hubnessOf(code, held.refs);
  if (r == null) return null;
  db.prepare('insert into memory_hub_text (hash, r, at) values (?, ?, ?) on conflict(hash) do update set r = excluded.r, at = excluded.at').run(hash, r, now);
  return r;
}
