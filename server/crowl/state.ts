// Search with Crowl (index.ts), as Settings → Memory shows it and turns it on and off.
import fs from 'node:fs';
import type { CrowlState } from '../../shared/memory.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import { crowlDir } from './link.ts';

const ON = 'crowl.on';
let now: CrowlState['status'] = 'away';
let turned: (() => void) | null = null;

/** On unless the person turned it off. */
export const crowlOn = (db: DB) => kvGet(db, ON) !== '0';

export function setCrowlOn(db: DB, on: boolean) {
  kvSet(db, ON, on ? '1' : '0');
  if (on && now === 'off') now = 'away';
  turned?.();
}

/** Hears that the person turned it on or off (index.ts). */
export const whenTurned = (fn: (() => void) | null) => void (turned = fn);

/** Keeps how it goes now (index.ts); true when that is new. */
export function goes(status: CrowlState['status']): boolean {
  const changed = status !== now;
  now = status;
  return changed;
}

/** Crowl's folder says whether it is, or was, on this computer. */
export const crowlState = (db: DB): CrowlState => ({ on: crowlOn(db), status: !fs.existsSync(crowlDir()) ? 'absent' : crowlOn(db) ? now : 'off' });
