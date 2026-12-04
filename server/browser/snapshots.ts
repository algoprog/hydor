// Ask across several tabs: a copy of up to eight of your tabs' pages for one question, one file for each. What a question can take
// is limited, so each page is cut at the end of a paragraph (with a last line saying so), the pages together have a ceiling, and
// private tabs and tabs with no text are left out and named, never copied. Nothing here reads a page itself: the route in
// browsing.ts gives each tab's `read` and this puts the pages in order under the limits.
export const ASK_MAX_TABS = 8;
/** Characters of one page. */
export const ASK_PER_TAB = 50_000;
/** Characters of all the pages together. */
export const ASK_TOTAL = 200_000;
/** Pages read at the same time (a sleeping one wakes first). */
export const ASK_PARALLEL = 4;
/** Less than this left of the total and the next page is left out rather than shown as a few words. */
const ASK_LEAST = 500;
export const CUT_NOTE = '[The rest of this page was left out: it is longer than a question can take.]';

/** One tab as a question about several sees it. */
export interface AskSource {
  id: string;
  title: string;
  url: string;
  incognito: boolean;
  closed: boolean;
  /** The page's readable text (a sleeping tab opens first). */
  read(): Promise<string>;
}

export interface AskPage {
  id: string;
  title: string;
  url: string;
  /** The text, with CUT_NOTE as its last line when it was cut. */
  text: string;
  /** Characters of the page that are in it (not the note). */
  chars: number;
  cut: boolean;
}

export type SkipWhy = 'private' | 'closed' | 'no page' | 'empty' | 'unreadable' | 'too many' | 'too much text' | 'twice';
export interface Skipped {
  id: string;
  why: SkipWhy;
}

/** The text up to `max` characters, ending at the end of a paragraph (else a line, else a word) when it is longer. */
export function cutText(text: string, max: number): { text: string; cut: boolean } {
  if (text.length <= max) return { text, cut: false };
  const head = text.slice(0, max);
  const at = (sep: string) => head.lastIndexOf(sep);
  const floor = max * 0.5;
  const p = [at('\n\n'), at('\n'), at(' ')].find((i) => i >= floor);
  return { text: head.slice(0, p ?? max).trimEnd(), cut: true };
}

/** Runs `fn` over the items, `n` at a time, keeping the results in the items' order. */
async function inParallel<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

/** The pages for one question, in the order the tabs were given, and the tabs left out with the reason. */
export async function gatherPages(sources: AskSource[], o: { perTab?: number; total?: number; parallel?: number } = {}): Promise<{ pages: AskPage[]; skipped: Skipped[] }> {
  const perTab = o.perTab ?? ASK_PER_TAB;
  const total = o.total ?? ASK_TOTAL;
  const skipped: Skipped[] = [];
  const take: AskSource[] = [];
  const seen = new Set<string>();
  for (const s of sources) {
    const why: SkipWhy | null = seen.has(s.id)
      ? 'twice'
      : s.closed
        ? 'closed'
        : s.incognito
          ? 'private'
          : !/^(https?|file):/i.test(s.url)
            ? 'no page'
            : take.length >= ASK_MAX_TABS
              ? 'too many'
              : null;
    seen.add(s.id);
    if (why) skipped.push({ id: s.id, why });
    else take.push(s);
  }
  // Read together (a few at a time), then share out the total in the order given.
  const read = await inParallel(take, o.parallel ?? ASK_PARALLEL, async (s) => {
    try {
      return (await s.read()).trim();
    } catch {
      return null;
    }
  });
  const pages: AskPage[] = [];
  let left = total;
  take.forEach((s, i) => {
    const text = read[i];
    if (text === null) return void skipped.push({ id: s.id, why: 'unreadable' });
    if (!text) return void skipped.push({ id: s.id, why: 'empty' });
    if (left < ASK_LEAST) return void skipped.push({ id: s.id, why: 'too much text' });
    const c = cutText(text, Math.min(perTab, left));
    left -= c.text.length;
    pages.push({ id: s.id, title: s.title, url: s.url, text: c.cut ? `${c.text}\n\n${CUT_NOTE}` : c.text, chars: c.text.length, cut: c.cut });
  });
  return { pages, skipped };
}
