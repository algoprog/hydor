// What of your own things is close to a page, for You've seen this before: the page's text and its vector (made by the caller
// from the embedding model on this computer) against your notes, documents with saved pages and papers, wiki articles and
// highlights, then the decision (decide.ts). No model is called and no network is touched here; a note matched is not a note
// used (matchLocal records nothing, and nothing here writes to memory).
import type { DB } from '../../db.ts';
import { SEEN_SOURCES, type SeenLevel, type SeenMatch, type SeenSource } from '../../../shared/seen.ts';
import { matchLocal, type Match } from '../local-match.ts';
import { barsFor, decide, type Verdict } from './decide.ts';
import { muted, muteKey, tuning } from './store.ts';

/** The most characters of a passage the column gets. */
const SHOWN_CHARS = 400;

export interface SeenQuery {
  /** The page's text (title, description, the start of the article) and its vector. */
  text: string;
  vector: Float32Array;
  /** The page's address: its own saved copy and highlights are left out. */
  url: string;
  /** The page's site: what was marked Not useful there stays out. */
  site: string;
  level: SeenLevel;
}

export interface SeenFound extends Verdict {
  /** Everything found before the decision (for the labelling script and the tests). */
  found: Match[];
}

export async function seenMatches(db: DB, q: SeenQuery): Promise<SeenFound> {
  const bars = barsFor(q.level, tuning(db));
  const sources = SEEN_SOURCES.filter((s) => !bars(s).off);
  const found = sources.length ? await matchLocal(db, q.text, { sources, vector: q.vector, unasked: true, alike: true, allNotes: true, page: q.url, limit: 5 }) : [];
  const not = muted(db, q.site);
  const left = found.filter((m) => !not.has(`${m.source}:${muteKey(m)}`));
  return { found, ...decide(left, bars) };
}

/** "Saved from https://… on 2026-12-03": the line a saved page opens with, which the column says in its own words. */
const SAVED_LINE = /^Saved from \S+ on \d{4}-\d{2}-\d{2}\s*$/;

/**
 * A document's passage as the column reads it: without the markdown heading it opens with (its words are the title) and without
 * the line a saved page says where it came from, which would otherwise run into the sentence after it.
 */
function readable(passage: string): { heading?: string; text: string } {
  let heading: string | undefined;
  const kept: string[] = [];
  for (const line of passage.split('\n')) {
    const h = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (h && heading === undefined && !kept.length) heading = h[1];
    else if (!SAVED_LINE.test(line.trim())) kept.push(line);
  }
  return { heading, text: kept.join(' ').replace(/\s+/g, ' ').trim() };
}

/** A match as the column shows it. */
export function viewOf(m: Match): SeenMatch {
  const source = m.source as SeenSource;
  const doc = source === 'docs' || source === 'wiki';
  const read = doc ? readable(m.passage) : { heading: undefined, text: m.passage.replace(/\s+/g, ' ').trim() };
  const passage = read.text || m.passage.replace(/\s+/g, ' ').trim();
  return {
    source,
    ref: m.ref,
    // A saved page is named by its own title, not by the name of the file it was kept in.
    title: (m.url && read.heading) || m.title || passage.slice(0, 80),
    place: m.place,
    passage: passage.length > SHOWN_CHARS ? `${passage.slice(0, SHOWN_CHARS).trimEnd()}…` : passage,
    ...(m.url ? { url: m.url, saved: true as const } : {}),
    ...(m.path ? { path: m.path } : {}),
    ...(m.page ? { page: m.page } : {}),
  };
}
