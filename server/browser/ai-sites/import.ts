// Bring in → Also keep the conversations themselves: an export's conversations kept as AI chats ("ChatGPT (export)"), both
// sides, text only, with their dates. No model is asked and no note is made. A conversation already read from its page is
// left as that is, one you forgot stays forgotten, and one older than two years is not kept.
import type { AiChatSite } from '../../../shared/ai-chats.ts';
import type { DB } from '../../db.ts';
import { readChats } from '../../memory/bringin/exports.ts';
import { chatTables } from './chunks.ts';
import { MAX_AGE, pruneChats, saveChat } from './store.ts';

export interface ImportCount {
  /** Conversations kept, or brought up to date. */
  kept: number;
  /** Left: older than two years, read from their page already, forgotten, or unchanged. */
  left: number;
}

export async function keepConversations(db: DB, file: string, o: { signal?: AbortSignal; progress?: (n: ImportCount) => void; now?: () => number } = {}): Promise<ImportCount> {
  chatTables(db);
  const now = o.now ?? Date.now;
  const count: ImportCount = { kept: 0, left: 0 };
  const live = db.prepare('select 1 from ai_chats where site = ? and conv_id = ?');
  let n = 0;
  try {
    for await (const { kind, chat } of readChats(file)) {
      if (o.signal?.aborted) break;
      const site = `${kind}-export` as AiChatSite;
      const old = chat.updatedAt && chat.updatedAt < now() - MAX_AGE;
      const wrote = old || live.get(kind, chat.convId) ? null : saveChat(db, { site, convId: chat.convId, url: chat.url, title: chat.title, messages: chat.messages, startedAt: chat.startedAt || undefined, updatedAt: chat.updatedAt || undefined, whole: true }, now());
      if (wrote === null) count.left++;
      else count.kept++;
      o.progress?.(count);
      // The app goes on answering while a large export is read.
      if (++n % 5 === 0) await new Promise((r) => setImmediate(r));
    }
  } finally {
    // The most that is kept holds for these too, the oldest out first.
    count.kept -= Math.min(count.kept, pruneChats(db, now()));
  }
  return count;
}
