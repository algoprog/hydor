// The AI chats kept on this computer (Keep my chats, and Bring in's whole conversations): each chat's messages, compressed,
// and its exchanges (a question and its answer, cut like a document's passages when long), indexed by their words in an index
// that leaves nothing of a deleted one in the file (secure-fts.ts) and, when search by meaning is on, by vectors of their own
// (browser_vectors, kind `chat`). Kept apart from memory: not notes, not in the app's search of its own things. Only your
// search box, the Browser's AI chats and agents' reading_search read it. Up to 2 years or 5,000 chats, the oldest out first.
import crypto from 'node:crypto';
import { chatSiteName, type AiChat, type AiChatMessage, type AiChatSite } from '../../../shared/ai-chats.ts';
import type { DB } from '../../db.ts';
import { passages } from '../../knowledge/indexer.ts';
import { allWords, anyWords } from '../../memory/search.ts';
import { browsingAlike, dropVectors } from '../meaning.ts';
import { emptyLog, ftsAdd, ftsRemove, secureWrite } from '../secure-fts.ts';
import { CHAT_FTS, chatTables, pack, unpack } from './chunks.ts';
import type { ReadMessage } from './reader-script.ts';

export const MAX_CHATS = 5000;
export const MAX_AGE = 2 * 365 * 86_400_000;
const MAX_MESSAGES = 3000;
const RRF_K = 8;
const RRF_MEANING = 0.8;

export interface Msg {
  role: 'user' | 'assistant';
  text: string;
  /** The message's id on its page, when it has one. */
  id?: string;
  at?: number;
}

// ---- putting a read together with what is kept -------------------------------------------------------------------

const same = (a: Msg | ReadMessage, b: Msg | ReadMessage) => (a.id && b.id ? a.id === b.id : a.role === b.role && a.text === b.text);

/**
 * What is kept of a conversation after a read of its page. A long conversation draws only some of its messages: either the
 * page holds them all by id with the far ones empty (those keep their kept words; ones it no longer lists are gone, as after
 * an edit), or it holds only a window of them, which is laid over the kept ones where it matches. A read that matches nothing
 * kept replaces it.
 */
export function mergeMessages(kept: Msg[], read: ReadMessage[]): Msg[] {
  const clean = (m: ReadMessage, old?: Msg): Msg => ({ role: m.role, text: m.text || old?.text || '', ...(m.id ? { id: m.id } : {}), ...(old?.at ? { at: old.at } : {}) });
  const byId = new Map(kept.filter((m) => m.id).map((m) => [m.id!, m]));
  if (read.some((m) => !m.text) && read.every((m) => m.id)) return read.map((m) => clean(m, byId.get(m.id!))).filter((m) => m.text);
  const win = read.filter((m) => m.text);
  if (!win.length) return kept;
  if (!kept.length) return win.map((m) => clean(m));
  // Where the window first meets what is kept.
  let i = -1;
  let p = -1;
  for (let a = 0; a < win.length && i < 0; a++) {
    const at = kept.findIndex((k) => same(k, win[a]));
    if (at >= 0) {
      i = a;
      p = at;
    }
  }
  if (i < 0) return win.map((m) => clean(m));
  const head = kept.slice(0, Math.max(0, p - i));
  const body = win.map((m) => clean(m, m.id ? byId.get(m.id) : undefined));
  // A window that ends inside what is kept, matching it all the way, leaves what comes after it.
  const end = p + (win.length - i);
  const inside = end < kept.length && win.slice(i).every((m, n) => same(kept[p + n], m));
  return [...head, ...body, ...(inside ? kept.slice(end) : [])];
}

// ---- exchanges --------------------------------------------------------------------------------------------------

interface Chunk {
  roles: string;
  first: number;
  last: number;
  text: string;
}

/** The exchanges of a conversation: each question with what answered it, a long one cut like a document's passages. */
export function exchanges(site: string, messages: Msg[]): Chunk[] {
  const them = chatSiteName(site.replace(/-export$/, ''));
  const out: Chunk[] = [];
  let start = 0;
  for (let i = 1; i <= messages.length; i++) {
    if (i < messages.length && !(messages[i].role === 'user' && messages[i - 1].role !== 'user')) continue;
    const part = messages.slice(start, i);
    const text = part.map((m) => `${m.role === 'user' ? 'You' : them}: ${m.text}`).join('\n\n');
    const roles = [...new Set(part.map((m) => m.role))].join(',');
    for (const p of passages(text)) out.push({ roles, first: start, last: i - 1, text: p.text });
    start = i;
  }
  return out;
}

// ---- writing ----------------------------------------------------------------------------------------------------

/** What names a conversation wherever it came from: a forgotten one is not kept again, from its page or from an export. */
const forgetKey = (site: string, convId: string) => crypto.createHash('sha256').update(`${site.replace(/-export$/, '')}\n${convId}`).digest('hex');

export function isForgotten(db: DB, site: string, convId: string): boolean {
  chatTables(db);
  return !!db.prepare('select 1 from ai_chats_forgotten where hash = ?').get(forgetKey(site, convId));
}

interface Row {
  id: number;
  site: AiChatSite;
  conv_id: string;
  url: string;
  title: string;
  started_at: number;
  updated_at: number;
  messages: number;
}

const messagesOf = (db: DB, chat: number): Msg[] =>
  (db.prepare('select role, mid, at, text_z from ai_chat_messages where chat_id = ? order by seq').all(chat) as { role: Msg['role']; mid: string | null; at: number | null; text_z: Buffer }[]).map((r) => ({
    role: r.role,
    text: unpack(r.text_z),
    ...(r.mid ? { id: r.mid } : {}),
    ...(r.at ? { at: r.at } : {}),
  }));

/** Takes these exchanges out: their words, their vectors and their text. Inside a secureWrite. */
function dropChunks(db: DB, rows: { id: number; text_z: Buffer }[]) {
  const del = db.prepare('delete from ai_chat_chunks where id = ?');
  for (const r of rows) {
    ftsRemove(db, CHAT_FTS, r.id, unpack(r.text_z));
    del.run(r.id);
  }
  dropVectors(db, 'chat', rows.map((r) => String(r.id)));
}

/** Writes the exchanges of a chat, leaving those that did not change (their vectors stay). Inside a secureWrite. */
function writeChunks(db: DB, chat: number, next: Chunk[], titleChanged: boolean) {
  const old = db.prepare('select id, seq, first, last, text_z from ai_chat_chunks where chat_id = ? order by seq').all(chat) as { id: number; seq: number; first: number; last: number; text_z: Buffer }[];
  let keep = 0;
  while (keep < old.length && keep < next.length && old[keep].first === next[keep].first && old[keep].last === next[keep].last && unpack(old[keep].text_z) === next[keep].text) keep++;
  dropChunks(db, old.slice(keep));
  // A new title is in front of what each exchange's vector is made from.
  if (titleChanged) dropVectors(db, 'chat', old.slice(0, keep).map((r) => String(r.id)));
  const add = db.prepare('insert into ai_chat_chunks (chat_id, seq, roles, first, last, text_z) values (?, ?, ?, ?, ?, ?)');
  for (let i = keep; i < next.length; i++) {
    const c = next[i];
    const id = Number(add.run(chat, i, c.roles, c.first, c.last, pack(c.text)).lastInsertRowid);
    ftsAdd(db, CHAT_FTS, id, c.text);
  }
}

export interface ChatIn {
  site: AiChatSite;
  convId: string;
  url?: string;
  title: string;
  messages: ReadMessage[] | Msg[];
  /** When it began and last changed, when known (an export says; a page does not). */
  startedAt?: number;
  updatedAt?: number;
  /** The messages are the whole conversation, in place of what is kept (an export), not what a page shows of it. */
  whole?: boolean;
}

/** Keeps a conversation, or what changed of it. Returns its id when something was written; null when nothing was. */
export function saveChat(db: DB, c: ChatIn, now = Date.now()): number | null {
  chatTables(db);
  if (!c.convId || isForgotten(db, c.site, c.convId)) return null;
  const find = db.prepare('select * from ai_chats where site = ? and conv_id = ?');
  // A conversation brought in from an export, now read on its page: what the page says takes that copy's place.
  const row = (find.get(c.site, c.convId) ?? (c.site.endsWith('-export') ? undefined : find.get(`${c.site}-export`, c.convId))) as Row | undefined;
  const kept = row ? messagesOf(db, row.id) : [];
  const merged = (c.whole ? (c.messages as Msg[]).filter((m) => m.text) : mergeMessages(kept, c.messages)).slice(-MAX_MESSAGES);
  if (!merged.length) return null;
  // (Gemini puts a left-to-right mark in front of its title.)
  const given = c.title.replace(/[‎‏]/g, '').trim().slice(0, 200);
  const generic = !given || given.toLowerCase() === chatSiteName(c.site.replace(/-export$/, '')).toLowerCase() || /^(new chat|google gemini)$/i.test(given);
  const title = generic ? row?.title || (merged.find((m) => m.role === 'user')?.text ?? merged[0].text).replace(/\s+/g, ' ').slice(0, 80) : given;
  let firstDiff = 0;
  while (firstDiff < kept.length && firstDiff < merged.length && kept[firstDiff].role === merged[firstDiff].role && kept[firstDiff].text === merged[firstDiff].text && kept[firstDiff].id === merged[firstDiff].id) firstDiff++;
  const unchanged = row && row.site === c.site && firstDiff === kept.length && firstDiff === merged.length && title === row.title;
  if (unchanged) return null;
  const id = secureWrite(db, () => {
    let chat = row?.id;
    const updated = c.updatedAt ?? now;
    if (chat === undefined) chat = Number(db.prepare('insert into ai_chats (site, conv_id, url, title, started_at, updated_at, messages) values (?, ?, ?, ?, ?, ?, ?)').run(c.site, c.convId, c.url ?? '', title, c.startedAt ?? updated, updated, merged.length).lastInsertRowid);
    else db.prepare('update ai_chats set site = ?, url = ?, title = ?, updated_at = ?, messages = ? where id = ?').run(c.site, c.url ?? row!.url, title, updated, merged.length, chat);
    db.prepare('delete from ai_chat_messages where chat_id = ? and seq >= ?').run(chat, firstDiff);
    const add = db.prepare('insert into ai_chat_messages (chat_id, seq, role, mid, at, text_z) values (?, ?, ?, ?, ?, ?)');
    for (let i = firstDiff; i < merged.length; i++) {
      const m = merged[i];
      add.run(chat, i, m.role, m.id ?? null, m.at ?? null, pack(m.text));
    }
    writeChunks(db, chat, exchanges(c.site, merged), !!row && title !== row.title);
    return chat;
  });
  return id;
}

/** Takes chats out with all they have. Inside a secureWrite. */
function dropChats(db: DB, ids: number[]) {
  const chunks = db.prepare('select id, text_z from ai_chat_chunks where chat_id = ?');
  const msgs = db.prepare('delete from ai_chat_messages where chat_id = ?');
  const chat = db.prepare('delete from ai_chats where id = ?');
  for (const id of ids) {
    dropChunks(db, chunks.all(id) as { id: number; text_z: Buffer }[]);
    msgs.run(id);
    chat.run(id);
  }
}

/** Forget this chat: it goes with all it had, and is not kept again. */
export function forgetChat(db: DB, id: number, now = Date.now()): boolean {
  chatTables(db);
  const row = db.prepare('select site, conv_id from ai_chats where id = ?').get(id) as { site: string; conv_id: string } | undefined;
  if (!row) return false;
  secureWrite(db, () => {
    dropChats(db, [id]);
    db.prepare('insert or replace into ai_chats_forgotten (hash, at) values (?, ?)').run(forgetKey(row.site, row.conv_id), now);
  });
  emptyLog(db);
  return true;
}

/** Clear browsing data → AI chats: every chat, or those that changed since `since`. All time also takes the list of forgotten ones. */
export function clearChats(db: DB, since?: number): number {
  chatTables(db);
  const ids = (db.prepare('select id from ai_chats where updated_at >= ?').all(since ?? Number.MIN_SAFE_INTEGER) as { id: number }[]).map((r) => r.id);
  secureWrite(db, () => {
    dropChats(db, ids);
    if (since === undefined) db.prepare('delete from ai_chats_forgotten').run();
  });
  emptyLog(db);
  return ids.length;
}

/** Past two years, or beyond 5,000 chats, the oldest go. */
export function pruneChats(db: DB, now = Date.now()): number {
  chatTables(db);
  const old = (db.prepare('select id from ai_chats where updated_at < ?').all(now - MAX_AGE) as { id: number }[]).map((r) => r.id);
  const over = (db.prepare('select id from ai_chats where updated_at >= ? order by updated_at desc, id desc limit -1 offset ?').all(now - MAX_AGE, MAX_CHATS) as { id: number }[]).map((r) => r.id);
  const ids = [...old, ...over];
  if (!ids.length) return 0;
  secureWrite(db, () => dropChats(db, ids));
  emptyLog(db);
  return ids.length;
}

// ---- reading ----------------------------------------------------------------------------------------------------

export function chatCount(db: DB): number {
  chatTables(db);
  return (db.prepare('select count(*) as n from ai_chats').get() as { n: number }).n;
}

const oneLine = (s: string, max: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

function chatOf(db: DB, r: Row, line?: string): AiChat {
  let l = line;
  if (l === undefined) {
    const first = db.prepare("select text_z from ai_chat_messages where chat_id = ? and role = 'user' order by seq limit 1").get(r.id) as { text_z: Buffer } | undefined;
    l = first ? unpack(first.text_z) : '';
  }
  return { id: r.id, site: r.site, url: r.url, title: r.title, startedAt: r.started_at, updatedAt: r.updated_at, messages: r.messages, line: oneLine(l, 180) };
}

/** Which of the sites' chats: a site, with the ones its export brought in. */
const siteSql = (site: string | undefined) => (site ? { sql: 'and (h.site = ? or h.site = ?)', args: [site, `${site}-export`] } : { sql: '', args: [] as string[] });

export function listChats(db: DB, o: { site?: string; before?: number; limit?: number } = {}): { chats: AiChat[]; next?: number } {
  chatTables(db);
  const limit = o.limit ?? 50;
  const s = siteSql(o.site);
  const rows = db.prepare(`select h.* from ai_chats h where h.updated_at < ? ${s.sql} order by h.updated_at desc, h.id desc limit ?`).all(o.before ?? Number.MAX_SAFE_INTEGER, ...s.args, limit + 1) as Row[];
  const page = rows.slice(0, limit);
  return { chats: page.map((r) => chatOf(db, r)), ...(rows.length > limit ? { next: page[page.length - 1].updated_at } : {}) };
}

export function getChat(db: DB, id: number): { chat: AiChat; messages: AiChatMessage[] } | null {
  chatTables(db);
  const r = db.prepare('select * from ai_chats where id = ?').get(id) as Row | undefined;
  if (!r) return null;
  return { chat: chatOf(db, r), messages: messagesOf(db, id).map((m) => ({ role: m.role, text: m.text, ...(m.at ? { at: m.at } : {}) })) };
}

export interface FoundExchange {
  chunk: number;
  chat: AiChat;
  /** The messages it holds, by their places in the chat. */
  first: number;
  last: number;
  text: string;
  score: number;
}

export interface SearchOptions {
  site?: string;
  limit?: number;
  /** At most this many exchanges of one chat. */
  perChat?: number;
  /** The query's vector when the caller has it; null: by words alone; left out: asked. */
  vector?: Float32Array | null;
  /** How long to wait for the query's vector when it is asked. */
  waitMs?: number;
}

/** The exchanges that match words, by their words (all of them first, then any), their chat's title, and meaning, fused by ranks. */
export async function searchExchanges(db: DB, q: string, o: SearchOptions = {}): Promise<FoundExchange[]> {
  chatTables(db);
  const text = q.trim();
  if (!text) return [];
  const s = siteSql(o.site);
  const hits = (fts: string | null): number[] => {
    if (!fts) return [];
    try {
      return (db.prepare(`select f.rowid as id from ${CHAT_FTS} f join ai_chat_chunks c on c.id = f.rowid join ai_chats h on h.id = c.chat_id where ${CHAT_FTS} match ? ${s.sql} order by bm25(${CHAT_FTS}) limit 200`).all(fts, ...s.args) as { id: number }[]).map((r) => r.id);
    } catch {
      return [];
    }
  };
  const all = hits(allWords(text));
  const byWords = [...all, ...hits(anyWords(text)).filter((id) => !all.includes(id))];
  // A chat whose title holds the words: its first exchange.
  const parts = text.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  const byTitle = (
    db
      .prepare(`select c.id as id from ai_chats h join ai_chat_chunks c on c.chat_id = h.id and c.seq = 0 where ${parts.map(() => "lower(h.title) like ? escape '\\'").join(' and ')} ${s.sql} order by h.updated_at desc limit 50`)
      .all(...parts.map((p) => `%${p.replace(/[\\%_]/g, '\\$&')}%`), ...s.args) as { id: number }[]
  ).map((r) => r.id);
  const alike = await browsingAlike(db, text, ['chat'], { limit: 100, vector: o.vector, waitMs: o.waitMs ?? 400 });
  const score = new Map<number, number>();
  const add = (ids: number[], w: number) => ids.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + w / (RRF_K + i)));
  add(byTitle, 1);
  add(byWords, 1);
  add(alike.map((a) => Number(a.ref)), RRF_MEANING);
  const ordered = [...score.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const get = db.prepare(`select c.id as chunk, c.first, c.last, c.text_z, h.* from ai_chat_chunks c join ai_chats h on h.id = c.chat_id where c.id = ? ${s.sql}`);
  const per = new Map<number, number>();
  const out: FoundExchange[] = [];
  for (const [id, sc] of ordered) {
    const r = get.get(id, ...s.args) as (Row & { chunk: number; first: number; last: number; text_z: Buffer }) | undefined;
    if (!r) continue;
    const n = per.get(r.id) ?? 0;
    if (n >= (o.perChat ?? 1)) continue;
    per.set(r.id, n + 1);
    const t = unpack(r.text_z);
    out.push({ chunk: r.chunk, chat: chatOf(db, r, snippet(t, text)), first: r.first, last: r.last, text: t, score: sc });
    if (out.length >= (o.limit ?? 30)) break;
  }
  return out;
}

/** A line of an exchange around the first of the words it holds. */
export function snippet(text: string, q: string, size = 160): string {
  const flat = text.replace(/\s+/g, ' ');
  const low = flat.toLowerCase();
  const at = q
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .map((w) => low.indexOf(w))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0];
  if (at === undefined || at < size / 2) return oneLine(flat, size);
  const from = flat.lastIndexOf(' ', at - size / 3) + 1;
  return `…${oneLine(flat.slice(from), size - 1)}`;
}

/** The chats a search finds, each with the words it found. */
export async function searchChats(db: DB, q: string, o: SearchOptions = {}): Promise<AiChat[]> {
  return (await searchExchanges(db, q, { ...o, perChat: 1 })).map((f) => f.chat);
}
