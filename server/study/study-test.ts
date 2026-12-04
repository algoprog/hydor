// Study: decks and cards, FSRS on the server, the day's limit of new cards, the log of reviews, the reminder with a fake
// clock, and the routes (agents refused). The scheduler itself is held to ts-fsrs in fsrs-test.ts.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/study/study-test.ts
//   DATA_DIR=/tmp/hydor-test-study node dist/dev/study-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import { HttpError } from '../auth.ts';
import { kvSet, openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { ruleFor } from '../guide/api.ts';
import { NOTICE_VERB, noticeLine, noticeText } from '../../shared/notice.ts';
import { LEARNING, RELEARNING, REVIEW } from './fsrs.ts';
import { reminderBody, remindTick, REMINDED_KEY, type RemindEnv } from './remind.ts';
import { setCardOpener } from './open.ts';
import { studyRoutes } from './routes.ts';
import { addCards, createDeck, createStudyTables, dueCount, editCard, frontKey, getCard, listCards, listDecks, queue, removeCard, removeDeck, renameDeck, reviewCard, reviewLog, scheduleOfCard, setStudySettings, studySettings } from './store.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
let passed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
    process.exitCode = 1;
  }
};

fs.mkdirSync(process.env.DATA_DIR!, { recursive: true });
const fresh = () => {
  const db = openDb(path.join(process.env.DATA_DIR!, `study-${process.pid}-${Math.random().toString(36).slice(2)}.db`), { cacheMb: 8 });
  createStudyTables(db);
  kvSet(db, 'user.tz', 'UTC');
  return db;
};
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 5, 10, 8, 0, 0);
const card = (i: number) => ({ kind: 'qa' as const, front: `What is fact ${i}?`, back: `Fact ${i}`, url: 'https://example.com/a#x', title: 'A page', quote: `fact ${i} is here`, prefix: 'before ', suffix: ' after' });

await check('a new card is due now; Good moves it forward and logs a row, Again sends it back with a lapse, and intervals grow with Good', () => {
  const db = fresh();
  const deck = createDeck(db, { title: 'Tides' }, T0);
  const { added } = addCards(db, deck.id, [card(1)], T0);
  assert.equal(added.length, 1);
  assert.equal(added[0].state, 0);
  assert.equal(added[0].due, T0, 'a new card is due now');
  assert.equal(queue(db, { now: T0 }).cards[0].id, added[0].id);
  let c = reviewCard(db, added[0].id, 3, T0);
  assert.equal(c.state, LEARNING);
  assert.equal(c.due, T0 + 10 * MIN, 'the next step is ten minutes on');
  assert.deepEqual(queue(db, { now: T0 + MIN }).cards.map((x) => x.id), [], 'not due yet');
  c = reviewCard(db, c.id, 3, T0 + 10 * MIN);
  assert.equal(c.state, REVIEW);
  const days: number[] = [];
  let at = c.due;
  for (let i = 0; i < 5; i++) {
    const before = scheduleOfCard(db, c.id)!;
    c = reviewCard(db, c.id, 3, at);
    const s = scheduleOfCard(db, c.id)!;
    days.push(s.scheduledDays);
    assert.ok(s.stability > before.stability, 'stability grows');
    at = c.due;
  }
  assert.ok(days.every((d, i) => i === 0 || d > days[i - 1]), `intervals grow: ${days}`);
  const grown = scheduleOfCard(db, c.id)!;
  const lapsed = reviewCard(db, c.id, 1, at);
  assert.equal(lapsed.state, RELEARNING);
  const s = scheduleOfCard(db, c.id)!;
  assert.equal(s.lapses, 1);
  assert.ok(s.stability < grown.stability, 'a lapse lowers stability');
  assert.equal(lapsed.due, at + 10 * MIN);
  assert.equal(reviewLog(db, c.id).length, 2 + 5 + 1, 'each answer logs a row');
  assert.deepEqual(reviewLog(db, c.id).slice(0, 2).map((r) => [r.grade, r.state]), [[3, 0], [3, 1]], 'a row says the state the card was in');
  assert.throws(() => reviewCard(db, c.id, 5, at), (e) => e instanceof HttpError && e.status === 400);
  assert.throws(() => reviewCard(db, 'nope', 3, at), (e) => e instanceof HttpError && e.status === 404);
});

await check('the new-card limit holds for the day and starts over the next', () => {
  const db = fresh();
  const deck = createDeck(db, { title: 'Many' }, T0);
  addCards(db, deck.id, Array.from({ length: 8 }, (_, i) => card(i)), T0);
  assert.equal(studySettings(db).newPerDay, 10, 'ten at first');
  setStudySettings(db, { newPerDay: 3 });
  let q = queue(db, { now: T0 });
  assert.equal(q.cards.length, 3);
  assert.equal(q.fresh, 3);
  for (const c of q.cards) reviewCard(db, c.id, 3, T0 + HOUR);
  q = queue(db, { now: T0 + 2 * HOUR });
  assert.equal(q.fresh, 0, 'the day’s three are seen');
  assert.ok(q.cards.every((c) => c.state !== 0), 'no new card past the limit');
  assert.equal(q.today, 3);
  // The day after (UTC here): three more, and the three seen are due in ten minutes' time, long past.
  q = queue(db, { now: T0 + DAY });
  assert.equal(q.cards.filter((c) => c.state === 0).length, 3);
  assert.equal(q.due, 3);
  assert.equal(q.today, 0);
  // A limit of 0 shows none.
  setStudySettings(db, { newPerDay: 0 });
  assert.equal(queue(db, { now: T0 + 5 * DAY }).cards.filter((c) => c.state === 0).length, 0);
  assert.throws(() => setStudySettings(db, { newPerDay: -1 }), HttpError);
  assert.throws(() => setStudySettings(db, { hour: 24 }), HttpError);
});

await check('the queue puts due cards first, the oldest first, then new ones, and can be of one deck', () => {
  const db = fresh();
  const a = createDeck(db, { title: 'A' }, T0);
  const b = createDeck(db, { title: 'B' }, T0 + 1);
  const ca = addCards(db, a.id, [card(1), card(2)], T0).added;
  const cb = addCards(db, b.id, [card(3)], T0).added;
  reviewCard(db, ca[0].id, 3, T0);
  reviewCard(db, cb[0].id, 4, T0 + MIN);
  const q = queue(db, { now: T0 + 30 * DAY });
  assert.deepEqual(q.cards.map((c) => c.id), [ca[0].id, cb[0].id, ca[1].id], 'due ones by due time, then the new');
  assert.equal(queue(db, { deck: b.id, now: T0 + 30 * DAY }).cards.length, 1);
  assert.equal(dueCount(db, T0 + 30 * DAY), 2);
  assert.equal(queue(db, { now: T0 }).next, T0 + 10 * MIN, 'when the next not-due card is due');
  assert.deepEqual(queue(db, { now: T0 + HOUR }).cards.map((c) => c.id), [ca[0].id, ca[1].id], 'the card on a step is due again after ten minutes, ahead of the new');
  assert.throws(() => queue(db, { deck: 'nope' }), (e) => e instanceof HttpError && e.status === 404);
});

await check('a front the deck has already is skipped, also when the request holds it twice; edits and deletes', () => {
  const db = fresh();
  const deck = createDeck(db, { title: 'D' }, T0);
  const other = createDeck(db, { title: 'E' }, T0);
  let r = addCards(db, deck.id, [card(1), card(2), { ...card(1), front: '  what is FACT 1 ?? ' }], T0);
  assert.equal(r.added.length, 2);
  assert.equal(r.skipped, 1);
  r = addCards(db, deck.id, [card(1), card(3)], T0);
  assert.equal(r.added.length, 1);
  assert.equal(r.skipped, 1);
  assert.equal(addCards(db, other.id, [card(1)], T0).added.length, 1, 'another deck may hold it');
  assert.equal(frontKey('What is  fact 1?'), frontKey('what is fact 1'));
  const c = listCards(db, { deck: deck.id }).cards[0];
  assert.equal(listCards(db, { deck: deck.id }).total, 3);
  assert.equal(editCard(db, c.id, { back: 'A new back' })!.back, 'A new back');
  assert.throws(() => editCard(db, c.id, { front: 'What is fact 1?' }), (e) => e instanceof HttpError && e.status === 409 || c.front === 'What is fact 1?');
  assert.throws(() => editCard(db, c.id, { front: '   ' }), HttpError);
  assert.equal(listCards(db, { deck: deck.id, q: 'FACT 2' }).total, 1);
  reviewCard(db, c.id, 3, T0);
  assert.equal(removeCard(db, c.id), true);
  assert.equal(reviewLog(db, c.id).length, 0, 'the log goes with the card');
  assert.equal(removeCard(db, c.id), false);
  assert.throws(() => addCards(db, 'nope', [card(1)]), (e) => e instanceof HttpError && e.status === 404);
  assert.throws(() => addCards(db, deck.id, [{ kind: 'qa', front: 'x', back: '' }]), (e) => e instanceof HttpError && e.status === 400);
  assert.throws(() => addCards(db, deck.id, [{ kind: 'nope' as 'qa', front: 'x', back: 'y' }]), HttpError);
  const kept = addCards(db, deck.id, [{ kind: 'qa', front: 'Q', back: 'A', url: 'javascript:alert(1)', startS: 75.9 }], T0).added[0];
  assert.equal(kept.url, '', 'only web addresses are kept');
  assert.equal(kept.startS, 75);
  assert.equal(getCard(db, kept.id)!.url, '');
});

await check('decks are renamed, given a project, counted and deleted with their cards', () => {
  const db = fresh();
  const deck = createDeck(db, { title: '  Biology   notes ' }, T0);
  assert.equal(deck.title, 'Biology notes');
  assert.throws(() => createDeck(db, { title: '  ' }), (e) => e instanceof HttpError && e.status === 400);
  assert.throws(() => createDeck(db, { title: 'X', project: 'no-such-project' }), (e) => e instanceof HttpError && e.status === 404);
  assert.equal(renameDeck(db, deck.id, { title: 'Bio' }, T0)!.title, 'Bio');
  assert.equal(renameDeck(db, 'nope', { title: 'x' }), null);
  const cs = addCards(db, deck.id, [card(1), card(2)], T0).added;
  reviewCard(db, cs[0].id, 3, T0);
  const d = listDecks(db, T0 + DAY)[0];
  assert.deepEqual([d.cards, d.due, d.fresh], [2, 1, 1]);
  assert.equal(removeDeck(db, deck.id), true);
  assert.equal(listDecks(db).length, 0);
  assert.equal((db.prepare('select count(*) as n from study_cards').get() as { n: number }).n, 0);
  assert.equal((db.prepare('select count(*) as n from study_reviews').get() as { n: number }).n, 0);
  assert.equal(removeDeck(db, deck.id), false);
});

await check('the reminder: at your hour, once a day, never when nothing waits, fewer than five cards wait or you reviewed today (a fake clock)', async () => {
  const db = fresh();
  const deck = createDeck(db, { title: 'R' }, T0);
  let now = Date.UTC(2026, 5, 10, 9, 5, 0);
  const sent: number[] = [];
  const env: RemindEnv = { db, now: () => now, send: (n) => void sent.push(n) };
  assert.equal(await remindTick(env), 'off', 'off at first');
  setStudySettings(db, { remind: true });
  assert.equal(await remindTick(env), 'few', 'no cards');
  addCards(db, deck.id, [card(1), card(2), card(3), card(4)], T0);
  assert.equal(await remindTick(env), 'few', 'four is under the floor of five');
  addCards(db, deck.id, [card(5), card(6)], T0);
  now = Date.UTC(2026, 5, 10, 8, 59, 0);
  assert.equal(await remindTick(env), 'not-the-hour');
  now = Date.UTC(2026, 5, 10, 9, 59, 0);
  assert.equal(await remindTick(env), 'sent');
  assert.deepEqual(sent, [6], 'it carries a count');
  now = Date.UTC(2026, 5, 10, 9, 59, 30);
  assert.equal(await remindTick(env), 'sent-today', 'once a day');
  assert.equal(sent.length, 1);
  // The next day: a review earlier that day silences it.
  now = Date.UTC(2026, 5, 11, 7, 0, 0);
  reviewCard(db, queue(db, { now }).cards[0].id, 3, now);
  now = Date.UTC(2026, 5, 11, 9, 1, 0);
  assert.equal(await remindTick(env), 'reviewed');
  // The day after, with what is due: it goes again. A different hour is honoured, in the person's time zone.
  now = Date.UTC(2026, 5, 12, 9, 1, 0);
  assert.equal(await remindTick(env), 'sent');
  setStudySettings(db, { hour: 21 });
  kvSet(db, 'user.tz', 'Asia/Tokyo');
  now = Date.UTC(2026, 5, 13, 12, 0, 0);
  assert.equal(await remindTick(env), 'sent', '12:00 UTC is 21:00 in Tokyo');
  assert.equal(sent.length, 3);
  assert.equal((db.prepare('select v from kv where k = ?').get(REMINDED_KEY) as { v: string }).v, '2026-06-13');
  assert.equal(reminderBody(1), 'There is 1 card to review');
  assert.equal(reminderBody(7), 'There are 7 cards to review');
});

await check('a study notice stands alone, with its count, and names its kind', () => {
  assert.equal(NOTICE_VERB.study, 'Cards to review');
  assert.deepEqual(noticeLine({ kind: 'study', body: 'There are 7 cards to review' }), { status: 'There are 7 cards to review' });
  assert.deepEqual(noticeText({ key: 'study:due', kind: 'study', title: 'Study', body: 'There are 7 cards to review', agent: 'claude', at: 0 }), { title: 'Study', body: 'There are 7 cards to review' });
});

await check('the routes: decks, cards, the queue, reviews and settings, bad input 400, no such thing 404, agents refused', async () => {
  const db = fresh();
  const app = Fastify();
  app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
  const told: unknown[] = [];
  const d = { app, db, broadcast: (e: unknown) => void told.push(e) } as unknown as Deps;
  studyRoutes(d);
  await app.ready();
  const call = async (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: object) => {
    const r = await app.inject({ method, url, payload });
    return { status: r.statusCode, body: r.body ? r.json() : undefined };
  };
  assert.equal((await call('POST', '/api/study/decks', {})).status, 400);
  const deck = (await call('POST', '/api/study/decks', { title: 'Tides' })).body.deck;
  assert.equal(deck.title, 'Tides');
  assert.equal((await call('PATCH', `/api/study/decks/${deck.id}`, {})).status, 400);
  assert.equal((await call('PATCH', `/api/study/decks/${deck.id}`, { title: 'Tides and moons' })).body.deck.title, 'Tides and moons');
  assert.equal((await call('PATCH', '/api/study/decks/nope', { title: 'x' })).status, 404);
  assert.equal((await call('POST', `/api/study/decks/${deck.id}/cards`, { cards: [] })).status, 400);
  const add = (await call('POST', `/api/study/decks/${deck.id}/cards`, { cards: [card(1), card(2), card(1)] })).body;
  assert.deepEqual([add.added, add.skipped], [2, 1]);
  assert.equal((await call('GET', '/api/study/decks?site=www.example.com')).body.last, deck.id, 'the deck last used for this site');
  assert.equal((await call('GET', '/api/study/decks?site=other.org')).body.last, null);
  const cards = (await call('GET', `/api/study/decks/${deck.id}/cards`)).body;
  assert.equal(cards.total, 2);
  const q = (await call('GET', '/api/study/queue')).body;
  assert.equal(q.cards.length, 2);
  assert.equal((await call('POST', `/api/study/cards/${q.cards[0].id}/review`, { grade: 9 })).status, 400);
  const rev = await call('POST', `/api/study/cards/${q.cards[0].id}/review`, { grade: 3 });
  assert.equal(rev.body.card.state, LEARNING);
  assert.equal((await call('GET', '/api/study/queue')).body.today, 1);
  assert.equal((await call('PATCH', `/api/study/cards/${q.cards[1].id}`, { back: 'Edited' })).body.card.back, 'Edited');
  assert.equal((await call('PATCH', '/api/study/cards/nope', { back: 'x' })).status, 404);
  assert.equal((await call('GET', '/api/study/settings')).body.remind, false);
  assert.equal((await call('PUT', '/api/study/settings', { remind: true, hour: 7, newPerDay: 5 })).body.hour, 7);
  assert.equal((await call('PUT', '/api/study/settings', { remind: 'yes' })).status, 400);
  assert.equal((await call('POST', `/api/study/cards/${q.cards[1].id}/open`)).status, 409, 'the page opens only in the desktop app, which is not here');
  let opened: unknown;
  setCardOpener(async (url, words) => ((opened = [url, words.quote]), true));
  assert.deepEqual((await call('POST', `/api/study/cards/${q.cards[1].id}/open`)).body, { opened: true, marked: true });
  assert.deepEqual(opened, ['https://example.com/a', 'fact 2 is here']);
  // A card from a video's captions opens the video at its second, and has no words to mark.
  const clip = (await call('POST', `/api/study/decks/${deck.id}/cards`, { cards: [{ ...card(9), url: 'https://www.youtube.com/watch?v=abc123xyz', startS: 83 }] })).body;
  assert.equal(clip.added, 1);
  const clipId = (await call('GET', `/api/study/decks/${deck.id}/cards`)).body.cards.find((c: { startS: number | null }) => c.startS === 83).id;
  await call('POST', `/api/study/cards/${clipId}/open`);
  assert.deepEqual(opened, ['https://www.youtube.com/watch?v=abc123xyz&t=83s', '']);
  setCardOpener(null);
  assert.equal((await call('POST', '/api/study/from-highlights', { ids: [] })).status, 400);
  assert.equal((await call('POST', '/api/study/from-highlights', { ids: ['nope'] })).status, 404);
  assert.equal((await call('DELETE', `/api/study/cards/${q.cards[1].id}`)).body.removed, true);
  assert.equal((await call('DELETE', `/api/study/decks/${deck.id}`)).body.removed, true);
  assert.ok(told.length > 3, 'open pages are told when decks or cards change');
  for (const [m, p] of [['GET', '/api/study/queue'], ['POST', '/api/study/cards/x/review'], ['GET', '/api/study/decks'], ['PUT', '/api/study/settings'], ['POST', '/api/study/from-highlights'], ['DELETE', '/api/study/decks/x']] as const) assert.equal(ruleFor(m, p).level, 'refuse', `${m} ${p}`);
});

console.log(`${passed} passed`);
if (process.exitCode) process.exit(process.exitCode);
