// The Study page's own tables, in the app's database: decks, cards (with FSRS's state, fsrs.ts) and the log of every
// review. Not memory notes, wiki articles or knowledge documents, and agents are refused /api/study/ (what you study shows
// what you read). Scheduling happens here, on the server, so a computer and a phone share it.
import crypto from 'node:crypto';
import { highlightKey } from '../../shared/highlights.ts';
import { CARD_BACK_MAX, CARD_FRONT_MAX, CARD_QUOTE_MAX, CARDS_PER_ADD, DECK_TITLE_MAX, isCardKind, NEW_PER_DAY_MAX, type NewCard, type StudyCard, type StudyDeck, type StudyQueue, type StudySettings } from '../../shared/study.ts';
import { HttpError } from '../auth.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import { spaceById } from '../spaces/index.ts';
import { userTimezone } from '../userPrefs.ts';
import { isGrade, review, type Grade, type Schedule, type State } from './fsrs.ts';

export const DEFAULT_NEW_PER_DAY = 10;
export const DEFAULT_HOUR = 9;
/** The most cards a queue shows at once. */
export const QUEUE_LIMIT = 200;

export function createStudyTables(db: DB) {
  db.exec(`create table if not exists study_decks (id text primary key, title text not null, project text, created_at integer not null)`);
  db.exec(`create table if not exists study_cards (
    id text primary key, deck text not null, kind text not null, front text not null, back text not null, front_key text not null,
    source_url text not null default '', source_key text not null default '', source_title text not null default '',
    quote text not null default '', prefix text not null default '', suffix text not null default '', start_s integer,
    due integer not null, stability real not null default 0, difficulty real not null default 0, elapsed_days integer not null default 0,
    scheduled_days integer not null default 0, reps integer not null default 0, lapses integer not null default 0,
    learning_steps integer not null default 0, state integer not null default 0, last_review integer, created_at integer not null)`);
  db.exec('create index if not exists study_cards_deck on study_cards (deck, due)');
  db.exec('create index if not exists study_cards_due on study_cards (state, due)');
  db.exec('create table if not exists study_reviews (card text not null, at integer not null, grade integer not null, elapsed_days integer not null, state integer not null)');
  db.exec('create index if not exists study_reviews_at on study_reviews (at)');
  db.exec('create index if not exists study_reviews_card on study_reviews (card, at)');
}

// ---- settings ---------------------------------------------------------------------------------------------------------

const K_NEW = 'study.newPerDay';
const K_REMIND = 'study.remind';
const K_HOUR = 'study.hour';

export function studySettings(db: DB): StudySettings {
  const n = Number(kvGet(db, K_NEW));
  const h = Number(kvGet(db, K_HOUR));
  return {
    newPerDay: Number.isInteger(n) && n >= 0 && n <= NEW_PER_DAY_MAX && kvGet(db, K_NEW) !== undefined ? n : DEFAULT_NEW_PER_DAY,
    remind: kvGet(db, K_REMIND) === '1',
    hour: Number.isInteger(h) && h >= 0 && h <= 23 && kvGet(db, K_HOUR) !== undefined ? h : DEFAULT_HOUR,
  };
}

export function setStudySettings(db: DB, patch: Record<string, unknown>): StudySettings {
  if (patch.newPerDay !== undefined) {
    const n = patch.newPerDay;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > NEW_PER_DAY_MAX) throw new HttpError(400, `newPerDay should be a whole number from 0 to ${NEW_PER_DAY_MAX}`);
    kvSet(db, K_NEW, String(n));
  }
  if (patch.remind !== undefined) {
    if (typeof patch.remind !== 'boolean') throw new HttpError(400, 'remind should be true or false');
    kvSet(db, K_REMIND, patch.remind ? '1' : '0');
  }
  if (patch.hour !== undefined) {
    const h = patch.hour;
    if (typeof h !== 'number' || !Number.isInteger(h) || h < 0 || h > 23) throw new HttpError(400, 'hour should be a whole number from 0 to 23');
    kvSet(db, K_HOUR, String(h));
  }
  return studySettings(db);
}

// ---- days -------------------------------------------------------------------------------------------------------------

/** The date (YYYY-MM-DD) a time falls on in a time zone. */
export function dayOf(at: number, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

/** The hour (0 to 23) a time falls on in a time zone. */
export function hourOf(at: number, tz: string): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(at)) % 24;
}

// ---- rows -------------------------------------------------------------------------------------------------------------

interface CardRow {
  id: string;
  deck: string;
  kind: string;
  front: string;
  back: string;
  source_url: string;
  source_title: string;
  quote: string;
  prefix: string;
  suffix: string;
  start_s: number | null;
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  learning_steps: number;
  state: number;
  last_review: number | null;
  created_at: number;
  deck_title?: string;
}

const CARD_SELECT = 'select c.*, d.title as deck_title from study_cards c join study_decks d on d.id = c.deck';

const cardOf = (r: CardRow): StudyCard => ({
  id: r.id,
  deck: r.deck,
  deckTitle: r.deck_title ?? '',
  kind: isCardKind(r.kind) ? r.kind : 'qa',
  front: r.front,
  back: r.back,
  url: r.source_url,
  title: r.source_title,
  quote: r.quote,
  prefix: r.prefix,
  suffix: r.suffix,
  startS: r.start_s,
  state: r.state as State,
  due: r.due,
  reps: r.reps,
  lapses: r.lapses,
  created: r.created_at,
});

const scheduleOf = (r: CardRow): Schedule => ({
  due: r.due,
  stability: r.stability,
  difficulty: r.difficulty,
  elapsedDays: r.elapsed_days,
  scheduledDays: r.scheduled_days,
  reps: r.reps,
  lapses: r.lapses,
  learningSteps: r.learning_steps,
  state: r.state as State,
  lastReview: r.last_review,
});

/** A front as it is compared for a duplicate: case, spacing and the marks round it set aside. */
export const frontKey = (front: string): string =>
  String(front ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

// ---- decks ------------------------------------------------------------------------------------------------------------

const cleanTitle = (t: unknown): string => {
  const s = typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, DECK_TITLE_MAX) : '';
  if (!s) throw new HttpError(400, 'Give the deck a name');
  return s;
};

function cleanProject(db: DB, p: unknown): string | null {
  if (p === undefined || p === null || p === '') return null;
  if (typeof p !== 'string') throw new HttpError(400, 'project should be a project’s id, or null');
  if (!spaceById(db, p)) throw new HttpError(404, 'No such project');
  return p;
}

export function createDeck(db: DB, o: { title: unknown; project?: unknown }, now = Date.now()): StudyDeck {
  const title = cleanTitle(o.title);
  const project = cleanProject(db, o.project);
  const id = crypto.randomUUID();
  db.prepare('insert into study_decks (id, title, project, created_at) values (?, ?, ?, ?)').run(id, title, project, now);
  return deckView(db, id, now)!;
}

export function renameDeck(db: DB, id: string, patch: { title?: unknown; project?: unknown }, now = Date.now()): StudyDeck | null {
  if (!getDeck(db, id)) return null;
  if (patch.title !== undefined) db.prepare('update study_decks set title = ? where id = ?').run(cleanTitle(patch.title), id);
  if (patch.project !== undefined) db.prepare('update study_decks set project = ? where id = ?').run(cleanProject(db, patch.project), id);
  return deckView(db, id, now);
}

/** A deck and its cards and their log go. */
export function removeDeck(db: DB, id: string): boolean {
  const run = db.transaction(() => {
    db.prepare('delete from study_reviews where card in (select id from study_cards where deck = ?)').run(id);
    db.prepare('delete from study_cards where deck = ?').run(id);
    return db.prepare('delete from study_decks where id = ?').run(id).changes > 0;
  });
  return run();
}

interface DeckRow {
  id: string;
  title: string;
  project: string | null;
  created_at: number;
}
export const getDeck = (db: DB, id: string): DeckRow | undefined => db.prepare('select * from study_decks where id = ?').get(id) as DeckRow | undefined;

function deckView(db: DB, id: string, now: number): StudyDeck | null {
  const d = getDeck(db, id);
  if (!d) return null;
  return decksWith(db, [d], now)[0];
}

/** Decks by the card most recently added to them, newest first. */
export function listDecks(db: DB, now = Date.now()): StudyDeck[] {
  const rows = db.prepare('select * from study_decks order by created_at desc').all() as DeckRow[];
  return decksWith(db, rows, now);
}

function decksWith(db: DB, rows: DeckRow[], now: number): StudyDeck[] {
  const counts = new Map<string, { cards: number; due: number; fresh: number }>();
  for (const r of db
    .prepare('select deck, count(*) as cards, sum(case when state != 0 and due <= ? then 1 else 0 end) as due, sum(case when state = 0 then 1 else 0 end) as fresh from study_cards group by deck')
    .all(now) as { deck: string; cards: number; due: number; fresh: number }[])
    counts.set(r.deck, { cards: r.cards, due: r.due ?? 0, fresh: r.fresh ?? 0 });
  return rows.map((d) => {
    const c = counts.get(d.id) ?? { cards: 0, due: 0, fresh: 0 };
    return { id: d.id, title: d.title, project: d.project, created: d.created_at, cards: c.cards, due: c.due, fresh: c.fresh };
  });
}

// ---- cards ------------------------------------------------------------------------------------------------------------

const clip = (s: unknown, max: number) => (typeof s === 'string' ? s.trim().slice(0, max) : '');

/** Why a card cannot be kept, or null. */
function cardProblem(c: NewCard): string | null {
  if (!c || typeof c !== 'object') return 'a card is an object';
  if (!isCardKind(c.kind)) return 'kind should be qa or cloze';
  if (!clip(c.front, CARD_FRONT_MAX)) return 'a card needs its front';
  if (!clip(c.back, CARD_BACK_MAX)) return 'a card needs its back';
  return null;
}

/**
 * Adds cards to a deck, each due now. A front the deck has already (apart from case and spacing) is skipped, and so is one
 * the request holds twice. Says how many were added and how many skipped.
 */
export function addCards(db: DB, deck: string, cards: NewCard[], now = Date.now()): { added: StudyCard[]; skipped: number } {
  if (!getDeck(db, deck)) throw new HttpError(404, 'No such deck');
  if (!Array.isArray(cards) || !cards.length) throw new HttpError(400, 'Send the cards to add');
  if (cards.length > CARDS_PER_ADD) throw new HttpError(400, `At most ${CARDS_PER_ADD} cards at a time`);
  for (const c of cards) {
    const why = cardProblem(c);
    if (why) throw new HttpError(400, why);
  }
  const have = new Set((db.prepare('select front_key from study_cards where deck = ?').all(deck) as { front_key: string }[]).map((r) => r.front_key));
  const insert = db.prepare(
    `insert into study_cards (id, deck, kind, front, back, front_key, source_url, source_key, source_title, quote, prefix, suffix, start_s, due, created_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const ids: string[] = [];
  let skipped = 0;
  db.transaction(() => {
    for (const c of cards) {
      const front = clip(c.front, CARD_FRONT_MAX);
      const key = frontKey(front);
      if (have.has(key)) {
        skipped++;
        continue;
      }
      have.add(key);
      const url = pageAddress(c.url);
      const id = crypto.randomUUID();
      const start = typeof c.startS === 'number' && Number.isFinite(c.startS) && c.startS >= 0 ? Math.floor(c.startS) : null;
      insert.run(id, deck, c.kind, front, clip(c.back, CARD_BACK_MAX), key, url, (url && highlightKey(url)) || '', clip(c.title, 300), clip(c.quote, CARD_QUOTE_MAX), clip(c.prefix, 80), clip(c.suffix, 80), start, now, now);
      ids.push(id);
    }
  })();
  const added = ids.map((id) => getCard(db, id)!);
  return { added, skipped };
}

/** A page's address as it is kept: a web address without its #fragment, else nothing. */
function pageAddress(url: unknown): string {
  if (typeof url !== 'string' || !url || url.length > 4000) return '';
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    u.hash = '';
    return u.href;
  } catch {
    return '';
  }
}

export function getCard(db: DB, id: string): StudyCard | null {
  const r = db.prepare(`${CARD_SELECT} where c.id = ?`).get(id) as CardRow | undefined;
  return r ? cardOf(r) : null;
}

export function listCards(db: DB, o: { deck: string; q?: string; limit?: number; offset?: number }): { cards: StudyCard[]; total: number } {
  if (!getDeck(db, o.deck)) throw new HttpError(404, 'No such deck');
  const q = (o.q ?? '').trim().toLowerCase();
  const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  const where = q ? `where c.deck = ? and (lower(c.front) like ? escape '\\' or lower(c.back) like ? escape '\\')` : 'where c.deck = ?';
  const args = q ? [o.deck, like, like] : [o.deck];
  const total = (db.prepare(`select count(*) as n from study_cards c ${where}`).get(...args) as { n: number }).n;
  const limit = Math.min(Math.max(1, Math.floor(o.limit ?? 100)), 500);
  const offset = Math.max(0, Math.floor(o.offset ?? 0));
  const rows = db.prepare(`${CARD_SELECT} ${where} order by c.created_at desc, c.rowid desc limit ? offset ?`).all(...args, limit, offset) as CardRow[];
  return { cards: rows.map(cardOf), total };
}

/** Edits a card's words (its schedule is not touched). */
export function editCard(db: DB, id: string, patch: { front?: unknown; back?: unknown }): StudyCard | null {
  const r = db.prepare('select * from study_cards where id = ?').get(id) as CardRow | undefined;
  if (!r) return null;
  const front = patch.front === undefined ? r.front : clip(patch.front, CARD_FRONT_MAX);
  const back = patch.back === undefined ? r.back : clip(patch.back, CARD_BACK_MAX);
  if (!front || !back) throw new HttpError(400, 'A card needs its front and its back');
  const key = frontKey(front);
  if (key !== frontKey(r.front) && db.prepare('select 1 from study_cards where deck = ? and front_key = ? and id != ?').get(r.deck, key, id)) throw new HttpError(409, 'The deck has a card with that front already');
  db.prepare('update study_cards set front = ?, back = ?, front_key = ? where id = ?').run(front, back, key, id);
  return getCard(db, id);
}

export function removeCard(db: DB, id: string): boolean {
  return db.transaction(() => {
    db.prepare('delete from study_reviews where card = ?').run(id);
    return db.prepare('delete from study_cards where id = ?').run(id).changes > 0;
  })();
}

// ---- reviewing --------------------------------------------------------------------------------------------------------

/** New cards seen for the first time today (in your time zone), by the log. */
export function introducedToday(db: DB, now: number, tz: string): number {
  const today = dayOf(now, tz);
  const rows = db.prepare('select at from study_reviews where state = 0 and at >= ?').all(now - 36 * 3_600_000) as { at: number }[];
  return rows.filter((r) => dayOf(r.at, tz) === today).length;
}

/** Cards reviewed today. */
export function reviewedToday(db: DB, now: number, tz: string): number {
  const today = dayOf(now, tz);
  const rows = db.prepare('select at from study_reviews where at >= ?').all(now - 36 * 3_600_000) as { at: number }[];
  return rows.filter((r) => dayOf(r.at, tz) === today).length;
}

/**
 * What is to be reviewed (of one deck, or all): the cards due now, the oldest first, then new ones, oldest first, up to what
 * is left of the day's limit of new cards.
 */
export function queue(db: DB, o: { deck?: string; limit?: number; now?: number } = {}): StudyQueue {
  const now = o.now ?? Date.now();
  const tz = userTimezone(db);
  const limit = Math.min(Math.max(1, Math.floor(o.limit ?? QUEUE_LIMIT)), QUEUE_LIMIT);
  const deck = o.deck ? 'and c.deck = ?' : '';
  const dargs = o.deck ? [o.deck] : [];
  if (o.deck && !getDeck(db, o.deck)) throw new HttpError(404, 'No such deck');
  const due = db.prepare(`${CARD_SELECT} where c.state != 0 and c.due <= ? ${deck} order by c.due, c.rowid limit ?`).all(now, ...dargs, limit) as CardRow[];
  const dueCount = (db.prepare(`select count(*) as n from study_cards c where c.state != 0 and c.due <= ? ${deck}`).get(now, ...dargs) as { n: number }).n;
  const left = Math.max(0, studySettings(db).newPerDay - introducedToday(db, now, tz));
  const freshCount = Math.min(left, (db.prepare(`select count(*) as n from study_cards c where c.state = 0 ${deck}`).get(...dargs) as { n: number }).n);
  const fresh = freshCount && limit > due.length ? (db.prepare(`${CARD_SELECT} where c.state = 0 ${deck} order by c.created_at, c.rowid limit ?`).all(...dargs, Math.min(freshCount, limit - due.length)) as CardRow[]) : [];
  const next = db.prepare(`select min(c.due) as at from study_cards c where c.state != 0 and c.due > ? ${deck}`).get(now, ...dargs) as { at: number | null };
  return { cards: [...due, ...fresh].map(cardOf), due: dueCount, fresh: freshCount, today: reviewedToday(db, now, tz), next: next.at };
}

/** How many cards are due now, over every deck (new ones are not counted: they are not due). */
export function dueCount(db: DB, now = Date.now()): number {
  return (db.prepare('select count(*) as n from study_cards where state != 0 and due <= ?').get(now) as { n: number }).n;
}

/** Reviews a card: its new schedule and a row in the log (with the state it was in). */
export function reviewCard(db: DB, id: string, grade: unknown, now = Date.now()): StudyCard {
  if (!isGrade(grade)) throw new HttpError(400, 'grade should be 1 (Again), 2 (Hard), 3 (Good) or 4 (Easy)');
  const row = db.prepare('select * from study_cards where id = ?').get(id) as CardRow | undefined;
  if (!row) throw new HttpError(404, 'No such card');
  const before = scheduleOf(row);
  const next = review(before, grade as Grade, now);
  db.transaction(() => {
    db.prepare(
      `update study_cards set due = ?, stability = ?, difficulty = ?, elapsed_days = ?, scheduled_days = ?, reps = ?, lapses = ?, learning_steps = ?, state = ?, last_review = ? where id = ?`,
    ).run(next.due, next.stability, next.difficulty, next.elapsedDays, next.scheduledDays, next.reps, next.lapses, next.learningSteps, next.state, next.lastReview, id);
    db.prepare('insert into study_reviews (card, at, grade, elapsed_days, state) values (?, ?, ?, ?, ?)').run(id, now, grade, next.elapsedDays, before.state);
  })();
  return getCard(db, id)!;
}

/** The rows of a card's log, oldest first. */
export const reviewLog = (db: DB, id: string): { at: number; grade: number; elapsedDays: number; state: number }[] =>
  (db.prepare('select at, grade, elapsed_days as elapsedDays, state from study_reviews where card = ? order by at, rowid').all(id) as { at: number; grade: number; elapsedDays: number; state: number }[]);

/** The schedule of a card by its id, as FSRS keeps it (for a test). */
export const scheduleOfCard = (db: DB, id: string): Schedule | null => {
  const r = db.prepare('select * from study_cards where id = ?').get(id) as CardRow | undefined;
  return r ? scheduleOf(r) : null;
};
