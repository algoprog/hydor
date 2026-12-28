// Search everything (the search box, Ctrl+K): what it asks the server. By words the server finds sessions by
// title, messages that hold the words and memory notes. By meaning (memory's search by meaning, when it is on)
// it finds everything else too: the app's own pages, settings and actions, and sessions, spaces, apps, scheduled
// tasks, assistants, skills, pages and connected apps (sources.ts). Their vectors come from two places. What ships
// with the app has them in shipped-vectors.json, made ahead of time (npm run find:vectors), so no one computes
// them. What people make gets its vector the moment it is made or changed, as the pages are told (event, below),
// and keeps it in find_vectors by the hash of its text, 4 bits a number like memory's notes (when another app lends its
// model, server/crowler, those of what ships are made and kept there too: they cannot come with the app). Memory holds only
// the vectors of what exists now (what the lists below hold); the table keeps the rest, on disk. A search can look in
// some places only (the box's Search in, kept here for every device: scope). What you pick from the box and the
// places you visit are kept too (usage.ts), and lift what matches.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { FIND_PLACES, findPlaces, type FindPlace, type FindResponse, type FoundNote, type FoundSession } from '../../shared/find.ts';
import type { SearchHit, ServerEvent } from '../../shared/types.ts';
import { HttpError } from '../auth.ts';
import { isInternal } from '../internal.ts';
import { APP_ROOT } from '../config.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import type { Deps, Feature } from '../features/types.ts';
import { findSessions } from '../indexer/index.ts';
import { embed, meaningOn, meaningReady, queryVector, type Lender } from '../memory/embed.ts';
import { readsOn } from '../browser/reads/switch.ts';
import { findBrowsing } from '../browser/search.ts';
import { findNotes } from '../memory/search.ts';
import { memoryOn } from '../memory/store.ts';
import { keepVector, OWN_MODEL, roomForBoth } from '../memory/two-sets.ts';
import { BYTES, onVectorSet, quantize, queryTable, scale, scoreAt, VECTOR_MODEL } from '../memory/vectors.ts';
import { itemsOf, KIND_PLACES, KINDS, MAX_SESSIONS, sessionItem, shippedItems, type Item, type Kind } from './sources.ts';
import { findUsage, noteUsage } from './usage.ts';

/**
 * Below this, a text is not taken as being about the query (mDenseOn, a query against an entry as the search box
 * writes them: the right one measured 0.36 to 0.51, in other languages too; the others mostly 0.21 to 0.31, a
 * related wrong one up to 0.46; a query about nothing here at most 0.24).
 */
export const MIN_SIMILARITY = 0.35;
export const SHIPPED_FILE = path.join(APP_ROOT, 'server/find/shipped-vectors.json');

export const hashOf = (text: string) => crypto.createHash('sha1').update(text).digest('base64url').slice(0, 22);

export type D = Pick<Deps, 'db' | 'sessions' | 'scheduler'>;

// ---- another search that helps (server/crowler) ---------------------------------------------------------------------

/** The guide's part for agents, the API, beside the lists of the search box: only found through such a search. */
export const API_LIST = 'api';

/** The ids of what fits a query, best first, from these lists; null when it cannot say now. */
type Finder = (query: string, lists: string[], o?: { limit?: number; typing?: boolean }) => Promise<string[] | null>;
let finder: Finder | null = null;
/** From now on this one says in which order things fit (null: nobody but the vectors here). */
export const searchWith = (f: Finder | null) => void (finder = f);
export const foundElsewhere: Finder = async (query, lists, o) => (finder && lists.length ? finder(query, lists, o) : null);

let listHeard: ((kind: Kind) => void) | null = null;
/** Hears that a list is another now. */
export const onList = (fn: ((kind: Kind) => void) | null) => void (listHeard = fn);

// ---- vectors, by the hash of their text ---------------------------------------------------------

/** The vectors made ahead of time for what ships with the app (none when they were made for another model, or while another's are in use). */
let shipped: Map<string, Uint8Array> | null = null;
const NONE_SHIP = new Map<string, Uint8Array>();
export function shippedVectors(): Map<string, Uint8Array> {
  if (VECTOR_MODEL !== OWN_MODEL) return NONE_SHIP;
  if (shipped) return shipped;
  shipped = new Map();
  try {
    const f = JSON.parse(fs.readFileSync(SHIPPED_FILE, 'utf8')) as { model: string; vectors: Record<string, string> };
    if (f.model !== OWN_MODEL) console.warn(`[find] ${path.basename(SHIPPED_FILE)} was made for ${f.model}, not ${OWN_MODEL}: run npm run find:vectors`);
    else for (const [h, b64] of Object.entries(f.vectors)) shipped.set(h, new Uint8Array(Buffer.from(b64, 'base64')));
  } catch {}
  return shipped;
}

/** For tests: vectors made with a stand-in for the model, in place of the shipped ones. */
export const setShippedForTests = (m: Map<string, Uint8Array>) => {
  shipped = m;
};

const ready = new WeakSet<DB>();
function table(db: DB) {
  if (ready.has(db)) return;
  db.exec('create table if not exists find_vectors (hash text primary key, model text not null, code blob not null)');
  roomForBoth(db, 'find_vectors');
  ready.add(db);
}

/** The vectors made here of what the lists hold now (the table keeps others, on disk). */
const codes = new Map<string, Uint8Array>();

/** Reads the vectors of these items from the table, those not shipped nor in memory already. */
function loadCodes(db: DB, items: { hash: string }[]) {
  table(db);
  const sh = shippedVectors();
  const need = [...new Set(items.map((it) => it.hash))].filter((h) => !sh.has(h) && !codes.has(h));
  for (let i = 0; i < need.length; i += 500) {
    const part = need.slice(i, i + 500);
    for (const r of db.prepare(`select hash, code from find_vectors where model = ? and hash in (${part.map(() => '?').join(',')})`).all(VECTOR_MODEL, ...part) as { hash: string; code: Buffer }[])
      if (r.code.length === BYTES) codes.set(r.hash, new Uint8Array(r.code));
  }
}

/** Lets go of the vectors of what no list holds any more. */
function prune() {
  const live = new Set<string>();
  for (const l of lists.values()) for (const it of l) live.add(it.hash);
  for (const h of codes.keys()) if (!live.has(h)) codes.delete(h);
}

const vectorOf = (hash: string) => shippedVectors().get(hash) ?? codes.get(hash);

const lookups = new WeakMap<DB, { get(...args: unknown[]): unknown }>();

/** A text's vector, shipped or made here (undefined until it is made): what agents' app search (apps/search.ts) reads. Its items may not be listed yet, so the table is asked, and the answer not kept. */
export const vectorOfText = (db: DB, text: string): Uint8Array | undefined => {
  const hash = hashOf(text);
  const have = vectorOf(hash);
  if (have) return have;
  table(db);
  let q = lookups.get(db);
  if (!q) lookups.set(db, (q = db.prepare('select code from find_vectors where hash = ? and model = ?')));
  const r = q.get(hash, VECTOR_MODEL) as { code: Buffer } | undefined;
  return r && r.code.length === BYTES ? new Uint8Array(r.code) : undefined;
};

/** Of some items, those that have no vector of this model in the table. */
function without(db: DB, items: (Item & { hash: string })[], model: string) {
  table(db);
  const by = new Map(items.map((it) => [it.hash, it]));
  const all = [...by.keys()];
  for (let i = 0; i < all.length; i += 500) {
    const part = all.slice(i, i + 500);
    for (const r of db.prepare(`select hash from find_vectors where ? in (model, other_model) and hash in (${part.map(() => '?').join(',')})`).all(model, ...part) as { hash: string }[]) by.delete(r.hash);
  }
  return [...by.values()];
}

/**
 * One batch of the set a lender makes (embed.ts), beside the one in use, for all there is to find and all that ships. How
 * many got one; 0 when all have one, −1 when it cannot now.
 */
export async function fillFind(d: D, to: Lender): Promise<number> {
  const { db } = d;
  if (to.set.name === VECTOR_MODEL) {
    // In use by now: made as those of what is new are.
    for (const k of KINDS) want(db, listOf(d, k));
    wantShipped(db);
    await making;
    return waiting.size ? -1 : 0;
  }
  const some = without(db, [...KINDS.flatMap((k) => listOf(d, k)), ...hashed(shippedItems(db))], to.set.name).slice(0, 64);
  if (!some.length) return 0;
  const vecs = await embed(
    db,
    some.map((it) => it.text),
    'document',
    { to, timeoutMs: 180_000 },
  );
  if (!vecs) return -1;
  // (It may have come into use meanwhile.)
  const put = db.prepare(keepVector('find_vectors', ['hash'], [], to.set.name !== VECTOR_MODEL));
  db.transaction(() => some.forEach((it, i) => put.run(it.hash, to.set.name, Buffer.from(quantize(vecs[i], to.set)))))();
  return some.length;
}

/** Texts still without a vector, made in order in the background. */
const waiting = new Map<string, string>();
let making: Promise<void> | null = null;

function want(db: DB, items: (Item & { hash: string })[]) {
  if (!meaningOn(db)) return;
  for (const it of items) if (!vectorOf(it.hash)) waiting.set(it.hash, it.text);
  if (waiting.size && !making) making = make(db).finally(() => (making = null));
}

/** While another app's vectors are in use, those of what ships are made here too, a new version's among them. */
const wantShipped = (db: DB) => VECTOR_MODEL !== OWN_MODEL && want(db, without(db, hashed(shippedItems(db)), VECTOR_MODEL));

onVectorSet((db) => {
  codes.clear();
  waiting.clear();
  for (const l of lists.values()) {
    loadCodes(db, l);
    want(db, l);
  }
  wantShipped(db);
});

async function make(db: DB) {
  try {
    while (waiting.size && meaningOn(db)) {
      const batch = [...waiting].slice(0, 64);
      const vecs = await embed(
        db,
        batch.map(([, t]) => t),
        'document',
        { wait: true, timeoutMs: 180_000 },
      );
      if (!vecs) break;
      table(db);
      const put = db.prepare(keepVector('find_vectors', ['hash']));
      db.transaction(() =>
        batch.forEach(([h], i) => {
          const code = quantize(vecs[i]);
          put.run(h, VECTOR_MODEL, Buffer.from(code));
          codes.set(h, code);
          waiting.delete(h);
        }),
      )();
      await new Promise((r) => setImmediate(r));
    }
  } catch (e) {
    console.warn(`[find] vectors: ${(e as Error).message}`);
  }
}

/** For tests: the vectors of what is waiting, now. */
export const makeWaiting = async (db: DB) => {
  if (making) await making;
  await make(db);
};

// ---- what there is, kind by kind ------------------------------------------------------------------

const hashed = (items: Item[]) => items.map((it) => ({ ...it, hash: hashOf(it.text) }));
const lists = new Map<Kind, (Item & { hash: string })[]>();

function listOf(d: D, kind: Kind) {
  let l = lists.get(kind);
  if (!l) {
    try {
      l = hashed(itemsOf(kind, d));
    } catch (e) {
      console.warn(`[find] ${kind}: ${(e as Error).message}`);
      l = [];
    }
    lists.set(kind, l);
    loadCodes(d.db, l);
    prune();
    want(d.db, l);
  }
  return l;
}

/** A kind's items now, each with the hash of its text. */
export const listNow = (d: D, kind: Kind): readonly (Item & { hash: string })[] => listOf(d, kind);

/** A kind's list changed: read it again, and make the vectors of what is new. */
function refresh(d: D, kind: Kind) {
  lists.delete(kind);
  listOf(d, kind);
  listHeard?.(kind);
}

const later = new Map<Kind, NodeJS.Timeout>();
function soon(d: D, kind: Kind) {
  clearTimeout(later.get(kind));
  const t = setTimeout(() => (later.delete(kind), refresh(d, kind)), 300);
  t.unref?.();
  later.set(kind, t);
}

/** The pages hear of each feature's list changing by its id. */
const FEATURE_KIND: Record<string, Kind> = { apps: 'apps', assistants: 'assistants', skillpack: 'skills', pages: 'pages', media: 'pages', connections: 'connections', spaces: 'spaces' };
let wasOn: boolean | null = null;

/** An event went to the pages: what it changed gets its vector now. */
export function onEvent(e: ServerEvent, d: D) {
  if (e.t === 'sessions') {
    const l = lists.get('sessions');
    if (!l) return;
    const gone = new Set([...(e.remove ?? []), ...e.upsert.filter((s) => s.archived).map((s) => s.key)].map((k) => `s:${k}`));
    const fresh = hashed(e.upsert.filter((s) => !s.archived).map(sessionItem));
    const ids = new Set(fresh.map((x) => x.id));
    const had = new Map(l.map((x) => [x.id, x.hash]));
    lists.set('sessions', [...fresh, ...l.filter((x) => !ids.has(x.id) && !gone.has(x.id))].slice(0, MAX_SESSIONS));
    loadCodes(d.db, fresh);
    prune();
    want(d.db, fresh);
    if (fresh.some((x) => had.get(x.id) !== x.hash) || [...gone].some((id) => had.has(id))) listHeard?.('sessions');
  } else if (e.t === 'tasks') soon(d, 'tasks');
  else if (e.t === 'feature') {
    const k = FEATURE_KIND[e.id];
    if (k) soon(d, k);
    // Search by meaning was just turned on: everything gets its vector.
    if (e.id === 'memory') {
      const on = meaningOn(d.db);
      if (on && wasOn === false) for (const kind of KINDS) refresh(d, kind);
      wasOn = on;
    }
  }
}

// ---- finding ----------------------------------------------------------------------------------

/** The items alike in meaning to the query's vector, best first: the nearest, and those of the ones found elsewhere (`first`) that are near enough. */
function alike(db: DB, items: (Item & { hash: string })[], q: Float32Array, limit: number, first: Map<string, number>): { id: string; score: number }[] {
  const t = queryTable(q);
  const out: { id: string; score: number }[] = [];
  for (const it of items) {
    const c = vectorOf(it.hash);
    if (!c) continue;
    const s = scoreAt(t, c, 0) * scale(c, 0);
    if (s >= MIN_SIMILARITY) out.push({ id: it.id, score: s });
  }
  return out.sort((a, b) => b.score - a.score).filter((h, i) => i < limit || first.has(h.id));
}

/** Another search's order, by id. */
const placesOf = (ids: string[] | null) => new Map((ids ?? []).map((id, i) => [id, i]));
/** In that order, then the rest as alike as they are. */
const inOrder = (hits: { id: string; score: number }[], first: Map<string, number>) => hits.sort((a, b) => (first.get(a.id) ?? first.size) - (first.get(b.id) ?? first.size) || b.score - a.score);

/** What a search finds on the server: everywhere, or in the places given (FIND_PLACES; none is everywhere). */
export async function findAll(d: D, query: string, places: FindPlace[] = [], o: { browsing?: boolean } = {}): Promise<FindResponse> {
  const { db } = d;
  const q = query.trim().slice(0, 300);
  const out: FindResponse = { meaning: false, alike: [], sessions: [], messages: [], notes: [] };
  if (!q) return out;
  const wants = (p: FindPlace) => !places.length || places.includes(p);
  const kinds = KINDS.filter((k) => KIND_PLACES[k].some(wants));
  // By words: sessions by title, and messages that hold the words.
  const hits: SearchHit[] = wants('sessions') || wants('messages') ? await findSessions(db, q, 30) : [];
  const sessions = new Map<string, FoundSession>();
  if (wants('sessions'))
    hits
      .filter((h) => h.kind === 'title')
      .forEach((h, i) => sessions.set(h.key, { key: h.key, agent: h.agent, title: h.title, cwd: h.cwd, updatedAt: h.updatedAt, score: 1 / (61 + i) }));
  if (wants('messages')) out.messages = hits.filter((h) => h.kind !== 'title' && h.snippet).slice(0, 10);
  // By meaning, when it answers now (otherwise it starts, for the next search).
  const others = kinds.filter((k) => k !== 'sessions');
  const typed = { typing: true, limit: 40 };
  const [v, first, firstSessions] =
    meaningOn(db) && q.length >= 3
      ? await Promise.all([queryVector(db, q, { wait: false }), foundElsewhere(q, others, typed).then(placesOf), foundElsewhere(q, kinds.includes('sessions') ? ['sessions'] : [], typed).then(placesOf)])
      : [null];
  if (v) {
    out.meaning = true;
    out.alike = inOrder(
      others.flatMap((kind) => alike(db, listOf(d, kind), v, 12, first)),
      first,
    );
    if (kinds.includes('sessions'))
      inOrder(alike(db, listOf(d, 'sessions'), v, 12, firstSessions), firstSessions).slice(0, 12).forEach((h, i) => {
        const key = h.id.slice(2);
        const s = sessions.get(key);
        if (s) {
          s.score += 1 / (61 + i);
          s.meaning = h.score;
        } else {
          const sum = d.sessions.summary(key);
          if (sum && !sum.archived) sessions.set(key, { key, agent: sum.agent, acpName: sum.acpName, title: sum.title, firstPrompt: sum.firstPrompt, cwd: sum.cwd, updatedAt: sum.updatedAt, meaning: h.score, score: 1 / (61 + i) });
        }
      });
  } else if (meaningOn(db) && !meaningReady()) for (const kind of KINDS) listOf(d, kind);
  out.sessions = [...sessions.values()].sort((a, b) => b.score - a.score).slice(0, 10);
  if (wants('memory') && memoryOn(db))
    out.notes = (await findNotes(db, { places: 'all', query: q, limit: 6, vector: v })).map(
      (f): FoundNote => ({ id: f.entry.id, scope: f.entry.scope, scopeKey: f.entry.scopeKey, kind: f.entry.kind, text: f.entry.text, updatedAt: f.entry.updatedAt, meaning: f.meaning }),
    );
  // Your own browsing, when the search box asked for it (the route says so only for a person, never an agent's call).
  if (o.browsing && wants('browsing')) {
    out.browsing = await findBrowsing(db, q, { vector: v });
    out.readsOn = readsOn(db);
  }
  return out;
}

/** For tests: forget the lists read (the next search reads them again). */
export const dropLists = () => {
  lists.clear();
  codes.clear();
};

/** For tests: how many vectors made here are held in memory. */
export const codesHeld = () => codes.size;

// ---- where the search box looks ---------------------------------------------------------------------

/** The places the search box looks in, as picked last on any device (none: everywhere). */
export function findScope(db: DB): FindPlace[] {
  try {
    return findPlaces(JSON.parse(kvGet(db, 'find.scope') ?? '[]'));
  } catch {
    return [];
  }
}

/** Keeps the places picked; a name it does not know is refused, so a mistyped one is not dropped unseen. */
export function setFindScope(db: DB, v: unknown): FindPlace[] {
  if (!Array.isArray(v)) throw new HttpError(400, `in: a list of places (none for everywhere): ${FIND_PLACES.join(', ')}`);
  const unknown = v.filter((p) => !(FIND_PLACES as readonly unknown[]).includes(p));
  if (unknown.length) throw new HttpError(400, `Not a place the search box looks in: ${unknown.map(String).join(', ')}. The places: ${FIND_PLACES.join(', ')}`);
  const places = findPlaces(v);
  kvSet(db, 'find.scope', JSON.stringify(places));
  return places;
}

export const find: Feature = {
  id: 'find',
  routes(d) {
    d.app.get('/api/find', async (req) => {
      const q = req.query as { q?: string; in?: string; browsing?: string };
      // Your history, bookmarks and downloads are for the person at the search box: an agent's own calls (app_api) never get them.
      return findAll(d, String(q.q ?? ''), findPlaces(q.in), { browsing: q.browsing === '1' && !isInternal(req) });
    });
    // Where the search box looks (its Search in menu): every device opens it so, and open ones change at once.
    d.app.get('/api/find/scope', async () => ({ in: findScope(d.db) }));
    d.app.put('/api/find/scope', async (req) => {
      const places = setFindScope(d.db, (req.body as { in?: unknown } | undefined)?.in);
      d.broadcast({ t: 'feature', id: 'find', data: { in: places } });
      return { in: places };
    });
    // What the search box learns from use (usage.ts): what was picked from it, and the places visited.
    d.app.get('/api/find/usage', async () => findUsage(d.db));
    d.app.post('/api/find/usage', async (req) => {
      const b = (req.body ?? {}) as { picks?: unknown; visits?: unknown };
      noteUsage(d.db, { picks: Array.isArray(b.picks) ? b.picks : [], visits: Array.isArray(b.visits) ? b.visits.map(String) : [] });
      return { ok: true };
    });
  },
  event: onEvent,
  start(d) {
    wasOn = meaningOn(d.db);
    shippedVectors();
    // What was made while search by meaning was off (or before this version) gets its vector soon after start.
    setTimeout(() => {
      if (meaningOn(d.db)) for (const kind of KINDS) listOf(d, kind);
      wantShipped(d.db);
    }, 30_000).unref();
  },
};
