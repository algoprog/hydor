// Modal, through its official JavaScript SDK (the `modal` package, Apache-2.0, pinned): a sandbox made from an image
// with Hydor installed (built once by Modal, from install.sh, and kept: later boxes start from it), with a GPU when the
// person picks one. Hydor is the sandbox's own command, listening on all addresses; this server reaches it through the
// sandbox's encrypted tunnel (an https address of Modal's) with an access token made there. Modal bills by the second;
// sandboxes at three times list price for CPU and memory (its pricing page, December 2026), GPUs at list price. A
// sandbox lives 24 hours at most. The SDK is loaded only when Modal is used.
import type { CloudSize } from '../../../shared/cloud.ts';
import { BOX_PORT, oneLine, rootInstall, serveCommand, tokenCommand, tokenOf, waitHealth } from '../setup.ts';
import { ProviderError, type BoxHandle, type CloudProvider, type ExecResult, type Keys, type Ready, type Say, type StartSpec } from '../types.ts';

export const MODAL_ID = 'MODAL_TOKEN_ID';
export const MODAL_SECRET = 'MODAL_TOKEN_SECRET';
/** The Modal app the boxes are made in. */
export const MODAL_APP = 'hydor-boxes';
export const MODAL_IMAGE = 'node:22-bookworm';
const MAX_MS = 24 * 3_600_000;

/** Modal's sandbox prices (https://modal.com/pricing, December 2026), in dollars a second. */
export const MODAL_RATES = { core: 0.00003942, gib: 0.00000667, gpu: { T4: 0.00015, L4: 0.000206, A10: 0.000275, L40S: 0.000553, 'A100-80GB': 0.000747, H100: 0.001192 } as Record<string, number> };

/** The sizes offered: CPU only, or a GPU with room around it. A "core" is Modal's physical core, two vCPUs. */
const SHAPES: { id: string; cores: number; gib: number; gpu?: string }[] = [
  { id: 'cpu-2', cores: 2, gib: 8 },
  { id: 'cpu-4', cores: 4, gib: 16 },
  { id: 'gpu-t4', cores: 2, gib: 16, gpu: 'T4' },
  { id: 'gpu-l4', cores: 2, gib: 16, gpu: 'L4' },
  { id: 'gpu-a10', cores: 4, gib: 32, gpu: 'A10' },
  { id: 'gpu-l40s', cores: 4, gib: 32, gpu: 'L40S' },
  { id: 'gpu-a100-80gb', cores: 8, gib: 64, gpu: 'A100-80GB' },
  { id: 'gpu-h100', cores: 8, gib: 64, gpu: 'H100' },
];

export function modalSizes(): CloudSize[] {
  return SHAPES.map((s) => {
    const perSecond = s.cores * MODAL_RATES.core + s.gib * MODAL_RATES.gib + (s.gpu ? MODAL_RATES.gpu[s.gpu] : 0);
    return {
      id: s.id,
      label: `${s.gpu ? `${s.gpu} GPU · ` : ''}${s.cores * 2} vCPU · ${s.gib} GB`,
      cpus: s.cores * 2,
      memoryGb: s.gib,
      ...(s.gpu ? { gpu: s.gpu } : {}),
      usdPerHour: Math.round(perSecond * 3600 * 1e6) / 1e6,
    };
  });
}

// What this adapter uses of the SDK, so the tests can stand in for it.
export interface ModalProcess {
  stdin: { writeBytes(b: Uint8Array): Promise<void> };
  stdout: { readText(): Promise<string>; readBytes?(): Promise<Uint8Array> };
  stderr: { readText(): Promise<string>; readBytes?(): Promise<Uint8Array> };
  closeStdin(): Promise<void>;
  wait(): Promise<number>;
}
export interface ModalSandbox {
  readonly sandboxId: string;
  exec(command: string[], params?: Record<string, unknown>): Promise<ModalProcess>;
  tunnels(timeoutMs?: number): Promise<Record<number, { url: string }>>;
  terminate(): Promise<void>;
  getTags(): Promise<Record<string, string>>;
}
export interface ModalImage {
  dockerfileCommands(commands: string[]): ModalImage;
  build(app: unknown): Promise<ModalImage>;
}
export interface ModalClientLike {
  apps: { fromName(name: string, params?: { createIfMissing?: boolean }): Promise<unknown> };
  images: { fromRegistry(tag: string): ModalImage };
  sandboxes: {
    create(app: unknown, image: ModalImage, params?: Record<string, unknown>): Promise<ModalSandbox>;
    fromId(id: string): Promise<ModalSandbox>;
    list(params?: { tags?: Record<string, string> }): AsyncIterable<ModalSandbox>;
  };
  close?(): void;
}
export type ModalSdk = { ModalClient: new (params: { tokenId: string; tokenSecret: string }) => ModalClientLike };

const loadSdk = async (): Promise<ModalSdk> => (await import('modal')) as unknown as ModalSdk;

/** The SDK's error in words: its own message, without anything of the keys. */
const words = (e: unknown) => String((e as Error)?.message ?? e).replace(/\s+/g, ' ').slice(0, 300);
const notFound = (e: unknown) => /not ?found|NotFoundError|already terminated|finished/i.test(`${(e as Error)?.name} ${(e as Error)?.message}`);

export class ModalProvider implements CloudProvider {
  readonly id = 'modal' as const;
  readonly name = 'Modal';
  readonly about = 'A sandbox with a GPU when you pick one, reached through a Modal tunnel; billed by the second';
  readonly keyNames = [MODAL_ID, MODAL_SECRET];
  readonly billing = 'second' as const;
  readonly maxHours = 24;
  readonly steps = ['install', 'create', 'join', 'send', 'session'] as ('create' | 'install' | 'join' | 'send' | 'session')[];
  constructor(private sdk: () => Promise<ModalSdk> = loadSdk) {}

  private async client<T>(keys: Keys, fn: (c: ModalClientLike) => Promise<T>): Promise<T> {
    if (!keys[MODAL_ID] || !keys[MODAL_SECRET]) throw new ProviderError('There is no Modal token in the vault', 401, true);
    const { ModalClient } = await this.sdk();
    let c: ModalClientLike | null = null;
    try {
      c = new ModalClient({ tokenId: keys[MODAL_ID], tokenSecret: keys[MODAL_SECRET] });
      return await fn(c);
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      if (/unauth|permission|token/i.test(words(e))) throw new ProviderError('Modal refused the token: make a new one in its settings and save it again', 401, true);
      throw new ProviderError(`Modal: ${words(e)}`);
    } finally {
      c?.close?.();
    }
  }

  async sizes(): Promise<CloudSize[]> {
    return modalSizes();
  }

  async create(keys: Keys, spec: StartSpec, say: Say): Promise<BoxHandle> {
    const shape = SHAPES.find((s) => s.id === spec.size.id);
    if (!shape) throw new ProviderError(`Modal has no size ${spec.size.id} here`, 400, true);
    return this.client(keys, async (c) => {
      const app = await c.apps.fromName(MODAL_APP, { createIfMissing: true });
      say('install', 'Building the image with Hydor in it (the first time only: several minutes)');
      // One layer, the same for every box of this version: Modal builds it once and keeps it.
      const image = await c.images.fromRegistry(MODAL_IMAGE).dockerfileCommands([`RUN ${oneLine(rootInstall(spec))}`]).build(app);
      say('create', `Starting a sandbox: ${spec.size.label}`);
      const sb = await c.sandboxes.create(app, image, {
        command: ['bash', '-lc', serveCommand('0.0.0.0')],
        encryptedPorts: [BOX_PORT],
        cpu: shape.cores,
        memoryMiB: shape.gib * 1024,
        ...(shape.gpu ? { gpu: shape.gpu } : {}),
        timeoutMs: MAX_MS,
        name: spec.name,
        tags: { hydor: spec.owner, 'hydor-box': spec.box },
      });
      return { providerId: sb.sandboxId, extra: { endsAt: String(Date.now() + MAX_MS) } };
    });
  }

  async prepare(keys: Keys, spec: StartSpec, handle: BoxHandle, say: Say): Promise<Ready> {
    say('create', 'Waiting for its tunnel');
    const url = await this.client(keys, async (c) => {
      const sb = await c.sandboxes.fromId(handle.providerId);
      const t = (await sb.tunnels(120_000))[BOX_PORT];
      if (!t?.url) throw new ProviderError('Modal gave the sandbox no tunnel');
      return t.url.replace(/\/+$/, '');
    });
    say('create', 'Waiting for Hydor to answer');
    const up = await this.exec(keys, spec, handle, waitHealth(180), { timeoutMs: 200_000 });
    if (up.code !== 0) throw new ProviderError(`Hydor did not start in the sandbox: ${(up.out + up.err).trim().split('\n').pop()}`);
    const t = await this.exec(keys, spec, handle, tokenCommand(spec.name), { timeoutMs: 60_000 });
    if (t.code !== 0) throw new ProviderError('The sandbox made no access token for this machine');
    const endsAt = Number(handle.extra?.endsAt) || undefined;
    return { address: { via: 'url', url }, token: tokenOf(t.out), home: '/root', ...(endsAt ? { endsAt } : {}) };
  }

  async exec(keys: Keys, _spec: StartSpec, handle: BoxHandle, script: string, o: { stdin?: Buffer; timeoutMs?: number } = {}): Promise<ExecResult> {
    return this.client(keys, async (c) => {
      const sb = await c.sandboxes.fromId(handle.providerId);
      const p = await sb.exec(['bash', '-c', script], { mode: o.stdin ? 'binary' : 'text', stdout: 'pipe', stderr: 'pipe', timeoutMs: o.timeoutMs ?? 300_000 });
      if (o.stdin) await p.stdin.writeBytes(new Uint8Array(o.stdin));
      await p.closeStdin().catch(() => {});
      const [out, err, code] = await Promise.all([o.stdin ? readAsText(p.stdout) : p.stdout.readText(), o.stdin ? readAsText(p.stderr) : p.stderr.readText(), p.wait()]);
      return { code, out, err };
    });
  }

  async remove(keys: Keys, handle: BoxHandle): Promise<void> {
    await this.client(keys, async (c) => {
      try {
        await (await c.sandboxes.fromId(handle.providerId)).terminate();
      } catch (e) {
        if (!notFound(e)) throw e;
      }
    });
  }

  async list(keys: Keys, owner: string) {
    return this.client(keys, async (c) => {
      const out: { providerId: string; box?: string }[] = [];
      for await (const sb of c.sandboxes.list({ tags: { hydor: owner } })) {
        const tags = await sb.getTags().catch(() => ({}) as Record<string, string>);
        out.push({ providerId: sb.sandboxId, ...(tags['hydor-box'] ? { box: tags['hydor-box'] } : {}) });
      }
      return out;
    });
  }
}

/** A binary stream read whole, as text (a process given bytes on its input answers in bytes). */
async function readAsText(s: { readText(): Promise<string> } | { readBytes?(): Promise<Uint8Array> }): Promise<string> {
  const b = s as { readBytes?(): Promise<Uint8Array>; readText(): Promise<string> };
  return b.readBytes ? Buffer.from(await b.readBytes()).toString('utf8') : b.readText();
}

