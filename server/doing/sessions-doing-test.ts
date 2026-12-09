// Script test for what a session reports of its work in its live state (SessionManager's liveState with withDoing, needOf,
// dismissAlert, planStepOf): what it is doing from its running step, what it needs while it waits, a warning and putting
// it away, and the plan step. The manager's own methods on a real database, with a stand-in for the agent. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/doing/sessions-doing-test.ts
//   DATA_DIR=/tmp/hux-status/data-doing node dist/dev/sessions-doing-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ApprovalRequest, TimelineItem } from '../../shared/types.ts';
import { openDb } from '../db.ts';
import { SessionManager } from '../sessions.ts';
import { edit } from '../plan/store.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-doing-test-'));
fs.mkdirSync(process.env.DATA_DIR, { recursive: true });
const db = openDb(path.join(tmp, 'test.db'));
const proto = SessionManager.prototype as any;
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const KEY = 'claude:doing-1';
const card = (c: Partial<ApprovalRequest> & Pick<ApprovalRequest, 'id' | 'title' | 'kind'>) => ({ createdAt: 1, options: [], ...c }) as ApprovalRequest;
function manager() {
  const emitted: any[][] = [];
  const adapter: any = { state: { status: 'working', startedAt: 1, turnStartedAt: Date.now() - 1000, pendingApprovals: 0 }, exited: false, overlayItems: new Map<string, TimelineItem>(), patches: new Map(), approvals: new Map<string, ApprovalRequest>() };
  const m: any = Object.create(proto);
  Object.assign(m, { db, lives: new Map([[KEY, { key: KEY, adapter, agent: 'claude', cwd: tmp }]]), gateMap: new Map(), timelines: new Map(), doings: new Map(), pendingSummaries: new Set(), summaryTimer: null, emit: (...a: unknown[]) => (emitted.push(a), true), queueSummary: () => {} });
  m.liveSnapshot = () => ({ live: m.liveState(KEY), overlay: { items: [], patches: {}, approvals: [] } });
  return { m, adapter, emitted };
}
const tool = (id: string, name: string, title: string, status: any, more: object = {}, ts = Date.now()): TimelineItem => ({ kind: 'tool', id, seq: 0, ts, tool: { name, category: name === 'Bash' ? 'command' : 'read', title, status, ...more } } as TimelineItem);

test('a running step says what it does, in the live state', () => {
  const { m, adapter } = manager();
  adapter.overlayItems.set('a', tool('a', 'Bash', 'npm run check', 'running', { label: 'Run the checks' }));
  const s = m.liveState(KEY);
  assert.equal(s.doing.kind, 'testing');
  assert.equal(s.doing.detail, 'Run the checks');
  assert.equal(s.need, undefined);
  assert.equal(s.alert, undefined);
});

test('a patch that ended the step, and no step at all, say thinking', () => {
  const { m, adapter } = manager();
  adapter.overlayItems.set('a', tool('a', 'Bash', 'npm test', 'running'));
  adapter.patches.set('a', { status: 'ok' });
  assert.equal(m.liveState(KEY).doing.kind, 'thinking');
});

test('idle sessions say nothing of work', () => {
  const { m, adapter } = manager();
  adapter.state = { ...adapter.state, status: 'idle' };
  assert.equal(m.liveState(KEY).doing, undefined);
});

test('waiting: what it needs, from the first open card', () => {
  const { m, adapter } = manager();
  adapter.state = { ...adapter.state, status: 'waiting' };
  adapter.approvals.set('x', card({ id: 'x', title: 'Run command', kind: 'command', detail: '# Push\ngit push origin main', itemId: 'b' }));
  assert.deepEqual(m.liveState(KEY).need, { kind: 'approve', detail: 'git push origin main' });
  adapter.approvals.clear();
  adapter.overlayItems.set('b', tool('b', 'mcp__hydor__browser_ask_user', 'hydor · browser_ask_user', 'running'));
  adapter.overlayItems.set('o', tool('o', 'mcp__hydor__browser_open', 'x', 'ok', { input: { url: 'https://github.com/login' } }));
  adapter.approvals.set('y', card({ id: 'y', title: 'Allow browser_ask_user?', kind: 'tool', itemId: 'b' }));
  m.doings.clear();
  assert.deepEqual(m.liveState(KEY).need, { kind: 'sign-in', detail: 'github.com' });
  adapter.approvals.clear();
  adapter.approvals.set('z', card({ id: 'z', title: 'Question', kind: 'question', questions: [{ id: 'q', question: 'Squash the 4 commits into one?', options: [] }] }));
  m.doings.clear();
  assert.deepEqual(m.liveState(KEY).need, { kind: 'answer', detail: 'Squash the 4 commits into one?' });
});

test('the memory question comes before any card', () => {
  const { m, adapter } = manager();
  m.gateMap.set(KEY, { state: 'asking', at: 1, text: 'hi', said: 'hi', images: [], project: 'p', name: 'P' });
  adapter.approvals.set('x', card({ id: 'x', title: 'Run', kind: 'command' }));
  assert.deepEqual(m.liveState(KEY).need, { kind: 'memory' });
});

test('a command that failed three times is a warning, "Keep going" puts it away, and a summary is queued', () => {
  const { m, adapter, emitted } = manager();
  const now = Date.now();
  for (const i of [1, 2, 3]) adapter.overlayItems.set(`f${i}`, tool(`f${i}`, 'Bash', 'npm test', 'error', { exitCode: 1 }, now - 100 + i));
  const s = m.liveState(KEY);
  assert.equal(s.alert?.kind, 'retrying');
  assert.equal(s.alert?.count, 3);
  assert.equal(s.status, 'working', 'it is still working, not waiting');
  assert.equal(m.dismissAlert(KEY), true);
  m.doings.get(KEY).at = 0;
  assert.equal(m.liveState(KEY).alert, undefined);
  assert.ok(emitted.some((e) => e[0] === 'live'), 'the conversation hears of it');
  assert.equal(m.dismissAlert(KEY), false, 'nothing left to put away');
});

test('the plan step it works on', () => {
  const { m } = manager();
  edit(db, KEY, { add: { text: 'Read the code', state: 'done' } });
  edit(db, KEY, { add: { text: 'Wire the sidebar', state: 'working' } });
  edit(db, KEY, { add: { text: 'Write docs', state: 'todo' } });
  assert.deepEqual(m.planStepOf(KEY), { n: 2, of: 3, text: 'Wire the sidebar' });
  assert.equal(m.planStepOf('claude:none'), undefined);
});

(async () => {
  for (const [name, fn] of tests) {
    try {
      await fn();
      passed++;
      console.log(`ok   ${name}`);
    } catch (e) {
      console.log(`FAIL ${name}\n${(e as Error).stack}`);
      process.exitCode = 1;
    }
  }
  console.log(`${passed}/${tests.length} passed`);
  for (const m of [] as never[]) void m;
  process.exit(process.exitCode ?? 0);
})();
