// Script test for the numbers of a reply that come from a run's or a score's record (shared/run-numbers.ts): the values
// read out of each tool's result (JSON, wrapped, cut), a number matching a value at the precision the reply gives, a
// percentage, integers, tables, and what must never be marked. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs shared/run-numbers-test.ts && node dist/dev/run-numbers-test.js
import assert from 'node:assert/strict';
import { isRecordTool, markNumbers, matches, metricPatterns, numberTokens, runValues, sentenceAt, valuesOf, valueWords, type RunValue } from './run-numbers.ts';
import type { ToolInfo } from './types.ts';

const tool = (name: string, out: unknown, o: Partial<ToolInfo> = {}): ToolInfo => ({ name, category: 'other' as never, title: name, status: 'ok', output: typeof out === 'string' ? out : JSON.stringify(out, null, 1), ...o });

const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

const RUNS = {
  runs: [
    { id: 'r1', name: 'bm25-base', group: 'exp-1', page: '/experiments/r1', metrics: { last: { 'ndcg@10': 0.41234, mrr: 0.3, 'eval/val_loss': 2.31, num_examples: 1000 }, best: { 'ndcg@10': 0.4189 }, step: 500 }, seed: 3, attempt: 2 },
    { id: 'r2', name: 'dense', group: 'exp-1', metrics: { last: { 'ndcg@10': 0.4555 } }, gainOverParent: { parent: 'exp-0', reference: 'r0', referenceName: 'old', metrics: [{ metric: 'ndcg@10', value: 0.4555, parent: 0.4, diff: 0.0555, direction: 'max', better: true }] } },
  ],
};
const list = tool('mcp__hydor__experiment_list', RUNS);
const values = valuesOf(list, 5);
const find = (metric: string, value: number) => values.find((v) => v.metric === metric && v.value === value);

test('the record tools are told apart by their own name', () => {
  for (const n of ['mcp__hydor__experiment_get', 'experiment_list', 'hydor: experiment_table', 'mcp__hydor__evaluation_score', 'evaluation_get', 'mcp__hydor__experiment_try']) assert.equal(isRecordTool(n), true, n);
  for (const n of ['mcp__hydor__experiment_run', 'Bash', 'mcp__hydor__experiment_describe', 'mcp__hydor__findings']) assert.equal(isRecordTool(n), false, n);
});

test('a run list gives each run’s last and best metrics, linked to its page', () => {
  assert.equal(find('ndcg@10', 0.41234)?.href, '/experiments/r1');
  assert.equal(find('ndcg@10', 0.41234)?.part, 'last');
  assert.equal(find('ndcg@10', 0.4189)?.part, 'best');
  assert.equal(find('ndcg@10', 0.4555)?.href, '/experiments/r2', 'a run with no page given has the usual one');
  assert.equal(find('ndcg@10', 0.41234)?.label, 'bm25-base');
  assert.equal(find('ndcg@10', 0.41234)?.group, 'exp-1');
  assert.equal(find('ndcg@10', 0.41234)?.at, 5);
  // Seeds, steps and attempts are no metrics.
  assert.equal(values.some((v) => v.value === 3 || v.value === 500 || v.value === 2), false);
});

test('the gain over the parent gives the reference run’s value and the difference', () => {
  const ref = values.find((v) => v.part === 'reference')!;
  assert.deepEqual([ref.metric, ref.value, ref.label, ref.href], ['ndcg@10', 0.4, 'old', '/experiments/r0']);
  const diff = values.find((v) => v.part === 'difference')!;
  assert.deepEqual([diff.value, diff.label], [0.0555, 'dense']);
});

test('experiment_get gives its run’s record', () => {
  const v = valuesOf(tool('mcp__hydor__experiment_get', { run: { id: 'x9', name: 'long', group: 'g', metrics: { last: { acc: 0.912 } } }, log: 'step 1 loss 0.77\nacc 0.5' }), 1);
  assert.deepEqual(
    v.map((x) => [x.metric, x.value, x.href]),
    [['acc', 0.912, '/experiments/x9']],
  );
});

test('a results table gives each cell under its column, for its row', () => {
  const t = tool('mcp__hydor__experiment_table', {
    id: 'tb1',
    spec: { columns: [{ metric: 'ndcg@10', label: 'nDCG@10', better: 'max' }, { metric: 'mrr', better: 'max', scale: 100 }] },
    rows: [{ key: 'a', label: 'Ours', runs: ['r1', 'r2'], cells: [{ mean: 0.4339, std: 0.0021, n: 2 }, { mean: 31.2, std: 1.1, n: 2 }] }],
    markdown: '| x |',
    page: '/experiments?table=tb1',
  });
  const v = valuesOf(t, 2);
  const cell = v.find((x) => x.value === 0.4339)!;
  assert.deepEqual([cell.metric, cell.aka, cell.kind, cell.label, cell.href], ['nDCG@10', 'ndcg@10', 'table', 'Ours', '/experiments?table=tb1']);
  assert.equal(v.find((x) => x.value === 0.0021)?.part, 'std');
  assert.equal(v.find((x) => x.value === 31.2)?.metric, 'mrr');
});

test('evaluation_score and evaluation_get give a score’s mean, spread and seeds, and the baseline', () => {
  const s = valuesOf(tool('mcp__hydor__evaluation_score', { evaluation: { id: 'ev1', name: 'Main', metric: 'f1', better: 'max' }, id: 's7', status: 'done', values: [0.71, 0.73], mean: 0.72, std: 0.014, against: { baseline: 'b', delta: 0.031, p: 0.2, verdict: 'same' }, page: '/experiments?evaluation=ev1&score=s7' }), 9);
  assert.deepEqual(
    s.map((x) => [x.part, x.value]),
    [['mean', 0.72], ['std', 0.014], ['seed', 0.71], ['seed', 0.73], ['difference', 0.031]],
  );
  assert.equal(s[0].href, '/experiments?evaluation=ev1&score=s7');
  assert.equal(s[0].metric, 'f1');
  const g = valuesOf(tool('mcp__hydor__evaluation_get', { folder: '/x', evaluations: [{ id: 'ev1', name: 'Main', metric: 'f1', baseline: { mean: 0.65, std: 0.01, n: 3 }, scores: [{ id: 's1', status: 'done', values: [0.7], mean: 0.7, std: 0 }], page: '/experiments?evaluation=ev1' }] }), 3);
  assert.equal(g.find((x) => x.part === 'baseline')?.value, 0.65);
  assert.equal(g.find((x) => x.value === 0.7 && x.part === 'mean')?.href, '/experiments?evaluation=ev1&score=s1');
  // One score asked for by its id: the evaluation is only an id.
  const one = valuesOf(tool('mcp__hydor__evaluation_get', { evaluation: 'ev1', id: 's1', status: 'done', mean: 0.7, std: 0.01, values: [0.7] }), 4);
  assert.equal(one[0].metric, 'score');
  assert.equal(one[0].href, '/experiments?evaluation=ev1&score=s1');
});

test('experiment_try gives its measurements that are not whole numbers', () => {
  const v = valuesOf(tool('mcp__hydor__experiment_try', { ok: true, estimateHours: 2.4, ask: { gpuMemGb: 24, hours: 3.5 } }), 1);
  assert.deepEqual(v.map((x) => [x.metric, x.value]), [['estimateHours', 2.4], ['hours', 3.5]]);
});

test('a result that is wrapped, cut, failed or none gives what it can', () => {
  // Inside content blocks.
  const wrapped = valuesOf(tool('mcp__hydor__experiment_list', [{ type: 'text', text: JSON.stringify(RUNS) }]), 1);
  assert.ok(wrapped.some((v) => v.value === 0.41234));
  // Cut in the middle: read by its lines.
  const full = JSON.stringify({ runs: [{ id: 'c1', name: 'cut', group: 'g', metrics: { last: { 'ndcg@10': 0.5123, loss: 1.2 }, best: { 'ndcg@10': 0.52 }, step: 7 }, seed: 1 }] }, null, 1);
  const cut = valuesOf(tool('mcp__hydor__experiment_list', full.slice(0, full.length - 40), { truncated: true }), 2);
  assert.deepEqual(
    cut.map((v) => [v.id, v.metric, v.value, v.part]),
    [['c1', 'ndcg@10', 0.5123, 'last'], ['c1', 'loss', 1.2, 'last'], ['c1', 'ndcg@10', 0.52, 'best']],
  );
  assert.equal(cut[0].label, 'cut');
  assert.deepEqual(valuesOf(tool('mcp__hydor__experiment_list', 'not json', {}), 1), []);
  assert.deepEqual(valuesOf(tool('mcp__hydor__experiment_list', RUNS, { status: 'error' }), 1), []);
  assert.deepEqual(valuesOf(tool('mcp__hydor__experiment_get', { error: 'x' }), 1), []);
  assert.deepEqual(valuesOf(tool('Bash', RUNS), 1), []);
  assert.deepEqual(valuesOf(tool('mcp__hydor__experiment_list', undefined as never), 1), []);
  assert.equal(runValues([{ tool: list, at: 1 }, { tool: list, at: 9 }]).length, values.length * 2, 'two reads of the same run are two positions');
});

test('words for a value say what it is and whose', () => {
  assert.equal(valueWords(find('ndcg@10', 0.41234)!), 'ndcg@10 of run bm25-base · exp-1');
  assert.equal(valueWords(find('ndcg@10', 0.4189)!), 'best ndcg@10 of run bm25-base · exp-1');
  assert.equal(valueWords(values.find((v) => v.part === 'reference')!), 'ndcg@10 of run old · exp-0 (the parent’s reference run)');
});

// ---- numbers in a text -------------------------------------------------------------------------------------------

const tok = (s: string) => numberTokens(s).map((t) => t.text);

test('numbers are found, parts of words, versions, dates and citations are not', () => {
  assert.deepEqual(tok('nDCG@10 was 0.412 (41.2%) and 1,234 docs.'), ['0.412', '41.2%', '1,234']);
  assert.deepEqual(tok('Hydor 0.149.0 shipped on 2026-12-09, see [3] and #12 and v2.3 and ndcg_10 and 3x'), []);
  assert.deepEqual(tok('up by +0.012, down −0.3'), ['+0.012', '−0.3']);
  assert.deepEqual(tok('0.5 GB and 12 %'), ['0.5', '12 %']);
  assert.deepEqual(tok('on 12/09 at 10:30'), []);
});

const V = (metric: string, value: number, o: Partial<RunValue> = {}): RunValue => ({ value, text: String(value), metric, kind: 'run', label: 'A', group: 'g', id: 'r1', part: 'last', href: '/experiments/r1', at: 1, ...o });
const hit = (s: string, vs: RunValue[], o: Parameters<typeof markNumbers>[2] = {}) => markNumbers(s, vs, o).map((h) => [s.slice(h.start, h.end), h.kind] as const);

test('a number matches a value at the precision the reply gives', () => {
  const vs = [V('ndcg@10', 0.41234)];
  assert.deepEqual(hit('nDCG@10 is 0.412.', vs), [['0.412', 'match']]);
  assert.deepEqual(hit('nDCG@10 is 0.4123.', vs), [['0.4123', 'match']]);
  assert.deepEqual(hit('nDCG@10 is 0.41.', vs), [['0.41', 'match']]);
  assert.deepEqual(hit('nDCG@10 is 0.41234.', vs), [['0.41234', 'match']]);
  assert.deepEqual(hit('nDCG@10 is 0.413.', vs), []);
  assert.deepEqual(hit('nDCG@10 is 0.4124.', vs), []);
  assert.deepEqual(hit('nDCG@10 is 0.4120.', vs), [], 'more digits than the record has to give');
  assert.deepEqual(hit('Rounded up: 0.4123, and 0.4124 for 0.41235', [V('x', 0.41235)]).map((h) => h[0]), ['0.4123', '0.4124', '0.41235'], 'a tie matches either rounding');
});

test('a single decimal matches only the record that has exactly it', () => {
  assert.deepEqual(hit('loss 2.3', [V('loss', 2.3)]), [['2.3', 'match']]);
  assert.deepEqual(hit('loss 2.3', [V('loss', 2.31)]), []);
  assert.deepEqual(hit('loss 0.4', [V('loss', 0.42)]), []);
});

test('a percentage matches the fraction, or a record already in percent', () => {
  const vs = [V('ndcg@10', 0.41234)];
  assert.deepEqual(hit('nDCG@10 is 41.2%.', vs), [['41.2%', 'match']]);
  assert.deepEqual(hit('nDCG@10 is 41.23 %.', vs), [['41.23 %', 'match']]);
  assert.deepEqual(hit('nDCG@10 is 41%.', vs), [['41%', 'match']]);
  assert.deepEqual(hit('nDCG@10 is 42%.', vs), []);
  assert.deepEqual(hit('acc 91.2%', [V('acc', 91.234)]), [['91.2%', 'match']]);
  assert.deepEqual(hit('acc 0.4%', [V('acc', 0.4)]), [], 'a fraction of 0.4 is not 0.4%');
  assert.equal(matches(numberTokens('0.412')[0], V('acc', 0.412)), true);
  assert.equal(matches(numberTokens('41.2')[0], V('acc', 0.412)), false, 'a bare 41.2 is not 0.412');
});

test('a whole number matches the same whole number under a metric’s name only', () => {
  assert.deepEqual(hit('It scored 1000 on num_examples', [V('num_examples', 1000)]), [['1000', 'match']]);
  assert.deepEqual(hit('1,000 examples', [V('num_examples', 1000)]), [['1,000', 'match']]);
  assert.deepEqual(hit('after 500 steps', [V('step', 500)]), []);
  assert.deepEqual(hit('seed 3', [V('seed', 3)]), []);
  assert.deepEqual(hit('3 runs', [V('runs', 3)]), []);
  assert.deepEqual(hit('in 2026', [V('score', 2026)]), [], 'a year');
  assert.deepEqual(hit('score 7', [V('score', 7.5)]), [], 'not the same whole number');
  assert.deepEqual(hit('rank 3 of 12', [V('eval/rank', 3)]), []);
  // The trial's numbers are not metrics.
  assert.deepEqual(hit('24 GB', [V('gpuMemGb', 24, { kind: 'trial' })]), []);
});

test('a signed number is matched by its size, as a change', () => {
  assert.deepEqual(hit('up +0.0555 over the parent', [V('ndcg@10', 0.0555, { part: 'difference' })]), [['+0.0555', 'match']]);
});

test('the value whose metric the sentence names comes first, then the latest', () => {
  const a = V('mrr', 0.5, { id: 'a', at: 9 });
  const b = V('ndcg@10', 0.5, { id: 'b', at: 2 });
  const c = V('map', 0.5, { id: 'c', at: 5 });
  const [h] = markNumbers('nDCG@10 of 0.50 for the dense run', [a, b, c]);
  assert.equal(h.kind === 'match' && h.values[0].id, 'b');
  assert.deepEqual(
    (markNumbers('it was 0.50', [a, b, c])[0] as { values: RunValue[] }).values.map((v) => v.id),
    ['a', 'c', 'b'],
  );
});

test('tables: a cell is matched by its own number, the row and the heading name the metric', () => {
  const vs = [V('ndcg@10', 0.4339), V('mrr', 0.31)];
  assert.deepEqual(hit('0.4339', vs, { strict: true, extra: 'Ours nDCG@10 MRR' }), [['0.4339', 'match']]);
  assert.deepEqual(hit('0.4501', vs, { strict: true, extra: 'Ours nDCG@10 MRR' }), [['0.4501', 'unmatched']]);
  assert.deepEqual(hit('0.4501', vs, { strict: true }), [], 'no metric named in the cell or its row');
});

test('what matches no value is marked only beside a metric the records have, and only when strict', () => {
  const vs = [V('ndcg@10', 0.41234), V('val_loss', 2.31)];
  assert.deepEqual(hit('The nDCG@10 reached 0.455 on dev.', vs, { strict: true }), [['0.455', 'unmatched']]);
  assert.deepEqual(hit('The nDCG@10 reached 0.455 on dev.', vs), []);
  assert.deepEqual(hit('The val loss fell to 1.87.', vs, { strict: true }), [['1.87', 'unmatched']], 'a metric written with a space');
  assert.deepEqual(hit('The result was 0.455 on dev.', vs, { strict: true }), [], 'no metric in the sentence');
  assert.deepEqual(hit('nDCG@10 is great. Then something scored 0.455.', vs, { strict: true }), [], 'another sentence');
  assert.deepEqual(hit('nDCG@10 gave 12.5%.', vs, { strict: true }), [['12.5%', 'unmatched']]);
  // Both in one sentence: the one that matches is a match, the other is marked.
  assert.deepEqual(hit('nDCG@10 went from 0.412 to 0.455', vs, { strict: true }), [['0.412', 'match'], ['0.455', 'unmatched']]);
});

test('never marked: versions, dates, money, sizes, times, changes, settings, p-values, sections, whole numbers', () => {
  const vs = [V('ndcg@10', 0.41234)];
  const none = (s: string) => assert.deepEqual(hit(s, vs, { strict: true }), [], s);
  none('nDCG@10 changed in 0.149.0');
  none('nDCG@10 on 2026-12-09 and 09.12.2026');
  none('nDCG@10 run costs $0.45');
  none('nDCG@10 run costs 0.45 USD');
  none('nDCG@10 run uses 1.5 GB');
  none('nDCG@10 run took 2.5 hours');
  none('nDCG@10 run took 0.8 s');
  none('nDCG@10 is 1.5x faster');
  none('nDCG@10 is 1.5× the baseline');
  none('nDCG@10 gained +0.031 over it');
  none('nDCG@10 improved by 0.031');
  none('nDCG@10 gained 3.1 pp');
  none('nDCG@10 (p = 0.03)');
  none('nDCG@10, p<0.05');
  none('nDCG@10 with a p-value of 0.03');
  none('nDCG@10 at lr 0.0003');
  none('nDCG@10 with a learning rate of 0.0003');
  none('nDCG@10 in section 3.2');
  none('nDCG@10 in Table 2.1');
  none('nDCG@10 on Python 3.12');
  none('nDCG@10 for 350 queries');
  none('nDCG@10 for 12 of them');
  none('nDCG@10 [3] and [12]');
  none('nDCG@10 improved by 12.5% over the baseline');
  none('nDCG@10 is up 4.2%');
  none('nDCG@10 range 0.30-0.45');
});

test('a single run’s sentence with many numbers: the ones read are linked, the rest of its kinds are left alone', () => {
  const vs = [V('ndcg@10', 0.41234), V('mrr', 0.3)];
  const s = 'Run bm25-base reached nDCG@10 0.412 and MRR 0.30 after 500 steps in 2.5 hours (v0.149.0), costing $0.45.';
  assert.deepEqual(hit(s, vs, { strict: true }), [['0.412', 'match'], ['0.30', 'match']]);
});

test('the sentence a place is in', () => {
  const s = 'First one 0.5. Second one is 0.412; third one\nfourth 3.5.';
  assert.equal(sentenceAt(s, s.indexOf('0.412')), ' Second one is 0.412;');
  assert.equal(sentenceAt(s, s.indexOf('0.5')), 'First one 0.5.');
  assert.equal(sentenceAt(s, s.indexOf('3.5')).trim(), 'fourth 3.5.');
});

test('metric names become patterns that find them however they are written', () => {
  const ps = metricPatterns([V('eval/val_loss', 1)]);
  const finds = (t: string) => ps.some((p) => p.test(t));
  assert.ok(finds('the val_loss was'));
  assert.ok(finds('the Val Loss was'));
  assert.ok(finds('the val-loss was'));
  assert.ok(finds('the eval/val_loss was'));
  assert.equal(finds('the evaluation_loss was'), false);
  assert.equal(metricPatterns([V('f', 1), V('n', 2)]).length, 0, 'too short a name to look for');
  assert.ok(metricPatterns([V('ndcg_cut_10', 1, { aka: 'ndcg@10' })]).some((q) => q.test('nDCG@10 was')));
});

test('no values, no digits: nothing', () => {
  assert.deepEqual(markNumbers('nDCG@10 is 0.4', [], { strict: true }), []);
  assert.deepEqual(markNumbers('no numbers here', [V('x', 1)], { strict: true }), []);
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
  }
}
console.log(`\n${passed}/${tests.length} passed`);
if (passed !== tests.length) process.exit(1);
