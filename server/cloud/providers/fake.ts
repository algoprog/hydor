// A provider that behaves like the real ones without a cloud: boxes start (slowly when asked), become ready at an
// address, run commands, stop, are listed by their owner tag, and fail where a test says. Its boxes are kept in a file
// in the data folder, so boxes left over across a restart can be found and removed as real ones are. A box's commands run
// with bash on this computer, in a home folder of its own; a test gives the address of a stand-in Hydor, and with
// HYDOR_CLOUD_FAKE=local (the screenshots' demo) a box is a real Hydor from this checkout's build, on a port of its own.
// Never used unless a test sets it or HYDOR_CLOUD_FAKE is set.
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CloudSize } from '../../../shared/cloud.ts';
import { config } from '../../config.ts';
import { tokenOf } from '../setup.ts';
import { ProviderError, type BoxHandle, type CloudProvider, type ExecResult, type Keys, type Ready, type Say, type StartSpec } from '../types.ts';

export const FAKE_KEY = 'FAKE_CLOUD_KEY';

interface FakeBox {
  id: string;
  owner: string;
  box: string;
  size: string;
  createdAt: number;
  removed?: number;
  pid?: number;
  url?: string;
}

export interface FakeOptions {
  /** Its own folder (the data folder's cloud/fake). */
  dir?: string;
  /** How long making a box and getting it ready take (ms): a slow start. */
  createMs?: number;
  readyMs?: number;
  /** Fail there, with these words. */
  failCreate?: string;
  failPrepare?: string;
  failRemove?: string;
  /** The stand-in Hydor a box answers as (a test's server), and the token made there. */
  address?: (box: { id: string; home: string }) => Promise<{ url: string; token: string }>;
  /** Each box is a real Hydor from this checkout's build (the demo). */
  local?: boolean;
  /** Its key is "in the vault" without one (the demo). */
  keyless?: boolean;
}

const sizes: CloudSize[] = [
  { id: 'small', label: '2 vCPU · 4 GB', cpus: 2, memoryGb: 4, usdPerHour: 0.01 },
  { id: 'large', label: '8 vCPU · 32 GB', cpus: 8, memoryGb: 32, usdPerHour: 0.12 },
  { id: 'gpu', label: 'T4 GPU · 4 vCPU · 16 GB', cpus: 4, memoryGb: 16, gpu: 'T4', usdPerHour: 0.59 },
];

const wait = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

export class FakeProvider implements CloudProvider {
  readonly id = 'fake' as const;
  readonly name = 'Test cloud';
  readonly about = 'A stand-in provider for tests and demos: no real machine is made';
  readonly keyNames: string[];
  readonly billing = 'second' as const;
  readonly steps = ['create', 'install', 'join', 'send', 'session'] as ('create' | 'install' | 'join' | 'send' | 'session')[];
  readonly dir: string;
  /** What each call was asked, in order (for the tests). */
  readonly calls: { op: string; id?: string; script?: string }[] = [];
  private children = new Map<string, ChildProcess>();

  constructor(public o: FakeOptions = {}) {
    this.dir = o.dir ?? path.join(config.dataDir, 'cloud', 'fake');
    this.keyNames = o.keyless ? [] : [FAKE_KEY];
    // A demo's boxes go with the app: nothing would remove them later, as the demo's own folder goes too.
    if (o.local) process.once('exit', () => this.running().forEach((b) => this.stopLocal(b)));
  }

  private file() {
    return path.join(this.dir, 'boxes.json');
  }
  boxes(): FakeBox[] {
    try {
      return JSON.parse(fs.readFileSync(this.file(), 'utf8'));
    } catch {
      return [];
    }
  }
  private save(list: FakeBox[]) {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.file(), JSON.stringify(list, null, 1));
  }
  /** The boxes that run now. */
  running(): FakeBox[] {
    return this.boxes().filter((b) => !b.removed);
  }
  home(id: string) {
    return path.join(this.dir, id, 'home');
  }

  private check(keys: Keys) {
    if (!this.o.keyless && !keys[FAKE_KEY]) throw new ProviderError('There is no key for the test cloud in the vault', 401, true);
    if (!this.o.keyless && keys[FAKE_KEY] === 'refused') throw new ProviderError('The test cloud refused the key', 401, true);
  }

  async sizes(keys: Keys): Promise<CloudSize[]> {
    this.check(keys);
    return sizes;
  }

  async create(keys: Keys, spec: StartSpec, say: Say): Promise<BoxHandle> {
    this.check(keys);
    this.calls.push({ op: 'create', script: spec.size.id });
    say('create', `Making a ${spec.size.id} box`);
    await wait(this.o.createMs ?? 0);
    if (this.o.failCreate) throw new ProviderError(this.o.failCreate);
    const id = `fk-${crypto.randomBytes(4).toString('hex')}`;
    fs.mkdirSync(this.home(id), { recursive: true });
    this.save([...this.boxes(), { id, owner: spec.owner, box: spec.box, size: spec.size.id, createdAt: Date.now() }]);
    return { providerId: id };
  }

  async prepare(keys: Keys, spec: StartSpec, handle: BoxHandle, say: Say): Promise<Ready> {
    this.check(keys);
    this.calls.push({ op: 'prepare', id: handle.providerId });
    say('install', 'Installing Hydor (a stand-in)');
    await wait(this.o.readyMs ?? 0);
    if (this.o.failPrepare) throw new ProviderError(this.o.failPrepare);
    const b = this.boxes().find((x) => x.id === handle.providerId);
    if (!b || b.removed) throw new ProviderError('The box is gone');
    const home = this.home(b.id);
    if (this.o.local) {
      const { url, token } = await this.startLocal(b.id, spec.name);
      return { address: { via: 'url', url }, token, home };
    }
    if (!this.o.address) throw new ProviderError('The test cloud has no Hydor to answer for its boxes');
    const a = await this.o.address({ id: b.id, home });
    return { address: { via: 'url', url: a.url }, token: a.token, home };
  }

  async exec(keys: Keys, _spec: StartSpec, handle: BoxHandle, script: string, o: { stdin?: Buffer; timeoutMs?: number } = {}): Promise<ExecResult> {
    this.check(keys);
    this.calls.push({ op: 'exec', id: handle.providerId, script });
    const b = this.boxes().find((x) => x.id === handle.providerId);
    if (!b || b.removed) throw new ProviderError('The box is gone');
    return runBash(script, this.home(b.id), o);
  }

  async remove(keys: Keys, handle: BoxHandle): Promise<void> {
    this.check(keys);
    this.calls.push({ op: 'remove', id: handle.providerId });
    if (this.o.failRemove) throw new ProviderError(this.o.failRemove);
    const list = this.boxes();
    const b = list.find((x) => x.id === handle.providerId);
    if (!b || b.removed) return;
    b.removed = Date.now();
    this.save(list);
    this.stopLocal(b);
  }

  async list(keys: Keys, owner: string) {
    this.check(keys);
    this.calls.push({ op: 'list' });
    return this.running()
      .filter((b) => b.owner === owner)
      .map((b) => ({ providerId: b.id, box: b.box }));
  }

  // ---- a real Hydor for each box (the demo) --------------------------------------------------------------------------

  private async startLocal(id: string, name: string): Promise<{ url: string; token: string }> {
    const root = this.home(id);
    const port = await freePort();
    const env = {
      PATH: process.env.PATH ?? '/usr/bin:/bin',
      HOME: root,
      DATA_DIR: path.join(root, '.hydor-data'),
      CLAUDE_CONFIG_DIR: path.join(root, '.claude'),
      CODEX_HOME: path.join(root, '.codex'),
      HOST: '127.0.0.1',
      PORT: String(port),
      CUDA_VISIBLE_DEVICES: '',
      HYDOR_CLOUD_FAKE: '',
      // The agents' programs this app uses, as a real box installs its own (the demo's stand-ins, never another sign-in).
      ...(process.env.CLAUDE_BIN ? { CLAUDE_BIN: process.env.CLAUDE_BIN } : {}),
      ...(process.env.CODEX_BIN ? { CODEX_BIN: process.env.CODEX_BIN } : {}),
    };
    const here = path.dirname(fileURLToPath(import.meta.url));
    const token = await new Promise<string>((resolve, reject) => {
      const c = spawn(process.execPath, [path.join(here, 'cli.js'), 'access-token', name], { env, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      c.stdout!.on('data', (d) => (out += d));
      c.on('error', reject);
      c.on('close', () => {
        try {
          resolve(tokenOf(out));
        } catch (e) {
          reject(e);
        }
      });
    });
    const child = spawn(process.execPath, [path.join(here, 'index.js')], { env, stdio: 'ignore', detached: true });
    child.unref();
    this.children.set(id, child);
    const url = `http://127.0.0.1:${port}`;
    const list = this.boxes();
    const b = list.find((x) => x.id === id);
    if (b) Object.assign(b, { pid: child.pid, url });
    this.save(list);
    for (let i = 0; i < 120; i++) {
      const ok = await fetch(`${url}/api/health`).then((r) => r.ok, () => false);
      if (ok) return { url, token };
      await wait(500);
    }
    throw new ProviderError('The demo box’s Hydor did not start');
  }

  /** Stops a box's Hydor, and the runners its sessions run in (detached, to outlive a restart: on a real box they go with it). */
  private stopLocal(b: FakeBox) {
    const child = this.children.get(b.id);
    this.children.delete(b.id);
    const home = this.home(b.id);
    // Only a process of this box (its HOME is the box's): a pid kept from an earlier run may be another program's by now.
    const ours = (pid: number) => {
      try {
        return fs.readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0').includes(`HOME=${home}`);
      } catch {
        return false;
      }
    };
    const stop = (pid: unknown, group = false) => {
      if (typeof pid !== 'number' || pid <= 1 || !ours(pid)) return;
      try {
        process.kill(group ? -pid : pid, 'SIGTERM');
      } catch {
        if (group) stop(pid);
      }
    };
    stop(child?.pid ?? b.pid, true);
    const runs = path.join(home, '.hydor-data', 'runs');
    let dirs: string[] = [];
    try {
      dirs = fs.readdirSync(runs);
    } catch {}
    for (const d of dirs) {
      try {
        const s = JSON.parse(fs.readFileSync(path.join(runs, d, 'state.json'), 'utf8'));
        stop(s.childPid);
        stop(s.runnerPid);
      } catch {}
    }
  }
}

/** Runs a script with bash in a box's home folder, as a box would. */
export function runBash(script: string, home: string, o: { stdin?: Buffer; timeoutMs?: number } = {}): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const env = { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home, GIT_CONFIG_NOSYSTEM: '1', LANG: 'C.UTF-8' };
    const c = spawn('bash', ['-c', script], { cwd: home, env, stdio: [o.stdin ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    c.stdout!.setEncoding('utf8').on('data', (d: string) => (out += d));
    c.stderr!.setEncoding('utf8').on('data', (d: string) => (err += d));
    c.stdin?.on('error', () => {});
    if (o.stdin) c.stdin!.end(o.stdin);
    const timer = setTimeout(() => c.kill('SIGKILL'), o.timeoutMs ?? 300_000);
    c.on('error', (e) => (clearTimeout(timer), reject(e)));
    c.on('close', (code) => (clearTimeout(timer), resolve({ code: code ?? 1, out, err })));
  });
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(p));
    });
  });
}
