// The scale of Hydor's own model, as server/crowler/space.ts holds it (OWN): how alike it finds the samples (server/crowler/
// samples.ts). Run it when that model, its codebook or the samples change, and put what it prints into OWN; with other
// samples WAY goes up by one too. It takes some seconds on the CPU, with the Python find:vectors uses (scripts/find-vectors.ts):
//   OUTDIR=dist/dev node scripts/build-server.mjs scripts/memory-embeddings/own-scale.ts
//   DATA_DIR=/tmp/hydor-own-scale HYDOR_EMBED_PYTHON=/path/to/python node dist/dev/own-scale.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SAMPLES } from '../../server/crowler/samples.ts';
import { measure, OWN } from '../../server/crowler/space.ts';
import { kvSet, openDb } from '../../server/db.ts';
import { embed, kick, meaningState, stopMeaning, type Kind } from '../../server/memory/embed.ts';
import { OWN_MODEL } from '../../server/memory/two-sets.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-own-scale-'));
const db = openDb(path.join(tmp, 'scale.db'));
kvSet(db, 'memory.meaning', '1');
await kick(db, { now: true });
const vectors = async (which: 0 | 1, kind: Kind) => {
  const v = await embed(db, SAMPLES.map((s) => s[which]), kind, { wait: true, timeoutMs: 300_000 });
  if (!v) throw new Error(`The model did not answer: ${meaningState(db).detail ?? meaningState(db).status}`);
  return v;
};
const now = measure(await vectors(0, 'query'), await vectors(1, 'document'));
console.log('now   ', { model: OWN_MODEL, ...now });
console.log('kept  ', OWN);
stopMeaning();
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(0);
