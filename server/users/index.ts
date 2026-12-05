// Fastify API routes for user management, self-service profile/password, and resource grants.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AuthStateUser, PermissionLevel, ResourceKind, UserCapabilities, UserRole } from '../../shared/users.ts';
import { HttpError } from '../auth.ts';
import type { DB } from '../db.ts';
import { isIsolatedKey } from './agent-isolation.ts';
import { isAdmin } from './rbac.ts';
import {
  changeOwnPassword,
  createUser,
  deleteUser,
  getUser,
  getUserMonthSpend,
  initUsers,
  listGrantsForResource,
  listGrantsForUser,
  listUsers,
  removeGrant,
  setGrant,
  setUserPassword,
  updateUser,
} from './store.ts';

export interface UserAuthHelpers {
  /** Resolves the authenticated user for the incoming request (e.g. from cookie/session). */
  currentUser: (req: FastifyRequest) => AuthStateUser | null | undefined;
  /** Revokes all active auth sessions belonging to `userId`. */
  revokeUserSessions?: (userId: string) => void;
}

export function registerUserRoutes(app: FastifyInstance, db: DB, authHelpers: UserAuthHelpers): void {
  initUsers(db);

  const requireUser = (req: FastifyRequest): AuthStateUser => {
    const user = authHelpers.currentUser(req);
    if (!user) throw new HttpError(401, 'Sign in required');
    return user;
  };

  const requireAdmin = (req: FastifyRequest): AuthStateUser => {
    const user = requireUser(req);
    if (!isAdmin(user)) throw new HttpError(403, 'Admin permission required');
    return user;
  };

  const revokeSessions = (userId: string) => {
    authHelpers.revokeUserSessions?.(userId);
    try {
      db.prepare('delete from auth_sessions where user_id = ?').run(userId);
    } catch {
      // `auth_sessions.user_id` may not exist until auth migration adds it.
    }
  };

  // ---- self-service ------------------------------------------------------------------------------------------------

  app.get('/api/users/me', async (req) => {
    const user = requireUser(req);
    if (user.isOwner) {
      return {
        user,
        grants: [],
        monthSpendUsd: 0,
      };
    }
    const view = getUser(db, user.id);
    const grants = listGrantsForUser(db, user.id);
    const monthSpendUsd = view?.monthSpendUsd ?? getUserMonthSpend(db, user.id);
    return {
      user: view ? { ...view, isOwner: false } : user,
      grants,
      monthSpendUsd,
    };
  });

  app.post('/api/users/me/password', async (req) => {
    const user = requireUser(req);
    if (user.isOwner) {
      throw new HttpError(400, 'Owner password is changed in Settings → Password');
    }
    const b = (req.body ?? {}) as { current?: string; next?: string };
    await changeOwnPassword(db, user.id, b.current ?? '', b.next ?? '');
    return { ok: true };
  });

  // ---- admin user management ---------------------------------------------------------------------------------------

  app.get('/api/users', async (req) => {
    requireAdmin(req);
    return { users: listUsers(db) };
  });

  app.post('/api/users', async (req) => {
    requireAdmin(req);
    const b = (req.body ?? {}) as {
      username?: string;
      displayName?: string;
      password?: string;
      role?: UserRole;
      capabilities?: UserCapabilities;
      disabled?: boolean;
    };
    const user = await createUser(db, {
      username: b.username ?? '',
      displayName: b.displayName ?? '',
      password: b.password ?? '',
      role: b.role,
      capabilities: b.capabilities,
      disabled: b.disabled,
    });
    return { user };
  });

  app.patch('/api/users/:id', async (req) => {
    const actor = requireAdmin(req);
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as {
      displayName?: string;
      role?: UserRole;
      capabilities?: UserCapabilities;
      disabled?: boolean;
    };
    if (!actor.isOwner && actor.id === id && (b.disabled === true || (b.role && b.role !== 'admin'))) {
      throw new HttpError(400, 'You cannot disable or demote your own account');
    }
    const user = updateUser(db, id, b);
    if (b.disabled === true) {
      revokeSessions(id);
    }
    return { user };
  });

  app.post('/api/users/:id/password', async (req) => {
    requireAdmin(req);
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as { password?: string };
    await setUserPassword(db, id, b.password ?? '');
    revokeSessions(id);
    return { ok: true };
  });

  app.delete('/api/users/:id', async (req) => {
    const actor = requireAdmin(req);
    const { id } = req.params as { id: string };
    if (!actor.isOwner && actor.id === id) {
      throw new HttpError(400, 'You cannot delete your own account');
    }
    deleteUser(db, id);
    revokeSessions(id);
    return { ok: true };
  });

  // ---- user grants -------------------------------------------------------------------------------------------------

  app.get('/api/users/:id/grants', async (req) => {
    requireAdmin(req);
    const { id } = req.params as { id: string };
    if (!getUser(db, id)) throw new HttpError(404, 'User not found');
    return { grants: listGrantsForUser(db, id) };
  });

  app.post('/api/users/:id/grants', async (req) => {
    const actor = requireAdmin(req);
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as {
      resourceKind?: ResourceKind;
      resourceId?: string;
      level?: PermissionLevel;
    };
    // The owner's and admins' sessions run with the owner's tools and keys: other accounts may only watch them.
    if (b.resourceKind === 'session' && b.level !== 'view' && !isIsolatedKey(db, String(b.resourceId ?? ''))) {
      throw new HttpError(400, "Other accounts can only watch this session: it runs with the owner's tools and keys");
    }
    const grant = setGrant(db, {
      userId: id,
      resourceKind: b.resourceKind as ResourceKind,
      resourceId: b.resourceId ?? '',
      level: b.level as PermissionLevel,
      grantedBy: actor.id,
    });
    return { grant };
  });

  app.delete('/api/users/:id/grants/:grantId', async (req) => {
    requireAdmin(req);
    const { id, grantId } = req.params as { id: string; grantId: string };
    const info = db.prepare('delete from user_grants where id = ? and user_id = ?').run(grantId, id);
    if (info.changes === 0) throw new HttpError(404, 'Grant not found');
    return { ok: true };
  });

  // ---- resource-centric grants (ShareDialog) -----------------------------------------------------------------------

  app.get('/api/grants', async (req) => {
    requireAdmin(req);
    const q = (req.query ?? {}) as { kind?: string; id?: string };
    const resourceId = String(q.id ?? '').trim();
    if (!q.kind || !resourceId) {
      throw new HttpError(400, 'Query parameters "kind" and "id" are required');
    }
    const grants = listGrantsForResource(db, q.kind as ResourceKind, resourceId);
    // A session: whether others may write in it too (an account's own Custom session), or only watch it (the owner's or an admin's).
    return q.kind === 'session' ? { grants, collaborative: isIsolatedKey(db, resourceId) } : { grants };
  });

  app.post('/api/grants', async (req) => {
    const actor = requireAdmin(req);
    const b = (req.body ?? {}) as {
      userId?: string;
      resourceKind?: ResourceKind;
      resourceId?: string;
      level?: PermissionLevel;
    };
    // The owner's and admins' sessions run with the owner's tools and keys: other accounts may only watch them.
    if (b.resourceKind === 'session' && b.level !== 'view' && !isIsolatedKey(db, String(b.resourceId ?? ''))) {
      throw new HttpError(400, "Other accounts can only watch this session: it runs with the owner's tools and keys");
    }
    const grant = setGrant(db, {
      userId: b.userId ?? '',
      resourceKind: b.resourceKind as ResourceKind,
      resourceId: b.resourceId ?? '',
      level: b.level as PermissionLevel,
      grantedBy: actor.id,
    });
    return { grant };
  });

  app.delete('/api/grants/:grantId', async (req) => {
    requireAdmin(req);
    const { grantId } = req.params as { grantId: string };
    if (!removeGrant(db, grantId)) throw new HttpError(404, 'Grant not found');
    return { ok: true };
  });
}
