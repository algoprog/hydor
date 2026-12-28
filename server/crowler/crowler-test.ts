// Checks for search with Crowler: the way in (link.ts), its vectors on Hydor's scale (space.ts), the two sets of vectors in
// the database (memory/two-sets.ts), and the whole of it (index.ts) against a stand-in: a server that answers as Crowler's
// guide for app makers says, with a made-up model. Borrowed, handed over to, closed, opened again, with another model,
// with one on a server, turned off. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/crowler/crowler-test.ts
//   DATA_DIR=/tmp/hydor-test-crowler node dist/dev/crowler-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { SessionSummary } from '../../shared/types.ts';
import { embedMissing, ensureDataTables } from '../apps/data.ts';
import { ensureTables } from '../apps/store.ts';
import { addBookmark } from '../browser/bookmarks.ts';
import { addVisit } from '../browser/history.ts';
import { fillBrowserVectors, vectorTable } from '../browser/meaning.ts';
import { appTables } from '../connections/apps.ts';
import { kvGet, kvSet, openDb } from '../db.ts';
import { API_LIST, dropLists, findAll, foundElsewhere, hashOf, makeWaiting, onEvent, setShippedForTests } from '../find/index.ts';
import { KINDS, shippedItems } from '../find/sources.ts';
import { findSections, guideTopics } from '../guide/content.ts';
import { listSettings } from '../guide/settings.ts';
import { fillVectors } from '../knowledge/indexer.ts';
import { knowledgeSchema } from '../knowledge/store.ts';
import { backfill, borrow, embed, lent, meaningReady, meaningState, queryVector, setEmbedderForTests, type Kind } from '../memory/embed.ts';
import { keysSchema } from '../memory/keys.ts';
import * as store from '../memory/store.ts';
import { fillTranscripts } from '../memory/transcripts.ts';
import { bringIn, keepVector, OWN_MODEL, roomForBoth } from '../memory/two-sets.ts';
import { findNotes } from '../memory/search.ts';
import * as vec from '../memory/vectors.ts';
import { initPages } from '../pages/store.ts';
import { setSessionExtra } from '../sessionExtra.ts';
import { Guest } from './index.ts';
import { crowlerDir, Link, ourName } from './link.ts';
import { SAMPLES } from './samples.ts';
import { fit, measure, OWN, setOf, turned, WAY } from './space.ts';
import { crowlerOn, crowlerState, fromCrowl, setCrowlerOn } from './state.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-crowler-test-'));
process.env.HYDOR_CROWLER_DIR = path.join(tmp, 'Crowler');
// No model of its own to be found or set up here, whatever this computer has.
process.env.HYDOR_EMBED_PYTHON = path.join(tmp, 'no-python');

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- made-up models ------------------------------------------------------------------------------------------------

/** A direction of its own for every name: numbers spread as a normal distribution, length one. */
const directions = new Map<string, Float32Array>();
function direction(name: string, dim: number): Float32Array {
  let v = directions.get(name);
  if (v) return v;
  let a = 7;
  for (const c of name) a = (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  v = new Float32Array(dim).map(() => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()));
  v = unit(v);
  directions.set(name, v);
  return v;
}
const alike = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
const unit = (v: Float32Array) => {
  const n = Math.sqrt(alike(v, v)) || 1;
  return v.map((x) => x / n);
};

const nth = new Map(SAMPLES.flatMap(([q, t], i) => [[q, i] as const, [t, i] as const]));
/** Words that mean the same to the made-up models. */
const SAME: Record<string, string> = { holiday: 'trip', holidays: 'trip', dozing: 'sleep', asleep: 'sleep', nod: 'sleep' };

/** A model that goes by the words of a text; `common` of every vector is the same in all, so unrelated texts score that squared. */
function madeUp(name: string, common: number, dim = 768) {
  return (text: string): Float32Array => {
    const own = new Float32Array(dim);
    // (Plain loops: a thousand texts go through here more than once.)
    const add = (v: Float32Array, k: number) => {
      for (let i = 0; i < dim; i++) own[i] += v[i] * k;
    };
    const sample = nth.get(text);
    if (sample !== undefined) {
      add(direction(`${name}/sample ${sample}`, dim), 1);
      add(direction(`${name}/${text}`, dim), 0.7);
    } else for (const w of text.toLowerCase().match(/\p{L}{4,}/gu) ?? []) add(direction(`${name}/${SAME[w] ?? w}`, dim), 1);
    const v = unit(own);
    const c = direction(`${name}/common`, dim);
    const rest = Math.sqrt(1 - common ** 2);
    return unit(v.map((x, i) => x * rest + c[i] * common));
  };
}

const ours = madeUp('ours', 0.45);
/** Texts put to Hydor's own (made-up) model, by kind. */
const asked = { query: 0, document: 0 };
const own = async (texts: string[], kind: Kind) => {
  asked[kind] += texts.length;
  return texts.map(ours);
};

// ---- a stand-in for Crowler --------------------------------------------------------------------------------------------

type Item = { id: string; title?: string; text?: string; kind?: string; version?: string };

class StandIn {
  model = 'crowler-one';
  make = madeUp('one', 0.3);
  meaning: 'ready' | 'soon' | 'off' = 'ready';
  local = true;
  learning = 0;
  shut = false;
  paused = false;
  apps = new Map<string, { key: string; name: string; local: boolean; has: Map<string, Map<string, Item>> }>();
  /** Every request, and the texts its model was given. */
  log: { at: string; body: any }[] = [];
  asked = { query: 0, document: 0 };
  private server: http.Server | null = null;
  private word = 'word-1';
  /** Its items' vectors, kept from the first search on. */
  private kept = new Map<string, Float32Array>();

  constructor(private dir: string) {}

  async open() {
    this.server = http.createServer((req, res) => {
      const parts: Buffer[] = [];
      req.on('data', (b) => parts.push(b));
      req.on('end', () => {
        const [status, body] = this.answer(req.method!, req.url!, (req.headers.authorization ?? '').replace('Bearer ', ''), parts.length ? JSON.parse(Buffer.concat(parts).toString()) : null);
        res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
      });
    });
    await new Promise<void>((r) => this.server!.listen(0, '127.0.0.1', r));
    this.word = `word-${Math.random()}`;
    fs.mkdirSync(this.dir, { recursive: true });
    this.sign({ port: (this.server.address() as { port: number }).port, word: this.word, pid: process.pid, version: '0.1.0' });
  }

  sign(d: object, mode = 0o600) {
    const file = path.join(this.dir, 'connect.json');
    fs.rmSync(file, { force: true });
    fs.writeFileSync(file, JSON.stringify(d));
    fs.chmodSync(file, mode);
  }

  async close() {
    fs.rmSync(path.join(this.dir, 'connect.json'), { force: true });
    this.server?.closeAllConnections();
    await new Promise((r) => this.server?.close(r));
    this.server = null;
  }

  private vectorOf(i: Item): Float32Array {
    const text = `${i.title ?? ''} ${i.text ?? ''}`;
    const key = `${this.model} ${text}`;
    return this.kept.get(key) ?? this.kept.set(key, this.make(text)).get(key)!;
  }

  warm() {
    for (const has of this.app.has.values()) for (const i of has.values()) this.vectorOf(i);
  }

  count = (at: string) => this.log.filter((l) => l.at === at).length;
  get app() {
    return [...this.apps.values()][0];
  }

  private answer(method: string, url: string, key: string, body: any): [number, unknown] {
    const at = `${method} ${url}`;
    this.log.push({ at, body });
    if (at === 'POST /v1/apps/connect') {
      if (key !== this.word) return [401, { error: 'no' }];
      if (this.shut) return [403, { error: 'shut out' }];
      const k = `key-${Math.random()}`;
      this.apps.set(body.id, { key: k, name: body.name, local: body.local, has: new Map() });
      return [200, { key: k }];
    }
    const [id, app] = [...this.apps].find(([, a]) => a.key === key) ?? [];
    if (!app) return [401, { error: 'unknown' }];
    const list = (name: string) => app.has.get(name) ?? app.has.set(name, new Map()).get(name)!;
    if (at === 'GET /v1/status') {
      const here = this.local || !app.local;
      return [200, { id, items: 0, passages: 0, learning: this.learning, meaning: here ? this.meaning : 'off', vectors: this.meaning === 'off' ? null : { model: this.model, dimensions: 768, local: this.local } }];
    }
    if (at === `DELETE /v1/apps/${id}`) return [200, this.apps.delete(id!)];
    if (at === 'POST /v1/wake') return [200, {}];
    if (at === 'POST /v1/known') {
      const has = list(body.source);
      return [200, Object.fromEntries((body.ids as string[]).flatMap((i) => (has.has(i) ? [[i, has.get(i)!.version]] : [])))];
    }
    if (url.startsWith('/v1/ingest/')) {
      const has = list(url.slice('/v1/ingest/'.length));
      const items = (body.items ?? []) as Item[];
      if (items.some((i) => !i.id || !(i.title || i.text))) return [400, { error: 'an empty item' }];
      if (body.done === 'whole') for (const i of [...has.keys()]) if (!body.same?.includes(i) && !items.some((x) => x.id === i)) has.delete(i);
      for (const i of body.gone ?? []) has.delete(i);
      for (const i of items) has.set(i.id, i);
      return [200, { taken: items.length, warnings: [] }];
    }
    if (at === 'POST /v1/search') {
      const q = this.make(body.text);
      const found = (body.filter.sources as string[]).flatMap((source) => [...list(source).values()].map((i) => ({ item: { ext: i.id, source }, score: alike(q, this.vectorOf(i)) })));
      return [200, { results: found.filter((f) => f.score > 0.25).sort((a, b) => b.score - a.score).slice(0, body.limit) }];
    }
    if (at === 'POST /v1/embeddings') {
      const texts = body.input as string[];
      const kind = body.input_type === 'query' ? 'query' : 'document';
      if (this.paused && kind === 'document') return [503, { error: 'paused' }];
      const bad = texts.findIndex((t) => t.includes('unreadable'));
      if (bad >= 0) return [400, { error: `Text number ${bad + 1} cannot be read` }];
      this.asked[kind] += texts.length;
      return [200, { model: this.model, data: texts.map((t, index) => ({ index, embedding: Buffer.from(this.make(t).buffer).toString('base64') })) }];
    }
    return [404, { error: 'nothing here' }];
  }
}

const crowler = new StandIn(process.env.HYDOR_CROWLER_DIR);

// ---- the way in ------------------------------------------------------------------------------------------------------

test('the way in: nothing without Crowler; a key asked for once and kept; lost, asked for again; shut out, left alone', async () => {
  const db = openDb(path.join(tmp, 'link.db'));
  let anew = 0;
  const link = new Link(db, () => anew++);
  assert.equal(crowlerDir(), process.env.HYDOR_CROWLER_DIR);
  assert.equal(crowlerState(db).status, 'absent', 'no folder of Crowler’s: it was never here');
  assert.equal(await link.ask('GET', '/v1/status'), null);
  await crowler.open();
  // Asked for by two at once: one key.
  const two = await Promise.all([link.ask<{ meaning: string }>('GET', '/v1/status'), link.ask<{ meaning: string }>('GET', '/v1/status')]);
  assert.deepEqual(two.map((s) => s?.meaning), ['ready', 'ready']);
  assert.equal(crowler.count('POST /v1/apps/connect'), 1);
  assert.equal(anew, 1, 'everything is to be handed in');
  assert.deepEqual(crowler.log[0].body, { ...ourName(), local: true }, 'and its texts stay on this computer');
  assert.match(ourName().id, /^hydor-[0-9a-f]{8}$/, 'a copy with a data folder of its own is an app of its own');
  // Crowler does not know the key any more.
  crowler.apps.clear();
  assert.ok(await link.ask('GET', '/v1/status'), 'answered with a new key');
  assert.equal(anew, 2);
  // What it cannot take is told apart from what it cannot do now.
  assert.equal((await link.answer('POST', '/v1/ingest/x', { items: [{ id: '1' }], done: 'part' }))?.status, 400);
  // Started again: another port, and the key is still good.
  await crowler.close();
  assert.equal(await link.answer('GET', '/v1/status'), null);
  await crowler.open();
  assert.ok(await link.ask('GET', '/v1/status'));
  assert.equal(anew, 2, 'what was handed in is still there');
  // Shut out in Crowler's settings: not asked again.
  crowler.apps.clear();
  crowler.shut = true;
  assert.equal(await link.ask('GET', '/v1/status'), null);
  assert.equal(link.out, true);
  const n = crowler.log.length;
  assert.equal(await link.ask('GET', '/v1/status'), null);
  assert.equal(crowler.log.length, n);
  crowler.shut = false;
  await crowler.close();
});

test('the way in: a file others could have written, or one left by a program that is gone, counts for nothing', async () => {
  const db = openDb(path.join(tmp, 'door.db'));
  const link = new Link(db, () => {});
  await crowler.open();
  const file = path.join(process.env.HYDOR_CROWLER_DIR!, 'connect.json');
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  crowler.sign({ ...d, pid: 2 ** 30 });
  assert.equal(await link.ask('GET', '/v1/status'), null, 'no such program');
  crowler.sign({ ...d, port: 0 });
  assert.equal(await link.ask('GET', '/v1/status'), null, 'no port');
  if (process.platform !== 'win32') {
    crowler.sign(d, 0o666);
    assert.equal(await link.ask('GET', '/v1/status'), null, 'open to everyone');
  }
  crowler.sign(d);
  assert.ok(await link.ask('GET', '/v1/status'));
  await link.leave();
  assert.equal(crowler.apps.size, 0, 'left: Crowler forgets it');
  assert.equal(kvGet(db, 'crowler.key'), '');
  await crowler.close();
});

test('the way in: Crowler’s folder on this system, and no other', async () => {
  const was = { ...process.env };
  const home = path.join(tmp, 'home');
  const settings = process.platform === 'darwin' ? path.join(home, 'Library', 'Application Support') : path.join(home, 'settings');
  delete process.env.HYDOR_CROWLER_DIR;
  Object.assign(process.env, { HOME: home, USERPROFILE: home, APPDATA: settings, XDG_CONFIG_HOME: settings });
  const [before, now] = ['Crowl', 'Crowler'].map((name) => new StandIn(path.join(settings, name)));
  try {
    const db = openDb(path.join(tmp, 'folder.db'));
    const link = new Link(db, () => {});
    assert.equal(crowlerDir(), path.join(settings, 'Crowler'));
    // One from before it was called Crowler is not looked for.
    await before.open();
    assert.equal(crowlerState(db).status, 'absent');
    assert.equal(await link.ask('GET', '/v1/status'), null);
    await now.open();
    assert.notEqual(crowlerState(db).status, 'absent');
    assert.ok(await link.ask('GET', '/v1/status'));
    assert.equal(before.log.length, 0);
  } finally {
    for (const k of ['HOME', 'USERPROFILE', 'APPDATA', 'XDG_CONFIG_HOME', 'HYDOR_CROWLER_DIR'])
      if (was[k] === undefined) delete process.env[k];
      else process.env[k] = was[k];
    for (const s of [before, now]) await s.close();
  }
});

// ---- its vectors on Hydor's scale ------------------------------------------------------------------------------------

test('scale: what fits scores as with Hydor’s own model, what does not too, and the order stays the model’s', () => {
  assert.equal(OWN.model, OWN_MODEL, 'another model of Hydor’s own: measure OWN again (scripts/memory-embeddings/README.md)');
  for (const dim of [768, 512, 1024]) {
    const make = madeUp(`scale ${dim}`, 0.3, dim);
    const [q, t] = [0, 1].map((k) => SAMPLES.map((s) => make(s[k])));
    const f = fit(q, t)!;
    assert.ok(f, `${dim} numbers`);
    const [tq, tt] = [q.map((v) => turned(v, 'query', f)), t.map((v) => turned(v, 'document', f))];
    for (const v of [...tq, ...tt]) assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-5, 'of length one');
    const scores = tq.map((v) => tt.map((w) => alike(v, w)));
    const right = scores.reduce((s, r, i) => s + r[i], 0) / scores.length;
    const other = scores.reduce((s, r, i) => s + r.reduce((a, x, j) => a + (i === j ? 0 : x), 0), 0) / (scores.length * (scores.length - 1));
    assert.ok(Math.abs(right - OWN.right) < 0.001 && Math.abs(other - OWN.other) < 0.001, `${right} ${other}`);
    let texts = 0;
    tt.forEach((v, i) => tt.slice(i + 1).forEach((w) => (texts += alike(v, w))));
    assert.ok(Math.abs(texts / ((tt.length * (tt.length - 1)) / 2) - OWN.texts) < 0.001);
    // Kept on its own levels, four bits a number, little of it is lost.
    const set = setOf('scale', f);
    const table = vec.vectorSet('scale', set.levels);
    const code = vec.quantize(tt[3], table);
    const back = new Float32Array(vec.DIM);
    for (let i = 0; i < vec.DIM; i++) back[i] = set.levels[i * 16 + (i & 1 ? code[i >> 1] >> 4 : code[i >> 1] & 15)];
    assert.ok(alike(unit(back), tt[3]) > 0.985, String(alike(unit(back), tt[3])));
    assert.ok(Math.abs(set.spread - measure(q.map((v) => v.slice(0, 766)).map(unit), t.map((v) => v.slice(0, 766)).map(unit)).out / OWN.out) < 0.05);
  }
  // A model that tells nothing apart is of no use.
  const blind = SAMPLES.map((s, i) => direction(`blind ${i} ${s[0]}`, 768));
  assert.equal(fit(blind, blind.toReversed()), null);
});

test('scale: what stands out does so by the same measure, though the model tells right from wrong better', () => {
  const db = openDb(path.join(tmp, 'spread.db'));
  const scores = Array.from({ length: 400 }, (_, i) => Math.sin(i * 12.9898) * 0.1);
  const plain = vec.bulkStats(scores);
  vec.useVectorSet(db, vec.vectorSet('wide', new Float32Array(vec.DIM * 16).map((_, i) => (i % 16) * 0.01), 1.25));
  const wide = vec.bulkStats(scores);
  assert.ok(Math.abs(wide.sd / plain.sd - 1.25) < 1e-9 && wide.mean === plain.mean);
  vec.useVectorSet(db, null);
  assert.deepEqual(vec.bulkStats(scores), plain);
});

// ---- two sets in the database ----------------------------------------------------------------------------------------

test('two sets: one is made beside the other, they change places and back, and what is of another text goes', async () => {
  const db = openDb(path.join(tmp, 'sets.db'));
  // Made by a version that knew one set only.
  db.exec('drop table if exists browser_vectors');
  db.exec('create table browser_vectors (kind text not null, ref text not null, hash text not null, model text not null, code blob not null, primary key (kind, ref))');
  db.prepare("insert into browser_vectors values ('history', '1', 'h1', ?, x'01')").run(OWN_MODEL);
  roomForBoth(db, 'browser_vectors');
  roomForBoth(db, 'browser_vectors');
  const rows = () => (db.prepare('select ref, hash, model, hex(code) as code, other_model as om, hex(other_code) as oc from browser_vectors order by ref').all() as Record<string, string>[]).map((r) => Object.values(r).join(' ').trim());
  const put = (aside: boolean, ref: string, hash: string, model: string, code: string) => db.prepare(keepVector('browser_vectors', ['kind', 'ref'], ['hash'], aside)).run('history', ref, hash, model, Buffer.from(code, 'hex'));
  // Beside: a known one, a new one, and one of a text that changed meanwhile.
  put(true, '1', 'h1', 'c/1', '0A');
  put(true, '2', 'h2', 'c/1', '0B');
  put(true, '1', 'hx', 'c/1', '0C');
  assert.deepEqual(rows(), [`1 h1 ${OWN_MODEL} 01 c/1 0A`, '2 h2 c/1 0B']);
  await bringIn(db, 'c/1');
  await bringIn(db, 'c/1');
  assert.deepEqual(rows(), [`1 h1 c/1 0A ${OWN_MODEL} 01`, '2 h2 c/1 0B'], 'begun twice, it is still done once');
  // In use: made anew from the same text the other stays, from another text it goes.
  put(false, '1', 'h1', 'c/1', '0D');
  assert.equal(rows()[0], `1 h1 c/1 0D ${OWN_MODEL} 01`);
  put(false, '1', 'h3', 'c/1', '0E');
  assert.equal(rows()[0], '1 h3 c/1 0E');
  // Back to its own: a row without one keeps what it has, and says whose that is.
  put(true, '1', 'h3', OWN_MODEL, '02');
  await bringIn(db, OWN_MODEL);
  assert.deepEqual(rows(), [`1 h3 ${OWN_MODEL} 02 c/1 0E`, '2 h2 c/1 0B']);
  // Another model of Crowler's: beside its own only the newest is kept.
  put(true, '1', 'h3', 'd/1', '0F');
  assert.equal(rows()[0], `1 h3 ${OWN_MODEL} 02 d/1 0F`);
  await bringIn(db, 'd/1');
  put(false, '2', 'h2', 'd/1', '10');
  assert.deepEqual(rows(), [`1 h3 d/1 0F ${OWN_MODEL} 02`, '2 h2 d/1 10']);
});

// ---- the whole of it -------------------------------------------------------------------------------------------------

const db = openDb(path.join(tmp, 'whole.db'));
const summaries = new Map<string, SessionSummary>();
const told: unknown[] = [];
const d = {
  db,
  sessions: { list: () => ({ sessions: [...summaries.values()], total: summaries.size }), summary: (k: string) => summaries.get(k) ?? null },
  scheduler: { list: () => [] },
  broadcast: (e: unknown) => void told.push(e),
} as unknown as ConstructorParameters<typeof Guest>[0];
/** What the parts of the app make when it starts. */
const tables = (of: typeof db) => [ensureTables, ensureDataTables, initPages, appTables, vectorTable, knowledgeSchema].forEach((make) => make(of));
const session = (id: string, title: string) => {
  const s = { key: `claude:${id}`, agent: 'claude', id, title, cwd: '/tmp', updatedAt: Date.now() } as SessionSummary;
  summaries.set(s.key, s);
  return s;
};
const G = { scope: 'global' as const, scopeKey: '' };
const said = (key: string, text: string) => db.prepare("insert into chunk_text (key, kind, ts, text) values (?, 'user', ?, ?)").run(key, Date.now(), text);

let guest: Guest;
/** Looks at once, and again, until it goes like this (for a good while: the computer may be busy). */
async function until(what: string | (() => boolean), ms = 90_000) {
  const there = () => (typeof what === 'string' ? crowlerState(db).status === what : what());
  for (const end = Date.now() + ms; !there(); ) {
    if (Date.now() > end) assert.fail(`never ${typeof what === 'string' ? what : 'so'}: ${crowlerState(db).status}`);
    guest.soon(0);
    await sleep(5);
  }
}
/** Every vector there is: how many rows of a table say this model, and keep one of the other beside. */
const have = (table: string, model: string, beside?: string) =>
  (db.prepare(`select count(*) as n from ${table} where model = ?${beside ? ' and other_model = ?' : ''}`).get(...[model, beside].filter((x) => x !== undefined)) as { n: number }).n;
const TABLES: Record<string, number> = { memory_vectors: 2, session_vectors: 2, browser_vectors: 2, kb_vectors: 1, app_data_vec: 1 };

test('without Crowler: search by meaning with the model here', async () => {
  kvSet(db, 'memory.meaning', '1');
  setEmbedderForTests(own);
  vec.setCodebookForTests(new Float32Array(vec.DIM * 16).map((_, i) => -0.12 + ((i % 16) * 0.24) / 15));
  setShippedForTests(new Map(shippedItems(db).map((it) => [hashOf(it.text), vec.quantize(ours(it.text))])));
  dropLists();
  tables(db);
  session('lisbon', 'Plan the trip to Lisbon');
  session('secret', 'The takeover of the harbour company');
  setSessionExtra(db, 'claude:secret', { confidential: true });
  store.addEntry(db, { ...G, text: 'The user prefers window seats on trains.' }, { source: 'user' });
  store.addEntry(db, { ...G, text: 'Tram tickets for Lisbon are bought at the kiosk.' }, { source: 'user' });
  said('claude:lisbon', 'Book the tram tour and the fado evening for Saturday.');
  said('claude:lisbon', 'Which hotel has a view of the river from the breakfast room?');
  addVisit(db, 'https://example.org/azulejos', 'How painted tiles are made');
  addBookmark(db, { url: 'https://example.org/ferry', title: 'Timetable of the river ferry' });
  db.prepare("insert into kb_docs (id, base, source, path, title, format, size, mtime, status, indexed_at) values (1, 'b', 's', '/tmp/lease.txt', 'Lease', 'text', 1, 1, 'ready', 1)").run();
  db.prepare('insert into kb_chunks (doc, seq, text) values (1, 0, ?)').run('Dogs and cats need the written consent of the landlord.');
  db.prepare("insert into app_data (app_id, collection, id, data, created_at, updated_at) values ('a', 'plants', 'r1', ?, 1, 1)").run(JSON.stringify({ name: 'Quince', note: 'Pruned in March' }));
  guest = new Guest(d);
  guest.start();
  await until('away');
  assert.equal(lent(), null);
  assert.equal(vec.VECTOR_MODEL, OWN_MODEL);
  await findAll(d, 'anything');
  await makeWaiting(db);
  // As the features do it in the background.
  for (const fill of [backfill, fillTranscripts, fillBrowserVectors, embedMissing, fillVectors]) await fill(db);
  for (const [table, n] of Object.entries(TABLES)) assert.equal(have(table, OWN_MODEL), n, table);
  assert.equal((await findAll(d, 'holiday in Lisbon')).sessions[0]?.key, 'claude:lisbon');
  assert.equal(await foundElsewhere('anything', ['catalog']), null);
});

test('Crowler starts: its vectors are made beside those in use, what there is to find is handed over, and then it does the searching', async () => {
  await crowler.open();
  crowler.learning = 5;
  await until('getting-ready');
  assert.equal(meaningReady(), true, 'Hydor goes on searching meanwhile');
  await until(() => lent() !== null);
  assert.equal(crowlerState(db).status, 'getting-ready', 'its vectors are in use, but it still learns what was handed over');
  assert.equal(await foundElsewhere('anything', ['catalog']), null, 'so it is not asked yet');
  crowler.learning = 0;
  await until('in-use');
  assert.ok(told.some((e) => (e as { id?: string }).id === 'memory'), 'the pages hear of it');
  const name = `crowler-one/${WAY}`;
  assert.equal(vec.VECTOR_MODEL, name);
  for (const [table, n] of Object.entries(TABLES)) assert.equal(have(table, name, OWN_MODEL), n, `${table}: all have one, and keep the other`);
  assert.ok(have('find_vectors', name) >= shippedItems(db).length, 'what ships has its vectors made here');
  assert.equal(crowler.asked.query, SAMPLES.length, 'the samples, once');
  const app = crowler.app;
  assert.deepEqual([...app.has.keys()].sort(), [...KINDS, API_LIST].sort());
  assert.deepEqual([...app.has.get('sessions')!.keys()], ['s:claude:lisbon'], 'nothing of a confidential session');
  assert.ok(app.has.get('api')!.size > 20 && app.has.get('guide')!.size > 100);
});

test('in use: the search box, agents’ questions about the app and its settings, notes and messages', async () => {
  // The stand-in makes over a thousand vectors at its first search: too slow for the search box where the computer is busy.
  crowler.warm();
  const before = { ...asked };
  crowler.log.length = 0;
  const r = await findAll(d, 'keep the computer from dozing');
  assert.equal(r.meaning, true);
  assert.deepEqual(r.alike.slice(0, 2).map((a) => a.id).sort(), ['guide:app#keep-the-computer-awake', 'opt:general:Keep the computer awake']);
  const searches = crowler.log.filter((l) => l.at === 'POST /v1/search');
  assert.deepEqual(searches.map((s) => [s.body.typing, s.body.as_is, s.body.filter.sources.includes('sessions')]).sort(), [[true, true, false], [true, true, true]].sort());
  assert.equal((await findAll(d, 'holiday in Lisbon')).sessions[0]?.key, 'claude:lisbon');
  // Its order leads, whatever the vectors here say.
  const all = (await foundElsewhere('settings of the app', ['catalog'], { limit: 5 }))!;
  assert.equal(all.length, 5);
  assert.deepEqual((await findAll(d, 'settings of the app', ['settings'])).alike.slice(0, all.length).map((a) => a.id).sort(), all.sort());
  // The guide, its part for agents among it.
  const api = guideTopics().find((t) => t.id === 'api')!;
  const some = api.sections[3];
  const hits = await findSections(db, `${some.title} ${some.text.slice(0, 300)}`, 5);
  assert.equal(`${hits[0].topic.id}#${hits[0].section.id}`, `api#${some.id}`);
  assert.equal(hits.length, 5);
  // The settings as agents ask for them.
  const found = (await listSettings({ app: null as never }, { q: 'computer dozing overnight', values: '0' })).sections as { id: string; options: { label: string }[] }[];
  assert.equal(`${found[0].id}: ${found[0].options[0].label}`, 'general: Keep the computer awake');
  assert.ok(found.flatMap((s) => s.options).length <= 10);
  const none = (await listSettings({ app: null as never }, { q: 'computer dozing overnight', section: 'memory', values: '0' })).sections as { id: string }[];
  assert.ok(none.every((s) => s.id === 'memory'), 'only of the section asked for');
  // Vectors come from Crowler, on Hydor's scale.
  const v = (await queryVector(db, 'something nobody wrote about', { wait: true }))!;
  assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-5);
  assert.deepEqual(asked, before, 'the model here is not asked');
  assert.equal(meaningState(db).status, 'ready');
});

test('in use: what is new is handed over and gets its vector; what is gone goes', async () => {
  crowler.log.length = 0;
  const s = session('porto', 'Repair of the garden gate');
  onEvent({ t: 'sessions', upsert: [s] }, d);
  await until(() => crowler.app.has.get('sessions')!.has('s:claude:porto'));
  const taken = crowler.log.filter((l) => l.at === 'POST /v1/ingest/sessions');
  assert.deepEqual(taken.map((t) => [t.body.items?.length, t.body.done]), [[1, 'part']], 'only what changed');
  // The same again: nothing is sent.
  onEvent({ t: 'sessions', upsert: [s] }, d);
  await sleep(30);
  guest.soon(0);
  await sleep(30);
  assert.equal(crowler.count('POST /v1/ingest/sessions'), 1);
  summaries.delete(s.key);
  onEvent({ t: 'sessions', upsert: [], remove: [s.key] }, d);
  await until(() => !crowler.app.has.get('sessions')!.has('s:claude:porto'));
  assert.deepEqual([...crowler.app.has.get('sessions')!.keys()], ['s:claude:lisbon']);
});

test('a text its model cannot read gets a vector that is like nothing, and the others theirs', async () => {
  const [a, b, c] = (await embed(db, ['The first text', 'an unreadable one', 'The third text'], 'document', { wait: true }))!;
  assert.ok(Math.hypot(...a) > 0.99 && Math.hypot(...c) > 0.99);
  assert.ok(alike(a, b) < alike(a, c), 'no words of its own');
  assert.ok(await embed(db, ['an unreadable one'], 'document', { wait: true }), 'alone too');
  crowler.paused = true;
  assert.equal(await embed(db, ['The first text'], 'document', { wait: true }), null, 'paused: not now');
  assert.ok(await queryVector(db, 'a question', { wait: false }), 'but questions are answered');
  crowler.paused = false;
});

/** How often Hydor looks in vain until it searches by itself. */
async function looks(): Promise<number> {
  for (let n = 1; n < 20; n++) {
    await guest.look();
    if (!lent()) return n;
  }
  return Infinity;
}

test('Crowler is closed: after a little Hydor searches by itself, with the vectors it had; opened again, nothing is made anew', async () => {
  const name = `crowler-one/${WAY}`;
  await crowler.close();
  const before = { ...asked };
  assert.equal(await looks(), 4, 'it may only be starting anew');
  assert.equal(crowlerState(db).status, 'away');
  assert.equal(vec.VECTOR_MODEL, OWN_MODEL);
  assert.equal(await foundElsewhere('anything', ['catalog']), null);
  for (const [table, n] of Object.entries(TABLES)) assert.equal(have(table, OWN_MODEL, name), n, table);
  store.addEntry(db, { ...G, text: 'The ferry does not run on Sundays.' }, { source: 'user' });
  await backfill(db);
  assert.equal((await findAll(d, 'holiday in Lisbon')).sessions[0]?.key, 'claude:lisbon');
  await makeWaiting(db);
  // (The other text: a session that came and went while Crowler's vectors were in use.)
  assert.ok(asked.document - before.document <= 2, `${asked.document - before.document} texts`);
  const theirs = { ...crowler.asked };
  await crowler.open();
  await until('in-use');
  assert.equal(vec.VECTOR_MODEL, name);
  assert.equal(crowler.asked.document - theirs.document, 1, 'the new note');
  assert.equal(crowler.asked.query, theirs.query, 'how its vectors are turned is known');
  assert.equal(have('memory_vectors', name), 3);
});

test('Crowler is closed while somebody searches: the model here is back sooner; and at once when Crowler says no', async () => {
  // A question put to it, or one while it is known to be away.
  for (const o of [{ wait: true }, { wait: false }]) {
    await crowler.close();
    assert.ok(lent());
    if (!o.wait) await guest.look();
    assert.equal(await queryVector(db, `the ferry on Sundays, ${o.wait}`, o), null);
    assert.equal(await looks(), o.wait ? 2 : 1);
    assert.ok(await queryVector(db, 'the ferry on Mondays', { wait: false }), 'its own model answers');
    await crowler.open();
    await until('in-use');
  }
  crowler.meaning = 'off';
  assert.equal(await looks(), 1);
  crowler.meaning = 'ready';
  await until('in-use');
});

test('another model in Crowler: its own set, made while Hydor’s own does the searching', async () => {
  crowler.model = 'crowler-two';
  crowler.make = madeUp('two', 0.2);
  const name = `crowler-two/${WAY}`;
  assert.equal(await embed(db, ['The first text'], 'document', { wait: true }), null, 'vectors of two models are never mixed');
  await until(() => lent()?.set.name === name);
  await until('in-use');
  for (const [table, n] of Object.entries(TABLES)) assert.equal(have(table, name), table === 'memory_vectors' ? 3 : n, table);
  assert.equal((db.prepare("select count(*) as n from memory_vectors where other_model like 'crowler-one%'").get() as { n: number }).n, 0);
  crowler.warm();
  assert.equal((await findAll(d, 'holiday in Lisbon')).sessions[0]?.key, 'claude:lisbon');
});

test('a model that tells nothing apart, one on a server, one that is still coming', async () => {
  // On a server: no text of Hydor's goes there, so it searches by itself.
  crowler.local = false;
  await until('elsewhere');
  await until(() => lent() === null);
  crowler.local = true;
  await until('in-use');
  // Useless ones are left alone.
  crowler.model = 'crowler-blind';
  const make = crowler.make;
  crowler.make = (t) => direction(`blind ${t}`, 768);
  await until('unfit');
  assert.equal(lent(), null);
  const n = crowler.asked.query;
  guest.soon(0);
  await sleep(30);
  assert.equal(crowler.asked.query, n, 'the samples are not put to it again');
  crowler.model = 'crowler-two';
  crowler.make = make;
  await until('in-use');
  crowler.meaning = 'soon';
  await until('getting-ready');
  crowler.meaning = 'ready';
  await until('in-use');
});

test('the app ended while the sets changed places: finished at the next start', async () => {
  const name = `crowler-two/${WAY}`;
  guest.stop();
  // As if it had been ended half-way through going back to its own.
  kvSet(db, 'crowler.set', '');
  kvSet(db, 'crowler.moving', '1');
  db.prepare('update memory_vectors set model = other_model, code = other_code, other_model = model, other_code = code where entry = 1 and other_model is not null').run();
  borrow(db, null);
  await crowler.close();
  guest = new Guest(d);
  guest.start();
  await until('away');
  assert.equal(kvGet(db, 'crowler.moving'), '');
  assert.equal(vec.VECTOR_MODEL, OWN_MODEL);
  assert.equal(have('memory_vectors', OWN_MODEL, name) + have('memory_vectors', name), 3);
  await crowler.open();
  await until('in-use');
  // Started again with Crowler's in use: they are from the first moment.
  guest.stop();
  borrow(db, null);
  guest = new Guest(d);
  guest.start();
  assert.equal(vec.VECTOR_MODEL, name);
  const n = crowler.asked.document;
  await until('in-use');
  assert.equal(crowler.asked.document, n, 'and nothing is made anew');
  assert.equal(crowler.count('POST /v1/ingest/catalog') > 0, true);
});

test('what was kept while the app was called Crowl moves over: the vectors in place, the key, and that it is off', async () => {
  const kept = () => (db.prepare("select k from kv where k like 'crowl%' order by k").all() as { k: string }[]).map((r) => r.k);
  guest.stop();
  borrow(db, null);
  const names = kept();
  const [made, keys] = [crowler.asked.document, crowler.count('POST /v1/apps/connect')];
  // As the version before left it: Crowl's names, also for its model, whose vectors are the same ones.
  db.prepare("update kv set k = 'crowl' || substr(k, 8), v = replace(v, 'crowler-', 'crowl-') where k like 'crowler.%'").run();
  const both = (db.prepare("select name from sqlite_master where type = 'table' and sql like '%other_model%' order by name").all() as { name: string }[]).map((t) => t.name);
  assert.deepEqual(both, ['app_data_vec', 'browser_vectors', 'find_vectors', 'kb_vectors', 'memory_vectors', 'session_vectors']);
  for (const table of both) db.exec(`update ${table} set model = replace(model, 'crowler-', 'crowl-'), other_model = replace(other_model, 'crowler-', 'crowl-')`);
  assert.equal(have('memory_vectors', `crowl-two/${WAY}`), 3);
  guest = new Guest(d);
  guest.start();
  assert.equal(vec.VECTOR_MODEL, `crowler-two/${WAY}`);
  assert.deepEqual(kept(), names);
  for (const table of both) assert.equal((db.prepare(`select count(*) as n from ${table} where model like 'crowl-%' or other_model like 'crowl-%'`).get() as { n: number }).n, 0, table);
  assert.equal(have('memory_vectors', `crowler-two/${WAY}`), 3);
  await until('in-use');
  assert.equal(crowler.asked.document, made, 'nothing is made anew');
  assert.equal(crowler.count('POST /v1/apps/connect'), keys, 'and no other key is asked for');
  const other = openDb(path.join(tmp, 'named.db'));
  kvSet(other, 'crowl.on', '0');
  fromCrowl(other);
  assert.equal(crowlerOn(other), false);
  kvSet(other, 'crowl.on', '1');
  fromCrowl(other);
  assert.equal(crowlerOn(other), false, 'what stands under the new name is newer');
  assert.equal(kvGet(other, 'crowl.on'), undefined);
});

test('turned off: Crowler forgets Hydor; on again, it starts anew', async () => {
  setCrowlerOn(db, false);
  await until(() => lent() === null && crowler.apps.size === 0);
  assert.deepEqual(crowlerState(db), { on: false, status: 'off' });
  assert.equal(await foundElsewhere('anything', ['catalog']), null);
  const n = crowler.log.length;
  guest.soon(0);
  await sleep(30);
  assert.equal(crowler.log.length, n, 'and is left alone');
  crowler.shut = true;
  setCrowlerOn(db, true);
  await until('shut-out');
  crowler.shut = false;
  // Let in again by the person: turned off and on here, Hydor asks once more.
  setCrowlerOn(db, false);
  setCrowlerOn(db, true);
  await until('in-use');
  // Search by meaning off: nothing of it is wanted from Crowler either.
  kvSet(db, 'memory.meaning', '0');
  await until(() => crowler.apps.size === 0 && lent() === null);
  kvSet(db, 'memory.meaning', '1');
  await until('in-use');
});

test('no model here: Crowler’s is in use at once, and none is set up while it comes', async () => {
  guest.stop();
  borrow(db, null);
  setEmbedderForTests(null);
  dropLists();
  const d2 = { ...d, db: openDb(path.join(tmp, 'fresh.db')) } as typeof d;
  tables(d2.db);
  kvSet(d2.db, 'memory.meaning', '1');
  store.addEntry(d2.db, { ...G, text: 'The ferry does not run on Sundays.' }, { source: 'user' });
  await crowler.close();
  crowler.meaning = 'soon';
  await crowler.open();
  const g = new Guest(d2);
  assert.ok((await g.look()) > 0);
  assert.equal(lent(), null);
  crowler.meaning = 'ready';
  crowler.learning = 1;
  await g.look();
  assert.equal(vec.VECTOR_MODEL, `crowler-two/${WAY}`, 'though not everything has a vector yet');
  assert.equal(meaningState(d2.db).status, 'ready');
  for (let i = 0; i < 400 && meaningState(d2.db).embedded < 1; i++) await sleep(20);
  g.stop();
  borrow(d2.db, null);
});

test('records still without a vector when the database closes, before their turn or while the model works: left alone', async () => {
  const late = openDb(path.join(tmp, 'late.db'));
  ensureDataTables(late);
  late.prepare("insert into app_data (app_id, collection, id, data, created_at, updated_at) values ('a', 'plants', 'r1', ?, 1, 1)").run(JSON.stringify({ name: 'Quince' }));
  let asked = 0;
  setEmbedderForTests(async (texts) => {
    asked++;
    late.close();
    return texts.map(() => new Float32Array(vec.DIM));
  });
  assert.equal(await embedMissing(late), 0);
  assert.equal(asked, 1);
  assert.equal(await embedMissing(late), 0);
  assert.equal(asked, 1);
  setEmbedderForTests(null);
});

test('a database of the version before: whatever touches its vectors first after the start finds room for both sets', async () => {
  const file = path.join(tmp, 'before.db');
  let was = openDb(file);
  tables(was);
  keysSchema(was);
  kvSet(was, 'memory.meaning', '1');
  const noted = store.addEntry(was, { ...G, text: 'The user prefers window seats on trains.' }, { source: 'user' });
  was.prepare("insert into memory_keys (entry, text, created_at) values (?, 'book a train to the coast', 1)").run((noted as { id: number }).id);
  setEmbedderForTests(own);
  await backfill(was);
  const all = ['memory_vectors', 'memory_key_vectors', 'session_vectors', 'browser_vectors', 'kb_vectors', 'app_data_vec'];
  const room = (table: string) => (was.prepare(`pragma table_info(${table})`).all() as { name: string }[]).filter((c) => c.name.startsWith('other_')).length === 2;
  // Each in its turn is the first in a start of the app; the notes have their vectors, so their keys come at once.
  const first: [string, string, () => unknown][] = [
    ['the notes’ background work', 'memory_key_vectors', () => backfill(was)],
    ['a search of the notes', 'memory_key_vectors', () => findNotes(was, { places: 'all', query: 'a train to the coast', wait: true })],
    ['the conversations', 'session_vectors', () => fillTranscripts(was)],
    ['the browsing', 'browser_vectors', () => fillBrowserVectors(was)],
    ['the documents', 'kb_vectors', () => fillVectors(was)],
    ['the apps’ records', 'app_data_vec', () => embedMissing(was)],
  ];
  for (const [what, table, fn] of first) {
    for (const t of all) if (room(t)) for (const c of ['other_model', 'other_code']) was.exec(`alter table ${t} drop column ${c}`);
    was.close();
    was = openDb(file);
    assert.equal(room(table), false, what);
    await fn();
    assert.equal(room(table), true, what);
  }
  assert.equal((was.prepare('select count(*) as n from memory_key_vectors where model = ?').get(OWN_MODEL) as { n: number }).n, 1);
  was.close();
  setEmbedderForTests(null);
});

// ---- run them --------------------------------------------------------------------------------------------------------

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}\n`, e);
    process.exitCode = 1;
    break;
  }
}
guest!?.stop();
await crowler.close().catch(() => {});
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${passed}/${tests.length} passed`);
process.exit(process.exitCode ?? 0);
