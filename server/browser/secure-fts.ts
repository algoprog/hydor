// Full-text indexes whose deleted words leave no trace in the database file, for the private stores of what the browser keeps
// (the AI chats now; the pages read later use the same). The index is FTS5's contentless kind (the words are stored once, in
// the store's own compressed text) with its secure-delete option, and every write to it happens with SQLite's secure_delete
// on, so freed pages are zeroed (FTS5's own merges free pages when rows are added too). A row is taken out by giving the
// index exactly the words it was given, so the store must be able to say them again. After deleting, the write-ahead log is
// emptied: it holds the pages as they were.
//
// Not contentless_delete=1: its deletions are marks, and the words stay in the file until the index is merged.
import type { DB } from '../db.ts';

const NAME = /^[a-z][a-z0-9_]{0,40}$/;
const check = (name: string) => {
  if (!NAME.test(name)) throw new Error(`Not a table name: ${name}`);
  return name;
};

/** Makes the index (one column of words), with secure deletion on. */
export function secureFts(db: DB, name: string) {
  const t = check(name);
  db.exec(`create virtual table if not exists ${t} using fts5(text, content='', tokenize='unicode61 remove_diacritics 2')`);
  db.prepare(`insert into ${t}(${t}, rank) values ('secure-delete', 1)`).run();
}

/** A transaction in which whatever is freed is zeroed. Every write to the index, and every deletion from the store, goes in one. */
export function secureWrite<T>(db: DB, fn: () => T): T {
  const was = Number(db.pragma('secure_delete', { simple: true }));
  db.pragma('secure_delete = ON');
  try {
    return db.transaction(fn)();
  } finally {
    db.pragma(`secure_delete = ${was}`);
  }
}

export function ftsAdd(db: DB, name: string, rowid: number, text: string) {
  db.prepare(`insert into ${check(name)} (rowid, text) values (?, ?)`).run(rowid, text);
}

/** Takes a row out: `text` must be what it was added with. */
export function ftsRemove(db: DB, name: string, rowid: number, text: string) {
  const t = check(name);
  db.prepare(`insert into ${t} (${t}, rowid, text) values ('delete', ?, ?)`).run(rowid, text);
}

/** The write-ahead log is emptied, so what was deleted is not in it either. */
export function emptyLog(db: DB) {
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // Busy now: the next checkpoint empties it.
  }
}
