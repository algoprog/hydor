// A stand-in for the Grayling engine host, for the tests of word suggestions' server: a socket in a scratch GRAYLING_HOME that
// speaks the protocol (the engine's docs/protocol.md, newline-delimited JSON) and answers as a test says. It keeps every frame
// it received, what each connection claimed and watched, and can ask a connection for its texts as a learning run would.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { paths } from 'grayling/node';

export type Frame = Record<string, any>;
export type Reply = Frame | { error: { code: string; message: string } } | 'ignore' | void;

export const counts = (n = 0): Frame => ({ shown: n, taken: n, typed_through: n, wrong: n, saved: n, typed_chars: n, mid_shown: n, mid_taken: n, mid_through: n, mid_wrong: n, mid_saved: n, fix_shown: n, fix_taken: n, fix_kept: n });

export const defaultStatus = (engine: string): Frame => ({
  state: 'ready',
  llm: { state: 'off', detail: 'Starts when you type' },
  model: { kind: 'base' },
  training: { state: 'idle' },
  usage: { since: 1, total: counts(), today: counts(), week: counts() },
  thresholds: { judged: 0, needed: 400, fitted: false },
  kept: 0,
  engine,
});

export const defaultSettings = (): Frame => ({ llm: 'auto', quant: 'q8', threads: 0, personalise: true, schedule: 'nightly', user_weight: 4, train_threads: 0, train_gpu: true });

export class Conn {
  frames: Frame[] = [];
  hello: Frame | null = null;
  watching: string[] = [];
  claims: Frame[] = [];
  provider: Frame | null = null;
  private buf = '';
  private waiting = new Map<string, (f: Frame) => void>();
  constructor(
    readonly host: FakeHost,
    readonly socket: net.Socket,
  ) {
    socket.on('data', (d) => {
      this.buf += d.toString('utf8');
      let i: number;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i);
        this.buf = this.buf.slice(i + 1);
        void this.line(line);
      }
    });
    socket.on('error', () => {});
    socket.on('close', () => host.conns.delete(this));
  }
  send(o: Frame) {
    if (!this.socket.destroyed) this.socket.write(JSON.stringify(o) + '\n');
  }
  destroy() {
    this.socket.destroy();
  }
  /** Asks this connection for its texts as a learning run does; what it answered. */
  askTexts(file: string, o: { since?: number; until?: number; fresh_since?: number } = {}): Promise<Frame> {
    const ref = `r${Math.random().toString(36).slice(2)}`;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('the texts were not answered')), 5000);
      this.waiting.set(ref, (f) => (clearTimeout(t), resolve(f)));
      this.send({ event: 'texts', ref, file, since: o.since ?? 0, until: o.until ?? Date.now(), fresh_since: o.fresh_since ?? 0 });
    });
  }
  private async line(line: string) {
    let f: Frame;
    try {
      f = JSON.parse(line);
    } catch {
      return;
    }
    this.frames.push(f);
    this.host.received.push(f);
    if (f.op === 'texts') {
      this.waiting.get(f.ref)?.(f);
      this.waiting.delete(f.ref);
      return this.send({ id: f.id, ok: true });
    }
    const r = await this.host.answer(f, this);
    if (r === 'ignore') return;
    if (r && 'error' in r) return this.send({ id: f.id, error: r.error });
    this.send({ id: f.id, ...(r ?? { ok: true }) });
  }
}

export class FakeHost {
  conns = new Set<Conn>();
  received: Frame[] = [];
  engine = '0.1.0';
  pid = process.pid;
  settings: Frame = defaultSettings();
  status: Frame;
  /** What each op answers, when a test replaces the default. */
  handlers = new Map<string, (f: Frame, c: Conn) => Reply | Promise<Reply>>();
  /** Answers a correct (default: nothing to fix). */
  correct: (f: Frame) => Reply | Promise<Reply> = () => ({ none: 'nothing to fix' });
  /** Answers a suggest (default: a word). */
  suggest: (f: Frame) => Reply | Promise<Reply> = (f) => ({ word: 'ing', next: ' the', conf: 0.7, conf_next: 0.6, theta: 0.4, show: true, show_next: true, plan: 'slm', lang: 'eng_Latn', model: 'base', ms: { total: 12 }, ...(f.text?.includes('fixme') ? { fix: { back: 5, typed: 'teh', word: 'the', conf: 0.9 } } : {}) });
  private server: net.Server | null = null;
  readonly socketPath: string;

  constructor(readonly home: string) {
    const s = paths({ home }).socket;
    if (s.kind !== 'unix') throw new Error('unix sockets only');
    this.socketPath = s.path;
    this.status = defaultStatus(this.engine);
  }

  static async start(home: string): Promise<FakeHost> {
    const h = new FakeHost(home);
    await h.listen();
    return h;
  }

  listen(): Promise<void> {
    fs.mkdirSync(path.dirname(this.socketPath), { recursive: true, mode: 0o700 });
    fs.rmSync(this.socketPath, { force: true });
    this.server = net.createServer((s) => this.conns.add(new Conn(this, s)));
    return new Promise((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(this.socketPath, resolve);
    });
  }

  /** Ends: the connections are dropped, the socket is gone. */
  async stop(): Promise<void> {
    for (const c of [...this.conns]) c.destroy();
    const s = this.server;
    this.server = null;
    if (s) await new Promise<void>((r) => s.close(() => r()));
    fs.rmSync(this.socketPath, { force: true });
  }

  frames(op: string): Frame[] {
    return this.received.filter((f) => f.op === op);
  }

  state(): Frame {
    return { settings: this.settings, status: this.status };
  }

  /** Tells whoever watches the state. */
  push() {
    for (const c of this.conns) if (c.watching.includes('state')) c.send({ event: 'state', ...this.state() });
  }

  /** The programs claimed by every connection. */
  claimed(): Frame[] {
    return [...this.conns].flatMap((c) => c.claims);
  }

  async answer(f: Frame, c: Conn): Promise<Reply> {
    if (f.op === 'hello') {
      c.hello = f;
      return { protocol: 1, engine: this.engine, pid: this.pid };
    }
    const h = this.handlers.get(f.op);
    if (h) return h(f, c);
    switch (f.op) {
      case 'state':
      case 'warm':
      case 'usage.reset':
      case 'kept.forget':
        return this.state();
      case 'set': {
        const bad = Object.keys(f.settings ?? {}).find((k) => !(k in this.settings));
        if (bad) return { error: { code: 'bad', message: `${bad}: not a setting` } };
        this.settings = { ...this.settings, ...f.settings };
        return this.state();
      }
      case 'learn':
        return this.state();
      case 'suggest':
        return this.suggest(f);
      case 'correct':
        return this.correct(f);
      case 'usage':
        return { usage: this.status.usage, thresholds: this.status.thresholds };
      case 'keep':
        this.status = { ...this.status, kept: (this.status.kept ?? 0) + 1 };
        return { kept: this.status.kept };
      case 'watch':
        c.watching = f.events ?? [];
        return { ok: true };
      case 'claim':
        c.claims = f.apps ?? [];
        return { ok: true };
      case 'provide':
        c.provider = f.on ? f : null;
        return { ok: true };
      case 'adopt':
        return { adopted: Object.keys(f).filter((k) => !['id', 'op'].includes(k)) };
      case 'info':
        return { pid: this.pid, engine: this.engine, data: this.home, cache: `${this.home}/cache`, log: `${this.home}/host.log`, clients: [...this.conns].map((x) => ({ client: x.hello?.client ?? '', instance: x.hello?.instance ?? '', version: x.hello?.version ?? '', since: 1 })) };
      default:
        return { ok: true };
    }
  }
}
