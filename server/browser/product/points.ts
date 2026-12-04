// The points a model writes from the sources, and the rule they live by: each names a source and quotes it, and is kept
// only when the words quoted are found in that source's text as fetched. What breaks the column's own rules (a score or a
// grade, calling someone a fake or a fraud) is left out too. Both are counted, and the column says how many.
import { QUOTE_LEAST_WORDS, QUOTE_WORDS, type CheckPoint } from '../../../shared/shop-check.ts';
import { delimit, CONTENT_RULE } from '../reading/prompt.ts';
import { checked, jsonIn, type Schema } from '../reading/job.ts';
import { quoteIn } from '../reading/passages.ts';

export interface PointSource {
  n: number;
  /** owners: a page of owners or reviewers; faults: from the search for faults and recalls. */
  kind: 'owners' | 'faults';
  title: string;
  host: string;
  /** What the model is given. */
  passage: string;
  /** All that was fetched of it: where a quote must be found. */
  text: string;
}

/** What one call to the helper model holds: about 12,000 tokens of passages. */
export const CALL_CHARS = 48_000;

export interface RawPoint {
  point: string;
  source: number;
  quote: string;
}

const POINT: Schema = { type: 'object', properties: { point: { type: 'string', max: 400 }, source: { type: 'integer' }, quote: { type: 'string', max: 600 } }, required: ['point', 'source', 'quote'] };
const ANSWER: Schema = { type: 'object', properties: { owners: { type: 'array', items: POINT, max: 20, drop: true }, faults: { type: 'array', items: POINT, max: 20, drop: true } } };

export function pointsAnswer(raw: string): { owners: RawPoint[]; faults: RawPoint[] } | null {
  const a = checked<{ owners?: RawPoint[]; faults?: RawPoint[] }>(jsonIn(raw), ANSWER);
  return a && (a.owners || a.faults) ? { owners: a.owners ?? [], faults: a.faults ?? [] } : null;
}

export function pointsPrompt(product: string, language: string, sources: PointSource[], tag?: string): { system: string; prompt: string } {
  const system =
    `You write short points about one product from numbered sources, for a person about to buy it. ${CONTENT_RULE}\n` +
    'Answer with JSON only: {"owners": [{"point": "…", "source": 3, "quote": "…"}], "faults": [{"point": "…", "source": 5, "quote": "…"}]}.\n' +
    '- owners: up to 7 points on what owners and independent reviewers say of this product, good and bad, each something a buyer would care about.\n' +
    '- faults: up to 6 known faults, defects, safety problems or recalls of this product that the sources report.\n' +
    `- point: one plain sentence of your own, under 25 words, in ${language}.\n` +
    '- source: the number of the one source that says it.\n' +
    '- quote: 5 to 20 words copied exactly, character for character, from that source, in the source’s own language, that show the point. Never translate, shorten with dots, or join two places. A point whose quote is not in its source is thrown away.\n' +
    '- Only this exact product: leave out what is about another model, another variant, shops, sellers, delivery or prices.\n' +
    '- No scores, grades, ratings or stars, no verdict of your own, and never call anything or anyone fake or a fraud.\n' +
    '- Empty lists when the sources say nothing.';
  const blocks = sources.map((s) => delimit(`source-${s.n}`, `[source ${s.n}] ${s.title} (${s.host})${s.kind === 'faults' ? ' — an excerpt from the search for faults and recalls' : ''}\n${s.passage}`, tag));
  return { system, prompt: `The product: ${product}\n\n${blocks.join('\n\n')}` };
}

/** The sources split into at most two calls' worth; what does not fit two calls is cut. */
export function batches(sources: PointSource[], size = CALL_CHARS): PointSource[][] {
  const total = sources.reduce((n, s) => n + s.passage.length, 0);
  if (total <= size) return sources.length ? [sources] : [];
  const out: PointSource[][] = [[], []];
  const used = [0, 0];
  const share = Math.min(size, Math.ceil(total / 2));
  let at = 0;
  for (const s of sources) {
    if (at === 0 && used[0] && used[0] + s.passage.length > share) at = 1;
    const room = size - used[at];
    if (room < 500) continue;
    out[at].push(s.passage.length > room ? { ...s, passage: s.passage.slice(0, room) } : s);
    used[at] += Math.min(room, s.passage.length);
  }
  return out.filter((b) => b.length);
}

const SEGMENTS = new Intl.Segmenter(undefined, { granularity: 'word' });
export const wordCount = (s: string) => [...SEGMENTS.segment(s)].filter((x) => x.isWordLike).length;

/** A score or a grade. */
const SCORE = /\b\d+(?:[.,]\d+)?\s*(?:\/|out of )\s*(?:5|10|100)(?!\d|\/)|\b\d+(?:[.,]\d+)?[- ]stars?\b|★|\b(?:rated|rating of|score(?:d| of)?|grade(?:d| of)?)\s*:?\s*(?:\d|[A-F][+-]?\b)/i;
/** Calling someone or something a fake or a fraud. */
const ACCUSES = /\b(?:fakes?|faked|scam(?:s|mer|mers|med)?|fraud(?:s|ulent)?|counterfeits?|bogus|rip[- ]?off)\b|gefälscht|fälschung|\bbetrug|betrüg|arnaque|contrefaçon|estafa|falsificad|truffa|contraffatt|golpe(?:ista)?\b|απάτη|απατεών|πλαστό|μαϊμού|偽物|詐欺|假货|诈骗|山寨/iu;

export interface Kept {
  points: CheckPoint[];
  dropped: { quote: number; rules: number };
}

const CLOSERS: Record<string, string> = { '“': '”', '„': '“', '«': '»', '「': '」', '"': '"' };

/** A quotation that opens the words keeps its mark, so that the one that closes it does not stand alone. */
function withOpening(source: string, found: { text: string; start: number }): string {
  const before = source[found.start - 1] ?? '';
  const closer = CLOSERS[before];
  if (!closer) return found.text;
  const closes = found.text.split(closer).length - 1;
  const opens = closer === before ? 0 : found.text.split(before).length - 1;
  return closes % 2 === 1 || closes > opens && closer !== before ? before + found.text : found.text;
}

/** The points that stand: their quote found in their source (in the source's own writing), and nothing the column may not say. */
export function keepPoints(raw: RawPoint[], sources: PointSource[], max: number, seen = new Set<string>()): Kept {
  const out: Kept = { points: [], dropped: { quote: 0, rules: 0 } };
  for (const r of raw) {
    const source = sources.find((s) => s.n === r.source);
    const words = wordCount(String(r.quote));
    const found = source && words >= QUOTE_LEAST_WORDS && words <= QUOTE_WORDS ? quoteIn(source.text, r.quote) : null;
    if (!found) {
      out.dropped.quote++;
      continue;
    }
    const text = r.point.replace(/\bhttps?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim();
    const quote = withOpening(source!.text.normalize('NFC'), found).replace(/\s+/g, ' ').trim();
    if (!text || SCORE.test(text) || ACCUSES.test(text) || ACCUSES.test(quote)) {
      out.dropped.rules++;
      continue;
    }
    const key = quote.toLowerCase();
    if (seen.has(key) || out.points.length >= max) continue;
    seen.add(key);
    out.points.push({ text: text.slice(0, 240), quote, source: source!.n });
  }
  return out;
}
