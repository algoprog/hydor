// The "when it applies" keys (server/memory/keys.ts) for the replay: the keys step run once, on a scratch copy of the base
// database, with the app's one-shot helper (counted). The copy's notes have no types (the tidy-up's typing step writes them
// over days), and the step only keys rule, pitfall, decision, preference and fact notes, so the notes are typed first
// (lean.ts typeNotes, in rounds), then keysStep runs a day at a time (it keeps at most keyTuning.perDay notes a day) until
// nothing is left to key. The keys are written to OUT/keys.json with their vectors, each tied to the text of the note it was
// written for (a replay attaches a key to its note only while the note has that text: world.ts).
//   node keys-step.js --label KEYS [--min-sim 0.35] [--max-days 40] [--resume]
// A day's call is tried up to three times (the helper sometimes answers with something that is not JSON or "did not answer with a
// tidy-up"); a day that fails all three is counted (`failedDays` in meta.json) and the run goes on with the next day, as the app does
// with each tidy step (the notes of that day are still untried, so a later day takes them). A round of typing that throws is the same.
// --resume goes on in the store copy of an earlier run of this label that stopped (its keys so far are kept), instead of starting from
// the base database.
// Needs the candidate build (keys.ts, lean.ts). On the baseline it stops with a message: there is nothing to run.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { backfill, stopMeaning } from '../../server/memory/embed.ts';
import { helperAsk } from '../../server/memory/tidy.ts';
import { memorySchema } from '../../server/memory/store.ts';
import { assertCopy, DB_BASE, OUT, sha, writeJson } from './common.ts';
import * as search from '../../server/memory/search.ts';
import { keys as keysMod, lean } from './optional.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const label = arg('label');
if (!label) throw new Error('--label NAME is needed');
if (!keysMod?.keysStep || !lean?.typeNotes) {
  console.log('STUB: this build has no keys step (server/memory/keys.ts) or typing step (server/memory/lean.ts): nothing to run. Build the candidate with WS-C and WS-A merged.');
  process.exit(0);
}
const minSim = Number(arg('min-sim', String((search as any)?.memoryTuning?.keyMinSim ?? 0.35)));
const maxDays = Number(arg('max-days', '40'));
const dir = path.join(OUT, 'runs', label);
fs.mkdirSync(dir, { recursive: true });
assertCopy(DB_BASE);
const file = path.join(dir, 'store.db');
const resume = process.argv.includes('--resume') && fs.existsSync(file);
if (!resume) fs.copyFileSync(DB_BASE, file);
const db = new Database(file) as any;
db.pragma('journal_mode = MEMORY');
memorySchema(db);
await backfill(db);

const log: { prompt: number; answer: number; ms: number; ok: boolean; kind: string }[] = [];
const inner = helperAsk(db);
const ask = async (q: any) => {
  const rec = { prompt: String(q.prompt ?? '').length + String(q.system ?? '').length, answer: 0, ms: 0, ok: false, kind: String(q.system).startsWith('You write "when it applies"') ? 'keys' : 'types' };
  log.push(rec);
  const t0 = performance.now();
  try {
    const raw = await inner(q);
    rec.answer = JSON.stringify(raw ?? '').length;
    rec.ok = true;
    return raw;
  } finally {
    rec.ms = performance.now() - t0;
  }
};

const day = 86_400_000;
const start = Date.now();
// 1. the types
let typed = 0;
let failedRounds = 0;
for (let round = 0; round < 80; round++) {
  let done: unknown[] = [];
  try {
    done = (await lean.typeNotes(db, ask, start, { asks: 12 })) as unknown[];
  } catch (e) {
    failedRounds++;
    console.warn(`types round ${round + 1} failed: ${(e as Error).message}`);
    if (failedRounds >= 5) break;
    continue;
  }
  typed += done.length;
  console.log(`types round ${round + 1}: ${done.length} typed`);
  if (!done.length) break;
}
// 2. the keys, a day at a time
const days: { day: number; notes: number; kept: number; dropped: number }[] = [];
const failedDays: { day: number; error: string }[] = [];
for (let d = 0; d < maxDays; d++) {
  let r: any = null;
  let last = '';
  for (let attempt = 1; attempt <= 3 && !r; attempt++) {
    try {
      r = await keysMod.keysStep(db, ask, start + d * day, { minSim });
    } catch (e) {
      last = (e as Error).message;
      console.warn(`keys day ${d + 1}, try ${attempt}: ${last}`);
    }
  }
  if (!r) {
    // The day is lost, not the run: its notes are untried and the next day takes them.
    failedDays.push({ day: d + 1, error: last.slice(0, 120) });
    console.warn(`keys day ${d + 1}: failed after three tries, going on`);
    if (failedDays.length >= 8) {
      console.warn('keys: eight days failed, stopping; run again with --resume');
      break;
    }
    continue;
  }
  days.push({ day: d, notes: r.notes, kept: r.kept, dropped: r.dropped });
  console.log(`keys day ${d + 1}: ${r.notes} notes, ${r.kept} keys kept, ${r.dropped} dropped`);
  if (!r.notes) break;
}

// 3. what it wrote
const rows = db
  .prepare('select k.id as id, k.entry as entry, k.text as text, k.source as source, v.code as code, e.text as note, e.type as type from memory_keys k join memory_entries e on e.id = k.entry left join memory_key_vectors v on v.key = k.id order by k.id')
  .all() as { id: number; entry: number; text: string; source: string; code: Buffer | null; note: string; type: string | null }[];
const out = rows.map((r) => ({ entry: r.entry, text: r.text, source: r.source, note: sha(r.note), type: r.type, code: r.code ? r.code.toString('base64') : null }));
fs.writeFileSync(path.join(OUT, 'keys.json'), JSON.stringify({ made: new Date().toISOString(), minSim, keys: out }));
const tried = (db.prepare('select count(*) as n from memory_keys_tried').get() as { n: number }).n;
const keyed = new Set(rows.map((r) => r.entry)).size;
const per = (k: string) => log.filter((c) => c.kind === k);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const meta = {
  label,
  when: new Date().toISOString(),
  minSim,
  typed,
  types: Object.fromEntries((db.prepare("select coalesce(type,'none') as t, count(*) as n from memory_entries where status = 'active' and kind = 'note' group by 1").all() as { t: string; n: number }[]).map((r) => [r.t, r.n])),
  keysStepDays: days.length,
  failedDays: failedDays.length,
  failedDaysList: failedDays,
  failedTypeRounds: failedRounds,
  notesTried: tried,
  notesWithKeys: keyed,
  keysKept: rows.length,
  keysDropped: sum(days.map((x) => x.dropped)),
  withoutVector: rows.filter((r) => !r.code).length,
  helper: {
    calls: log.length,
    failed: log.filter((c) => !c.ok).length,
    typeCalls: per('types').length,
    keyCalls: per('keys').length,
    promptChars: sum(log.map((c) => c.prompt)),
    answerChars: sum(log.map((c) => c.answer)),
    seconds: Math.round(sum(log.map((c) => c.ms)) / 1000),
  },
};
writeJson(path.join(dir, 'meta.json'), meta);
console.log(JSON.stringify(meta, null, 1));
stopMeaning();
db.close();
fs.rmSync(file, { force: true });
process.exit(0);
