// Who may change a note, and how the disagreement is kept when one may not. How a note is known orders it: inferred (or
// not said) below checked below user. An agent cannot rewrite or forget a note known better than its own write, and
// what the user said only with the user's words (a verified quote: provenance.ts); a rewrite never makes a note known
// better, except by such a quote. An agent that disagrees saves a note of its own that disputes the other: the two are
// given together, the dispute right after what it disputes (deliver.ts), and nothing the user said is lost.
// And no agent rewrites a note it has not seen as it is now (compare-and-swap): it was given the note's full text since
// its last change, or read it in full with recall or memory_search.
import type { MemoryBasis, MemoryEntry } from '../../shared/memory.ts';
import type { DB } from '../db.ts';
import { blocksOf, noteRef } from './given.ts';
import { isExposed, provenanceSchema } from './provenance.ts';
import { entries, memorySchema } from './store.ts';

/** How much weight a basis has against another's: what was not said counts as inferred. */
export const basisRank = (b: MemoryBasis | undefined): number => (b === 'user' ? 2 : b === 'checked' ? 1 : 0);

/** How a note counts where one note would take another's place: an exposed one below any that is not. */
export const strengthOf = (db: DB, e: MemoryEntry): number => (isExposed(db, e.id) ? -1 : basisRank(e.basis));

/**
 * How a rewritten note is known: "user" when the user's words back the new text; else what it was, or lower when the
 * write says lower. (`claimed`: what the write says, "user" only when verified: an unverified one is "inferred".)
 */
export function rewriteBasis(old: MemoryBasis | undefined, claimed: MemoryBasis | undefined, verified: boolean): MemoryBasis | undefined {
  if (verified) return 'user';
  if (!claimed) return old;
  if (!old) return claimed === 'inferred' ? 'inferred' : undefined;
  return basisRank(claimed) < basisRank(old) ? claimed : old;
}

/** A note this session saved itself and nobody changed since: it may take it back or reword it, whatever it says of it. */
function ownWrite(db: DB, e: MemoryEntry, key: string): boolean {
  if (e.source !== 'agent' || e.session !== key || e.basis === 'user') return false;
  return !!db.prepare("select 1 from memory_history where entry = ? and action = 'added' and source = 'agent' and session = ?").get(e.id, key);
}

/**
 * Why an agent's write may not rewrite or forget this note, or null. `claimed`: the write's basis ("user" only when its
 * quote was verified).
 */
export function refusal(db: DB, e: MemoryEntry, o: { key: string; claimed?: MemoryBasis; verified: boolean; verb: 'rewritten' | 'forgotten' }): string | null {
  const instead = `If you think it is wrong or out of date, keep your view beside it: call remember with your note and disputes: ${e.id}. Both are then given together.`;
  if (o.verified) return null;
  if (e.basis === 'user')
    return `#${e.id} is something the user said, so it is only ${o.verb} on their word: give basis "user" and "quote", their own words from a message they typed in this conversation. ${instead} Nothing was changed.`;
  if (basisRank(o.claimed) >= basisRank(e.basis) || ownWrite(db, e, o.key)) return null;
  return `#${e.id} was checked, and your write ${o.claimed ? `is only ${o.claimed}` : 'does not say how you know it'}: it is only ${o.verb} with basis "checked" (when you saw it hold: a test, a command's output, a file) or on the user's word. ${instead} Nothing was changed.`;
}

// ---- seen as it is now --------------------------------------------------------------------------------------------------

const ready = new WeakSet<DB>();

export function authoritySchema(db: DB) {
  if (ready.has(db)) return;
  memorySchema(db);
  db.exec(`
    -- The notes a session read in full (recall, memory_search, its own writes), and when last.
    create table if not exists memory_reads (key text not null, entry integer not null references memory_entries(id) on delete cascade, at integer not null, primary key (key, entry)) without rowid;
    -- A note that disputes another (a link of its own kind: it sums nothing up).
    create table if not exists memory_disputes (entry integer primary key references memory_entries(id) on delete cascade, target integer not null references memory_entries(id) on delete cascade, at integer not null);
    create index if not exists memory_disputes_target on memory_disputes(target);
  `);
  ready.add(db);
}

/** A session had these notes' full text now. */
export function markRead(db: DB, key: string, ids: number[], at = Date.now()) {
  if (!key || !ids.length) return;
  authoritySchema(db);
  const put = db.prepare('insert into memory_reads (key, entry, at) values (?, ?, ?) on conflict(key, entry) do update set at = max(at, excluded.at)');
  db.transaction(() => ids.forEach((id) => put.run(key, id, at)))();
}

/** Whether a session has seen a note's full text since the note's last change. */
export function seenAsItIs(db: DB, key: string, e: MemoryEntry): boolean {
  authoritySchema(db);
  const at = (db.prepare('select max(at) as at from (select at from memory_given where key = ? and ref = ? union all select at from memory_reads where key = ? and entry = ?)').get(key, noteRef(e.id), key, e.id) as { at: number | null }).at;
  if (at != null && at >= e.updatedAt) return true;
  // A block made again since the note changed holds it as it is, though the session was first given it before.
  const line = e.text.replace(/\s+/g, ' ');
  return blocksOf(db, key).some((b) => b.text.includes(line) && b.text.includes(`#${e.id}`));
}

// ---- disputes -------------------------------------------------------------------------------------------------------------

/** Whether following the disputes from one note (what it disputes, what that one disputes…) reaches another, or is it. */
function disputeReaches(db: DB, from: number, to: number): boolean {
  const next = db.prepare('select target from memory_disputes where entry = ?');
  const seen = new Set<number>();
  for (let id: number | undefined = from; id != null && !seen.has(id); id = (next.get(id) as { target: number } | undefined)?.target) {
    if (id === to) return true;
    seen.add(id);
  }
  return false;
}

/**
 * Keeps that a note disputes another. Refused (false) when it would close a cycle: what is disputed comes first when
 * notes are given, and in a cycle none would.
 */
export function addDispute(db: DB, entry: number, target: number, at = Date.now()): boolean {
  authoritySchema(db);
  if (disputeReaches(db, target, entry)) return false;
  db.prepare('insert or replace into memory_disputes (entry, target, at) values (?, ?, ?)').run(entry, target, at);
  return true;
}

/** The notes these ones dispute (by the disputing note). */
export function disputedBy(db: DB, ids: number[]): Map<number, number> {
  authoritySchema(db);
  const out = new Map<number, number>();
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500);
    const rows = db.prepare(`select entry, target from memory_disputes where entry in (${part.map(() => '?').join(',')})`).all(...part) as { entry: number; target: number }[];
    for (const r of rows) out.set(r.entry, r.target);
  }
  return out;
}

/** The active notes that dispute one, the oldest first. */
export function disputesOf(db: DB, target: number, now = Date.now()): MemoryEntry[] {
  authoritySchema(db);
  const ids = (db.prepare('select entry from memory_disputes where target = ? order by at, entry').all(target) as { entry: number }[]).map((r) => r.entry);
  return entries(db, { ids, live: now, limit: ids.length }).sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
}

/**
 * A list of entries as a lookup shows it: each note followed by its disputes (listed or not), a listed dispute waiting
 * for what it disputes. Every listed entry is in it once, also those of a cycle kept before cycles were refused.
 */
export function withDisputes(db: DB, list: MemoryEntry[], now = Date.now()): MemoryEntry[] {
  const listed = new Set(list.map((e) => e.id));
  const targets = disputedBy(db, [...listed]);
  const out: MemoryEntry[] = [];
  const seen = new Set<number>();
  const add = (e: MemoryEntry) => {
    if (seen.has(e.id)) return;
    seen.add(e.id);
    out.push(e);
    if (e.kind === 'note' || e.kind === 'topic') for (const d of disputesOf(db, e.id, now)) add(d);
  };
  for (const e of list) if (!listed.has(targets.get(e.id) ?? 0)) add(e);
  for (const e of list) add(e);
  return out;
}

/** Whether one of these notes disputes another of them. */
export function anyDispute(db: DB, ids: number[]): boolean {
  return [...disputedBy(db, ids).values()].some((t) => ids.includes(t));
}

/** Notes a summary may take in: not exposed ones (they would lose their quoting), nor a dispute (it would blend into what it disputes). */
export function summable<T extends { id: number }>(db: DB, list: T[]): T[] {
  provenanceSchema(db);
  const disputes = disputedBy(db, list.map((e) => e.id));
  return list.filter((e) => !disputes.has(e.id) && !isExposed(db, e.id));
}
