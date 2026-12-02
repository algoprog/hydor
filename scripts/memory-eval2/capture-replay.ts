// E1, capture: every message a person typed, in every top-level session since memory began, in time order, through the build's
// own `observeTyped` (server/memory/capture.ts, WS-D). Written against the plan's interface (plan2.md WS-D): the one place that
// knows how it is called is `observe` below; change it there if the merged code's signature differs.
//   node capture-replay.js --label E1 [--limit 200] [--dry] [--tuning '{"matchStored":0.75}'] [--autosave standing,recurrent,profile]
// Written against server/memory/capture.ts of the integration build (TypedMessage, CaptureDeps, Observed); when it gains the profile path,
// its call goes in `observe`.
// For each typed message (OUT/typed.jsonl, extract-typed.ts) the store is as it stood just before it (world.ts Store: notes made,
// reworded and deleted until then, with their vectors), the clock reads its time, and `observeTyped(db, msg, deps)` is called with
// `deps.vector` (the app's own embedding of a text, on the CPU) and `deps.helper` (the app's one-shot helper, counted: the
// cost of the run). What the capture wrote is read back afterwards: every table the build adds to the database (memory_directives,
// the rule suggestions, the escalation counts…) is dumped to OUT/runs/<label>/tables.json, with the triggers it gave.
// Notes it saves get ids from 900000 on, so they never meet the ids of the notes the store replays.
// `--dry` calls nothing (the loop, the store and the clock only: plumbing and time). The build must have capture.ts: without it
// the script stops with "STUB" (exit 2).
import fs from 'node:fs';
import path from 'node:path';
import { embed, stopMeaning } from '../../server/memory/embed.ts';
import { helperAsk } from '../../server/memory/tidy.ts';
import { DB_BASE, OUT, readJsonl, writeJson } from './common.ts';
import { capture } from './optional.ts';
import { at, loadNotes, loadSessions, scratchDb, Store } from './world.ts';
import Database from 'better-sqlite3';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const label = arg('label');
if (!label) throw new Error('--label NAME is needed');
const dry = process.argv.includes('--dry');
const limit = Number(arg('limit', '0'));
const dir = path.join(OUT, 'runs', label);
fs.mkdirSync(dir, { recursive: true });

const observer = (capture as any)?.observeTyped as undefined | ((db: any, msg: any, deps: any) => Promise<unknown> | unknown);
if (!dry && !observer) {
  writeJson(path.join(dir, 'meta.json'), { label, stub: true });
  console.error('STUB: this build has no server/memory/capture.ts observeTyped (WS-D). The merged build has it; see the header of capture-replay.ts.');
  process.exit(2);
}
// The tuning of the capture module (matchStored, matchRecur, autoSave, perDay), set before the run.
const tuning = JSON.parse(arg('tuning', '{}') as string) as Record<string, number>;
const tun = (capture as any)?.captureTuning as Record<string, any> | undefined;
if (Object.keys(tuning).length) {
  if (!tun) throw new Error('this build has no captureTuning');
  for (const k of Object.keys(tuning)) if (!(k in tun)) throw new Error(`unknown captureTuning key ${k}; this build has ${Object.keys(tun).join(', ')}`);
  Object.assign(tun, tuning);
}
for (const path_ of (arg('autosave', '') as string).split(',').filter(Boolean)) {
  if (!tun?.autoSave || !(path_ in tun.autoSave)) throw new Error(`no autoSave path ${path_}`);
  tun.autoSave[path_] = true;
}

interface Typed {
  ts: number;
  key: string;
  label: string;
  project: string;
  cwd: string;
  repo: string;
  n: number;
  origin: string;
  text: string;
}
let typed = readJsonl<Typed>(path.join(OUT, 'typed.jsonl'));
if (limit) typed = typed.slice(0, limit);

const db = scratchDb(path.join(dir, 'run.db'));
// Saved notes never meet the ids the store replays.
db.prepare("insert or ignore into sqlite_sequence (name, seq) values ('memory_entries', 0)").run();
db.prepare("update sqlite_sequence set seq = 900000 where name = 'memory_entries'").run();
const baseTables = new Set((new Database(DB_BASE, { readonly: true }).prepare("select name from sqlite_master where type = 'table'").all() as { name: string }[]).map((r) => r.name));
const store = new Store(db, loadNotes());
const warm = await embed(db as any, ['warm up'], 'query', { wait: true, timeoutMs: 300_000 });
if (!warm && !dry) throw new Error('search by meaning is not up: set HYDOR_EMBED_PYTHON (README.md)');

/** Helper calls, counted. */
const calls: { ms: number; promptChars: number; answerChars: number; ok: boolean }[] = [];
const ask = helperAsk(db as any);
const helper = async (q: any) => {
  const rec = { ms: 0, promptChars: String(q.prompt ?? '').length + String(q.system ?? '').length, answerChars: 0, ok: false };
  calls.push(rec);
  // The app's clock is moved while a message is replayed: time with the performance clock.
  const t0 = performance.now();
  try {
    const r = await ask(q);
    rec.answerChars = JSON.stringify(r ?? '').length;
    rec.ok = true;
    return r;
  } finally {
    rec.ms = performance.now() - t0;
  }
};
const vector = async (text: string, kind: 'query' | 'document' = 'document') => (await embed(db as any, [text], kind, { wait: true, timeoutMs: 120_000 }))?.[0] ?? null;

/** What a project's sessions had run lately (the capture checks that a command pattern it proposes does not match most of them). */
const sessionsAll = loadSessions(['dev', 'test', 'extra']);
const commandsBefore = (ts: number) => (root: string | null) =>
  sessionsAll
    .filter((s) => root === null || s.repo === root)
    .flatMap((s) => s.cmds.filter((c) => c.tool === 'Bash' && c.ts < ts).map((c) => ({ ts: c.ts, text: c.command })))
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 500)
    .map((c) => c.text);

/**
 * The one place that knows the call: `observeTyped(db, msg, deps)` of server/memory/capture.ts (TypedMessage: key, text, cwd?,
 * at?, extra?; CaptureDeps: ask, vector?, isExposed?, commands?). The cwd given is the project's main folder (a session's own
 * worktree may be gone). What it returns (the sentences' outcomes: repeat, known, candidate, proposed, saved, dismissed,
 * not-standing, with the note, the suggestion and any escalation) is kept.
 */
function observe(m: Typed) {
  const msg = { key: m.key, text: m.text, cwd: m.repo, at: m.ts, extra: {} };
  const deps = { ask: helper, vector: (text: string) => vector(text, 'document'), commands: commandsBefore(m.ts) };
  return observer!(db, msg, deps) as Promise<unknown[]>;
}

const rows: unknown[] = [];
let errors = 0;
const t0 = Date.now();
for (const [i, m] of typed.entries()) {
  store.advance(m.ts);
  const t1 = Date.now();
  let error: string | undefined;
  let observed: unknown[] | undefined;
  if (!dry) {
    try {
      observed = await at(m.ts, () => observe(m));
    } catch (e) {
      errors++;
      error = (e as Error).message.slice(0, 200);
    }
  }
  rows.push({ i, ts: m.ts, key: m.key, label: m.label, project: m.project, n: m.n, origin: m.origin, chars: m.text.length, ms: Date.now() - t1, ...(observed?.length ? { observed } : {}), ...(error ? { error } : {}) });
  if ((i + 1) % 200 === 0) console.log(`${i + 1}/${typed.length} messages, ${calls.length} helper calls`);
}
fs.writeFileSync(path.join(dir, 'capture.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');

// What the build wrote: every table that is not in the base database, and the triggers and notes it added.
const newTables = (db.prepare("select name from sqlite_master where type = 'table' and name not like '%fts%'").all() as { name: string }[]).map((r) => r.name).filter((n) => !baseTables.has(n) && !/^sqlite_/.test(n));
const tables: Record<string, unknown[]> = {};
for (const t of newTables) tables[t] = db.prepare(`select * from "${t}" limit 50000`).all().map((r: any) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Buffer ? `<${v.length} bytes>` : v])));
tables['memory_triggers (auto, kinds cmd/tool/end)'] = db.prepare("select entry, kind, pattern, here, hard, source from memory_triggers where source = 'auto'").all();
tables['memory_entries (saved by the capture)'] = db.prepare('select id, scope, scope_key, text, basis, source, created_at from memory_entries where id >= 900000').all();
writeJson(path.join(dir, 'tables.json'), tables);
const helperMeta = { calls: calls.length, failed: calls.filter((c) => !c.ok).length, promptChars: calls.reduce((n, c) => n + c.promptChars, 0), answerChars: calls.reduce((n, c) => n + c.answerChars, 0), seconds: Math.round(calls.reduce((n, c) => n + c.ms, 0) / 1000) };
writeJson(path.join(dir, 'meta.json'), { label, dry, messages: typed.length, errors, tuning, autosave: arg('autosave', ''), tables: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])), helper: helperMeta, seconds: Math.round((Date.now() - t0) / 1000), when: new Date().toISOString() });
console.log(JSON.stringify({ label, messages: typed.length, errors, tables: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])), helper: helperMeta }));
stopMeaning();
db.close();
fs.rmSync(path.join(dir, 'run.db'), { force: true });
process.exit(0);
