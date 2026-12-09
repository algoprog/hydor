// Script test for the cards the app holds itself in a session (a spending checkpoint: server/heldCards.ts): they show in
// the session's own cards and make it wait on you like an approval, an answer reaches the one that holds the card
// and no agent, and the notification offers the card's buttons (Keep going and Stop, with Raise and the cheaper model for the
// chats).
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/held-cards-test.ts
//   DATA_DIR=/tmp/hydor-test-held node dist/dev/held-cards-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ApprovalRequest, NotifyEvent } from '../shared/types.ts';
import { openDb } from './db.ts';
import { answerHeld, heldCards, registerCardProvider } from './heldCards.ts';
import { SessionManager } from './sessions.ts';
import { checkpointCard } from './budget/cards.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-held-test-'));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const proto = SessionManager.prototype as any;

const card: ApprovalRequest = checkpointCard({ id: 'budget-1', title: 'Spent $3.00 of $5.00', detail: 'Paused.', raise: 'Raise the cap to $10.00', cheaper: 'Switch to Standard (Sonnet)' });
let held: ApprovalRequest[] = [card];
const answered: { key: string; id: string; decision: string }[] = [];
registerCardProvider({
  cards: (key) => (key === 'claude:held1' ? held : []),
  answer: async (key, id, a) => {
    if (id !== card.id) return false;
    answered.push({ key, id, decision: a.decision });
    held = [];
    return true;
  },
});

function manager() {
  const notices: NotifyEvent[] = [];
  const agentAnswers: string[] = [];
  const adapter: any = {
    state: { status: 'idle', startedAt: 1, pendingApprovals: 0 },
    exited: false,
    approvals: new Map(),
    overlay: () => ({ items: [], patches: {}, approvals: [] }),
    answerAside: () => false,
    answer: async (id: string) => void agentAnswers.push(id),
  };
  const m: any = Object.create(proto);
  Object.assign(m, {
    db,
    lives: new Map([['claude:held1', { key: 'claude:held1', adapter, agent: 'claude', cwd: tmp }]]),
    statuses: new Map(),
    endedTurns: new Map(),
    turnHeads: new Map(),
    heldDone: new Map(),
    limitHits: new Set(),
    signedOutHits: new Set(),
    releasing: new Set(),
    userStopped: new Set(),
    queues: new Map(),
    held: new Set(),
    timelines: new Map(),
    external: { get: () => null },
    queueSummary: () => {},
    notify: (n: NotifyEvent) => notices.push(n),
    emit: () => true,
    summary: () => ({ title: 'Checkout tests' }),
  });
  return { m, notices, agentAnswers };
}

test('a held card shows with the session’s own, and the session waits on you for it', () => {
  held = [card];
  const { m } = manager();
  assert.deepEqual(heldCards('claude:held1').map((c) => c.id), ['budget-1']);
  assert.deepEqual(heldCards('claude:other'), []);
  const live = m.liveState('claude:held1');
  assert.equal(live.status, 'waiting');
  assert.equal(live.pendingApprovals, 1);
  assert.ok(m.liveSnapshot('claude:held1').overlay.approvals.some((a: ApprovalRequest) => a.id === 'budget-1'));
  assert.equal(m.liveState('claude:other'), null);
  // A turn at work is not turned to waiting by it.
  m.lives.get('claude:held1').adapter.state.status = 'working';
  assert.equal(m.liveState('claude:held1').status, 'working');
});

test('the notification, when it starts waiting, has Keep going and Stop, and the answers between them for the chats', () => {
  held = [card];
  const { m, notices } = manager();
  const s = (status: string) => ({ key: 'claude:held1', title: 'Checkout tests', agent: 'claude', cwd: tmp, stats: {}, live: { status, startedAt: 1, pendingApprovals: status === 'waiting' ? 1 : 0 } });
  m.watchStatus([s('idle')]);
  m.watchStatus([s('waiting')]);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].kind, 'waiting');
  assert.equal(notices[0].approval?.approve.label, 'Keep going');
  assert.equal(notices[0].approval?.deny.label, 'Stop');
  assert.deepEqual(notices[0].approval?.more?.map((o) => o.id), ['raise', 'cheaper']);
});

test('an answer goes to the one that holds the card, not to the agent; a card that is not held goes on to the agent', async () => {
  held = [card];
  const { m, agentAnswers } = manager();
  await m.answer('claude:held1', 'budget-1', { decision: 'raise' });
  assert.deepEqual(answered, [{ key: 'claude:held1', id: 'budget-1', decision: 'raise' }]);
  assert.deepEqual(agentAnswers, []);
  assert.deepEqual(heldCards('claude:held1'), []);
  assert.equal(await answerHeld('claude:held1', 'nothing', { decision: 'keep' }), false);
  await m.answer('claude:held1', 'tool-7', { decision: 'allow' });
  assert.deepEqual(agentAnswers, ['tool-7']);
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok - ${name}`);
  } catch (e) {
    console.error(`not ok - ${name}`);
    console.error(e);
    process.exitCode = 1;
    break;
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${passed}/${tests.length} passed`);
process.exit();
