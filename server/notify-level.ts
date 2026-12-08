// Notifications for a session or a project (Only when it needs me, None; for an hour, until tomorrow morning or until
// changed): where the choices are kept and which notices they let through. A session keeps its own in its settings
// (extra.notify), a project in its record (notify); a session's own wins over its project's. server/index.ts asks here
// before a notice goes out (the pages, push, the desktop app, the chat apps), and the pages read the result off the
// session (SessionSummary.notify) for the unread dot and the badges.
import { effectiveNotify, activeSetting, levelOf, noticeShown, type NotifyLevel, type NotifySetting, type NotifyState } from '../shared/notify-level.ts';
import type { NotifyEvent } from '../shared/types.ts';
import type { DB } from './db.ts';
import { parseExtra } from './sessionExtra.ts';
import { spaceById } from './spaces/index.ts';

/** The project a session's settings name (the sidebar groups sessions by it). */
const projectOf = (extra: { space?: unknown }): string | undefined => (typeof extra.space === 'string' && extra.space ? extra.space : undefined);

/** What a session's notifications are now, from its settings: undefined while they are on All. */
export function notifyOfExtra(db: DB, extra: Record<string, unknown> | undefined | null, now = Date.now()): NotifyState | undefined {
  if (!extra) return undefined;
  const space = projectOf(extra);
  // A project is read only when the session has no choice of its own: its record is one lookup.
  const own = activeSetting(extra.notify, now);
  return effectiveNotify(own, own ? undefined : space ? spaceById(db, space)?.notify : undefined, now);
}

/** What a session's notifications are now: undefined while they are on All (a key that is no session's has none). */
export function notifyOfSession(db: DB, key: string, now = Date.now()): NotifyState | undefined {
  const r = db.prepare('select extra from app_sessions where key = ?').get(key) as { extra: string | null } | undefined;
  return r?.extra ? notifyOfExtra(db, parseExtra(r.extra), now) : undefined;
}

/** The level the notices of `key` go by. */
export const noticeLevel = (db: DB, key: string, now = Date.now()): NotifyLevel => levelOf(notifyOfSession(db, key, now));

/**
 * Whether a notice goes out as it is. A session on Only when it needs me lets through approvals, questions and
 * failures; on None nothing goes. What belongs to no session (a watch, a study reminder, an experiment) always does.
 */
export function noticeGoesOut(db: DB, n: Pick<NotifyEvent, 'key' | 'kind' | 'machine'>, now = Date.now()): boolean {
  // Another machine's notices were sorted there, by its own settings.
  if (n.machine) return true;
  return noticeShown(noticeLevel(db, n.key, now), n.kind);
}

/** A choice kept as it stands now: All is what a session or project has when it keeps nothing. */
export const settingOf = (v: unknown, now = Date.now()): NotifySetting => activeSetting(v, now) ?? { level: 'all' };

/**
 * The choice to keep on a session when All is picked: nothing, unless its project is not on All (then All is kept, so the
 * session stays on All beside its project).
 */
export function sessionChoice(db: DB, key: string, picked: NotifySetting, now = Date.now()): NotifySetting | null {
  if (picked.level !== 'all') return picked;
  const r = db.prepare('select extra from app_sessions where key = ?').get(key) as { extra: string | null } | undefined;
  const space = r?.extra ? projectOf(parseExtra(r.extra)) : undefined;
  const project = space ? activeSetting(spaceById(db, space)?.notify, now) : undefined;
  return project && project.level !== 'all' ? { level: 'all' } : null;
}
