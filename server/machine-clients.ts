// The machines that use this one and are connected to it now: each keeps a socket open to /ws?away=1 with an access token
// (machines.ts, Machine.follow, on its side). This server cannot reach such a machine by itself (it may be behind a router),
// but it can ask it things over that socket: a project sent to it is handed over, and the machine runs the sending as its
// own hub (spaces/transfer/hub.ts) and tells this one how it goes.
//
// Frames, as JSON text. Here to there: { t: 'call', id, op, args }. There to here: { t: 'reply', id, ok, value | status, error }
// and, unasked, { t: 'transfer', handoff, transfer } and { t: 'ask-no' } (its person said Not now to this machine's ask to open it:
// `asks` below). Only the socket registered for a machine may send those two.
// Also here to there, unasked (tell): { t: 'sync-changed', link } says a project kept in sync changed here (peer-watch.ts).
import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import type { ClientView } from '../shared/types.ts';
import type { Transfer } from '../shared/transfer.ts';
import { HttpError } from './auth.ts';
import { watchControl } from './machine-back.ts';
import { RemoteError, Unreachable } from './spaces/transfer/endpoints.ts';

/** What a connecting machine says about itself, as the socket's address gave it. */
export interface ClientHello {
  tokenId: string;
  tokenName: string;
  /** Its own machine id (GET /api/machine there). */
  id?: string;
  host?: string;
  version?: string;
  /** What it says it can do: 'send' takes projects handed to it, 'ask' can be asked to let this machine open it. */
  can?: string[];
  /** It lets this machine open it (it announces this per machine: machines.ts, Link.announce). */
  lend?: boolean;
}

interface Pending {
  resolve(v: unknown): void;
  reject(e: Error): void;
  timer: NodeJS.Timeout;
}

interface Entry {
  ws: WebSocket;
  ref: string;
  name: string;
  /** The access token it connected with: a stream it opens back (/ws/back/:stream) must come with the same one. */
  tokenId: string;
  view: ClientView;
  /** Calls waiting for an answer from this socket (they end with it). */
  pending: Map<number, Pending>;
  /** Sockets of the same machine that this one replaced and that are still open (the machine is listed twice, say): the newest of them takes over when this one closes. */
  older: Entry[];
}

/** What a stream this machine asked for waits for: the socket the client opens for it (see `expectStream`). */
interface Expected {
  ref: string;
  tokenId: string;
  paired(ws: WebSocket): void;
  failed(err: Error): void;
  timer: NodeJS.Timeout;
}

/** How long a client has to open a stream this machine asked it for. */
export const PAIR_TIMEOUT = 15_000;

/** How long an ask to open a machine stays on its view: after that it is forgotten (nobody answered). */
export const ASK_KEPT = 24 * 3600_000;

const STATES = new Set(['sending', 'finishing', 'done', 'failed', 'cancelled']);

/** A transfer frame's body, when it has the shape of one. */
function transferOf(v: unknown): Transfer | null {
  const t = v as Transfer | null;
  if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !STATES.has(t.state)) return null;
  if (!t.done || !t.total || typeof t.done.bytes !== 'number' || typeof t.total.bytes !== 'number') return null;
  return t;
}

export class MachineClients extends EventEmitter {
  private byRef = new Map<string, Entry>();
  private nextId = 1;
  /** Streams asked for and not paired yet, by their id. */
  private expected = new Map<string, Expected>();
  /**
   * The machines this one asked to let it open them, by ref, with when and whether their person said Not now. Kept apart from the
   * sockets: the machine may reconnect (a restart, a network change) before anyone answers, and the ask stays.
   */
  private asks = new Map<string, { at: number; notNow?: number }>();

  /** The ask kept for a machine, if it is not older than a day (an older one is dropped here). */
  private askOf(ref: string) {
    const a = this.asks.get(ref);
    if (a && Date.now() - a.at > ASK_KEPT) {
      this.asks.delete(ref);
      return undefined;
    }
    return a;
  }

  /** This machine asked `ref` to let it open it (it is waiting for its person's answer there). */
  markAsked(ref: string) {
    this.asks.set(ref, { at: Date.now() });
    this.emit('changed');
  }

  /**
   * `POST /api/machines/clients/:id/ask`: asks the machine with that id (the one connected here) to let this one open it. It
   * waits for the machine to take the ask, not for its person's answer; the machine shows it to them in Settings → Machines.
   */
  async askToOpen(id: string): Promise<ClientView> {
    if (!/^[a-f0-9]{8,32}$/.test(id)) throw new HttpError(400, 'id: a machine id');
    const ref = `c:${id}`;
    const c = this.get(ref);
    if (!c) throw new HttpError(404, 'That machine is not connected now: open Hydor there');
    if (c.lends) throw new HttpError(409, `${c.name} lets this machine open it already`);
    if (!c.askable) throw new HttpError(409, `${c.name} runs Hydor ${c.version ?? 'an older version'}: update it there first`);
    try {
      await this.call(ref, 'ask-lend', {}, 15_000);
    } catch (e) {
      if (e instanceof RemoteError) throw new HttpError(e.status >= 400 && e.status < 600 ? e.status : 502, e.message);
      if (e instanceof Unreachable) throw new HttpError(502, e.message);
      throw e;
    }
    this.markAsked(ref);
    return this.get(ref) ?? c;
  }

  private viewOf(e: Entry): ClientView {
    const ask = this.askOf(e.ref);
    return { ...e.view, ...(ask ? { ask: { ...ask } } : {}) };
  }

  /** Registers a socket (one that sent an access token and asked for ?away=1). */
  add(ws: WebSocket, o: ClientHello) {
    const id = o.id && /^[a-f0-9]{8,32}$/.test(o.id) ? o.id : undefined;
    const ref = id ? `c:${id}` : `c:token-${o.tokenId}`;
    const can = Array.isArray(o.can) ? o.can : [];
    const view: ClientView = {
      ref,
      name: o.tokenName,
      ...(o.host ? { host: String(o.host).slice(0, 80) } : {}),
      ...(o.version ? { version: String(o.version).slice(0, 20) } : {}),
      takes: !!id && can.includes('send'),
      since: Date.now(),
      ...(o.lend && id ? { lends: true } : {}),
      ...(id && can.includes('ask') ? { askable: true } : {}),
    };
    // It lets this machine open it now: what was asked is answered.
    if (o.lend && id) this.asks.delete(ref);
    const entry: Entry = { ws, ref, name: o.tokenName, tokenId: o.tokenId, view, pending: new Map(), older: [] };
    // A machine that connects again replaces its old socket's entry (that one may not have noticed it is gone yet). An old socket
    // that is still open is kept behind it: when the new one closes first (another listing of the same machine ended), the machine
    // stays reachable, and what it tells this one (a project changed there) still comes.
    const was = this.byRef.get(ref);
    if (was) entry.older = [...was.older, was].filter((x) => x.ws.readyState === WebSocket.OPEN);
    this.byRef.set(ref, entry);
    // One that stops answering (it slept, the network changed) is ended, which runs the close below.
    watchControl(ws);
    ws.on('message', (raw: unknown) => this.heard(entry, raw));
    ws.on('close', () => {
      const mine = this.byRef.get(ref) === entry;
      const next = mine ? entry.older.filter((x) => x.ws.readyState === WebSocket.OPEN).pop() : undefined;
      if (next) {
        next.older = entry.older.filter((x) => x !== next);
        this.byRef.set(ref, next);
      } else if (mine) this.byRef.delete(ref);
      for (const [n, p] of entry.pending) {
        clearTimeout(p.timer);
        p.reject(new Unreachable(`${entry.name} is not connected now`));
        entry.pending.delete(n);
      }
      if (next) this.emit('changed');
      else if (mine) {
        // What it was asked to open and has not yet is not coming now.
        for (const [stream, x] of this.expected) if (x.ref === ref && x.tokenId === entry.tokenId) this.dropStream(stream, new Unreachable(`${entry.name} is not connected now`));
        this.emit('changed');
        this.emit('gone', ref);
      }
    });
    this.emit('changed');
    // `back`: this machine is connected (again); the second argument says whether it lets this machine open it.
    this.emit('back', ref, !!view.lends);
  }

  /** The id of the access token a connected machine uses (undefined: it is not connected). */
  tokenOf(ref: string): string | undefined {
    return this.byRef.get(ref)?.tokenId;
  }

  /**
   * This machine asked `ref` to open a stream (call 'dial'): `paired` gets the socket it opens at /ws/back/<stream> (called at once
   * when it arrives, so nothing it sends is missed), `failed` hears why it did not (it did not come in time, the machine went, or
   * this was cancelled). Returns the way to cancel, or null when that machine is not connected.
   */
  expectStream(ref: string, stream: string, h: { paired(ws: WebSocket): void; failed(err: Error): void }, timeoutMs = PAIR_TIMEOUT): (() => void) | null {
    const e = this.byRef.get(ref);
    if (!e || this.expected.has(stream)) return null;
    const timer = setTimeout(() => this.dropStream(stream, new Unreachable(`${e.name} did not open the connection in time`)), timeoutMs);
    this.expected.set(stream, { ref, tokenId: e.tokenId, paired: h.paired, failed: h.failed, timer });
    return () => this.dropStream(stream, new Error('Cancelled'));
  }

  private dropStream(stream: string, why: Error) {
    const x = this.expected.get(stream);
    if (!x) return;
    this.expected.delete(stream);
    clearTimeout(x.timer);
    x.failed(why);
  }

  /**
   * A socket arrived at /ws/back/<stream> with an access token: it is the stream this machine asked for only when the token is the
   * one that machine is connected with, and only once. False: the caller closes the socket (1008).
   */
  pair(stream: string, ws: WebSocket, tokenId: string): boolean {
    const x = this.expected.get(stream);
    if (!x || x.tokenId !== tokenId || this.byRef.get(x.ref)?.tokenId !== tokenId) return false;
    this.expected.delete(stream);
    clearTimeout(x.timer);
    x.paired(ws);
    return true;
  }

  list(): ClientView[] {
    return [...this.byRef.values()].map((e) => this.viewOf(e));
  }

  get(ref: string): ClientView | undefined {
    const e = this.byRef.get(ref);
    return e ? this.viewOf(e) : undefined;
  }

  /** Asks a machine something over its socket; its answer's value, or the error it gave in words. */
  call(ref: string, op: string, args: unknown, timeoutMs: number): Promise<unknown> {
    const e = this.byRef.get(ref);
    if (!e || e.ws.readyState !== WebSocket.OPEN) return Promise.reject(new Unreachable(`${e?.name ?? 'That machine'} is not connected now`));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        e.pending.delete(id);
        reject(new Unreachable(`${e.name} did not answer in time`));
      }, timeoutMs);
      e.pending.set(id, { resolve, reject, timer });
      try {
        e.ws.send(JSON.stringify({ t: 'call', id, op, args }));
      } catch (err) {
        clearTimeout(timer);
        e.pending.delete(id);
        reject(new Unreachable(`${e.name} is not connected now: ${(err as Error).message}`));
      }
    });
  }

  /** Sends a frame to a connected machine over its socket, with no answer asked; false when it is not connected (nothing is kept for later). */
  tell(ref: string, frame: unknown): boolean {
    const e = this.byRef.get(ref);
    if (!e || e.ws.readyState !== WebSocket.OPEN) return false;
    try {
      e.ws.send(JSON.stringify(frame));
      return true;
    } catch {
      return false;
    }
  }

  private heard(e: Entry, raw: unknown) {
    let m: any;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'reply' && typeof m.id === 'number') {
      const p = e.pending.get(m.id);
      if (!p) return;
      e.pending.delete(m.id);
      clearTimeout(p.timer);
      if (m.ok === true) p.resolve(m.value);
      else if (m.ok === false) p.reject(new RemoteError(typeof m.status === 'number' ? m.status : 502, typeof m.error === 'string' ? m.error : `${e.name} could not do that`));
      else p.reject(new Unreachable(`${e.name} did not answer as Hydor does`));
    } else if (m.t === 'transfer' && typeof m.handoff === 'string') {
      // Only the socket that is registered for the machine now is heard on this.
      const t = transferOf(m.transfer);
      if (t && this.byRef.get(e.ref) === e) this.emit('transfer', e.ref, m.handoff, t);
    } else if (m.t === 'ask-no') {
      // Its person said Not now: only from the socket registered for the machine, and only to an ask that is kept.
      const a = this.byRef.get(e.ref) === e ? this.askOf(e.ref) : undefined;
      if (a) {
        a.notNow = Date.now();
        this.emit('changed');
      }
    }
  }
}
