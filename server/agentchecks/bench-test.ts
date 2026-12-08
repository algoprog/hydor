// The whole agent check against stand-in programs (server/agentchecks/standins): one that passes everything (Claude Code, Custom),
// ones that fail some checks, one that says it cannot, ones that hang, one that is not installed, with a scratch Hydor started for
// the run as it is for real, and then `npm run bench:agents` itself. No model is called and no account is used. It builds the app's
// server into dist/test-agentchecks-server first (about half a minute), and takes it away again.
// Build and run with a scratch data folder and home:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agentchecks/bench-test.ts
//   DATA_DIR=/tmp/hydor-test-bench HOME=/tmp/hydor-test-bench-home node dist/dev/bench-test.js
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { CHECKS, differencesOf, type CheckId, type CheckProgram } from '../../shared/agent-checks.ts';
import { APP_ROOT, config } from '../config.ts';
import { runChecks } from './run.ts';
import { makeStandins, startModels, type Scenarios } from './standins/index.ts';

const exec = promisify(execFile);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-bench-test-'));
const server = path.join(APP_ROOT, 'dist', 'test-agentchecks-server');
const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);

const build = (...entry: string[]) => execFileSync(process.execPath, ['scripts/build-server.mjs', ...entry], { cwd: APP_ROOT, env: { ...process.env, OUTDIR: server }, stdio: 'pipe', timeout: 5 * 60_000 });
const alive = (needle: string) => execFileSync('ps', ['-axo', 'args='], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).split('\n').filter((l) => l.includes(needle));
const tiers = { console: { quick: { model: 'endpoint/standin/standin-mini' }, standard: { model: 'endpoint/standin/standin-pro' } } };
const limits = { startMs: 20_000, turnMs: 15_000, programMs: 120_000 };

const SCENARIOS: Scenarios = {
  claude: {},
  codex: { fail: ['usage'] },
  gemini: { lack: ['image'] },
  opencode: { fail: ['tool', 'resume'] },
  grok: { lack: ['resume'] },
  antigravity: { hang: 'turn' },
  qwen: 'missing',
  goose: { fail: ['model'] },
  kimi: { hang: 'start' },
  auggie: { fail: ['stop'] },
  custom: {},
};

test('a run over stand-ins: what passes, what fails, what is not there, what hangs, what is not installed', async () => {
  const dir = path.join(tmp, 'a');
  const st = makeStandins(path.join(dir, 'standins'), SCENARIOS);
  const models = await startModels(path.join(dir, 'models'), {});
  const root = path.join(dir, 'scratch');
  const seen: string[] = [];
  try {
    const r = await runChecks({ env: st.env, commands: st.commands, prepare: models.prepare, tiers, limits, server, root, onProgress: (p) => void (p.check && seen.push(`${p.program}/${p.check}`)) });
    const by = Object.fromEntries(r.programs.map((p) => [p.id, p]));
    const outcome = (id: CheckProgram, c: CheckId) => by[id].checks[c]?.outcome;
    // The programs that work do everything their declaration says.
    for (const id of ['claude', 'custom'] as const) for (const c of CHECKS) assert.equal(outcome(id, c.id), 'pass', `${id}/${c.id}: ${by[id].checks[c.id]?.note}`);
    assert.equal(by.claude.version, '2.1.99');
    assert.equal(by.claude.model, 'haiku');
    assert.equal(by.claude.effort, 'low');
    assert.ok((by.claude.tokens?.in ?? 0) > 0 && (by.claude.tokens?.out ?? 0) > 0, 'claude’s usage was read from its turns');
    assert.equal(by.custom.model, 'endpoint/standin/standin-mini');
    // Where Hydor offers no fork, it is not tried as a failure.
    assert.equal(outcome('gemini', 'fork'), 'unsupported');
    // The ones that cannot, say so, and that is no difference.
    assert.equal(outcome('gemini', 'image'), 'unsupported');
    assert.equal(outcome('grok', 'resume'), 'unsupported');
    // Each failure is found by looking at what happened, with a note.
    assert.equal(outcome('opencode', 'tool'), 'fail');
    assert.match(by.opencode.checks.tool!.note ?? '', /did not call the tool/);
    assert.equal(outcome('opencode', 'resume'), 'fail');
    assert.equal(outcome('codex', 'usage'), 'fail');
    assert.equal(outcome('goose', 'model'), 'fail');
    assert.equal(outcome('auggie', 'stop'), 'fail');
    // A program that never answers fails its start, and what needs it is skipped.
    for (const id of ['antigravity', 'kimi'] as const) {
      assert.equal(outcome(id, 'start'), 'fail', id);
      assert.equal(outcome(id, 'tool'), 'skipped', id);
      assert.equal(outcome(id, 'effort'), 'skipped', id);
    }
    assert.equal(by.qwen.state, 'not-installed');
    assert.deepEqual(by.qwen.checks, {});
    // The differences are those of the table, and a run finds them again from its results.
    const got = r.differences.map((d) => `${d.program}/${d.check}/${d.kind}`).sort();
    assert.deepEqual(got, ['antigravity/start/broken', 'auggie/stop/broken', 'codex/usage/broken', 'goose/model/broken', 'kimi/start/broken', 'opencode/resume/broken', 'opencode/tool/broken']);
    assert.deepEqual(differencesOf(r.programs), r.differences);
    assert.ok(seen.includes('claude/fork') && seen.includes('gemini/stop'), 'progress named the checks');
    assert.ok(r.endedAt && r.endedAt >= r.startedAt && !r.stopped);
  } finally {
    models.stop();
  }
  // Nothing of the run is left: no process of it, no folder, nothing in the programs’ own histories.
  assert.deepEqual(alive(root), [], 'no process of the scratch app is left');
  assert.deepEqual(alive(st.dir), [], 'no stand-in program is left');
  assert.equal(fs.existsSync(root), false);
  const projects = fs.existsSync(config.claudeProjectsDir) ? fs.readdirSync(config.claudeProjectsDir).filter((d) => d.includes(root.replace(/[^a-zA-Z0-9]/g, '-'))) : [];
  assert.deepEqual(projects, []);
});

test('a run that is stopped ends the programs and says it was stopped', async () => {
  const dir = path.join(tmp, 'b');
  const st = makeStandins(path.join(dir, 'standins'), { gemini: {} }, ['gemini']);
  const root = path.join(dir, 'scratch');
  const ctrl = new AbortController();
  const r = await runChecks({ only: ['gemini'], env: st.env, commands: st.commands, limits, server, root, signal: ctrl.signal, onProgress: (p) => p.check === 'tool' && ctrl.abort() });
  assert.equal(r.stopped, true);
  assert.notEqual(r.programs[0]?.checks.effort?.outcome, 'pass');
  assert.deepEqual(alive(root), []);
  assert.equal(fs.existsSync(root), false);
});

test('npm run bench:agents: shows the cost first, asks, runs on stand-ins, marks the differences and exits 1', async () => {
  build('server/agentchecks/bench-agents.ts');
  const cli = path.join(server, 'bench-agents.js');
  const env = { ...process.env, DATA_DIR: path.join(tmp, 'cli-data'), HOME: path.join(tmp, 'cli-home') };
  const base = ['--demo', 'mixed', '--server', server, '--turn', '15'];
  const args = [...base, '--only', 'claude,opencode,qwen'];
  // Without a yes and without a terminal it only shows the estimate.
  const asked = await exec(process.execPath, [cli, ...args], { env }).then(() => ({ code: 0, out: '' }), (e) => ({ code: e.code as number, out: String(e.stdout) }));
  assert.equal(asked.code, 2);
  assert.match(asked.out, /about 28 model calls/);
  assert.match(asked.out, /Qwen Code\s+not installed/);
  assert.doesNotMatch(asked.out, /Program\s+start/);
  const ran = await exec(process.execPath, [cli, ...args, '--yes'], { env, maxBuffer: 10_000_000 }).then(() => ({ code: 0, out: '' }), (e) => ({ code: e.code as number, out: String(e.stdout) }));
  assert.equal(ran.code, 1, ran.out);
  assert.match(ran.out, /Claude Code\s+✓\s+✓\s+✓\s+✓\s+✓\s+✓\s+✓\s+✓\s+✓\s+✓\s+✓\s*\n/);
  assert.match(ran.out, /OpenCode\s+✓\s+✗!/);
  assert.match(ran.out, /Qwen Code\s+not installed/);
  assert.match(ran.out, /2 differences from what Hydor expects/);
  assert.match(ran.out, /OpenCode: “Hydor’s tool” did not work/);
  const json = await exec(process.execPath, [cli, ...base, '--only', 'gemini', '--yes', '--json'], { env, maxBuffer: 10_000_000 }).then((r) => r.stdout, (e) => String(e.stdout));
  const parsed = JSON.parse(json.slice(json.indexOf('{\n  "id"')));
  assert.equal(parsed.trigger, 'cli');
  assert.equal(parsed.programs[0].id, 'gemini');
  const bad = await exec(process.execPath, [cli, '--only', 'nope'], { env }).then(() => 0, (e) => e.code as number);
  assert.equal(bad, 2);
});

fs.rmSync(server, { recursive: true, force: true });
build();
let passed = 0;
try {
  for (const [name, fn] of tests) {
    try {
      await fn();
      passed++;
    } catch (e) {
      console.error(`FAIL ${name}\n${(e as Error).stack}`);
      process.exitCode = 1;
    }
  }
} finally {
  console.log(`${passed}/${tests.length} passed`);
  fs.rmSync(server, { recursive: true, force: true });
  fs.rmSync(tmp, { recursive: true, force: true });
}
