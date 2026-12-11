// Script tests for shared/receipt.ts: the checks of one turn (the last result of each kind after the last edit, stale when
// files were edited after the last check), and the words of the sidebar's Done line and the row under the reply.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs shared/receipt-test.ts
//   DATA_DIR=/tmp/hydor-test-receipt node dist/dev/receipt-test.js
import assert from 'node:assert/strict';
import { checksPhrase, gitPhrase, receiptParts, turnChecks } from './receipt.ts';
import type { TimelineItem, ToolInfo } from './types.ts';

let passed = 0;
let failed = 0;
const test = (name: string, fn: () => void) => {
  try {
    fn();
    passed++;
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n  ${String((e as Error).message).split('\n').slice(0, 8).join('\n  ')}`);
  }
};

let seq = 0;
const tool = (t: Partial<ToolInfo> & { title: string }): TimelineItem => ({ id: `i${++seq}`, seq, kind: 'tool', tool: { name: 'Bash', category: 'command', status: 'ok', ...t } });
const cmd = (title: string, output: string, exitCode = 0) => tool({ title, output, exitCode, status: exitCode ? 'error' : 'ok' });
const edit = (path = 'a.ts') => tool({ name: 'Edit', category: 'edit', title: path, files: [{ path, op: 'edit', added: 1, removed: 0 }] });

const PASS = '12 passed, 0 failed\n';
const FAIL = 'FAIL one\nFAIL two\n10 passed, 2 failed\n';
const TSC_FAIL = "a.ts(1,1): error TS2304: Cannot find name 'q'.\nFound 1 error in a.ts:1\n";

test('a turn that ran nothing has no checks', () => {
  assert.deepEqual(turnChecks([edit(), cmd('ls', 'a\n')]), { checks: [], stale: false });
  assert.equal(turnChecks([edit(), cmd('ls', 'a\n')]).target, undefined);
});
test('checks after the last edit are the result', () => {
  const t = [edit(), cmd('npm test', FAIL, 1), edit(), cmd('node dist/dev/x-test.js', PASS)];
  const r = turnChecks(t);
  assert.equal(r.stale, false);
  assert.equal(r.checks.length, 1);
  assert.equal(r.checks[0].kind, 'tests');
  assert.equal(r.checks[0].ok, true);
  assert.equal(r.checks[0].id, t[3].id);
});
test('the last result of each kind, in the order they ran', () => {
  const t = [edit(), cmd('npm test', FAIL, 1), cmd('npx tsc --noEmit', TSC_FAIL, 2), cmd('npm test', PASS)];
  const r = turnChecks(t);
  assert.deepEqual(
    r.checks.map((c) => [c.kind, c.ok]),
    [
      ['types', false],
      ['tests', true],
    ],
  );
  // it points at the one that failed
  assert.equal(r.target, t[2].id);
});
test('edits after the last check make it stale', () => {
  const first = cmd('npm test', PASS);
  const r = turnChecks([first, edit()]);
  assert.deepEqual(r, { checks: [], stale: true, target: first.id });
  // a failed or declined edit changed nothing
  const t = tool({ name: 'Edit', category: 'edit', title: 'a.ts', status: 'error', files: [{ path: 'a.ts', op: 'edit', added: 1, removed: 0 }] });
  assert.equal(turnChecks([cmd('npm test', PASS), t]).stale, false);
});
test('a check that also changed files counts, and the turn does not crash', () => {
  // a command that wrote files and ran the tests (the edit and the check are the same step)
  const both = tool({ title: 'npm run format && npm test', output: PASS, exitCode: 0, files: [{ path: 'a.ts', op: 'edit', added: 1, removed: 1 }] });
  const r = turnChecks([edit(), both]);
  assert.equal(r.stale, false);
  assert.deepEqual(r.checks.map((c) => [c.kind, c.ok]), [['tests', true]]);
  assert.equal(r.target, both.id);
});
test('a turn that edited nothing keeps all its checks', () => {
  const r = turnChecks([cmd('npm test', FAIL, 1), cmd('npm run lint', '', 0)]);
  assert.deepEqual(
    r.checks.map((c) => [c.kind, c.ok]),
    [
      ['tests', false],
      ['lint', true],
    ],
  );
});
test('a command still running or in the background is no result', () => {
  const running = tool({ title: 'npm test', status: 'running', liveOutput: '3 passed' });
  const bg = tool({ title: 'npm test', background: true, output: 'started', exitCode: 0 });
  assert.deepEqual(turnChecks([running, bg]), { checks: [], stale: false });
});

test('checks words', () => {
  assert.equal(checksPhrase(undefined), null);
  assert.equal(checksPhrase([]), null);
  assert.deepEqual(checksPhrase([{ kind: 'tests', ok: true, passed: 3 }]), { text: 'checks pass', tone: 'ok' });
  assert.deepEqual(checksPhrase([{ kind: 'tests', ok: false, failed: 2 }]), { text: '2 tests failing', tone: 'warn' });
  assert.deepEqual(checksPhrase([{ kind: 'tests', ok: false, failed: 1 }]), { text: '1 test failing', tone: 'warn' });
  assert.deepEqual(checksPhrase([{ kind: 'types', ok: false, errors: 3 }]), { text: '3 type errors', tone: 'warn' });
  assert.deepEqual(checksPhrase([{ kind: 'lint', ok: false }]), { text: 'lint errors', tone: 'warn' });
  assert.deepEqual(checksPhrase([{ kind: 'build', ok: false }]), { text: 'build failing', tone: 'warn' });
  assert.deepEqual(
    checksPhrase([
      { kind: 'types', ok: false, errors: 1 },
      { kind: 'tests', ok: false, failed: 4 },
    ]),
    { text: '4 tests failing', tone: 'warn' },
  );
  assert.deepEqual(checksPhrase([], true), { text: 'checks not re-run', tone: 'warn' });
});
test('git words', () => {
  assert.equal(gitPhrase(undefined), null);
  assert.deepEqual(gitPhrase({ uncommitted: 2, commits: 0 }), { text: 'not committed', tone: 'warn' });
  assert.deepEqual(gitPhrase({ uncommitted: 2, commits: 1, pushed: false }), { text: 'not committed', tone: 'warn' });
  assert.deepEqual(gitPhrase({ uncommitted: 0, commits: 2, pushed: false }), { text: '2 commits · not pushed', tone: 'warn' });
  assert.deepEqual(gitPhrase({ uncommitted: 0, commits: 1, pushed: false }), { text: '1 commit · not pushed', tone: 'warn' });
  assert.deepEqual(gitPhrase({ uncommitted: 0, commits: 1, pushed: true }), { text: 'pushed', tone: 'ok' });
  assert.deepEqual(gitPhrase({ uncommitted: 0, commits: 1 }), { text: 'committed', tone: 'ok' });
  assert.equal(gitPhrase({ uncommitted: 0, commits: 0 }), null);
});
test('the parts of the Done line', () => {
  assert.deepEqual(receiptParts(undefined), []);
  assert.deepEqual(receiptParts({ at: 1, made: 0, changed: 0, checks: [] }), []);
  assert.deepEqual(
    receiptParts({ at: 1, made: 1, changed: 2, checks: [{ kind: 'tests', ok: true }], git: { uncommitted: 3, commits: 0 } }).map((p) => p.text),
    ['checks pass', 'not committed'],
  );
  assert.deepEqual(receiptParts({ at: 1, made: 0, changed: 2, checks: [{ kind: 'tests', ok: true }] }).map((p) => p.text), ['2 files', 'checks pass']);
  assert.deepEqual(receiptParts({ at: 1, made: 1, changed: 0, checks: [], stale: true }).map((p) => p.text), ['1 file', 'checks not re-run']);
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
