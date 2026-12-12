// Word suggestions: the rest of the word after the caret, from the Grayling engine on this computer (docs/plans/word-suggestions.md).
// This is the server's part: its routes, and the service behind them (service.ts) that holds the one connection to the engine.
import { SENTENCE_BEFORE_MAX, SENTENCE_MAX, type SentenceRequest, type SuggestRequest } from '../../shared/suggest.ts';
import { HttpError } from '../auth.ts';
import type { Deps, Feature } from '../features/types.ts';
import { cleanJudged, cleanUsage, cleanWord } from './clean.ts';
import { SuggestService } from './service.ts';

let svc: SuggestService | null = null;
/** The service, once the routes are up. */
export const suggestService = (): SuggestService | null => svc;

const SURFACES = ['chat', 'doc', 'text'];
const LIMIT = 4000;
/** The text after the caret: the client sends 300 characters; this keeps the first 600 of what is sent. */
const AFTER_MAX = 600;

/** A request's body, checked: a text of a few thousand characters at most per field (the client sends 2,000). */
export function cleanRequest(body: unknown): SuggestRequest {
  const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  if (!b) throw new HttpError(400, 'Send the request as an object');
  if (typeof b.surface !== 'string' || !SURFACES.includes(b.surface)) throw new HttpError(400, 'surface: chat, doc or text');
  if (typeof b.text !== 'string') throw new HttpError(400, 'text: the text before the caret');
  const opt = (k: string, max = LIMIT) => {
    const v = b[k];
    if (v == null) return undefined;
    if (typeof v !== 'string') throw new HttpError(400, `${k}: text`);
    return v.length > max ? v.slice(-max) : v;
  };
  const id = (k: string) => {
    const v = b[k];
    if (v == null || v === '') return undefined;
    if (typeof v !== 'string' || v.length > 200) throw new HttpError(400, `${k}: a short text`);
    return v;
  };
  const req: SuggestRequest = { surface: b.surface as SuggestRequest['surface'], text: b.text.length > LIMIT ? b.text.slice(-LIMIT) : b.text };
  const reply = opt('reply');
  const prev = opt('prev');
  const doc = opt('doc');
  const session = id('session');
  const client = id('client');
  const after = b.after;
  if (after != null) {
    if (typeof after !== 'string') throw new HttpError(400, 'after: text');
    if (after) req.after = after.length > AFTER_MAX ? after.slice(0, AFTER_MAX) : after;
  }
  if (b.apart != null) {
    if (typeof b.apart !== 'boolean') throw new HttpError(400, 'apart: true or false');
    if (b.apart) req.apart = true;
  }
  if (b.want != null) {
    if (b.want !== 'all' && b.want !== 'fix') throw new HttpError(400, 'want: all or fix');
    if (b.want === 'fix') req.want = 'fix';
  }
  if (reply) req.reply = reply;
  if (prev) req.prev = prev;
  if (doc) req.doc = doc;
  if (session) req.session = session;
  if (client) req.client = client;
  return req;
}

/** A correction's body, checked: the sentence (at most 400 characters), the text before it (its last 300 are kept), its language, the page's id. */
export function cleanSentence(body: unknown): SentenceRequest {
  const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  if (!b) throw new HttpError(400, 'Send the request as an object');
  if (typeof b.surface !== 'string' || !SURFACES.includes(b.surface)) throw new HttpError(400, 'surface: chat, doc or text');
  if (typeof b.text !== 'string' || !b.text.trim()) throw new HttpError(400, 'text: the sentence just finished');
  if ([...b.text].length > SENTENCE_MAX) throw new HttpError(400, `text: at most ${SENTENCE_MAX} characters`);
  const req: SentenceRequest = { surface: b.surface as SentenceRequest['surface'], text: b.text };
  if (b.before != null) {
    if (typeof b.before !== 'string') throw new HttpError(400, 'before: text');
    const before = [...b.before];
    if (before.length) req.before = before.length > SENTENCE_BEFORE_MAX ? before.slice(-SENTENCE_BEFORE_MAX).join('') : b.before;
  }
  for (const k of ['lang', 'client'] as const) {
    const v = b[k];
    if (v == null || v === '') continue;
    if (typeof v !== 'string' || v.length > (k === 'lang' ? 35 : 200)) throw new HttpError(400, `${k}: a short text`);
    req[k] = v;
  }
  return req;
}

export const suggest: Feature = {
  id: 'suggest',
  routes(d: Deps) {
    const s = (svc = new SuggestService(d.db, (state) => d.broadcast({ t: 'feature', id: 'suggest', data: state })));
    d.app.get('/api/suggest', async () => s.refresh());
    d.app.put('/api/suggest', async (req) => s.configure(req.body ?? {}));
    d.app.post('/api/suggest', async (req, reply) => {
      const body = cleanRequest(req.body);
      if (!s.settings.enabled || !s.surfaceOn(body.surface)) return reply.code(204).send();
      // The request is closed (the person typed on): the engine is told to stop it.
      const ac = new AbortController();
      reply.raw.on('close', () => {
        if (!reply.raw.writableFinished) ac.abort();
      });
      const out = await s.suggest(body, ac.signal);
      if (!out || ac.signal.aborted) return reply.code(204).send();
      return out;
    });
    // Whole sentences (a preview): the sentence the person just finished, corrected; 204 when there is nothing to show (off, nothing to fix).
    d.app.post('/api/suggest/correct', async (req, reply) => {
      const body = cleanSentence(req.body);
      if (!s.settings.enabled || !s.settings.fixSentences || !s.surfaceOn(body.surface)) return reply.code(204).send();
      // The request is closed (the person typed on): the engine is told to stop it.
      const ac = new AbortController();
      reply.raw.on('close', () => {
        if (!reply.raw.writableFinished) ac.abort();
      });
      const out = await s.correct(body, ac.signal);
      if (!out || ac.signal.aborted) return reply.code(204).send();
      return out;
    });
    d.app.post('/api/suggest/warm', async () => s.warm());
    d.app.post('/api/suggest/train', async () => s.learn('now'));
    d.app.post('/api/suggest/train/pause', async () => s.learn('pause'));
    d.app.delete('/api/suggest/train', async () => s.learn('stop'));
    d.app.delete('/api/suggest/personal', async () => s.learn('forget'));
    // What suggestions did, and the guesses judged, as counts: the page sends them in batches.
    d.app.post('/api/suggest/usage', async (req) => {
      const body = req.body ?? {};
      return s.addUsage(cleanUsage(body), cleanJudged(body));
    });
    d.app.delete('/api/suggest/usage', async () => s.resetUsage());
    // The words kept as typed (Esc on a fix): never a typo again.
    d.app.post('/api/suggest/kept', async (req) => {
      const b = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      return { kept: await s.keep(cleanWord(b.word)) };
    });
    d.app.delete('/api/suggest/kept', async () => s.forgetKept());
  },
  start() {
    svc?.start();
  },
};
