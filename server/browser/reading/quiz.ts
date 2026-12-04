// Quiz me on this page: one reading job of kind `quiz` over the article of a tab of your own browsing, which asks the helper
// model for up to 12 cards (a question and its answer, or a sentence with a gap) and 5 multiple-choice questions. Each item
// names the passage it comes from and quotes it; an item whose quote is not in that passage is dropped, never shown
// (passages.ts quoteIn). A long article is read in up to three parts, one call each. What was made is kept for the tab's page
// until it goes, so the panel can be closed and opened again; adding the cards to a deck is the Study page's (server/study/).
import { QUIZ_CARDS_MAX, QUIZ_QUESTIONS, type CardKind, type QuizAsk, type QuizCard, type QuizQuestion, type QuizResult, type QuizSource, type QuizState } from '../../../shared/study.ts';
import { HttpError } from '../../auth.ts';
import { readerScript } from '../reader-script.ts';
import { applyScript, removeScript } from '../highlights-page.ts';
import type { ReaderRaw } from '../../pages/reader.ts';
import type { JobContext, ReadingJobs, ReadingTab, Schema } from './job.ts';
import { anchorOf, fit, passagesOfHtml, quoteIn, type Passage } from './passages.ts';
import { passageBlock } from './prompt.ts';
import { articleScript } from './terms.ts';
import { isVideoTab, videoOf } from './youtube.ts';

/** The most of an article one call reads (characters), the most calls, and the least a page must hold to be worth a quiz. */
export const QUIZ_CHARS = 12_000;
export const QUIZ_PARTS = 3;
export const QUIZ_LEAST = 200;
/** How long "Show in page" leaves the passage marked (ms). */
export const SHOW_MS = 8000;

export interface QuizTab extends ReadingTab {
  title: string;
  lang?: string | undefined;
  readerOn?: boolean;
}

// ---- what the model is told -----------------------------------------------------------------------------------------

/** What the model is told when it makes cards and questions from numbered passages. */
export function quizSystem(o: { kinds: readonly CardKind[]; cards: number; questions: number; lang?: string; langName?: string; what?: 'article' | 'transcript' | 'highlights' }): string {
  const what = o.what ?? 'article';
  const kinds = o.kinds.length === 2 ? 'a question and its answer ("qa"), or a sentence with a gap ("cloze")' : o.kinds[0] === 'cloze' ? 'a sentence with a gap ("cloze")' : 'a question and its answer ("qa")';
  return [
    what === 'highlights'
      ? 'You make study cards from the passages a reader marked in their reading. Each passage is one thing they wanted to keep, and some come with their own note.'
      : what === 'transcript'
        ? 'You make study cards and a short quiz from a video’s captions, which come in numbered passages, each a window of the talk.'
        : 'You make study cards and a short quiz from an article, which comes in numbered passages.',
    o.langName ? `The text is in ${o.langName}: write in the language the text is in (${o.langName}), never in another.` : 'Write in the language the text is in, never in another.',
    o.cards > 0 ? `Make up to ${o.cards} cards, each ${kinds}, about what is most worth remembering: facts, definitions, reasons, causes, numbers, names, steps. Skip anything that is opinion, a menu, an advert or the page’s own layout.` : 'Make no cards.',
    o.questions > 0 ? `Make up to ${o.questions} multiple-choice questions, each with 4 options, exactly one of them right, the wrong ones plausible but clearly wrong to someone who read the text; "answer" is the right option’s number from 0; "explain" says why in a sentence.` : 'Make no questions.',
    'Every item is answerable from its own passage alone: it names no "article", "text", "author" or "passage", needs nothing from other passages, and is clear without having read the page. A card’s front is short and asks for one thing; its back is short too.',
    'A "cloze" card writes a whole sentence of the passage’s own meaning with the words to remember between {{ and }} (one gap, a few words at most, never a whole clause), so that the sentence alone shows what is missing.',
    'Every item names the passage it comes from ("passage": its id, such as "p3") and quotes the words that back it ("quote": a stretch of that passage copied exactly, letter for letter, at most 200 characters). Spread the items over the text, and never make two about the same fact.',
    what === 'transcript' ? 'The captions are spoken words, often without punctuation or with slips: skip greetings, sponsor reads, “like and subscribe” and anything about the video itself, and quote the words as they are written.' : '',
    what === 'highlights' ? 'Where a passage has a note, use it as the answer to a question about the passage, in the writer’s own words.' : '',
    'Write mathematics as $…$ in LaTeX, and nothing else in markup.',
    'Answer with JSON alone: {"cards": [{"kind": "qa", "front": "…", "back": "…", "passage": "p1", "quote": "…"}, {"kind": "cloze", "front": "… {{gap}} …", "passage": "p2", "quote": "…"}], "questions": [{"q": "…", "options": ["…", "…", "…", "…"], "answer": 0, "explain": "…", "passage": "p3", "quote": "…"}]}.',
  ]
    .filter(Boolean)
    .join(' ');
}

// A permissive schema: each item is checked here, one by one, so that what is dropped is counted (a malformed item, or one
// whose quote is not in its passage).
const SCHEMA: Schema = {
  type: 'object',
  properties: {
    cards: { type: 'array', drop: true, max: 40, items: { type: 'object', properties: { kind: { type: 'string', max: 12 }, front: { type: 'string', max: 2000 }, back: { type: 'string', max: 3000 }, passage: { type: 'string', max: 20 }, quote: { type: 'string', max: 800 } } } },
    questions: {
      type: 'array',
      drop: true,
      max: 20,
      items: {
        type: 'object',
        properties: { q: { type: 'string', max: 1200 }, options: { type: 'array', drop: true, max: 8, items: { type: 'string', max: 600 } }, answer: { type: 'number' }, explain: { type: 'string', max: 1500 }, passage: { type: 'string', max: 20 }, quote: { type: 'string', max: 800 } },
      },
    },
  },
};

interface RawCard {
  kind?: string;
  front?: string;
  back?: string;
  passage?: string;
  quote?: string;
}
interface RawQuestion {
  q?: string;
  options?: string[];
  answer?: number;
  explain?: string;
  passage?: string;
  quote?: string;
}

/** Where an item is: its passage by id, and its quote found in it. Null when the passage is none of ours or the quote is not in it. */
function sourceOf(raw: { passage?: string; quote?: string }, passages: Map<string, Passage>): (QuizSource & { text: string }) | null {
  const p = passages.get(String(raw.passage ?? '').trim().toLowerCase());
  if (!p || !raw.quote) return null;
  const a = anchorOf(p, raw.quote);
  if (!a) return null;
  return { passage: p.id, quote: a.text, prefix: a.prefix, suffix: a.suffix, text: p.text, ...(p.start !== undefined ? { startS: p.start } : {}) };
}

const one = (s: unknown) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');
const block = (s: unknown) => (typeof s === 'string' ? s.replace(/[ \t]+/g, ' ').trim() : '');

/** What a call's answer came to: the items that may be shown, and what was dropped (`broken`: not an item at all; `missing`: well formed, but its quote is not in its passage). */
export interface Checked {
  cards: Omit<QuizCard, 'id'>[];
  questions: Omit<QuizQuestion, 'id'>[];
  asked: { cards: number; questions: number };
  dropped: { cards: number; questions: number };
  broken: { cards: number; questions: number };
}

/** The model's answer for some passages, each item checked: well formed, and its quote in the passage it names. */
export function checkAnswer(answer: { cards?: RawCard[]; questions?: RawQuestion[] }, passages: Passage[], kinds: readonly CardKind[] = ['qa', 'cloze']): Checked {
  const byId = new Map(passages.map((p) => [p.id, p]));
  const out: Checked = { cards: [], questions: [], asked: { cards: 0, questions: 0 }, dropped: { cards: 0, questions: 0 }, broken: { cards: 0, questions: 0 } };
  for (const c of answer.cards ?? []) {
    const kind = c.kind === 'cloze' ? 'cloze' : c.kind === 'qa' ? 'qa' : null;
    let front = block(c.front);
    let back = block(c.back);
    if (kind === 'cloze') {
      const gaps = [...front.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)];
      if (!gaps.length) {
        out.broken.cards++;
        continue;
      }
      // The gap hides its words on the front; the back is the sentence whole, the words in bold.
      back = front.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, '**$1**');
      front = front.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, '[…]');
    }
    if (!kind || !kinds.includes(kind) || !front || !back || /\{\{|\}\}/.test(front + back)) {
      out.broken.cards++;
      continue;
    }
    out.asked.cards++;
    const src = sourceOf(c, byId);
    if (!src) {
      out.dropped.cards++;
      continue;
    }
    out.cards.push({ kind, front, back, ...src });
  }
  for (const q of answer.questions ?? []) {
    const options = (q.options ?? []).map(one).filter(Boolean);
    const text = block(q.q);
    const answerIndex = q.answer;
    if (!text || options.length < 2 || options.length > 6 || new Set(options.map((o) => o.toLowerCase())).size !== options.length || typeof answerIndex !== 'number' || !Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) {
      out.broken.questions++;
      continue;
    }
    out.asked.questions++;
    const src = sourceOf(q, byId);
    if (!src) {
      out.dropped.questions++;
      continue;
    }
    out.questions.push({ q: text, options, answer: answerIndex, explain: block(q.explain), ...src });
  }
  return out;
}

/** Items of several calls as one list in order, those with the same front (or question) once, up to the caps, numbered. */
export function gather(parts: Checked[], caps: { cards: number; questions: number }): Pick<QuizResult, 'cards' | 'questions' | 'asked' | 'dropped'> & { broken: { cards: number; questions: number } } {
  const key = (s: string) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const cardSeen = new Set<string>();
  const questionSeen = new Set<string>();
  const cards: QuizCard[] = [];
  const questions: QuizQuestion[] = [];
  for (const p of parts) {
    for (const c of p.cards) {
      const k = key(c.front);
      if (cardSeen.has(k) || cards.length >= caps.cards) continue;
      cardSeen.add(k);
      cards.push({ ...c, id: `c${cards.length + 1}` });
    }
    for (const q of p.questions) {
      const k = key(q.q);
      if (questionSeen.has(k) || questions.length >= caps.questions) continue;
      questionSeen.add(k);
      questions.push({ ...q, id: `q${questions.length + 1}` });
    }
  }
  const sum = (f: (c: Checked) => { cards: number; questions: number }) => ({ cards: parts.reduce((n, p) => n + f(p).cards, 0), questions: parts.reduce((n, p) => n + f(p).questions, 0) });
  return { cards, questions, asked: sum((p) => p.asked), dropped: sum((p) => p.dropped), broken: sum((p) => p.broken) };
}

/** The numbers a request means: the kinds of card, how many cards, and how many questions. */
export function quizCaps(ask: QuizAsk = {}): { kinds: CardKind[]; cards: number; questions: number } {
  const raw = ask.kinds;
  if (raw !== undefined && (!Array.isArray(raw) || raw.some((k) => k !== 'qa' && k !== 'cloze'))) throw new HttpError(400, 'kinds should be a list of qa and cloze');
  const kinds: CardKind[] = raw === undefined ? ['qa', 'cloze'] : [...new Set(raw)];
  const count = ask.count === undefined ? 10 : ask.count;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > QUIZ_CARDS_MAX) throw new HttpError(400, `count should be a whole number from 0 to ${QUIZ_CARDS_MAX}`);
  return { kinds, cards: kinds.length ? count : 0, questions: QUIZ_QUESTIONS };
}

/** The passages cut into the calls that read them: at most QUIZ_PARTS of about QUIZ_CHARS, and how many characters were left out. */
export function partsOf(passages: Passage[], chars = QUIZ_CHARS, most = QUIZ_PARTS): { parts: Passage[][]; cut: number } {
  const parts: Passage[][] = [];
  let rest = passages;
  while (rest.length && parts.length < most) {
    const f = fit(rest, chars);
    parts.push(f.passages);
    rest = f.rest;
  }
  return { parts, cut: rest.reduce((n, p) => n + p.text.length, 0) };
}

/** Makes cards and questions from passages: one call a part, in parallel, the items checked and gathered. */
export async function quizOf(ctx: Pick<JobContext, 'json' | 'each' | 'check' | 'progress'>, passages: Passage[], ask: QuizAsk, o: { lang?: string; langName?: string; what?: 'article' | 'transcript' | 'highlights'; chars?: number; questions?: number } = {}) {
  const caps = quizCaps(ask);
  if (o.questions !== undefined) caps.questions = o.questions;
  const { parts, cut } = partsOf(passages, o.chars);
  const per = (n: number) => Math.ceil(n / Math.max(1, parts.length));
  let done = 0;
  ctx.progress('asking', 0, parts.length);
  const checked = await ctx.each(parts, async (part) => {
    const answer = await ctx.json<{ cards?: RawCard[]; questions?: RawQuestion[] }>(
      { system: quizSystem({ kinds: caps.kinds, cards: per(caps.cards), questions: per(caps.questions), lang: o.lang, langName: o.langName, what: o.what }), prompt: passageBlock(part), maxTokens: 4000 },
      SCHEMA,
      'cards and questions',
    );
    ctx.progress('asking', ++done, parts.length);
    return checkAnswer(answer, part, caps.kinds);
  });
  return { ...gather(checked, caps), parts: parts.length, ...(cut ? { cut } : {}) };
}

// ---- cards from highlights ------------------------------------------------------------------------------------------------

/** The most highlights, and characters of them, one request sends. */
export const HIGHLIGHTS_MAX = 40;
export const HIGHLIGHTS_CHARS = 12_000;

export interface HighlightIn {
  url: string;
  title: string;
  text: string;
  prefix: string;
  suffix: string;
  note: string;
}

/** Highlights as passages: each its own, its note under its words (the answer a card may use). */
export function highlightPassages(list: readonly HighlightIn[]): Passage[] {
  let offset = 0;
  return list.map((h, i) => {
    const text = h.note ? `${h.text}\nNote: ${h.note}` : h.text;
    const p = { id: `p${i + 1}`, text, offset };
    offset += text.length + 2;
    return p;
  });
}

/**
 * Cards from highlights: the words and the notes go to the model, up to 40 highlights and 12,000 characters, in one call.
 * Each highlight is its own passage, and a card's source is its highlight: its words are the quote, whatever the model quoted.
 */
export async function cardsFromHighlights(ctx: Pick<JobContext, 'json' | 'each' | 'check' | 'progress'>, list: readonly HighlightIn[], ask: QuizAsk, model: string): Promise<QuizResult> {
  const used = list.slice(0, HIGHLIGHTS_MAX);
  const passages = highlightPassages(used);
  const made = await quizOf(ctx, fit(passages, HIGHLIGHTS_CHARS).passages, { ...ask }, { what: 'highlights', questions: 0, chars: HIGHLIGHTS_CHARS });
  const own = (c: QuizCard): QuizCard => {
    const h = used[Number(c.passage.slice(1)) - 1];
    return h ? { ...c, quote: h.text.slice(0, 600), prefix: h.prefix, suffix: h.suffix, text: h.text, url: h.url, title: h.title } : c;
  };
  const cards = made.cards.map(own);
  return { ...made, cards, questions: [], url: used[0]?.url ?? '', title: used.length === 1 ? used[0].title : '', model };
}

// ---- the tab's article ----------------------------------------------------------------------------------------------------

/** The article's passages, as the tab shows it now: reader view's body when it is on, else what Readability finds. */
export async function articleOf(ctx: Pick<JobContext, 'page'>, tab: QuizTab): Promise<{ passages: Passage[]; title: string; lang: string; what?: 'transcript' }> {
  // A YouTube watch page has no article: its captions are read instead (youtube.ts), in windows with their start times.
  if (isVideoTab(tab)) return { ...(await videoOf(ctx, tab)), what: 'transcript' };
  let html: string | null | undefined;
  let title = tab.title;
  let lang = tab.lang ?? '';
  if (tab.readerOn) html = await ctx.page<string | null>(articleScript);
  if (html === null || html === undefined) {
    const raw = await ctx.page<ReaderRaw | null>(readerScript());
    html = raw?.content;
    title = raw?.title || title;
    lang = raw?.lang || lang;
  }
  const passages = html ? passagesOfHtml(html, { lang }) : [];
  if (passages.reduce((n, p) => n + p.text.length, 0) < QUIZ_LEAST) throw new HttpError(409, 'This page has no article to quiz you on');
  return { passages, title, lang };
}

interface Kept {
  page: string;
  result: QuizResult;
}

const pageOf = (url: string) => url.split('#')[0];

export class Quizzes {
  private kept = new Map<string, Kept>();
  private marked = new Map<string, { id: string; timer: ReturnType<typeof setTimeout> }>();

  constructor(
    private jobs: ReadingJobs,
    private o: { showMs?: number; langName?: (lang: string) => string } = {},
  ) {}

  /** Starts the quiz job on a tab (in place of its job and of what it made). Rejects at once for a private tab or a request that cannot be. */
  start(tab: QuizTab, ask: QuizAsk = {}): { result: Promise<QuizResult | undefined> } {
    quizCaps(ask);
    this.kept.delete(tab.targetId);
    const model = this.jobs.model();
    const page = pageOf(tab.url);
    const job = this.jobs.start(tab, 'quiz', async (ctx) => {
      ctx.progress('reading', 0, 1);
      const article = await articleOf(ctx, tab);
      ctx.check();
      const made = await quizOf(ctx, article.passages, ask, { lang: article.lang, langName: article.lang ? this.o.langName?.(article.lang) : undefined, what: article.what });
      const result: QuizResult = { url: page, title: article.title, ...made, model };
      if (!result.cards.length && !result.questions.length) throw new HttpError(502, article.what ? 'The helper model made nothing that could be checked against the captions. Try again' : 'The helper model made nothing that could be checked against the page. Try again');
      ctx.check();
      this.kept.set(tab.targetId, { page, result });
      return result;
    });
    return job;
  }

  /** What the panel shows: working, done with what was made, failed, or nothing asked on this page. */
  state(tab: Pick<QuizTab, 'targetId' | 'url' | 'reading'>): QuizState {
    const model = this.jobs.model();
    const r = tab.reading?.kind === 'quiz' ? tab.reading : undefined;
    if (r?.state === 'working') return { state: 'working', model: r.model ?? model };
    const kept = this.kept.get(tab.targetId);
    if (kept && kept.page === pageOf(tab.url)) return { state: 'done', result: kept.result, model: kept.result.model };
    if (r?.state === 'failed') return { state: 'failed', error: r.error, model: r.model ?? model };
    return { state: 'none', model };
  }

  /** Marks an item's passage in the page for a moment (not a highlight: nothing is kept). */
  async show(tab: QuizTab, id: string): Promise<void> {
    const kept = this.kept.get(tab.targetId);
    const item = kept && kept.page === pageOf(tab.url) ? [...kept.result.cards, ...kept.result.questions].find((x) => x.id === id) : undefined;
    if (!item) throw new HttpError(404, 'No such card on this page');
    if (item.startS !== undefined) throw new HttpError(409, 'A video has no words to mark: its captions are not in the page');
    if (!(await this.showWords(tab, item, `quiz-${id}`))) throw new HttpError(409, 'Those words are not on the page now');
  }

  /** Marks words in the tab's page (reader view's article when it is on) for a moment: whether they were found. */
  async showWords(tab: QuizTab, words: { quote: string; prefix: string; suffix: string }, mark = 'quiz-words'): Promise<boolean> {
    await this.unmark(tab);
    const r = await tab.evaluate<{ ids: string[] }>(applyScript([{ id: mark, kind: 'highlight', text: words.quote, prefix: words.prefix, suffix: words.suffix }], mark, tab.readerOn ? 'reader' : 'page'));
    if (!r?.ids?.length) return false;
    const timer = setTimeout(() => void this.unmark(tab), this.o.showMs ?? SHOW_MS);
    timer.unref?.();
    this.marked.set(tab.targetId, { id: mark, timer });
    return true;
  }

  private async unmark(tab: Pick<QuizTab, 'targetId' | 'closed' | 'evaluate'>) {
    const m = this.marked.get(tab.targetId);
    if (!m) return;
    clearTimeout(m.timer);
    this.marked.delete(tab.targetId);
    if (!tab.closed) await tab.evaluate(removeScript(m.id)).catch(() => {});
  }

  /** Stops the job and forgets what it made. */
  async stop(tab: QuizTab): Promise<void> {
    this.jobs.stop(tab, 'quiz');
    this.kept.delete(tab.targetId);
    await this.unmark(tab);
  }

  /** The view of your browsing changed: what a closed tab or another page made goes. */
  seen(view: { open: boolean; tabs: { id: string; url: string }[] }) {
    const pages = new Map(view.open ? view.tabs.map((t) => [t.id, pageOf(t.url)] as const) : []);
    for (const [id, k] of [...this.kept]) if (pages.get(id) !== k.page) this.kept.delete(id);
    for (const [id, m] of [...this.marked])
      if (!pages.has(id)) {
        clearTimeout(m.timer);
        this.marked.delete(id);
      }
  }

  /** For a test: what is kept. */
  keptFor(id: string): QuizResult | undefined {
    return this.kept.get(id)?.result;
  }
}

