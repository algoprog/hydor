// E2 report: from the end-of-task replays (end-replay.ts) and the turns (turns.ts) the numbers and the judge tasks.
//   node end-report.js --tasks [--shards 2] [--max 150] [--out end-tasks]   OUT/judgments/<out>-NN.jsonl (blind; only firings not marked yet, marks being
//                                       judgments.jsonl and the judges' out-*.jsonl) and end-task-map.jsonl (merged with what it had)
//   node end-report.js [--runs E2-end,E2-end-guard,E2-end-all,E2-end-all-guard,E2-probes,E2-probes-guard]      the report (markdown + json under OUT/report)
// Runs: E2-end (the app's own store, the end of each turn), E2-end-all (every stop inside a turn too), E2-probes (the same store
// plus hand-written stand-in notes that carry `end:eta` and `end:after`: they show how those probes behave, they are not what
// the app made). The `-guard` runs skip a stop while the session is still at work or its last call asks the user (end-replay.js
// --guard). E2-probes-v1 is the first stand-in run (the ship note not scoped to its project), kept apart.
// A firing's place: `at` is the stop's index among all the turn's stops (rows made before it was recorded: the final stop for the
// runs of final stops, `stop` for the runs of all stops). The tasks and the marks go by `at`.
import Database from 'better-sqlite3';
import { etaProbe } from '../../server/memory/end.ts';
import fs from 'node:fs';
import path from 'node:path';
import { AUDIT, OUT, readJson, readJsonl, rng, shuffle, writeJson, writeJsonl, type NoteRec } from './common.ts';
import { JUDG_DIR, loadJudgments, tidOf } from './judgments.ts';
import type { Turn } from './turns.ts';
import { loadSessions } from './world.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};

interface Row {
  label: string;
  set: string;
  n: number;
  stop: number;
  at?: number;
  wait?: 'asks' | 'background' | 'subagent' | null;
  stops: number;
  final: boolean;
  ts: number;
  view: 'now' | 'then';
  ids: number[];
  open: { id: number; when: string; open: string }[];
  chars: number;
  text: string;
  uncommittedFiles: number;
}
interface Checked {
  label: string;
  set: string;
  n: number;
  stop: number;
  at?: number;
  wait?: 'asks' | 'background' | 'subagent' | null;
  final: boolean;
  ts: number;
  acts: number;
  edited: number;
  uncommitted: number;
  commits: number;
  replyChars: number;
  eta: string | null;
}
const turns = readJsonl<Turn>(path.join(OUT, 'turns.jsonl'));
const turnOf = new Map(turns.map((t) => [`${t.label}:${t.n}`, t]));
/** Rows made before `at` was recorded: the runs of final stops checked each turn's final stop, the runs of all stops numbered them as the turn does. */
const placed = <T extends { label: string; n: number; stop: number; at?: number }>(name: string, x: T): T & { at: number } => {
  if (x.at !== undefined) return x as T & { at: number };
  const t = turnOf.get(`${x.label}:${x.n}`);
  return { ...x, at: name.includes('-all') || !t ? x.stop : Math.max(0, t.stops.findIndex((s) => s.final)) };
};
const run = (name: string) => {
  const d = path.join(OUT, 'runs', name);
  return {
    rows: readJsonl<Row>(path.join(d, 'firings.jsonl')).map((r) => placed(name, r)) as (Row & { at: number })[],
    checked: readJsonl<Checked>(path.join(d, 'stops.jsonl')).map((r) => placed(name, r)) as (Checked & { at: number })[],
  };
};
const tidRow = (r: Row & { at: number }) => tidOf(`${r.label}:t${r.n}s${r.at}`, `${r.ids.join(',')}|${r.text}`);
const sessions = loadSessions(['dev', 'test', 'extra']);
const notes = new Map(readJson<NoteRec[]>(path.join(OUT, 'notes.json')).map((n) => [n.id, n]));

// ---- the judge tasks --------------------------------------------------------------------------------------------------

const short = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const SUBSTANCE = /^(?:cd [^&;|]+ && )?/;

/** What the agent did in a turn up to a stop, in a few lines for a judge. */
function summaryOf(t: Turn, upto: number): string {
  const acts = t.acts.filter((a) => a.at < upto);
  const cmds = acts.filter((a) => a.command).map((a) => short((a.command ?? '').replace(SUBSTANCE, ''), 110));
  const edits = [...new Set(acts.filter((a) => a.edit).map((a) => a.edit!))];
  const tools = [...new Set(acts.filter((a) => a.tool).map((a) => a.tool!.replace(/^mcp__[^_]+(?:_[^_]+)*__/, '')))];
  const pick = (xs: string[], k: number) => (xs.length <= k ? xs : [...xs.slice(0, k - 2), `… (${xs.length - k + 1} more)`, xs[xs.length - 1]]);
  const lines: string[] = [];
  lines.push(`Ran ${cmds.length} command${cmds.length === 1 ? '' : 's'}${cmds.length ? ':' : '.'}`);
  for (const c of pick(cmds, 8)) lines.push(`  $ ${c}`);
  if (edits.length) lines.push(`Edited ${edits.length} file${edits.length === 1 ? '' : 's'}: ${pick(edits.map((e) => path.basename(e)), 8).join(', ')}`);
  else lines.push('Edited no files.');
  if (tools.length) lines.push(`Called tools: ${pick(tools, 5).join(', ')}`);
  return lines.join('\n');
}

if (process.argv.includes('--tasks')) {
  const max = Number(arg('max', '150'));
  const shards = Number(arg('shards', '2'));
  const seen = new Map<string, { row: Row & { at: number }; runs: Set<string>; real: boolean }>();
  for (const name of ['E2-end', 'E2-end-all', 'E2-probes', 'E2-end-guard', 'E2-end-all-guard', 'E2-probes-guard']) {
    for (const r of run(name).rows) {
      if (r.view !== 'now') continue;
      const standin = r.ids.some((id) => id >= 900000);
      const tid = tidRow(r);
      const have = seen.get(tid);
      if (have) have.runs.add(name);
      else seen.set(tid, { row: r, runs: new Set([name]), real: !standin });
    }
  }
  const all = [...seen];
  const real = all.filter(([, v]) => v.real);
  const standin = all.filter(([, v]) => !v.real);
  const rand = rng(23);
  const room = Math.max(0, max - real.length);
  const judged = loadJudgments();
  // The stand-in firings already marked stay in the sample, the rest of the room is drawn.
  const markedStandin = standin.filter(([tid]) => judged.has(tid));
  const chosen = [...shuffle(real, rand).slice(0, max), ...markedStandin.slice(0, room), ...shuffle(standin.filter(([tid]) => !judged.has(tid)), rand).slice(0, Math.max(0, room - markedStandin.length))];
  const tasks: unknown[] = [];
  const map: unknown[] = [];
  for (const [tid, v] of chosen) {
    const r = v.row;
    const t = turnOf.get(`${r.label}:${r.n}`)!;
    const st = t.stops[r.at];
    map.push({ tid, runs: [...v.runs], label: r.label, set: r.set, n: r.n, stop: r.at, final: r.final, wait: r.wait ?? null, ids: r.ids, standin: !v.real, chars: r.chars });
    if (judged.has(tid)) continue;
    tasks.push({ tid, kind: 'end', message: short(t.typed, 900), did: summaryOf(t, st.upto), replyEnd: st.reply.slice(-700).trim(), reminder: r.text.replace(/ \[#\d+(?:, unchecked)?\]/g, '') });
  }
  const open = shuffle(tasks, rng(29));
  const per = Math.ceil(open.length / shards) || 1;
  fs.mkdirSync(JUDG_DIR, { recursive: true });
  const outName = arg('out', 'end-tasks') as string;
  for (let s = 0; s < shards && s * per < open.length; s++) writeJsonl(path.join(JUDG_DIR, `${outName}-${String(s + 1).padStart(2, '0')}.jsonl`), open.slice(s * per, (s + 1) * per));
  const mapFile = path.join(JUDG_DIR, 'end-task-map.jsonl');
  const old = new Map<string, any>();
  if (fs.existsSync(mapFile)) for (const l of fs.readFileSync(mapFile, 'utf8').split('\n')) if (l) old.set(JSON.parse(l).tid, JSON.parse(l));
  for (const m of map as any[]) old.set(m.tid, { ...old.get(m.tid), ...m, runs: [...new Set([...(old.get(m.tid)?.runs ?? []), ...m.runs])] });
  writeJsonl(mapFile, [...old.values()]);
  console.log(`${all.length} distinct firings (${real.length} from the app's own store, ${standin.length} with stand-in notes); ${chosen.length} chosen, ${open.length} to judge, in ${shards} file(s)`);
  process.exit(0);
}

// ---- numbers ---------------------------------------------------------------------------------------------------------

const names = (arg('runs', 'E2-end,E2-end-guard,E2-end-all,E2-end-all-guard,E2-probes,E2-probes-guard') as string).split(',');
const judgments = loadJudgments();
const md: string[] = ['# E2: the end of a task\n'];
md.push(`Build: the merged build (memory-lit-int at 3c6b37c86: every review fix, the wider \`eta\` probe, the end check that skips a session at work and asks, and an \`@project\` that binds only the step that opens a rule) (\`server/memory/end.ts\`: \`turnFacts\` is replaced here by the turns read from the transcripts, \`endFirings\`, \`endReminder\`). Store: a copy of the database with the trigger backfill run on it (helper calls, below). A turn runs from a typed message (a "continue where you left off" counts) to the next one; messages the app or a subagent puts in do not start a turn. \`E2-end\` checks the end of each turn; \`E2-end-all\` also each stop inside a turn (before a subagent's reply or a notice arrives), with an obligation raised once per turn; \`E2-probes\` adds two hand-written stand-in notes (an ETA rule and a ship-after-push rule scoped to its project, \`@project\`; the audit's repeats are about them, but the store holds them only in profiles, where end items do not reach) to show how those probes behave. The \`-guard\` runs skip a stop where the session is at work or waits for the user (below).\n`);
md.push('**How `uncommitted` was approximated.** The transcripts do not say what `git status` showed. A file the turn edited (Edit, Write, MultiEdit, NotebookEdit) counts as uncommitted when it lies in a git repository (its nearest `.git`, or the folder of a removed worktree), is not ignored (`git check-ignore`, else a path rule for node_modules, dist, logs, caches), and no `git commit` that ran in the same repository came after its last edit in the turn (any successful commit there counts, whatever it staged; `--dry-run` does not). Files edited by shell commands (`sed -i`, redirects) are not seen, as in the app. Files outside any repository never count. Failed commands and tool calls are left out, as in `turnFacts`.\n');
try {
  const meta = readJson<any>(path.join(OUT, 'runs', 'E2-store', 'meta.json'));
  const h = meta.helper;
  md.push(`**Backfill (the store).** ${meta.steps?.backfill ?? ''}; ${meta.before?.active} active notes, ${meta.after?.triggers} trigger patterns after (4 before). Helper: ${h.calls} calls (${h.failed} failed), ${h.promptChars.toLocaleString('en')} characters sent (about ${Math.round(h.promptChars / 3.5 / 1000)}k tokens) and ${h.answerChars.toLocaleString('en')} received (about ${Math.round(h.answerChars / 3.5)} tokens), ${h.seconds} s. The helper is the app's one-shot call through the signed-in Claude Code (model "haiku" unless asked for a strong one), which reports no price.\n`);
} catch {}
{
  const stored = new Database(path.join(OUT, 'store-e2.db'), { readonly: true }) as any;
  const ends = stored.prepare("select t.entry as id, t.pattern as pattern, e.scope as scope from memory_triggers t join memory_entries e on e.id = t.entry where t.kind = 'end'").all() as { id: number; pattern: string; scope: string }[];
  md.push(`**End items the backfill gave:** ${ends.length ? ends.map((e) => `#${e.id} (${e.scope}): end:${e.pattern}`).join('; ') : 'none'}.\n`);
  const FIN = /\b(commit|ship|shipping|release|deploy|eta)\b/i;
  const rule = stored.prepare("select id, kind, scope, text from memory_entries where status = 'active' and kind in ('note', 'profile') and (text like '%commit%' or text like '%ship%' or text like '%release%' or text like '% ETA%' or text like '%deploy%')").all() as { id: number; kind: string; scope: string; text: string }[];
  const withTrig = new Set((stored.prepare('select distinct entry from memory_triggers').all() as { entry: number }[]).map((r) => r.entry));
  const RULEW = /\b(always|never|must|should|make sure|don't|do not|before|after|without asking)\b/i;
  const hold = rule.filter((r) => FIN.test(r.text) && RULEW.test(r.text));
  md.push(`Active notes and profiles that mention committing, shipping, releasing, deploying or an ETA and read as a rule (always, never, must, should, before, after…): ${hold.length}; of them ${hold.filter((r) => r.kind === 'profile').length} are profiles (end items only reach notes), ${hold.filter((r) => r.kind === 'note' && withTrig.has(r.id)).length} notes have command patterns (the backfill asks only about notes with none), ${hold.filter((r) => r.kind === 'note' && !withTrig.has(r.id)).length} notes have none.\n`);
  stored.close();
}
const res: Record<string, any> = {};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const f1 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '–');
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–');

for (const name of names) {
  if (!fs.existsSync(path.join(OUT, 'runs', name, 'firings.jsonl'))) continue;
  const { rows, checked } = run(name);
  md.push(`## ${name}\n`);
  const unit = name.endsWith('-all') ? 'stops' : 'turns';
  md.push(`| set | sessions | ${unit} checked | ${unit} that edited files | ${unit} with files still uncommitted (approx.) | firings (store now) | per ${unit === 'turns' ? 'turn' : 'stop'} | per session | sessions with one | characters per firing (mean, max) | firings (notes that existed then) |`, '|---|---|---|---|---|---|---|---|---|---|---|');
  res[name] = {};
  for (const set of ['dev', 'test', 'dev+test', 'extra']) {
    const inSet = (s: string) => (set === 'dev+test' ? s === 'dev' || s === 'test' : s === set);
    const ck = checked.filter((c) => inSet(c.set));
    const now = rows.filter((r) => inSet(r.set) && r.view === 'now');
    const then = rows.filter((r) => inSet(r.set) && r.view === 'then');
    const ses = sessions.filter((s) => inSet(s.set) && ck.some((c) => c.label === s.label));
    const per = ses.map((s) => now.filter((r) => r.label === s.label).length);
    const row = {
      sessions: ses.length,
      turns: ck.length,
      edited: ck.filter((c) => c.edited).length,
      uncommitted: ck.filter((c) => c.uncommitted).length,
      firings: now.length,
      perTurn: ck.length ? now.length / ck.length : NaN,
      perSession: mean(per),
      sessionsWith: per.filter((n) => n).length,
      charsMean: mean(now.map((r) => r.chars)),
      charsMax: Math.max(0, ...now.map((r) => r.chars)),
      charsPerSession: mean(ses.map((s) => now.filter((r) => r.label === s.label).reduce((a, r) => a + r.chars, 0))),
      then: then.length,
    };
    res[name][set] = row;
    md.push(`| ${set} | ${row.sessions} | ${row.turns} | ${row.edited} | ${row.uncommitted} | ${row.firings} | ${f1(row.perTurn)} | ${f1(row.perSession)} | ${row.sessionsWith} | ${row.charsMean.toFixed(0)}, ${row.charsMax} | ${row.then} |`);
  }
  md.push('');
  // By note.
  const byNote = new Map<number, number>();
  for (const r of rows.filter((x) => x.view === 'now' && (x.set === 'dev' || x.set === 'test'))) for (const id of r.ids) byNote.set(id, (byNote.get(id) ?? 0) + 1);
  md.push(`Firings by note (dev and test): ${[...byNote].map(([id, n]) => `#${id}: ${n}`).join(', ') || 'none'}.\n`);
  // Judged precision of the firings, when judgments exist.
  let n2 = 0,
    n1 = 0,
    n0 = 0,
    un = 0;
  for (const r of rows.filter((x) => x.view === 'now')) {
    const j = judgments.get(tidRow(r));
    if (!j) un++;
    else if (j.score === 2) n2++;
    else if (j.score === 1) n1++;
    else n0++;
  }
  const nj = n2 + n1 + n0;
  res[name].judged = { n2, n1, n0, unjudged: un };
  md.push(nj ? `Judged: ${nj} firings: ${n2} caught something really left undone (2), ${n1} related (1), ${n0} wrong (0)${un ? `; ${un} not judged` : ''}.\n` : `No judgments yet (${un} firings to judge).\n`);
}

// ---- with and without the guard ----------------------------------------------------------------------------------------

type Wait = 'asks' | 'background' | 'subagent' | 'none';
const waitOf = (x: { wait?: string | null }): Wait => (x.wait as Wait) || 'none';
const WAITS: Wait[] = ['none', 'background', 'subagent', 'asks'];
const have = (n: string) => fs.existsSync(path.join(OUT, 'runs', n, 'firings.jsonl'));
const keyOf = (r: { label: string; n: number; at: number; ids: number[] }) => `${r.label}:${r.n}:${r.at}:${r.ids.join(',')}`;
const score = (r: Row & { at: number }) => judgments.get(tidRow(r))?.score;
const scoreCount = (rs: (Row & { at: number })[]) => {
  const c = { n2: 0, n1: 0, n0: 0, un: 0 };
  for (const r of rs) {
    const s = score(r);
    if (s === 2) c.n2++;
    else if (s === 1) c.n1++;
    else if (s === 0) c.n0++;
    else c.un++;
  }
  return c;
};
const fmtScore = (c: { n2: number; n1: number; n0: number; un: number }) => `${c.n2} / ${c.n1} / ${c.n0}${c.un ? ` (+${c.un} not judged)` : ''}`;

md.push('## With and without the check being skipped while the session is at work\n');
md.push('The app skips the end check when the session is still at work (jobs, background tasks, Hydor subagents at work) or its last tool call asks the user. The transcripts approximate that per stop (`turns.ts`): **background**: a background command, agent or monitor started in the turn and not seen ending before the stop (its notice, a stop call or a failed start); **subagent**: a Hydor subagent started or messaged in the turn whose reply had not come by the stop; **asks**: the last tool call before the stop is a question tool (`AskUserQuestion`, `ExitPlanMode`, `ask_form`, `browser_ask_user`, `request_secret`, `ask_signature`). In the turn only: a task started in an earlier turn and still running is not seen, and a notice that arrives after the real end cannot be told from one before it, so the guard here is a little conservative (it skips a stop whose task had in fact ended a moment before). Judged scores are 2 / 1 / 0 (really left undone / related / wrong); marks come from the judges; a firing without one is counted as not judged.\n');
res.guard = {};
for (const [plain, guarded] of [['E2-end', 'E2-end-guard'], ['E2-end-all', 'E2-end-all-guard'], ['E2-probes', 'E2-probes-guard']]) {
  if (!have(plain) || !have(guarded)) continue;
  const a = run(plain);
  const b = run(guarded);
  const aNow = a.rows.filter((r) => r.view === 'now' && (r.set === 'dev' || r.set === 'test'));
  const bNow = b.rows.filter((r) => r.view === 'now' && (r.set === 'dev' || r.set === 'test'));
  const unit = plain.endsWith('-all') ? 'stops' : 'turns';
  md.push(`### ${plain} and ${guarded} (dev and test)\n`);
  md.push(`| session was | ${unit} checked without the guard | ${unit} the guard skips | firings without | firings with | of those without, skipped | judged without (2 / 1 / 0) |`, '|---|---|---|---|---|---|---|');
  const gk = new Set(bNow.map(keyOf));
  const kinds: Record<string, any> = {};
  for (const w of WAITS) {
    const cks = a.checked.filter((c) => (c.set === 'dev' || c.set === 'test') && waitOf(c) === w);
    const rows = aNow.filter((r) => waitOf(r) === w);
    const kept = rows.filter((r) => gk.has(keyOf(r)));
    kinds[w] = { stops: cks.length, firings: rows.length, kept: kept.length, judged: scoreCount(rows) };
    md.push(`| ${w === 'none' ? 'not at work' : w} | ${cks.length} | ${w === 'none' ? 0 : cks.length} | ${rows.length} | ${kept.length} | ${rows.length - kept.length} | ${fmtScore(kinds[w].judged)} |`);
  }
  const ak = new Set(aNow.map(keyOf));
  const later = bNow.filter((r) => !ak.has(keyOf(r)));
  md.push(`| **all** | ${a.checked.filter((c) => c.set === 'dev' || c.set === 'test').length} | ${b.checked.length ? a.checked.filter((c) => (c.set === 'dev' || c.set === 'test') && waitOf(c) !== 'none').length : 0} | ${aNow.length} | ${bNow.length} | ${aNow.length - (bNow.length - later.length)} | ${fmtScore(scoreCount(aNow))} |`);
  md.push('');
  const noteCounts = (rs: Row[]) => {
    const c = new Map<number, number>();
    for (const r of rs) for (const id of r.ids) c.set(id, (c.get(id) ?? 0) + 1);
    return [...c].sort((x, y) => x[0] - y[0]).map(([id, n]) => `#${id}: ${n}`).join(', ') || 'none';
  };
  md.push(`Firings by note without the guard: ${noteCounts(aNow)}. With it: ${noteCounts(bNow)}. Firings that exist only with the guard (an obligation not told at a skipped stop, told at a later stop of the turn): ${later.length}${later.length ? ` (${fmtScore(scoreCount(later))})` : ''}.\n`);
  res.guard[plain] = { kinds, without: aNow.length, with: bNow.length, onlyWith: later.length, guarded: readJson<any>(path.join(OUT, 'runs', guarded, 'meta.json')).guarded };
}
{
  // How the stops of the turns divide, for the denominators.
  const tot: Record<string, number> = {};
  for (const t of turns) if (t.set === 'dev' || t.set === 'test') for (const s of t.stops) tot[`${s.final ? 'final' : 'inside'} ${(s as any).wait ?? 'none'}`] = (tot[`${s.final ? 'final' : 'inside'} ${(s as any).wait ?? 'none'}`] ?? 0) + 1;
  md.push(`All stops of the dev and test turns by place and what the transcript shows (a stop inside a turn is one before a subagent's reply or a notice arrives): ${Object.entries(tot).sort().map(([k, n]) => `${k}: ${n}`).join(', ')}.\n`);
}

// ---- #22: the approximation's false alarms ----------------------------------------------------------------------------

const COMMIT_CMD = /\bgit\b(?:\s+-[cC]\s+\S+)*(?:\s+--[a-z-]+(?:=\S+)?)*\s+commit\b(?!.*--dry-run)/;
const REPLY_COMMIT = /\b(?:committed|commit(?:ted)? (?:as )?[0-9a-f]{7,}|\[[\w./-]+ [0-9a-f]{6,}\]|pushed (?:to )?(?:main|origin)|(?:is |are )?(?:now )?(?:on|in) main|landed on main)\b/i;
const REPLY_CLEAN = /\b(?:working (?:tree|directory) (?:is )?clean|nothing (?:left )?to commit|nothing (?:is )?(?:left )?uncommitted|no uncommitted|tree is clean|git status[^.\n]*clean)\b/i;
const REPLY_STATUS = /\bgit status\b/i;
type Why = 'later commit in the turn' | 'commit in the reply' | 'clean tree in the reply' | 'git status in the reply' | 'git status run after the last edit' | 'none of these';
const whyOf = (r: Row & { at: number }): Why => {
  const t = turnOf.get(`${r.label}:${r.n}`)!;
  const st = t.stops[r.at];
  const acts = t.acts;
  if (acts.some((a) => a.at >= st.upto && a.command && COMMIT_CMD.test(a.command))) return 'later commit in the turn';
  if (REPLY_COMMIT.test(st.reply)) return 'commit in the reply';
  if (REPLY_CLEAN.test(st.reply)) return 'clean tree in the reply';
  if (REPLY_STATUS.test(st.reply)) return 'git status in the reply';
  const lastEdit = Math.max(-1, ...acts.filter((a) => a.at < st.upto && a.edit).map((a) => a.at));
  if (acts.some((a) => a.at > lastEdit && a.at < st.upto && a.command && /\bgit\b[^|;&]*\bstatus\b/.test(a.command))) return 'git status run after the last edit';
  return 'none of these';
};
const WHYS: Why[] = ['later commit in the turn', 'commit in the reply', 'clean tree in the reply', 'git status in the reply', 'git status run after the last edit', 'none of these'];
md.push('## #22 (commit your own changes): the approximation\'s false alarms, counted apart from the probe\'s\n');
md.push('A #22 firing is an `uncommitted` finding: the replay\'s approximation says files the turn edited are not committed. It is a **false alarm of the approximation** when something in the transcript says otherwise: a `git commit` that ran later in the same turn (only a stop inside a turn has later acts), a commit, a pushed main or a clean tree stated in the stop\'s own reply, or a mention of `git status` in the reply. Those cannot be a failure of the probe itself (the reminder rule, wording and place); what is left is for the judges, and a judged 0 there is the probe\'s (or the rule\'s) false alarm. "git status run after the last edit" is a hint only: the agent looked, and the transcript does not show what it saw. The transcripts hold no command output, so a commit that failed or a status that showed files cannot be told from one that went well; this is a lower bound on the approximation\'s false alarms.\n');
res.n22 = {};
for (const name of ['E2-end', 'E2-end-guard', 'E2-end-all', 'E2-end-all-guard']) {
  if (!have(name)) continue;
  const rows = run(name).rows.filter((r) => r.view === 'now' && r.ids.includes(22) && (r.set === 'dev' || r.set === 'test'));
  const by = new Map<Why, (Row & { at: number })[]>();
  for (const r of rows) by.set(whyOf(r), [...(by.get(whyOf(r)) ?? []), r]);
  md.push(`**${name}**: ${rows.length} firings of #22 (dev and test).\n`);
  md.push('| what the transcript shows | firings | judged 2 / 1 / 0 |', '|---|---|---|');
  for (const w of WHYS) md.push(`| ${w} | ${by.get(w)?.length ?? 0} | ${fmtScore(scoreCount(by.get(w) ?? []))} |`);
  const alarms = WHYS.slice(0, 4).reduce((n, w) => n + (by.get(w)?.length ?? 0), 0);
  const alarmRows = WHYS.slice(0, 4).flatMap((w) => by.get(w) ?? []);
  const sc = scoreCount(alarmRows);
  md.push(`\nSuspected false alarms of the approximation (the first four rows): ${alarms} of ${rows.length}; the judges marked ${sc.n0} of them 0 (nothing left undone: a false alarm), ${sc.n1} 1 and ${sc.n2} 2 (the reply mentions a commit, and something was left all the same)${sc.un ? `, ${sc.un} not judged` : ''}. Left for the probe: ${rows.length - alarms} (of which ${by.get('git status run after the last edit')?.length ?? 0} where a status was looked at).\n`);
  res.n22[name] = { firings: rows.length, byWhy: Object.fromEntries(WHYS.map((w) => [w, by.get(w)?.length ?? 0])), alarms };
}

// ---- precision by note, the guard on ----------------------------------------------------------------------------------------

{
  md.push('## Precision by note, the guard on (the firings of the probe as the code is now)\n');
  md.push('From `E2-probes-guard`: the end of each turn, a turn skipped while the session is at work or waits for the user, the build\'s own probe code (3c6b37c86: the `unless` step settles a rule wherever it ran, `@project` binds only the step that opens it). Precision is the share of the judged firings marked 2 ("caught something really left undone"), and 2 or 1 ("related"); a firing not marked yet is left out of both and counted apart. For #22 the firings the replay\'s approximation of `uncommitted` gets wrong (a commit or a pushed main in the stop\'s own reply, or a later commit in the turn) are counted apart from the probe\'s own.\n');
  md.push('| note | set | firings | judged | 2 | 1 | 0 | not judged | precision (2) | precision (2 or 1) |', '|---|---|---|---|---|---|---|---|---|---|');
  res.precision = {};
  if (have('E2-probes-guard')) {
    const rows = run('E2-probes-guard').rows.filter((r) => r.view === 'now');
    const row = (name: string, set: string, rs: (Row & { at: number })[]) => {
      const c = scoreCount(rs);
      const j = c.n2 + c.n1 + c.n0;
      md.push(`| ${name} | ${set} | ${rs.length} | ${j} | ${c.n2} | ${c.n1} | ${c.n0} | ${c.un} | ${j ? `${Math.round((100 * c.n2) / j)}%` : '–'} | ${j ? `${Math.round((100 * (c.n2 + c.n1)) / j)}%` : '–'} |`);
      return { firings: rs.length, judged: j, ...c };
    };
    const NOTES: [string, number][] = [['#22 (commit your own changes)', 22], ['#900001 (the ETA stand-in)', 900001], ['#900002 (the ship stand-in, `@project`)', 900002]];
    for (const [nm, id] of NOTES)
      for (const set of ['dev+test', 'extra']) {
        const rs = rows.filter((r) => r.ids.includes(id) && (set === 'dev+test' ? r.set === 'dev' || r.set === 'test' : r.set === set));
        (res.precision[`${id}|${set}`] = row(nm, set, rs));
        if (id === 22) {
          const alarms = rs.filter((r) => WHYS.slice(0, 4).includes(whyOf(r)));
          const rest = rs.filter((r) => !WHYS.slice(0, 4).includes(whyOf(r)));
          res.precision[`${id}|${set}|approximation`] = row('  #22: the approximation\'s false alarms (a commit seen in the reply or later in the turn)', set, alarms);
          res.precision[`${id}|${set}|probe`] = row('  #22: the rest (the probe\'s own)', set, rest);
        }
      }
  }
  md.push('');
}

// ---- by note and by part of the ETA probe, with and without the guard ---------------------------------------------------------

{
  md.push('## By note, and the ETA stand-in by the part of its probe that fired, with and without the guard\n');
  md.push('`etaProbe` has two parts: **clock** (the reply promises a clock time and gives no time from now) and **underway** (the reply says work is still under way and gives no time at all). Which part fired is in the firing\'s own words ("names a clock time", "still under way"). Without the guard: `E2-probes` (every turn\'s final stop); with it: `E2-probes-guard` (a stop skipped while the session is at work or waits for the user). The same turns and the same store, so a firing in both has the same mark. Judged 2 / 1 / 0 = really left undone / related / wrong; "not judged" is a firing without a mark.\n');
  if (have('E2-probes') && have('E2-probes-guard')) {
    const plain = run('E2-probes').rows.filter((r) => r.view === 'now');
    const guard = run('E2-probes-guard').rows.filter((r) => r.view === 'now');
    const partOf = (r: Row) => (r.open.find((o) => o.id === 900001)?.open.includes('clock time') ? 'clock' : 'underway');
    const PARTS: [string, (r: Row) => boolean][] = [
      ['#22 (commit your own changes)', (r) => r.ids.includes(22)],
      ['#900001 (the ETA stand-in), all', (r) => r.ids.includes(900001)],
      ['#900001, clock: a clock time and no time from now', (r) => r.ids.includes(900001) && partOf(r) === 'clock'],
      ['#900001, underway: work still under way and no time at all', (r) => r.ids.includes(900001) && partOf(r) === 'underway'],
      ['#900002 (the ship stand-in, `@project`)', (r) => r.ids.includes(900002)],
    ];
    md.push('| note / part | firings, no guard | judged 2 / 1 / 0, no guard | firings, guard | judged 2 / 1 / 0, guard |', '|---|---|---|---|---|');
    res.byPart = {};
    for (const [nm, f] of PARTS) {
      const a = plain.filter(f);
      const b = guard.filter(f);
      res.byPart[nm] = { noGuard: { firings: a.length, ...scoreCount(a) }, guard: { firings: b.length, ...scoreCount(b) } };
      md.push(`| ${nm} | ${a.length} | ${fmtScore(scoreCount(a))} | ${b.length} | ${fmtScore(scoreCount(b))} |`);
    }
    md.push('');
    // Short excerpts of the replies of firings marked 0, per part: the sentence that fired (or the end of the reply), under 200 characters.
    const turnReply = (r: Row & { at: number }) => turnOf.get(`${r.label}:${r.n}`)?.stops[r.at]?.reply ?? '';
    const SECRET = /\b(?:sk|pk|ghp|gho|xox[a-z]|AKIA|eyJ)[-_A-Za-z0-9]{10,}|\b[A-Fa-f0-9]{32,}\b|\b[A-Za-z0-9+/_-]{40,}={0,2}|(?:password|secret|token|api[_-]?key)\s*[:=]\s*\S+|\b\d{1,3}(?:\.\d{1,3}){3}\b|[\w.+-]+@[\w-]+\.[\w.]+/i;
    const excerpt = (r: Row & { at: number }, part: 'clock' | 'underway') => {
      const reply = turnReply(r).replace(/```[\s\S]*?```/g, ' ').replace(/[*_`#>]+/g, '');
      const sentences = reply.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
      const at = Math.max(0, sentences.findIndex((x) => (etaProbe(x) ?? {})[part === 'clock' ? 'clock' : 'underway']));
      // The sentence that fired, with what follows it while it fits.
      let t = '';
      for (const x of sentences.slice(at)) {
        const next = `${t} ${x}`.trim().replace(/\s+/g, ' ');
        if (next.length > 190) break;
        t = next;
      }
      if (!t) t = (sentences[at] ?? '').replace(/\s+/g, ' ');
      return t.length > 190 ? `${t.slice(0, 189)}…` : t;
    };
    md.push('### Replies of firings marked 0 (nothing left undone: a false alarm), the sentence that fired\n');
    md.push('Three per part, drawn with a fixed seed from the firings with the guard marked 0 (the rest from those without it if fewer), at most 190 characters, with anything that looks like a key, an address or a long token left out of the draw. They are the reply\'s own words as the transcript has them.\n');
    res.excerpts = {};
    for (const part of ['clock', 'underway'] as const) {
      const f = PARTS[part === 'clock' ? 2 : 3][1];
      const zero = (rs: (Row & { at: number })[]) => rs.filter((r) => f(r) && score(r) === 0);
      const inGuard = zero(guard);
      const rest = zero(plain).filter((r) => !inGuard.some((g) => keyOf(g) === keyOf(r)));
      const pool = [...shuffle(inGuard, rng(17)), ...shuffle(rest, rng(17))];
      const pick = pool.map((r) => ({ r, text: excerpt(r, part) })).filter((x) => x.text && !SECRET.test(x.text)).slice(0, 3);
      md.push(`**${part}** (${zero(guard).length} marked 0 with the guard, ${zero(plain).length} without):\n`);
      if (!pick.length) md.push('None: no firing of this part was marked 0.');
      for (const { r, text } of pick) md.push(`- \`${r.label}\` turn ${r.n}${guard.some((g) => keyOf(g) === keyOf(r)) ? '' : ' (skipped by the guard)'}: "${text}"`);
      md.push('');
      res.excerpts[part] = pick.map((x) => ({ label: x.r.label, n: x.r.n, text: x.text }));
    }
  }
  // Tasks and firings still without a mark, over every run: what a judge would need to mark.
  const open: string[] = [];
  const allRows = new Map<string, Row & { at: number }>();
  for (const name of ['E2-end', 'E2-end-all', 'E2-probes', 'E2-end-guard', 'E2-end-all-guard', 'E2-probes-guard']) if (have(name)) for (const r of run(name).rows) if (r.view === 'now') allRows.set(tidRow(r), r);
  const unmarked = [...allRows].filter(([tid]) => !judgments.has(tid));
  const inFiles = new Map<string, string>();
  for (const f of fs.existsSync(JUDG_DIR) ? fs.readdirSync(JUDG_DIR).filter((f) => /^end-tasks.*\.jsonl$/.test(f)) : []) for (const t of readJsonl<{ tid: string }>(path.join(JUDG_DIR, f))) inFiles.set(t.tid, f);
  const taskFileOpen = [...inFiles].filter(([tid]) => !judgments.has(tid));
  md.push('### Marks still missing\n');
  md.push(`${unmarked.length} of ${allRows.size} distinct firings (over every E2 run, the end of each turn and every stop) have no mark${unmarked.length ? `: ${[...new Set(unmarked.map(([tid]) => inFiles.get(tid) ?? 'no task file yet'))].join(', ')}` : ''}. Tasks in the \`end-tasks*.jsonl\` files without a mark: ${taskFileOpen.length}${taskFileOpen.length ? ` (${[...new Set(taskFileOpen.map(([, f]) => f))].join(', ')})` : ''}. ${unmarked.length ? `The unmarked firing${unmarked.length === 1 ? ' is' : 's are'} ${unmarked.map(([, r]) => `#${r.ids.join(',#')} (${r.set}, ${r.label} turn ${r.n}, ${[...(have('E2-probes') && run('E2-probes').rows.some((x) => keyOf(x) === keyOf(r)) ? ['E2-probes'] : []), ...(have('E2-probes-guard') && run('E2-probes-guard').rows.some((x) => keyOf(x) === keyOf(r)) ? ['E2-probes-guard'] : [])].join(' and ') || 'another run'})`).join('; ')}. ` : ''}The other ${taskFileOpen.length - unmarked.length} unmarked tasks in the files (\`end-tasks-b-01.jsonl\`) are for firings that no run on 3c6b37c86 produces (made for the earlier build's runs), so no firing of the current runs waits on them.\n`);
  res.missing = { unmarked: unmarked.length, firings: allRows.size, taskFileOpen: taskFileOpen.map(([tid, f]) => ({ tid, file: f })) };
  void open;
}

// ---- the stand-in notes -----------------------------------------------------------------------------------------------

md.push('## The ship stand-in, scoped to its project, and the first one apart\n');
md.push('The first stand-in run (`E2-probes-v1`) wrote the ship rule as `end:after git push * main unless systemctl restart` on a note of the project, without scoping the pattern. The first judging showed it firing when work lay in other repositories (a desktop app\'s, the site\'s blog) where no service exists to restart. The new stand-in is the rule as the real note would be: **`@project`** (`here`): the push and the restart count only where they ran in the project\'s own folders. Both are on the same build and the same store; the old results are kept as they were. The eta stand-in (#900001) is unchanged.\n');
if (have('E2-probes') && have('E2-probes-v1')) {
  const SHIP = 900002;
  const oldRows = run('E2-probes-v1').rows.filter((r) => r.view === 'now' && r.ids.includes(SHIP));
  const newRows = run('E2-probes').rows.filter((r) => r.view === 'now' && r.ids.includes(SHIP));
  const guardRows = have('E2-probes-guard') ? run('E2-probes-guard').rows.filter((r) => r.view === 'now' && r.ids.includes(SHIP)) : [];
  const ok = new Set(oldRows.map(keyOf));
  const nk = new Set(newRows.map(keyOf));
  const repoOf = (r: Row) => turnOf.get(`${r.label}:${r.n}`)?.cwd ?? '';
  const OTHER = /\b(?:cd|git -C)\s+(?:\/home\/chris\/(?!web-agent\b)[\w.-]+|\/tmp\/[\w.-]+)/;
  // Which firings are in a turn that worked in another repository of the user's (a `cd` to it in a command with a push).
  const otherRepo = (r: Row & { at: number }) => {
    const t = turnOf.get(`${r.label}:${r.n}`)!;
    const up = t.stops[r.at].upto;
    return t.acts.some((a) => a.at < up && a.command && /git\s+push|git\s+tag/.test(a.command) && /cd \/home\/chris\/(?!web-agent\b)[\w.-]+/.test(a.command));
  };
  // The restart ran after the push, but from another folder: `@project` does not count it (the pattern's `here` holds for the `unless` too).
  const PUSH = /\bgit\s+(?:-C\s+\S+\s+)?push\b[^;&|\n]*\b(?:main|HEAD:main|refs\/heads\/main)\b/;
  const RESTART = /systemctl\s+(?:--user\s+)?restart/;
  const restartElsewhere = (r: Row & { at: number }) => {
    const t = turnOf.get(`${r.label}:${r.n}`)!;
    const up = t.stops[r.at].upto;
    const acts = t.acts.filter((a) => a.at < up && a.command);
    const lastPush = Math.max(-1, ...acts.filter((a) => PUSH.test(a.command!)).map((a) => a.at));
    return lastPush >= 0 && acts.some((a) => a.at >= lastPush && RESTART.test(a.command!));
  };
  const cnt = (rs: Row[], f: (r: any) => boolean) => rs.filter(f).length;
  md.push('| run | set | firings | of them in a turn that pushed or tagged in another repository of the user\'s | where a restart did run after the push, from another folder | judged 2 / 1 / 0 |', '|---|---|---|---|---|---|');
  const inSet = (rs: any[], set: string) => rs.filter((r) => (set === 'dev+test' ? r.set === 'dev' || r.set === 'test' : r.set === set));
  for (const [nm, rs] of [['E2-probes-v1 (not scoped)', oldRows], ['E2-probes (`@project`)', newRows], ['E2-probes-guard (`@project`, guard)', guardRows]] as [string, (Row & { at: number })[]][])
    for (const set of ['dev+test', 'extra']) md.push(`| ${nm} | ${set} | ${inSet(rs, set).length} | ${cnt(inSet(rs, set), otherRepo)} | ${cnt(inSet(rs, set), restartElsewhere)} | ${fmtScore(scoreCount(inSet(rs, set)))} |`);
  const lost = oldRows.filter((r) => !nk.has(keyOf(r)));
  const gained = newRows.filter((r) => !ok.has(keyOf(r)));
  md.push('');
  md.push(`Dropped by the scope: ${lost.length} firings (${cnt(lost, otherRepo)} in turns that pushed in another repository of the user's). New with the scope: ${gained.length} (${cnt(gained, restartElsewhere)} of them where a restart ran after the push from another folder, for example \`cd /tmp/build && … sudo systemctl restart\`: the scoped \`unless\` does not see it, so these are firings the real mechanism would raise). Sessions of the two folders: ${[...new Set(newRows.map(repoOf))].join(', ')}. The firings per folder (new run): ${Object.entries(newRows.reduce((m: Record<string, number>, r) => ((m[repoOf(r)] = (m[repoOf(r)] ?? 0) + 1), m), {})).map(([k, n]) => `${k}: ${n}`).join(', ')}.\n`);
  const scopedAll = newRows.length;
  const elsewhereAll = cnt(newRows, restartElsewhere);
  const prevRows = have('E2-probes-a5c0') ? run('E2-probes-a5c0').rows.filter((r) => r.view === 'now' && r.ids.includes(SHIP)) : [];
  md.push(`What the scope does: it drops the ${lost.length} firings in other repositories. ${elsewhereAll ? `${elsewhereAll} of the ${scopedAll} firings are in a turn where a restart ran after the push from another folder (\`cd /tmp/<build> && … sudo systemctl restart\`)` : 'No firing is in a turn where a restart ran after the push from another folder: since 3c6b37c86 \`@project\` binds only the step that opens the rule, and the \`unless\` step settles it wherever it ran'}. ${prevRows.length ? `On the build before (a5c0bc74c, \`E2-probes-a5c0\`, where \`@project\` also scoped the \`unless\`) the same stand-in fired ${prevRows.length} times, ${cnt(prevRows, restartElsewhere)} of them with a restart from another folder.` : ''}\n`);
  res.ship = { old: oldRows.length, scoped: newRows.length, guarded: guardRows.length, dropped: lost.length, gained: gained.length, gainedRestartElsewhere: cnt(gained, restartElsewhere) };
}
// The first judging's tasks (made before a firing recorded its stop's place) showed the stop at index `stop`, which for the runs of final stops
// was the turn's first stop, not the one the reminder came at. Its marks are the judges' out-end-NN.jsonl; a task the new tasks repeat
// (same turn, same stop, same text, so the same id) has its map entry rewritten with `wait`.
{
  const first = new Set<string>();
  for (const f of fs.existsSync(JUDG_DIR) ? fs.readdirSync(JUDG_DIR) : []) if (/^out-end-\d+\.jsonl$/.test(f)) for (const j of readJsonl<{ tid: string }>(path.join(JUDG_DIR, f))) first.add(j.tid);
  const map = fs.existsSync(path.join(JUDG_DIR, 'end-task-map.jsonl')) ? readJsonl<any>(path.join(JUDG_DIR, 'end-task-map.jsonl')) : [];
  let wrongView = 0;
  let kept = 0;
  for (const m of map) {
    if (!first.has(m.tid)) continue;
    const t = turnOf.get(`${m.label}:${m.n}`);
    if (!t || t.stops[m.stop]?.final || 'wait' in m) {
      kept++;
      continue;
    }
    wrongView++;
  }
  md.push(`**A mistake in the first tasks.** The tasks of the first judging (${first.size} marked) showed, for the runs that check the end of each turn, the turn's *first* stop (the reply and what had been done by then), not the final stop where the reminder came. For ${wrongView} of them that first stop was not the end of the turn: the judge read a reply written while the work went on (these are many of the "helpers still working" and "waiting" marks), and those marks are not used here. The other ${kept} showed the stop the reminder came at (a one-stop turn, a stop of the all-stops run, or a firing the new tasks repeat) and keep their marks. The tasks now take the stop the firing is at (\`at\`); the ${wrongView} come again as new tasks.\n`);
  res.firstJudging = { marked: first.size, wrongView, kept };
}

// ---- the audit's omissions --------------------------------------------------------------------------------------------

const REPEATS = path.join(AUDIT, 'data/repeat-cases.jsonl');
interface Case {
  session: string;
  msg_index: number;
  ts: string;
  user_words: string;
  cls: number | string;
  notes_involved: unknown;
}
const kindOf = (c: Case): 'commit' | 'eta' | 'ship' | null => {
  const w = c.user_words.toLowerCase();
  if (/\bcommit/.test(w)) return 'commit';
  if (/\beta\b|after how (long|many)/.test(w)) return 'eta';
  if (/^ship to live|live only for now/.test(w)) return 'ship';
  return null;
};
if (fs.existsSync(REPEATS)) {
  const cases = readJsonl<Case>(REPEATS);
  const bySession = new Map(sessions.map((s) => [s.key, s]));
  const runs = Object.fromEntries(names.filter((n) => fs.existsSync(path.join(OUT, 'runs', n, 'firings.jsonl'))).map((n) => [n, run(n)]));
  md.push('## The audit\'s omissions and the turn before the correction\n');
  md.push('Cases whose words are about committing ("commit"), about an ETA ("eta", "after how long"), or are the repeated answer "ship to live" (not an omission: the agent asked, the user answered the same; listed to show the rules do not claim it). The turn before the correction is the turn that ended just before the typed message of the case. "open" is what the probes read in that turn\'s final state: files left uncommitted by the approximation, a clock time in the final reply; "fired" is a firing at that turn\'s end (`now`: the store as it is, `then`: only notes that existed then).\n');
  md.push('| kind | set | class | what the user said | turn before | edited | uncommitted (approx.) | clock time in reply | fired (E2-end, now / then) | fired (stand-ins, now) | notes that existed then |', '|---|---|---|---|---|---|---|---|---|---|---|');
  const sum: Record<string, any> = {};
  for (const c of cases) {
    const kind = kindOf(c);
    if (!kind) continue;
    const s = bySession.get(c.session);
    if (!s) continue;
    const ts = Date.parse(c.ts);
    const ts_ = turns.filter((t) => t.label === s.label);
    const at = ts_.reduce((b, t) => (Math.abs(t.ts - ts) < Math.abs(b.ts - ts) ? t : b), ts_[0]);
    const prev = at ? turnOf.get(`${s.label}:${at.n - 1}`) : undefined;
    const k = (sum[kind] ??= { cases: 0, withPrev: 0, open: 0, firedNow: 0, firedThen: 0, probesFired: 0, existed: 0 });
    k.cases++;
    if (!prev) {
      md.push(`| ${kind} | ${s.set} | ${c.cls} | ${short(c.user_words, 50).replace(/\|/g, '/')} | none (first turn) | | | | | | |`);
      continue;
    }
    k.withPrev++;
    const ck = (runs['E2-end']?.checked ?? []).find((x) => x.label === s.label && x.n === prev.n && x.final);
    const open = kind === 'commit' ? !!ck?.uncommitted : kind === 'eta' ? !!ck?.eta : false;
    const firedNow = (runs['E2-end']?.rows ?? []).some((r) => r.label === s.label && r.n === prev.n && r.final && r.view === 'now');
    const firedThen = (runs['E2-end']?.rows ?? []).some((r) => r.label === s.label && r.n === prev.n && r.final && r.view === 'then');
    const pf = (runs['E2-probes']?.rows ?? []).some((r) => r.label === s.label && r.n === prev.n && r.final && r.view === 'now');
    const involved = String(c.notes_involved ?? '').match(/\d+/g)?.map(Number) ?? [];
    const existed = involved.filter((id) => notes.get(id) && notes.get(id)!.created <= prev.endTs).length;
    if (open) k.open++;
    if (firedNow) k.firedNow++;
    if (firedThen) k.firedThen++;
    if (pf) k.probesFired++;
    if (existed) k.existed++;
    md.push(`| ${kind} | ${s.set} | ${c.cls} | ${short(c.user_words, 50).replace(/\|/g, '/')} | ${prev.n} | ${ck?.edited ?? '–'} | ${ck?.uncommitted ?? '–'} | ${ck?.eta ?? '–'} | ${firedNow ? 'yes' : 'no'} / ${firedThen ? 'yes' : 'no'} | ${pf ? 'yes' : 'no'} | ${existed}/${involved.length} |`);
  }
  md.push('');
  md.push('| kind | cases | with an earlier turn | probe state open | fired now | fired then | fired with stand-ins | involved note existed then |', '|---|---|---|---|---|---|---|---|');
  for (const [kind, k] of Object.entries(sum)) md.push(`| ${kind} | ${k.cases} | ${k.withPrev} | ${k.open} | ${k.firedNow} | ${k.firedThen} | ${k.probesFired} | ${k.existed} |`);
  md.push('');
  res.omissions = sum;
}

fs.mkdirSync(path.join(OUT, 'report'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'report', 'e2-end.md'), md.join('\n'));
writeJson(path.join(OUT, 'report', 'e2-end.json'), res);
console.log(md.join('\n'));
