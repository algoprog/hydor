// What `recall` finds and how much of it it shows: the notes that bear on the query in full (at most RECALL_FULL), then
// the others by title (at most RECALL_TITLES), so a look-up costs a few lines and not a page; with none bearing on it the
// best RECALL_BEST in full; the archived notes that bear on it only as titles, last; a number alone (`#123`) one note in
// full, archived or not. Only the notes shown in full that bear on the query count as looked up (tools.ts marks them).
import type { MemoryEntry } from '../../shared/memory.ts';
import type { DB } from '../db.ts';
import { queryVector } from './embed.ts';
import { findArchived, findNotes } from './search.ts';
import { entries, getEntry, inPlaces, type Place } from './store.ts';
import type { ScanStats } from './vectors.ts';

/** Notes shown in full when they bear on the query. */
export const RECALL_FULL = 12;
/** Others shown by title, after them. */
export const RECALL_TITLES = 13;
/** Shown in full when none bears on the query. */
export const RECALL_BEST = 3;
/** Archived notes named by title at most. */
export const RECALL_ARCHIVED = 10;
/** How many notes the search looks through. */
export const RECALL_POOL = 60;

export interface RecallResult {
  full: MemoryEntry[];
  titles: MemoryEntry[];
  archived: MemoryEntry[];
  /** Those among `full` that bear on the query: what counts as looked up. */
  bearing: number[];
  /** The query was a note's number. */
  byNumber?: boolean;
}

/** A query that is only a note's number (`#123` or `123`). */
export const numberOf = (q: string): number | null => {
  const m = /^#?\s*(\d{1,9})$/.exec(q.trim());
  return m ? Number(m[1]) : null;
};

export async function recallSearch(db: DB, o: { places: Place[]; query: string; now?: number }): Promise<RecallResult> {
  const now = o.now ?? Date.now();
  const q = o.query.trim();
  const id = numberOf(q);
  if (id != null) {
    // By number: in full, whatever its status but deleted, as long as it is in one of these places.
    const e = getEntry(db, id);
    const here = !!e && (e.status as string) !== 'deleted' && (!e.expiresAt || e.expiresAt > now) && inPlaces(e, o.places);
    return { full: here ? [e!] : [], titles: [], archived: [], bearing: here && e!.status === 'active' ? [id] : [], byNumber: true };
  }
  if (!q) {
    const latest = o.places.flatMap((p) => entries(db, { scope: p.scope, scopeKey: p.scopeKey, live: now, limit: RECALL_FULL + RECALL_TITLES })).sort((x, y) => y.updatedAt - x.updatedAt);
    return { full: latest.slice(0, RECALL_FULL), titles: latest.slice(RECALL_FULL, RECALL_FULL + RECALL_TITLES), archived: [], bearing: [] };
  }
  const stats: ScanStats = { n: 0, mean: 0, sd: 0 };
  const vector = await queryVector(db, q, { wait: true }).catch(() => null);
  const found = await findNotes(db, { places: o.places, query: q, limit: RECALL_POOL, now, vector, stats });
  const bearing = found.filter((f) => f.relevant).map((f) => f.entry);
  const rest = found.filter((f) => !f.relevant).map((f) => f.entry);
  let full: MemoryEntry[];
  let titles: MemoryEntry[];
  if (bearing.length) {
    full = bearing.slice(0, RECALL_FULL);
    titles = [...bearing.slice(RECALL_FULL), ...rest].slice(0, RECALL_TITLES);
  } else {
    full = rest.slice(0, RECALL_BEST);
    titles = rest.slice(RECALL_BEST, RECALL_BEST + RECALL_TITLES);
  }
  // Archived notes come last, only when they bear on the query, and only as titles.
  const archived = (await findArchived(db, { places: o.places, query: q, stats, now, vector }).catch(() => []))
    .filter((f) => f.relevant)
    .slice(0, RECALL_ARCHIVED)
    .map((f) => f.entry);
  return { full, titles, archived, bearing: full.filter((e) => bearing.some((b) => b.id === e.id)).map((e) => e.id) };
}
