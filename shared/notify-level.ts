// Notifications for a session or a project: All, Only when it needs me (approvals, questions and failures) and None,
// each for an hour, until tomorrow morning or until changed. A session's own choice wins over its project's. What the
// server and the pages share (the server decides what goes out, the pages what shows as unread).

export type NotifyLevel = 'all' | 'needs' | 'none';
export const NOTIFY_LEVELS: NotifyLevel[] = ['all', 'needs', 'none'];

/** How long a choice lasts: an hour, until 9 in the morning, or until it is changed. */
export type NotifyFor = 'hour' | 'tomorrow' | 'changed';
export const NOTIFY_FOR: NotifyFor[] = ['hour', 'tomorrow', 'changed'];

/** What a session or a project keeps: the level, and when it ends (none: until changed). */
export interface NotifySetting {
  level: NotifyLevel;
  until?: number;
}

/** What shows on a session that is not on All: the level it has now, when that ends, and whose choice it is. */
export interface NotifyState {
  level: 'needs' | 'none';
  until?: number;
  from: 'session' | 'project';
}

/** The notice kinds a level lets through: everything, what needs you (waiting, failed), nothing. */
export function noticeShown(level: NotifyLevel | undefined, kind: string): boolean {
  if (level === 'none') return false;
  if (level === 'needs') return kind === 'waiting' || kind === 'failed';
  return true;
}

/** A stored choice as it stands at `now`: tidied, and none once it ended or when it says All with nothing to override. */
export function activeSetting(v: unknown, now: number): NotifySetting | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const x = v as { level?: unknown; until?: unknown };
  if (x.level !== 'all' && x.level !== 'needs' && x.level !== 'none') return undefined;
  const until = typeof x.until === 'number' && Number.isFinite(x.until) ? Math.round(x.until) : undefined;
  if (until !== undefined && until <= now) return undefined;
  return { level: x.level, ...(until !== undefined ? { until } : {}) };
}

/** What a session gets: its own choice when it has one, else its project's; undefined while it is on All. */
export function effectiveNotify(own: unknown, project: unknown, now: number): NotifyState | undefined {
  const mine = activeSetting(own, now);
  const pick = mine ?? activeSetting(project, now);
  if (!pick || pick.level === 'all') return undefined;
  return { level: pick.level, ...(pick.until !== undefined ? { until: pick.until } : {}), from: mine ? 'session' : 'project' };
}

/** The level for a session's notices: a state's, or All. */
export const levelOf = (state: NotifyState | undefined): NotifyLevel => state?.level ?? 'all';

/**
 * When a choice for `how` ends: an hour from now, the next 9 in the morning that is at least an hour away (in the zone
 * of `now`'s computer), or never (undefined) for until changed.
 */
export function notifyUntil(how: NotifyFor, now: Date = new Date()): number | undefined {
  if (how === 'changed') return undefined;
  if (how === 'hour') return now.getTime() + 3_600_000;
  const d = new Date(now);
  d.setHours(9, 0, 0, 0);
  while (d.getTime() < now.getTime() + 3_600_000) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** The choice a request asks for: `until` (a time ahead) or `for` (how long); All has no end. Null: it says nothing valid. */
export function parseNotifyBody(b: unknown, now: Date = new Date()): NotifySetting | null {
  if (!b || typeof b !== 'object') return null;
  const x = b as { level?: unknown; for?: unknown; until?: unknown };
  if (x.level !== 'all' && x.level !== 'needs' && x.level !== 'none') return null;
  if (x.level === 'all') return { level: 'all' };
  let until: number | undefined;
  if (typeof x.until === 'number' && Number.isFinite(x.until)) {
    if (x.until <= now.getTime()) return null;
    until = Math.round(x.until);
  } else if (x.for !== undefined) {
    if (!NOTIFY_FOR.includes(x.for as NotifyFor)) return null;
    until = notifyUntil(x.for as NotifyFor, now);
  }
  return { level: x.level, ...(until !== undefined ? { until } : {}) };
}
