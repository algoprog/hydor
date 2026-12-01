// One action on many sessions of the sidebar (POST /api/sessions/bulk), and a session moved to another project
// (POST /api/sessions/:key/project). Each key is tried on its own: one that fails is skipped with a plain reason, the others go on.
// Archive, restore, delete and a project move take the Hydor subagent sessions of a session along (server/children/family.ts
// subagentSessionsOf), so a session listed together with its subagent sessions is done once, with them. `dryRun` answers the same
// without changing anything, for the confirmation ("and 3 of their subagent sessions").
import { HttpError } from '../auth.ts';
import { subagentLinks, subagentsBelow } from '../children/family.ts';
import type { DB } from '../db.ts';
import type { Deps, Feature } from '../features/types.ts';
import type { SessionManager } from '../sessions.ts';
import { spaceById } from '../spaces/index.ts';
import { moveSessionToFolder } from './folders.ts';

/** What the other routes check of a session's key. */
export const SESSION_KEY = /^(claude|codex|acp):[A-Za-z0-9._-]{4,80}$/;

export const BULK_ACTIONS = ['archive', 'unarchive', 'delete', 'pin', 'unpin', 'snooze', 'unsnooze', 'settle', 'folder', 'project'] as const;
export type BulkAction = (typeof BULK_ACTIONS)[number];
export const MAX_BULK_KEYS = 500;

/** The actions that take a session's Hydor subagent sessions along. */
const CASCADES = new Set<BulkAction>(['archive', 'unarchive', 'delete', 'project']);

export interface BulkRequest {
  keys: string[];
  action: BulkAction;
  until?: number;
  folder?: string | null;
  space?: string | null;
  dryRun: boolean;
}

export interface BulkResult {
  /** The keys of the request the action applied to. */
  done: string[];
  /** Subagent sessions that went along with them (archive, unarchive, delete, project). */
  also: string[];
  skipped: { key: string; title?: string; reason: string }[];
}

/** The request as sent, checked: keys without repeats. Throws a 400 saying what is wrong. */
export function parseBulk(db: DB, body: unknown): BulkRequest {
  const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  if (!Array.isArray(b.keys) || !b.keys.length) throw new HttpError(400, 'keys: the sessions to change, at least one');
  if (b.keys.length > MAX_BULK_KEYS) throw new HttpError(400, `keys: at most ${MAX_BULK_KEYS} sessions at once`);
  if (!b.keys.every((k) => typeof k === 'string' && SESSION_KEY.test(k))) throw new HttpError(400, 'Bad session key');
  const action = b.action as BulkAction;
  if (!BULK_ACTIONS.includes(action)) throw new HttpError(400, `action: one of ${BULK_ACTIONS.join(', ')}`);
  const out: BulkRequest = { keys: [...new Set(b.keys as string[])], action, dryRun: b.dryRun === true };
  if (action === 'snooze') {
    if (typeof b.until !== 'number' || !Number.isFinite(b.until) || b.until <= Date.now()) throw new HttpError(400, 'until: when they come back, a time in the future (epoch ms)');
    out.until = Math.round(b.until);
  }
  if (action === 'folder') {
    if (b.folder !== null && typeof b.folder !== 'string') throw new HttpError(400, 'folder: the folder’s id, or null to take them out of their folders');
    out.folder = b.folder || null;
  }
  if (action === 'project') {
    if (b.space !== null && typeof b.space !== 'string') throw new HttpError(400, 'space: the project’s id, or null for no project');
    out.space = b.space || null;
    if (out.space && !spaceById(db, out.space)) throw new HttpError(400, 'There is no such project');
  }
  return out;
}

const reasonOf = (e: unknown) => (e instanceof HttpError ? e.message : 'It could not be done');

type Sessions = Pick<SessionManager, 'summary' | 'isProgramSubagent' | 'settleBlocked' | 'settle' | 'setFlags' | 'setFolder' | 'archiveTree' | 'removeTree' | 'setProject'>;

/**
 * Does the action to each session of the request; see the top of the file. With `dryRun` nothing is changed: each session is
 * checked as it would be, and the answer is the one the real run gives.
 */
export async function runBulk(d: { db: DB; sessions: Sessions }, req: BulkRequest): Promise<BulkResult> {
  const { db, sessions } = d;
  const out: BulkResult = { done: [], also: [], skipped: [] };
  const links = subagentLinks(db);
  let keys = req.keys;
  if (CASCADES.has(req.action)) {
    // A session before the sessions below it, so that one listed with its subagent sessions goes first and they go with it.
    const lead = new Map<string, string>();
    for (const rows of links.values()) for (const r of rows) lead.set(r.key, r.parent);
    const listed = new Set(keys);
    const above = (k: string) => {
      let n = 0;
      const seen = new Set([k]);
      for (let p = lead.get(k); p && !seen.has(p); p = lead.get(p)) {
        seen.add(p);
        if (listed.has(p)) n++;
      }
      return n;
    };
    keys = keys.map((k, i) => ({ k, i, n: above(k) })).sort((a, b) => a.n - b.n || a.i - b.i).map((x) => x.k);
  }
  const went = new Set<string>();
  for (const key of keys) {
    if (went.has(key)) continue;
    const title = sessions.summary(key)?.title;
    try {
      if (!sessions.summary(key)) throw new HttpError(404, 'It is not there any more');
      if (sessions.isProgramSubagent(key)) throw new HttpError(400, 'It is part of its lead session’s conversation');
      const along = await apply(d, req, key, links);
      out.done.push(key);
      for (const k of along) if (!went.has(k) && !out.done.includes(k)) (went.add(k), out.also.push(k));
    } catch (e) {
      out.skipped.push({ key, ...(title ? { title } : {}), reason: reasonOf(e) });
    }
  }
  return out;
}

/** The action on one session; the keys of the subagent sessions that went along. */
async function apply(d: { db: DB; sessions: Sessions }, req: BulkRequest, key: string, links: ReturnType<typeof subagentLinks>): Promise<string[]> {
  const { db, sessions } = d;
  const dry = req.dryRun;
  switch (req.action) {
    case 'archive':
    case 'unarchive':
      return sessions.archiveTree(key, req.action === 'archive', dry);
    case 'delete':
      if (dry) return subagentsBelow(links, key).map((r) => r.key);
      return sessions.removeTree(key);
    case 'project':
      return sessions.setProject(key, req.space ?? null, dry);
    case 'pin':
    case 'unpin':
      if (!dry) sessions.setFlags(key, { pinned: req.action === 'pin' });
      return [];
    case 'snooze':
    case 'unsnooze':
      if (!dry) sessions.setFlags(key, { snoozedUntil: req.action === 'snooze' ? req.until : null });
      return [];
    case 'settle':
      if (sessions.settleBlocked(key)) throw new HttpError(409, 'It is still working: stop it first');
      if (!dry) await sessions.settle(key);
      return [];
    case 'folder':
      moveSessionToFolder(db, key, req.folder, (f) => {
        if (!dry) sessions.setFolder(key, f);
      });
      return [];
  }
}

/** POST /api/sessions/:key/flags: pin, snooze and archive. Archiving and restoring take the Hydor subagent sessions along (SessionManager.archiveTree). */
export function setSessionFlags(sessions: Pick<SessionManager, 'setFlags' | 'archiveTree'>, key: string, b: { archived?: unknown; pinned?: unknown; snoozedUntil?: unknown }): { ok: true; also: number } {
  sessions.setFlags(key, {
    pinned: b.pinned as boolean | undefined,
    snoozedUntil: b.snoozedUntil === null ? null : typeof b.snoozedUntil === 'number' ? b.snoozedUntil : undefined,
  });
  const also = b.archived === undefined ? [] : sessions.archiveTree(key, !!b.archived);
  return { ok: true, also: also.length };
}

/** DELETE /api/sessions/:key: the session with its Hydor subagent sessions, the deepest first, unless ?subagents=keep. */
export async function deleteSession(sessions: Pick<SessionManager, 'removeTree'>, key: string, query: Record<string, string | undefined>): Promise<{ ok: true; also: number }> {
  const also = await sessions.removeTree(key, { subagents: query.subagents !== 'keep' });
  return { ok: true, also: also.length };
}

export const sessionBulkFeature: Feature = {
  id: 'session-bulk',
  routes(d: Deps) {
    d.app.post('/api/sessions/bulk', async (req) => runBulk(d, parseBulk(d.db, req.body)));
    d.app.post('/api/sessions/:key/project', async (req) => {
      const key = decodeURIComponent((req.params as { key: string }).key);
      if (!SESSION_KEY.test(key)) throw new HttpError(400, 'Bad session key');
      const b = (req.body && typeof req.body === 'object' ? req.body : {}) as { space?: unknown };
      if (!('space' in b) || (b.space !== null && typeof b.space !== 'string')) throw new HttpError(400, 'space: the project’s id, or null for no project');
      const also = d.sessions.setProject(key, b.space || null);
      return { ok: true, also: also.length };
    });
  },
};
