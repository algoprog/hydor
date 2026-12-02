// Finding notes: by their words (the full-text index, ranked by BM25) and, when search by meaning runs, by what
// they mean (vectors.ts). The two lists are joined by rank (reciprocal rank fusion: scores of different kinds
// never have to be compared), then a little weight goes to notes changed or looked up lately and often.
// A note bears on the request only when it stands out from the rest for that request: how alike a request is
// to every note depends mostly on the request (a long brief is alike to all of them, a short question to few),
// so each note's similarity is measured against the mean and spread of the bulk of them for that same request.
// Names written exactly (a file, a function, a flag, a version) are rare among the notes and mean what they say: a
// note holding one the request names bears on it, whatever meaning makes of the rest (exactNames).
import type { MemoryEntry, MemoryKind } from '../../shared/memory.ts';
import type { DB } from '../db.ts';
import { queryVector } from './embed.ts';
import { keyAllHits, keysInUse, keyWordHits } from './keys.ts';
import { actrBoost } from './prior.ts';
import { entries, memorySchema, placeSql, words, type Place } from './store.ts';
import { BYTES, nearest, queryTable, scale, scoreAt, VECTOR_MODEL, type ScanStats } from './vectors.ts';

/**
 * Every number that decides what is found or given without asking, read at call time (never copied into a constant), so
 * the evaluation can vary them.
 * - alphaStart, alphaTurn: how many notes may stand out by chance (zMin) at a session's start, in Custom's block and for
 *   `recall`, and for a later message.
 * - startFloor: the lowest cosine of a note given without asking (start, later messages, Custom's block).
 * - ctxWeight: the share of the message in the vector a later message is searched by (the rest is its conversation).
 * - replyCtxWeight: the same share for a subagent's reply or a finished task's note (1: the conversation is not mixed in).
 * - alphaWiki, wikiFloor: the same two for an article of the project's wiki; alphaSkill: the same bar for a skill.
 * - skillWordsAlone: whether words alone may offer a skill while search by meaning is on (false: it must stand out by
 *   meaning too).
 * Values chosen on the dev set of scripts/memory-eval2 (December 2026); its README has the tables.
 *
 * What was added after (each has an off value, and then delivery is exactly what it was before them: retrieval-test.ts).
 * Shipped on: keys. Shipped as set on the dev set of scripts/memory-eval2 (E4, E6, judged blind): pointers off (5% of the
 * pointer lines pointed at a clearly helpful note, about 67% at an unrelated one), childPackage off (recall 3 of 7 to 7 of 7
 * but unrelated notes per brief 0.88 to 2.40), alphaGlobal 0.3 and unusedOffset 0.5 (fewer unrelated notes, no loss of recall):
 * - pointers, pointerBand, pointerMax: a cheap middle tier (pointers.ts). Notes just under the bar (z within pointerBand of
 *   it, and a cosine of startFloor) and notes that passed but did not fit become one-line pointers `#id · title`, at most
 *   pointerMax a delivery, under "Also possibly related". A pointer is recorded as `p:<id>` and never as given.
 * - gate: 'zmin' (the bar above) or 'bh' (Benjamini–Hochberg: p = 1 − Φ(z) of the notes found, tested at fdrQ among the
 *   n = stats.n notes of the places; the notes it rejects are the ones that bear on the request).
 * - alphaGlobal: alphaStart's counterpart for notes about the user while the session is in a project (the same ratio to
 *   alphaStart applies to alphaTurn); equal to alphaStart it changes nothing.
 * - keys, keyMinSim: "when it applies" keys (keys.ts). A note's meaning score is the best of its text and its keys, the
 *   bulk statistics are those of those per-note bests, a key's words find its note, and a short message holding every
 *   content word of a key finds it. keyMinSim: the lowest cosine between a key the helper wrote and its note.
 * - prior: 'boost' (changed or looked up lately, and often) or 'actr' (ACT-R base-level activation, prior.ts).
 * - unusedOffset: a note given 5 times or more and never used needs this many more standard deviations to be given
 *   without asking (0: none).
 * - explore: the chance that a candidate in the pointer band is shown as a pointer anyway (at most one a delivery); every
 *   candidate considered is logged with its propensity in memory_explore (explore.ts). 0: off.
 * - childPackage: a Hydor subagent's start gets a package searched by its brief in parts (child.ts).
 */
export const memoryTuning = {
  alphaStart: 0.6,
  alphaTurn: 0.4,
  startFloor: 0.25,
  ctxWeight: 0.6,
  alphaWiki: 0.3,
  wikiFloor: 0.3,
  alphaSkill: 0.3,
  skillWordsAlone: false,
  replyCtxWeight: 1,
  pointers: false,
  pointerBand: 1.0,
  pointerMax: 3,
  gate: 'zmin' as 'zmin' | 'bh',
  fdrQ: 0.1,
  alphaGlobal: 0.3,
  keys: true,
  keyMinSim: 0.35,
  prior: 'boost' as 'boost' | 'actr',
  unusedOffset: 0.5,
  explore: 0,
  childPackage: false,
};

/** The lowest stand-out bar, however few notes there are. */
export const Z_LOWEST = 2.0;

/** The standard normal's quantile (Acklam's rational approximation, relative error 1e-9). */
export function normalQuantile(p: number): number {
  if (!(p > 0)) return -Infinity;
  if (!(p < 1)) return Infinity;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const tail = (q: number) => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  if (p < 0.02425) return tail(Math.sqrt(-2 * Math.log(p)));
  if (p > 1 - 0.02425) return -tail(Math.sqrt(-2 * Math.log(1 - p)));
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/**
 * Standard deviations above the bulk that a note among `n` must stand to bear on a request: the bar at which `alpha`
 * notes are expected to pass by chance, Φ⁻¹(1 − alpha / n), at least Z_LOWEST. Chance passes then stay the same however
 * many notes there are (a fixed bar let them grow with n).
 */
export const zMin = (n: number, alpha: number) => Math.max(Z_LOWEST, normalQuantile(1 - alpha / Math.max(1, n)));

/** The standard normal's upper tail, 1 − Φ(z) (Numerical Recipes' erfc, relative error under 1.2e-7 everywhere). */
export function normalSf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.5 * x);
  const r = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  const upper = 0.5 * r;
  return z >= 0 ? upper : 1 - upper;
}

/**
 * The Benjamini–Hochberg procedure: of `p` (p-values, any order) tested among `m` hypotheses (m ≥ p.length: the others
 * were not looked at, and counted as not rejected), the indexes rejected at false discovery rate `q`: the k smallest,
 * k the largest rank with p(k) ≤ k·q/m.
 */
export function bhSelect(p: number[], m: number, q: number): Set<number> {
  const order = p.map((v, i) => i).sort((a, b) => p[a] - p[b] || a - b);
  let k = 0;
  order.forEach((i, r) => {
    if (p[i] <= ((r + 1) * q) / Math.max(m, order.length)) k = r + 1;
  });
  return new Set(order.slice(0, k));
}

/** Reciprocal rank fusion's constant: a list's first gets 1/61, its tenth 1/70. */
const RRF_K = 60;
/**
 * What each list weighs in the fusion. Measured on nine benchmarks (scripts/memory-embeddings/README.md): with
 * mDenseOn, words at a tenth of meaning's weight did best (+0.6 nDCG@10 over meaning alone, better on eight of
 * nine), while equal weights lost 7 points. Without meaning, words are all there is and their weight does not matter.
 */
const W_WORDS = 0.1;
const W_MEANING = 1;
/** Cosine similarity below which a note is not taken as being about the query when there are too few notes to
 * judge what stands out (mDenseOn, query against note: notes a request bore on measured 0.24 to 0.55, ones it did
 * not 0.15 to 0.26, "thanks" 0.40). */
export const MIN_SIMILARITY = 0.3;
/** Below this a note is not offered by meaning at all. */
const FLOOR = 0.15;
/**
 * Standard deviations above the bulk of the request's similarities to all notes (the best 5% left out: vectors.ts
 * bulkStats) that make a note bear on it, and the fewest notes that judgment needs. Measured on 88 notes of a real
 * project and the first messages of its last 40 sessions, 20 of them judged by hand (2026-11-08): the mean ran from
 * 0.20 (a short question) to 0.44 (a long brief). A fixed 0.3, the best 10, took 180 notes for those 20, 19% of them
 * bearing on the request; at 2.6 it takes 23, 87% bearing on it, with 54% of those judged to bear found (the rest
 * are in the index, a look-up away), and none for a question about nothing kept (things to do in a city).
 * Measured again on 782 messages of 242 sessions in two repositories, 42 judged by hand (scripts/memory-eval,
 * 2026-11-17): 2.3 gives 1.7 notes a first message instead of 1.0, nothing at all for 22% of them instead of 39%,
 * and finds 43% of the judged-helpful notes instead of 24% at no loss of precision (42% against 36%); at 2.0 the
 * notes it adds help about as often as chance.
 * That fixed bar is now zMin(n, memoryTuning.alphaStart): 2.33 at 60 notes (as 2.3 was), 3.04 at 500. Z_MIN is the old
 * value, for the evaluation's replays.
 */
export const Z_MIN = 2.3;
/** Fewest notes of the places for the stand-out test; below it MIN_SIMILARITY decides. */
export const Z_NOTES = 12;
/** At most this much is added for being recent (changed or looked up within months) and for being looked up often. */
const FRESH = 0.3;
const OFTEN = 0.2;
const FRESH_DAYS = 90;

/**
 * Exact names in a request: paths and file names, camelCase or PascalCase with an inner capital, snake_case or
 * kebab-case of two parts or more, letters mixed with digits (v0.62.0), flags (--resume). At least EXACT_MIN_LEN
 * characters. A name that at most max(EXACT_DF_MIN, EXACT_DF_SHARE of the notes) notes of the places hold makes those
 * notes bear on the request (at most EXACT_MAX_NOTES of them a request), fused as a third list of weight W_EXACT.
 */
export const EXACT_MIN_LEN = 3;
export const EXACT_DF_MIN = 2;
export const EXACT_DF_SHARE = 0.01;
export const EXACT_MAX_NOTES = 3;
export const W_EXACT = 1;

/**
 * Words written with a hyphen that are plain English, not names: the evaluation (scripts/memory-eval) found most of
 * the rule's misses were such words ("built-in" alone was five of eleven).
 */
const PLAIN_JOINED = new Set(
  'built-in follow-up set-up setup sign-in sign-up log-in opt-in opt-out up-to-date real-time so-called e-mail re-run well-known long-term short-term one-off day-to-day end-to-end step-by-step read-only high-level low-level self-hosted open-source third-party full-text first-class in-app on-screen check-in add-on plug-in drop-down pop-up time-out hand-off right-click double-click non-empty two-step all-in-one'.split(' '),
);

/** The exact names in a text (identifier-like tokens), each once. */
export function exactNames(text: string): string[] {
  const out = new Set<string>();
  for (const raw of text.split(/[\s,;:!?()[\]{}<>"'`“”‘’=|*]+/)) {
    const t = raw.replace(/^[.#@]+|[.]+$/g, '');
    if (t.length < EXACT_MIN_LEN || t.length > 120) continue;
    const flag = /^--?[a-z][\w-]*$/i.test(t);
    const pathLike = /[\w.-]\/[\w.-]/.test(t) || /^[\w-]{2,}\.[a-z][a-z0-9]{0,4}$/i.test(t);
    const camel = /^[a-z]+[A-Z][A-Za-z0-9]*$/.test(t) || /^[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*$/.test(t);
    const joined = /^[A-Za-z0-9]+(?:[_-][A-Za-z0-9]+)+$/.test(t) && !PLAIN_JOINED.has(t.toLowerCase());
    const mixed = /[A-Za-z]/.test(t) && /\d/.test(t) && /^[\w.-]+$/.test(t);
    if (flag || pathLike || camel || joined || mixed) out.add(t);
  }
  return [...out].slice(0, 12);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The notes (ids, the most needed first) holding a request's rare exact names, at most EXACT_MAX_NOTES. */
export function exactHits(db: DB, places: Place[] | 'all', query: string, o: { now: number; kinds?: MemoryKind[] }): number[] {
  const names = exactNames(query);
  if (!names.length) return [];
  memorySchema(db);
  const where = placeSql(places);
  const kinds = o.kinds ? `and e.kind in (${o.kinds.map(() => '?').join(',')})` : '';
  const live = `e.status = 'active' and (e.expires_at is null or e.expires_at > ?) and ${where.sql} ${kinds}`;
  const args = [o.now, ...where.args, ...(o.kinds ?? [])];
  const total = (db.prepare(`select count(*) as n from memory_entries e where ${live}`).get(...args) as { n: number }).n;
  const most = Math.max(EXACT_DF_MIN, Math.floor(total * EXACT_DF_SHARE));
  const out: number[] = [];
  for (const name of names) {
    const cap = most * 4 + 10;
    const rows = db
      .prepare(`select e.id as id, e.text as text from memory_entries e where ${live} and instr(lower(e.text), lower(?)) > 0 order by e.uses desc, e.hits desc, e.updated_at desc limit ?`)
      .all(...args, name, cap) as { id: number; text: string }[];
    // The name whole, as written (case aside): store.ts is not in restore.ts.
    const re = new RegExp(`(?<![\\w.-])${escapeRe(name)}(?![\\w-])`, 'i');
    const holding = rows.filter((r) => re.test(r.text));
    // Held by too many to tell them apart (or by more than were read: then surely too many).
    if (!holding.length || holding.length > most || rows.length >= cap) continue;
    for (const r of holding) if (!out.includes(r.id) && out.length < EXACT_MAX_NOTES) out.push(r.id);
    if (out.length >= EXACT_MAX_NOTES) break;
  }
  return out;
}

/** A text's words as an FTS5 query: any of them, and a longer one by its start too (deploy… finds deployment). */
export function anyWords(text: string): string | null {
  const ws = words(text).slice(0, 32);
  if (!ws.length) return null;
  return ws.map((w) => (w.length > 5 ? `("${w}" OR "${w.slice(0, Math.max(5, w.length - 2))}"*)` : `"${w}"`)).join(' OR ');
}

/** Every word of a text as an FTS5 query, the last one by its start (as someone types). */
export function allWords(text: string): string | null {
  const ws = words(text).slice(0, 12);
  if (!ws.length) return null;
  return ws.map((w, i) => `"${w}"${i === ws.length - 1 ? '*' : ''}`).join(' ');
}

/** Ids of the notes matching an FTS5 query in the places, best first. */
export function wordHits(db: DB, places: Place[] | 'all', fts: string, o: { limit: number; now: number; kinds?: MemoryKind[] }): number[] {
  memorySchema(db);
  const where = placeSql(places);
  const kinds = o.kinds ? `and e.kind in (${o.kinds.map(() => '?').join(',')})` : '';
  try {
    return (
      db
        .prepare(
          `select e.id as id from memory_fts join memory_entries e on e.id = memory_fts.rowid
           where memory_fts match ? and e.status = 'active' and (e.expires_at is null or e.expires_at > ?) and ${where.sql} ${kinds}
           order by bm25(memory_fts) limit ?`,
        )
        .all(fts, o.now, ...where.args, ...(o.kinds ?? []), o.limit) as { id: number }[]
    ).map((r) => r.id);
  } catch {
    return [];
  }
}

/** Entries that are archived (kept, but not delivered): the ones in these places that a query bears on, best first. */
export async function findArchived(
  db: DB,
  o: { places: Place[] | 'all'; query: string; stats: ScanStats; vector?: Float32Array | null; limit?: number; now?: number },
): Promise<Found[]> {
  memorySchema(db);
  const now = o.now ?? Date.now();
  const where = placeSql(o.places);
  const hits = new Map<number, { rank?: number; meaning?: number }>();
  const fts = anyWords(o.query);
  if (fts) {
    try {
      const rows = db
        .prepare(
          `select e.id as id from memory_fts join memory_entries e on e.id = memory_fts.rowid
           where memory_fts match ? and e.status = 'archived' and ${where.sql} order by bm25(memory_fts) limit 50`,
        )
        .all(fts, ...where.args) as { id: number }[];
      rows.forEach((r, i) => hits.set(r.id, { rank: i }));
    } catch {
      // A query FTS cannot read: by meaning alone.
    }
  }
  if (o.vector) {
    const t = queryTable(o.vector);
    const rows = db
      .prepare(`select e.id as id, v.code as code from memory_vectors v join memory_entries e on e.id = v.entry where e.status = 'archived' and v.model = ? and ${where.sql}`)
      .all(VECTOR_MODEL, ...where.args) as { id: number; code: Buffer }[];
    for (const r of rows) {
      if (r.code.length !== BYTES) continue;
      const sim = scoreAt(t, r.code, 0) * scale(r.code, 0);
      if (sim < FLOOR) continue;
      hits.set(r.id, { ...(hits.get(r.id) ?? {}), meaning: sim });
    }
  }
  if (!hits.size) return [];
  const out: Found[] = [];
  for (const e of entries(db, { ids: [...hits.keys()], status: 'all', live: now, limit: hits.size })) {
    if ((e.status as string) !== 'archived') continue;
    const h = hits.get(e.id)!;
    // The bar is the active notes' (their bulk is how alike the query is to what is kept); by words alone, the best five.
    const b = h.meaning != null ? bears(h.meaning, o.stats) : { relevant: !o.vector && (h.rank ?? 99) < 5 };
    out.push({ entry: e, score: h.meaning ?? 0, wordRank: h.rank, meaning: h.meaning, z: b.z, relevant: b.relevant });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, o.limit ?? 20);
}

export interface Found {
  entry: MemoryEntry;
  score: number;
  /** Found by its words (the rank in that list), by its meaning (the similarity), or both. */
  wordRank?: number;
  meaning?: number;
  /** How far its similarity stands above the request's mean to all notes, in standard deviations. */
  z?: number;
  /** Bears on the query: it stands out in meaning, or is among the best by words when meaning is not at hand, or it
   * holds a rare exact name the query writes. */
  relevant: boolean;
  /** It holds a rare exact name the query writes (exactHits). */
  exact?: boolean;
  /** It does not bear on the query, but just under the bar (z within memoryTuning.pointerBand of it, a cosine of
   * startFloor): a candidate for a pointer (pointers.ts). Only set when asked for what is given without asking, and
   * only while pointers or explore are on. */
  near?: boolean;
  /** Its meaning score came from one of its keys rather than its text (keys.ts). */
  byKey?: boolean;
  /** A short message holds every content word of one of its keys (keys.ts keyAllHits). */
  keyHit?: boolean;
}

/**
 * A little more for notes changed or looked up lately, and looked up often. Being given at the start does not
 * count: the ranking itself picked those, and counting it would keep picking the same ones. With memoryTuning.prior
 * 'actr' it is ACT-R's activation instead (prior.ts).
 */
export function boost(e: MemoryEntry, now: number): number {
  if (memoryTuning.prior === 'actr') return actrBoost(e, now);
  const last = Math.max(e.updatedAt, e.hitAt ?? 0);
  const fresh = Math.exp(-Math.max(0, now - last) / (FRESH_DAYS * 86400_000));
  const often = Math.min(1, Math.log2(1 + e.hits) / 6);
  return 1 + FRESH * fresh + OFTEN * often;
}

/**
 * Whether a similarity bears on the request, given how alike the request is to every note: its z-score against the bulk
 * must reach zMin(stats.n, alpha) (alpha: memoryTuning.alphaStart unless given).
 */
export function bears(sim: number, stats: ScanStats, alpha = memoryTuning.alphaStart): { relevant: boolean; z?: number } {
  if (stats.n < Z_NOTES || stats.sd <= 1e-6) return { relevant: sim >= MIN_SIMILARITY };
  const z = (sim - stats.mean) / stats.sd;
  return { relevant: z >= zMin(stats.n, alpha), z };
}

/** A note given this often and never used is held to a higher bar (memoryTuning.unusedOffset). */
export const UNUSED_GIVEN = 5;

/** How a request's notes are judged: which of those found bear on it (and which are just under), by the gate. */
interface Judged {
  relevant: boolean;
  z?: number;
  near?: boolean;
}

/**
 * The gate: which of the notes found by meaning bear on the request. `rows` are the notes with their similarity,
 * `share` the part of alpha the note's place gets (alphaGlobal's share for the user's notes in a project), `unused` the notes held to a higher bar. 'zmin': the note's
 * z reaches zMin(n, alpha). 'bh': Benjamini–Hochberg at memoryTuning.fdrQ over the n notes of the places, p = 1 − Φ(z),
 * a note with a smaller alpha (alphaGlobal) tested at its p divided by its share (weighted BH). `bar` is the z a note
 * must reach (the least z of the notes rejected, or the strictest threshold when none was); notes within pointerBand
 * under it are `near`.
 */
export function judge(rows: { id: number; sim: number; share: number; unused: boolean }[], stats: ScanStats, o: { alpha: number; near: boolean; floor?: number }): Map<number, Judged> {
  const out = new Map<number, Judged>();
  const offset = memoryTuning.unusedOffset;
  if (stats.n < Z_NOTES || stats.sd <= 1e-6) {
    for (const r of rows) out.set(r.id, { relevant: r.sim >= MIN_SIMILARITY });
    return out;
  }
  const zs = rows.map((r) => (r.sim - stats.mean) / stats.sd);
  let bars: number[];
  let passes: boolean[];
  if (memoryTuning.gate === 'bh') {
    const q = memoryTuning.fdrQ;
    const set = bhSelect(
      zs.map((z, i) => normalSf(z) / Math.max(1e-9, rows[i].share)),
      stats.n,
      q,
    );
    // The bar every note shares: the least z rejected, else the strictest threshold (the best p at q/n).
    const least = set.size ? Math.min(...[...set].map((i) => zs[i])) : normalQuantile(1 - q / Math.max(1, stats.n));
    bars = zs.map(() => least);
    passes = zs.map((z, i) => set.has(i));
  } else {
    bars = rows.map((r) => zMin(stats.n, o.alpha * r.share));
    passes = zs.map((z, i) => z >= bars[i]);
  }
  rows.forEach((r, i) => {
    const bar = bars[i] + (r.unused ? offset : 0);
    const relevant = passes[i] && zs[i] >= bar;
    const near = o.near && !relevant && zs[i] >= bar - memoryTuning.pointerBand && zs[i] < bar && (o.floor == null || r.sim >= o.floor);
    out.set(r.id, { relevant, z: zs[i], ...(near ? { near: true } : {}) });
  });
  return out;
}

/** Ranks of two lists of ids joined: the first of each, then the second of each…, an id once, the first list's first. */
function interleave(a: number[], b: number[]): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    for (const id of [a[i], b[i]]) if (id != null && !seen.has(id)) (seen.add(id), out.push(id));
  return out;
}

/**
 * Notes about a query in the places (or all), best first. Meaning is used when its worker answers now
 * (with `wait`, it is started for this); `vector` gives the query's vector instead. `mode` "all" asks
 * for every word (a search box); otherwise any word counts and ranking sorts them out. `alpha` is the stand-out bar's
 * (memoryTuning.alphaStart); `unasked` is for what is given without asking: a note then also needs a cosine of at least
 * memoryTuning.startFloor (an exact name still passes). `stats`, given, is filled with how alike the query is to the notes.
 * With memoryTuning.keys the notes' keys (keys.ts) count: a key's words find its note, its vector can be the note's
 * meaning score, and a short message with all the content words of a key finds the note.
 */
export async function findNotes(
  db: DB,
  o: { places: Place[] | 'all'; query: string; limit?: number; kinds?: MemoryKind[]; now?: number; mode?: 'any' | 'all'; wait?: boolean; vector?: Float32Array | null; alpha?: number; unasked?: boolean; stats?: ScanStats },
): Promise<Found[]> {
  const now = o.now ?? Date.now();
  const limit = o.limit ?? 20;
  const pool = Math.max(50, limit * 3);
  const tuning = memoryTuning;
  const useKeys = tuning.keys && keysInUse(db);
  const fts = (o.mode === 'all' ? allWords : anyWords)(o.query);
  const byNoteWords = fts ? wordHits(db, o.places, fts, { limit: pool, now, kinds: o.kinds }) : [];
  const byWords = useKeys && fts ? interleave(byNoteWords, keyWordHits(db, o.places, fts, { limit, now, kinds: o.kinds })) : byNoteWords;
  const vec = o.vector !== undefined ? o.vector : o.query.trim() ? await queryVector(db, o.query, { wait: o.wait }) : null;
  const stats: ScanStats = { n: 0, mean: 0, sd: 0 };
  const byMeaning = vec ? nearest(db, o.places, vec, { k: pool, min: FLOOR, now, stats, keys: useKeys }) : [];
  if (o.stats) Object.assign(o.stats, stats);
  const byName = exactHits(db, o.places, o.query, { now, kinds: o.kinds });
  const byKeyAll = useKeys ? keyAllHits(db, o.places, o.query, { now, kinds: o.kinds }) : [];
  const fused = new Map<number, { rrf: number; wordRank?: number; meaning?: number; exact?: boolean; byKey?: boolean; keyHit?: boolean }>();
  byWords.forEach((id, i) => fused.set(id, { rrf: W_WORDS / (RRF_K + i + 1), wordRank: i }));
  byMeaning.forEach((h, i) => {
    const f = fused.get(h.id) ?? { rrf: 0 };
    f.rrf += W_MEANING / (RRF_K + i + 1);
    f.meaning = h.score;
    if (h.byKey) f.byKey = true;
    fused.set(h.id, f);
  });
  byName.forEach((id, i) => {
    const f = fused.get(id) ?? { rrf: 0 };
    f.rrf += W_EXACT / (RRF_K + i + 1);
    f.exact = true;
    fused.set(id, f);
  });
  byKeyAll.forEach((id, i) => {
    const f = fused.get(id) ?? { rrf: 0 };
    f.rrf += W_EXACT / (RRF_K + i + 1);
    f.keyHit = true;
    fused.set(id, f);
  });
  if (!fused.size) return [];
  const list = entries(db, { ids: [...fused.keys()], live: now, kinds: o.kinds, limit: fused.size });
  // Notes about the user, while the session is in a project, have a bar of their own (alphaGlobal): its share of alphaStart.
  const inProject = Array.isArray(o.places) && o.places.some((p) => p.scope === 'repo');
  const alpha = o.alpha ?? tuning.alphaStart;
  const globalShare = tuning.alphaStart > 0 ? tuning.alphaGlobal / tuning.alphaStart : 1;
  const judged = judge(
    list.filter((e) => fused.get(e.id)!.meaning != null).map((e) => ({ id: e.id, sim: fused.get(e.id)!.meaning!, share: inProject && e.scope === 'global' ? globalShare : 1, unused: !!o.unasked && tuning.unusedOffset > 0 && e.given >= UNUSED_GIVEN && e.uses === 0 })),
    stats,
    { alpha, near: !!o.unasked && (tuning.pointers || tuning.explore > 0), floor: tuning.startFloor },
  );
  const found: Found[] = [];
  for (const e of list) {
    const f = fused.get(e.id)!;
    const b: Judged = f.meaning != null ? judged.get(e.id)! : { relevant: !vec && (f.wordRank ?? 99) < 5 };
    // What is given without asking also needs a cosine of its own: how many notes there are decides the bar, not this.
    if (o.unasked && b.relevant && f.meaning != null && f.meaning < tuning.startFloor && !f.exact && !f.keyHit) b.relevant = false;
    found.push({
      entry: e,
      score: f.rrf * boost(e, now),
      wordRank: f.wordRank,
      meaning: f.meaning,
      z: b.z,
      relevant: b.relevant || !!f.exact || !!f.keyHit,
      ...(f.exact ? { exact: true } : {}),
      ...(b.near && !f.exact && !f.keyHit ? { near: true } : {}),
      ...(f.byKey ? { byKey: true } : {}),
      ...(f.keyHit ? { keyHit: true } : {}),
    });
  }
  return found.sort((a, b) => b.score - a.score || b.entry.updatedAt - a.entry.updatedAt).slice(0, limit);
}
