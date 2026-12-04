// The per-site switches of what the browser remembers, adds and offers (the key-value store's `browser.site-memory`, by host
// without www): a host's entry says what you changed there. The AI chat sites have two, Keep my chats and Add what Hydor
// knows, both off until turned on; Fill this form has `forms`: false takes its chip off a site. A host's entry goes with its
// cookies and site data.
import { kvGet, kvSet, type DB } from '../db.ts';

export interface AiSwitches {
  keep: boolean;
  give: boolean;
}

export interface SiteMemory {
  ai?: Partial<AiSwitches>;
  forms?: false;
}

const KEY = 'browser.site-memory';

export function allSiteMemory(db: DB): Record<string, SiteMemory> {
  try {
    const v = JSON.parse(kvGet(db, KEY) ?? '{}') as Record<string, SiteMemory>;
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

const save = (db: DB, all: Record<string, SiteMemory>) => kvSet(db, KEY, JSON.stringify(all));

export function aiSwitches(db: DB, host: string): AiSwitches {
  const a = allSiteMemory(db)[host]?.ai;
  return { keep: a?.keep === true, give: a?.give === true };
}

export function setAiSwitches(db: DB, host: string, patch: Partial<AiSwitches>): AiSwitches {
  const all = allSiteMemory(db);
  const next = { ...aiSwitches(db, host), ...patch };
  const entry: SiteMemory = { ...all[host], ai: { ...(next.keep ? { keep: true } : {}), ...(next.give ? { give: true } : {}) } };
  if (!next.keep && !next.give) delete entry.ai;
  if (Object.keys(entry).length) all[host] = entry;
  else delete all[host];
  save(db, all);
  return next;
}

/** The sites without the Fill this form chip. */
export const formsOff = (db: DB): string[] => Object.entries(allSiteMemory(db)).filter(([, v]) => v.forms === false).map(([host]) => host).sort();

export function setFormsHere(db: DB, host: string, on: boolean) {
  const all = allSiteMemory(db);
  const mine: SiteMemory = { ...all[host] };
  if (on) delete mine.forms;
  else mine.forms = false;
  if (Object.keys(mine).length) all[host] = mine;
  else delete all[host];
  save(db, all);
}

/** A host's entry goes with its site data: the host itself, and any entry under it. */
export function dropSiteMemory(db: DB, host: string) {
  const h = host.toLowerCase().replace(/^www\./, '');
  if (!h) return;
  const all = allSiteMemory(db);
  let changed = false;
  for (const k of Object.keys(all))
    if (k === h || k.endsWith(`.${h}`) || h.endsWith(`.${k}`)) {
      delete all[k];
      changed = true;
    }
  if (changed) save(db, all);
}

/** Every entry goes (all cookies and site data deleted). */
export const clearSiteMemory = (db: DB) => save(db, {});
