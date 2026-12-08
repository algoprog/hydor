// The check behind a model step's `grounded: true` (grounded.ts): which numbers of a model's answer its inputs do not support.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/apps/grounded-test.ts
//   node dist/dev/grounded-test.js
import assert from 'node:assert/strict';
import type { AnswerField } from '../../shared/apps.ts';
import { listNumbers, ungroundedNumbers } from './grounded.ts';

let passed = 0;
const test = (name: string, fn: () => void) => {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`FAILED: ${name}`);
    throw e;
  }
};
/** The numbers not found in a one-field answer, as written. */
const missing = (given: string, answer: unknown, fields?: AnswerField[]) => ungroundedNumbers(given, { a: answer }, fields).map((m) => m.text);

const LOG = `Run 4812: MRR@10 0.4312 (baseline 0.387), nDCG@10 0.5120, recall 83% at k=100.
Cost $1,250.50 over 3 runs, 2026-11-05, 14:30. Latency 120 ms, throughput 1.5e3 docs/s. Batch 4,096.`;

test('the same value at the answer’s precision is found, a different one is not', () => {
  assert.deepEqual(missing(LOG, 'MRR@10 reached 0.431, up from 0.387.'), []);
  assert.deepEqual(missing(LOG, 'It reached 0.4312 and 0.512.'), []);
  assert.deepEqual(missing(LOG, 'MRR reached 0.432.'), ['0.432'], '0.4312 does not round to 0.432');
  assert.deepEqual(missing(LOG, 'MRR reached 0.43125.'), ['0.43125'], 'more places than the data has: invented precision');
  assert.deepEqual(missing(LOG, 'MRR reached 0.38.'), ['0.38'], 'a digit left out is a different number');
  assert.deepEqual(missing(LOG, 'It cost $1,250.50, or 1250.5 dollars; the batch was 4096, then 4,096.'), []);
  assert.deepEqual(missing(LOG, 'It cost $1,350.'), ['1,350']);
  assert.deepEqual(missing(LOG, 'Latency was 120ms, 120 ms; 130 ms is wrong.'), ['130']);
  assert.deepEqual(missing(LOG, 'Throughput of 1500 docs/s; 1.5e3 as well.'), []);
});

test('a percentage is a fraction written ×100, and the other way round', () => {
  assert.deepEqual(missing(LOG, 'MRR@10 was 43.1%.'), []);
  assert.deepEqual(missing(LOG, 'MRR@10 was 43.2%.'), ['43.2%']);
  assert.deepEqual(missing(LOG, 'Recall was 0.83.'), [], 'the data says 83%, the answer 0.83');
  assert.deepEqual(missing(LOG, 'Recall was 83%, or 83 %.'), []);
  assert.deepEqual(missing('The score is 0.83.', 'It scored 83%.'), []);
  assert.deepEqual(missing('The score is 0.83.', 'It scored 84%.'), ['84%']);
  assert.deepEqual(missing(LOG, 'Recall was 38%.'), ['38%']);
});

test('a signed number may be the difference of two numbers of the inputs, a multiple their ratio', () => {
  const two = 'MRR@10 0.4312 now, 0.387 before.';
  assert.deepEqual(missing(two, 'MRR@10 rose by +0.044 (0.4312 against 0.387).'), [], '0.4312 − 0.387 = 0.0442');
  assert.deepEqual(missing(two, 'MRR@10 rose by +0.044.'), []);
  assert.deepEqual(missing(two, 'MRR@10 fell −0.044.'), [], 'a minus sign, the other way');
  assert.deepEqual(missing(two, 'MRR@10 rose by +0.07.'), ['+0.07']);
  assert.deepEqual(missing(two, 'It rose by 0.044.'), ['0.044'], 'a difference is only taken for a number written with its sign');
  assert.deepEqual(missing(two, 'It rose by 4.4 points.'), [], 'points: a gap of two fractions written ×100');
  assert.deepEqual(missing(two, 'It rose by 9 points.'), ['9']);
  assert.deepEqual(missing('Old 0.2, new 0.8.', 'It is 4x better.'), []);
  assert.deepEqual(missing('Old 0.2, new 0.8.', 'It is 7x better.'), ['7x']);
  assert.deepEqual(missing('Old 0.2, new 0.8.', 'Up 300% from before, 4×.'), [], '0.8 over 0.2 is 4: a change of 300%');
  assert.deepEqual(missing('Old 0.2, new 0.8.', 'Up 55% from before.'), ['55%']);
  assert.deepEqual(missing('Old 0.387, new 0.412.', 'It improved by +6.5%.'), [], 'the change from one to the other');
  assert.deepEqual(missing('Old 0.387, new 0.412.', 'It improved by 6.5% on the old one.'), [], 'a change in words');
  assert.deepEqual(missing('Old 0.387, new 0.412.', 'It improved by 9.5% on the old one.'), ['9.5%']);
  // Unsigned, with no word of change: a difference or a ratio is not enough to support it.
  assert.deepEqual(missing('Old 0.2, new 0.8.', 'Score 0.6.'), ['0.6']);
  assert.deepEqual(missing(LOG, 'It rose by +4.4 points.'), [], 'among many numbers some pair is a match: the check is as strict as the inputs allow');
});

test('what cannot be invented harmfully is left alone: years, dates, times, small counts, names and identifiers', () => {
  const none = (s: string) => assert.deepEqual(missing('nothing here', s), [], s);
  none('Written in 2026, after 1999 and 2100.');
  none('On 2026-11-05 at 14:30, and 5 November, 12–16 June 2026, March 3, 3/4/2026.');
  none('Three of the 7 runs; 1. Done, 2) Next, 12 files.');
  none('We used E7, v2, v2.1, GPT-4, Qwen3-8B, H100 and A100s, nDCG@10, MRR@10, recall@100.');
  none('See run_0042, #4812, https://example.com/runs/4812?x=33 and 10.0.0.1, version 1.2.3.');
  none('A 3-day sprint with a 24-hour budget, the 3rd and 21st, 7B and H100.');
  assert.deepEqual(missing('nothing here', 'Between 5–6 runs, 13 files and 2,000 docs.'), ['13', '2,000'], 'above 12, or with a separator, they count');
  assert.deepEqual(missing('nothing here', 'Up from 0.4 to 0.5.'), ['0.4', '0.5']);
  assert.deepEqual(missing(LOG, 'A 0.4 score is a rounding of 0.4312.'), [], 'at its own precision, 0.4312 is 0.4');
});

test('thousands and millions written in words or letters are the same number written out', () => {
  assert.deepEqual(missing('Budget $40k, 1.2 million docs.', 'A budget of $40,000 and 1,200,000 docs; also 40k and 1.2M.'), []);
  assert.deepEqual(missing('Budget $40,000, 1,234,567 docs.', 'About 40k and 1.2 million docs.'), []);
  assert.deepEqual(missing('Budget $40,000.', 'A budget of 45k.'), ['45k']);
  assert.deepEqual(missing('Budget $40k.', 'It is 2k.'), ['2k'], '2k is not the year 2000');
});

test('the numbers of the instructions themselves are given: they are in the text', () => {
  const given = 'Write at most eight lines, three to six for the plan of 9–13 November 2026, 20 words each, with a 0.5 weight.';
  assert.deepEqual(missing(given, 'Twenty words; a weight of 0.5; at most 20 lines.'), []);
  assert.deepEqual(missing(given, 'A weight of 0.7.'), ['0.7']);
});

test('fields: every output is looked at, lists and tables too, with where the number is; dates and yes/no are not', () => {
  const fields: AnswerField[] = [
    { id: 'summary', label: 'Summary', type: 'text' },
    { id: 'results', label: 'Results', type: 'list' },
    { id: 'rows', label: 'Rows', type: 'table', columns: [{ id: 'name', label: 'Name', type: 'text' }, { id: 'mrr', label: 'MRR', type: 'number' }] },
    { id: 'score', label: 'Score', type: 'number' },
    { id: 'day', label: 'Day', type: 'date' },
    { id: 'ok', label: 'OK', type: 'yesno' },
  ];
  const answer = {
    summary: 'MRR@10 0.4312, up.',
    results: ['Recall 83%', 'Cost $999', 'nDCG 0.512'],
    rows: [{ name: 'base', mrr: 0.387 }, { name: 'new', mrr: 0.55 }],
    score: 0.91,
    day: '2026-11-05',
    ok: true,
  };
  const found = ungroundedNumbers(LOG, answer, fields);
  assert.deepEqual(found, [
    { field: 'results[1]', text: '999' },
    { field: 'rows[1].mrr', text: '0.55' },
    { field: 'score', text: '0.91' },
  ]);
  assert.equal(listNumbers(found), '999, 0.55, 0.91');
  assert.deepEqual(ungroundedNumbers(LOG, { text: 'It was 0.4312.' }), []);
  assert.deepEqual(ungroundedNumbers(LOG, {}), []);
  assert.equal(listNumbers([{ field: 'a', text: '1.5' }, { field: 'b', text: '1.5' }]), '1.5', 'each number once');
});

test('a decimal comma is read as a decimal, a thousands comma as thousands', () => {
  assert.deepEqual(missing(LOG, 'Το MRR ήταν 0,431 και το κόστος 1,250.50.'), []);
  assert.deepEqual(missing('Cost 1250 over runs.', 'It cost 1,250.'), []);
});

test('the work is bounded: a prompt of thousands of numbers is still answered at once', () => {
  const given = Array.from({ length: 5000 }, (_, i) => `v${i}: ${(i * 0.0137 + 0.5).toFixed(4)}`).join('\n');
  const t = Date.now();
  const r = ungroundedNumbers(given, { a: 'Gain +0.0137 and a 3x gap, +9.9876%, 0.0001, 70.0003.' });
  assert.ok(Date.now() - t < 3000, `took ${Date.now() - t} ms`);
  assert.ok(r.length >= 1);
});

console.log(`${passed} tests passed.`);
process.exit(0);
