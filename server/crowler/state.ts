// Search with Crowler (index.ts), as Settings → Memory shows it and turns it on and off.
import fs from 'node:fs';
import type { CrowlerState } from '../../shared/memory.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import { renameSets } from '../memory/two-sets.ts';
import { crowlerDir } from './link.ts';

const ON = 'crowler.on';
let now: CrowlerState['status'] = 'away';
let turned: (() => void) | null = null;

/**
 * The app was called Crowl before, and what Hydor keeps of it had that name: whether it is on, the key, whose vectors are
 * in place, and which of its models made them. All of it goes by the new name from now on, so no vector is made anew.
 */
export function fromCrowl(db: DB) {
  if (!db.prepare("select 1 from kv where k like 'crowl.%' limit 1").get()) return;
  db.transaction(() => {
    // What stands under the new name already is newer.
    db.prepare("update or ignore kv set k = 'crowler' || substr(k, 6) where k like 'crowl.%'").run();
    db.prepare("delete from kv where k like 'crowl.%'").run();
    // Its name for a model is its own and a number (crowl-0123456789abcdef), and the number is still the same.
    db.prepare("update kv set v = replace(v, 'crowl-', 'crowler-') where k in ('crowler.set', 'crowler.fit')").run();
    renameSets(db, 'crowl-', 'crowler-');
  })();
}

/** On unless the person turned it off. */
export const crowlerOn = (db: DB) => kvGet(db, ON) !== '0';

export function setCrowlerOn(db: DB, on: boolean) {
  kvSet(db, ON, on ? '1' : '0');
  if (on && now === 'off') now = 'away';
  turned?.();
}

/** Hears that the person turned it on or off (index.ts). */
export const whenTurned = (fn: (() => void) | null) => void (turned = fn);

/** Keeps how it goes now (index.ts); true when that is new. */
export function goes(status: CrowlerState['status']): boolean {
  const changed = status !== now;
  now = status;
  return changed;
}

/** Crowler's folder says whether it is, or was, on this computer. */
export const crowlerState = (db: DB): CrowlerState => ({ on: crowlerOn(db), status: !fs.existsSync(crowlerDir()) ? 'absent' : crowlerOn(db) ? now : 'off' });
