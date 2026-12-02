// A synthetic memory store for tests that need to compare what memory delivers: a made-up embedder (each word a
// fixed random direction, a text the sum of its words'), notes with fixed times, and the deliveries of a start, a later
// message and Custom's block. Uses only what memory had before retrieval.ts's keys and pointers (retrieval-test.ts runs
// it with every new tuning key off against golden-retrieval.json, which this same file wrote on the code before them).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { MemoryType } from '../../shared/memory.ts';
import { openDb } from '../db.ts';
import type { DB } from '../db.ts';
import { backfill, setEmbedderForTests } from './embed.ts';
import { messageAdditions } from './deliver.ts';
import { memoryBlock, memoryParts } from './inject.ts';
import { findNotes, memoryTuning } from './search.ts';
import * as store from './store.ts';
import * as vec from './vectors.ts';

const directions = new Map<string, Float32Array>();
function direction(c: string): Float32Array {
  let v = directions.get(c);
  if (v) return v;
  let s = 0;
  for (const ch of c) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = (i: number) => {
    let h = (s ^ Math.imul(i + 1, 0x9e3779b9)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32 - 0.5;
  };
  v = new Float32Array(vec.DIM).map((_, i) => rnd(3 * i) + rnd(3 * i + 1) + rnd(3 * i + 2));
  directions.set(c, v);
  return v;
}

/** A made-up embedding: the sum of its words' directions, of length one. */
export function fake(text: string): Float32Array {
  const v = new Float32Array(vec.DIM);
  for (const w of store.words(text)) {
    const d = direction(w);
    for (let i = 0; i < vec.DIM; i++) v[i] += d[i];
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

/** Puts the made-up embedder and a codebook for made-up vectors in place (a test ends with `useRealEmbedder`). */
export function useFakeEmbedder() {
  setEmbedderForTests(async (texts) => texts.map(fake));
  vec.setCodebookForTests(new Float32Array(vec.DIM * 16).map((_, i) => -0.12 + ((i % 16) * 0.24) / 15));
}
export const useRealEmbedder = () => setEmbedderForTests(null);

/** The time every note of the synthetic store was made at, and the time of the deliveries: three days on. */
export const T0 = Date.UTC(2026, 10, 1, 12, 0, 0);
export const NOW = T0 + 3 * 86400_000;

export interface Synthetic {
  db: DB;
  repo: string;
  place: { scope: 'repo'; scopeKey: string };
  dir: string;
  add(text: string, o?: { scope?: 'repo' | 'global'; type?: MemoryType; title?: string; basis?: 'user' | 'checked' | 'inferred' }): number;
  close(): void;
}

/** A scratch database and a project folder in a new folder under the temp directory. */
export function scratch(): Synthetic {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-synthetic-'));
  const db = openDb(path.join(dir, 'test.db'));
  const repo = path.join(dir, 'shop');
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  const place = { scope: 'repo' as const, scopeKey: repo };
  return {
    db,
    repo,
    place,
    dir,
    add(text, o = {}) {
      const scope = o.scope ?? 'repo';
      const e = store.addEntry(db, { scope, scopeKey: scope === 'repo' ? repo : '', text, type: o.type, title: o.title, basis: o.basis }, { source: 'user', at: T0 });
      return e.id;
    },
    close() {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** The fillers of a project's catalogue, each its own words. */
export const filler = (i: number) => `Filler note ${i}: the catalogue pages list products${i} by season${i}, with photos${i} taken in the studio${i} on Fridays${i}.`;

/** A store of 50 filler notes and a handful about payments and releases, in a project and about the user. */
export function populate(s: Synthetic): Record<string, number> {
  const ids: Record<string, number> = {};
  for (let i = 0; i < 50; i++) s.add(filler(i));
  ids.retry = s.add('Stripe webhooks retry for three days with growing gaps between attempts.', { title: 'Webhook retries' });
  ids.refund = s.add('Refunds are issued from the admin page and take five working days to reach the customer.');
  ids.pay = s.add('Payments are configured in server/pay.ts only; never edit the generated client.', { type: 'rule' });
  ids.release = s.add('Releases go out from the main branch: run the full tests, tag the version and push the tag.', { type: 'rule', basis: 'user' });
  ids.event = s.add('The v2 payment release shipped last Tuesday after the migration finished.', { type: 'event' });
  ids.unchecked = s.add('The checkout page probably caches the cart for ten minutes.', { basis: 'inferred' });
  // More about the same than a message may be given: the rest are left out for room.
  for (let i = 0; i < 5; i++) ids[`retry${i}`] = s.add(`Stripe webhooks retry variant${i}: the ${['first', 'second', 'third', 'fourth', 'fifth'][i]} attempt waits longer and the failure is logged under code${i}.`);
  ids.refund2 = s.add('Partial refunds are issued per line item, never for the whole order at once.');
  ids.glob1 = s.add('The user prefers short answers without a summary at the end.', { scope: 'global', type: 'preference' });
  ids.glob2 = s.add('The user reviews diffs in the terminal before anything is committed.', { scope: 'global', type: 'preference' });
  ids.glob3 = s.add('The user writes in British English.', { scope: 'global', type: 'preference' });
  return ids;
}

/** A block without its three opening lines (the head: what memory is for, which the instructions' own tests keep). */
const body = (text: string) => text.split('\n').slice(3).join('\n');

/** Everything one run delivers at the start, with a later message and in Custom's block, as plain strings and lists. */
export async function deliveries(s: Synthetic): Promise<Record<string, unknown>> {
  const { db, repo } = s;
  const out: Record<string, unknown> = {};
  await backfill(db);
  const queries = ['how do the stripe webhooks retry after a failure', 'how are refunds issued to the customer', 'where is the payment code configured in server/pay.ts', 'refund status please', 'what is the weather like in a faraway city today'];
  for (const [i, q] of queries.entries()) {
    const stats = { n: 0, mean: 0, sd: 0 };
    const found = await findNotes(db, { places: [s.place], query: q, now: NOW, unasked: true, stats });
    out[`find${i}`] = found.map((f) => ({ id: f.entry.id, relevant: f.relevant, z: f.z == null ? null : Math.round(f.z * 1e5) / 1e5, meaning: f.meaning == null ? null : Math.round(f.meaning * 1e5) / 1e5, wordRank: f.wordRank ?? null, exact: !!f.exact }));
    out[`stats${i}`] = { n: stats.n, mean: Math.round(stats.mean * 1e5) / 1e5, sd: Math.round(stats.sd * 1e5) / 1e5 };
    const parts = await memoryParts(db, { cwd: repo, key: `claude:start${i}`, session: false, query: q, k: 5, now: NOW });
    out[`start${i}`] = { stable: body(parts.stable), request: parts.request, stableIds: parts.stableIds, requestIds: parts.requestIds };
    const first = await messageAdditions(db, { key: `claude:later${i}`, cwd: repo, query: q, cls: 'full', now: NOW, mark: true });
    out[`later${i}`] = first;
    // The same message again: nothing is given twice.
    out[`again${i}`] = await messageAdditions(db, { key: `claude:later${i}`, cwd: repo, query: q, cls: 'full', now: NOW, mark: true });
    const block = await memoryBlock(db, { cwd: repo, key: `claude:block${i}`, session: true, query: q, k: 5, now: NOW });
    out[`block${i}`] = { text: body(block.text), ids: block.ids };
    const lean = await messageAdditions(db, { key: `claude:lean${i}`, cwd: repo, query: q, cls: 'lean', now: NOW });
    out[`lean${i}`] = lean;
  }
  out.given = (db.prepare('select key, ref from memory_given order by key, ref').all() as { key: string; ref: string }[]).map((r) => `${r.key} ${r.ref}`);
  out.counts = (db.prepare('select id, given, uses, hits from memory_entries order by id').all() as { id: number; given: number; uses: number; hits: number }[]).map((r) => `${r.id}:${r.given}/${r.uses}/${r.hits}`);
  return out;
}

/** Runs the whole scenario with these tuning values set (and the original ones put back). */
export async function runScenario(tuning: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const was = { ...memoryTuning } as Record<string, unknown>;
  Object.assign(memoryTuning, tuning);
  useFakeEmbedder();
  const s = scratch();
  try {
    populate(s);
    const out = await deliveries(s);
    // The scratch folder's name is never the same twice.
    return JSON.parse(JSON.stringify(out).split(s.dir).join('<dir>'));
  } finally {
    s.close();
    useRealEmbedder();
    Object.assign(memoryTuning, was);
  }
}
