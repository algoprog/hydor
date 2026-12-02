// The middle tier of what memory gives without asking: a one-line pointer `#id · title` to a note that nearly bore on the
// request, or bore on it and did not fit, under "Also possibly related (recall #id for the full note):". Full notes need
// the request to stand out clearly, so a note a little under the bar is left out and a good question never meets it; a
// line costs an agent a few tokens and lets it recall the note when it looks useful. Which notes:
// 1. the ones that passed the bar and were left out for room (the budget of items or characters), best first;
// 2. the ones just under it (z within memoryTuning.pointerBand of the bar, a cosine of startFloor: search.ts `near`), best
//    first, or, with memoryTuning.explore > 0, one of them by a logged draw (explore.ts) instead.
// At most memoryTuning.pointerMax, none already in view, none whose topic is given, none already pointed to in this
// session. A pointer is recorded as `p:<id>` in what the session was given and never counts as the note given or seen:
// it is not marked given and does not stand in for the note's full text (given.ts).
import type { MemoryEntry } from '../../shared/memory.ts';
import type { DB } from '../db.ts';
import { draw, logExplore } from './explore.ts';
import { givenRefs, POINTER_HEAD, pointerIdsIn, pointerIdsOf, pointerRef } from './given.ts';
import { isExposed } from './provenance.ts';
import { memoryTuning, type Found } from './search.ts';
import { parentsOf, titleOf } from './store.ts';

export { POINTER_HEAD, pointerIdsIn, pointerIdsOf, pointerRef };
/** The longest a pointer's title is. */
const TITLE_CHARS = 80;

/** One pointer: its number and title. */
export const pointerLine = (e: MemoryEntry) => {
  const t = titleOf(e).replace(/\s+/g, ' ');
  return `#${e.id} · ${t.length > TITLE_CHARS ? `${t.slice(0, TITLE_CHARS - 1).trimEnd()}…` : t}`;
};

export interface Pointers {
  lines: string[];
  ids: number[];
}

/**
 * The pointers for a delivery. `passed`: the notes that passed the bar and were left out (best first); `near`: those just
 * under it (search.ts Found.near, best first); `skip`: what is in view or given in full now; `room`: characters left
 * (the head counts); `max`: at most this many (a smaller class gets fewer). `key`: the session ('' for none), whose
 * earlier pointers are not repeated and whose draws are logged. With explore on, the near notes are drawn, not listed.
 */
export function choosePointers(db: DB, o: { key?: string; passed: MemoryEntry[]; near: Found[]; skip: Set<number>; room: number; max?: number; now?: number }): Pointers {
  const t = memoryTuning;
  const none: Pointers = { lines: [], ids: [] };
  if (!(t.pointers || t.explore > 0)) return none;
  const cap = Math.min(t.pointerMax, o.max ?? Infinity);
  if (cap <= 0) return none;
  const before = o.key ? new Set(pointerIdsOf(givenRefs(db, o.key))) : new Set<number>();
  // (A note saved after reading outside data is only ever given whole, as quoted material: a pointer's title would not be.)
  const usable = (e: MemoryEntry) => !o.skip.has(e.id) && !before.has(e.id) && !isExposed(db, e.id) && !parentsOf(db, e.id).some((p) => o.skip.has(p));
  const seen = new Set<number>();
  const fresh = (e: MemoryEntry) => usable(e) && !seen.has(e.id) && (seen.add(e.id), true);
  const passed = t.pointers ? o.passed.filter(fresh) : [];
  const near = o.near.filter((f) => f.entry.kind !== 'profile').filter((f) => (passed.some((e) => e.id === f.entry.id) ? false : usable(f.entry))).filter((f, i, all) => all.findIndex((x) => x.entry.id === f.entry.id) === i);
  let chosen: MemoryEntry[];
  let draws: ReturnType<typeof draw> = [];
  if (t.explore > 0) {
    // The draw first (the note it shows is one of the cap), then what passed fills the rest.
    draws = draw(near.map((f) => ({ entry: f.entry.id, z: f.z })), t.explore);
    const shown = near.filter((f, i) => draws[i].shown).map((f) => f.entry);
    chosen = [...passed.slice(0, Math.max(0, cap - shown.length)), ...shown];
  } else chosen = [...passed, ...near.map((f) => f.entry).filter(fresh)].slice(0, cap);
  const lines: string[] = [];
  const ids: number[] = [];
  let room = o.room - POINTER_HEAD.length - 1;
  for (const e of chosen) {
    const l = pointerLine(e);
    if (l.length + 1 > room) continue;
    lines.push(l);
    ids.push(e.id);
    room -= l.length + 1;
  }
  if (draws.length) {
    const got = new Set(ids);
    logExplore(db, o.key ?? '', draws.map((d) => ({ ...d, shown: got.has(d.entry) })), o.now ?? Date.now());
  }
  return lines.length ? { lines: [POINTER_HEAD, ...lines], ids } : none;
}
