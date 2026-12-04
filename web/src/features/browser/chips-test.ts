// Script tests for the address bar's chips (chips.ts): at most two, a mode that is on first, then the kind of page, then
// seen before, the order given within a rank, the rest left for the padlock's popover. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/browser/chips-test.ts && node dist/dev/chips-test.js
import assert from 'node:assert/strict';
import { arbitrate, MAX_CHIPS, neverOn, type ChipRank } from './chips';

let passed = 0;
const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

const chip = (id: string, rank: ChipRank) => ({ id, rank });
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

test('at most two show: a mode that is on, then the kind of page, then seen before', () => {
  const r = arbitrate([chip('seen', 'seen'), chip('paper', 'page'), false, chip('simplify', 'mode'), null, chip('serp', 'page'), undefined]);
  assert.equal(MAX_CHIPS, 2);
  assert.deepEqual(ids(r.shown), ['simplify', 'paper']);
  assert.deepEqual(ids(r.rest), ['serp', 'seen']);
});

test('the Passwords chip is a kind of page, first among them (PageChips gives key, paper, price): beside a mode, the rest under the padlock', () => {
  const page = [chip('key', 'page'), chip('paper', 'page'), chip('price', 'page')];
  assert.deepEqual(ids(arbitrate([chip('simplify', 'mode'), ...page]).shown), ['simplify', 'key']);
  assert.deepEqual(ids(arbitrate([chip('simplify', 'mode'), ...page]).rest), ['paper', 'price']);
  assert.deepEqual(ids(arbitrate(page).shown), ['key', 'paper']);
});

test('fewer than two: all show and nothing is left over; none: nothing', () => {
  assert.deepEqual(ids(arbitrate([chip('paper', 'page')]).shown), ['paper']);
  assert.deepEqual(arbitrate([chip('paper', 'page')]).rest, []);
  assert.deepEqual(arbitrate([]), { shown: [], rest: [] });
});

test('a site listed as never covers its subdomains, and nothing else', () => {
  const never = ['example.org', 'journals.test'];
  assert.ok(neverOn('example.org', never));
  assert.ok(neverOn('papers.journals.test', never));
  assert.ok(!neverOn('notexample.org', never));
  assert.ok(!neverOn('org', never));
  assert.ok(!neverOn('example.org', []));
});

for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).message}`);
    process.exitCode = 1;
  }
}
console.log(`\n${passed}/${tests.length} passed`);
