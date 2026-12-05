// Persistent store for multi-user accounts, per-resource grants, monthly AI usage, and session ownership.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CAPABILITIES,
  normalizeCapabilities,
  PERMISSION_LEVELS,
  RESOURCE_KINDS,
  USER_ROLES,
  type AuthStateUser,
  type PermissionLevel,
  type ResourceGrant,
  type ResourceKind,
  type UserCapabilities,
  type UserRole,
  type UserView,
} from '../../shared/users.ts';
import { HttpError, validatePassword } from '../auth.ts';
import { config } from '../config.ts';
import type { DB } from '../db.ts';

const SCRYPT = { N: 1 << 15, r: 8, p: 1, keylen: 64 };
const UNKNOWN_SALT = crypto.randomBytes(16);
const RESERVED_USERNAMES = new Set(['system', 'anonymous', 'public', 'guest', 'owner', 'admin']);
const USERNAME_RE = /^[a-z0-9._-]{2,32}$/;
const SAFE_ID_RE = /^[a-z0-9_-]+$/i;

const initialized = new WeakSet<DB>();

export function initUsers(db: DB): void {
  if (initialized.has(db)) return;
  db.exec(`
    create table if not exists users (
      id text primary key,
      username text not null unique,
      display_name text not null,
      salt text not null,
      hash text not null,
      scrypt_n integer not null,
      scrypt_r integer not null,
      scrypt_p integer not null,
      keylen integer not null,
      role text not null,
      capabilities text not null,
      disabled integer not null default 0,
      created_at integer not null,
      last_seen integer
    );

    create table if not exists user_grants (
      id text primary key,
      user_id text not null,
      resource_kind text not null,
      resource_id text not null,
      level text not null,
      granted_by text not null,
      created_at integer not null,
      unique(user_id, resource_kind, resource_id)
    );
    create index if not exists user_grants_user on user_grants(user_id);
    create index if not exists user_grants_resource on user_grants(resource_kind, resource_id);

    create table if not exists user_usage (
      id text primary key,
      user_id text not null,
      month text not null,
      usd real not null default 0,
      turns integer not null default 0,
      updated_at integer not null,
      unique(user_id, month)
    );

    create table if not exists session_owners (
      session_key text primary key,
      user_id text not null,
      created_at integer not null
    );
    create index if not exists session_owners_user on session_owners(user_id);
  `);
  initialized.add(db);
}

function scryptAsync(password: string, salt: Buffer, p: { N: number; r: number; p: number; keylen: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, p.keylen, { N: p.N, r: p.r, p: p.p, maxmem: 256 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

function validateUsername(raw: unknown): string {
  const username = String(raw ?? '').trim().toLowerCase();
  if (!USERNAME_RE.test(username)) {
    throw new HttpError(400, 'Username must be 2–32 characters using lowercase letters, numbers, ".", "_", or "-"');
  }
  if (RESERVED_USERNAMES.has(username)) {
    throw new HttpError(400, `Username "${username}" is reserved`);
  }
  return username;
}

function validateDisplayName(raw: unknown): string {
  const name = String(raw ?? '').trim().slice(0, 100);
  if (!name) throw new HttpError(400, 'Display name is required');
  return name;
}

function validateRole(raw: unknown): UserRole {
  if (typeof raw !== 'string' || !USER_ROLES.includes(raw as UserRole)) {
    throw new HttpError(400, 'Invalid role');
  }
  return raw as UserRole;
}

function validateCapabilities(role: UserRole, raw: unknown, base?: UserCapabilities): UserCapabilities {
  if (raw === undefined || raw === null) {
    return base ? { ...base } : { ...DEFAULT_CAPABILITIES[role] };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new HttpError(400, 'Invalid capabilities');
  }
  const obj = raw as Record<string, unknown>;
  const out: UserCapabilities = base ? { ...base } : { ...DEFAULT_CAPABILITIES[role] };
  for (const key of ['canCreateProjects', 'canRunApps', 'canUseAgents', 'canRunCommands'] as const) {
    if (obj[key] !== undefined) {
      if (typeof obj[key] !== 'boolean') throw new HttpError(400, `Invalid capability "${key}"`);
      out[key] = obj[key] as boolean;
    }
  }
  if (obj.monthlyBudgetUsd !== undefined) {
    if (obj.monthlyBudgetUsd === null) {
      out.monthlyBudgetUsd = null;
    } else {
      const n = Number(obj.monthlyBudgetUsd);
      if (!Number.isFinite(n) || n < 0) {
        throw new HttpError(400, 'Monthly budget must be null or a non-negative number');
      }
      out.monthlyBudgetUsd = n;
    }
  }
  return out;
}

function validateResourceKind(raw: unknown): ResourceKind {
  if (typeof raw !== 'string' || !RESOURCE_KINDS.includes(raw as ResourceKind)) {
    throw new HttpError(400, 'Invalid resource kind');
  }
  return raw as ResourceKind;
}

function validatePermissionLevel(raw: unknown): PermissionLevel {
  if (typeof raw !== 'string' || !PERMISSION_LEVELS.includes(raw as PermissionLevel)) {
    throw new HttpError(400, 'Invalid permission level');
  }
  return raw as PermissionLevel;
}

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  salt: string;
  hash: string;
  scrypt_n: number;
  scrypt_r: number;
  scrypt_p: number;
  keylen: number;
  role: string;
  capabilities: string;
  disabled: number;
  created_at: number;
  last_seen: number | null;
}

function parseCapabilities(raw: string, role: UserRole): UserCapabilities {
  try {
    return normalizeCapabilities(role, JSON.parse(raw) as UserCapabilities);
  } catch {
    return { ...DEFAULT_CAPABILITIES[role] };
  }
}

function rowToView(row: UserRow, monthSpendUsd?: number, grantCount?: number): UserView {
  const role = USER_ROLES.includes(row.role as UserRole) ? (row.role as UserRole) : 'viewer';
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role,
    capabilities: parseCapabilities(row.capabilities, role),
    disabled: row.disabled !== 0,
    createdAt: row.created_at,
    ...(row.last_seen != null ? { lastSeen: row.last_seen } : {}),
    ...(monthSpendUsd !== undefined ? { monthSpendUsd } : {}),
    ...(grantCount !== undefined ? { grantCount } : {}),
  };
}

export function currentMonth(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 7);
}

export function hasUsers(db: DB): boolean {
  initUsers(db);
  const row = db.prepare('select 1 as ok from users limit 1').get() as { ok: number } | undefined;
  return !!row;
}

export function listUsers(db: DB): UserView[] {
  initUsers(db);
  const month = currentMonth();
  const rows = db.prepare('select * from users order by created_at asc, username asc').all() as UserRow[];
  const spendRows = db.prepare('select user_id, usd from user_usage where month = ?').all(month) as { user_id: string; usd: number }[];
  const grantRows = db.prepare('select user_id, count(*) as n from user_grants group by user_id').all() as { user_id: string; n: number }[];
  const spendMap = new Map(spendRows.map((r) => [r.user_id, r.usd]));
  const grantMap = new Map(grantRows.map((r) => [r.user_id, r.n]));
  return rows.map((r) => rowToView(r, spendMap.get(r.id) ?? 0, grantMap.get(r.id) ?? 0));
}

export function getUser(db: DB, id: string): UserView | null {
  initUsers(db);
  const row = db.prepare('select * from users where id = ?').get(id) as UserRow | undefined;
  if (!row) return null;
  const month = currentMonth();
  const spend = getUserMonthSpend(db, row.id, month);
  const g = db.prepare('select count(*) as n from user_grants where user_id = ?').get(row.id) as { n: number };
  return rowToView(row, spend, g.n);
}

export function getUserByUsername(db: DB, username: string): UserView | null {
  initUsers(db);
  const norm = String(username ?? '').trim().toLowerCase();
  if (!norm) return null;
  const row = db.prepare('select * from users where username = ?').get(norm) as UserRow | undefined;
  if (!row) return null;
  const spend = getUserMonthSpend(db, row.id);
  const g = db.prepare('select count(*) as n from user_grants where user_id = ?').get(row.id) as { n: number };
  return rowToView(row, spend, g.n);
}

export interface CreateUserInput {
  username: string;
  displayName: string;
  password: string;
  role?: UserRole;
  capabilities?: UserCapabilities;
  disabled?: boolean;
}

export async function createUser(db: DB, input: CreateUserInput): Promise<UserView> {
  initUsers(db);
  const username = validateUsername(input.username);
  const displayName = validateDisplayName(input.displayName);
  validatePassword(input.password);
  const role = input.role === undefined ? 'member' : validateRole(input.role);
  const capabilities = validateCapabilities(role, input.capabilities);
  const existing = db.prepare('select id from users where username = ?').get(username) as { id: string } | undefined;
  if (existing) throw new HttpError(409, 'Username already exists');

  const id = `u_${crypto.randomBytes(8).toString('hex')}`;
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(input.password, salt, SCRYPT);
  const now = Date.now();
  const disabled = input.disabled ? 1 : 0;

  try {
    db.prepare(
      `insert into users (id, username, display_name, salt, hash, scrypt_n, scrypt_r, scrypt_p, keylen, role, capabilities, disabled, created_at, last_seen)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, null)`,
    ).run(
      id,
      username,
      displayName,
      salt.toString('base64'),
      hash.toString('base64'),
      SCRYPT.N,
      SCRYPT.r,
      SCRYPT.p,
      SCRYPT.keylen,
      role,
      JSON.stringify(capabilities),
      disabled,
      now,
    );
  } catch (err: unknown) {
    if (err instanceof Error && /unique/i.test(err.message)) {
      throw new HttpError(409, 'Username already exists');
    }
    throw err;
  }

  return {
    id,
    username,
    displayName,
    role,
    capabilities,
    disabled: disabled !== 0,
    createdAt: now,
    monthSpendUsd: 0,
    grantCount: 0,
  };
}

export interface UpdateUserPatch {
  displayName?: string;
  role?: UserRole;
  capabilities?: UserCapabilities;
  disabled?: boolean;
}

export function updateUser(db: DB, id: string, patch: UpdateUserPatch): UserView {
  initUsers(db);
  const row = db.prepare('select * from users where id = ?').get(id) as UserRow | undefined;
  if (!row) throw new HttpError(404, 'User not found');

  const curRole = USER_ROLES.includes(row.role as UserRole) ? (row.role as UserRole) : 'viewer';
  const nextRole = patch.role !== undefined ? validateRole(patch.role) : curRole;
  const displayName = patch.displayName !== undefined ? validateDisplayName(patch.displayName) : row.display_name;
  const curCaps = parseCapabilities(row.capabilities, curRole);
  const nextCaps =
    patch.capabilities !== undefined
      ? validateCapabilities(nextRole, patch.capabilities, nextRole !== curRole ? DEFAULT_CAPABILITIES[nextRole] : curCaps)
      : nextRole !== curRole
        ? { ...DEFAULT_CAPABILITIES[nextRole] }
        : curCaps;
  const disabled = patch.disabled !== undefined ? (patch.disabled ? 1 : 0) : row.disabled;

  db.prepare('update users set display_name = ?, role = ?, capabilities = ?, disabled = ? where id = ?').run(
    displayName,
    nextRole,
    JSON.stringify(nextCaps),
    disabled,
    id,
  );

  return getUser(db, id)!;
}

export async function setUserPassword(db: DB, id: string, password: string): Promise<void> {
  initUsers(db);
  const row = db.prepare('select id from users where id = ?').get(id) as { id: string } | undefined;
  if (!row) throw new HttpError(404, 'User not found');
  validatePassword(password);
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(password, salt, SCRYPT);
  db.prepare('update users set salt = ?, hash = ?, scrypt_n = ?, scrypt_r = ?, scrypt_p = ?, keylen = ? where id = ?').run(
    salt.toString('base64'),
    hash.toString('base64'),
    SCRYPT.N,
    SCRYPT.r,
    SCRYPT.p,
    SCRYPT.keylen,
    id,
  );
}

async function checkRowPassword(row: UserRow, password: string): Promise<boolean> {
  const key = await scryptAsync(String(password ?? ''), Buffer.from(row.salt, 'base64'), {
    N: row.scrypt_n,
    r: row.scrypt_r,
    p: row.scrypt_p,
    keylen: row.keylen,
  });
  const want = Buffer.from(row.hash, 'base64');
  return key.length === want.length && crypto.timingSafeEqual(key, want);
}

export async function changeOwnPassword(db: DB, id: string, current: string, next: string): Promise<void> {
  initUsers(db);
  const row = db.prepare('select * from users where id = ?').get(id) as UserRow | undefined;
  if (!row) throw new HttpError(404, 'User not found');
  if (!(await checkRowPassword(row, current))) {
    throw new HttpError(403, 'Current password is wrong');
  }
  await setUserPassword(db, id, next);
}

export async function verifyUserPassword(db: DB, username: string, password: string): Promise<UserView | null> {
  initUsers(db);
  const norm = String(username ?? '').trim().toLowerCase();
  if (!norm || typeof password !== 'string' || !password) return null;
  const row = db.prepare('select * from users where username = ?').get(norm) as UserRow | undefined;
  // An unknown name takes as long as a known one, so the time a sign-in takes does not tell which names exist.
  if (!row) {
    await scryptAsync(password, UNKNOWN_SALT, SCRYPT);
    return null;
  }
  const ok = await checkRowPassword(row, password);
  if (!ok || row.disabled !== 0) return null;
  const spend = getUserMonthSpend(db, row.id);
  const g = db.prepare('select count(*) as n from user_grants where user_id = ?').get(row.id) as { n: number };
  return rowToView(row, spend, g.n);
}

export function deleteUser(db: DB, id: string): void {
  initUsers(db);
  const tx = db.transaction(() => {
    const info = db.prepare('delete from users where id = ?').run(id);
    if (info.changes === 0) throw new HttpError(404, 'User not found');
    db.prepare('delete from user_grants where user_id = ?').run(id);
    db.prepare('delete from user_usage where user_id = ?').run(id);
    db.prepare('delete from session_owners where user_id = ?').run(id);
  });
  tx();
}

export function touchUser(db: DB, id: string): void {
  initUsers(db);
  db.prepare('update users set last_seen = ? where id = ?').run(Date.now(), id);
}

// ---- resource grants ------------------------------------------------------------------------------------------------

interface GrantRow {
  id: string;
  user_id: string;
  username?: string | null;
  display_name?: string | null;
  resource_kind: string;
  resource_id: string;
  level: string;
  granted_by: string;
  created_at: number;
}

function rowToGrant(r: GrantRow): ResourceGrant {
  return {
    id: r.id,
    userId: r.user_id,
    ...(r.username ? { username: r.username } : {}),
    ...(r.display_name ? { displayName: r.display_name } : {}),
    resourceKind: r.resource_kind as ResourceKind,
    resourceId: r.resource_id,
    level: r.level as PermissionLevel,
    grantedBy: r.granted_by,
    createdAt: r.created_at,
  };
}

export function listGrantsForUser(db: DB, userId: string): ResourceGrant[] {
  initUsers(db);
  const rows = db
    .prepare(
      `select g.*, u.username, u.display_name
       from user_grants g
       left join users u on u.id = g.user_id
       where g.user_id = ?
       order by g.created_at desc`,
    )
    .all(userId) as GrantRow[];
  return rows.map(rowToGrant);
}

export function listGrantsForResource(db: DB, kind: ResourceKind, resourceId: string): ResourceGrant[] {
  initUsers(db);
  const k = validateResourceKind(kind);
  const rid = String(resourceId ?? '').trim();
  if (!rid) return [];
  const rows = db
    .prepare(
      `select g.*, u.username, u.display_name
       from user_grants g
       left join users u on u.id = g.user_id
       where g.resource_kind = ? and g.resource_id = ?
       order by g.created_at desc`,
    )
    .all(k, rid) as GrantRow[];
  return rows.map(rowToGrant);
}

export interface SetGrantInput {
  userId: string;
  resourceKind: ResourceKind;
  resourceId: string;
  level: PermissionLevel;
  grantedBy: string;
}

export function setGrant(db: DB, input: SetGrantInput): ResourceGrant {
  initUsers(db);
  const user = db.prepare('select id, username, display_name from users where id = ?').get(input.userId) as
    | { id: string; username: string; display_name: string }
    | undefined;
  if (!user) throw new HttpError(404, 'User not found');

  const kind = validateResourceKind(input.resourceKind);
  const level = validatePermissionLevel(input.level);
  const resourceId = String(input.resourceId ?? '').trim();
  if (!resourceId) throw new HttpError(400, 'Resource ID is required');
  const grantedBy = String(input.grantedBy ?? '').trim() || 'owner';
  const now = Date.now();
  const id = `g_${crypto.randomBytes(8).toString('hex')}`;

  db.prepare(
    `insert into user_grants (id, user_id, resource_kind, resource_id, level, granted_by, created_at)
     values (?, ?, ?, ?, ?, ?, ?)
     on conflict(user_id, resource_kind, resource_id) do update set
       level = excluded.level,
       granted_by = excluded.granted_by,
       created_at = excluded.created_at`,
  ).run(id, input.userId, kind, resourceId, level, grantedBy, now);

  const row = db
    .prepare(
      `select g.*, u.username, u.display_name
       from user_grants g
       left join users u on u.id = g.user_id
       where g.user_id = ? and g.resource_kind = ? and g.resource_id = ?`,
    )
    .get(input.userId, kind, resourceId) as GrantRow;

  return rowToGrant(row);
}

export function removeGrant(db: DB, grantId: string): boolean {
  initUsers(db);
  const info = db.prepare('delete from user_grants where id = ?').run(grantId);
  return info.changes > 0;
}

export function removeGrantByTarget(db: DB, userId: string, kind: ResourceKind, resourceId: string): boolean {
  initUsers(db);
  const k = validateResourceKind(kind);
  const info = db.prepare('delete from user_grants where user_id = ? and resource_kind = ? and resource_id = ?').run(userId, k, resourceId);
  return info.changes > 0;
}

// ---- usage & budget -------------------------------------------------------------------------------------------------

export function getUserMonthSpend(db: DB, userId: string, month = currentMonth()): number {
  initUsers(db);
  const row = db.prepare('select usd from user_usage where user_id = ? and month = ?').get(userId, month) as { usd: number } | undefined;
  return row?.usd ?? 0;
}

export function recordUserSpend(db: DB, userId: string, usd: number, turns = 1, month = currentMonth()): void {
  initUsers(db);
  const deltaUsd = Number.isFinite(usd) && usd > 0 ? usd : 0;
  const deltaTurns = Number.isFinite(turns) && turns > 0 ? Math.floor(turns) : 0;
  const now = Date.now();
  const id = `uu_${crypto.randomBytes(8).toString('hex')}`;
  db.prepare(
    `insert into user_usage (id, user_id, month, usd, turns, updated_at)
     values (?, ?, ?, ?, ?, ?)
     on conflict(user_id, month) do update set
       usd = user_usage.usd + excluded.usd,
       turns = user_usage.turns + excluded.turns,
       updated_at = excluded.updated_at`,
  ).run(id, userId, month, deltaUsd, deltaTurns, now);
}

export function checkUserBudget(db: DB, user: Pick<AuthStateUser | UserView, 'id' | 'capabilities'>): { ok: boolean; spent: number; limit: number | null } {
  initUsers(db);
  const spent = getUserMonthSpend(db, user.id);
  const rawLimit = user.capabilities?.monthlyBudgetUsd;
  const limit = rawLimit === undefined ? null : rawLimit;
  if (limit === null) return { ok: true, spent, limit: null };
  return { ok: spent < limit, spent, limit };
}

// ---- session ownership ----------------------------------------------------------------------------------------------

export function setSessionOwner(db: DB, sessionKey: string, userId: string): void {
  initUsers(db);
  db.prepare(
    `insert into session_owners (session_key, user_id, created_at)
     values (?, ?, ?)
     on conflict(session_key) do update set user_id = excluded.user_id`,
  ).run(sessionKey, userId, Date.now());
}

export function getSessionOwner(db: DB, sessionKey: string): string | null {
  initUsers(db);
  const row = db.prepare('select user_id from session_owners where session_key = ?').get(sessionKey) as { user_id: string } | undefined;
  return row?.user_id ?? null;
}

export function listUserOwnedSessions(db: DB, userId: string): string[] {
  initUsers(db);
  const rows = db.prepare('select session_key from session_owners where user_id = ? order by created_at desc').all(userId) as { session_key: string }[];
  return rows.map((r) => r.session_key);
}

// ---- isolated per-user workspace ------------------------------------------------------------------------------------

export function userWorkspaceDir(userId: string): string {
  if (!SAFE_ID_RE.test(userId)) {
    throw new HttpError(400, 'Invalid user id');
  }
  const dir = path.join(config.dataDir, 'users', userId, 'workspace');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}
