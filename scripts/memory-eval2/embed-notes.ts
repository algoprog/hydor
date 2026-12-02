// Step 1c: a vector for every text any note had (as a document), made with the app's own embedding code (the local
// mDenseOn model on the CPU), kept in OUT/vec-docs.json by the text's hash. The replay puts them in its notes' vector
// table, so no replay waits for the model for the notes. Needs HYDOR_EMBED_PYTHON (the app's own Python is
// ~/.web-agent/memory/venv/bin/python) and the model downloaded once by the app. Run again after a new extraction: only
// new texts are embedded.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { embed, stopMeaning } from '../../server/memory/embed.ts';
import { OUT, readJson, sha, type NoteRec } from './common.ts';

const notes = readJson<NoteRec[]>(path.join(OUT, 'notes.json'));
const file = path.join(OUT, 'vec-docs.json');
const have: Record<string, string> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
// An empty database of our own: embed.ts reads only its switches from it.
const mem = new Database(':memory:');
mem.exec('create table kv (k text primary key, v text not null)');
const todo = new Map<string, string>();
for (const n of notes) for (const v of n.versions) if (!have[sha(v.text)]) todo.set(sha(v.text), v.text.trim().slice(0, 2000));
console.log(`texts: ${todo.size} to embed, ${Object.keys(have).length} kept`);
const items = [...todo];
for (let i = 0; i < items.length; i += 64) {
  const part = items.slice(i, i + 64);
  const v = await embed(mem as any, part.map((p) => p[1]), 'document', { wait: true, timeoutMs: 300_000 });
  if (!v || v.length !== part.length) throw new Error('the model did not answer (is HYDOR_EMBED_PYTHON set, and the model downloaded?)');
  part.forEach((p, j) => (have[p[0]] = Buffer.from(v[j].buffer, v[j].byteOffset, v[j].byteLength).toString('base64')));
  fs.writeFileSync(file, JSON.stringify(have));
  console.log(`  ${Math.min(i + 64, items.length)}/${items.length}`);
}
stopMeaning();
process.exit(0);
