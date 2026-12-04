// One question every feature that reads your pages asks first: may this tab be read for that? False for a private tab, a page
// that is not on the web, and a site whose switch is off. Nothing here looks at the page itself.
import { adapterFor, type AiAdapter } from '../../shared/ai-sites.ts';
import type { DB } from '../db.ts';
import { hostOf, neverWhy } from './reads/never.ts';
import { readsPrefs } from './reads/switch.ts';
import { seenPrefs } from './seen/switch.ts';
import { aiSwitches, seenSwitch } from './site-memory.ts';

export type RememberUse = 'ai-keep' | 'ai-give';

export type Rememberable = { ok: true; adapter: AiAdapter } | { ok: false; why: 'private' | 'page' | 'off' };

export function rememberable(db: DB, tab: { url: string; incognito: boolean }, use: RememberUse, adapters: AiAdapter[]): Rememberable {
  if (tab.incognito) return { ok: false, why: 'private' };
  const adapter = adapterFor(adapters, tab.url);
  if (!adapter) return { ok: false, why: 'page' };
  const s = aiSwitches(db, adapter.hosts[0]);
  return (use === 'ai-keep' ? s.keep : s.give) ? { ok: true, adapter } : { ok: false, why: 'off' };
}

// ---- You've seen this before ---------------------------------------------------------------------------------------------

export type SeenWhy = 'private' | 'page' | 'off' | 'site' | 'never' | 'sensitive' | 'error';
export type SeenRemember = { ok: true; host: string } | { ok: false; why: SeenWhy; /** For `never`: the group (mail, banking…, local, ai). */ group?: string };

/**
 * May this page be looked at for You've seen this before: a website in a tab that is not private, with the setting on, a site that
 * is not switched off or on the never list (its own switch on turns a listed site back on, except local addresses and the AI
 * sites), and no visible password or card field. `page` is what the page shows that its address does not say.
 */
export function rememberableSeen(db: DB, tab: { url: string; incognito: boolean }, page: SeenFacts = {}): SeenRemember {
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

/** What the page shows that the address does not say (a visible password or card field, an error page). */
export interface SeenFacts {
  sensitive?: boolean;
  error?: boolean;
}
