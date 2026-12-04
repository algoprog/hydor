// Explain hard words: one call to the helper model over the article reader view shows (its words as they are now, simpler
// ones when Simpler words is on), which answers with up to 25 terms, each with a sentence in the article's language. A term
// counts only when it is in the passages the model was given; its first occurrence gets a dotted underline in reader view,
// and a click or Enter on it opens the explanation (aids.ts). What was answered is kept for the tab, so going back to the
// same words asks nothing.
import crypto from 'node:crypto';
import { HttpError } from '../../auth.ts';
import { applyScript, clearScript } from '../highlights-page.ts';
import { termsScript } from './aids.ts';
import { JobEnded, type JobContext, type ReadingJobs, type ReadingTab, type Schema } from './job.ts';
import { anchorOf, fit, passagesOfHtml, quoteIn, type Passage } from './passages.ts';
import { passageBlock } from './prompt.ts';
import type { TabTerms } from '../../../shared/reading.ts';

/** The most terms marked, and the most words in an explanation. */
export const MAX_TERMS = 25;
export const MAX_WORDS = 20;
/** The most of an article one call reads (characters). */
export const TERMS_CHARS = 24_000;

export interface TermsTab extends ReadingTab {
  readerOn: boolean;
  lang: string | undefined;
  translation: { state: string } | undefined;
  terms: TabTerms | undefined;
}

export interface Term {
  term: string;
  explanation: string;
}

const SCHEMA: Schema = {
  type: 'object',
  properties: { terms: { type: 'array', drop: true, max: 60, items: { type: 'object', properties: { term: { type: 'string', max: 80 }, explanation: { type: 'string', max: 400 } }, required: ['term', 'explanation'] } } },
  required: ['terms'],
};

export function termsSystem(): string {
  return [
    'You pick the words and phrases of an article that a reader may not know: technical terms, rare words, abbreviations and the names of things that need a word of explanation.',
    `Pick at most ${MAX_TERMS}, the ones most needed to follow the article, each copied exactly as the article writes it (the shortest form that names the thing).`,
    `Explain each in one sentence of at most ${MAX_WORDS} words, in the language of the article, in plain words, as it is meant here.`,
    'Answer with JSON alone: {"terms": [{"term": "…", "explanation": "…"}]}.',
  ].join(' ');
}

/** The words of an explanation; a script without spaces counts two of its characters as a word. */
function wordCount(s: string): number {
  const unspaced = s.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu)?.length ?? 0;
  const rest = s.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu, ' ');
  return rest.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length + Math.ceil(unspaced / 2);
}

/** The model's terms that may be shown: each in the passages (where first), once, with a short explanation without addresses. */
export function placedTerms(list: Term[], passages: Passage[]): (Term & { passage: Passage; text: string; prefix: string; suffix: string })[] {
  const out: (Term & { passage: Passage; text: string; prefix: string; suffix: string; at: number })[] = [];
  const seen = new Set<string>();
  for (const t of list) {
    const explanation = t.explanation.replace(/https?:\/\/\S+|www\.\S+/g, '').replace(/\s+/g, ' ').trim();
    if (!explanation || wordCount(explanation) > MAX_WORDS) continue;
    const passage = passages.find((p) => quoteIn(p, t.term));
    if (!passage) continue;
    const anchor = anchorOf(passage, t.term)!;
    const key = anchor.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ term: t.term, explanation, passage, ...anchor, at: passage.offset + quoteIn(passage, t.term)!.start });
    if (out.length >= MAX_TERMS) break;
  }
  // In the article's order; of two terms that overlap (a phrase and a word of it), the first found keeps its place.
  return out.sort((a, b) => a.at - b.at);
}

/** The article reader view shows, as HTML, or null when it is not shown. */
export const articleScript = `(() => { var r = globalThis.__hydorReader; var b = r && r.host && r.host.isConnected ? r.root.querySelector('.body') : null; return b ? b.innerHTML : null; })()`;

export class HardWords {
  /** What was answered, by tab and the words asked about. */
  private kept = new Map<string, Term[]>();
  private waitMs: number;

  constructor(
    private jobs: ReadingJobs,
    o: { waitMs?: number } = {},
  ) {
    this.waitMs = o.waitMs ?? 300;
  }

  /** Switches Explain hard words on for the tab's reader view (or does it again, over new words). Settles when marked. */
  on(tab: TermsTab): Promise<unknown> {
    if (tab.incognito) throw new HttpError(409, 'Nothing is read or sent from a private tab');
    if (!tab.readerOn) throw new HttpError(409, 'Hard words are explained in reader view');
    tab.terms = { count: 0 };
    return this.jobs.start(tab, 'terms', (ctx) => this.run(tab, ctx)).result;
  }

  private async run(tab: TermsTab, ctx: JobContext) {
    // Simpler words (or a translation) finishes first: the words explained are the ones read.
    while (tab.translation?.state === 'translating') {
      ctx.check();
      await new Promise((r) => setTimeout(r, this.waitMs));
    }
    if (!tab.readerOn) throw new JobEnded();
    await ctx.page(clearScript(['term']));
    const html = await ctx.page<string | null>(articleScript);
    if (html === null) throw new JobEnded();
    const passages = fit(passagesOfHtml(html, { lang: tab.lang }), TERMS_CHARS).passages;
    if (!passages.length) return 0;
    const key = `${tab.targetId}\u0000${crypto.createHash('sha1').update(passages.map((p) => p.text).join('\n')).digest('hex')}`;
    let list = this.kept.get(key);
    if (!list) {
      ctx.progress('asking', 0, 1);
      const answer = await ctx.json<{ terms: Term[] }>({ system: termsSystem(), prompt: passageBlock(passages), maxTokens: 3000 }, SCHEMA, 'a list of terms');
      list = answer.terms;
      this.kept.set(key, list);
      while (this.kept.size > 200) this.kept.delete(this.kept.keys().next().value as string);
    }
    ctx.progress('marking', 1, 1);
    const placed = placedTerms(list, passages);
    const items = placed.map((t, i) => ({ id: `term-${i + 1}`, kind: 'term' as const, word: true, text: t.text, prefix: t.prefix, suffix: t.suffix }));
    const res = items.length ? await ctx.page<{ ids: string[] }>(applyScript(items, undefined, 'reader')) : { ids: [] };
    await ctx.page(termsScript(Object.fromEntries(placed.map((t, i) => [`term-${i + 1}`, t.explanation]))));
    if (tab.terms) tab.terms = { count: res.ids.length };
    tab.owner.changed();
    return res.ids.length;
  }

  /** The words are about to change: the job stops and the marks go, the switch stays as it is. */
  async pause(tab: TermsTab) {
    this.jobs.stop(tab, 'terms');
    if (!tab.closed) await tab.evaluate(`${termsScript(null)};${clearScript(['term'])}`).catch(() => {});
    if (tab.terms?.count) {
      tab.terms = { count: 0 };
      tab.owner.changed();
    }
  }

  /** Switches it off: the job stops, the marks and any open explanation go. */
  async off(tab: TermsTab) {
    await this.pause(tab);
    if (tab.terms) {
      tab.terms = undefined;
      tab.owner.changed();
    }
  }

  /** What a closed tab kept goes. */
  forget(open: Set<string>) {
    for (const k of [...this.kept.keys()]) if (!open.has(k.split('\u0000')[0])) this.kept.delete(k);
  }
}
