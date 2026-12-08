// E2B, through its official JavaScript SDK (the `e2b` package, MIT, pinned at 2.55.0: the last that runs on Node.js
// 22.12, which Hydor supports): an agent sandbox started from a template that has Hydor installed. The template is built
// once per Hydor version and size by E2B itself (from install.sh, with the size's vCPUs and memory, which are the
// template's), so a box then starts in about a second. Hydor runs as a background command listening on all addresses,
// and this server reaches it at E2B's address for its port, with an access token made there. E2B bills by the second
// (https://e2b.dev/pricing, December 2026) and ends a sandbox after 24 hours at most (one hour on its free plan). The SDK
// is loaded only when E2B is used.
import crypto from 'node:crypto';
import type { CloudSize } from '../../../shared/cloud.ts';
import { BOX_PORT, oneLine, q, rootInstall, serveCommand, tokenCommand, tokenOf, waitHealth } from '../setup.ts';
import { ProviderError, type BoxHandle, type CloudProvider, type ExecResult, type Keys, type Ready, type Say, type StartSpec } from '../types.ts';

export const E2B_KEY = 'E2B_API_KEY';
export const E2B_IMAGE = 'node:22-bookworm';
const DAY = 24 * 3_600_000;
const HOUR = 3_600_000;

/** E2B's prices in dollars a second: a vCPU, and a GiB of memory. */
export const E2B_RATES = { vcpu: 0.000014, gib: 0.0000045 };

const SHAPES: { id: string; cpus: number; gib: number }[] = [
  { id: '2x4', cpus: 2, gib: 4 },
  { id: '4x8', cpus: 4, gib: 8 },
  { id: '8x8', cpus: 8, gib: 8 },
];

export function e2bSizes(): CloudSize[] {
  return SHAPES.map((s) => ({ id: s.id, label: `${s.cpus} vCPU · ${s.gib} GB`, cpus: s.cpus, memoryGb: s.gib, usdPerHour: Math.round((s.cpus * E2B_RATES.vcpu + s.gib * E2B_RATES.gib) * 3600 * 1e6) / 1e6 }));
}

/** The template a size's boxes start from, one per Hydor version: hydor-0-128-0-2x4. */
export const templateName = (version: string, size: string) => `hydor-${version.replace(/[^0-9a-z]+/gi, '-').toLowerCase()}-${size}`;

// What this adapter uses of the SDK, so the tests can stand in for it.
export interface E2BSandbox {
  readonly sandboxId: string;
  getHost(port: number): string;
  commands: { run(cmd: string, opts?: Record<string, unknown>): Promise<unknown> };
  files: { write(path: string, data: string | ArrayBuffer): Promise<unknown> };
}
/** Template() is a first stage that takes the base image; the builder it gives takes the rest. */
export interface E2BTemplateStart {
  fromImage(image: string): E2BTemplateBuilder;
}
export interface E2BTemplateBuilder {
  setUser(user: string): E2BTemplateBuilder;
  runCmd(cmd: string, opts?: { user?: string }): E2BTemplateBuilder;
}
export interface E2BSdk {
  Sandbox: {
    create(template: string, opts: Record<string, unknown>): Promise<E2BSandbox>;
    connect(id: string, opts: Record<string, unknown>): Promise<E2BSandbox>;
    kill(id: string, opts: Record<string, unknown>): Promise<boolean>;
    list(opts: Record<string, unknown>): { hasNext: boolean; nextItems(): Promise<{ sandboxId: string; metadata?: Record<string, string> }[]> };
  };
  Template: (() => E2BTemplateStart) & {
    exists(name: string, opts: Record<string, unknown>): Promise<boolean>;
    build(t: E2BTemplateBuilder, name: string, opts: Record<string, unknown>): Promise<unknown>;
  };
}

const loadSdk = async (): Promise<E2BSdk> => (await import('e2b')) as unknown as E2BSdk;

const words = (e: unknown) => String((e as Error)?.message ?? e).replace(/\s+/g, ' ').slice(0, 300);

/** A command's result, also when it exited nonzero (the SDK throws then, with the result on the error). */
function resultOf(r: unknown): ExecResult {
  const x = r as { exitCode?: number; stdout?: string; stderr?: string };
  return { code: typeof x?.exitCode === 'number' ? x.exitCode : 1, out: x?.stdout ?? '', err: x?.stderr ?? '' };
}

export class E2BProvider implements CloudProvider {
  readonly id = 'e2b' as const;
  readonly name = 'E2B';
  readonly about = 'An agent sandbox that starts in about a second and lives up to 24 hours; billed by the second';
  readonly keyNames = [E2B_KEY];
  readonly billing = 'second' as const;
  readonly maxHours = 24;
  readonly steps = ['install', 'create', 'join', 'send', 'session'] as ('create' | 'install' | 'join' | 'send' | 'session')[];
  constructor(private sdk: () => Promise<E2BSdk> = loadSdk) {}

  private async with<T>(keys: Keys, fn: (sdk: E2BSdk, apiKey: string) => Promise<T>): Promise<T> {
    const apiKey = keys[E2B_KEY];
    if (!apiKey) throw new ProviderError('There is no E2B API key in the vault', 401, true);
    const sdk = await this.sdk();
    try {
      return await fn(sdk, apiKey);
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      if ((e as Error)?.name === 'AuthenticationError' || /unauthori[sz]ed|invalid api key|401/i.test(words(e))) throw new ProviderError('E2B refused the API key: make a new one in its dashboard and save it again', 401, true);
      throw new ProviderError(`E2B: ${words(e)}`);
    }
  }

  async sizes(): Promise<CloudSize[]> {
    return e2bSizes();
  }

  async create(keys: Keys, spec: StartSpec, say: Say): Promise<BoxHandle> {
    const shape = SHAPES.find((s) => s.id === spec.size.id);
    if (!shape) throw new ProviderError(`E2B has no size ${spec.size.id} here`, 400, true);
    const name = templateName(spec.version, shape.id);
    return this.with(keys, async ({ Sandbox, Template }, apiKey) => {
      if (!(await Template.exists(name, { apiKey }))) {
        say('install', 'Building the template with Hydor in it (the first time only: several minutes)');
        const t = Template().fromImage(E2B_IMAGE).setUser('root').runCmd(oneLine(rootInstall(spec)), { user: 'root' });
        await Template.build(t, name, { apiKey, cpuCount: shape.cpus, memoryMB: shape.gib * 1024, onBuildLogs: (l: { message?: string }) => l?.message && say('install', String(l.message).slice(0, 120)) });
      }
      say('create', `Starting a sandbox: ${spec.size.label}`);
      const metadata = { hydor: spec.owner, 'hydor-box': spec.box };
      let sb: E2BSandbox;
      let life = DAY;
      try {
        sb = await Sandbox.create(name, { apiKey, timeoutMs: DAY, metadata });
      } catch (e) {
        // E2B's free plan keeps a sandbox an hour at most.
        if (!/timeout|maximum|limit|hour/i.test(words(e))) throw e;
        life = HOUR;
        sb = await Sandbox.create(name, { apiKey, timeoutMs: HOUR, metadata });
      }
      return { providerId: sb.sandboxId, extra: { endsAt: String(Date.now() + life) } };
    });
  }

  async prepare(keys: Keys, spec: StartSpec, handle: BoxHandle, say: Say): Promise<Ready> {
    const url = await this.with(keys, async ({ Sandbox }, apiKey) => {
      const sb = await Sandbox.connect(handle.providerId, { apiKey });
      say('create', 'Starting Hydor in the sandbox');
      await sb.commands.run(`bash -lc ${q(serveCommand('0.0.0.0'))} > /tmp/hydor.log 2>&1`, { user: 'root', background: true });
      return `https://${sb.getHost(BOX_PORT)}`;
    });
    const up = await this.exec(keys, spec, handle, waitHealth(120), { timeoutMs: 150_000 });
    if (up.code !== 0) throw new ProviderError(`Hydor did not start in the sandbox: ${(up.out + up.err).trim().split('\n').pop()}`);
    const t = await this.exec(keys, spec, handle, tokenCommand(spec.name), { timeoutMs: 60_000 });
    if (t.code !== 0) throw new ProviderError('The sandbox made no access token for this machine');
    const endsAt = Number(handle.extra?.endsAt) || undefined;
    return { address: { via: 'url', url }, token: tokenOf(t.out), home: '/root', ...(endsAt ? { endsAt } : {}) };
  }

  async exec(keys: Keys, _spec: StartSpec, handle: BoxHandle, script: string, o: { stdin?: Buffer; timeoutMs?: number } = {}): Promise<ExecResult> {
    return this.with(keys, async ({ Sandbox }, apiKey) => {
      const sb = await Sandbox.connect(handle.providerId, { apiKey });
      let input = '';
      if (o.stdin) {
        // What goes in is written to a file first, which the script reads and removes.
        input = `/tmp/hydor-in-${crypto.randomBytes(6).toString('hex')}`;
        const b = o.stdin;
        await sb.files.write(input, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
      }
      const cmd = input ? `bash -c ${q(script)} < ${input}; c=$?; rm -f ${input}; exit $c` : `bash -c ${q(script)}`;
      try {
        return resultOf(await sb.commands.run(cmd, { user: 'root', timeoutMs: o.timeoutMs ?? 300_000 }));
      } catch (e) {
        if (typeof (e as { exitCode?: unknown }).exitCode === 'number') return resultOf(e);
        throw e;
      }
    });
  }

  async remove(keys: Keys, handle: BoxHandle): Promise<void> {
    // false: it was gone already.
    await this.with(keys, ({ Sandbox }, apiKey) => Sandbox.kill(handle.providerId, { apiKey }));
  }

  async list(keys: Keys, owner: string) {
    return this.with(keys, async ({ Sandbox }, apiKey) => {
      const pages = Sandbox.list({ apiKey, query: { metadata: { hydor: owner } } });
      const out: { providerId: string; box?: string }[] = [];
      for (let i = 0; pages.hasNext && i < 50; i++)
        for (const s of await pages.nextItems()) out.push({ providerId: s.sandboxId, ...(s.metadata?.['hydor-box'] ? { box: s.metadata['hydor-box'] } : {}) });
      return out;
    });
  }
}
