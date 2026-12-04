// Finds the person's own things that are close to a text, on this computer (docs/plans/browser-features/3-memory-forms.md,
// the shared local matcher): their notes, the lines of their profile, and the documents of their projects. Only the
// browser's own features call it, behind /api/browser/browsing/; it is no tool of an agent's, and it records no use of
// a note (a note matched here was not needed by an agent, which would change what the tidy-up archives). The other
// sources the plan names (wiki, highlights, pages read, AI chats) come with the features that show them.
import crypto from 'node:crypto';
import path from 'node:path';
import { type DB } from '../db.ts';
import { searchKnowledge } from '../knowledge/search.ts';
import { embed, queryVector } from '../memory/embed.ts';
import { userProfile } from '../memory/profile.ts';
import { findNotes } from '../memory/search.ts';
import { entries, repoRoot, type Place } from '../memory/store.ts';
import { allSpaces } from '../spaces/index.ts';

export type LocalSource = 'notes' | 'profile' | 'docs';

export interface LocalMatch {
  source: LocalSource;
  /** A note's number, a line of the profile ("line:3"), or a document's passage ("kb:12"). */
  ref: string;
  title: string;
  /** The project it is in, or "Notes" or "Profile". */
  place: string;
  passage: string;
  score: number;
  /** How far its similarity stands above the bulk of its source's, in standard deviations, where known. */
  stand?: number;
  /** A document's path and the part of it (a page, a heading). */
  path?: string;
  part?: string;
}

export interface MatchOptions {
  sources: LocalSource[];
  /** The notes' places (every place without it). */
  places?: Place[] | 'all';
  /** The knowledge bases searched for documents (none without them). */
  bases?: string[];
  /** Refs left out. */
  exclude?: Set<string>;
  /** The least similarity by meaning of a profile line that shares no word with the text. */
  floor?: number;
  /** At most this many from each source. */
  limit?: number;
  /** The text's vector when it is at hand (null: words alone). */
  vector?: Float32Array | null;
}

// ---- words -------------------------------------------------------------------------------------------------------------

const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const SMALL = new Set('a an and are as at be by can do for from how i if in is it me my of on or our please so that the their there this to us was we what when where which who why will with you your have has had did does any all one two der die das und oder ist ich sie der el la los las de del y o es le les des et ou est um uma e que'.split(' '));

const stem = (w: string) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 4 && w.endsWith('ing') ? w.slice(0, -3) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/** A text's words that say something, stemmed; pairs of characters in scripts without spaces. */
export function matchWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u)) {
    if (!w) continue;
    if (UNSPACED.test(w)) {
      const c = [...w];
      for (let i = 0; i + 1 < c.length; i++) out.add(c[i] + c[i + 1]);
    } else if (w.length > 1 && !SMALL.has(w)) out.add(stem(w));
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
for (const group of ALIKE) for (const w of group.map(stem)) GROUPS.set(w, [...new Set([...(GROUPS.get(w) ?? []), ...group.map(stem)])]);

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

// ---- the profile -------------------------------------------------------------------------------------------------------

/** The profile's lines (a long line at its sentences), without bare headings. */
export function profileLines(text: string): string[] {
  return text
    .split('\n')
    .flatMap((l) => (l.length > 300 ? l.split(/(?<=[.!?。！？])\s+/) : [l]))
    .map((l) => l.replace(/^\s*(?:[-*•]|#{1,6}|\d+\.)\s+/, '').trim())
    .filter((l) => l && !/^[^:]{0,60}:$/.test(l));
}

const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

const lineVectors = new Map<string, Float32Array>();

async function vectorsOf(db: DB, lines: string[]): Promise<Float32Array[] | null> {
  const key = (l: string) => crypto.createHash('sha1').update(l).digest('hex');
  const missing = lines.filter((l) => !lineVectors.has(key(l)));
  if (missing.length) {
    const made = await embed(db, missing, 'document', { wait: true, timeoutMs: 60_000 }).catch(() => null);
    if (!made) return null;
    missing.forEach((l, i) => lineVectors.set(key(l), made[i]));
    while (lineVectors.size > 2000) lineVectors.delete(lineVectors.keys().next().value!);
  }
  return lines.map((l) => lineVectors.get(key(l))!);
}

async function fromProfile(db: DB, text: string, vector: Float32Array | null, o: MatchOptions): Promise<LocalMatch[]> {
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
  const byMeaning = sims ? all.filter((x) => x.sim >= (o.floor ?? 0.3)).sort((a, b) => b.sim - a.sim).slice(0, Math.max(1, limit - 1)) : [];
  return [...new Set([...byWords, ...byMeaning])].map((x) => ({
    source: 'profile' as const,
    ref: `line:${x.i}`,
    title: 'Your profile',
    place: 'Profile',
    passage: x.passage,
    score: x.words + x.sim,
    ...(sims && sd > 1e-6 ? { stand: (x.sim - mean) / sd } : {}),
  }));
}

// ---- notes -------------------------------------------------------------------------------------------------------------

/** The places a project's notes are in, besides those about the person. */
export function notePlaces(db: DB, project?: string): Place[] {
  const folder = project ? allSpaces(db).find((s) => s.id === project)?.folder : undefined;
  const repo = folder ? (repoRoot(folder) ?? path.resolve(folder)) : null;
  return [{ scope: 'global', scopeKey: '' }, ...(repo ? [{ scope: 'repo' as const, scopeKey: repo }] : [])];
}

/** How many notes (the profile aside) there are in the places. */
export const noteCount = (db: DB, places: Place[]): number => places.reduce((n, p) => n + entries(db, { scope: p.scope, scopeKey: p.scopeKey, kinds: ['note', 'topic', 'finding'], live: Date.now() }).length, 0);

async function fromNotes(db: DB, text: string, vector: Float32Array | null, o: MatchOptions): Promise<LocalMatch[]> {
  const places = o.places ?? 'all';
  const found = await findNotes(db, { places, query: text, kinds: ['note', 'topic', 'finding'], limit: o.limit ?? 5, vector });
  const spaces = allSpaces(db);
  return found
    .filter((f) => f.relevant)
    .map((f) => ({
      source: 'notes' as const,
      ref: String(f.entry.id),
      title: f.entry.text.split('\n')[0].slice(0, 80),
      place: f.entry.scope === 'repo' ? (spaces.find((s) => s.folder && path.resolve(s.folder) === f.entry.scopeKey)?.name ?? 'Notes') : 'Notes',
      passage: f.entry.text,
      score: f.score,
      ...(f.z !== undefined ? { stand: f.z } : {}),
    }));
}

// ---- documents ---------------------------------------------------------------------------------------------------------

async function fromDocs(db: DB, text: string, vector: Float32Array | null, o: MatchOptions): Promise<LocalMatch[]> {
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
    path: h.path,
    ...(h.part ? { part: h.part } : {}),
  }));
}

/** The person's own things close to a text (or a vector of it), the best of each source first. */
export async function matchLocal(db: DB, query: string | Float32Array, o: MatchOptions): Promise<LocalMatch[]> {
  const text = typeof query === 'string' ? query.trim() : '';
  const vector = typeof query !== 'string' ? query : o.vector !== undefined ? o.vector : text ? await queryVector(db, text, { wait: true, timeoutMs: 30_000 }).catch(() => null) : null;
  if (!text && !vector) return [];
  const out: LocalMatch[] = [];
  if (o.sources.includes('profile')) out.push(...(await fromProfile(db, text, vector, o)));
  if (o.sources.includes('notes')) out.push(...(await fromNotes(db, text, vector, o)));
  if (o.sources.includes('docs')) out.push(...(await fromDocs(db, text, vector, o)));
  return o.exclude ? out.filter((m) => !o.exclude!.has(m.ref)) : out;
}
