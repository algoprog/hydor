// E1 data: every message a person typed, in every top-level Claude Code session since memory began, in time order.
//   node extract-typed.js        writes OUT/typed.jsonl: { ts, key, label, project, cwd, repo, n, origin, set, text }
// A session counts as top-level when the person began it: the same test as extract.ts (not a subagent, a task or app run, a
// child of another session, hidden, or one a lead agent briefed). `cleanUser` (server/suggest/texts.ts) decides what was typed;
// `origin` is first, later or option (a click on an option card: typed text made by a card). Resume notices and what the app or
// a subagent put in are not typed and are left out. Reads the copy of the database and the transcripts, nothing else.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../server/memory/store.ts';
import { assertCopy, DB_COPY, OUT, projectName, readJson, writeJsonl } from './common.ts';
import { readTranscript } from './transcript.ts';

assertCopy(DB_COPY);
const db = new Database(DB_COPY, { readonly: true });
const sets = readJson<{ projects: string[]; dev: string[]; test: string[] }>(path.join(OUT, 'sets.json'));
const setOf = new Map<string, string>([...sets.dev.map((k) => [k, 'dev'] as const), ...sets.test.map((k) => [k, 'test'] as const)]);
const FROM = Date.parse(process.env.MEMORY_EVAL2_CALLS_FROM ?? '2026-10-31T00:00:00Z');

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
const rows = db.prepare("select key, path, cwd, created_at, parent_key, source, hidden from sessions where agent = 'claude' and created_at is not null and created_at >= ?").all(FROM) as { key: string; path: string; cwd: string | null; created_at: number; parent_key: string | null; source: string | null; hidden: number }[];
const out: Record<string, unknown>[] = [];
let sessions = 0,
  skippedBrief = 0,
  continued = 0;
for (const r of rows) {
  if (r.parent_key || r.hidden || notTyped.has(r.key) || ['subagent', 'exec'].includes(r.source ?? '') || !r.cwd || !fs.existsSync(r.path)) continue;
  const t = readTranscript(r.path);
  if (!t) continue;
  const first = t.msgs.find((m) => m.typedNo === 0)?.typed ?? '';
  if (/^You are /.test(first)) {
    skippedBrief++;
    continue;
  }
  sessions++;
  const label = r.key.replace(/^claude:/, '').slice(0, 8);
  for (const m of t.msgs) {
    // A compaction's "This session is being continued…" summary is Claude Code's, not typed (the app never sends it).
    if (m.typedNo >= 0 && /^This session is being continued from a previous conversation/.test(m.typed.trimStart())) {
      continued++;
      continue;
    }
    if (m.typedNo >= 0) out.push({ ts: m.ts, key: r.key, label, project: projectName(sets.projects, r.cwd), cwd: r.cwd, repo: repoRoot(r.cwd) ?? r.cwd, n: m.typedNo, origin: m.origin, set: setOf.get(r.key) ?? null, text: m.typed.slice(0, 6000) });
  }
}
out.sort((a, b) => (a.ts as number) - (b.ts as number));
writeJsonl(path.join(OUT, 'typed.jsonl'), out);
const byProject: Record<string, number> = {};
for (const o of out) byProject[o.project as string] = (byProject[o.project as string] ?? 0) + 1;
console.log(JSON.stringify({ sessions, skippedBrief, continuationSummariesLeftOut: continued, typedMessages: out.length, byProject, first: new Date(out[0].ts as number).toISOString(), last: new Date(out.at(-1)!.ts as number).toISOString() }));
