// The other side of "Keep in sync": a project kept in sync by another machine (its mark says by.id is not this machine) is the
// peer's copy. Only the keeper starts rounds, so a change made here would wait for its next timed round (30 s to 5 min). This
// watches those projects' folders and, a second after a change, tells the keeper over the socket it holds open to this machine
// ({ t: 'sync-changed', link }, sent to its client ref c:<its machine id>), which then looks at once.
//
// Held, then told once: what changes while a round writes here (sync-endpoint.ts: syncPush and syncApply hold a quiet window on the
// project while they work, and for QUIET_MS after) is reported when the window ends: it may be the person's own change, and the
// round that follows an echo finds nothing, writes nothing here and ends. Not told: a project this machine keeps itself (hub.ts
// watches those), one whose folder is shared (no file of it is copied), a keeper that is not connected (its timed rounds catch up), a folder with more than MAX_WATCHED_DIRS folders
// (the hub's own limit) and one the keeper's mark no longer names. An older keeper ignores the frame.
import fs from 'node:fs';
import path from 'node:path';
import type { ProjectSyncMark } from '../../../shared/transfer.ts';
import type { DB } from '../../db.ts';
import { allSpaces } from '../index.ts';
import { SYNC_FILE_LIMIT, walk } from './walk.ts';

/** A change is reported this long after the last one that came in a burst. */
export const PEER_DEBOUNCE_MS = 1000;
/** Changes are not reported while a round writes here, nor for this long after each write. */
export const PEER_QUIET_MS = 2000;
/** The keeper hears of one project at most this often: a file written all the time never keeps it busy. */
export const PEER_MIN_GAP_MS = 3000;
/** The set of watched projects is looked at again this often, for what changed without a mark (a folder moved, a project deleted). */
export const PEER_RECONCILE_MS = 20_000;
/** A folder that could not be watched is tried again after this long. */
const RETRY_MS = 60_000;
/** The hub's own limit (hub.ts): more folders than this are not watched. */
export const MAX_WATCHED_DIRS = 5000;

export interface PeerSpace {
  id: string;
  folder: string;
  sync?: ProjectSyncMark;
}

export interface PeerWatchOptions {
  /** This machine's projects. */
  list(): PeerSpace[];
  /** This machine's id (the mark's by.id says who keeps a project). */
  self(): string;
  /** Sends a frame to a machine that uses this one, by its client ref; false when it is not connected. */
  tell(ref: string, frame: { t: 'sync-changed'; link: string }): boolean;
  debounceMs?: number;
  quietMs?: number;
  minGapMs?: number;
  reconcileMs?: number;
  maxDirs?: number;
}

export interface PeerWatch {
  /** Looks at the marks again: starts watching what is newly kept by another machine, stops what no longer is. */
  refresh(): void;
  /** A round starts writing into this project: its changes are not reported until the returned function is called and a while after. */
  quiet(project: string): () => void;
  /** Whether a change in this project would not be reported now. */
  isQuiet(project: string): boolean;
  /** The ids of the projects watched now. */
  watching(): string[];
  /** Resolves when every watcher that was being started is on (or failed). */
  ready(): Promise<void>;
  stop(): void;
}

interface Entry {
  key: string;
  id: string;
  folder: string;
  link: string;
  keeper: string;
  watcher?: fs.FSWatcher;
  timer?: NodeJS.Timeout;
  lastTold: number;
  dead: boolean;
  /** Set when it could not be watched: the earliest time to try again. */
  retryAt?: number;
  starting?: Promise<void>;
}

/** Names the keeper's own watch (hub.ts watch) leaves out, and the temporary files a round writes beside the real ones. */
export function ignoredChange(name: string): boolean {
  const n = name.replace(/\\/g, '/');
  return n.startsWith('.git/') || n === '.git' || n.includes('/.git/') || n.includes('node_modules/') || /(^|\/)\.hydor-(sync|arriving)-/.test(n);
}

const keyOf = (s: PeerSpace) => `${s.id}\n${s.folder}\n${s.sync!.by.id}\n${s.sync!.link}`;

export function createPeerWatch(o: PeerWatchOptions): PeerWatch {
  const debounce = o.debounceMs ?? PEER_DEBOUNCE_MS;
  const quietMs = o.quietMs ?? PEER_QUIET_MS;
  const minGap = o.minGapMs ?? PEER_MIN_GAP_MS;
  const maxDirs = o.maxDirs ?? MAX_WATCHED_DIRS;
  const entries = new Map<string, Entry>();
  const quiets = new Map<string, { depth: number; until: number }>();
  let stopped = false;

  const isQuiet = (id: string) => {
    const q = quiets.get(id);
    return !!q && (q.depth > 0 || Date.now() < q.until);
  };
  /** How long until a change may be reported: 0 when the project is not quiet; while a round is still writing, a look again after a window. */
  const quietWait = (id: string) => {
    const q = quiets.get(id);
    if (!q) return 0;
    return q.depth > 0 ? quietMs : Math.max(0, q.until - Date.now());
  };

  const close = (e: Entry) => {
    e.dead = true;
    clearTimeout(e.timer);
    e.watcher?.close();
    e.watcher = undefined;
  };

  const report = (e: Entry) => {
    e.timer = undefined;
    if (e.dead || stopped) return;
    // A change that came while a round was writing here (or just after) is held, not dropped: it may be the person's own, which
    // would wait for the keeper's timed round. It is told once, when the window ends; when it was only the round's echo the
    // round it brings finds nothing to do, writes nothing here and so ends.
    const hold = quietWait(e.id);
    const wait = hold > 0 ? hold + 20 : e.lastTold + minGap - Date.now();
    if (wait > 0) {
      e.timer = setTimeout(() => report(e), wait);
      e.timer.unref();
      return;
    }
    e.lastTold = Date.now();
    try {
      o.tell(`c:${e.keeper}`, { t: 'sync-changed', link: e.link });
    } catch {}
  };

  const changed = (e: Entry, name: unknown) => {
    if (e.dead || stopped) return;
    if (ignoredChange(String(name ?? ''))) return;
    clearTimeout(e.timer);
    e.timer = setTimeout(() => report(e), debounce);
    e.timer.unref();
  };

  const start = async (e: Entry) => {
    try {
      // The same count as the keeper's: the folders that hold files the sync keeps.
      const w = await walk(e.folder, { mode: 'sync', maxFiles: SYNC_FILE_LIMIT });
      if (e.dead) return;
      const dirs = new Set(w.files.map((f) => path.posix.dirname(f.path))).size;
      if (dirs >= maxDirs) return void (e.retryAt = Date.now() + RETRY_MS);
      const watcher = fs.watch(e.folder, { recursive: true }, (_ev, name) => changed(e, name));
      watcher.on('error', () => {
        watcher.close();
        if (e.watcher === watcher) e.watcher = undefined;
        e.retryAt = Date.now() + RETRY_MS;
      });
      if (e.dead) return void watcher.close();
      e.watcher = watcher;
    } catch {
      e.retryAt = Date.now() + RETRY_MS;
    }
  };

  const refresh = () => {
    if (stopped) return;
    let mine: PeerSpace[] = [];
    try {
      const self = o.self();
      mine = o.list().filter((s) => s.folder && s.sync && !s.sync.shared && s.sync.by.id !== self && s.sync.link);
    } catch {}
    const want = new Map(mine.map((s) => [keyOf(s), s]));
    for (const [k, e] of [...entries]) {
      // Gone, or marked by someone else now, or could not be watched and may be tried again.
      if (!want.has(k) || (e.retryAt !== undefined && Date.now() >= e.retryAt)) {
        close(e);
        entries.delete(k);
      }
    }
    for (const [k, s] of want) {
      if (entries.has(k)) continue;
      const e: Entry = { key: k, id: s.id, folder: s.folder, link: s.sync!.link, keeper: s.sync!.by.id, lastTold: 0, dead: false };
      entries.set(k, e);
      e.starting = start(e).finally(() => (e.starting = undefined));
    }
  };

  const timer = setInterval(refresh, o.reconcileMs ?? PEER_RECONCILE_MS);
  timer.unref();
  refresh();

  return {
    refresh,
    quiet(project) {
      const q = quiets.get(project) ?? { depth: 0, until: 0 };
      quiets.set(project, q);
      q.depth++;
      let ended = false;
      return () => {
        if (ended) return;
        ended = true;
        q.depth--;
        q.until = Math.max(q.until, Date.now() + quietMs);
        // Entries of finished quiet windows do not pile up.
        const t = setTimeout(() => {
          const cur = quiets.get(project);
          if (cur === q && q.depth === 0 && Date.now() >= q.until) quiets.delete(project);
        }, quietMs + 50);
        t.unref();
      };
    },
    isQuiet,
    watching: () => [...entries.values()].filter((e) => e.watcher).map((e) => e.id),
    async ready() {
      await Promise.all([...entries.values()].map((e) => e.starting));
    },
    stop() {
      stopped = true;
      clearInterval(timer);
      for (const e of entries.values()) close(e);
      entries.clear();
    },
  };
}

// ---- the one this server runs ----------------------------------------------------------------------------------

let current: PeerWatch | null = null;

/** Starts watching this server's projects that another machine keeps in sync (hub.ts, at start); returns the way to stop. */
export function startPeerWatch(o: Omit<PeerWatchOptions, 'list'> & { db: DB; list?: PeerWatchOptions['list'] }): () => void {
  current?.stop();
  const w = createPeerWatch({ ...o, list: o.list ?? (() => allSpaces(o.db).map((s) => ({ id: s.id, folder: s.folder, sync: s.sync }))) });
  current = w;
  return () => {
    w.stop();
    if (current === w) current = null;
  };
}

/** The marks or projects changed: look again at which are kept by another machine. */
export const peerRefresh = () => current?.refresh();

/** A round starts writing into the project here; the returned function ends it. Nothing when no watch is running. */
export const peerQuiet = (project: string): (() => void) => current?.quiet(project) ?? (() => {});
