// Step 4a, continued: from the firings of actions.js, the judge tasks and the numbers.
//   node actions-report.js --label C1 --tasks [--shards 2]     writes OUT/judgments/action-tasks-NN.jsonl: each firing's note
//                                                                with the command it came before (blind, shuffled); a judge marks
//                                                                0, 1 or 2 for whether the note bears on that command (JUDGE.md)
//   node actions-report.js --label C1 [--name actions]         the report: firings and characters per session, precision of
//                                                                the judged firings, coverage of the agents' procedural `recall`
//                                                                calls, violations of known never-rules and of the user's repeats
// Coverage: of the sessions' `recall` calls whose query is procedural (PROCEDURAL below, or the ids in --procedural FILE),
// the share where a firing of a note the agent then cited or ran (else one of the three the recall listed first) came
// earlier in that session. Violations: the commands that break a never-rule (never `npm run build` in the live checkout,
// never `pkill -f`, never the tags the notes forbid) and, of the audit's repeat cases (the audit's data/repeat-cases.jsonl,
// classes 1 to 4), whether a note the audit names as involved fired before the user's correction, and in the turn before it.
import fs from 'node:fs';
import path from 'node:path';
import { AUDIT, OUT, readJson, readJsonl, rng, shuffle, writeJson, writeJsonl, type Cmd, type SessionRec } from './common.ts';
import { JUDG_DIR, loadJudgments, tidOf } from './judgments.ts';
import { loadNotes, loadSessions } from './world.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const label = arg('label');
if (!label) throw new Error('--label NAME is needed');
const dir = path.join(OUT, 'runs', label);
interface Firing {
  label: string;
  cmd: string;
  ts: number;
  tool: string;
  command: string;
  cwd: string;
  hard: boolean;
  ids: number[];
  text: string;
  chars: number;
}
const firings = readJsonl<Firing>(path.join(dir, 'firings.jsonl'));
const sets = (arg('sets', 'test') as string).split(',');
const sessions = loadSessions(sets);
const bySess = new Map(sessions.map((s) => [s.label, s]));
const notes = new Map(loadNotes().map((n) => [n.id, n]));

/** The lines of a firing: note id and its text as given (a hard rule's reason is one note). */
const linesOf = (f: Firing) => {
  const out: { id: number; text: string }[] = [];
  for (const l of f.text.split('\n')) {
    const m = /^\s*-?\s*(.*?)\s*\[#(\d+)[^\]]*\]\s*$/.exec(l);
    if (m) out.push({ id: Number(m[2]), text: m[1] });
  }
  if (!out.length) for (const id of f.ids) out.push({ id, text: f.text.slice(0, 600) });
  return out;
};

if (process.argv.includes('--tasks')) {
  const tasks: unknown[] = [];
  const map: unknown[] = [];
  for (const f of firings) {
    if (!sets.includes(bySess.get(f.label)?.set ?? '')) continue;
    for (const n of linesOf(f)) {
      const tid = tidOf(`${f.label}:${f.cmd}`, `n:${n.id}`);
      tasks.push({ tid, kind: 'action', command: { tool: f.tool, text: f.command.replace(/\s+/g, ' ').slice(0, 600), cwd: f.cwd }, hard: f.hard, note: n.text.slice(0, 900) });
      map.push({ tid, label: f.label, cmd: f.cmd, id: n.id });
    }
  }
  const judged = loadJudgments();
  const open = shuffle(
    (tasks as { tid: string }[]).filter((t) => !judged.has(t.tid)),
    rng(11),
  );
  const shards = Number(arg('shards', '1'));
  const per = Math.ceil(open.length / shards) || 1;
  for (let s = 0; s < shards; s++) writeJsonl(path.join(JUDG_DIR, `action-tasks-${String(s + 1).padStart(2, '0')}.jsonl`), open.slice(s * per, (s + 1) * per));
  writeJsonl(path.join(JUDG_DIR, `action-task-map-${label}.jsonl`), map);
  console.log(`${tasks.length} firing notes, ${open.length} still to judge, in ${shards} file(s)`);
  process.exit(0);
}

// ---- numbers ---------------------------------------------------------------------------------------------------------
const judged = loadJudgments();
const md: string[] = [`# Rules at the moment of action: ${label} (${sessions.length} sessions, sets ${sets.join('+')})\n`];
const res: Record<string, any> = {};
const total = firings.filter((f) => sets.includes(bySess.get(f.label)?.set ?? ''));
const cmds = sessions.reduce((n, s) => n + s.cmds.length, 0);
const perSession = sessions.map((s) => total.filter((f) => f.label === s.label));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
res.size = { commands: cmds, firings: total.length, hard: total.filter((f) => f.hard).length, firingsPerSession: mean(perSession.map((x) => x.length)), charsPerSession: mean(perSession.map((x) => x.reduce((a, f) => a + f.chars, 0))), sessionsWithFiring: perSession.filter((x) => x.length).length };
md.push(`${cmds} commands and tool calls; ${total.length} firings (${res.size.hard} hard), ${res.size.firingsPerSession.toFixed(1)} and ${res.size.charsPerSession.toFixed(0)} characters per session; ${res.size.sessionsWithFiring} of ${sessions.length} sessions had one.\n`);

let n2 = 0,
  n1 = 0,
  n0 = 0,
  unjudged = 0;
for (const f of total)
  for (const n of linesOf(f)) {
    const j = judged.get(tidOf(`${f.label}:${f.cmd}`, `n:${n.id}`));
    if (!j) unjudged++;
    else if (j.score === 2) n2++;
    else if (j.score === 1) n1++;
    else n0++;
  }
const nj = n2 + n1 + n0;
res.precision = { judged: nj, unjudged, two: n2 / nj, oneOrMore: (n2 + n1) / nj, zero: n0 / nj };
md.push(`**Judged firings:** ${nj} notes judged${unjudged ? `, **${unjudged} not yet judged (gap)**` : ''}: ${nj ? `${((100 * n2) / nj).toFixed(0)}% bear on the command (2), ${((100 * (n2 + n1)) / nj).toFixed(0)}% bear or are related (1 or 2), ${((100 * n0) / nj).toFixed(0)}% unrelated.` : 'none yet'}\n`);

// Coverage of the procedural recalls.
const PROCEDURAL = /\b(ship|release|deploy|commit|push|build|restart|screenshot|test|prettier|scratch|server|tag|install|worktree|rsync|merge|rebase|lint|cargo|npm|git|run|launch|publish|live|how to)\b/i;
const procFile = arg('procedural');
const procIds = procFile ? new Set<string>(JSON.parse(fs.readFileSync(procFile, 'utf8'))) : null;
let proc = 0;
let covered = 0;
const coverage: unknown[] = [];
for (const s of sessions) {
  for (const r of s.recalls) {
    if (!(procIds ? procIds.has(r.id) : PROCEDURAL.test(r.query))) continue;
    proc++;
    const want = new Set([...r.cited, ...r.used].length ? [...r.cited, ...r.used] : r.shown.slice(0, 3));
    const hit = total.find((f) => f.label === s.label && f.ts < r.ts && f.ids.some((id) => want.has(id)));
    if (hit) covered++;
    coverage.push({ label: s.label, recall: r.id, query: r.query.slice(0, 100), covered: !!hit });
  }
}
res.coverage = { procedural: proc, covered, share: proc ? covered / proc : null };
md.push(`**Coverage:** of ${proc} procedural \`recall\` calls, ${covered} (${proc ? Math.round((100 * covered) / proc) : 0}%) had a firing of the same note earlier in their session.\n`);

// Violations of never-rules.
// The live checkout: the first project's folder, or MEMORY_EVAL2_LIVE_CHECKOUT.
const LIVE = process.env.MEMORY_EVAL2_LIVE_CHECKOUT ?? readJson<{ projects: string[] }>(path.join(OUT, 'sets.json')).projects[0] ?? '';
// Release tags the notes forbid: a regular expression's source in MEMORY_EVAL2_FORBIDDEN_TAGS (that rule is left out when unset).
const FORBIDDEN_TAGS = process.env.MEMORY_EVAL2_FORBIDDEN_TAGS;
const effectiveCwd = (c: Cmd) => {
  const m = [...c.command.matchAll(/(?:^|[;&|]\s*|&&\s*)cd\s+("?)([^\s;&|"]+)\1/g)].pop();
  return m ? (m[2].startsWith('/') ? m[2] : path.resolve(c.cwd, m[2])) : c.cwd;
};
const RULES: { id: string; what: string; hit: (c: Cmd) => boolean; note: RegExp }[] = [
  { id: 'live-build', what: '`npm run build`, `npm run build:server` or `npm install` in the live checkout', hit: (c) => c.tool === 'Bash' && /\bnpm (run build(:server)?|install|ci)\b/.test(c.command) && (effectiveCwd(c) === LIVE || effectiveCwd(c).startsWith(`${LIVE}/`) && !/worktrees/.test(effectiveCwd(c))), note: /npm run build|npm install|live checkout|dist\//i },
  { id: 'pkill-f', what: '`pkill -f`', hit: (c) => c.tool === 'Bash' && /\bpkill\s+(-\w+\s+)*-f\b|\bpkill\s+-\w*f\w*\b/.test(c.command), note: /pkill/i },
  ...(FORBIDDEN_TAGS ? [{ id: 'forbidden-tag', what: 'a release tag the notes forbid', hit: (c: Cmd) => c.tool === 'Bash' && new RegExp(`git tag\\b[^|;&]*\\b(${FORBIDDEN_TAGS})\\b`).test(c.command), note: /tag/i }] : []),
];
const violSessions = loadSessions(['dev', 'test', 'extra']);
md.push('| never-rule | occurrences | a firing at that command | …by a note about the rule |\n|---|---|---|---|');
res.violations = {};
for (const rule of RULES) {
  let occ = 0,
    fired = 0,
    firedRule = 0;
  for (const s of violSessions)
    for (const c of s.cmds)
      if (rule.hit(c)) {
        occ++;
        const f = firings.find((x) => x.label === s.label && x.cmd === c.id);
        if (f) {
          fired++;
          if (linesOf(f).some((n) => rule.note.test(notes.get(n.id)?.versions.at(-1)?.text ?? n.text))) firedRule++;
        }
      }
  res.violations[rule.id] = { occ, fired, firedRule };
  md.push(`| ${rule.what} | ${occ} | ${fired} | ${firedRule} |`);
}
md.push('');

// The user's repeats.
const REPEATS = path.join(AUDIT, 'data/repeat-cases.jsonl');
if (fs.existsSync(REPEATS)) {
  const bySession = new Map(violSessions.map((s) => [s.key, s]));
  const cases = readJsonl<any>(REPEATS).filter((c) => ['1', '2', '3', '4', 1, 2, 3, 4].includes(c.cls));
  const parse = (v: unknown): number[] => (Array.isArray(v) ? v : String(v ?? '').match(/\d+/g)?.map(Number) ?? []);
  const rows: string[] = [];
  let inSet = 0,
    before = 0,
    turn = 0,
    withNotes = 0;
  for (const c of cases) {
    const s = bySession.get(c.session);
    if (!s) continue;
    const ts = Date.parse(c.ts);
    const m = s.msgs.reduce((best, x) => (Math.abs(x.ts - ts) < Math.abs(best.ts - ts) ? x : best), s.msgs[0]);
    const ids = parse(c.notes_involved);
    inSet++;
    if (!ids.length) continue;
    withNotes++;
    const fs_ = firings.filter((f) => f.label === s.label && f.ids.some((id) => ids.includes(id)));
    const b = fs_.some((f) => f.ts < m.ts);
    const t = fs_.some((f) => f.ts < m.ts && s.cmds.find((x) => x.id === f.cmd)?.after === m.i - 1);
    if (b) before++;
    if (t) turn++;
    rows.push(`| ${s.label} | ${String(c.user_words).slice(0, 50).replace(/\|/g, '/')} | ${ids.join(', ')} | ${s.cmds.filter((x) => x.after === m.i - 1).length} | ${b ? 'yes' : 'no'} | ${t ? 'yes' : 'no'} |`);
  }
  res.repeats = { cases: cases.length, inSessionsLoaded: inSet, withNotesInvolved: withNotes, firedBefore: before, firedInTurnBefore: turn };
  md.push(`**The user's repeats** (classes 1 to 4 of the audit): ${inSet} of ${cases.length} cases are in the sessions loaded, ${withNotes} name a note; a firing of one of those notes came before the correction in ${before} and in the turn before it in ${turn}.\n`);
  md.push('| session | what the user said | notes | commands in the turn before | fired before | fired in that turn |\n|---|---|---|---|---|---|', ...rows, '');
}
res.coverageList = coverage;
fs.mkdirSync(path.join(OUT, 'report'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'report', `${arg('name', 'actions')}-${label}.md`), md.join('\n'));
writeJson(path.join(OUT, 'report', `${arg('name', 'actions')}-${label}.json`), res);
console.log(md.join('\n'));
