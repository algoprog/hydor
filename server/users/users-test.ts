// Tests for multi-user accounts, RBAC permissions, budget tracking, and Fastify user routes.
// Build and run with a scratch data folder:
//   CUDA_VISIBLE_DEVICES="" OUTDIR=dist/dev node scripts/build-server.mjs server/users/users-test.ts
//   DATA_DIR=/tmp/ht-p3 HOME=/tmp/ht-p3-home TMPDIR=/tmp/ht-p3-tmp node dist/dev/users-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { AuthStateUser } from '../../shared/users.ts';
import { hasLevel } from '../../shared/users.ts';
import { HttpError } from '../auth.ts';
import { config, ensureDirs } from '../config.ts';
import { openDb } from '../db.ts';
import { initPages } from '../pages/store.ts';
import { setSessionExtra } from '../sessionExtra.ts';
import { registerUserRoutes } from './index.ts';
import {
  appPermission,
  isAdmin,
  OWNER_USER,
  pagePermission,
  pathPermission,
  projectPermission,
  sessionPermission,
} from './rbac.ts';
import { evaluateRoutePolicy } from './route-policy.ts';
import {
  changeOwnPassword,
  checkUserBudget,
  createUser,
  currentMonth,
  deleteUser,
  getSessionOwner,
  getUser,
  getUserByUsername,
  getUserMonthSpend,
  hasUsers,
  initUsers,
  listGrantsForResource,
  listGrantsForUser,
  listUserOwnedSessions,
  listUsers,
  recordUserSpend,
  removeGrant,
  removeGrantByTarget,
  setGrant,
  setSessionOwner,
  setUserPassword,
  touchUser,
  updateUser,
  userWorkspaceDir,
  verifyUserPassword,
} from './store.ts';

if (!config.dataDir.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

ensureDirs();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-users-test-'));
const db = openDb(path.join(tmp, 'test.db'));
initUsers(db);
initPages(db);
db.exec('create table if not exists spaces (id text primary key, data text not null, created_at integer not null)');

const toAuthUser = (u: Awaited<ReturnType<typeof createUser>>): AuthStateUser => ({
  id: u.id,
  username: u.username,
  displayName: u.displayName,
  role: u.role,
  capabilities: u.capabilities,
  isOwner: false,
});

// ---- 1. User creation & validation ----------------------------------------------------------------------------------
assert.equal(hasUsers(db), false);
assert.equal(hasLevel('edit', 'view'), true);
assert.equal(hasLevel('view', 'edit'), false);
assert.equal(hasLevel(null, 'view'), false);

for (const badName of ['a', 'x'.repeat(33), 'bad user!', 'bad/name', 'system', 'anonymous', 'public', 'guest', 'owner']) {
  await assert.rejects(
    createUser(db, { username: badName, displayName: 'Bad', password: 'valid-password-123' }),
    (e: unknown) => e instanceof HttpError && e.status === 400,
    `reject username "${badName}"`,
  );
}

await assert.rejects(
  createUser(db, { username: 'shortpw', displayName: 'Short', password: 'short' }),
  (e: unknown) => e instanceof HttpError && e.status === 400,
  'reject short password',
);

const alice = await createUser(db, {
  username: 'Alice',
  displayName: 'Alice Researcher',
  password: 'alice-secret-password',
  role: 'member',
});
assert.equal(alice.username, 'alice');
assert.equal(alice.role, 'member');
assert.equal(alice.disabled, false);
assert.equal(alice.capabilities.monthlyBudgetUsd, 10);
assert.equal(hasUsers(db), true);

const bob = await createUser(db, {
  username: 'bob',
  displayName: 'Bob Viewer',
  password: 'bob-secret-password',
  role: 'viewer',
});
assert.equal(bob.role, 'viewer');
assert.equal(bob.capabilities.canRunApps, false);
assert.equal(bob.capabilities.monthlyBudgetUsd, 0);

const carol = await createUser(db, {
  username: 'carol.admin',
  displayName: 'Carol Admin',
  password: 'carol-secret-password',
  role: 'admin',
});
assert.equal(carol.role, 'admin');
assert.equal(carol.capabilities.monthlyBudgetUsd, null);

await assert.rejects(
  createUser(db, { username: 'alice', displayName: 'Duplicate', password: 'another-password-123' }),
  (e: unknown) => e instanceof HttpError && e.status === 409,
  'reject duplicate username',
);

assert.equal(listUsers(db).length, 3);
assert.equal(getUserByUsername(db, 'ALICE')?.id, alice.id);

// ---- 2. Password verification, change, reset, disabled --------------------------------------------------------------
const verified = await verifyUserPassword(db, 'alice', 'alice-secret-password');
assert.equal(verified?.id, alice.id);
assert.equal(await verifyUserPassword(db, 'alice', 'wrong-password'), null);
assert.equal(await verifyUserPassword(db, 'nobody', 'alice-secret-password'), null);

assert.equal(getUser(db, alice.id)?.lastSeen, undefined);
touchUser(db, alice.id);
assert.ok((getUser(db, alice.id)?.lastSeen ?? 0) > 0);

await assert.rejects(
  changeOwnPassword(db, alice.id, 'wrong-current', 'alice-new-password-1'),
  (e: unknown) => e instanceof HttpError && e.status === 403,
);
await changeOwnPassword(db, alice.id, 'alice-secret-password', 'alice-new-password-1');
assert.equal(await verifyUserPassword(db, 'alice', 'alice-secret-password'), null);
assert.equal((await verifyUserPassword(db, 'alice', 'alice-new-password-1'))?.id, alice.id);

await setUserPassword(db, bob.id, 'bob-reset-password-2');
assert.equal(await verifyUserPassword(db, 'bob', 'bob-secret-password'), null);
assert.equal((await verifyUserPassword(db, 'bob', 'bob-reset-password-2'))?.id, bob.id);

updateUser(db, bob.id, { disabled: true });
assert.equal(await verifyUserPassword(db, 'bob', 'bob-reset-password-2'), null, 'disabled user cannot sign in');
updateUser(db, bob.id, { disabled: false });
assert.equal((await verifyUserPassword(db, 'bob', 'bob-reset-password-2'))?.id, bob.id);

// ---- 3. Grants CRUD & RBAC permissions ------------------------------------------------------------------------------
const aliceAuth = toAuthUser(getUser(db, alice.id)!);
const bobAuth = toAuthUser(getUser(db, bob.id)!);
const carolAuth = toAuthUser(getUser(db, carol.id)!);

assert.equal(isAdmin(OWNER_USER), true);
assert.equal(isAdmin(carolAuth), true);
assert.equal(isAdmin(aliceAuth), false);

// Project permission
assert.equal(projectPermission(db, OWNER_USER, 'sp_1'), 'manage');
assert.equal(projectPermission(db, aliceAuth, 'sp_1'), null);
const gProj = setGrant(db, {
  userId: alice.id,
  resourceKind: 'project',
  resourceId: 'sp_1',
  level: 'edit',
  grantedBy: 'owner',
});
assert.equal(gProj.level, 'edit');
assert.equal(gProj.username, 'alice');
assert.equal(projectPermission(db, aliceAuth, 'sp_1'), 'edit');

// Upsert updates existing grant level
setGrant(db, {
  userId: alice.id,
  resourceKind: 'project',
  resourceId: 'sp_1',
  level: 'comment',
  grantedBy: 'owner',
});
assert.equal(projectPermission(db, aliceAuth, 'sp_1'), 'comment');
assert.equal(listGrantsForUser(db, alice.id).length, 1);
assert.equal(listGrantsForResource(db, 'project', 'sp_1').length, 1);

// Page permission: direct + inherited from project
const now = Date.now();
db.prepare('insert into pages (id, title, version, created_at, updated_at, link_nonce, space) values (?, ?, 1, ?, ?, ?, ?)').run(
  'pg_in_sp1',
  'Project Page',
  now,
  now,
  'nonce1',
  'sp_1',
);
db.prepare('insert into pages (id, title, version, created_at, updated_at, link_nonce, space) values (?, ?, 1, ?, ?, ?, null)').run(
  'pg_standalone',
  'Standalone Page',
  now,
  now,
  'nonce2',
);

assert.equal(pagePermission(db, aliceAuth, 'pg_in_sp1'), 'comment', 'inherits project grant');
assert.equal(pagePermission(db, aliceAuth, 'pg_standalone'), null);
setGrant(db, { userId: alice.id, resourceKind: 'page', resourceId: 'pg_in_sp1', level: 'manage', grantedBy: 'owner' });
assert.equal(pagePermission(db, aliceAuth, 'pg_in_sp1'), 'manage', 'max of direct and project grant');
setGrant(db, { userId: alice.id, resourceKind: 'page', resourceId: 'pg_in_sp1', level: 'view', grantedBy: 'owner' });
assert.equal(pagePermission(db, aliceAuth, 'pg_in_sp1'), 'comment', 'project grant beats lower direct grant');

// Path permission: workspace, direct file, folder containment, symlink escape, project folder
const aliceWs = userWorkspaceDir(alice.id);
assert.ok(fs.existsSync(aliceWs));
assert.equal(pathPermission(db, aliceAuth, path.join(aliceWs, 'notes.md')), 'edit');
assert.equal(pathPermission(db, bobAuth, path.join(userWorkspaceDir(bob.id), 'notes.md')), null, 'viewer without canUseAgents cannot edit workspace');

const sharedRoot = path.join(tmp, 'fs-test');
const grantedDir = path.join(sharedRoot, 'granted');
const outsideDir = path.join(sharedRoot, 'outside');
const projDir = path.join(sharedRoot, 'project-dir');
fs.mkdirSync(path.join(grantedDir, 'sub'), { recursive: true });
fs.mkdirSync(outsideDir, { recursive: true });
fs.mkdirSync(projDir, { recursive: true });

const insideFile = path.join(grantedDir, 'sub', 'ok.txt');
const outsideSecret = path.join(outsideDir, 'secret.txt');
const directFile = path.join(outsideDir, 'single.txt');
const siblingFile = path.join(outsideDir, 'other.txt');
fs.writeFileSync(insideFile, 'ok');
fs.writeFileSync(outsideSecret, 'secret');
fs.writeFileSync(directFile, 'single');
fs.writeFileSync(siblingFile, 'other');

// Symlink inside granted folder pointing outside
const symlinkEscape = path.join(grantedDir, 'escape.txt');
fs.symlinkSync(outsideSecret, symlinkEscape);
// Dangling symlink inside granted folder pointing outside
const danglingEscape = path.join(grantedDir, 'dangling-escape.txt');
fs.symlinkSync(path.join(outsideDir, 'future-secret.txt'), danglingEscape);

setGrant(db, { userId: alice.id, resourceKind: 'folder', resourceId: grantedDir, level: 'edit', grantedBy: 'owner' });
setGrant(db, { userId: alice.id, resourceKind: 'file', resourceId: directFile, level: 'view', grantedBy: 'owner' });

assert.equal(pathPermission(db, aliceAuth, insideFile), 'edit');
assert.equal(pathPermission(db, aliceAuth, path.join(grantedDir, 'sub', 'new-file.txt')), 'edit');
assert.equal(pathPermission(db, aliceAuth, directFile), 'view');
assert.equal(pathPermission(db, aliceAuth, siblingFile), null);
assert.equal(pathPermission(db, aliceAuth, outsideSecret), null);
assert.equal(pathPermission(db, aliceAuth, symlinkEscape), null, 'symlink escape must be rejected');
assert.equal(pathPermission(db, aliceAuth, danglingEscape), null, 'dangling symlink escape must be rejected');

// Project folder inheritance
db.prepare('insert into spaces (id, data, created_at) values (?, ?, ?)').run(
  'sp_1',
  JSON.stringify({ id: 'sp_1', name: 'Proj 1', color: 'blue', folder: projDir, createdAt: now }),
  now,
);
assert.equal(pathPermission(db, aliceAuth, path.join(projDir, 'src', 'app.ts')), 'comment');

// App permission
assert.equal(appPermission(db, aliceAuth, 'app_1'), null, 'a member never reaches apps (they start agents with the owner\'s keys), whatever canRunApps says');
assert.equal(appPermission(db, bobAuth, 'app_1'), null);
setGrant(db, { userId: bob.id, resourceKind: 'app', resourceId: 'app_1', level: 'edit', grantedBy: 'owner' });
assert.equal(appPermission(db, bobAuth, 'app_1'), null, 'an app grant is kept but unused');
assert.equal(appPermission(db, carolAuth, 'app_1'), 'manage');

// Session permission: owned, granted, project-inherited, confidential blocked
setSessionExtra(db, 'claude:owned', {});
setSessionOwner(db, 'claude:owned', alice.id);
assert.equal(getSessionOwner(db, 'claude:owned'), alice.id);
assert.deepEqual(listUserOwnedSessions(db, alice.id), ['claude:owned']);
assert.equal(sessionPermission(db, aliceAuth, 'claude:owned'), 'manage');
assert.equal(sessionPermission(db, bobAuth, 'claude:owned'), null);

setGrant(db, { userId: bob.id, resourceKind: 'session', resourceId: 'claude:owned', level: 'comment', grantedBy: alice.id });
assert.equal(sessionPermission(db, bobAuth, 'claude:owned'), 'comment');

setSessionExtra(db, 'claude:inproj', { space: 'sp_1' });
assert.equal(sessionPermission(db, aliceAuth, 'claude:inproj'), 'view', 'a project grant on an owner\'s session is capped at view');

setSessionExtra(db, 'custom:secret', { confidential: true, space: 'sp_1' });
setSessionOwner(db, 'custom:secret', alice.id);
setGrant(db, { userId: alice.id, resourceKind: 'session', resourceId: 'custom:secret', level: 'manage', grantedBy: 'owner' });
assert.equal(sessionPermission(db, aliceAuth, 'custom:secret'), null, 'confidential session blocked for non-admin');
assert.equal(sessionPermission(db, carolAuth, 'custom:secret'), 'manage', 'admin still accesses confidential session');

// Remove grant
const pageGrant = listGrantsForUser(db, alice.id).find((g) => g.resourceKind === 'page' && g.resourceId === 'pg_in_sp1')!;
assert.equal(removeGrant(db, pageGrant.id), true);
assert.equal(removeGrant(db, 'missing-id'), false);
assert.equal(removeGrantByTarget(db, bob.id, 'app', 'app_1'), true);
assert.equal(appPermission(db, bobAuth, 'app_1'), null);

// ---- 4. Usage & budget ----------------------------------------------------------------------------------------------
assert.deepEqual(checkUserBudget(db, aliceAuth), { ok: true, spent: 0, limit: 10 });
assert.deepEqual(checkUserBudget(db, bobAuth), { ok: false, spent: 0, limit: 0 });
assert.deepEqual(checkUserBudget(db, carolAuth), { ok: true, spent: 0, limit: null });

recordUserSpend(db, alice.id, 4.25, 2);
assert.equal(getUserMonthSpend(db, alice.id, currentMonth()), 4.25);
assert.deepEqual(checkUserBudget(db, aliceAuth), { ok: true, spent: 4.25, limit: 10 });
recordUserSpend(db, alice.id, 5.75, 1);
assert.deepEqual(checkUserBudget(db, aliceAuth), { ok: false, spent: 10, limit: 10 });

// ---- 5. Default-deny API policy (the table's own tests: route-policy-test.ts) ---------------------------------------
const policy = (user: AuthStateUser, method: string, pattern: string, params: Record<string, string> = {}, query: Record<string, string> = {}) => evaluateRoutePolicy(db, user, method, pattern, params, query);
assert.equal(policy(OWNER_USER, 'GET', '/api/settings'), 'allow');
assert.equal(policy(carolAuth, 'POST', '/api/terminals'), 'allow', 'admin accounts keep everything');
for (const adminRoute of ['/api/settings', '/api/users', '/api/terminals', '/api/secrets', '/api/machines', '/api/memory']) {
  assert.equal(policy(aliceAuth, 'GET', adminRoute), 'deny', `member denied ${adminRoute}`);
  assert.equal(policy(bobAuth, 'POST', adminRoute), 'deny', `viewer denied ${adminRoute}`);
}
for (const [method, pattern] of [
  ['GET', '/api/health'],
  ['GET', '/api/bootstrap'],
  ['GET', '/api/users/me'],
  ['POST', '/api/users/me/password'],
  ['GET', '/api/projects'],
  ['GET', '/api/sessions'],
  ['GET', '/ws'],
  ['GET', '/ws/collab'],
  ['GET', '/api/guide'],
] as const) {
  assert.equal(policy(aliceAuth, method, pattern), 'allow', `member allowed ${method} ${pattern}`);
}
assert.equal(policy(aliceAuth, 'DELETE', '/api/projects/:id', { id: 'sp_1' }), 'deny', 'no manage on sp_1');
assert.equal(policy(aliceAuth, 'GET', undefined as unknown as string), 'deny', 'no matched route');
assert.equal(policy(aliceAuth, 'GET', '/api/unknown/route'), 'deny');
assert.equal(policy(aliceAuth, 'GET', '/ws/term/:id'), 'deny');

// ---- 6. Fastify routes integration ----------------------------------------------------------------------------------
const revokedUsers: string[] = [];
let activeActor: AuthStateUser | null = OWNER_USER;
const app = Fastify();
app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
  const status = err instanceof HttpError ? err.status : err.statusCode && err.statusCode < 600 ? err.statusCode : 500;
  reply.code(status).send({ error: err.message || 'Error' });
});
registerUserRoutes(app, db, {
  currentUser: () => activeActor,
  revokeUserSessions: (uid) => {
    revokedUsers.push(uid);
  },
});

// Unauthenticated -> 401
activeActor = null;
assert.equal((await app.inject({ method: 'GET', url: '/api/users/me' })).statusCode, 401);

// Member -> 403 on admin routes, 200 on /api/users/me
activeActor = aliceAuth;
assert.equal((await app.inject({ method: 'GET', url: '/api/users' })).statusCode, 403);
assert.equal((await app.inject({ method: 'POST', url: '/api/grants', payload: { userId: alice.id, resourceKind: 'project', resourceId: 'x', level: 'manage' } })).statusCode, 403);
const meRes = await app.inject({ method: 'GET', url: '/api/users/me' });
assert.equal(meRes.statusCode, 200);
assert.equal(meRes.json().user.username, 'alice');
assert.equal(meRes.json().monthSpendUsd, 10);

// Self-service password change
const pwRes = await app.inject({
  method: 'POST',
  url: '/api/users/me/password',
  payload: { current: 'alice-new-password-1', next: 'alice-newest-password-3' },
});
assert.equal(pwRes.statusCode, 200);
assert.equal((await verifyUserPassword(db, 'alice', 'alice-newest-password-3'))?.id, alice.id);

// Admin CRUD
activeActor = OWNER_USER;
const createRes = await app.inject({
  method: 'POST',
  url: '/api/users',
  payload: { username: 'dave', displayName: 'Dave Member', password: 'dave-password-123', role: 'member' },
});
assert.equal(createRes.statusCode, 200);
const daveId = createRes.json().user.id as string;

const listRes = await app.inject({ method: 'GET', url: '/api/users' });
assert.equal(listRes.statusCode, 200);
assert.equal(listRes.json().users.length, 4);

const patchRes = await app.inject({
  method: 'PATCH',
  url: `/api/users/${daveId}`,
  payload: { disabled: true, capabilities: { monthlyBudgetUsd: 25 } },
});
assert.equal(patchRes.statusCode, 200);
assert.equal(patchRes.json().user.disabled, true);
assert.equal(patchRes.json().user.capabilities.monthlyBudgetUsd, 25);
assert.ok(revokedUsers.includes(daveId), 'disabling revokes sessions');

const resetRes = await app.inject({
  method: 'POST',
  url: `/api/users/${daveId}/password`,
  payload: { password: 'dave-reset-password-9' },
});
assert.equal(resetRes.statusCode, 200);
assert.equal(revokedUsers.filter((id) => id === daveId).length, 2, 'password reset revokes sessions');

const grantRes = await app.inject({
  method: 'POST',
  url: '/api/grants',
  payload: { userId: daveId, resourceKind: 'project', resourceId: 'sp_1', level: 'edit' },
});
assert.equal(grantRes.statusCode, 200);
const daveGrantId = grantRes.json().grant.id as string;

const resGrants = await app.inject({ method: 'GET', url: '/api/grants?kind=project&id=sp_1' });
assert.equal(resGrants.statusCode, 200);
assert.ok(resGrants.json().grants.some((g: { userId: string }) => g.userId === daveId));

const delGrantRes = await app.inject({ method: 'DELETE', url: `/api/grants/${daveGrantId}` });
assert.equal(delGrantRes.statusCode, 200);

const delUserRes = await app.inject({ method: 'DELETE', url: `/api/users/${daveId}` });
assert.equal(delUserRes.statusCode, 200);
assert.equal(getUser(db, daveId), null);

await app.close();
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log('users tests passed');
