// A machine that uses this server and lets it open it (Settings → Machines on that machine: "Let … open this machine"): this
// server (S) cannot reach it (it may be behind a router), so it has it open connections back, one per stream, when asked.
//
// On S (BackTunnel): a local listener (a unix socket, as the SSH tunnel's; on Windows 127.0.0.1) stands where the machine's
// server would be. For each connection to it, S makes a stream id and asks the machine over its client socket to dial it
// ('dial', machine-clients.ts); the machine opens a WebSocket to /ws/back/<stream> here, and the two are joined: bytes go both
// ways untouched. Everything that works over an SSH tunnel then works over this one (requests, sockets, the project hub).
//
// On the machine (serveDialed): the stream's WebSocket is joined to a connection to its own server, made when the first bytes come
// from S, and to nothing else whatever S sends.
//
// Either end closing closes the other; both ping every 30 s (proxies drop a socket idle for 100 s); at most 64 streams per machine
// on each side.
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import WebSocket, { createWebSocketStream } from 'ws';
import type { ClientView } from '../shared/types.ts';
import { RemoteError, Unreachable } from './spaces/transfer/endpoints.ts';

/** Open streams allowed per back machine, on each side. */
export const MAX_STREAMS = 64;
/** How often an end pings a socket (a proxy in the way may drop one that is idle for 100 s). */
export const PING_EVERY = 30_000;

/** What a back tunnel needs of the machines that use this server (machine-clients.ts). */
export interface BackSource {
  get(ref: string): ClientView | undefined;
  call(ref: string, op: string, args: unknown, timeoutMs: number): Promise<unknown>;
  expectStream(ref: string, stream: string, h: { paired(ws: WebSocket): void; failed(err: Error): void }, timeoutMs?: number): (() => void) | null;
}

/** The machine is not connected to this server now. */
export class NotConnected extends Error {
  override name = 'NotConnected';
  constructor() {
    super('Not connected now: open Hydor on it');
  }
}

/**
 * How often a socket between machines is pinged, and how long one may be silent before it counts as dead (a laptop that went to
 * sleep, a network that changed: nothing tells the other end). A control socket is dead when no pong has come for `controlDead`;
 * a stream when no frame at all has come for `streamDead`, not counting the time it is paused (the one it feeds is slower: a
 * paused socket reads nothing, not even a pong). Not constants only so tests can shorten them.
 */
export const LIVE = { every: PING_EVERY, controlDead: 75_000, streamDead: 120_000 };

/** Pings a socket now and then and ends it (terminate: its usual close path runs) when it stops answering. */
function watch(ws: WebSocket, o: { stream: boolean; onDead?: () => void }) {
  // A stand-in without pings is not watched.
  if (typeof ws.ping !== 'function') return;
  let last = Date.now();
  const alive = () => (last = Date.now());
  ws.on('pong', alive);
  if (o.stream) {
    ws.on('message', alive);
    ws.on('ping', alive);
  }
  const t = setInterval(() => {
    if (ws.readyState === WebSocket.CLOSED) return clearInterval(t);
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.ping();
      } catch {}
    }
    // A paused stream is not silent, it is not being read.
    if (o.stream && ws.isPaused) last = Date.now();
    else if (Date.now() - last >= (o.stream ? LIVE.streamDead : LIVE.controlDead)) {
      clearInterval(t);
      o.onDead?.();
      ws.terminate();
    }
  }, LIVE.every);
  t.unref();
  ws.once('close', () => clearInterval(t));
}

/** A control socket (a machine's /ws?away=1 to another): pinged, and ended when no pong has come for a while. */
export const watchControl = (ws: WebSocket, onDead?: () => void) => watch(ws, { stream: false, onDead });
/** A dial-back stream: pinged, and ended when nothing at all has come for a while (not counting the time it is paused). */
export const watchStream = (ws: WebSocket) => watch(ws, { stream: true });

/** Joins a local connection and a stream's socket; either ending ends the other. */
function join(local: Duplex, ws: WebSocket, onEnd: () => void) {
  const wire = createWebSocketStream(ws);
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    onEnd();
    local.destroy();
    wire.destroy();
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.terminate();
  };
  local.on('error', end);
  wire.on('error', end);
  local.on('close', end);
  wire.on('close', end);
  ws.on('close', end);
  local.pipe(wire);
  wire.pipe(local);
}

/** Why a dial failed, in words, as the machine's status should say it. */
export function dialWords(e: unknown): string {
  if (e instanceof RemoteError && (e.status === 403 || e.status === 401)) return 'It no longer lets this machine open it';
  if (e instanceof RemoteError && e.status === 429) return 'It has too many connections open from here: try again in a moment';
  return (e as Error)?.message ?? String(e);
}

/** The local listener of one back machine: what its Machine calls its endpoint. */
export class BackTunnel {
  private server: net.Server | null = null;
  private listening: Promise<void> | null = null;
  private conns = new Set<net.Socket>();
  /** Streams asked for and not through yet (counted with the open ones). */
  private open = 0;
  /** Where the listener is: a socket path, or on Windows a port on 127.0.0.1. */
  sock: string | undefined;
  port: number | undefined;
  /** Why the last dial failed, in words (cleared by one that worked). */
  why: string | undefined;
  private dir: string;

  constructor(
    private ref: string,
    private source: () => BackSource | null,
    name: string,
    dir: string,
    private pairTimeout?: number,
  ) {
    this.dir = dir;
    if (process.platform !== 'win32') {
      // Socket paths are short (about 100 bytes): a long data folder falls back to the temp folder.
      const file = `${name}-${crypto.randomBytes(3).toString('hex')}.sock`;
      let sock = path.join(dir, file);
      if (sock.length > 100) sock = path.join(os.tmpdir(), `ac-${process.getuid?.() ?? 0}-${file}`);
      this.sock = sock;
    }
  }

  get streams(): number {
    return this.open;
  }

  /** The listener is up, and the machine is connected (else NotConnected). */
  async ready(): Promise<void> {
    if (!this.source()?.get(this.ref)) throw new NotConnected();
    await (this.listening ??= this.listen());
  }

  private listen(): Promise<void> {
    const server = net.createServer((c) => this.accept(c));
    this.server = server;
    return new Promise<void>((resolve, reject) => {
      server.once('error', (e) => {
        this.listening = null;
        this.server = null;
        reject(e);
      });
      if (this.sock) {
        fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
        fs.rmSync(this.sock, { force: true });
        server.listen(this.sock, () => {
          try {
            fs.chmodSync(this.sock!, 0o600);
          } catch {}
          resolve();
        });
      } else {
        server.listen(0, '127.0.0.1', () => {
          this.port = (server.address() as net.AddressInfo).port;
          resolve();
        });
      }
    });
  }

  private accept(conn: net.Socket) {
    const src = this.source();
    const ref = this.ref;
    if (!src || this.open >= MAX_STREAMS) {
      this.why = this.open >= MAX_STREAMS ? 'Too many connections are open to it' : this.why;
      conn.destroy();
      return;
    }
    // Nothing is read from the connection until the stream is there (the bytes wait), so none is lost.
    this.conns.add(conn);
    this.open++;
    let counted = true;
    const done = () => {
      if (!counted) return;
      counted = false;
      this.open--;
      this.conns.delete(conn);
    };
    conn.on('close', done);
    conn.on('error', () => {});
    const stream = crypto.randomBytes(16).toString('hex');
    const cancel = src.expectStream(
      ref,
      stream,
      {
        paired: (ws) => {
          this.why = undefined;
          if (conn.destroyed) return ws.terminate();
          watchStream(ws);
          join(conn, ws, done);
        },
        failed: (e) => {
          if (e.message !== 'Cancelled') this.why ??= dialWords(e);
          conn.destroy();
        },
      },
      this.pairTimeout,
    );
    if (!cancel) {
      this.why = new NotConnected().message;
      conn.destroy();
      return;
    }
    conn.once('close', () => cancel());
    src
      .call(ref, 'dial', { stream }, 15_000)
      .then(() => {
        this.why = undefined;
      })
      .catch((e) => {
        // It would not (it does not lend, or has too many open) or could not: the connection fails at once.
        this.why = dialWords(e);
        cancel();
        conn.destroy();
      });
  }

  /** Closes the listener and everything through it. */
  stop() {
    this.listening = null;
    for (const c of this.conns) c.destroy();
    this.conns.clear();
    this.server?.close();
    this.server = null;
    if (this.sock) fs.rmSync(this.sock, { force: true });
  }
}

/** The address this machine's own server answers at, for the connections S's streams make. */
export function localAddress(host: string, port: number): { host: string; port: number } {
  return { host: !host || host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host, port };
}

/**
 * The machine's side of a stream S asked for: its socket to S is joined to a connection to this machine's own server, made when
 * the first bytes arrive from S. Returns a way to end it.
 */
export function serveDialed(ws: WebSocket, local: { host: string; port: number }, onEnd: () => void): () => void {
  let conn: net.Socket | null = null;
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    onEnd();
    conn?.destroy();
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.terminate();
  };
  watchStream(ws);
  ws.on('close', end);
  ws.on('error', end);
  ws.once('message', (first: WebSocket.RawData) => {
    // Made here, in the handler, so the frames that follow in the same read are not missed.
    conn = net.connect(local);
    conn.on('error', end);
    conn.on('close', end);
    const bytes = Buffer.isBuffer(first) ? first : Array.isArray(first) ? Buffer.concat(first) : Buffer.from(first as ArrayBuffer);
    conn.write(bytes);
    join(conn, ws, end);
  });
  return end;
}
