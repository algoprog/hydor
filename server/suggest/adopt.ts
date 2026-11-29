// What an earlier Hydor kept for word suggestions, brought over to the Grayling engine once for each data folder: the folders
// <data>/suggest/{personal,llama,venv,venv-gpu}, the downloaded models, and what was kept in the database (counts, the guesses
// judged, the words kept as typed, the settings). The engine takes each only where it has none of its own, and renames the
// folders into place. Nothing of the old folder is removed while a program an older Hydor started could still be running from
// it: those are ended first (as that Hydor did at its start), once, and the folder goes only when it is empty.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { AdoptWhat, Grayling } from 'grayling/node';
import { config } from '../config.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import { userCacheDir } from '../memory/embed.ts';

export const ADOPTED_KEY = 'suggest.adopted';
/** What the older version kept in the database. */
const KV = { usage: 'suggest.usage', judged: 'suggest.judged', kept: 'suggest.kept', settings: 'suggest.settings' } as const;

/** A learning run an older Hydor left gets this long to save where it is before it is killed. */
export const TRAIN_GRACE_MS = 3 * 60_000;
const OTHER_GRACE_MS = 3000;

interface Entry {
  pid: number;
  kind: 'worker' | 'llama' | 'train';
  marker: string;
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** The command line of a process, or null when there is none with that id (or it cannot be read). */
function commandLine(pid: number): string | null {
  try {
    if (process.platform === 'linux') return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ');
    if (process.platform === 'darwin') return execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8', timeout: 5000 }).trim() || null;
  } catch {}
  return null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Ends the programs an older Hydor left running (its pids.json lists them: the Python worker, llama-server, a learning run)
 * if the process with that id still is what was started, then deletes the file. A learning run is asked to stop and given
 * time to save its place. True when none is left. (Not on Windows, where a process cannot be told from its command line.)
 */
export async function endLeftovers(dir: string, grace = { train: TRAIN_GRACE_MS, other: OTHER_GRACE_MS }): Promise<boolean> {
  const file = path.join(dir, 'pids.json');
  let list: Entry[] = [];
  try {
    list = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return true;
  }
  const left: Entry[] = [];
  for (const e of Array.isArray(list) ? list : []) {
    if (!e || !Number.isInteger(e.pid) || e.pid <= 1 || e.pid === process.pid || typeof e.marker !== 'string' || !e.marker) continue;
    const cmd = commandLine(e.pid);
    if (!cmd || !cmd.includes(e.marker)) continue;
    try {
      process.kill(e.pid, 'SIGTERM');
      left.push(e);
    } catch {}
  }
  const running = () => left.filter((e) => alive(e.pid) && commandLine(e.pid)?.includes(e.marker));
  const began = Date.now();
  for (;;) {
    const now = running();
    if (!now.length) break;
    const waited = Date.now() - began;
    // One that ignores the signal is killed after its grace; a learning run is given time to save its place first.
    for (const e of now) {
      if (waited < (e.kind === 'train' ? grace.train : grace.other)) continue;
      try {
        process.kill(e.pid, 'SIGKILL');
      } catch {}
    }
    if (waited > Math.max(grace.train, grace.other) + 2000) return false;
    await sleep(50);
  }
  fs.rmSync(file, { force: true });
  return true;
}

const parse = (raw: string | undefined): unknown => {
  if (!raw) return undefined;
  try {
    const v = JSON.parse(raw);
    // Nothing kept (null, {}, []) is nothing to bring over.
    return v == null || (typeof v === 'object' && Object.keys(v).length === 0) ? undefined : v;
  } catch {
    return undefined;
  }
};
const isDir = (p: string) => {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
};

/** Where an older version kept the models it downloaded: the user's cache, in the data folder inside a container. */
const modelsRoot = (dataDir: string, cacheRoot?: string) => (cacheRoot ?? (fs.existsSync('/.dockerenv') ? path.join(dataDir, 'suggest', 'models') : path.join(userCacheDir(), 'suggest')));

/** What there is to bring over (nothing for what is not there). */
export function whatToAdopt(db: DB, dataDir: string, cacheRoot?: string): AdoptWhat {
  const what: AdoptWhat = {};
  const dir = path.join(dataDir, 'suggest');
  for (const k of ['usage', 'judged', 'kept', 'settings'] as const) {
    const v = parse(kvGet(db, KV[k]));
    if (v !== undefined) what[k] = v;
  }
  const folders: [keyof AdoptWhat, string][] = [['personal', 'personal'], ['llama', 'llama'], ['venv', 'venv'], ['venvGpu', 'venv-gpu']];
  for (const [key, name] of folders) if (isDir(path.join(dir, name))) (what as Record<string, unknown>)[key] = path.join(dir, name);
  // The engine takes the pinned files out of the folder that holds the model folders (the cache itself), not out of each of them.
  const root = modelsRoot(dataDir, cacheRoot);
  try {
    if (fs.readdirSync(root).some((n) => /^(hydor-suggest-49m|qwen3\.5-0\.8b-base)-/.test(n) && isDir(path.join(root, n)))) what.models = [root];
  } catch {}
  return what;
}

/** Removes the folders under `dir` that hold nothing (and `dir` itself when it ends up empty). */
export function pruneEmpty(dir: string): boolean {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  let empty = true;
  for (const e of entries) {
    if (e.isDirectory() && !e.isSymbolicLink() && pruneEmpty(path.join(dir, e.name))) continue;
    empty = false;
  }
  if (!empty) return false;
  try {
    fs.rmdirSync(dir);
    return true;
  } catch {
    return false;
  }
}

/** Whether this data folder was brought over already. */
export const adoptedAlready = (db: DB) => !!kvGet(db, ADOPTED_KEY);

/**
 * Brings over what an older Hydor kept, once for the data folder (a mark in the database): null when it was done before or
 * could not be done yet (a program of the older version is still running from the folder: it is tried again at the next start),
 * else what the engine took.
 */
export async function adopt(g: Pick<Grayling, 'adopt'>, db: DB, o: { dataDir?: string; cacheRoot?: string; grace?: Parameters<typeof endLeftovers>[1] } = {}): Promise<string[] | null> {
  if (adoptedAlready(db)) return null;
  const dataDir = o.dataDir ?? config.dataDir;
  const dir = path.join(dataDir, 'suggest');
  if (!(await endLeftovers(dir, o.grace))) return null;
  const what = whatToAdopt(db, dataDir, o.cacheRoot);
  const took = Object.keys(what).length ? await g.adopt(what) : [];
  kvSet(db, ADOPTED_KEY, JSON.stringify({ at: Date.now(), took }));
  // What the engine renamed away leaves empty folders; what it copied stays (it is the older version's until the person removes it).
  pruneEmpty(dir);
  return took;
}
