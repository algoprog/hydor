// The tables of the AI chats kept (store.ts writes them) and what the vectors of their exchanges are made from (meaning.ts).
import zlib from 'node:zlib';
import type { DB } from '../../db.ts';
import { secureFts } from '../secure-fts.ts';

export const CHAT_FTS = 'ai_chat_fts';

const ready = new WeakSet<DB>();
export function chatTables(db: DB) {
  if (ready.has(db)) return;
  db.exec(`
    create table if not exists ai_chats (
      id integer primary key autoincrement,
      site text not null,
      conv_id text not null,
      url text not null default '',
      title text not null default '',
      started_at integer not null,
      updated_at integer not null,
      messages integer not null default 0,
      unique (site, conv_id)
    );
    create index if not exists ai_chats_updated on ai_chats (updated_at);
    create table if not exists ai_chat_messages (
      chat_id integer not null,
      seq integer not null,
      role text not null,
      mid text,
      at integer,
      text_z blob not null,
      primary key (chat_id, seq)
    );
    create table if not exists ai_chat_chunks (
      id integer primary key autoincrement,
      chat_id integer not null,
      seq integer not null,
      roles text not null,
      first integer not null,
      last integer not null,
      text_z blob not null
    );
    create index if not exists ai_chat_chunks_chat on ai_chat_chunks (chat_id, seq);
    create table if not exists ai_chats_forgotten (hash text primary key, at integer not null);
  `);
  secureFts(db, CHAT_FTS);
  ready.add(db);
}

export const pack = (s: string) => zlib.deflateSync(Buffer.from(s, 'utf8'));
export const unpack = (b: Buffer) => zlib.inflateSync(b).toString('utf8');

/** What an exchange's vector is made from: its chat's title in front of its words, as a document's passages are. */
const embedText = (title: string, text: string) => (title ? `${title}\n${text}` : text);

/** Exchanges without a vector of `model`, the newest chats first. */
export function missingChatChunks(db: DB, model: string, limit: number): { ref: string; text: string }[] {
  chatTables(db);
  return (
    db
      .prepare(
        `select c.id as id, h.title as title, c.text_z as z from ai_chat_chunks c join ai_chats h on h.id = c.chat_id
         left join browser_vectors v on v.kind = 'chat' and v.ref = cast(c.id as text) and ? in (v.model, v.other_model)
         where v.ref is null order by h.updated_at desc, c.id desc limit ?`,
      )
      .all(model, limit) as { id: number; title: string; z: Buffer }[]
  ).map((r) => ({ ref: String(r.id), text: embedText(r.title, unpack(r.z)) }));
}

export function chatChunkText(db: DB, ref: string): string | null {
  chatTables(db);
  const r = db.prepare('select h.title as title, c.text_z as z from ai_chat_chunks c join ai_chats h on h.id = c.chat_id where c.id = ?').get(Number(ref)) as { title: string; z: Buffer } | undefined;
  return r ? embedText(r.title, unpack(r.z)) : null;
}
