// Step 4c, the leaner store (workstreams B and C). Runs the tidy-up's new steps on a copy of the base database by calling the
// step functions directly (one-shot helper calls only: no scratch server, nothing that could resume a session), then reports
//   active notes before and after, and what was archived, dissolved or folded;
//   the folds, as judge tasks (a judge marks each 0 or 1: does it keep every actionable fact of its sources?);
//   type agreement with the audit's labels (research/memory-audit/data/store-notes.jsonl): Cohen's kappa.
// Its output database is what recall.js --mode now and actions.js read.
//   node store-steps.js --label S1 [--steps types,events,fold,topics,areas,backfill] [--out /tmp/memory-eval2/store-after.db]
//   node store-steps.js --label S1 --tasks      writes OUT/judgments/fold-tasks-S1.jsonl from the run's folds
//   node store-steps.js --label S1 --report     the numbers, with the fold judgments read
// Needs the candidate build (lean.ts, fold.ts, triggers-backfill.ts): on the base build every step is reported as waiting.
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { helperAsk } from '../../server/memory/tidy.ts';
import { backfill } from '../../server/memory/embed.ts';
import { DB_COPY, OUT, REPO, readJsonl, writeJson, writeJsonl } from './common.ts';
import { JUDG_DIR, loadJudgments, tidOf } from './judgments.ts';
import { fold, lean, triggersBackfill as tb } from './optional.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const label = arg('label');
if (!label) throw new Error('--label NAME is needed');
const dir = path.join(OUT, 'runs', label);
fs.mkdirSync(dir, { recursive: true });
const outDb = arg('out', path.join(OUT, 'store-after.db')) as string;

/**
 * The steps, as the candidate has them (server/memory/lean.ts, fold.ts, triggers-backfill.ts), each run on its own in the
 * order of a tidy-up. Each is one call, except what a tidy-up spreads over its days: typing goes through every untyped
 * note (asks 12 of 60) and the trigger backfill through every candidate (rounds of one tidy-up's worth, at most 12), since
 * the questions that follow need them; folding is one tidy-up's worth (5 groups). A step whose module is missing is reported as waiting.
 */
const STEPS: Record<string, (db: any, ask: any, now: number) => Promise<unknown> | unknown> = {
  types: (db, ask, now) => (lean?.typeNotes ? lean.typeNotes(db, ask, now, { asks: 12 }) : MISSING),
  events: (db, _a, now) => (lean?.archiveEvents ? lean.archiveEvents(db, now) : MISSING),
  fold: async (db, ask, now) => {
    if (!fold?.foldNotes) return MISSING;
    const places = [{ scope: 'global', scopeKey: '' }, ...(db.prepare("select distinct scope_key as k from memory_entries where scope = 'repo' and status = 'active'").all() as { k: string }[]).map((r) => ({ scope: 'repo', scopeKey: r.k }))];
    console.log(`fold: ${fold.foldGroups(db, places, now).length} candidate groups`);
    // What the helper answered and why each fold was or was not taken (written to the run's fold-raw.json).
    const groups = fold.foldGroups(db, places, now).slice(0, FOLD_GROUPS_RUN);
    const raws: unknown[] = [];
    const spy = async (q: unknown) => {
      const r = await (ask as any)(q);
      raws.push(r);
      return r;
    };
    const out = await fold.foldNotes(db, spy, now, { groups: FOLD_GROUPS_RUN });
    const why = raws.flatMap((r: any) => (Array.isArray(r?.folds) ? r.folds : [])).map((f: any) => {
      const g = groups[Number(f?.group) - 1];
      if (!g) return { group: f?.group, why: 'no such group' };
      if (f.one !== true) return { group: f.group, size: g.length, why: 'the helper said they are not one procedure' };
      const text = String(f.text ?? '');
      const miss = fold.missingFrom(g.map((e: any) => e.text), text);
      const sourceChars = g.reduce((n: number, e: any) => n + e.text.length, 0);
      return { group: f.group, size: g.length, why: !text ? 'no text' : text.length >= sourceChars ? `not shorter than its sources (${text.length} vs ${sourceChars})` : text.length > 800 ? `over 800 characters (${text.length})` : miss.length ? `missing ${miss.length} commands, paths or numbers: ${miss.slice(0, 4).join(' | ')}` : 'taken' };
    });
    fs.writeFileSync(path.join(dir, 'fold-raw.json'), JSON.stringify({ groups: groups.map((g: any) => g.map((e: any) => e.id)), why, raws }, null, 1));
    console.log('fold decisions:', JSON.stringify(why.map((w: any) => w.why)));
    return out;
  },
  topics: (db, _a, now) => (lean?.dissolveTopics ? lean.dissolveTopics(db, now) : MISSING),
  areas: (db, _a, now) => (lean?.giveAreas ? lean.giveAreas(db, now) : MISSING),
  backfill: async (db, ask, now) => {
    if (!tb?.backfillTriggers) return MISSING;
    const all: unknown[] = [];
    for (let r = 0; r < 12; r++) {
      const got = await tb.backfillTriggers(db, ask, now);
      all.push(...got);
      if (!got.length && !tb.backfillCandidates(db, now).length) break;
    }
    return all;
  },
};
const MISSING = Symbol('missing');
/** Groups folding looks at: one tidy-up's worth is 5 (fold.ts FOLD_GROUPS); --fold-groups 33 looks at every candidate group. */
const FOLD_GROUPS_RUN = Number(arg('fold-groups', '5'));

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

// The whole copy, not base.db: the trigger backfill reads the sessions' commands (chunk_text).
fs.copyFileSync(arg('from', DB_COPY) as string, outDb);
const db = new Database(outDb) as any;
db.pragma('journal_mode = MEMORY');
const now = Date.now();
const before = { active: active(db), topics: count(db, "select count(*) as n from memory_entries where kind = 'topic' and status = 'active'") };
// Notes need their vectors first (the fold and the areas read them).
try {
  await backfill(db);
} catch (e) {
  console.warn(`vectors: ${(e as Error).message}`);
}
const wanted = (arg('steps', 'types,events,fold,topics,areas,backfill') as string).split(',');
const status: Record<string, string> = {};
let ask: any = null;
for (const step of wanted) {
  if (!STEPS[step]) {
    status[step] = 'unknown step';
    continue;
  }
  try {
    ask ??= helperAsk(db);
    const t0 = Date.now();
    const r = await STEPS[step](db, ask, now);
    status[step] = r === MISSING ? 'waiting (this build has no such step)' : `ran in ${Math.round((Date.now() - t0) / 1000)} s${Array.isArray(r) ? `, ${r.length} changes` : typeof r === 'number' ? `, ${r} notes` : ''}`;
  } catch (e) {
    status[step] = `failed: ${(e as Error).message.slice(0, 160)}`;
  }
}
const after = { active: active(db), archived: count(db, "select count(*) as n from memory_entries where status = 'archived'"), triggers: count(db, 'select count(*) as n from memory_triggers'), typed: count(db, 'select count(*) as n from memory_entries where type is not null') };
// Type agreement with the audit.
let k: { value: number; n: number; agree: number } | null = null;
try {
  const mine = new Map((db.prepare("select id, type from memory_entries where type is not null and kind = 'note'").all() as { id: number; type: string }[]).map((r) => [r.id, r.type]));
  const audit = readJsonl<{ id: number; type: string }>(path.join(REPO, 'research/memory-audit/data/store-notes.jsonl'));
  const norm = (t: string) => ({ evt: 'event', dec: 'decision', pit: 'pitfall', pref: 'preference', res: 'fact', result: 'fact' } as Record<string, string>)[t] ?? t;
  const pairs = audit.filter((a) => mine.has(a.id)).map((a) => [norm(a.type), mine.get(a.id)!]);
  if (pairs.length) k = { value: kappa(pairs.map((p) => p[0]), pairs.map((p) => p[1])), n: pairs.length, agree: pairs.filter((p) => p[0] === p[1]).length / pairs.length };
} catch {}
writeJson(path.join(dir, 'meta.json'), { label, out: outDb, before, after, steps: status, kappa: k, when: new Date().toISOString() });
console.log(JSON.stringify({ label, before, after, steps: status, kappa: k }, null, 1));
db.close();
process.exit(0);
