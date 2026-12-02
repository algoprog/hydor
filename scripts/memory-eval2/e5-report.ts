// E5 report and judge tasks, from what e5-supersede.ts recorded (OUT/runs/<label>/).
//   OUT/judgments/e5-label-tasks-NN.jsonl   pairs with the helper's label: is the label right? (JUDGE.md "Supersede labels")
//   OUT/judgments/e5-loss-tasks-r3-NN.jsonl rewrites (ids r3_…; the earlier r_ and r2_ files showed the older note only, or no context; their marks are not used): did the rewrite lose a fact its sources hold? (JUDGE.md "Rewrites")
//   OUT/judgments/e5-task-map.jsonl         task id to what it is (label, step, whether the preservation check kept it back);
//                                           never shown to a judge
//   OUT/e5-supersede.md                     the counts, the helper's cost and the task files (copied to the audit folder by hand)
//   node e5-report.js [--label E5] [--pairs 80] [--rewrites 40] [--seed 7] [--shards 2]
// Pairs: every one the helper called duplicate, supersedes or conditional (up to the limit, in that order of need), the rest of
// the sample from the distinct ones. Rewrites: the ones the preservation check kept back first, then (as controls, not marked in
// the task) the ones it applied and the ones the length limit stopped, so a judge's marks on the kept-back ones can be read
// against what the check lets through.
import fs from 'node:fs';
import path from 'node:path';
import { OUT, readJsonl, rng, sha, shuffle, writeJsonl } from './common.ts';
import { JUDG_DIR, loadJudgments } from './judgments.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const label = arg('label', 'E5') as string;
const MAX_PAIRS = Number(arg('pairs', '80'));
const MAX_REWRITES = Number(arg('rewrites', '40'));
const seed = Number(arg('seed', '7'));
const shards = Number(arg('shards', '2'));
const dir = path.join(OUT, 'runs', label);
const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
const pairs = readJsonl<any>(path.join(dir, 'pairs.jsonl'));
const rewrites = readJsonl<any>(path.join(dir, 'rewrites.jsonl'));
const rand = rng(seed);
const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const place = (n: any) => (n.scope === 'global' ? 'about the user' : `about the project in ${n.scopeKey}`);
const shown = (n: any) => ({ about: place(n), added: date(n.created), changed: date(n.changed), basis: n.basis, needed: n.uses, text: n.text });

// ---- 1. pairs ---------------------------------------------------------------------------------------------------------
const byLabel = (l: string) => pairs.filter((p) => p.label === l);
const decisive = ['conditional', 'supersedes', 'duplicate'].flatMap(byLabel);
const takeDecisive = shuffle(decisive, rand).slice(0, MAX_PAIRS);
const distinct = shuffle(byLabel('distinct'), rand).slice(0, Math.max(0, MAX_PAIRS - takeDecisive.length));
const labelTasks: any[] = [];
const map: any[] = [];
for (const p of [...takeDecisive, ...distinct]) {
  const tid = `l_${sha(`${label}|${p.older.id}|${p.newer.id}|${p.round}`)}`;
  labelTasks.push({ tid, kind: 'supersede-label', label: p.label, older: shown(p.older), newer: shown(p.newer) });
  map.push({ tid, kind: 'supersede-label', older: p.older.id, newer: p.newer.id, label: p.label, outcome: p.outcome, round: p.round });
}

// ---- 2. rewrites ------------------------------------------------------------------------------------------------------
const rank = (r: any) => (r.status === 'kept' ? 0 : r.status === 'stopped' ? 2 : 1);
const picked = [...rewrites].sort((a, b) => rank(a) - rank(b) || rand() - 0.5).slice(0, MAX_REWRITES);
const lossTasks: any[] = [];
for (const r of picked) {
  const tid = `r3_${sha(`${label}|${r.step}|${r.entry}|${r.rewrite}`)}`;
  // A condition added to a note comes from the newer note (the helper saw both): the judge sees it too, as `context`, so an addition it states is not taken for an invention.
  // Texts are given as stored, whole: a note is cut at 500 characters (a "…" at the end) when the app saves it, so a text that ends so was already cut for the helper.
  const newer = r.step === 'supersede' ? pairs.find((p) => p.label === 'conditional' && p.older.id === r.entry && p.rewrite === r.rewrite)?.newer : undefined;
  lossTasks.push({ tid, kind: 'rewrite-loss', sources: r.sources, ...(newer ? { context: { note: 'the note the condition comes from', about: place(newer), added: date(newer.created), text: newer.text } } : {}), rewrite: r.rewrite });
  map.push({ tid, kind: 'rewrite-loss', step: r.step, entry: r.entry, status: r.status, missing: r.missing, sourceChars: r.sources.reduce((n: number, s: string) => n + s.length, 0), rewriteChars: r.rewrite.length });
}

fs.mkdirSync(JUDG_DIR, { recursive: true });
const done = loadJudgments();
const spread = (name: string, tasks: any[]) => {
  const open = shuffle(tasks.filter((t) => !done.has(t.tid)), rand);
  const per = Math.ceil(open.length / shards) || 1;
  const files: string[] = [];
  for (let s = 0; s < shards && s * per < open.length; s++) {
    const f = path.join(JUDG_DIR, `${name}-${String(s + 1).padStart(2, '0')}.jsonl`);
    writeJsonl(f, open.slice(s * per, (s + 1) * per));
    files.push(f);
  }
  return files;
};
const labelFiles = spread('e5-label-tasks', labelTasks);
const lossFiles = spread('e5-loss-tasks-r3', lossTasks);
const mapFile = path.join(JUDG_DIR, 'e5-task-map.jsonl');
writeJsonl(mapFile, map);

// ---- 3. the report ----------------------------------------------------------------------------------------------------
const n = (k: string) => meta.labels[k] ?? 0;
const h = meta.helper;
const tokens = Math.round((h.promptChars + h.answerChars) / 3.5);
const keptRows = rewrites.filter((r) => r.status === 'kept');
const stoppedRows = rewrites.filter((r) => r.status === 'stopped');
const range = (xs: number[]) => (xs.length ? `${Math.min(...xs)}–${Math.max(...xs)}` : 'none');
const lines = [
  `# E5: supersession and preservation on the integration build`,
  ``,
  `Run \`${label}\` of ${meta.when.slice(0, 10)}: the tidy-up's supersede step (\`supersedePairs\`, \`supersedeStep\`) and its merge step (\`nearGroups\`, \`applyTidy\`) on a scratch copy of the store (${meta.activeNotes} active notes), with the app's one-shot helper. Rounds of the supersede step stand for tidy-ups on following days: each asks about ${40} pairs, ten to a call.`,
  ``,
  `## Headline`,
  ``,
  `- ${meta.pairsAvailable} candidate pairs in the store; ${meta.pairsAsked} asked about in 4 rounds.`,
  `- Labels: **distinct ${n('distinct')}**, conditional ${n('conditional')}, supersedes ${n('supersedes')}, duplicate ${n('duplicate')}${n('not answered') ? `, not answered ${n('not answered')}` : ''}.`,
  `- What the step then did: ${Object.entries(meta.outcomes)
    .map(([k, v]) => `${k} ×${v}`)
    .join('; ')}.`,
  `- Held back because the older note is the better known: ${meta.held}.`,
  `- Rewrites the helper wrote: ${rewrites.length} (${Object.entries(meta.rewrites)
    .map(([k, v]) => `${k} ×${v}`)
    .join(', ')}). The preservation check kept back **${keptRows.length}**; ${stoppedRows.length} more were not applied because they came out over the 500-character limit (the notes they rewrote had ${range(stoppedRows.map((r) => r.sources[0].length))} characters; the helper's rewrites ${range(stoppedRows.map((r) => r.rewrite.length))}).`,
  `- Merge step: ${meta.merge.rounds} rounds over the 200 most recently changed notes, ${meta.merge.groups} near-duplicate groups, ${meta.merge.asks} calls, ${meta.merge.merges} merges proposed.`,
  ``,
  `## What the helper cost`,
  ``,
  `| | |`,
  `|---|---|`,
  `| calls | ${h.calls} (${h.failed} failed) |`,
  `| characters sent | ${h.promptChars.toLocaleString('en')} |`,
  `| characters answered | ${h.answerChars.toLocaleString('en')} |`,
  `| tokens (characters / 3.5) | about ${tokens.toLocaleString('en')} |`,
  `| helper time | ${h.seconds} s (${Math.round(h.seconds / 60)} min) |`,
  `| per tidy-up (supersede step, one round) | about ${Math.round((h.calls - meta.merge.asks) / 4)} calls |`,
  ``,
  `The helper is the app's signed-in Claude Code one-shot (\`helperAsk\`); it reports no price, so there is no money figure.`,
  ``,
  `## Judge tasks`,
  ``,
  `Instructions: JUDGE.md, sections "Supersede labels" and "Rewrites". Marks go to \`OUT/judgments/\` as the other judges' do; \`e5-task-map.jsonl\` (never shown to a judge) says what each task is.`,
  ``,
  `- Label tasks: ${labelTasks.length} pairs (${decisive.length > MAX_PAIRS ? MAX_PAIRS : decisive.length} of the ${decisive.length} that were not "distinct", and ${distinct.length} of the ${n('distinct')} "distinct" ones) in ${labelFiles.length} file(s): ${labelFiles.map((f) => `\`${f}\``).join(', ')}.`,
  `- Rewrite tasks: ${lossTasks.length} (${picked.filter((r) => r.status === 'kept').length} kept back by the check; ${picked.filter((r) => r.status === 'applied').length} applied and ${picked.filter((r) => r.status === 'stopped').length} stopped by length, as controls, not marked in the task) in ${lossFiles.length} file(s): ${lossFiles.map((f) => `\`${f}\``).join(', ')}.`,
  ``,
  `Read after judging: share of each label marked 2 / 1 / 0 (the supersede step's precision by label, and the "distinct" share missed when the sampled distinct pairs are marked wrong); and for the rewrites, whether the kept-back ones lost something (the check is right) against the applied ones (what it lets through). With so few rewrites kept back, treat the second as a handful of cases, not a rate.`,
  ``,
  `## What the check said about the ones it kept back`,
  ``,
  ...keptRows.map((r) => `- ${r.step} step, note #${r.entry}: missing ${r.missing.map((m: string) => `\`${m.slice(0, 70)}\``).join(', ')}`),
  ``,
];
// ---- 4. what the judges marked (when they have): judgments.jsonl and the judges' out-e5-*.jsonl files, by the map ------------------
const marks = new Map<string, number>();
for (const j of done.values()) marks.set(j.tid, j.score);
for (const f of fs.readdirSync(JUDG_DIR).filter((f) => /^out-e5-.*\.jsonl$/.test(f)))
  for (const r of readJsonl<{ tid: string; score: number }>(path.join(JUDG_DIR, f))) if (typeof r.score === 'number') marks.set(r.tid, r.score);
const tally = (rows: any[], key: (r: any) => string) => {
  const t = new Map<string, number[]>();
  for (const r of rows) {
    const sc = marks.get(r.tid);
    if (sc == null) continue;
    (t.get(key(r)) ?? t.set(key(r), [0, 0, 0, 0]).get(key(r))!)[3]++;
    t.get(key(r))![sc]++;
  }
  return [...t].sort().map(([k, [z, o, w, n]]) => `| ${k} | ${n} | ${w} | ${o} | ${z} |`);
};
const judgedPairs = map.filter((m) => m.kind === 'supersede-label' && marks.has(m.tid));
const judgedRewrites = map.filter((m) => m.kind === 'rewrite-loss' && marks.has(m.tid));
if (judgedPairs.length || judgedRewrites.length) {
  lines.push(
    `## Judged`,
    ``,
    `Marks found for ${judgedPairs.length} of ${labelTasks.length} label tasks and ${judgedRewrites.length} of ${lossTasks.length} rewrite tasks (a mark is 2, 1 or 0 as JUDGE.md says).`,
    ``,
    `Label tasks: 2 right, 1 defensible, 0 wrong. The "distinct" row is a sample of ${n('distinct')}, the others are all there were.`,
    ``,
    `| label | judged | 2 right | 1 defensible | 0 wrong |`,
    `|---|---|---|---|---|`,
    ...tally(judgedPairs, (r) => r.label),
    ``,
    ...(judgedRewrites.length
      ? [
          `Rewrite tasks: 2 lost something that matters, 1 lost a detail, 0 lost nothing. Status is what the step did with the rewrite.`,
          ``,
          `| status | judged | 2 lost something that matters | 1 lost a detail | 0 lost nothing |`,
          `|---|---|---|---|---|`,
          ...tally(judgedRewrites, (r) => (r.status === 'kept' ? 'kept back by the check' : r.status === 'stopped' ? 'stopped by length' : 'applied')).map((l) => l.replace(/^\| /, '| all steps: ')),
          ...tally(judgedRewrites, (r) => `${r.step} step, ${r.status === 'kept' ? 'kept back by the check' : r.status === 'stopped' ? 'stopped by length' : 'applied'}`),
          ``,
          `Only the r3 rewrite tasks are counted. The two earlier rounds (ids \`r_\` and \`r2_\`) are left out: the first round's tasks lacked the newer note a condition comes from, and in the second the judge took the stored "…" (a note is cut at 500 characters when saved) for a cut made by the harness.`,
          ``,
        ]
      : [`Rewrite tasks: none judged yet (the r3 tasks wait for a judge).`, ``]),
  );
}
const md = path.join(OUT, 'e5-supersede.md');
fs.writeFileSync(md, lines.join('\n'));
console.log(lines.join('\n'));
console.log(`wrote ${md}`);
