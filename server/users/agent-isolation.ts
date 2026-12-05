// Safe agents for non-admin accounts: who may start which agent where, what a session of theirs may see, the monthly budget
// check before a message, and how a message from someone who does not own a shared session is attributed.
// Admins keep the owner's full behaviour (every function here lets them through).
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { hasLevel, type AuthStateUser, type PermissionLevel } from '../../shared/users.ts';
import { HttpError } from '../auth.ts';
import { config } from '../config.ts';
import type { DB } from '../db.ts';
import { isApiKeyModel } from '../agent/confine.ts';
import type { AgentCatalog, AgentModel } from '../../shared/types.ts';
import { isAdmin, pathPermission, sessionPermission } from './rbac.ts';
import { checkUserBudget, getSessionOwner, getUser, userWorkspaceDir } from './store.ts';

// The pure bwrap builder lives with the sandbox (the agent process loads that file, not the users' store).
export { strictUserBwrapArgs } from '../agent/sandbox.ts';

/** Hydor's own sandboxed agent (Custom): the only one a non-admin may start. Its id in Settings → More agents. */
const CUSTOM_ACP_ID = 'console';

export interface IsolatedSessionPolicy {
  userId: string;
  cwd: string;
  /** Commands are refused (the account may not run them). */
  disableShell: boolean;
  /** No owner memory, profile, guidelines, connected apps or tool servers reach the session. */
  stripOwnerContext: boolean;
  sandboxProfile: 'strict-user';
}

/**
 * Checks that `user` may start this session and says how it must run: null for an admin (the owner's normal behaviour),
 * else the policy to start it under. Throws an HttpError (403, 402, 400) when it may not.
 */
export function validateUserSessionCreate(db: DB, user: AuthStateUser, opts: { agent: string; acpAgent?: string; cwd?: string; model?: string; models?: AgentModel[] }): IsolatedSessionPolicy | null {
  if (isAdmin(user)) return null;
  if (user.capabilities?.canUseAgents !== true) throw new HttpError(403, 'Your account does not have permission to run AI agents');
  if (!(opts.agent === 'acp' && opts.acpAgent === CUSTOM_ACP_ID)) throw new HttpError(403, 'Non-admin accounts can only use the sandboxed Custom agent');
  const budget = checkUserBudget(db, user);
  if (!budget.ok) throw new HttpError(402, 'Monthly AI budget limit reached');
  // With the app's models given, the model asked for (or none) must be an API-key one.
  if (opts.models) isolatedModelChoice(opts.models, opts.model);

  const workspace = userWorkspaceDir(user.id);
  const raw = typeof opts.cwd === 'string' ? opts.cwd.trim() : '';
  let cwd = workspace;
  if (raw) {
    cwd = path.resolve(path.isAbsolute(raw) ? raw : path.join(workspace, raw));
    if (!hasLevel(pathPermission(db, user, cwd), 'edit')) throw new HttpError(403, 'You can only run agents inside your workspace or a project folder you can edit');
    if (!fs.existsSync(cwd) || !fs.statSync(cwd).isDirectory()) throw new HttpError(400, 'That folder does not exist');
  }
  return { userId: user.id, cwd, disableShell: !user.capabilities.canRunCommands, stripOwnerContext: true, sandboxProfile: 'strict-user' };
}

/** The environment a non-admin's Custom agent process gets: sandbox.ts reads it to hide the owner's data and to refuse commands. */
export function isolationEnv(policy: IsolatedSessionPolicy): Record<string, string> {
  return {
    HYDOR_USER_ISOLATED: '1',
    HYDOR_USER_DATA_DIR: config.dataDir,
    HYDOR_USER_HOME: config.home,
    ...(policy.disableShell ? { HYDOR_USER_NO_SHELL: '1' } : {}),
  };
}

/** Throws 403 unless `user` has at least `required` on the session (admins always do; confidential sessions never for others). */
export function assertSessionAccess(db: DB, user: AuthStateUser, sessionKey: string, required: 'view' | 'edit' | 'manage'): void {
  if (isAdmin(user)) return;
  const level: PermissionLevel | null = sessionPermission(db, user, sessionKey);
  if (!hasLevel(level, required)) throw new HttpError(403, 'Permission denied');
}

/** Before a message goes to an agent: a non-admin whose monthly budget is used up is turned away (402). */
export function checkSessionBudgetBeforeSend(db: DB, user: AuthStateUser): void {
  if (isAdmin(user)) return;
  const b = checkUserBudget(db, user);
  if (!b.ok) throw new HttpError(402, `Monthly AI budget limit reached ($${b.spent.toFixed(2)} of $${(b.limit ?? 0).toFixed(2)})`);
}

/** Whether `user` writes into a session that is not theirs (the owner of the app typing into their own never is). */
export function isSharedParticipant(db: DB, user: AuthStateUser, sessionKey: string): boolean {
  if (user.isOwner) return false;
  return getSessionOwner(db, sessionKey) !== user.id;
}

/**
 * A message from someone who is not the session's owner carries their name, so everyone watching the live session
 * (and the agent) knows who wrote it: "[Alice]: text". The owner's own messages stay as typed.
 */
export function formatSharedSenderText(user: AuthStateUser, text: string, isSharedOrNonOwner: boolean): string {
  if (!isSharedOrNonOwner || !text.trim()) return text;
  const name = (user.displayName || user.username || '').replace(/[\r\n[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Someone';
  const prefix = `[${name}]: `;
  return text.startsWith(prefix) ? text : prefix + text;
}

/**
 * The policy a session runs under when a non-admin account owns it, else undefined (admins' and the app owner's sessions).
 * A session whose owner's account is gone stays under it (strict, no commands). Throws when the database cannot be read.
 */
export function isolationPolicyOf(db: DB, key: string): IsolatedSessionPolicy | undefined {
  if (!key) return undefined;
  const owner = getSessionOwner(db, key);
  if (!owner) return undefined;
  const u = getUser(db, owner);
  if (u?.role === 'admin') return undefined;
  return { userId: owner, cwd: '', disableShell: !u?.capabilities.canRunCommands, stripOwnerContext: true, sandboxProfile: 'strict-user' };
}

/** Whether a session is a non-admin's; when that cannot be told, it counts as one (nothing of the owner's reaches it). */
export function isIsolatedKey(db: DB, key: string): boolean {
  try {
    return !!isolationPolicyOf(db, key);
  } catch {
    return true;
  }
}

/**
 * The routes of the agent's own address (/agent/run/:token/…) a non-admin's Custom may use: to describe an image. Not `model` (the owner's
 * plan models) nor `ensure` (starting a model on this computer): it reaches API-key models directly.
 */
export const ISOLATED_RUN_ROUTES = new Set(['describe']);

/**
 * The agent's runtime routes know a run by its token alone. For a run of a non-admin's session only ISOLATED_RUN_ROUTES answer:
 * the owner's memory, wiki, tool servers, assistants and review of steps are refused (403). Registered once, before the server listens.
 */
export function registerIsolatedRunGuard(app: FastifyInstance, d: { db: DB; runOf: (token: string) => string | null; liveByRun: (runId: string) => { key: string } | null }): void {
  const base = '/agent/run/:token/';
  app.addHook('onRequest', async (req, reply) => {
    // The route the request matched, so a differently written address cannot slip past.
    const route = req.routeOptions?.url ?? '';
    if (!route.startsWith(base)) return;
    const runId = d.runOf(String((req.params as { token?: string } | undefined)?.token ?? ''));
    const live = runId ? d.liveByRun(runId) : null;
    if (!live || !isIsolatedKey(d.db, live.key) || ISOLATED_RUN_ROUTES.has(route.slice(base.length))) return;
    return reply.code(403).send({ error: 'This is not available for your account' });
  });
}

export { isApiKeyModel };

/** The models a non-admin's session may use: those with an API key (see isApiKeyModel). */
export const allowedModels = (models: AgentModel[]) => models.filter(isApiKeyModel);

/**
 * The model a non-admin's session starts or switches to: `wanted` when it is one of the allowed ones, else a 403 that names them;
 * with none wanted, the first allowed one, or a 403 saying the owner must add an API key when there is none.
 */
export function isolatedModelChoice(models: AgentModel[], wanted?: string | null): string {
  const ok = allowedModels(models);
  if (!ok.length) throw new HttpError(403, 'There is no model for your account yet: the owner of this Hydor must add an API key (Settings → Models) for other accounts’ agents.');
  const id = String(wanted ?? '').trim();
  if (!id) return ok[0].id;
  if (!ok.some((m) => m.id === id)) throw new HttpError(403, `Your account can use only these models: ${ok.map((m) => m.id).join(', ')}`);
  return id;
}

/** Custom's model menu for a non-admin: only the allowed models (an admin's stays whole). */
export function catalogForUser(user: AuthStateUser, catalog: AgentCatalog, models: AgentModel[]): AgentCatalog {
  if (isAdmin(user)) return catalog;
  const ok = new Set(allowedModels(models).map((m) => m.id));
  return { ...catalog, models: catalog.models.filter((m) => ok.has(m.value)) };
}
