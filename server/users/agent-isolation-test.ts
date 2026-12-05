// Tests for non-admin agent isolation: who may start which agent where, the monthly budget, the strict sandbox's
// arguments, access to shared sessions and how a message from a participant is attributed.
//   CUDA_VISIBLE_DEVICES="" OUTDIR=dist/dev node scripts/build-server.mjs server/users/agent-isolation-test.ts
//   DATA_DIR=/tmp/ht-p4a HOME=/tmp/ht-p4-home TMPDIR=/tmp/ht-p4-tmp node dist/dev/agent-isolation-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { AuthStateUser } from '../../shared/users.ts';
import { HttpError } from '../auth.ts';
import { config, ensureDirs } from '../config.ts';
import { kvGet, openDb } from '../db.ts';
import { messageNotes, registerFeatures, setSessionGuards, turnEnded, beforeSend } from '../features/registry.ts';
import { SessionManager } from '../sessions.ts';
import { setSessionExtra } from '../sessionExtra.ts';
import {
  assertSessionAccess,
  checkSessionBudgetBeforeSend,
  formatSharedSenderText,
  allowedModels,
  catalogForUser,
  isIsolatedKey,
  isolatedModelChoice,
  isolationEnv,
  isolationPolicyOf,
  isSharedParticipant,
  registerIsolatedRunGuard,
  strictUserBwrapArgs,
  validateUserSessionCreate,
} from './agent-isolation.ts';
import { OWNER_USER } from './rbac.ts';
import { createUser, initUsers, recordUserSpend, setGrant, setSessionOwner, userWorkspaceDir } from './store.ts';

if (!config.dataDir.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

ensureDirs();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-isolation-test-'));
const db = openDb(path.join(tmp, 'test.db'));
initUsers(db);
db.exec('create table if not exists spaces (id text primary key, data text not null, created_at integer not null)');

const auth = (u: Awaited<ReturnType<typeof createUser>>): AuthStateUser => ({ id: u.id, username: u.username, displayName: u.displayName, role: u.role, capabilities: u.capabilities, isOwner: false });
const status = (code: number, text?: string) => (e: unknown) => e instanceof HttpError && e.status === code && (!text || e.message === text);
const CUSTOM = { agent: 'acp', acpAgent: 'console' };

const alice = auth(await createUser(db, { username: 'alice', displayName: 'Alice Researcher', password: 'alice-secret-password', role: 'member', capabilities: { canUseAgents: true, monthlyBudgetUsd: 5 } }));
const bob = auth(await createUser(db, { username: 'bob', displayName: 'Bob', password: 'bob-secret-password', role: 'member' }));
const carol = auth(await createUser(db, { username: 'carol', displayName: 'Carol Admin', password: 'carol-secret-password', role: 'admin' }));
const dan = auth(await createUser(db, { username: 'dan', displayName: 'Dan', password: 'dan-secret-password', role: 'member', capabilities: { canUseAgents: true, canRunCommands: true, monthlyBudgetUsd: null } }));

// ---- 1. who may run agents ------------------------------------------------------------------------------------------
assert.equal(validateUserSessionCreate(db, carol, { agent: 'claude' }), null, 'admins keep the owner’s behaviour');
assert.equal(validateUserSessionCreate(db, OWNER_USER, { agent: 'codex' }), null);
assert.throws(() => validateUserSessionCreate(db, bob, CUSTOM), status(403, 'Your account does not have permission to run AI agents'));

// ---- 2. only the sandboxed Custom agent -----------------------------------------------------------------------------
for (const o of [{ agent: 'claude' }, { agent: 'codex' }, { agent: 'acp', acpAgent: 'gemini' }, { agent: 'acp' }, { agent: 'acp', acpAgent: 'grok' }])
  assert.throws(() => validateUserSessionCreate(db, alice, o), status(403, 'Non-admin accounts can only use the sandboxed Custom agent'), JSON.stringify(o));

// ---- 3. the folder it runs in ---------------------------------------------------------------------------------------
const ws = userWorkspaceDir(alice.id);
const p = validateUserSessionCreate(db, alice, CUSTOM)!;
assert.deepEqual(p, { userId: alice.id, cwd: ws, disableShell: true, stripOwnerContext: true, sandboxProfile: 'strict-user' }, 'default: her workspace, no commands');
assert.equal(validateUserSessionCreate(db, alice, { ...CUSTOM, cwd: '  ' })!.cwd, ws);
assert.equal(validateUserSessionCreate(db, dan, CUSTOM)!.disableShell, false, 'canRunCommands lets commands run (in the sandbox)');

fs.mkdirSync(path.join(ws, 'sub'), { recursive: true });
assert.equal(validateUserSessionCreate(db, alice, { ...CUSTOM, cwd: path.join(ws, 'sub') })!.cwd, path.join(ws, 'sub'));

const editDir = path.join(tmp, 'proj-edit');
const viewDir = path.join(tmp, 'proj-view');
const hostDir = path.join(tmp, 'host-only');
for (const d of [editDir, path.join(editDir, 'src'), viewDir, hostDir]) fs.mkdirSync(d, { recursive: true });
const space = (id: string, folder: string) => db.prepare('insert into spaces (id, data, created_at) values (?, ?, ?)').run(id, JSON.stringify({ id, name: id, color: 'blue', folder, createdAt: 1 }), 1);
space('sp_edit', editDir);
space('sp_view', viewDir);
setGrant(db, { userId: alice.id, resourceKind: 'project', resourceId: 'sp_edit', level: 'edit', grantedBy: 'owner' });
setGrant(db, { userId: alice.id, resourceKind: 'project', resourceId: 'sp_view', level: 'view', grantedBy: 'owner' });
assert.equal(validateUserSessionCreate(db, alice, { ...CUSTOM, cwd: editDir })!.cwd, editDir, 'a project folder she may edit');
assert.equal(validateUserSessionCreate(db, alice, { ...CUSTOM, cwd: path.join(editDir, 'src') })!.cwd, path.join(editDir, 'src'));
const noFolder = status(403, 'You can only run agents inside your workspace or a project folder you can edit');
assert.throws(() => validateUserSessionCreate(db, alice, { ...CUSTOM, cwd: viewDir }), noFolder, 'view-only project folder');
assert.throws(() => validateUserSessionCreate(db, alice, { ...CUSTOM, cwd: hostDir }), noFolder, 'a host path she has no grant on');
assert.throws(() => validateUserSessionCreate(db, alice, { ...CUSTOM, cwd: '/etc' }), noFolder);
assert.throws(() => validateUserSessionCreate(db, alice, { ...CUSTOM, cwd: os.homedir() }), noFolder);
assert.throws(() => validateUserSessionCreate(db, alice, { ...CUSTOM, cwd: path.join(ws, '..', '..') }), noFolder, '.. out of the workspace');
const link = path.join(ws, 'escape');
fs.symlinkSync(hostDir, link);
assert.throws(() => validateUserSessionCreate(db, alice, { ...CUSTOM, cwd: link }), noFolder, 'a symlink out of the workspace');

// ---- 4. monthly budget ----------------------------------------------------------------------------------------------
assert.doesNotThrow(() => checkSessionBudgetBeforeSend(db, alice));
recordUserSpend(db, alice.id, 4.9, 1);
assert.doesNotThrow(() => checkSessionBudgetBeforeSend(db, alice), 'under the limit');
recordUserSpend(db, alice.id, 0.2, 1);
assert.throws(() => checkSessionBudgetBeforeSend(db, alice), (e: unknown) => e instanceof HttpError && e.status === 402 && /Monthly AI budget limit reached/.test(e.message), 'over the limit');
assert.throws(() => validateUserSessionCreate(db, alice, CUSTOM), status(402, 'Monthly AI budget limit reached'), 'no new session either');
assert.doesNotThrow(() => checkSessionBudgetBeforeSend(db, dan), 'no limit set');
assert.doesNotThrow(() => checkSessionBudgetBeforeSend(db, carol), 'admins have no budget');
recordUserSpend(db, dan.id, 1000, 1);
assert.doesNotThrow(() => checkSessionBudgetBeforeSend(db, dan));

// ---- 5. the strict sandbox ------------------------------------------------------------------------------------------
// (The arguments are asserted in full, and run for real, in server/agent/sandbox-test.ts.)
const fakeHome = fs.realpathSync(fs.mkdtempSync(path.join(tmp, 'home-')));
const dataDir = fs.realpathSync(fs.mkdtempSync(path.join(tmp, 'data-')));
const workDir = fs.realpathSync(fs.mkdtempSync(path.join(tmp, 'work-')));
for (const d of ['.web-agent', '.claude', '.codex', '.ssh', '.aws', '.gnupg', '.config/gh']) fs.mkdirSync(path.join(fakeHome, d), { recursive: true });
fs.writeFileSync(path.join(fakeHome, '.ssh', 'id_ed25519'), 'secret');
const args = strictUserBwrapArgs(workDir, { home: fakeHome, dataDir, path: '/usr/bin:/bin' });
const pairs = (flag: string) => args.flatMap((a, i) => (a === flag ? [args[i + 1]] : []));
assert.deepEqual(args.slice(0, 3), ['--ro-bind', '/', '/'], 'the system is read-only');
for (const d of [fakeHome, dataDir, '/tmp']) assert.ok(pairs('--tmpfs').includes(d), `${d} is covered by an empty folder`);
const bind = args.findIndex((a, i) => a === '--bind' && args[i + 1] === workDir && args[i + 2] === workDir);
assert.ok(bind > args.findIndex((a, i) => a === '--tmpfs' && args[i + 1] === fakeHome), 'the session folder is bound after the home is covered');
assert.ok(!args.some((a, i) => a === '--bind' && args[i + 1] === '/'), 'nothing else is writable');
assert.ok(args.includes('--clearenv') && args.includes('--die-with-parent') && args.includes('--unshare-pid') && args.includes('--unshare-net'), 'its own process space and no network');
assert.equal(args[args.indexOf('--chdir') + 1], workDir);
const envNames = args.flatMap((a, i) => (a === '--setenv' ? [args[i + 1]] : []));
assert.ok(envNames.includes('PATH') && !envNames.includes('ANTHROPIC_API_KEY') && !envNames.includes('OPENAI_API_KEY'), 'no keys in its environment');
// A session folder inside a covered one (a workspace under the data folder) stays visible: bound after the cover.
const inData = path.join(dataDir, 'users', 'x', 'workspace');
fs.mkdirSync(inData, { recursive: true });
const nested = strictUserBwrapArgs(inData, { home: fakeHome, dataDir });
const cover = nested.findIndex((a, i) => a === '--tmpfs' && nested[i + 1] === dataDir);
const keep = nested.findIndex((a, i) => a === '--bind' && nested[i + 1] === inData);
assert.ok(cover >= 0 && keep > cover, 'the workspace in the data folder is bound after the data folder is covered');
// Missing folders are skipped, not an error.
assert.doesNotThrow(() => strictUserBwrapArgs(workDir, { home: path.join(tmp, 'no-such-home'), dataDir: path.join(tmp, 'no-such-data') }));
// What the agent process is told.
assert.deepEqual(isolationEnv({ ...p, disableShell: true }), { HYDOR_USER_ISOLATED: '1', HYDOR_USER_DATA_DIR: config.dataDir, HYDOR_USER_HOME: config.home, HYDOR_USER_NO_SHELL: '1' });
assert.equal(isolationEnv({ ...p, disableShell: false }).HYDOR_USER_NO_SHELL, undefined);

// ---- 6. access to sessions ------------------------------------------------------------------------------------------
const key = (n: string) => `acp:iso-${n}-0001`;
for (const n of ['own', 'v', 'e', 'm', 'none', 'secret']) setSessionExtra(db, key(n), n === 'secret' ? { confidential: true } : {});
setSessionOwner(db, key('own'), alice.id);
setSessionOwner(db, key('v'), alice.id);
setSessionOwner(db, key('e'), alice.id);
setSessionOwner(db, key('m'), alice.id);
setSessionOwner(db, key('secret'), alice.id);
setGrant(db, { userId: bob.id, resourceKind: 'session', resourceId: key('v'), level: 'view', grantedBy: alice.id });
setGrant(db, { userId: bob.id, resourceKind: 'session', resourceId: key('e'), level: 'edit', grantedBy: alice.id });
setGrant(db, { userId: bob.id, resourceKind: 'session', resourceId: key('m'), level: 'manage', grantedBy: alice.id });
setGrant(db, { userId: bob.id, resourceKind: 'session', resourceId: key('secret'), level: 'manage', grantedBy: alice.id });
const denied = status(403, 'Permission denied');
for (const lvl of ['view', 'edit', 'manage'] as const) assert.doesNotThrow(() => assertSessionAccess(db, alice, key('own'), lvl), `owner: ${lvl}`);
assert.doesNotThrow(() => assertSessionAccess(db, bob, key('v'), 'view'));
assert.throws(() => assertSessionAccess(db, bob, key('v'), 'edit'), denied, 'view grant cannot write');
assert.throws(() => assertSessionAccess(db, bob, key('v'), 'manage'), denied);
assert.doesNotThrow(() => assertSessionAccess(db, bob, key('e'), 'view'));
assert.doesNotThrow(() => assertSessionAccess(db, bob, key('e'), 'edit'));
assert.throws(() => assertSessionAccess(db, bob, key('e'), 'manage'), denied, 'edit grant cannot delete or rename');
for (const lvl of ['view', 'edit', 'manage'] as const) assert.doesNotThrow(() => assertSessionAccess(db, bob, key('m'), lvl), `manage grant: ${lvl}`);
for (const lvl of ['view', 'edit', 'manage'] as const) assert.throws(() => assertSessionAccess(db, bob, key('none'), lvl), denied, `no grant: ${lvl}`);
assert.throws(() => assertSessionAccess(db, bob, key('own').replace('own', 'other'), 'view'), denied, 'unknown session');
for (const u of [bob, alice]) assert.throws(() => assertSessionAccess(db, u, key('secret'), 'view'), denied, `confidential session refused for ${u.username}, grant or owner`);
for (const lvl of ['view', 'edit', 'manage'] as const) {
  assert.doesNotThrow(() => assertSessionAccess(db, carol, key('secret'), lvl), 'admin reaches everything');
  assert.doesNotThrow(() => assertSessionAccess(db, OWNER_USER, key('none'), lvl));
}

// ---- 7. who wrote it ------------------------------------------------------------------------------------------------
assert.equal(isSharedParticipant(db, alice, key('own')), false, 'the owner of the session');
assert.equal(isSharedParticipant(db, bob, key('e')), true, 'a collaborator');
assert.equal(isSharedParticipant(db, OWNER_USER, key('e')), false, 'the app’s owner types as themselves');
assert.equal(formatSharedSenderText(bob, 'Please add tests', true), '[Bob]: Please add tests');
assert.equal(formatSharedSenderText(alice, 'Hello', true), '[Alice Researcher]: Hello');
assert.equal(formatSharedSenderText(alice, 'Hello', false), 'Hello', 'the owner’s own messages stay as typed');
assert.equal(formatSharedSenderText(bob, '[Bob]: again', true), '[Bob]: again', 'not prefixed twice');
assert.equal(formatSharedSenderText(bob, '   ', true), '   ', 'an empty message stays empty (the server refuses it)');
assert.equal(formatSharedSenderText({ ...bob, displayName: '' }, 'hi', true), '[bob]: hi', 'username when there is no display name');
assert.equal(formatSharedSenderText({ ...bob, displayName: 'Evil]\n[Admin' }, 'hi', true), '[Evil Admin]: hi', 'a name cannot fake another sender');

// ---- 8. the agent's runtime routes ----------------------------------------------------------------------------------
setSessionOwner(db, key('adm'), carol.id);
assert.ok(isIsolatedKey(db, key('own')) && !isIsolatedKey(db, key('adm')) && !isIsolatedKey(db, key('nobody')), 'a non-admin’s session is isolated; an admin’s and an unowned one are not');
assert.equal(isolationPolicyOf(db, key('own'))?.disableShell, true);
assert.equal(isolationPolicyOf(db, key('adm')), undefined);
setSessionOwner(db, key('gone'), 'u_deleted');
assert.ok(isIsolatedKey(db, key('gone')), 'an owner whose account is gone: still isolated');
{
  const app = Fastify();
  const routes = ['ensure', 'model', 'describe', 'context', 'memory-act', 'memory-touch', 'memory-end', 'mcp', 'assistant', 'wiki-event', 'review', 'custom'];
  for (const r of routes) app.all(`/agent/run/:token/${r}`, async () => ({ ok: r }));
  app.get('/api/other', async () => ({ ok: 'other' }));
  // Registered after the routes, as in server/index.ts.
  registerIsolatedRunGuard(app, { db, runOf: (t) => (t.startsWith('run-') ? t : null), liveByRun: (id) => (id === 'run-iso' ? { key: key('own') } : id === 'run-adm' ? { key: key('adm') } : null) });
  await app.ready();
  const code = async (run: string, r: string, method: 'GET' | 'POST' = 'POST') => (await app.inject({ method, url: `/agent/run/${run}/${r}` })).statusCode;
  assert.equal(await code('run-iso', 'describe'), 200, 'isolated run: describe answers');
  for (const r of routes.filter((x) => x !== 'describe')) assert.equal(await code('run-iso', r), 403, `isolated run: ${r} is refused (also model and ensure: the owner’s plans and machine)`);
  for (const r of routes) assert.equal(await code('run-adm', r), 200, `an admin’s run: ${r} as before`);
  assert.equal(await code('bad-token', 'memory-act'), 200, 'an unknown token is left to the route itself (which refuses it)');
  assert.equal(await code('run-gone', 'context', 'GET'), 200, 'a run no session has is left to the route');
  assert.equal((await app.inject({ method: 'GET', url: '/api/other' })).statusCode, 200, 'other routes untouched');
  assert.equal((await app.inject({ method: 'POST', url: '/agent/run/run-iso/memory-act?x=1' })).statusCode, 403, 'a query string changes nothing');
  await app.close();
}

// ---- 8b. only API-key models -----------------------------------------------------------------------------------------
{
  const m = (id: string, o: Record<string, unknown>) => ({ id, label: id, provider: 'openrouter', baseUrl: 'https://x', model: id, tools: 'native', ...o }) as never;
  const list = [
    m('claude/sonnet', { provider: 'claude', baseUrl: '' }),
    m('ollama/qwen', { provider: 'ollama', local: true }),
    m('vllm/x', { provider: 'vllm', start: true, baseUrl: '' }),
    m('endpoint/lan/m', { provider: 'endpoint', local: true, apiKey: 'k' }),
    m('openrouter/a/b', { apiKey: 'sk-or-1' }),
    m('endpoint/cloud/m', { provider: 'endpoint', apiKey: 'k2' }),
  ];
  assert.deepEqual(allowedModels(list).map((x) => x.id), ['openrouter/a/b', 'endpoint/cloud/m'], 'plan, local and keyless models are owner-only');
  assert.equal(isolatedModelChoice(list), 'openrouter/a/b', 'none asked for: the first API-key model');
  assert.equal(isolatedModelChoice(list, 'endpoint/cloud/m'), 'endpoint/cloud/m');
  for (const bad of ['claude/sonnet', 'ollama/qwen', 'vllm/x', 'endpoint/lan/m', 'nope', '__auto__'])
    assert.throws(() => isolatedModelChoice(list, bad), (e: unknown) => e instanceof HttpError && e.status === 403 && /can use only these models: openrouter\/a\/b, endpoint\/cloud\/m/.test(e.message), bad);
  const none = list.slice(0, 4);
  assert.throws(() => isolatedModelChoice(none), (e: unknown) => e instanceof HttpError && e.status === 403 && /owner of this Hydor must add an API key/.test(e.message), 'no API-key model at all');
  // At creation (validateUserSessionCreate) and on a switch (SessionManager.configure).
  assert.doesNotThrow(() => validateUserSessionCreate(db, dan, { ...CUSTOM, models: list, model: 'openrouter/a/b' }));
  assert.throws(() => validateUserSessionCreate(db, dan, { ...CUSTOM, models: list, model: 'claude/sonnet' }), status(403));
  assert.throws(() => validateUserSessionCreate(db, dan, { ...CUSTOM, models: none }), status(403));
  assert.doesNotThrow(() => validateUserSessionCreate(db, carol, { agent: 'claude', models: none, model: 'x' }), 'admins: any model');
  const menu = { models: list.map((x: { id: string }) => ({ value: x.id, label: x.id, efforts: [] })), modes: [], defaultMode: 'ask' };
  assert.deepEqual(catalogForUser(dan, menu, list).models.map((x) => x.value), ['openrouter/a/b', 'endpoint/cloud/m']);
  assert.equal(catalogForUser(carol, menu, list).models.length, 6, 'an admin’s menu stays whole');
  registerFeatures([], { models: { agentModels: () => list } } as never);
  const sm = SessionManager.prototype as any;
  const kc = key('own');
  const fake: any = { db, lives: new Map(), isIsolated: (k: string) => isIsolatedKey(db, k), queueSummary: () => {}, savePrefs: () => { throw new Error('the owner’s defaults must not change'); } };
  const cfg = (model: string) => sm.configure.call(fake, kc, { model });
  await assert.rejects(cfg('claude/sonnet'), status(403), 'switching to a plan model');
  await assert.rejects(cfg('ollama/qwen'), status(403), 'switching to a local model');
  await cfg('openrouter/a/b');
  assert.equal((db.prepare('select model from app_sessions where key = ?').get(kc) as { model: string }).model, 'openrouter/a/b', 'an API-key model is kept, without touching the owner’s defaults');
}

// ---- 9. the owner’s capabilities and a non-admin’s session ------------------------------------------------------------
{
  const seen: string[] = [];
  registerFeatures([{ id: 'probe', turnEnd: (t: { key: string }) => void seen.push(t.key), beforeMessage: () => 'OWNER-NOTE' } as never], {} as never);
  setSessionGuards({ isolated: (k) => isIsolatedKey(db, k), beforeSend: () => {} });
  const turn = (k: string) => ({ key: k, agent: 'acp', cwd: '/x', status: 'idle', startedAt: 1, endedAt: 2, external: false }) as never;
  turnEnded(turn(key('own')));
  turnEnded(turn(key('adm')));
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(seen, [key('adm')], 'turn-end hooks skip a non-admin’s session');
  assert.equal(await messageNotes(key('own'), 'hello'), '', 'no owner notes for a non-admin’s message');
  assert.equal(await messageNotes(key('adm'), 'hello'), 'OWNER-NOTE', 'an admin’s message as before');
}

// ---- 10. spend: charged once, never negative; the budget is checked between messages ---------------------------------
{
  const me = (SessionManager.prototype as any) as Record<string, (...a: unknown[]) => unknown>;
  const fake = { db, chargeOwner: me.chargeOwner } as never;
  (fake as { chargeOwner: unknown }).chargeOwner = (k: string, t?: boolean) => me.chargeOwner.call(fake, k, t);
  const charge = (k: string, turn = false) => me.chargeOwner.call(fake, k, turn);
  const spent = (u: string) => (db.prepare('select coalesce(sum(usd), 0) as s from user_usage where user_id = ?').get(u) as { s: number }).s;
  const row = (k: string, usd: number) => db.prepare(`insert into sessions (key, agent, id, path, model, cost_usd) values (?, 'acp', ?, ?, 'openrouter/x/y', ?) on conflict(key) do update set cost_usd = excluded.cost_usd`).run(k, k, `/${k}`, usd);
  const erin = auth(await createUser(db, { username: 'erin', displayName: 'Erin', password: 'erin-secret-password', role: 'member', capabilities: { canUseAgents: true, monthlyBudgetUsd: 1 } }));
  const k = 'acp:iso-spend-0001';
  setSessionOwner(db, k, erin.id);
  row(k, 0.4);
  charge(k, true);
  assert.equal(spent(erin.id).toFixed(4), '0.4000', 'what the session cost is charged');
  charge(k);
  charge(k, true);
  assert.equal(spent(erin.id).toFixed(4), '0.4000', 'again with nothing new: nothing charged twice');
  row(k, 0.1);
  charge(k, true);
  assert.equal(spent(erin.id).toFixed(4), '0.4000', 'a total that fell (a rewind) charges nothing, and is never negative');
  assert.equal(Number(kvGet(db, `user-charged:${k}`)), 0.4, 'the highest total charged is kept');
  row(k, 0.7);
  charge(k, true);
  assert.equal(spent(erin.id).toFixed(4), '0.7000', 'only what passes the mark is charged');
  // Another process lifetime (a restart): the mark is in the database, so the same total charges nothing.
  charge(k, true);
  assert.equal(spent(erin.id).toFixed(4), '0.7000');
  // The budget between queued messages: each message is held up at its turn, the spend first brought up to date.
  const guard = (key: string) => me.guardBudget.call(fake, key);
  assert.doesNotThrow(() => guard(k), 'under the limit ($0.70 of $1.00)');
  row(k, 1.2);
  assert.throws(() => guard(k), (e: unknown) => e instanceof HttpError && e.status === 402 && /Monthly AI budget limit reached/.test(e.message), 'the next queued message is refused once the budget is spent');
  assert.equal(spent(erin.id).toFixed(4), '1.2000', 'and the spend of the turn that used it up was charged first');
  assert.doesNotThrow(() => guard(key('adm')), 'admins have no budget');
  assert.doesNotThrow(() => guard('acp:nobody-0001'));
  // The registry runs the guard before every message, queued ones too (the queue then waits on hold).
  setSessionGuards({ isolated: (kk) => isIsolatedKey(db, kk), beforeSend: (kk) => guard(kk) });
  await assert.rejects(beforeSend(k), /Monthly AI budget limit reached/);
  await beforeSend(key('adm'));
}

db.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log('agent isolation tests passed');