// Script test for the pull-requests UI's logic (pr-logic.ts): states read from CI words, the status and the verdict of a
// request with their reasons, sizes and ages. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/pr-logic-test.ts && node dist/dev/pr-logic-test.js
import assert from 'node:assert/strict';
import { ageDays, ageShort, barWidth, checkStateOf, countChecks, judge, reviewStateOf, sizeName, statusFrom, statusOf, type PrIn } from './pr-logic';

let passed = 0;
let total = 0;
const test = (name: string, fn: () => void) => {
  total++;
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
};

const none = countChecks([]);
const pr = (o: Partial<PrIn> = {}): PrIn => ({ status: 'open', draft: false, checks: countChecks(['passed', 'passed', 'skipped']), reviews: ['approved'], required: 1, conflicts: false, blockedBy: '', labels: [], ...o });
const keys = (o: Partial<PrIn>) => judge(pr(o)).reasons.map((r) => r.key);

test('checks and reviews as CI systems say them', () => {
  assert.equal(checkStateOf('success'), 'passed');
  assert.equal(checkStateOf('FAILURE'), 'failed');
  assert.equal(checkStateOf('in progress'), 'running');
  assert.equal(checkStateOf('queued'), 'running');
  assert.equal(checkStateOf('neutral'), 'skipped');
  assert.equal(checkStateOf('timed_out'), 'failed');
  assert.equal(checkStateOf(''), null);
  assert.equal(checkStateOf('weird'), null);
  assert.equal(reviewStateOf('APPROVED'), 'approved');
  assert.equal(reviewStateOf('changes requested'), 'changes');
  assert.equal(reviewStateOf('COMMENTED'), 'commented');
  assert.equal(reviewStateOf(undefined), 'pending');
});

test('what the checks add up to: a failure wins, then running, then passed', () => {
  assert.equal(countChecks(['passed', 'failed', 'running']).overall, 'failed');
  assert.equal(countChecks(['passed', 'running']).overall, 'running');
  assert.equal(countChecks(['passed', 'skipped']).overall, 'passed');
  assert.equal(countChecks(['skipped']).overall, 'none');
  assert.equal(countChecks([]).overall, 'none');
  assert.deepEqual(countChecks(['passed', 'passed', 'failed', null]), { passed: 2, failed: 1, running: 0, skipped: 0, overall: 'failed' });
});

test('statuses as agents write them', () => {
  assert.equal(statusOf('Draft'), 'draft');
  assert.equal(statusOf('MERGED'), 'merged');
  assert.equal(statusOf('closed'), 'closed');
  assert.equal(statusOf('changes requested'), 'changes');
  assert.equal(statusOf('approved'), 'approved');
  assert.equal(statusOf('Open'), 'open');
  assert.equal(statusOf('???'), null);
});

test('the status from reviews: changes requested beat approvals; enough approvals approve', () => {
  assert.equal(statusFrom(pr({ reviews: ['approved', 'changes'] })), 'changes');
  assert.equal(statusFrom(pr({ reviews: ['approved'] })), 'approved');
  assert.equal(statusFrom(pr({ reviews: ['commented'] })), 'open');
  assert.equal(statusFrom(pr({ reviews: ['approved'], required: 2 })), 'open');
  assert.equal(statusFrom(pr({ reviews: ['approved', 'approved'], required: 2 })), 'approved');
  assert.equal(statusFrom(pr({ draft: true })), 'draft');
  assert.equal(statusFrom(pr({ status: 'merged' })), 'merged');
  assert.equal(statusFrom(pr({ status: 'approved', reviews: [] })), 'approved');
});

test('ready to merge: approved, checks passed, no conflicts, nothing holding it', () => {
  assert.equal(judge(pr()).verdict, 'ready');
  assert.deepEqual(keys({}), ['ready']);
  // no checks at all is not a failure
  assert.equal(judge(pr({ checks: none })).verdict, 'ready');
});

test('needs work: a failed check, changes requested, a conflict', () => {
  const f = judge(pr({ checks: countChecks(['passed', 'failed', 'failed']) }));
  assert.equal(f.verdict, 'needs-work');
  assert.deepEqual(f.reasons, [{ key: 'checks-failed', n: 2 }]);
  assert.deepEqual(keys({ reviews: ['changes'] }), ['changes']);
  assert.deepEqual(keys({ conflicts: true, checks: countChecks(['failed']) }), ['conflicts', 'checks-failed']);
});

test('waiting: a draft, checks running, no review, too few approvals', () => {
  assert.equal(judge(pr({ draft: true })).verdict, 'waiting');
  assert.ok(keys({ draft: true }).includes('draft'));
  assert.deepEqual(keys({ checks: countChecks(['passed', 'running']), reviews: ['approved'] }), ['checks-running']);
  assert.deepEqual(keys({ reviews: [] }), ['no-review']);
  assert.deepEqual(judge(pr({ reviews: ['approved'], required: 2 })).reasons, [{ key: 'more-approvals', n: 1 }]);
  assert.equal(judge(pr({ reviews: ['commented'] })).verdict, 'waiting');
  // running checks hide behind a failure: the failure is what to fix
  assert.equal(judge(pr({ checks: countChecks(['failed', 'running']) })).verdict, 'needs-work');
});

test('blocked: a flag, or a hold label; it beats the rest', () => {
  assert.equal(judge(pr({ blockedBy: 'Waiting for #1204' })).verdict, 'blocked');
  assert.deepEqual(keys({ labels: ['do not merge'] }), ['blocked-label']);
  assert.equal(judge(pr({ labels: ['on hold'] })).verdict, 'blocked');
  assert.equal(judge(pr({ labels: ['WIP'] })).verdict, 'blocked');
  assert.equal(judge(pr({ labels: ['bug', 'blocked'] })).verdict, 'blocked');
  assert.equal(judge(pr({ labels: ['blockchain', 'holdout'] })).verdict, 'ready');
  const both = judge(pr({ blockedBy: 'x', checks: countChecks(['failed']) }));
  assert.deepEqual(both.reasons.map((r) => r.key), ['blocked', 'checks-failed']);
});

test('merged and closed are done', () => {
  assert.deepEqual(judge(pr({ status: 'merged' })), { verdict: 'done', reasons: [{ key: 'merged' }] });
  assert.equal(judge(pr({ status: 'closed', checks: countChecks(['failed']) })).verdict, 'done');
});

test('size names, bar widths on a log scale, and ages', () => {
  assert.equal(sizeName(0), 'XS');
  assert.equal(sizeName(9), 'XS');
  assert.equal(sizeName(10), 'S');
  assert.equal(sizeName(249), 'M');
  assert.equal(sizeName(250), 'L');
  assert.equal(sizeName(999), 'L');
  assert.equal(sizeName(1000), 'XL');
  assert.equal(sizeName(5000), 'XL');
  assert.equal(barWidth(0, 100), 0);
  assert.equal(barWidth(100, 100), 1);
  assert.ok(barWidth(10, 1000) > 0.3 && barWidth(10, 1000) < 0.5);
  assert.ok(barWidth(1, 100000) >= 0.06);
  assert.equal(ageDays(Date.UTC(2026, 10, 24), Date.UTC(2026, 10, 24, 18)), 0);
  assert.equal(ageDays(Date.UTC(2026, 10, 24), Date.UTC(2026, 11, 3)), 9);
  assert.equal(ageDays(Date.UTC(2026, 11, 3), Date.UTC(2026, 10, 24)), 0);
  assert.deepEqual(ageShort(3), { n: 3, unit: 'd' });
  assert.deepEqual(ageShort(20), { n: 2, unit: 'w' });
  assert.deepEqual(ageShort(95), { n: 3, unit: 'mo' });
  assert.deepEqual(ageShort(800), { n: 2, unit: 'y' });
});

console.log(`${passed}/${total} passed`);
