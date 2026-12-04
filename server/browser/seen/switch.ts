// The Browser settings for You've seen this before, as the watch and the routes read them without loading the whole browser
// module: Browser settings → Pages → Show "You've seen this before" (off at first) and how much of it shows. They are two fields
// of the Browser's own settings (browsing.ts keeps and checks them); this only reads what is kept.
import type { DB } from '../../db.ts';
import { kvGet } from '../../db.ts';
import { SEEN_LEVELS, type SeenLevel } from '../../../shared/seen.ts';
import { PREFS_KEY } from '../reads/switch.ts';

export interface SeenPrefs {
  on: boolean;
  level: SeenLevel;
}

export function seenPrefs(db: DB): SeenPrefs {
  try {
    const v = JSON.parse(kvGet(db, PREFS_KEY) ?? '{}') as { seenBefore?: unknown; seenLevel?: unknown };
    return { on: v.seenBefore === true, level: (SEEN_LEVELS as readonly unknown[]).includes(v.seenLevel) ? (v.seenLevel as SeenLevel) : 'default' };
  } catch {
    return { on: false, level: 'default' };
  }
}
