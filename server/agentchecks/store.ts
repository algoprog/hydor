// What the checks keep between runs: the settings of the weekly run and the last runs, in the app's key-value store.
import { cleanCheckSettings, DEFAULT_CHECK_SETTINGS, type CheckRun, type CheckSettings } from '../../shared/agent-checks.ts';
import { kvGet, kvSet, type DB } from '../db.ts';

const SETTINGS = 'agentchecks.settings';
const RUNS = 'agentchecks.runs';
/** How many runs are kept. */
export const KEEP_RUNS = 12;

const read = <T>(db: DB, k: string): T | null => {
  try {
    return JSON.parse(kvGet(db, k) ?? 'null') as T | null;
  } catch {
    return null;
  }
};

export const settingsOf = (db: DB): CheckSettings => cleanCheckSettings(read(db, SETTINGS), DEFAULT_CHECK_SETTINGS);

export function setSettings(db: DB, v: unknown): CheckSettings {
  const s = cleanCheckSettings(v, settingsOf(db));
  kvSet(db, SETTINGS, JSON.stringify(s));
  return s;
}

/** The runs kept, newest first. */
export function runsOf(db: DB): CheckRun[] {
  const r = read<CheckRun[]>(db, RUNS);
  return Array.isArray(r) ? r.filter((x) => x && typeof x.id === 'string' && Array.isArray(x.programs)) : [];
}

export function addRun(db: DB, run: CheckRun): CheckRun[] {
  const all = [run, ...runsOf(db).filter((r) => r.id !== run.id)].slice(0, KEEP_RUNS);
  kvSet(db, RUNS, JSON.stringify(all));
  return all;
}

/** The newest run that finished (a stopped one tells less). */
export const lastRun = (db: DB): CheckRun | null => runsOf(db).find((r) => !r.stopped) ?? runsOf(db)[0] ?? null;
