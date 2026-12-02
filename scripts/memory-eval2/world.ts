// What every replay shares: a scratch copy of the evaluation's base database whose memory tables are rebuilt as they
// were at any moment (notes with their texts then, their vectors, their links), the clock the app's code reads
// (Date.now), and a stand-in for the parts of the app a memory feature is given (Deps) so its own spawn and
// aboutMessage run unchanged.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type { DB } from '../../server/db.ts';
import { memorySchema } from '../../server/memory/store.ts';
import { BYTES, dropVectorCache, quantize, VECTOR_MODEL } from '../../server/memory/vectors.ts';
import { keys as keysMod, triggers } from './optional.ts';
import { DB_BASE, OUT, assertCopy, readJson, readJsonl, sha, type NoteRec, type SessionRec } from './common.ts';

const f32 = (b64: string) => new Float32Array(Buffer.from(b64, 'base64').buffer.slice(0));

export function loadSessions(sets: string[] = ['dev', 'test']): SessionRec[] {
  const kids = path.join(OUT, 'children.jsonl');
  return [...readJsonl<SessionRec>(path.join(OUT, 'sessions.jsonl')).filter((s) => sets.includes(s.set)), ...(sets.includes('child') && fs.existsSync(kids) ? readJsonl<SessionRec>(kids) : [])];
}
export const loadNotes = () => readJson<NoteRec[]>(path.join(OUT, 'notes.json'));

/** A scratch copy of base.db for one run (written next to the run's results, removed with them). */
export function scratchDb(file: string): DB {
  assertCopy(DB_BASE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.copyFileSync(DB_BASE, file);
  const db = new Database(file) as unknown as DB;
  db.pragma('journal_mode = MEMORY');
  db.pragma('synchronous = OFF');
  memorySchema(db);
  // Tables the candidate's own code makes at start (the app calls these when it opens its database).
  triggers?.triggersSchema?.(db);
  return db;
}

// ---- the clock --------------------------------------------------------------------------------------------------

const realNow = Date.now.bind(Date);
let virtual: number | null = null;
/** From now on the app's code reads this time (null: the real one). */
export function setClock(ts: number | null) {
  virtual = ts;
  Date.now = ts == null ? realNow : () => virtual!;
}
export const realTime = realNow;
export async function at<T>(ts: number, fn: () => Promise<T> | T): Promise<T> {
  setClock(ts);
  try {
    return await fn();
  } finally {
    setClock(null);
  }
}

// ---- the store as it was ----------------------------------------------------------------------------------------

type Ev = { at: number; order: number; note: NoteRec; kind: 'create' | 'text' | 'delete'; v: number };

/**
 * Rebuilds the memory tables of a database a step at a time: `advance(ts)` brings the store to how it stood just before ts
 * (notes made, reworded and deleted until then, with the vectors of their texts, and the links of topics to their notes).
 * Use counts are left at zero, as the earlier evaluation did (the app's counters of a moment cannot be known).
 */
export class Store {
  private events: Ev[] = [];
  private ptr = 0;
  private vec: Record<string, string>;
  private made = new Set<number>();
  private linked = new Set<string>();
  private linksOf = new Map<number, [number, number][]>();
  now = 0;
  /**
   * What the use counters read: 'accrue' spreads each note's final hits and uses evenly over its life up to now (the app's
   * counters of a past moment are not kept; the order of notes in a search leans on them), 'zero' leaves them at zero.
   */
  counts: 'accrue' | 'zero' = (process.env.MEMORY_EVAL2_COUNTS as 'accrue' | 'zero') || 'accrue';
  private end = 0;
  private givenFinal = new Map<number, number>();
  /** The keys keys-step.ts wrote, by note: each for the text it was written for (attached only while the note has that text). */
  private keys = new Map<number, { text: string; source: string; note: string; code: string }[]>();
  /** How many keys are attached now (a count for the replay's log). */
  keysAttached = 0;
  /**
   * `o.keys`: attach the keys of OUT/keys.json to their notes as the notes come (a build with keys.ts only; the replay asks for
   * it when its tuning has keys on). Without the file there is nothing to attach (the replay says so).
   */
  constructor(
    readonly db: DB,
    readonly notes: NoteRec[],
    o: { keys?: boolean } = {},
  ) {
    if (o.keys && keysMod?.keysSchema) {
      const kf = path.join(OUT, 'keys.json');
      if (fs.existsSync(kf)) {
        for (const k of (JSON.parse(fs.readFileSync(kf, 'utf8')).keys ?? []) as { entry: number; text: string; source: string; note: string; code: string | null }[])
          if (k.code) (this.keys.get(k.entry) ?? this.keys.set(k.entry, []).get(k.entry)!).push({ text: k.text, source: k.source, note: k.note, code: k.code });
      } else console.warn('keys are on but there is no keys.json (run keys-step first): no note has a key');
      keysMod.keysSchema(db);
      for (const t of ['memory_keys', 'memory_key_vectors', 'memory_keys_tried']) db.prepare(`delete from ${t}`).run();
    }
    // How often each note had been given by the end of the history (the copy's counter): spread over the note's life like the other counters.
    try {
      for (const r of db.prepare('select id, given from memory_entries where given > 0').all() as { id: number; given: number }[]) this.givenFinal.set(r.id, r.given);
    } catch {}
    for (const t of ['memory_entries', 'memory_history', 'memory_links', 'memory_vectors', 'memory_given', 'memory_blocks', 'memory_anchors', 'memory_cursor']) db.prepare(`delete from ${t}`).run();
    for (const t of ['memory_triggers']) if (db.prepare("select 1 from sqlite_master where name = ?").get(t)) db.prepare(`delete from ${t}`).run();
    for (const n of notes) {
      this.events.push({ at: n.created, order: 0, note: n, kind: 'create', v: 0 });
      n.versions.forEach((v, i) => i > 0 && this.events.push({ at: v.at, order: 1, note: n, kind: 'text', v: i }));
      if (n.deleted != null) this.events.push({ at: n.deleted, order: 2, note: n, kind: 'delete', v: 0 });
      for (const c of n.children) {
        for (const id of [n.id, c]) (this.linksOf.get(id) ?? this.linksOf.set(id, []).get(id)!).push([n.id, c]);
      }
    }
    this.end = Math.max(...notes.map((n) => Math.max(n.created, n.hitAt ?? 0, ...n.versions.map((v) => v.at))), 0);
    this.events.sort((a, b) => a.at - b.at || a.order - b.order || a.note.id - b.note.id);
    const f = path.join(OUT, 'vec-docs.json');
    if (!fs.existsSync(f)) throw new Error('no vec-docs.json: run embed-notes first');
    this.vec = JSON.parse(fs.readFileSync(f, 'utf8'));
  }

  private put(n: NoteRec, v: number) {
    const code = this.vec[sha(n.versions[v].text)];
    if (!code) return;
    const q = Buffer.from(quantize(f32(code)));
    if (q.length !== BYTES) return;
    this.db.prepare('insert or replace into memory_vectors (entry, model, code) values (?, ?, ?)').run(n.id, VECTOR_MODEL, q);
  }

  /** The note's keys for this version of its text: those written for exactly this text, with their vectors; the others go (a reworded note's keys are stale). */
  private attachKeys(n: NoteRec, v: number, at: number) {
    if (!this.keys.size) return;
    const mine = this.keys.get(n.id);
    if (!mine) return;
    const db = this.db;
    db.prepare('delete from memory_keys where entry = ?').run(n.id);
    const want = sha(n.versions[v].text);
    const put = db.prepare('insert into memory_keys (entry, text, source, created_at) values (?, ?, ?, ?)');
    const vec = db.prepare('insert into memory_key_vectors (key, model, code) values (?, ?, ?)');
    for (const k of (mine ?? []).filter((k) => k.note === want)) {
      const id = Number(put.run(n.id, k.text, k.source, at).lastInsertRowid);
      const code = Buffer.from(k.code, 'base64');
      if (code.length === BYTES) vec.run(id, VECTOR_MODEL, code);
      this.keysAttached++;
    }
  }

  /** The store as it stood just before `ts`. */
  advance(ts: number) {
    const db = this.db;
    const before = this.ptr;
    db.transaction(() => {
      while (this.ptr < this.events.length && this.events[this.ptr].at < ts) {
        const e = this.events[this.ptr++];
        const n = e.note;
        if (e.kind === 'create') {
          db.prepare(
            "insert into memory_entries (id, scope, scope_key, text, status, created_at, updated_at, session, source, kind, expires_at, title, basis, hits, uses, given) values (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0)",
          ).run(n.id, n.scope, n.scopeKey, n.versions[0].text, n.created, n.created, n.scope === 'session' ? n.scopeKey : null, n.source, n.kind, n.expires, n.title, n.basis);
          this.put(n, 0);
          this.attachKeys(n, 0, e.at);
          this.made.add(n.id);
          for (const [p, c] of this.linksOf.get(n.id) ?? []) {
            const k = `${p}:${c}`;
            if (!this.linked.has(k) && this.made.has(p) && this.made.has(c)) {
              this.linked.add(k);
              db.prepare('insert or ignore into memory_links (parent, child) values (?, ?)').run(p, c);
            }
          }
        } else if (e.kind === 'text') {
          db.prepare('update memory_entries set text = ?, updated_at = ? where id = ?').run(n.versions[e.v].text, e.at, n.id);
          this.put(n, e.v);
          this.attachKeys(n, e.v, e.at);
        } else db.prepare("update memory_entries set status = 'deleted', updated_at = ? where id = ?").run(e.at, n.id);
      }
    })();
    // The app keeps each place's vectors in memory (vectors.ts block) and forgets them when it changes a note itself: it
    // cannot know of changes made straight in the tables.
    if (this.ptr !== before) dropVectorCache(db);
    this.now = ts;
    if (this.counts === 'accrue') {
      const upd = db.prepare('update memory_entries set hits = ?, uses = ?, hit_at = ?, given = ? where id = ?');
      db.transaction(() => {
        for (const n of this.notes) {
          const g = this.givenFinal.get(n.id) ?? 0;
          if (!this.made.has(n.id) || (!n.hits && !n.uses && !g)) continue;
          const share = Math.min(1, Math.max(0, (ts - n.created) / Math.max(1, this.end - n.created)));
          upd.run(Math.floor((n.hits ?? 0) * share), Math.floor((n.uses ?? 0) * share), n.hitAt && n.hitAt <= ts ? n.hitAt : null, Math.floor(g * share), n.id);
        }
      })();
    }
  }
}

// ---- what the app's features are given -------------------------------------------------------------------------------

export interface FakeSession {
  key: string;
  cwd: string;
  title: string;
  /** The typed messages so far, as a timeline's user items. */
  items: { id: string; kind: 'user'; text: string }[];
}

/** A stand-in for the app's Deps: what a memory feature reads of the sessions (summary, timeline) and nothing else. */
export function fakeDeps(db: DB, sessions: Map<string, FakeSession>): any {
  return {
    db,
    app: {},
    broadcast() {},
    toSubscribers() {},
    publicBase: () => 'http://localhost',
    sessions: {
      summary: (key: string) => {
        const s = sessions.get(key);
        return s ? { key, agent: 'claude', cwd: s.cwd, title: s.title, live: { status: 'idle' } } : null;
      },
      timeline: async (key: string) => ({ parser: { items: sessions.get(key)?.items ?? [] }, readMore: async () => {} }),
      runOf: () => undefined,
      controlFor: () => null,
    },
  };
}
