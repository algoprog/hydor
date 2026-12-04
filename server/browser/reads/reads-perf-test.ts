// The address bar's speed with 20,000 pages read (about 120,000 passages with their vectors): the line of a passage for a query
// that only a page's body has, as the address bar asks for it (suggest), words and meaning together (a made-up embedder answers
// the query), warm and from a cold start (the vectors are read from the table once). Prints the numbers; fails over 300 ms warm.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/reads/reads-perf-test.ts
//   DATA_DIR=/tmp/hydor-test-reads-perf node dist/dev/reads-perf-test.js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb, kvSet } from '../../db.ts';
import { setEmbedderForTests } from '../../memory/embed.ts';
import { BYTES, VECTOR_MODEL } from '../../memory/vectors.ts';
import { addVisit, suggest, table as historyTable } from '../history.ts';
import { readTables, saveRead } from './store.ts';
import { PREFS_KEY } from './switch.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.HYDOR_EMBED = 'off';
const PAGES = Number(process.env.READS_PERF_PAGES) || 20_000;

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-reads-perf-test-'));
const db = openDb(path.join(home, 'perf.db'), { cacheMb: 64 });
kvSet(db, PREFS_KEY, JSON.stringify({ rememberPages: true, rememberNever: [] }));
historyTable(db);
readTables(db);

const WORDS = 'filter table bits rate array hash tree graph query index vector memory cache thread queue stream model train test loss batch layer token embed rank score page text word'.split(' ');
const rng = (() => {
  let s = 12345;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
})();
const sentence = () => Array.from({ length: 14 }, () => WORDS[Math.floor(rng() * WORDS.length)]).join(' ') + '.';
const body = (i: number) => {
  const lines = Array.from({ length: 12 }, () => Array.from({ length: 4 }, sentence).join(' '));
  lines[6] += ` The unique detail number zorblat${i} is only in this body.`;
  return lines.join('\n');
};

console.log(`building ${PAGES} pages…`);
const t0 = Date.now();
const T = Date.parse('2026-11-01T10:00:00Z');
db.transaction(() => {
  for (let i = 0; i < PAGES; i++) {
    const url = `https://site${i % 500}.example.org/page-${i}`;
    addVisit(db, url, `Page ${i}`, false, T + i);
    saveRead(db, { url, title: `Page ${i}`, text: body(i), why: 'dwell' }, T + i);
  }
})();
const passages = (db.prepare('select count(*) as n from browser_read_passages').get() as { n: number }).n;
console.log(`  ${PAGES} pages, ${passages} passages, kept in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// Vectors for every passage: random codes (a code is any bytes), as a model would have made them.
const t1 = Date.now();
db.exec(`create table if not exists browser_vectors (kind text not null, ref text not null, hash text not null, model text not null, code blob not null, primary key (kind, ref))`);
const ins = db.prepare("insert or replace into browser_vectors (kind, ref, hash, model, code) values ('passage', ?, 'x', ?, ?)");
const all = db.prepare('select read_id as rid, seq from browser_read_passages').all() as { rid: number; seq: number }[];
db.transaction(() => {
  for (const r of all) ins.run(`${r.rid}:${r.seq}`, VECTOR_MODEL, crypto.randomBytes(BYTES));
})();
console.log(`  ${passages} vectors written in ${((Date.now() - t1) / 1000).toFixed(1)} s`);
setEmbedderForTests(async (texts) => texts.map(() => Float32Array.from({ length: 768 }, () => rng() - 0.5)));

const input = (q: string) => ({ q, address: null, tabs: [], bookmarks: [], prefs: { engine: 'google' as const, suggest: false } });
const target = Math.floor(PAGES / 2);
const q = `detail number zorblat${target}`;
const ms = async () => {
  const t = performance.now();
  const r = await suggest(db, input(q));
  return { t: performance.now() - t, r };
};
const cold = await ms();
const warm: number[] = [];
for (let i = 0; i < 15; i++) {
  // A different query each time, so the model's answers are not reused.
  const t = performance.now();
  const r = await suggest(db, input(`${q} ${WORDS[i]}`));
  warm.push(performance.now() - t);
  assert.ok(r.items.some((x) => x.kind === 'page' && x.url.endsWith(`/page-${target}`)), `run ${i}: the page by its body`);
}
warm.sort((a, b) => a - b);
const median = warm[Math.floor(warm.length / 2)];
const worst = warm[warm.length - 1];
assert.ok(cold.r.items.some((x) => x.kind === 'page' && x.url.endsWith(`/page-${target}`)));
console.log(`address bar, ${PAGES} pages read, ${passages} passages: first (reads the vectors in) ${cold.t.toFixed(0)} ms, then median ${median.toFixed(0)} ms, worst ${worst.toFixed(0)} ms of ${warm.length}`);
assert.ok(median < 300, `median ${median} ms`);
assert.ok(worst < 600, `worst ${worst} ms`);
setEmbedderForTests(null);
fs.rmSync(home, { recursive: true, force: true });
console.log('all passed');
