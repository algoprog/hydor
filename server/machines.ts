// Other machines running Hydor, used from this one. The app shows one machine at a time: under
// /m/<id>/ its pages call that machine's API and sockets, which this server forwards there with an
// access token made on that machine (Settings → Machines). A machine is reached by URL (on a VPN or a
// private network) or over SSH, through a tunnel this server keeps open to the Hydor listening
// there on 127.0.0.1.
//
// While a machine is connected this server follows its events too: it counts the sessions there that
// need you and passes its notices on (to the app and as push notifications).
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import type { Readable } from 'node:stream';
import type { FastifyReply, FastifyRequest } from 'fastify';
import WebSocket from 'ws';
import type { MachineStatus, MachineView, NotifyEvent, SessionSummary } from '../shared/types.ts';
import { HttpError } from './auth.ts';
import { config } from './config.ts';
import { kvGet, kvSet, type DB } from './db.ts';
import { BackTunnel, dialWords, localAddress, MAX_STREAMS, NotConnected, serveDialed, watchControl, type BackSource } from './machine-back.ts';
import { briefOf, Looked, newsOf, type Brief } from './machine-news.ts';

/** What another Hydor reports about the machine it runs on. */
export function machineInfo() {
  let user = '';
  try {
    user = os.userInfo().username;
  } catch {}
  return { host: os.hostname(), version: config.version, home: config.home, platform: process.platform, user };
}

/** This server's own id as the links between machines name it: made once, kept for good. */
export function machineId(db: DB): string {
  let id = kvGet(db, 'machine_id');
  if (!id) {
    id = crypto.randomBytes(8).toString('hex');
    kvSet(db, 'machine_id', id);
  }
  return id;
}

// ---- access tokens: other machines using this one ------------------------------------------------

interface AccessToken {
  id: string;
  name: string;
  hash: string;
  createdAt: number;
  lastUsed?: number;
}

const hashOf = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const TOKEN_PREFIX = 'acm_';

export function accessTokens(db: DB): AccessToken[] {
  try {
    return JSON.parse(kvGet(db, 'machine_tokens') ?? '[]');
  } catch {
    return [];
  }
}

/** A new token; its value is returned once and only its hash is kept. */
export function createAccessToken(db: DB, name: string): { id: string; token: string } {
  const token = `${TOKEN_PREFIX}${crypto.randomBytes(24).toString('base64url')}`;
  const t: AccessToken = { id: crypto.randomBytes(4).toString('hex'), name: name.trim().slice(0, 60) || 'Another machine', hash: hashOf(token), createdAt: Date.now() };
  kvSet(db, 'machine_tokens', JSON.stringify([...accessTokens(db), t]));
  return { id: t.id, token };
}

export function revokeAccessToken(db: DB, id: string) {
  kvSet(db, 'machine_tokens', JSON.stringify(accessTokens(db).filter((t) => t.id !== id)));
}

/** The access token in an Authorization header, when there is one (other headers are not ours). */
export function bearerOf(header: unknown): string | null {
  const m = /^Bearer\s+(acm_\S+)$/i.exec(String(header ?? ''));
  return m ? m[1] : null;
}

/** The access token a header's value is, with its id and name (null: not one of ours); counts as a use of it. */
export function accessTokenOf(db: DB, token: string): { id: string; name: string } | null {
  const h = Buffer.from(hashOf(token));
  const list = accessTokens(db);
  const t = list.find((x) => crypto.timingSafeEqual(Buffer.from(x.hash), h));
  if (!t) return null;
  // At most one write a minute for "last used".
  if (!t.lastUsed || Date.now() - t.lastUsed > 60_000) {
    t.lastUsed = Date.now();
    kvSet(db, 'machine_tokens', JSON.stringify(list));
  }
  return { id: t.id, name: t.name };
}

export function accessOk(db: DB, token: string): boolean {
  return accessTokenOf(db, token) !== null;
}

// ---- the machines this one uses -------------------------------------------------------------------

interface MachineDef {
  id: string;
  name: string;
  /** `back`: it reaches this server itself and lets it open it through connections it opens back (machine-back.ts). */
  via: 'url' | 'ssh' | 'back';
  url?: string;
  ssh?: string;
  port?: number;
  /** The access token made on that machine; it never leaves this server. (`back`: the one it made for this server to open it.) */
  token: string;
  /** `back`: its ref among the machines that use this server ('c:' and its id). */
  client?: string;
  /** `back`: the id of the access token made here that it connects with: it may take its own machine out of the list with it. */
  clientToken?: string;
  /** `url`, `ssh`: this machine lets that one open it: the access token made here for it (it counts only while the token exists). */
  lend?: { tokenId: string };
  /**
   * A cloud box Hydor started for a session (server/cloud): its id there and its provider; over SSH, the key made for it and
   * the known_hosts file with the identity it was made with. Removed with the box.
   */
  box?: { id: string; provider: string; key?: string; knownHosts?: string; sshPort?: number };
}

/** The machines that use this server, as the back tunnels and the list of machines need them (machine-clients.ts). */
export interface ClientsSource extends BackSource {
  tokenOf(ref: string): string | undefined;
  on(event: string, fn: (...a: any[]) => void): unknown;
}

/** An error from a machine's API, with the status it answered. */
class CallFailed extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

const REFUSED = 'It no longer lets this machine open it';

const TUNNEL_DIR = path.join(config.dataDir, 'machines');
const DEFAULT_PORT = 8790;

/** Where a machine's server answers: its URL, or the local end of the SSH tunnel. */
interface Endpoint {
  url: URL;
  /** The URL's path, for a server behind a proxy at a sub-path ('' otherwise). */
  prefix: string;
  socketPath?: string;
}

/** An SSH tunnel from a local socket to the machine's Hydor on its 127.0.0.1. */
class Tunnel {
  child: ChildProcess | null = null;
  private starting: Promise<void> | null = null;
  private lastStart = 0;

  constructor(
    readonly sock: string,
    private dest: string,
    private port: number,
    /** A cloud box's own way in: its key and the identity it was given, and nothing of ~/.ssh. */
    private own?: MachineDef['box'],
  ) {}

  ready(): Promise<void> {
    if (this.child && this.child.exitCode === null && this.child.signalCode === null && fs.existsSync(this.sock)) return Promise.resolve();
    return (this.starting ??= this.open().finally(() => (this.starting = null)));
  }

  private async open(): Promise<void> {
    // Not more than one try every few seconds, whatever asks.
    const wait = this.lastStart + 3000 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastStart = Date.now();
    this.stop();
    fs.mkdirSync(TUNNEL_DIR, { recursive: true, mode: 0o700 });
    await new Promise<void>((resolve, reject) => {
      // BatchMode: keys only (from ~/.ssh), never a prompt; accept-new: a new host's key is learned once.
      const args = ['-N', '-T', '-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=15', '-o', 'ServerAliveInterval=20', '-o', 'ServerAliveCountMax=3'];
      // A cloud box (server/cloud): only the key made for it, and only the identity it was made with.
      const own = this.own?.key && this.own.knownHosts;
      if (own)
        args.push('-F', '/dev/null', '-i', this.own!.key!, '-o', 'IdentitiesOnly=yes', '-o', 'IdentityAgent=none', '-o', 'StrictHostKeyChecking=yes', '-o', `UserKnownHostsFile=${this.own!.knownHosts}`, '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UpdateHostKeys=no', '-p', String(this.own!.sshPort ?? 22));
      args.push('-o', own ? 'LogLevel=ERROR' : 'StrictHostKeyChecking=accept-new', '-o', 'StreamLocalBindUnlink=yes', '-L', `${this.sock}:127.0.0.1:${this.port}`, '--', this.dest);
      const child = spawn('ssh', args, { stdio: ['ignore', 'ignore', 'pipe'] });
      this.child = child;
      let err = '';
      child.stderr!.on('data', (d) => (err = (err + d).slice(-4000)));
      const started = Date.now();
      const poll = setInterval(() => {
        if (fs.existsSync(this.sock)) {
          clearInterval(poll);
          resolve();
        } else if (Date.now() - started > 25_000) {
          clearInterval(poll);
          child.kill();
          reject(new Error('The SSH connection did not open within 25 s'));
        }
      }, 100);
      child.on('error', (e) => {
        clearInterval(poll);
        reject((e as NodeJS.ErrnoException).code === 'ENOENT' ? new Error('ssh is not installed on this machine') : e);
      });
      child.on('exit', (code) => {
        clearInterval(poll);
        if (this.child === child) this.child = null;
        reject(new Error(sshError(err) || `ssh stopped (exit code ${code})`));
      });
    });
  }

  stop() {
    this.child?.kill();
    this.child = null;
    fs.rmSync(this.sock, { force: true });
  }
}

/** The line of ssh's output that says what went wrong. */
function sshError(stderr: string): string {
  const lines = stderr
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^Warning: Permanently added/i.test(l));
  return lines.at(-1) ?? '';
}

/** ssh processes left by an earlier run of this server (the service stops only its main process). */
function killStaleTunnels() {
  if (process.platform !== 'linux') return;
  const mine = `${TUNNEL_DIR}${path.sep}`;
  for (const pid of fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d))) {
    try {
      const argv = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0');
      if (path.basename(argv[0] ?? '') === 'ssh' && argv.some((a) => a.startsWith(mine))) process.kill(Number(pid), 'SIGTERM');
    } catch {}
  }
}

/** How long a machine that went away while restarting into an update is expected back. */
const RESTART_WAIT = 2 * 60_000;

/** What a machine of this list asks of this server over its socket (a project handed to it to send: spaces/transfer/hub.ts). */
export interface CallHandler {
  call(machine: { id: string; name: string }, op: string, args: unknown): Promise<unknown>;
  /** Its socket is open again: what it was told before may need telling once more. */
  back(machine: { id: string; name: string }): void;
}

/** What each Machine gets of the Machines that keep it: what its socket says about this server, and who answers its calls. */
interface Link {
  announce(def: MachineDef): string;
  handler(): CallHandler | null;
  /** The machines that use this server (for a `back` machine's tunnel). */
  clients(): BackSource | null;
  /** This machine lets that one open it, now. */
  lends(def: MachineDef): boolean;
  /** That machine lets this server open it no longer (this server asked). */
  unlend(id: string): void;
  /** That machine asked this one to let it open this machine (Settings → Machines): when, if it waits for an answer. */
  asked(id: string): number | undefined;
  /** What that machine's call 'ask-lend' does (it answers it itself, like 'dial' and 'unlend'). */
  ask(id: string): void;
}

/** One machine: how to reach it, and its events while connected. */
class Machine extends EventEmitter {
  status: MachineStatus = { state: 'connecting', waiting: 0, working: 0 };
  private tunnel: Tunnel | null = null;
  private ws: WebSocket | null = null;
  private sessions = new Map<string, Brief>();
  /** When you last looked at this machine (Infinity while a page shows it): see Looked. */
  lookedAt: () => number = () => Infinity;
  /** The step of the update it last said it was in: a socket closing in `restart` is it coming back. */
  private phase: string | undefined;
  private back: BackTunnel | null = null;
  /** The streams other machines opened to this one (machine-back.ts), by their way to end. */
  private dials = new Set<() => void>();
  private dialing = 0;
  private restartTimer: NodeJS.Timeout | null = null;
  private retry = 0;
  private timer: NodeJS.Timeout | null = null;
  private closed = false;

  constructor(
    public def: MachineDef,
    private link: Link,
  ) {
    super();
    if (def.via === 'ssh') {
      // One socket per tunnel, so an old ssh going away never takes a new one's socket with it. Socket
      // paths are short (about 100 bytes): a long DATA_DIR falls back to the temp folder.
      const name = `${def.id}-${crypto.randomBytes(3).toString('hex')}.sock`;
      let sock = path.join(TUNNEL_DIR, name);
      if (sock.length > 100) sock = path.join(os.tmpdir(), `ac-${process.getuid?.() ?? 0}-${name}`);
      this.tunnel = new Tunnel(sock, def.ssh!, def.port ?? DEFAULT_PORT, def.box);
    } else if (def.via === 'back' && def.client) this.back = new BackTunnel(def.client, () => link.clients(), def.id, TUNNEL_DIR);
  }

  view(): MachineView {
    const { id, name, via, url, ssh, port, client } = this.def;
    if (via === 'back') return { id, name, via, client, status: this.status };
    const asks = this.link.asked(id);
    const box = this.def.box ? { box: { id: this.def.box.id, provider: this.def.box.provider } } : {};
    return { id, name, via, url, ssh, port, lends: this.link.lends(this.def), ...(asks ? { asks } : {}), ...box, status: this.status };
  }

  async endpoint(): Promise<Endpoint> {
    if (this.back) {
      await this.back.ready();
      if (this.back.sock) return { url: new URL('http://localhost'), prefix: '', socketPath: this.back.sock };
      return { url: new URL(`http://127.0.0.1:${this.back.port}`), prefix: '' };
    }
    if (this.tunnel) {
      await this.tunnel.ready();
      return { url: new URL('http://localhost'), prefix: '', socketPath: this.tunnel.sock };
    }
    const url = new URL(this.def.url!);
    return { url, prefix: url.pathname.replace(/\/+$/, '') };
  }

  /** A request to the machine's server, with the access token. */
  async request(method: string, p: string, headers: http.OutgoingHttpHeaders = {}, timeoutMs = 0): Promise<http.ClientRequest> {
    const ep = await this.endpoint();
    const tls = ep.url.protocol === 'https:';
    const where = ep.socketPath ? { socketPath: ep.socketPath } : { hostname: ep.url.hostname.replace(/^\[|\]$/g, ''), port: ep.url.port || (tls ? 443 : 80) };
    const req = (tls ? https : http).request({
      ...where,
      method,
      path: ep.prefix + p,
      headers: { ...headers, host: ep.socketPath ? 'localhost' : ep.url.host, authorization: `Bearer ${this.def.token}` },
    });
    if (timeoutMs) req.setTimeout(timeoutMs, () => req.destroy(new Error('timed out')));
    return req;
  }

  /** A JSON call to the machine's API (with a JSON body when given); errors say what is wrong in words. */
  async call<T>(method: string, p: string, timeoutMs = 15_000, body?: unknown): Promise<T> {
    let req: http.ClientRequest;
    try {
      req = await this.request(method, p, { accept: 'application/json', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, timeoutMs);
    } catch (e) {
      throw new Error(this.reason(e));
    }
    return new Promise<T>((resolve, reject) => {
      req.on('response', (r) => {
        let data = '';
        r.setEncoding('utf8');
        r.on('data', (d) => (data += d));
        r.on('end', () => {
          let j: any = null;
          try {
            j = JSON.parse(data);
          } catch {}
          if (r.statusCode === 401) reject(new CallFailed(this.refusedWords(), 401));
          else if (!r.statusCode || r.statusCode >= 400 || !j) reject(new CallFailed(j?.error ?? `It answered ${r.statusCode}${j ? '' : ', not as Hydor does'}`, r.statusCode));
          else resolve(j as T);
        });
      });
      req.on('error', (e) => reject(new Error(this.reason(e))));
      req.end(body !== undefined ? JSON.stringify(body) : undefined);
    });
  }

  /** What a 401 from the machine means, in words. */
  refusedWords(): string {
    return this.def.via === 'back' ? REFUSED : 'It refused the access token: make a new one there (Settings → Machines) and paste it here';
  }

  /** What a failed connection means, in words. */
  reason(e: unknown): string {
    const err = e as NodeJS.ErrnoException;
    const port = this.def.port ?? DEFAULT_PORT;
    if (this.def.via === 'back') {
      if (e instanceof NotConnected || !this.link.clients()?.get(this.def.client!)) return new NotConnected().message;
      if (err.code === 'ECONNRESET' || err.code === 'ECONNREFUSED' || /socket hang up/.test(err.message)) return this.back?.why ?? 'Connected, but it did not answer: is Hydor running on that machine?';
    }
    if (this.tunnel && (err.code === 'ECONNRESET' || err.code === 'ECONNREFUSED' || /socket hang up/.test(err.message)))
      return `Connected over SSH, but nothing answers on port ${port} there: is Hydor running on that machine?`;
    if (err.code === 'ECONNREFUSED') return 'Nothing answers at that address';
    if (err.code === 'ENOTFOUND' || err.code === 'EAI_AGAIN') return 'That host name is not known';
    if (err.code === 'ETIMEDOUT' || /timed out/.test(err.message)) return 'It did not answer in time';
    if (/certificate|self.signed/i.test(err.message)) return `Its HTTPS certificate is not trusted (${err.message})`;
    return err.message;
  }

  /** Checks the machine answers and takes the token; returns what it says about itself. */
  async check(): Promise<{ host: string; version: string; id?: string }> {
    const info = await this.call<{ host: string; version: string; id?: string }>('GET', '/api/machine');
    this.status = { ...this.status, host: info.host, version: info.version, ...(info.id ? { id: info.id } : {}) };
    return info;
  }

  // ---- following its events ------------------------------------------------------------------------

  start() {
    this.closed = false;
    this.follow();
  }

  private setStatus(s: Partial<MachineStatus>) {
    const next = { ...this.status, ...s };
    if (JSON.stringify(next) === JSON.stringify(this.status)) return;
    this.status = next;
    this.emit('changed');
  }

  private async follow() {
    if (this.closed) return;
    let ep: Endpoint;
    try {
      ep = await this.endpoint();
    } catch (e) {
      this.setStatus({ state: 'offline', error: this.reason(e) });
      return this.later();
    }
    if (this.closed) return;
    // away: this server only listens to its news, so that is not looking at it.
    // It says who it is and that it takes projects handed to it, so that machine can offer to send them here.
    const ws = new WebSocket(socketUrl(ep, `/ws?away=1${this.link.announce(this.def)}`), { headers: { authorization: `Bearer ${this.def.token}` }, perMessageDeflate: false, handshakeTimeout: 15_000 });
    this.ws = ws;
    let error = '';
    // A socket that died without a word (the machine slept, the network changed) is ended, and the machine shows offline.
    watchControl(ws, () => (error ||= 'It stopped answering'));
    ws.on('open', async () => {
      try {
        const info = await this.check();
        const list = await this.call<{ sessions: SessionSummary[] }>('GET', '/api/sessions?limit=500');
        this.sessions = new Map(list.sessions.map((s) => [s.key, briefOf(s)]));
        this.retry = 0;
        this.clearRestart();
        this.setStatus({ state: 'online', error: undefined, restarting: undefined, host: info.host, version: info.version, ...(info.id ? { id: info.id } : {}), since: Date.now(), ...this.counts() });
        try {
          this.link.handler()?.back({ id: this.def.id, name: this.def.name });
        } catch {}
      } catch (e) {
        error = (e as Error).message;
        ws.close();
      }
    });
    ws.on('message', (raw) => {
      let e: any;
      try {
        e = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (e.t === 'sessions') {
        for (const s of (e.upsert ?? []) as SessionSummary[]) this.sessions.set(s.key, briefOf(s));
        for (const k of (e.remove ?? []) as string[]) this.sessions.delete(k);
        this.setStatus(this.counts());
      } else if (e.t === 'update') {
        const run = e.update?.running;
        this.phase = run?.phase;
        let share = typeof run?.share === 'number' ? run.share : run?.total ? (run.done ?? 0) / run.total : undefined;
        if (share !== undefined) share = Math.round(Math.max(0, Math.min(1, share)) * 100) / 100;
        this.setStatus({ update: run ? { phase: String(run.phase), ...(share !== undefined ? { share } : {}) } : undefined });
      } else if (e.t === 'sync-changed' && typeof e.link === 'string' && e.link && e.link.length <= 200) {
        // A project this machine keeps in sync with its copy there changed there: the hub looks at once (it checks the link is this machine's).
        this.emit('sync-changed', this.def.id, e.link);
      } else if (e.t === 'call' && typeof e.id === 'number' && typeof e.op === 'string') {
        void this.answer(ws, e.id, e.op, e.args);
      } else if (e.t === 'notify' && e.n && !e.n.machine) {
        // Its own sessions' notices (ones it passes on from its machines would point at the wrong one).
        this.emit('notify', { ...(e.n as NotifyEvent), machine: { id: this.def.id, name: this.def.name } });
      }
    });
    ws.on('error', (e) => (error ||= /server response: 401/.test(e.message) ? this.refusedWords() : this.reason(e)));
    ws.on('close', () => {
      if (this.ws === ws) this.ws = null;
      if (this.closed) return;
      // An update restarting it: it is back soon, which is not the same as not reachable.
      if (this.phase === 'restart') {
        this.clearRestart();
        this.restartTimer = setTimeout(() => {
          this.restartTimer = null;
          this.setStatus({ restarting: undefined });
        }, RESTART_WAIT);
        this.setStatus({ restarting: true });
      }
      this.phase = undefined;
      this.setStatus({ state: 'offline', error: error || 'The connection closed', waiting: 0, working: 0, finished: undefined, news: undefined, update: undefined });
      this.later();
    });
  }

  /** Answers a call of that machine (sent up its socket) with a reply frame. */
  private async answer(ws: WebSocket, id: number, op: string, args: unknown) {
    const h = this.link.handler();
    let frame: Record<string, unknown>;
    // Opening a stream for that machine, taking back what it was let to do and its asking to open this one are this module's own.
    if (!h && op !== 'dial' && op !== 'unlend' && op !== 'ask-lend') frame = { t: 'reply', id, ok: false, status: 501, error: 'This machine cannot do that' };
    else {
      try {
        let value: unknown;
        if (op === 'dial') value = await this.dial(args);
        else if (op === 'unlend') {
          this.link.unlend(this.def.id);
          value = {};
        } else if (op === 'ask-lend') {
          this.link.ask(this.def.id);
          value = {};
        } else value = await h!.call({ id: this.def.id, name: this.def.name }, op, args);
        frame = { t: 'reply', id, ok: true, value };
      } catch (e) {
        frame = { t: 'reply', id, ok: false, status: e instanceof HttpError ? e.status : 500, error: (e as Error)?.message ?? String(e) };
      }
    }
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(frame));
  }

  /**
   * That machine asked this one to open a stream to it (it wants to open this machine: machine-back.ts): a WebSocket to its
   * /ws/back/<stream>, joined to this machine's own server when the first bytes come. Only when this machine lets it.
   */
  private async dial(args: unknown): Promise<Record<string, never>> {
    if (this.def.via === 'back' || !this.link.lends(this.def)) throw new HttpError(403, 'It does not let this machine open it');
    const stream = String((args as { stream?: unknown } | null)?.stream ?? '');
    if (!/^[a-f0-9]{32}$/.test(stream)) throw new HttpError(400, 'stream: an id');
    if (this.dials.size + this.dialing >= MAX_STREAMS) throw new HttpError(429, 'That machine has the most connections open to this one that it may');
    this.dialing++;
    let ws: WebSocket;
    let end: () => void;
    try {
      const ep = await this.endpoint();
      // It may have stopped lending while this waited.
      if (!this.link.lends(this.def)) throw new HttpError(403, 'It does not let this machine open it');
      ws = new WebSocket(socketUrl(ep, `/ws/back/${stream}`), { headers: { authorization: `Bearer ${this.def.token}` }, perMessageDeflate: false, handshakeTimeout: 15_000 });
      // Listening from the start: what that machine sends right after the handshake may arrive with it.
      end = serveDialed(ws, localAddress(config.host, config.port), () => this.dials.delete(end));
      this.dials.add(end);
    } finally {
      this.dialing--;
    }
    try {
      await new Promise<void>((resolve, reject) => {
        ws.once('open', () => resolve());
        ws.once('error', (e) => reject(new HttpError(502, /server response: 401/.test(e.message) ? this.refusedWords() : this.reason(e))));
      });
    } catch (e) {
      end();
      throw e;
    }
    return {};
  }

  /** Ends the streams that other machine opened to this one (it may no longer). */
  closeDials() {
    for (const end of [...this.dials]) end();
    this.dials.clear();
  }

  /** Sends a frame up the open socket; false when there is none (it is told again once the socket is back). */
  tell(frame: unknown): boolean {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(frame));
      return true;
    } catch {
      return false;
    }
  }

  private counts() {
    return newsOf(this.sessions.values(), this.lookedAt());
  }

  /** You started or stopped looking at this machine: what is news there changes. */
  recount() {
    if (this.status.state === 'online') this.setStatus(this.counts());
  }

  private clearRestart() {
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = null;
  }

  /** Tries again: soon at first, then every minute. */
  private later() {
    if (this.closed || this.timer) return;
    const delay = Math.min(60_000, 3000 * 2 ** this.retry++);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.follow();
    }, delay);
  }

  /** Connects again now (after an edit, or when asked). */
  reconnect() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.retry = 0;
    const ws = this.ws;
    this.ws = null;
    ws?.removeAllListeners('close');
    ws?.terminate();
    this.setStatus({ state: 'connecting' });
    this.follow();
  }

  close() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.clearRestart();
    this.ws?.terminate();
    this.ws = null;
    this.tunnel?.stop();
    this.back?.stop();
    this.closeDials();
  }
}

function socketUrl(ep: Endpoint, p: string): string {
  if (ep.socketPath) return `ws+unix:${ep.socketPath}:${p}`;
  return `${ep.url.protocol === 'https:' ? 'wss' : 'ws'}://${ep.url.host}${ep.prefix}${p}`;
}

// Request headers passed on to the machine; the browser's cookies, origin and the like stay here. The
// machine compresses its answers itself (the routes here do not compress them again).
const PASS_REQUEST = new Set(['accept', 'accept-encoding', 'accept-language', 'content-type', 'content-length', 'range', 'if-range', 'if-none-match', 'if-modified-since', 'cache-control', 'user-agent']);
// Response headers not passed back: hop-by-hop ones, and cookies (of the other machine).
const DROP_RESPONSE = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-authenticate', 'trailer', 'set-cookie']);

export class Machines extends EventEmitter {
  private live = new Map<string, Machine>();
  private handler: CallHandler | null = null;
  /** What each machine's socket tells it about this server, and who answers what it asks. */
  private link: Link = {
    announce: (def) => `&from=${machineId(this.db)}&host=${encodeURIComponent(os.hostname())}&v=${encodeURIComponent(config.version)}&can=send,ask${this.lends(def) ? '&lend=1' : ''}`,
    handler: () => this.handler,
    clients: () => this.clients,
    lends: (def) => this.lends(def),
    unlend: (id) => this.unlend(id),
    asked: (id) => this.asked.get(id),
    ask: (id) => this.ask(id),
  };
  /** The machines that use this server (set once the server has made them). */
  private clients: ClientsSource | null = null;
  /** When you last looked at each machine, and this server ('' ): what finished since is news. */
  readonly looked: Looked;

  constructor(private db: DB) {
    super();
    let saved: Record<string, number> = {};
    try {
      saved = JSON.parse(kvGet(db, 'machines.looked') ?? '{}') ?? {};
    } catch {}
    this.looked = new Looked(saved, (kept) => kvSet(db, 'machines.looked', JSON.stringify(kept)));
    this.looked.ensure('');
    this.looked.on('change', (id: string) => {
      if (id === '') this.emit('self');
      else this.live.get(id)?.recount();
    });
  }

  /** Where the machines that use this server are kept: those that let it open them are `back` machines here. */
  useClients(c: ClientsSource) {
    this.clients = c;
    c.on('back', (ref: string, lend?: boolean) => this.clientBack(ref, !!lend));
    // A machine that is gone (its socket closed, or went silent): its machine here says so now, in words, not when its own sockets give up.
    c.on('gone', (ref: string) => {
      for (const m of this.live.values()) if (m.def.client === ref) m.reconnect();
    });
  }

  /** The machines of this list that asked this one to let them open it and wait for the answer (id → when): memory only, as an ask is a question for now. */
  private asked = new Map<string, number>();

  /** A machine of this list asked this one, over its socket, to let it open this machine: its person is told, once a minute at most. */
  private ask(id: string) {
    const def = this.defs().find((d) => d.id === id);
    if (!def || def.via === 'back') throw new HttpError(400, 'Only a machine that this one reaches can ask that');
    if (this.lends(def)) throw new HttpError(409, 'It lets this machine open it already');
    const before = this.asked.get(id);
    this.asked.set(id, Date.now());
    this.emit('changed');
    if (!before || Date.now() - before >= 60_000) this.emit('ask', { id, name: def.name });
  }

  /** The person said Not now to a machine's ask (`DELETE /api/machines/:id/ask`): it is forgotten here and the machine hears it. */
  notNow(id: string): { ok: true } {
    const m = this.get(id);
    if (this.asked.delete(id)) {
      this.emit('changed');
      m.tell({ t: 'ask-no' });
    }
    return { ok: true };
  }

  /** An ask is answered (the switch turned on or off) or void (the machine is gone). */
  private forgetAsk(id: string) {
    if (this.asked.delete(id)) this.emit('changed');
  }

  /** How long a machine that says it lends, and has no machine here, is given to ask for one before it is told to stop (ms). */
  unlendWait = 5_000;
  /** Those waiting, by client ref. */
  private unlendTimers = new Map<string, NodeJS.Timeout>();
  /** Machines (ids) whose lend-on is in flight here: an `unlend` meanwhile is the other machine's old news. */
  private lending = new Set<string>();

  /** This machine lets that one open it: it has the access token made here for it. */
  private lends(def: MachineDef): boolean {
    return !!def.lend && def.via !== 'back' && accessTokens(this.db).some((t) => t.id === def.lend!.tokenId);
  }

  private defs(): MachineDef[] {
    try {
      return JSON.parse(kvGet(this.db, 'machines') ?? '[]');
    } catch {
      return [];
    }
  }

  private save(list: MachineDef[]) {
    kvSet(this.db, 'machines', JSON.stringify(list));
  }

  /** Connects to every machine (at server start). */
  start() {
    try {
      killStaleTunnels();
    } catch {}
    for (const d of this.defs()) this.track(new Machine(d, this.link));
  }

  private track(m: Machine) {
    this.live.set(m.def.id, m);
    this.looked.ensure(m.def.id);
    m.lookedAt = () => this.looked.at(m.def.id);
    m.on('changed', () => this.emit('changed'));
    m.on('notify', (n: NotifyEvent) => this.emit('notify', n));
    // A project kept in sync with a copy on that machine changed there (the machine's id in this list, the link).
    m.on('sync-changed', (id: string, link: string) => this.emit('sync-changed', id, link));
    m.start();
  }

  list(): MachineView[] {
    return [...this.live.values()].map((m) => m.view());
  }

  /** The id of the machine of this list that is the machine that uses this one under `ref` (a `back` one, or one that says it is that machine). */
  machineFor(ref: string): string | undefined {
    const id = /^c:([a-f0-9]{8,32})$/.exec(ref)?.[1];
    const all = [...this.live.values()];
    return (all.find((m) => m.def.client === ref) ?? (id ? all.find((m) => m.status.id === id) : undefined))?.def.id;
  }

  /** Who answers the calls a machine of this list makes over its socket (the hub's, to send a project to this machine). */
  setCallHandler(h: CallHandler | null) {
    this.handler = h;
  }

  get(id: string): Machine {
    const m = this.live.get(id);
    if (!m) throw new HttpError(404, 'That machine is not in Settings → Machines');
    return m;
  }

  /** A machine from what the form sent, checked; `prev` keeps the token when none is given. */
  private parse(b: any, prev?: MachineDef): MachineDef {
    const name = String(b?.name ?? prev?.name ?? '')
      .trim()
      .slice(0, 40);
    if (!name) throw new HttpError(400, 'Give the machine a name');
    if (b?.via === 'back' || prev?.via === 'back') throw new HttpError(400, 'A machine that lets this one open it is added from there: turn on Let … open this machine in its Settings → Machines');
    // An edit may send only what changes.
    const via = (b?.via ?? prev?.via) === 'ssh' ? 'ssh' : 'url';
    const token = String(b?.token ?? '').trim() || prev?.token || '';
    if (!token.startsWith(TOKEN_PREFIX)) throw new HttpError(400, 'Paste an access token made on that machine (Settings → Machines → Access from other machines)');
    const id = prev?.id ?? this.newId(name);
    if (via === 'url') {
      let url: URL;
      try {
        url = new URL(String(b?.url ?? prev?.url ?? '').trim());
      } catch {
        throw new HttpError(400, 'Give its address, like http://10.0.0.5:8790');
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new HttpError(400, 'The address starts with http:// or https://');
      if (url.username || url.password) throw new HttpError(400, 'Leave the user and password out of the address: the access token is the sign-in');
      return { id, name, via, url: `${url.origin}${url.pathname.replace(/\/+$/, '')}`, token, ...(prev?.lend ? { lend: prev.lend } : {}) };
    }
    const ssh = String(b?.ssh ?? prev?.ssh ?? '').trim();
    // A host from ~/.ssh/config, host or user@host: nothing that ssh could take as an option.
    if (!/^[A-Za-z0-9_.@%:[\]-]{1,200}$/.test(ssh) || ssh.startsWith('-')) throw new HttpError(400, 'Give the SSH host, like gpu-box or chris@10.0.0.5');
    const port = Number(b?.port ?? prev?.port ?? DEFAULT_PORT) || DEFAULT_PORT;
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new HttpError(400, 'The port is a number from 1 to 65535');
    return { id, name, via, ssh, port, token, ...(prev?.lend ? { lend: prev.lend } : {}) };
  }

  /** A short id from the name, for the machine's pages (/m/<id>/). */
  private newId(name: string): string {
    const base =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24) || 'machine';
    // `projects` and `schedules` are the hub's own routes (/api/machines/projects/…), so no machine gets them.
    const taken = new Set([...this.defs().map((d) => d.id), 'projects', 'schedules', 'clients', 'back']);
    let id = base;
    for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
    return id;
  }

  /** Checks a machine answers before it is kept; a failed SSH tunnel is closed again. */
  private async tryOut(def: MachineDef): Promise<Machine> {
    const m = new Machine(def, this.link);
    try {
      await m.check();
      return m;
    } catch (e) {
      m.close();
      throw new HttpError(400, `Could not use ${def.name}: ${(e as Error).message}`);
    }
  }

  /**
   * A cloud box joins (server/cloud): reached at its address, or over SSH with the key and identity made for it; checked
   * before it is kept, as any machine is. Its name is made unique here.
   */
  async addBox(b: { name: string; via: 'url' | 'ssh'; url?: string; ssh?: string; port?: number; token: string; box: NonNullable<MachineDef['box']> }): Promise<MachineView> {
    if (!b.token.startsWith(TOKEN_PREFIX)) throw new HttpError(400, 'The box made no access token');
    const taken = new Set(this.defs().map((d) => d.name));
    let name = b.name.slice(0, 40);
    for (let i = 2; taken.has(name); i++) name = `${b.name.slice(0, 36)}-${i}`;
    const def: MachineDef = { id: this.newId(name), name, via: b.via, token: b.token, box: b.box, ...(b.via === 'url' ? { url: b.url!.replace(/\/+$/, '') } : { ssh: b.ssh!, port: b.port ?? DEFAULT_PORT }) };
    const m = await this.tryOut(def);
    this.save([...this.defs(), def]);
    this.track(m);
    this.emit('changed');
    return m.view();
  }

  async add(b: unknown): Promise<MachineView> {
    const def = this.parse(b);
    const m = await this.tryOut(def);
    this.save([...this.defs(), def]);
    this.track(m);
    this.emit('changed');
    return m.view();
  }

  async update(id: string, b: unknown): Promise<MachineView> {
    const prev = this.defs().find((d) => d.id === id);
    if (!prev) throw new HttpError(404, 'That machine is not in Settings → Machines');
    if (prev.via === 'back') return this.renameBack(prev, b);
    if (prev.box) return this.renameBox(prev, b);
    const def = this.parse(b, prev);
    const reach = (d: MachineDef) => JSON.stringify([d.via, d.url, d.ssh, d.port, d.token]);
    this.save(this.defs().map((d) => (d.id === id ? def : d)));
    const old = this.live.get(id);
    if (old && reach(def) === reach(prev)) {
      // A new name only.
      old.def = def;
      this.emit('changed');
      return old.view();
    }
    const m = await this.tryOut(def).catch((e) => {
      this.save(this.defs().map((d) => (d.id === id ? prev : d)));
      throw e;
    });
    old?.close();
    this.track(m);
    this.emit('changed');
    return m.view();
  }

  /** A machine that lets this one open it: only its name changes here (how it is reached is its own business). */
  private renameBack(prev: MachineDef, b: any): MachineView {
    const given = (v: unknown) => v !== undefined && v !== null && v !== '';
    if ((given(b?.via) && b.via !== 'back') || given(b?.url) || given(b?.ssh) || given(b?.port) || given(b?.token)) throw new HttpError(400, 'Only the name of a machine that lets this one open it can change here');
    const name = String(b?.name ?? prev.name)
      .trim()
      .slice(0, 40);
    if (!name) throw new HttpError(400, 'Give the machine a name');
    const def = { ...prev, name };
    this.save(this.defs().map((d) => (d.id === prev.id ? def : d)));
    const m = this.get(prev.id);
    m.def = def;
    this.emit('changed');
    return m.view();
  }

  /** A cloud box: only its name changes here (how it is reached is the box's own, and goes with it). */
  private renameBox(prev: MachineDef, b: any): MachineView {
    const name = String(b?.name ?? prev.name)
      .trim()
      .slice(0, 40);
    if (!name) throw new HttpError(400, 'Give the machine a name');
    const def = { ...prev, name };
    this.save(this.defs().map((d) => (d.id === prev.id ? def : d)));
    const m = this.get(prev.id);
    m.def = def;
    this.emit('changed');
    return m.view();
  }

  /** Takes a machine out of the list (nothing is told to it). */
  private drop(id: string) {
    const def = this.defs().find((d) => d.id === id);
    this.save(this.defs().filter((d) => d.id !== id));
    this.live.get(id)?.close();
    this.live.delete(id);
    this.looked.forget(id);
    this.asked.delete(id);
    // The access token made for it to open this machine goes with it.
    if (def?.lend) revokeAccessToken(this.db, def.lend.tokenId);
    this.emit('changed');
  }

  /**
   * Stops using a machine. One that lets this one open it is told to stop letting it (when it is connected; else it learns when it
   * connects next), and one this machine lets open it is told it is gone, so it takes this machine out of its list.
   */
  async remove(id: string) {
    const def = this.defs().find((d) => d.id === id);
    if (def?.lend) await this.live.get(id)?.call('DELETE', `/api/machines/back/${machineId(this.db)}`, 5_000).catch(() => {});
    this.drop(id);
    if (def?.via === 'back' && def.client && this.clients?.get(def.client)) void this.clients.call(def.client, 'unlend', {}, 15_000).catch(() => {});
  }

  // ---- machines that let this one open them (`back`) -------------------------------------------------

  /** The access token of a request, when it is one of a machine that uses this server (null: a browser's sign-in, or none). */
  private usedToken(bearer: string | null) {
    const used = bearer ? accessTokenOf(this.db, bearer) : null;
    if (!used) throw new HttpError(403, 'Only a machine that uses this one, with its access token, can do that');
    return used;
  }

  /**
   * `POST /api/machines/back`: a machine that uses this one (it is connected now, with the access token of the request) lets this
   * server open it with `token`, an access token it made for that. It must answer through the tunnel before it is kept.
   */
  async addBack(bearer: string | null, b: any): Promise<MachineView> {
    const used = this.usedToken(bearer);
    const id = String(b?.id ?? '');
    const ref = `c:${id}`;
    if (!/^[a-f0-9]{8,32}$/.test(id) || this.clients?.tokenOf(ref) !== used.id) throw new HttpError(403, 'That machine is not connected here with this access token');
    const token = String(b?.token ?? '').trim();
    if (!token.startsWith(TOKEN_PREFIX)) throw new HttpError(400, 'token: an access token made on that machine');
    // It is asking for a machine, so it is not one that was removed while it was away.
    clearTimeout(this.unlendTimers.get(ref));
    this.unlendTimers.delete(ref);
    const prev = this.defs().find((d) => d.via === 'back' && d.client === ref);
    const def: MachineDef = prev ? { ...prev, token, clientToken: used.id } : { id: this.newId(used.name.slice(0, 40)), name: used.name.trim().slice(0, 40) || 'Another machine', via: 'back', client: ref, token, clientToken: used.id };
    const m = await this.tryOut(def);
    if (m.status.id !== id) {
      m.close();
      throw new HttpError(400, `Could not use ${def.name}: it did not answer as the machine that connected`);
    }
    this.save(prev ? this.defs().map((d) => (d.id === prev.id ? def : d)) : [...this.defs(), def]);
    if (prev) {
      this.live.get(prev.id)?.close();
      this.live.delete(prev.id);
    }
    this.track(m);
    this.emit('changed');
    return m.view();
  }

  /** `DELETE /api/machines/back/:id`: that machine stops letting this one open it: it is taken out of the list. */
  removeBack(bearer: string | null, id: string): { ok: true } {
    const used = this.usedToken(bearer);
    const ref = `c:${id}`;
    const def = this.defs().find((d) => d.via === 'back' && d.client === ref);
    if (this.clients?.tokenOf(ref) !== used.id && !(def && def.clientToken === used.id)) throw new HttpError(403, 'That machine is not connected here with this access token');
    if (def) this.drop(def.id);
    return { ok: true };
  }

  /** A machine that uses this server connected: what it says about letting this one open it is set against what is kept here. */
  private clientBack(ref: string, lend: boolean) {
    const def = this.defs().find((d) => d.via === 'back' && d.client === ref);
    if (def && !lend) this.drop(def.id); // it stopped lending while away
    else if (!def && lend) this.unlendLater(ref); // it was removed here while it was away (or is turning lending on: it asks for a machine now)
    else if (def && lend) this.live.get(def.id)?.reconnect();
  }

  /** Tells a machine to stop lending after a wait, unless it has asked for a machine here by then (`POST /api/machines/back`). */
  private unlendLater(ref: string) {
    clearTimeout(this.unlendTimers.get(ref));
    const t = setTimeout(() => {
      this.unlendTimers.delete(ref);
      if (this.defs().some((d) => d.via === 'back' && d.client === ref) || !this.clients?.get(ref)?.lends) return;
      void this.clients.call(ref, 'unlend', {}, 15_000).catch(() => {});
    }, this.unlendWait);
    t.unref();
    this.unlendTimers.set(ref, t);
  }

  // ---- this machine lets another one open it ---------------------------------------------------------

  /** Turns on or off letting a machine of this list open this one (`PUT /api/machines/:id/lend`). */
  async setLend(id: string, on: boolean): Promise<MachineView> {
    const m = this.get(id);
    const def = m.def;
    if (def.via === 'back') throw new HttpError(400, 'That machine already lets this one open it: the switch is for the machines this one reaches');
    const saveDef = (d: MachineDef) => {
      this.save(this.defs().map((x) => (x.id === d.id ? d : x)));
      m.def = d;
    };
    if (!on) {
      await this.stopLending(m);
      this.forgetAsk(id);
      return m.view();
    }
    if (this.lends(def)) {
      this.forgetAsk(id);
      return m.view();
    }
    this.lending.add(id);
    try {
      await this.lendOn(m, saveDef);
      this.forgetAsk(id);
      return m.view();
    } finally {
      this.lending.delete(id);
    }
  }

  private async lendOn(m: Machine, saveDef: (d: MachineDef) => void): Promise<MachineView> {
    const def = m.def;
    const made = createAccessToken(this.db, `${def.name} (to open this machine)`);
    saveDef({ ...def, lend: { tokenId: made.id } });
    try {
      // It checks that it can open this machine, which takes a connection back: a minute at most.
      await m.call('POST', '/api/machines/back', 40_000, { id: machineId(this.db), token: made.token });
    } catch (e) {
      revokeAccessToken(this.db, made.id);
      const { lend: _l, ...rest } = def;
      saveDef(rest);
      m.closeDials();
      const status = (e as CallFailed).status;
      if (status === 404) throw new HttpError(409, `${def.name} runs Hydor ${m.status.version ?? 'an older version'}: update it there first`);
      throw new HttpError(502, (e as Error).message);
    }
    // What this machine tells it about itself has changed: it connects again to say so.
    m.reconnect();
    this.emit('changed');
    return m.view();
  }

  /**
   * This machine stops letting that one open it (the switch turned off, or its token revoked in the Access tokens list): the token
   * goes, every stream it opened to this machine is closed at once (its socket for news, its terminals, what a page has open),
   * the machine is told (when it can be; else it learns when this machine connects to it next) and this machine connects to it
   * again, saying so.
   */
  private async stopLending(m: Machine) {
    const was = m.def.lend;
    if (!was) return;
    revokeAccessToken(this.db, was.tokenId);
    const { lend: _l, ...rest } = m.def;
    this.save(this.defs().map((x) => (x.id === rest.id ? rest : x)));
    m.def = rest;
    m.closeDials();
    this.emit('changed');
    await m.call('DELETE', `/api/machines/back/${machineId(this.db)}`, 5_000).catch(() => {});
    m.reconnect();
    this.emit('changed');
  }

  /** `unlend`, asked by a machine over its socket: it no longer lets this one open it. */
  private unlend(id: string) {
    const def = this.defs().find((d) => d.id === id);
    // Turning lending on is in flight: this is about what was before it (the other machine had not heard yet), so it stands.
    if (!def?.lend || this.lending.has(id)) return;
    revokeAccessToken(this.db, def.lend.tokenId);
    const { lend: _l, ...rest } = def;
    this.save(this.defs().map((d) => (d.id === id ? rest : d)));
    const m = this.live.get(id);
    if (m) {
      m.def = rest;
      m.closeDials();
    }
    this.emit('changed');
  }

  /** An access token was revoked in the list: a machine that was let open this one with it is let no more, as if the switch were turned off. */
  tokensChanged() {
    for (const m of this.live.values()) if (m.def.lend && !this.lends(m.def)) void this.stopLending(m);
    this.emit('changed');
  }

  reconnect(id: string) {
    this.get(id).reconnect();
  }

  shutdown() {
    try {
      this.looked.flush();
    } catch {}
    for (const m of this.live.values()) m.close();
  }

  // ---- forwarding the app's calls ------------------------------------------------------------------

  /** Forwards one HTTP request (path and query after /m/<id>) to the machine; streams both ways. */
  async forward(req: FastifyRequest, reply: FastifyReply, id: string, rest: string) {
    const m = this.get(id);
    // Some routes here need no sign-in (signed file views, guest links): a '..' could turn one into
    // another path on the way (a proxy in front of the machine decodes and resolves them), so none pass,
    // encoded or not.
    let path: string;
    try {
      path = decodeURIComponent(rest.split('?')[0]);
    } catch {
      return reply.code(400).send({ error: 'Bad path' });
    }
    if (/(^|[/\\])\.{1,2}([/\\]|$)/.test(path) || path.includes('\\')) return reply.code(400).send({ error: 'Bad path' });
    const headers: http.OutgoingHttpHeaders = {};
    for (const [k, v] of Object.entries(req.headers)) if (PASS_REQUEST.has(k) && v != null) headers[k] = v;
    let up: http.ClientRequest;
    try {
      up = await m.request(req.method, rest, headers);
    } catch (e) {
      return reply.code(502).send({ error: `${m.def.name} is not reachable: ${m.reason(e)}` });
    }
    return new Promise<void>((resolve) => {
      up.on('response', (r) => {
        if (r.statusCode === 401) {
          r.resume();
          reply.code(502).send({ error: m.def.via === 'back' ? `${m.def.name}: ${REFUSED}` : `${m.def.name} refused this app's access token: make a new one there and update it in Settings → Machines` });
          return resolve();
        }
        reply.code(r.statusCode ?? 502);
        for (const [k, v] of Object.entries(r.headers)) if (!DROP_RESPONSE.has(k) && v != null) reply.header(k, v);
        reply.send(r);
        resolve();
      });
      up.on('error', (e) => {
        if (!reply.sent) reply.code(502).send({ error: `${m.def.name} is not reachable: ${m.reason(e)}` });
        resolve();
      });
      // The body as it came (the routes here leave it unparsed).
      const body = req.body as Readable | undefined;
      if (body && typeof body.pipe === 'function') body.pipe(up);
      else up.end();
      // The browser went away before the answer was through.
      reply.raw.on('close', () => {
        if (!reply.raw.writableFinished) up.destroy();
      });
    });
  }

  /** Joins a browser's socket to the same socket on the machine. */
  relay(client: WebSocket, id: string, rest: string) {
    let m: Machine;
    try {
      m = this.get(id);
    } catch {
      return client.close(1008, 'Unknown machine');
    }
    const queued: [WebSocket.RawData, boolean][] = [];
    let up: WebSocket | null = null;
    let done = false;
    // A page's main socket to a machine is looking at it (not a terminal's; and the page's own server socket for news is `away`).
    const stopLooking = rest.split('?')[0] === '/ws' ? this.looked.enter(id) : null;
    const end = (code = 1011, why = '') => {
      if (done) return;
      done = true;
      stopLooking?.();
      if (client.readyState === WebSocket.OPEN || client.readyState === WebSocket.CONNECTING) client.close(code, why.slice(0, 60));
      up?.terminate();
    };
    client.on('message', (d, binary) => {
      if (up?.readyState === WebSocket.OPEN) up.send(d, { binary });
      else queued.push([d, binary]);
    });
    client.on('close', () => end());
    client.on('error', () => end());
    m.endpoint()
      .then((ep) => {
        if (done) return;
        up = new WebSocket(socketUrl(ep, rest), { headers: { authorization: `Bearer ${m.def.token}` }, perMessageDeflate: false, handshakeTimeout: 15_000 });
        up.on('open', () => {
          for (const [d, binary] of queued.splice(0)) up!.send(d, { binary });
        });
        up.on('message', (d, binary) => {
          if (client.readyState === WebSocket.OPEN) client.send(d, { binary });
        });
        up.on('close', (code, why) => end(code >= 3000 || (code >= 1000 && code <= 1003) || (code >= 1007 && code <= 1014) ? code : 1011, String(why)));
        up.on('error', (e) => end(1011, `${m.def.name}: ${m.reason(e)}`));
      })
      .catch((e) => end(1011, `${m.def.name}: ${m.reason(e)}`));
  }
}
