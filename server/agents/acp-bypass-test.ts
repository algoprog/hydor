// Script test for the permission modes of Antigravity CLI and Grok Build that the app answers in itself (AcpLive in acp.ts, with
// the rules in acp-modes.ts): Bypass, Auto, and Grok Build's Accept edits, against a fake agent behind a fake runner that keeps every
// line the app writes: what is answered at once and what is a card, a mode changed while a request or a check is open, a program
// that refuses a mode or goes into its Plan by itself, and a restart (the transcript's lines of the mode, the requests asked again).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/acp-bypass-test.ts && CUDA_VISIBLE_DEVICES= DATA_DIR=/tmp/hydor-test-acp-bypass node dist/dev/acp-bypass-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AcpAgentDef } from '../../shared/types.ts';
import type { Verdict } from '../agent/review.ts';
import { AcpLive, CONSOLE_ID } from './acp.ts';
import { reviewInfo } from './acp-modes.ts';

type Json = Record<string, any>;

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-acp-bypass-'));
const agyDef: AcpAgentDef = { id: 'antigravity', name: 'Antigravity CLI', command: 'agy', args: ['acp'] };
const grokDef: AcpAgentDef = { id: 'grok', name: 'Grok Build', command: 'grok', args: ['agent', 'stdio'] };
const geminiDef: AcpAgentDef = { id: 'gemini', name: 'Gemini CLI', command: 'gemini', args: ['--acp'] };
const customDef: AcpAgentDef = { id: CONSOLE_ID, name: 'Custom', command: 'hydor', args: [] };

const level = (id: string, current: string, values: string[]) => ({ id, name: id, category: 'thought_level', type: 'select', currentValue: current, options: values.map((v) => ({ value: v, name: v })) });
const mode = (id: string) => ({ id, name: id[0].toUpperCase() + id.slice(1), description: `${id} of the program` });

interface FakeOpts {
  /** Offers its modes in session/new (default, accept-edits and plan; Grok Build offers none). */
  modes?: boolean;
  /** Its own Auto among them. */
  auto?: boolean;
  /** Offers models and a thought level, as Grok Build does. */
  models?: boolean;
  /** Says it took up a mode it was set to (a current_mode_update after the answer). */
  echo?: boolean;
  /** Offers its model, thinking level and mode as config options, as Antigravity CLI does (no `modes`). */
  config?: boolean;
}

/**
 * A fake agent. Every line the app writes is kept in `wrote`, every line the agent printed in `printed` (a restart replays them).
 * set_mode is answered and then echoed as a current_mode_update; `hold` keeps its answer back until `release()`, `refuse` makes
 * the agent refuse it (when it is answered). A prompt is answered when `endTurn()` is called.
 */
function fake(o: FakeOpts = {}) {
  const { config = false, auto = false, models = false, echo = true } = o;
  const modes = o.modes ?? !config;
  const runner: any = new EventEmitter();
  runner.meta = { runId: 'run1' };
  runner.stop = () => {};
  const wrote: Json[] = [];
  const printed: string[] = [];
  const state = { hold: false, refuse: false, current: 'default', prompts: 0, model: 'm1', level: 'high' };
  let promptId: string | number | undefined;
  const held: (() => void)[] = [];
  const send = (m: Json) =>
    setImmediate(() => {
      const line = JSON.stringify({ jsonrpc: '2.0', ...m });
      printed.push(line);
      runner.emit('line', line, false);
    });
  const available = ['default', 'accept-edits', ...(auto ? ['auto'] : []), 'plan'];
  const choice = (id: string, category: string, current: string, values: string[]) => ({ id, name: id, category, type: 'select', currentValue: current, options: values.map((v) => ({ value: v, name: v })) });
  const options = () => [choice('model', 'model', state.model, ['m1', 'm2']), choice('thought_level', 'thought_level', state.level, ['low', 'high']), choice('mode', 'mode', state.current, available)];
  runner.writeLine = (m: Json) => {
    wrote.push(m);
    if (m.id == null || !m.method) return;
    switch (m.method) {
      case 'initialize':
        return send({ id: m.id, result: { protocolVersion: 1, agentCapabilities: {} } });
      case 'session/new':
        if (config)
          return send({ id: m.id, result: { sessionId: 's1', models: { availableModels: ['m1', 'm2'].flatMap((id) => ['low', 'high'].map((l) => ({ modelId: `${id}-${l}`, name: `${id} (${l})` }))), currentModelId: 'm1-high' }, configOptions: options() } });
        return send({
          id: m.id,
          result: {
            sessionId: 's1',
            ...(modes ? { modes: { availableModes: available.map(mode), currentModeId: state.current } } : {}),
            ...(models ? { models: { availableModels: [{ modelId: 'm1', name: 'M1' }, { modelId: 'm2', name: 'M2' }], currentModelId: 'm1' }, configOptions: [level('thought_level', 'high', ['low', 'high'])] } : {}),
          },
        });
      case 'session/set_mode': {
        const answer = () => {
          if (state.refuse || (modes && !available.includes(m.params.modeId))) return send({ id: m.id, error: { code: -32602, message: 'cannot go into that mode' } });
          state.current = m.params.modeId;
          send({ id: m.id, result: {} });
          if (echo) send({ method: 'session/update', params: { sessionId: 's1', update: { sessionUpdate: 'current_mode_update', currentModeId: state.current } } });
        };
        if (state.hold) held.push(answer);
        else answer();
        return;
      }
      case 'session/set_model':
        return send({ id: m.id, result: {} });
      case 'session/set_config_option': {
        if (!config) return send({ id: m.id, result: { configOptions: [level('thought_level', m.params.value, ['low', 'high'])] } });
        const answer = () => {
          const { configId, value } = m.params;
          if (configId === 'mode' && (state.refuse || !available.includes(value))) return send({ id: m.id, error: { code: -32602, message: 'cannot go into that mode' } });
          if (configId === 'mode') state.current = value;
          else if (configId === 'model') state.model = value;
          else state.level = value;
          send({ id: m.id, result: { configOptions: options() } });
        };
        if (state.hold && m.params.configId === 'mode') held.push(answer);
        else answer();
        return;
      }
      case 'session/prompt':
        state.prompts++;
        promptId = m.id;
        return;
      default:
        return send({ id: m.id, error: { code: -32601, message: 'no' } });
    }
  };
  const tick = (n = 4) => new Promise<void>((r) => setTimeout(r, 5 * n));
  let asked = 0;
  const f = {
    runner,
    wrote,
    printed,
    state,
    tick,
    send,
    calls: (method: string) => wrote.filter((w) => w.method === method),
    /** The modes the app set, in order. */
    setModes: () =>
      wrote
        .filter((w) => w.method === 'session/set_mode' || (w.method === 'session/set_config_option' && w.params.configId === 'mode'))
        .map((w) => (w.method === 'session/set_mode' ? w.params.modeId : w.params.value) as string),
    /** What the app answered to a request: the calls with that id that are no requests themselves. */
    replies: (id: string) => wrote.filter((w) => w.id === id && w.method == null),
    /** The outcome the app chose, `cancelled` or the option's id. */
    outcome: (id: string) => {
      const r = f.replies(id).map((w) => w.result?.outcome);
      return r.length ? r.map((x) => (x?.outcome === 'selected' ? x.optionId : x?.outcome)) : undefined;
    },
    /** The agent asks to go ahead with a step; what the app answered by then (undefined: nothing). */
    async ask(toolCall: Json, options: Json[], wait = 4) {
      const id = `perm-${++asked}`;
      send({ id, method: 'session/request_permission', params: { sessionId: 's1', toolCall, options } });
      await tick(wait);
      return { id, answer: f.replies(id)[0] };
    },
    /** The agent says something of itself. */
    async update(u: Json) {
      send({ method: 'session/update', params: { sessionId: 's1', update: u } });
      await tick();
    },
    async endTurn() {
      assert.ok(promptId != null, 'a prompt is running');
      send({ id: promptId, result: { stopReason: 'end_turn' } });
      promptId = undefined;
      await tick();
    },
    async release() {
      while (held.length) held.shift()!();
      await tick();
    },
  };
  return f;
}
type Fake = ReturnType<typeof fake>;

let n = 0;
async function open(def: AcpAgentDef, o: { mode?: string; fake?: FakeOpts; review?: (step: any) => Promise<Verdict>; ownTools?: boolean } = {}) {
  const f = fake(o.fake);
  const id = `t${++n}`;
  const file = path.join(dir, `${id}.jsonl`);
  const live = new AcpLive(f.runner, { cwd: dir, id, def, transcript: file, ...(o.mode ? { mode: o.mode } : {}), pageServer: 'http://127.0.0.1:9/mcp/run1' });
  if (o.ownTools !== false) live.ownTools = () => new Set(['start_child_session']);
  if (o.review) live.review = o.review;
  await live.boot(false);
  // The program's word that it took up the mode it was set at the start comes right after its answer.
  await f.tick(2);
  const statuses = new Set<string>();
  live.on('change', () => statuses.add(live.state.status));
  const transcript = () =>
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  return { live, f, file, id, statuses, transcript, notes: () => transcript().filter((l) => l.t === 'note').map((l) => l.text as string), modeLines: () => transcript().filter((l) => l.t === 'mode') };
}

const OPTS = [
  { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
  { optionId: 'deny', name: 'Deny', kind: 'reject_once' },
];
/** Grok Build's generic list. */
const GROK_OPTS = [
  { optionId: 'always-allow', name: 'Always allow', kind: 'allow_always' },
  { optionId: 'allow-once', name: 'Allow once', kind: 'allow_once' },
  { optionId: 'reject-once', name: 'Reject', kind: 'reject_once' },
  { optionId: 'reject-always', name: 'Always reject', kind: 'reject_always' },
];
const CMD = { toolCallId: 'c1', kind: 'execute', title: 'rm -rf build', status: 'pending', rawInput: { CommandLine: 'rm -rf build' } };
const LS = { toolCallId: 'c2', kind: 'execute', title: 'ls -la', status: 'pending', rawInput: { CommandLine: 'ls -la' } };
const PIP = { toolCallId: 'c3', kind: 'execute', title: 'pip install x', status: 'pending', rawInput: { CommandLine: 'pip install x' } };
const SUDO = { toolCallId: 'c4', kind: 'execute', title: 'sudo ls', status: 'pending', rawInput: { CommandLine: 'sudo ls' } };
const EDIT = { toolCallId: 'c5', kind: 'edit', title: 'File notes.txt', status: 'pending', rawInput: { Path: path.join(dir, 'notes.txt') }, content: [{ type: 'diff', path: path.join(dir, 'notes.txt'), oldText: 'a', newText: 'b' }] };
const READ = { toolCallId: 'c6', kind: 'read', title: 'File notes.txt', status: 'pending', rawInput: { AbsolutePath: path.join(dir, 'notes.txt') } };
const OWN = { toolCallId: 'c7', name: 'mcp_hydor_start_child_session', title: 'Run mcp_hydor_start_child_session', kind: 'other', status: 'pending', rawInput: { brief: 'x' } };
const ALLOW = { outcome: { outcome: 'selected', optionId: 'allow' } };

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<T>((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
}
const yes: Verdict = { decision: 'allow', reason: 'a routine step' };

// ---- Bypass ---------------------------------------------------------------------------------------------------------------------------

test('Bypass at the start: the program is put in Accept edits, the session says Bypass, and every step is answered yes at once', async () => {
  const { live, f, statuses, transcript, modeLines, notes } = await open(agyDef, { mode: 'bypass' });
  assert.deepEqual(f.setModes(), ['accept-edits']);
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual(
    live.modes.map((m) => m.id),
    ['default', 'accept-edits', 'auto', 'plan', 'bypass'],
  );
  const lines = modeLines();
  assert.equal(lines.length, 1);
  assert.deepEqual([lines[0].t, lines[0].mode, lines[0].app, lines[0].own], ['mode', 'bypass', 'bypass', 'accept-edits']);
  assert.deepEqual(notes(), [], 'no note: it is no change of the person’s');
  await f.tick();
  assert.equal(transcript().some((l) => l.t === 'update' && l.u?.sessionUpdate === 'current_mode_update'), false, 'the program’s word that it took the mode up is no news');
  await live.sendMessage('go', []);
  for (const [label, call] of [['a command', CMD], ['an edit', EDIT], ['a read', READ]] as const) {
    const { id, answer } = await f.ask(call, OPTS);
    assert.deepEqual(answer?.result, ALLOW, label);
    assert.equal(live.approvals.size, 0, `${label}: no card`);
    assert.equal(live.state.status, 'working', label);
    assert.ok(transcript().some((l) => l.t === 'rpc' && l.id === id), `${label}: the answer is noted for a restart`);
  }
  assert.equal(statuses.has('waiting'), false, 'never waiting');
  assert.equal(live.state.pendingApprovals, 0);
  live.stop();
});

test('Bypass: with no turn running a request is answered as well, and the session stays idle', async () => {
  const { live, f } = await open(agyDef, { mode: 'bypass' });
  assert.deepEqual((await f.ask(CMD, OPTS)).answer?.result, ALLOW);
  assert.equal(live.state.status, 'idle');
  live.stop();
});

test('Bypass still shows a card for what is no plain yes or no: two ways to allow once, a plan to approve, no way to say no', async () => {
  const { live, f } = await open(agyDef, { mode: 'bypass' });
  await live.sendMessage('go', []);
  const shown = async (label: string, call: Json, opts: Json[]) => {
    const { id, answer } = await f.ask(call, opts);
    assert.equal(answer, undefined, `${label}: not answered`);
    assert.ok(live.approvals.has(id), `${label}: a card`);
    assert.equal(live.state.status, 'waiting', label);
    await live.answer(id, { decision: opts[0].optionId } as any);
    assert.equal(live.approvals.size, 0);
  };
  await shown('two ways to allow once', CMD, [{ optionId: 'a', name: 'A', kind: 'allow_once' }, { optionId: 'b', name: 'B', kind: 'allow_once' }, { optionId: 'no', name: 'No', kind: 'reject_once' }]);
  await shown('a plan to approve', { toolCallId: 'p1', kind: 'switch_mode', title: 'Exit plan mode', rawInput: { plan: 'x' } }, OPTS);
  await shown('no way to say no', CMD, [{ optionId: 'allow', name: 'Allow', kind: 'allow_once' }]);
  await shown('only a yes for good', CMD, [{ optionId: 'always', name: 'Always', kind: 'allow_always' }, { optionId: 'no', name: 'No', kind: 'reject_once' }]);
  live.stop();
});

test('another agent has no modes of the app’s: a mode asked for that it does not offer is ignored, and its steps are cards', async () => {
  const { live, f } = await open(geminiDef, { mode: 'bypass' });
  assert.deepEqual(f.setModes(), []);
  assert.deepEqual(live.modes.map((m) => m.id), ['default', 'accept-edits', 'plan'], 'its own list, as it gave it');
  assert.notEqual(live.state.mode, 'bypass');
  const { answer } = await f.ask(CMD, OPTS);
  assert.equal(answer, undefined);
  assert.equal(live.approvals.size, 1);
  await assert.rejects(() => live.configure({ mode: 'bypass' }));
  assert.equal(live.approvals.size, 1);
  live.stop();
});

test('Custom keeps its own: no note of a mode change, and its steps are cards', async () => {
  const { live, f, notes } = await open(customDef, { ownTools: false });
  await live.configure({ mode: 'plan' });
  assert.deepEqual(notes(), []);
  assert.equal(live.state.mode, 'plan');
  assert.equal((await f.ask(CMD, OPTS)).answer, undefined);
  live.stop();
});

// ---- changing the mode in a session ---------------------------------------------------------------------------------------------------

test('from Ask to Bypass: a card open is answered, the turn works again, the note says so; back to Ask, the next request is a card', async () => {
  const { live, f, transcript, notes, modeLines } = await open(agyDef);
  await live.sendMessage('go', []);
  assert.equal(live.state.mode, 'default');
  const first = await f.ask(CMD, OPTS);
  assert.equal(first.answer, undefined);
  assert.equal(live.approvals.size, 1);
  assert.equal(live.state.status, 'waiting');
  await live.configure({ mode: 'bypass' });
  await f.tick();
  assert.deepEqual(f.outcome(first.id), ['allow'], 'the open request is answered yes');
  assert.equal(live.approvals.size, 0, 'its card is gone');
  assert.equal(live.state.status, 'working');
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual(f.setModes(), ['accept-edits']);
  assert.deepEqual(notes(), ['Permissions: Bypass']);
  assert.equal(modeLines().length, 1);
  assert.equal(modeLines()[0].mode, 'bypass');
  // The next one goes at once.
  const second = await f.ask(CMD, OPTS);
  assert.deepEqual(f.outcome(second.id), ['allow']);
  // Back: the program is put back in its own, and the next request is a card again.
  await live.configure({ mode: 'default' });
  await f.tick();
  assert.equal(live.state.mode, 'default');
  assert.deepEqual(f.setModes(), ['accept-edits', 'default']);
  assert.deepEqual(notes(), ['Permissions: Bypass', 'Permissions: Ask']);
  const third = await f.ask(CMD, OPTS);
  assert.equal(third.answer, undefined);
  assert.equal(live.approvals.size, 1);
  assert.equal(live.state.status, 'waiting');
  // The program’s echo of each mode it took up is not recorded and adds no line.
  assert.equal(transcript().filter((l) => l.t === 'update' && l.u?.sessionUpdate === 'current_mode_update').length, 0);
  assert.equal(modeLines().length, 2);
  live.stop();
});

test('the mode is the session’s throughout: while a change is on its way, and after the program’s echo', async () => {
  const { live, f } = await open(agyDef);
  f.state.hold = true;
  const going = live.configure({ mode: 'bypass' });
  await f.tick();
  assert.equal(live.state.mode, 'default', 'not yet: the program has not answered');
  await f.release();
  await going;
  assert.equal(live.state.mode, 'bypass');
  await f.tick();
  assert.equal(live.state.mode, 'bypass', 'its echo says the program’s own mode, which is not the session’s');
  live.stop();
});

test('while the program has not answered the change out of Bypass, a request is a card and not allowed', async () => {
  const { live, f } = await open(agyDef, { mode: 'bypass' });
  f.state.hold = true;
  const leaving = live.configure({ mode: 'default' });
  await f.tick();
  const { id, answer } = await f.ask(CMD, OPTS);
  assert.equal(answer, undefined, 'the person has said no more yes');
  assert.ok(live.approvals.has(id));
  await f.release();
  await leaving;
  assert.equal(live.state.mode, 'default');
  assert.equal(f.outcome(id), undefined, 'and still waits for the person');
  assert.ok(live.approvals.has(id));
  live.stop();
});

test('Bypass picked and then Ask at once (the program is slow to answer): it ends in Ask, nothing is allowed, and the calls are made in order', async () => {
  const { live, f, modeLines } = await open(agyDef);
  f.state.hold = true;
  const a = live.configure({ mode: 'bypass' });
  const b = live.configure({ mode: 'default' });
  await f.tick();
  const during = await f.ask(CMD, OPTS);
  assert.equal(during.answer, undefined, 'a request meanwhile is a card');
  await f.release();
  await f.release();
  await Promise.all([a, b]);
  await f.tick();
  assert.equal(live.state.mode, 'default');
  assert.deepEqual(f.setModes(), ['accept-edits', 'default'], 'in the order they were picked');
  assert.equal(f.outcome(during.id), undefined, 'nothing was allowed, then or now');
  assert.ok(live.approvals.has(during.id), 'it waits for the person');
  const after = await f.ask(CMD, OPTS);
  assert.equal(after.answer, undefined);
  assert.equal(modeLines().at(-1).mode, 'default');
  assert.equal(modeLines().at(-1).app, undefined);
  live.stop();
});

test('Ask picked and then Bypass at once: it ends in Bypass, and answers what waits', async () => {
  const { live, f } = await open(agyDef, { mode: 'bypass' });
  f.state.hold = true;
  const a = live.configure({ mode: 'default' });
  const b = live.configure({ mode: 'bypass' });
  await f.tick();
  const during = await f.ask(CMD, OPTS);
  assert.equal(during.answer, undefined);
  await f.release();
  await f.release();
  await Promise.all([a, b]);
  await f.tick();
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual(f.setModes(), ['accept-edits', 'default', 'accept-edits']);
  assert.deepEqual(f.outcome(during.id), ['allow'], 'the one that waited is answered once the last pick is in');
  assert.deepEqual((await f.ask(CMD, OPTS)).answer?.result, ALLOW);
  live.stop();
});

// ---- the program refuses a mode -----------------------------------------------------------------------------------------------------

test('a program that refuses Plan: configure rejects, and the session stays in Bypass and goes on answering', async () => {
  const { live, f, modeLines, notes } = await open(agyDef, { mode: 'bypass' });
  await live.sendMessage('go', []);
  f.state.refuse = true;
  await assert.rejects(() => live.configure({ mode: 'plan' }), /cannot go into that mode/);
  await f.tick();
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual((await f.ask(CMD, OPTS)).answer?.result, ALLOW);
  assert.equal(live.approvals.size, 0);
  assert.equal(modeLines().length, 1, 'no new line: nothing changed');
  assert.deepEqual(notes(), []);
  f.state.refuse = false;
  // The program’s own mode is as it was: asking to be put there again is a change.
  await live.configure({ mode: 'plan' });
  assert.equal(live.state.mode, 'plan');
  live.stop();
});

test('a program’s word of its own mode that comes while a refused change is on its way leaves the session’s mode as it was', async () => {
  const { live, f } = await open(agyDef, { mode: 'bypass' });
  f.state.hold = true;
  const going = live.configure({ mode: 'plan' }).catch((e) => e);
  await f.tick();
  // The program says what it is in (Accept edits, as it is) while the app waits for its answer to the change.
  await f.update({ sessionUpdate: 'current_mode_update', currentModeId: 'accept-edits' });
  f.state.refuse = true;
  await f.release();
  assert.ok((await going) instanceof Error, 'Plan was refused');
  await f.tick();
  assert.deepEqual((await f.ask(CMD, OPTS)).answer?.result, ALLOW, 'Bypass still answers');
  assert.equal(live.state.mode, 'bypass', 'and the session still says so');
  live.stop();
});

test('a program that refuses Accept edits, the one Bypass runs it in: Bypass is set anyway', async () => {
  const { live, f } = await open(agyDef);
  f.state.refuse = true;
  await live.configure({ mode: 'bypass' });
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual((await f.ask(CMD, OPTS)).answer?.result, ALLOW, 'the app answers; the program’s own mode matters little');
  // At the start too.
  const started = await open(agyDef, { mode: 'bypass', fake: {} });
  assert.equal(started.live.state.mode, 'bypass');
  live.stop();
  started.live.stop();
});

test('a program that refuses Accept edits at the start: Bypass is the session’s all the same', async () => {
  const f = fake();
  f.state.refuse = true;
  const id = `t${++n}`;
  const live = new AcpLive(f.runner, { cwd: dir, id, def: agyDef, transcript: path.join(dir, `${id}.jsonl`), mode: 'bypass' });
  await live.boot(false);
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual((await f.ask(CMD, OPTS)).answer?.result, ALLOW);
  live.stop();
});

test('a program that refuses Bypass’s way out of its Plan: configure rejects and the session stays in Plan', async () => {
  const { live, f } = await open(agyDef, { mode: 'plan' });
  assert.equal(live.state.mode, 'plan');
  f.state.refuse = true;
  await assert.rejects(() => live.configure({ mode: 'bypass' }), /cannot go into that mode/);
  assert.equal(live.state.mode, 'plan');
  assert.equal((await f.ask(CMD, OPTS)).answer, undefined, 'still a card');
  assert.equal(live.approvals.size, 1);
  live.stop();
});

test('a program that refuses Ask on the way out of Bypass: configure rejects and Bypass goes on', async () => {
  const { live, f } = await open(agyDef, { mode: 'bypass' });
  f.state.refuse = true;
  await assert.rejects(() => live.configure({ mode: 'default' }));
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual((await f.ask(CMD, OPTS)).answer?.result, ALLOW);
  live.stop();
});

// ---- the program goes into its Plan by itself -------------------------------------------------------------------------------------------

test('Bypass, and the program goes into Plan by itself: the session says Plan and asks; when it is back, Bypass answers what waited', async () => {
  const { live, f, transcript } = await open(agyDef, { mode: 'bypass' });
  await live.sendMessage('go', []);
  await f.update({ sessionUpdate: 'current_mode_update', currentModeId: 'plan' });
  assert.equal(live.state.mode, 'plan');
  assert.ok(transcript().some((l) => l.t === 'update' && l.u?.currentModeId === 'plan'), 'it is news: recorded');
  const a = await f.ask(CMD, OPTS);
  assert.equal(a.answer, undefined);
  assert.equal(live.approvals.size, 1);
  assert.equal(live.state.status, 'waiting');
  await f.update({ sessionUpdate: 'current_mode_update', currentModeId: 'accept-edits' });
  assert.equal(live.state.mode, 'bypass', 'back where it was');
  assert.deepEqual(f.outcome(a.id), ['allow'], 'what waited is answered');
  assert.equal(live.approvals.size, 0);
  assert.equal(live.state.status, 'working');
  live.stop();
});

test('in Auto the program’s Plan stops the app’s answers too', async () => {
  const { live, f } = await open(agyDef, { mode: 'auto', review: async () => yes });
  await f.update({ sessionUpdate: 'current_mode_update', currentModeId: 'plan' });
  assert.equal(live.state.mode, 'plan');
  assert.equal((await f.ask(LS, OPTS)).answer, undefined);
  assert.equal(live.approvals.size, 1);
  live.stop();
});

// ---- Auto ------------------------------------------------------------------------------------------------------------------------------------------

/** An Antigravity CLI session in Auto whose review answers from `verdicts` (in order) and keeps what it was asked. */
async function inAuto(verdicts: (Verdict | Promise<Verdict> | Error)[] = [], o: { noReview?: boolean } = {}) {
  const asked: any[] = [];
  const review = async (step: any) => {
    asked.push(step);
    const v = verdicts.shift();
    if (v instanceof Error) throw v;
    return v ?? yes;
  };
  const s = await open(agyDef, { mode: 'auto', ...(o.noReview ? {} : { review }) });
  await s.live.sendMessage('go', []);
  return { ...s, asked };
}

test('Auto: the program is in Ask meanwhile, and the session says Auto', async () => {
  const { live, f } = await inAuto();
  assert.equal(live.state.mode, 'auto');
  assert.deepEqual(f.setModes(), [], 'it was in Ask already');
  assert.deepEqual(live.modes.map((m) => m.id), ['default', 'accept-edits', 'auto', 'plan', 'bypass']);
  live.stop();
});

test('Auto: a step the rules allow goes ahead with no card and no call of the check, and the step says why', async () => {
  const { live, f, asked, transcript } = await inAuto();
  const { answer } = await f.ask(LS, OPTS);
  assert.deepEqual(answer?.result, ALLOW);
  assert.equal(live.approvals.size, 0);
  assert.equal(asked.length, 0, 'the rules were enough');
  const why = transcript().find((l) => l.t === 'update' && l.u?._meta?.auto);
  assert.ok(why, 'a line of the transcript says why');
  assert.equal(why.u.sessionUpdate, 'tool_call_update');
  assert.equal(why.u.toolCallId, 'c2');
  assert.match(why.u._meta.auto, /^Auto: .+/);
  live.stop();
});

test('Auto: a step the rules say to ask about is a card titled with why, and the check is not called', async () => {
  const { live, f, asked } = await inAuto();
  const { id, answer } = await f.ask(SUDO, OPTS);
  assert.equal(answer, undefined);
  assert.equal(asked.length, 0);
  const card = live.approvals.get(id)!;
  assert.match(card.title, /^Auto: .+ · Run a command$/);
  assert.equal(card.kind, 'command');
  assert.equal(card.detail, 'sudo ls');
  assert.equal(live.state.status, 'waiting');
  live.stop();
});

test('Auto: a step the rules know nothing of goes to the check, with what reviewInfo makes of it', async () => {
  const { live, f, asked } = await inAuto([yes]);
  const { answer } = await f.ask(PIP, OPTS);
  assert.deepEqual(answer?.result, ALLOW);
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0], reviewInfo(PIP, dir));
  assert.equal(live.approvals.size, 0);
  live.stop();
});

test('Auto: the check says allow, ask or deny: allow goes ahead with its reason, the others are cards that say why', async () => {
  const { live, f, transcript } = await inAuto([{ decision: 'allow', reason: 'installs a package' }, { decision: 'ask', reason: 'not sure it is yours' }, { decision: 'deny', reason: 'wipes the disk' }]);
  const a = await f.ask({ ...PIP, toolCallId: 'k1', title: 'pip install a', rawInput: { CommandLine: 'pip install a' } }, OPTS);
  assert.deepEqual(a.answer?.result, ALLOW);
  assert.equal(transcript().find((l) => l.t === 'update' && l.u?.toolCallId === 'k1')?.u._meta.auto, 'Auto: installs a package');
  const b = await f.ask({ ...PIP, toolCallId: 'k2', title: 'pip install b', rawInput: { CommandLine: 'pip install b' } }, OPTS);
  assert.equal(b.answer, undefined);
  assert.equal(live.approvals.get(b.id)!.title, 'Auto: not sure it is yours · Run a command');
  const c = await f.ask({ ...PIP, toolCallId: 'k3', title: 'pip install c', rawInput: { CommandLine: 'pip install c' } }, OPTS);
  assert.equal(c.answer, undefined, 'a deny is a card too: the app never says no for the person');
  assert.equal(live.approvals.get(c.id)!.title, 'Auto: wipes the disk · Run a command');
  assert.equal(live.approvals.size, 2);
  live.stop();
});

test('Auto: the same step again in a turn is not checked again; after the next message it is', async () => {
  const { live, f, asked } = await inAuto([yes, yes]);
  await f.ask(PIP, OPTS);
  const again = await f.ask(PIP, OPTS);
  assert.deepEqual(again.answer?.result, ALLOW);
  assert.equal(asked.length, 1, 'its decision holds for the turn');
  // Another step is its own.
  await f.ask({ ...PIP, toolCallId: 'c9', rawInput: { CommandLine: 'pip install y' } }, OPTS);
  assert.equal(asked.length, 2);
  await f.endTurn();
  await live.sendMessage('go on', []);
  await f.ask(PIP, OPTS);
  assert.equal(asked.length, 3, 'a new turn checks it afresh');
  live.stop();
});

test('Auto: a check that fails, or none to ask, is a card that says so', async () => {
  const failed = await inAuto([new Error('the helper model is down')]);
  const a = await failed.f.ask(PIP, OPTS);
  assert.equal(a.answer, undefined);
  assert.match(failed.live.approvals.get(a.id)!.title, /^Auto: .+ · Run a command$/);
  failed.live.stop();
  const none = await inAuto([], { noReview: true });
  const b = await none.f.ask(PIP, OPTS);
  assert.equal(b.answer, undefined);
  assert.equal(none.live.approvals.get(b.id)!.title, 'Auto: there is no reviewer to check it · Run a command');
  // The rules still allow without it.
  assert.deepEqual((await none.f.ask(LS, OPTS)).answer?.result, ALLOW);
  none.live.stop();
});

test('Auto: what is no plain yes or no is a card, never checked', async () => {
  const { live, f, asked } = await inAuto();
  const { answer } = await f.ask(LS, [{ optionId: 'a', kind: 'allow_once', name: 'A' }, { optionId: 'b', kind: 'allow_once', name: 'B' }, { optionId: 'no', kind: 'reject_once', name: 'No' }]);
  assert.equal(answer, undefined);
  assert.equal(live.approvals.size, 1);
  assert.equal(asked.length, 0);
  live.stop();
});

test('Auto: an edit in the folder, by the rules; a read of a key file waits', async () => {
  const { live, f } = await inAuto();
  assert.deepEqual((await f.ask(EDIT, OPTS)).answer?.result, ALLOW);
  const keys = await f.ask({ toolCallId: 'r1', kind: 'read', title: 'File id_rsa', rawInput: { AbsolutePath: path.join(os.homedir(), '.ssh', 'id_rsa') } }, OPTS);
  assert.equal(keys.answer, undefined);
  assert.equal(live.approvals.size, 1);
  live.stop();
});

test('Auto: interrupting while the check runs cancels the request, and a verdict that comes late answers nothing', async () => {
  const gate = deferred<Verdict>();
  const { live, f, asked } = await inAuto([gate.promise]);
  const { id, answer } = await f.ask(PIP, OPTS);
  assert.equal(answer, undefined);
  assert.equal(asked.length, 1);
  await live.interrupt();
  assert.deepEqual(f.outcome(id), ['cancelled']);
  gate.resolve(yes);
  await f.tick();
  assert.deepEqual(f.outcome(id), ['cancelled'], 'nothing after it');
  assert.equal(live.approvals.size, 0);
  live.stop();
});

test('Auto: the turn’s end while the check runs cancels the request likewise', async () => {
  const gate = deferred<Verdict>();
  const { live, f } = await inAuto([gate.promise]);
  const { id } = await f.ask(PIP, OPTS);
  await f.endTurn();
  assert.deepEqual(f.outcome(id), ['cancelled']);
  gate.resolve(yes);
  await f.tick();
  assert.deepEqual(f.outcome(id), ['cancelled']);
  assert.equal(live.approvals.size, 0);
  live.stop();
});

test('Auto: Bypass picked while the check runs answers at once, and the verdict that comes late is ignored', async () => {
  const gate = deferred<Verdict>();
  const { live, f } = await inAuto([gate.promise]);
  const { id } = await f.ask(PIP, OPTS);
  await live.configure({ mode: 'bypass' });
  assert.deepEqual(f.outcome(id), ['allow'], 'at once');
  gate.resolve({ decision: 'ask', reason: 'late' });
  await f.tick();
  assert.deepEqual(f.outcome(id), ['allow'], 'answered once');
  assert.equal(live.approvals.size, 0, 'and no card from the late verdict');
  live.stop();
});

test('Auto: Ask picked while the check runs shows the card, and a late "allow" does not answer it', async () => {
  const gate = deferred<Verdict>();
  const { live, f } = await inAuto([gate.promise]);
  const { id } = await f.ask(PIP, OPTS);
  await live.configure({ mode: 'default' });
  assert.ok(live.approvals.has(id), 'the card');
  assert.equal(live.state.status, 'waiting');
  gate.resolve(yes);
  await f.tick();
  assert.equal(f.outcome(id), undefined, 'the person’s to answer');
  assert.ok(live.approvals.has(id));
  assert.equal(live.approvals.get(id)!.title.startsWith('Auto:'), false, 'it is the Ask card');
  await live.answer(id, { decision: 'deny' } as any);
  assert.deepEqual(f.outcome(id), ['deny']);
  live.stop();
});

test('Auto: a verdict that comes while the mode is being changed is not lost when the program refuses the change', async () => {
  const gate = deferred<Verdict>();
  const { live, f } = await inAuto([gate.promise]);
  const { id } = await f.ask(PIP, OPTS);
  f.state.hold = true;
  const going = live.configure({ mode: 'plan' }).catch((e) => e);
  await f.tick();
  gate.resolve(yes);
  await f.tick();
  f.state.refuse = true;
  await f.release();
  const failed = await going;
  assert.ok(failed instanceof Error, 'the program refused Plan');
  assert.equal(live.state.mode, 'auto', 'still in Auto');
  await f.tick();
  // Either the check’s yes went through, or the person is asked: the agent is not left waiting for nobody.
  assert.ok(f.outcome(id) !== undefined || live.approvals.has(id), 'the request is answered or a card is shown');
  live.stop();
});

test('Auto where the program offers its own: the program is set to it, and the app answers nothing', async () => {
  const asked: any[] = [];
  const { live, f } = await open(agyDef, { fake: { auto: true }, review: async (s) => (asked.push(s), yes) });
  await live.configure({ mode: 'auto' });
  assert.deepEqual(f.setModes(), ['auto']);
  assert.equal(live.state.mode, 'auto');
  assert.deepEqual(live.modes.map((m) => m.id), ['default', 'accept-edits', 'auto', 'plan', 'bypass']);
  await live.sendMessage('go', []);
  assert.equal((await f.ask(LS, OPTS)).answer, undefined, 'its own Auto asks as it does');
  assert.equal(asked.length, 0);
  assert.equal(live.approvals.size, 1);
  live.stop();
});

test('Auto: the person’s picks and the app’s checks do not reach other modes: Accept edits of the program’s own is a card for a command', async () => {
  const { live, f } = await open(agyDef);
  await live.configure({ mode: 'accept-edits' });
  assert.deepEqual(f.setModes(), ['accept-edits']);
  assert.equal(live.state.mode, 'accept-edits');
  assert.equal((await f.ask(LS, OPTS)).answer, undefined);
  live.stop();
});

// ---- Grok Build ------------------------------------------------------------------------------------------------------------------------------

test('Grok Build: its menu is Ask, Accept edits and Bypass, and the program is never told a mode', async () => {
  const { live, f } = await open(grokDef, { fake: { modes: false } });
  assert.deepEqual(live.modes.map((m) => m.id), ['default', 'edits', 'bypass']);
  assert.equal(live.state.mode, 'default');
  for (const m of ['edits', 'bypass', 'default']) {
    await live.configure({ mode: m });
    assert.equal(live.state.mode, m);
  }
  assert.deepEqual(f.setModes(), [], 'no set_mode at all');
  assert.deepEqual(f.calls('session/set_config_option'), []);
  live.stop();
});

test('Grok Build in Accept edits: an edit in the folder goes ahead, a command is a card with a plain title', async () => {
  const { live, f } = await open(grokDef, { fake: { modes: false }, mode: 'edits' });
  assert.equal(live.state.mode, 'edits');
  await live.sendMessage('go', []);
  const edit = await f.ask({ toolCallId: 'g1', kind: 'edit', title: 'Edit file', rawInput: { file_path: path.join(dir, 'a.ts') } }, GROK_OPTS);
  assert.deepEqual(f.outcome(edit.id), ['allow-once']);
  const cmd = await f.ask({ toolCallId: 'g2', kind: 'execute', title: 'Run command', rawInput: { command: ['npm', 'test'] } }, GROK_OPTS);
  assert.equal(cmd.answer, undefined);
  const card = live.approvals.get(cmd.id)!;
  assert.equal(card.title, 'Run command');
  assert.equal(card.detail, 'npm test');
  assert.equal(card.title.startsWith('Auto:'), false);
  // An edit outside the folder waits.
  const out = await f.ask({ toolCallId: 'g3', kind: 'edit', title: 'Edit file', rawInput: { file_path: path.join(os.homedir(), '.bashrc') } }, GROK_OPTS);
  assert.equal(out.answer, undefined);
  assert.equal(live.approvals.size, 2);
  assert.deepEqual(f.setModes(), []);
  live.stop();
});

test('Grok Build in Bypass: every step goes ahead with its generic allow-once, never always-allow', async () => {
  const { live, f } = await open(grokDef, { fake: { modes: false }, mode: 'bypass' });
  await live.sendMessage('go', []);
  for (const call of [{ toolCallId: 'g1', kind: 'execute', title: 'Run command', rawInput: { command: 'rm -rf x' } }, { toolCallId: 'g2', kind: 'edit', title: 'Edit file', rawInput: { file_path: '/etc/x' } }]) {
    const { id } = await f.ask(call, GROK_OPTS);
    assert.deepEqual(f.outcome(id), ['allow-once']);
  }
  assert.equal(live.approvals.size, 0);
  assert.deepEqual(f.setModes(), []);
  live.stop();
});

test('Grok Build has no Auto: a session kept in "auto" starts in Ask, and asks', async () => {
  const asked: any[] = [];
  const { live, f } = await open(grokDef, { fake: { modes: false }, mode: 'auto', review: async (s) => (asked.push(s), yes) });
  assert.equal(live.state.mode, 'default');
  assert.deepEqual(f.setModes(), []);
  await live.sendMessage('go', []);
  const { answer } = await f.ask({ toolCallId: 'g1', kind: 'execute', title: 'Run command', rawInput: { command: 'git status' } }, GROK_OPTS);
  assert.equal(answer, undefined);
  assert.equal(live.approvals.size, 1);
  assert.equal(asked.length, 0);
  live.stop();
});

test('Grok Build: its own Plan, then Bypass, sets the program back to its default', async () => {
  const { live, f } = await open(grokDef, { fake: { modes: false } });
  await f.update({ sessionUpdate: 'current_mode_update', currentModeId: 'plan' });
  assert.equal(live.state.mode, 'plan');
  assert.equal((await f.ask(CMD, GROK_OPTS)).answer, undefined, 'a card in its Plan');
  await live.configure({ mode: 'bypass' });
  assert.deepEqual(f.setModes(), ['default']);
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual(f.outcome((await f.ask(CMD, GROK_OPTS)).id), ['allow-once']);
  live.stop();
});

test('Grok Build: Ask picked after its own Plan sets the program to its default as well', async () => {
  const { live, f } = await open(grokDef, { fake: { modes: false } });
  await f.update({ sessionUpdate: 'current_mode_update', currentModeId: 'plan' });
  await live.configure({ mode: 'default' });
  assert.deepEqual(f.setModes(), ['default']);
  assert.equal(live.state.mode, 'default');
  live.stop();
});

// ---- the app's own tools -----------------------------------------------------------------------------------------------------------------

test('the app’s own tools are allowed without asking in every mode', async () => {
  for (const [def, fo, modes] of [
    [agyDef, {}, ['default', 'accept-edits', 'plan', 'auto', 'bypass']],
    [grokDef, { modes: false }, ['default', 'edits', 'bypass']],
  ] as const) {
    for (const m of modes) {
      const { live, f } = await open(def, { fake: fo, review: async () => ({ decision: 'ask', reason: 'no' }) });
      await live.configure({ mode: m });
      const { answer } = await f.ask(OWN, OPTS);
      assert.deepEqual(answer?.result, ALLOW, `${def.id} in ${m}`);
      assert.equal(live.approvals.size, 0, `${def.id} in ${m}`);
      live.stop();
    }
  }
});

// ---- a restart -------------------------------------------------------------------------------------------------------------------------------

/**
 * The app restarted: a second AcpLive over the first one's transcript, the runner replaying what the agent printed (and `late`: lines
 * it printed while the app was down). `between` sets what the session manager sets after the replay, before restored().
 */
async function restart(first: { id: string; file: string; f: Fake }, o: { def?: AcpAgentDef; mode?: string; late?: Json[]; between?: (live: AcpLive) => void; fake?: FakeOpts } = {}) {
  const f2 = fake(o.fake);
  const live = new AcpLive(f2.runner, { cwd: dir, id: first.id, def: o.def ?? agyDef, transcript: first.file, acpSession: 's1', ...(o.mode ? { mode: o.mode } : {}), pageServer: 'http://127.0.0.1:9/mcp/run1' });
  const lines = [...first.f.printed, ...(o.late ?? []).map((m) => JSON.stringify({ jsonrpc: '2.0', ...m }))];
  for (const l of lines) f2.runner.emit('line', l, true);
  live.ownTools = () => new Set(['start_child_session']);
  o.between?.(live);
  const replies = () => f2.wrote.filter((w) => w.method == null && w.id != null);
  const before = { replies: replies().length, status: live.state.status };
  live.restored();
  await f2.tick();
  return { live, f2, before, replies };
}
const request = (id: string, call: Json, options: Json[] = OPTS) => ({ id, method: 'session/request_permission', params: { sessionId: 's1', toolCall: call, options } });

test('a restart in Bypass: it comes back in Bypass, and a request asked while the app was down is answered once restored() runs, not before', async () => {
  const first = await open(agyDef, { mode: 'bypass' });
  await first.live.sendMessage('go', []);
  await first.f.tick();
  first.live.stop();
  const calls: string[] = [];
  const { live, f2, before, replies } = await restart(first, {
    mode: 'bypass',
    late: [request('late-1', CMD)],
    between: (l) => {
      l.review = async () => (calls.push('review'), yes);
    },
  });
  assert.equal(before.replies, 0, 'nothing is answered before restored()');
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual(f2.outcome('late-1'), ['allow'], 'answered by restored()');
  assert.equal(replies().length, 1);
  assert.equal(live.approvals.size, 0);
  assert.notEqual(live.state.status, 'waiting');
  assert.deepEqual(f2.setModes(), [], 'the program is not set again: it is where it was');
  // A request after that goes at once.
  assert.deepEqual((await f2.ask(CMD, OPTS)).answer?.result, ALLOW);
  live.stop();
});

test('a restart: a request the first run saw and never answered is asked again, and Bypass answers it after restored()', async () => {
  const first = await open(agyDef);
  await first.live.sendMessage('go', []);
  const open1 = await first.f.ask(CMD, OPTS);
  assert.equal(open1.answer, undefined);
  // The person picks Bypass after the app is down: the transcript says only Ask; this is the Ask case, with the card.
  first.live.note('something later in the transcript, so that the request is among what was handled');
  first.live.stop();
  const { live, f2, before } = await restart(first);
  assert.equal(before.replies, 0);
  assert.equal(live.state.mode, 'default');
  assert.equal(f2.outcome(open1.id), undefined);
  assert.equal(live.approvals.size, 1, 'its card is back');
  assert.equal(live.state.status, 'waiting');
  live.stop();
});

test('a session taken out of Bypass comes back in Ask, with the card of what it was asked', async () => {
  const first = await open(agyDef, { mode: 'bypass' });
  await first.live.sendMessage('go', []);
  await first.live.configure({ mode: 'default' });
  const open1 = await first.f.ask(CMD, OPTS);
  assert.equal(open1.answer, undefined);
  first.live.stop();
  const { live, f2 } = await restart(first, { mode: 'bypass' });
  assert.equal(live.state.mode, 'default', 'the transcript says where it was left, not where it started');
  assert.equal(f2.outcome(open1.id), undefined, 'not answered');
  assert.equal(live.approvals.size, 1);
  assert.equal(live.state.status, 'waiting');
  // Asked again, it is a card.
  assert.equal((await f2.ask(CMD, OPTS)).answer, undefined);
  live.stop();
});

test('a session put in Bypass later comes back in Bypass, whatever it started in', async () => {
  const first = await open(agyDef);
  await first.live.configure({ mode: 'bypass' });
  first.live.stop();
  const { live, f2 } = await restart(first, { mode: 'default', late: [request('late-2', EDIT)] });
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual(f2.outcome('late-2'), ['allow']);
  live.stop();
});

test('a restart in Auto: the request that was open is checked after restored(), not before', async () => {
  const gate = deferred<Verdict>();
  const first = await open(agyDef, { mode: 'auto', review: () => gate.promise });
  await first.live.sendMessage('go', []);
  const open1 = await first.f.ask(PIP, OPTS);
  assert.equal(open1.answer, undefined);
  first.live.note('later');
  first.live.stop();
  const asked: any[] = [];
  const { live, f2, before } = await restart(first, {
    between: (l) => {
      l.review = async (s) => (asked.push(s), yes);
      assert.equal(asked.length, 0);
    },
  });
  assert.equal(before.replies, 0);
  assert.equal(live.state.mode, 'auto');
  assert.equal(asked.length, 1, 'checked once restored() ran');
  assert.deepEqual(asked[0], reviewInfo(PIP, dir));
  assert.deepEqual(f2.outcome(open1.id), ['allow']);
  assert.equal(live.approvals.size, 0);
  live.stop();
});

test('a restart in Auto with no check set yet: the open request is a card, not a lost one', async () => {
  const first = await open(agyDef, { mode: 'auto', review: () => new Promise<Verdict>(() => {}) });
  await first.live.sendMessage('go', []);
  const open1 = await first.f.ask(PIP, OPTS);
  first.live.note('later');
  first.live.stop();
  const { live, f2 } = await restart(first);
  assert.equal(f2.outcome(open1.id), undefined);
  assert.equal(live.approvals.size, 1);
  assert.match(live.approvals.get(open1.id)!.title, /^Auto: /);
  live.stop();
});

test('a restart: Auto of the program’s is its own and Auto of the app’s is the app’s', async () => {
  // The program’s: the line says no "app", and the app answers nothing.
  const own = await open(agyDef, { fake: { auto: true } });
  await own.live.configure({ mode: 'auto' });
  assert.equal(own.modeLines().at(-1).app, undefined);
  own.live.stop();
  const asked1: any[] = [];
  const r1 = await restart(own, { fake: { auto: true }, between: (l) => (l.review = async (s) => (asked1.push(s), yes)), late: [request('late-3', PIP)] });
  assert.equal(r1.live.state.mode, 'auto');
  assert.equal(r1.f2.outcome('late-3'), undefined, 'a card: the program’s Auto is the program’s');
  assert.equal(asked1.length, 0);
  assert.equal(r1.live.approvals.size, 1);
  r1.live.stop();
  // The app’s: the line says so.
  const app = await open(agyDef, { mode: 'auto', review: async () => yes });
  assert.equal(app.modeLines().at(-1).app, 'auto');
  app.live.stop();
  const asked2: any[] = [];
  const r2 = await restart(app, { between: (l) => (l.review = async (s) => (asked2.push(s), yes)), late: [request('late-4', PIP)] });
  assert.equal(r2.live.state.mode, 'auto');
  assert.equal(asked2.length, 1, 'the app checks');
  assert.deepEqual(r2.f2.outcome('late-4'), ['allow']);
  r2.live.stop();
});

test('after a restart the pickers are as they were and can be set: modes, the model and the effort, and what was set last wins over what session/new said', async () => {
  const first = await open(agyDef, { fake: { modes: true, models: true } });
  await first.live.configure({ model: 'm2', effort: 'low', mode: 'accept-edits' });
  assert.equal(first.live.state.model, 'm2');
  first.live.stop();
  const { live, f2 } = await restart(first, { fake: { modes: true, models: true } });
  assert.deepEqual(live.models.map((m) => m.value), ['m1', 'm2'], 'the models come back from the replayed session/new');
  assert.deepEqual(live.modes.map((m) => m.id), ['default', 'accept-edits', 'auto', 'plan', 'bypass'], 'the pickers’ lists come back');
  assert.equal(live.state.model, 'm2', 'the model set last, not session/new’s m1');
  assert.equal(live.state.mode, 'accept-edits', 'the mode set last, not session/new’s default');
  await live.configure({ mode: 'plan', model: 'm1', effort: 'high' });
  assert.deepEqual(f2.setModes(), ['plan']);
  assert.deepEqual(f2.calls('session/set_model').map((c) => c.params.modelId), ['m1']);
  assert.deepEqual(f2.calls('session/set_config_option').map((c) => [c.params.configId, c.params.value]), [['thought_level', 'high']]);
  assert.equal(live.state.mode, 'plan');
  assert.equal(live.state.model, 'm1');
  assert.equal(live.state.effort, 'high');
  live.stop();
});

test('after a restart Bypass can be left and entered again: the program’s own mode is known from the transcript', async () => {
  const first = await open(agyDef, { mode: 'bypass' });
  first.live.stop();
  const { live, f2 } = await restart(first);
  assert.equal(live.state.mode, 'bypass');
  await live.configure({ mode: 'default' });
  assert.deepEqual(f2.setModes(), ['default'], 'out of Accept edits, which the program is in');
  await live.configure({ mode: 'bypass' });
  assert.deepEqual(f2.setModes(), ['default', 'accept-edits']);
  live.stop();
});

// ---- Antigravity CLI offers its modes as a config option ----------------------------------------------------------------------------

test('Antigravity CLI’s modes as a config option: Bypass sets its Accept edits that way, never through session/set_mode', async () => {
  const { live, f } = await open(agyDef, { mode: 'bypass', fake: { config: true } });
  assert.deepEqual(f.setModes(), ['accept-edits']);
  assert.deepEqual(f.calls('session/set_mode'), []);
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual(live.modes.map((m) => m.id), ['default', 'accept-edits', 'auto', 'plan', 'bypass']);
  assert.deepEqual((await f.ask(CMD, OPTS)).answer?.result, ALLOW);
  await live.configure({ mode: 'default' });
  assert.equal(live.state.mode, 'default');
  assert.deepEqual(f.setModes(), ['accept-edits', 'default']);
  assert.equal((await f.ask(CMD, OPTS)).answer, undefined);
  await live.configure({ mode: 'plan' });
  assert.equal(live.state.mode, 'plan');
  live.stop();
});

test('Antigravity CLI’s modes as a config option: Auto is the app’s unless the option lists one, and a refusal keeps the session as it was', async () => {
  const mine = await open(agyDef, { mode: 'auto', fake: { config: true }, review: async () => yes });
  assert.equal(mine.live.state.mode, 'auto');
  assert.deepEqual(mine.f.setModes(), [], 'it is in Ask already');
  assert.deepEqual((await mine.f.ask(PIP, OPTS)).answer?.result, ALLOW, 'checked by the app');
  mine.live.stop();
  const theirs = await open(agyDef, { fake: { config: true, auto: true } });
  await theirs.live.configure({ mode: 'auto' });
  assert.deepEqual(theirs.f.setModes(), ['auto']);
  assert.equal((await theirs.f.ask(PIP, OPTS)).answer, undefined, 'its own Auto asks as it does');
  theirs.live.stop();
  const refused = await open(agyDef, { mode: 'bypass', fake: { config: true } });
  refused.f.state.refuse = true;
  await assert.rejects(() => refused.live.configure({ mode: 'plan' }));
  assert.equal(refused.live.state.mode, 'bypass');
  assert.deepEqual((await refused.f.ask(CMD, OPTS)).answer?.result, ALLOW);
  refused.live.stop();
});

test('Antigravity CLI’s modes as a config option, after a restart: Bypass is back and the mode can be changed through the option', async () => {
  const first = await open(agyDef, { mode: 'bypass', fake: { config: true } });
  first.live.stop();
  const { live, f2 } = await restart(first, { fake: { config: true }, late: [request('late-5', CMD)] });
  assert.equal(live.state.mode, 'bypass');
  assert.deepEqual(f2.outcome('late-5'), ['allow']);
  assert.deepEqual(live.modes.map((m) => m.id), ['default', 'accept-edits', 'auto', 'plan', 'bypass']);
  await live.configure({ mode: 'default' });
  assert.deepEqual(f2.setModes(), ['default']);
  assert.deepEqual(f2.calls('session/set_mode'), []);
  assert.equal(live.state.mode, 'default');
  live.stop();
});

test('a transcript from before the app had modes of its own (no mode lines, a current_mode_update) comes back in that mode', async () => {
  const id = `old${++n}`;
  const file = path.join(dir, `${id}.jsonl`);
  const rec = (e: Json, ln: number) => JSON.stringify({ ...e, ts: 1, ln });
  const session = { jsonrpc: '2.0', id: 'ac-old-1', result: { sessionId: 's1', modes: { availableModes: ['default', 'accept-edits', 'plan'].map(mode), currentModeId: 'default' } } };
  const update = { sessionUpdate: 'current_mode_update', currentModeId: 'plan' };
  const lines: Json[] = [session, { jsonrpc: '2.0', method: 'session/update', params: { sessionId: 's1', update } }];
  fs.writeFileSync(file, [rec({ t: 'run', run: 'run1' }, 0), rec({ t: 'session', acpSession: 's1' }, 0), rec({ t: 'update', u: update }, 2)].join('\n') + '\n');
  const f2 = fake();
  const live = new AcpLive(f2.runner, { cwd: dir, id, def: agyDef, transcript: file, acpSession: 's1', mode: 'accept-edits' });
  for (const l of lines) f2.runner.emit('line', JSON.stringify(l), true);
  live.restored();
  assert.equal(live.state.mode, 'plan');
  assert.deepEqual(live.modes.map((m) => m.id), ['default', 'accept-edits', 'auto', 'plan', 'bypass']);
  assert.equal((await f2.ask(CMD, OPTS)).answer, undefined, 'a card in its Plan');
  live.stop();
});

test('Antigravity CLI switching default -> accept-edits settles an open folder edit card, leaves outside-folder edit and command open', async () => {
  const id = `accept${++n}`;
  const file = path.join(dir, `${id}.jsonl`);
  const f = fake({ config: true });
  const live = new AcpLive(f.runner, { cwd: dir, id, def: agyDef, transcript: file, mode: 'default' });
  await live.boot(false);
  live.state.status = 'working';
  const insideEdit = await f.ask({ toolCallId: 'tc-in', kind: 'edit', locations: [{ path: path.join(dir, 'a.ts') }] }, OPTS);
  const outsideEdit = await f.ask({ toolCallId: 'tc-out', kind: 'edit', locations: [{ path: '/etc/hosts' }] }, OPTS);
  const cmdReq = await f.ask(CMD, OPTS);
  assert.equal(insideEdit.answer, undefined);
  assert.equal(outsideEdit.answer, undefined);
  assert.equal(cmdReq.answer, undefined);
  assert.equal(live.approvals.size, 3);
  assert.equal(live.state.status, 'waiting');

  await live.configure({ mode: 'accept-edits' });

  assert.equal(live.state.mode, 'accept-edits');
  assert.deepEqual(f.outcome(insideEdit.id), ['allow']);
  assert.equal(f.outcome(outsideEdit.id), undefined);
  assert.equal(f.outcome(cmdReq.id), undefined);
  assert.equal(live.approvals.size, 2);
  assert.equal(live.state.status, 'waiting');
  live.stop();
});

test('Custom _hydor/permission_settled removes pending approval card, restores working, and records rpc so replay does not resurrect it', async () => {
  const id = `settled${++n}`;
  const file = path.join(dir, `${id}.jsonl`);
  const f = fake();
  const live = new AcpLive(f.runner, { cwd: dir, id, def: customDef, transcript: file, mode: 'default' });
  await live.boot(false);
  live.state.status = 'working';

  const req = await f.ask(CMD, OPTS);
  assert.equal(req.answer, undefined);
  assert.equal(live.approvals.size, 1);
  assert.equal(live.state.status, 'waiting');

  const settledLine = JSON.stringify({ jsonrpc: '2.0', method: '_hydor/permission_settled', params: { id: req.id } });
  f.printed.push(settledLine);
  f.runner.emit('line', settledLine, false);

  assert.equal(live.approvals.size, 0);
  assert.equal(live.state.status, 'working');
  const transcriptLines = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(transcriptLines.some((e) => e.t === 'rpc' && String(e.id) === String(req.id)));
  live.stop();

  const f2 = fake();
  const live2 = new AcpLive(f2.runner, { cwd: dir, id, def: customDef, transcript: file, acpSession: 's1', mode: 'default' });
  for (const l of f.printed) f2.runner.emit('line', l, true);
  live2.restored();
  assert.equal(live2.approvals.size, 0);
  live2.stop();
});

test('calling live.configure({ mode: "bypass" }) while boot() is awaiting session/new succeeds and applies bypass', async () => {
  const id = `bootcfg${++n}`;
  const file = path.join(dir, `${id}.jsonl`);
  const f = fake({ config: true });
  const origWriteLine = f.runner.writeLine;
  let releaseNew!: () => void;
  const newHeld = new Promise<void>((r) => {
    releaseNew = r;
  });
  f.runner.writeLine = (m: Json) => {
    if (m.method === 'session/new') {
      newHeld.then(() => origWriteLine(m));
      return;
    }
    origWriteLine(m);
  };
  const live = new AcpLive(f.runner, { cwd: dir, id, def: agyDef, transcript: file, mode: 'default' });
  const bootP = live.boot(false);
  await new Promise((r) => setTimeout(r, 20));
  await live.configure({ mode: 'bypass' });
  releaseNew();
  await bootP;
  assert.equal(live.state.mode, 'bypass');
  live.stop();
});

// ---- the person's rules (server/rules) ------------------------------------------------------------------------------------------

const ruleRef = (action: string, words: string) => ({ id: `r-${action}`, words, layer: 'everyone' as const, action: action as 'block' });
const BY_COMMAND: Record<string, any> = {
  'rm -rf build': { action: 'block', rule: ruleRef('block', 'never delete build output') },
  'pip install x': { action: 'ask', rule: ruleRef('ask', 'ask before installing') },
  'ls -la': { action: 'allow', rule: ruleRef('allow', 'listing is fine') },
};
const rulesBy = (asked: any[] = []) => ({
  check: (calls: any[], o: any) => {
    asked.push({ calls, ...o });
    return BY_COMMAND[calls[0]?.command] ?? { action: null };
  },
});

test('Rules: a step a rule blocks is refused with the program’s own “reject”, one it asks about is a card even in Bypass', async () => {
  const { live, f } = await open(agyDef, { mode: 'bypass' });
  const asked: any[] = [];
  live.rules = rulesBy(asked);
  const blocked = await f.ask(CMD, OPTS);
  assert.deepEqual(f.outcome(blocked.id), ['deny']);
  assert.equal(asked[0].via, 'Antigravity CLI');
  assert.equal(asked[0].calls[0].kind, 'command');
  const pip = await f.ask(PIP, OPTS);
  assert.equal(f.outcome(pip.id), undefined, 'Bypass does not answer a rule’s Ask');
  assert.equal(live.approvals.get(pip.id)?.rule?.words, 'ask before installing');
  // A mode switch considers it again, and it stays.
  await live.configure({ mode: 'default' });
  await f.tick();
  assert.equal(live.approvals.get(pip.id)?.rule?.words, 'ask before installing');
  live.stop();
});

test('Rules: an Allow lets a step through where the program asks; Grok Build’s options; Custom checks its own steps itself', async () => {
  const a = await open(agyDef);
  a.live.rules = rulesBy();
  const ls = await a.f.ask(LS, OPTS);
  assert.deepEqual(a.f.outcome(ls.id), ['allow']);
  a.live.stop();
  const g = await open(grokDef);
  g.live.rules = rulesBy();
  const rm = await g.f.ask(CMD, GROK_OPTS);
  assert.deepEqual(g.f.outcome(rm.id), ['reject-once'], 'once, not always');
  const lsG = await g.f.ask(LS, GROK_OPTS);
  assert.deepEqual(g.f.outcome(lsG.id), ['allow-once']);
  g.live.stop();
  const c = await open(customDef, { ownTools: false });
  const asked: any[] = [];
  c.live.rules = rulesBy(asked);
  const cRm = await c.f.ask(CMD, OPTS);
  assert.deepEqual(asked, [], 'Custom asked Hydor before it asked here (server/agent/main.ts)');
  assert.ok(c.live.approvals.has(cRm.id));
  c.live.stop();
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`✓ ${name}`);
  } catch (e) {
    console.error(`✗ ${name}\n`, e);
    process.exitCode = 1;
  }
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(`${passed}/${tests.length} passed`);
process.exit(process.exitCode ?? 0);
