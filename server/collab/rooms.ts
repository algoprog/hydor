// Real-time collaborative room hub: server-sequenced OT for text files & LaTeX docs,
// structured model patches for Docs/Sheets/Slides/Diagrams, peer presence, and debounced persistence.
import crypto from 'node:crypto';
import {
  applyModelOp,
  applyTextChanges,
  peerColor,
  SELECTION_MAX,
  textHash,
  transformTextChanges,
  type CollabClientMsg,
  type CollabCursor,
  type CollabPeer,
  type CollabRoomKind,
  type CollabSaveState,
  type CollabServerMsg,
  type TextChanges,
} from '../../shared/collab.ts';
import { applyPatch, cleanPatch, commentOnly, diffModel, diffText, modelHash, rebase, transformPatches, type Patch } from '../../shared/collab-model.ts';
import type { DB } from '../db.ts';

const MAX_HISTORY = 2000;
/** A page saves itself this long after the last change, and at least this often while people keep changing it. */
const DEFAULT_IDLE_MS = 2000;
const DEFAULT_MAX_WAIT_MS = 10_000;
/** A stretch of live editing kept as one version (its saves fold into it) lasts at most this long, or until Save. */
const DEFAULT_BURST_MS = 10 * 60_000;
const DEFAULT_HEARTBEAT_MS = 30_000;
/** Presence is passed on at most this often per peer. */
const PRESENCE_MS = 60;
/** Ops kept since the last save, to merge an agent's save with them; past this they are one diff. */
const MAX_UNSAVED = 1000;
/** Which batch of each browser's a room took, kept this long after the room closes (a reconnect then knows). */
const SEQ_TTL_MS = 2 * 60 * 60_000;

export type CollabRole = 'view' | 'comment' | 'edit';

export interface CollabPeerInfo {
  userId?: string;
  name: string;
  role: CollabRole;
  color?: string;
  /** The browser's own id (its CollabClient): which of its batches the room took, after a reconnect. */
  clientId?: string;
}

export interface CollabAuthResult {
  ok: boolean;
  userId?: string;
  name: string;
  role: CollabRole;
  color?: string;
  /** Optional canonical room id to attach to (e.g. resolving a portal relative `pfile:` path to `file:<abs>`). */
  roomId?: string;
  error?: string;
}

export interface CollabAuthRequest {
  userId?: string;
  name?: string;
  shareToken?: string;
  shareKey?: string;
  cookieHeader?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | undefined>;
  /** Underlying Fastify request, when called from HTTP/WS route. */
  rawRequest?: unknown;
}

export type CollabAuthorizer = (roomId: string, req: CollabAuthRequest) => Promise<CollabAuthResult> | CollabAuthResult;

export interface RoomSnapshot {
  kind: CollabRoomKind;
  text?: string;
  model?: unknown;
}

export type RoomLoader = (roomId: string) => Promise<RoomSnapshot | null> | RoomSnapshot | null;

export interface RoomSavePayload {
  kind: CollabRoomKind;
  rev: number;
  text?: string;
  model?: unknown;
  lastWho?: string;
  /** The stretch of live editing it belongs to (`live:<page>:<burst>`): a page's saves in one fold into one version. */
  turn?: string;
}

export type RoomSaver = (roomId: string, state: RoomSavePayload) => Promise<void> | void;

/**
 * What a peer's change may make of a room's model: the model as it may be (`after` itself when all is well; else, say,
 * the comments of a person on a shared link under their own name and everyone else's as they were). What it changes
 * goes to everyone, the peer too, as the room's own change.
 */
export type RoomGuard = (roomId: string, peer: CollabPeer, before: unknown, after: unknown, patch: Patch) => unknown;

/** Minimal WebSocket surface needed by CollabHub (compatible with `ws` and test sockets). */
export interface CollabSocket {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: 'message', cb: (data: unknown) => void): unknown;
  on(event: 'close', cb: () => void): unknown;
  on(event: 'error', cb: (err: Error) => void): unknown;
  on(event: 'pong', cb: () => void): unknown;
  once?(event: 'close', cb: () => void): unknown;
  ping?(): void;
  terminate?(): void;
}

interface RoomHistoryEntry {
  rev: number;
  clientId: string;
  seq: number;
  changes?: TextChanges;
  patch?: Patch;
}

interface PeerConn {
  ws: CollabSocket;
  peer: CollabPeer;
  alive: boolean;
  clientId?: string;
  presenceAt: number;
  presenceTimer?: ReturnType<typeof setTimeout>;
}

interface RoomState {
  room: string;
  kind: CollabRoomKind;
  rev: number;
  text?: string;
  model?: unknown;
  history: RoomHistoryEntry[];
  peers: Map<string, PeerConn>;
  saver: RoomSaver;
  guard?: RoomGuard;
  /** Changes not kept yet (page and tex rooms; a file room is kept only by its editor's Save). */
  dirty: boolean;
  lastWho?: string;
  idleTimer?: ReturnType<typeof setTimeout>;
  maxTimer?: ReturnType<typeof setTimeout>;
  flushing?: Promise<boolean>;
  /** The page (or file) as it was last kept or loaded, and the changes made on it since (to merge an agent's save with). */
  persistedText?: string;
  persistedModel?: unknown;
  unsavedText: TextChanges[];
  unsavedModel: Patch[];
  /** Bumped when an agent's save rewrote what is unsaved. */
  extGen: number;
  /** The page is locked: nobody may change it here. */
  readonly: boolean;
  saveState: CollabSaveState;
}

export interface RoomSummary {
  room: string;
  kind: CollabRoomKind;
  rev: number;
  peers: number;
  peerNames: string[];
}

export interface CollabHubOptions {
  idleMs?: number;
  maxWaitMs?: number;
  heartbeatMs?: number;
  /** How long a stretch of live editing that folds into one version lasts at most. */
  burstMs?: number;
}

const roomTablesDone = new WeakSet<DB>();

export function collabTables(db: DB) {
  if (roomTablesDone.has(db)) return;
  db.exec(`
    create table if not exists collab_rooms (
      room text primary key,
      kind text not null,
      rev integer not null default 0,
      updated_at integer not null,
      last_peer text
    );
  `);
  roomTablesDone.add(db);
}

/** Parses room IDs of the form `file:<path>`, `page:<pageId>`, or `tex:<pageId>:<filename>`. */
export function parseRoomId(roomId: string): { kind: CollabRoomKind; target: string; filename?: string } | null {
  if (roomId.startsWith('file:')) {
    const target = roomId.slice('file:'.length);
    return target ? { kind: 'file', target } : null;
  }
  if (roomId.startsWith('page:')) {
    const target = roomId.slice('page:'.length);
    return target ? { kind: 'page', target } : null;
  }
  if (roomId.startsWith('tex:')) {
    const rest = roomId.slice('tex:'.length);
    const colon = rest.indexOf(':');
    if (colon <= 0 || colon === rest.length - 1) return null;
    return { kind: 'tex', target: rest.slice(0, colon), filename: rest.slice(colon + 1) };
  }
  return null;
}

const WS_OPEN = 1;

function sendMsg(ws: CollabSocket, msg: CollabServerMsg) {
  if (ws.readyState !== WS_OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {}
}

const isStatus = (e: unknown, code: number) => (e as { status?: number; statusCode?: number })?.status === code || (e as { statusCode?: number })?.statusCode === code;

export class CollabHub {
  private rooms = new Map<string, RoomState>();
  private loading = new Map<string, Promise<RoomState | null>>();
  private db: DB | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private readonly idleMs: number;
  private readonly maxWaitMs: number;
  private readonly heartbeatMs: number;
  private readonly burstMs: number;
  /** Which batch of each browser's each room took last (kept a while after a room closes). */
  private seqs = new Map<string, Map<string, { seq: number; at: number }>>();
  /** Each page's stretch of live editing: its saves fold into one version until it ends (after burstMs, or Save). */
  private bursts = new Map<string, { id: string; started: number }>();
  /** Told of each save a room made of its page (server/pages/index.ts tells the browsers, whose header and Versions follow). */
  private savedSubs = new Set<(roomId: string) => void>();
  /** This server's run: a browser that comes back to another run cannot trust what it was told of its batches. */
  readonly epoch = crypto.randomBytes(6).toString('hex');

  constructor(opts: CollabHubOptions = {}) {
    this.idleMs = opts.idleMs ?? DEFAULT_IDLE_MS;
    this.maxWaitMs = opts.maxWaitMs ?? DEFAULT_MAX_WAIT_MS;
    this.heartbeatMs = opts.heartbeatMs ?? DEFAULT_HEARTBEAT_MS;
    this.burstMs = opts.burstMs ?? DEFAULT_BURST_MS;
  }

  /** Attaches SQLite persistence for room metadata and starts the socket heartbeat. */
  init(db: DB) {
    collabTables(db);
    this.db = db;
    if (!this.heartbeatTimer && this.heartbeatMs > 0) {
      this.heartbeatTimer = setInterval(() => this.sweepHeartbeats(), this.heartbeatMs);
      this.heartbeatTimer.unref?.();
    }
  }

  listRooms(): RoomSummary[] {
    const out: RoomSummary[] = [];
    for (const r of this.rooms.values()) {
      out.push({
        room: r.room,
        kind: r.kind,
        rev: r.rev,
        peers: r.peers.size,
        peerNames: Array.from(r.peers.values()).map((p) => p.peer.name),
      });
    }
    return out;
  }

  getRoom(roomId: string): {
    room: string;
    kind: CollabRoomKind;
    rev: number;
    text?: string;
    model?: unknown;
    peers: CollabPeer[];
    dirty: boolean;
    saveState: CollabSaveState;
    readonly: boolean;
  } | null {
    const r = this.rooms.get(roomId);
    if (!r) return null;
    return {
      room: r.room,
      kind: r.kind,
      rev: r.rev,
      ...(r.text !== undefined ? { text: r.text } : {}),
      ...(r.model !== undefined ? { model: r.model } : {}),
      peers: this.publicPeers(r),
      dirty: r.dirty,
      saveState: r.saveState,
      readonly: r.readonly,
    };
  }

  /** Connects an authenticated WebSocket client to a collaborative room. */
  async attachSocket(
    ws: CollabSocket,
    roomId: string,
    peerInfo: CollabPeerInfo,
    loader: RoomLoader,
    saver: RoomSaver,
    guard?: RoomGuard,
  ): Promise<CollabPeer | null> {
    let closedBeforeReady = false;
    const onEarlyClose = () => {
      closedBeforeReady = true;
    };
    if (ws.once) ws.once('close', onEarlyClose);
    else ws.on('close', onEarlyClose);

    const room = await this.ensureRoom(roomId, loader, saver, guard);
    if (!room) {
      sendMsg(ws, { t: 'error', error: 'Room not found' });
      ws.close(1008, 'Room not found');
      return null;
    }
    if (closedBeforeReady || ws.readyState !== WS_OPEN) {
      if (room.peers.size === 0 && !room.dirty) this.rooms.delete(roomId);
      return null;
    }

    // Someone may edit a room that was locked: the page was unlocked since.
    if (peerInfo.role === 'edit' && room.readonly) {
      room.readonly = false;
      this.setSaveState(room, room.dirty ? 'saving' : 'saved');
      if (room.dirty) this.scheduleFlush(room);
      this.broadcastPeers(room);
    }

    const peerId = `p_${crypto.randomBytes(6).toString('hex')}`;
    const peer: CollabPeer = {
      peerId,
      ...(peerInfo.userId ? { userId: peerInfo.userId } : {}),
      name: peerInfo.name,
      color: peerInfo.color ?? peerColor(peerInfo.userId || peerInfo.name || peerId),
      role: peerInfo.role,
      activeAt: Date.now(),
    };
    const clientId = typeof peerInfo.clientId === 'string' && peerInfo.clientId ? peerInfo.clientId.slice(0, 64) : undefined;
    const conn: PeerConn = { ws, peer, alive: true, presenceAt: 0, ...(clientId ? { clientId } : {}) };
    room.peers.set(peerId, conn);
    const lastSeq = clientId ? this.seqsOf(room.room).get(clientId)?.seq : undefined;

    sendMsg(ws, {
      t: 'init',
      room: room.room,
      kind: room.kind,
      rev: room.rev,
      ...(room.text !== undefined ? { text: room.text } : {}),
      ...(room.model !== undefined ? { model: room.model } : {}),
      role: peer.role,
      self: this.publicPeer(room, conn),
      peers: this.publicPeers(room),
      lastSeq: lastSeq ?? 0,
      epoch: this.epoch,
      save: room.saveState,
    });
    this.broadcastPeers(room, peerId);

    ws.on('pong', () => {
      conn.alive = true;
    });

    ws.on('message', (raw) => {
      let msg: CollabClientMsg;
      try {
        msg = JSON.parse(String(raw)) as CollabClientMsg;
      } catch {
        sendMsg(ws, { t: 'error', error: 'Invalid JSON message' });
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      this.handleMessage(room, conn, msg);
    });

    const detach = () => {
      if (conn.presenceTimer) clearTimeout(conn.presenceTimer);
      if (!room.peers.delete(peerId)) return;
      if (room.peers.size > 0) {
        this.broadcastPeers(room);
      } else {
        void this.flushAndMaybeEvict(room);
      }
    };
    ws.on('close', detach);
    ws.on('error', () => {
      ws.close();
      detach();
    });

    return peer;
  }

  /**
   * Text written from outside into an open room. A file room (`file:`) takes it as the file as now saved (its editor's
   * Save, or a write to disk): the room becomes it, and the others hear the file was saved (its hash and mtime), so their
   * editors are not left thinking it changed under them. A page's or a LaTeX file's room with `merge` takes it as a new
   * version saved from outside (an agent's, a version brought back): what changed from the version the room last kept
   * is merged with the changes made here since (nobody's typing is lost); without `merge` the room becomes it.
   */
  notifyExternalText(roomId: string, newText: string, opts: { merge?: boolean; mtime?: number; by?: string; fromRoom?: boolean } = {}): boolean {
    const room = this.rooms.get(roomId);
    if (!room || room.text === undefined) return false;
    if (room.kind === 'file') {
      // A file is written by its editors' Save, never by its room. One of this room's editors (`fromRoom`) wrote what it
      // has of the room's text: the room stays as it is (words may have been typed since; the line ends are the
      // editors' own). Anything else that wrote it (an editor of another kind) is merged with what people typed since
      // the file was last saved. Either way each editor hears what was written, to take the file's new mtime and be
      // saved when its words are those.
      const text = newText.replace(/\r\n/g, '\n');
      let changed = false;
      if (!opts.fromRoom) {
        let d = diffText(room.persistedText ?? room.text, text);
        for (const u of room.unsavedText) d = transformTextChanges(d, u, 'right');
        changed = this.applyExternalText(room, d);
      }
      room.persistedText = text;
      room.unsavedText = room.text === text ? [] : [diffText(text, room.text)];
      this.broadcast(room, { t: 'file-saved', rev: room.rev, hash: textHash(text), ...(text !== newText ? { crlf: true } : {}), ...(opts.mtime !== undefined ? { mtime: opts.mtime } : {}), ...(opts.by ? { by: opts.by } : {}) });
      return changed;
    }
    if (!opts.merge) {
      const changed = this.applyExternalText(room, diffText(room.text, newText));
      room.persistedText = newText;
      room.unsavedText = [];
      room.extGen++;
      room.dirty = false;
      this.clearTimers(room);
      this.setSaveState(room, room.readonly ? 'readonly' : 'saved');
      return changed;
    }
    let d = diffText(room.persistedText ?? room.text, newText);
    room.persistedText = newText;
    if (!d.length) return false;
    const rest: TextChanges[] = [];
    for (const u of room.unsavedText) {
      const d2 = transformTextChanges(d, u, 'right');
      rest.push(transformTextChanges(u, d, 'left'));
      d = d2;
    }
    room.unsavedText = rest;
    room.extGen++;
    const changed = this.applyExternalText(room, d);
    this.afterExternal(room, rest.some((c) => c.length > 0));
    return changed;
  }

  private applyExternalText(room: RoomState, changes: TextChanges): boolean {
    if (!changes.length || room.text === undefined) return false;
    try {
      room.text = applyTextChanges(room.text, changes);
    } catch {
      return false;
    }
    room.rev += 1;
    this.pushHistory(room, { rev: room.rev, clientId: 'external', seq: 0, changes });
    this.recordRoomMeta(room, 'agent');
    this.broadcast(room, { t: 'update', rev: room.rev, clientId: 'external', peerId: 'agent', changes });
    return true;
  }

  /**
   * A new version of an open page saved from outside (an agent's save, a version brought back, an editor without a
   * room): what changed from the version the room last kept is merged, as the server's own patch, with what people
   * changed here since; nothing of theirs is lost (a value both changed: the newer save wins).
   */
  notifyExternalModel(roomId: string, newModel: unknown): boolean {
    const room = this.rooms.get(roomId);
    if (!room || room.model === undefined) return false;
    const d = diffModel(room.persistedModel ?? room.model, newModel);
    room.persistedModel = newModel;
    if (!d.length) return false;
    let x = d;
    const rest: Patch[] = [];
    for (const u of room.unsavedModel) {
      const [x2, u2] = transformPatches(x, u, true);
      x = x2;
      rest.push(u2);
    }
    room.unsavedModel = rest;
    room.extGen++;
    let changed = false;
    if (x.length) {
      room.model = applyPatch(room.model, x);
      room.rev += 1;
      this.pushHistory(room, { rev: room.rev, clientId: 'external', seq: 0, patch: x });
      this.recordRoomMeta(room, 'agent');
      this.broadcast(room, { t: 'model-patched', rev: room.rev, clientId: 'external', seq: 0, peerId: 'agent', patch: x });
      changed = true;
    }
    this.afterExternal(room, rest.some((p) => p.length > 0));
    return changed;
  }

  /** After an outside save: still something of this room's to keep (its own changes on top), or all kept. */
  private afterExternal(room: RoomState, unsaved: boolean) {
    room.dirty = unsaved;
    if (unsaved) {
      this.setSaveState(room, room.readonly ? 'readonly' : 'saving');
      this.scheduleFlush(room);
    } else {
      this.clearTimers(room);
      this.setSaveState(room, room.readonly ? 'readonly' : 'saved');
    }
  }

  /**
   * Keeps a room's changes now. Page and LaTeX rooms save through their saver (a new version, or the one of this stretch
   * of editing updated); a file room is never written here (its editor's Save writes the file). `endBurst`: the next
   * save starts a new version (Save made this one a checkpoint). False when it could not be kept (locked, failed).
   */
  async flushRoom(roomId: string, opts: { endBurst?: boolean } = {}): Promise<boolean> {
    const room = this.rooms.get(roomId);
    if (!room) return true;
    if (room.kind === 'file') return true;
    this.clearTimers(room);
    while (room.flushing) await room.flushing;
    let ok = true;
    if (room.dirty) {
      if (room.readonly) ok = false;
      else {
        const run = this.saveOnce(room);
        room.flushing = run;
        try {
          ok = await run;
        } finally {
          room.flushing = undefined;
        }
      }
    }
    if (opts.endBurst) this.bursts.delete(this.burstKey(room));
    return ok;
  }

  private burstKey(room: RoomState): string {
    return parseRoomId(room.room)?.target ?? room.room;
  }

  /** The turn a save of this room's page belongs to: one per stretch of live editing (burstMs at most, or until Save). */
  private burstTurn(room: RoomState): string {
    const key = this.burstKey(room);
    const now = Date.now();
    let b = this.bursts.get(key);
    if (!b || now - b.started > this.burstMs) {
      b = { id: crypto.randomBytes(4).toString('hex'), started: now };
      this.bursts.set(key, b);
    }
    return `live:${key}:${b.id}`;
  }

  /** `cb` hears each time a room kept its page (a page's or a LaTeX file's): the room's id. */
  onSaved(cb: (roomId: string) => void): () => void {
    this.savedSubs.add(cb);
    return () => this.savedSubs.delete(cb);
  }

  private async saveOnce(room: RoomState): Promise<boolean> {
    const rev = room.rev;
    const gen = room.extGen;
    const text = room.text;
    const model = room.model;
    const nText = room.unsavedText.length;
    const nModel = room.unsavedModel.length;
    const payload: RoomSavePayload = {
      kind: room.kind,
      rev,
      ...(text !== undefined ? { text } : {}),
      ...(model !== undefined ? { model } : {}),
      ...(room.lastWho ? { lastWho: room.lastWho } : {}),
      turn: this.burstTurn(room),
    };
    try {
      await room.saver(room.room, payload);
    } catch (e) {
      if (isStatus(e, 423)) {
        // Locked meanwhile: nobody may change it here now (what is unsaved stays, kept if it is unlocked).
        room.readonly = true;
        this.setSaveState(room, 'readonly');
        this.broadcastPeers(room);
      } else {
        console.warn(`[collab] save failed for ${room.room}: ${(e as Error).message}`);
        this.setSaveState(room, 'error');
        this.scheduleFlush(room);
      }
      return false;
    }
    for (const cb of this.savedSubs) {
      try {
        cb(room.room);
      } catch {}
    }
    if (room.extGen === gen) {
      if (text !== undefined) room.persistedText = text;
      if (model !== undefined) room.persistedModel = model;
      room.unsavedText = room.unsavedText.slice(nText);
      room.unsavedModel = room.unsavedModel.slice(nModel);
    }
    if (room.rev === rev) {
      room.dirty = false;
      this.setSaveState(room, 'saved');
      if (model !== undefined) this.broadcast(room, { t: 'model-check', rev, hash: modelHash(model) });
    } else this.scheduleFlush(room);
    return true;
  }

  /** Flushes all active rooms and stops background heartbeat timers. */
  async flushAll(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    await Promise.all(Array.from(this.rooms.keys()).map((id) => this.flushRoom(id).catch(() => false)));
  }

  private async ensureRoom(roomId: string, loader: RoomLoader, saver: RoomSaver, guard?: RoomGuard): Promise<RoomState | null> {
    const existing = this.rooms.get(roomId);
    if (existing) {
      existing.saver = saver;
      if (guard) existing.guard = guard;
      return existing;
    }
    const inflight = this.loading.get(roomId);
    if (inflight) return inflight;

    const p = (async () => {
      const snap = await loader(roomId);
      if (!snap) return null;
      let startRev = 0;
      if (this.db) {
        const row = this.db.prepare('select rev from collab_rooms where room = ?').get(roomId) as { rev: number } | undefined;
        if (row && Number.isFinite(row.rev)) startRev = row.rev;
      }
      const state: RoomState = {
        room: roomId,
        kind: snap.kind,
        rev: startRev,
        ...(snap.text !== undefined ? { text: snap.text, persistedText: snap.text } : {}),
        ...(snap.model !== undefined ? { model: snap.model, persistedModel: snap.model } : {}),
        history: [],
        peers: new Map(),
        saver,
        ...(guard ? { guard } : {}),
        dirty: false,
        unsavedText: [],
        unsavedModel: [],
        extGen: 0,
        readonly: false,
        saveState: 'saved',
      };
      this.rooms.set(roomId, state);
      this.recordRoomMeta(state);
      return state;
    })();

    this.loading.set(roomId, p);
    try {
      return await p;
    } finally {
      this.loading.delete(roomId);
    }
  }

  private seqsOf(roomId: string): Map<string, { seq: number; at: number }> {
    let m = this.seqs.get(roomId);
    if (!m) this.seqs.set(roomId, (m = new Map()));
    return m;
  }

  private pushHistory(room: RoomState, h: RoomHistoryEntry) {
    room.history.push(h);
    if (room.history.length > MAX_HISTORY) room.history.splice(0, room.history.length - MAX_HISTORY);
  }

  private canEdit(room: RoomState, conn: PeerConn): boolean {
    return conn.peer.role === 'edit' && !room.readonly;
  }

  /** May comment (and change nothing else, unless they may edit too): a comment link, an account with comment. */
  private canComment(room: RoomState, conn: PeerConn): boolean {
    return (conn.peer.role === 'comment' || conn.peer.role === 'edit') && !room.readonly;
  }

  private sendResync(room: RoomState, conn: PeerConn) {
    sendMsg(conn.ws, {
      t: 'resync',
      rev: room.rev,
      ...(room.text !== undefined ? { text: room.text } : {}),
      ...(room.model !== undefined ? { model: room.model } : {}),
      ...(conn.clientId ? { lastSeq: this.seqsOf(room.room).get(conn.clientId)?.seq ?? 0, epoch: this.epoch } : {}),
    });
  }

  /** A change by someone here: not kept yet. */
  private changedBy(room: RoomState, conn: PeerConn) {
    room.lastWho = conn.peer.name;
    conn.peer.activeAt = Date.now();
    this.recordRoomMeta(room, conn.peer.name);
    if (room.kind === 'file') return;
    room.dirty = true;
    this.setSaveState(room, 'saving');
    this.scheduleFlush(room);
  }

  private handleMessage(room: RoomState, conn: PeerConn, msg: CollabClientMsg) {
    conn.alive = true;

    if (msg.t === 'presence') {
      conn.peer.cursor = this.sanitizeCursor(msg.cursor);
      if ('selection' in msg) {
        const sel = this.sanitizeSelection(msg.selection);
        if (sel === undefined) delete conn.peer.selection;
        else conn.peer.selection = sel;
      }
      conn.peer.activeAt = Date.now();
      this.schedulePresence(room, conn);
      return;
    }

    if (msg.t === 'resync') {
      if (typeof msg.clientId === 'string' && msg.clientId && !conn.clientId) conn.clientId = msg.clientId.slice(0, 64);
      this.sendResync(room, conn);
      return;
    }

    if (msg.t === 'save') {
      const req = Number.isInteger(msg.req) ? msg.req : 0;
      if (room.kind === 'file') {
        sendMsg(conn.ws, { t: 'saved', req, ok: true });
        return;
      }
      void this.flushRoom(room.room, { endBurst: true }).then(
        (ok) => sendMsg(conn.ws, { t: 'saved', req, ok, ...(ok ? {} : { error: room.readonly ? 'locked' : 'not saved' }) }),
        (e) => sendMsg(conn.ws, { t: 'saved', req, ok: false, error: (e as Error).message }),
      );
      return;
    }

    if (msg.t === 'edit') {
      if (!this.canEdit(room, conn)) {
        sendMsg(conn.ws, { t: 'error', error: 'Read-only access' });
        return;
      }
      if (room.text === undefined) {
        sendMsg(conn.ws, { t: 'error', error: 'Room does not support text edits' });
        return;
      }
      if (!Number.isInteger(msg.baseRev) || !Array.isArray(msg.changes)) {
        sendMsg(conn.ws, { t: 'error', error: 'Invalid edit message' });
        return;
      }
      const minBaseRev = room.history.length > 0 ? room.history[0].rev - 1 : room.rev;
      if (msg.baseRev < minBaseRev || msg.baseRev > room.rev) {
        sendMsg(conn.ws, { t: 'resync', rev: room.rev, text: room.text });
        return;
      }

      let transformed: TextChanges;
      let nextText: string;
      try {
        transformed = msg.changes;
        for (const h of room.history) {
          if (h.rev > msg.baseRev && h.changes) {
            transformed = transformTextChanges(transformed, h.changes, 'right');
          }
        }
        nextText = applyTextChanges(room.text, transformed);
      } catch {
        sendMsg(conn.ws, { t: 'resync', rev: room.rev, text: room.text });
        return;
      }

      room.text = nextText;
      room.rev += 1;
      this.pushHistory(room, { rev: room.rev, clientId: msg.clientId, seq: msg.seq, changes: transformed });
      room.unsavedText.push(transformed);
      if (room.unsavedText.length > MAX_UNSAVED && room.persistedText !== undefined) room.unsavedText = [diffText(room.persistedText, room.text)];
      this.changedBy(room, conn);

      sendMsg(conn.ws, { t: 'ack', seq: msg.seq, rev: room.rev });
      this.broadcast(
        room,
        { t: 'update', rev: room.rev, clientId: msg.clientId, peerId: conn.peer.peerId, changes: transformed },
        conn.peer.peerId,
      );
      return;
    }

    if (msg.t === 'model-patch' || msg.t === 'model-op') {
      if (!this.canComment(room, conn)) {
        sendMsg(conn.ws, { t: 'error', error: 'Read-only access' });
        return;
      }
      if (room.model === undefined) {
        sendMsg(conn.ws, { t: 'error', error: 'Room does not support model edits' });
        return;
      }
      let patch: Patch | null;
      let baseRev = msg.baseRev;
      if (msg.t === 'model-op') {
        // The old whole-model op: the patch from the room's model as it is now.
        if (!msg.op || typeof msg.op !== 'object') patch = null;
        else {
          patch = diffModel(room.model, applyModelOp(room.model, msg.op));
          baseRev = room.rev;
        }
      } else patch = cleanPatch(msg.patch);
      if (!patch || !Number.isInteger(baseRev) || !Number.isInteger(msg.seq) || typeof msg.clientId !== 'string' || !msg.clientId) {
        sendMsg(conn.ws, { t: 'error', error: 'Invalid model patch' });
        return;
      }
      const seqs = this.seqsOf(room.room);
      const clientId = msg.clientId.slice(0, 64);
      if (!conn.clientId) conn.clientId = clientId;
      const taken = seqs.get(clientId)?.seq ?? 0;
      const minBaseRev = room.history.length > 0 ? room.history[0].rev - 1 : room.rev;
      // Sent again (taken already), or made on a revision the room no longer has the changes since: the room as it is.
      if ((msg.t === 'model-patch' && msg.seq <= taken) || baseRev < minBaseRev || baseRev > room.rev) {
        this.sendResync(room, conn);
        return;
      }
      // Someone who may only comment: their comments and the comment marks of words, nothing else. A batch with more is
      // taken as seen and not made (sent again, it would be refused again), and they get the room as it is.
      if (!this.canEdit(room, conn) && !commentOnly(patch)) {
        seqs.set(clientId, { seq: msg.seq, at: Date.now() });
        sendMsg(conn.ws, { t: 'error', error: 'Only comments can be changed here' });
        this.sendResync(room, conn);
        return;
      }
      const since: Patch[] = [];
      for (const h of room.history) if (h.rev > baseRev && h.patch) since.push(h.patch);
      const p = rebase(patch, since);
      const before = room.model;
      this.takeModelPatch(room, p, clientId, msg.seq);
      seqs.set(clientId, { seq: msg.seq, at: Date.now() });
      this.changedBy(room, conn);

      sendMsg(conn.ws, { t: 'ack', seq: msg.seq, rev: room.rev });
      this.broadcast(room, { t: 'model-patched', rev: room.rev, clientId, seq: msg.seq, peerId: conn.peer.peerId, patch: p }, conn.peer.peerId);

      // What the change may not make (another's comment put in someone's name): the room's own change, to everyone.
      const fixed = room.guard ? room.guard(room.room, conn.peer, before, room.model, p) : room.model;
      if (fixed !== room.model) {
        const fix = diffModel(room.model, fixed);
        if (fix.length) {
          this.takeModelPatch(room, fix, '', 0);
          this.broadcast(room, { t: 'model-patched', rev: room.rev, clientId: '', seq: 0, peerId: '', patch: fix });
        }
      }
    }
  }

  /** A change made on the room's model: the next revision, kept in the history and with what is not saved yet. */
  private takeModelPatch(room: RoomState, p: Patch, clientId: string, seq: number) {
    room.model = applyPatch(room.model, p);
    room.rev += 1;
    this.pushHistory(room, { rev: room.rev, clientId, seq, patch: p });
    room.unsavedModel.push(p);
    if (room.unsavedModel.length > MAX_UNSAVED && room.persistedModel !== undefined) room.unsavedModel = [diffModel(room.persistedModel, room.model)];
  }

  private sanitizeCursor(c: CollabCursor | undefined): CollabCursor | undefined {
    if (!c || typeof c !== 'object') return undefined;
    if (typeof c.from !== 'number' || typeof c.to !== 'number') return undefined;
    return {
      from: Math.max(0, Math.floor(c.from)),
      to: Math.max(0, Math.floor(c.to)),
      ...(typeof c.file === 'string' ? { file: c.file } : {}),
      ...(typeof c.blockId === 'string' ? { blockId: c.blockId } : {}),
      ...(typeof c.sheetId === 'string' ? { sheetId: c.sheetId } : {}),
      ...(typeof c.cell === 'string' ? { cell: c.cell } : {}),
      ...(typeof c.slideIdx === 'number' ? { slideIdx: c.slideIdx } : {}),
      ...(typeof c.x === 'number' ? { x: c.x } : {}),
      ...(typeof c.y === 'number' ? { y: c.y } : {}),
    };
  }

  /** A selection as it is passed on: JSON of at most SELECTION_MAX characters (else none). */
  private sanitizeSelection(v: unknown): unknown {
    if (v === null || v === undefined) return undefined;
    try {
      const s = JSON.stringify(v);
      if (!s || s.length > SELECTION_MAX) return undefined;
      return JSON.parse(s);
    } catch {
      return undefined;
    }
  }

  private publicPeer(room: RoomState, c: PeerConn): CollabPeer {
    return {
      ...c.peer,
      canEdit: this.canEdit(room, c),
      canComment: this.canComment(room, c),
      ...(c.peer.cursor ? { cursor: { ...c.peer.cursor } } : {}),
    };
  }

  private publicPeers(room: RoomState): CollabPeer[] {
    return Array.from(room.peers.values()).map((c) => this.publicPeer(room, c));
  }

  /** One peer's presence, passed on to the others at most every PRESENCE_MS. */
  private schedulePresence(room: RoomState, conn: PeerConn) {
    if (conn.presenceTimer) return;
    const send = () => {
      conn.presenceTimer = undefined;
      conn.presenceAt = Date.now();
      if (room.peers.get(conn.peer.peerId) !== conn) return;
      this.broadcast(room, { t: 'peer', peer: this.publicPeer(room, conn) }, conn.peer.peerId);
    };
    const wait = PRESENCE_MS - (Date.now() - conn.presenceAt);
    if (wait <= 0) send();
    else {
      conn.presenceTimer = setTimeout(send, wait);
      conn.presenceTimer.unref?.();
    }
  }

  private setSaveState(room: RoomState, state: CollabSaveState) {
    if (room.kind === 'file' || room.saveState === state) return;
    room.saveState = state;
    this.broadcast(room, { t: 'save-state', state, rev: room.rev });
  }

  private broadcast(room: RoomState, msg: CollabServerMsg, excludePeerId?: string) {
    const raw = JSON.stringify(msg);
    for (const [id, conn] of room.peers) {
      if (excludePeerId && id === excludePeerId) continue;
      if (conn.ws.readyState !== WS_OPEN) continue;
      try {
        conn.ws.send(raw);
      } catch {}
    }
  }

  private broadcastPeers(room: RoomState, excludePeerId?: string) {
    this.broadcast(room, { t: 'peers', peers: this.publicPeers(room) }, excludePeerId);
  }

  private scheduleFlush(room: RoomState) {
    if (room.kind === 'file') return;
    if (room.idleTimer) clearTimeout(room.idleTimer);
    room.idleTimer = setTimeout(() => {
      void this.flushRoom(room.room).catch(() => {});
    }, this.idleMs);
    room.idleTimer.unref?.();

    if (!room.maxTimer) {
      room.maxTimer = setTimeout(() => {
        void this.flushRoom(room.room).catch(() => {});
      }, this.maxWaitMs);
      room.maxTimer.unref?.();
    }
  }

  private clearTimers(room: RoomState) {
    if (room.idleTimer) {
      clearTimeout(room.idleTimer);
      room.idleTimer = undefined;
    }
    if (room.maxTimer) {
      clearTimeout(room.maxTimer);
      room.maxTimer = undefined;
    }
  }

  private async flushAndMaybeEvict(room: RoomState) {
    try {
      await this.flushRoom(room.room);
    } catch (e) {
      console.warn(`[collab] flush failed for ${room.room}: ${(e as Error).message}`);
    }
    // A file room keeps nothing of its own (its editors keep their unsaved words); a page's room goes once it is kept.
    if (room.peers.size === 0 && (!room.dirty || room.kind === 'file') && this.rooms.get(room.room) === room) {
      this.clearTimers(room);
      this.rooms.delete(room.room);
      this.pruneSeqs();
    }
  }

  private pruneSeqs() {
    const now = Date.now();
    for (const [roomId, m] of this.seqs) {
      for (const [cid, v] of m) if (now - v.at > SEQ_TTL_MS) m.delete(cid);
      if (!m.size && !this.rooms.has(roomId)) this.seqs.delete(roomId);
    }
  }

  private recordRoomMeta(room: RoomState, lastPeer?: string) {
    if (!this.db) return;
    try {
      this.db
        .prepare(
          `insert into collab_rooms (room, kind, rev, updated_at, last_peer)
           values (?, ?, ?, ?, ?)
           on conflict(room) do update set
             rev = excluded.rev,
             updated_at = excluded.updated_at,
             last_peer = coalesce(excluded.last_peer, collab_rooms.last_peer)`,
        )
        .run(room.room, room.kind, room.rev, Date.now(), lastPeer ?? null);
    } catch {}
  }

  private sweepHeartbeats() {
    for (const room of this.rooms.values()) {
      for (const conn of room.peers.values()) {
        if (!conn.alive) {
          conn.ws.terminate?.();
          conn.ws.close(1001, 'Heartbeat timeout');
          continue;
        }
        conn.alive = false;
        try {
          conn.ws.ping?.();
        } catch {}
      }
    }
  }
}
