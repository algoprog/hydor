// What a Hydor subagent starts with: a package made for its brief, instead of the one search by the whole brief that every
// other session gets. A lead agent's brief is long and about several things, and how alike a long text is to a note is
// mostly a matter of its length, so little stands out against it (search.ts: the bar is each note's z-score against the
// bulk for that request). A child also starts with nothing of what its lead was told, and has the lead's rules to keep.
// The package (at most childTuning.notes notes and childTuning.chars characters):
// 1. the places' hard rules, in full (at most childTuning.hard): the rules the user said never or always to;
// 2. what the brief's parts find (paragraphs, else groups of sentences of about childTuning.partChars characters; each
//    searched on its own as a request, the notes that bear on any of them), and the notes the lead was given in this
//    session that bear on the brief (a cosine of memoryTuning.startFloor to a part), best z first;
// no event notes (what happened once is the lead's business), none already in the child's instructions (inject.ts).
import type { MemoryEntry } from '../../shared/memory.ts';
import type { DB } from '../db.ts';
import { embed, requestVector } from './embed.ts';
import { givenRefs, idsOf } from './given.ts';
import { findNotes, memoryTuning, type Found } from './search.ts';
import { entries, inPlaces, placeSql, placesOf, type Place } from './store.ts';
import { triggersSchema } from './triggers.ts';
import { dot, vectorsOf } from './vectors.ts';

/**
 * - hard: most hard rules in the package. notes, chars: its size (with the hard rules).
 * - partChars: the size of a group of sentences when the brief has no paragraphs; paragraphChars: a paragraph longer than
 *   this is split into such groups too; parts: most parts searched; restMs: how long the other parts' vectors are waited for.
 */
export const childTuning = { hard: 3, notes: 5, chars: 2500, partChars: 300, paragraphChars: 600, parts: 6, restMs: 3000 };

/** Groups of sentences of about `size` characters (a sentence is not cut). */
function groupSentences(text: string, size: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const s of text.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean)) {
    if (cur && cur.length + 1 + s.length > size * 1.5) (out.push(cur), (cur = s));
    else cur = cur ? `${cur} ${s}` : s;
    if (cur.length >= size) (out.push(cur), (cur = ''));
  }
  if (cur) out.push(cur);
  return out;
}

/** A brief in parts: its paragraphs, else groups of sentences of about childTuning.partChars characters; at most childTuning.parts. */
export function briefParts(brief: string): string[] {
  const text = brief.replace(/\r/g, '').trim();
  if (!text) return [];
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p.length >= 12);
  const parts = paragraphs.length > 1 ? paragraphs.flatMap((p) => (p.length > childTuning.paragraphChars ? groupSentences(p, childTuning.partChars) : [p])) : groupSentences(text.replace(/\s+/g, ' '), childTuning.partChars);
  return parts.slice(0, childTuning.parts);
}

/** The active notes of these places that have a hard trigger, the most used first. */
function hardRules(db: DB, places: Place[], now: number, limit: number): MemoryEntry[] {
  triggersSchema(db);
  const where = placeSql(places);
  const ids = (
    db
      .prepare(
        `select e.id as id from memory_entries e where e.kind = 'note' and e.status = 'active' and (e.expires_at is null or e.expires_at > ?) and ${where.sql}
         and exists (select 1 from memory_triggers t where t.entry = e.id and t.hard = 1) order by e.uses desc, e.id limit ?`,
      )
      .all(now, ...where.args, limit * 3) as { id: number }[]
  ).map((r) => r.id);
  const got = new Map(entries(db, { ids, live: now, limit: ids.length }).map((e) => [e.id, e]));
  return ids.flatMap((id) => (got.has(id) && got.get(id)!.type !== 'event' ? [got.get(id)!] : [])).slice(0, limit);
}

/**
 * The vectors of the brief's parts: none when search by meaning cannot answer now (the first one waits as a start does),
 * nor when the others are not made within childTuning.restMs (a batch of notes being embedded holds them up: the start is
 * not kept waiting, and searches the whole brief as any session's does).
 */
async function partVectors(db: DB, parts: string[]): Promise<(Float32Array | null)[] | null> {
  const first = await requestVector(db, parts[0]);
  if (!first) return null;
  if (parts.length < 2) return [first];
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), childTuning.restMs);
    timer.unref?.();
  });
  try {
    const rest = await Promise.race([embed(db, parts.slice(1), 'query').catch(() => null), late]);
    if (!rest) return null;
    return [first, ...parts.slice(1).map((_, i) => rest[i] ?? null)];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The package for a Hydor subagent's brief, as the notes (`found`, in the form memoryParts takes: the hard rules, then
 * the best z first, the notes just under the bar last with `near`), or null when there is nothing to search by (no
 * brief, or search by meaning is not answering: the start then searches the whole brief as any session's does).
 * `lead`: the session that started it, whose given notes that bear on the brief come too.
 */
export async function childPackage(db: DB, o: { cwd?: string; lead?: string; brief: string; now?: number }): Promise<{ found: Found[]; hard: number[] } | null> {
  const now = o.now ?? Date.now();
  const places = placesOf({ cwd: o.cwd }).filter((p) => p.scope !== 'session');
  const parts = briefParts(o.brief);
  const vectors = parts.length ? await partVectors(db, parts) : null;
  if (!vectors) return null;
  const hard = hardRules(db, places, now, childTuning.hard);
  const best = new Map<number, Found>();
  const offer = (f: Found) => {
    if (f.entry.type === 'event' || f.entry.kind === 'profile') return;
    const have = best.get(f.entry.id);
    // Standing out beats being near; of two that stand out, the higher z.
    if (!have || (f.relevant && !have.relevant) || (f.relevant === have.relevant && (f.z ?? -Infinity) > (have.z ?? -Infinity))) best.set(f.entry.id, f);
  };
  const lead = o.lead ? entries(db, { ids: idsOf(givenRefs(db, o.lead)), live: now, kinds: ['note', 'topic', 'finding'], limit: 500 }).filter((e) => inPlaces(e, places)) : [];
  const leadVectors = lead.length ? vectorsOf(db, lead.map((e) => e.id)) : new Map<number, Float32Array>();
  for (const [i, part] of parts.entries()) {
    const v = vectors[i];
    if (!v) continue;
    const stats = { n: 0, mean: 0, sd: 0 };
    for (const f of await findNotes(db, { places, query: part, limit: 15, kinds: ['note', 'topic', 'finding'], now, vector: v, unasked: true, stats })) if (f.relevant || f.near) offer(f);
    // What the lead was given that this part is alike enough to (the floor of anything given without asking).
    for (const e of lead) {
      const nv = leadVectors.get(e.id);
      if (!nv) continue;
      const cos = dot(v, nv);
      if (cos < memoryTuning.startFloor) continue;
      const z = stats.sd > 1e-6 ? (cos - stats.mean) / stats.sd : cos * 10;
      offer({ entry: e, score: z, meaning: cos, z, relevant: true });
    }
  }
  const rank = (f: Found) => (f.relevant ? 1 : 0) * 1e6 + (f.z ?? 0);
  const rest = [...best.values()].filter((f) => !hard.some((h) => h.id === f.entry.id)).sort((a, b) => rank(b) - rank(a));
  const found = [...hard.map((entry): Found => ({ entry, score: Infinity, z: Infinity, relevant: true })), ...rest];
  return { found, hard: hard.map((e) => e.id) };
}
