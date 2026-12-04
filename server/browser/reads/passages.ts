// A page's text cut into passages for the index: about 1,000 characters (a little over 150 words), cut at line breaks, then
// at sentence ends, then at words, each opening with the last 150 characters of the one before. A passage is only a place in
// the text (start and end), so the text is kept once. At most 60 passages a page, and one shorter than 40 characters is
// dropped. The same cutting as the documents' (knowledge/indexer.ts) with a smaller size, and with places.

export const PASSAGE_CHARS = 1000;
export const OVERLAP = 150;
export const MAX_PASSAGES = 60;
export const MIN_PASSAGE = 40;
/** The most characters of a page that are kept (about 10,000 words: Chrome's own cut is 30 passages of up to 200 words). */
export const MAX_TEXT = 60_000;

export interface Span {
  start: number;
  end: number;
}

/** The lines of a text as places, a line longer than a passage cut at sentence ends and then at words. */
function units(text: string): Span[] {
  const out: Span[] = [];
  let at = 0;
  for (const line of text.split('\n')) {
    const s = at + (line.length - line.trimStart().length);
    const e = at + line.trimEnd().length;
    at += line.length + 1;
    if (e <= s) continue;
    if (e - s <= PASSAGE_CHARS) {
      out.push({ start: s, end: e });
      continue;
    }
    let from = s;
    while (from < e) {
      let to = Math.min(e, from + PASSAGE_CHARS);
      if (to < e) {
        const window = text.slice(from, to);
        const sentence = Math.max(window.lastIndexOf('. '), window.lastIndexOf('! '), window.lastIndexOf('? '), window.lastIndexOf('。'), window.lastIndexOf('！'), window.lastIndexOf('？'));
        const space = window.lastIndexOf(' ');
        if (sentence > PASSAGE_CHARS / 3) to = from + sentence + 1;
        else if (space > PASSAGE_CHARS / 3) to = from + space;
      }
      out.push({ start: from, end: to });
      from = to;
      while (from < e && /\s/.test(text[from])) from++;
    }
  }
  return out;
}

/** A word's start at or after `i`. */
function wordStart(text: string, i: number, limit: number): number {
  let j = Math.max(0, i);
  if (j > 0 && !/\s/.test(text[j - 1])) while (j < limit && !/\s/.test(text[j])) j++;
  while (j < limit && /\s/.test(text[j])) j++;
  return j;
}

/** The passages of a text, as places in it. */
export function cutPassages(text: string): Span[] {
  const us = units(text);
  const out: Span[] = [];
  let i = 0;
  while (i < us.length && out.length < MAX_PASSAGES) {
    const start = us[i].start;
    let end = us[i].end;
    let j = i + 1;
    while (j < us.length && us[j].end - start <= PASSAGE_CHARS) end = us[j++].end;
    if (end - start >= MIN_PASSAGE) out.push({ start, end });
    if (j >= us.length) break;
    // The next one opens with the end of this one, from a word's start (never earlier than this passage's own start).
    const open = Math.max(start + 1, wordStart(text, end - OVERLAP, end));
    // ...but its first line is the one that did not fit.
    const nextStart = us[j].start;
    if (open < nextStart && nextStart - open <= OVERLAP) {
      // Opening inside the previous line: keep that overlap by starting the next unit there.
      us[j] = { start: open, end: us[j].end };
    }
    i = j;
  }
  return out;
}
