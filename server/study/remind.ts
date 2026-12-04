// The reminder: at most one note a day, at your hour, when cards are waiting. Off until it is switched on (Settings →
// Notifications → Cards to review). It carries a count and no card's words, goes to your phone (Web Push) and the desktop
// app's notifications, and opens the Study page. The rules, in the order they are checked: it is on; it is your hour; none went
// today; at least REMIND_LEAST cards are due or new; nothing was reviewed today. A fake clock tests them (study-test.ts).
import { REMIND_LEAST, STUDY_PATH } from '../../shared/study.ts';
import type { NotifyEvent } from '../../shared/types.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import { tellDesktop } from '../desktop.ts';
import { appWords } from '../language/index.ts';
import type { Push } from '../push.ts';
import { userTimezone } from '../userPrefs.ts';
import { dayOf, hourOf, queue, studySettings } from './store.ts';

export const REMINDED_KEY = 'study.reminded';
const ONE = 'There is 1 card to review';
const MANY = 'There are {0} cards to review';
export const STUDY_TITLE = 'Study';

/** The note's sentence for a count of cards, in the app's own words. */
export function reminderBody(count: number, tr: (s: string) => string = (s) => s): string {
  return count === 1 ? tr(ONE) : tr(MANY).replace('{0}', String(count));
}

export type Reminded = 'sent' | 'off' | 'not-the-hour' | 'sent-today' | 'few' | 'reviewed';

export interface RemindEnv {
  db: DB;
  now(): number;
  /** Tells the person: `count` cards wait. */
  send(count: number): Promise<void> | void;
}

/** One look at whether the note goes now (the timer calls it every hour). Says what it did, or why not. */
export async function remindTick(env: RemindEnv): Promise<Reminded> {
  const { db } = env;
  const s = studySettings(db);
  if (!s.remind) return 'off';
  const now = env.now();
  const tz = userTimezone(db);
  if (hourOf(now, tz) !== s.hour) return 'not-the-hour';
  const today = dayOf(now, tz);
  if (kvGet(db, REMINDED_KEY) === today) return 'sent-today';
  const q = queue(db, { now });
  if (q.today > 0) return 'reviewed';
  const waiting = q.due + q.fresh;
  if (waiting < REMIND_LEAST) return 'few';
  kvSet(db, REMINDED_KEY, today);
  await env.send(waiting);
  return 'sent';
}

/** Sends the note for real: Web Push to the devices, and a notification in the desktop app. Not to the pages or the chat apps. */
export function sendReminder(db: DB, push: Pick<Push, 'send'> | undefined, count: number): Promise<unknown> {
  const tr = appWords(db);
  const title = tr(STUDY_TITLE);
  const body = reminderBody(count, tr);
  const n: NotifyEvent = { key: 'study:due', kind: 'study', title, body, agent: 'claude', at: Date.now(), url: STUDY_PATH, ownWords: true };
  tellDesktop({ type: 'notice', n, title, body, path: STUDY_PATH });
  return push?.send({ key: n.key, kind: n.kind, title, body, url: STUDY_PATH, api: '' }) ?? Promise.resolve();
}

/** The hourly look, started with the server; it does not keep it alive. */
export function startReminders(db: DB, push: Pick<Push, 'send'> | undefined, every = 3_600_000): () => void {
  const env: RemindEnv = { db, now: Date.now, send: (count) => void sendReminder(db, push, count).catch(() => {}) };
  const timer = setInterval(() => void remindTick(env).catch(() => {}), every);
  timer.unref();
  return () => clearInterval(timer);
}
