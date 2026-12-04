// The canary: each site's reader, on a page it should read. A conversation's page with a message box where no message is
// found, three times in a row, stops Keep for that site (it fails quietly rather than keep half a chat) and is shown in the
// padlock and in Browser settings, with Copy details. A newer adapter, or the switch turned off and on, starts again.
import type { AiAdapter, AiSiteHealth } from '../../../shared/ai-sites.ts';
import { kvGet, kvSet, type DB } from '../../db.ts';

const KEY = 'browser.ai-health';
export const MISSES_TO_STOP = 3;

interface Row {
  version: number;
  misses: number;
  stopped?: boolean;
  reason?: 'no-messages' | 'no-box';
  at?: number;
}

function all(db: DB): Record<string, Row> {
  try {
    const v = JSON.parse(kvGet(db, KEY) ?? '{}') as Record<string, Row>;
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

function row(db: DB, a: AiAdapter): Row {
  const r = all(db)[a.id];
  return r && r.version === a.version ? r : { version: a.version, misses: 0 };
}

function put(db: DB, a: AiAdapter, r: Row | null) {
  const v = all(db);
  if (r) v[a.id] = r;
  else delete v[a.id];
  kvSet(db, KEY, JSON.stringify(v));
}

export const keepStopped = (db: DB, a: AiAdapter) => !!row(db, a).stopped;

/** A read that found messages: all is well. Returns whether anything changed for the person to see. */
export function readWorked(db: DB, a: AiAdapter): boolean {
  const r = all(db)[a.id];
  if (!r) return false;
  put(db, a, null);
  return !!r.reason;
}

/** A read of a conversation's page, with its message box, that found no message. Returns true when this stops Keep. */
export function readFound0(db: DB, a: AiAdapter, now = Date.now()): boolean {
  const r = row(db, a);
  const misses = r.misses + 1;
  const stopped = misses >= MISSES_TO_STOP;
  put(db, a, { version: a.version, misses, reason: 'no-messages', at: now, ...(stopped ? { stopped: true } : {}) });
  return stopped && !r.stopped;
}

/** Add what Hydor knows found no message box. It is noted; nothing is stopped. */
export function boxMissing(db: DB, a: AiAdapter, now = Date.now()) {
  const r = row(db, a);
  put(db, a, { ...r, reason: 'no-box', at: now });
}

export const forgetHealth = (db: DB, a: AiAdapter) => put(db, a, null);

export function healthOf(db: DB, a: AiAdapter): AiSiteHealth {
  const r = row(db, a);
  return { stopped: !!r.stopped, ...(r.reason ? { reason: r.reason, at: r.at } : {}) };
}

/** What Copy details puts on the clipboard, for an issue: the adapter and what failed. No address, id or word of a chat. */
export function detailsOf(db: DB, a: AiAdapter): string {
  const r = row(db, a);
  const what = r.reason === 'no-box' ? 'The message box was not found.' : r.reason === 'no-messages' ? `No message was found on a conversation's page with a message box, ${r.misses} time${r.misses === 1 ? '' : 's'} in a row.` : 'The last read worked.';
  return [
    `Hydor AI site adapter: ${a.id} version ${a.version} (selectors checked ${a.checked}${a.verified ? '' : ', not all verified'})`,
    what,
    ...(r.at ? [`Last failed: ${new Date(r.at).toISOString()}`] : []),
    ...(r.stopped ? ['Keep my chats is stopped for this site.'] : []),
    `Layouts: ${a.layouts.map((l) => l.name).join(', ')}`,
  ].join('\n');
}
