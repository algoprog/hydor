// Step 4c, the leaner store. Runs the tidy-up's new steps on a copy of the base database by calling the
// step functions directly (one-shot helper calls only: no scratch server, nothing that could resume a session), then reports
//   active notes before and after, and what was archived or dissolved, and the triggers given;
//   type agreement with the audit's labels (the audit's data/store-notes.jsonl): Cohen's kappa.
// Its output database is what recall.js --mode now and actions.js read.
//   node store-steps.js --label S1 [--steps types,events,topics,areas,backfill] [--out /tmp/memory-eval2/store-after.db]
//   node store-steps.js --label S1 --report     the numbers
// Needs the candidate build (lean.ts, triggers-backfill.ts): on the base build every step is reported as waiting.
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { helperAsk } from '../../server/memory/tidy.ts';
import { backfill } from '../../server/memory/embed.ts';
import { AUDIT, DB_COPY, OUT, readJsonl, writeJson } from './common.ts';
import { lean, triggersBackfill as tb } from './optional.ts';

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
 * The steps, as the candidate has them (server/memory/lean.ts, triggers-backfill.ts), each run on its own in the
 * order of a tidy-up. Each is one call, except what a tidy-up spreads over its days: typing goes through every untyped
 * note (asks 12 of 60) and the trigger backfill through every candidate (rounds of one tidy-up's worth, at most 12), since
 * the questions that follow need them. A step whose module is missing is reported as waiting.
 */
const STEPS: Record<string, (db: any, ask: any, now: number) => Promise<unknown> | unknown> = {
  types: (db, ask, now) => (lean?.typeNotes ? lean.typeNotes(db, ask, now, { asks: 12 }) : MISSING),
  events: (db, _a, now) => (lean?.archiveEvents ? lean.archiveEvents(db, now) : MISSING),
  topics: (db, _a, now) => (lean?.dissolveTopics ? lean.dissolveTopics(db, now) : MISSING),
  areas: (db, _a, now) => (lean?.giveAreas ? lean.giveAreas(db, now) : MISSING),
  backfill: async (db, ask, now) => {
    if (!tb?.backfillTriggers) return MISSING;
    const all: unknown[] = [];
    // What the helper proposed for each note and what was kept or dropped (and why): OUT/runs/<label>/backfill-proposals.jsonl.
    const onProposal = (e: any, kept: any[], dropped: any[]) =>
      fs.appendFileSync(path.join(dir, 'backfill-proposals.jsonl'), JSON.stringify({ id: e.id, scope: e.scope, kept: kept.map((k) => `${k.kind === 'end' ? 'end:' : k.kind === 'tool' ? 'tool:' : ''}${k.pattern}${k.here ? ' @project' : ''}`), dropped }) + '\n');
    for (let r = 0; r < 12; r++) {
      const got = await tb.backfillTriggers(db, ask, now, { onProposal });
      all.push(...got);
      if (!got.length && !tb.backfillCandidates(db, now).length) break;
    }
    return all;
  },
};
const MISSING = Symbol('missing');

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

if (process.argv.includes('--report')) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const md = [
    `# The leaner store: ${label}`,
    '',
    `Active notes: ${meta.before.active} before, ${meta.after.active} after (${meta.after.archived ?? '–'} archived, ${meta.after.typed ?? '–'} typed, ${meta.after.triggers ?? '–'} trigger patterns).`,
    `Type agreement with the audit: ${meta.kappa ? `kappa ${meta.kappa.value.toFixed(2)} over ${meta.kappa.n} notes (${(100 * meta.kappa.agree).toFixed(0)}% agree)` : 'no types yet'}.`,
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
// Notes need their vectors first (the areas read them).
try {
  await backfill(db);
} catch (e) {
  console.warn(`vectors: ${(e as Error).message}`);
}
const wanted = (arg('steps', 'types,events,topics,areas,backfill') as string).split(',');
const status: Record<string, string> = {};
let ask: any = null;
/** Every helper call, counted: the cost of the run (the helper is a signed-in Claude Code or Codex one-shot, which reports no price). */
const calls: { ms: number; promptChars: number; systemChars: number; answerChars: number; ok: boolean }[] = [];
const counted = (inner: any) => async (q: any) => {
  const t0 = Date.now();
  const rec = { ms: 0, promptChars: String(q.prompt ?? '').length, systemChars: String(q.system ?? '').length, answerChars: 0, ok: false };
  calls.push(rec);
  try {
    const r = await inner(q);
    rec.answerChars = JSON.stringify(r ?? '').length;
    rec.ok = true;
    return r;
  } finally {
    rec.ms = Date.now() - t0;
  }
};
fs.rmSync(path.join(dir, 'backfill-proposals.jsonl'), { force: true });
for (const step of wanted) {
  if (!STEPS[step]) {
    status[step] = 'unknown step';
    continue;
  }
  try {
    ask ??= counted(helperAsk(db));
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
  const audit = readJsonl<{ id: number; type: string }>(path.join(AUDIT, 'data/store-notes.jsonl'));
  const norm = (t: string) => ({ evt: 'event', dec: 'decision', pit: 'pitfall', pref: 'preference', res: 'fact', result: 'fact' } as Record<string, string>)[t] ?? t;
  const pairs = audit.filter((a) => mine.has(a.id)).map((a) => [norm(a.type), mine.get(a.id)!]);
  if (pairs.length) k = { value: kappa(pairs.map((p) => p[0]), pairs.map((p) => p[1])), n: pairs.length, agree: pairs.filter((p) => p[0] === p[1]).length / pairs.length };
} catch {}
const helper = { calls: calls.length, failed: calls.filter((c) => !c.ok).length, promptChars: calls.reduce((n, c) => n + c.promptChars + c.systemChars, 0), answerChars: calls.reduce((n, c) => n + c.answerChars, 0), seconds: Math.round(calls.reduce((n, c) => n + c.ms, 0) / 1000) };
writeJson(path.join(dir, 'meta.json'), { label, out: outDb, before, after, steps: status, kappa: k, helper, when: new Date().toISOString() });
console.log(JSON.stringify({ label, before, after, steps: status, kappa: k, helper }, null, 1));
db.close();
process.exit(0);
