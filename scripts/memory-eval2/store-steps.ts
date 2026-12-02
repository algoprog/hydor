// Step 4c, the leaner store (workstreams B and C). Runs the tidy-up's new steps on a copy of the base database by calling the
// step functions directly (one-shot helper calls only: no scratch server, nothing that could resume a session), then reports
//   active notes before and after, and what was archived, dissolved or folded;
//   the folds, as judge tasks (a judge marks each 0 or 1: does it keep every actionable fact of its sources?);
//   type agreement with the audit's labels (research/memory-audit/data/store-notes.jsonl): Cohen's kappa.
// Its output database is what recall.js --mode now and actions.js read.
//   node store-steps.js --label S1 [--steps types,events,fold,topics,areas,backfill] [--out /tmp/memory-eval2/store-after.db]
//   node store-steps.js --label S1 --tasks      writes OUT/judgments/fold-tasks-S1.jsonl from the run's folds
//   node store-steps.js --label S1 --report     the numbers, with the fold judgments read
// WAITING FOR B AND C: the step functions do not exist in the base build. STEPS lists where each is looked for and under which
// names, called as fn(db, ask, now) and expected to return its changes (or nothing); change a line when the real name or
// signature differs. A step not found is reported as waiting, and the others still run.
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { helperAsk } from '../../server/memory/tidy.ts';
import * as tidy from '../../server/memory/tidy.ts';
import * as tidyParts from '../../server/memory/tidy-parts.ts';
import { DB_BASE, OUT, REPO, readJsonl, writeJson, writeJsonl } from './common.ts';
import { JUDG_DIR, loadJudgments, tidOf } from './judgments.ts';
import { fold, triggers } from './optional.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const label = arg('label');
if (!label) throw new Error('--label NAME is needed');
const dir = path.join(OUT, 'runs', label);
fs.mkdirSync(dir, { recursive: true });
const outDb = arg('out', path.join(OUT, 'store-after.db')) as string;

/** Where each step is looked for: modules (the first that has one of the names), as in the plan's B3 and C4. */
const STEPS: Record<string, { modules: any[]; names: string[] }> = {
  types: { modules: [tidyParts, tidy, fold], names: ['typeNotes', 'typesStep', 'classifyTypes', 'typeStep'] },
  events: { modules: [tidyParts, tidy, fold], names: ['archiveEvents', 'eventsStep', 'archiveOldEvents', 'eventStep'] },
  fold: { modules: [fold, tidyParts, tidy], names: ['foldStep', 'foldNotes', 'foldRunbooks', 'foldPlaces'] },
  topics: { modules: [tidyParts, tidy, fold], names: ['dissolveTopics', 'dissolveSmallTopics', 'topicsStep'] },
  areas: { modules: [tidyParts, tidy, fold], names: ['areasStep', 'assignAreas', 'fillAreas', 'areaStep'] },
  backfill: { modules: [triggers, tidyParts, tidy], names: ['backfillTriggers', 'backfillStep', 'backfill'] },
};

const active = (db: any) => (db.prepare("select count(*) as n from memory_entries where status = 'active' and kind = 'note'").get() as { n: number }).n;
const count = (db: any, sql: string) => {
  try {
    return (db.prepare(sql).get() as { n: number }).n;
  } catch {
    return null;
  }
};

/** Cohen's kappa of two label lists. */
export function kappa(a: string[], b: string[]): number {
  const n = a.length;
  const cats = [...new Set([...a, ...b])];
  const po = a.filter((x, i) => x === b[i]).length / n;
  const pe = cats.reduce((s, c) => s + (a.filter((x) => x === c).length / n) * (b.filter((x) => x === c).length / n), 0);
  return pe === 1 ? 1 : (po - pe) / (1 - pe);
}

if (process.argv.includes('--tasks') || process.argv.includes('--report')) {
  const db = new Database(outDb, { readonly: true }) as any;
  const folds = db.prepare("select entry as source, why from memory_history where why like 'Folded into #%'").all() as { source: number; why: string }[];
  const byFold = new Map<number, number[]>();
  for (const f of folds) {
    const id = Number(/#(\d+)/.exec(f.why)![1]);
    (byFold.get(id) ?? byFold.set(id, []).get(id)!).push(f.source);
  }
  const textOf = (id: number) => (db.prepare('select text from memory_entries where id = ?').get(id) as { text: string } | undefined)?.text ?? '';
  const tasks = [...byFold].map(([id, sources]) => ({ tid: tidOf(`fold:${label}:${id}`, 'fold'), kind: 'fold', fold: textOf(id), sources: sources.map((s) => ({ id: s, text: textOf(s) })) }));
  if (process.argv.includes('--tasks')) {
    const judged = loadJudgments();
    writeJsonl(path.join(JUDG_DIR, `fold-tasks-${label}.jsonl`), tasks.filter((t) => !judged.has(t.tid)));
    console.log(`${tasks.length} folds, ${tasks.filter((t) => !judged.has(t.tid)).length} to judge`);
    process.exit(0);
  }
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const judged = loadJudgments();
  const scores = tasks.map((t) => judged.get(t.tid)?.score).filter((s) => s != null);
  const ok = scores.filter((s) => s === 1 || s === 2).length;
  const md = [
    `# The leaner store: ${label}`,
    '',
    `Active notes: ${meta.before.active} before, ${meta.after.active} after (${meta.after.archived ?? '–'} archived, ${meta.after.triggers ?? '–'} triggers, ${folds.length} notes folded into ${byFold.size} runbooks).`,
    `Folds judged: ${scores.length} of ${tasks.length}; ${ok} keep every actionable fact of their sources${scores.length < tasks.length ? ' (**gap: judge the rest**)' : ''}.`,
    `Type agreement with the audit: ${meta.kappa ? `kappa ${meta.kappa.value.toFixed(2)} over ${meta.kappa.n} notes (${(100 * meta.kappa.agree).toFixed(0)}% agree)` : 'no types yet (waiting for workstream B)'}.`,
    `Steps: ${Object.entries(meta.steps as Record<string, string>).map(([k, v]) => `${k}: ${v}`).join('; ')}.`,
  ];
  fs.mkdirSync(path.join(OUT, 'report'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report', `store-${label}.md`), md.join('\n') + '\n');
  console.log(md.join('\n'));
  process.exit(0);
}

fs.copyFileSync(DB_BASE, outDb);
const db = new Database(outDb) as any;
db.pragma('journal_mode = MEMORY');
const now = Date.now();
const before = { active: active(db), topics: count(db, "select count(*) as n from memory_entries where kind = 'topic' and status = 'active'") };
const wanted = (arg('steps', 'types,events,fold,topics,areas,backfill') as string).split(',');
const status: Record<string, string> = {};
let ask: any = null;
for (const step of wanted) {
  const spec = STEPS[step];
  let fn: ((...a: any[]) => any) | null = null;
  for (const m of spec.modules) for (const n of spec.names) if (!fn && typeof m?.[n] === 'function') fn = m[n];
  if (!fn) {
    status[step] = 'waiting (no function named ' + spec.names.join(' / ') + ')';
    continue;
  }
  try {
    ask ??= helperAsk(db);
    const r = await fn(db, ask, now);
    status[step] = `ran${Array.isArray(r) ? `, ${r.length} changes` : ''}`;
  } catch (e) {
    status[step] = `failed: ${(e as Error).message.slice(0, 160)}`;
  }
}
const after = { active: active(db), archived: count(db, "select count(*) as n from memory_entries where status = 'archived'"), triggers: count(db, 'select count(*) as n from memory_triggers') };
// Type agreement with the audit.
let k: { value: number; n: number; agree: number } | null = null;
try {
  const mine = new Map((db.prepare("select id, type from memory_entries where type is not null and kind = 'note'").all() as { id: number; type: string }[]).map((r) => [r.id, r.type]));
  const audit = readJsonl<{ id: number; type: string }>(path.join(REPO, 'research/memory-audit/data/store-notes.jsonl'));
  const norm = (t: string) => (t === 'evt' ? 'event' : t === 'result' ? 'fact' : t);
  const pairs = audit.filter((a) => mine.has(a.id)).map((a) => [norm(a.type), mine.get(a.id)!]);
  if (pairs.length) k = { value: kappa(pairs.map((p) => p[0]), pairs.map((p) => p[1])), n: pairs.length, agree: pairs.filter((p) => p[0] === p[1]).length / pairs.length };
} catch {}
writeJson(path.join(dir, 'meta.json'), { label, out: outDb, before, after, steps: status, kappa: k, when: new Date().toISOString() });
console.log(JSON.stringify({ label, before, after, steps: status, kappa: k }, null, 1));
db.close();
process.exit(0);
