// Granular RBAC permission resolver and default-deny Fastify API policy.
import fs from 'node:fs';
import path from 'node:path';
import { isConfidential } from '../../shared/confidential.ts';
import type { Space } from '../../shared/spaces.ts';
import {
  DEFAULT_CAPABILITIES,
  maxLevel,
  PERM_RANK,
  PERMISSION_LEVELS,
  type AuthStateUser,
  type PermissionLevel,
  type ResourceKind,
} from '../../shared/users.ts';
import type { DB } from '../db.ts';
import { sessionExtra } from '../sessionExtra.ts';
import { getSessionOwner, initUsers, userWorkspaceDir } from './store.ts';

export const OWNER_USER: AuthStateUser = {
  id: 'owner',
  username: 'owner',
  displayName: 'Owner',
  role: 'admin',
  capabilities: DEFAULT_CAPABILITIES.admin,
  isOwner: true,
};

export function isAdmin(user: AuthStateUser | null | undefined): boolean {
  return user?.role === 'admin';
}

function asLevel(v: unknown): PermissionLevel | null {
  return typeof v === 'string' && PERMISSION_LEVELS.includes(v as PermissionLevel) ? (v as PermissionLevel) : null;
}

function directGrant(db: DB, userId: string, kind: ResourceKind, resourceId: string): PermissionLevel | null {
  initUsers(db);
  const row = db
    .prepare('select level from user_grants where user_id = ? and resource_kind = ? and resource_id = ?')
    .get(userId, kind, resourceId) as { level: string } | undefined;
  return asLevel(row?.level);
}

export function projectPermission(db: DB, user: AuthStateUser | null | undefined, spaceId: string): PermissionLevel | null {
  if (!user) return null;
  if (isAdmin(user)) return 'manage';
  if (!spaceId) return null;
  return directGrant(db, user.id, 'project', spaceId);
}

export function pagePermission(db: DB, user: AuthStateUser | null | undefined, pageId: string): PermissionLevel | null {
  if (!user) return null;
  if (isAdmin(user)) return 'manage';
  if (!pageId) return null;

  const direct = directGrant(db, user.id, 'page', pageId);
  let viaProject: PermissionLevel | null = null;
  try {
    const row = db.prepare('select space from pages where id = ?').get(pageId) as { space: string | null } | undefined;
    if (row?.space) {
      viaProject = projectPermission(db, user, row.space);
    }
  } catch {
    // `pages` table may not exist in isolated unit-test DBs.
  }
  return maxLevel(direct, viaProject);
}

export function sessionPermission(db: DB, user: AuthStateUser | null | undefined, sessionKey: string): PermissionLevel | null {
  if (!user) return null;
  if (isAdmin(user)) return 'manage';
  if (!sessionKey) return null;

  // Never grant non-admin access to confidential sessions.
  let extra: ReturnType<typeof sessionExtra> | null = null;
  try {
    extra = sessionExtra(db, sessionKey);
    if (isConfidential(extra)) return null;
  } catch {
    // `app_sessions` may not exist in isolated unit-test DBs.
  }

  const owner = getSessionOwner(db, sessionKey);
  if (owner === user.id) {
    return 'manage';
  }

  const direct = directGrant(db, user.id, 'session', sessionKey);
  // A session made by the owner (or an admin) is a full-access agent: others only read it. Only a session an account
  // made itself (a sandboxed Custom one) can be edited by the people it was shared with.
  const isolated = owner !== null && isAccountOwner(db, owner);
  let viaProject: PermissionLevel | null = null;
  if (extra && typeof extra.space === 'string' && extra.space) {
    // A project the account made for itself does not open the owner's sessions that happen to run in its folder.
    viaProject = isolated ? projectPermission(db, user, extra.space) : grantedProjectLevel(db, user, extra.space);
  }
  const level = maxLevel(direct, viaProject);
  return isolated || !level ? level : minLevel(level, 'view');
}

/** The level a project grant gives when an admin (not the account itself) made it. */
function grantedProjectLevel(db: DB, user: AuthStateUser, spaceId: string): PermissionLevel | null {
  initUsers(db);
  const row = db
    .prepare('select level from user_grants where user_id = ? and resource_kind = ? and resource_id = ? and granted_by != user_id')
    .get(user.id, 'project', spaceId) as { level: string } | undefined;
  return asLevel(row?.level);
}

/** Whether a user id is a non-admin account (not the owner, an admin or unknown). */
function isAccountOwner(db: DB, userId: string): boolean {
  if (userId === OWNER_USER.id) return false;
  const row = db.prepare('select role from users where id = ?').get(userId) as { role: string } | undefined;
  return !!row && row.role !== 'admin';
}

function minLevel(a: PermissionLevel, b: PermissionLevel): PermissionLevel {
  return PERM_RANK[a] <= PERM_RANK[b] ? a : b;
}

/**
 * Resolves `targetPath` to its canonical realpath, following symlinks (including dangling symlinks)
 * and resolving non-existent trailing path segments against the nearest real ancestor.
 */
function canonicalPath(targetPath: string, depth = 0): string | null {
  if (depth > 40 || !targetPath) return null;
  let cur = path.resolve(targetPath);
  const tail: string[] = [];

  while (true) {
    try {
      const st = fs.lstatSync(cur);
      if (st.isSymbolicLink()) {
        try {
          const real = fs.realpathSync(cur);
          return tail.length ? path.join(real, ...tail) : real;
        } catch {
          // Dangling symlink: resolve its link target recursively so escapes are still caught.
          const linkTarget = fs.readlinkSync(cur);
          const resolvedTarget = canonicalPath(path.resolve(path.dirname(cur), linkTarget), depth + 1);
          if (!resolvedTarget) return null;
          return tail.length ? path.join(resolvedTarget, ...tail) : resolvedTarget;
        }
      }
      const real = fs.realpathSync(cur);
      return tail.length ? path.join(real, ...tail) : real;
    } catch {
      const parent = path.dirname(cur);
      if (parent === cur) return null;
      tail.unshift(path.basename(cur));
      cur = parent;
    }
  }
}

function insideOrEqual(target: string, root: string): boolean {
  if (target === root) return true;
  const prefix = root === path.sep ? path.sep : root + path.sep;
  return target.startsWith(prefix);
}

export function pathPermission(db: DB, user: AuthStateUser | null | undefined, targetPath: string): PermissionLevel | null {
  if (!user) return null;
  if (isAdmin(user)) return 'manage';
  if (!targetPath) return null;

  initUsers(db);
  const real = canonicalPath(targetPath);
  if (!real) return null;

  let best: PermissionLevel | null = null;

  // (a) User's own isolated workspace.
  if (user.capabilities?.canUseAgents || user.role === 'member') {
    try {
      const wsReal = canonicalPath(userWorkspaceDir(user.id));
      if (wsReal && insideOrEqual(real, wsReal)) {
        best = maxLevel(best, 'edit');
      }
    } catch {
      // Ignore invalid user ids (e.g. non-standard test ids).
    }
  }

  // (b) Direct file or folder grants.
  const pathGrants = db
    .prepare("select resource_kind, resource_id, level from user_grants where user_id = ? and resource_kind in ('file', 'folder')")
    .all(user.id) as { resource_kind: string; resource_id: string; level: string }[];

  for (const g of pathGrants) {
    const lvl = asLevel(g.level);
    if (!lvl) continue;
    const grantReal = canonicalPath(g.resource_id);
    if (!grantReal) continue;
    if (g.resource_kind === 'file') {
      if (real === grantReal) best = maxLevel(best, lvl);
    } else if (g.resource_kind === 'folder') {
      if (insideOrEqual(real, grantReal)) best = maxLevel(best, lvl);
    }
  }

  // (c) Granted project folders (from `spaces` table).
  const projectGrants = db
    .prepare("select resource_id, level from user_grants where user_id = ? and resource_kind = 'project'")
    .all(user.id) as { resource_id: string; level: string }[];

  if (projectGrants.length > 0) {
    try {
      const readSpace = db.prepare('select data from spaces where id = ?');
      for (const g of projectGrants) {
        const lvl = asLevel(g.level);
        if (!lvl) continue;
        const row = readSpace.get(g.resource_id) as { data: string } | undefined;
        if (!row) continue;
        let space: Space | null = null;
        try {
          space = JSON.parse(row.data) as Space;
        } catch {
          continue;
        }
        const folders = [space.folder, ...(space.folders ?? [])].filter((f): f is string => typeof f === 'string' && f.length > 0);
        for (const folder of folders) {
          const folderReal = canonicalPath(folder);
          if (folderReal && insideOrEqual(real, folderReal)) {
            best = maxLevel(best, lvl);
          }
        }
      }
    } catch {
      // `spaces` table may not exist in isolated unit-test DBs.
    }
  }

  return best;
}

/** Apps start agents with the owner's tools and keys, so a non-admin never reaches one (grants of kind "app" are kept but unused). */
export function appPermission(_db: DB, user: AuthStateUser | null | undefined, _appId: string): PermissionLevel | null {
  return isAdmin(user) ? 'manage' : null;
}
