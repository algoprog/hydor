// The app in use leaves the agent checks' sessions out of its own: a transcript whose working folder is inside a scratch folder of
// the checks is not listed, whatever program wrote it, and a folder of a person's is never taken for one.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/indexer/check-scratch-test.ts
//   DATA_DIR=/tmp/hydor-test-check-scratch node dist/dev/check-scratch-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CHECK_ROOT_PREFIX, isCheckScratchPath } from '../../shared/check-scratch.ts';
import { codexRolloutCwd, isCheckRollout, isCheckRow, isCheckScratchProjectDir, ownsCheckScratch } from './check-scratch.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-check-scratch-test-'));
const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

test('a folder is a run’s by the name a run gives it: the prefix and six letters or digits, as one folder name', () => {
  const root = fs.mkdtempSync(path.join(tmp, CHECK_ROOT_PREFIX));
  assert.equal(isCheckScratchPath(root), true);
  assert.equal(isCheckScratchPath(path.join(root, 'work', 'claude')), true);
  assert.equal(isCheckScratchPath(path.join(root, 'data', 'probe')), true);
  // What is no run’s: a person’s folders, and names that only look like it.
  for (const p of ['/home/chris/projects/agent-checks', '/home/chris/hydor-agent-checks', '/home/chris/hydor-agent-checks-notes', '/home/chris/hydor-agent-checks-AbC12', '/home/chris/hydor-agent-checks-AbC1234/work', '/tmp/hydor-bench-agents-AbC123/scratch', '', 'C:\\Users\\me\\Documents'])
    assert.equal(isCheckScratchPath(p), false, p);
  assert.equal(isCheckScratchPath('C:\\Temp\\hydor-agent-checks-Zz9aB1\\work\\codex'), true);
  assert.equal(isCheckScratchPath(null), false);
});

test('Claude Code’s project folder name is the path with its dashes: a run’s is told by the same name, never by a part of one', () => {
  assert.equal(isCheckScratchProjectDir('-tmp-hydor-agent-checks-AbC123-work-claude'), true);
  assert.equal(isCheckScratchProjectDir('-tmp-hydor-agent-checks-AbC123-data-probe'), true);
  assert.equal(isCheckScratchProjectDir('-tmp-hydor-agent-checks-AbC123'), true);
  for (const d of ['-home-chris-project', '-home-chris-hydor-agent-checks', '-home-chris-hydor-agent-checks-notes-v2', '-tmp-hydor-agent-checks-AbC1234-work', '-tmp-hydor-bench-agents-H4aqb2-scratch-work-claude'])
    assert.equal(isCheckScratchProjectDir(d), false, d);
});

test('a Codex rollout is a run’s by the folder its first line names, read once', () => {
  const root = path.join(tmp, `${CHECK_ROOT_PREFIX}Q1w2E3`);
  const mine = path.join(tmp, 'rollout-2026-12-08T09-23-03-aaaa.jsonl');
  const yours = path.join(tmp, 'rollout-2026-12-08T09-23-04-bbbb.jsonl');
  const early = path.join(tmp, 'rollout-2026-12-08T09-23-05-cccc.jsonl');
  const head = (cwd: string) => JSON.stringify({ timestamp: 't', type: 'session_meta', payload: { id: 'x', timestamp: 't', cwd, originator: 'o', instructions: 'y'.repeat(3000) } });
  fs.writeFileSync(mine, `${head(path.join(root, 'work', 'codex'))}\n{"cwd":"/home/chris/project"}\n`);
  fs.writeFileSync(yours, `${head('/home/chris/project')}\n`);
  fs.writeFileSync(early, '');
  assert.equal(codexRolloutCwd(mine), path.join(root, 'work', 'codex'));
  assert.equal(isCheckRollout(mine), true);
  assert.equal(isCheckRollout(yours), false);
  // Its first line is not written yet: not decided (not hidden), and decided once it is.
  assert.equal(isCheckRollout(early), false);
  fs.writeFileSync(early, `${head(path.join(root, 'work', 'codex'))}\n`);
  assert.equal(isCheckRollout(early), true);
  assert.equal(isCheckRollout(path.join(tmp, 'no-such-file.jsonl')), false);
});

test('an index row is a run’s by the folder it worked in, or by its Claude Code project folder; a person’s own rows are not', () => {
  const root = path.join(tmp, `${CHECK_ROOT_PREFIX}Zx9Qw2`);
  assert.equal(isCheckRow({ path: '/home/u/.codex/sessions/2026/12/08/rollout-x.jsonl', cwd: path.join(root, 'work', 'codex') }), true);
  assert.equal(isCheckRow({ path: `/home/u/.claude/projects/-tmp-${CHECK_ROOT_PREFIX}Zx9Qw2-work-claude/a.jsonl`, cwd: null }), true);
  assert.equal(isCheckRow({ path: '/home/u/.codex/sessions/2026/12/08/rollout-y.jsonl', cwd: '/home/u/code/shop' }), false);
  assert.equal(isCheckRow({ path: '/home/u/.claude/projects/-home-u-hydor-agent-checks-notes/b.jsonl', cwd: '/home/u/hydor-agent-checks-notes' }), false);
  assert.equal(isCheckRow({ path: '/home/u/.claude/projects/-tmp/c.jsonl', cwd: '/tmp' }), false);
});

test('the scratch app itself, whose data is inside a run’s folder, shows what its programs write', () => {
  assert.equal(ownsCheckScratch(path.join(tmp, `${CHECK_ROOT_PREFIX}AbC123`, 'data', 'hydor.db')), true);
  assert.equal(ownsCheckScratch('/home/chris/.web-agent/web-agent.db'), false);
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
}
console.log(`${passed}/${tests.length} passed`);
fs.rmSync(tmp, { recursive: true, force: true });
