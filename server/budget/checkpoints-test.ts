// Checks for spending checkpoints and the daily and monthly budgets: a checkpoint asks once each and pauses the turn with a
// card (Keep going, Raise the cap, Switch to a cheaper model, Stop); a cap raised mid-turn does not ask again for what is
// behind it; the answers; a plan's window as a checkpoint; the budgets' periods rolling over at local midnight and month
// start, their checkpoints, their three actions at the limit, and the cheaper-model move; the Inbox's cards and the answers a
// notification offers. Model calls and the session manager are stubs.
// Build and run with a scratch data folder (PRICES_URL= keeps the price table offline):
//   OUTDIR=dist/dev node scripts/build-server.mjs server/budget/checkpoints-test.ts
//   DATA_DIR=/tmp/hydor-test-checkpoints PRICES_URL= node dist/dev/checkpoints-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkpointLabel, checkpointUsd, DEFAULT_CHECK_AT, dueCheckpoint, parseCheckAt, parseCheckpoint, type BudgetNote, type BudgetStanding, type BudgetState } from '../../shared/budget.ts';
import { heldQuick } from '../../shared/inbox.ts';
import { prevTier, type Tier, type TierPick } from '../../shared/tiers.ts';
import type { ApprovalRequest, AgentUsage, LiveState, NotifyEvent, SessionSummary } from '../../shared/types.ts';
import { setTiers } from '../assistants/tiers.ts';
import { HttpError } from '../auth.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { answerHeld, heldCards } from '../heldCards.ts';
import { notesOf } from '../notes.ts';
import { setPriceOverrides } from '../prices.ts';
import { capReached } from './spend.ts';
import { sessionExtra, setSessionExtra } from '../sessionExtra.ts';
import { budget, checkBudget } from './index.ts';
import { CARRY_ON, answerCheckpoint, askAtCheckpoint, cardsOf, checkAtOf, heldFor, sampleWindow, stateOf, windowName } from './checkpoints.ts';
import { answerLimit, dropSpendCache, evaluate, guardSend, inboxOf, setBudgets, standing } from './limits.ts';
import { periodEnd, periodStart, spentSince } from './period.ts';
import { loadStore } from './store.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/') || process.env.PRICES_URL !== '') {
  console.error('Run with DATA_DIR=/tmp/… and PRICES_URL= (empty) so nothing touches real data or the network.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-checkpoints-test-'));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

// ---- fixtures ------------------------------------------------------------------------------------------

// $10 per million input tokens: 100,000 tokens cost $1.
setPriceOverrides(db, { 'm-best': { input: 10, output: 30 }, 'm-standard': { input: 3, output: 15 }, 'm-quick': { input: 1, output: 5 } });
setTiers(db, { claude: { quick: { model: 'm-quick' }, standard: { model: 'm-standard' }, best: { model: 'm-best' }, max: { model: 'm-max' } } });

function appSession(key: string, extra: Record<string, unknown> = {}) {
  db.prepare('insert or ignore into app_sessions (key, agent, created_at, updated_at) values (?, ?, ?, ?)').run(key, key.slice(0, key.indexOf(':')), Date.now(), Date.now());
  setSessionExtra(db, key, extra);
}
/** What the indexer says a session has spent: dollars, as the agent's own figure. */
function spend(key: string, usd: number, model = 'm-best') {
  db.prepare(`insert or replace into sessions (key, agent, id, path, model, tokens_in, tokens_out, tokens_cached, cost_usd, hidden) values (?, 'claude', ?, ?, ?, 0, 0, 0, ?, 0)`).run(key, key.split(':')[1], `/tmp/${key}`, model, usd);
}
/** Tokens a session used in an hour (what the budgets count): input tokens at m-best's $10 per million. */
function hourOf(key: string, at: number, tokens: number) {
  db.prepare(`insert or replace into activity (key, root, agent, hour, tokens_in) values (?, ?, 'claude', ?, ?)`).run(key, key, Math.floor(at / 3_600_000), tokens);
  db.prepare(`insert or ignore into sessions (key, agent, id, path, model, hidden) values (?, 'claude', ?, ?, 'm-best', 0)`).run(key, key.split(':')[1], `/tmp/${key}`);
}

class Sessions extends EventEmitter {
  lives = new Map<string, { adapter: { state: LiveState } }>();
  interrupted: string[] = [];
  sent: { key: string; text: string }[] = [];
  resumed: string[] = [];
  moved: { key: string; tier: Tier; pick: TierPick; why: string }[] = [];
  held = new Set<string>();
  usage: AgentUsage | null = null;
  models = new Map<string, string>();
  summary(key: string): SessionSummary | null {
    const l = this.lives.get(key);
    const extra = (db.prepare('select extra from app_sessions where key = ?').get(key) as { extra: string } | undefined)?.extra;
    return { key, agent: 'claude', id: key, title: `Title of ${key}`, model: this.models.get(key) ?? 'm-best', stats: {} as any, live: l ? { ...l.adapter.state } : null, extra: extra ? JSON.parse(extra) : undefined, queueHeld: this.held.has(key) || undefined } as SessionSummary;
  }
  run(key: string, status: LiveState['status'] = 'working', turn = Date.now()) {
    this.lives.set(key, { adapter: { state: { status, startedAt: turn, turnStartedAt: turn, pendingApprovals: 0 } } });
  }
  async interrupt(key: string) {
    this.interrupted.push(key);
    const l = this.lives.get(key);
    if (l) l.adapter.state.status = 'idle';
  }
  async timeline(key: string) {
    return { parser: { items: [{ id: `a-${key}` }] }, readMore: async () => {} };
  }
  async send(key: string, text: string) {
    this.sent.push({ key, text });
  }
  queueSummary() {}
  formsChanged() {}
  resumeQueue(key: string) {
    this.resumed.push(key);
  }
  planUsage() {
    return this.usage;
  }
  async moveToTier(key: string, tier: Tier, pick: TierPick, why: { why?: string }) {
    this.moved.push({ key, tier, pick, why: why.why ?? '' });
    if (pick.model) this.models.set(key, pick.model);
  }
  async answer(key: string, id: string, a: { decision: string }) {
    return answerHeld(key, id, a);
  }
}

const sessions = new Sessions();
const told: { key: string; data: any }[] = [];
const toasts: string[] = [];
const broadcasts: any[] = [];
const notices: NotifyEvent[] = [];
sessions.on('notify', (n: NotifyEvent) => notices.push(n));
const routes = new Map<string, (req: any) => Promise<any>>();
const fakeApp = Object.fromEntries(['get', 'put', 'post', 'patch', 'delete'].map((m) => [m, (p: string, h: any) => routes.set(`${m.toUpperCase()} ${p}`, h)]));
const deps = {
  app: fakeApp,
  db,
  sessions,
  broadcast: (e: any) => (broadcasts.push(e), e.t === 'toast' && toasts.push(e.text)),
  toSubscribers: (key: string, e: any) => told.push({ key, data: e.data }),
  publicBase: () => 'http://127.0.0.1:1',
} as unknown as Deps;
budget.routes!(deps);
budget.start!(deps);
const tick = () => new Promise((r) => setTimeout(r, 15));
const reset = () => {
  sessions.interrupted.length = 0;
  sessions.sent.length = 0;
  sessions.resumed.length = 0;
  sessions.moved.length = 0;
  notices.length = 0;
  sessions.lives.clear();
  sessions.usage = null;
  sessions.models.clear();
};
const card = (key: string) => cardsOf(db, key)[0];

// ---- the words of checkpoints ---------------------------------------------------------------------------

test('checkpoints as typed: shares, amounts and a share of a plan window; sorted, without repeats', () => {
  assert.deepEqual(parseCheckAt('80%, 50%, $4, 50%, w30'), ['50%', '80%', '$4', 'w30']);
  assert.deepEqual(parseCheckAt([' 25 % ', '$2.5']), ['25%', '$2.5']);
  assert.deepEqual(parseCheckAt(''), []);
  assert.equal(parseCheckAt('100%'), null);
  assert.equal(parseCheckAt('soon'), null);
  assert.equal(parseCheckAt('$0'), null);
  assert.equal(parseCheckAt(Array.from({ length: 9 }, (_, i) => `${i + 10}%`)), null, 'at most eight');
  assert.equal(parseCheckpoint('30% window')?.at, 'w30');
  assert.equal(checkpointUsd('50%', 5), 2.5);
  assert.equal(checkpointUsd('$4', 5), 4);
  assert.equal(checkpointUsd('w30', 5), null);
  assert.equal(checkpointUsd('50%'), null, 'a share of no cap stands for nothing');
  assert.equal(checkpointLabel('50%'), '50% of the cap');
  assert.equal(checkpointLabel('w30', { window: '5-hour window' }), '30% of the 5-hour window');
  assert.deepEqual(DEFAULT_CHECK_AT, ['50%', '80%']);
});

test('the checkpoint that is due: the lowest above what was asked and no higher than what is spent, below the cap', () => {
  const o = { cap: 5, spent: 4.2, seen: 0 };
  assert.deepEqual(dueCheckpoint(['50%', '80%'], o), { at: '50%', usd: 2.5 });
  assert.deepEqual(dueCheckpoint(['50%', '80%'], { ...o, seen: 4.2 }), null, 'asked up to what is spent: nothing');
  assert.deepEqual(dueCheckpoint(['50%', '80%'], { ...o, seen: 2.6 }), { at: '80%', usd: 4 });
  assert.equal(dueCheckpoint(['50%'], { cap: 5, spent: 1, seen: 0 }), null);
  assert.equal(dueCheckpoint(['$5'], { cap: 5, spent: 6, seen: 0 }), null, 'at or past the cap is the cap’s');
  assert.deepEqual(dueCheckpoint(['$2'], { spent: 3, seen: 0 }), { at: '$2', usd: 2 }, 'amounts need no cap');
});

// ---- a session's checkpoints -------------------------------------------------------------------------------

test('a capped session asks at 50% and 80% of its cap by default; sessions that run by themselves ask nowhere', () => {
  appSession('claude:c1', { capUsd: 5 });
  assert.deepEqual(checkAtOf(db, 'claude:c1'), ['50%', '80%']);
  appSession('claude:c2', { capUsd: 5, checkAt: ['$1'] });
  assert.deepEqual(checkAtOf(db, 'claude:c2'), ['$1']);
  appSession('claude:c3', { capUsd: 5, checkAt: [] });
  assert.deepEqual(checkAtOf(db, 'claude:c3'), []);
  appSession('claude:nocap', {});
  assert.deepEqual(checkAtOf(db, 'claude:nocap'), []);
  for (const alone of [{ parent: 'claude:c1' }, { app: { id: 'x', run: 'r' } }, { automations: { task: 't', run: 'r' } }]) {
    appSession('claude:auto', { capUsd: 5, ...alone });
    assert.deepEqual(checkAtOf(db, 'claude:auto'), [], `no default for ${Object.keys(alone)[0]}`);
  }
});

test('a checkpoint pauses the running turn with a card of four answers, once; a jump over two asks once', async () => {
  reset();
  appSession('claude:p1', { capUsd: 5 });
  spend('claude:p1', 1);
  sessions.run('claude:p1');
  await checkBudget(deps, 'claude:p1');
  assert.deepEqual(sessions.interrupted, [], 'below the first checkpoint');
  // 50% of $5 is $2.50: crossed.
  spend('claude:p1', 2.7);
  await checkBudget(deps, 'claude:p1');
  assert.deepEqual(sessions.interrupted, ['claude:p1']);
  const c = card('claude:p1');
  assert.match(c.title, /Spent \$2\.70 of \$5\.00 on “Title of claude:p1”/);
  assert.deepEqual(c.options.map((o) => o.id), ['keep', 'raise', 'cheaper', 'stop']);
  assert.equal(c.options[1].label, 'Raise the cap to $10.00');
  assert.equal(c.options[2].label, 'Switch to Standard (m-standard)');
  assert.equal(c.options[0].style, 'primary');
  const [n] = notesOf(db, 'claude:p1', 'budget');
  assert.deepEqual(n.data, { event: 'checkpoint', at: '50% of the cap', capUsd: 5, spentUsd: 2.7 } satisfies BudgetNote);
  // The conversation lists it with the session's own cards; the Inbox too; and a notification offers its answers.
  assert.equal(heldCards('claude:p1').length, 1);
  const inbox = budget.inbox!(deps);
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].kind, 'approval');
  assert.equal(inbox[0].approval!.id, c.id);
  const q = heldQuick(c)!;
  assert.deepEqual([q.approve.id, q.deny.id, q.more!.map((o) => o.id)], ['keep', 'stop', ['raise', 'cheaper']]);
  assert.equal(stateOf(deps, 'claude:p1').asking?.id, c.id);
  // Checked again: no second card, nor a second pause.
  sessions.run('claude:p1');
  await checkBudget(deps, 'claude:p1');
  assert.equal(cardsOf(db, 'claude:p1').length, 1);
  assert.deepEqual(sessions.interrupted, ['claude:p1']);
});

test('Keep going carries on: the turn is told to, and the same checkpoint does not ask again; the next one does', async () => {
  const c = card('claude:p1');
  await sessions.answer('claude:p1', c.id, { decision: 'keep' });
  assert.deepEqual(sessions.sent, [{ key: 'claude:p1', text: CARRY_ON }]);
  assert.equal(cardsOf(db, 'claude:p1').length, 0);
  sessions.run('claude:p1');
  spend('claude:p1', 3.1);
  await checkBudget(deps, 'claude:p1');
  assert.equal(cardsOf(db, 'claude:p1').length, 0, '50% is behind it already');
  spend('claude:p1', 4.3);
  await checkBudget(deps, 'claude:p1');
  assert.match(card('claude:p1').title, /Spent \$4\.30 of \$5\.00/);
  assert.equal(sessions.interrupted.length, 2);
  // Past both at once from nothing: one card for the lowest.
  reset();
  appSession('claude:p2', { capUsd: 5 });
  spend('claude:p2', 4.4);
  sessions.run('claude:p2');
  await checkBudget(deps, 'claude:p2');
  assert.equal(cardsOf(db, 'claude:p2').length, 1);
  await sessions.answer('claude:p2', card('claude:p2').id, { decision: 'keep' });
  sessions.run('claude:p2');
  await checkBudget(deps, 'claude:p2');
  assert.equal(cardsOf(db, 'claude:p2').length, 0, 'what was jumped over is not asked later');
});

test('a cap raised mid-turn does not ask again for what is behind it', async () => {
  reset();
  appSession('claude:r1', { capUsd: 5 });
  spend('claude:r1', 2.6);
  sessions.run('claude:r1');
  await checkBudget(deps, 'claude:r1');
  assert.equal(cardsOf(db, 'claude:r1').length, 1);
  await sessions.answer('claude:r1', card('claude:r1').id, { decision: 'keep' });
  // Mid-turn, the cap goes to $10 by the dialog (50% is $5 now, 80% $8): nothing behind $2.60 asks.
  sessions.run('claude:r1');
  const put = routes.get('PUT /api/budget/:key')!;
  const st = (await put({ params: { key: 'claude:r1' }, body: { capUsd: 10 } })) as BudgetState;
  assert.deepEqual(st.checkpoints.map((c) => [c.at, c.usd]), [['50%', 5], ['80%', 8]]);
  await checkBudget(deps, 'claude:r1');
  assert.equal(cardsOf(db, 'claude:r1').length, 0);
  spend('claude:r1', 5.2);
  await checkBudget(deps, 'claude:r1');
  assert.match(card('claude:r1').title, /Spent \$5\.20 of \$10\.00/);
  // The set checkpoints are kept, and bad ones refused.
  await assert.rejects(put({ params: { key: 'claude:r1' }, body: { checkAt: ['soon'] } }), (e: unknown) => e instanceof HttpError && e.status === 400);
  const set = (await put({ params: { key: 'claude:r1' }, body: { checkAt: ['$7', '90%'] } })) as BudgetState;
  assert.deepEqual(set.checkAt, ['90%', '$7']);
  assert.equal(set.capUsd, 10, 'the cap stays when only the checkpoints change');
  assert.deepEqual(sessionExtra(db, 'claude:r1').checkAt, ['90%', '$7']);
  const back = (await put({ params: { key: 'claude:r1' }, body: { checkAt: null } })) as BudgetState;
  assert.deepEqual(back.checkAt, ['50%', '80%']);
});

test('Raise the cap doubles it and goes on; the cap and the checkpoints are the cap’s own: at the cap the turn stops, not asks', async () => {
  reset();
  appSession('claude:q1', { capUsd: 4 });
  spend('claude:q1', 2.1);
  sessions.run('claude:q1');
  await checkBudget(deps, 'claude:q1');
  await sessions.answer('claude:q1', card('claude:q1').id, { decision: 'raise' });
  assert.equal(sessionExtra(db, 'claude:q1').capUsd, 8);
  assert.deepEqual(sessions.sent, [{ key: 'claude:q1', text: CARRY_ON }]);
  // A jump past the cap itself: the cap stops it with its own note, no card.
  sessions.run('claude:q1');
  spend('claude:q1', 9);
  await checkBudget(deps, 'claude:q1');
  assert.equal(cardsOf(db, 'claude:q1').length, 0);
  const notes = notesOf(db, 'claude:q1', 'budget');
  assert.equal((notes.at(-1)!.data as BudgetNote).event, undefined);
  assert.deepEqual(capReached(db, 'claude:q1') && 'reached', 'reached');
});

test('Switch to a cheaper model moves one tier down and goes on; none below Quick; none for an agent with no tiers', async () => {
  reset();
  appSession('claude:s1', { capUsd: 5 });
  spend('claude:s1', 2.6);
  sessions.run('claude:s1');
  await checkBudget(deps, 'claude:s1');
  await sessions.answer('claude:s1', card('claude:s1').id, { decision: 'cheaper' });
  assert.equal(sessions.moved.length, 1);
  assert.equal(sessions.moved[0].tier, 'standard');
  assert.equal(sessions.moved[0].pick.model, 'm-standard');
  assert.deepEqual(sessions.sent, [{ key: 'claude:s1', text: CARRY_ON }]);
  // On Quick already: no cheaper answer is offered.
  reset();
  sessions.models.set('claude:s2', 'm-quick');
  appSession('claude:s2', { capUsd: 5 });
  spend('claude:s2', 2.6, 'm-quick');
  sessions.run('claude:s2');
  await checkBudget(deps, 'claude:s2');
  assert.deepEqual(card('claude:s2').options.map((o) => o.id), ['keep', 'raise', 'stop']);
  assert.equal(prevTier('quick'), undefined);
});

test('Stop leaves it stopped; a message sent instead is an answer of its own and puts the card away', async () => {
  reset();
  appSession('claude:t1', { capUsd: 5 });
  spend('claude:t1', 2.6);
  sessions.run('claude:t1');
  await checkBudget(deps, 'claude:t1');
  await sessions.answer('claude:t1', card('claude:t1').id, { decision: 'stop' });
  assert.deepEqual(sessions.sent, []);
  assert.equal(cardsOf(db, 'claude:t1').length, 0);
  assert.ok(toasts.some((t) => /Stopped at its spending checkpoint/.test(t)));
  // A second, answered by typing.
  sessions.run('claude:t1');
  spend('claude:t1', 4.1);
  await checkBudget(deps, 'claude:t1');
  assert.equal(cardsOf(db, 'claude:t1').length, 1);
  await budget.beforeSend!('claude:t1', deps);
  assert.equal(cardsOf(db, 'claude:t1').length, 0);
  assert.equal(heldFor(db, 'claude:t1'), undefined);
  // A wrong answer is refused and the card stays.
  sessions.run('claude:t1');
  spend('claude:t1', 4.2);
  appSession('claude:t2', { capUsd: 5 });
  spend('claude:t2', 3);
  sessions.run('claude:t2');
  await checkBudget(deps, 'claude:t2');
  await assert.rejects(sessions.answer('claude:t2', card('claude:t2').id, { decision: 'maybe' }), (e: unknown) => e instanceof HttpError && e.status === 400);
  assert.equal(cardsOf(db, 'claude:t2').length, 1);
  assert.equal(await answerCheckpoint(deps, 'claude:t2', 'no-such-card', { decision: 'keep' }), false);
});

test('the Hydor subagents that run for a session pause with it and carry on with it; an idle session is not paused, and is not asked later for it', async () => {
  reset();
  appSession('claude:l1', { capUsd: 5 });
  appSession('claude:l1-kid', { parent: 'claude:l1' });
  spend('claude:l1', 1);
  spend('claude:l1-kid', 1.8);
  sessions.run('claude:l1');
  sessions.run('claude:l1-kid');
  await checkBudget(deps, 'claude:l1-kid');
  assert.deepEqual(sessions.interrupted.sort(), ['claude:l1', 'claude:l1-kid']);
  assert.equal(cardsOf(db, 'claude:l1').length, 1, 'the card is the cap holder’s');
  assert.equal(cardsOf(db, 'claude:l1-kid').length, 0);
  await sessions.answer('claude:l1', card('claude:l1').id, { decision: 'keep' });
  assert.deepEqual(sessions.sent.map((s) => s.key).sort(), ['claude:l1', 'claude:l1-kid']);
  // Nothing running: passed without a card.
  reset();
  appSession('claude:i1', { capUsd: 5 });
  spend('claude:i1', 2.7);
  await checkBudget(deps, 'claude:i1');
  assert.equal(cardsOf(db, 'claude:i1').length, 0);
  sessions.run('claude:i1');
  await checkBudget(deps, 'claude:i1');
  assert.equal(cardsOf(db, 'claude:i1').length, 0, 'that checkpoint is behind it');
});

test('a queue held at the checkpoint goes out instead of a message', async () => {
  reset();
  appSession('claude:h1', { capUsd: 5 });
  spend('claude:h1', 2.6);
  sessions.run('claude:h1');
  await checkBudget(deps, 'claude:h1');
  sessions.held.add('claude:h1');
  await sessions.answer('claude:h1', card('claude:h1').id, { decision: 'keep' });
  assert.deepEqual(sessions.resumed, ['claude:h1']);
  assert.deepEqual(sessions.sent, []);
});

// ---- a plan's window --------------------------------------------------------------------------------------

const usageOf = (percent: number, resetsAt = 2_000_000): AgentUsage => ({
  agent: 'claude',
  ok: true,
  fetchedAt: Date.now(),
  windows: [
    { id: 'weekly', label: 'Weekly', usedPercent: 10, windowMinutes: 10080, resetsAt: 9_000_000 },
    { id: 'session', label: 'Session', usedPercent: percent, windowMinutes: 300, resetsAt },
    { id: 'weekly_fable', label: 'Weekly · Fable only', usedPercent: 99, windowMinutes: 10080, model: 'fable' },
  ],
});

test('a plan checkpoint counts what the shortest window rose by while the session worked, not before or between turns', async () => {
  reset();
  appSession('claude:w1', { checkAt: ['w30'] });
  sessions.usage = usageOf(12);
  assert.equal(windowName(sessions.usage.windows[1]), '5-hour window');
  sessions.run('claude:w1', 'working', 100);
  // The first look of a turn takes the window as it is.
  await checkBudget(deps, 'claude:w1');
  assert.equal(sampleWindow(deps, 'claude:w1', true)!.track.used, 0);
  sessions.usage = usageOf(25);
  assert.equal(sampleWindow(deps, 'claude:w1', true)!.track.used, 13);
  // Between turns other sessions used the plan: looked at, not counted.
  sessions.lives.get('claude:w1')!.adapter.state.status = 'idle';
  sessions.usage = usageOf(40);
  assert.equal(sampleWindow(deps, 'claude:w1', false)!.track.used, 13);
  // The next turn starts from where the window is.
  sessions.run('claude:w1', 'working', 200);
  assert.equal(sampleWindow(deps, 'claude:w1', true)!.track.used, 13);
  sessions.usage = usageOf(60);
  assert.equal(sampleWindow(deps, 'claude:w1', true)!.track.used, 33);
  await checkBudget(deps, 'claude:w1');
  const c = card('claude:w1');
  assert.match(c.title, /This session has used 33% of your 5-hour window/);
  assert.match(c.detail!, /whole 5-hour window is at 60%/);
  assert.deepEqual(c.options.map((o) => o.id), ['keep', 'cheaper', 'stop'], 'there is no cap to raise');
  const st = stateOf(deps, 'claude:w1');
  assert.equal(st.plan?.usedBySession, 33);
  assert.equal(st.plan?.label, '5-hour window');
  assert.equal(st.checkpoints[0].passed, true);
  // Asked once: the window goes on rising and it does not ask for the same 30% again.
  await sessions.answer('claude:w1', c.id, { decision: 'keep' });
  sessions.run('claude:w1', 'working', 200);
  sessions.usage = usageOf(80);
  await checkBudget(deps, 'claude:w1');
  assert.equal(cardsOf(db, 'claude:w1').length, 0);
});

test('a window that began again starts from nothing; a session not on a plan says its plan checkpoint cannot be measured', async () => {
  reset();
  appSession('claude:w2', { checkAt: ['w30'] });
  sessions.usage = usageOf(70, 1_000_000);
  sessions.run('claude:w2', 'working', 1);
  sampleWindow(deps, 'claude:w2', true);
  sessions.usage = usageOf(75, 1_000_000);
  assert.equal(sampleWindow(deps, 'claude:w2', true)!.track.used, 5);
  sessions.usage = usageOf(3, 9_999_999);
  assert.equal(sampleWindow(deps, 'claude:w2', true)!.track.used, 0);
  sessions.usage = null;
  assert.equal(sampleWindow(deps, 'claude:w2', true), null);
  const st = stateOf(deps, 'claude:w2');
  assert.equal(st.plan, undefined);
  assert.equal(st.checkpoints[0].unmeasured, true);
  await checkBudget(deps, 'claude:w2');
  assert.equal(cardsOf(db, 'claude:w2').length, 0, 'nothing is guessed');
});

// ---- the daily and monthly budgets -----------------------------------------------------------------------

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();

test('a day runs from local midnight, a month from its first day; they roll over', () => {
  const t = at(2026, 12, 31, 23, 59);
  assert.equal(periodStart('daily', t), at(2026, 12, 31, 0));
  assert.equal(periodEnd('daily', t), at(2027, 1, 1, 0));
  assert.equal(periodStart('monthly', t), at(2026, 12, 1, 0));
  assert.equal(periodEnd('monthly', t), at(2027, 1, 1, 0));
  assert.equal(periodStart('daily', at(2026, 12, 8, 0, 0)), at(2026, 12, 8, 0));
  assert.equal(periodEnd('monthly', at(2026, 1, 31)), at(2026, 2, 1, 0));
});

test('what all sessions spent since a time: the hours’ tokens at their model’s price', () => {
  db.prepare('delete from activity').run();
  hourOf('claude:b1', at(2026, 12, 7, 23), 100_000); // yesterday: $1
  hourOf('claude:b1', at(2026, 12, 8, 9), 200_000); // today: $2
  hourOf('claude:b2', at(2026, 12, 8, 10), 150_000); // today: $1.50
  assert.equal(spentSince(db, at(2026, 12, 8, 0)).usd, 3.5);
  assert.equal(spentSince(db, at(2026, 12, 1, 0)).usd, 4.5);
});

test('budgets are checked as set: amounts, checkpoints (not a plan’s), the action and the tier', () => {
  assert.throws(() => setBudgets(deps, { daily: { usd: 'lots' } }), (e: unknown) => e instanceof HttpError && e.status === 400);
  assert.throws(() => setBudgets(deps, { daily: { checkAt: ['w30'] } }), /Checkpoints/);
  assert.throws(() => setBudgets(deps, { daily: { action: 'explode' } }), /stop, ask or cheaper/);
  assert.throws(() => setBudgets(deps, { monthly: { tier: 'max' } }), /tier/);
  const s = setBudgets(deps, { daily: { usd: 5, action: 'ask' }, monthly: { usd: 100, checkAt: '$50, 90%', action: 'stop', tier: 'standard' } });
  assert.equal(s.daily.usd, 5);
  assert.deepEqual(s.daily.checkAt, ['50%', '80%']);
  assert.deepEqual(s.monthly.checkAt, ['90%', '$50']);
  assert.equal(s.monthly.tier, 'standard');
  const cleared = setBudgets(deps, { daily: { usd: null } });
  assert.equal(cleared.daily.usd, undefined);
  assert.equal(cleared.daily.action, 'ask', 'the rest stays');
});

test('a daily budget asks at its checkpoints once each, then at the limit; Keep going lets the day go on; midnight starts it over', async () => {
  reset();
  db.prepare('delete from activity').run();
  const day = at(2026, 12, 8, 10);
  setBudgets(deps, { daily: { usd: 10, action: 'ask', checkAt: ['50%', '80%'], tier: 'quick' }, monthly: { usd: null } }, day);
  dropSpendCache();
  const eva = () => (dropSpendCache(), evaluate(deps, 'daily', day, true));
  hourOf('claude:d1', day, 300_000); // $3
  assert.equal((await eva()).mode, 'open');
  assert.equal(inboxOf(deps).length, 0);
  hourOf('claude:d1', day, 520_000); // $5.20: past 50%
  await eva();
  let items = inboxOf(deps);
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'budget');
  assert.match(items[0].title, /Spent \$5\.20 of the \$10\.00 daily budget/);
  assert.deepEqual(items[0].budget!.card.options.map((o) => o.id), ['keep', 'raise', 'cheaper', 'stop']);
  assert.equal(notices.filter((n) => n.key === 'budget:daily').length, 1);
  assert.ok(broadcasts.some((e) => e.t === 'feature' && e.id === 'budget' && e.key === 'budget:daily' && e.data.asking === true));
  // It does not stop anything at a checkpoint: sessions go on.
  await guardSend(deps, 'claude:d1', day);
  // Asked once: the same checkpoint again changes nothing, and answering Keep going leaves it open.
  await eva();
  assert.equal(notices.length, 1);
  assert.equal(await answerLimit(deps, 'daily', items[0].budget!.card.id, { decision: 'keep' }, day), true);
  assert.equal(inboxOf(deps).length, 0);
  hourOf('claude:d1', day, 650_000); // $6.50: still between the checkpoints
  await eva();
  assert.equal(inboxOf(deps).length, 0);
  hourOf('claude:d1', day, 850_000); // $8.50: past 80%
  await eva();
  items = inboxOf(deps);
  assert.match(items[0].title, /Spent \$8\.50/);
  await answerLimit(deps, 'daily', items[0].budget!.card.id, { decision: 'keep' }, day);
  // The limit: asks, and new messages wait for the answer.
  hourOf('claude:d1', day, 1_050_000); // $10.50
  const at1 = await eva();
  assert.equal(at1.mode, 'asking');
  assert.equal(at1.reached, true);
  await assert.rejects(guardSend(deps, 'claude:d1', day), (e: unknown) => e instanceof HttpError && e.status === 402 && /daily budget of \$10\.00 is used up/.test(e.message) && /Inbox/.test(e.message));
  items = inboxOf(deps);
  assert.match(items[0].title, /daily budget of \$10\.00 is used up/);
  // Keep going: the rest of the day is allowed, and it does not ask again.
  await answerLimit(deps, 'daily', items[0].budget!.card.id, { decision: 'keep' }, day);
  await guardSend(deps, 'claude:d1', day);
  hourOf('claude:d1', day, 1_500_000);
  assert.equal((await eva()).mode, 'open');
  assert.equal(inboxOf(deps).length, 0);
  // Midnight: a new day starts from nothing.
  const next = at(2026, 12, 9, 0, 1);
  dropSpendCache();
  const fresh = await evaluate(deps, 'daily', next, true);
  assert.equal(fresh.spentUsd, 0);
  assert.equal(fresh.mode, 'open');
  assert.equal(fresh.startedAt, at(2026, 12, 9, 0));
  assert.equal(loadStore(db).limits.daily!.seen, 0);
});

test('the limit with Stop new turns stops them until the period ends; raising the budget lets them go on', async () => {
  reset();
  db.prepare('delete from activity').run();
  const day = at(2026, 12, 10, 10);
  setBudgets(deps, { daily: { usd: 5, action: 'stop', checkAt: [] } }, day);
  hourOf('claude:e1', day, 600_000); // $6
  dropSpendCache();
  const st = await evaluate(deps, 'daily', day, true);
  assert.equal(st.mode, 'stopped');
  assert.equal(inboxOf(deps).length, 0, 'it asks nothing');
  await assert.rejects(guardSend(deps, 'claude:e1', day), /used up \(\$6\.00 spent\), and you chose to stop new turns/);
  // beforeSend refuses too (the feature's hook, at the real time this once).
  // Raised in Settings: open again, and what is behind the spending is not asked again.
  setBudgets(deps, { daily: { usd: 20 } }, day);
  dropSpendCache();
  assert.equal((await evaluate(deps, 'daily', day, true)).mode, 'open');
  await guardSend(deps, 'claude:e1', day);
  // Tomorrow it is a new day, whatever it was.
  setBudgets(deps, { daily: { usd: 5 } }, day);
  dropSpendCache();
  assert.equal((await evaluate(deps, 'daily', day, true)).mode, 'stopped');
  dropSpendCache();
  assert.equal((await evaluate(deps, 'daily', at(2026, 12, 11, 8), true)).mode, 'open');
});

test('the limit with a cheaper model moves each session at its next message, to the budget’s tier, and no further down', async () => {
  reset();
  db.prepare('delete from activity').run();
  const day = at(2026, 12, 12, 10);
  setBudgets(deps, { daily: { usd: 5, action: 'cheaper', checkAt: [], tier: 'quick' } }, day);
  hourOf('claude:f1', day, 700_000);
  dropSpendCache();
  const st = await evaluate(deps, 'daily', day, true);
  assert.equal(st.mode, 'cheaper');
  assert.equal(inboxOf(deps).length, 0);
  await guardSend(deps, 'claude:f1', day);
  assert.equal(sessions.moved.length, 1);
  assert.equal(sessions.moved[0].tier, 'quick');
  assert.equal(sessions.moved[0].pick.model, 'm-quick');
  assert.match(sessions.moved[0].why, /daily budget is used up/);
  // On Quick already, it stays, and still goes through.
  await guardSend(deps, 'claude:f1', day);
  assert.equal(sessions.moved.length, 1);
  // A tier picked: Standard.
  reset();
  setBudgets(deps, { daily: { tier: 'standard' } }, day);
  dropSpendCache();
  await evaluate(deps, 'daily', day, true);
  await guardSend(deps, 'claude:f2', day);
  assert.equal(sessions.moved[0].tier, 'standard');
  // Its own start-up: the feature refuses nothing here.
  await budget.beforeSend!('claude:f2', deps);
});

test('the monthly budget rolls over at the start of the month; both budgets are checked for a message', async () => {
  reset();
  db.prepare('delete from activity').run();
  const t = at(2026, 12, 20, 10);
  setBudgets(deps, { daily: { usd: null }, monthly: { usd: 50, action: 'stop', checkAt: [] } }, t);
  hourOf('claude:m1', at(2026, 12, 2, 9), 6_000_000); // $60 earlier this month
  dropSpendCache();
  const st = await evaluate(deps, 'monthly', t, true);
  assert.equal(st.mode, 'stopped');
  assert.equal(st.resetsAt, at(2027, 1, 1, 0));
  await assert.rejects(guardSend(deps, 'claude:m1', t), /monthly budget of \$50\.00/);
  dropSpendCache();
  const jan = await evaluate(deps, 'monthly', at(2027, 1, 1, 0, 5), true);
  assert.equal(jan.mode, 'open');
  assert.equal(jan.spentUsd, 0);
  // Neither set: nothing is asked or refused.
  setBudgets(deps, { monthly: { usd: null } }, t);
  await guardSend(deps, 'claude:m1', t);
});

test('Raise the budget raises it for the period only; Stop and Switch set what the period does', async () => {
  reset();
  db.prepare('delete from activity').run();
  const day = at(2026, 12, 14, 10);
  setBudgets(deps, { daily: { usd: 4, action: 'ask', checkAt: ['50%'], tier: 'standard' }, monthly: { usd: null } }, day);
  hourOf('claude:g1', day, 250_000); // $2.50
  dropSpendCache();
  await evaluate(deps, 'daily', day, true);
  const [i1] = inboxOf(deps);
  assert.equal(i1.budget!.card.options[1].label, "Raise today's budget to $8.00");
  assert.equal(i1.budget!.card.options[2].label, 'Move sessions to Standard models');
  await answerLimit(deps, 'daily', i1.budget!.card.id, { decision: 'cheaper' }, day);
  assert.equal(standing(deps, 'daily', day).mode, 'cheaper');
  await guardSend(deps, 'claude:g1', day);
  assert.equal(sessions.moved.at(-1)!.tier, 'standard');
  // Reached while asking; raise.
  setBudgets(deps, { daily: { action: 'ask', checkAt: [] } }, day);
  hourOf('claude:g1', day, 450_000); // $4.50
  dropSpendCache();
  const asked = await evaluate(deps, 'daily', day, true);
  assert.equal(asked.mode, 'asking');
  await answerLimit(deps, 'daily', inboxOf(deps)[0].budget!.card.id, { decision: 'raise' }, day);
  const raised = standing(deps, 'daily', day);
  assert.equal(raised.limitUsd, 8);
  assert.equal(raised.mode, 'open');
  assert.equal(raised.usd, 4, 'the setting itself is as it was');
  await guardSend(deps, 'claude:g1', day);
  // Tomorrow: the budget is $4 again.
  assert.equal(standing(deps, 'daily', at(2026, 12, 15, 9)).limitUsd, 4);
  // Stop.
  hourOf('claude:g1', at(2026, 12, 15, 9), 500_000);
  dropSpendCache();
  const t2 = at(2026, 12, 15, 9, 30);
  await evaluate(deps, 'daily', t2, true);
  await answerLimit(deps, 'daily', inboxOf(deps)[0].budget!.card.id, { decision: 'stop' }, t2);
  assert.equal(standing(deps, 'daily', t2).mode, 'stopped');
  assert.equal(await answerLimit(deps, 'daily', 'no-card', { decision: 'keep' }, t2), false);
});

test('the routes: the budgets and where each stands, changing them, and answering a card', async () => {
  reset();
  db.prepare('delete from activity').run();
  const get = routes.get('GET /api/budget/limits')!;
  const put = routes.get('PUT /api/budget/limits')!;
  const answer = routes.get('POST /api/budget/limits/:period/answer')!;
  const v = await put({ body: { daily: { usd: 3, action: 'ask', checkAt: [] } } });
  assert.equal(v.settings.daily.usd, 3);
  assert.deepEqual(v.budgets.map((b: BudgetStanding) => b.period), ['daily', 'monthly']);
  assert.equal((await get({})).budgets[0].limitUsd, 3);
  await assert.rejects(answer({ params: { period: 'daily' }, body: { decision: 'keep' } }), (e: unknown) => e instanceof HttpError && e.status === 404);
  await assert.rejects(answer({ params: { period: 'weekly' }, body: { decision: 'keep' } }), /daily and monthly/);
  hourOf('claude:z1', Date.now(), 500_000);
  dropSpendCache();
  await evaluate(deps, 'daily', Date.now(), true);
  const [it] = inboxOf(deps);
  const after = await answer({ params: { period: 'daily' }, body: { decision: 'keep', id: it.budget!.card.id } });
  assert.equal(after.budgets[0].asking, undefined);
  setBudgets(deps, { daily: { usd: null } });
});

test('a card the budget holds is answered by the key the chats’ buttons carry', async () => {
  reset();
  db.prepare('delete from activity').run();
  setBudgets(deps, { daily: { usd: 3, action: 'ask', checkAt: [] } });
  hourOf('claude:y1', Date.now(), 500_000);
  dropSpendCache();
  await evaluate(deps, 'daily', Date.now(), true);
  const [it] = inboxOf(deps);
  const n = notices.find((x) => x.key === 'budget:daily')!;
  assert.deepEqual(n.approval!.more!.map((o) => o.id), ['raise', 'cheaper']);
  assert.equal(n.approval!.approve.id, 'keep');
  assert.equal(n.approval!.id, it.budget!.card.id);
  await sessions.answer('budget:daily', n.approval!.id, { decision: 'stop' });
  assert.equal(standing(deps, 'daily').mode, 'stopped');
  setBudgets(deps, { daily: { usd: null } });
});

// ---- run ---------------------------------------------------------------------------------------------------

for (const [name, fn] of tests) {
  try {
    await fn();
    console.log(`ok   ${name}`);
    passed++;
  } catch (e) {
    console.log(`FAIL ${name}`);
    console.log(e);
    process.exitCode = 1;
  }
}
console.log(`${passed}/${tests.length} passed`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(process.exitCode ?? 0);
