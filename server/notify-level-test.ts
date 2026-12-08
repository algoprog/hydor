// Script tests for Notifications on a session or a project (Only when it needs me, None; for an hour, until tomorrow
// morning or until changed): what a choice lets through, a session's own choice over its project's, the time it ends,
// which notices go out (the server's gate: pages, push, the desktop app, the chat apps), what the unread dot and the
// badges count (the machine switcher's counts), a scheduled task starting its sessions on Only when it needs me, and a
// vague first message named again after the agent's first reply. A stand-in answers in place of the helper model.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/notify-level-test.ts
//   DATA_DIR=/tmp/hydor-test-notify node dist/dev/notify-level-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { activeSetting, effectiveNotify, noticeShown, notifyUntil, parseNotifyBody } from '../shared/notify-level.ts';
import type { NotifyEvent, SessionSummary } from '../shared/types.ts';
import { openDb, type DB } from './db.ts';
import { briefOf, newsOf } from './machine-news.ts';
import { noticeGoesOut, noticeLevel, notifyOfExtra, notifyOfSession } from './notify-level.ts';
import { cleanExtra } from './scheduler.ts';
import { SessionManager } from './sessions.ts';
import { sessionExtra, setSessionExtra } from './sessionExtra.ts';
import { createSpace, setSpaceNotify, spaceById, updateSpace } from './spaces/index.ts';
import type { HelperAsk } from './helper.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const proto = SessionManager.prototype as any;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-notify-test-'));
const db: DB = openDb(path.join(tmp, 'test.db'));
const NOW = Date.UTC(2026, 11, 8, 10, 0, 0);
const HOUR = 3_600_000;
const KEYS = ['claude:00000000-0000-0000-0000-0000000000a1', 'claude:00000000-0000-0000-0000-0000000000a2', 'claude:00000000-0000-0000-0000-0000000000a3'];
const note = (key: string, kind: NotifyEvent['kind']): NotifyEvent => ({ key, kind, title: 't', body: 'b', agent: 'claude', at: NOW });

test('what each level lets through: All everything, Only when it needs me approvals, questions and failures, None nothing', () => {
  for (const kind of ['done', 'waiting', 'failed', 'study']) assert.equal(noticeShown('all', kind), true);
  assert.equal(noticeShown(undefined, 'done'), true);
  assert.deepEqual(['done', 'waiting', 'failed', 'study'].map((k) => noticeShown('needs', k)), [false, true, true, false]);
  for (const kind of ['done', 'waiting', 'failed']) assert.equal(noticeShown('none', kind), false);
});

test('a choice ends at its time; one that ended, or says nothing valid, is none', () => {
  assert.deepEqual(activeSetting({ level: 'none', until: NOW + HOUR }, NOW), { level: 'none', until: NOW + HOUR });
  assert.equal(activeSetting({ level: 'none', until: NOW - 1 }, NOW), undefined);
  assert.deepEqual(activeSetting({ level: 'needs' }, NOW), { level: 'needs' });
  assert.equal(activeSetting({ level: 'loud' }, NOW), undefined);
  assert.equal(activeSetting('none', NOW), undefined);
  assert.equal(activeSetting(null, NOW), undefined);
});

test('a session\'s own choice wins over its project\'s; All beside a muted project keeps the session on All', () => {
  const none = { level: 'none' as const };
  assert.deepEqual(effectiveNotify(undefined, none, NOW), { level: 'none', from: 'project' });
  assert.deepEqual(effectiveNotify({ level: 'needs' }, none, NOW), { level: 'needs', from: 'session' });
  assert.equal(effectiveNotify({ level: 'all' }, none, NOW), undefined, 'its own All beats its project\'s None');
  assert.deepEqual(effectiveNotify({ level: 'none', until: NOW - 5 }, { level: 'needs' }, NOW), { level: 'needs', from: 'project' }, 'its own choice ended: its project\'s shows');
  assert.equal(effectiveNotify(undefined, undefined, NOW), undefined);
  assert.equal(effectiveNotify(undefined, { level: 'all' }, NOW), undefined);
});

test('an hour, until tomorrow morning (9, at least an hour away) and until changed', () => {
  const at = new Date(2026, 11, 8, 10, 30);
  assert.equal(notifyUntil('hour', at), at.getTime() + HOUR);
  assert.equal(notifyUntil('changed', at), undefined);
  assert.equal(notifyUntil('tomorrow', at), new Date(2026, 11, 9, 9, 0).getTime());
  const early = new Date(2026, 11, 8, 3, 0);
  assert.equal(notifyUntil('tomorrow', early), new Date(2026, 11, 8, 9, 0).getTime(), 'before 9 it is this morning');
  const close = new Date(2026, 11, 8, 8, 30);
  assert.equal(notifyUntil('tomorrow', close), new Date(2026, 11, 9, 9, 0).getTime(), 'less than an hour away is tomorrow\'s');
});

test('what a request may ask: a level and how long (for, or a time ahead); All has no end; nothing else', () => {
  const now = new Date(NOW);
  assert.deepEqual(parseNotifyBody({ level: 'all', for: 'hour' }, now), { level: 'all' });
  assert.deepEqual(parseNotifyBody({ level: 'needs', for: 'hour' }, now), { level: 'needs', until: NOW + HOUR });
  assert.deepEqual(parseNotifyBody({ level: 'none', for: 'changed' }, now), { level: 'none' });
  assert.deepEqual(parseNotifyBody({ level: 'none' }, now), { level: 'none' });
  assert.deepEqual(parseNotifyBody({ level: 'none', until: NOW + 5000 }, now), { level: 'none', until: NOW + 5000 });
  assert.equal(parseNotifyBody({ level: 'none', until: NOW - 5000 }, now), null, 'a time that has passed');
  assert.equal(parseNotifyBody({ level: 'loud' }, now), null);
  assert.equal(parseNotifyBody({ level: 'none', for: 'week' }, now), null);
  assert.equal(parseNotifyBody(undefined, now), null);
});

const folder = fs.mkdtempSync(path.join(tmp, 'proj-'));
const space = createSpace(db, { name: 'Thesis', folder });
const inSpace = (key: string, extra: Record<string, unknown> = {}) => setSessionExtra(db, key, { space: space.id, ...extra });

test('the gate: a session on None sends nothing, on Only when it needs me only what needs you; others and other machines\' notices go out', () => {
  setSessionExtra(db, KEYS[0], { notify: { level: 'none' } });
  setSessionExtra(db, KEYS[1], { notify: { level: 'needs' } });
  setSessionExtra(db, KEYS[2], {});
  for (const kind of ['done', 'waiting', 'failed'] as const) assert.equal(noticeGoesOut(db, note(KEYS[0], kind), NOW), false, `none: ${kind}`);
  assert.deepEqual((['done', 'waiting', 'failed'] as const).map((k) => noticeGoesOut(db, note(KEYS[1], k), NOW)), [false, true, true]);
  for (const kind of ['done', 'waiting', 'failed'] as const) assert.equal(noticeGoesOut(db, note(KEYS[2], kind), NOW), true);
  assert.equal(noticeGoesOut(db, { ...note(KEYS[0], 'done'), machine: { id: 'm1', name: 'Laptop' } }, NOW), true, 'that machine sorted its own');
  assert.equal(noticeGoesOut(db, note('experiment:7', 'done'), NOW), true, 'no session, nothing muted');
  assert.equal(noticeGoesOut(db, note('study', 'study'), NOW), true);
  // An hour that is over.
  setSessionExtra(db, KEYS[0], { notify: { level: 'none', until: NOW + HOUR } });
  assert.equal(noticeGoesOut(db, note(KEYS[0], 'done'), NOW), false);
  assert.equal(noticeGoesOut(db, note(KEYS[0], 'done'), NOW + HOUR + 1), true, 'back on after the hour');
  setSessionExtra(db, KEYS[0], { notify: null });
});

test('a project\'s choice covers its sessions; a session\'s own wins; the summary says whose it is', () => {
  inSpace(KEYS[0]);
  inSpace(KEYS[1], { notify: { level: 'all' } });
  inSpace(KEYS[2], { notify: { level: 'needs' } });
  setSpaceNotify(db, space.id, { level: 'none' });
  assert.deepEqual(spaceById(db, space.id)?.notify, { level: 'none' });
  assert.deepEqual(notifyOfSession(db, KEYS[0], NOW), { level: 'none', from: 'project' });
  assert.equal(noticeGoesOut(db, note(KEYS[0], 'waiting'), NOW), false);
  assert.equal(notifyOfSession(db, KEYS[1], NOW), undefined, 'its own All');
  assert.equal(noticeGoesOut(db, note(KEYS[1], 'done'), NOW), true);
  assert.deepEqual(notifyOfSession(db, KEYS[2], NOW), { level: 'needs', from: 'session' });
  assert.equal(noticeLevel(db, KEYS[2], NOW), 'needs');
  assert.deepEqual(notifyOfExtra(db, { space: space.id }, NOW), { level: 'none', from: 'project' });
  assert.equal(notifyOfExtra(db, { space: 'nope' }, NOW), undefined);
  // The project's page edits keep it: the choice is not one of its form fields.
  updateSpace(db, space.id, { name: 'Thesis 2' });
  assert.deepEqual(spaceById(db, space.id)?.notify, { level: 'none' });
  // All takes it off.
  setSpaceNotify(db, space.id, { level: 'all' });
  assert.equal(spaceById(db, space.id)?.notify, undefined);
  assert.equal(noticeGoesOut(db, note(KEYS[0], 'done'), NOW), true);
});

test('setNotify keeps a session\'s choice; All is kept only beside a muted project, and the project\'s sessions are summed up again', () => {
  const queued: string[] = [];
  const m: any = { db, lives: new Map(), external: new Map(), queueSummary: (k: string) => queued.push(k), exists: (k: string) => proto.exists.call(m, k) };
  inSpace(KEYS[0]);
  assert.deepEqual(proto.setNotify.call(m, KEYS[0], { level: 'none', until: NOW + HOUR }), { level: 'none', until: NOW + HOUR });
  assert.deepEqual(sessionExtra(db, KEYS[0]).notify, { level: 'none', until: NOW + HOUR });
  assert.equal(proto.setNotify.call(m, KEYS[0], { level: 'all' }), null, 'its project is on All: nothing to keep');
  assert.equal(sessionExtra(db, KEYS[0]).notify, undefined);
  setSpaceNotify(db, space.id, { level: 'none' });
  assert.deepEqual(proto.setNotify.call(m, KEYS[0], { level: 'all' }), { level: 'all' }, 'beside a muted project, All stays its own');
  assert.equal(noticeGoesOut(db, note(KEYS[0], 'done'), NOW), true);
  assert.equal(proto.setNotify.call(m, KEYS[0], null), null, 'back to following its project');
  assert.equal(noticeGoesOut(db, note(KEYS[0], 'done'), NOW), false);
  queued.length = 0;
  proto.resummarizeProject.call(m, space.id);
  assert.deepEqual([...new Set(queued)].sort(), KEYS.slice().sort(), 'every session of the project');
  assert.equal(proto.setNotify.call(m, 'claude:00000000-0000-0000-0000-00000000dead', { level: 'none' }), null, 'a session that is not there keeps nothing');
  setSpaceNotify(db, space.id, null);
});

test('choices for a time end by themselves: the session\'s and the project\'s are dropped and the sessions summed up again', () => {
  const queued: string[] = [];
  const told: unknown[] = [];
  const m: any = Object.assign(new EventEmitter(), { db, lives: new Map(), queueSummary: (k: string) => queued.push(k) });
  m.resummarizeProject = (id: string) => proto.resummarizeProject.call(m, id);
  m.on('projects', (ids: string[]) => told.push(ids));
  setSessionExtra(db, KEYS[2], { notify: { level: 'none', until: Date.now() - 1000 } });
  setSessionExtra(db, KEYS[1], { notify: { level: 'none', until: Date.now() + HOUR } });
  setSpaceNotify(db, space.id, { level: 'needs', until: Date.now() - 1000 });
  proto.wakeMuted.call(m);
  assert.equal(sessionExtra(db, KEYS[2]).notify, undefined, 'ended: dropped');
  assert.deepEqual(sessionExtra(db, KEYS[1]).notify, { level: 'none', until: expectNumber(sessionExtra(db, KEYS[1]).notify) }, 'not yet: kept');
  assert.equal(spaceById(db, space.id)?.notify, undefined);
  assert.ok(queued.includes(KEYS[2]) && queued.includes(KEYS[0]), 'the pages hear of both');
  assert.deepEqual(told, [[space.id]]);
  setSessionExtra(db, KEYS[1], { notify: null });
});
function expectNumber(v: unknown): number {
  const until = (v as { until?: unknown })?.until;
  assert.equal(typeof until, 'number');
  return until as number;
}

test('the machine switcher counts what the badge counts: None waits and ends unseen, Only when it needs me only failures', () => {
  const s = (key: string, notify: 'needs' | 'none' | undefined, status: string, o: Partial<SessionSummary> = {}) =>
    briefOf({ key, title: key, doneAt: 5000, seenAt: 0, live: { status } as never, ...(notify ? { notify: { level: notify, from: 'session' as const } } : {}), ...o } as SessionSummary);
  const out = newsOf(
    [
      s('a', undefined, 'idle'),
      s('b', 'none', 'idle'),
      s('c', 'needs', 'idle'),
      s('d', 'needs', 'error', { endedAt: 6000 }),
      s('e', 'none', 'waiting'),
      s('f', 'needs', 'waiting'),
      s('g', undefined, 'waiting'),
    ],
    0,
  );
  assert.deepEqual(out.news.map((n) => n.key).sort(), ['a', 'd'], 'only the unmuted one that finished, and the failure');
  assert.equal(out.waiting, 2, 'the waiting one on None is not counted');
});

test('a scheduled task starts its sessions on Only when it needs me: its settings keep the level, never a time', () => {
  assert.deepEqual(cleanExtra({ notify: { level: 'needs', until: NOW + HOUR } }), { notify: { level: 'needs' } });
  assert.deepEqual(cleanExtra({ notify: { level: 'none' }, memory: false }), { notify: { level: 'none' }, memory: false });
  assert.equal(cleanExtra({ notify: { level: 'all' } }), undefined, 'All is what a session has anyway');
  assert.equal(cleanExtra({ notify: 'needs' }), undefined);
  // The run's session keeps what the task gave it, and its finished notice does not go out; a failed one does.
  setSessionExtra(db, KEYS[0], { ...cleanExtra({ notify: { level: 'needs' } }) });
  assert.equal(noticeGoesOut(db, note(KEYS[0], 'done'), NOW), false);
  assert.equal(noticeGoesOut(db, note(KEYS[0], 'failed'), NOW), true);
  assert.equal(noticeGoesOut(db, note(KEYS[0], 'waiting'), NOW), true);
});

/** A stand-in for the manager's timeline of one session: its user message, then the agent's reply. */
function manager(key: string, request: string, reply: string, ask: (db: DB, q: HelperAsk) => Promise<string>) {
  const queued: string[] = [];
  const renamed: string[] = [];
  const items = [
    { kind: 'user', id: 'u1', text: request },
    ...(reply ? [{ kind: 'assistant', id: 'a1', text: reply }] : []),
  ];
  const m: any = {
    db,
    lives: new Map([[key, { adapter: { rename: async (t: string) => void renamed.push(t) } }]]),
    timelines: new Map([[key, { parser: { items } }]]),
    queueSummary: (k: string) => queued.push(k),
    titleAsk: ask,
  };
  return { m, queued, renamed };
}
const titleOf = (key: string) => (db.prepare('select title from app_sessions where key = ?').get(key) as { title: string | null } | undefined)?.title ?? null;
const VAGUE = 'claude:00000000-0000-0000-0000-0000000000b1';

test('a vague first message is named again once after the first reply; the first title is replaced, the mark goes', async () => {
  const asked: HelperAsk[] = [];
  setSessionExtra(db, VAGUE, { retitle: {} });
  db.prepare('update app_sessions set title = ? where key = ?').run('Hi', VAGUE);
  setSessionExtra(db, VAGUE, { retitle: { title: 'Hi' } });
  const { m, renamed } = manager(VAGUE, 'https://github.com/org/repo/pull/12', 'This pull request renames the cache layer and adds a test.', async (_d, q) => (asked.push(q), 'Review the cache rename'));
  await proto.retitle.call(m, VAGUE);
  assert.equal(titleOf(VAGUE), 'Review the cache rename');
  assert.deepEqual(renamed, ['Review the cache rename'], 'its agent is told too');
  assert.equal(sessionExtra(db, VAGUE).retitle, undefined, 'once');
  assert.match(asked[0].prompt, /<message>\nhttps:\/\/github.com\/org\/repo\/pull\/12\n<\/message>\n<reply>\nThis pull request renames/);
  await proto.retitle.call(m, VAGUE);
  assert.equal(asked.length, 1, 'not asked again');
});

test('a title the person set meanwhile is never replaced; with no title at all the second one is the first', async () => {
  const K = 'claude:00000000-0000-0000-0000-0000000000b2';
  setSessionExtra(db, K, { retitle: { title: 'Hi' } });
  db.prepare('update app_sessions set title = ? where key = ?').run('My own name', K);
  let asked = 0;
  const a = manager(K, 'hi', 'Hello, what shall we work on?', async () => (asked++, 'Greeting'));
  await proto.retitle.call(a.m, K);
  assert.equal(titleOf(K), 'My own name');
  assert.equal(asked, 0, 'not even asked');
  assert.equal(sessionExtra(db, K).retitle, undefined);
  const K2 = 'claude:00000000-0000-0000-0000-0000000000b3';
  setSessionExtra(db, K2, { retitle: {} });
  const b = manager(K2, 'continue', 'Picking up where we stopped: the payments migration.', async () => 'Payments migration');
  await proto.retitle.call(b.m, K2);
  assert.equal(titleOf(K2), 'Payments migration');
});

test('no reply yet: it waits for the next turn; a model that gives nothing leaves the title; a confidential session is never sent anywhere', async () => {
  const K = 'claude:00000000-0000-0000-0000-0000000000b4';
  setSessionExtra(db, K, { retitle: {} });
  let asked = 0;
  const a = manager(K, 'hi', '', async () => (asked++, 'Never'));
  await proto.retitle.call(a.m, K);
  assert.equal(asked, 0);
  assert.deepEqual(sessionExtra(db, K).retitle, {}, 'the mark stays for the next turn');
  const b = manager(K, 'hi', 'Hello there!', async () => {
    throw new Error('offline');
  });
  await proto.retitle.call(b.m, K);
  assert.equal(titleOf(K), null);
  assert.equal(sessionExtra(db, K).retitle, undefined, 'asked once, whatever came of it');
  const C = 'claude:00000000-0000-0000-0000-0000000000b5';
  setSessionExtra(db, C, { retitle: {}, confidential: true });
  const c = manager(C, 'hi', 'Hello!', async () => (asked++, 'Leaked'));
  await proto.retitle.call(c.m, C);
  assert.equal(asked, 0, 'a confidential session\'s words go nowhere');
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
}
console.log(`\n${passed} of ${tests.length} passed`);
process.exit(process.exitCode ?? 0);
