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
import { estimateRun } from './estimate.ts';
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
