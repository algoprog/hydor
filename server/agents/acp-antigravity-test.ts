// Script test for Antigravity CLI over ACP (server/agents/acp.ts): how its plan limit is read from a turn (durationMs, antigravityLimit),
// the config options it offers as its model and thinking level (selectOption, thoughtOption), the model and effort it sets through
// session/set_config_option, its tier, and the limit and sign-out a turn ends with, against a fake agent behind a fake runner.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/acp-antigravity-test.ts && CUDA_VISIBLE_DEVICES= DATA_DIR=/tmp/hydor-test-acp-antigravity node dist/dev/acp-antigravity-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AcpAgentDef } from '../../shared/types.ts';
import { HttpError } from '../auth.ts';
import { AcpLive, agyVerifyNeeded, antigravityLimit, durationMs, selectOption, thoughtOption, turnUse } from './acp.ts';

type Json = Record<string, any>;

// The durations a limit says when it lifts.
assert.equal(durationMs('143h57m55s'), (143 * 3600 + 57 * 60 + 55) * 1000);
assert.equal(durationMs('2h 39m'), (2 * 3600 + 39 * 60) * 1000);
assert.equal(durationMs('1d2h'), 26 * 3600 * 1000);
assert.equal(durationMs('45s'), 45_000);
assert.equal(durationMs('soon'), null);

// The limit a turn's own words name, and the ones that are none.
{
  const now = 1_000_000;
  const quota = 'API error (attempt 3): RESOURCE_EXHAUSTED (code 429): Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 2h39m52s.';
  assert.deepEqual(antigravityLimit({ error: quota }, now), { label: 'Usage limit', resetsAt: now + (2 * 3600 + 39 * 60 + 52) * 1000 });
  assert.deepEqual(
    antigravityLimit(
      { error: 'Internal error', data: { message: '⚠ Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 143h57m55s.' } },
      now,
    ),
    { label: 'Usage limit', resetsAt: now + (143 * 3600 + 57 * 60 + 55) * 1000 },
  );
  assert.deepEqual(antigravityLimit({ error: 'Your AI credits balance is too low to continue.' }, now), { label: 'AI credits', resetsAt: null });
  assert.deepEqual(antigravityLimit({ error: 'Weekly quota exhausted for your plan. Resets in 3d.' }, now), { label: 'Weekly limit', resetsAt: now + 3 * 86_400_000 });
  // Not a plan limit.
  assert.equal(antigravityLimit({ error: 'RESOURCE_EXHAUSTED (code 429)' }, now), null);
  assert.equal(antigravityLimit({ error: 'Rate limit exceeded. Try again later.' }, now), null);
  assert.equal(antigravityLimit({ error: 'Authentication required' }, now), null);
  // A turn with tool work, or a long one, that mentions the quota is not a stop.
  assert.equal(antigravityLimit({ text: 'Individual quota reached. Resets in 2h.', tools: 1 }, now), null);
  assert.equal(antigravityLimit({ text: `${'Here is how quotas work. '.repeat(20)}Individual quota reached.` }, now), null);
  // The agent's whole short answer, with no tools, is the limit.
  assert.deepEqual(
    antigravityLimit({ text: '⚠ Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 1h.' }, now),
    { label: 'Usage limit', resetsAt: now + 3_600_000 },
  );
  // Its ⚠ notice at the end of a reply after work is the limit too, however long the reply.
  const worked = `Tightened the layout and fixed the Overfull \\hbox line-breaks while verifying all 83 citations; waiting a few seconds for the final LaTeX pass to finish.${'.'.repeat(300)}`;
  for (const sep of ['\n', '\n\n', ' '])
    assert.deepEqual(
      antigravityLimit({ text: `${worked}${sep}⚠ Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 2h37m15s.`, tools: 8 }, now),
      { label: 'Usage limit', resetsAt: now + (2 * 3600 + 37 * 60 + 15) * 1000 },
      JSON.stringify(sep),
    );
  // Not when the notice is mid-reply, or the ⚠ line is about something else.
  assert.equal(antigravityLimit({ text: '⚠ Individual quota reached. Resets in 2h.\nI carried on anyway.', tools: 2 }, now), null);
  assert.equal(antigravityLimit({ text: 'Done.\n⚠ The build has warnings.', tools: 2 }, now), null);
}

// Google's account check, as a turn says it: only those words, with no tool work; or an error that says so.
{
  for (const text of ['\n\u26a0 Verification Required\n', '\u26a0\ufe0f Verification Required', 'Verification required.', 'VERIFICATION REQUIRED'])
    assert.equal(agyVerifyNeeded({ text, tools: 0 }), true, JSON.stringify(text));
  assert.equal(agyVerifyNeeded({ error: 'Eligibility check failed: Your current account is not eligible for Antigravity. Verify your account to continue.' }), true);
  assert.equal(agyVerifyNeeded({ error: 'PERMISSION_DENIED: verification required', tools: 3 }), true);
  for (const turn of [
    { text: 'Verification Required: the form needs a code before it can be sent.', tools: 0 },
    { text: 'The page says\n\u26a0 Verification Required', tools: 0 },
    { text: '\n\u26a0 Verification Required\n', tools: 1 },
    { text: '', tools: 0 },
    {},
    { error: 'Internal error', text: 'ok' },
  ])
    assert.equal(agyVerifyNeeded(turn), false, JSON.stringify(turn));
}

// The config options: the model, the thinking level, and no mode.
const CONFIG: Json[] = [
  {
    id: 'model',
    name: 'Model',
    category: 'model',
    type: 'select',
    currentValue: 'gemini-4-argon',
    options: [
      { value: 'gemini-4-argon', name: 'Gemini 4 Argon' },
      { value: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', description: 'Fast' },
    ],
  },
  // Antigravity's thinking level has no category.
  { id: 'thinking_level', name: 'Thinking', type: 'select', currentValue: 'high', options: ['low', 'medium', 'high', 'xhigh', 'max'].map((v) => ({ value: v, name: v })) },
];
{
  assert.deepEqual(selectOption(CONFIG, 'model'), {
    id: 'model',
    values: [
      { value: 'gemini-4-argon', name: 'Gemini 4 Argon', description: undefined },
      { value: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', description: 'Fast' },
    ],
    current: 'gemini-4-argon',
  });
  const grouped = [{ id: 'model', category: 'model', currentValue: 'a', options: [{ group: 'g', name: 'G', options: [{ value: 'a', name: 'A' }] }] }];
  assert.deepEqual(selectOption(grouped, 'model'), { id: 'model', values: [{ value: 'a', name: 'A', description: undefined }], current: 'a' });
  assert.equal(selectOption(CONFIG, 'mode'), null);
  assert.deepEqual(thoughtOption(CONFIG), { id: 'thinking_level', options: ['low', 'medium', 'high', 'xhigh', 'max'], current: 'high' });
}

/** A fake Antigravity-like agent: each prompt is answered by `script(n)`, as in acp-limit-test. Every request is kept in `calls`. */
type Step = { text?: string; tool?: boolean; error?: { code: number; message: string; data?: unknown }; stopReason?: string; result?: Json };
/** `newResult`: what session/new answers (default: CONFIG and a tier); `setOption`: the options after one is set (default: its value is current). */
type Fake = { newResult?: Json; setOption?: (options: Json[], id: string, value: string) => Json[] };
function fakeRunner(script: (n: number) => Step, fake: Fake = {}) {
  const runner: any = new EventEmitter();
  runner.meta = { runId: 'run1' };
  runner.stop = () => {};
  const calls: { method: string; params: Json }[] = [];
  runner.calls = calls;
  let options: Json[] = structuredClone(fake.newResult?.configOptions ?? CONFIG);
  let n = 0;
  const send = (m: Json) => setImmediate(() => runner.emit('line', JSON.stringify({ jsonrpc: '2.0', ...m }), false));
  const update = (u: Json) => send({ method: 'session/update', params: { sessionId: 's1', update: u } });
  runner.writeLine = (m: Json) => {
    if (m.method) calls.push({ method: m.method, params: m.params });
    if (m.id == null) return;
    switch (m.method) {
      case 'initialize':
        return send({ id: m.id, result: { protocolVersion: 1, agentCapabilities: {} } });
      case 'session/new':
        return send({ id: m.id, result: fake.newResult ? structuredClone(fake.newResult) : { sessionId: 's1', configOptions: structuredClone(options), _meta: { antigravity: { tier: 'g1-pro-tier' } } } });
      case 'session/set_model':
        return send({ id: m.id, result: {} });
      case 'session/set_config_option': {
        options = fake.setOption ? fake.setOption(options, m.params.configId, m.params.value) : options.map((c) => (c.id === m.params.configId ? { ...c, currentValue: m.params.value } : c));
        return send({ id: m.id, result: { configOptions: structuredClone(options) } });
      }
      case 'session/prompt': {
        const st = script(++n);
        if (st.tool) update({ sessionUpdate: 'tool_call', toolCallId: 't1', title: 'ls', kind: 'execute' });
        if (st.text) update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: st.text } });
        // The answer follows its updates.
        return setTimeout(() => send(st.error ? { id: m.id, error: st.error } : { id: m.id, result: { stopReason: st.stopReason ?? 'end_turn', ...st.result } }), 5);
      }
      default:
        return send({ id: m.id, error: { code: -32601, message: 'no' } });
    }
  };
  return runner;
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-acp-antigravity-'));
const agyDef: AcpAgentDef = { id: 'antigravity', name: 'Antigravity CLI', command: 'agy', args: ['acp'] };
const geminiDef: AcpAgentDef = { id: 'gemini', name: 'Gemini CLI', command: 'gemini', args: [] };

// The events of one turn, in order, and the agent's own record of its requests.
async function turn(id: string, step: Step, def = agyDef, fake: Fake = {}) {
  const runner = fakeRunner(() => step, fake);
  const live = new AcpLive(runner, { cwd: dir, id, def, transcript: path.join(dir, `${id}.jsonl`) });
  await live.boot(false);
  const events: string[] = [];
  live.on('limithit', (hit: unknown) => events.push('limithit'));
  live.on('signedout', () => events.push('signedout'));
  live.on('verifyneeded', () => events.push('verifyneeded'));
  live.on('result', () => events.push('result'));
  const calledOut: Json[] = [];
  live.on('call', (c: Json) => calledOut.push(c));
  await live.sendMessage('go', []);
  for (let i = 0; i < 100 && !events.includes('result'); i++) await new Promise((r) => setTimeout(r, 10));
  const transcript = fs.readFileSync(path.join(dir, `${id}.jsonl`), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { live, events, calls: runner.calls as { method: string; params: Json }[], made: calledOut, transcript };
}

// The session: its tier, its model and effort, and the config options it sets them through.
{
  const runnerRef = fakeRunner(() => ({ text: 'ok' }));
  const live = new AcpLive(runnerRef, { cwd: dir, id: 'agy', def: agyDef, transcript: path.join(dir, 'agy.jsonl') });
  const tiers: string[] = [];
  live.on('tier', (t: string) => tiers.push(t));
  await live.boot(false);
  assert.deepEqual(tiers, ['g1-pro-tier']);
  assert.deepEqual(
    live.models.map((m) => m.value),
    ['gemini-4-argon', 'gemini-3.8-flash'],
  );
  const levels = ['low', 'medium', 'high', 'xhigh', 'max'];
  for (const m of live.models) assert.deepEqual(m.efforts, levels);
  assert.equal(live.models[0].isDefault, true);
  assert.equal(live.state.model, 'gemini-4-argon');
  assert.equal(live.state.effort, 'high');

  const runner = runnerRef;
  await live.configure({ model: 'gemini-3.8-flash' });
  assert.equal(live.state.model, 'gemini-3.8-flash');
  await live.configure({ effort: 'max' });
  assert.equal(live.state.effort, 'max');
  const sets = runner.calls.filter((c: Json) => c.method === 'session/set_config_option');
  assert.deepEqual(sets.map((c: Json) => c.params), [
    { sessionId: 's1', configId: 'model', value: 'gemini-3.8-flash' },
    { sessionId: 's1', configId: 'thinking_level', value: 'max' },
  ]);
  assert.equal(runner.calls.some((c: Json) => c.method === 'session/set_model'), false);
  live.stop();
}

// A turn the plan's quota stops: 'limithit' is said before its result, with when the limit lifts.
{
  const hits: any[] = [];
  const live = new AcpLive(
    fakeRunner(() => ({
      error: { code: -32603, message: 'RESOURCE_EXHAUSTED (code 429): Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 2h.' },
    })),
    { cwd: dir, id: 'q', def: agyDef, transcript: path.join(dir, 'q.jsonl') },
  );
  await live.boot(false);
  const order: string[] = [];
  live.on('limithit', (hit: any) => {
    hits.push(hit);
    order.push('limithit');
  });
  const done = new Promise<void>((r) =>
    live.once('result', () => {
      order.push('result');
      r();
    }),
  );
  const before = Date.now();
  await live.sendMessage('go', []);
  await done;
  assert.deepEqual(order, ['limithit', 'result']);
  assert.equal(live.limitStopped, true);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].label, 'Usage limit');
  const want = before + 2 * 3600_000;
  assert.ok(typeof hits[0].resetsAt === 'number' && Math.abs(hits[0].resetsAt - want) < 60_000, `resetsAt ${hits[0].resetsAt}, want about ${want}`);
  live.stop();
}

// A sign-in that ended mid-session: the account shows signed out, and no limit.
{
  const { live, events } = await turn('s', { error: { code: -32603, message: 'Authentication expired. Please log back in.' } });
  assert.deepEqual(events, ['signedout', 'result']);
  assert.equal(live.signedOut, true);
  live.stop();
}

// Google's account check: the turn ends as if answered, with nothing but those words. Said before its result.
{
  const { live, events } = await turn('v', { text: '\n\u26a0 Verification Required\n' });
  assert.deepEqual(events, ['verifyneeded', 'result']);
  assert.equal(live.signedOut, true, 'a reply would only be turned away too');
  live.stop();
  // As an error it is no sign-out, whatever its code and its link say.
  const e = await turn('v2', { error: { code: -32000, message: 'Verify your account to continue: https://accounts.google.com/signin/continue?plt=/auth/x' } });
  assert.deepEqual(e.events, ['verifyneeded', 'result']);
  e.live.stop();
  // With tool work, or from another agent, those words are an ordinary reply.
  const tool = await turn('v3', { tool: true, text: '\u26a0 Verification Required' });
  assert.deepEqual(tool.events, ['result']);
  assert.equal(tool.live.signedOut, false);
  tool.live.stop();
  const other = await turn('v4', { text: '\u26a0 Verification Required' }, geminiDef);
  assert.deepEqual(other.events, ['result']);
  other.live.stop();
}

// A session that cannot be opened for its sign-in says which account to sign in to, and is no 401 (the page would take that
// for its own sign-in to Hydor); Google's account check is not called a sign-out.
{
  const refusing = (error: Json) => {
    const runner = fakeRunner(() => ({ text: 'ok' }));
    const write = runner.writeLine;
    runner.writeLine = (m: Json) =>
      m.method === 'session/new' ? setImmediate(() => runner.emit('line', JSON.stringify({ jsonrpc: '2.0', id: m.id, error }), false)) : write(m);
    return new AcpLive(runner, { cwd: dir, id: `r${Math.random().toString(36).slice(2)}`, def: agyDef, transcript: path.join(dir, 'refused.jsonl') });
  };
  await assert.rejects(refusing({ code: -32000, message: 'Authentication required' }).boot(false), (e: unknown) => {
    assert.ok(e instanceof HttpError);
    assert.equal(e.status, 409);
    assert.deepEqual(e.extra, { signIn: { agent: 'antigravity' } });
    assert.match(e.message, /^Antigravity CLI is not signed in/);
    return true;
  });
  for (const message of [
    'Verify your account to continue: https://accounts.google.com/signin/continue?plt=/auth/x',
    'Eligibility check failed for this account (auth)',
    'Verification required (authentication)',
  ])
    await assert.rejects(refusing({ code: -32603, message }).boot(false), (e: unknown) => !(e instanceof HttpError) && (e as Error).message === message);
}

// The same quota error from another agent is no limit of its plan.
{
  const { live, events } = await turn(
    'g',
    { error: { code: -32603, message: 'RESOURCE_EXHAUSTED (code 429): Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 2h.' } },
    geminiDef,
  );
  assert.deepEqual(events, ['result']);
  assert.equal(live.limitStopped, false);
  live.stop();
}

// A note of the app's own is a line of the transcript.
{
  const live = new AcpLive(fakeRunner(() => ({ text: 'ok' })), { cwd: dir, id: 'n', def: agyDef, transcript: path.join(dir, 'n.jsonl') });
  await live.boot(false);
  live.note('hello');
  const lines = fs.readFileSync(path.join(dir, 'n.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  assert.ok(lines.some((e) => e.t === 'note' && e.text === 'hello'), 'a note line for hello');
  live.stop();
}


// ---- the models: both lists at once (Antigravity CLI 1.5.21), and Grok Build's own ----------------------------------------------

const LEVEL_NAMES: Record<string, string> = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'XHigh' };
const pairs = (id: string, name: string, levels: string[]) => levels.map((l) => ({ modelId: `${id}-${l}`, name: `${name} (${LEVEL_NAMES[l]})` }));
const LISTED = [
  ...pairs('gemini-4-neon', 'Gemini 4 Neon', ['high', 'xhigh', 'medium', 'low']),
  ...pairs('gemini-4-carbon', 'Gemini 4 Carbon', ['medium', 'high', 'low']),
  ...pairs('gemini-4-hydrogen', 'Gemini 4 Hydrogen', ['high', 'xhigh', 'medium', 'low']),
  { modelId: 'gemini-pro-orchestrator-neon', name: 'Orchestrator (Neon)' },
  { modelId: 'gemini-pro-orchestrator', name: 'Orchestrator (Carbon)' },
  { modelId: 'gemini-pro-orchestrator-argon', name: 'Orchestrator (Argon)' },
  ...pairs('claude-opus-5-5', 'Claude Opus 5.5', ['low', 'medium', 'high']),
  ...pairs('claude-sonnet-5-5', 'Claude Sonnet 5.5', ['low', 'medium', 'high']),
];
assert.equal(LISTED.length, 20);
const MODELS8: [string, string][] = [
  ['gemini-4-neon', 'Gemini 4 Neon'],
  ['gemini-4-carbon', 'Gemini 4 Carbon'],
  ['gemini-4-hydrogen', 'Gemini 4 Hydrogen'],
  ['gemini-pro-orchestrator-neon', 'Orchestrator (Neon)'],
  ['gemini-pro-orchestrator', 'Orchestrator (Carbon)'],
  ['gemini-pro-orchestrator-argon', 'Orchestrator (Argon)'],
  ['claude-opus-5-5', 'Claude Opus 5.5'],
  ['claude-sonnet-5-5', 'Claude Sonnet 5.5'],
];
const option = (id: string, name: string, category: string, current: string, values: [string, string][]) => ({
  id,
  name,
  category,
  type: 'select',
  currentValue: current,
  options: values.map(([value, n]) => ({ value, name: n })),
});
const levelOption = (levels: string[], current: string) => option('thought_level', 'Thinking level', 'thought_level', current, levels.map((l) => [l, LEVEL_NAMES[l]] as [string, string]));
const MODE_OPTION = option('mode', 'Mode', 'mode', 'default', [['default', 'Default'], ['accept-edits', 'Accept edits'], ['plan', 'Plan']]);
const AGY_OPTIONS = (model = 'gemini-4-neon', levels: string[] | null = ['low', 'medium', 'high', 'xhigh'], level = 'high') => [
  option('model', 'Model', 'model', model, MODELS8),
  ...(levels ? [levelOption(levels, level)] : []),
  MODE_OPTION,
];
const AGY_NEW = {
  sessionId: 's1',
  models: { availableModels: LISTED, currentModelId: 'gemini-4-neon-high' },
  configOptions: AGY_OPTIONS(),
  _meta: { antigravity: { tier: { name: 'Google AI Pro', id: 'g1-pro-tier' } } },
};
/** What the agent answers when a model is set: the options of that model (Orchestrators have no thinking level; Carbon and Claude no xhigh). */
const AGY_SET = (options: Json[], id: string, value: string): Json[] => {
  if (id === 'thought_level') return options.map((c) => (c.id === id ? { ...c, currentValue: value } : c));
  if (id !== 'model') return options.map((c) => (c.id === id ? { ...c, currentValue: value } : c));
  const had = options.find((c) => c.id === 'thought_level')?.currentValue as string | undefined;
  if (/orchestrator/.test(value)) return AGY_OPTIONS(value, null);
  const levels = /carbon|claude/.test(value) ? ['low', 'medium', 'high'] : ['low', 'medium', 'high', 'xhigh'];
  return AGY_OPTIONS(value, levels, had && levels.includes(had) ? had : 'high');
};
{
  const runner = fakeRunner(() => ({ text: 'ok' }), { newResult: AGY_NEW, setOption: AGY_SET });
  const live = new AcpLive(runner, { cwd: dir, id: 'agy-both', def: agyDef, transcript: path.join(dir, 'agy-both.jsonl') });
  const tiers: unknown[] = [];
  live.on('tier', (t: unknown) => tiers.push(t));
  await live.boot(false);
  assert.deepEqual(tiers, [{ name: 'Google AI Pro', id: 'g1-pro-tier' }], 'the plan, as _meta names it');
  // The 8 models, not the 20 pairs; the thinking level is the other choice.
  assert.deepEqual(live.models.map((m) => [m.value, m.label]), MODELS8);
  for (const m of live.models) assert.deepEqual(m.efforts, ['low', 'medium', 'high', 'xhigh'], m.value);
  assert.deepEqual(live.models.filter((m) => m.isDefault).map((m) => m.value), ['gemini-4-neon']);
  assert.equal(live.state.model, 'gemini-4-neon', 'not the list’s "gemini-4-neon-high"');
  assert.equal(live.state.effort, 'high');
  // Its Default, Accept edits and Plan, with the app's Auto and Bypass among them (acp-modes.ts): five, Bypass last.
  assert.deepEqual(live.modes.map((m) => m.id), ['default', 'accept-edits', 'auto', 'plan', 'bypass']);
  assert.deepEqual(live.modes.map((m) => m.name), ['Ask', 'Accept edits', 'Auto', 'Plan', 'Bypass']);
  assert.equal(live.state.mode, 'default');

  const sets = () => runner.calls.filter((c: Json) => c.method === 'session/set_config_option').map((c: Json) => c.params);
  // A model is set through its option, never session/set_model.
  await live.configure({ model: 'gemini-4-carbon' });
  assert.deepEqual(sets(), [{ sessionId: 's1', configId: 'model', value: 'gemini-4-carbon' }]);
  assert.equal(runner.calls.some((c: Json) => c.method === 'session/set_model'), false);
  assert.equal(live.state.model, 'gemini-4-carbon');
  assert.equal(live.state.effort, 'high', 'the level stays: this model has it');
  assert.deepEqual(live.models.find((m) => m.value === 'gemini-4-carbon')!.efforts, ['low', 'medium', 'high'], 'this model’s own levels');
  assert.equal(live.models.length, 8);
  await live.configure({ effort: 'low' });
  assert.equal(live.state.effort, 'low');
  assert.deepEqual(sets()[1], { sessionId: 's1', configId: 'thought_level', value: 'low' });

  // An Orchestrator has no thinking level: none left to set, and none shown.
  await live.configure({ model: 'gemini-pro-orchestrator' });
  assert.deepEqual(sets()[2], { sessionId: 's1', configId: 'model', value: 'gemini-pro-orchestrator' });
  assert.equal(sets().length, 3, 'no effort was set with it');
  assert.equal(live.state.model, 'gemini-pro-orchestrator');
  assert.equal(live.state.effort, undefined);
  assert.deepEqual(live.models.find((m) => m.value === 'gemini-pro-orchestrator')!.efforts, []);
  assert.equal(live.models.length, 8);
  // And back to one that has them.
  await live.configure({ model: 'gemini-4-neon' });
  assert.equal(live.state.effort, 'high');
  assert.deepEqual(live.models.find((m) => m.value === 'gemini-4-neon')!.efforts, ['low', 'medium', 'high', 'xhigh']);
  await live.configure({ effort: 'xhigh' });
  assert.equal(live.state.effort, 'xhigh');
  live.stop();
}

// Grok Build's models say their own efforts, and its options have a thinking level and a model too: its models list stays.
{
  const grokDef: AcpAgentDef = { id: 'grok', name: 'Grok Build', command: 'grok', args: ['agent', 'stdio'] };
  const listed = {
    availableModels: [
      { modelId: 'grok-4.7', name: 'Grok 4.7', _meta: { reasoningEfforts: [{ value: 'low' }, { value: 'high', default: true }] } },
      { modelId: 'grok-4.7-fast', name: 'Grok 4.7 Fast', _meta: { reasoningEfforts: [{ value: 'low' }] } },
    ],
    currentModelId: 'grok-4.7',
  };
  const newResult = {
    sessionId: 's1',
    models: listed,
    configOptions: [option('model', 'Model', 'model', 'grok-4.7', [['grok-4.7', 'Grok 4.7'], ['grok-4.7-fast', 'Grok 4.7 Fast']]), levelOption(['low', 'high'], 'high')],
  };
  const runner = fakeRunner(() => ({ text: 'ok' }), { newResult });
  const live = new AcpLive(runner, { cwd: dir, id: 'grok-models', def: grokDef, transcript: path.join(dir, 'grok-models.jsonl') });
  await live.boot(false);
  assert.deepEqual(live.models.map((m) => [m.value, m.label, m.efforts, m.defaultEffort, m.isDefault]), [
    ['grok-4.7', 'Grok 4.7', ['low', 'high'], 'high', true],
    ['grok-4.7-fast', 'Grok 4.7 Fast', ['low'], undefined, undefined],
  ]);
  assert.equal(live.state.model, 'grok-4.7');
  assert.equal(live.state.effort, 'high');
  // Set as its list says: its own call, not an option.
  runner.calls.length = 0;
  await live.configure({ model: 'grok-4.7-fast' });
  assert.deepEqual(runner.calls.map((c: Json) => [c.method, c.params.modelId]), [['session/set_model', 'grok-4.7-fast']]);
  live.stop();
}

// ---- what a turn used ---------------------------------------------------------------------------------------------------------

const AGY_USAGE = { inputTokens: 2124, outputTokens: 2, cachedReadTokens: 12319, cachedWriteTokens: 0, thoughtTokens: 0, totalTokens: 14445 };
const grokAnswer = (usage: Json = {}) => ({
  stopReason: 'end_turn',
  _meta: {
    modelId: 'grok-4.7',
    totalTokens: 15200,
    inputTokens: 9000,
    outputTokens: 80,
    cachedReadTokens: 4000,
    usage: { inputTokens: 21000, outputTokens: 640, totalTokens: 21640, cachedReadTokens: 12000, cacheCreationTokens: 0, reasoningTokens: 210, modelCalls: 2, apiDurationMs: 4100, costUsdTicks: 312000000, numTurns: 2, ...usage },
  },
});
{
  // Antigravity CLI: its input leaves out what came from the cache (the total says so).
  assert.deepEqual(turnUse({ stopReason: 'end_turn', usage: AGY_USAGE }), { in: 2124, out: 2, cached: 12319 });
  assert.equal('usd' in turnUse({ usage: AGY_USAGE })!, false, 'no price');
  // Grok Build's, of every call of the turn (not the last call's fields beside it): its input holds the cache.
  const g = turnUse(grokAnswer())!;
  assert.deepEqual([g.in, g.out, g.cached], [9000, 640, 12000]);
  assert.ok(Math.abs(g.usd! - 0.0312) < 1e-12, `dollars ${g.usd}`);
  // A price it knows only a part of is none.
  for (const flag of ['costIsPartial', 'usageIsIncomplete']) {
    const p = turnUse(grokAnswer({ [flag]: true }))!;
    assert.deepEqual([p.in, p.out, p.cached], [9000, 640, 12000], flag);
    assert.equal('usd' in p, false, `${flag}: no price`);
  }
  assert.equal('usd' in turnUse(grokAnswer({ costUsdTicks: 0 }))!, false, 'a zero price is none');
  assert.equal('usd' in turnUse(grokAnswer({ costUsdTicks: undefined }))!, false);
  // A total that holds all three: the input has no cache in it; one that is less: the input holds the cache.
  assert.deepEqual(turnUse({ usage: { inputTokens: 100, outputTokens: 20, cachedReadTokens: 30, totalTokens: 150 } }), { in: 100, out: 20, cached: 30 });
  assert.deepEqual(turnUse({ usage: { inputTokens: 100, outputTokens: 20, cachedReadTokens: 30, totalTokens: 120 } }), { in: 70, out: 20, cached: 30 });
  // Nothing to count.
  assert.equal(turnUse({}), null);
  assert.equal(turnUse(null), null);
  assert.equal(turnUse(undefined), null);
  assert.equal(turnUse({ stopReason: 'end_turn' }), null);
  assert.equal(turnUse({ usage: {} }), null);
  assert.equal(turnUse({ usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 } }), null);
  assert.equal(turnUse({ usage: 'lots' }), null);
  assert.equal(turnUse({ _meta: { usage: { inputTokens: 'x' } } }), null);
}

// A turn's end notes what it used in the transcript, and the turn is one call of its model: Antigravity CLI and Grok Build.
{
  const agy = await turn('use-agy', { text: 'ok', result: { usage: AGY_USAGE } }, agyDef, { newResult: AGY_NEW, setOption: AGY_SET });
  const end = agy.transcript.filter((l) => l.t === 'end');
  assert.equal(end.length, 1);
  assert.deepEqual(end[0].used, { in: 2124, out: 2, cached: 12319 });
  assert.equal(end[0].stopReason, 'end_turn');
  assert.equal(agy.made.length, 1, 'one call');
  assert.deepEqual(agy.made[0].tokens, { in: 2124, cached: 12319, out: 2 });
  assert.equal(agy.made[0].model, 'gemini-4-neon');
  assert.equal(agy.made[0].usd, undefined);
  assert.match(agy.made[0].id, /^acp-run1-\d+$/);
  assert.deepEqual(agy.events, ['result']);
  agy.live.stop();

  const grokDef: AcpAgentDef = { id: 'grok', name: 'Grok Build', command: 'grok', args: ['agent', 'stdio'] };
  const grok = await turn('use-grok', { text: 'ok', result: grokAnswer() }, grokDef);
  const gend = grok.transcript.find((l) => l.t === 'end')!;
  assert.deepEqual([gend.used.in, gend.used.out, gend.used.cached], [9000, 640, 12000]);
  assert.ok(Math.abs(gend.used.usd - 0.0312) < 1e-12);
  assert.equal(grok.made.length, 1);
  assert.deepEqual(grok.made[0].tokens, { in: 9000, cached: 12000, out: 640 });
  assert.ok(Math.abs(grok.made[0].usd - 0.0312) < 1e-12);
  grok.live.stop();

  // Grok Build's, with a price it knows a part of: the tokens count, the dollars do not.
  const partial = await turn('use-grok-partial', { text: 'ok', result: grokAnswer({ costIsPartial: true }) }, grokDef);
  assert.equal('usd' in partial.transcript.find((l) => l.t === 'end')!.used, false);
  assert.equal(partial.made.length, 1);
  assert.equal(partial.made[0].usd, undefined);
  partial.live.stop();

  // Another ACP agent sending the same: not counted, and not in its transcript.
  const other = await turn('use-gemini', { text: 'ok', result: { usage: AGY_USAGE } }, geminiDef);
  assert.equal('used' in other.transcript.find((l) => l.t === 'end')!, false);
  assert.equal(other.made.length, 0);
  assert.deepEqual(other.events, ['result']);
  other.live.stop();
  const otherGrokShaped = await turn('use-gemini2', { text: 'ok', result: grokAnswer() }, geminiDef);
  assert.equal('used' in otherGrokShaped.transcript.find((l) => l.t === 'end')!, false);
  assert.equal(otherGrokShaped.made.length, 0);
  otherGrokShaped.live.stop();

  // An answer with no usage: an end line as before, and no call.
  const bare = await turn('use-none', { text: 'ok' });
  assert.equal('used' in bare.transcript.find((l) => l.t === 'end')!, false);
  assert.equal(bare.made.length, 0);
  bare.live.stop();

  // A turn that failed has no usage to note.
  const failed = await turn('use-failed', { error: { code: -32603, message: 'boom' } });
  assert.equal('used' in failed.transcript.find((l) => l.t === 'end')!, false);
  assert.equal(failed.made.length, 0);
  failed.live.stop();
}

fs.rmSync(dir, { recursive: true, force: true });
console.log('acp antigravity: ok');
