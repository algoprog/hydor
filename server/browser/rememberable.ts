// One question every feature that reads your pages asks first: may this tab be read for that? False for a private tab, a page
// that is not on the web, and a site whose switch is off. Nothing here looks at the page itself except what the caller hands
// over about it (a visible password or card field, an error page).
//
// Two shapes: an AI chat site (`rememberable`, for Keep my chats and Add what Hydor knows: the site's own switch) and any
// page (`rememberablePage`, for Remember what pages say: the setting, the site's switch, the never list), and the same question
// for You've seen this before (`rememberableSeen`: its own setting and its own switch for a site, the same never list).
import { adapterFor, type AiAdapter } from '../../shared/ai-sites.ts';
import type { DB } from '../db.ts';
import { hostOf, neverWhy } from './reads/never.ts';
import { readsPrefs } from './reads/switch.ts';
import { seenPrefs } from './seen/switch.ts';
import { aiSwitches, readSwitch, seenSwitch } from './site-memory.ts';

export type RememberUse = 'ai-keep' | 'ai-give';

export type Rememberable = { ok: true; adapter: AiAdapter } | { ok: false; why: 'private' | 'page' | 'off' };

export function rememberable(db: DB, tab: { url: string; incognito: boolean }, use: RememberUse, adapters: AiAdapter[]): Rememberable {
  if (tab.incognito) return { ok: false, why: 'private' };
  const adapter = adapterFor(adapters, tab.url);
  if (!adapter) return { ok: false, why: 'page' };
  const s = aiSwitches(db, adapter.hosts[0]);
  return (use === 'ai-keep' ? s.keep : s.give) ? { ok: true, adapter } : { ok: false, why: 'off' };
}

/** What the page shows that the address does not say. */
export interface PageFacts {
  /** A password, card or one-time-code field is visible on it (not a hidden sign-in popup: a box of no size, or display:none). */
  sensitive?: boolean;
  /** An error page, a page behind a download, or a page that did not load. */
  error?: boolean;
}

export type PageWhy = 'private' | 'page' | 'off' | 'site' | 'never' | 'sensitive' | 'error';
export type PageRemember = { ok: true; host: string } | { ok: false; why: PageWhy; /** For `never`: the group (mail, banking…, local, ai, person). */ group?: string };

/** What Remember what pages say may read: a website the person may be reading, in a tab that is not private. */
export function rememberablePage(db: DB, tab: { url: string; incognito: boolean }, page: PageFacts = {}): PageRemember {
  if (tab.incognito) return { ok: false, why: 'private' };
  // Not a website (a blank page, a file, an extension's or the browser's own page).
  if (!/^https?:\/\//i.test(tab.url)) return { ok: false, why: 'page' };
  const host = hostOf(tab.url);
  if (!host) return { ok: false, why: 'page' };
  const prefs = readsPrefs(db);
  if (!prefs.on) return { ok: false, why: 'off' };
  const mine = readSwitch(db, host);
  if (mine === false) return { ok: false, why: 'site' };
  const group = neverWhy(tab.url, prefs.never);
  // A site on the list is read only when its own switch is on (the AI sites and local addresses are never read).
  if (group && !(mine === true && group !== 'local' && group !== 'ai')) return { ok: false, why: 'never', group };
  if (page.sensitive) return { ok: false, why: 'sensitive' };
  if (page.error) return { ok: false, why: 'error' };
  return { ok: true, host };
}

/** Whether the pages already kept of this address may be shown or searched: the setting is on and the site is not off or never. */
export function readVisible(db: DB, url: string, prefs = readsPrefs(db)): boolean {
  if (!prefs.on) return false;
  const host = hostOf(url);
  if (!host) return false;
  const mine = readSwitch(db, host);
  if (mine === false) return false;
  const group = neverWhy(url, prefs.never);
  return !group || (mine === true && group !== 'local' && group !== 'ai');
}

/**
 * May this page be looked at for You've seen this before: a website in a tab that is not private, with its setting on, a site that
 * is not switched off or on the never list (its own switch on turns a listed site back on, except local addresses and the AI
 * sites), and no visible password or card field. It shares the never list with Remember what pages say, and nothing else: its
 * setting and its site switches are its own. `page` is what the page shows that its address does not say.
 */
export function rememberableSeen(db: DB, tab: { url: string; incognito: boolean }, page: PageFacts = {}): PageRemember {
  if (tab.incognito) return { ok: false, why: 'private' };
  if (!/^https?:\/\//i.test(tab.url)) return { ok: false, why: 'page' };
  const host = hostOf(tab.url);
  if (!host) return { ok: false, why: 'page' };
  if (!seenPrefs(db).on) return { ok: false, why: 'off' };
  const mine = seenSwitch(db, host);
  if (mine === false) return { ok: false, why: 'site' };
  const group = neverWhy(tab.url, readsPrefs(db).never);
  if (group && !(mine === true && group !== 'local' && group !== 'ai')) return { ok: false, why: 'never', group };
  if (page.sensitive) return { ok: false, why: 'sensitive' };
  if (page.error) return { ok: false, why: 'error' };
  return { ok: true, host };
}
