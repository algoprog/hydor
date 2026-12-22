// Script test for the "Finished" notice (finished.ts and the session manager's part of it): one for what a person asked,
// once all of it is over. A Hydor subagent's turns, and turns another session's message began, are for who asked for them;
// a turn a usage limit stopped goes on with another account or after the reset; one that memory's reminder sends on, or
// that ended to wait for another session's answer, has not finished; one that was stopped has no notice, and one that
// ended with an error says so.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/finished-test.ts
//   DATA_DIR=/tmp/hydor-test-finished node dist/dev/finished-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { peerCopyText, peerMessageText } from '../shared/peer-message.ts';
import type { SessionState } from '../shared/session-dependencies.ts';
import type { NotifyEvent, TimelineItem } from '../shared/types.ts';
import { FROM_LEAD } from './children/family.ts';
import { openDb } from './db.ts';
import { cutShort, openersOf, personHears, waitsOnOthers } from './finished.ts';
import { SessionManager, noticeTiming } from './sessions.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-finished-test-'));
const db = openDb(path.join(tmp, 'test.db'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
Object.assign(noticeTiming, { settled: 30, grace: 60, look: 100 });
/** Long enough for a notice that is due to have gone out. */
const due = () => sleep(120);

let n = 0;
const user = (text: string, o: object = {}): TimelineItem => ({ kind: 'user', id: `u${++n}`, seq: n, ts: n, text, ...o }) as TimelineItem;
const said = (text: string): TimelineItem => ({ kind: 'assistant', id: `a${++n}`, seq: n, ts: n, text }) as TimelineItem;
const ended = (status = 'completed'): TimelineItem => ({ kind: 'turn', id: `t${++n}`, seq: n, ts: n, status }) as TimelineItem;
const wrong = (text: string): TimelineItem => ({ kind: 'system', id: `s${++n}`, seq: n, ts: n, level: 'error', text }) as TimelineItem;
const peer = (text: string, id = 'pm-00000001') => user(peerMessageText({ from: 'codex:other', title: 'Other work', text, id }));

// ---- who hears of a turn ----------------------------------------------------------------------------------------------

test('the messages of the latest turn: not those of the turn before, with or without its own end written down', () => {
  const before = [user('Build it'), said('Built.'), ended()];
  const now = [user('Ship it'), said('Shipping.'), user('And tag it', { meta: 'queued' }), said('Done.')];
  const texts = (items: TimelineItem[]) => openersOf(items).map((x) => x.text);
  assert.deepEqual(texts([...before, ...now]), ['And tag it', 'Ship it']);
  assert.deepEqual(texts([...before, ...now, ended()]), ['And tag it', 'Ship it']);
  assert.deepEqual(texts([...before, said('The build ended.'), ended()]), [], 'a turn the agent began by itself');
});

test('a turn that only other sessions’ agents began is not the person’s; an answer, a copy and one they wrote in are', () => {
  const turn = (...items: TimelineItem[]) => [user('Build it'), said('Built.'), ended(), ...items, said('Noted.'), ended()];
  assert.equal(personHears(turn(user('Ship it'))), true);
  assert.equal(personHears(turn()), true, 'on a background task’s end');
  assert.equal(personHears(turn(peer('I pushed main.'))), false);
  assert.equal(personHears(turn(user('I pushed main.', { peer: { name: 'Other work', key: 'codex:other' } }))), false, 'as the parsers give it');
  assert.equal(personHears(turn(user('Ship it'), peer('I pushed main.'))), true, 'it came into a turn of theirs');
  assert.equal(personHears(turn(peer('Yes, go ahead.')), { answers: (id) => id === 'pm-00000001' }), true);
  assert.equal(personHears(turn(user(peerCopyText({ from: 'codex:other', title: 'Other work', text: 'Ship it' })))), true);
});

test('a subagent’s turn is its lead’s, unless the person typed in it', () => {
  const brief = [user('Fix the parser and report back.'), said('Fixed.'), ended()];
  assert.equal(personHears(brief, { child: true }), false);
  assert.equal(personHears([...brief, user(`${FROM_LEAD}\n\nAlso the tests.`), said('Done.'), ended()], { child: true }), false);
  assert.equal(personHears([...brief, said('The build ended.'), ended()], { child: true }), false);
  assert.equal(personHears([...brief, user('What did you change?'), said('The parser.'), ended()], { child: true }), true);
});

test('a wait it declared holds while something is still to come, not once it is over or can never end', () => {
  const wait = (conditions: string[], issues: string[] = []) => ({ kind: 'waiting-dependency', issues, dependencies: conditions.map((condition) => ({ kind: 'peer', id: 'pm-1', condition })) }) as unknown as SessionState;
  assert.equal(waitsOnOthers(wait(['pending'])), true);
  assert.equal(waitsOnOthers(wait(['failed', 'pending'], ['failed'])), true);
  assert.equal(waitsOnOthers(wait(['stale'], ['stale'])), false);
  assert.equal(waitsOnOthers(wait(['pending'], ['cycle'])), false);
  assert.equal(waitsOnOthers({ kind: 'done' }), false);
  assert.equal(waitsOnOthers(undefined), false);
});

test('a turn cut short, and the one after it', () => {
  assert.equal(cutShort([user('Go'), ended('interrupted')]), true);
  assert.equal(cutShort([user('Go'), ended('interrupted'), user('Go on'), said('Done.')]), false);
  assert.equal(cutShort([user('Go'), said('Done.'), ended()]), false);
});

// ---- the session manager's part -----------------------------------------------------------------------------------------

const KEY = 'claude:finished-1';
const LEAD = 'claude:finished-lead';

/** The real methods on stand-ins for what would reach an agent, an account or a transcript. */
function manager(o: { extra?: Record<string, unknown>; leadGone?: boolean } = {}) {
  const notices: NotifyEvent[] = [];
  const items: TimelineItem[] = [];
  const adapter: any = { state: { status: 'idle' }, approvals: new Map(), tasks: new Map(), limitTasks: new Map(), interrupt: async () => {} };
  let now: any;
  const m: any = Object.create(SessionManager.prototype);
  Object.assign(m, {
    db,
    lives: new Map([[KEY, { key: KEY, agent: 'claude', adapter }]]),
    statuses: new Map(),
    endedTurns: new Map(),
    heldDone: new Map(),
    settling: new Map(),
    recovering: new Map(),
    cutTurns: new Set(),
    limitHits: new Set(),
    limitEnds: new Map(),
    limitAfter: new Map(),
    limitReads: new Map(),
    signedOutHits: new Set(),
    switching: new Set(),
    gateMap: new Map(),
    userStopped: new Set(),
    queues: new Map(),
    timelines: new Map([[KEY, { parser: { items } }]]),
    external: { get: () => null },
    onLimited: () => {},
    exists: (k: string) => k !== LEAD || !o.leadGone,
    summary: () => now,
    notify: (x: NotifyEvent) => notices.push(x),
    emit: () => true,
    queueSummary: () => {},
    runningHelpers: () => new Map(),
    keepEnding: () => {},
    retitle: async () => {},
    chargeOwner: () => {},
    holdQueue: () => {},
    // How a turn a limit stopped goes on: what a test says.
    afterTurn: (_s: unknown, hit: boolean, at: number) => void (hit && m.goes && m.limitAfter.set(KEY, { at, after: m.goes })),
  });
  const look = (status: string, more: object = {}) => {
    adapter.state.status = status;
    now = { key: KEY, title: 'A session', agent: 'claude', extra: o.extra, live: { status, backgroundTasks: [] }, ...more };
    m.watchStatus([now]);
  };
  /** A turn of `s` seconds with these items ends now. */
  const turn = (with_: TimelineItem[], t: { s?: number; status?: string; more?: object } = {}) => {
    look('working');
    m.statuses.get(KEY).turnStart = Date.now() - (t.s ?? 60) * 1000;
    items.push(...with_);
    look(t.status ?? 'idle', t.more);
  };
  look('idle');
  const told = () => notices.filter((x) => !x.quiet).map((x) => `${x.kind}: ${x.body}`);
  return { m, adapter, items, notices, told, look, turn };
}

test('a turn the person asked for: one notice, with its reply', async () => {
  const { turn, told } = manager();
  turn([user('Build it'), said('Built.'), ended()]);
  await due();
  assert.deepEqual(told(), ['done: Built.']);
});

test('a Hydor subagent’s end is quiet, finished or failed, until the person types in it or its lead is gone', async () => {
  const sub = manager({ extra: { parent: LEAD } });
  sub.turn([user('Fix the parser.'), said('Fixed.'), ended()]);
  await due();
  sub.turn([user(`${FROM_LEAD}\n\nGo on.`), ended('failed')], { status: 'error' });
  await due();
  assert.deepEqual(sub.told(), []);
  assert.deepEqual(sub.notices.map((x) => [x.kind, x.quiet]), [['done', true], ['failed', true]], 'a chat that runs it still hears');
  sub.turn([user('What changed?'), said('The parser.'), ended()]);
  await due();
  assert.deepEqual(sub.told(), ['done: The parser.']);
  const alone = manager({ extra: { parent: LEAD }, leadGone: true });
  alone.turn([user('Fix the parser.'), said('Fixed.'), ended()]);
  await due();
  assert.deepEqual(alone.told(), ['done: Fixed.']);
});

test('a subagent that needs the person still says so', () => {
  const { look, told } = manager({ extra: { parent: LEAD } });
  look('working');
  look('waiting', { live: { status: 'waiting', pendingApprovals: 1, backgroundTasks: [] } });
  assert.deepEqual(told(), ['waiting: Needs your approval']);
});

test('a usage limit: nothing while another account takes it over, one notice when the work is done', async () => {
  const { m, turn, told, look } = manager();
  let moved!: (v: unknown) => void;
  m.goes = new Promise((r) => (moved = r));
  m.limitHits.add(KEY);
  turn([user('Build it'), said('You’ve hit your limit.'), ended()]);
  await due();
  assert.deepEqual(told(), [], 'while it is settled');
  look('working');
  moved({ goes: 'account', to: 'Work' });
  await due();
  assert.deepEqual(told(), []);
  turn([user('Work reached its usage limit, so this session now runs on Home. Continue where you left off.'), said('Built.'), ended()], { s: 3 });
  await due();
  assert.deepEqual(told(), ['done: Built.']);
});

test('a usage limit it waits out: nothing until it has gone on and finished', async () => {
  const { m, turn, told } = manager();
  let at: number | undefined = Date.now() + 3600_000;
  m.resumeLookup = () => at;
  m.goes = Promise.resolve({ goes: 'resume', at });
  m.limitHits.add(KEY);
  turn([user('Build it'), said('You’ve hit your limit.'), ended()]);
  await sleep(300);
  assert.deepEqual(told(), []);
  at = undefined;
  turn([user('Continue where you left off.'), said('Built.'), ended()], { s: 3 });
  await due();
  assert.deepEqual(told(), ['done: Built.']);
});

test('a usage limit it stays stopped on: Failed, once, with the limit’s words', async () => {
  const { m, adapter, turn, told } = manager();
  m.goes = Promise.resolve(null);
  m.limitHits.add(KEY);
  adapter.limitStopped = true;
  turn([user('Build it'), said('You’ve hit your limit.'), ended()]);
  await due();
  assert.deepEqual(told(), ['failed: You’ve hit your limit.']);
  // A quick turn that meets the limit again says nothing more.
  m.limitHits.add(KEY);
  turn([user('Go on'), said('You’ve hit your limit.'), ended()], { s: 2 });
  await due();
  assert.equal(told().length, 1);
});

test('a refused subscription: no Failed while another account is tried, Failed when none can', async () => {
  for (const goes of [{ goes: 'account', to: 'Home' }, null]) {
    const { m, turn, told, look } = manager();
    let settle!: (v: unknown) => void;
    m.subscriptionRecoveries = new Map([[KEY, new Promise((r) => (settle = r))]]);
    m.switching.add(KEY);
    turn([user('Build it'), wrong('This subscription cannot be used.')], { status: 'error' });
    await due();
    assert.deepEqual(told(), []);
    m.subscriptionRecoveries.clear();
    m.switching.clear();
    if (goes) look('working');
    settle(goes);
    await due();
    assert.deepEqual(told(), goes ? [] : ['failed: This subscription cannot be used.']);
  }
});

test('a turn that ended with an error says Failed, not Finished', async () => {
  const { turn, told } = manager();
  turn([user('Build it'), said('Building.'), wrong('The service is overloaded'), ended('failed')]);
  await due();
  assert.deepEqual(told(), ['failed: The service is overloaded']);
});

test('a turn that was stopped has no notice, and the next one has its own', async () => {
  const { m, look, turn, told } = manager();
  look('working');
  await m.interrupt(KEY);
  turn([user('Build it'), said('Building.')]);
  await due();
  assert.deepEqual(told(), []);
  turn([ended('interrupted'), user('Go on'), said('Built.'), ended()]);
  await due();
  assert.deepEqual(told(), ['done: Built.']);
});

test('it said what it waits for: held while that is to come, sent once it is over', async () => {
  const { look, turn, told } = manager();
  const workState = { kind: 'waiting-dependency', issues: [], dependencies: [{ kind: 'peer', id: 'pm-1', condition: 'pending' }] };
  turn([user('Ask the other session, then ship'), said('Asked.'), ended()], { more: { workState } });
  await sleep(300);
  assert.deepEqual(told(), []);
  // Its answer comes, and starts a turn by itself.
  turn([peer('Go ahead.'), said('Shipped.'), ended()], { s: 3 });
  await due();
  assert.deepEqual(told(), ['done: Shipped.']);
  look('idle');
  await due();
  assert.equal(told().length, 1);
});

test('a wait that ended with no word of it does not keep the notice for good', async () => {
  const { m, turn, told } = manager();
  m.switching.add(KEY);
  turn([user('Build it'), said('Built.'), ended()]);
  await sleep(250);
  assert.deepEqual(told(), []);
  m.switching.clear();
  await sleep(300);
  assert.deepEqual(told(), ['done: Built.']);
});

test('a check after the turn that sends it on: one notice, at the end; none sent on: at once', async () => {
  const { m, turn, look, told } = manager();
  let over = m.beforeFinished(KEY);
  turn([user('Build it'), said('Built.'), ended()]);
  await due();
  assert.deepEqual(told(), []);
  look('working');
  over();
  await due();
  turn([user('[Memory · before you finish]\nCommit it.'), said('Committed.'), ended()]);
  await due();
  assert.deepEqual(told(), ['done: Committed.']);
  over = m.beforeFinished(KEY);
  turn([user('Ship it'), said('Shipped.'), ended()]);
  over();
  over();
  await due();
  assert.deepEqual(told(), ['done: Committed.', 'done: Shipped.']);
});

test('another session’s message: its turn is quiet, and does not silence a notice the person is owed', async () => {
  const { turn, told, notices } = manager();
  turn([peer('I pushed main.'), said('Noted.'), ended()]);
  await due();
  assert.deepEqual([told(), notices.length], [[], 1]);
  turn([user('Build it'), said('Building.'), ended()], { more: { jobs: 1 } });
  turn([peer('I pushed main again.'), said('Noted.'), ended()], { more: { jobs: 1 } });
  await due();
  assert.deepEqual(told(), []);
  turn([said('Built.'), ended()], { s: 3 });
  await due();
  assert.deepEqual(told(), ['done: Built.']);
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
  }
}
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${tests.length - failed} of ${tests.length} passed`);
process.exit(failed ? 1 : 0);
