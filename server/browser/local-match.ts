// What of your own things is close to a text, found on this computer: by words, and by meaning when search by meaning is on.
// For now the one source is your memory notes (what Add what Hydor knows matches against what you typed); documents, wiki,
// highlights, pages read and chats join `sources` as the features that need them come. It never records that a note was used,
// and nothing here is offered to agents.
import path from 'node:path';
import type { DB } from '../db.ts';
import { embed, requestVector } from '../memory/embed.ts';
import { entries, words, type Place } from '../memory/store.ts';
import { findNotes } from '../memory/search.ts';
import { dot } from '../memory/vectors.ts';

export type MatchSource = 'notes';

export interface Match {
  source: MatchSource;
  ref: string;
  title: string;
  /** "Notes" (about you) or the project's name. */
  place: string;
  passage: string;
  score: number;
  /** How far it stands out in meaning against the rest of its source, in standard deviations; null when found by words alone. */
  stand: number | null;
}

export interface MatchOptions {
  sources: MatchSource[];
  /** Refs left out. */
  exclude?: Set<string>;
  /** The least `stand` a match by meaning needs, beside the source's own bar. */
  floor?: number;
  limit?: number;
  /** A project's folder key: its notes too (without it, only notes about you). */
  project?: string;
  /** The query's vector when the caller has it (null: by words alone). */
  vector?: Float32Array | null;
}

export const projectName = (key: string) => path.basename(key) || key;

/** The projects that have notes, to pick from. */
export function noteProjects(db: DB): { key: string; name: string }[] {
  const keys = new Set<string>();
  for (const e of entries(db, { scope: 'repo', kinds: ['note', 'topic', 'finding'], limit: 5000 })) keys.add(e.scopeKey);
  return [...keys].map((key) => ({ key, name: projectName(key) })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function matchLocal(db: DB, query: string, o: MatchOptions): Promise<Match[]> {
  const out: Match[] = [];
  if (!query.trim()) return out;
  if (o.sources.includes('notes')) {
    const places: Place[] = [{ scope: 'global', scopeKey: '' }, ...(o.project ? [{ scope: 'repo' as const, scopeKey: o.project }] : [])];
    const found = await findNotes(db, { places, query, limit: (o.limit ?? 10) * 2, kinds: ['note', 'topic', 'finding'], vector: o.vector });
    for (const f of found) {
      const ref = String(f.entry.id);
      if (!f.relevant || o.exclude?.has(ref)) continue;
      if (o.floor !== undefined && f.z !== undefined && f.z < o.floor) continue;
      out.push({ source: 'notes', ref, title: f.entry.title ?? '', place: f.entry.scope === 'global' ? 'Notes' : projectName(f.entry.scopeKey), passage: f.entry.text, score: f.score, stand: f.z ?? null });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, o.limit ?? 10);
}

/** The query's vector, when search by meaning can give it soon. */
export const matchVector = (db: DB, query: string) => requestVector(db, query);

const lineVectors = new Map<string, Float32Array>();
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
    made?.forEach((v, i) => lineVectors.set(missing[i], v));
    while (lineVectors.size > 500) lineVectors.delete(lineVectors.keys().next().value!);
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
