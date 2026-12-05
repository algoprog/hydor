// Real-time collaborative room hub: server-sequenced OT for text files & LaTeX docs,
// structured model patches for Docs/Sheets/Slides/Diagrams, peer presence, and debounced persistence.
import crypto from 'node:crypto';
import {
  applyModelOp,
  applyTextChanges,
  diffToTextChanges,
  peerColor,
  transformTextChanges,
  type CollabClientMsg,
  type CollabCursor,
  type CollabPeer,
  type CollabRoomKind,
  type CollabServerMsg,
  type TextChanges,
} from '../../shared/collab.ts';
import type { DB } from '../db.ts';

const MAX_HISTORY = 500;
const DEFAULT_IDLE_MS = 1200;
const DEFAULT_MAX_WAIT_MS = 5000;
const DEFAULT_HEARTBEAT_MS = 30_000;

export type CollabRole = 'view' | 'comment' | 'edit';

export interface CollabPeerInfo {
  userId?: string;
  name: string;
  role: CollabRole;
  color?: string;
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
}

export type RoomSaver = (roomId: string, state: RoomSavePayload) => Promise<void> | void;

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
  changes: TextChanges;
}

interface PeerConn {
  ws: CollabSocket;
  peer: CollabPeer;
  alive: boolean;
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
  dirty: boolean;
  lastWho?: string;
  idleTimer?: ReturnType<typeof setTimeout>;
  maxTimer?: ReturnType<typeof setTimeout>;
  flushing?: Promise<void>;
  flushAgain: boolean;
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

export class CollabHub {
  private rooms = new Map<string, RoomState>();
  private loading = new Map<string, Promise<RoomState | null>>();
  private db: DB | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private readonly idleMs: number;
  private readonly maxWaitMs: number;
  private readonly heartbeatMs: number;

  constructor(opts: CollabHubOptions = {}) {
    this.idleMs = opts.idleMs ?? DEFAULT_IDLE_MS;
    this.maxWaitMs = opts.maxWaitMs ?? DEFAULT_MAX_WAIT_MS;
    this.heartbeatMs = opts.heartbeatMs ?? DEFAULT_HEARTBEAT_MS;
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

  getRoom(roomId: string): { room: string; kind: CollabRoomKind; rev: number; text?: string; model?: unknown; peers: CollabPeer[] } | null {
    const r = this.rooms.get(roomId);
    if (!r) return null;
    return {
      room: r.room,
      kind: r.kind,
      rev: r.rev,
      ...(r.text !== undefined ? { text: r.text } : {}),
      ...(r.model !== undefined ? { model: r.model } : {}),
      peers: this.publicPeers(r),
    };
  }

  /** Connects an authenticated WebSocket client to a collaborative room. */
  async attachSocket(
    ws: CollabSocket,
    roomId: string,
    peerInfo: CollabPeerInfo,
    loader: RoomLoader,
    saver: RoomSaver,
  ): Promise<CollabPeer | null> {
    let closedBeforeReady = false;
    const onEarlyClose = () => {
      closedBeforeReady = true;
    };
    if (ws.once) ws.once('close', onEarlyClose);
    else ws.on('close', onEarlyClose);

    const room = await this.ensureRoom(roomId, loader, saver);
    if (!room) {
      sendMsg(ws, { t: 'error', error: 'Room not found' });
      ws.close(1008, 'Room not found');
      return null;
    }
    if (closedBeforeReady || ws.readyState !== WS_OPEN) {
      if (room.peers.size === 0 && !room.dirty) this.rooms.delete(roomId);
      return null;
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
    const conn: PeerConn = { ws, peer, alive: true };
    room.peers.set(peerId, conn);

    sendMsg(ws, {
      t: 'init',
      room: room.room,
      kind: room.kind,
      rev: room.rev,
      ...(room.text !== undefined ? { text: room.text } : {}),
      ...(room.model !== undefined ? { model: room.model } : {}),
      role: peer.role,
      self: { ...peer },
      peers: this.publicPeers(room),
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

  /** Broadcasts an external text update (e.g. from an agent or disk write) into an active room. */
  notifyExternalText(roomId: string, newText: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room || room.text === undefined || room.text === newText) return false;
    const changes = diffToTextChanges(room.text, newText);
    if (changes.length === 0) return false;

    room.text = newText;
    room.rev += 1;
    room.history.push({ rev: room.rev, clientId: 'external', changes });
    if (room.history.length > MAX_HISTORY) room.history.shift();
    room.dirty = false;
    this.clearTimers(room);
    this.recordRoomMeta(room, 'agent');

    this.broadcast(room, {
      t: 'update',
      rev: room.rev,
      clientId: 'external',
      peerId: 'agent',
      changes,
    });
    return true;
  }

  /** Broadcasts an external structured model update into an active room. */
  notifyExternalModel(roomId: string, newModel: unknown): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    room.model = newModel;
    room.rev += 1;
    room.dirty = false;
    this.clearTimers(room);
    this.recordRoomMeta(room, 'agent');

    this.broadcast(room, {
      t: 'model-update',
      rev: room.rev,
      clientId: 'external',
      peerId: 'agent',
      op: { kind: 'model-replace', model: newModel },
    });
    return true;
  }

  /** Immediately flushes any pending edits for a specific room. */
  async flushRoom(roomId: string): Promise<void> {
    const room = this.rooms.get(roomId);
    if (!room) return;
    this.clearTimers(room);
    if (room.flushing) {
      room.flushAgain = true;
      await room.flushing;
      return;
    }
    if (!room.dirty) return;

    const run = (async () => {
      do {
        room.flushAgain = false;
        if (!room.dirty) break;
        const revAtStart = room.rev;
        const payload: RoomSavePayload = {
          kind: room.kind,
          rev: revAtStart,
          ...(room.text !== undefined ? { text: room.text } : {}),
          ...(room.model !== undefined ? { model: room.model } : {}),
          ...(room.lastWho ? { lastWho: room.lastWho } : {}),
        };
        await room.saver(room.room, payload);
        if (room.rev === revAtStart) room.dirty = false;
      } while (room.flushAgain || room.dirty);
    })();

    room.flushing = run;
    try {
      await run;
    } finally {
      room.flushing = undefined;
    }
  }

  /** Flushes all active rooms and stops background heartbeat timers. */
  async flushAll(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    await Promise.all(Array.from(this.rooms.keys()).map((id) => this.flushRoom(id)));
  }

  private async ensureRoom(roomId: string, loader: RoomLoader, saver: RoomSaver): Promise<RoomState | null> {
    const existing = this.rooms.get(roomId);
    if (existing) {
      existing.saver = saver;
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
        ...(snap.text !== undefined ? { text: snap.text } : {}),
        ...(snap.model !== undefined ? { model: snap.model } : {}),
        history: [],
        peers: new Map(),
        saver,
        dirty: false,
        flushAgain: false,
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

  private handleMessage(room: RoomState, conn: PeerConn, msg: CollabClientMsg) {
    conn.alive = true;

    if (msg.t === 'presence') {
      conn.peer.cursor = this.sanitizeCursor(msg.cursor);
      conn.peer.activeAt = Date.now();
      this.broadcastPeers(room, conn.peer.peerId);
      return;
    }

    if (msg.t === 'resync') {
      sendMsg(conn.ws, {
        t: 'resync',
        rev: room.rev,
        ...(room.text !== undefined ? { text: room.text } : {}),
        ...(room.model !== undefined ? { model: room.model } : {}),
      });
      return;
    }

    if (msg.t === 'edit') {
      if (conn.peer.role !== 'edit') {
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
      if (msg.baseRev < minBaseRev || msg.baseRev < room.rev - MAX_HISTORY || msg.baseRev > room.rev) {
        sendMsg(conn.ws, { t: 'resync', rev: room.rev, text: room.text });
        return;
      }

      let transformed: TextChanges;
      let nextText: string;
      try {
        transformed = msg.changes;
        for (const h of room.history) {
          if (h.rev > msg.baseRev) {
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
      room.history.push({ rev: room.rev, clientId: msg.clientId, changes: transformed });
      if (room.history.length > MAX_HISTORY) room.history.shift();
      room.dirty = true;
      room.lastWho = conn.peer.name;
      conn.peer.activeAt = Date.now();
      this.recordRoomMeta(room, conn.peer.name);

      sendMsg(conn.ws, { t: 'ack', seq: msg.seq, rev: room.rev });
      this.broadcast(
        room,
        { t: 'update', rev: room.rev, clientId: msg.clientId, peerId: conn.peer.peerId, changes: transformed },
        conn.peer.peerId,
      );
      this.scheduleFlush(room);
      return;
    }

    if (msg.t === 'model-op') {
      if (conn.peer.role !== 'edit') {
        sendMsg(conn.ws, { t: 'error', error: 'Read-only access' });
        return;
      }
      if (!Number.isInteger(msg.baseRev) || !msg.op || typeof msg.op !== 'object') {
        sendMsg(conn.ws, { t: 'error', error: 'Invalid model-op message' });
        return;
      }
      if (msg.baseRev < 0 || msg.baseRev > room.rev) {
        sendMsg(conn.ws, { t: 'resync', rev: room.rev, model: room.model });
        return;
      }

      room.model = applyModelOp(room.model, msg.op);
      room.rev += 1;
      room.dirty = true;
      room.lastWho = conn.peer.name;
      conn.peer.activeAt = Date.now();
      this.recordRoomMeta(room, conn.peer.name);

      sendMsg(conn.ws, { t: 'ack', seq: msg.seq, rev: room.rev });
      this.broadcast(
        room,
        { t: 'model-update', rev: room.rev, clientId: msg.clientId, peerId: conn.peer.peerId, op: msg.op },
        conn.peer.peerId,
      );
      this.scheduleFlush(room);
    }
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

  private publicPeers(room: RoomState): CollabPeer[] {
    return Array.from(room.peers.values()).map((c) => ({
      ...c.peer,
      ...(c.peer.cursor ? { cursor: { ...c.peer.cursor } } : {}),
    }));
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
    if (room.idleTimer) clearTimeout(room.idleTimer);
    room.idleTimer = setTimeout(() => {
      void this.flushRoom(room.room);
    }, this.idleMs);
    room.idleTimer.unref?.();

    if (!room.maxTimer) {
      room.maxTimer = setTimeout(() => {
        void this.flushRoom(room.room);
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
    if (room.peers.size === 0 && !room.dirty) {
      this.clearTimers(room);
      this.rooms.delete(room.room);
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
