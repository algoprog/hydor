// The watches' own tables: not tasks and not memory notes, which agents read. Each watch keeps what it remembers
// between checks (the value as compared, learned masks, whether a rule is armed) and a log of its last 200 checks;
// both go when it is deleted.
import crypto from 'node:crypto';
import { WATCH_LOG, WATCH_VALUE_MAX, type Watch, type WatchCheck, type WatchCondition, type WatchLocator, type WatchMode, type WatchState, type WatchUntil } from '../../../shared/watch.ts';
import type { DB } from '../../db.ts';
import type { Mask } from './calm.ts';
import type { RuleState } from './judge.ts';
import { createPriceTables, dropWatchPoints } from './prices.ts';

/** The most of the last value kept to tell what changed. */
export const RAW_MAX = 60_000;

/** What a watch remembers between its checks. */
export interface RunState extends RuleState {
  /** The last value read, as it was (at most RAW_MAX): none before the first check, the baseline. */
  raw?: string;
  /** A hash of the whole calm value, however long. */
  hash?: string;
  masks: Mask[];
  /** The next check is the second load, a minute after the first, which teaches what moves by itself. */
  calibrate?: boolean;
  /** Checks in a row that could not find the part. */
  lost: number;
  /** Checks in a row that changed with nothing steady. */
  churn: number;
  /** Checks made, for the spread of their times. */
  count: number;
  lastManual?: number;
}

export const freshRun = (): RunState => ({ armed: true, masks: [], lost: 0, churn: 0, count: 0 });

interface Row {
  id: string;
  url: string;
  title: string;
  host: string;
  locator: string;
  condition: string;
  every_min: number;
  until: string;
  mode: WatchMode;
  state: WatchState;
  reason: string | null;
  paused_by: 'you' | 'watcher' | null;
  waiting_since: number | null;
  value: string;
  run: string;
  checked_at: number | null;
  next_at: number | null;
  failures: number;
  noisy: number;
  fired_at: number | null;
  fired_note: string | null;
  seen: number;
  created_at: number;
}

export interface Stored {
  watch: Watch;
  host: string;
  run: RunState;
}

export function createWatchTables(db: DB) {
  db.exec(`create table if not exists browser_watches (
    id text primary key, url text not null, title text not null, host text not null, locator text not null, condition text not null,
    every_min integer not null, until text not null, mode text not null, state text not null, reason text, paused_by text, waiting_since integer,
    value text not null default '', run text not null default '{}', checked_at integer, next_at integer, failures integer not null default 0,
    noisy integer not null default 0, fired_at integer, fired_note text, seen integer not null default 1, created_at integer not null)`);
  db.exec('create table if not exists browser_watch_checks (watch text not null, at integer not null, value text not null, ok integer not null, note text not null, fired integer not null)');
  db.exec('create index if not exists browser_watch_checks_watch on browser_watch_checks (watch, at)');
  createPriceTables(db);
}

const json = <T>(s: string, or: T): T => {
  try {
    return JSON.parse(s) as T;
  } catch {
    return or;
  }
};

function stored(r: Row): Stored {
  const watch: Watch = {
    id: r.id,
    url: r.url,
    title: r.title,
    locator: json<WatchLocator>(r.locator, { kind: 'page' }),
    condition: json<WatchCondition>(r.condition, { text: '', rule: { kind: 'any' } }),
    every: r.every_min,
    until: json<WatchUntil>(r.until, { kind: 'once' }),
    mode: r.mode,
    state: r.state,
    ...(r.reason ? { reason: r.reason } : {}),
    ...(r.paused_by ? { pausedBy: r.paused_by } : {}),
    ...(r.waiting_since ? { waitingSince: r.waiting_since } : {}),
    value: r.value,
    ...(r.checked_at ? { checkedAt: r.checked_at } : {}),
    ...(r.next_at ? { nextAt: r.next_at } : {}),
    failures: r.failures,
    noisy: !!r.noisy,
    createdAt: r.created_at,
    ...(r.fired_at ? { firedAt: r.fired_at } : {}),
    ...(r.fired_note ? { firedNote: r.fired_note } : {}),
    unseen: !r.seen,
  };
  return { watch, host: r.host, run: { ...freshRun(), ...json<Partial<RunState>>(r.run, {}) } };
}

export const hostOfWatch = (url: string): string => {
  try {
    return new URL(url).host.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

export function saveWatch(db: DB, s: Stored) {
  const w = s.watch;
  db.prepare(
    `insert into browser_watches (id, url, title, host, locator, condition, every_min, until, mode, state, reason, paused_by, waiting_since, value, run, checked_at, next_at, failures, noisy, fired_at, fired_note, seen, created_at)
     values (@id, @url, @title, @host, @locator, @condition, @every_min, @until, @mode, @state, @reason, @paused_by, @waiting_since, @value, @run, @checked_at, @next_at, @failures, @noisy, @fired_at, @fired_note, @seen, @created_at)
     on conflict(id) do update set url = @url, title = @title, host = @host, locator = @locator, condition = @condition, every_min = @every_min, until = @until, mode = @mode, state = @state, reason = @reason,
       paused_by = @paused_by, waiting_since = @waiting_since, value = @value, run = @run, checked_at = @checked_at, next_at = @next_at, failures = @failures, noisy = @noisy, fired_at = @fired_at, fired_note = @fired_note, seen = @seen`,
  ).run({
    id: w.id,
    url: w.url,
    title: w.title,
    host: s.host,
    locator: JSON.stringify(w.locator),
    condition: JSON.stringify(w.condition),
    every_min: w.every,
    until: JSON.stringify(w.until),
    mode: w.mode,
    state: w.state,
    reason: w.reason ?? null,
    paused_by: w.pausedBy ?? null,
    waiting_since: w.waitingSince ?? null,
    value: w.value.slice(0, WATCH_VALUE_MAX),
    run: JSON.stringify({ ...s.run, raw: s.run.raw?.slice(0, RAW_MAX) }),
    checked_at: w.checkedAt ?? null,
    next_at: w.nextAt ?? null,
    failures: w.failures,
    noisy: w.noisy ? 1 : 0,
    fired_at: w.firedAt ?? null,
    fired_note: w.firedNote ?? null,
    seen: w.unseen ? 0 : 1,
    created_at: w.createdAt,
  });
}

export interface NewWatch {
  url: string;
  title: string;
  locator: WatchLocator;
  condition: WatchCondition;
  every: number;
  until: WatchUntil;
  mode: WatchMode;
  /** What the trial check read, shown until the first check. */
  value?: string;
}

/** A watch saved: its first check (the baseline) is due at once. */
export function insertWatch(db: DB, n: NewWatch, now = Date.now()): Stored {
  const watch: Watch = {
    id: crypto.randomBytes(8).toString('hex'),
    url: n.url,
    title: n.title,
    locator: n.locator,
    condition: n.condition,
    every: n.every,
    until: n.until,
    mode: n.mode,
    state: 'watching',
    value: n.value ?? '',
    nextAt: now,
    failures: 0,
    noisy: false,
    createdAt: now,
    unseen: false,
  };
  const s: Stored = { watch, host: hostOfWatch(n.url), run: freshRun() };
  saveWatch(db, s);
  return s;
}

export function getWatch(db: DB, id: string): Stored | null {
  const r = db.prepare('select * from browser_watches where id = ?').get(id) as Row | undefined;
  return r ? stored(r) : null;
}

/** All watches, the newest first. */
export const listWatches = (db: DB): Stored[] => (db.prepare('select * from browser_watches order by created_at desc, rowid desc').all() as Row[]).map(stored);

/** Those that are to be checked (watching, or waiting for the app), the soonest first. */
export const scheduledWatches = (db: DB): Stored[] => (db.prepare("select * from browser_watches where state in ('watching', 'waiting') order by next_at, rowid").all() as Row[]).map(stored);

/** Active watches (watching or waiting), all of them or one host's, leaving one out. */
export function activeCount(db: DB, host?: string, without = ''): number {
  const r = db.prepare(`select count(*) n from browser_watches where state in ('watching', 'waiting') and id != ?${host === undefined ? '' : ' and host = ?'}`).get(...(host === undefined ? [without] : [without, host])) as { n: number };
  return r.n;
}

export function removeWatch(db: DB, id: string): boolean {
  db.prepare('delete from browser_watch_checks where watch = ?').run(id);
  dropWatchPoints(db, id);
  return db.prepare('delete from browser_watches where id = ?').run(id).changes > 0;
}

export function logCheck(db: DB, id: string, c: WatchCheck) {
  db.prepare('insert into browser_watch_checks (watch, at, value, ok, note, fired) values (?, ?, ?, ?, ?, ?)').run(id, c.at, c.value.slice(0, WATCH_VALUE_MAX), c.ok ? 1 : 0, c.note.slice(0, 600), c.fired ? 1 : 0);
  db.prepare('delete from browser_watch_checks where watch = ? and rowid not in (select rowid from browser_watch_checks where watch = ? order by at desc, rowid desc limit ?)').run(id, id, WATCH_LOG);
}

/** A watch's log, the newest first. */
export const checksOf = (db: DB, id: string): WatchCheck[] =>
  (db.prepare('select at, value, ok, note, fired from browser_watch_checks where watch = ? order by at desc, rowid desc').all(id) as { at: number; value: string; ok: number; note: string; fired: number }[]).map((r) => ({
    at: r.at,
    value: r.value,
    ok: !!r.ok,
    note: r.note,
    fired: !!r.fired,
  }));
