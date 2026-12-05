// Web client for Hydor's real-time collaboration WebSocket (`/ws/collab`),
// handling OT inflight/pending queueing, presence throttling, reconnects, and React hook bindings.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  transformTextChanges,
  type CollabClientMsg,
  type CollabCursor,
  type CollabPeer,
  type CollabRoomKind,
  type CollabServerMsg,
  type ModelOp,
  type TextChanges,
} from '@shared/collab';
import { machineBase, portalToken } from './machine';

export interface CollabClientOptions {
  room: string;
  shareToken?: string;
  guestName?: string;
  shareKey?: string;
  userId?: string;
  base?: string;
}

export interface CollabStateSnapshot {
  connected: boolean;
  kind: CollabRoomKind | null;
  rev: number;
  role: 'view' | 'comment' | 'edit';
  self: CollabPeer | null;
  peers: CollabPeer[];
}

function makeClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 12);
  }
  return `c_${Math.random().toString(36).slice(2, 12)}`;
}

export class CollabClient {
  readonly clientId = makeClientId();
  readonly room: string;
  private readonly opts: CollabClientOptions;

  private ws: WebSocket | null = null;
  private stopped = true;
  private backoff = 500;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;

  private seq = 0;
  private inflight: { seq: number; changes: TextChanges } | null = null;
  private pendingQueue: TextChanges[] = [];

  private presenceTimer: number | null = null;
  private pendingCursor: CollabCursor | undefined = undefined;
  /** A structured editor's selection to send (undefined: none given, so the server keeps what it has). */
  private pendingSelection: unknown = undefined;
  private lastPresenceAt = 0;

  private initializedOnce = false;
  /** The room has answered this connection (init): changes and saves go now. */
  private joined = false;
  /** The socket waits for the end of the task that made the client: one made and closed in it (React's StrictMode, an
   * editor started again at once) opens none. */
  private openTimer: number | null = null;
  private saveReq = 0;

  connected = false;
  kind: CollabRoomKind | null = null;
  rev = 0;
  role: 'view' | 'comment' | 'edit' = 'view';
  self: CollabPeer | null = null;
  peers: CollabPeer[] = [];

  private stateHandlers = new Set<(s: CollabStateSnapshot) => void>();
  private initHandlers = new Set<(msg: Extract<CollabServerMsg, { t: 'init' }>) => void>();
  private updateHandlers = new Set<(changes: TextChanges, msg: Extract<CollabServerMsg, { t: 'update' }>) => void>();
  private modelHandlers = new Set<(op: ModelOp, msg: Extract<CollabServerMsg, { t: 'model-update' }>) => void>();
  private peerHandlers = new Set<(peers: CollabPeer[], self: CollabPeer | null) => void>();
  private resyncHandlers = new Set<(msg: Extract<CollabServerMsg, { t: 'resync' }>) => void>();
  private errorHandlers = new Set<(error: string) => void>();
  private messageHandlers = new Set<(msg: CollabServerMsg) => void>();

  private onVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible' && !this.connected && !this.stopped) {
      this.reconnectNow();
    }
  };
  private onOnline = () => {
    if (!this.connected && !this.stopped) this.reconnectNow();
  };

  constructor(opts: CollabClientOptions) {
    this.room = opts.room;
    this.opts = opts;
  }

  connect() {
    if (!this.stopped) return;
    this.stopped = false;
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibility);
    if (typeof window !== 'undefined') window.addEventListener('online', this.onOnline);
    this.openTimer = window.setTimeout(() => {
      this.openTimer = null;
      this.openSocket();
    }, 0);
  }

  destroy() {
    this.stopped = true;
    if (this.openTimer !== null) window.clearTimeout(this.openTimer);
    this.openTimer = null;
    this.joined = false;
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
    if (this.presenceTimer !== null) window.clearTimeout(this.presenceTimer);
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.presenceTimer = null;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility);
    if (typeof window !== 'undefined') window.removeEventListener('online', this.onOnline);
    this.ws?.close();
    this.ws = null;
    this.setConnected(false);
  }

  snapshot(): CollabStateSnapshot {
    return {
      connected: this.connected,
      kind: this.kind,
      rev: this.rev,
      role: this.role,
      self: this.self,
      peers: this.peers,
    };
  }

  sendChanges(changes: TextChanges): boolean {
    if (changes.length === 0 || this.role !== 'edit') return false;
    if (!this.inflight && this.ws?.readyState === WebSocket.OPEN) {
      this.dispatchEdit(changes);
    } else {
      this.pendingQueue.push(changes);
    }
    return true;
  }

  sendModelOp(op: ModelOp): boolean {
    if (this.role !== 'edit' || this.ws?.readyState !== WebSocket.OPEN) return false;
    const seq = ++this.seq;
    this.send({ t: 'model-op', baseRev: this.rev, clientId: this.clientId, seq, op });
    return true;
  }

  /** Sends a raw message now (false when not connected): the live-model client (live-model.ts) keeps its own order. */
  sendRaw(msg: CollabClientMsg): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN || !this.connected) return false;
    this.send(msg);
    return true;
  }

  /** Where this browser is: a text editor's cursor, or a structured editor's selection (its own JSON). */
  sendPresence(cursor?: CollabCursor, selection?: unknown) {
    this.pendingCursor = cursor;
    if (selection !== undefined) this.pendingSelection = selection;
    const now = Date.now();
    const elapsed = now - this.lastPresenceAt;
    if (elapsed >= 80 && this.presenceTimer === null) {
      this.flushPresence();
      return;
    }
    if (this.presenceTimer === null) {
      this.presenceTimer = window.setTimeout(() => {
        this.presenceTimer = null;
        this.flushPresence();
      }, Math.max(0, 80 - elapsed));
    }
  }

  requestResync() {
    if (this.ws?.readyState === WebSocket.OPEN) this.send({ t: 'resync', clientId: this.clientId });
  }

  /**
   * A text room's Save: once the room has taken every change made here, it keeps its text now (a page's version, a
   * LaTeX file in its document) and starts a new stretch of versions. False when it could not (not connected, the
   * changes not taken in time, the page locked, an error).
   */
  async save(timeoutMs = 15_000): Promise<boolean> {
    const end = Date.now() + timeoutMs;
    while (!this.stopped && (!this.joined || this.inflight || this.pendingQueue.length)) {
      if (Date.now() > end) return false;
      await new Promise((r) => setTimeout(r, 40));
    }
    if (this.stopped) return false;
    const req = ++this.saveReq;
    return new Promise<boolean>((resolve) => {
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        off();
        offState();
        clearTimeout(t);
        resolve(ok);
      };
      const off = this.onMessage((m) => m.t === 'saved' && m.req === req && finish(m.ok));
      const offState = this.onState((s) => !s.connected && finish(false));
      const t = setTimeout(() => finish(false), Math.max(1000, end - Date.now()));
      if (!this.sendRaw({ t: 'save', req })) finish(false);
    });
  }

  /** Every message from the server, after this client has taken what it needs of it. */
  onMessage(cb: (msg: CollabServerMsg) => void): () => void {
    this.messageHandlers.add(cb);
    return () => this.messageHandlers.delete(cb);
  }

  onState(cb: (s: CollabStateSnapshot) => void): () => void {
    this.stateHandlers.add(cb);
    return () => this.stateHandlers.delete(cb);
  }

  onInit(cb: (msg: Extract<CollabServerMsg, { t: 'init' }>) => void): () => void {
    this.initHandlers.add(cb);
    return () => this.initHandlers.delete(cb);
  }

  onRemoteUpdate(cb: (changes: TextChanges, msg: Extract<CollabServerMsg, { t: 'update' }>) => void): () => void {
    this.updateHandlers.add(cb);
    return () => this.updateHandlers.delete(cb);
  }

  onModelUpdate(cb: (op: ModelOp, msg: Extract<CollabServerMsg, { t: 'model-update' }>) => void): () => void {
    this.modelHandlers.add(cb);
    return () => this.modelHandlers.delete(cb);
  }

  onPeers(cb: (peers: CollabPeer[], self: CollabPeer | null) => void): () => void {
    this.peerHandlers.add(cb);
    return () => this.peerHandlers.delete(cb);
  }

  onResync(cb: (msg: Extract<CollabServerMsg, { t: 'resync' }>) => void): () => void {
    this.resyncHandlers.add(cb);
    return () => this.resyncHandlers.delete(cb);
  }

  onError(cb: (error: string) => void): () => void {
    this.errorHandlers.add(cb);
    return () => this.errorHandlers.delete(cb);
  }

  private buildUrl(): string {
    const params = new URLSearchParams({ room: this.room, clientId: this.clientId });
    const token = this.opts.shareToken ?? portalToken ?? undefined;
    if (token) params.set('shareToken', token);
    if (this.opts.guestName) params.set('guestName', this.opts.guestName);
    if (this.opts.shareKey) params.set('shareKey', this.opts.shareKey);
    if (this.opts.userId) params.set('userId', this.opts.userId);
    const base = this.opts.base ?? machineBase;
    const proto = typeof location !== 'undefined' && location.protocol === 'https:' ? 'wss' : 'ws';
    const host = typeof location !== 'undefined' ? location.host : '127.0.0.1';
    return `${proto}://${host}${base}/ws/collab?${params.toString()}`;
  }

  private reconnectNow() {
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.backoff = 500;
    this.openSocket();
  }

  private openSocket() {
    if (this.stopped) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;

    const ws = new WebSocket(this.buildUrl());
    this.ws = ws;

    ws.onopen = () => {
      this.backoff = 500;
      this.setConnected(true);
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN && this.pendingCursor !== undefined) {
          this.flushPresence();
        }
      }, 25_000);
    };

    ws.onmessage = (ev) => {
      let msg: CollabServerMsg;
      try {
        msg = JSON.parse(String(ev.data)) as CollabServerMsg;
      } catch {
        return;
      }
      this.handleMessage(msg);
      for (const h of this.messageHandlers) h(msg);
    };

    ws.onclose = () => {
      this.joined = false;
      if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
      this.pingTimer = null;
      this.setConnected(false);
      if (this.stopped) return;
      this.reconnectTimer = window.setTimeout(() => {
        this.reconnectTimer = null;
        this.openSocket();
      }, this.backoff);
      this.backoff = Math.min(this.backoff * 1.8, 10_000);
    };
  }

  private handleMessage(msg: CollabServerMsg) {
    if (msg.t === 'init') {
      const isReconnect = this.initializedOnce;
      this.initializedOnce = true;
      this.joined = true;
      this.kind = msg.kind;
      this.rev = msg.rev;
      this.role = msg.role;
      this.self = msg.self;
      this.peers = msg.peers;
      if (isReconnect) {
        this.inflight = null;
        this.pendingQueue = [];
      } else if (!this.inflight && this.pendingQueue.length > 0 && this.role === 'edit') {
        const next = this.pendingQueue.shift()!;
        this.dispatchEdit(next);
      }
      this.emitState();
      for (const h of this.peerHandlers) h(this.peers, this.self);
      for (const h of this.initHandlers) h(msg);
      return;
    }

    if (msg.t === 'ack') {
      this.rev = msg.rev;
      if (this.inflight && this.inflight.seq === msg.seq) {
        this.inflight = null;
        if (this.pendingQueue.length > 0 && this.ws?.readyState === WebSocket.OPEN && this.role === 'edit') {
          const next = this.pendingQueue.shift()!;
          this.dispatchEdit(next);
        }
      }
      this.emitState();
      return;
    }

    if (msg.t === 'update') {
      this.rev = msg.rev;
      if (msg.clientId === this.clientId) {
        this.emitState();
        return;
      }
      let u = msg.changes;
      if (this.inflight) {
        const nextU = transformTextChanges(u, this.inflight.changes, 'left');
        this.inflight.changes = transformTextChanges(this.inflight.changes, u, 'right');
        u = nextU;
      }
      for (let i = 0; i < this.pendingQueue.length; i++) {
        const nextU = transformTextChanges(u, this.pendingQueue[i], 'left');
        this.pendingQueue[i] = transformTextChanges(this.pendingQueue[i], u, 'right');
        u = nextU;
      }
      this.emitState();
      if (u.length > 0) {
        for (const h of this.updateHandlers) h(u, msg);
      }
      return;
    }

    if (msg.t === 'model-patched') {
      this.rev = msg.rev;
      this.emitState();
      return;
    }

    if (msg.t === 'peer') {
      const i = this.peers.findIndex((p) => p.peerId === msg.peer.peerId);
      this.peers = i < 0 ? [...this.peers, msg.peer] : this.peers.map((p, j) => (j === i ? msg.peer : p));
      if (this.self?.peerId === msg.peer.peerId) this.self = msg.peer;
      this.emitState();
      for (const h of this.peerHandlers) h(this.peers, this.self);
      return;
    }

    if (msg.t === 'model-update') {
      this.rev = msg.rev;
      this.emitState();
      if (msg.clientId !== this.clientId) {
        for (const h of this.modelHandlers) h(msg.op, msg);
      }
      return;
    }

    if (msg.t === 'peers') {
      this.peers = msg.peers;
      if (this.self) {
        const refreshed = msg.peers.find((p) => p.peerId === this.self!.peerId);
        if (refreshed) this.self = refreshed;
      }
      this.emitState();
      for (const h of this.peerHandlers) h(this.peers, this.self);
      return;
    }

    if (msg.t === 'resync') {
      this.rev = msg.rev;
      this.inflight = null;
      this.pendingQueue = [];
      this.emitState();
      for (const h of this.resyncHandlers) h(msg);
      return;
    }

    if (msg.t === 'error') {
      for (const h of this.errorHandlers) h(msg.error);
    }
  }

  private dispatchEdit(changes: TextChanges) {
    const seq = ++this.seq;
    this.inflight = { seq, changes };
    this.send({ t: 'edit', baseRev: this.rev, clientId: this.clientId, seq, changes });
  }

  private flushPresence() {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.lastPresenceAt = Date.now();
    this.send({ t: 'presence', cursor: this.pendingCursor, ...(this.pendingSelection !== undefined ? { selection: this.pendingSelection } : {}) });
  }

  private send(msg: CollabClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private setConnected(next: boolean) {
    if (this.connected === next) return;
    this.connected = next;
    this.emitState();
  }

  private emitState() {
    const snap = this.snapshot();
    for (const h of this.stateHandlers) h(snap);
  }
}

export interface UseCollabRoomOptions {
  room: string | null | undefined;
  shareToken?: string | null;
  guestName?: string | null;
  shareKey?: string | null;
  userId?: string | null;
  enabled?: boolean;
  onInit?: (msg: Extract<CollabServerMsg, { t: 'init' }>) => void;
  onRemoteChanges?: (changes: TextChanges, msg: Extract<CollabServerMsg, { t: 'update' }>) => void;
  onModelUpdate?: (op: ModelOp, msg: Extract<CollabServerMsg, { t: 'model-update' }>) => void;
  onResync?: (msg: Extract<CollabServerMsg, { t: 'resync' }>) => void;
}

export interface UseCollabRoomResult {
  connected: boolean;
  peers: CollabPeer[];
  self: CollabPeer | null;
  rev: number;
  role: 'view' | 'comment' | 'edit';
  sendModelOp: (op: ModelOp) => boolean;
  sendPresence: (cursor?: CollabCursor) => void;
  client: CollabClient | null;
}

/** React hook binding a collaborative room connection to component state. */
export function useCollabRoom(opts: UseCollabRoomOptions): UseCollabRoomResult {
  const { room, shareToken, guestName, shareKey, userId, enabled = true } = opts;
  const [state, setState] = useState<CollabStateSnapshot>({
    connected: false,
    kind: null,
    rev: 0,
    role: 'view',
    self: null,
    peers: [],
  });
  const [client, setClient] = useState<CollabClient | null>(null);

  const cbRef = useRef({
    onInit: opts.onInit,
    onRemoteChanges: opts.onRemoteChanges,
    onModelUpdate: opts.onModelUpdate,
    onResync: opts.onResync,
  });
  cbRef.current = {
    onInit: opts.onInit,
    onRemoteChanges: opts.onRemoteChanges,
    onModelUpdate: opts.onModelUpdate,
    onResync: opts.onResync,
  };

  useEffect(() => {
    if (!enabled || !room) {
      setClient(null);
      setState({ connected: false, kind: null, rev: 0, role: 'view', self: null, peers: [] });
      return;
    }

    const c = new CollabClient({
      room,
      ...(shareToken ? { shareToken } : {}),
      ...(guestName ? { guestName } : {}),
      ...(shareKey ? { shareKey } : {}),
      ...(userId ? { userId } : {}),
    });
    const unsubs = [
      c.onState((s) => setState(s)),
      c.onInit((m) => cbRef.current.onInit?.(m)),
      c.onRemoteUpdate((changes, m) => cbRef.current.onRemoteChanges?.(changes, m)),
      c.onModelUpdate((op, m) => cbRef.current.onModelUpdate?.(op, m)),
      c.onResync((m) => cbRef.current.onResync?.(m)),
    ];
    setClient(c);
    c.connect();

    return () => {
      for (const u of unsubs) u();
      c.destroy();
      setClient(null);
    };
  }, [room, shareToken, guestName, shareKey, userId, enabled]);

  const sendModelOp = useCallback((op: ModelOp) => client?.sendModelOp(op) ?? false, [client]);
  const sendPresence = useCallback((cursor?: CollabCursor) => client?.sendPresence(cursor), [client]);

  return {
    connected: state.connected,
    peers: state.peers,
    self: state.self,
    rev: state.rev,
    role: state.role,
    sendModelOp,
    sendPresence,
    client,
  };
}
