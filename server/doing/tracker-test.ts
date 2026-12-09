// Checks for what a running session shows it is doing (tracker.ts): the newest running step, the kind held for a moment,
// several edits as one phrase, a command that keeps failing or went quiet, and a warning put away. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/doing/tracker-test.ts && node dist/dev/tracker-test.js
import assert from 'node:assert/strict';
import type { TimelineItem, ToolInfo } from '../../shared/types.ts';
import { DoingTracker, DWELL_MS, QUIET_MS } from './tracker.ts';

let passed = 0;
let total = 0;
const test = (name: string, fn: () => void) => {
  total++;
  try {
    fn();
    passed++;
  } catch (e) {
    console.log(`✗ ${name}\n${(e as Error).stack ?? e}`);
    process.exitCode = 1;
  }
};

const T0 = 1_000_000;
let n = 0;
const tool = (name: string, category: ToolInfo['category'], title: string, status: ToolInfo['status'], more: Partial<ToolInfo> = {}, ts = T0): TimelineItem => ({ kind: 'tool', id: `t${++n}`, seq: n, ts, tool: { name, category, title, status, ...more } as ToolInfo });
const bash = (cmd: string, status: ToolInfo['status'], more: Partial<ToolInfo> = {}, ts = T0) => tool('Bash', 'command', cmd, status, more, ts);
const input = (items: TimelineItem[], now: number, more: Partial<Parameters<DoingTracker['update']>[0]> = {}) => ({ status: 'working' as const, now, turnStartedAt: T0 - 100, items, ...more });

test('the newest running step is what it does; none running: thinking, or writing the reply', () => {
  const t = new DoingTracker();
  const items = [bash('git status', 'ok'), tool('Read', 'read', '/a/b/c.ts', 'running')];
  assert.deepEqual(t.update(input(items, T0 + 10)).doing, { kind: 'reading', detail: 'c.ts', since: T0 + 10 });
  const t2 = new DoingTracker();
  assert.equal(t2.update(input([bash('ls', 'ok')], T0 + 10)).doing?.kind, 'thinking');
  const t3 = new DoingTracker();
  const reply: TimelineItem = { kind: 'assistant', id: 'a1', seq: 1, ts: T0, text: 'Hi', streaming: true };
  assert.deepEqual(t3.update(input([reply], T0 + 10)).doing, { kind: 'writing', detail: 'the reply', since: T0 + 10 });
});

test('a step the live patches have ended is not running', () => {
  const t = new DoingTracker();
  const it = bash('npm test', 'running');
  assert.equal(t.update(input([it], T0 + 5, { patches: { [it.id]: { status: 'ok' } } })).doing?.kind, 'thinking');
});

test('a new kind replaces the one on show only after its moment', () => {
  const t = new DoingTracker();
  const a = bash('npm test', 'running');
  assert.equal(t.update(input([a], T0 + 100)).doing?.kind, 'testing');
  const b = tool('Read', 'read', '/x/y.ts', 'running');
  const early = t.update(input([a, b], T0 + 600));
  assert.equal(early.doing?.kind, 'testing');
  assert.equal(early.recheckAt, T0 + 100 + DWELL_MS);
  assert.equal(t.update(input([a, b], T0 + 100 + DWELL_MS)).doing?.kind, 'reading');
});

test('the same kind follows its detail at once', () => {
  const t = new DoingTracker();
  t.update(input([tool('Read', 'read', '/x/a.ts', 'running')], T0));
  assert.equal(t.update(input([tool('Read', 'read', '/x/b.ts', 'running')], T0 + 50)).doing?.detail, 'b.ts');
});

test('edits to several files close together read as "Editing 3 files"', () => {
  const t = new DoingTracker();
  const items = [tool('Edit', 'edit', '/a/one.ts', 'ok', {}, T0 + 1000), tool('Edit', 'edit', '/a/two.ts', 'ok', {}, T0 + 5000), tool('Edit', 'edit', '/a/three.ts', 'running', {}, T0 + 9000)];
  assert.deepEqual(t.update(input(items, T0 + 9500)).doing, { kind: 'editing', detail: '3 files', since: T0 + 9500 });
  const t2 = new DoingTracker();
  const old = [tool('Edit', 'edit', '/a/one.ts', 'ok', {}, T0), tool('Edit', 'edit', '/a/two.ts', 'running', {}, T0 + 60_000)];
  assert.equal(t2.update(input(old, T0 + 60_100)).doing?.detail, 'two.ts');
});

test('many pages read in a turn say how many', () => {
  const t = new DoingTracker();
  const items = Array.from({ length: 9 }, (_, i) => tool('WebFetch', 'web', `https://site${i}.org/p`, i === 8 ? 'running' : 'ok', {}, T0 + i));
  assert.equal(t.update(input(items, T0 + 20)).doing?.detail, '9 read');
});

test('the same command failing three times in a row is a warning, until it is dismissed', () => {
  const t = new DoingTracker();
  const items = [bash('npm test', 'error', { exitCode: 1 }, T0 + 1), bash('FOO=1 npm test', 'error', { exitCode: 1 }, T0 + 2), bash('npm  test', 'error', { exitCode: 2 }, T0 + 3), bash('git status', 'ok', {}, T0 + 4)];
  const out = t.update(input(items, T0 + 10));
  assert.equal(out.alert?.kind, 'retrying');
  assert.equal(out.alert?.count, 3);
  assert.equal(out.alert?.detail, 'npm test');
  assert.equal(t.dismiss(), true);
  assert.equal(t.update(input(items, T0 + 20)).alert, undefined);
  // Once it passes, a new run of failures starts from nothing.
  assert.equal(t.update(input([...items, bash('npm test', 'ok', {}, T0 + 30)], T0 + 40)).alert, undefined);
});

test('two failures, or a failure after a pass, is no warning; running again after three is', () => {
  const t = new DoingTracker();
  const two = [bash('make', 'error', { exitCode: 2 }, T0 + 1), bash('make', 'error', { exitCode: 2 }, T0 + 2)];
  assert.equal(t.update(input(two, T0 + 5)).alert, undefined);
  const again = [...two, bash('make', 'error', { exitCode: 2 }, T0 + 3), bash('make', 'running', {}, T0 + 4)];
  const out = new DoingTracker().update(input(again, T0 + 6));
  assert.equal(out.alert?.count, 3);
  assert.equal(out.alert?.running, true);
});

test('commands that wait are never failing or quiet', () => {
  const t = new DoingTracker();
  const items = [1, 2, 3].map((i) => bash('waitfor --pid 9 --timeout 1m', 'error', { exitCode: 1 }, T0 + i));
  assert.equal(t.update(input(items, T0 + 10)).alert, undefined);
});

test('a command that streams output and then says nothing for five minutes is quiet', () => {
  const t = new DoingTracker();
  const it = bash('npm run build', 'running', { liveOutput: 'compiling…\n' });
  assert.equal(t.update(input([it], T0 + 10)).alert, undefined);
  const grew = bash('npm run build', 'running', { liveOutput: 'compiling…\nstill\n' });
  const o1 = t.update(input([{ ...grew, id: it.id }], T0 + 1000));
  assert.equal(o1.alert, undefined);
  assert.equal(o1.recheckAt, T0 + 1000 + QUIET_MS);
  const quiet = t.update(input([{ ...grew, id: it.id }], T0 + 1000 + QUIET_MS));
  assert.equal(quiet.alert?.kind, 'quiet');
  assert.equal(quiet.alert?.detail, 'npm run build');
  assert.equal(quiet.alert?.since, T0 + 1000);
  t.dismiss();
  assert.equal(t.update(input([{ ...grew, id: it.id }], T0 + 1000 + QUIET_MS + 5)).alert, undefined);
});

test('a program that streams nothing never shows as quiet', () => {
  const t = new DoingTracker();
  const it = bash('npm run build', 'running');
  t.update(input([it], T0 + 10));
  assert.equal(t.update(input([it], T0 + 10 * QUIET_MS)).alert, undefined);
});

test('no warning while it waits for you, and a new turn forgets the last', () => {
  const t = new DoingTracker();
  const items = [1, 2, 3].map((i) => bash('npm test', 'error', { exitCode: 1 }, T0 + i));
  assert.equal(t.update(input(items, T0 + 10, { status: 'waiting' })).alert, undefined);
  assert.equal(t.update(input(items, T0 + 20)).alert?.kind, 'retrying');
  t.dismiss();
  assert.equal(t.update(input(items, T0 + 60_000, { turnStartedAt: T0 + 50_000 })).alert, undefined);
});

test('between turns it holds nothing', () => {
  const t = new DoingTracker();
  t.update(input([bash('npm test', 'running')], T0 + 10));
  assert.deepEqual(t.update({ status: 'idle', now: T0 + 20, items: [] }), {});
  assert.equal(t.update(input([bash('npm test', 'running')], T0 + 30)).doing?.since, T0 + 30);
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exitCode = 1;
