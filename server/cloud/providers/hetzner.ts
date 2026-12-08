// Hetzner Cloud, through its HTTP API v1 (https://docs.hetzner.cloud/reference/cloud): a plain Ubuntu server made with
// an SSH key Hydor made for it alone (registered at Hetzner so no root password is ever made or mailed) and a cloud-init
// text that gives it the identity Hydor expects, a user `hydor` that only that key lets in, and a script that installs
// Hydor with install.sh and runs it as a systemd unit listening on 127.0.0.1. This server reaches it over SSH, through the
// machine link's tunnel, with that key and that identity only. Sizes and prices are Hetzner's own (its server types and
// its price list, in the project's currency); removing the box removes its SSH key at Hetzner too.
import fs from 'node:fs';
import type { CloudRegion, CloudSize } from '../../../shared/cloud.ts';
import { connectSsh, SshRefused, type Connect } from '../../webapps/remote/ssh.ts';
import { BOX_PORT, CLAUDE_CODE, installHydor, prerequisites, q, tokenCommand, tokenOf, waitHealth } from '../setup.ts';
import { accessFile, boxKeys, pinHost } from '../sshkeys.ts';
import { ProviderError, type BoxHandle, type CloudProvider, type ExecResult, type Keys, type Ready, type Say, type StartSpec } from '../types.ts';

export const HETZNER_API = 'https://api.hetzner.cloud/v1';
export const HETZNER_KEY = 'HETZNER_API_TOKEN';
/** The image every box starts from. */
export const HETZNER_IMAGE = 'ubuntu-24.04';
const USER = 'hydor';
const HOME = `/home/${USER}`;
const DIR = `${HOME}/hydor`;
const STATE = '/var/lib/hydor-setup.state';
const LOG = '/var/log/hydor-setup.log';

export const HETZNER_LOCATIONS: CloudRegion[] = [
  { id: 'fsn1', label: 'Falkenstein, Germany' },
  { id: 'nbg1', label: 'Nuremberg, Germany' },
  { id: 'hel1', label: 'Helsinki, Finland' },
  { id: 'ash', label: 'Ashburn, Virginia' },
  { id: 'hil', label: 'Hillsboro, Oregon' },
  { id: 'sin', label: 'Singapore' },
];

/** A server type as GET /v1/server_types lists it (the fields used here). */
interface ServerType {
  id: number;
  name: string;
  cores: number;
  memory: number;
  disk: number;
  cpu_type?: string;
  architecture?: string;
  deprecated?: boolean | null;
  deprecation?: unknown;
  prices: { location: string; price_hourly: { net: string; gross: string } }[];
}

interface Server {
  id: number;
  name: string;
  status: string;
  labels?: Record<string, string>;
  public_net?: { ipv4?: { ip?: string } | null; ipv6?: { ip?: string } | null };
}

export interface HetznerOptions {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** The SSH connection (a stand-in in the tests). */
  connect?: Connect;
  /** How long the install may take, in ms (40 minutes). */
  installMs?: number;
}

const indent = (text: string, by: string) =>
  text
    .replace(/\n+$/, '')
    .split('\n')
    .map((l) => (l ? by + l : ''))
    .join('\n');

/** The script the server runs as root when it first starts: install.sh's needs, Hydor as `hydor`, its unit, and a token. */
export function setupScript(spec: Pick<StartSpec, 'repo' | 'ref' | 'name'>): string {
  const asUser = (script: string) => `sudo -u ${USER} -H bash -ec ${q(script)}`;
  return [
    '#!/bin/bash',
    'set -e',
    `trap 'echo failed > ${STATE}' ERR`,
    `echo running > ${STATE}`,
    // Building the app takes more memory than the smallest servers have.
    'if [ ! -f /swapfile ]; then fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile; fi',
    prerequisites(),
    'echo "Installing Hydor"',
    asUser(installHydor(spec, DIR)),
    CLAUDE_CODE,
    'systemctl daemon-reload',
    'systemctl enable --now hydor',
    asUser(`${waitHealth(180)}`),
    asUser(`umask 077; ${tokenCommand(spec.name, DIR)} > ${HOME}/.hydor-token`),
    `echo done > ${STATE}`,
  ].join('\n');
}

/** The systemd unit that runs Hydor as `hydor`, on 127.0.0.1 only (the SSH tunnel reaches it there). */
export const UNIT = `[Unit]
Description=Hydor in a cloud box
After=network-online.target

[Service]
User=${USER}
WorkingDirectory=${DIR}
Environment=PATH=/usr/local/bin:/usr/bin:/bin
Environment=HOST=127.0.0.1
Environment=PORT=${BOX_PORT}
Environment=CUDA_VISIBLE_DEVICES=
ExecStart=/usr/bin/env node dist/server/index.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
`;

/** The cloud-init text the server is made with: its identity, the `hydor` user with the box's key, no passwords, and the setup. */
export function userData(spec: Pick<StartSpec, 'repo' | 'ref' | 'name'>, keys: { access: string; identity: { publicKey: string; privateKey: string } }): string {
  return `#cloud-config
ssh_deletekeys: true
ssh_keys:
  ed25519_private: |
${indent(keys.identity.privateKey, '    ')}
  ed25519_public: ${keys.identity.publicKey}
ssh_pwauth: false
disable_root: true
users:
  - name: ${USER}
    shell: /bin/bash
    lock_passwd: true
    sudo: "ALL=(ALL) NOPASSWD:ALL"
    ssh_authorized_keys:
      - ${keys.access}
write_files:
  - path: ${STATE}
    permissions: "0644"
    content: "waiting\\n"
  - path: /etc/systemd/system/hydor.service
    permissions: "0644"
    content: |
${indent(UNIT, '      ')}
  - path: /usr/local/sbin/hydor-setup
    permissions: "0700"
    content: |
${indent(setupScript(spec), '      ')}
runcmd:
  - [bash, -c, "/usr/local/sbin/hydor-setup > ${LOG} 2>&1"]
`;
}

/** What the API's error says, in words, with the status. */
async function failure(r: Response, what: string): Promise<ProviderError> {
  let msg = '';
  try {
    const j = (await r.json()) as { error?: { message?: string; code?: string } };
    msg = j?.error?.message ?? '';
  } catch {}
  if (r.status === 401) return new ProviderError('Hetzner refused the API token: make a new one (Read & Write) in its console and save it again', 401, true);
  if (r.status === 403) return new ProviderError(`Hetzner did not allow ${what}: the token needs Read & Write${msg ? ` (${msg})` : ''}`, 403, true);
  return new ProviderError(`Hetzner could not ${what}${msg ? `: ${msg}` : ` (it answered ${r.status})`}`, r.status, r.status >= 400 && r.status < 500 && r.status !== 429);
}

export class HetznerProvider implements CloudProvider {
  readonly id = 'hetzner' as const;
  readonly name = 'Hetzner Cloud';
  readonly about = 'A plain Linux server, joined over SSH: cheap for CPU work, billed by the hour';
  readonly keyNames = [HETZNER_KEY];
  readonly billing = 'hour' as const;
  readonly steps = ['create', 'install', 'join', 'send', 'session'] as ('create' | 'install' | 'join' | 'send' | 'session')[];
  private f: typeof fetch;
  private sleep: (ms: number) => Promise<void>;
  private connect: Connect;
  private installMs: number;
  private priced = new Map<string, { at: number; sizes: CloudSize[] }>();

  constructor(o: HetznerOptions = {}) {
    this.f = o.fetch ?? fetch;
    this.sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.connect = o.connect ?? connectSsh;
    this.installMs = o.installMs ?? 40 * 60_000;
  }

  regions() {
    return HETZNER_LOCATIONS;
  }

  private async call<T>(keys: Keys, method: string, p: string, what: string, body?: unknown): Promise<T> {
    const token = keys[HETZNER_KEY];
    if (!token) throw new ProviderError('There is no Hetzner API token in the vault', 401, true);
    let r: Response;
    try {
      r = await this.f(`${HETZNER_API}${p}`, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e) {
      throw new ProviderError(`Hetzner could not be reached to ${what} (${(e as Error).message})`);
    }
    if (!r.ok) throw await failure(r, what);
    return (r.status === 204 ? {} : await r.json()) as T;
  }

  /** Every page of a list. */
  private async all<T>(keys: Keys, p: string, field: string, what: string): Promise<T[]> {
    const out: T[] = [];
    for (let page = 1; page <= 20; page++) {
      const j = await this.call<Record<string, unknown> & { meta?: { pagination?: { next_page?: number | null } } }>(keys, 'GET', `${p}${p.includes('?') ? '&' : '?'}page=${page}&per_page=50`, what);
      out.push(...((j[field] as T[]) ?? []));
      if (!j.meta?.pagination?.next_page) break;
    }
    return out;
  }

  /** Shared x86 types with 4 GB or more (building Hydor needs it), cheapest first, priced where the box will be. */
  async sizes(keys: Keys, o: { region?: string; eurUsd: number }): Promise<CloudSize[]> {
    const loc = o.region || 'fsn1';
    const hit = this.priced.get(loc);
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.sizes.map((s) => ({ ...s, usdPerHour: toUsd(s.price!, o.eurUsd) }));
    const [types, pricing] = await Promise.all([
      this.all<ServerType>(keys, '/server_types', 'server_types', 'list its server types'),
      this.call<{ pricing?: { currency?: string } }>(keys, 'GET', '/pricing', 'read its prices'),
    ]);
    const currency = pricing.pricing?.currency ?? 'EUR';
    const sizes: CloudSize[] = [];
    for (const t of types) {
      if (t.deprecated || t.deprecation || (t.architecture && t.architecture !== 'x86') || t.cpu_type === 'dedicated' || t.memory < 4) continue;
      const p = t.prices.find((x) => x.location === loc);
      if (!p) continue;
      const perHour = Number(p.price_hourly.gross);
      if (!Number.isFinite(perHour) || perHour <= 0) continue;
      const price = { perHour, currency };
      sizes.push({ id: t.name, label: `${t.cores} vCPU · ${t.memory} GB · ${t.disk} GB disk`, cpus: t.cores, memoryGb: t.memory, diskGb: t.disk, price, usdPerHour: toUsd(price, o.eurUsd) });
    }
    sizes.sort((a, b) => a.usdPerHour - b.usdPerHour);
    const list = sizes.slice(0, 6);
    this.priced.set(loc, { at: Date.now(), sizes: list });
    return list;
  }

  async create(keys: Keys, spec: StartSpec, say: Say): Promise<BoxHandle> {
    say('create', 'Making the box’s own SSH key');
    const made = await boxKeys(spec.dir, spec.box);
    const labels = { hydor: spec.owner, 'hydor-box': spec.box };
    const key = await this.call<{ ssh_key: { id: number } }>(keys, 'POST', '/ssh_keys', 'add the box’s SSH key', { name: spec.name, public_key: made.access, labels });
    const sshKey = String(key.ssh_key.id);
    try {
      say('create', `Asking Hetzner for a ${spec.size.id} in ${spec.region ?? 'fsn1'}`);
      const r = await this.call<{ server: Server }>(keys, 'POST', '/servers', 'make the server', {
        name: spec.name,
        server_type: spec.size.id,
        image: HETZNER_IMAGE,
        location: spec.region || 'fsn1',
        ssh_keys: [key.ssh_key.id],
        user_data: userData(spec, made),
        labels,
        start_after_create: true,
        public_net: { enable_ipv4: true, enable_ipv6: true },
      });
      return { providerId: String(r.server.id), extra: { sshKey, ...(r.server.public_net?.ipv4?.ip ? { ip: r.server.public_net.ipv4.ip } : {}) } };
    } catch (e) {
      // The key was the box's alone.
      await this.call(keys, 'DELETE', `/ssh_keys/${sshKey}`, 'remove the box’s SSH key').catch(() => {});
      throw e;
    }
  }

  private conn(spec: StartSpec, handle: BoxHandle) {
    const ip = handle.extra?.ip;
    if (!ip) throw new ProviderError('The box has no address yet');
    return this.connect(spec.dir, { name: spec.name, user: USER, address: ip, port: 22, keyFile: accessFile(spec.dir), keyType: 'ssh-ed25519' });
  }

  async prepare(keys: Keys, spec: StartSpec, handle: BoxHandle, say: Say): Promise<Ready> {
    // Running, with an address.
    for (let i = 0; ; i++) {
      const { server } = await this.call<{ server: Server }>(keys, 'GET', `/servers/${handle.providerId}`, 'read the server');
      const ip = server.public_net?.ipv4?.ip;
      if (ip) handle.extra = { ...handle.extra, ip };
      if (server.status === 'running' && ip) break;
      if (i > 60) throw new ProviderError('The server did not start within five minutes');
      say('create', `The server is ${server.status}`);
      await this.sleep(5000);
    }
    if (!fs.existsSync(`${accessFile(spec.dir)}.pub`)) throw new ProviderError('The box’s SSH key is gone from this computer');
    if (fs.existsSync(`${spec.dir}/host_ed25519.pub`) && !fs.existsSync(`${spec.dir}/known_hosts`)) pinHost(spec.dir, handle.extra!.ip!);
    // Installing: cloud-init runs the setup, which says how far it is in its state file and its log.
    say('install', 'Waiting for the server to answer over SSH');
    const until = Date.now() + this.installMs;
    let state = '';
    while (Date.now() < until) {
      const r = await this.exec(keys, spec, handle, `cat ${STATE} 2>/dev/null || echo waiting; tail -n 1 ${LOG} 2>/dev/null || true`, { timeoutMs: 60_000 }).catch((e) => {
        if (e instanceof SshRefused && (e.ssh === 'unreachable' || e.ssh === 'auth')) return null; // still starting
        throw e;
      });
      if (r && r.code === 0) {
        const [s, ...last] = r.out.trim().split('\n');
        state = s.trim();
        if (state === 'done') break;
        if (state === 'failed') {
          const log = await this.exec(keys, spec, handle, `sudo tail -n 15 ${LOG}`, { timeoutMs: 30_000 }).catch(() => null);
          throw new ProviderError(`Installing Hydor on the box failed: ${(log?.out ?? last.join(' ')).trim().split('\n').slice(-3).join(' · ') || 'no log'}`);
        }
        say('install', last.join(' ').trim().slice(0, 120) || (state === 'running' ? 'Installing' : 'The server is setting itself up'));
      }
      await this.sleep(10_000);
    }
    if (state !== 'done') throw new ProviderError(`Hydor was not installed on the box within ${Math.round(this.installMs / 60_000)} minutes`);
    const t = await this.exec(keys, spec, handle, `cat ${HOME}/.hydor-token && rm -f ${HOME}/.hydor-token`, { timeoutMs: 30_000 });
    if (t.code !== 0) throw new ProviderError('The box made no access token for this machine');
    return { address: { via: 'ssh', host: handle.extra!.ip!, user: USER, sshPort: 22, port: BOX_PORT }, token: tokenOf(t.out), home: HOME };
  }

  async exec(_keys: Keys, spec: StartSpec, handle: BoxHandle, script: string, o: { stdin?: Buffer; timeoutMs?: number } = {}): Promise<ExecResult> {
    const remote = this.conn(spec, handle);
    try {
      return await remote.run(script, { ...(o.stdin ? { input: o.stdin } : {}), timeoutMs: o.timeoutMs ?? 300_000 });
    } finally {
      await remote.close();
    }
  }

  async remove(keys: Keys, handle: BoxHandle): Promise<void> {
    const gone = (e: unknown) => {
      if (e instanceof ProviderError && e.status === 404) return;
      throw e;
    };
    if (handle.providerId.startsWith('ssh-key:')) {
      await this.call(keys, 'DELETE', `/ssh_keys/${handle.providerId.slice(8)}`, 'remove an SSH key it made').catch(gone);
      return;
    }
    await this.call(keys, 'DELETE', `/servers/${handle.providerId}`, 'remove the server').catch(gone);
    let sshKey = handle.extra?.sshKey;
    if (!sshKey && handle.extra?.box) {
      const found = await this.all<{ id: number }>(keys, `/ssh_keys?label_selector=${encodeURIComponent(`hydor-box=${handle.extra.box}`)}`, 'ssh_keys', 'find the box’s SSH key');
      sshKey = found[0] ? String(found[0].id) : undefined;
    }
    if (sshKey) await this.call(keys, 'DELETE', `/ssh_keys/${sshKey}`, 'remove the box’s SSH key').catch(gone);
  }

  async list(keys: Keys, owner: string) {
    const sel = encodeURIComponent(`hydor=${owner}`);
    const servers = await this.all<Server>(keys, `/servers?label_selector=${sel}`, 'servers', 'list its servers');
    const sshKeys = await this.all<{ id: number; labels?: Record<string, string> }>(keys, `/ssh_keys?label_selector=${sel}`, 'ssh_keys', 'list its SSH keys');
    const boxes = new Set(servers.map((s) => s.labels?.['hydor-box']).filter(Boolean));
    return [
      ...servers.map((s) => ({ providerId: String(s.id), ...(s.labels?.['hydor-box'] ? { box: s.labels['hydor-box'], extra: { box: s.labels['hydor-box'] } } : {}) })),
      // A key left by a box whose server is gone already.
      ...sshKeys.filter((k) => !boxes.has(k.labels?.['hydor-box'])).map((k) => ({ providerId: `ssh-key:${k.id}`, ...(k.labels?.['hydor-box'] ? { box: k.labels['hydor-box'] } : {}) })),
    ];
  }
}

/** A price in the provider's currency as dollars: euros at the rate set in Settings → Cloud. */
function toUsd(p: { perHour: number; currency: string }, eurUsd: number): number {
  const rate = p.currency === 'USD' ? 1 : p.currency === 'EUR' ? eurUsd : eurUsd;
  return Math.round(p.perHour * rate * 1e6) / 1e6;
}
