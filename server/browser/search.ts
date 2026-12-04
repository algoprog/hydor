// What the search box (Ctrl+K) finds of your own browsing: pages of your history, your bookmarks, your downloads and the AI
// chats kept, by their words and, when search by meaning is on, by what they are about (meaning.ts). Words and meaning are
// fused by their ranks as the rest of the search box's results are, and each kind keeps its best few. Only the person at the
// search box gets this: the route leaves it out of what an agent's call asks for (find/index.ts). Agents reach the AI chats
// alone, through reading_search (ai-sites/tool.ts).
import { chatSiteName } from '../../shared/ai-chats.ts';
import type { BookmarkNode } from '../../shared/browser.ts';
import type { FoundBrowsing } from '../../shared/find.ts';
import type { DB } from '../db.ts';
import { searchChats } from './ai-sites/store.ts';
import { searchReads } from './reads/search.ts';
import { loadBookmarks } from './bookmarks.ts';
import { downloadsByIds, listDownloads } from './downloads.ts';
import { fuse } from './fuse.ts';
import { historyByIds, searchHistory } from './history.ts';
import { browsingAlike, type BrowsingKind } from './meaning.ts';

/** Results of each kind. */
const TOP = 8;
/** Pages asked of meaning, in all, before each kind keeps its best. */
const ALIKE = 60;

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
const plain = (url: string) => url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');

/** A bookmark's folders as names, outermost first ("Recipes › Soups"); nothing for one straight in the bookmarks bar or Other bookmarks. */
function folderOf(nodes: Map<string, BookmarkNode>, b: BookmarkNode): string {
  const names: string[] = [];
  let at = nodes.get(b.parent);
  for (let i = 0; at && i < 20; i++) {
    names.unshift(at.title);
    at = nodes.get(at.parent);
  }
  return names.join(' › ');
}

export interface BrowsingFind {
  /** The query's vector when the caller has it (the search box asked the model once for all it finds by meaning); null: meaning cannot answer now; left out: ask. */
  vector?: Float32Array | null;
  kinds?: BrowsingKind[];
  now?: number;
  /** Results of each kind (8 for the search box); the offline test of Remember what pages say asks for ten. */
  top?: number;
  /** The least cosine similarity of an item and the query that counts as alike (the default: browsingAlike's). */
  min?: number;
}

/** The history, bookmarks and downloads for the words, each kind's best few, by words and meaning together. */
export async function findBrowsing(db: DB, q: string, o: BrowsingFind = {}): Promise<FoundBrowsing[]> {
  const text = q.trim();
  if (!text) return [];
  const want = new Set<BrowsingKind>(o.kinds ?? ['history', 'bookmark', 'download', 'chat', 'passage']);
  const now = o.now ?? Date.now();
  // The AI chats search their own exchanges (ai-sites/store.ts).
  const top = o.top ?? TOP;
  const alike = await browsingAlike(db, text, [...want].filter((k) => k !== 'chat' && k !== 'passage'), { limit: Math.max(ALIKE, top * 4), vector: o.vector, waitMs: 0, ...(o.min !== undefined ? { min: o.min } : {}) });
  const meaning = (k: BrowsingKind) => alike.filter((a) => a.kind === k).map((a) => a.ref);
  const out: FoundBrowsing[] = [];

  if (want.has('history')) {
    const hits = searchHistory(db, text, now);
    const ids = fuse(
      hits.map((h) => String(h.id)),
      meaning('history'),
    ).slice(0, top);
    const byId = new Map(hits.map((h) => [String(h.id), h]));
    for (const e of ids.map((id) => byId.get(id) ?? historyByIds(db, [Number(id)])[0]).filter(Boolean))
      out.push({ kind: 'history', id: String(e!.id), title: e!.title || plain(e!.url), url: e!.url, at: e!.at, visits: e!.visits });
  }

  if (want.has('bookmark')) {
    const nodes = loadBookmarks(db);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const w = words(text);
    const mine = nodes.filter((n) => n.url && w.every((x) => `${n.title}\n${plain(n.url!)}`.toLowerCase().includes(x))).sort((a, b) => b.addedAt - a.addedAt);
    const ids = fuse(
      mine.map((n) => n.id),
      meaning('bookmark'),
    ).slice(0, top);
    for (const n of ids.map((id) => byId.get(id)).filter((n): n is BookmarkNode => !!n && !!n.url))
      out.push({ kind: 'bookmark', id: n.id, title: n.title || plain(n.url!), url: n.url, at: n.addedAt, folder: folderOf(byId, n) });
  }

  if (want.has('download')) {
    const hits = listDownloads(db, { q: text, limit: 100 });
    const ids = fuse(
      hits.map((h) => String(h.id)),
      meaning('download'),
    ).slice(0, top);
    const byId = new Map(hits.map((h) => [String(h.id), h]));
    for (const e of ids.map((id) => byId.get(id) ?? downloadsByIds(db, [Number(id)])[0]).filter(Boolean))
      out.push({ kind: 'download', id: String(e!.id), title: e!.name, ...(e!.url ? { url: e!.url } : {}), ...(e!.path ? { path: e!.path } : {}), at: e!.at, failed: e!.failed });
  }

  if (want.has('chat'))
    for (const c of await searchChats(db, text, { limit: TOP, vector: o.vector, waitMs: 0 }))
      out.push({ kind: 'chat', id: String(c.id), title: c.title, ...(c.url ? { url: c.url } : {}), at: c.updatedAt, site: chatSiteName(c.site), line: c.line });
  // The pages you read, by the passages of what they said (reads/search.ts): only while Remember what pages say is on.
  if (want.has('passage'))
    for (const r of await searchReads(db, text, { limit: TOP, vector: o.vector, waitMs: 0 })) out.push({ kind: 'page', id: String(r.id), title: r.title || plain(r.url), url: r.url, at: r.readAt, line: r.line });
  return out;
}
