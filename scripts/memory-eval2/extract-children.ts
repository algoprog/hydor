// E6's data: the briefs Hydor subagents started with. A subagent is a session a lead agent started (app_sessions.extra has a
// `parent`); its first message is the brief. For a sample of them this writes OUT/children.jsonl, one SessionRec per child
// (set 'child', its first message only: the brief as the transcript has it without the reminders the app put in, `via` spawn),
// with `lead` (the lead session's key) and `leadGiven` (the notes the lead had been given in its own session before the child
// began, read from the reminders in the lead's transcript). The replay (replay.ts --sets child) starts each child as the app
// does (memory.spawn with extra.parent and, for the lead, the notes it was given), so the same brief meets V0's one search by
// the whole brief and the candidate's package (memoryTuning.childPackage).
//   node extract-children.js [--n 60] [--seed 7] [--min-chars 200]
// Reads the database copy and the transcripts only. The sample: briefs of at least --min-chars characters, one per lead session
// at most twice, drawn with the seed over the whole period (sorted by time before drawing, so the draw spreads over it).
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../server/memory/store.ts';
import { assertCopy, DB_COPY, OUT, projectName, rng, shuffle, writeJson, writeJsonl, type SessionRec } from './common.ts';
import { readTranscript } from './transcript.ts';

assertCopy(DB_COPY);
const arg = (n: string, d: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const N = Number(arg('n', '60'));
const MIN = Number(arg('min-chars', '200'));
const rand = rng(Number(arg('seed', '7')));
const db = new Database(DB_COPY, { readonly: true });
const FOLDERS = process.env.MEMORY_EVAL2_PROJECTS
  ? process.env.MEMORY_EVAL2_PROJECTS.split(',').map((f) => f.trim()).filter(Boolean)
  : (db.prepare("select scope_key as k from memory_entries where scope = 'repo' group by scope_key order by count(*) desc limit 2").all() as { k: string }[]).map((r) => r.k);

interface Row {
  key: string;
  path: string;
  cwd: string | null;
  title: string | null;
  created_at: number;
  extra: string;
}
const rows = db
  .prepare("select s.key as key, s.path as path, s.cwd as cwd, s.title as title, s.created_at as created_at, a.extra as extra from sessions s join app_sessions a on a.key = s.key where s.agent = 'claude' and s.created_at is not null and a.extra like '%\"parent\"%' order by s.created_at")
  .all() as Row[];
const byKey = new Map((db.prepare("select key, path from sessions where agent = 'claude'").all() as { key: string; path: string }[]).map((r) => [r.key, r.path]));
const noteSpan = db.prepare('select min(created_at) as a, max(updated_at) as b from memory_entries').get() as { a: number; b: number };

interface Cand {
  row: Row;
  lead: string;
  first: SessionRec['msgs'][number];
}
const cands: Cand[] = [];
let noTranscript = 0;
let tooShort = 0;
for (const r of rows) {
  let lead: string;
  try {
    lead = String(JSON.parse(r.extra).parent ?? '');
  } catch {
    continue;
  }
  if (!lead || !r.cwd || r.created_at < noteSpan.a) continue;
  const parsed = readTranscript(r.path);
  const first = parsed?.msgs[0];
  if (!parsed || !first) {
    noTranscript++;
    continue;
  }
  const brief = (first.typed || first.raw || '').trim();
  if (brief.length < MIN) {
    tooShort++;
    continue;
  }
  cands.push({ row: r, lead, first: { ...first, typed: brief, typedNo: 0, origin: 'first', via: 'spawn' } });
}
console.log(`children: ${rows.length}; with a brief of ${MIN}+ characters: ${cands.length} (${noTranscript} without a transcript, ${tooShort} too short)`);

// At most two a lead, then a draw over the whole period.
const perLead = new Map<string, number>();
const drawn: Cand[] = [];
for (const c of shuffle(cands, rand)) {
  if ((perLead.get(c.lead) ?? 0) >= 2) continue;
  perLead.set(c.lead, (perLead.get(c.lead) ?? 0) + 1);
  drawn.push(c);
}
const picked = drawn.slice(0, N).sort((a, b) => a.row.created_at - b.row.created_at);

const leadCache = new Map<string, SessionRec['msgs']>();
const leadMsgs = (key: string) => {
  if (!leadCache.has(key)) leadCache.set(key, byKey.has(key) ? (readTranscript(byKey.get(key)!)?.msgs ?? []) : []);
  return leadCache.get(key)!;
};
const out: SessionRec[] = [];
const labels = new Set<string>();
for (const c of picked) {
  const { row, lead, first } = c;
  let label = `c${row.key.replace(/^claude:/, '').slice(0, 7)}`;
  while (labels.has(label)) label += 'x';
  labels.add(label);
  const given = new Map<number, number>();
  for (const m of leadMsgs(lead)) if (m.ts < row.created_at) for (const id of m.hist.notes) if (!given.has(id)) given.set(id, m.ts);
  const cwd = row.cwd ?? '';
  out.push({
    label,
    key: row.key,
    set: 'child',
    path: row.path,
    cwd,
    repo: repoRoot(cwd) ?? cwd,
    project: projectName(FOLDERS, cwd),
    title: row.title ?? '',
    created: row.created_at,
    msgs: [first],
    cmds: [],
    remembers: [],
    forgets: [],
    recalls: [],
    other: {},
    lead,
    leadGiven: [...given].map(([id, ts]) => ({ id, ts })),
  });
}
writeJsonl(path.join(OUT, 'children.jsonl'), out);
const withGiven = out.filter((s) => s.leadGiven!.length).length;
const summary = {
  children: rows.length,
  withBrief: cands.length,
  sampled: out.length,
  leads: new Set(out.map((s) => s.lead)).size,
  leadGivenNotes: { sessionsWithAny: withGiven, mean: out.length ? +(out.reduce((n, s) => n + s.leadGiven!.length, 0) / out.length).toFixed(1) : 0 },
  briefChars: { min: Math.min(...out.map((s) => s.msgs[0].typed.length)), median: out.map((s) => s.msgs[0].typed.length).sort((a, b) => a - b)[Math.floor(out.length / 2)], max: Math.max(...out.map((s) => s.msgs[0].typed.length)) },
  first: out[0] && new Date(out[0].created).toISOString().slice(0, 10),
  last: out.length ? new Date(out[out.length - 1].created).toISOString().slice(0, 10) : null,
};
writeJson(path.join(OUT, 'children-summary.json'), summary);
console.log(JSON.stringify(summary, null, 1));
