// Finding a page by what it said: the words of the query against the passages' index (FTS5, bm25: all the words first, then
// any), the meaning of the query against the passages' vectors when search by meaning is on, each as a list of pages (a page
// counts by its best passage) and the two fused by rank. A result carries the passage that matched and its day. Only the
// pages the person still lets be read are returned: setting on, the site not switched off, not on the never list.
import type { DB } from '../../db.ts';
import { allWords, anyWords } from '../../memory/search.ts';
import { fuse } from '../fuse.ts';
import { browsingAlike } from '../meaning.ts';
import { readVisible } from '../rememberable.ts';
import { snippet } from '../ai-sites/store.ts';
import { readsPrefs } from './switch.ts';
import { READ_FTS, readTables, unpack } from './store.ts';

export interface FoundRead {
  /** The read's number (browser_reads). */
  id: number;
  historyId: number;
  url: string;
  title: string;
  readAt: number;
  /** The passage that matched, whole. */
  text: string;
  /** A line of it around the first word found. */
  line: string;
  seq: number;
  score: number;
}

export interface ReadSearch {
  limit?: number;
  /** The query's vector when the caller has it (null: by words alone); left out: asked. */
  vector?: Float32Array | null;
  waitMs?: number;
  /** Words alone, meaning alone, or both fused (the default). The test of whether full text helps asks each. */
  arm?: 'words' | 'meaning' | 'both';
  /** At most this many pages come back out of the words' and meaning's candidates. */
  candidates?: number;
  /** Do not check the setting and the sites' switches (the offline test, on a corpus made for it). */
  everything?: boolean;
}

const CANDIDATES = 200;

/** The passages whose words match, best first: every word, then any of them. */
export function wordPassages(db: DB, q: string, limit = CANDIDATES * 2): { pid: number; rid: number }[] {
  readTables(db);
  const run = (fts: string | null) => {
    if (!fts) return [];
    try {
      return db.prepare(`select f.rowid as pid, p.read_id as rid from ${READ_FTS} f join browser_read_passages p on p.id = f.rowid where ${READ_FTS} match ? order by bm25(${READ_FTS}) limit ?`).all(fts, limit) as { pid: number; rid: number }[];
    } catch {
      return [];
    }
  };
  const all = run(allWords(q));
  const seen = new Set(all.map((r) => r.pid));
  return [...all, ...run(anyWords(q)).filter((r) => !seen.has(r.pid))];
}

/** A page once, at its best passage, in the order given. */
function pages<T extends { rid: number }>(list: T[]): Map<number, T> {
  const out = new Map<number, T>();
  for (const r of list) if (!out.has(r.rid)) out.set(r.rid, r);
  return out;
}

export async function searchReads(db: DB, q: string, o: ReadSearch = {}): Promise<FoundRead[]> {
  readTables(db);
  const text = q.trim();
  if (!text) return [];
  const prefs = readsPrefs(db);
  if (!o.everything && !prefs.on) return [];
  const arm = o.arm ?? 'both';
  const cand = o.candidates ?? CANDIDATES;
  const byWords = arm === 'meaning' ? new Map<number, { pid: number; rid: number }>() : pages(wordPassages(db, text, cand * 2));
  const alike = arm === 'words' ? [] : await browsingAlike(db, text, ['passage'], { limit: cand * 2, vector: o.vector, waitMs: o.waitMs ?? 250 });
  const byMeaning = pages(alike.map((a) => ({ rid: Number(a.ref.split(':')[0]), seq: Number(a.ref.split(':')[1]), score: a.score })));
  const ranked = fuse(
    [...byWords.keys()].slice(0, cand).map(String),
    [...byMeaning.keys()].slice(0, cand).map(String),
  );
  const get = db.prepare('select id, history_id as historyId, url, title, read_at as readAt, text_z as z from browser_reads where id = ?');
  const byId = db.prepare('select seq, start_at as a, end_at as b from browser_read_passages where id = ?');
  const bySeq = db.prepare('select seq, start_at as a, end_at as b from browser_read_passages where read_id = ? and seq = ?');
  const out: FoundRead[] = [];
  for (const [i, key] of ranked.entries()) {
    const rid = Number(key);
    const r = get.get(rid) as { id: number; historyId: number; url: string; title: string; readAt: number; z: Buffer } | undefined;
    if (!r || (!o.everything && !readVisible(db, r.url, prefs))) continue;
    const w = byWords.get(rid);
    const m = byMeaning.get(rid) as { seq: number } | undefined;
    const at = (w ? byId.get(w.pid) : m ? bySeq.get(rid, m.seq) : undefined) as { seq: number; a: number; b: number } | undefined;
    if (!at) continue;
    const body = unpack(r.z).slice(at.a, at.b);
    out.push({ id: r.id, historyId: r.historyId, url: r.url, title: r.title, readAt: r.readAt, text: body, line: snippet(body, text), seq: at.seq, score: 1 / (1 + i) });
    if (out.length >= (o.limit ?? 10)) break;
  }
  return out;
}
