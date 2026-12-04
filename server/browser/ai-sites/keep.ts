// Keep my chats: while a conversation of a site with it on is in front, in a tab that is not private, its page is read every
// 15 seconds (reader-script.ts, in the tab's isolated world) and what changed is kept on this computer (store.ts). A reply
// still being written is waited for: what is read is kept once the page says it is done and a second read two seconds later
// finds the same. A temporary chat is never kept. A site's switch off, a private tab or a page that is not a conversation:
// no script runs on it. No network request is made here.
import crypto from 'node:crypto';
import { conversationOf, temporaryUrl, type AiAdapter } from '../../../shared/ai-sites.ts';
import type { AiChatSite } from '../../../shared/ai-chats.ts';
import type { DB } from '../../db.ts';
import { rememberable } from '../rememberable.ts';
import { keepStopped, readFound0, readWorked } from './health.ts';
import { readerScript, type PageRead } from './reader-script.ts';
import { pruneChats, saveChat } from './store.ts';

export const EVERY = 15_000;
/** How soon after a change (a new address, a reply that ended) the page is read again. */
export const CONFIRM = 2_000;
const FIRST = 1_500;
const PRUNE_EVERY = 6 * 3_600_000;

export interface KeepPage {
  targetId: string;
  url: string;
  incognito: boolean;
  asleep?: boolean;
  evaluate<T>(expression: string): Promise<T>;
}

interface TabState {
  url: string;
  nextAt: number;
  /** The last read that found messages and no reply being written: its hash and when. */
  steady?: { hash: string; at: number };
  /** What is kept of it. */
  saved?: string;
}

export interface KeeperDeps {
  db: DB;
  adapters: () => AiAdapter[];
  /** The tab in front of your browsing, when there is one. */
  active: () => KeepPage | undefined;
  /** A site's canary or the chats changed (the pages ask again). */
  changed?: () => void;
  now?: () => number;
}

export class AiKeeper {
  private tabs = new Map<string, TabState>();
  /** Addresses open when chats were cleared: not kept again until their tab goes elsewhere. */
  private cleared = new Map<string, string>();
  private busy = false;
  private pruned = 0;
  private timer: NodeJS.Timeout | null = null;

  constructor(private d: KeeperDeps) {}

  private now() {
    return (this.d.now ?? Date.now)();
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick().catch((e) => console.error(`[ai-sites] keeping a chat: ${(e as Error).message}`)), 1000);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Chats were cleared: the pages open now are left until their tabs go elsewhere. */
  clearedNow(tabs: { targetId: string; url: string }[]) {
    this.tabs.clear();
    for (const t of tabs) this.cleared.set(t.targetId, t.url);
  }

  /** A chat was forgotten: nothing more to do, the store refuses it. Its page is read again as new. */
  forgot() {
    this.tabs.clear();
  }

  /** Reads the tab in front when it is due. */
  async tick(): Promise<void> {
    const now = this.now();
    if (now - this.pruned > PRUNE_EVERY) {
      this.pruned = now;
      pruneChats(this.d.db, now);
    }
    if (this.busy) return;
    const tab = this.d.active();
    if (!tab || tab.asleep) return;
    const left = this.cleared.get(tab.targetId);
    if (left !== undefined && left !== tab.url) this.cleared.delete(tab.targetId);
    const may = rememberable(this.d.db, tab, 'ai-keep', this.d.adapters());
    if (!may.ok) return;
    const a = may.adapter;
    const conv = conversationOf(a, tab.url);
    // Only a conversation's own address: not a new chat, a shared copy or a temporary one.
    if (!conv || temporaryUrl(a, tab.url) || !(a.temporary.url.length || a.temporary.selectors.length)) return;
    if (this.cleared.get(tab.targetId) === tab.url || keepStopped(this.d.db, a)) return;
    let s = this.tabs.get(tab.targetId);
    if (!s || s.url !== tab.url) {
      // Closed tabs are not told here: what is held of the oldest goes.
      if (this.tabs.size >= 100) this.tabs.delete(this.tabs.keys().next().value!);
      this.tabs.set(tab.targetId, (s = { url: tab.url, nextAt: now + FIRST }));
    }
    if (now < s.nextAt) return;
    this.busy = true;
    try {
      await this.read(tab, a, conv, s);
    } finally {
      this.busy = false;
    }
  }

  private async read(tab: KeepPage, a: AiAdapter, conv: string, s: TabState) {
    const url = tab.url;
    let page: PageRead;
    try {
      page = await tab.evaluate<PageRead>(readerScript(a));
    } catch {
      // The page is going somewhere, or has a dialog up: later.
      s.nextAt = this.now() + EVERY;
      return;
    }
    const now = this.now();
    s.nextAt = now + EVERY;
    // The answer is about the page asked: a tab that went elsewhere meanwhile, or was switched off, keeps nothing of it.
    if (tab.url !== url || conversationOf(a, page.href) !== conv || !rememberable(this.d.db, tab, 'ai-keep', this.d.adapters()).ok) return;
    if (page.temporary) {
      s.steady = undefined;
      return;
    }
    if (!page.messages.some((m) => m.text)) {
      s.steady = undefined;
      // A conversation's page with its message box and no message: the canary counts it.
      if (page.hasBox && readFound0(this.d.db, a, now)) this.d.changed?.();
      return;
    }
    if (readWorked(this.d.db, a)) this.d.changed?.();
    const hash = crypto.createHash('sha1').update(JSON.stringify([page.title, page.messages])).digest('base64url');
    if (page.answering) {
      s.steady = undefined;
      s.nextAt = now + CONFIRM;
      return;
    }
    if (hash === s.saved) return;
    if (!s.steady || s.steady.hash !== hash || now - s.steady.at < CONFIRM) {
      if (s.steady?.hash !== hash) s.steady = { hash, at: now };
      s.nextAt = now + CONFIRM;
      return;
    }
    const wrote = saveChat(this.d.db, { site: a.id as AiChatSite, convId: conv, url: url.replace(/[?#].*$/s, ''), title: page.title, messages: page.messages }, now);
    s.saved = hash;
    if (wrote !== null) this.d.changed?.();
  }
}
