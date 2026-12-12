// Script tests for what the activity stats count per hour from a transcript: the time the agents worked (work_ms: each
// turn's span from its message to its last event, split over the hours it covers, a turn still running counted up to
// its last event and never twice) and the messages the person typed (not a scheduled run's task, a message from another
// session, a notice of the app, a subagent's reply, nor the first message of a session a program started).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/history/work-activity-test.ts && node dist/dev/work-activity-test.js
import assert from 'node:assert/strict';
import { AcpParser } from './acp.ts';
import { ClaudeParser } from './claude.ts';
import { CodexParser } from './codex.ts';
import { peerMessageText } from '../../shared/peer-message.ts';
import { runHead } from '../../shared/automations.ts';

const base = { retain: false, collectChunks: false, collectActivity: true };
const H = 3_600_000;
// 2026-11-05 10:00:00 UTC is the start of an hour.
const T0 = Date.UTC(2026, 10, 5, 10, 0, 0);
const iso = (ms: number) => new Date(ms).toISOString();
const hours = (act: { hours: Map<number, { workMs: number; typed: number; prompts: number }> } | null, field: 'workMs' | 'typed' | 'prompts') =>
  Object.fromEntries([...act!.hours.entries()].filter(([, c]) => c[field]).map(([h, c]) => [(h * H - T0) / H, c[field]]));
const total = (act: Parameters<typeof hours>[0], field: 'workMs' | 'typed' | 'prompts') => Object.values(hours(act, field)).reduce((a, b) => a + b, 0);

const user = (uuid: string, at: number, content: unknown) => JSON.stringify({ type: 'user', uuid, timestamp: iso(at), message: { role: 'user', content } });
const assistant = (uuid: string, at: number) =>
  JSON.stringify({ type: 'assistant', uuid, timestamp: iso(at), message: { id: `m_${uuid}`, role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: 5, output_tokens: 3 } } });

// ---- Claude Code: a turn across an hour boundary is split, and counts while it runs ------------------------------------
{
  const p = new ClaudeParser(base);
  p.feed(user('u1', T0 + 50 * 60_000, 'Build it'));
  p.feed(assistant('a1', T0 + 55 * 60_000));
  assert.deepEqual(hours(p.act, 'workMs'), { 0: 5 * 60_000 }, 'a turn still running counts up to its last event');
  p.feed(assistant('a2', T0 + 70 * 60_000));
  assert.deepEqual(hours(p.act, 'workMs'), { 0: 10 * 60_000, 1: 10 * 60_000 }, 'split over the hour it started in and the next');
  p.feed(user('u2', T0 + 3 * H, 'Next'));
  p.feed(assistant('a3', T0 + 3 * H + 30_000));
  p.finish();
  assert.equal(total(p.act, 'workMs'), 20 * 60_000 + 30_000, 'the idle time between turns does not count');
  assert.equal(total(p.act, 'workMs'), p.stats.workMs, 'the same total as the session’s own worked time');
  // A restart from the saved state adds the rest, not what was counted already.
  const q = new ClaudeParser(base);
  q.feed(user('u1', T0, 'Go'));
  q.feed(assistant('a1', T0 + 60_000));
  const again = ClaudeParser.fromState(q.toState(), base);
  again.feed(assistant('a2', T0 + 180_000));
  assert.equal(total(q.act, 'workMs'), 60_000);
  assert.equal(total(again.act, 'workMs'), 120_000, 'only the new part');
}

// ---- Claude Code: which messages are the person's ---------------------------------------------------------------------
{
  const p = new ClaudeParser(base);
  const run = `${runHead({ task: 'Nightly', when: 'Daily at 02:00', trigger: 'schedule', now: 'Thu 5 Nov 02:00' })}\nWhen it is done, call report_outcome.\n\nCheck the build.`;
  let n = 0;
  const say = (text: string) => p.feed(user(`u${n}`, T0 + n++ * 60_000, text));
  say('Fix the login bug');
  say(run);
  say(peerMessageText({ from: 'claude:abc', title: 'Other', text: 'Heads up' }));
  say('[Reply from the Hydor subagent "Helper" (claude:def)]\nDone.');
  say('Continue where you left off.');
  say('/commit');
  say('Thanks, now the tests');
  assert.equal(total(p.act, 'typed'), 3, 'three messages typed: the others came from a run, a session, a subagent and the app');
  assert.equal(total(p.act, 'prompts') >= 6, true, 'prompts counts the rest as it did (a message from a session is not one)');
}
{
  // The first message of a session a program started is the program's; later ones are the person's.
  for (const opts of [{ ...base, programStarted: true }, { ...base, sidechain: true }]) {
    const p = new ClaudeParser(opts);
    p.feed(user('u1', T0, 'Write the migration, here is the brief'));
    p.feed(assistant('a1', T0 + 1000));
    p.feed(user('u2', T0 + 60_000, 'Also add a test'));
    assert.equal(total(p.act, 'typed'), 1);
    assert.equal(total(p.act, 'prompts'), 2);
  }
  const person = new ClaudeParser(base);
  person.feed(user('u1', T0, 'Hello'));
  assert.equal(total(person.act, 'typed'), 1, 'a session the person started counts its first message');
}

// ---- Codex: the same from task events, and a turn carried across a restart --------------------------------------------
{
  const ev = (at: number, payload: object) => JSON.stringify({ timestamp: iso(at), type: 'event_msg', payload });
  const p = new CodexParser(base);
  p.feed(ev(T0 + 50 * 60_000, { type: 'task_started', turn_id: 't1' }));
  p.feed(ev(T0 + 70 * 60_000, { type: 'agent_message', message: 'working' }));
  assert.deepEqual(hours(p.act, 'workMs'), { 0: 10 * 60_000, 1: 10 * 60_000 });
  const again = CodexParser.fromState(p.toState(), base);
  again.feed(ev(T0 + 80 * 60_000, { type: 'task_complete', turn_id: 't1' }));
  assert.deepEqual(hours(again.act, 'workMs'), { 1: 10 * 60_000 }, 'the restart adds only the rest of the turn');
  again.feed(ev(T0 + 5 * H, { type: 'agent_message', message: 'outside a turn' }));
  assert.equal(total(again.act, 'workMs'), 10 * 60_000, 'nothing counts outside a turn');
}

// ---- ACP agents: a turn counts when it ends ---------------------------------------------------------------------------
{
  const p = new AcpParser(base);
  for (const l of [
    { t: 'meta', ts: T0, agent: 'console', name: 'Custom', cwd: '/tmp' },
    { t: 'prompt', ts: T0 + 30 * 60_000, id: 'p1', text: 'Hello' },
    { t: 'end', ts: T0 + 90 * 60_000, stopReason: 'end_turn' },
    { t: 'prompt', ts: T0 + 3 * H, id: 'p2', text: 'Again' },
  ])
    p.feed(JSON.stringify(l));
  assert.deepEqual(hours(p.act, 'workMs'), { 0: 30 * 60_000, 1: 30 * 60_000 });
  assert.equal(total(p.act, 'typed'), 2);
}

console.log('work-activity-test: ok');
