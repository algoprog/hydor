// The numbers in the figures of /blog/how-hydor-remembers: the example notes and requests of how-hydor-remembers.json put
// through Hydor's own search (server/memory: the embedding model, the 4-bit vectors, FTS5, exact names, the stand-out bar)
// on the CPU, in a scratch database. It writes them into website/src/blog/how-hydor-remembers.js, between its two "data"
// marks. Run it again after changing the notes, or how memory searches (from the repository's root):
//
//   export DATA_DIR=/tmp/hydor-blog-data CUDA_VISIBLE_DEVICES= HYDOR_EMBED_PYTHON=~/.web-agent/memory/venv/bin/python
//   OUTDIR=dist/dev node scripts/build-server.mjs website/blog/data/how-hydor-remembers.ts
//   node dist/dev/how-hydor-remembers.js            # --print says what each request finds and writes nothing
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from '../../../server/db.ts';
import { embed, stopMeaning } from '../../../server/memory/embed.ts';
import { findNotes, memoryTuning, zMin } from '../../../server/memory/search.ts';
import * as store from '../../../server/memory/store.ts';
import { DIM, codebookForTests, dot, nearest, setVectors, type ScanStats } from '../../../server/memory/vectors.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) throw new Error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
const print = process.argv.includes('--print');
const root = process.cwd();
const src = JSON.parse(fs.readFileSync(path.join(root, 'website/blog/data/how-hydor-remembers.json'), 'utf8')) as { notes: string[]; requests: { id: string; text: string }[] };
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r4 = (v: number) => Math.round(v * 10_000) / 10_000;

fs.mkdirSync(process.env.DATA_DIR, { recursive: true });
const file = path.join(process.env.DATA_DIR, `example-${process.pid}.db`);
const db = openDb(file);
const repo = path.join(process.env.DATA_DIR, 'shop');
fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
const places = [{ scope: 'repo' as const, scopeKey: repo }];
// Every note as old as the others and never looked up, so that the order is the search's alone.
const at = Date.now() - 86400_000;
const ids = src.notes.map((text) => store.addEntry(db, { ...places[0], text }, { source: 'user', at }).id);
const index = new Map(ids.map((id, i) => [id, i]));

const need = <T>(v: T | null, what: string): T => {
  if (v == null) throw new Error(`${what}: the embedding model did not answer (is HYDOR_EMBED_PYTHON set, and the model downloaded?)`);
  return v;
};
const noteVectors = need(await embed(db, src.notes, 'document', { wait: true, timeoutMs: 120_000 }), 'the notes');
setVectors(db, ids.map((id, i) => ({ id, vector: noteVectors[i] })));
const queries = need(await embed(db, src.requests.map((r) => r.text), 'query', { wait: true, timeoutMs: 120_000 }), 'the requests');

const requests = [];
for (const [k, r] of src.requests.entries()) {
  const stats: ScanStats = { n: 0, mean: 0, sd: 0 };
  const hits = nearest(db, places, queries[k], { k: ids.length, min: -1, stats });
  const sims = new Array<number>(ids.length).fill(0);
  for (const h of hits) sims[index.get(h.id)!] = r3(h.score);
  const found = await findNotes(db, { places, query: r.text, vector: queries[k], limit: ids.length, unasked: true });
  const words = found.filter((f) => f.wordRank != null).sort((a, b) => a.wordRank! - b.wordRank!).map((f) => index.get(f.entry.id)!);
  const exact = found.filter((f) => f.exact).map((f) => index.get(f.entry.id)!);
  const given = found.filter((f) => f.relevant).map((f) => index.get(f.entry.id)!);
  requests.push({ id: r.id, text: r.text, mean: r4(stats.mean), sd: r4(stats.sd), sims, words, exact, given });
  if (print) {
    const bar = zMin(stats.n, memoryTuning.alphaStart);
    console.log(`\n${r.id}: "${r.text.slice(0, 90)}"  mean ${stats.mean.toFixed(3)} sd ${stats.sd.toFixed(3)}  bar z ${bar.toFixed(2)} = cosine ${(stats.mean + bar * stats.sd).toFixed(3)}  over 0.30: ${sims.filter((s) => s >= 0.3).length}`);
    for (const f of found.slice(0, 7)) console.log(`  ${f.relevant ? '*' : ' '} ${f.meaning?.toFixed(3)} z ${f.z?.toFixed(2)} word ${f.wordRank ?? '-'} ${f.exact ? 'EXACT ' : ''}${f.entry.text.slice(0, 92)}`);
    console.log(`    by words first: ${words.slice(0, 3).map((i) => src.notes[i].slice(0, 50)).join(' | ')}`);
  }
}

// One note's first numbers, as the model gives them, and the 16 levels of each: what the 4-bit figure draws.
const SHOWN = 48;
const levels = codebookForTests();
const K = levels.length / DIM;
const bits = {
  note: 0,
  values: Array.from(noteVectors[0].slice(0, SHOWN), r4),
  levels: Array.from({ length: SHOWN }, (_, d) => Array.from(levels.slice(d * K, d * K + K), r4)),
  // The same request against the same notes, with float32 vectors and with the stored 4-bit ones.
  request: requests[0].text,
  pairs: [...requests[0].sims.keys()].sort((a, b) => requests[0].sims[b] - requests[0].sims[a]).slice(0, 5).map((i) => [i, r4(dot(queries[0], noteVectors[i])), r4(requests[0].sims[i])]),
};
if (print) console.log('\nbits', JSON.stringify(bits.pairs), bits.values.slice(0, 8));

if (!print) {
  const target = path.join(root, 'website/src/blog/how-hydor-remembers.js');
  const text = fs.readFileSync(target, 'utf8');
  const [a, b] = ['/* data: start */', '/* data: end */'];
  if (!text.includes(a) || !text.includes(b)) throw new Error(`${target} has no data marks`);
  const line = `  const DATA = ${JSON.stringify({ notes: src.notes, requests, bits })};`;
  fs.writeFileSync(target, `${text.slice(0, text.indexOf(a) + a.length)}\n${line}\n  ${text.slice(text.indexOf(b))}`);
  console.log(`wrote ${line.length} characters of data into ${path.relative(root, target)}`);
}
stopMeaning();
db.close();
for (const s of ['', '-wal', '-shm']) fs.rmSync(file + s, { force: true });
process.exit(0);
