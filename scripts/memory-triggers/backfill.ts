// Runs the tidy-up's trigger step (server/memory/triggers-backfill.ts) alone, on a COPY of a database, and prints what it did.
// Never run it on the app's own database: it refuses a database outside /tmp, and a data folder outside /tmp.
//
//   mkdir -p /tmp/triggers-run && sqlite3 ~/.web-agent/web-agent.db ".backup /tmp/triggers-run/copy.db"   # a read of the original
//   CUDA_VISIBLE_DEVICES= DATA_DIR=/tmp/triggers-run/data OUTDIR=dist/dev node scripts/build-server.mjs scripts/memory-triggers/backfill.ts
//   CUDA_VISIBLE_DEVICES= DATA_DIR=/tmp/triggers-run/data node dist/dev/backfill.js /tmp/triggers-run/copy.db [--dry] [--rounds N]
//
// Each round is one tidy-up's worth: at most 2 questions of 40 notes to the helper (Settings → Models, read from the copy's
// own settings: this spends the helper's tokens unless --dry), then the grammar and the 5% rule over the project's last 500
// commands. --dry lists the notes that would be asked about and the commands it would read, and calls no model. Several
// rounds go on through the notes not asked about yet. The copy keeps the triggers it was given (memory_triggers) for a
// replay of what fires; the original is untouched.
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from '../../server/db.ts';
import { backfillCandidates, backfillTriggers, BACKFILL_BATCH, BACKFILL_QUESTIONS, recentCommands } from '../../server/memory/triggers-backfill.ts';
import { helperAsk } from '../../server/memory/tidy.ts';
import { triggersOf, whenText } from '../../server/memory/triggers.ts';

const [file, ...rest] = process.argv.slice(2);
const dry = rest.includes('--dry');
const rounds = Math.max(1, Number(rest[rest.indexOf('--rounds') + 1]) || 1);
if (!file || !path.resolve(file).startsWith('/tmp/') || !fs.existsSync(file)) {
  console.error('Usage: backfill.js /tmp/…/copy.db [--dry] [--rounds N]  (a copy of the database, under /tmp)');
  process.exit(2);
}
if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
fs.mkdirSync(process.env.DATA_DIR, { recursive: true });
const db = openDb(file);
const now = Date.now();
console.log(`${backfillCandidates(db, now, 100_000).length} notes without triggers read as rules (a round asks about at most ${BACKFILL_BATCH * BACKFILL_QUESTIONS})`);
if (dry) {
  for (const e of backfillCandidates(db, now).slice(0, 30)) {
    const root = e.scope === 'repo' ? e.scopeKey : null;
    console.log(`#${e.id} (${e.scope}${root ? ` ${path.basename(root)}, ${recentCommands(db, root).length} recent commands` : ''}) ${e.text.slice(0, 120)}`);
  }
  process.exit(0);
}
const ask = helperAsk(db);
let total = 0;
for (let r = 1; r <= rounds; r++) {
  const dropped: string[] = [];
  const changes = await backfillTriggers(db, ask, now, {
    onProposal: (e, _kept, drop) => drop.forEach((d) => dropped.push(`#${e.id}: “${d.when}” dropped: ${d.why}`)),
  });
  total += changes.length;
  console.log(`round ${r}: ${changes.length} notes given triggers`);
  for (const c of changes) console.log(`  #${c.entry} ${c.triggers?.join(' · ')}`);
  for (const d of dropped) console.log(`  ${d}`);
  if (!changes.length && !backfillCandidates(db, now).length) break;
}
const all = triggersOf(db, [...new Set((db.prepare('select entry from memory_triggers').all() as { entry: number }[]).map((x) => x.entry))]);
console.log(`${total} notes given triggers in all; the copy now has ${[...all.values()].flat().length} patterns on ${all.size} notes`);
for (const [id, list] of all) console.log(`  #${id}: ${list.map(whenText).join(' · ')}`);
db.close();
