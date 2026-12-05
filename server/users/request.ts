// Request-scoped authenticated user attachment (populated by server/index.ts's onRequest hook).
// Stored in a WeakMap keyed by FastifyRequest so any feature module can check permissions without
// mutating request prototypes or creating circular imports with server/index.ts.
import type { FastifyRequest } from 'fastify';
import type { AuthStateUser } from '../../shared/users.ts';
import { OWNER_USER } from './rbac.ts';

const reqUsers = new WeakMap<FastifyRequest, AuthStateUser>();

export function setRequestUser(req: FastifyRequest, user: AuthStateUser): void {
  reqUsers.set(req, user);
}

/**
 * Returns the authenticated user attached to `req`.
 * Falls back to `OWNER_USER` only for internal calls or isolated route unit tests that bypass
 * `server/index.ts`'s auth hook (in production `onRequest` rejects unauthenticated requests with 401
 * before any route handler runs).
 */
export function getRequestUser(req: FastifyRequest): AuthStateUser {
  return reqUsers.get(req) ?? OWNER_USER;
}

export function maybeRequestUser(req: FastifyRequest): AuthStateUser | undefined {
  return reqUsers.get(req);
}
