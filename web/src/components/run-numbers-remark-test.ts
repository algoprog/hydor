// Script test for the plugin that marks a reply's numbers that are values of the runs and scores its session read
// (run-numbers-remark.ts), through the same Markdown pipeline a reply goes through: paragraphs, emphasis, tables, lists
// and headings are marked; code, links, maths and the cards of answers are not. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/run-numbers-remark-test.ts && node dist/dev/run-numbers-remark-test.js
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import type { RunValue } from '@shared/run-numbers';
import { remarkRunNumbers } from './run-numbers-remark';

const V = (metric: string, value: number, o: Partial<RunValue> = {}): RunValue => ({ value, text: String(value), metric, kind: 'run', label: 'A', group: 'g', id: 'r1', part: 'last', href: '/experiments/r1', at: 1, ...o });
const values = [V('ndcg@10', 0.41234), V('mrr', 0.3, { id: 'r2' })];

/** The reply as HTML, a number from the records as <m i="…">, one that is none as <u>. */
const html = (md: string, strict = true) =>
  renderToStaticMarkup(
    createElement(
      ReactMarkdown,
      {
        remarkPlugins: [remarkGfm, [remarkMath, { singleDollarTextMath: true }], [remarkRunNumbers, { values, strict }]] as any,
        components: {
          span({ node, children, ...props }: any) {
            const rn = props['data-rn'];
            if (typeof rn !== 'string') return createElement('span', props, children);
            return rn === 'u' ? createElement('u', null, children) : createElement('m', { i: rn.slice(2) }, children);
          },
        } as any,
      },
      md,
    ),
  );

const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

test('a number in a paragraph is marked, with the value it is', () => {
  assert.equal(html('The nDCG@10 is 0.412 and MRR is 0.30.'), '<p>The nDCG@10 is <m i="0">0.412</m> and MRR is <m i="1">0.30</m>.</p>');
});

test('a number that no record has, beside a metric they have, is marked as such', () => {
  assert.equal(html('The nDCG@10 is 0.455.'), '<p>The nDCG@10 is <u>0.455</u>.</p>');
  assert.equal(html('The nDCG@10 is 0.455.', false), '<p>The nDCG@10 is 0.455.</p>');
});

test('emphasis does not hide a number, and a number split by it is left alone', () => {
  assert.equal(html('nDCG@10 is **0.412** here'), '<p>nDCG@10 is <strong><m i="0">0.412</m></strong> here</p>');
  assert.equal(html('nDCG@10 is 0.4**12**'), '<p>nDCG@10 is 0.4<strong>12</strong></p>');
});

test('the metric may be in emphasis: the sentence still names it', () => {
  assert.equal(html('Its **nDCG@10** reached 0.455.'), '<p>Its <strong>nDCG@10</strong> reached <u>0.455</u>.</p>');
});

test('code, links, maths and fenced blocks are never touched', () => {
  assert.equal(html('nDCG@10 `0.412` and 0.412'), '<p>nDCG@10 <code>0.412</code> and <m i="0">0.412</m></p>');
  assert.equal(html('nDCG@10 [0.412](https://example.com/0.455)'), '<p>nDCG@10 <a href="https://example.com/0.455">0.412</a></p>');
  assert.ok(!html('nDCG@10 $0.412 + 0.455$').includes('<m'), 'maths');
  const fenced = html('nDCG@10:\n\n```json\n{"ndcg@10": 0.412, "x": 0.455}\n```\n');
  assert.ok(!fenced.includes('<m') && !fenced.includes('<u>'), fenced);
  const card = html('nDCG@10\n\n```ui chart\n{"values": [0.412, 0.455]}\n```\n');
  assert.ok(!card.includes('<m') && !card.includes('<u>'), card);
});

test('table cells are matched by their own number, with the row and the heading naming the metric', () => {
  const out = html('| run | nDCG@10 | MRR |\n|---|---|---|\n| A | 0.412 | 0.30 |\n| B | 0.455 | 0.31 |');
  assert.ok(out.includes('<td><m i="0">0.412</m></td>'), out);
  assert.ok(out.includes('<td><m i="1">0.30</m></td>'), out);
  assert.ok(out.includes('<td><u>0.455</u></td>'), out);
  assert.ok(out.includes('<td><u>0.31</u></td>'), out);
  // Headings and the first column are not numbers.
  assert.ok(!out.includes('<th><m') && !out.includes('<th><u'), out);
});

test('a table with no metric name in it is left alone, apart from numbers that match', () => {
  const out = html('| run | x |\n|---|---|\n| A | 0.455 |\n| B | 0.412 |');
  assert.ok(out.includes('<td>0.455</td>'), out);
  assert.ok(out.includes('<td><m i="0">0.412</m></td>'), out);
});

test('lists, headings and quotes are text too', () => {
  assert.ok(html('- nDCG@10: 0.412\n- MRR: 0.99').includes('<li>nDCG@10: <m i="0">0.412</m></li>'));
  assert.ok(html('- nDCG@10: 0.412\n- MRR: 0.99').includes('<li>MRR: <u>0.99</u></li>'));
  assert.ok(html('## nDCG@10 0.412').includes('<m i="0">0.412</m>'));
  assert.ok(html('> nDCG@10 0.412').includes('<m i="0">0.412</m>'));
});

test('versions, dates, money and sizes are left alone beside a metric', () => {
  const s = 'nDCG@10 changed in 0.149.0 on 2026-12-09, costing $0.45 and 1.5 GB, p = 0.03, in 2.5 hours.';
  assert.equal(html(s), `<p>${s}</p>`);
});

test('a text with no numbers and no values is returned as it is', () => {
  assert.equal(html('Nothing here.'), '<p>Nothing here.</p>');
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
