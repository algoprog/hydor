// Step 1, the data side: from a copy of the app's database and the transcripts it points to, write under OUT
//   sets.json       the dev and test sets (session keys), how they were drawn
//   sessions.jsonl  one SessionRec per session: typed and injected messages with origin and thread, commands, memory calls
//   notes.json      every note, topic, finding and profile with its texts over time (the store at any moment: notesAt)
// Reads the copy and the transcripts only. Dev: the 40 sessions of the audit (the audit's data/delivery-sample.json).
// Test: 40 other top-level sessions made in a window (MEMORY_EVAL2_FROM and MEMORY_EVAL2_TO, ISO dates) with two or more typed messages: 25 in the first project,
// 10 in the second, 5 elsewhere, drawn with a fixed seed. The projects are the folders of MEMORY_EVAL2_PROJECTS (comma-separated),
// else the two repo places with the most notes; the files call them "project 1", "project 2" and "other".
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../server/memory/store.ts';
import { assertCopy, AUDIT, DB_COPY, OUT, projectName, rng, shuffle, writeJson, writeJsonl, type NoteRec, type SessionRec, type SetName } from './common.ts';
import { readTranscript } from './transcript.ts';

assertCopy(DB_COPY);
const SEED = 20261202;
const FROM = Date.parse(process.env.MEMORY_EVAL2_FROM ?? '2026-11-04T00:00:00Z');
const TO = Date.parse(process.env.MEMORY_EVAL2_TO ?? '2026-12-02T00:00:00Z');
const DEV_FILE = process.env.MEMORY_EVAL2_DEV ?? path.join(AUDIT, 'data/delivery-sample.json');
const WANT: Record<string, number> = { 'project 1': 25, 'project 2': 10, other: 5 };

const db = new Database(DB_COPY, { readonly: true });

// ---- sessions ---------------------------------------------------------------------------------------------

interface Row {
  key: string;
  path: string;
  cwd: string | null;
  title: string | null;
  created_at: number | null;
  agent: string;
  parent_key: string | null;
  source: string | null;
  hidden: number;
}
const rows = db.prepare("select key, path, cwd, title, created_at, agent, parent_key, source, hidden from sessions where agent = 'claude' and created_at is not null").all() as Row[];
const byKey = new Map(rows.map((r) => [r.key, r]));

/** Sessions the app, a task or another agent started (not typed in by the person). */
const notTyped = new Set<string>();
const keysOf = (sql: string) => {
  try {
    for (const r of db.prepare(sql).all() as { key: string | null }[]) if (r.key) notTyped.add(r.key);
  } catch {}
};
keysOf('select key from app_runs');
keysOf('select key from task_runs');
keysOf('select last_key as key from tasks');
try {
  for (const r of db.prepare("select data from session_notes where kind = 'child'").all() as { data: string }[]) {
    const c = (JSON.parse(r.data) as { child?: string }).child;
    if (c) notTyped.add(c);
  }
} catch {}
const AGENT_EXTRA = ['parent', 'stepUp', 'stepJudged', 'reported', 'app', 'automations', 'research_child', 'help'];
try {
  for (const r of db.prepare('select key, extra from app_sessions where extra is not null').all() as { key: string; extra: string }[]) {
    try {
      const ex = JSON.parse(r.extra);
      if (AGENT_EXTRA.some((k) => k in ex)) notTyped.add(r.key);
    } catch {}
  }
} catch {}

const topLevel = (r: Row) => !r.parent_key && !r.hidden && !notTyped.has(r.key) && !['subagent', 'exec'].includes(r.source ?? '') && !!r.cwd;
const FOLDERS = process.env.MEMORY_EVAL2_PROJECTS
  ? process.env.MEMORY_EVAL2_PROJECTS.split(',').map((f) => f.trim()).filter(Boolean)
  : (db.prepare("select scope_key as k from memory_entries where scope = 'repo' group by scope_key order by count(*) desc limit 2").all() as { k: string }[]).map((r) => r.k);
const projectOf = (cwd: string) => projectName(FOLDERS, cwd);

const dev: { key: string }[] = JSON.parse(fs.readFileSync(DEV_FILE, 'utf8'));
const devKeys = new Set(dev.map((d) => d.key));
const sample = (key: string, set: SetName): SessionRec | null => {
  const r = byKey.get(key);
  if (!r) return null;
  const parsed = readTranscript(r.path);
  if (!parsed) return null;
  const cwd = r.cwd ?? '';
  return { label: key.replace(/^claude:/, '').slice(0, 8), key, set, path: r.path, cwd, repo: repoRoot(cwd) ?? cwd, project: projectOf(cwd), title: r.title ?? '', created: r.created_at!, ...parsed };
};
const typedCount = (s: SessionRec) => s.msgs.filter((m) => m.typedNo >= 0).length;

// Test candidates: parse each once (a transcript can be several MB), keep those that qualify.
const candidates = rows.filter((r) => topLevel(r) && r.created_at! >= FROM && r.created_at! < TO && !devKeys.has(r.key) && fs.existsSync(r.path));
console.log(`candidate sessions: ${candidates.length}`);
const qualified: SessionRec[] = [];
for (const r of candidates) {
  const s = sample(r.key, 'test');
  if (!s) continue;
  const first = s.msgs.find((m) => m.typedNo === 0)?.typed ?? '';
  // A brief from a lead agent ("You are …") is not the person's.
  if (typedCount(s) >= 2 && !/^You are /.test(first)) qualified.push(s);
}
console.log(`qualified (two or more typed messages, not a brief): ${qualified.length}`);
const rand = rng(SEED);
const test: SessionRec[] = [];
for (const [proj, n] of Object.entries(WANT)) {
  const pool = shuffle(
    qualified.filter((s) => s.project === proj),
    rand,
  );
  console.log(`  ${proj}: ${pool.length} available, taking ${Math.min(n, pool.length)}`);
  test.push(...pool.slice(0, n));
}
const devSessions = dev.map((d) => sample(d.key, 'dev')).filter((s): s is SessionRec => !!s);
if (devSessions.length !== dev.length) console.warn(`dev: ${dev.length - devSessions.length} sessions without a transcript`);
const all = [...devSessions, ...test].sort((a, b) => a.created - b.created);
// The sessions the audit's repeat cases happened in that are in neither set: kept for their commands (the action-time
// replay's violations), never used for retrieval.
const REPEATS = process.env.MEMORY_EVAL2_REPEATS ?? path.join(AUDIT, 'data/repeat-cases.jsonl');
const extras: SessionRec[] = [];
if (fs.existsSync(REPEATS)) {
  const have = new Set(all.map((s) => s.key));
  for (const l of fs.readFileSync(REPEATS, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    const key = String(JSON.parse(l).session);
    if (have.has(key)) continue;
    have.add(key);
    const x = sample(key, 'extra');
    if (x) extras.push(x);
  }
  console.log(`repeat-case sessions outside the sets: ${extras.length}`);
}
// Labels must be unique.
const labels = new Set<string>();
for (const s of all) {
  while (labels.has(s.label)) s.label += 'x';
  labels.add(s.label);
}
for (const s of extras) {
  while (labels.has(s.label)) s.label += 'x';
  labels.add(s.label);
}
writeJsonl(path.join(OUT, 'sessions.jsonl'), [...all, ...extras]);
writeJson(path.join(OUT, 'sets.json'), { projects: FOLDERS, seed: SEED, from: FROM, to: TO, want: WANT, dev: devSessions.map((s) => s.key), test: test.map((s) => s.key), qualified: qualified.length });

// ---- notes ------------------------------------------------------------------------------------------------

interface Ent {
  id: number;
  scope: NoteRec['scope'];
  scope_key: string;
  kind: NoteRec['kind'];
  text: string;
  status: string;
  created_at: number;
  updated_at: number;
  expires_at: number | null;
  title: string | null;
  basis: string | null;
  source: string;
  hits: number;
  uses: number;
  hit_at: number | null;
}
const ents = db.prepare('select id, scope, scope_key, kind, text, status, created_at, updated_at, expires_at, title, basis, source, hits, uses, hit_at from memory_entries').all() as Ent[];
const hist = db.prepare('select entry, at, action, before, after from memory_history order by at, id').all() as { entry: number; at: number; action: string; before: string | null; after: string | null }[];
const histOf = new Map<number, typeof hist>();
for (const h of hist) (histOf.get(h.entry) ?? histOf.set(h.entry, []).get(h.entry)!).push(h);
const links = db.prepare('select parent, child from memory_links').all() as { parent: number; child: number }[];
const kids = new Map<number, number[]>();
for (const l of links) (kids.get(l.parent) ?? kids.set(l.parent, []).get(l.parent)!).push(l.child);
const notes: NoteRec[] = ents.map((r) => {
  const hs = histOf.get(r.id) ?? [];
  const ups = hs.filter((h) => h.action === 'updated' && h.after != null);
  const added = hs.find((h) => h.action === 'added');
  const versions = [{ at: r.created_at, text: ups[0]?.before ?? added?.after ?? r.text }];
  for (const u of ups) if (u.after !== versions[versions.length - 1].text) versions.push({ at: u.at, text: u.after! });
  if (versions[versions.length - 1].text !== r.text) versions.push({ at: r.updated_at, text: r.text });
  const gone = r.status === 'deleted' ? ([...hs].reverse().find((h) => h.action === 'deleted')?.at ?? r.updated_at) : null;
  return { id: r.id, scope: r.scope, scopeKey: r.scope_key, kind: r.kind, created: r.created_at, deleted: gone, expires: r.expires_at, title: r.title, basis: r.basis, source: r.source, hits: r.hits, uses: r.uses, hitAt: r.hit_at, versions, children: kids.get(r.id) ?? [] };
});
writeJson(path.join(OUT, 'notes.json'), notes);

// ---- what came out ---------------------------------------------------------------------------------------

const origins = (set: SetName) => {
  const c: Record<string, number> = {};
  let msgs = 0;
  const ss = all.filter((s) => s.set === set);
  for (const s of ss) for (const m of s.msgs) (c[m.origin] = (c[m.origin] ?? 0) + 1), msgs++;
  return { sessions: ss.length, messages: msgs, byOrigin: c, commands: ss.reduce((n, s) => n + s.cmds.length, 0), remembers: ss.reduce((n, s) => n + s.remembers.length, 0), recalls: ss.reduce((n, s) => n + s.recalls.length, 0), byProject: Object.fromEntries(['project 1', 'project 2', 'other'].map((p) => [p, ss.filter((s) => s.project === p).length])) };
};
const summary = { dev: origins('dev'), test: origins('test'), notes: notes.length };
console.log(JSON.stringify(summary, null, 1));
writeJson(path.join(OUT, 'extract-summary.json'), summary);
