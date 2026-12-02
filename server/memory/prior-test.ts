// Checks for the use-based prior (prior.ts): ACT-R's activation by Petrov's hybrid approximation against the exact sum on
// a small case, what it does with more or later uses, and search.ts boost in its two modes. Build and run with a scratch
// data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/memory/prior-test.ts
//   DATA_DIR=/tmp/hydor-test-prior node dist/dev/prior-test.js
import assert from 'node:assert/strict';
import type { MemoryEntry } from '../../shared/memory.ts';
import { actrActivation, actrBoost, exactActivation, priorTuning, referenceActivation, useCount, type Use } from './prior.ts';
import { boost, memoryTuning } from './search.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const DAY = 86400_000;
const NOW = Date.UTC(2026, 11, 1);
let passed = 0;
const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

/** A history of uses (days ago, any order), as the counters hold it: the making, the number, the latest. */
function historyOf(life: number, agesOfUses: number[]): Use {
  return { createdAt: NOW - life * DAY, lastAt: agesOfUses.length ? NOW - Math.min(...agesOfUses) * DAY : null, uses: agesOfUses.length, hits: 0 };
}

test('with the making alone, or the making and one use, the activation is the exact sum', () => {
  const alone = historyOf(40, []);
  assert.equal(useCount(alone), 1);
  assert.ok(Math.abs(actrActivation(alone, NOW) - exactActivation([40])) < 1e-12);
  const two = historyOf(40, [3]);
  assert.equal(useCount(two), 2);
  assert.ok(Math.abs(actrActivation(two, NOW) - exactActivation([40, 3])) < 1e-12);
});

test('the hybrid approximation is close to the exact sum for uses spread evenly over a note’s life, and its error stays small for other spreads', () => {
  // 20 uses between 2 and 100 days ago, the making 100 days ago (the first use): the n − 2 between are approximated.
  const even = Array.from({ length: 20 }, (_, i) => 2 + (i * 98) / 19);
  const exact = exactActivation([100, ...even.slice(0, -1)]);
  const approx = actrActivation({ createdAt: NOW - 100 * DAY, lastAt: NOW - 2 * DAY, uses: 19, hits: 0 }, NOW);
  assert.ok(Math.abs(approx - exact) < 0.1, `exact ${exact.toFixed(3)}, approximate ${approx.toFixed(3)}`);
  // Uses bunched near the end (recent) or the start (old): the approximation assumes an even spread, so it differs, within a factor of two in the sum.
  for (const ages of [Array.from({ length: 12 }, (_, i) => 2 + i * 0.5), Array.from({ length: 12 }, (_, i) => 90 + i * 0.8)]) {
    const e = exactActivation([100, ...ages]);
    const a = actrActivation({ createdAt: NOW - 100 * DAY, lastAt: NOW - Math.min(...ages) * DAY, uses: ages.length, hits: 0 }, NOW);
    assert.ok(Math.abs(a - e) < Math.log(2.2), `exact ${e.toFixed(3)}, approximate ${a.toFixed(3)}`);
  }
  // The decay is a parameter: with d = 0 every use counts the same, B = ln n.
  const flat = actrActivation({ createdAt: NOW - 50 * DAY, lastAt: NOW - 5 * DAY, uses: 9, hits: 0 }, NOW, 0);
  assert.ok(Math.abs(flat - Math.log(10)) < 1e-9, `${flat}`);
});

test('more uses, a later use and a younger note all raise it; looking a note up counts as a use too', () => {
  const base = historyOf(60, [20]);
  assert.ok(actrActivation(historyOf(60, [20, 20, 20, 20]), NOW) > actrActivation(base, NOW), 'more uses');
  assert.ok(actrActivation(historyOf(60, [2]), NOW) > actrActivation(base, NOW), 'a later use');
  assert.ok(actrActivation(historyOf(30, [20]), NOW) > actrActivation(historyOf(60, [20]), NOW), 'a younger note with the same uses');
  assert.ok(actrActivation({ ...base, hits: 3 }, NOW) > actrActivation(base, NOW), 'looked up');
  assert.equal(useCount({ uses: 2, hits: 3 }), 6, 'uses + hits + the making');
  // A note used just now does not blow up.
  const now = actrActivation({ createdAt: NOW, lastAt: NOW, uses: 3, hits: 0 }, NOW);
  assert.ok(Number.isFinite(now));
  // A last use before the making (bad data) is read as none.
  assert.ok(Number.isFinite(actrActivation({ createdAt: NOW - DAY, lastAt: NOW - 5 * DAY, uses: 1, hits: 0 }, NOW)));
});

const entry = (o: Partial<MemoryEntry>): MemoryEntry =>
  ({ id: 1, scope: 'global', scopeKey: '', kind: 'note', text: 'x', status: 'active', createdAt: NOW - 30 * DAY, updatedAt: NOW - 30 * DAY, uses: 0, given: 0, hits: 0, source: 'agent', ...o }) as MemoryEntry;

test('the multiplier is 1 + 0.5·σ(B − B0): 1.25 for a single use 30 days ago, between 1 and 1.5, higher for a note used more', () => {
  assert.ok(Math.abs(actrBoost(entry({}), NOW) - 1.25) < 1e-12, `${actrBoost(entry({}), NOW)}`);
  assert.ok(Math.abs(referenceActivation() - -0.5 * Math.log(30)) < 1e-12);
  const lots = entry({ uses: 30, hits: 10, usedAt: NOW - DAY, hitAt: NOW - 2 * DAY });
  const never = entry({ createdAt: NOW - 400 * DAY, updatedAt: NOW - 400 * DAY });
  for (const e of [lots, never, entry({ createdAt: NOW - 1000 }), entry({ createdAt: NOW - 3000 * DAY })]) {
    const b = actrBoost(e, NOW);
    assert.ok(b > 1 && b < 1.5, `${b}`);
  }
  assert.ok(actrBoost(lots, NOW) > actrBoost(entry({}), NOW) && actrBoost(entry({}), NOW) > actrBoost(never, NOW));
  // Nothing else enters: changing the text's date (updatedAt) or being given does not move it.
  assert.equal(actrBoost(entry({ updatedAt: NOW, given: 40 }), NOW), actrBoost(entry({}), NOW));
});

test('search.ts boost follows memoryTuning.prior: the freshness and use of today, or the activation', () => {
  const e = entry({ updatedAt: NOW, hits: 63 });
  const was = memoryTuning.prior;
  try {
    memoryTuning.prior = 'boost';
    assert.ok(Math.abs(boost(e, NOW) - 1.5) < 1e-9, 'fresh and looked up often: 1 + 0.3 + 0.2');
    memoryTuning.prior = 'actr';
    assert.equal(boost(e, NOW), actrBoost(e, NOW));
    assert.notEqual(boost(e, NOW), 1.5);
  } finally {
    memoryTuning.prior = was;
  }
  assert.equal(priorTuning.decay, 0.5, 'ACT-R’s standard decay, not fitted');
});

for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).stack?.split('\n').slice(0, 5).join('\n     ')}`);
  }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
