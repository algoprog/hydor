// Script tests for the sessions' Hydor subagent trees and one action on many sessions: the sessions below a key (two levels, a cycle,
// one query), archive and restore together (one archived on its own stays archived, with all that is under it), delete taking
// the tree (the deepest first, ?subagents=keep), a move to another project (folders cleared when the project changes, subagent
// sessions moved, a project or session that is not there, a program subagent refused), a folder kept or dropped when a session
// starts, and the bulk route: its 400s, its skipped reasons, a session listed with its subagent sessions done once, dryRun
// changing nothing. A real SessionManager on a scratch database, with a stand-in for the index.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/sidebar/bulk-test.ts
//   DATA_DIR=/tmp/hydor-test-bulk node dist/dev/bulk-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { HttpError } from '../auth.ts';
import { archiveCascade, subagentLinks, subagentSessionsOf } from '../children/family.ts';
import { config } from '../config.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { sessionExtra, setSessionExtra } from '../sessionExtra.ts';
import { SessionManager } from '../sessions.ts';
import { sessionExtraRoutes } from '../sessions-extra.ts';
import { createSpace } from '../spaces/index.ts';
import { deleteSession, parseBulk, sessionBulkFeature, setSessionFlags } from './bulk.ts';
import { createSessionFolder, folderAtStart, sessionFoldersFeature } from './folders.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/') || !config.dataDir.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-bulk-test-'));
const db = openDb(path.join(tmp, 'test.db'));
const indexer: any = Object.assign(new EventEmitter(), { poke: () => {} });
const m: any = new SessionManager(db, indexer, {} as any, {} as any);
const told: string[] = [];
m.queueSummary = (k: string) => void told.push(k);
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

let clock = 1000;
const row = (key: string, extra: Record<string, unknown> = {}, archived = false) =>
  db
    .prepare('insert or replace into app_sessions (key, agent, cwd, title, extra, archived, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(key, 'claude', tmp, `Title of ${key}`, JSON.stringify(extra), archived ? 1 : 0, clock++, clock);
const archivedOf = (key: string) => !!(db.prepare('select archived from app_sessions where key = ?').get(key) as { archived: number } | undefined)?.archived;
const there = (key: string) => !!db.prepare('select 1 from app_sessions where key = ?').get(key);
const dump = () => JSON.stringify(db.prepare('select key, archived, pinned, snooze_until, extra from app_sessions order by key').all());
const fails = async (fn: () => unknown, status: number, message?: string | RegExp) => {
  try {
    await fn();
  } catch (e) {
    assert.ok(e instanceof HttpError, `an HttpError, not ${(e as Error).stack}`);
    assert.equal((e as HttpError).status, status);
    if (typeof message === 'string') assert.equal((e as Error).message, message);
    else if (message) assert.match((e as Error).message, message);
    return;
  }
  assert.fail('should have been refused');
};

// One tree: lead L; A and B below it; A1 below A; A2 below A1. A cycle: X and Y name each other.
const L = 'claude:lead-0001';
const A = 'claude:sub-a-0001';
const B = 'claude:sub-b-0001';
const A1 = 'claude:sub-a1-0001';
const A2 = 'claude:sub-a2-0001';
const tree = (o: { archived?: Partial<Record<string, boolean | string>> } = {}) => {
  const st = (k: string) => o.archived?.[k];
  const mk = (k: string, parent?: string) => row(k, { ...(parent ? { parent } : {}), ...(typeof st(k) === 'string' ? { archivedWith: st(k) } : {}) }, !!st(k));
  mk(L);
  mk(A, L);
  mk(B, L);
  mk(A1, A);
  mk(A2, A1);
};
const wipe = () => db.prepare('delete from app_sessions').run();

const shop = createSpace(db, { name: 'Shop', folder: tmp } as never);
const blog = createSpace(db, { name: 'Blog', folder: tmp } as never);
const shopFolder = createSessionFolder(db, { name: 'Plans', space: shop.id });
const blogFolder = createSessionFolder(db, { name: 'Posts', space: blog.id });
const topFolder = createSessionFolder(db, { name: 'Ideas' });

test('the sessions below a key: any depth, nearest first, a cycle ends, one query', () => {
  wipe();
  tree();
  const prepared: string[] = [];
  const real = db.prepare.bind(db);
  (db as any).prepare = (sql: string) => (prepared.push(sql), real(sql));
  const got = subagentSessionsOf(db, L);
  (db as any).prepare = real;
  assert.deepEqual(got, [A, B, A1, A2], 'a lead’s own subagent sessions first, then theirs');
  assert.equal(prepared.length, 1, 'one query, not one for each level');
  assert.deepEqual(subagentSessionsOf(db, A), [A1, A2]);
  assert.deepEqual(subagentSessionsOf(db, A2), []);
  assert.deepEqual(subagentSessionsOf(db, 'claude:nobody-0001'), []);
  row('claude:cyc-x-0001', { parent: 'claude:cyc-y-0001' });
  row('claude:cyc-y-0001', { parent: 'claude:cyc-x-0001' });
  assert.deepEqual(subagentSessionsOf(db, 'claude:cyc-x-0001'), ['claude:cyc-y-0001']);
  assert.deepEqual(subagentSessionsOf(db, 'claude:cyc-y-0001'), ['claude:cyc-x-0001']);
  row('claude:self-0001', { parent: 'claude:self-0001' });
  assert.deepEqual(subagentSessionsOf(db, 'claude:self-0001'), []);
});

test('archive together: each subagent session not archived yet is archived and marked; one archived on its own is left', () => {
  wipe();
  tree({ archived: { [A1]: true } });
  told.length = 0;
  const also = m.archiveTree(L, true);
  assert.deepEqual(also, [A, B, A2]);
  for (const k of [L, A, B, A1, A2]) assert.equal(archivedOf(k), true, k);
  assert.equal(sessionExtra(db, A).archivedWith, L);
  assert.equal(sessionExtra(db, A2).archivedWith, L, 'the key that was archived, at any depth');
  assert.equal(sessionExtra(db, A1).archivedWith, undefined, 'archived on its own before: no mark');
  assert.equal(sessionExtra(db, L).archivedWith, undefined);
  assert.equal(sessionExtra(db, A).parent, L, 'its other settings stay');
  assert.deepEqual([...new Set(told)].sort(), [A, A2, B, L].sort(), 'each session that changed is told to the pages');
  assert.deepEqual(m.archiveTree(L, true), [], 'again: nothing more changes');
});

test('restore together: marked ones come back; one archived on its own stays, with everything under it', () => {
  // Continues from the test above: A1 was archived on its own; A, B, A2 were archived with L.
  const also = m.archiveTree(L, false);
  assert.deepEqual(also, [A, B]);
  assert.equal(archivedOf(L), false);
  assert.equal(archivedOf(A), false);
  assert.equal(archivedOf(B), false);
  assert.equal(archivedOf(A1), true, 'archived on its own: stays archived');
  assert.equal(archivedOf(A2), true, 'nothing under it is touched');
  assert.equal(sessionExtra(db, A2).archivedWith, L, 'its mark stays too');
  assert.equal(sessionExtra(db, A).archivedWith, undefined, 'a restored one has no mark');
});

test('restore walks through a session that is not archived', () => {
  wipe();
  tree({ archived: { [L]: true, [A1]: L, [A2]: L, [B]: L } });
  assert.deepEqual(m.archiveTree(L, false).sort(), [A1, A2, B].sort(), 'A is not archived: walked through, and what is under it comes back');
  assert.equal(archivedOf(A2), false);
  assert.equal(sessionExtra(db, A1).archivedWith, undefined);
});

test('restoring a subagent session alone clears its mark; archiving a session on its own leaves none', () => {
  wipe();
  tree();
  m.archiveTree(L, true);
  assert.deepEqual(m.archiveTree(A, false), [A1, A2], 'its own subagent sessions come back with it');
  assert.equal(sessionExtra(db, A).archivedWith, undefined);
  assert.equal(archivedOf(L), true);
  m.archiveTree(A, true);
  assert.equal(sessionExtra(db, A).archivedWith, undefined, 'archived on its own now: no mark');
  assert.equal(sessionExtra(db, A1).archivedWith, A);
  assert.deepEqual(archiveCascade(subagentLinks(db), L, false).map((x) => x.key), [B], 'A is archived on its own: it and what is under it stay');
});

test('setFlags, for the server’s own callers, never cascades', () => {
  wipe();
  tree();
  m.setFlags(L, { archived: true });
  assert.equal(archivedOf(L), true);
  for (const k of [A, B, A1, A2]) assert.equal(archivedOf(k), false);
});

test('the flags route: archive answers how many came with it; pin and snooze are its own', () => {
  wipe();
  tree();
  assert.deepEqual(setSessionFlags(m, L, { archived: true }), { ok: true, also: 4 });
  assert.deepEqual(setSessionFlags(m, L, { archived: false }), { ok: true, also: 4 });
  assert.deepEqual(setSessionFlags(m, L, { pinned: true }), { ok: true, also: 0 });
  assert.equal((db.prepare('select pinned from app_sessions where key = ?').get(L) as { pinned: number }).pinned, 1);
  assert.deepEqual(setSessionFlags(m, 'claude:nobody-0001', { archived: true }), { ok: true, also: 0 });
  assert.equal(there('claude:nobody-0001'), false, 'a session that is not there is not made');
});

test('delete together: the deepest first, each through remove(); ?subagents=keep deletes only the one', async () => {
  wipe();
  tree();
  const order: string[] = [];
  const remove = m.remove.bind(m);
  m.remove = async (k: string, o?: unknown) => (order.push(k), remove(k, o));
  assert.deepEqual(await deleteSession(m, L, {}), { ok: true, also: 4 });
  assert.deepEqual(order, [A2, A1, B, A, L], 'a session after everything below it');
  for (const k of [L, A, B, A1, A2]) assert.equal(there(k), false, k);
  wipe();
  tree({ archived: { [A]: L, [A1]: L, [A2]: L } });
  assert.deepEqual(await deleteSession(m, L, { subagents: 'keep' }), { ok: true, also: 0 });
  assert.equal(there(L), false);
  assert.equal(there(A), true, 'kept');
  // Its subagent sessions kept their lead's key: deleting by it again takes them, archived ones too, and a missing session itself is no error.
  assert.deepEqual(await deleteSession(m, A, {}), { ok: true, also: 2 }, 'A: its two below, archived ones go too');
  assert.equal(there(A1) || there(A2), false);
  assert.equal(there(B), true);
  assert.deepEqual(await deleteSession(m, L, {}), { ok: true, also: 1 }, 'B, still naming L');
  assert.equal(there(B), false);
  assert.deepEqual(await deleteSession(m, L, {}), { ok: true, also: 0 });
  m.remove = remove;
});

const programSub = 'claude:prog-sub-0001';
test('a program subagent is refused, and nothing is deleted before the refusal', async () => {
  wipe();
  tree();
  row(programSub, { parent: L });
  db.prepare('insert or replace into sessions (key, agent, id, path, cwd, title, created_at, updated_at, parent_key, hidden) values (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)').run(
    programSub, 'claude', 'prog-sub-0001', path.join(tmp, 'x.jsonl'), tmp, 'sub', 1, 1, L,
  );
  await fails(() => m.removeTree(programSub), 400, /subagent that runs inside its own session/);
  await fails(() => m.setProject(programSub, shop.id), 400, /subagent that runs inside its own session/);
  assert.equal(there(programSub), true);
  assert.equal(m.isProgramSubagent(programSub), true);
  assert.equal(m.isProgramSubagent(A), false);
});

test('move to another project: the session and its subagent sessions, folders cleared when the project changes', () => {
  wipe();
  row(L, { space: shop.id, folder: shopFolder.id });
  row(A, { parent: L, space: shop.id, folder: shopFolder.id });
  row(B, { parent: L, space: blog.id, folder: blogFolder.id, memory: false });
  row(A1, { parent: A });
  told.length = 0;
  assert.deepEqual(m.setProject(L, blog.id), [A, B, A1]);
  assert.deepEqual(sessionExtra(db, L), { space: blog.id });
  assert.deepEqual(sessionExtra(db, A), { parent: L, space: blog.id });
  assert.deepEqual(sessionExtra(db, B), { parent: L, space: blog.id, folder: blogFolder.id, memory: false }, 'already there: its folder stays');
  assert.deepEqual(sessionExtra(db, A1), { parent: A, space: blog.id });
  assert.deepEqual([...new Set(told)].sort(), [A, A1, B, L].sort());
  assert.equal(db.prepare('select cwd from app_sessions where key = ?').get(L) !== undefined && (db.prepare('select cwd from app_sessions where key = ?').get(L) as { cwd: string }).cwd, tmp, 'its working folder does not change');
  assert.deepEqual(m.setProject(L, null), [A, B, A1]);
  assert.deepEqual(sessionExtra(db, L), {});
  assert.deepEqual(sessionExtra(db, B), { parent: L, memory: false }, 'out of its project: out of its folder');
  assert.deepEqual(m.setProject(L, blog.id, true), [A, B, A1], 'dry: says the same');
  assert.deepEqual(sessionExtra(db, L), {}, 'and changes nothing');
});

test('move to another project: what is refused', async () => {
  wipe();
  row(L);
  await fails(() => m.setProject('claude:nobody-0001', shop.id), 404, 'Session not found');
  await fails(() => m.setProject(L, 'spnothing'), 400, 'There is no such project');
  assert.deepEqual(sessionExtra(db, L), {});
});

test('the routes: project, and the bulk route’s 400s', async () => {
  const app = Fastify();
  app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
  sessionBulkFeature.routes!({ app, db, sessions: m, broadcast: () => {} } as unknown as Deps);
  wipe();
  tree();
  const post = (url: string, payload: unknown) => app.inject({ method: 'POST', url, payload: payload as object });
  let r = await post(`/api/sessions/${encodeURIComponent(L)}/project`, { space: shop.id });
  assert.deepEqual(r.json(), { ok: true, also: 4 });
  assert.equal(sessionExtra(db, A2).space, shop.id);
  r = await post(`/api/sessions/${encodeURIComponent(L)}/project`, { space: null });
  assert.deepEqual(r.json(), { ok: true, also: 4 });
  assert.equal(sessionExtra(db, A2).space, undefined);
  r = await post(`/api/sessions/${encodeURIComponent('claude:nobody-0001')}/project`, { space: shop.id });
  assert.equal(r.statusCode, 404);
  r = await post(`/api/sessions/${encodeURIComponent(L)}/project`, { space: 'spnothing' });
  assert.equal(r.statusCode, 400);
  assert.equal(r.json().error, 'There is no such project');
  r = await post(`/api/sessions/${encodeURIComponent(L)}/project`, {});
  assert.equal(r.statusCode, 400);
  r = await post('/api/sessions/nonsense/project', { space: null });
  assert.equal(r.statusCode, 400);

  const bad = async (payload: unknown, match: RegExp) => {
    const x = await post('/api/sessions/bulk', payload);
    assert.equal(x.statusCode, 400, JSON.stringify(payload));
    assert.match(x.json().error, match);
  };
  await bad({}, /keys/);
  await bad({ keys: [], action: 'archive' }, /keys/);
  await bad({ keys: [L], action: 'explode' }, /action/);
  await bad({ keys: ['nonsense'], action: 'archive' }, /Bad session key/);
  await bad({ keys: Array.from({ length: 501 }, (_, i) => `claude:k-${String(i).padStart(4, '0')}`), action: 'archive' }, /at most 500/);
  await bad({ keys: [L], action: 'snooze' }, /until/);
  await bad({ keys: [L], action: 'snooze', until: Date.now() - 1000 }, /future/);
  await bad({ keys: [L], action: 'folder' }, /folder/);
  await bad({ keys: [L], action: 'project' }, /space/);
  await bad({ keys: [L], action: 'project', space: 'spnothing' }, /no such project/);
  assert.deepEqual(parseBulk(db, { keys: [L, L, A], action: 'pin' }).keys, [L, A], 'repeats dropped');
});

test('the bulk route: a session listed with its subagent sessions goes once, with them', async () => {
  const app = Fastify();
  app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
  sessionBulkFeature.routes!({ app, db, sessions: m, broadcast: () => {} } as unknown as Deps);
  const bulk = async (payload: object) => (await app.inject({ method: 'POST', url: '/api/sessions/bulk', payload })).json();
  wipe();
  tree();
  // A subagent session listed before its lead, and a lead's other one: the lead goes first and they go with it.
  const dry = await bulk({ keys: [A1, L, B, 'claude:nobody-0001'], action: 'archive', dryRun: true });
  assert.deepEqual(dry.done, [L]);
  assert.deepEqual(dry.also, [A, B, A1, A2]);
  assert.deepEqual(dry.skipped, [{ key: 'claude:nobody-0001', reason: 'It is not there any more' }]);
  for (const k of [L, A, B, A1, A2]) assert.equal(archivedOf(k), false, 'dryRun changed nothing');
  const real = await bulk({ keys: [A1, L, B, 'claude:nobody-0001'], action: 'archive' });
  assert.deepEqual(real, dry, 'the same answer as the dry run');
  for (const k of [L, A, B, A1, A2]) assert.equal(archivedOf(k), true, k);
  // Restoring A1 and L together: A1 was archived with L, so it comes back with it.
  const back = await bulk({ keys: [A1, L], action: 'unarchive' });
  assert.deepEqual(back, { done: [L], also: [A, B, A1, A2], skipped: [] });
  // One archived on its own and listed itself is restored on its own: it is in done.
  wipe();
  tree({ archived: { [L]: true, [A]: true, [A1]: L, [A2]: L } });
  const own = await bulk({ keys: [L, A], action: 'unarchive' });
  assert.deepEqual(own, { done: [L, A], also: [A1, A2], skipped: [] });
});

test('the bulk route: delete takes each tree once; dryRun counts and deletes nothing', async () => {
  const app = Fastify();
  app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
  sessionBulkFeature.routes!({ app, db, sessions: m, broadcast: () => {} } as unknown as Deps);
  const bulk = async (payload: object) => (await app.inject({ method: 'POST', url: '/api/sessions/bulk', payload })).json();
  wipe();
  tree();
  row('claude:alone-0001');
  const before = dump();
  const dry = await bulk({ keys: ['claude:alone-0001', L, A], action: 'delete', dryRun: true });
  assert.deepEqual(dry, { done: ['claude:alone-0001', L], also: [A, B, A1, A2], skipped: [] });
  assert.equal(dump(), before);
  const real = await bulk({ keys: ['claude:alone-0001', L, A], action: 'delete' });
  assert.deepEqual(real, dry);
  assert.equal((db.prepare('select count(*) as n from app_sessions').get() as { n: number }).n, 0);
  const again = await bulk({ keys: [L], action: 'delete' });
  assert.deepEqual(again, { done: [], also: [], skipped: [{ key: L, reason: 'It is not there any more' }] });
});

test('the bulk route: pin, snooze, settle (a working one skipped), program subagents skipped', async () => {
  const app = Fastify();
  app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
  sessionBulkFeature.routes!({ app, db, sessions: m, broadcast: () => {} } as unknown as Deps);
  const bulk = async (payload: object) => (await app.inject({ method: 'POST', url: '/api/sessions/bulk', payload })).json();
  wipe();
  tree();
  row(programSub, { parent: L });
  db.prepare('insert or replace into sessions (key, agent, id, path, cwd, title, created_at, updated_at, parent_key, hidden) values (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)').run(
    programSub, 'claude', 'prog-sub-0001', path.join(tmp, 'x.jsonl'), tmp, 'sub', 1, 1, L,
  );
  const pins = await bulk({ keys: [L, A, programSub], action: 'pin' });
  assert.deepEqual(pins.done, [L, A], 'pin applies to the listed sessions only');
  assert.deepEqual(pins.also, []);
  assert.deepEqual(pins.skipped, [{ key: programSub, title: `Title of ${programSub}`, reason: 'It is part of its lead session’s conversation' }]);
  assert.equal((db.prepare('select pinned from app_sessions where key = ?').get(B) as { pinned: number }).pinned, 0);
  await bulk({ keys: [L], action: 'unpin' });
  assert.equal((db.prepare('select pinned from app_sessions where key = ?').get(L) as { pinned: number }).pinned, 0);
  const until = Date.now() + 3_600_000;
  await bulk({ keys: [A, B], action: 'snooze', until });
  assert.equal((db.prepare('select snooze_until from app_sessions where key = ?').get(B) as { snooze_until: number }).snooze_until, until);
  await bulk({ keys: [A], action: 'unsnooze' });
  assert.equal((db.prepare('select snooze_until from app_sessions where key = ?').get(A) as { snooze_until: number | null }).snooze_until, null);
  // Settle: one at work is skipped, the other goes on.
  const stopped: string[] = [];
  m.lives.set(L, { key: L, adapter: { state: { status: 'working' }, stop: () => stopped.push(L) } });
  m.settle = async (k: string) => void stopped.push(`settled ${k}`);
  const dry = await bulk({ keys: [L, B], action: 'settle', dryRun: true });
  assert.deepEqual(dry, { done: [B], also: [], skipped: [{ key: L, title: `Title of ${L}`, reason: 'It is still working: stop it first' }] });
  assert.deepEqual(stopped, [], 'dryRun settled nothing');
  const real = await bulk({ keys: [L, B], action: 'settle' });
  assert.deepEqual(real, dry);
  assert.deepEqual(stopped, [`settled ${B}`]);
  m.lives.delete(L);
  delete m.settle;
});

test('the bulk route: folder (the folder’s own errors as reasons) and project', async () => {
  const app = Fastify();
  app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
  sessionBulkFeature.routes!({ app, db, sessions: m, broadcast: () => {} } as unknown as Deps);
  sessionFoldersFeature.routes!({ app, db, sessions: m, broadcast: () => {} } as unknown as Deps);
  const bulk = async (payload: object) => (await app.inject({ method: 'POST', url: '/api/sessions/bulk', payload })).json();
  wipe();
  row('claude:in-shop-1', { space: shop.id });
  row('claude:in-shop-2', { space: shop.id });
  row('claude:in-none-1');
  const before = dump();
  const dry = await bulk({ keys: ['claude:in-shop-1', 'claude:in-none-1', 'claude:in-shop-2'], action: 'folder', folder: shopFolder.id, dryRun: true });
  assert.deepEqual(dry.done, ['claude:in-shop-1', 'claude:in-shop-2']);
  assert.deepEqual(dry.skipped, [{ key: 'claude:in-none-1', title: 'Title of claude:in-none-1', reason: 'That folder is in the project “Shop”: only its sessions go in it' }]);
  assert.equal(dump(), before);
  const real = await bulk({ keys: ['claude:in-shop-1', 'claude:in-none-1', 'claude:in-shop-2'], action: 'folder', folder: shopFolder.id });
  assert.deepEqual(real, dry);
  assert.equal(sessionExtra(db, 'claude:in-shop-2').folder, shopFolder.id);
  const none = await bulk({ keys: ['claude:in-shop-1'], action: 'folder', folder: topFolder.id });
  assert.match(none.skipped[0].reason, /outside the session’s project: make one inside “Shop”/);
  const nofolder = await bulk({ keys: ['claude:in-shop-1'], action: 'folder', folder: 'sfnothing1' });
  assert.equal(nofolder.skipped[0].reason, 'No such folder');
  assert.deepEqual((await bulk({ keys: ['claude:in-shop-1', 'claude:in-shop-2'], action: 'folder', folder: null })).done, ['claude:in-shop-1', 'claude:in-shop-2']);
  assert.equal(sessionExtra(db, 'claude:in-shop-2').folder, undefined);
  // A project move: out of the folder, subagent sessions along.
  wipe();
  tree();
  setSessionExtra(db, L, { space: shop.id, folder: shopFolder.id });
  setSessionExtra(db, A, { space: shop.id, folder: shopFolder.id });
  const mv = await bulk({ keys: [A, L, B], action: 'project', space: blog.id });
  assert.deepEqual(mv, { done: [L], also: [A, B, A1, A2], skipped: [] });
  assert.deepEqual(sessionExtra(db, L), { space: blog.id });
  assert.deepEqual(sessionExtra(db, A2), { parent: A1, space: blog.id });
  const out = await bulk({ keys: [L], action: 'project', space: null, dryRun: true });
  assert.deepEqual(out, { done: [L], also: [A, B, A1, A2], skipped: [] });
  assert.equal(sessionExtra(db, L).space, blog.id, 'dryRun moved nothing');
});

test('a session started into a folder: kept for its own project, dropped otherwise', () => {
  assert.equal(folderAtStart(db, shopFolder.id, shop.id), shopFolder.id);
  assert.equal(folderAtStart(db, shopFolder.id, blog.id), undefined, 'another project’s folder');
  assert.equal(folderAtStart(db, shopFolder.id, undefined), undefined, 'a project’s folder for a session in none');
  assert.equal(folderAtStart(db, shopFolder.id, ''), undefined);
  assert.equal(folderAtStart(db, topFolder.id, undefined), topFolder.id, 'a top-level folder for a session in none');
  assert.equal(folderAtStart(db, topFolder.id, shop.id), undefined, 'a top-level folder for a session in a project');
  assert.equal(folderAtStart(db, 'sfnothing1', undefined), undefined, 'a folder that is not there');
  assert.equal(folderAtStart(db, 7, undefined), undefined);
  assert.equal(folderAtStart(db, undefined, shop.id), undefined);
});

test('changing a session’s settings needs a session that is there: no row is made for any other key', async () => {
  wipe();
  row(L);
  const app = Fastify();
  sessionExtraRoutes(app, db, m);
  const patch = (key: string, payload: object) => app.inject({ method: 'PATCH', url: `/api/sessions/${encodeURIComponent(key)}/extra`, payload });
  assert.equal((await patch(L, { memory: false })).statusCode, 200);
  assert.equal(sessionExtra(db, L).memory, false);
  const r = await patch('claude:nobody-0001', { memory: false });
  assert.equal(r.statusCode, 404);
  assert.ok(!there('claude:nobody-0001'), 'no row for a session that is not there');
  await app.close();
});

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
console.log(`\n${passed}/${tests.length} passed`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(process.exitCode ?? 0);
