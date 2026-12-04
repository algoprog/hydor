// One question every feature that reads your pages asks first: may this tab be read for that? False for a private tab, a page
// that is not on the web, and a site whose switch is off. Nothing here looks at the page itself.
import { adapterFor, type AiAdapter } from '../../shared/ai-sites.ts';
import type { DB } from '../db.ts';
import { aiSwitches } from './site-memory.ts';

export type RememberUse = 'ai-keep' | 'ai-give';

export type Rememberable = { ok: true; adapter: AiAdapter } | { ok: false; why: 'private' | 'page' | 'off' };

export function rememberable(db: DB, tab: { url: string; incognito: boolean }, use: RememberUse, adapters: AiAdapter[]): Rememberable {
  if (tab.incognito) return { ok: false, why: 'private' };
  const adapter = adapterFor(adapters, tab.url);
  if (!adapter) return { ok: false, why: 'page' };
  const s = aiSwitches(db, adapter.hosts[0]);
  return (use === 'ai-keep' ? s.keep : s.give) ? { ok: true, adapter } : { ok: false, why: 'off' };
}
