// The per-site switches of what the browser remembers, adds and offers (the key-value store's `browser.site-memory`, by host
// without www): a host's entry says what you changed there. The AI chat sites have two, Keep my chats and Add what Hydor
// knows, both off until turned on; Fill this form has `forms`: false takes its chip off a site; and `read` says whether the
// pages of a site are remembered (the padlock’s Remember what pages say here): off when false, and on over the never list when true,
// which is how a shipped site is overridden; You've seen this before has `seen`: false takes its chip off a site, true turns it
// on where the never list would keep it off. A host's entry goes with its cookies and site data.
import { kvGet, kvSet, type DB } from '../db.ts';

export interface AiSwitches {
  keep: boolean;
  give: boolean;
}

export interface SiteMemory {
  ai?: Partial<AiSwitches>;
  /** The site's pages are remembered (true: even when the never list has the site) or not (false). Left out: as the never list says. */
  read?: boolean;
  forms?: false;
  /** You've seen this before on this site: off (false), or on over the never list (true). Left out: as the never list says. */
  seen?: boolean;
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

/** A site as these switches know it: its host in lower case, without www. */
export const siteKey = (host: string) => host.trim().toLowerCase().replace(/^www\./, '');

/**
 * Whether the pages of the site are remembered, as the person set it: true or false, or nothing when they did not. The nearest
 * entry up the host's own name counts (a site covers its subdomains), so a switch on `example.com` reaches `docs.example.com`.
 */
export function readSwitch(db: DB, host: string): boolean | undefined {
  const all = allSiteMemory(db);
  let h = siteKey(host);
  while (h) {
    const v = all[h]?.read;
    if (typeof v === 'boolean') return v;
    const i = h.indexOf('.');
    if (i < 0) break;
    h = h.slice(i + 1);
  }
  return undefined;
}

/** Sets the site's own switch (null: back to what the never list says). */
export function setReadSwitch(db: DB, host: string, value: boolean | null) {
  const h = siteKey(host);
  if (!h) return;
  const all = allSiteMemory(db);
  const entry: SiteMemory = { ...all[h] };
  if (value === null) delete entry.read;
  else entry.read = value;
  if (Object.keys(entry).length) all[h] = entry;
  else delete all[h];
  save(db, all);
}

/** The sites with a switch of their own for pages, for Browser settings. */
export const readSwitches = (db: DB): { host: string; on: boolean }[] =>
  Object.entries(allSiteMemory(db))
    .filter(([, m]) => typeof m.read === 'boolean')
    .map(([host, m]) => ({ host, on: m.read === true }))
    .sort((a, b) => a.host.localeCompare(b.host));

/**
 * Whether You've seen this before is on at a site, as the person set it: true or false, or nothing when they did not. The
 * nearest entry up the host's own name counts (a site covers its subdomains).
 */
export function seenSwitch(db: DB, host: string): boolean | undefined {
  const all = allSiteMemory(db);
  let h = siteKey(host);
  while (h) {
    const v = all[h]?.seen;
    if (typeof v === 'boolean') return v;
    const i = h.indexOf('.');
    if (i < 0) break;
    h = h.slice(i + 1);
  }
  return undefined;
}

/** Sets the site's own switch for You've seen this before (null: back to what the never list says). */
export function setSeenSwitch(db: DB, host: string, value: boolean | null) {
  const h = siteKey(host);
  if (!h) return;
  const all = allSiteMemory(db);
  const entry: SiteMemory = { ...all[h] };
  if (value === null) delete entry.seen;
  else entry.seen = value;
  if (Object.keys(entry).length) all[h] = entry;
  else delete all[h];
  save(db, all);
}

/** The sites with a switch of their own for You've seen this before, for Browser settings. */
export const seenSwitches = (db: DB): { host: string; on: boolean }[] =>
  Object.entries(allSiteMemory(db))
    .filter(([, m]) => typeof m.seen === 'boolean')
    .map(([host, m]) => ({ host, on: m.seen === true }))
    .sort((a, b) => a.host.localeCompare(b.host));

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
