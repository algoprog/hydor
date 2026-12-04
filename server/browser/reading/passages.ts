// An article as numbered passages p1…pn: what a reading job gives a model, and what the model's quotes are checked
// against. A passage holds at most PASSAGE_MAX characters, is cut at sentence ends, and keeps a heading with the paragraph
// under it. Each says where it starts in the article's text (`offset`). A video gives its transcript lines instead, in
// windows of about WINDOW_SECONDS with the time each starts. quoteIn is the one check every feature uses: a quote counts
// only when it is in the text the model was given.
import { parseFragment, type DefaultTreeAdapterTypes as T } from 'parse5';

export const PASSAGE_MAX = 600;
export const WINDOW_SECONDS = 45;

export interface Passage {
  /** p1, p2… in the order of the article. */
  id: string;
  text: string;
  /** Where it starts in the article's text (the passages' texts joined by a blank line). */
  offset: number;
  /** For a transcript's window: when it starts in the video, in seconds. */
  start?: number;
}

export interface TranscriptLine {
  /** Seconds from the video's start. */
  start: number;
  text: string;
}

/** A piece of an article: a paragraph, an item, a quote… and whether it is a heading. */
export interface Block {
  text: string;
  heading?: boolean;
}

const BLOCKS = new Set(['p', 'div', 'section', 'article', 'main', 'li', 'ul', 'ol', 'dl', 'dt', 'dd', 'blockquote', 'pre', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'header', 'footer', 'aside', 'nav', 'details', 'summary', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const SKIP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'math', 'canvas', 'iframe', 'object', 'embed', 'select', 'textarea', 'button', 'input', 'form']);

const squeeze = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The blocks of an article's HTML (what Readability gives), in order, each with its words. */
export function blocksOfHtml(html: string): Block[] {
  const out: Block[] = [];
  let line = '';
  let heading = false;
  const flush = () => {
    const text = squeeze(line);
    if (text) out.push(heading ? { text, heading: true } : { text });
    line = '';
  };
  const walk = (n: T.Node, depth: number) => {
    if (depth > 300) return;
    if (n.nodeName === '#text') {
      line += (n as T.TextNode).value;
      return;
    }
    const el = n as T.Element;
    const tag = el.tagName;
    if (tag && SKIP.has(tag)) return;
    const block = !!tag && BLOCKS.has(tag);
    const h = !!tag && HEADINGS.has(tag);
    if (block) flush();
    if (h) heading = true;
    for (const c of (el as T.Element).childNodes ?? []) walk(c, depth + 1);
    if (block) flush();
    if (h) heading = false;
  };
  walk(parseFragment(String(html ?? '')), 0);
  flush();
  return out;
}

/** The blocks of plain text: paragraphs apart by a blank line (a line that starts with # is a heading). */
export function blocksOfText(text: string): Block[] {
  return String(text ?? '')
    .split(/\n\s*\n/)
    .map((p) => {
      const h = /^\s*#{1,6}\s+/.test(p);
      return { text: squeeze(p.replace(/^\s*#{1,6}\s+/, '')), ...(h ? { heading: true } : {}) };
    })
    .filter((b) => b.text);
}

/** A text cut at sentence ends, each part with the white space after it, so that the parts joined are the text. */
function sentenceParts(text: string, lang: string): string[] {
  try {
    const seg = new Intl.Segmenter(lang || undefined, { granularity: 'sentence' });
    return [...seg.segment(text)].map((s) => s.segment);
  } catch {
    return text.split(/(?<=[.!?…。！？]\s*)(?![.!?…。！？\s])/);
  }
}

/** The sentences of a paragraph (each with the white space round it left out). */
export const sentences = (text: string, lang = ''): string[] => sentenceParts(text, lang).map((s) => s.trim()).filter(Boolean);

/** A text too long for a passage, in pieces of at most `max`: at sentence ends, else between words, else anywhere. */
function cut(text: string, max: number, lang: string): string[] {
  if (text.length <= max) return [text];
  const out: string[] = [];
  let cur = '';
  const end = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = '';
  };
  const push = (s: string) => {
    if (cur && (cur + s).trimEnd().length > max) end();
    cur += s;
  };
  for (const s of sentenceParts(text, lang)) {
    if (s.trim().length <= max) {
      push(s);
      continue;
    }
    // One sentence longer than a passage: between its words.
    for (let w of s.split(/(?<= )/)) {
      while (w.trimEnd().length > max) {
        // A "word" that long (a language without spaces): cut where it must be, never through a surrogate pair.
        let at = max;
        const c = w.charCodeAt(at - 1);
        if (c >= 0xd800 && c <= 0xdbff) at--;
        end();
        out.push(w.slice(0, at));
        w = w.slice(at);
      }
      if (w) push(w);
    }
  }
  end();
  return out;
}

/** The passages of an article's blocks: each block its own (cut when long), a heading with the paragraph under it. */
export function passagesOfBlocks(blocks: Block[], o: { max?: number; lang?: string } = {}): Passage[] {
  const max = o.max ?? PASSAGE_MAX;
  const texts: string[] = [];
  let head = '';
  for (const b of blocks) {
    const text = squeeze(b.text);
    if (!text) continue;
    if (b.heading) {
      head = head ? `${head} ${text}` : text;
      continue;
    }
    if (head) {
      const together = `${head}\n${text}`;
      if (together.length <= max) texts.push(together);
      else {
        // The heading goes with the first piece of its paragraph.
        const room = max - head.length - 1;
        if (room >= 100) {
          const [first] = cut(text, room, o.lang ?? '');
          texts.push(`${head}\n${first}`);
          const rest = text.slice(first.length).trim();
          if (rest) texts.push(...cut(rest, max, o.lang ?? ''));
        } else texts.push(...cut(head, max, o.lang ?? ''), ...cut(text, max, o.lang ?? ''));
      }
      head = '';
      continue;
    }
    texts.push(...cut(text, max, o.lang ?? ''));
  }
  if (head) texts.push(...cut(head, max, o.lang ?? ''));
  return numbered(texts.map((text) => ({ text })));
}

function numbered(list: { text: string; start?: number }[]): Passage[] {
  let offset = 0;
  return list.map((p, i) => {
    const out: Passage = { id: `p${i + 1}`, text: p.text, offset, ...(p.start === undefined ? {} : { start: p.start }) };
    offset += p.text.length + 2;
    return out;
  });
}

/** The passages of an article's HTML. */
export const passagesOfHtml = (html: string, o: { max?: number; lang?: string } = {}): Passage[] => passagesOfBlocks(blocksOfHtml(html), o);

/** A transcript's lines grouped into windows of about WINDOW_SECONDS, each with the time its first line starts. */
export function transcriptPassages(lines: TranscriptLine[], o: { seconds?: number; max?: number } = {}): Passage[] {
  const seconds = o.seconds ?? WINDOW_SECONDS;
  const max = o.max ?? PASSAGE_MAX;
  const out: { text: string; start: number }[] = [];
  let cur: { text: string; start: number } | null = null;
  for (const l of lines) {
    const text = squeeze(l.text);
    if (!text) continue;
    const start = Math.max(0, Math.floor(Number(l.start) || 0));
    if (cur && (start - cur.start >= seconds || cur.text.length + text.length + 1 > max)) {
      out.push(cur);
      cur = null;
    }
    if (cur) cur.text += ` ${text}`;
    else {
      const pieces = cut(text, max, '');
      for (const p of pieces.slice(0, -1)) out.push({ text: p, start });
      cur = { text: pieces[pieces.length - 1], start };
    }
  }
  if (cur) out.push(cur);
  return numbered(out);
}

/** What a model call can hold: the passages in order until `chars` is reached, and those left over. */
export function fit(passages: Passage[], chars: number): { passages: Passage[]; rest: Passage[]; chars: number } {
  let used = 0;
  let n = 0;
  for (const p of passages) {
    if (used + p.text.length > chars && n > 0) break;
    used += p.text.length;
    n++;
  }
  return { passages: passages.slice(0, n), rest: passages.slice(n), chars: used };
}

// ---- quotes ------------------------------------------------------------------------------------------------------------

/**
 * Text as quotes are compared: spaces gathered, quote marks, apostrophes, hyphens and dashes made plain, soft hyphens and
 * zero-width characters gone, composed. `at[i]` is where character i came from in the text given.
 */
function plain(text: string): { text: string; at: number[] } {
  let out = '';
  const at: number[] = [];
  let space = true;
  for (let i = 0; i < text.length; i++) {
    let c = text[i];
    if (/[­​-‍⁠﻿]/.test(c)) continue;
    if (/\s/.test(c)) {
      if (space) continue;
      c = ' ';
      space = true;
    } else {
      space = false;
      if (/[“”„‟«»″＂]/.test(c)) c = '"';
      else if (/[‘’‚‛‹›′＇`´]/.test(c)) c = "'";
      else if (/[‐‑‒–—―−﹘﹣－]/.test(c)) c = '-';
      else if (c === '…') c = '...';
    }
    for (const ch of c) {
      out += ch;
      at.push(i);
    }
  }
  while (out.endsWith(' ')) {
    out = out.slice(0, -1);
    at.pop();
  }
  return { text: out, at };
}

/** A quote that is too short to say anything (a word or two of common letters) is no quote. */
const LEAST = 2;

/**
 * Where a quote is in a passage: the passage's own words for it (as the passage writes them) and where they start in it,
 * or null. Spacing, quote marks and hyphens may differ; a word changed, added or left out may not.
 */
export function quoteIn(passage: string | Pick<Passage, 'text'>, quote: string): { text: string; start: number } | null {
  const source = (typeof passage === 'string' ? passage : passage.text).normalize('NFC');
  let q = plain(String(quote ?? '').normalize('NFC')).text;
  // What models put round a quote is not part of it.
  q = q.replace(/^["']+|["']+$/g, '').replace(/^\.\.\.\s*|\s*\.\.\.$/g, '').trim();
  if (q.length < LEAST) return null;
  const s = plain(source);
  // Whole words: a quote that starts or ends inside a word (in a script with spaces) is another word.
  const wordish = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c) && !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(c);
  for (let i = s.text.indexOf(q); i >= 0; i = s.text.indexOf(q, i + 1)) {
    const end = i + q.length;
    if (wordish(q[0]) && wordish(s.text[i - 1])) continue;
    if (wordish(q[q.length - 1]) && wordish(s.text[end])) continue;
    const from = s.at[i];
    const to = s.at[end - 1] + 1;
    return { text: source.slice(from, to), start: from };
  }
  return null;
}

/** The words round a quote in a passage, for a mark's anchor (highlights-page.ts finds words again by them). */
export function anchorOf(passage: string | Pick<Passage, 'text'>, quote: string, context = 32): { text: string; prefix: string; suffix: string } | null {
  const source = (typeof passage === 'string' ? passage : passage.text).normalize('NFC');
  const found = quoteIn(source, quote);
  if (!found) return null;
  // The page's text has no line break where a heading is kept with its paragraph: a space, as the finder reads it.
  const flat = (s: string) => s.replace(/\s+/g, ' ');
  const end = found.start + found.text.length;
  return { text: flat(found.text), prefix: flat(source.slice(Math.max(0, found.start - context), found.start)), suffix: flat(source.slice(end, end + context)) };
}
