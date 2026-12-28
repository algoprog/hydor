// Script test for a Hydor subagent's reply that joins its lead's running turn (SessionManager's joinNews, watchJoins,
// takeNext, putBack, dispatchQueued, afterJoins, takeBack, sendQueuedNow, and attach, which follows what the agent says;
// the agents' side is server/agents/join-test.ts):
// a reply queued while the agent works is handed over at once and stays in the queue until the agent says it has it; one
// not taken comes back; a person's message and one with attachments are never handed over; nothing goes while the queue is
// held, while the memory question waits or when the agent cannot join; when the turn ends the replies waiting go in one
// message, a person's message alone; one that could not be sent goes back first and holds the queue; and after a restart of
// the app each reply is settled by what its run says of it. Real database, a stand-in for the agent.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/sessions-joins-test.ts
//   DATA_DIR=/tmp/hydor-test-joins node dist/dev/sessions-joins-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ClaudeLive } from './agents/claude.ts';
import { HttpError } from './auth.ts';
import { openDb } from './db.ts';
import { registerFeatures } from './features/registry.ts';
import { SessionManager } from './sessions.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-joins-test-'));
fs.mkdirSync(path.join(process.env.DATA_DIR, 'uploads'), { recursive: true });
const db = openDb(path.join(tmp, 'test.db'));
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Lets what the manager does on its own (the hand-over, a delivery) run its course. */
const settle = () => sleep(25);
/** The agent's turn ends, and what the app sends then (attach waits 300 ms for it) has gone. */
const turnEnds = async (h: { adapter: Agent }) => {
  h.adapter.now('idle');
  await sleep(400);
};
const proto = SessionManager.prototype as any;

const news = (title: string, said = `Done ${title}.`) => `[Reply from the Hydor subagent "${title}" (claude:${title.toLowerCase()}, Claude Code · sonnet)]\n${said}`;
const png = { mediaType: 'image/png', data: Buffer.from('png').toString('base64') };

/** A stand-in for an agent that takes messages into its running turn, as the adapters do (LiveAdapter). */
class Agent extends EventEmitter {
  state: any = { status: 'working', startedAt: 1, pendingApprovals: 0 };
  agent = 'claude';
  exited = false;
  approvals = new Map();
  tasks = new Map();
  /** Handed over and not taken in. */
  joining = new Map<string, string>();
  /** What it has been handed, in order: [id, text]. */
  handed: [string, string][] = [];
  /** Sent as messages of their own (the turn that begins with them). */
  sent: string[] = [];
  /** What it holds after a restart (adopt), by id. */
  holds = new Set<string>();
  adopted: string[] = [];
  tookIds = new Set<string>();
  can = true;
  accepts = true;
  /** Whether it can give a message back (unjoin). */
  gives = true;
  /** What it was asked to give back, and what it gave. */
  askedBack: string[] = [];
  unjoined: string[] = [];
  /** How long it takes to answer whether it gives one back. */
  slow = 0;
  /** How often a message was offered to it. */
  offers = 0;
  failSend?: Error;
  overlay = () => ({ items: [], patches: {}, approvals: [] });
  canJoin() {
    return this.can;
  }
  async join(id: string, text: string) {
    this.offers++;
    if (!this.accepts) return false;
    this.handed.push([id, text]);
    this.joining.set(id, text);
    return true;
  }
  async unjoin(id: string) {
    this.askedBack.push(id);
    if (this.slow) await sleep(this.slow);
    if (!this.joining.has(id) || !this.gives) return false;
    this.unjoined.push(id);
    this.notTaken(id);
    return true;
  }
  adopt(id: string, text: string) {
    this.adopted.push(id);
    if (this.holds.has(id)) this.joining.set(id, text);
  }
  took(id: string) {
    return this.tookIds.has(id);
  }
  notTaken(id: string) {
    if (this.joining.delete(id)) this.emit('unjoined', id);
  }
  /** The agent takes it in. */
  take(id: string) {
    this.tookIds.add(id);
    this.joining.delete(id);
    this.emit('joined', id);
    this.emit('change');
  }
  /** Its turn begins or ends. */
  now(status: 'working' | 'idle') {
    this.state = { ...this.state, status };
    this.emit('change');
  }
  async sendMessage(text: string) {
    if (this.failSend) throw this.failSend;
    this.sent.push(text);
    this.now('working');
  }
}

/**
 * A manager of the real methods on the real database; attach() has the agent's run `run` followed, as the app does. What
 * attach keeps for the page is a stand-in, and the wait for what a turn left untaken is short.
 */
function manager(o: { run?: string; fresh?: boolean; agent?: Agent; key?: string } = {}) {
  const adapter = o.agent ?? new Agent();
  const run = o.run ?? 'run1';
  const key = o.key ?? `claude:${crypto.randomUUID()}`;
  const emitted: any[][] = [];
  const m: any = Object.create(proto);
  Object.assign(m, {
    db,
    lives: new Map(),
    statuses: new Map(),
    queues: new Map(),
    held: new Set(),
    gateMap: new Map(),
    // A restart reads the queues from the database (loadQueues); otherwise the manager starts with none.
    queuesLoaded: !o.fresh,
    timelines: new Map(),
    liveTimers: new Map(),
    endedTurns: new Map(),
    turnHeads: new Map(),
    timeline: async () => {},
    liveSnapshot: () => ({}),
    queueSummary: () => {},
    queueAncestors: () => {},
    snapshot: async () => {},
    touchApp: () => {},
    afterJoins: (k: string) => proto.afterJoins.call(m, k, 30),
    emit: (...a: unknown[]) => (emitted.push(a), true),
  });
  const attach = () => m.attach({ key, adapter, agent: 'claude', cwd: tmp, runner: { meta: { runId: run } } });
  return { m, adapter, key, run, emitted, attach };
}

const queue = (h: { m: any; key: string }) => (h.m.queues.get(h.key) ?? []) as { id: string; text: string; joins?: { run: string; as: string } }[];
const rows = (key: string) => db.prepare('select id, text, joins from queued where key = ? order by coalesce(pos, created_at), created_at').all(key) as { id: string; text: string; joins: string | null }[];
/** A session's queue as its summary lists it. */
const summary = (h: { m: any; key: string }) => h.m.queueOf(h.key).queue as { id: string; text: string; joins?: boolean }[] | undefined;
const toasts = (h: { emitted: any[][] }) => h.emitted.filter((e) => e[0] === 'toast').map((e) => e[1]);

test('a reply queued while the agent works is handed over at once, stays queued as joining, and is gone once the agent has it', async () => {
  const h = manager();
  h.attach();
  h.m.enqueue(h.key, news('A'));
  await settle();
  assert.equal(h.adapter.handed.length, 1);
  assert.equal(h.adapter.handed[0][1], news('A'), 'it went as it was written');
  const [as] = h.adapter.handed[0];
  assert.equal(queue(h).length, 1, 'still in the queue: the agent has not said it has it');
  assert.deepEqual(queue(h)[0].joins, { run: 'run1', as });
  assert.equal(summary(h)?.[0].joins, true, 'its entry in the list says it is on its way');
  assert.equal(rows(h.key)[0].joins, `run1 ${as}`, 'and its row, for after a restart');
  h.adapter.take(as);
  assert.equal(queue(h).length, 0);
  assert.equal(rows(h.key).length, 0, 'gone from the database too');
  assert.equal(summary(h), undefined);
  assert.deepEqual(h.adapter.sent, [], 'nothing went as a message of its own');
});

test('three replies are handed over one after the other, in order, each with an id of its own, and each leaves as it is taken in', async () => {
  const h = manager();
  h.attach();
  for (const t of ['A', 'B', 'C']) h.m.enqueue(h.key, news(t));
  await settle();
  assert.deepEqual(h.adapter.handed.map((x) => x[1]), [news('A'), news('B'), news('C')]);
  const ids = h.adapter.handed.map((x) => x[0]);
  assert.equal(new Set(ids).size, 3);
  h.adapter.take(ids[1]);
  assert.deepEqual(queue(h).map((x) => x.text), [news('A'), news('C')]);
  assert.deepEqual(rows(h.key).map((x) => x.joins), [`run1 ${ids[0]}`, `run1 ${ids[2]}`]);
  h.adapter.take(ids[0]);
  h.adapter.take(ids[2]);
  assert.equal(rows(h.key).length, 0);
  assert.equal(h.adapter.handed.length, 3, 'none is handed over twice');
});

test('one the agent hands back ("unjoined") stays in the queue, no longer joining', async () => {
  const h = manager();
  h.attach();
  h.m.enqueue(h.key, news('A'));
  await settle();
  const [as] = h.adapter.handed[0];
  h.adapter.notTaken(as);
  assert.equal(queue(h).length, 1);
  assert.equal(queue(h)[0].joins, undefined);
  assert.equal(summary(h)?.[0].joins, undefined);
  assert.equal(rows(h.key)[0].joins, null);
  assert.equal(h.adapter.handed.length, 1, 'not handed over again by itself');
});

test('each hand-over has an id of its own, also of the same reply again', async () => {
  const h = manager();
  h.attach();
  h.m.enqueue(h.key, news('A'));
  await settle();
  h.adapter.notTaken(h.adapter.handed[0][0]);
  await h.m.joinNews(h.key);
  assert.equal(h.adapter.handed.length, 2);
  assert.notEqual(h.adapter.handed[0][0], h.adapter.handed[1][0]);
  assert.equal(h.adapter.handed[1][1], news('A'));
  assert.equal(queue(h)[0].joins?.as, h.adapter.handed[1][0]);
});

test('a person’s message and a reply with a picture or a file are never handed over, the reply beside them is', async () => {
  const h = manager();
  h.attach();
  h.m.enqueue(h.key, 'Please also check the docs');
  h.m.enqueue(h.key, news('B', 'See the picture.'), [png]);
  h.m.enqueue(h.key, news('D', 'See the file.'), [], [{ name: 'notes.txt', data: Buffer.from('notes').toString('base64') }]);
  h.m.enqueue(h.key, news('C'));
  await settle();
  assert.deepEqual(h.adapter.handed.map((x) => x[1]), [news('C')]);
  assert.deepEqual(queue(h).map((x) => !!x.joins), [false, false, false, true]);
  h.m.enqueue(h.key, 'and then this');
  h.adapter.emit('change');
  await settle();
  assert.equal(h.adapter.handed.length, 1, 'nor later');
});

test('nothing is handed over while the queue is held, until it resumes while the agent works', async () => {
  const h = manager();
  h.attach();
  h.m.enqueue(h.key, news('A'), [], [], true);
  await settle();
  assert.equal(h.adapter.handed.length, 0);
  assert.equal(h.m.held.has(h.key), true);
  h.m.resumeQueue(h.key);
  await settle();
  assert.equal(h.adapter.handed.length, 1, 'handed over by the resume, the turn goes on');
  assert.deepEqual(h.adapter.sent, []);
  assert.equal(queue(h).length, 1);
});

test('nothing is handed over while the memory question waits, nor when the agent cannot join; it is when it can again', async () => {
  const h = manager();
  h.attach();
  h.m.gates.set(h.key, { state: 'asking' });
  h.m.enqueue(h.key, news('A'));
  await settle();
  assert.equal(h.adapter.handed.length, 0, 'the agent has had no message yet');
  h.m.gates.delete(h.key);
  h.adapter.can = false;
  await h.m.joinNews(h.key);
  assert.equal(h.adapter.handed.length, 0, 'the agent cannot join now (it is writing, or has no step under way)');
  h.adapter.emit('change');
  await settle();
  assert.equal(h.adapter.handed.length, 0, 'a change alone does not make it able to');
  h.adapter.can = true;
  h.adapter.emit('change');
  await settle();
  assert.equal(h.adapter.handed.length, 1, 'handed over as the agent changed, with nobody asking');
  assert.equal(queue(h)[0].joins?.as, h.adapter.handed[0][0]);
  assert.deepEqual(h.adapter.sent, []);
});

test('a capability refuses it (a spending cap reached): it is not handed over, stays in the queue, and nothing fails', async () => {
  const h = manager();
  h.attach();
  registerFeatures([{ id: 'cap', beforeSend: async () => Promise.reject(new HttpError(402, 'Its spending cap was reached')) }], { db, sessions: h.m, broadcast: () => {}, publicBase: () => 'https://naget.test' } as any);
  try {
    h.m.enqueue(h.key, news('A'));
    await settle();
    h.adapter.emit('change');
    await settle();
  } finally {
    registerFeatures([], null as any);
  }
  assert.equal(h.adapter.handed.length, 0);
  assert.equal(queue(h).length, 1);
  assert.equal(queue(h)[0].joins, undefined);
  assert.equal(rows(h.key).length, 1);
});

test('the agent refuses it (join answers false): it stays in the queue as it was', async () => {
  const h = manager();
  h.attach();
  h.adapter.accepts = false;
  h.m.enqueue(h.key, news('A'));
  await settle();
  assert.equal(h.adapter.handed.length, 0);
  assert.equal(queue(h).length, 1);
  assert.equal(queue(h)[0].text, news('A'));
  assert.equal(queue(h)[0].joins, undefined, 'not marked as handed over');
  assert.equal(rows(h.key)[0].joins, null);
  assert.equal(summary(h)?.[0].joins, undefined);
  // Each line of the agent is a change, and tries what waits: not a refused one, for a while.
  for (let i = 0; i < 5; i++) h.adapter.emit('change');
  await settle();
  assert.equal(h.adapter.offers, 1, 'not offered again with each change');
  // It goes as any queued message when the turn ends.
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, [news('A')]);
  assert.equal(rows(h.key).length, 0);
});

test('the hand-over fails with an error: the reply stays in the queue, and goes when the turn ends', async () => {
  const h = manager();
  h.attach();
  h.adapter.join = async () => {
    throw new Error('write after end');
  };
  h.m.enqueue(h.key, news('A'));
  await settle();
  assert.equal(queue(h).length, 1);
  assert.equal(summary(h)?.[0].joins, undefined, 'not shown as on its way');
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, [news('A')]);
});

test('the turn ends: three replies waiting go in ONE message, joined by a blank line, in order', async () => {
  const h = manager();
  h.attach();
  h.adapter.can = false;
  for (const t of ['A', 'B', 'C']) h.m.enqueue(h.key, news(t));
  await settle();
  assert.equal(queue(h).length, 3);
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, [[news('A'), news('B'), news('C')].join('\n\n')]);
  assert.equal(queue(h).length, 0);
  assert.equal(rows(h.key).length, 0);
});

test('a person’s message first goes alone, and the replies after it together at the next end', async () => {
  const h = manager();
  h.attach();
  h.adapter.can = false;
  h.m.enqueue(h.key, 'Then run the linter too');
  h.m.enqueue(h.key, news('A'));
  h.m.enqueue(h.key, news('B'));
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, ['Then run the linter too']);
  assert.equal(queue(h).length, 2);
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, ['Then run the linter too', [news('A'), news('B')].join('\n\n')]);
  assert.equal(queue(h).length, 0);
});

test('replies before and after a person’s message go together, the person’s message after them', async () => {
  const h = manager();
  h.attach();
  h.adapter.can = false;
  h.m.enqueue(h.key, news('A'));
  h.m.enqueue(h.key, 'Then run the linter too');
  h.m.enqueue(h.key, news('B'));
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, [[news('A'), news('B')].join('\n\n')]);
  assert.deepEqual(queue(h).map((x) => x.text), ['Then run the linter too']);
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent.slice(1), ['Then run the linter too']);
});

test('a message that could not be sent goes back first, the others behind it; the queue is held, a toast says so, nothing is lost', async () => {
  const h = manager();
  h.attach();
  h.adapter.can = false;
  h.m.enqueue(h.key, news('A'));
  h.m.enqueue(h.key, news('B'));
  h.m.enqueue(h.key, 'Then run the linter too');
  const ids = queue(h).map((x) => x.id);
  h.adapter.failSend = new Error('The agent went away');
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, []);
  assert.deepEqual(queue(h).map((x) => x.id), ids, 'the two replies first, in their order, the person’s message behind them');
  assert.deepEqual(rows(h.key).map((x) => x.id), ids, 'the database has all three, in that order');
  assert.equal(h.m.held.has(h.key), true, 'the queue waits for you');
  const t = toasts(h);
  assert.equal(t.length, 1);
  assert.equal(t[0].level, 'error');
  assert.match(t[0].text, /not sent: The agent went away/);
  // As the app reads them after a restart.
  const again = manager({ fresh: true, key: h.key });
  again.m.loadQueues();
  assert.deepEqual(queue(again).map((x) => [x.id, x.text]), queue(h).map((x) => [x.id, x.text]));
  // Let go again, it goes out as it should.
  h.adapter.failSend = undefined;
  h.m.resumeQueue(h.key);
  await settle();
  assert.deepEqual(h.adapter.sent, [[news('A'), news('B')].join('\n\n')]);
  assert.deepEqual(rows(h.key).map((x) => x.text), ['Then run the linter too']);
});

test('a person’s message that could not be sent goes back first with its picture, before a reply that came as it was being sent', async () => {
  const h = manager();
  h.attach();
  h.adapter.can = false;
  h.m.enqueue(h.key, 'Look at this', [png]);
  h.adapter.sendMessage = async () => {
    // A reply comes in meanwhile.
    h.m.enqueue(h.key, news('A'), [], [], true);
    throw new Error('The agent went away');
  };
  await turnEnds(h);
  assert.deepEqual(queue(h).map((x) => x.text), ['Look at this', news('A')]);
  assert.equal((queue(h)[0] as any).images.length, 1);
  assert.deepEqual(rows(h.key).map((x) => x.text), ['Look at this', news('A')]);
  assert.equal(h.m.held.has(h.key), true);
  assert.equal(toasts(h).length, 1);
});

/** A lead whose turn ended with one reply handed over and not taken in, and a person's message behind it; the wait is under way. */
async function endedWithOneJoining() {
  const h = manager();
  h.attach();
  h.m.enqueue(h.key, news('A'));
  h.m.enqueue(h.key, 'Then run the linter too');
  await settle();
  const [as] = h.adapter.handed[0];
  assert.equal(h.adapter.joining.has(as), true);
  // The turn ended before the agent took it in (the person's message would go out 300 ms later).
  h.adapter.can = false;
  h.adapter.state = { ...h.adapter.state, status: 'idle' };
  h.m.dispatchQueued(h.key);
  await sleep(10);
  assert.deepEqual(h.adapter.sent, [], 'it may begin the agent’s next turn: nothing goes beside it');
  assert.deepEqual(h.adapter.askedBack, [], 'nor is it asked for back at once');
  assert.equal(queue(h).length, 2);
  return { ...h, as };
}

test('the turn ended with a reply handed over: nothing goes at once; after the wait the agent gives it back and it goes out', async () => {
  const h = await endedWithOneJoining();
  await sleep(100);
  assert.deepEqual(h.adapter.askedBack, [h.as], 'it was asked for back, once');
  assert.deepEqual(h.adapter.unjoined, [h.as]);
  // It then goes out as any queued message: it is the first, the person's message behind it.
  assert.deepEqual(h.adapter.sent, [news('A')]);
  assert.deepEqual(queue(h).map((x) => x.text), ['Then run the linter too']);
  assert.deepEqual(rows(h.key).map((x) => x.text), ['Then run the linter too']);
});

test('the turn ended with a reply handed over that the agent cannot give back: after the wait it comes back and goes out all the same', async () => {
  const h = await endedWithOneJoining();
  h.adapter.gives = false;
  await sleep(100);
  assert.equal(h.adapter.joining.size, 0);
  assert.deepEqual(h.adapter.sent, [news('A')]);
  assert.deepEqual(queue(h).map((x) => x.text), ['Then run the linter too']);
});

test('the turn ended with a reply handed over, which the agent begins its next turn with: it is not sent again, and nothing goes beside it', async () => {
  const h = await endedWithOneJoining();
  h.adapter.take(h.as);
  h.adapter.now('working');
  await sleep(100);
  assert.deepEqual(h.adapter.askedBack, []);
  assert.deepEqual(h.adapter.sent, []);
  assert.deepEqual(queue(h).map((x) => x.text), ['Then run the linter too']);
  // The person's message goes when that turn ends.
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, ['Then run the linter too']);
});

test('the agent began another turn, and has not said yet that it took the reply in: it is not asked for back, and joins that turn', async () => {
  const h = await endedWithOneJoining();
  h.adapter.now('working');
  await sleep(100);
  assert.deepEqual(h.adapter.askedBack, []);
  assert.deepEqual(h.adapter.sent, []);
  assert.equal(queue(h)[0].joins?.as, h.as, 'still on its way');
  h.adapter.take(h.as);
  assert.deepEqual(rows(h.key).map((x) => x.text), ['Then run the linter too']);
});

test('asked twice while it waits (two turn ends in a row), what was handed over is asked for back once', async () => {
  const h = await endedWithOneJoining();
  h.adapter.slow = 20;
  h.m.dispatchQueued(h.key);
  h.m.dispatchQueued(h.key);
  await sleep(120);
  assert.deepEqual(h.adapter.askedBack, [h.as]);
  assert.deepEqual(h.adapter.sent, [news('A')]);
});

test('what the agent took in before the turn ended is not sent again', async () => {
  const h = manager();
  h.attach();
  h.m.enqueue(h.key, news('A'));
  await settle();
  h.adapter.take(h.adapter.handed[0][0]);
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, []);
  assert.equal(queue(h).length, 0);
});

test('takeBack: taken back when the agent gives it back, refused (409) when it does not, nothing for one that is not joining', async () => {
  const h = manager();
  h.attach();
  h.m.enqueue(h.key, news('A'));
  h.m.enqueue(h.key, 'Then run the linter too');
  await settle();
  const [reply, person] = queue(h);
  const as = reply.joins!.as;
  // A message that is not joining: nothing is asked of the agent; one that is not there: nothing.
  await h.m.takeBack(h.key, person.id);
  await h.m.takeBack(h.key, 'no-such-message');
  assert.deepEqual(h.adapter.askedBack, []);
  // It does not give it back: it has it already.
  h.adapter.gives = false;
  await assert.rejects(h.m.takeBack(h.key, reply.id), (e: any) => e instanceof HttpError && e.status === 409);
  assert.ok(queue(h)[0].joins, 'still on its way');
  // It does.
  h.adapter.gives = true;
  await h.m.takeBack(h.key, reply.id);
  assert.equal(queue(h)[0].joins, undefined);
  assert.deepEqual(h.adapter.unjoined, [as]);
  assert.equal(queue(h).length, 2, 'taken back into the queue, so that it may be changed or removed');
  // Once back, it is not joining: nothing more is asked.
  await h.m.takeBack(h.key, reply.id);
  assert.deepEqual(h.adapter.askedBack, [as, as]);
});

/**
 * A lead on Claude Code's own adapter (its runner a stand-in), at work and handed the reply `text`: what it was written, and
 * its answer to the taking back, in the order its two lines come (its answer, and that the message was cancelled).
 */
async function claudeLead(text: string) {
  const runner = new EventEmitter() as any;
  runner.meta = { runId: 'run1' };
  const written: any[] = [];
  runner.writeLine = (l: any) => written.push(l);
  const adapter = new ClaudeLive(runner, { sessionId: 's' } as any);
  const line = (l: object) => runner.emit('line', JSON.stringify(l), false);
  line({ type: 'user', message: { role: 'user', content: 'Check the build' } });
  line({ type: 'command_lifecycle', command_uuid: 'c0', state: 'started' });
  const h = manager();
  h.m.attach({ key: h.key, adapter, agent: 'claude', cwd: tmp, runner });
  h.m.enqueue(h.key, text);
  await settle();
  const handed = () => written.filter((l) => l.type === 'user');
  assert.equal(handed().length, 1);
  line({ type: 'command_lifecycle', command_uuid: handed()[0].uuid, state: 'queued' });
  const givenBack = (order: 'answer first' | 'cancelled first') => {
    const req = written.findLast((l) => l.request?.subtype === 'cancel_async_message');
    const lines = [
      { type: 'control_response', response: { subtype: 'success', request_id: req.request_id, response: { cancelled: true } } },
      { type: 'command_lifecycle', command_uuid: req.request.message_uuid, state: 'cancelled' },
    ];
    for (const l of order === 'answer first' ? lines : lines.reverse()) line(l);
  };
  return { m: h.m, key: h.key, adapter, handed, givenBack };
}

const ORDERS = ['answer first', 'cancelled first'] as const;

test('a reply taken back from Claude Code to be changed is not handed over again before it is, whichever of its lines comes first', async () => {
  // Each of its lines is a change of the agent (attach), and a change hands over what waits: not what is being changed, or
  // the agent would have the words from before and the person's as well.
  for (const order of ORDERS) {
    const h = await claudeLead(news('A'));
    const [m] = queue(h);
    // As the route does: taken back, then changed, with nothing between the two.
    const changed = h.m.takeBack(h.key, m.id).then(() => h.m.editQueued(h.key, m.id, { text: 'What I make of it: fine' }));
    h.givenBack(order);
    await changed;
    await settle();
    assert.deepEqual(h.handed().map((l) => l.message.content[0].text), [news('A')], `only what was handed over before it was taken back (${order})`);
    assert.equal(h.adapter.joining.size, 0, order);
    assert.deepEqual(rows(h.key).map((x) => [x.text, x.joins]), [['What I make of it: fine', null]], order);
  }
});

test('a reply taken back from Claude Code to be removed is not handed over again, and is gone, whichever of its lines comes first', async () => {
  for (const order of ORDERS) {
    const h = await claudeLead(news('A'));
    const [m] = queue(h);
    const removed = h.m.takeBack(h.key, m.id).then(() => h.m.dropQueued(h.key, m.id));
    h.givenBack(order);
    await removed;
    await settle();
    assert.equal(h.handed().length, 1, `not handed over again (${order})`);
    assert.equal(h.adapter.joining.size, 0, `the agent holds nothing of it (${order})`);
    assert.equal(rows(h.key).length, 0, order);
  }
});

test('sendQueuedNow of a reply that is joining sends nothing: it is on its way into the turn', async () => {
  const h = manager();
  h.attach();
  h.m.enqueue(h.key, news('A'));
  await settle();
  const [reply] = queue(h);
  await h.m.sendQueuedNow(h.key, reply.id);
  assert.deepEqual(h.adapter.sent, []);
  assert.equal(h.adapter.handed.length, 1, 'nor is it handed over again');
  assert.equal(queue(h).length, 1);
  assert.ok(queue(h)[0].joins);
  // One that is not on its way goes out.
  h.adapter.can = false;
  h.m.enqueue(h.key, 'Then run the linter too');
  await h.m.sendQueuedNow(h.key, queue(h)[1].id);
  assert.deepEqual(h.adapter.sent, ['Then run the linter too']);
  assert.equal(queue(h).length, 1);
});

// ---- after a restart of the app: a new manager on the same database ---------------------------------------------------------------

test('after a restart: a reply its run took in leaves the queue, one it still holds is adopted, one handed to another run is not', async () => {
  const first = manager();
  first.attach();
  const key = first.key;
  for (const t of ['A', 'B', 'C']) first.m.enqueue(key, news(t));
  await settle();
  // The first two were handed to this run of the agent, the third to another.
  assert.equal(first.adapter.handed.length, 3);
  const [a, b, c] = first.adapter.handed.map((x) => x[0]);
  const ids = rows(key).map((r) => r.id);
  db.prepare('update queued set joins = ? where id = ?').run(`run0 ${c}`, ids[2]);
  assert.deepEqual(rows(key).map((r) => r.joins), [`run1 ${a}`, `run1 ${b}`, `run0 ${c}`]);

  // The app starts again; its agent's run (run1) says it took the first in, and holds the second.
  const agent = new Agent();
  agent.tookIds.add(a);
  agent.holds.add(b);
  const second = manager({ run: 'run1', fresh: true, agent, key });
  second.attach();
  const left = (second.m.queues.get(key) ?? []) as { id: string; text: string; joins?: { run: string; as: string } }[];
  assert.deepEqual(left.map((x) => x.text), [news('B'), news('C')], 'the one it took in is gone from the queue');
  assert.deepEqual(rows(key).map((r) => r.text), [news('B'), news('C')], 'and from the database');
  assert.deepEqual(agent.adopted, [b], 'only what its own run was handed is asked about');
  assert.deepEqual([...agent.joining.keys()], [b], 'the second is joining again');
  assert.equal(second.m.queueOf(key).queue[0].joins, true);
  assert.equal(second.m.queueOf(key).queue[1].joins, undefined, 'the third is not: another run has it');
  // It is then taken in as it happens.
  agent.take(b);
  assert.deepEqual(((second.m.queues.get(key) ?? []) as { text: string }[]).map((x) => x.text), [news('C')]);
  // The queue was not on hold before the restart, so it is not after it: the third goes into the turn as it would have.
  assert.equal(second.m.held.has(key), false);
  agent.emit('change');
  await settle();
  assert.deepEqual(agent.handed.map((x) => x[1]), [news('C')]);
});

// Until 0.167.2 every restart of the app (each update) put on hold what a person had queued: the session finished its turn
// and its messages stayed, paused, for hours. Now a queue is after a restart as it was before it.

const heldRows = (key: string) => (db.prepare('select held from queued where key = ? order by coalesce(pos, created_at), created_at').all(key) as { held: number | null }[]).map((r) => r.held);
/** The app starts again beside the session's agent, which is `status` by then (undefined: it no longer runs). */
async function restarted(key: string, status: string | undefined, o: { agent?: Partial<Agent>; resumeAt?: number } = {}) {
  const agent = Object.assign(new Agent(), o.agent);
  agent.can = false;
  if (status) agent.state = { ...agent.state, status: status as any };
  const h = manager({ fresh: true, agent, key });
  if (o.resumeAt) h.m.resumeLookup = () => o.resumeAt;
  if (status) h.attach();
  const timers = globalThis.setTimeout;
  // The app's own wait until it is up (RESTART_QUEUE_MS) is cut short here.
  globalThis.setTimeout = ((fn: () => void, ms?: number, ...a: unknown[]) => timers(fn, ms === 3000 ? 10 : ms, ...(a as []))) as typeof setTimeout;
  try {
    if (status && status !== 'idle') h.m.keepQueueGoing(key);
    h.m.queuesAfterRestart();
  } finally {
    globalThis.setTimeout = timers;
  }
  await settle();
  return h;
}

test('after a restart in the middle of a turn, what a person queued goes out when the turn ends, one message a turn', async () => {
  const first = manager();
  first.attach();
  first.m.enqueue(first.key, 'Also fix the README');
  first.m.enqueue(first.key, 'Then push', [png]);
  assert.deepEqual(heldRows(first.key), [0, 0]);
  const h = await restarted(first.key, 'working');
  assert.equal(h.m.queueOf(h.key).queueHeld, undefined, 'not paused');
  assert.deepEqual(h.adapter.sent, [], 'the turn still runs');
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, ['Also fix the README']);
  await turnEnds(h);
  assert.equal(h.adapter.sent.length, 2);
  assert.deepEqual(rows(h.key), []);
});

test('a turn that ended while the app was away: its queue goes on once the app is up', async () => {
  const first = manager();
  first.attach();
  first.m.enqueue(first.key, 'Also fix the README');
  first.m.enqueue(first.key, 'Then push');
  const h = await restarted(first.key, 'idle');
  assert.deepEqual(h.adapter.sent, ['Also fix the README'], 'one, whose turn runs now');
  assert.deepEqual(rows(h.key).map((x) => x.text), ['Then push']);
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, ['Also fix the README', 'Then push']);
});

test('a queue the person’s stop put on hold is still on hold after a restart, at work or not, until they resume it', async () => {
  for (const status of ['working', 'idle']) {
    const first = manager();
    first.attach();
    first.m.enqueue(first.key, 'Also fix the README');
    first.m.holdQueue(first.key);
    first.m.enqueue(first.key, news('A'));
    assert.deepEqual(heldRows(first.key), [1, 1], 'what comes after the stop waits too');
    const h = await restarted(first.key, status);
    if (status === 'working') await turnEnds(h);
    assert.equal(h.m.queueOf(h.key).queueHeld, true, status);
    assert.deepEqual(h.adapter.sent, [], status);
    h.m.resumeQueue(h.key);
    await settle();
    assert.deepEqual(h.adapter.sent, ['Also fix the README'], status);
    assert.deepEqual(heldRows(h.key), [0], 'and another restart leaves it going');
  }
});

test('a queue is still on hold after a restart where a message could not be sent, or was sent now from one on hold and failed', async () => {
  const h = manager();
  h.attach();
  h.adapter.can = false;
  h.m.enqueue(h.key, 'Also fix the README');
  h.m.enqueue(h.key, 'Then push');
  h.adapter.failSend = new Error('The agent went away');
  await turnEnds(h);
  assert.deepEqual(heldRows(h.key), [1, 1]);
  await assert.rejects(h.m.sendQueuedNow(h.key, queue(h)[1].id));
  assert.deepEqual(heldRows(h.key), [1, 1]);
  assert.equal((await restarted(h.key, 'idle')).m.held.has(h.key), true);
});

test('after a restart, a queue behind a usage limit waits for the session to go on, not for Resume; with no resume coming, or signed out, it waits for the person', async () => {
  const queued = () => {
    const h = manager();
    h.attach();
    h.m.enqueue(h.key, 'Also fix the README');
    return h.key;
  };
  const waits = await restarted(queued(), 'idle', { agent: { limitStopped: true } as any, resumeAt: Date.now() + 3600_000 });
  assert.equal(waits.m.held.has(waits.key), false);
  assert.deepEqual(waits.adapter.sent, [], 'nothing goes to the used-up account');
  // The scheduler continues it at the reset; its turn's end sends the queue.
  waits.m.resumeLookup = () => undefined;
  waits.adapter.now('working');
  await turnEnds(waits);
  assert.deepEqual(waits.adapter.sent, ['Also fix the README']);
  for (const agent of [{ limitStopped: true }, { signedOut: true }]) {
    const h = await restarted(queued(), 'idle', { agent: agent as any });
    assert.equal(h.m.held.has(h.key), true);
    assert.deepEqual(h.adapter.sent, []);
  }
});

test('after a restart with its agent gone, the queue waits for the person, and Resume starts the agent with the next message, once', async () => {
  const first = manager();
  first.attach();
  first.m.enqueue(first.key, 'Also fix the README');
  first.m.enqueue(first.key, 'Then push');
  const h = await restarted(first.key, undefined);
  assert.equal(h.m.queueOf(h.key).queueHeld, true);
  assert.deepEqual(heldRows(h.key), [1, 1]);
  let starts = 0;
  h.m.start = async () => {
    starts++;
    await sleep(30);
    h.adapter.state = { ...h.adapter.state, status: 'idle' };
    h.attach();
  };
  // The app's own release (the goal loop) starts nothing.
  h.m.resumeQueue(h.key);
  await settle();
  assert.equal(starts, 0);
  h.m.holdQueue(h.key);
  h.m.resumeQueue(h.key, true);
  h.m.resumeQueue(h.key, true);
  await sleep(80);
  assert.equal(starts, 1);
  assert.deepEqual(h.adapter.sent, ['Also fix the README'], 'the second waits for its turn to end');
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, ['Also fix the README', 'Then push']);
  assert.equal(starts, 1);
});

test('Resume with an agent that cannot start puts the message back, on hold, and says so', async () => {
  const h = manager();
  h.m.enqueue(h.key, 'Also fix the README', [], [], true);
  h.m.start = async () => {
    throw new Error('No such folder');
  };
  h.m.resumeQueue(h.key, true);
  await settle();
  assert.deepEqual(rows(h.key).map((x) => x.text), ['Also fix the README']);
  assert.equal(h.m.held.has(h.key), true);
  assert.match(toasts(h)[0].text, /not sent: No such folder/);
});

test('Resume sends to a session whose last turn failed; the end of a turn that failed does not', async () => {
  const h = manager();
  h.attach();
  h.adapter.can = false;
  h.m.enqueue(h.key, 'Also fix the README');
  h.adapter.now('error' as any);
  await sleep(350);
  assert.deepEqual(h.adapter.sent, []);
  h.m.resumeQueue(h.key, true);
  await settle();
  assert.deepEqual(h.adapter.sent, ['Also fix the README']);
});

test('messages of a version that kept no word of the hold: what agents sent each other goes on in a session at work, all else waits for Resume, and from then on it is kept', async () => {
  const add = db.prepare('insert into queued (id, key, text, images, files, created_at) values (?, ?, ?, ?, ?, ?)');
  const old = (...texts: string[]) => {
    const key = `claude:${crypto.randomUUID()}`;
    texts.forEach((t, i) => add.run(crypto.randomUUID(), key, t, '[]', '[]', i + 1));
    return key;
  };
  const agents = await restarted(old(news('A')), 'working');
  assert.equal(agents.m.held.has(agents.key), false);
  assert.deepEqual(heldRows(agents.key), [0]);
  const person = await restarted(old('Also fix the README'), 'working');
  assert.equal(person.m.held.has(person.key), true);
  assert.deepEqual(heldRows(person.key), [1]);
  // Weeks old, of a session that finished: they do not all go out at the update.
  for (const status of ['idle', undefined]) {
    const h = await restarted(old(news('A')), status);
    assert.equal(h.m.held.has(h.key), true);
    assert.deepEqual(heldRows(h.key), [1]);
    assert.deepEqual(h.adapter.sent, []);
  }
});

test('after a restart: one its run was handed and knows nothing of is neither gone nor joining; it goes as it would', async () => {
  const first = manager();
  first.attach();
  first.m.enqueue(first.key, news('A'));
  await settle();
  const [as] = first.adapter.handed[0];
  const agent = new Agent();
  const second = manager({ run: 'run1', fresh: true, agent, key: first.key });
  second.attach();
  assert.deepEqual(agent.adopted, [as], 'it was asked about');
  assert.equal(agent.joining.size, 0);
  assert.deepEqual(queue(second).map((x) => x.text), [news('A')]);
  assert.equal(second.m.queueOf(first.key).queue[0].joins, undefined);
  second.m.resumeQueue(first.key);
  await settle();
  assert.equal(agent.handed.length, 1, 'handed over anew');
  assert.notEqual(agent.handed[0][0], as, 'under a new id');
});

test('a session whose agent runs again (another run) is handed what the run before did not take in', async () => {
  const h = manager();
  h.attach();
  h.m.enqueue(h.key, news('A'));
  await settle();
  const [as] = h.adapter.handed[0];
  // The process ends: what it had not taken in comes back (LiveAdapter, on exit). Another starts, and works.
  h.adapter.can = false;
  h.adapter.notTaken(as);
  assert.equal(rows(h.key)[0].joins, null);
  h.m.lives.delete(h.key);
  const next = new Agent();
  h.m.attach({ key: h.key, adapter: next, agent: 'claude', cwd: tmp, runner: { meta: { runId: 'run2' } } });
  next.emit('change');
  await settle();
  assert.equal(next.handed.length, 1);
  assert.equal(rows(h.key)[0].joins, `run2 ${next.handed[0][0]}`);
});

/** A conversation that began on Codex and went on with Claude Code: its key, and that of the part it is in now. */
function switched() {
  const conversation = `codex:${crypto.randomUUID()}`;
  const part = `claude:${crypto.randomUUID()}`;
  const add = db.prepare('insert into session_agent_parts (key, session_key, position) values (?, ?, ?)');
  add.run(conversation, conversation, 0);
  add.run(part, conversation, 1);
  return { conversation, part };
}

test('a message sent by the key of a switched conversation’s current agent waits in the conversation’s queue, and goes with Send now or at the turn’s end', async () => {
  const { conversation, part } = switched();
  const h = manager({ key: conversation });
  h.attach();
  await h.m.deliverOrQueue(part, 'from another session');
  h.m.enqueue(part, 'a second one');
  assert.deepEqual(rows(part), [], 'nothing waits where no queue is sent from');
  assert.deepEqual(rows(conversation).map((x) => x.text), ['from another session', 'a second one']);
  assert.deepEqual(summary(h)?.map((x) => x.text), ['from another session', 'a second one']);
  await h.m.sendQueuedNow(conversation, queue(h)[0].id);
  assert.deepEqual(h.adapter.sent, ['from another session']);
  await turnEnds(h);
  assert.deepEqual(h.adapter.sent, ['from another session', 'a second one']);
  assert.deepEqual([...h.m.lives.keys()], [conversation], 'no second agent was started for it');
});

test('messages left under the key of a switched conversation’s agent are the conversation’s after a restart', async () => {
  const { conversation, part } = switched();
  const add = db.prepare('insert into queued (id, key, text, images, files, created_at) values (?, ?, ?, ?, ?, ?)');
  add.run(crypto.randomUUID(), part, 'stranded first', '[]', '[]', 1);
  add.run(crypto.randomUUID(), conversation, 'its own', '[]', '[]', 3);
  add.run(crypto.randomUUID(), part, 'stranded second', '[]', '[]', 2);
  const h = manager({ key: conversation, fresh: true });
  h.attach();
  assert.deepEqual(summary(h)?.map((x) => x.text), ['stranded first', 'stranded second', 'its own'], 'in the order they were sent');
  assert.deepEqual(rows(part), []);
  await h.m.sendQueuedNow(conversation, queue(h)[1].id);
  assert.deepEqual(h.adapter.sent, ['stranded second']);
});

test('a message the queue no longer has: the page is told, and hears of the queue as it is', async () => {
  const h = manager();
  h.attach();
  const heard: string[] = [];
  h.m.queueSummary = (k: string) => heard.push(k);
  await assert.rejects(h.m.sendQueuedNow(h.key, 'gone'), (e: any) => e instanceof HttpError && e.status === 404);
  assert.throws(() => h.m.editQueued(h.key, 'gone', { text: 'x' }), (e: any) => e.status === 404);
  assert.deepEqual(heard, [h.key, h.key]);
});

test('the pages hear of a switched conversation, never of one agent’s part as a session of its own', async () => {
  const { conversation, part } = switched();
  const add = db.prepare('insert into app_sessions (key, agent, title, created_at, updated_at) values (?, ?, ?, 1, 1)');
  add.run(conversation, 'claude', 'The conversation');
  add.run(part, 'claude', 'Its part');
  const h = manager({ key: conversation });
  const pending = new Set<string>();
  Object.assign(h.m, { pendingSummaries: pending, flushSummaries() {} });
  proto.queueSummary.call(h.m, part);
  assert.deepEqual([...pending], [conversation]);
  const read: string[] = [];
  Object.assign(h.m, { runningHelpers: () => new Map(), rowToSummary: (r: any) => (read.push(r.key), { key: r.key }), withDependencyStates: (l: unknown[]) => l });
  assert.equal(proto.summary.call(h.m, part).key, conversation);
  assert.deepEqual(read, [conversation]);
});

let passed = 0;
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
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed}/${tests.length} passed`);
