// E1 report and judge tasks, from the capture replay (capture-replay.ts: OUT/runs/<label>/{tables.json, capture.jsonl, meta.json}).
//   OUT/judgments/e1-tasks-NN.jsonl   one task per rule the capture proposed (blind: the rule, the quotes with their dates, where it would go)
//   OUT/judgments/e1-task-map.jsonl   task id to the suggestion: path, profile sentence, cluster, when (never shown to a judge)
//   OUT/e1-capture.md                 proposals per path and per week, what became of the typed sentences, the audit's repeat cases by class
//   node e1-report.js [--label E1] [--first E1-966e7968a=E1] [--extra E1-nolimit] [--out e1-tasks] [--skip e1-tasks-01,e1-tasks-02] [--md e1-capture] [--shards 2] [--audit <folder with data/repeat-cases.jsonl>]   (the audit folder: MEMORY_EVAL2_AUDIT, else ./research/memory-audit)
// "Captured before the repeat": the audit's repeat case is a message the user typed; its sentence is a row of memory_directives
// (same session, within two minutes of the case's time, the words of the case). The rule the capture would have proposed for it is a
// memory_rule_suggestions row of that row's cluster: made before the message (captured before), by the message itself (the card
// would have come with this repeat), or after it (later); a kept note it repeated counts as "a note existed" (a class 2 or 3 case: the
// capture is not what is missing); no row at all means the capture did not read the sentence as one that tells agents how to work.
import fs from 'node:fs';
import path from 'node:path';
import { AUDIT, OUT, readJson, readJsonl, rng, sha, shuffle, writeJsonl } from './common.ts';
import { JUDG_DIR, loadJudgments } from './judgments.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const label = arg('label', 'E1') as string;
const shards = Number(arg('shards', '2'));
const audit = arg('audit', AUDIT) as string;
const dir = path.join(OUT, 'runs', label);
const tables = readJson<Record<string, any[]>>(path.join(dir, 'tables.json'));
const meta = readJson<any>(path.join(dir, 'meta.json'));
const rows = readJsonl<any>(path.join(dir, 'capture.jsonl'));
const directives: any[] = tables.memory_directives ?? [];
const suggestions: any[] = tables.memory_rule_suggestions ?? [];
const DAY = 86_400_000;
const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const rules = suggestions.filter((s) => s.kind === 'rule');
const hard = suggestions.filter((s) => s.kind === 'hard');
const byCluster = new Map<number, any[]>();
for (const d of directives) (byCluster.get(d.cluster) ?? byCluster.set(d.cluster, []).get(d.cluster)!).push(d);

// ---- the span, the paths ----------------------------------------------------------------------------------------------
const first = Math.min(...rows.map((r) => r.ts));
const last = Math.max(...rows.map((r) => r.ts));
const weeks = (last - first) / (7 * DAY);
const observed = rows.flatMap((r) => (r.observed ?? []).map((o: any) => ({ ...o, ts: r.ts })));
const pathOf = (s: any) => s.path ?? 'standing';
const PATHS = ['standing', 'recurrent', 'profile'];
const outcomes = new Map<string, number>();
for (const o of observed) outcomes.set(o.outcome, (outcomes.get(o.outcome) ?? 0) + 1);

// ---- the judge tasks --------------------------------------------------------------------------------------------------
const placeOf = (s: any) => (s.scope === 'global' ? 'the user’s own memory (every project)' : `the memory of the project in ${path.basename(String(s.scope_key))}`);
const labelTasks: any[] = [];
const map: any[] = [];
// The main run's rules, then those of the runs named by --extra (the same replay without the day limits: more rules to judge) whose text
// (and place) the main run did not propose: a rule is judged once.
const seenRule = new Set<string>();
const sources: { run: string; rules: any[]; byCluster: Map<number, any[]>; observed: any[]; directives: any[] }[] = [{ run: label, rules, byCluster, observed, directives }];
// --first NAME=TIDLABEL: an earlier run (of another build), put first so its rules keep the ids they had (a task id hashes the label the run had then: TIDLABEL).
const firsts = (arg('first', '') as string).split(',').filter(Boolean);
const extras = [...firsts.map((f) => `!${f}`), ...(arg('extra', '') as string).split(',').filter(Boolean)];
for (const extraSpec of extras) {
  const isFirst = extraSpec.startsWith('!');
  const [extra, tidLabel] = (isFirst ? extraSpec.slice(1) : extraSpec).split('=');
  const t = readJson<Record<string, any[]>>(path.join(OUT, 'runs', extra, 'tables.json'));
  const bc = new Map<number, any[]>();
  for (const d of t.memory_directives ?? []) (bc.get(d.cluster) ?? bc.set(d.cluster, []).get(d.cluster)!).push(d);
  const obs = readJsonl<any>(path.join(OUT, 'runs', extra, 'capture.jsonl')).flatMap((r) => (r.observed ?? []).map((o: any) => ({ ...o, ts: r.ts })));
  const src = { run: extra, tidLabel: tidLabel ?? extra, rules: (t.memory_rule_suggestions ?? []).filter((s: any) => s.kind === 'rule'), byCluster: bc, observed: obs, directives: t.memory_directives ?? [] };
  if (isFirst) sources.unshift(src as any);
  else sources.push(src as any);
}
for (const src of sources) {
  for (const s of src.rules) {
    const key = `${s.scope}|${s.scope_key}|${s.text}`;
    if (seenRule.has(key)) continue;
    seenRule.add(key);
    const quotes = (src.byCluster.get(s.cluster) ?? []).filter((d) => d.at <= s.at).sort((a, b) => a.at - b.at || a.id - b.id).slice(-6);
    const tid = `e1_${sha(`${(src as any).tidLabel ?? src.run}|${s.id}|${s.text}`)}`;
    let moments: string[] = [];
    try {
      moments = JSON.parse(s.moments ?? '[]');
    } catch {}
    labelTasks.push({
      tid,
      kind: 'proposed-rule',
      rule: s.text,
      type: s.type ?? 'rule',
      goesTo: placeOf(s),
      ...(moments.length ? { checkedAt: moments } : {}),
      quotes: quotes.map((d) => ({ date: date(d.at), said: d.sentence, ...(d.context && d.context.replace(/\s+/g, ' ') !== d.sentence.replace(/\s+/g, ' ') ? { inTheMessage: d.context.replace(/\s+/g, ' ').slice(0, 300) } : {}) })),
    });
    const profileSentence = src.observed.find((o) => o.suggestion === s.id && o.profile)?.profile;
    map.push({ tid, kind: 'proposed-rule', run: src.run, suggestion: s.id, path: pathOf(s), cluster: s.cluster, at: s.at, quotes: quotes.length, ...(profileSentence ? { profile: profileSentence } : {}) });
  }
}
const NO_TASKS = process.argv.includes('--no-tasks');
fs.mkdirSync(JUDG_DIR, { recursive: true });
const done = loadJudgments();
const taskFiles = fs.readdirSync(JUDG_DIR).filter((f) => /^e1-tasks.*\.jsonl$/.test(f)).sort().map((name) => ({ name, n: readJsonl<any>(path.join(JUDG_DIR, name)).length }));
// --skip NAME,NAME: task files already written (without .jsonl: e1-tasks-01): their tasks are not written again.
const skipped = (arg('skip', '') as string).split(',').filter(Boolean).flatMap((n) => (fs.existsSync(path.join(JUDG_DIR, `${n}.jsonl`)) ? readJsonl<any>(path.join(JUDG_DIR, `${n}.jsonl`)) : []));
// (the same rule and place of an earlier file's task, from another run, is the same task: it is not written again either)
const skip = new Set(skipped.flatMap((t) => [t.tid, `${t.goesTo}|${t.rule}`]));
const open = shuffle(labelTasks.filter((t) => !done.has(t.tid) && !skip.has(t.tid) && !skip.has(`${t.goesTo}|${t.rule}`)), rng(31));
const per = Math.ceil(open.length / shards) || 1;
const files: string[] = [];
for (let k = 0; !NO_TASKS && k < shards && k * per < open.length; k++) {
  const f = path.join(JUDG_DIR, `${arg('out', 'e1-tasks')}-${String(k + 1).padStart(2, '0')}.jsonl`);
  writeJsonl(f, open.slice(k * per, (k + 1) * per));
  files.push(f);
}
{
  // The map keeps what earlier runs of this script wrote (never shown to a judge).
  const mf = path.join(JUDG_DIR, 'e1-task-map.jsonl');
  const old = new Map<string, any>();
  if (fs.existsSync(mf)) for (const m of readJsonl<any>(mf)) old.set(m.tid, m);
  for (const m of map) old.set(m.tid, { ...old.get(m.tid), ...m });
  if (!NO_TASKS) writeJsonl(mf, [...old.values()]);
}

// ---- the audit's repeat cases -----------------------------------------------------------------------------------------
interface Case {
  session: string;
  date: string;
  ts: string;
  project: string;
  user_words: string;
  cls: number;
  confidence: string;
}
const casesFile = path.join(audit, 'data/repeat-cases.jsonl');
const cases = fs.existsSync(casesFile) ? readJsonl<Case>(casesFile) : [];
const words = (t: string) => new Set(t.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').split(/\s+/).filter((w) => w.length > 2));
const overlap = (a: string, b: string) => {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let n = 0;
  for (const w of x) if (y.has(w)) n++;
  return n / Math.min(x.size, y.size);
};
const STATES = ['proposed before', 'proposed by this message', 'proposed later', 'a note existed', 'sentence read, nothing proposed', 'sentence not read as a rule'] as const;
type State = (typeof STATES)[number];
type CaseRow = { cls: number; state: State; project: string; date: string };
/** What each of the audit's cases came to in one run: the run's own directives (sentences), rule suggestions and what it observed. */
function casesOf(directives: any[], rules: any[], observed: any[]): CaseRow[] {
  const out: CaseRow[] = [];
  for (const c of cases) {
    const ts = Date.parse(c.ts);
    const near = directives.filter((d) => d.session === c.session && Math.abs(d.at - ts) <= 120_000);
    const best = near.map((d) => ({ d, o: Math.max(overlap(c.user_words, d.sentence), overlap(c.user_words, d.context ?? '') * 0.9) })).sort((a, b) => b.o - a.o)[0];
    let state: State = 'sentence not read as a rule';
    if (best && best.o >= 0.5) {
      const d = best.d;
      const ones = rules.filter((s) => s.cluster === d.cluster && s.cluster > 0);
      const seen = observed.some((o) => o.id === d.id && (o.outcome === 'repeat' || o.outcome === 'known'));
      if (ones.some((s) => s.at < d.at)) state = 'proposed before';
      else if (ones.some((s) => s.at === d.at)) state = 'proposed by this message';
      else if (ones.length) state = 'proposed later';
      else if (seen || d.status === 'repeat' || d.status === 'known') state = 'a note existed';
      else state = 'sentence read, nothing proposed';
    }
    out.push({ cls: c.cls, state, project: c.project, date: c.date });
  }
  return out;
}
const caseRows = casesOf(directives, rules, observed);
const CLS = { 1: 'Not stored', 2: 'Stored, not delivered', 3: 'Delivered, not followed', 4: 'Note wrong or stale', 5: 'Not a memory matter' } as Record<number, string>;
const tableOf = (rows: CaseRow[]) =>
  [1, 2, 3, 4, 5].map((k) => {
    const rs = rows.filter((r) => r.cls === k);
    const n = (s: State) => rs.filter((r) => r.state === s).length;
    const cover = rs.length ? (n('proposed before') + n('a note existed')) / rs.length : NaN;
    return `| ${k} ${CLS[k]} | ${rs.length} | ${STATES.map(n).join(' | ')} | ${Number.isFinite(cover) ? `${Math.round(cover * 100)}%` : '–'} |`;
  });
const lineOf = (rows: CaseRow[]) => {
  const a = rows.filter((r) => r.cls <= 4);
  const n = (s: State) => a.filter((r) => r.state === s).length;
  return `classes 1 to 4 (${a.length}): proposed before ${n('proposed before')}, by this message ${n('proposed by this message')}, later ${n('proposed later')}, a note existed ${n('a note existed')}, read but nothing proposed ${n('sentence read, nothing proposed')}, not read as a rule ${n('sentence not read as a rule')}`;
};
const caseTable = tableOf(caseRows);
const all14 = caseRows.filter((r) => r.cls <= 4);
const c = (s: State) => all14.filter((r) => r.state === s).length;
// Every run named on the command line (the main one, --first, --extra), each against the same cases.
const perRun = sources.map((src) => ({ run: src.run, rows: casesOf(src.directives, src.rules, src.observed) }));
const perRunMd = [
  `### Each run against the ${cases.length} cases`,
  ``,
  ...perRun.flatMap((p) => [`- \`${p.run}\`: ${lineOf(p.rows)}.`]),
  ``,
  ...(perRun.length > 1
    ? [`| run | ${STATES.join(' | ')} | covered before, classes 1 to 4 |`, `|---|${STATES.map(() => '---').join('|')}|---|`, ...perRun.map((p) => { const a = p.rows.filter((r) => r.cls <= 4); const n = (s: State) => a.filter((r) => r.state === s).length; return `| ${p.run} | ${STATES.map(n).join(' | ')} | ${a.length ? Math.round((100 * (n('proposed before') + n('a note existed'))) / a.length) : 0}% |`; }), ``]
    : []),
];

// ---- the report -------------------------------------------------------------------------------------------------------
const h = meta.helper ?? {};
const tokens = Math.round(((h.promptChars ?? 0) + (h.answerChars ?? 0)) / 3.5);
const perPath = PATHS.map((p) => {
  const n = rules.filter((s) => pathOf(s) === p).length;
  const q = rules.filter((s) => pathOf(s) === p);
  const clusters = new Set(q.map((s) => s.cluster)).size;
  return `| ${p} | ${n} | ${(n / weeks).toFixed(1)} | ${clusters} | ${q.filter((s) => s.scope === 'global').length} | ${q.filter((s) => s.scope !== 'global').length} |`;
});
const md = [
  `# ${arg('title', `E1: capture (typed rules), replayed on the build of commit ${meta.commit ?? '966e7968a'}`)}`,
  ``,
  ...(arg('note') ? [`> ${arg('note')}`, ``] : []),
  `Every message a person typed in a top-level session, in time order (${rows.length} messages, ${date(first)} to ${date(last)}, ${weeks.toFixed(1)} weeks), through the build's own \`observeTyped\` with the store as it stood just before each message (notes and the profiles' texts of that moment, vectors of the app's own embedding), the clock at the message's time, the helper live, and \`autoSave\` false on every path, so each rule is only proposed. The day's limits (perDay ${meta.tuning?.perDay ?? 5} rules, asksPerDay ${meta.tuning?.asksPerDay ?? 20} questions to the helper) are the build's own and count by the replayed clock.`,
  ``,
  `## Proposals`,
  ``,
  `| path | rules proposed | per week | distinct clusters | to the user's memory | to a project's |`,
  `|---|---|---|---|---|---|`,
  ...perPath,
  `| all | ${rules.length} | ${(rules.length / weeks).toFixed(1)} | ${new Set(rules.map((s) => s.cluster)).size} | ${rules.filter((s) => s.scope === 'global').length} | ${rules.filter((s) => s.scope !== 'global').length} |`,
  ``,
  `Offers to make a kept rule hard (a rule with triggers said again in ${2} conversations): ${hard.length}. Sentences kept as candidates: ${directives.length}. What became of the sentences looked at: ${[...outcomes].sort().map(([k, v]) => `${k} ${v}`).join(', ')}.`,
  `Profile path: ${observed.filter((o) => o.profile).length} typed sentences were like a sentence of a profile (${new Set(observed.filter((o) => o.profile).map((o) => o.profile)).size} distinct profile sentences); the helper was asked about each and answered: ${[...new Set(observed.filter((o) => o.profile).map((o) => o.outcome))].join(', ') || 'none'}. With autoSave off every rule a path writes waits on a card ("Rules you repeated"); with it on, the same rule would be saved at once, so the tasks below measure both: the precision of a path's cards is the precision of its saves.`,
  ``,
  ``,
  `## The audit's repeat cases`,
  ``,
  `${cases.length} cases (the audit's \`repeat-cases.jsonl\`: classes 1 to 4 are true repeats, class 5 not memory matters). For each, whether the capture had a rule proposed for the sentence before the user typed it, using the sentence's cluster (see the header of \`e1-report.ts\`).`,
  ``,
  `| class | cases | ${STATES.join(' | ')} | covered before (proposed before or a note existed) |`,
  `|---|---|${STATES.map(() => '---').join('|')}|---|`,
  ...caseTable,
  ``,
  `Classes 1 to 4 together (${all14.length}): proposed before ${c('proposed before')}, by this message ${c('proposed by this message')}, later ${c('proposed later')}, a note existed ${c('a note existed')}, read but nothing proposed ${c('sentence read, nothing proposed')}, not read as a rule ${c('sentence not read as a rule')}. The cases are a sample, and some are one pattern said in many sessions (the "ship to live" cluster is 14 sessions), so the shares are of cases, not of patterns.`,
  ``,
  ...perRunMd,
  `## Helper cost`,
  ``,
  `${h.calls ?? '?'} calls (${h.failed ?? '?'} failed), ${(h.promptChars ?? 0).toLocaleString('en')} characters sent, ${(h.answerChars ?? 0).toLocaleString('en')} answered, about ${tokens.toLocaleString('en')} tokens, ${h.seconds ?? '?'} s of helper time, over the whole replay (${(meta.seconds / 60).toFixed(0)} min). ${((h.calls ?? 0) / Math.max(1, (last - first) / DAY)).toFixed(1)} calls a day of replayed time. The helper is the app's signed-in one-shot; it reports no price.`,
  ``,
  `## Judge tasks`,
  ``,
  NO_TASKS ? `Tasks written earlier and kept as they were (this report run wrote none): ${taskFiles.map((f) => `\`${f.name}\` (${f.n})`).join(', ')}; ${labelTasks.length} proposed rules over the runs of this report. ${arg('note') ? 'They were written and not judged: the feature was taken out before any judge marked them. ' : ''}JUDGE.md, "Rules proposed from what the user typed". The map (\`e1-task-map.jsonl\`: path, cluster, the profile sentence) is never shown to a judge.` : `${labelTasks.length} proposed rules (every one), ${open.length} not marked yet, in ${files.length} file(s): ${files.map((f) => `\`${f}\``).join(', ')}. JUDGE.md, "Rules proposed from what the user typed". The map (\`e1-task-map.jsonl\`: path, cluster, the profile sentence) is never shown to a judge. After the marks: precision of each path (the share of 2 and of 2+1), and by the audit cases' classes.`,
  ``,
].join('\n');
// ---- precision per path, once the rules are marked --------------------------------------------------------------------
const wilson = (k: number, n: number) => {
  if (!n) return NaN;
  const z = 1.96;
  const p = k / n;
  return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
};
const pc = (x: number) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : '–');
const marksNow = loadJudgments();
const mark = (tid: string): number | undefined => marksNow.get(tid)?.score;
const precRows = PATHS.map((p) => {
  const ms = map.filter((m) => m.path === p);
  const sc = ms.map((m) => mark(m.tid)).filter((x) => typeof x === "number") as number[];
  const n2 = sc.filter((x) => x === 2).length;
  const n1 = sc.filter((x) => x === 1).length;
  const n0 = sc.filter((x) => x === 0).length;
  return `| ${p} | ${ms.length} | ${sc.length} | ${n2} | ${n1} | ${n0} | ${pc(sc.length ? n2 / sc.length : NaN)} (lower bound ${pc(wilson(n2, sc.length))}) | ${pc(sc.length ? (n2 + n1) / sc.length : NaN)} | ${sc.length && n2 / sc.length >= 0.8 ? 'at least 0.8' : sc.length ? 'below 0.8' : 'nothing to judge'} |`;
});
const precision = [
  `## Precision of each path (from the marks)`,
  ``,
  `A rule marked 2 is a standing rule worth keeping as written (what a save or a card should be); 1 real but badly worded, too narrow or obvious; 0 a one-off or wrong. Precision is the share marked 2 (what a path that saves by itself must get right), with the lower end of a 95% Wilson interval, and the share marked 2 or 1. A path's default can be turned on when its precision is at least 0.8.`,
  ``,
  `| path | rules proposed (all runs of this report) | judged | 2 | 1 | 0 | precision (marked 2) | marked 2 or 1 | against 0.8 |`,
  `|---|---|---|---|---|---|---|---|---|`,
  ...precRows,
  ``,
  ...(arg('note') ? ['No marks exist: the rules were written as judge tasks and not judged, because the feature was taken out before judging, so there is no precision per path and the 0.8 test was not made.', ''] : []),
].join('\n');
fs.writeFileSync(path.join(OUT, `${arg('md', 'e1-capture')}.md`), md + '\n' + precision);
console.log(md + '\n' + precision);
