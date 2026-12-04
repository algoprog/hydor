// Study's routes (all the user's alone: agents are refused /api/study/, server/guide/api.ts):
//   GET    /api/study/decks                       the decks, with how many cards each has, due and new
//   POST   /api/study/decks            {title, project?}
//   PATCH  /api/study/decks/:id        {title?, project?}
//   DELETE /api/study/decks/:id                   the deck, its cards and their log
//   GET    /api/study/decks/:id/cards?q&limit&offset
//   POST   /api/study/decks/:id/cards  {cards}    add cards (a front the deck has already is skipped)
//   PATCH  /api/study/cards/:id        {front?, back?}
//   DELETE /api/study/cards/:id
//   GET    /api/study/queue?deck&limit            what to review now: due first, then new ones up to the day's limit
//   POST   /api/study/cards/:id/review {grade}    1 Again, 2 Hard, 3 Good, 4 Easy: the next due time
//   POST   /api/study/cards/:id/open              the card's page in the desktop Browser, its words marked for a moment
//   POST   /api/study/from-highlights  {ids}      cards from highlights: their words and notes go to the helper model
//   GET    /api/study/settings, PUT /api/study/settings  {newPerDay?, remind?, hour?}
import type { FastifyRequest } from 'fastify';
import type { NewCard, QuizAsk } from '../../shared/study.ts';
import { HttpError } from '../auth.ts';
import { kvGet, kvSet } from '../db.ts';
import { cardsFromHighlights, HIGHLIGHTS_MAX, quizCaps, type HighlightIn } from '../browser/reading/quiz.ts';
import { getHighlight } from '../browser/highlights.ts';
import { helper } from '../helper.ts';
import { helperModelName, jsonAnswer } from '../browser/reading/job.ts';
import type { Deps } from '../features/types.ts';
import { youtubeAt } from '../../shared/youtube.ts';
import { openCard } from './open.ts';
import { addCards, createDeck, editCard, getCard, getDeck, listCards, listDecks, queue, removeCard, removeDeck, renameDeck, reviewCard, setStudySettings, studySettings } from './store.ts';

const P = (req: FastifyRequest) => req.params as Record<string, string>;
const B = (req: FastifyRequest) => (req.body ?? {}) as Record<string, any>;
const Q = (req: FastifyRequest) => req.query as Record<string, string | undefined>;
const num = (v: string | undefined, name: string): number | undefined => {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new HttpError(400, `${name} should be a number`);
  return n;
};

/** The site a list of cards came from, for remembering the deck last used there. */
const siteOf = (cards: NewCard[]): string => {
  for (const c of cards) {
    try {
      return new URL(String(c.url)).hostname.toLowerCase().replace(/^www\./, '');
    } catch {}
  }
  return '';
};
const LAST = (site: string) => `study.deck.${site}`;

export function studyRoutes(d: Deps) {
  const { app, db } = d;
  const changed = () => d.broadcast({ t: 'feature', id: 'study', data: { changed: true } });

  app.get('/api/study/decks', async (req) => {
    const site = (Q(req).site ?? '').toLowerCase().replace(/^www\./, '');
    const decks = listDecks(db);
    const last = site ? kvGet(db, LAST(site)) : undefined;
    return { decks, last: last && decks.some((x) => x.id === last) ? last : null };
  });

  app.post('/api/study/decks', async (req) => {
    const deck = createDeck(db, { title: B(req).title, project: B(req).project });
    changed();
    return { deck };
  });

  app.patch('/api/study/decks/:id', async (req) => {
    const b = B(req);
    if (b.title === undefined && b.project === undefined) throw new HttpError(400, 'Send the new title or project');
    const deck = renameDeck(db, P(req).id, { title: b.title, project: b.project });
    if (!deck) throw new HttpError(404, 'No such deck');
    changed();
    return { deck };
  });

  app.delete('/api/study/decks/:id', async (req) => {
    const removed = removeDeck(db, P(req).id);
    if (removed) changed();
    return { removed };
  });

  app.get('/api/study/decks/:id/cards', async (req) => {
    const q = Q(req);
    return listCards(db, { deck: P(req).id, q: q.q, limit: num(q.limit, 'limit'), offset: num(q.offset, 'offset') });
  });

  app.post('/api/study/decks/:id/cards', async (req) => {
    const cards = B(req).cards as NewCard[];
    const r = addCards(db, P(req).id, cards);
    const site = siteOf(cards);
    if (site && r.added.length) kvSet(db, LAST(site), P(req).id);
    changed();
    return { added: r.added.length, skipped: r.skipped, deck: listDecks(db).find((x) => x.id === P(req).id) };
  });

  app.patch('/api/study/cards/:id', async (req) => {
    const card = editCard(db, P(req).id, { front: B(req).front, back: B(req).back });
    if (!card) throw new HttpError(404, 'No such card');
    return { card };
  });

  app.delete('/api/study/cards/:id', async (req) => {
    const removed = removeCard(db, P(req).id);
    if (removed) changed();
    return { removed };
  });

  app.get('/api/study/queue', async (req) => {
    const q = Q(req);
    return queue(db, { deck: q.deck || undefined, limit: num(q.limit, 'limit') });
  });

  app.post('/api/study/cards/:id/review', async (req) => {
    const card = reviewCard(db, P(req).id, B(req).grade);
    changed();
    return { card };
  });

  app.post('/api/study/cards/:id/open', async (req) => {
    const card = getCard(db, P(req).id);
    if (!card) throw new HttpError(404, 'No such card');
    if (!card.url) throw new HttpError(409, 'This card has no page to open');
    // A card from a video's captions opens the video at its second: the captions are not in the page to mark.
    const marked = card.startS !== null ? await openCard(youtubeAt(card.url, card.startS), { quote: '', prefix: '', suffix: '' }) : await openCard(card.url, { quote: card.quote, prefix: card.prefix, suffix: card.suffix });
    return { opened: true, marked };
  });

  app.post('/api/study/from-highlights', async (req) => {
    const ids = B(req).ids;
    if (!Array.isArray(ids) || !ids.length || ids.some((x) => typeof x !== 'string')) throw new HttpError(400, 'Send the ids of the highlights');
    if (ids.length > HIGHLIGHTS_MAX) throw new HttpError(400, `At most ${HIGHLIGHTS_MAX} highlights at a time`);
    const ask: QuizAsk = {};
    if (B(req).kinds !== undefined) ask.kinds = B(req).kinds;
    if (B(req).count !== undefined) ask.count = B(req).count;
    quizCaps(ask);
    const list: HighlightIn[] = [];
    for (const id of ids as string[]) {
      const h = getHighlight(db, id);
      if (h) list.push({ url: h.url, title: h.title, text: h.text, prefix: h.prefix, suffix: h.suffix, note: h.note });
    }
    if (!list.length) throw new HttpError(404, 'No such highlights');
    const ctx = {
      json: <T>(q: { system: string; prompt: string; maxTokens?: number }, schema: Parameters<typeof jsonAnswer>[2], what: string) =>
        jsonAnswer<T>((x) => helper(db, { system: x.system, prompt: x.prompt, maxTokens: x.maxTokens, timeoutMs: 120_000, task: 'making cards from your highlights' }), q, schema, what),
      each: async <T, R>(items: T[], fn: (x: T, i: number) => Promise<R>) => Promise.all(items.map(fn)),
      check: () => {},
      progress: () => {},
    };
    const result = await cardsFromHighlights(ctx, list, ask, helperModelName(db));
    if (!result.cards.length) throw new HttpError(502, 'The helper model made no card that could be checked against your highlights. Try again');
    return { result };
  });

  // The settings, and the model that cards are made by (the helper model), for the lines that say where words go.
  app.get('/api/study/settings', async () => ({ ...studySettings(db), model: helperModelName(db) }));
  app.put('/api/study/settings', async (req) => {
    const s = setStudySettings(db, B(req));
    changed();
    return s;
  });
}

export { getDeck };
