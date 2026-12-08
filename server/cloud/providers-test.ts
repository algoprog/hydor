// Checks for the three providers' adapters, without the network: Hetzner Cloud's requests (address, method, token, body)
// against its API reference's documented responses (https://docs.hetzner.cloud/reference/cloud), and Modal's and E2B's
// calls into stand-ins for their SDKs that answer as the SDKs' own type declarations say. Sizes and prices; a box made with
// its own SSH key and pinned identity; the install followed to its token; failures in the providers' words with no key in
// them; removal (also of what was left); and the boxes listed by this Hydor's tag. The real services are never called.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/cloud/providers-test.ts
//   DATA_DIR=/tmp/hydor-test-cloud-providers node dist/dev/providers-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ModalClient } from 'modal';
import type { CloudSize } from '../../shared/cloud.ts';
import { SshRefused, type HostConnection, type Remote, type RunOptions } from '../webapps/remote/ssh.ts';
import { E2B_KEY, E2BProvider, e2bSizes, templateName, type E2BSandbox, type E2BSdk, type E2BTemplateBuilder, type E2BTemplateStart } from './providers/e2b.ts';
import { HETZNER_API, HETZNER_KEY, HetznerProvider, setupScript, userData } from './providers/hetzner.ts';
import { MODAL_APP, MODAL_ID, MODAL_SECRET, ModalProvider, modalSizes, type ModalClientLike, type ModalProcess, type ModalSandbox, type ModalSdk } from './providers/modal.ts';
import { BOX_PORT } from './setup.ts';
import { ProviderError, type StartSpec } from './types.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
// Nothing here may reach the network: any fetch that is not a stand-in fails the test.
globalThis.fetch = (async () => {
  throw new Error('A test tried to reach the network');
}) as typeof fetch;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-cloud-providers-test-'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const say = () => {};
const TOKEN = 'acm_' + 'T'.repeat(40);

const small: CloudSize = { id: 'cx23', label: '2 vCPU · 4 GB', cpus: 2, memoryGb: 4, usdPerHour: 0.0069 };
const spec = (o: Partial<StartSpec> = {}): StartSpec => {
  const box = o.box ?? `b${Math.random().toString(16).slice(2, 8)}`;
  return { box, name: `hydor-${box}`, owner: 'owner-123', size: small, region: 'fsn1', repo: 'https://github.com/algoprog/hydor.git', ref: 'v0.130.0', version: '0.130.0', dir: fs.mkdtempSync(path.join(tmp, 'box-')), ...o };
};

// The SDKs' own types fit what the adapters use of them (the type check fails if an SDK changes under them).
export const modalFits = (c: ModalClient): ModalClientLike => c;
type E2BModule = typeof import('e2b');
export const e2bFits = (m: E2BModule): E2BSdk => m;

// ---- Hetzner ------------------------------------------------------------------------------------------------------------

/** The API's documented answers, as a stand-in fetch that records each request. */
function hetznerApi(o: { failCreate?: { status: number; code: string; message: string }; refuse?: boolean; servers?: unknown[]; keys?: unknown[]; statuses?: string[] } = {}) {
  const calls: { method: string; url: string; auth: string; body?: any }[] = [];
  const statuses = [...(o.statuses ?? ['initializing', 'running'])];
  const json = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const page = (field: string, items: unknown[], n: number, next: number | null) => ({ [field]: items, meta: { pagination: { page: n, per_page: 50, previous_page: n > 1 ? n - 1 : null, next_page: next, last_page: next ?? n, total_entries: 3 } } });
  const type = (id: number, name: string, cores: number, memory: number, disk: number, gross: string, extra: Record<string, unknown> = {}) => ({
    id,
    name,
    description: name.toUpperCase(),
    cores,
    memory,
    disk,
    deprecated: false,
    deprecation: null,
    storage_type: 'local',
    cpu_type: 'shared',
    architecture: 'x86',
    prices: [
      { location: 'fsn1', price_hourly: { net: (Number(gross) / 1.19).toFixed(10), gross }, price_monthly: { net: '3.0000000000', gross: '3.5700000000' }, included_traffic: 21990232555520, price_per_tb_traffic: { net: '1.0000000000', gross: '1.1900000000' } },
      { location: 'ash', price_hourly: { net: '0.0100000000', gross: '0.0119000000' }, price_monthly: { net: '5.0000000000', gross: '5.9500000000' }, included_traffic: 1099511627776, price_per_tb_traffic: { net: '1.0000000000', gross: '1.1900000000' } },
    ],
    ...extra,
  });
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const auth = new Headers(init?.headers).get('authorization') ?? '';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, auth, ...(body ? { body } : {}) });
    assert.ok(url.startsWith(`${HETZNER_API}/`), url);
    if (o.refuse) return json(401, { error: { code: 'unauthorized', message: 'unable to authenticate' } });
    const p = url.slice(HETZNER_API.length);
    if (method === 'GET' && p === '/server_types?page=1&per_page=50')
      return json(200, page('server_types', [type(1, 'cx23', 2, 4, 40, '0.0058000000'), type(2, 'cx11', 1, 2, 20, '0.0040000000'), type(3, 'cax11', 2, 4, 40, '0.0050000000', { architecture: 'arm' })], 1, 2));
    if (method === 'GET' && p === '/server_types?page=2&per_page=50')
      return json(200, page('server_types', [type(4, 'cx33', 4, 8, 80, '0.0095000000'), type(5, 'ccx13', 2, 8, 80, '0.0200000000', { cpu_type: 'dedicated' }), type(6, 'cx21', 2, 4, 40, '0.0070000000', { deprecated: true, deprecation: { announced: '2024-06-06T08:00:00+00:00', unavailable_after: '2024-09-06T08:00:00+00:00' } })], 2, null));
    if (method === 'GET' && p === '/pricing') return json(200, { pricing: { currency: 'EUR', vat_rate: '19.00', server_types: [] } });
    if (method === 'POST' && p === '/ssh_keys') return json(201, { ssh_key: { id: 2323, name: body.name, fingerprint: 'b7:2f:30:a0:2f:6c:58:6c:21:04:58:61:ba:06:3b:2f', public_key: body.public_key, labels: body.labels, created: '2026-12-08T09:00:00+00:00' } });
    if (method === 'POST' && p === '/servers') {
      if (o.failCreate) return json(o.failCreate.status, { error: { code: o.failCreate.code, message: o.failCreate.message, details: {} } });
      return json(201, {
        server: { id: 42, name: body.name, status: 'initializing', created: '2026-12-08T09:00:01+00:00', public_net: { ipv4: { id: 1, ip: '203.0.113.7', blocked: false, dns_ptr: 'static.7.113.0.203.clients.your-server.de' }, ipv6: { id: 2, ip: '2001:db8::/64', blocked: false, dns_ptr: [] }, floating_ips: [], firewalls: [] }, server_type: { name: body.server_type }, labels: body.labels },
        action: { id: 1, command: 'create_server', status: 'running', progress: 0, started: '2026-12-08T09:00:01+00:00', finished: null, resources: [{ id: 42, type: 'server' }], error: null },
        next_actions: [{ id: 2, command: 'start_server', status: 'running', progress: 0, started: '2026-12-08T09:00:01+00:00', finished: null, resources: [{ id: 42, type: 'server' }], error: null }],
        root_password: null,
      });
    }
    if (method === 'GET' && p === '/servers/42') return json(200, { server: { id: 42, name: 'hydor-x', status: statuses.length > 1 ? statuses.shift() : statuses[0], public_net: { ipv4: { ip: '203.0.113.7' }, ipv6: { ip: '2001:db8::/64' } }, labels: {} } });
    if (method === 'DELETE' && p === '/servers/42') return json(200, { action: { id: 3, command: 'delete_server', status: 'running', progress: 0, started: '2026-12-08T10:00:00+00:00', finished: null, resources: [{ id: 42, type: 'server' }], error: null } });
    if (method === 'DELETE' && p === '/servers/404') return json(404, { error: { code: 'not_found', message: 'server with ID 404 not found', details: {} } });
    if (method === 'DELETE' && /^\/ssh_keys\/\d+$/.test(p)) return json(204, null);
    if (method === 'GET' && p.startsWith('/servers?label_selector=')) return json(200, page('servers', o.servers ?? [], 1, null));
    if (method === 'GET' && p.startsWith('/ssh_keys?label_selector=')) return json(200, page('ssh_keys', o.keys ?? [], 1, null));
    return json(404, { error: { code: 'not_found', message: `no route ${method} ${p}`, details: {} } });
  }) as typeof fetch;
  return { f, calls };
}

/** A stand-in SSH connection: the setup's state file goes from unreachable to running to done; the token is there at the end. */
function sshStandIn(states: (string | 'unreachable')[], o: { token?: string; log?: string } = {}) {
  const seen: { host: HostConnection; script: string; input?: string | Buffer }[] = [];
  const connect = (_dir: string, host: HostConnection): Remote => ({
    async run(script: string, opts?: RunOptions) {
      seen.push({ host, script, ...(opts?.input ? { input: opts.input } : {}) });
      if (script.startsWith('cat /var/lib/hydor-setup.state')) {
        const s = states.length > 1 ? states.shift()! : states[0];
        if (s === 'unreachable') throw new SshRefused('unreachable', 'Connection refused');
        return { code: 0, out: `${s}\nStep 4/9: building the web app\n`, err: '' };
      }
      if (script.startsWith('sudo tail')) return { code: 0, out: o.log ?? 'npm ERR! no space left on device\n', err: '' };
      if (script.includes('.hydor-token')) return { code: 0, out: `${o.token ?? TOKEN}\n`, err: '' };
      return { code: 0, out: 'ran\n', err: '' };
    },
    runWithFile: async () => ({ code: 0, out: '', err: '' }),
    runToFile: async () => ({ code: 0, out: '', err: '' }),
    close: async () => {},
  });
  return { connect, seen };
}

const hetzner = (api: ReturnType<typeof hetznerApi>, ssh = sshStandIn(['done'])) => new HetznerProvider({ fetch: api.f, sleep: async () => {}, connect: ssh.connect, installMs: 60_000 });
const hkeys = { [HETZNER_KEY]: 'hetzner-token-abcdefghijklmnopqrstuvwxyz0123456789' };

test('Hetzner: sizes from its server types and price list, every page, priced in dollars where the box will be', async () => {
  const api = hetznerApi();
  const sizes = await hetzner(api).sizes(hkeys, { region: 'fsn1', eurUsd: 1.2 });
  assert.deepEqual(
    sizes.map((s) => s.id),
    ['cx23', 'cx33'],
    'shared x86 types with 4 GB or more, not deprecated, cheapest first (from both pages)',
  );
  assert.deepEqual(sizes[0].price, { perHour: 0.0058, currency: 'EUR' });
  assert.equal(sizes[0].usdPerHour, 0.00696);
  assert.equal(sizes[0].label, '2 vCPU · 4 GB · 40 GB disk');
  assert.ok(api.calls.every((c) => c.auth === `Bearer ${hkeys[HETZNER_KEY]}`));
  assert.ok(api.calls.some((c) => c.url.endsWith('/server_types?page=2&per_page=50')), 'the next page is read');
  const ash = await hetzner(hetznerApi()).sizes(hkeys, { region: 'ash', eurUsd: 1 });
  assert.equal(ash[0].price!.perHour, 0.0119, 'the price of the location the box goes to');
});

test('Hetzner: a box is made with its own SSH key, its identity given in cloud-init, and no password', async () => {
  const api = hetznerApi();
  const s = spec();
  const h = await hetzner(api).create(hkeys, s, say);
  assert.equal(h.providerId, '42');
  assert.equal(h.extra?.sshKey, '2323');
  assert.equal(h.extra?.ip, '203.0.113.7');
  const key = api.calls.find((c) => c.method === 'POST' && c.url.endsWith('/ssh_keys'))!;
  assert.match(key.body.public_key, /^ssh-ed25519 \S+ hydor-box-/);
  assert.deepEqual(key.body.labels, { hydor: 'owner-123', 'hydor-box': s.box });
  const server = api.calls.find((c) => c.method === 'POST' && c.url.endsWith('/servers'))!.body;
  assert.equal(server.name, s.name);
  assert.equal(server.server_type, 'cx23');
  assert.equal(server.image, 'ubuntu-24.04');
  assert.equal(server.location, 'fsn1');
  assert.deepEqual(server.ssh_keys, [2323]);
  assert.deepEqual(server.labels, { hydor: 'owner-123', 'hydor-box': s.box });
  assert.equal(server.start_after_create, true);
  const ud: string = server.user_data;
  assert.ok(ud.startsWith('#cloud-config\n'));
  assert.match(ud, /ssh_pwauth: false/);
  assert.match(ud, /disable_root: true/);
  assert.match(ud, /lock_passwd: true/);
  assert.match(ud, /ed25519_private: \|\n {4}-----BEGIN OPENSSH PRIVATE KEY-----/);
  assert.ok(ud.includes(key.body.public_key), 'the hydor user takes the box’s key only');
  assert.ok(!ud.includes(hkeys[HETZNER_KEY]), 'the API token never goes to the box');
  assert.ok(ud.length < 32 * 1024, 'Hetzner takes up to 32 KiB of user data');
  assert.match(ud, /Environment=HOST=127\.0\.0\.1/, 'Hydor listens on the box itself only');
  assert.ok(fs.existsSync(path.join(s.dir, 'id_ed25519')));
});

test('Hetzner: a server it cannot make leaves no SSH key behind, and says why in its words', async () => {
  const api = hetznerApi({ failCreate: { status: 412, code: 'resource_unavailable', message: 'server type cx23 is unavailable in this location' } });
  await assert.rejects(hetzner(api).create(hkeys, spec(), say), (e: ProviderError) => /unavailable in this location/.test(e.message) && e.final);
  assert.ok(api.calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/ssh_keys/2323')));
});

test('Hetzner: a refused token is said plainly, and the token is in no message', async () => {
  const api = hetznerApi({ refuse: true });
  await assert.rejects(hetzner(api).sizes(hkeys, { region: 'fsn1', eurUsd: 1.16 }), (e: ProviderError) => e.status === 401 && e.final && /refused the API token/.test(e.message) && !e.message.includes(hkeys[HETZNER_KEY]));
  await assert.rejects(hetzner(api).sizes({}, { eurUsd: 1 }), (e: ProviderError) => e.status === 401);
});

test('Hetzner: the install is followed over SSH (with the pinned identity) to the access token', async () => {
  const api = hetznerApi({ statuses: ['initializing', 'starting', 'running'] });
  const ssh = sshStandIn(['unreachable', 'waiting', 'running', 'done']);
  const p = hetzner(api, ssh);
  const s = spec();
  const notes: string[] = [];
  const h = await p.create(hkeys, s, say);
  const ready = await p.prepare(hkeys, s, h, (_step, note) => note && notes.push(note));
  assert.deepEqual(ready.address, { via: 'ssh', host: '203.0.113.7', user: 'hydor', sshPort: 22, port: BOX_PORT });
  assert.equal(ready.token, TOKEN);
  assert.equal(ready.home, '/home/hydor');
  assert.ok(notes.includes('Step 4/9: building the web app'), 'the install’s last line is shown');
  const known = fs.readFileSync(path.join(s.dir, 'known_hosts'), 'utf8');
  assert.match(known, /^203\.0\.113\.7 ssh-ed25519 \S+\n$/);
  assert.ok(!fs.existsSync(path.join(s.dir, 'host_ed25519')), 'the identity’s private half is deleted here once given');
  assert.ok(ssh.seen.every((x) => x.host.user === 'hydor' && x.host.keyFile === path.join(s.dir, 'id_ed25519') && x.host.address === '203.0.113.7'));
  assert.ok(ssh.seen.some((x) => x.script.includes('rm -f /home/hydor/.hydor-token')), 'the token is taken once and removed there');
});

test('Hetzner: a failed install says the log’s last lines', async () => {
  const api = hetznerApi();
  const p = hetzner(api, sshStandIn(['running', 'failed']));
  const s = spec();
  const h = await p.create(hkeys, s, say);
  await assert.rejects(p.prepare(hkeys, s, h, say), /Installing Hydor on the box failed: npm ERR! no space left on device/);
});

test('Hetzner: removing deletes the server and its SSH key; one gone already is no error', async () => {
  const api = hetznerApi();
  const p = hetzner(api);
  await p.remove(hkeys, { providerId: '42', extra: { sshKey: '2323' } });
  assert.deepEqual(
    api.calls.map((c) => `${c.method} ${c.url.slice(HETZNER_API.length)}`),
    ['DELETE /servers/42', 'DELETE /ssh_keys/2323'],
  );
  await p.remove(hkeys, { providerId: '404' });
  // A key whose id was not kept is found by its box's label.
  const api2 = hetznerApi({ keys: [{ id: 77, name: 'hydor-zz', labels: { hydor: 'owner-123', 'hydor-box': 'zz' } }] });
  await hetzner(api2).remove(hkeys, { providerId: '42', extra: { box: 'zz' } });
  assert.ok(api2.calls.some((c) => c.method === 'GET' && c.url.includes(`label_selector=${encodeURIComponent('hydor-box=zz')}`)));
  assert.ok(api2.calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/ssh_keys/77')));
});

test('Hetzner: this Hydor’s boxes are listed by its label, with keys left by servers already gone', async () => {
  const api = hetznerApi({
    servers: [{ id: 42, name: 'hydor-aa', status: 'running', labels: { hydor: 'owner-123', 'hydor-box': 'aa' } }],
    keys: [
      { id: 1, name: 'hydor-aa', labels: { hydor: 'owner-123', 'hydor-box': 'aa' } },
      { id: 2, name: 'hydor-bb', labels: { hydor: 'owner-123', 'hydor-box': 'bb' } },
    ],
  });
  const list = await hetzner(api).list(hkeys, 'owner-123');
  assert.deepEqual(list, [
    { providerId: '42', box: 'aa', extra: { box: 'aa' } },
    { providerId: 'ssh-key:2', box: 'bb' },
  ]);
  assert.ok(api.calls[0].url.includes(`label_selector=${encodeURIComponent('hydor=owner-123')}`));
  await hetzner(api).remove(hkeys, { providerId: 'ssh-key:2' });
  assert.ok(api.calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/ssh_keys/2')));
});

test('Hetzner: the setup script installs, runs Hydor as its own user and leaves a token', () => {
  const s = setupScript({ repo: 'https://github.com/algoprog/hydor.git', ref: 'v0.130.0', name: 'hydor-x' });
  assert.match(s, /echo running > \/var\/lib\/hydor-setup\.state/);
  assert.match(s, /systemctl enable --now hydor/);
  assert.match(s, /sudo -u hydor -H bash -ec/);
  assert.match(s, /echo done > \/var\/lib\/hydor-setup\.state$/);
  assert.match(userData({ repo: 'r', ref: 'v1', name: 'n' }, { access: 'ssh-ed25519 AAAA x', identity: { publicKey: 'ssh-ed25519 BBBB', privateKey: '-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----' } }), /runcmd:\n {2}- \[bash, -c, "\/usr\/local\/sbin\/hydor-setup > \/var\/log\/hydor-setup\.log 2>&1"\]/);
});

// ---- Modal --------------------------------------------------------------------------------------------------------------

/** A stand-in for the `modal` package: what it was asked, and sandboxes that answer commands. */
function modalSdk(o: { refuse?: boolean; gone?: boolean } = {}) {
  const log: { op: string; args?: unknown }[] = [];
  const sandboxes = new Map<string, { tags: Record<string, string>; terminated: boolean }>();
  const proc = (cmd: string[], stdin: Uint8Array[]): ModalProcess => {
    const script = cmd[2] ?? '';
    const out = script.includes('access-token') ? `Made an access token for hydor-x:\n${TOKEN}\n` : script.includes('cat >') ? '' : 'ok\n';
    return {
      stdin: { writeBytes: async (b) => void stdin.push(b) },
      stdout: { readText: async () => out, readBytes: async () => new TextEncoder().encode(out) },
      stderr: { readText: async () => '', readBytes: async () => new Uint8Array() },
      closeStdin: async () => {},
      wait: async () => 0,
    };
  };
  const sandbox = (id: string): ModalSandbox => ({
    sandboxId: id,
    exec: async (command, params) => {
      const stdin: Uint8Array[] = [];
      log.push({ op: 'exec', args: { command, params, stdin } });
      return proc(command, stdin);
    },
    tunnels: async () => ({ [BOX_PORT]: { url: `https://${id}-8790.modal.host` } }),
    terminate: async () => {
      if (o.gone) throw Object.assign(new Error('Sandbox not found'), { name: 'NotFoundError' });
      log.push({ op: 'terminate', args: id });
      sandboxes.get(id)!.terminated = true;
    },
    getTags: async () => sandboxes.get(id)?.tags ?? {},
  });
  class Client implements ModalClientLike {
    constructor(params: { tokenId: string; tokenSecret: string }) {
      log.push({ op: 'client', args: params });
      if (o.refuse) throw new Error('UNAUTHENTICATED: Token missing or invalid');
    }
    apps = { fromName: async (name: string, p?: unknown) => (log.push({ op: 'app', args: { name, p } }), { appId: 'ap-1' }) };
    images = {
      fromRegistry: (tag: string) => {
        const cmds: string[] = [];
        const img = { dockerfileCommands: (c: string[]) => (cmds.push(...c), img), build: async () => (log.push({ op: 'build', args: { tag, cmds } }), img) };
        return img;
      },
    };
    sandboxes = {
      create: async (_app: unknown, _image: unknown, params?: Record<string, unknown>) => {
        const id = `sb-${sandboxes.size + 1}`;
        sandboxes.set(id, { tags: (params?.tags as Record<string, string>) ?? {}, terminated: false });
        log.push({ op: 'create', args: params });
        return sandbox(id);
      },
      fromId: async (id: string) => sandbox(id),
      list: (params?: { tags?: Record<string, string> }) =>
        (async function* () {
          log.push({ op: 'list', args: params });
          for (const [id, s] of sandboxes) if (!s.terminated && Object.entries(params?.tags ?? {}).every(([k, v]) => s.tags[k] === v)) yield sandbox(id);
        })(),
    };
    close() {
      log.push({ op: 'close' });
    }
  }
  const sdk: ModalSdk = { ModalClient: Client };
  return { sdk, log, sandboxes };
}
const mkeys = { [MODAL_ID]: 'ak-modal-token-id-0001', [MODAL_SECRET]: 'as-modal-token-secret-0001' };

test('Modal: sizes from its sandbox prices, with GPUs', () => {
  const sizes = modalSizes();
  const t4 = sizes.find((s) => s.id === 'gpu-t4')!;
  assert.equal(t4.gpu, 'T4');
  // 2 cores and 16 GiB at sandbox prices, and a T4: per second, times 3600.
  assert.equal(t4.usdPerHour, Math.round((2 * 0.00003942 + 16 * 0.00000667 + 0.00015) * 3600 * 1e6) / 1e6);
  assert.ok(sizes.find((s) => s.id === 'cpu-2')!.usdPerHour < t4.usdPerHour);
  assert.ok(sizes.every((s) => s.cpus > 0 && s.memoryGb > 0));
});

test('Modal: a sandbox from an image with Hydor in it, a GPU when picked, its tunnel and a token', async () => {
  const m = modalSdk();
  const p = new ModalProvider(async () => m.sdk);
  const s = spec({ size: modalSizes().find((x) => x.id === 'gpu-l4')! });
  const h = await p.create(mkeys, s, say);
  assert.equal(h.providerId, 'sb-1');
  assert.deepEqual(m.log[0], { op: 'client', args: { tokenId: mkeys[MODAL_ID], tokenSecret: mkeys[MODAL_SECRET] } });
  assert.deepEqual(m.log.find((x) => x.op === 'app')!.args, { name: MODAL_APP, p: { createIfMissing: true } });
  const build = m.log.find((x) => x.op === 'build')!.args as { tag: string; cmds: string[] };
  assert.equal(build.tag, 'node:22-bookworm');
  assert.equal(build.cmds.length, 1);
  assert.match(build.cmds[0], /^RUN echo [A-Za-z0-9+/=]+ \| base64 -d \| bash -e$/, 'one layer, built once for every box of this version');
  const installed = Buffer.from(build.cmds[0].split(' ')[2], 'base64').toString();
  assert.match(installed, /v0\.130\.0/, 'this version’s tag');
  assert.ok(!installed.includes(mkeys[MODAL_SECRET]));
  const params = m.log.find((x) => x.op === 'create')!.args as Record<string, any>;
  assert.equal(params.gpu, 'L4');
  assert.equal(params.cpu, 2);
  assert.equal(params.memoryMiB, 16 * 1024);
  assert.deepEqual(params.encryptedPorts, [BOX_PORT]);
  assert.equal(params.timeoutMs, 24 * 3_600_000);
  assert.deepEqual(params.tags, { hydor: 'owner-123', 'hydor-box': s.box });
  assert.match(params.command.join(' '), /HOST=0\.0\.0\.0/);
  const ready = await p.prepare(mkeys, s, h, say);
  assert.deepEqual(ready.address, { via: 'url', url: 'https://sb-1-8790.modal.host' });
  assert.equal(ready.token, TOKEN);
  assert.ok(ready.endsAt && ready.endsAt > Date.now() + 23 * 3_600_000);
  assert.ok(m.log.filter((x) => x.op === 'client').length === m.log.filter((x) => x.op === 'close').length, 'every client is closed');
});

test('Modal: what goes in to a command goes as bytes on its input, never in the command', async () => {
  const m = modalSdk();
  const p = new ModalProvider(async () => m.sdk);
  const secret = Buffer.from('sk-ant-secret-for-the-box');
  const r = await p.exec(mkeys, spec(), { providerId: 'sb-9' }, 'cat > "$HOME/.claude/hydor-key"', { stdin: secret });
  assert.equal(r.code, 0);
  const e = m.log.find((x) => x.op === 'exec')!.args as { command: string[]; params: Record<string, unknown>; stdin: Uint8Array[] };
  assert.deepEqual(e.command.slice(0, 2), ['bash', '-c']);
  assert.equal(e.params.mode, 'binary');
  assert.ok(!e.command.join(' ').includes('sk-ant'));
  assert.equal(Buffer.concat(e.stdin).toString(), 'sk-ant-secret-for-the-box');
});

test('Modal: removing terminates the sandbox (one gone already is no error), and listing finds this Hydor’s by tag', async () => {
  const m = modalSdk();
  const p = new ModalProvider(async () => m.sdk);
  const a = await p.create(mkeys, spec({ size: modalSizes()[0] }), say);
  await p.create(mkeys, spec({ size: modalSizes()[0], owner: 'someone-else' }), say);
  assert.deepEqual(
    (await p.list(mkeys, 'owner-123')).map((x) => x.providerId),
    [a.providerId],
  );
  await p.remove(mkeys, a);
  assert.ok(m.log.some((x) => x.op === 'terminate' && x.args === a.providerId));
  assert.deepEqual(await p.list(mkeys, 'owner-123'), []);
  await new ModalProvider(async () => modalSdk({ gone: true }).sdk).remove(mkeys, { providerId: 'sb-x' });
});

test('Modal: a refused token, or none, is said plainly', async () => {
  const p = new ModalProvider(async () => modalSdk({ refuse: true }).sdk);
  await assert.rejects(p.list(mkeys, 'o'), (e: ProviderError) => e.final && /Modal refused the token/.test(e.message) && !e.message.includes(mkeys[MODAL_SECRET]));
  await assert.rejects(new ModalProvider(async () => modalSdk().sdk).list({ [MODAL_ID]: 'ak-x' }, 'o'), (e: ProviderError) => e.status === 401);
});

// ---- E2B ----------------------------------------------------------------------------------------------------------------

/** A stand-in for the `e2b` package. */
function e2bSdk(o: { templateThere?: boolean; hobby?: boolean; refuse?: boolean; failExit?: number } = {}) {
  const log: { op: string; args?: unknown }[] = [];
  const files = new Map<string, Uint8Array>();
  const live = new Map<string, { metadata: Record<string, string>; killed?: boolean }>();
  const box = (id: string): E2BSandbox => ({
    sandboxId: id,
    getHost: (port: number) => `${port}-${id}.e2b.app`,
    commands: {
      run: async (cmd: string, opts?: Record<string, unknown>) => {
        log.push({ op: 'run', args: { cmd, opts } });
        if (o.failExit) throw Object.assign(new Error(`exit status ${o.failExit}`), { name: 'CommandExitError', exitCode: o.failExit, stdout: '', stderr: 'it failed' });
        return { exitCode: 0, stdout: cmd.includes('access-token') ? `${TOKEN}\n` : 'ok\n', stderr: '' };
      },
    },
    files: {
      write: async (p: string, data: string | ArrayBuffer) => {
        files.set(p, new Uint8Array(typeof data === 'string' ? new TextEncoder().encode(data) : data));
        log.push({ op: 'write', args: p });
      },
    },
  });
  const builder = (): E2BTemplateStart => {
    const steps: string[] = [];
    const b: E2BTemplateBuilder & E2BTemplateStart & { steps: string[] } = {
      steps,
      fromImage: (i) => (steps.push(`from ${i}`), b),
      setUser: (u) => (steps.push(`user ${u}`), b),
      runCmd: (c, opt) => (steps.push(`run(${opt?.user}) ${c}`), b),
    };
    return b;
  };
  const check = (opts: Record<string, unknown>) => {
    if (o.refuse) throw Object.assign(new Error('401: Invalid API key'), { name: 'AuthenticationError' });
    assert.equal(opts.apiKey, ekeys[E2B_KEY]);
  };
  const sdk: E2BSdk = {
    Sandbox: {
      create: async (template, opts) => {
        check(opts);
        log.push({ op: 'create', args: { template, opts } });
        if (o.hobby && (opts.timeoutMs as number) > 3_600_000) throw new Error('400: Timeout cannot be greater than 1 hours');
        const id = `i${live.size + 1}`;
        live.set(id, { metadata: opts.metadata as Record<string, string> });
        return box(id);
      },
      connect: async (id, opts) => (check(opts), box(id)),
      kill: async (id, opts) => {
        check(opts);
        log.push({ op: 'kill', args: id });
        const s = live.get(id);
        if (!s || s.killed) return false;
        s.killed = true;
        return true;
      },
      list: (opts) => {
        check(opts);
        log.push({ op: 'list', args: opts.query });
        let done = false;
        return {
          get hasNext() {
            return !done;
          },
          nextItems: async () => {
            done = true;
            const want = ((opts.query as { metadata?: Record<string, string> })?.metadata ?? {}) as Record<string, string>;
            return [...live].filter(([, s]) => !s.killed && Object.entries(want).every(([k, v]) => s.metadata[k] === v)).map(([sandboxId, s]) => ({ sandboxId, metadata: s.metadata }));
          },
        };
      },
    },
    Template: Object.assign(builder, {
      exists: async (name: string, opts: Record<string, unknown>) => (check(opts), log.push({ op: 'exists', args: name }), !!o.templateThere),
      build: async (t: E2BTemplateBuilder, name: string, opts: Record<string, unknown>) => {
        check(opts);
        log.push({ op: 'build', args: { steps: (t as unknown as { steps: string[] }).steps, name, cpuCount: opts.cpuCount, memoryMB: opts.memoryMB } });
        (opts.onBuildLogs as (l: { message: string }) => void)?.({ message: 'Step 2/3: npm ci' });
        return {};
      },
    }),
  };
  return { sdk, log, files };
}
const ekeys = { [E2B_KEY]: 'e2b_0123456789abcdef0123456789abcdef' };

test('E2B: sizes priced per vCPU and GB by the second', () => {
  const s = e2bSizes();
  assert.deepEqual(
    s.map((x) => x.id),
    ['2x4', '4x8', '8x8'],
  );
  assert.equal(s[0].usdPerHour, Math.round((2 * 0.000014 + 4 * 0.0000045) * 3600 * 1e6) / 1e6);
  assert.equal(templateName('0.130.0', '2x4'), 'hydor-0-130-0-2x4');
});

test('E2B: the template is built once per version and size, then a sandbox lives 24 hours with this Hydor’s tag', async () => {
  const e = e2bSdk();
  const p = new E2BProvider(async () => e.sdk);
  const s = spec({ size: e2bSizes()[1] });
  const notes: string[] = [];
  const h = await p.create(ekeys, s, (_st, n) => n && notes.push(n));
  const build = e.log.find((x) => x.op === 'build')!.args as { steps: string[]; name: string; cpuCount: number; memoryMB: number };
  assert.equal(build.name, 'hydor-0-130-0-4x8');
  assert.equal(build.cpuCount, 4);
  assert.equal(build.memoryMB, 8 * 1024);
  assert.equal(build.steps[0], 'from node:22-bookworm');
  assert.match(build.steps[2], /^run\(root\) echo [A-Za-z0-9+/=]+ \| base64 -d \| bash -e$/);
  assert.ok(notes.includes('Step 2/3: npm ci'), 'the build’s log is shown');
  const c = e.log.find((x) => x.op === 'create')!.args as { template: string; opts: Record<string, unknown> };
  assert.equal(c.template, 'hydor-0-130-0-4x8');
  assert.equal(c.opts.timeoutMs, 24 * 3_600_000);
  assert.deepEqual(c.opts.metadata, { hydor: 'owner-123', 'hydor-box': s.box });
  assert.ok(Number(h.extra?.endsAt) > Date.now() + 23 * 3_600_000);
  // Built already: the next box starts at once.
  const again = e2bSdk({ templateThere: true });
  await new E2BProvider(async () => again.sdk).create(ekeys, s, say);
  assert.ok(!again.log.some((x) => x.op === 'build'));
});

test('E2B: on the free plan a sandbox lives an hour, and the box says so', async () => {
  const e = e2bSdk({ templateThere: true, hobby: true });
  const h = await new E2BProvider(async () => e.sdk).create(ekeys, spec({ size: e2bSizes()[0] }), say);
  const end = Number(h.extra?.endsAt);
  assert.ok(end < Date.now() + 61 * 60_000 && end > Date.now() + 59 * 60_000);
});

test('E2B: Hydor starts in the background, is reached at its port’s address, and gives a token', async () => {
  const e = e2bSdk({ templateThere: true });
  const p = new E2BProvider(async () => e.sdk);
  const s = spec({ size: e2bSizes()[0] });
  const h = await p.create(ekeys, s, say);
  const r = await p.prepare(ekeys, s, h, say);
  assert.deepEqual(r.address, { via: 'url', url: `https://${BOX_PORT}-i1.e2b.app` });
  assert.equal(r.token, TOKEN);
  const bg = e.log.find((x) => x.op === 'run')!.args as { cmd: string; opts: Record<string, unknown> };
  assert.equal(bg.opts.background, true);
  assert.match(bg.cmd, /HOST=0\.0\.0\.0/);
});

test('E2B: input goes as a file the command reads and removes; a nonzero exit is a result', async () => {
  const e = e2bSdk();
  const p = new E2BProvider(async () => e.sdk);
  await p.exec(ekeys, spec(), { providerId: 'i1' }, 'cat > key', { stdin: Buffer.from('the-secret-value') });
  const file = e.log.find((x) => x.op === 'write')!.args as string;
  assert.match(file, /^\/tmp\/hydor-in-[0-9a-f]{12}$/);
  assert.equal(new TextDecoder().decode(e.files.get(file)), 'the-secret-value');
  const run = e.log.find((x) => x.op === 'run')!.args as { cmd: string };
  assert.ok(!run.cmd.includes('the-secret-value'));
  assert.ok(run.cmd.includes(`< ${file}`) && run.cmd.includes(`rm -f ${file}`));
  const failing = new E2BProvider(async () => e2bSdk({ failExit: 3 }).sdk);
  const r = await failing.exec(ekeys, spec(), { providerId: 'i1' }, 'exit 3');
  assert.deepEqual(r, { code: 3, out: '', err: 'it failed' });
});

test('E2B: killing and listing by this Hydor’s tag; a refused key is said plainly', async () => {
  const e = e2bSdk({ templateThere: true });
  const p = new E2BProvider(async () => e.sdk);
  const a = await p.create(ekeys, spec({ size: e2bSizes()[0] }), say);
  await p.create(ekeys, spec({ size: e2bSizes()[0], owner: 'another' }), say);
  assert.deepEqual(
    (await p.list(ekeys, 'owner-123')).map((x) => x.providerId),
    [a.providerId],
  );
  assert.deepEqual(e.log.find((x) => x.op === 'list')!.args, { metadata: { hydor: 'owner-123' } });
  await p.remove(ekeys, a);
  await p.remove(ekeys, a);
  assert.deepEqual(await p.list(ekeys, 'owner-123'), []);
  await assert.rejects(new E2BProvider(async () => e2bSdk({ refuse: true }).sdk).list(ekeys, 'x'), (err: ProviderError) => err.final && /E2B refused the API key/.test(err.message) && !err.message.includes(ekeys[E2B_KEY]));
});

// ---- run ----------------------------------------------------------------------------------------------------------------

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}\n`, e);
    process.exitCode = 1;
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${passed}/${tests.length} cloud provider tests passed`);
