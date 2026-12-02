// Step 4d, `recall`: its answer size and whether what agents cited after a look-up is in what they get in full.
// Replays every historical `recall` call (OUT/calls-all.jsonl, deduplicated by tool_use id) with the build's own tool and
// the same query, and records its answer: characters, the entries given in full (lines "#id · …") and the ones only
// named by title (lines "#id title" under "Less likely, by title…", and "Archived:"). Each call knows the notes the agent cited
// afterwards (named "#id" in what it said, or a memory tool call) and the notes whose backticked spans it ran in a command.
//   --mode time   the store as it stood at each call (store rebuilt step by step, as in the retrieval replay): the effect
//                 of the recall tool's own change (workstream A5), V0 against the candidate.
//   --mode now    the store of a database as it is, given by --db (default base.db: the untouched copy; the leaner store's
//                 output, store-steps.js, for the effect of folds and archiving): a note folded into a runbook counts as
//                 shown when the runbook is.
//   node recall.js --label V0 --mode time [--sets all|dev,test]
//   node recall.js --label V0-now --mode now [--db /tmp/memory-eval2/store-after.db]
//   node recall.js --report V0,V1 [--name recall]        the paired comparison (call-level bootstrap, clustered by session)
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { embed, stopMeaning } from '../../server/memory/embed.ts';
import { memoryTools } from '../../server/memory/tools.ts';
import { DB_BASE, OUT, readJsonl, writeJson, type RecallCall } from './common.ts';
import { paired, table, type Unit } from './stats.ts';
import { hub, triggers } from './optional.ts';
import { at, fakeDeps, loadNotes, scratchDb, Store, type FakeSession } from './world.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};

interface CallSession {
  label: string;
  key: string;
  cwd: string;
  set: string | null;
  recalls: RecallCall[];
}
const sessions = readJsonl<CallSession>(path.join(OUT, 'calls-all.jsonl'));

/** What an answer gives in full and by title. */
export function parseRecall(text: string): { full: number[]; titles: number[] } {
  const full: number[] = [];
  const titles: number[] = [];
  let tail = false;
  for (const line of text.split('\n')) {
    if (/^(Less likely|Archived)/i.test(line)) {
      tail = true;
      // "Archived: #12 title · #14 title" on one line.
      if (/^Archived/i.test(line)) for (const m of line.matchAll(/#(\d+)/g)) titles.push(Number(m[1]));
      continue;
    }
    const m = /^#(\d+)( · |\s)/.exec(line);
    if (!m) continue;
    if (m[2] === ' · ' && !tail) full.push(Number(m[1]));
    else if (m[2] === ' · ') full.push(Number(m[1]));
    else titles.push(Number(m[1]));
  }
  return { full, titles };
}

if (process.argv.includes('--report')) {
  const variants = (arg('report') as string).split(',');
  const name = arg('name', 'recall') as string;
  const rows = variants.map((v) => new Map(readJsonl<any>(path.join(OUT, 'runs', v, 'recalls.jsonl')).map((r) => [r.id, r])));
  const units: Unit[] = [];
  for (const [id, r0] of rows[0]) {
    if (!variants.every((_, i) => rows[i].has(id))) continue;
    const u: Unit = { cluster: r0.label, v: {} };
    variants.forEach((v, i) => {
      const r = rows[i].get(id);
      const cited = r.cited as number[];
      u.v[v] = {
        'characters per call': [r.chars, 1],
        'cited notes in full': [r.citedFull, r.cited.length],
        'cited notes in full or by title': [r.citedAny, r.cited.length],
        'calls with every cited note in full': [r.cited.length && r.citedFull === r.cited.length ? 1 : 0, r.cited.length ? 1 : 0],
        'entries in full per call': [r.full.length, 1],
      };
    });
    units.push(u);
  }
  const res = paired(units, variants, ['characters per call', 'entries in full per call', 'cited notes in full', 'cited notes in full or by title', 'calls with every cited note in full'], 10_000);
  const md = `# recall: ${variants.join(', ')} (${units.length} calls, clustered by session)\n\n${table(res, variants, { 'characters per call': 0 })}\n`;
  fs.mkdirSync(path.join(OUT, 'report'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report', `${name}.md`), md);
  writeJson(path.join(OUT, 'report', `${name}.json`), res);
  console.log(md);
  process.exit(0);
}

const label = arg('label');
if (!label) throw new Error('--label NAME is needed (or --report A,B)');
const mode = arg('mode', 'time');
const setsArg = arg('sets', 'all') as string;
const dir = path.join(OUT, 'runs', label);
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'recall.db');
let store: Store | null = null;
let db;
if (mode === 'now') {
  const src = arg('db', DB_BASE) as string;
  fs.copyFileSync(src, file);
  db = new Database(file) as any;
  db.pragma('journal_mode = MEMORY');
  // What the candidate's own code makes when the app opens its database.
  triggers?.triggersSchema?.(db);
  hub?.hubSchema?.(db);
} else {
  db = scratchDb(file);
  store = new Store(db, loadNotes());
}
const fold = new Map<number, number>();
if (mode === 'now') {
  try {
    for (const r of db.prepare("select entry, why from memory_history where action = 'deleted' or action = 'archived' or why like 'Folded into #%'").all() as { entry: number; why: string | null }[]) {
      const m = /^Folded into #(\d+)/.exec(r.why ?? '');
      if (m) fold.set(r.entry, Number(m[1]));
    }
  } catch {}
}
const fake = new Map<string, FakeSession>();
const d = fakeDeps(db, fake);
if (!(await embed(db as any, ['warm up'], 'query', { wait: true, timeoutMs: 300_000 }))) throw new Error('search by meaning is not up (HYDOR_EMBED_PYTHON)');
const calls = sessions
  .filter((s) => setsArg === 'all' || setsArg.split(',').includes(s.set ?? ''))
  .flatMap((s) => s.recalls.map((r) => ({ s, r })))
  .sort((a, b) => a.r.ts - b.r.ts);
const out: unknown[] = [];
let n = 0;
for (const { s, r } of calls) {
  store?.advance(r.ts);
  fake.set(s.key, fake.get(s.key) ?? { key: s.key, cwd: s.cwd, title: '', items: [] });
  const ctx: any = { runId: `run-${s.label}`, key: s.key, agent: 'claude', cwd: s.cwd, deps: d };
  const tool = memoryTools(ctx).find((t) => t.name === 'recall');
  let text = '';
  db.exec('savepoint replay');
  try {
    const res = await at(mode === 'now' ? Date.now() : r.ts, () => tool!.run({ query: r.query }, ctx));
    text = typeof res === 'string' ? res : res.text;
  } catch (e) {
    text = `ERROR ${(e as Error).message}`;
  } finally {
    db.exec('rollback to replay');
    db.exec('release replay');
  }
  const { full, titles } = parseRecall(text);
  const cited = [...new Set([...r.cited, ...r.used])];
  const inFull = new Set(full);
  const shown = new Set([...full, ...titles]);
  const via = (id: number, set: Set<number>) => set.has(id) || (fold.has(id) && set.has(fold.get(id)!));
  out.push({ id: r.id, label: s.label, ts: r.ts, query: r.query, chars: text.length, full, titles, cited, citedFull: cited.filter((id) => via(id, inFull)).length, citedAny: cited.filter((id) => via(id, shown)).length, historicalChars: r.result.length });
  if (++n % 100 === 0) console.log(`${n}/${calls.length}`);
}
fs.writeFileSync(path.join(dir, 'recalls.jsonl'), out.map((x) => JSON.stringify(x)).join('\n') + '\n');
const cited = (out as any[]).reduce((a, x) => a + x.cited.length, 0);
console.log(JSON.stringify({ label, mode, calls: out.length, meanChars: Math.round((out as any[]).reduce((a, x) => a + x.chars, 0) / out.length), citedNotes: cited, citedInFull: (out as any[]).reduce((a, x) => a + x.citedFull, 0) }));
stopMeaning();
db.close();
fs.rmSync(file, { force: true });
process.exit(0);
