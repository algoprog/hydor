// What of your own things is close to a text, found on this computer: by words, and by meaning when search by meaning is on.
// The sources are your memory notes (what Add what Hydor knows matches against what you typed, and what Fill this form
// answers from), the lines of your profile and the passages of your projects' documents (Fill this form), and, for You've
// seen this before, documents with saved pages and papers, wiki articles and your highlights, each by meaning alone with how
// far the match stands out from the rest of its source; pages read and chats join `sources` as the features that need them
// come. It never records that a note was used (a note matched here was not needed by an agent, which would change what the
// tidy-up archives), and nothing here is offered to agents.
import path from 'node:path';
import type { DB } from '../db.ts';
import { alikeKnowledge, searchKnowledge } from '../knowledge/search.ts';
import { baseRows } from '../knowledge/store.ts';
import { isWikiBase, wikiBaseVisible } from '../wiki/knowledge/bindings.ts';
import { highlightKey } from '../../shared/highlights.ts';
import { embed, queryVector, requestVector } from '../memory/embed.ts';
import { userProfile } from '../memory/profile.ts';
import { entries, repoRoot, words, type Place } from '../memory/store.ts';
import { findNotes } from '../memory/search.ts';
import { dot, onVectorSet, type ScanStats } from '../memory/vectors.ts';
import { allSpaces } from '../spaces/index.ts';
import { alikeStats } from './meaning.ts';

export type MatchSource = 'notes' | 'profile' | 'docs' | 'wiki' | 'highlights';

export interface Match {
  source: MatchSource;
  /** A note's number, a line of the profile ("line:3"), or a document's passage ("kb:12"). */
  ref: string;
  title: string;
  /** "Notes" (about you) or the project's name; "Profile"; a knowledge base's name. */
  place: string;
  passage: string;
  score: number;
  /** How far it stands out in meaning against the rest of its source, in standard deviations; null when found by words alone. */
  stand: number | null;
  /** The cosine of the query's vector and the match's, when it was found by meaning. */
  cosine?: number;
  /** How many items of its source the stand-out is measured against (the notes, passages or highlights compared). */
  n?: number;
  /** A document's path and the part of it (a page, a heading). */
  path?: string;
  part?: string;
  /** A saved web page (a document that says where it was saved from): the address it came from. */
  url?: string;
  /** A highlight's page address. */
  page?: string;
}

export interface MatchOptions {
  sources: MatchSource[];
  /** Refs left out. */
  exclude?: Set<string>;
  /** The least `stand` a note matched by meaning needs, beside the source's own bar. */
  floor?: number;
  /** At most this many from each source (without it: 10 notes, 3 lines of the profile, 4 passages). */
  limit?: number;
  /** A project's folder key: its notes too (without it, only notes about you). */
  project?: string;
  /** Every note, about you and in every project (a chip names the project a note is in). */
  allNotes?: boolean;
  /** The knowledge bases searched for documents (none without them). */
  bases?: string[];
  /** The query's vector when the caller has it (null: by words alone). */
  vector?: Float32Array | null;
  /** For what is shown without asking (a chip): a note also needs the cosine memory asks of what it gives unasked. */
  unasked?: boolean;
  /** Documents and wiki by meaning alone, one match a document, with their cosine and stand-out (`bases`: only these). */
  alike?: boolean;
  /** The address of the page the text is from: its own saved copy and highlights are left out (they would only say "you have this"). */
  page?: string;
}

export const projectName = (key: string) => path.basename(key) || key;

/** The projects that have notes, to pick from. */
export function noteProjects(db: DB): { key: string; name: string }[] {
  const keys = new Set<string>();
  for (const e of entries(db, { scope: 'repo', kinds: ['note', 'topic', 'finding'], limit: 5000 })) keys.add(e.scopeKey);
  return [...keys].map((key) => ({ key, name: projectName(key) })).sort((a, b) => a.name.localeCompare(b.name));
}

/** The vectors of lines of your profile, kept while the app runs. */
const lineVectors = new Map<string, Float32Array>();
onVectorSet(() => lineVectors.clear());
function keepLines(lines: string[], vectors: Float32Array[]) {
  vectors.forEach((v, i) => lineVectors.set(lines[i], v));
  while (lineVectors.size > 2000) lineVectors.delete(lineVectors.keys().next().value!);
}

// ---- notes -------------------------------------------------------------------------------------------------------------

/** The folder key a project's notes are kept under, from the project's id. */
export function projectKey(db: DB, id?: string): string | undefined {
  const folder = id ? allSpaces(db).find((s) => s.id === id)?.folder : undefined;
  return folder ? (repoRoot(folder) ?? path.resolve(folder)) : undefined;
}

const notePlaces = (project?: string): Place[] => [{ scope: 'global', scopeKey: '' }, ...(project ? [{ scope: 'repo' as const, scopeKey: project }] : [])];

/** How many notes (the profile aside) there are about you, and in a project. */
export const noteCount = (db: DB, project?: string): number => notePlaces(project).reduce((n, p) => n + entries(db, { scope: p.scope, scopeKey: p.scopeKey, kinds: ['note', 'topic', 'finding'], live: Date.now() }).length, 0);

async function fromNotes(db: DB, query: string, o: MatchOptions): Promise<Match[]> {
  const out: Match[] = [];
  const stats: ScanStats = { n: 0, mean: 0, sd: 0 };
  const found = await findNotes(db, { places: o.allNotes ? 'all' : notePlaces(o.project), query, limit: (o.limit ?? 10) * 2, kinds: ['note', 'topic', 'finding'], vector: o.vector, unasked: o.unasked, stats });
  for (const f of found) {
    const ref = String(f.entry.id);
    if (!f.relevant || o.exclude?.has(ref)) continue;
    if (o.floor !== undefined && f.z !== undefined && f.z < o.floor) continue;
    out.push({
      source: 'notes',
      ref,
      title: f.entry.title ?? '',
      place: f.entry.scope === 'global' ? 'Notes' : projectName(f.entry.scopeKey),
      passage: f.entry.text,
      score: f.score,
      stand: f.z ?? null,
      ...(f.meaning !== undefined ? { cosine: f.meaning } : {}),
      n: stats.n,
    });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, o.limit ?? 10);
}

// ---- words -------------------------------------------------------------------------------------------------------------

const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const SMALL = new Set('a an and are as at be by can do for from how i if in is it me my of on or our please so that the their there this to us was we what when where which who why will with you your have has had did does any all one two der die das und oder ist ich sie der el la los las de del y o es le les des et ou est um uma e que'.split(' '));

const rootOf = (w: string) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 4 && w.endsWith('ing') ? w.slice(0, -3) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/** A text's words that say something, stemmed; pairs of characters in scripts without spaces. */
export function matchWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u)) {
    if (!w) continue;
    if (UNSPACED.test(w)) {
      const c = [...w];
      for (let i = 0; i + 1 < c.length; i++) out.add(c[i] + c[i + 1]);
    } else if (w.length > 1 && !SMALL.has(w)) out.add(rootOf(w));
  }
  return out;
}

/** Words that stand for one another in what forms ask and what people write of themselves. */
const ALIKE: string[][] = [
  ['name', 'surname', 'forename', 'called'],
  ['phone', 'telephone', 'mobile', 'tel'],
  ['email', 'mail'],
  ['city', 'town', 'live', 'lives', 'living', 'based', 'address', 'residence', 'reside', 'street', 'postcode', 'postal', 'zip', 'country', 'region', 'home'],
  ['university', 'school', 'college', 'degree', 'education', 'studied', 'study', 'studies', 'bsc', 'msc', 'phd', 'bachelor', 'master', 'graduated', 'graduation', 'diploma', 'qualification', 'subject', 'major', 'grade', 'gpa'],
  ['company', 'employer', 'work', 'worked', 'job', 'role', 'position', 'title', 'occupation', 'experience', 'engineer', 'developer', 'manager'],
  ['language', 'speak', 'speaks', 'fluent', 'native'],
  ['skill', 'technology', 'technologies', 'tool', 'programming', 'stack'],
  ['website', 'portfolio', 'url', 'github', 'linkedin', 'link', 'homepage', 'web'],
  ['allergy', 'allergic', 'medication', 'medicine', 'medical', 'condition', 'health', 'blood', 'doctor', 'physician', 'surgery', 'vaccination'],
  ['emergency', 'relationship', 'kin', 'partner'],
  ['travel', 'visit', 'arrival', 'arrive', 'departure', 'trip', 'stay', 'accommodation', 'hotel', 'purpose', 'destination'],
  ['passport', 'expiry', 'expires', 'issued'],
  ['diet', 'dietary', 'vegetarian', 'vegan', 'food'],
  ['reference', 'referee', 'supervisor', 'manager'],
  ['hobby', 'hobbies', 'interest', 'interests'],
  ['insurance', 'insurer', 'policy'],
];
const GROUPS = new Map<string, string[]>();
for (const group of ALIKE) for (const w of group.map(rootOf)) GROUPS.set(w, [...new Set([...(GROUPS.get(w) ?? []), ...group.map(rootOf)])]);

const SHAPES: [RegExp, RegExp][] = [
  [/\be-?mail\b/i, /[^\s@]+@[^\s@]+\.[a-z]{2,}/i],
  [/\b(phone|telephone|mobile|tel)\b/i, /\+?\d[\d\s()./-]{6,}\d/],
  [/\b(website|url|portfolio|github|linkedin|homepage)\b/i, /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(com|org|net|io|dev|me|app|gr|de|fr|es|pt|uk|eu)\b/i],
];

/** How much of what a question asks a text has: its words, words that stand for them, and the shape asked for (an address, a number). */
export function wordScore(query: string, text: string): number {
  const q = matchWords(query);
  const t = matchWords(text);
  let score = 0;
  const counted = new Set<string>();
  for (const w of q) {
    if (t.has(w)) (score += 1, counted.add(w));
    else if ((GROUPS.get(w) ?? []).some((x) => t.has(x) && !counted.has(x))) score += 0.5;
  }
  for (const [asks, has] of SHAPES) if (asks.test(query) && has.test(text)) score += 2;
  return score;
}

// ---- the profile (Fill this form) --------------------------------------------------------------------------------------

/** The least similarity by meaning of a profile line that shares no word with the text. */
const PROFILE_ALIKE = 0.3;

/** The profile's lines (a long line at its sentences), without bare headings. */
export function profileLines(text: string): string[] {
  return text
    .split('\n')
    .flatMap((l) => (l.length > 300 ? l.split(/(?<=[.!?。！？])\s+/) : [l]))
    .map((l) => l.replace(/^\s*(?:[-*•]|#{1,6}|\d+\.)\s+/, '').trim())
    .filter((l) => l && !/^[^:]{0,60}:$/.test(l));
}

async function vectorsOf(db: DB, lines: string[]): Promise<Float32Array[] | null> {
  const missing = lines.filter((l) => !lineVectors.has(l));
  if (missing.length) {
    const made = await embed(db, missing, 'document', { wait: true, timeoutMs: 60_000 }).catch(() => null);
    if (!made) return null;
    keepLines(missing, made);
  }
  return lines.every((l) => lineVectors.has(l)) ? lines.map((l) => lineVectors.get(l)!) : null;
}

async function fromProfile(db: DB, text: string, vector: Float32Array | null, o: MatchOptions): Promise<Match[]> {
  const profile = userProfile(db)?.text ?? '';
  const lines = profileLines(profile);
  if (!lines.length) return [];
  const vectors = vector ? await vectorsOf(db, lines) : null;
  const sims = vectors && vector ? vectors.map((v) => dot(v, vector)) : null;
  const mean = sims ? sims.reduce((a, b) => a + b, 0) / sims.length : 0;
  const sd = sims ? Math.sqrt(sims.reduce((a, b) => a + (b - mean) ** 2, 0) / sims.length) : 0;
  const limit = o.limit ?? 3;
  const all = lines.map((passage, i) => ({ i, passage, words: text ? wordScore(text, passage) : 0, sim: sims?.[i] ?? 0 }));
  // A name is asked of nearly every form, and a profile says who it is about at its top, rarely with the word "name".
  if (/\bnames?\b/i.test(text)) for (const x of all.slice(0, 2)) x.words += 0.4;
  const byWords = all.filter((x) => x.words > 0).sort((a, b) => b.words - a.words || b.sim - a.sim || a.i - b.i).slice(0, limit);
  const byMeaning = sims ? all.filter((x) => x.sim >= PROFILE_ALIKE).sort((a, b) => b.sim - a.sim).slice(0, Math.max(1, limit - 1)) : [];
  return [...new Set([...byWords, ...byMeaning])].map((x) => ({
    source: 'profile' as const,
    ref: `line:${x.i}`,
    title: 'Your profile',
    place: 'Profile',
    passage: x.passage,
    score: x.words + x.sim,
    stand: sims && sd > 1e-6 ? (x.sim - mean) / sd : null,
  }));
}

// ---- documents ---------------------------------------------------------------------------------------------------------

async function fromDocs(db: DB, text: string, vector: Float32Array | null, o: MatchOptions): Promise<Match[]> {
  if (!o.bases?.length) return [];
  const r = await searchKnowledge(db, { query: text, within: o.bases, limit: o.limit ?? 4, mode: 'auto', vector });
  const whole = db.prepare('select text from kb_chunks where id = ?');
  return r.hits.map((h) => ({
    source: 'docs' as const,
    ref: h.ref,
    title: h.title,
    place: h.baseName,
    // The whole passage, not the excerpt a search shows.
    passage: (whole.get(Number(h.ref.slice(3))) as { text: string } | undefined)?.text ?? h.text,
    score: h.score,
    stand: null,
    path: h.path,
    ...(h.part ? { part: h.part } : {}),
  }));
}

/** The knowledge bases of one kind that can be searched: wiki articles, or documents (with saved pages and papers). */
const basesOf = (db: DB, wiki: boolean): string[] => baseRows(db).filter((b) => wikiBaseVisible(db, b.id) && isWikiBase(db, b.id) === wiki).map((b) => b.id);

/** "Saved from https://… on 2026-12-03": what a saved web page's first passage says of where it came from. */
const SAVED_FROM = /^Saved from (\S+) on \d{4}-\d{2}-\d{2}/m;
const bare = (u: string) => u.replace(/^[a-z][a-z0-9+.-]*:\/\/(www\.)?/i, '').replace(/[#].*$/s, '').replace(/\/$/, '');

/** A saved page's address, from its first passage (empty: the document is not a saved page). */
function savedFrom(db: DB, doc: number): string {
  const r = db.prepare('select text from kb_chunks where doc = ? order by seq limit 1').get(doc) as { text: string } | undefined;
  return (r && SAVED_FROM.exec(r.text)?.[1]) || '';
}

async function fromKnowledge(db: DB, source: 'docs' | 'wiki', text: string, vector: Float32Array | null, o: MatchOptions): Promise<Match[]> {
  const bases = o.bases?.length ? o.bases : source === 'wiki' || o.alike ? basesOf(db, source === 'wiki') : [];
  if (!bases.length) return [];
  if (!o.alike && source === 'docs') return fromDocs(db, text, vector, o);
  if (!vector) return [];
  const { hits, stats } = alikeKnowledge(db, vector, { bases, limit: o.limit ?? 4 });
  const mine = o.page ? bare(o.page) : '';
  const out: Match[] = [];
  for (const h of hits) {
    const from = source === 'docs' ? savedFrom(db, h.docId) : '';
    // The page's own saved copy: it would only say "you have this".
    if (mine && from && bare(from) === mine) continue;
    out.push({
      source,
      ref: h.ref,
      title: h.title,
      place: h.baseName,
      passage: h.text,
      score: h.cosine,
      stand: stats.sd > 1e-6 && stats.n >= Z_ITEMS ? (h.cosine - stats.mean) / stats.sd : null,
      cosine: h.cosine,
      n: stats.n,
      path: h.path,
      ...(h.part ? { part: h.part } : {}),
      ...(from ? { url: from } : {}),
    });
  }
  return out;
}

/** Fewer items than this in a source and a stand-out means nothing (as notes' own gate has it): the floor alone decides. */
const Z_ITEMS = 12;

// ---- highlights --------------------------------------------------------------------------------------------------------

function fromHighlights(db: DB, vector: Float32Array | null, o: MatchOptions): Match[] {
  if (!vector) return [];
  const { hits, stats } = alikeStats(db, vector, 'highlight', { limit: (o.limit ?? 4) * 2 });
  const get = db.prepare('select id, url, title, text, note from browser_highlights where id = ?');
  const mine = o.page ? highlightKey(o.page) : null;
  const out: Match[] = [];
  for (const h of hits) {
    const r = get.get(h.ref) as { id: string; url: string; title: string; text: string; note: string } | undefined;
    if (!r || o.exclude?.has(r.id)) continue;
    if (mine && highlightKey(r.url) === mine) continue;
    out.push({
      source: 'highlights',
      ref: r.id,
      title: r.title,
      place: 'Highlights',
      passage: r.note ? `${r.text}\n${r.note}` : r.text,
      score: h.score,
      stand: stats.sd > 1e-6 && stats.n >= Z_ITEMS ? (h.score - stats.mean) / stats.sd : null,
      cosine: h.score,
      n: stats.n,
      page: r.url,
    });
    if (out.length >= (o.limit ?? 4)) break;
  }
  return out;
}

// ---- all of them -------------------------------------------------------------------------------------------------------

/** Your own things close to a text, the best of each source first: the profile's lines, notes, then passages. */
export async function matchLocal(db: DB, query: string, o: MatchOptions): Promise<Match[]> {
  const out: Match[] = [];
  if (!query.trim()) return out;
  // The profile and the documents are compared with the text's vector; the notes' search makes its own when not given one.
  const vector = o.vector !== undefined ? o.vector : o.sources.some((s) => s !== 'notes') ? await queryVector(db, query, { wait: true, timeoutMs: 30_000 }).catch(() => null) : null;
  if (o.sources.includes('profile')) out.push(...(await fromProfile(db, query.trim(), vector, o)));
  if (o.sources.includes('notes')) out.push(...(await fromNotes(db, query, o)));
  if (o.sources.includes('docs')) out.push(...(await fromKnowledge(db, 'docs', query, vector, o)));
  if (o.sources.includes('wiki')) out.push(...(await fromKnowledge(db, 'wiki', query, vector, o)));
  if (o.sources.includes('highlights')) out.push(...fromHighlights(db, vector, o));
  return o.exclude ? out.filter((m) => !o.exclude!.has(m.ref)) : out;
}

/** The query's vector, when search by meaning can give it soon. */
export const matchVector = (db: DB, query: string) => requestVector(db, query);

// ---- lines of the profile that fit what you typed (Add what Hydor knows) -----------------------------------------------

/** A line stands for the typed words when it shares one of them, or is this alike in meaning. */
const LINE_ALIKE = 0.45;

/**
 * Lines (of your profile) that fit a text, best first: by the words they share, and by meaning when the model is at hand.
 * Returns their indexes.
 */
export async function matchLines(db: DB, query: string, lines: string[], vector: Float32Array | null, limit: number): Promise<number[]> {
  const asked = words(query).map(stem);
  if (!asked.length) return [];
  let sims: number[] | null = null;
  if (vector) {
    const missing = lines.filter((l) => !lineVectors.has(l));
    // Embedding a profile's lines takes a few seconds the first time; they are kept while the app runs.
    const made = missing.length ? await embed(db, missing, 'document', { timeoutMs: 8000 }) : [];
    if (made) keepLines(missing, made);
    if (lines.every((l) => lineVectors.has(l))) sims = lines.map((l) => dot(vector, lineVectors.get(l)!));
  }
  return lines
    .map((line, i) => {
      const have = new Set(words(line).map(stem));
      const shared = asked.filter((w) => have.has(w)).length;
      const sim = sims?.[i] ?? 0;
      return { i, score: shared + (sim >= LINE_ALIKE ? sim * 4 : 0) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.i);
}

/** A word without its commonest endings, so "photos" finds "photo". */
const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|ers|ies|es|ed|er|s)$/, '') : w);
