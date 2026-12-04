// The Browser setting for pages read, as the stores read it without loading the whole browser module: Browser settings →
// Pages → Remember what pages say (off at first) and the sites the person added to the never list. They are two fields of
// the Browser's own settings (browsing.ts keeps and checks them); this only reads what is kept.
import type { DB } from '../../db.ts';
import { kvGet } from '../../db.ts';

/** Where browsing.ts keeps its settings (browsing-test.ts checks the two agree). */
export const PREFS_KEY = 'browser.browsing.prefs';

export interface ReadsPrefs {
  on: boolean;
  never: string[];
}

export function readsPrefs(db: DB): ReadsPrefs {
  try {
    const v = JSON.parse(kvGet(db, PREFS_KEY) ?? '{}') as { rememberPages?: unknown; rememberNever?: unknown };
    return { on: v.rememberPages === true, never: Array.isArray(v.rememberNever) ? v.rememberNever.filter((x): x is string => typeof x === 'string') : [] };
  } catch {
    return { on: false, never: [] };
  }
}

export const readsOn = (db: DB) => readsPrefs(db).on;
