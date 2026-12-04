// What the browser does on one site, where you changed it (docs/plans/browser-features/3-memory-forms.md, per-site
// switches): kept under `browser.site-memory`, by host without www. Fill this form's switch is `forms`: false takes its
// chip off the site. A host's entry goes with the site's data. The other features of that plan add their own keys.
import { kvGet, kvSet, type DB } from '../db.ts';

export const SITE_MEMORY_KEY = 'browser.site-memory';

export type SiteMemory = Record<string, { forms?: false } & Record<string, unknown>>;

export function siteMemory(db: DB): SiteMemory {
  try {
    const v = JSON.parse(kvGet(db, SITE_MEMORY_KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

const save = (db: DB, all: SiteMemory) => kvSet(db, SITE_MEMORY_KEY, JSON.stringify(all));

/** The sites without the Fill this form chip. */
export const formsOff = (db: DB): string[] => Object.entries(siteMemory(db)).filter(([, v]) => v.forms === false).map(([host]) => host).sort();

export function setFormsHere(db: DB, host: string, on: boolean) {
  const all = siteMemory(db);
  const mine = { ...all[host] };
  if (on) delete mine.forms;
  else mine.forms = false;
  if (Object.keys(mine).length) all[host] = mine;
  else delete all[host];
  save(db, all);
}

/** A site's data was deleted: its switches go with it (the site itself, and its subdomains). */
export function forgetSiteMemory(db: DB, site: string) {
  const all = siteMemory(db);
  for (const host of Object.keys(all)) if (host === site || host.endsWith(`.${site}`)) delete all[host];
  save(db, all);
}

export const clearSiteMemory = (db: DB) => save(db, {});
