// The words the person kept as they typed them (Esc on a fix): never offered as a typo again. Kept in the database (kv,
// "suggest.kept") as a JSON list of lower-case words, newest last, at most SUGGEST_KEPT_MAX (the oldest go).
import { SUGGEST_KEPT_MAX } from '../../shared/suggest.ts';
import { HttpError } from '../auth.ts';
import { kvGet, kvSet, type DB } from '../db.ts';

export const KEPT_KEY = 'suggest.kept';

/** The word as it is compared and kept: NFC, lower case. */
export const keptForm = (w: string) => w.normalize('NFC').toLowerCase();

/** A word to keep, checked: letters, marks and apostrophes only, 1 to 64 characters (after trimming); NFC and lower case. */
export function cleanWord(v: unknown): string {
  const w = typeof v === 'string' ? v.trim().normalize('NFC') : '';
  if (!w || [...w].length > 64 || !/^[\p{L}\p{M}'’ʼ]+$/u.test(w)) throw new HttpError(400, 'word: one word');
  return keptForm(w);
}

/** The kept words, oldest first; a damaged value reads as none. */
export function readKept(db: DB): string[] {
  try {
    const raw = kvGet(db, KEPT_KEY);
    const v = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(v)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const x of v) {
      if (typeof x !== 'string' || !x) continue;
      const w = keptForm(x);
      if (seen.has(w)) continue;
      seen.add(w);
      out.push(w);
    }
    return out.slice(-SUGGEST_KEPT_MAX);
  } catch {
    return [];
  }
}

/** Keeps a word (already clean): at the end of the list, once; the oldest go past the most. Returns how many are kept now. */
export function addKept(db: DB, word: string): number {
  const w = keptForm(word);
  const list = readKept(db).filter((x) => x !== w);
  list.push(w);
  const out = list.slice(-SUGGEST_KEPT_MAX);
  kvSet(db, KEPT_KEY, JSON.stringify(out));
  return out.length;
}

/** Forgets them all. */
export function resetKept(db: DB): void {
  kvSet(db, KEPT_KEY, JSON.stringify([]));
}
