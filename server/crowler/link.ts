// The way to Crowler, another app: a search over what is on this computer, whose model for search by meaning any app here
// may use (its guide for app makers, docs/apps.md). While it runs, a file in its folder says at which port; with the word
// in it an app asks once for a key of its own, and every other request carries that key. An app sees only what it handed
// in itself. The person sees each app in Crowler's settings and can shut it out there.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../config.ts';
import { kvGet, kvSet, type DB } from '../db.ts';

/** What connect.json says. */
interface Door {
  port: number;
  word: string;
  pid: number;
}

interface Answer {
  status: number;
  ok: boolean;
  body: unknown;
}

/** Crowler's folder on this system (HYDOR_CROWLER_DIR: another, for tests and trials). */
export function crowlerDir(): string {
  const home = os.homedir();
  if (process.env.HYDOR_CROWLER_DIR) return process.env.HYDOR_CROWLER_DIR;
  if (process.platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Crowler');
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Crowler');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'Crowler');
}

/** Where it listens now; null when it does not run (a file left by one that went off without warning counts for nothing). */
function door(): Door | null {
  try {
    const file = path.join(crowlerDir(), 'connect.json');
    const st = fs.statSync(file);
    // Written by someone else, or open to others: not a file to trust with what is searched here.
    if (process.getuid && (st.uid !== process.getuid() || st.mode & 0o022)) return null;
    const d = JSON.parse(fs.readFileSync(file, 'utf8')) as Door;
    if (!Number.isInteger(d.port) || d.port < 1 || d.port > 65535 || typeof d.word !== 'string' || !Number.isInteger(d.pid)) return null;
    process.kill(d.pid, 0);
    return d;
  } catch {
    return null;
  }
}

/**
 * Hydor's name there, and that no text of it may leave this computer: should the person have Crowler use a model on a
 * server, it gives Hydor's to none. A copy with a data folder of its own (DATA_DIR) is an app of its own: under one name
 * they would throw out each other's things.
 */
export function ourName(): { id: string; name: string; local: true } {
  if (!process.env.DATA_DIR) return { id: 'hydor', name: 'Hydor', local: true };
  return { id: `hydor-${crypto.createHash('sha256').update(path.resolve(config.dataDir)).digest('hex').slice(0, 8)}`, name: `Hydor (${path.basename(config.dataDir)})`.slice(0, 60), local: true };
}

const KEY = 'crowler.key';

export class Link {
  private connecting: Promise<boolean> | null = null;
  /** The person shut Hydor out in Crowler's settings: it is not asked again before the next start, or until they turn it on here. */
  out = false;

  /** `anew`: Crowler knows Hydor for the first time, or lost what it had: everything is handed in again. */
  constructor(
    private db: DB,
    private anew: () => void,
  ) {}

  /** What Crowler answers; null when it is not here, does not let Hydor in, or cannot do it now. */
  async ask<T>(method: 'GET' | 'POST', to: string, body?: unknown, timeoutMs = 5000): Promise<T | null> {
    const r = await this.answer(method, to, body, timeoutMs);
    return r?.ok ? (r.body as T) : null;
  }

  /** The same with its status, for who must tell what Crowler cannot take (400) from what it cannot do now; null when it does not answer. */
  async answer(method: 'GET' | 'POST', to: string, body?: unknown, timeoutMs = 5000): Promise<Answer | null> {
    if (this.out) return null;
    const until = Date.now() + timeoutMs;
    // A second try: Crowler does not know the key any more, or started again just now (at another port).
    for (let again = 0; again < 2 && Date.now() < until; again++) {
      if (!kvGet(this.db, KEY) && !(await this.connect())) return null;
      const at = door();
      if (!at) return null;
      const r = await this.send(at, method, to, kvGet(this.db, KEY)!, body, until - Date.now());
      if (r?.status === 401) kvSet(this.db, KEY, '');
      else if (r) return r;
    }
    return null;
  }

  /** Asks for a key with the word; false when that cannot be now. */
  private connect(): Promise<boolean> {
    return (this.connecting ??= (async () => {
      const at = door();
      const r = at && (await this.send(at, 'POST', '/v1/apps/connect', at.word, ourName(), 5000));
      if (r?.status === 403) this.out = true;
      const key = r?.ok ? (r.body as { key?: unknown }).key : null;
      if (typeof key !== 'string' || !key) return false;
      kvSet(this.db, KEY, key);
      this.anew();
      return true;
    })().finally(() => (this.connecting = null)));
  }

  private async send(at: Door, method: string, to: string, key: string, body: unknown, timeoutMs: number): Promise<Answer | null> {
    try {
      const r = await fetch(`http://127.0.0.1:${at.port}${to}`, {
        method,
        headers: { authorization: `Bearer ${key}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
        redirect: 'error',
      });
      return { status: r.status, ok: r.ok, body: await r.json().catch(() => null) };
    } catch {
      return null;
    }
  }

  /** Leaves: Crowler forgets Hydor and all it handed in. */
  async leave() {
    if (!kvGet(this.db, KEY)) return;
    const at = door();
    const gone = at && (await this.send(at, 'DELETE', `/v1/apps/${ourName().id}`, kvGet(this.db, KEY)!, undefined, 5000));
    // Not reached: Crowler forgets an app that does not come any more by itself.
    if (gone) kvSet(this.db, KEY, '');
  }
}
