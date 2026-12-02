// Step 1d: every `remember`, `forget` and `recall` call in the transcripts of every top-level Claude Code session since
// memory began (31 October 2026), deduplicated by tool_use id: more calls than the dev and test sessions hold, for the
// save-time and `recall` replays (they need no judging to be read). Writes OUT/calls-all.jsonl, one session a line:
// { label, key, project, cwd, repo, created, remembers, recalls, forgets, set } where set is dev/test when it is in one.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../server/memory/store.ts';
import { assertCopy, DB_COPY, OUT, projectName, readJson, writeJsonl } from './common.ts';
import { readTranscript } from './transcript.ts';

assertCopy(DB_COPY);
const db = new Database(DB_COPY, { readonly: true });
const sets = readJson<{ projects: string[]; dev: string[]; test: string[] }>(path.join(OUT, 'sets.json'));
const set = new Map<string, string>([...sets.dev.map((k) => [k, 'dev'] as const), ...sets.test.map((k) => [k, 'test'] as const)]);
// From when memory began (MEMORY_EVAL2_CALLS_FROM, an ISO date).
const FROM = Date.parse(process.env.MEMORY_EVAL2_CALLS_FROM ?? '2026-10-31T00:00:00Z');
const rows = db.prepare("select key, path, cwd, created_at from sessions where agent = 'claude' and parent_key is null and cwd is not null and created_at >= ?").all(FROM) as { key: string; path: string; cwd: string; created_at: number }[];
const out: unknown[] = [];
let calls = { remembers: 0, recalls: 0, forgets: 0 };
for (const r of rows) {
  if (!fs.existsSync(r.path)) continue;
  const t = readTranscript(r.path);
  if (!t || (!t.remembers.length && !t.recalls.length && !t.forgets.length)) continue;
  calls.remembers += t.remembers.length;
  calls.recalls += t.recalls.length;
  calls.forgets += t.forgets.length;
  const project = projectName(sets.projects, r.cwd);
  out.push({ label: r.key.replace(/^claude:/, '').slice(0, 8), key: r.key, project, cwd: r.cwd, repo: repoRoot(r.cwd) ?? r.cwd, created: r.created_at, set: set.get(r.key) ?? null, remembers: t.remembers, recalls: t.recalls, forgets: t.forgets, msgTimes: t.msgs.map((m) => m.ts) });
}
writeJsonl(path.join(OUT, 'calls-all.jsonl'), out);
console.log(`${out.length} sessions with memory calls: ${JSON.stringify(calls)}`);
