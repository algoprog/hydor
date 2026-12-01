// Whether a folder here and one on another machine are the same folder, seen through two paths (a NAS's own and a Mac's over
// the network, say): a small file made in it on one machine for a moment shows up on the other, or it is not. And making the
// project of such a folder here, or finding the one that is there, for the hub (hub.ts) to link. The same functions answer
// the hub's own endpoint (endpoints.ts) and other hubs (the routes in routes.ts).
//
// The file's name starts as every temporary name of a sync does (safe.ts SYNCING), so no walk, watcher or index takes it for
// a file of the project. It is written with `wx` (never over or through anything), and it goes again whatever happens: the
// hub takes it away, this machine does by itself after a minute, and one left by a machine that stopped in between goes when
// a machine next looks in that folder.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isGroup, type Space } from '../../../shared/spaces.ts';
import { MAX_WIKI_DOCUMENTS } from '../../../shared/wiki.ts';
import type { SyncDetails, SyncSettings } from '../../../shared/transfer.ts';
import { findAssistant } from '../../assistants/store.ts';
import { HttpError } from '../../auth.ts';
import type { DB } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { isAbsPath } from '../../platform.ts';
import { setSpaceSwitch } from '../../skillpack/spaceSkills.ts';
import { claimSessions } from '../found.ts';
import { allSpaces, createSpace, spaceById } from '../index.ts';
import { SYNCING } from './safe.ts';

export type SharedDeps = Pick<Deps, 'db' | 'broadcast'> & { sessions?: Pick<Deps['sessions'], 'queueSummary'> };

const PREFIX = `${SYNCING}shared-`;
const NAME = /^\.hydor-sync-shared-[a-f0-9]{16}$/;
const TEXT = /^[a-f0-9]{32}$/;
const TEXT_BYTES = 32;

/** This machine takes its own marks away after this long, whatever became of the one that asked. */
export const MARK_KEPT_MS = 60_000;
/** A mark older than this was left by a machine that stopped: it goes when a machine next looks in the folder. */
export const MARK_STALE_MS = 10 * 60_000;
/** A network drive may show a new file late: how long a folder is looked at, and how often. */
export const LOOK_MS = 8000;
const LOOK_EVERY_MS = 500;
/** Looking for the folder by itself: so many folders, twice, this long apart, and not longer than this in all. */
const MAX_CANDIDATES = 400;
const PASS_GAP_MS = 1000;
const SEARCH_MS = 15_000;
/** A folder on a drive that does not answer is passed over after this long. */
const FOLDER_MS = 4000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** `p`, or `otherwise` when it takes too long (a drive that is gone can keep a request for minutes). */
function within<T>(p: Promise<T>, ms: number, otherwise: T): Promise<T> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(otherwise), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      () => (clearTimeout(t), resolve(otherwise)),
    );
  });
}

/** A mark of a name and a text nobody can guess. */
export const newMark = () => ({ name: PREFIX + crypto.randomBytes(8).toString('hex'), text: crypto.randomBytes(TEXT_BYTES / 2).toString('hex') });

function checkedName(name: unknown): string {
  if (typeof name !== 'string' || !NAME.test(name)) throw new HttpError(400, 'name: a mark’s name');
  return name;
}
function checkedText(text: unknown): string {
  if (typeof text !== 'string' || !TEXT.test(text)) throw new HttpError(400, 'text: a mark’s text');
  return text;
}
function checkedFolder(folder: unknown): string {
  if (typeof folder !== 'string' || folder.length > 4096 || folder.includes('\0') || !isAbsPath(folder)) throw new HttpError(400, 'folder: the whole path of a folder');
  return path.resolve(folder);
}

const isDir = (dir: string) =>
  within(
    fs.promises.stat(dir).then((s) => s.isDirectory()),
    LOOK_MS,
    false,
  );

// ---- the mark ------------------------------------------------------------------------------------------------

/** Marks put here that are still there, by path: each goes by itself after a minute. */
const kept = new Map<string, NodeJS.Timeout>();

/** Whether a file is one of these marks by what it is, not only by its name: a plain file that holds no more than a mark does. */
const isMark = (st: fs.Stats) => st.isFile() && st.size <= TEXT_BYTES;

async function removeMark(file: string) {
  clearTimeout(kept.get(file));
  kept.delete(file);
  const st = await fs.promises.lstat(file).catch(() => null);
  if (st && isMark(st)) await fs.promises.unlink(file).catch(() => {});
}

/** Marks left in a folder by a machine that stopped go (never the one that is looked for: the other machine's clock may be wrong). */
async function sweep(dir: string, except: string) {
  const names = await fs.promises.readdir(dir).catch(() => [] as string[]);
  for (const n of names) {
    if (n === except || !NAME.test(n)) continue;
    const file = path.join(dir, n);
    const st = await fs.promises.lstat(file).catch(() => null);
    if (st && isMark(st) && Date.now() - st.mtimeMs > MARK_STALE_MS) await fs.promises.unlink(file).catch(() => {});
  }
}

/** `missing`: there is no such folder; `readonly`: nothing can be written in it from here. */
export type MarkPut = { put: true } | { put: false; why: 'missing' | 'readonly' };

/** Puts a mark in a folder here: a new file, never over or through anything that is there. */
export async function putMark(folder: unknown, name: unknown, text: unknown): Promise<MarkPut> {
  const n = checkedName(name);
  const t = checkedText(text);
  const dir = checkedFolder(folder);
  if (!(await isDir(dir))) return { put: false, why: 'missing' };
  await sweep(dir, n);
  const file = path.join(dir, n);
  let h: fs.promises.FileHandle;
  try {
    h = await fs.promises.open(file, 'wx', 0o644);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') throw new HttpError(409, 'A file of that name is there already');
    return { put: false, why: code === 'ENOENT' || code === 'ENOTDIR' ? 'missing' : 'readonly' };
  }
  const timer = setTimeout(() => void removeMark(file), MARK_KEPT_MS);
  timer.unref();
  kept.set(file, timer);
  let written = false;
  try {
    // Whoever the other machine's app runs as must be able to read it (a drive that keeps no modes refuses, which is fine).
    await h.chmod(0o644).catch(() => {});
    await h.writeFile(t);
    written = true;
    await h.sync().catch(() => {});
  } catch {
    // A full disk.
  } finally {
    await h.close().catch(() => {});
  }
  if (written) return { put: true };
  await removeMark(file);
  return { put: false, why: 'readonly' };
}

/** Takes a mark away (one that is not there is fine; anything else of that name stays). */
export async function dropMark(folder: unknown, name: unknown): Promise<void> {
  const n = checkedName(name);
  await removeMark(path.join(checkedFolder(folder), n));
}

/** Whether `dir` holds the mark: a plain file of that name with that text. `list`: the folder is listed first, so a network drive looks again. */
async function hasMark(dir: string, name: string, text: string, list: boolean): Promise<boolean> {
  if (list) await fs.promises.readdir(dir).catch(() => []);
  const file = path.join(dir, name);
  const st = await fs.promises.lstat(file).catch(() => null);
  if (!st || !isMark(st)) return false;
  const h = await fs.promises.open(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0)).catch(() => null);
  if (!h) return false;
  try {
    const buf = Buffer.alloc(TEXT_BYTES + 1);
    const { bytesRead } = await h.read(buf, 0, buf.length, 0);
    return buf.toString('utf8', 0, bytesRead) === text;
  } catch {
    return false;
  } finally {
    await h.close().catch(() => {});
  }
}

// ---- looking -------------------------------------------------------------------------------------------------

export interface LookRequest {
  name: string;
  text: string;
  /** The folder to look in; none: it is looked for among the folders this machine knows. */
  folder?: string;
  /** The last part of the folder's path on the other machine: folders of that name come first. */
  hint?: string;
}

export interface MarkLook {
  /** The folder looked in, or the one found (null: none). */
  folder: string | null;
  /** There is a folder at that path. */
  exists: boolean;
  /** It holds the mark: it is the same folder. */
  same: boolean;
  /** The project here whose own folder it is; `synced`: the machine it is kept in sync with already. */
  project?: { id: string; name: string; synced?: string };
}

const fold = process.platform === 'darwin' || process.platform === 'win32' ? (p: string) => p.toLowerCase() : (p: string) => p;
const samePath = (x: string, y: string) => fold(path.resolve(x)) === fold(path.resolve(y));
const lastPart = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop()?.toLowerCase() ?? '';

/** The project here whose own folder is `dir` (by its path, or where it really is): one that is not kept in sync before one that is. */
export async function projectOf(db: DB, dir: string): Promise<Space | null> {
  const all = allSpaces(db).filter((s) => !isGroup(s) && typeof s.folder === 'string' && s.folder);
  let found = all.filter((s) => samePath(s.folder, dir));
  if (!found.length) {
    const real = (p: string) => within(fs.promises.realpath(p) as Promise<string | null>, FOLDER_MS, null);
    const want = await real(dir);
    if (want) for (const s of all) if ((await real(s.folder)) === want) found.push(s);
    // What was read before the waits may have changed.
    found = found.flatMap((s) => spaceById(db, s.id) ?? []);
  }
  return found.find((s) => !s.sync) ?? found[0] ?? null;
}

const projectFor = async (db: DB, dir: string): Promise<Pick<MarkLook, 'project'>> => {
  const s = await projectOf(db, dir);
  return s ? { project: { id: s.id, name: s.name, ...(s.sync ? { synced: s.sync.peer.name } : {}) } } : {};
};

/** The folders this machine knows: its projects' own, then their other ones, then where its sessions worked lately. */
function candidates(db: DB, hint: string | undefined): { own: string[]; more: string[] } {
  const spaces = allSpaces(db).filter((s) => !isGroup(s));
  let lately: string[] = [];
  try {
    // As the recent folders of the start page (sessions.ts recentDirs), without a look at each on the disk.
    lately = (db.prepare('select cwd, max(updated_at) as t from sessions where cwd is not null and hidden = 0 group by cwd order by t desc limit 400').all() as { cwd: string }[]).map((r) => r.cwd);
  } catch {}
  const seen = new Set<string>();
  const list: { dir: string; own: boolean; hit: boolean }[] = [];
  const add = (p: unknown, own: boolean) => {
    if (typeof p !== 'string' || !isAbsPath(p)) return;
    const dir = path.resolve(p);
    if (seen.has(fold(dir))) return;
    seen.add(fold(dir));
    list.push({ dir, own, hit: !!hint && lastPart(dir) === lastPart(hint) });
  };
  for (const s of spaces) add(s.folder, true);
  for (const s of spaces) for (const f of s.folders ?? []) add(f, false);
  for (const c of lately) add(c, false);
  const first = [...list.filter((x) => x.hit), ...list.filter((x) => !x.hit)].slice(0, MAX_CANDIDATES);
  return { own: first.filter((x) => x.own).map((x) => x.dir), more: first.filter((x) => !x.own).map((x) => x.dir) };
}

/** The first of the folders that holds the mark, in their order; two are looked in at a time (a drive that is gone keeps each look waiting). */
async function firstWith(dirs: string[], mark: { name: string; text: string }, hint: string | undefined, until: number): Promise<string | null> {
  for (let i = 0; i < dirs.length && Date.now() < until; i += 2) {
    const some = dirs.slice(i, i + 2);
    const hits = await Promise.all(some.map((dir) => within(hasMark(dir, mark.name, mark.text, !!hint && lastPart(dir) === lastPart(hint)), FOLDER_MS, false)));
    const at = hits.indexOf(true);
    if (at >= 0) return some[at];
  }
  return null;
}

/** Whether the mark another machine put in its folder is in `folder` here, or where it is among the folders this machine knows. */
export async function lookMark(d: Pick<SharedDeps, 'db'>, q: LookRequest, o: { lookMs?: number } = {}): Promise<MarkLook> {
  const mark = { name: checkedName(q?.name), text: checkedText(q?.text) };
  if (q.hint !== undefined && (typeof q.hint !== 'string' || q.hint.length > 500)) throw new HttpError(400, 'hint: the last part of a path');
  if (q.folder !== undefined) {
    const dir = checkedFolder(q.folder);
    if (!(await isDir(dir))) return { folder: dir, exists: false, same: false };
    await sweep(dir, mark.name);
    for (const until = Date.now() + (o.lookMs ?? LOOK_MS); ; ) {
      if (await within(hasMark(dir, mark.name, mark.text, true), LOOK_MS, false)) return { folder: dir, exists: true, same: true, ...(await projectFor(d.db, dir)) };
      if (Date.now() >= until) return { folder: dir, exists: true, same: false };
      await sleep(LOOK_EVERY_MS);
    }
  }
  const until = Date.now() + SEARCH_MS;
  for (let pass = 0; pass < 2; pass++) {
    if (pass) await sleep(PASS_GAP_MS);
    const c = candidates(d.db, q.hint);
    const dir = (await firstWith(c.own, mark, q.hint, until)) ?? (await firstWith(c.more, mark, q.hint, until));
    if (dir) return { folder: dir, exists: true, same: true, ...(await projectFor(d.db, dir)) };
  }
  return { folder: null, exists: false, same: false };
}

// ---- joining -------------------------------------------------------------------------------------------------

/** What is said when a folder is there but another one. */
export const NOT_SAME = 'That is not the same folder: a file put in one did not show up in the other';

export interface JoinRequest {
  folder: string;
  name: string;
  text: string;
  details: SyncDetails;
  settings?: SyncSettings;
}

export interface Joined {
  project: { id: string; name: string; folder: string };
  /** A project was made of it here; false: there was one. */
  made: boolean;
}

/** The project here of a folder another machine has too: the one whose own folder it is, or a new one with the other's details. */
export async function joinShared(d: SharedDeps, q: JoinRequest): Promise<Joined> {
  const { db } = d;
  const look = await lookMark(d, { name: q?.name, text: q?.text, folder: q?.folder ?? '' });
  const dir = look.folder!;
  if (!look.exists) throw new HttpError(409, `There is no folder at ${dir}`);
  if (!look.same) throw new HttpError(409, NOT_SAME);
  const details = q.details;
  if (!details || typeof details !== 'object' || typeof details.name !== 'string' || !details.name.trim()) throw new HttpError(400, 'details: the project’s name, colour, description and guidelines');
  const settings: SyncSettings = q.settings && typeof q.settings === 'object' && !Array.isArray(q.settings) ? q.settings : {};

  // Another one made while this looked is the one, rather than a second.
  const had = (await projectOf(db, dir)) ?? allSpaces(db).find((s) => !isGroup(s) && samePath(s.folder, dir)) ?? null;
  if (had) {
    if (had.sync) throw new HttpError(409, `“${had.name}” is kept in sync with ${had.sync.peer.name} already: stop that there first`);
    // One the app found by itself in that folder is the person's own now, as when they make a project of it.
    if (had.found) {
      const { found: _was, ...mine } = had;
      db.prepare('update spaces set data = ? where id = ?').run(JSON.stringify(mine), had.id);
    }
    d.broadcast({ t: 'feature', id: 'spaces', data: { changed: true } });
    return { project: { id: had.id, name: had.name, folder: had.folder }, made: false };
  }

  const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined);
  const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
  const limit = settings.wikiDocumentLimit;
  const made = createSpace(db, {
    name: details.name,
    color: text(details.color),
    description: text(details.description),
    instructions: text(details.instructions),
    // An agent of the other machine's own is made here first, in the link's first rounds.
    ...(typeof settings.assistant === 'string' && findAssistant(db, settings.assistant)?.builtin ? { assistant: settings.assistant } : {}),
    sharedKnowledge: bool(settings.sharedKnowledge),
    wikiMemory: bool(settings.wikiMemory),
    ...(typeof limit === 'number' && Number.isInteger(limit) && limit >= 0 && limit <= MAX_WIKI_DOCUMENTS ? { wikiDocumentLimit: limit } : {}),
    memoryShared: bool(settings.memoryShared),
    folder: dir,
  });
  for (const [key, on] of Object.entries(settings.switches && typeof settings.switches === 'object' ? settings.switches : {})) {
    const at = /^(claude|codex):(.+)$/.exec(key);
    try {
      setSpaceSwitch(db, made.id, { name: at ? at[2] : key, agent: at?.[1], on });
    } catch {}
  }
  // Work done in that folder before is the project's at once, as for a project made by hand.
  try {
    for (const k of claimSessions(db)) d.sessions?.queueSummary(k);
  } catch {}
  d.broadcast({ t: 'feature', id: 'spaces', data: { changed: true } });
  return { project: { id: made.id, name: made.name, folder: made.folder }, made: true };
}

// ---- answers of other machines, checked ------------------------------------------------------------------------

const word = (v: unknown, max = 200): string | null => (typeof v === 'string' && v ? v.slice(0, max) : null);
const aPath = (v: unknown): string | null => (typeof v === 'string' && v && v.length <= 4096 && !v.includes('\0') ? v : null);

/** What a machine said of a mark, with only what it may say; null when it is no such answer. */
export function checkedPut(v: unknown): MarkPut | null {
  const x = v as { put?: unknown; why?: unknown } | null;
  if (x?.put === true) return { put: true };
  return x?.put === false ? { put: false, why: x.why === 'missing' ? 'missing' : 'readonly' } : null;
}

export function checkedLook(v: unknown): MarkLook | null {
  const x = v as Partial<MarkLook> | null;
  if (!x || typeof x !== 'object' || typeof x.same !== 'boolean') return null;
  const folder = aPath(x.folder);
  const id = word(x.project?.id, 80);
  const name = word(x.project?.name);
  const synced = word(x.project?.synced);
  return { folder, exists: x.exists === true || (x.same && !!folder), same: x.same && !!folder, ...(x.same && id && name ? { project: { id, name, ...(synced ? { synced } : {}) } } : {}) };
}

export function checkedJoined(v: unknown): Joined | null {
  const x = v as Partial<Joined> | null;
  const id = word(x?.project?.id, 80);
  const name = word(x?.project?.name);
  const folder = aPath(x?.project?.folder);
  return id && name && folder ? { project: { id, name, folder }, made: x!.made === true } : null;
}

