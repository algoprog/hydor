// Vectors for search by meaning. Each note's embedding (MODEL, DIM numbers of unit length) is kept in a few
// bits a number, on levels fitted once per dimension to texts in the model's nine languages (codebook.ts,
// made by scripts/memory-embeddings): 384 bytes a note at 4 bits. A query stays in full precision, and its
// score against a note is the sum, over the note's bytes, of a table made once per query: a scan reads
// each note's bytes once and adds them up. The vectors live in the database; each place's are also kept in
// memory while the budget all search indexes share allows (ram.ts: it follows the computer's memory and how
// much is free now); a place that does not fit, or any while memory is short, is read from the database
// each time it is scanned, so millions of notes never have to fit in memory. The vectors may also be those of Crowler,
// an app that lends its model (server/crowler): a set of its own, with its own levels (two-sets.ts, useVectorSet).
import type { DB } from '../db.ts';
import { CODEBOOK } from './codebook.ts';
import { keep, release, searchBudget, used, type Kept } from './ram.ts';
import { memorySchema, onEntriesChanged, placeKey, placeSql, type Place } from './store.ts';
import { keepVector, OWN_MODEL, roomForBoth } from './two-sets.ts';

export const MODEL = CODEBOOK.model;
export const DIM = CODEBOOK.dim;
const BITS = CODEBOOK.bits;
const K = 1 << BITS;
/** Bytes a note. */
export const BYTES = (DIM * BITS) / 8;
// The keys' scan reads rows eight bytes at a time.
if (BYTES % 8 !== 0) throw new Error('memory codebook: a vector must be a whole number of eight bytes');

/** Vectors that can be compared with each other: the name each of them says, and the levels its numbers are kept on (DIM x K, each dimension's rising). */
export interface VectorSet {
  name: string;
  levels: Float32Array;
  /** The midpoints between neighbouring levels: a number's code is how many of its dimension's it is above. */
  cuts: Float32Array;
  /**
   * How much further what a query is about stands out from the rest than with the app's own model (1): the bulk's spread
   * is widened by it (bulkStats), so that what stands out does so by the same measure with either.
   */
  spread: number;
}

export function vectorSet(name: string, levels: Float32Array, spread = 1): VectorSet {
  if (levels.length !== DIM * K) throw new Error('memory codebook: wrong size');
  const cuts = new Float32Array(DIM * (K - 1));
  for (let d = 0; d < DIM; d++) for (let k = 0; k < K - 1; k++) cuts[d * (K - 1) + k] = (levels[d * K + k] + levels[d * K + k + 1]) / 2;
  return { name, levels, cuts, spread };
}

/** The app's own model's vectors. */
let own = vectorSet(OWN_MODEL, new Float32Array(Uint8Array.from(Buffer.from(CODEBOOK.levels, 'base64')).buffer));
/** The set in use. */
let set = own;
/** What each stored vector in use says it was made with; it changes when another set comes into use, so it is read each time. */
export let VECTOR_MODEL = set.name;
// What each value of each byte adds to a stored vector's squared length, to divide scores by its length.
const squares = queryTable(new Float32Array(DIM), true);

function take(next: VectorSet) {
  set = next;
  VECTOR_MODEL = set.name;
  squares.set(queryTable(new Float32Array(DIM), true));
}

const setHeard = new Set<(db: DB) => void>();
/** Hears that another set came into use: what was kept in memory of the one before must go. */
export const onVectorSet = (fn: (db: DB) => void) => void setHeard.add(fn);

/** Works with this set from now on (null: the app's own). Its stored vectors must be in their place (two-sets.ts, bringIn). */
export function useVectorSet(db: DB, next: VectorSet | null) {
  take(next ?? own);
  forget(db);
  for (const fn of setHeard) fn(db);
}

/** For tests: the levels of the app's own set now, to put back after setting others. */
export const codebookForTests = () => own.levels.slice();

/** For tests: other levels (DIM x K, each dimension's rising), for made-up vectors unlike the model's. */
export function setCodebookForTests(next: Float32Array) {
  own = vectorSet(OWN_MODEL, next.slice());
  take(own);
}

/** A unit vector in BITS bits a number, on the levels of its set. */
export function quantize(v: ArrayLike<number>, of: VectorSet = set): Uint8Array {
  const { cuts } = of;
  const out = new Uint8Array(BYTES);
  for (let d = 0; d < DIM; d++) {
    const c = d * (K - 1);
    let lo = 0;
    let hi = K - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (v[d] > cuts[c + m]) lo = m + 1;
      else hi = m;
    }
    if (BITS === 8) out[d] = lo;
    else out[d >> 1] |= d & 1 ? lo << 4 : lo;
  }
  return out;
}

/** A stored vector back as numbers (each dimension's level, scaled to length 1 when the codebook says so). */
export function dequantize(code: Uint8Array, off = 0): Float32Array {
  const { levels } = set;
  const v = new Float32Array(DIM);
  for (let d = 0; d < DIM; d++) {
    const c = BITS === 8 ? code[off + d] : d & 1 ? code[off + (d >> 1)] >> 4 : code[off + (d >> 1)] & 15;
    v[d] = levels[d * K + c];
  }
  const k = scale(code, off);
  if (k !== 1) for (let d = 0; d < DIM; d++) v[d] *= k;
  return v;
}

/** For one query: what each value of each of a note's bytes adds to its score (`square`: to its squared length). */
export function queryTable(q: ArrayLike<number>, square = false): Float32Array {
  const { levels } = set;
  const t = new Float32Array(BYTES * 256);
  const f = (d: number, c: number) => (square ? levels[d * K + c] ** 2 : q[d] * levels[d * K + c]);
  if (BITS === 8) {
    for (let d = 0; d < DIM; d++) for (let c = 0; c < 256; c++) t[d * 256 + c] = f(d, c);
    return t;
  }
  for (let j = 0; j < BYTES; j++) {
    const a = 2 * j;
    const base = j * 256;
    for (let h = 0; h < 16; h++) {
      const vb = f(a + 1, h);
      for (let l = 0; l < 16; l++) t[base + (h << 4) + l] = f(a, l) + vb;
    }
  }
  return t;
}

/** What a stored vector's score is multiplied by: one over its length, when the codebook says so. */
export const scale = (codes: Uint8Array, off: number) => (CODEBOOK.renorm ? 1 / Math.sqrt(scoreAt(squares, codes, off)) : 1);

/** A note's score for the query whose table `t` is: the dot product with its stored vector. */
export function scoreAt(t: Float32Array, codes: Uint8Array, off: number): number {
  let s = 0;
  for (let j = 0, base = 0; j < BYTES; j++, base += 256) s += t[base + codes[off + j]];
  return s;
}

/**
 * How the notes' keys are scanned (nearest, with keys). A note's score is the best of its vector and its keys' (all scored
 * exactly), and how alike the request is to the notes is that of those per-note bests. Scoring every key costs as much
 * again for each key a note has, so a place with more than `exactRows` key vectors is scanned in two stages instead:
 * - every key on its first `prefixShare` of the dimensions (scaled up), the best `shortlist`·k of those rescored in full,
 *   so a key can only be missed when its note's own score and the partial score of the key both leave it out;
 * - the bulk statistics from `sample` notes spread evenly through the place, scored in full with all their keys (the
 *   number of notes counted is still all of them).
 */
export const keyScanTuning = { exactRows: 4000, prefixShare: 1 / 12, shortlist: 6, sample: 150 };

/**
 * The score of the first `bytes` bytes (a multiple of 8) of a row, eight at a time: the keys' scan, which reads a lot of
 * rows (scoreAt's sum, added in another order).
 */
function scorePrefix(t: Float32Array, codes: Uint8Array, off: number, bytes: number): number {
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  let s4 = 0;
  let s5 = 0;
  let s6 = 0;
  let s7 = 0;
  for (let j = 0, base = 0; j < bytes; j += 8, base += 2048) {
    const o = off + j;
    s0 += t[base + codes[o]];
    s1 += t[base + 256 + codes[o + 1]];
    s2 += t[base + 512 + codes[o + 2]];
    s3 += t[base + 768 + codes[o + 3]];
    s4 += t[base + 1024 + codes[o + 4]];
    s5 += t[base + 1280 + codes[o + 5]];
    s6 += t[base + 1536 + codes[o + 6]];
    s7 += t[base + 1792 + codes[o + 7]];
  }
  return s0 + s1 + s2 + s3 + s4 + s5 + s6 + s7;
}

/** A row's whole score (scoreAt, eight bytes at a time). */
const scoreAt8 = (t: Float32Array, codes: Uint8Array, off: number) => scorePrefix(t, codes, off, BYTES);

/** The k-th largest of these (1 is the largest), by quickselect on a copy; −∞ when there are fewer. */
function kthLargest(values: Float32Array, k: number): number {
  if (k > values.length) return -Infinity;
  const a = values.slice();
  let lo = 0;
  let hi = a.length - 1;
  const at = a.length - k;
  while (lo < hi) {
    const pivot = a[(lo + hi) >> 1];
    let i = lo;
    let j = hi;
    while (i <= j) {
      while (a[i] < pivot) i++;
      while (a[j] > pivot) j--;
      if (i <= j) {
        const x = a[i];
        a[i] = a[j];
        a[j] = x;
        i++;
        j--;
      }
    }
    if (at <= j) hi = j;
    else if (at >= i) lo = i;
    else break;
  }
  return a[at];
}

// ---- each place's vectors -----------------------------------------------------------------------

interface Block {
  ids: Int32Array;
  codes: Uint8Array;
  /** Each vector's score factor (see scale). */
  scales: Float64Array;
  /** End dates (0: none), to leave out what expired since it was read. */
  expires: Float64Array;
  n: number;
  /** The notes' keys (keys.ts): each one's vector and score factor, and the row of the note it belongs to. */
  keyCodes: Uint8Array;
  keyScales: Float64Array;
  keyOwner: Int32Array;
  nk: number;
  /** For each note, the row of its first key (−1: none) and how many it has: a note's keys are rows one after another. */
  keyFirst: Int32Array;
  keyCount: Uint8Array;
  /** Its place in the memory all search indexes share (ram.ts). */
  kept: Kept;
}

const blocks = new WeakMap<DB, Map<string, Block>>();
/** How many vectors each place has, while they do not change: a place too big to keep is not counted again at every search. */
const counts = new WeakMap<DB, Map<string, number>>();

function forget(db: DB, place?: Place) {
  const c = counts.get(db);
  if (c) place ? c.delete(placeKey(place)) : c.clear();
  const m = blocks.get(db);
  if (!m) return;
  for (const [k, b] of m)
    if (!place || k === placeKey(place)) {
      release(b.kept);
      m.delete(k);
    }
}
onEntriesChanged(forget);

const blockSql = `select e.id as id, coalesce(e.expires_at, 0) as expires, v.code as code from memory_vectors v join memory_entries e on e.id = v.entry
  where e.scope = ? and e.scope_key = ? and e.status = 'active' and v.model = ?`;
/** A place's key vectors (keys.ts: the note's situations of use, embedded as documents like the notes). */
const keyBlockSql = `select k.entry as id, v.code as code from memory_key_vectors v join memory_keys k on k.id = v.key join memory_entries e on e.id = k.entry
  where e.scope = ? and e.scope_key = ? and e.status = 'active' and v.model = ? order by k.entry, k.id`;

const keyTable = new WeakMap<DB, number>();
/** keys.ts made the tables: search looks for them from now on. */
export const keyTablesMade = (db: DB) => void keyTable.set(db, Infinity);

/** Whether the keys' tables exist here (keys.ts makes them): looked at again each half minute until they do. */
export function hasKeyTables(db: DB): boolean {
  const at = keyTable.get(db);
  if (at === Infinity) return true;
  if (at && Date.now() - at < 30_000) return false;
  const yes = !!db.prepare("select 1 from sqlite_master where type = 'table' and name = 'memory_key_vectors'").get();
  // A version before may have made them: keys.ts, which gives them what is new, may not have run since the start.
  if (yes) roomForBoth(db, 'memory_key_vectors');
  keyTable.set(db, yes ? Infinity : Date.now());
  return yes;
}

/** A place's vectors from memory, read when needed; null when they do not fit the budget now (they are then read as scanned). */
function block(db: DB, p: Place): Block | null {
  let m = blocks.get(db);
  if (!m) blocks.set(db, (m = new Map()));
  const k = placeKey(p);
  const have = m.get(k);
  if (have) {
    used(have.kept);
    return have;
  }
  if (searchBudget() < BYTES) return null;
  let c = counts.get(db);
  if (!c) counts.set(db, (c = new Map()));
  let n = c.get(k);
  if (n === undefined) {
    n = (db.prepare(`select count(*) as n from (${blockSql})`).get(p.scope, p.scopeKey, VECTOR_MODEL) as { n: number }).n;
    c.set(k, n);
  }
  let b: Block;
  // Room first, before anything is allocated; the least recently used places make way.
  const withKeys = hasKeyTables(db);
  const nk = withKeys ? (db.prepare(`select count(*) as n from (${keyBlockSql})`).get(p.scope, p.scopeKey, VECTOR_MODEL) as { n: number }).n : 0;
  const kept = keep(n * (BYTES + 4 + 8 + 8) + nk * (BYTES + 4 + 8), () => {
    if (m.get(k) === b) m.delete(k);
  });
  if (!kept) return null;
  b = { ids: new Int32Array(n), codes: new Uint8Array(n * BYTES), scales: new Float64Array(n), expires: new Float64Array(n), n: 0, keyCodes: new Uint8Array(nk * BYTES), keyScales: new Float64Array(nk), keyOwner: new Int32Array(nk), nk: 0, keyFirst: new Int32Array(nk ? n : 0).fill(-1), keyCount: new Uint8Array(nk ? n : 0), kept };
  try {
    const row = new Map<number, number>();
    for (const r of db.prepare(blockSql).iterate(p.scope, p.scopeKey, VECTOR_MODEL) as Iterable<{ id: number; expires: number; code: Buffer }>) {
      if (b.n >= n || r.code.length !== BYTES) continue;
      b.ids[b.n] = r.id;
      b.expires[b.n] = r.expires;
      b.codes.set(r.code, b.n * BYTES);
      b.scales[b.n] = scale(b.codes, b.n * BYTES);
      row.set(r.id, b.n);
      b.n++;
    }
    // The keys of these notes (those of a note with no vector of its own have no row to belong to).
    if (nk) {
      for (const r of db.prepare(keyBlockSql).iterate(p.scope, p.scopeKey, VECTOR_MODEL) as Iterable<{ id: number; code: Buffer }>) {
        const owner = row.get(r.id);
        if (b.nk >= nk || owner === undefined || r.code.length !== BYTES) continue;
        b.keyCodes.set(r.code, b.nk * BYTES);
        b.keyScales[b.nk] = scale(b.keyCodes, b.nk * BYTES);
        b.keyOwner[b.nk] = owner;
        if (b.keyFirst[owner] < 0) b.keyFirst[owner] = b.nk;
        if (b.keyCount[owner] < 255) b.keyCount[owner]++;
        b.nk++;
      }
    }
  } catch (e) {
    release(kept);
    throw e;
  }
  m.set(k, b);
  return b;
}

export interface VectorHit {
  id: number;
  /** Cosine similarity with the query (of the stored, quantized vector; with keys, the best of the note's and its keys'). */
  score: number;
  /** Its score is one of its keys' (nearest with `keys`). */
  byKey?: boolean;
}

/** Keeps the k best of what it is offered. */
class Best {
  ids: number[] = [];
  scores: number[] = [];
  keyed: boolean[] = [];
  constructor(private k: number) {}
  get floor() {
    return this.ids.length < this.k ? -Infinity : this.scores[this.scores.length - 1];
  }
  offer(id: number, s: number, byKey = false) {
    if (s <= this.floor) return;
    let i = this.scores.length;
    while (i > 0 && this.scores[i - 1] < s) i--;
    this.scores.splice(i, 0, s);
    this.ids.splice(i, 0, id);
    this.keyed.splice(i, 0, byKey);
    if (this.ids.length > this.k) this.ids.pop(), this.scores.pop(), this.keyed.pop();
  }
  hits(): VectorHit[] {
    return this.ids.map((id, i) => ({ id, score: this.scores[i], ...(this.keyed[i] ? { byKey: true } : {}) }));
  }
}

/** The places that have vectors. */
function vectorPlaces(db: DB): Place[] {
  return (db.prepare("select distinct e.scope as scope, e.scope_key as scopeKey from memory_vectors v join memory_entries e on e.id = v.entry where e.status = 'active'").all() as Place[]).map((p) => ({ ...p }));
}

/** How alike a query is to every note scanned: how many, and the mean and standard deviation of the bulk of them. */
export interface ScanStats {
  n: number;
  mean: number;
  sd: number;
}

/** The share of the best scores left out of the bulk: they are what may stand out, and would pull its mean and spread up. */
export const TRIM = 0.05;

/** The mean and standard deviation of all but the best TRIM of some scores of the set in use (the deviation widened by its `spread`). */
export function bulkStats(scores: number[]): ScanStats {
  const n = scores.length;
  if (!n) return { n: 0, mean: 0, sd: 0 };
  const a = Float64Array.from(scores).sort();
  const keep = Math.max(1, n - Math.floor(n * TRIM));
  let sum = 0;
  let squares = 0;
  for (let i = 0; i < keep; i++) {
    sum += a[i];
    squares += a[i] * a[i];
  }
  const mean = sum / keep;
  return { n, mean, sd: Math.sqrt(Math.max(0, squares / keep - mean * mean)) * set.spread };
}

/**
 * The notes nearest a query vector in these places (or all), best first, at least `min` alike. `stats`, given, is
 * filled with how alike the query is to the bulk of them (search.ts judges what stands out by it).
 */
export function nearest(db: DB, places: Place[] | 'all', q: ArrayLike<number>, o: { k: number; min?: number; now?: number; skip?: Set<number>; stats?: ScanStats; keys?: boolean }): VectorHit[] {
  memorySchema(db);
  const now = o.now ?? Date.now();
  const t = queryTable(q);
  const best = new Best(o.k);
  const min = o.min ?? -Infinity;
  const all: number[] = [];
  // How many notes were scanned: more than `all` holds when the bulk is estimated from a sample (keyScanTuning).
  let total = 0;
  let sampled = false;
  const seen = (id: number, s: number, byKey = false) => {
    if (o.stats) all.push(s);
    total++;
    if (s >= min) best.offer(id, s, byKey);
  };
  // With keys a note's score is the best of its own vector and its keys' (and the bulk is that of those bests).
  const withKeys = !!o.keys && hasKeyTables(db);
  for (const p of places === 'all' ? vectorPlaces(db) : places) {
    const b = block(db, p);
    if (b) {
      if (withKeys && b.nk) {
        const score = new Float64Array(b.n);
        const viaKey = new Uint8Array(b.n);
        for (let i = 0; i < b.n; i++) score[i] = (b.expires[i] && b.expires[i] <= now) || o.skip?.has(b.ids[i]) ? NaN : scoreAt(t, b.codes, i * BYTES) * b.scales[i];
        const exactKey = (j: number) => scoreAt8(t, b.keyCodes, j * BYTES) * b.keyScales[j];
        const raise = (j: number, s: number) => {
          const i = b.keyOwner[j];
          if (s > score[i]) {
            score[i] = s;
            viaKey[i] = 1;
          }
        };
        if (b.nk <= keyScanTuning.exactRows) {
          for (let j = 0; j < b.nk; j++) if (score[b.keyOwner[j]] === score[b.keyOwner[j]]) raise(j, exactKey(j));
          for (let i = 0; i < b.n; i++) if (score[i] === score[i]) seen(b.ids[i], score[i], viaKey[i] === 1);
          continue;
        }
        // Two stages (keyScanTuning): every key on a prefix of its dimensions, the best rescored in full…
        const bytes = Math.max(8, Math.floor((BYTES * keyScanTuning.prefixShare) / 8) * 8);
        const gain = BYTES / bytes;
        const want = Math.max(16, o.k * keyScanTuning.shortlist);
        const approx = new Float32Array(b.nk);
        for (let j = 0; j < b.nk; j++) approx[j] = scorePrefix(t, b.keyCodes, j * BYTES, bytes) * gain * b.keyScales[j];
        const cut = kthLargest(approx, want);
        // (A key of a note that is not scanned — expired, or left out — is raised in vain: its note has no score to raise.)
        for (let j = 0; j < b.nk; j++) if (approx[j] >= cut && score[b.keyOwner[j]] === score[b.keyOwner[j]]) raise(j, exactKey(j));
        // …and the bulk from a sample of notes, scored in full with all their keys.
        if (o.stats) {
          const step = Math.max(1, Math.ceil(b.n / keyScanTuning.sample));
          for (let i = 0; i < b.n; i += step) {
            if (score[i] !== score[i]) continue;
            let m = score[i];
            for (let j = b.keyFirst[i]; j >= 0 && j < b.keyFirst[i] + b.keyCount[i]; j++) m = Math.max(m, exactKey(j));
            all.push(m);
          }
        }
        for (let i = 0; i < b.n; i++) {
          if (score[i] !== score[i]) continue;
          total++;
          if (score[i] >= min) best.offer(b.ids[i], score[i], viaKey[i] === 1);
        }
        sampled = true;
        continue;
      }
      for (let i = 0; i < b.n; i++) {
        if ((b.expires[i] && b.expires[i] <= now) || o.skip?.has(b.ids[i])) continue;
        seen(b.ids[i], scoreAt(t, b.codes, i * BYTES) * b.scales[i]);
      }
      continue;
    }
    // Too big to keep: read it as it is scanned.
    const top = new Map<number, { s: number; key: boolean }>();
    for (const r of db.prepare(blockSql).iterate(p.scope, p.scopeKey, VECTOR_MODEL) as Iterable<{ id: number; expires: number; code: Buffer }>) {
      if ((r.expires && r.expires <= now) || o.skip?.has(r.id) || r.code.length !== BYTES) continue;
      const s = scoreAt(t, r.code, 0) * scale(r.code, 0);
      if (withKeys) top.set(r.id, { s, key: false });
      else seen(r.id, s);
    }
    if (withKeys) {
      for (const r of db.prepare(keyBlockSql).iterate(p.scope, p.scopeKey, VECTOR_MODEL) as Iterable<{ id: number; code: Buffer }>) {
        const have = top.get(r.id);
        if (!have || r.code.length !== BYTES) continue;
        const s = scoreAt(t, r.code, 0) * scale(r.code, 0);
        if (s > have.s) (have.s = s), (have.key = true);
      }
      for (const [id, v] of top) seen(id, v.s, v.key);
    }
  }
  if (o.stats) Object.assign(o.stats, sampled ? { ...bulkStats(all), n: total } : bulkStats(all));
  return best.hits();
}

// ---- keeping them -------------------------------------------------------------------------------

/** Saves notes' vectors (made from their text as it is now), of the set in use or of the one made ready beside it. */
export function setVectors(db: DB, rows: { id: number; vector: ArrayLike<number> }[], of: VectorSet = set) {
  if (!rows.length) return;
  memorySchema(db);
  const put = db.prepare(keepVector('memory_vectors', ['entry'], [], of !== set));
  const places = new Map<string, Place>();
  const where = db.prepare('select scope, scope_key as scopeKey from memory_entries where id = ?');
  db.transaction(() => {
    for (const r of rows) {
      const p = where.get(r.id) as Place | undefined;
      if (!p) continue;
      put.run(r.id, of.name, Buffer.from(quantize(r.vector, of)));
      places.set(placeKey(p), p);
    }
  })();
  if (of === set) for (const p of places.values()) forget(db, p);
}

/** Active notes without a vector of this set, the latest first. */
export function missingVectors(db: DB, limit: number, model = VECTOR_MODEL): { id: number; text: string }[] {
  memorySchema(db);
  return db
    .prepare(
      `select e.id, e.text from memory_entries e left join memory_vectors v on v.entry = e.id and ? in (v.model, v.other_model)
       where e.status = 'active' and v.entry is null order by e.updated_at desc limit ?`,
    )
    .all(model, limit) as { id: number; text: string }[];
}

/** How many active notes have their vector. */
export function vectorCounts(db: DB): { embedded: number; total: number } {
  memorySchema(db);
  const r = db
    .prepare(
      `select count(*) as total, sum(case when v.model = ? then 1 else 0 end) as embedded
       from memory_entries e left join memory_vectors v on v.entry = e.id where e.status = 'active'`,
    )
    .get(VECTOR_MODEL) as { total: number; embedded: number | null };
  return { embedded: r.embedded ?? 0, total: r.total };
}

/** Stored vectors of some notes, as numbers. */
export function vectorsOf(db: DB, ids: number[]): Map<number, Float32Array> {
  memorySchema(db);
  const out = new Map<number, Float32Array>();
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500);
    const rows = db.prepare(`select entry, code from memory_vectors where model = ? and entry in (${part.map(() => '?').join(',')})`).all(VECTOR_MODEL, ...part) as { entry: number; code: Buffer }[];
    for (const r of rows) if (r.code.length === BYTES) out.set(r.entry, dequantize(r.code));
  }
  return out;
}

export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < DIM; i++) s += a[i] * b[i];
  return s;
};

// ---- vectors of the notes' keys (keys.ts) --------------------------------------------------------

/** Saves keys' vectors (made from their text as it is now), and tells search the place's notes changed. */
export function setKeyVectors(db: DB, rows: { key: number; vector: ArrayLike<number> }[], of: VectorSet = set) {
  if (!rows.length) return;
  memorySchema(db);
  const put = db.prepare(keepVector('memory_key_vectors', ['key'], [], of !== set));
  const where = db.prepare('select e.scope as scope, e.scope_key as scopeKey from memory_keys k join memory_entries e on e.id = k.entry where k.id = ?');
  const places = new Map<string, Place>();
  db.transaction(() => {
    for (const r of rows) {
      const p = where.get(r.key) as Place | undefined;
      if (!p) continue;
      put.run(r.key, of.name, Buffer.from(quantize(r.vector, of)));
      places.set(placeKey(p), p);
    }
  })();
  if (of === set) for (const p of places.values()) forget(db, p);
}

/** Keys of active notes without a vector of this set, the latest first. */
export function missingKeyVectors(db: DB, limit: number, model = VECTOR_MODEL): { key: number; text: string }[] {
  if (!hasKeyTables(db)) return [];
  return db
    .prepare(
      `select k.id as key, k.text as text from memory_keys k join memory_entries e on e.id = k.entry left join memory_key_vectors v on v.key = k.id and ? in (v.model, v.other_model)
       where e.status = 'active' and v.key is null order by k.id desc limit ?`,
    )
    .all(model, limit) as { key: number; text: string }[];
}

/** Search drops what it kept of a place (its notes' or keys' vectors changed). */
export const dropPlace = (db: DB, place: Place) => forget(db, place);

/** For tests: forget every place kept in memory. */
export const dropVectorCache = (db: DB) => forget(db);

export { placeSql };
