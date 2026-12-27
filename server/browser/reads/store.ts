// The pages you read, kept on this computer (Remember what pages say, off at first): each page's text once, compressed, as the
// browser read it; its passages as places in that text; their words in an index that leaves nothing of a deleted one in the
// file (secure-fts.ts); and, when search by meaning is on, a vector of each passage (browser_vectors, kind `passage`, ref
// `<read id>:<seq>`, made in the background by meaning.ts). A row belongs to a page of the history (browser_history): when that
// page goes (removed, cleared, trimmed) so do its text, passages, words and vectors. Kept apart from memory and from the app's
// own search: only your address bar, your search box, the Browser's own routes and agents' reading_search read it.
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import type { DB } from '../../db.ts';
import { dropVectors, vectorTable } from '../meaning.ts';
import { historyUrl, table as historyTable } from '../history.ts';
import { emptyLog, ftsAdd, ftsRemove, secureFts, secureWrite } from '../secure-fts.ts';
import { hostOf } from './never.ts';
import { cutPassages, MAX_TEXT } from './passages.ts';

export const READ_FTS = 'browser_read_fts';

/** Why a page was kept: which rule fired. */
export const READ_WHY = ['dwell', 'scroll', 'reader', 'highlight', 'saved', 'later'] as const;
export type ReadWhy = (typeof READ_WHY)[number];

/** A page with less text than this, or more than this share of it links, is kept as title and address only. */
export const MIN_BODY = 500;
export const MAX_LINK_SHARE = 0.6;
/** A page read again replaces its text only when this share of its passages changed. */
const CHANGED = 0.1;

const ready = new WeakSet<DB>();
export function readTables(db: DB) {
  if (ready.has(db)) return;
  historyTable(db);
  db.exec(`
    create table if not exists browser_reads (
      id integer primary key autoincrement,
      history_id integer not null unique,
      url text not null,
      title text not null default '',
      site text not null default '',
      lang text not null default '',
      read_at integer not null,
      why text not null,
      bytes integer not null default 0,
      hash text not null default '',
      text_z blob not null
    );
    create index if not exists browser_reads_read_at on browser_reads (read_at);
    create table if not exists browser_read_passages (
      id integer primary key autoincrement,
      read_id integer not null,
      seq integer not null,
      start_at integer not null,
      end_at integer not null,
      hash text not null
    );
    create index if not exists browser_read_passages_read on browser_read_passages (read_id, seq);
    create table if not exists browser_reads_forgotten (hash text primary key, at integer not null);
  `);
  secureFts(db, READ_FTS);
  ready.add(db);
}

export const pack = (s: string) => zlib.deflateSync(Buffer.from(s, 'utf8'));
export const unpack = (b: Buffer) => (b.length ? zlib.inflateSync(b).toString('utf8') : '');
const sha = (s: string) => crypto.createHash('sha1').update(s).digest('base64url').slice(0, 22);
const forgetKey = (url: string) => crypto.createHash('sha256').update(url).digest('hex');

// ---- what a vector is made from ---------------------------------------------------------------------------------

/** What a passage's vector is made from: the page's title in front of the passage, as the documents' passages are. */
const embedText = (title: string, text: string) => (title ? `${title}\n${text}` : text);

export const passageRef = (readId: number, seq: number) => `${readId}:${seq}`;

/** Passages without a vector of `model`, the newest pages first (meaning.ts makes them). */
export function missingPassages(db: DB, model: string, limit: number): { ref: string; text: string }[] {
  readTables(db);
  vectorTable(db);
  const rows = db
    .prepare(
      `select p.read_id as rid, p.seq as seq, p.start_at as a, p.end_at as b, r.title as title, r.text_z as z
       from browser_read_passages p join browser_reads r on r.id = p.read_id
       left join browser_vectors v on v.kind = 'passage' and v.ref = (p.read_id || ':' || p.seq) and ? in (v.model, v.other_model)
       where v.ref is null order by r.read_at desc, p.read_id desc, p.seq limit ?`,
    )
    .all(model, limit) as { rid: number; seq: number; a: number; b: number; title: string; z: Buffer }[];
  const text = new Map<number, string>();
  return rows.map((r) => {
    if (!text.has(r.rid)) text.set(r.rid, unpack(r.z));
    return { ref: passageRef(r.rid, r.seq), text: embedText(r.title, text.get(r.rid)!.slice(r.a, r.b)) };
  });
}

/** What a passage's vector is made from now (null: the passage is gone), to tell whether it is still as it was embedded. */
export function passageEmbedText(db: DB, ref: string): string | null {
  readTables(db);
  const [rid, seq] = ref.split(':').map(Number);
  const r = db
    .prepare('select p.start_at as a, p.end_at as b, r.title as title, r.text_z as z from browser_read_passages p join browser_reads r on r.id = p.read_id where p.read_id = ? and p.seq = ?')
    .get(rid, seq) as { a: number; b: number; title: string; z: Buffer } | undefined;
  return r ? embedText(r.title, unpack(r.z).slice(r.a, r.b)) : null;
}

// ---- deleting ---------------------------------------------------------------------------------------------------

interface Gone {
  id: number;
  text_z: Buffer;
}

/** Takes these reads out with all they have: their words in the index, passages, vectors and text. Inside a secureWrite. */
function dropRows(db: DB, rows: Gone[]) {
  const passages = db.prepare('select id, seq, start_at as a, end_at as b from browser_read_passages where read_id = ?');
  const delP = db.prepare('delete from browser_read_passages where read_id = ?');
  const delR = db.prepare('delete from browser_reads where id = ?');
  for (const r of rows) {
    const text = unpack(r.text_z);
    const ps = passages.all(r.id) as { id: number; seq: number; a: number; b: number }[];
    for (const p of ps) ftsRemove(db, READ_FTS, p.id, text.slice(p.a, p.b));
    dropVectors(db, 'passage', ps.map((p) => passageRef(r.id, p.seq)));
    delP.run(r.id);
    delR.run(r.id);
  }
}

const rowsOf = (db: DB, where: string, ...args: (string | number)[]) => db.prepare(`select id, text_z from browser_reads ${where}`).all(...args) as Gone[];

/** The log is emptied after a deletion that happened inside someone else's transaction (a trim of the history). */
const logPending = new WeakSet<DB>();
function afterDelete(db: DB, n: number) {
  if (!n) return;
  if (db.inTransaction) logPending.add(db);
  else emptyLog(db);
}
/** Empties the write-ahead log when a deletion left it for later. */
export function flushReadsLog(db: DB) {
  if (logPending.has(db) && !db.inTransaction) {
    logPending.delete(db);
    emptyLog(db);
  }
}

/** After history pages went: no text, passage, word or vector stays of a page that is not there. */
export function sweepReads(db: DB): number {
  readTables(db);
  const rows = rowsOf(db, 'where history_id not in (select id from browser_history)');
  if (!rows.length) return 0;
  secureWrite(db, () => dropRows(db, rows));
  afterDelete(db, rows.length);
  return rows.length;
}

/** A page of the history was removed: its text goes with it. */
export function dropReadsOfHistory(db: DB, historyIds: number[]): number {
  readTables(db);
  let rows: Gone[] = [];
  for (const id of historyIds) rows = rows.concat(rowsOf(db, 'where history_id = ?', id));
  if (!rows.length) return 0;
  secureWrite(db, () => dropRows(db, rows));
  afterDelete(db, rows.length);
  return rows.length;
}

/** Forget this page's text: it goes, and the page is not kept again (its history row stays). Returns whether there was a text. */
export function forgetRead(db: DB, id: number, now = Date.now()): boolean {
  readTables(db);
  const r = db.prepare('select id, text_z, url from browser_reads where id = ?').get(id) as (Gone & { url: string }) | undefined;
  if (!r) return false;
  secureWrite(db, () => {
    dropRows(db, [r]);
    db.prepare('insert or replace into browser_reads_forgotten (hash, at) values (?, ?)').run(forgetKey(r.url), now);
  });
  emptyLog(db);
  return true;
}

/** Forget the text of a page by its address (the History row's ⋯ for a page that has none kept is a no-op that still keeps it from being kept). */
export function forgetReadOfUrl(db: DB, url: string, now = Date.now()): boolean {
  readTables(db);
  const u = historyUrl(url);
  if (!u) return false;
  const r = db.prepare('select id from browser_reads where url = ?').get(u) as { id: number } | undefined;
  if (r) return forgetRead(db, r.id, now);
  db.prepare('insert or replace into browser_reads_forgotten (hash, at) values (?, ?)').run(forgetKey(u), now);
  return false;
}

export function isForgotten(db: DB, url: string): boolean {
  readTables(db);
  return !!db.prepare('select 1 from browser_reads_forgotten where hash = ?').get(forgetKey(url));
}

/** Clear browsing data: every page's text, or those read since `since`. All time also takes the list of forgotten pages. */
export function clearReads(db: DB, since?: number): number {
  readTables(db);
  const rows = since === undefined ? rowsOf(db, '') : rowsOf(db, 'where read_at >= ?', since);
  secureWrite(db, () => {
    dropRows(db, rows);
    if (since === undefined) db.prepare('delete from browser_reads_forgotten').run();
  });
  if (rows.length || since === undefined) emptyLog(db);
  return rows.length;
}

// ---- keeping ----------------------------------------------------------------------------------------------------

export interface ReadIn {
  url: string;
  title: string;
  /** The page's text as the browser read it (cut at 60,000 characters). */
  text: string;
  why: ReadWhy;
  lang?: string;
  /** The share of the text that is the text of links, from 0 to 1, when the reader knows. */
  linkShare?: number;
}

export type Saved = { read: number; change: 'new' | 'text' | 'moved' | 'none'; passages: number } | null;

const tidy = (t: string) => t.replace(/[ \t\f\v ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/**
 * Keeps a page that was read. Null when it is not a page of the history (it is kept only while the history has it), was
 * forgotten, or has nothing to keep. A page of too little text, or mostly links, is kept as title and address alone. A page read
 * again moves its read time, and replaces its text only when more than a tenth of its passages changed.
 */
export function saveRead(db: DB, r: ReadIn, now = Date.now()): Saved {
  readTables(db);
  flushReadsLog(db);
  const u = historyUrl(r.url);
  if (!u || isForgotten(db, u)) return null;
  const h = db.prepare('select id, title from browser_history where url = ?').get(u) as { id: number; title: string } | undefined;
  if (!h) return null;
  const body = tidy(r.text).slice(0, MAX_TEXT);
  const thin = body.length < MIN_BODY || (r.linkShare ?? 0) > MAX_LINK_SHARE;
  const text = thin ? '' : body;
  const spans = thin ? [] : cutPassages(text);
  const hashes = spans.map((s) => sha(text.slice(s.start, s.end)));
  const title = (r.title || h.title || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const row = db.prepare('select id, title, hash, read_at from browser_reads where history_id = ?').get(h.id) as { id: number; title: string; hash: string; read_at: number } | undefined;
  const whole = sha(hashes.join(','));

  if (row) {
    const old = new Set((db.prepare('select hash from browser_read_passages where read_id = ?').all(row.id) as { hash: string }[]).map((p) => p.hash));
    const fresh = hashes.filter((x) => !old.has(x)).length;
    const same = row.hash === whole || (old.size > 0 && hashes.length > 0 && fresh / hashes.length <= CHANGED) || (old.size === 0 && hashes.length === 0);
    if (same) {
      const titleChanged = title !== row.title && !!title;
      db.transaction(() => {
        db.prepare('update browser_reads set read_at = ?, title = ?, lang = ? where id = ?').run(now, titleChanged ? title : row.title, r.lang ?? '', row.id);
        // A new title is in front of what each passage's vector is made from.
        if (titleChanged) {
          const seqs = db.prepare('select seq from browser_read_passages where read_id = ?').all(row.id) as { seq: number }[];
          dropVectors(db, 'passage', seqs.map((s) => passageRef(row.id, s.seq)));
        }
      })();
      return { read: row.id, change: titleChanged ? 'text' : 'moved', passages: old.size };
    }
  }

  const id = secureWrite(db, () => {
    if (row) {
      const old = db.prepare('select id, text_z from browser_reads where id = ?').get(row.id) as Gone;
      dropRows(db, [old]);
    }
    const res = db
      .prepare('insert into browser_reads (history_id, url, title, site, lang, read_at, why, bytes, hash, text_z) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(h.id, u, title, hostOf(u), r.lang ?? '', now, r.why, text.length, whole, text ? pack(text) : Buffer.alloc(0));
    const rid = Number(res.lastInsertRowid);
    const add = db.prepare('insert into browser_read_passages (read_id, seq, start_at, end_at, hash) values (?, ?, ?, ?, ?)');
    spans.forEach((s, seq) => {
      const pid = Number(add.run(rid, seq, s.start, s.end, hashes[seq]).lastInsertRowid);
      ftsAdd(db, READ_FTS, pid, text.slice(s.start, s.end));
    });
    return rid;
  });
  if (row) afterDelete(db, 1);
  return { read: id, change: row ? 'text' : 'new', passages: spans.length };
}

// ---- reading ----------------------------------------------------------------------------------------------------

export interface ReadRow {
  id: number;
  historyId: number;
  url: string;
  title: string;
  site: string;
  lang: string;
  readAt: number;
  why: string;
  bytes: number;
  /** Whether any text was kept (not only the title and address). */
  text: boolean;
}

const cols = 'id, history_id as historyId, url, title, site, lang, read_at as readAt, why, bytes, length(text_z) > 0 as hasText';
const rowOf = (r: Omit<ReadRow, 'text'> & { hasText: number }): ReadRow => ({ id: r.id, historyId: r.historyId, url: r.url, title: r.title, site: r.site, lang: r.lang, readAt: r.readAt, why: r.why, bytes: r.bytes, text: !!r.hasText });

export function readById(db: DB, id: number): ReadRow | null {
  readTables(db);
  const r = db.prepare(`select ${cols} from browser_reads where id = ?`).get(id) as (Omit<ReadRow, 'text'> & { hasText: number }) | undefined;
  return r ? rowOf(r) : null;
}

export function readOfUrl(db: DB, url: string): ReadRow | null {
  readTables(db);
  const u = historyUrl(url);
  const r = u ? (db.prepare(`select ${cols} from browser_reads where url = ?`).get(u) as (Omit<ReadRow, 'text'> & { hasText: number }) | undefined) : undefined;
  return r ? rowOf(r) : null;
}

/** The text of a read as it was kept. */
export function readText(db: DB, id: number): string | null {
  readTables(db);
  const r = db.prepare('select text_z from browser_reads where id = ?').get(id) as { text_z: Buffer } | undefined;
  return r ? unpack(r.text_z) : null;
}

export interface ReadsStatus {
  pages: number;
  /** Pages with text kept (the others are title and address only). */
  withText: number;
  passages: number;
  /** Passages waiting for a vector. */
  vectorsWaiting: number;
  /** The text kept, in bytes before compression. */
  bytes: number;
}

export function readsStatus(db: DB, model: string): ReadsStatus {
  readTables(db);
  vectorTable(db);
  const a = db.prepare('select count(*) as pages, coalesce(sum(length(text_z) > 0), 0) as withText, coalesce(sum(bytes), 0) as bytes from browser_reads').get() as { pages: number; withText: number; bytes: number };
  const p = (db.prepare('select count(*) as n from browser_read_passages').get() as { n: number }).n;
  const w = (db.prepare("select count(*) as n from browser_read_passages p left join browser_vectors v on v.kind = 'passage' and v.ref = (p.read_id || ':' || p.seq) and v.model = ? where v.ref is null").get(model) as { n: number }).n;
  return { ...a, passages: p, vectorsWaiting: w };
}

/** Which of these pages of the history have text kept (a page with title and address only does not). */
export function keptHistoryIds(db: DB, ids: number[]): Set<number> {
  readTables(db);
  const has = db.prepare('select 1 from browser_reads where history_id = ? and length(text_z) > 0');
  return new Set(ids.filter((id) => has.get(id)));
}
