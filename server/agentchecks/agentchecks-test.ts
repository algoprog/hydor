// Checks for the agent checks that need no program: the table of what Hydor's code says (DECLARED) and how a result is compared
// with it, the settings, what changed between two runs, the choice of the cheapest model, the cost shown first, the store, the
// weekly times, the routes and the Inbox note, and the text of the result. The whole run against stand-in programs is bench-test.ts.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agentchecks/agentchecks-test.ts
//   DATA_DIR=/tmp/hydor-test-agentchecks PRICES_URL= node dist/dev/agentchecks-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import {
  CHECKS,
  CHECK_PROGRAMS,
  DECLARED,
  FORKABLE,
  changesBetween,
  cleanCheckSettings,
  compare,
  differencesOf,
  tally,
  type CheckId,
  type CheckProgram,
  type CheckResult,
  type CheckRun,
  type ProgramResult,
} from '../../shared/agent-checks.ts';
import type { ModelOption } from '../../shared/types.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { setPriceOverrides } from '../prices.ts';
import { agentChecks, engine, lastSlot, newsOf, nextSlot } from './index.ts';
import { afterMessage, anchorOf, Probe } from './checks.ts';
import { ClaudeParser } from '../history/claude.ts';
import { estimateRun, measuredBy } from './estimate.ts';
import { sweepHistory, tidyHistory } from './run.ts';
import { chooseModels, cheapestFirst, lowestEffort, nameRank, otherEffort } from './models.ts';
import { renderCost, renderDifferences, renderEstimate, renderTable } from './report.ts';
import { addRun, KEEP_RUNS, lastRun, runsOf, setSettings, settingsOf } from './store.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-agentchecks-'));
const db = openDb(path.join(tmp, 'test.db'));
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const pass = (ms = 5): CheckResult => ({ outcome: 'pass', ms });
const res = (id: CheckProgram, over: Partial<Record<CheckId, CheckResult['outcome']>> = {}, version = '1.0.0'): ProgramResult => ({
  id,
  state: 'done',
  version,
  checks: Object.fromEntries(CHECKS.map((c) => [c.id, { outcome: over[c.id] ?? (DECLARED[id][c.id].says === 'no' ? 'unsupported' : 'pass'), ms: 5 } as CheckResult])),
});
const run = (programs: ProgramResult[], over: Partial<CheckRun> = {}): CheckRun => ({ id: `r${Math.random()}`, trigger: 'manual', startedAt: 1, endedAt: 2, programs, differences: differencesOf(programs), ...over });

test('every program has a declaration for every check, with the reason in a line', () => {
  for (const p of CHECK_PROGRAMS) for (const c of CHECKS) {
    const d = DECLARED[p.id][c.id];
    assert.ok(d && ['yes', 'no', 'offered'].includes(d.says), `${p.id}/${c.id}`);
    assert.ok(d.why.length > 10 && !d.why.includes('\n'), `${p.id}/${c.id} says why`);
  }
});

test('the declared forks are the ones Hydor offers', () => {
  for (const p of CHECK_PROGRAMS) assert.equal(DECLARED[p.id].fork.says !== 'no', FORKABLE[p.id], p.id);
  assert.deepEqual(CHECK_PROGRAMS.filter((p) => FORKABLE[p.id]).map((p) => p.id).sort(), ['claude', 'codex', 'custom']);
});

test('a difference is marked: broken, more, lacks; agreement is none', () => {
  assert.equal(compare('claude', 'tool', pass()), null);
  assert.equal(compare('claude', 'tool', { outcome: 'fail', note: 'it did not call the tool', ms: 1 })?.kind, 'broken');
  assert.equal(compare('claude', 'tool', { outcome: 'unsupported', ms: 1 })?.kind, 'lacks');
  // Hydor offers no fork for Gemini CLI: one that works is a difference to know of, one that does not is not.
  assert.equal(compare('gemini', 'fork', pass())?.kind, 'more');
  assert.equal(compare('gemini', 'fork', { outcome: 'unsupported', ms: 1 }), null);
  assert.equal(compare('gemini', 'fork', { outcome: 'fail', ms: 1 }), null);
  // What Hydor does when the program offers it: a program that says it cannot is no difference, one that says it can and fails is.
  assert.equal(compare('gemini', 'image', { outcome: 'unsupported', ms: 1 }), null);
  assert.equal(compare('gemini', 'image', { outcome: 'fail', ms: 1 })?.kind, 'broken');
  assert.equal(compare('gemini', 'start', { outcome: 'skipped', ms: 0 }), null);
  assert.equal(compare('gemini', 'start', undefined), null);
  assert.match(compare('codex', 'usage', { outcome: 'fail', note: 'no tokens', ms: 1 })!.text, /Codex: “Reports usage” did not work \(no tokens\)/);
});

test('differencesOf finds each difference of a run again, and tally counts the cells', () => {
  const p = [res('claude'), res('opencode', { tool: 'fail', resume: 'fail' })];
  const d = differencesOf(p);
  assert.deepEqual(d.map((x) => `${x.program}/${x.check}/${x.kind}`), ['opencode/tool/broken', 'opencode/resume/broken']);
  assert.deepEqual(tally(p[1]), { passed: 8, failed: 2, unsupported: 1, skipped: 0 });
});

test('the weekly settings are cleaned', () => {
  assert.deepEqual(cleanCheckSettings({ weekly: true, day: 9, time: '25:00', skip: ['goose', 'nope', 'goose'] }), { weekly: true, day: 1, time: '03:00', onlyUpdated: true, skip: ['goose'] });
  assert.equal(cleanCheckSettings({ time: '07:30', day: 0 }).time, '07:30');
  assert.equal(cleanCheckSettings('x').weekly, false);
});

test('changes between two runs: new differences, gone ones, updated programs', () => {
  const before = run([res('claude', {}, '2.1.0'), res('opencode', { tool: 'fail' })]);
  const now = run([res('claude', { image: 'fail' }, '2.2.0'), res('opencode')]);
  const c = changesBetween(before, now);
  assert.deepEqual(c.fresh.map((d) => `${d.program}/${d.check}`), ['claude/image']);
  assert.deepEqual(c.gone.map((d) => `${d.program}/${d.check}`), ['opencode/tool']);
  assert.deepEqual(c.updated, [{ program: 'claude', from: '2.1.0', to: '2.2.0' }]);
  assert.deepEqual(changesBetween(now, now), { fresh: [], gone: [], updated: [] });
  assert.equal(changesBetween(null, run([res('claude')])).fresh.length, 0);
});

test('the Inbox note says what changed, and nothing when nothing did', () => {
  const before = run([res('claude', {}, '2.1.0')]);
  assert.equal(newsOf(before, run([res('claude', {}, '2.1.0')])), null);
  const n = newsOf(before, run([res('claude', { stop: 'fail' }, '2.2.0')]))!;
  assert.match(n.title, /a new difference/);
  assert.match(n.detail, /Claude Code: “Stops mid-turn” did not work/);
  assert.match(n.detail, /Claude Code updated from 2.1.0 to 2.2.0/);
  assert.match(newsOf(before, run([res('claude', {}, '2.2.0')]))!.title, /updated, nothing differs/);
});

test('names that say small are the cheapest, and a program’s own default is the last resort', () => {
  assert.ok(nameRank({ value: 'claude-haiku-5-5' }) < nameRank({ value: 'claude-sonnet-5-5' }));
  assert.ok(nameRank({ value: 'claude-sonnet-5-5' }) < nameRank({ value: 'claude-opus-5-5' }));
  assert.deepEqual(cheapestFirst([{ value: 'big-pro', label: 'Big Pro' }, { value: 'gpt-mini', label: 'GPT mini', isDefault: true }, { value: 'x', label: 'X' }]), ['gpt-mini', 'x', 'big-pro']);
  assert.equal(lowestEffort(['medium', 'high', 'low']), 'low');
  assert.equal(lowestEffort(['minimal', 'medium']), 'minimal');
  assert.equal(lowestEffort(['none']), undefined);
  assert.equal(otherEffort(['low', 'medium', 'high'], 'low'), 'medium');
  assert.equal(otherEffort(['low', 'medium', 'high'], 'high'), 'low');
  assert.equal(otherEffort(['low'], 'low'), undefined);
});

test('the tiers’ picks decide the model when the program lists them', () => {
  const models: ModelOption[] = ['opus', 'sonnet', 'haiku'].map((v) => ({ value: v, label: v, efforts: [] }));
  assert.deepEqual(chooseModels(models, { quick: { model: 'sonnet' }, standard: { model: 'opus' } }), { cheap: models[1], other: models[0] });
  // A pick the program does not list is ignored: the names decide.
  const got = chooseModels(models, { quick: { model: 'gone' }, standard: { model: 'also-gone' } });
  assert.equal(got.cheap?.value, 'haiku');
  assert.equal(got.other?.value, 'sonnet');
  assert.equal(chooseModels([]).cheap, undefined);
});

test('the cost shown first: calls, tokens, dollars where a price is known, and what is unknown', () => {
  setPriceOverrides(db, { 'cheap-model': { input: 1, output: 4 } });
  const e = estimateRun(db, { programs: [{ id: 'gemini', installed: true, model: 'cheap-model' }, { id: 'goose', installed: true }, { id: 'qwen', installed: false }] });
  assert.equal(e.programs.length, 3);
  assert.equal(e.programs[2].installed, false);
  assert.equal(e.turns, 28);
  const g = e.programs[0];
  assert.equal(g.usd, Math.round(((g.tokensIn * 1 + g.tokensOut * 4) / 1e6) * 1e10) / 1e10);
  assert.equal(e.programs[1].usd, null);
  assert.equal(e.partial, true);
  assert.ok(e.usd > 0 && e.minutes >= 15);
  assert.match(renderEstimate(e), /about 28 model calls/);
  assert.match(renderEstimate(e), /Qwen Code\s+not installed/);
  const none = estimateRun(db, { programs: [] });
  assert.deepEqual([none.turns, none.usd, none.partial], [0, 0, false]);
});

test('the settings and the runs are kept, newest first, a few of them', () => {
  assert.equal(settingsOf(db).weekly, false);
  assert.equal(setSettings(db, { weekly: true, day: 3 }).day, 3);
  assert.equal(settingsOf(db).weekly, true);
  assert.equal(setSettings(db, { time: '22:15' }).day, 3);
  assert.equal(lastRun(db), null);
  for (let i = 0; i < KEEP_RUNS + 3; i++) addRun(db, run([res('claude')], { id: `run${i}` }));
  const runs = runsOf(db);
  assert.equal(runs.length, KEEP_RUNS);
  assert.equal(runs[0].id, `run${KEEP_RUNS + 2}`);
  addRun(db, { ...runs[2], stopped: true });
  // The newest run that was not stopped stands for the last.
  assert.notEqual(lastRun(db)?.stopped, true);
  assert.equal(runsOf(db).filter((r) => r.id === runs[2].id).length, 1);
});

test('the weekly time is the latest day and hour that has come', () => {
  // Wednesday 2026-12-09 10:00 local.
  const now = new Date(2026, 11, 9, 10, 0).getTime();
  const at = (day: number, time: string) => new Date(lastSlot(now, day, time));
  assert.deepEqual([at(3, '03:00').getDate(), at(3, '03:00').getHours()], [9, 3]);
  // Later today has not come: last week's.
  assert.equal(at(3, '11:00').getDate(), 2);
  assert.equal(at(1, '03:00').getDate(), 7);
  assert.equal(at(0, '03:00').getDate(), 6);
  assert.equal(new Date(nextSlot(now, 3, '11:00')).getDate(), 9);
  assert.equal(nextSlot(now, 3, '03:00') - lastSlot(now, 3, '03:00'), 7 * 86_400_000);
});

test('the text of the result marks each difference and says what it used', () => {
  const r = run([res('claude'), res('opencode', { tool: 'fail' }), { id: 'qwen', state: 'not-installed', note: 'Not installed', checks: {} }]);
  r.programs[0].tokens = { in: 1000, out: 50, cached: 500 };
  r.programs[0].costUsd = 0.0012;
  const t = renderTable(r);
  assert.match(t, /OpenCode\s+✓\s+✗!/);
  assert.match(t, /Claude Code\s+✓\s+✓\s+✓/);
  assert.match(t, /Qwen Code\s+not installed/);
  assert.match(renderDifferences(r), /1 difference from what Hydor expects/);
  assert.match(renderDifferences(run([res('claude')])), /No differences/);
  assert.match(renderCost(r), /Claude Code: 1500 in, 50 out, \$0.0012/);
});

// ---- what came of a message, the cost from what was used, the mode that asks, and what a run takes away --------------------

const READY = 'Hydor agent check (ready). Reply with only the word READY.';
const it = (kind: string, id: string, ts: number, more: object = {}) => ({ kind, id, seq: 0, ts, ...more }) as never;

test('a stopped turn that a program closes at the next message is not the end of that message’s turn', () => {
  const sentAt = 10_000;
  // What Claude Code’s record gives after a Stop: the partial answer, the line that it was interrupted, then (at the next message)
  // the stopped turn’s own row, written with the time of its last line, which is just before the message was sent.
  const before = [it('user', 'u1', 1000, { text: 'long' }), it('assistant', 'a1', 9500, { text: '1\n2\n3' }), it('system', 's1', 9600, { text: 'Interrupted by user' })];
  const items = [...before, it('turn', 'turn:u1', 9800, { status: 'interrupted' }), it('user', 'u2', 10_100, { text: 'Hydor agent check (ready). Reply with only the word READY.' }), it('assistant', 'a2', 10_900, { text: 'READY' }), it('turn', 'turn:u2', 11_000, { status: 'completed' })];
  const got = afterMessage(items, READY, before.length, 0, sentAt);
  assert.equal((got.ended as { id: string }).id, 'turn:u2');
  assert.deepEqual(got.mine.filter((i) => i.kind === 'assistant').map((i) => (i as { text: string }).text), ['READY']);
  // Until the new turn has ended: no end, and what the stopped one left is not its answer.
  const early = afterMessage(items.slice(0, 5), READY, before.length, 0, sentAt);
  assert.equal(early.ended, undefined);
  assert.deepEqual(early.mine.map((i) => i.kind), ['user']);
  // Where the conversation does not show the message, what is new and written since it was sent (a row’s time can be a second late).
  const bare = [it('assistant', 'x', 5000, { text: 'old' }), it('turn', 't0', 5000, {}), it('turn', 't1', 9500, {}), it('assistant', 'y', 10_500, { text: 'new' }), it('turn', 't2', 10_600, {})];
  assert.equal((afterMessage(bare, 'Hydor agent check (nowhere). Not shown.', 2, 1, sentAt).ended as { id: string }).id, 't1');
  assert.deepEqual(afterMessage(bare, 'Hydor agent check (nowhere). Not shown.', 2, 1, sentAt).mine.map((i) => i.id), ['t1', 'y', 't2']);
});

/** A conversation as Codex shows it after the restart: three turns of the checks so far (the start, the tool, the approval). */
const earlier = (ts: number) => [
  it('user', 'u1', ts, { text: 'Hydor agent check (start). Remember the code word LANTERN-2304. Reply with only the word OK.' }),
  it('assistant', 'a1', ts + 1000, { text: 'OK' }),
  it('turn', 't1', ts + 1500, { status: 'completed' }),
  it('user', 'u2', ts + 2000, { text: 'Hydor agent check (tool). Call the Hydor tool list_tasks and reply with only the name of the scheduled task it lists.' }),
  it('assistant', 'a2', ts + 3000, { text: 'check-fe6d18' }),
  it('turn', 't2', ts + 3500, { status: 'completed', model: 'gpt-6-luna' }),
  it('user', 'u3', ts + 4000, { text: 'Hydor agent check (approval). Create a file named check-approve.txt.' }),
  it('assistant', 'a3', ts + 5000, { text: 'The workspace is read-only, so I can’t create the file directly.' }),
  it('turn', 't3', ts + 5500, { status: 'completed' }),
];

test('a reply is what follows the message that was sent, however little or much of the conversation the app showed before it', () => {
  const resume = 'Hydor agent check (resume). What was the code word I gave you at the start? Reply with only the code word.';
  const old = earlier(1_000_000);
  const now = [...old, it('user', 'u4', 1_100_000, { text: resume }), it('assistant', 'a4', 1_100_800, { text: 'LANTERN-2304' }), it('turn', 't4', 1_101_000, { status: 'completed' })];
  // The app had not read the session again when the check looked: it held nothing, and a moment later all of it. The first user item
  // of the conversation is not the message, and the first turn row is not its turn.
  // What the check did before: the first user item at or after what it had seen (nothing), so the answers of the first turns were read as its.
  const first = now.slice(now.findIndex((x: { kind: string }) => x.kind === 'user'));
  assert.equal(first.filter((i: { kind: string }) => i.kind === 'assistant').map((i: { text: string }) => i.text).join('\n'), 'OK\ncheck-fe6d18\nThe workspace is read-only, so I can’t create the file directly.\nLANTERN-2304');
  const got = afterMessage(now, resume, 0, 0, 1_100_000);
  assert.deepEqual(got.mine.map((i) => i.id), ['u4', 'a4', 't4']);
  assert.equal((got.ended as { id: string }).id, 't4');
  assert.equal(got.mine.filter((i) => i.kind === 'assistant').map((i) => (i as { text: string }).text).join('\n'), 'LANTERN-2304');
  // The message is not in the conversation yet: nothing of the earlier turns is taken for its answer.
  const wait = afterMessage(old, resume, 0, 0, 1_100_000);
  assert.deepEqual(wait.mine, []);
  assert.equal(wait.ended, undefined);
  // The same words sent twice are two messages: the last is the one that was sent last (the checks word each of theirs differently).
  const twice = [...now, it('user', 'u5', 1_200_000, { text: resume }), it('assistant', 'a5', 1_200_500, { text: 'again' })];
  assert.deepEqual(afterMessage(twice, resume, 0, 0, 1_200_000).mine.map((i) => i.id), ['u5', 'a5']);
  // What names a message: its start, and "(fork)" is not "(fork, again)".
  assert.equal(anchorOf(resume), 'Hydor agent check (resume)');
  assert.notEqual(anchorOf('Hydor agent check (fork). x'), anchorOf('Hydor agent check (fork, again). x'));
  assert.equal(afterMessage([it('user', 'f', 5, { text: 'Hydor agent check (fork, again). x' })], 'Hydor agent check (fork). x', 0, 0, 100_000).mine.length, 0);
});

test('after a restart the check waits until the session shows what it showed before, then reads only the answer to its own message', async () => {
  const resume = 'Hydor agent check (resume). What was the code word I gave you at the start? Reply with only the code word.';
  const base = Date.now() - 600_000;
  const whole = earlier(base);
  let reads = 0;
  let sent = false;
  const timeline = () => {
    reads++;
    // The app has not read the session yet: empty for the first reads, then the whole conversation.
    const shown = reads <= 3 ? [] : whole;
    return { body: { items: sent ? [...shown, it('user', 'u4', Date.now() - 50, { text: resume }), it('assistant', 'a4', Date.now(), { text: 'LANTERN-2304' }), it('turn', 't4', Date.now(), { status: 'completed' })] : shown } };
  };
  const { probe, calls } = probeOver('codex', {
    'GET /api/sessions/:key/timeline?limit=400': timeline,
    'POST /api/sessions/:key/message': () => ((sent = true), { body: { ok: true } }),
    'GET /api/sessions/:key': () => ({ body: { live: { status: 'idle' }, overlay: { approvals: [] } } }),
  });
  probe.held = { key: 'k', n: whole.length, last: 'a3' };
  await probe.settle('k');
  assert.ok(reads >= 4, `it waited for the conversation (${reads} reads)`);
  assert.equal(calls.filter((c) => c.startsWith('POST')).length, 0, 'nothing was sent while the session showed nothing');
  const t = await probe.turn('k', resume);
  assert.equal(t.reply, 'LANTERN-2304');
  assert.equal(t.ended.id, 't4');
  // Even where the check looked before the conversation was there (nothing held to wait for), the answer is the one to its message.
  reads = 0;
  sent = false;
  probe.held = undefined;
  const t2 = await probe.turn('k', resume);
  assert.equal(t2.reply, 'LANTERN-2304');
});

test('Claude Code’s own transcript, in the order a real stop check wrote it: the next message is sent a moment after the stop, and the stopped turn’s late row is not its end', () => {
  const at = (s: number) => new Date(Date.UTC(2026, 11, 8, 10, 0, 0) + s * 1000).toISOString();
  const ms = (s: number) => Date.parse(at(s));
  const user = (uuid: string, s: number, text: string) => ({ type: 'user', uuid, timestamp: at(s), message: { role: 'user', content: text } });
  const assistant = (uuid: string, s: number, text: string) => ({ type: 'assistant', uuid, timestamp: at(s), message: { id: `m_${uuid}`, role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text }], usage: { input_tokens: 5, output_tokens: 3 } } });
  const p = new ClaudeParser({ retain: true, collectChunks: false });
  const feed = (xs: object[]) => xs.forEach((x) => p.feed(JSON.stringify(x)));
  feed([user('u1', 0, 'Write the numbers'), assistant('a1', 3.8, '1\n2\n3')]);
  const seen = p.items.length;
  const turnsBefore = p.items.filter((i) => i.kind === 'turn').length;
  // Stopped at 4.0 s, the next message sent 0.3 s later; Claude Code writes its reply after that.
  feed([{ type: 'user', uuid: 'ui', timestamp: at(4), message: { role: 'user', content: [{ type: 'text', text: '[Request interrupted by user]' }] } }, user('u2', 4.3, 'Hydor agent check (ready). Reply with only the word READY.')]);
  const sentAt = ms(4.3);
  // What the check used to do: the first turn row after the ones it saw, written within a second of the message.
  const fresh = (x: { ts?: number }) => typeof x.ts !== 'number' || x.ts >= sentAt - 1100;
  const wasEnded = p.items.filter((i) => i.kind === 'turn').slice(turnsBefore).find(fresh) as { id: string } | undefined;
  assert.equal(wasEnded?.id, 'turn:u1', 'the stopped turn’s row looked like the end of the new message’s turn, with no reply in it: the check read “nothing”');
  assert.equal(afterMessage(p.items, READY, seen, turnsBefore, sentAt).ended, undefined, 'now it waits for the turn that follows the message');
  feed([assistant('a2', 5.5, 'READY')]);
  p.finish();
  const got = afterMessage(p.items, READY, seen, turnsBefore, sentAt);
  assert.equal((got.ended as { id: string }).id, 'turn:u2');
  assert.deepEqual(got.mine.filter((i) => i.kind === 'assistant').map((i) => (i as { text: string }).text), ['READY']);
});

test('the cost: what each program reads with every call is counted, and what an earlier run used replaces the guess', () => {
  const none = estimateRun(db, { earlier: [], programs: [{ id: 'claude', installed: true }, { id: 'codex', installed: true }, { id: 'gemini', installed: true }] });
  const [c, x, g] = none.programs;
  // Claude Code read about 920,000 tokens in 14 calls in its first real run, Codex about 465,000; the guess is near.
  assert.ok(c.tokensIn > 800_000 && c.tokensIn < 1_050_000, String(c.tokensIn));
  assert.ok(x.tokensIn > 400_000 && x.tokensIn < 520_000, String(x.tokensIn));
  assert.ok(g.tokensIn < x.tokensIn);
  assert.ok((c.tokensCached ?? 0) > 0 && (c.tokensCached ?? 0) < c.tokensIn);
  assert.equal(c.measuredAt, undefined);
  assert.match(renderEstimate(none), /Tokens read include the cached ones/);
  // An earlier run that went through the checks: its figures, from the newest such run; a run that was stopped or short does not count.
  const used = (tokens: { in: number; out: number; cached: number }, over: Partial<CheckRun> = {}, only: Partial<Record<CheckId, CheckResult['outcome']>> = {}) => {
    const p = res('claude', only);
    p.tokens = tokens;
    return run([p], { endedAt: 5000, ...over });
  };
  const newest = used({ in: 40_000, out: 900, cached: 700_000 });
  const older = used({ in: 1, out: 1, cached: 1 }, { endedAt: 4000 });
  const stopped = used({ in: 9, out: 9, cached: 9 }, { stopped: true });
  const short = used({ in: 7, out: 7, cached: 7 }, {}, { tool: 'skipped', approval: 'skipped', denial: 'skipped', image: 'skipped', stop: 'skipped', resume: 'skipped', fork: 'skipped', usage: 'skipped' });
  assert.deepEqual(measuredBy([stopped, short, newest, older], 'claude'), { read: 740_000, cached: 700_000, written: 900, at: 5000 });
  assert.equal(measuredBy([stopped, short], 'claude'), null);
  assert.equal(measuredBy([newest], 'codex'), null);
  const seen = estimateRun(db, { earlier: [stopped, newest, older], programs: [{ id: 'claude', installed: true }, { id: 'codex', installed: true }] });
  assert.equal(seen.programs[0].tokensIn, 740_000);
  assert.equal(seen.programs[0].tokensCached, 700_000);
  assert.equal(seen.programs[0].tokensOut, 900);
  assert.equal(seen.programs[0].measuredAt, 5000);
  assert.equal(seen.programs[1].measuredAt, undefined);
  assert.equal(seen.tokensIn, 740_000 + seen.programs[1].tokensIn);
  assert.match(renderEstimate(seen), /740k read as its run of 1970-01-01 used/);
  // Cached reads are priced as cache reads.
  setPriceOverrides(db, { 'cache-model': { input: 10, output: 40, cacheRead: 1 } });
  const priced = estimateRun(db, { earlier: [newest], programs: [{ id: 'claude', installed: true, model: 'cache-model' }] }).programs[0];
  assert.equal(priced.usd, (40_000 * 10 + 700_000 * 1 + 900 * 40) / 1e6);
});

/** A Probe over a scripted app: what it is asked, in order, is answered from `routes` by method and path. */
const probeOver = (id: CheckProgram, routes: Record<string, (body: any) => { status?: number; body?: unknown }>) => {
  const calls: string[] = [];
  const call = async (method: string, p: string, body?: unknown) => {
    calls.push(`${method} ${p}${body ? ' ' + JSON.stringify(body) : ''}`);
    const r = routes[`${method} ${p.replace(/^\/api\/sessions\/[^/]+/, '/api/sessions/:key')}`]?.(body) ?? { body: {} };
    return { status: r.status ?? 200, body: r.body ?? {} };
  };
  const api = { call, ok: async (m: string, p: string, b?: unknown) => (await call(m, p, b)).body } as never;
  const info = CHECK_PROGRAMS.find((x) => x.id === id)!;
  const probe = new Probe({ api, info, cwd: path.join(tmp, 'probe-' + id), taskName: 'task' });
  return { probe: probe as any, calls };
};

test('the session is put in the mode that asks before the approval checks: read only for Codex, read back; where it cannot be, those checks are not tried', async () => {
  let mode = 'auto';
  const set = (status = 200) => (b: { mode?: string }) => {
    if (status < 400 && b.mode) mode = b.mode;
    return { status, body: status < 400 ? { ok: true } : { error: 'No such mode' } };
  };
  const live = () => ({ body: { live: { status: 'idle', mode } } });
  const ok = probeOver('codex', { 'POST /api/sessions/:key/config': set(), 'GET /api/sessions/:key': live });
  ok.probe.modes = [{ value: 'plan' }, { value: 'read-only' }, { value: 'auto' }];
  await ok.probe.putInAskMode('k');
  assert.equal(mode, 'read-only');
  assert.equal(ok.probe.askNote, undefined);
  assert.ok(ok.calls.some((c) => /config \{"mode":"read-only"\}/.test(c)));
  // Refused.
  mode = 'auto';
  const refused = probeOver('codex', { 'POST /api/sessions/:key/config': set(400), 'GET /api/sessions/:key': live });
  refused.probe.modes = [{ value: 'read-only' }];
  await refused.probe.putInAskMode('k');
  assert.match(refused.probe.askNote, /could not put it in a mode that asks/);
  // Accepted but the session says it is in another mode.
  const stuck = probeOver('codex', { 'POST /api/sessions/:key/config': () => ({ body: { ok: true } }), 'GET /api/sessions/:key': live });
  stuck.probe.modes = [{ value: 'read-only' }];
  const fast = stuck.probe as { limits: { startMs: number } };
  fast.limits.startMs = 1000;
  await stuck.probe.putInAskMode('k');
  assert.match(stuck.probe.askNote, /could not put it in a mode that asks: it is in “auto”, not “read-only”/);
  // A program with no such mode in its list is left as it is (there is nothing to put it in).
  const none = probeOver('gemini', { 'GET /api/sessions/:key': live });
  none.probe.modes = [{ value: 'plan' }];
  await none.probe.putInAskMode('k');
  assert.equal(none.probe.askNote, undefined);
  assert.equal(none.calls.length, 0);
});

test('a run takes away what the programs kept of it, and only that: Claude Code’s folders and open-session files, Codex’s rollouts of its folder', () => {
  const root = path.join(tmp, 'hydor-agent-checks-AbC123');
  const other = path.join(tmp, 'hydor-agent-checks-AbC1234'); // not the same folder, though its name starts as the run’s does
  const claude = path.join(tmp, 'claude-config', 'projects');
  const codex = path.join(tmp, 'codex-home', 'sessions', '2026', '12', '08');
  const enc = (p: string) => p.replace(/[^a-zA-Z0-9]/g, '-');
  for (const d of [`${enc(root)}-work-claude`, `${enc(root)}-data-probe`, `${enc(other)}-work-claude`, '-home-chris-project']) {
    fs.mkdirSync(path.join(claude, d), { recursive: true });
    fs.writeFileSync(path.join(claude, d, 'a1b2c3d4-0000-4000-8000-000000000001.jsonl'), '{}\n');
  }
  fs.mkdirSync(path.join(tmp, 'claude-config', 'sessions'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'claude-config', 'sessions', '111.json'), JSON.stringify({ pid: 111, sessionId: 'a', cwd: path.join(root, 'work', 'claude') }));
  fs.writeFileSync(path.join(tmp, 'claude-config', 'sessions', '222.json'), JSON.stringify({ pid: 222, sessionId: 'b', cwd: '/home/chris/project' }));
  fs.mkdirSync(codex, { recursive: true });
  const rollout = (name: string, cwd: string) => fs.writeFileSync(path.join(codex, name), JSON.stringify({ timestamp: 't', type: 'session_meta', payload: { id: name, cwd, instructions: 'x'.repeat(6000) } }) + '\n{"type":"event_msg"}\n');
  rollout('rollout-a.jsonl', path.join(root, 'work', 'codex'));
  rollout('rollout-b.jsonl', path.join(other, 'work', 'codex'));
  rollout('rollout-c.jsonl', '/home/chris/project');
  const gone = tidyHistory(root, Date.now() - 60_000, { claude: claude, codex: path.join(tmp, 'codex-home', 'sessions') });
  assert.equal(gone.length, 4);
  assert.deepEqual(fs.readdirSync(claude).sort(), [`${enc(other)}-work-claude`, '-home-chris-project'].sort());
  assert.deepEqual(fs.readdirSync(path.join(tmp, 'claude-config', 'sessions')), ['222.json']);
  assert.deepEqual(fs.readdirSync(codex).sort(), ['rollout-b.jsonl', 'rollout-c.jsonl']);
});

test('the leftovers of earlier runs are swept: those whose scratch folder is gone, never those of a folder that is still there', () => {
  const base = path.join(tmp, 'sweep');
  const live = path.join(base, 'hydor-agent-checks-Live01'); // a run under way
  const dead = path.join(base, 'hydor-agent-checks-Dead02'); // a run that ended, or was killed
  fs.mkdirSync(path.join(live, 'work'), { recursive: true });
  const claude = path.join(base, 'claude-config', 'projects');
  const codex = path.join(base, 'codex-home', 'sessions', '2026', '12', '08');
  const enc = (p: string) => p.replace(/[^a-zA-Z0-9]/g, '-');
  for (const d of [`${enc(live)}-work-claude`, `${enc(dead)}-work-claude`, `${enc(dead)}-work-codex`, '-home-chris-project']) {
    fs.mkdirSync(path.join(claude, d), { recursive: true });
    fs.writeFileSync(path.join(claude, d, 'a.jsonl'), '{}\n');
  }
  fs.mkdirSync(path.join(base, 'claude-config', 'sessions'), { recursive: true });
  fs.writeFileSync(path.join(base, 'claude-config', 'sessions', '1.json'), JSON.stringify({ cwd: path.join(dead, 'work', 'claude') }));
  fs.writeFileSync(path.join(base, 'claude-config', 'sessions', '2.json'), JSON.stringify({ cwd: path.join(live, 'work', 'claude') }));
  fs.mkdirSync(codex, { recursive: true });
  const rollout = (name: string, cwd: string) => fs.writeFileSync(path.join(codex, name), JSON.stringify({ timestamp: 't', type: 'session_meta', payload: { id: name, cwd } }) + '\n');
  rollout('rollout-dead.jsonl', path.join(dead, 'work', 'codex'));
  rollout('rollout-live.jsonl', path.join(live, 'work', 'codex'));
  rollout('rollout-mine.jsonl', '/home/chris/project');
  const gone = sweepHistory({ claude, codex: path.join(base, 'codex-home', 'sessions') });
  assert.equal(gone.length, 4, gone.join(' '));
  assert.deepEqual(fs.readdirSync(claude).sort(), [`${enc(live)}-work-claude`, '-home-chris-project'].sort());
  assert.deepEqual(fs.readdirSync(path.join(base, 'claude-config', 'sessions')), ['2.json']);
  assert.deepEqual(fs.readdirSync(codex).sort(), ['rollout-live.jsonl', 'rollout-mine.jsonl']);
  // A folder that is there under a link is the same folder: the run names it by either path, and both are taken away.
  const link = path.join(base, 'link');
  fs.symlinkSync(live, link);
  fs.mkdirSync(path.join(claude, `${enc(link)}-work-claude`));
  // (the folder's own project, the one named by the link, and the open-session file of the folder)
  assert.equal(tidyHistory([live, link], Date.now() - 60_000, { claude, codex: [] }).length, 3);
});

// ---- the routes and the Inbox, with the programs and the run replaced ----------------------------------------------------

test('the routes: the page’s state, settings, a run (409 while one runs), stop, and the Inbox note of a weekly run', async () => {
  const events: unknown[] = [];
  const app = Fastify();
  const d = { app, db, broadcast: (e: unknown) => events.push(e) } as unknown as Deps;
  agentChecks.routes!(d);
  const was = { ...engine };
  const claude = CHECK_PROGRAMS[0];
  engine.find = () => [{ info: claude, installed: true, bin: '/x/claude' }, ...CHECK_PROGRAMS.slice(1).map((info) => ({ info, installed: false }))];
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  let calls = 0;
  engine.run = (async (o: { trigger?: string; only?: CheckProgram[]; signal?: AbortSignal }) => {
    calls++;
    await held;
    return run([res('claude', calls === 1 ? {} : { stop: 'fail' }, calls === 1 ? '1.0.0' : '1.1.0')], { trigger: (o.trigger ?? 'manual') as 'manual', stopped: o.signal?.aborted || undefined });
  }) as typeof engine.run;
  try {
    const get = async (url: string) => (await app.inject({ method: 'GET', url })).json();
    const send = async (method: 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({ method, url, payload: payload as never });
    const s0 = await get('/api/agent-checks');
    assert.equal(s0.running, null);
    assert.equal(s0.estimate.programs.find((p: { id: string }) => p.id === 'claude').installed, true);
    assert.equal(s0.estimate.programs.find((p: { id: string }) => p.id === 'qwen').installed, false);
    assert.equal((await send('POST', '/api/agent-checks/run', { programs: ['nope'] })).statusCode, 400);
    assert.equal((await send('PUT', '/api/agent-checks/settings', { weekly: true, day: 2, time: '04:30', skip: ['goose'] })).json().settings.skip[0], 'goose');
    assert.equal(settingsOf(db).time, '04:30');
    // A run starts and answers with itself running; a second is refused.
    const started = await send('POST', '/api/agent-checks/run', { programs: ['claude'] });
    assert.equal(started.statusCode, 200);
    assert.equal(started.json().running.trigger, 'manual');
    assert.equal((await send('POST', '/api/agent-checks/run')).statusCode, 409);
    release();
    for (let i = 0; i < 100 && (await get('/api/agent-checks')).running; i++) await new Promise((r) => setTimeout(r, 20));
    const s1 = await get('/api/agent-checks');
    assert.equal(s1.running, null);
    assert.equal(s1.last.programs[0].id, 'claude');
    assert.equal((await get(`/api/agent-checks/runs/${s1.last.id}`)).id, s1.last.id);
    assert.equal((await app.inject({ method: 'GET', url: '/api/agent-checks/runs/none' })).statusCode, 404);
    assert.ok(events.some((e) => (e as { t: string }).t === 'toast'));
    assert.ok(events.some((e) => (e as { t: string; id?: string }).t === 'feature' && (e as { id: string }).id === 'agentchecks'));
    // A manual run puts nothing in the Inbox; a weekly one that differs from the run before does.
    assert.deepEqual(agentChecks.inbox!(d), []);
    const { startRun } = await import('./index.ts');
    startRun(d, 'weekly', ['claude']);
    for (let i = 0; i < 100 && (await get('/api/agent-checks')).running; i++) await new Promise((r) => setTimeout(r, 20));
    const inbox = agentChecks.inbox!(d);
    assert.equal(inbox.length, 1);
    assert.equal(inbox[0].kind, 'checks');
    assert.match(inbox[0].detail ?? '', /Stops mid-turn/);
    assert.match(inbox[0].path, /^\/settings/);
    assert.equal((await send('POST', '/api/agent-checks/news/dismiss')).statusCode, 200);
    assert.deepEqual(agentChecks.inbox!(d), []);
    assert.equal((await send('POST', '/api/agent-checks/stop')).statusCode, 200);
    // Nothing installed: a run says so.
    engine.find = () => CHECK_PROGRAMS.map((info) => ({ info, installed: false }));
    assert.equal((await send('POST', '/api/agent-checks/run')).statusCode, 400);
  } finally {
    Object.assign(engine, was);
    await app.close();
  }
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
}
console.log(`${passed}/${tests.length} passed`);
fs.rmSync(tmp, { recursive: true, force: true });
