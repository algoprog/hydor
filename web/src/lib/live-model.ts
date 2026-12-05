// The live channel of a structured editor (a document, a spreadsheet, slides, a diagram): the LiveChannel contract
// (live-channel.ts) over the collab socket (collab.ts) and shared/collab-model.ts. Each change the editor reports is
// diffed a moment later against what was sent and goes to the room (one batch in flight); others' changes come as
// patches rebased over what this browser has not had taken yet, for the editor to make on its model; a reconnect or a
// resync takes the difference with the room's model as one more change, so nothing typed here is lost or sent twice.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CollabPeer, CollabSaveState, CollabServerMsg } from '@shared/collab';
import { LiveSync, commentOp, diffModel, mapOffset, mapPath, touched, transformPatches, type Patch, applyPatch } from '@shared/collab-model';
import { CollabClient } from './collab';
import type { LiveChannel, LivePeer, LivePath, LiveStatus, RemoteInfo } from './live-channel';

/** A change reported is sent this long after it (the ones in between go with it). */
const SEND_MS = 120;
/** A selection is sent at most this often. */
const SELECT_MS = 150;
/** How long Save waits for the room (connecting, the changes taken, the page kept). */
const SAVE_WAIT_MS = 15_000;
/** How long a closed editor's last changes may take to be taken before its socket closes. */
const CLOSE_WAIT_MS = 4000;

export interface LiveShare {
  shareToken?: string;
  shareKey?: string;
  guestName?: string;
}

interface Snapshot {
  connected: boolean;
  peers: LivePeer[];
  status: LiveStatus;
  canEdit: boolean;
  canComment: boolean;
}

const NO_SNAPSHOT: Snapshot = { connected: false, peers: [], status: 'offline', canEdit: false, canComment: false };

type Remote<M> = (apply: (model: M) => M, info: RemoteInfo) => void;

/**
 * A deep copy: what the channel keeps is never the editor's (an editor may change its model in place after reporting
 * it, as the spreadsheet does), and what it gives an editor is never its own.
 */
const copy = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

/** One editor's live copy of a room's model (no React: the hook below holds one). */
export class LiveModel<M> {
  private client: CollabClient;
  private sync: LiveSync<M>;
  /** The model the editor reported last and that is not diffed yet. */
  private latest: M | null = null;
  private sendTimer: number | null = null;
  private selectTimer: number | null = null;
  private selection: unknown = undefined;
  /** The selection last given, as JSON: the same one again sends nothing. */
  private selectionKey: string | undefined = undefined;
  private selectAt = 0;
  private subs = new Set<Remote<M>>();
  private stateSubs = new Set<(s: Snapshot) => void>();
  private idleWaiters: (() => void)[] = [];
  private saves = new Map<number, (ok: boolean) => void>();
  private saveReq = 0;
  private joined = false;
  private saveState: CollabSaveState = 'saved';
  private epoch: string | undefined;
  private destroyed = false;
  private offs: (() => void)[] = [];
  snapshot: Snapshot = NO_SNAPSHOT;

  constructor(
    room: string,
    initial: M,
    private readonly readOnly: boolean,
    share: LiveShare = {},
  ) {
    this.sync = new LiveSync<M>(initial);
    this.client = new CollabClient({
      room,
      ...(share.shareToken ? { shareToken: share.shareToken } : {}),
      ...(share.shareKey ? { shareKey: share.shareKey } : {}),
      ...(share.guestName ? { guestName: share.guestName } : {}),
    });
    this.offs.push(
      this.client.onMessage((m) => this.onMessage(m)),
      this.client.onState((s) => {
        if (!s.connected) this.joined = false;
        this.emit();
      }),
    );
    window.addEventListener('beforeunload', this.onUnload);
  }

  connect() {
    this.client.connect();
  }

  /** Closes: what is reported and not taken yet is sent first (a few seconds at most). */
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.subs.clear();
    this.stateSubs.clear();
    window.removeEventListener('beforeunload', this.onUnload);
    if (this.sendTimer !== null) window.clearTimeout(this.sendTimer);
    if (this.selectTimer !== null) window.clearTimeout(this.selectTimer);
    this.flushLocal();
    this.pump();
    const close = () => {
      for (const off of this.offs) off();
      this.client.destroy();
      for (const done of this.saves.values()) done(false);
      this.saves.clear();
    };
    if (!this.sync.busy || !this.joined) close();
    else {
      const t = window.setTimeout(close, CLOSE_WAIT_MS);
      this.idleWaiters.push(() => {
        window.clearTimeout(t);
        close();
      });
    }
  }

  /** Leaving the page with changes not taken yet: the browser asks first. */
  private onUnload = (e: BeforeUnloadEvent) => {
    if (!this.sync.busy && this.latest === null) return;
    e.preventDefault();
    e.returnValue = '';
  };

  // ---- the contract ---------------------------------------------------------------------------------------------------

  changed = (model: M) => {
    if (this.destroyed || !this.canComment()) return;
    this.latest = model;
    if (this.sendTimer === null) {
      this.sendTimer = window.setTimeout(() => {
        this.sendTimer = null;
        this.flushLocal();
        this.pump();
        this.emit();
      }, SEND_MS);
    }
    this.emit();
  };

  select = (selection: unknown) => {
    if (this.destroyed) return;
    const key = JSON.stringify(selection ?? null);
    if (key === this.selectionKey) return;
    this.selectionKey = key;
    this.selection = selection ?? null;
    const wait = SELECT_MS - (Date.now() - this.selectAt);
    if (wait <= 0 && this.selectTimer === null) this.sendSelection();
    else if (this.selectTimer === null) {
      this.selectTimer = window.setTimeout(() => {
        this.selectTimer = null;
        this.sendSelection();
      }, Math.max(0, wait));
    }
  };

  saveNow = async (): Promise<boolean> => {
    if (this.destroyed || !this.canComment()) return false;
    if (this.sendTimer !== null) {
      window.clearTimeout(this.sendTimer);
      this.sendTimer = null;
    }
    this.flushLocal();
    this.pump();
    const deadline = Date.now() + SAVE_WAIT_MS;
    // Every change of this browser's taken by the room first, then the room keeps the page.
    while (this.sync.busy || !this.joined) {
      const left = deadline - Date.now();
      if (left <= 0 || this.destroyed) return false;
      await new Promise<void>((resolve) => {
        const t = window.setTimeout(resolve, Math.min(left, 1000));
        this.idleWaiters.push(() => {
          window.clearTimeout(t);
          resolve();
        });
      });
    }
    const req = ++this.saveReq;
    const reply = new Promise<boolean>((resolve) => {
      const t = window.setTimeout(() => {
        this.saves.delete(req);
        resolve(false);
      }, Math.max(1000, deadline - Date.now()));
      this.saves.set(req, (ok) => {
        window.clearTimeout(t);
        resolve(ok);
      });
    });
    if (!this.client.sendRaw({ t: 'save', req })) {
      this.saves.get(req)?.(false);
      this.saves.delete(req);
    }
    return reply;
  };

  subscribe = (onRemote: Remote<M>) => {
    this.subs.add(onRemote);
    return () => {
      this.subs.delete(onRemote);
    };
  };

  onState(cb: (s: Snapshot) => void): () => void {
    this.stateSubs.add(cb);
    cb(this.snapshot);
    return () => this.stateSubs.delete(cb);
  }

  // ---- inside --------------------------------------------------------------------------------------------------------

  private canEdit(): boolean {
    if (this.readOnly) return false;
    const self = this.client.self;
    if (!self) return !this.joined; // before joining, changes wait here
    return self.role === 'edit' && self.canEdit !== false;
  }

  /** May comment (whoever may edit, and role comment): the role is the room's to say, a read-only editor's comments too. */
  private canComment(): boolean {
    if (this.canEdit()) return true;
    const self = this.client.self;
    if (!self) return !this.joined;
    return self.canComment ?? (self.role === 'comment' && self.canEdit !== false);
  }

  /** What the editor reported (as it is now: the editor may have changed it in place since; LiveSync keeps a copy), diffed into what is to be sent. */
  private flushLocal() {
    if (this.latest === null) return;
    const m = this.latest;
    this.latest = null;
    // Someone who may only comment: their comments go, anything else stays in this editor.
    this.sync.edit(m, this.canEdit() ? undefined : commentOp);
  }

  private pump() {
    if (!this.joined || !this.canComment()) return this.checkIdle();
    const out = this.sync.outgoing();
    if (out) {
      const sent = this.client.sendRaw({ t: 'model-patch', baseRev: out.baseRev, clientId: this.client.clientId, seq: out.seq, patch: out.patch });
      // Not sent (the socket just closed): it stays in flight, and the reconnect says whether the room took it.
      void sent;
    }
    this.checkIdle();
  }

  private checkIdle() {
    if (this.sync.busy && this.joined) return;
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    for (const w of waiters) w();
  }

  private sendSelection() {
    this.selectAt = Date.now();
    this.client.sendPresence(undefined, this.selection === undefined ? null : this.selection);
  }

  private peerOf(peerId: string): LivePeer | null {
    const p = this.client.peers.find((x) => x.peerId === peerId);
    return p ? this.toLive(p) : null;
  }

  private toLive(p: CollabPeer): LivePeer {
    return {
      peerId: p.peerId,
      name: p.name,
      color: p.color,
      self: p.peerId === this.client.self?.peerId,
      canEdit: p.canEdit ?? p.role === 'edit',
      selection: p.selection ?? null,
    };
  }

  /** Another's change (or the room's, on joining): handed to the editor as a function of its model. */
  private deliver(r: Patch, before: M, peer: LivePeer | null) {
    if (!r.length || this.destroyed) return;
    const apply = (m: M): M => {
      // Each model it is made on gets values of its own (an editor may change them in place; the undo history's
      // entries must not change with it). A model with changes of its own (not reported yet, or an older one in the
      // undo history): the change is rebased over them.
      const mine = copy(r);
      const own = diffModel(before, m);
      return applyPatch(m, own.length ? transformPatches(mine, own, false)[0] : mine);
    };
    const info: RemoteInfo = {
      peer,
      mapOffset: (path: LivePath, offset: number) => mapOffset(r, path, offset),
      mapPath: (path: LivePath) => mapPath(r, path),
      touched: (path: LivePath) => touched(r, path),
    };
    for (const sub of [...this.subs]) {
      try {
        sub(apply, info);
      } catch (e) {
        console.error('[live] an editor failed to take a change', e);
      }
    }
  }

  /** The room's model (joining, back, a resync): what differs from what this browser knew is the room's change. */
  private reset(model: M, rev: number, lastSeq: number | undefined, epoch: string | undefined) {
    this.flushLocal();
    const known = epoch !== undefined && this.epoch !== undefined && epoch === this.epoch;
    const before = this.sync.local;
    const r = this.sync.reset(model, rev, known || this.sync.inflight === null ? lastSeq : undefined);
    if (epoch) this.epoch = epoch;
    this.deliver(r, before, null);
  }

  private onMessage(msg: CollabServerMsg) {
    if (this.destroyed && msg.t !== 'ack') return;
    switch (msg.t) {
      case 'init':
        this.joined = true;
        if (msg.save) this.saveState = msg.save;
        this.reset(msg.model as M, msg.rev, msg.lastSeq, msg.epoch);
        this.pump();
        // A new connection: the room knows nothing of where this browser is yet.
        if (this.selection !== undefined && this.selectTimer === null) this.sendSelection();
        break;
      case 'resync':
        if (msg.model === undefined) break;
        this.reset(msg.model as M, msg.rev, msg.lastSeq, msg.epoch);
        this.pump();
        break;
      case 'ack':
        this.sync.ack(msg.seq, msg.rev);
        this.pump();
        break;
      case 'model-patched': {
        if (msg.clientId === this.client.clientId) break;
        this.flushLocal();
        const before = this.sync.local;
        const r = this.sync.remote(msg.patch, msg.rev);
        this.deliver(r, before, this.peerOf(msg.peerId));
        break;
      }
      case 'model-check':
        if (!this.sync.inStep(msg.rev, msg.hash)) this.client.requestResync();
        break;
      case 'save-state':
        this.saveState = msg.state;
        break;
      case 'saved':
        this.saves.get(msg.req)?.(msg.ok);
        this.saves.delete(msg.req);
        break;
      case 'peers':
      case 'peer':
        if (!this.canComment()) {
          // Locked meanwhile (or a view-only link): what this browser changed and the room did not take stays here.
          this.checkIdle();
        }
        break;
    }
    this.emit();
  }

  private emit() {
    if (this.destroyed) return;
    const connected = this.joined && this.client.connected;
    // Offline, changes wait here (and go when it is back): the editor stays editable, as its role allows.
    const canEdit = this.canEdit();
    const canComment = this.canComment();
    const self = this.client.self;
    const peers = this.client.peers.map((p) => this.toLive(p));
    peers.sort((a, b) => (a.self === b.self ? 0 : a.self ? -1 : 1));
    if (!self && !peers.some((p) => p.self)) peers.unshift({ peerId: 'self', name: '', color: '#888888', self: true, canEdit, selection: null });
    // Someone who may only comment: read-only, but for the moment their comment is on its way.
    const sending = this.sync.busy || this.latest !== null;
    const status: LiveStatus = !connected
      ? 'offline'
      : this.saveState === 'readonly' || !canComment || (!canEdit && !sending)
        ? 'readonly'
        : sending || this.saveState === 'saving' || this.saveState === 'error'
          ? 'saving'
          : 'saved';
    const next: Snapshot = { connected, peers, status, canEdit, canComment };
    const prev = this.snapshot;
    if (
      prev.connected === next.connected &&
      prev.status === next.status &&
      prev.canEdit === next.canEdit &&
      prev.canComment === next.canComment &&
      prev.peers.length === next.peers.length &&
      prev.peers.every((p, i) => {
        const q = next.peers[i];
        return p.peerId === q.peerId && p.name === q.name && p.color === q.color && p.canEdit === q.canEdit && p.self === q.self && p.selection === q.selection;
      })
    )
      return;
    this.snapshot = next;
    for (const cb of this.stateSubs) cb(next);
  }
}

export interface UseLiveChannelOptions<M> {
  /** The room: `page:<id>`. */
  room: string | null | undefined;
  /** The model the editor opens with (the page as loaded): the room's own, when it differs, comes as a change. */
  initial: M | undefined;
  enabled?: boolean;
  /** This browser only follows (an older version is not given a channel at all; a view-only link is). */
  readOnly?: boolean;
  share?: LiveShare;
}

/** The live channel for a structured editor, or undefined while there is none (not enabled, no room, nothing loaded). */
export function useLiveChannel<M>({ room, initial, enabled = true, readOnly = false, share }: UseLiveChannelOptions<M>): LiveChannel<M> | undefined {
  const [live, setLive] = useState<LiveModel<M> | null>(null);
  const [snap, setSnap] = useState<Snapshot>(NO_SNAPSHOT);
  const initialRef = useRef(initial);
  initialRef.current = initial;
  const ready = initial !== undefined;
  const { shareToken, shareKey, guestName } = share ?? {};
  useEffect(() => {
    if (!enabled || !room || !ready) {
      setLive(null);
      return;
    }
    const m = new LiveModel<M>(room, initialRef.current as M, readOnly, { shareToken, shareKey, guestName });
    const off = m.onState(setSnap);
    setLive(m);
    m.connect();
    return () => {
      off();
      m.destroy();
      setLive(null);
    };
  }, [room, enabled, ready, readOnly, shareToken, shareKey, guestName]);
  return useMemo(
    () =>
      live
        ? {
            connected: snap.connected,
            peers: snap.peers,
            status: snap.status,
            canEdit: snap.canEdit,
            canComment: snap.canComment,
            changed: live.changed,
            select: live.select,
            saveNow: live.saveNow,
            subscribe: live.subscribe,
          }
        : undefined,
    [live, snap],
  );
}
