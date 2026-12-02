// What `recall` finds and how much of it it shows: the best RECALL_FULL notes in full, in the search's order; the archived
// notes that bear on the query only as titles, last; a number alone (`#123`) one note in full, archived or not. Only the
// notes shown that bear on the query count as looked up (tools.ts marks them). Showing only the notes that bear on the query
// was tried (December 2026): agents went on to cite notes from every rank of the 25, so a shorter answer hid a third of
// what they used (scripts/memory-eval2, the recall replay).
import type { MemoryEntry } from '../../shared/memory.ts';
import type { DB } from '../db.ts';
import { queryVector } from './embed.ts';
import { findArchived, findNotes } from './search.ts';
import { entries, getEntry, inPlaces, type Place } from './store.ts';
import type { ScanStats } from './vectors.ts';

/** Notes shown in full. */
export const RECALL_FULL = 25;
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
    const latest = o.places.flatMap((p) => entries(db, { scope: p.scope, scopeKey: p.scopeKey, live: now, limit: RECALL_FULL })).sort((x, y) => y.updatedAt - x.updatedAt);
    return { full: latest.slice(0, RECALL_FULL), titles: [], archived: [], bearing: [] };
  }
  const stats: ScanStats = { n: 0, mean: 0, sd: 0 };
  const vector = await queryVector(db, q, { wait: true }).catch(() => null);
  const found = await findNotes(db, { places: o.places, query: q, limit: RECALL_POOL, now, vector, stats });
  const full = found.slice(0, RECALL_FULL).map((f) => f.entry);
  const bearing = found.slice(0, RECALL_FULL).filter((f) => f.relevant).map((f) => f.entry);
  const titles: MemoryEntry[] = [];
  // Archived notes come last, only when they bear on the query, and only as titles.
  const archived = (await findArchived(db, { places: o.places, query: q, stats, now, vector }).catch(() => []))
    .filter((f) => f.relevant)
    .slice(0, RECALL_ARCHIVED)
    .map((f) => f.entry);
  return { full, titles, archived, bearing: full.filter((e) => bearing.some((b) => b.id === e.id)).map((e) => e.id) };
}
