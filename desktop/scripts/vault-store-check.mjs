// The vault's key and the system's real key store, with the packed app (server/connections/vault-key.ts, desktop/vault-key.cjs):
//   1. A server without the app (the app's own server and Node.js, copied out as smoke.mjs does) makes vault.key and
//      keeps a key (a secret) and a signature's picture sealed with it; its marker of a server without the app is then
//      taken away, as 30 days would.
//   2. The packed app starts on that data folder (as launch-test.mjs starts it). With a real store (the macOS Keychain,
//      Windows' DPAPI, a GNOME keyring) it seals the key: vault.key.sealed is written, vault.key is gone, and the key is
//      replaced (the sealed ring holds a new key and the old one, and the secret and the picture are sealed again with
//      the new one, which takes opening them). Without one (Linux with no keyring), the key stays in vault.key as it was.
//      Either way the picture opens through its route, which has to unseal it, the same bytes as before.
//   3. The app quits and starts again: the same, the store asked again for the key.
// A Mac does it in a keychain of the check's own (the user's default and search list, put back after), so nothing of the
// runner's login keychain is used or left; Linux with a home of its own; Windows as launch-test.mjs does.
//   node desktop/scripts/vault-store-check.mjs <the app's program>
//   dbus-run-session -- node desktop/scripts/vault-store-check.mjs <the app's program> --keyring   (Linux: a GNOME keyring of its own)
// With --keyring it starts gnome-keyring-daemon (unlocked, secrets only) on that session's bus and tells the app it is on
// GNOME, so Chromium picks libsecret; when no keyring can be started there it says so and checks nothing more.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const program = process.argv[2] && path.resolve(process.argv[2]);
const KEYRING = process.argv.includes('--keyring');
const MAC = process.platform === 'darwin';
const WIN = process.platform === 'win32';
const LINUX = !MAC && !WIN;
if (!program || !fs.existsSync(program) || (KEYRING && !LINUX)) {
  console.error('usage: node vault-store-check.mjs <the app’s program> [--keyring (Linux, under dbus-run-session)]');
  process.exit(2);
}
// Linux without a keyring: the key stays in its file. Everywhere else: sealed.
const SEALS = !LINUX || KEYRING;
const res = MAC ? path.resolve(program, '../../Resources') : path.join(path.dirname(program), 'resources');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-vault-'));
const home = path.join(tmp, 'home');
const data = path.join(tmp, 'data');
for (const d of [home, data]) fs.mkdirSync(d, { recursive: true });
const SECRET = 'VAULT_CHECK_TOKEN';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const keyId = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 8);
const sealedFile = path.join(data, 'vault.key.sealed');
const keyFile = path.join(data, 'vault.key');

// ---- cleaning up, on every way out ----------------------------------------------------------------------------------
const undo = [];
let cleaned = false;
function cleanup() {
  if (cleaned) return;
  cleaned = true;
  for (const f of undo.reverse()) {
    try {
      f();
    } catch (e) {
      console.warn(`(cleaning up: ${e.message})`);
    }
  }
  // Windows lets go of a stopped program's files a moment later; a scratch folder left behind is no fault of the app.
  const rm = () => {
    try {
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    } catch (e) {
      console.warn(`Could not remove ${tmp} (${e.code ?? e.message}); left for the system to clear.`);
    }
  };
  if (WIN) spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},2000)']);
  rm();
}
let failures = 0;
const fail = (why) => {
  failures++;
  console.error(`FAIL ${why}`);
};
const ok = (what) => console.log(`ok   ${what}`);
// A keychain that asks the person, or a store that never answers, fails here rather than holding the release.
const deadline = setTimeout(() => {
  fail('the check took more than 7 minutes (a key store asking for a password, or an app that does not start)');
  dumpLogs();
  cleanup();
  process.exit(1);
}, 7 * 60_000);
deadline.unref();
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => (cleanup(), process.exit(1)));

// ---- a key store of the check's own ---------------------------------------------------------------------------------
const env0 = { ...process.env, HYDOR_EMBED: 'off', HYDOR_SUGGEST: 'off', CLAUDE_CONFIG_DIR: path.join(home, '.claude'), CODEX_HOME: path.join(home, '.codex') };
let keychain = null;
if (MAC) {
  // A keychain made for the check, unlocked, the user's default and the only one searched while it runs (as sign.cjs
  // makes one to sign with): Electron's safeStorage keeps its key there, and the runner's own are put back after.
  const security = (...a) => execFileSync('security', a, { encoding: 'utf8' });
  const unquote = (s) => s.trim().replace(/^"|"$/g, '');
  const list = security('list-keychains', '-d', 'user').split('\n').map(unquote).filter(Boolean);
  const def = unquote(security('default-keychain', '-d', 'user'));
  keychain = path.join(tmp, 'hydor-vault-check.keychain-db');
  const password = crypto.randomBytes(18).toString('base64url');
  try {
    security('create-keychain', '-p', password, keychain);
    undo.push(() => security('delete-keychain', keychain));
    undo.push(() => security('list-keychains', '-d', 'user', '-s', ...list));
    if (def) undo.push(() => security('default-keychain', '-d', 'user', '-s', def));
    security('set-keychain-settings', '-lut', '21600', keychain);
    security('unlock-keychain', '-p', password, keychain);
    security('list-keychains', '-d', 'user', '-s', keychain);
    security('default-keychain', '-d', 'user', '-s', keychain);
  } catch (e) {
    console.error(`FAIL could not make a keychain for the check: ${e.message}`);
    cleanup();
    process.exit(1);
  }
  console.log(`A keychain of the check's own: ${keychain} (the runner's default was ${def || 'none'})`);
}
let gnomeEnv = {};
if (KEYRING) {
  if (!process.env.DBUS_SESSION_BUS_ADDRESS) {
    console.error('--keyring runs under a session bus of its own: dbus-run-session -- node desktop/scripts/vault-store-check.mjs … --keyring');
    cleanup();
    process.exit(2);
  }
  const runtime = path.join(home, 'run');
  fs.mkdirSync(runtime, { recursive: true, mode: 0o700 });
  const kenv = { ...env0, HOME: home, XDG_DATA_HOME: path.join(home, '.local/share'), XDG_CONFIG_HOME: path.join(home, '.config'), XDG_RUNTIME_DIR: runtime };
  const skip = (why) => {
    console.log(`::warning::No GNOME keyring could be started here (${why}): the sealing on Linux was not checked with one.`);
    console.log(`No keyring here (${why}): nothing more to check.`);
    cleanup();
    process.exit(0);
  };
  let daemon;
  try {
    daemon = spawn('gnome-keyring-daemon', ['--foreground', '--unlock', '--components=secrets'], { env: kenv, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    skip(e.message);
  }
  let said = '';
  daemon.stdout.on('data', (d) => (said += d));
  daemon.stderr.on('data', (d) => (said += d));
  const gone = new Promise((r) => daemon.on('error', (e) => r(e.message)).on('exit', (c, s) => r(`it stopped: ${s ?? c}`)));
  // Unlocked with a password of the check's own (the login keyring is made with it).
  daemon.stdin.on('error', () => {});
  daemon.stdin.end(crypto.randomBytes(12).toString('hex'));
  undo.push(() => daemon.exitCode === null && daemon.kill());
  // It answers once a value goes in and comes back out (secret-tool, from libsecret-tools).
  let answered = false;
  for (let i = 0; i < 20 && !answered; i++) {
    const early = await Promise.race([gone, sleep(500).then(() => null)]);
    if (early) skip(`gnome-keyring-daemon: ${early}${said ? `; ${said.trim().split('\n').slice(-3).join(' / ')}` : ''}`);
    const put = spawnSync('secret-tool', ['store', '--label=hydor-vault-check', 'hydor', 'vault-check'], { env: kenv, input: 'probe', timeout: 10_000 });
    if (put.error) skip(`secret-tool: ${put.error.message}`);
    const got = spawnSync('secret-tool', ['lookup', 'hydor', 'vault-check'], { env: kenv, encoding: 'utf8', timeout: 10_000 });
    answered = put.status === 0 && got.stdout === 'probe';
  }
  if (!answered) skip(`it did not keep a value${said ? `: ${said.trim().split('\n').slice(-3).join(' / ')}` : ''}`);
  console.log('A GNOME keyring of the check’s own answers on this session’s bus.');
  // Chromium picks libsecret on GNOME (as a person's desktop says it is).
  gnomeEnv = { XDG_RUNTIME_DIR: runtime, XDG_CURRENT_DESKTOP: 'GNOME' };
}

// ---- talking to a server ----------------------------------------------------------------------------------------------
const PASSWORD = 'vault-check-password';
{
  const salt = crypto.randomBytes(16);
  const SCRYPT = { N: 1 << 15, r: 8, p: 1, keylen: 64 };
  const hash = crypto.scryptSync(PASSWORD, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 256 << 20 });
  fs.writeFileSync(path.join(data, 'auth.json'), JSON.stringify({ v: 1, salt: salt.toString('base64'), hash: hash.toString('base64'), ...SCRYPT, createdAt: Date.now() }), { mode: 0o600 });
}
const newPort = () => 20000 + Math.floor(Math.random() * 20000);
function client(port) {
  const base = `http://127.0.0.1:${port}`;
  let cookie = '';
  const call = async (method, url, body, raw = false) => {
    const r = await fetch(base + url, { method, headers: { Origin: base, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${(await r.text()).slice(0, 300)}`);
    for (const c of r.headers.getSetCookie?.() ?? []) cookie = c.split(';')[0];
    return raw ? Buffer.from(await r.arrayBuffer()) : r.json();
  };
  return {
    base,
    call,
    health: () => fetch(`${base}/api/health`).then((r) => (r.ok ? r.json() : null), () => null),
    signIn: () => call('POST', '/api/auth/login', { password: PASSWORD }),
    vault: () => call('GET', '/api/browser/browsing/passwords/vault'),
  };
}
async function waitHealth(c, proc, ms) {
  const started = Date.now();
  while (Date.now() - started < ms && proc.exitCode === null && proc.signalCode === null) {
    const h = await c.health();
    if (h) return h;
    await sleep(1000);
  }
  return null;
}
const readSealed = () => {
  try {
    return JSON.parse(fs.readFileSync(sealedFile, 'utf8'));
  } catch {
    return null;
  }
};
/** The key each sealed value names (`v1.<key id>.…`), read from the database while no server has it open. */
async function valueKeys(sigId) {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = await import('node:sqlite'));
  } catch {
    return null;
  }
  const db = new DatabaseSync(path.join(data, 'hydor.db'));
  try {
    const secret = db.prepare('select value from conn_secrets where name = ?').get(SECRET)?.value;
    const picture = db.prepare('select image from signatures where id = ?').get(sigId)?.image;
    return { secret: String(secret ?? '').split('.')[1] ?? '', picture: String(picture ?? '').split('.')[1] ?? '' };
  } finally {
    db.close();
  }
}

/** A small PNG with some ink (a signature needs a pixel that is not see-through). */
function png() {
  const w = 12;
  const h = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = y * (w * 4 + 1) + 1 + x * 4;
      if ((x + y) % 3 === 0) raw.set([20, 30, 90, 255], o);
    }
  const chunk = (type, body) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(body.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(Buffer.concat([Buffer.from(type), body])));
    return Buffer.concat([len, Buffer.from(type), body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Stops a program and what it started: Windows' whole tree, else its process group (detached) or itself. */
async function stop(proc, group) {
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  try {
    if (WIN) execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    else if (group) process.kill(-proc.pid, 'SIGTERM');
    else proc.kill('SIGTERM');
  } catch {}
  for (let i = 0; i < 40 && proc.exitCode === null && proc.signalCode === null; i++) await sleep(500);
  if (proc.exitCode === null && proc.signalCode === null) {
    try {
      if (!WIN && group) process.kill(-proc.pid, 'SIGKILL');
      else proc.kill('SIGKILL');
    } catch {}
  }
}

let output = '';
const traceFile = path.join(tmp, 'trace.log');
function dumpLogs() {
  const logs = WIN ? path.join(process.env.APPDATA ?? '', 'Hydor/logs/server.log') : MAC ? path.join(os.homedir(), 'Library/Logs/Hydor/server.log') : path.join(home, '.config/Hydor/logs/server.log');
  const tail = (f, n) => {
    try {
      return fs.readFileSync(f, 'utf8').split('\n').slice(-n).join('\n');
    } catch {
      return '(none)';
    }
  };
  console.error(`---- what the programs said\n${output.slice(-3000)}\n---- what the app did\n${tail(traceFile, 30)}\n---- server log\n${tail(logs, 40)}`);
}

try {
  // ---- 1. a server without the app keeps a secret under vault.key --------------------------------------------------------
  const headless = path.join(tmp, 'headless');
  for (const part of ['server', 'node', 'bin']) if (fs.existsSync(path.join(res, part))) fs.cpSync(path.join(res, part), path.join(headless, part), { recursive: true, verbatimSymlinks: true });
  const node = WIN ? path.join(headless, 'node/node.exe') : path.join(headless, 'node/bin/node');
  const PATH = [path.dirname(node), WIN ? null : path.join(headless, 'bin'), process.env.PATH].filter(Boolean).join(path.delimiter);
  const portA = newPort();
  const server = spawn(node, [path.join(headless, 'server/dist/server/index.js')], {
    env: { ...env0, ...(WIN ? {} : { HOME: home }), DATA_DIR: data, PORT: String(portA), NODE_ENV: 'production', HYDOR_ROOT: path.join(headless, 'server'), PATH },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (d) => (output += d));
  server.stderr.on('data', (d) => (output += d));
  undo.push(() => {
    if (server.exitCode === null && server.signalCode === null) server.kill();
  });
  if (!WIN) undo.push(() => spawnSync(path.join(headless, 'bin/tmux'), ['-S', path.join(data, 'tmux.sock'), 'kill-server'], { stdio: 'ignore' }));
  const a = client(portA);
  if (!(await waitHealth(a, server, 120_000))) throw new Error('The server without the app did not start');
  await a.signIn();
  const before = await a.vault();
  if (before.mode !== 'file' || before.why !== 'no-app') fail(`without the app the key should be in its file: ${JSON.stringify(before)}`);
  await a.call('POST', '/api/connections/secrets', { name: SECRET, value: `check-${crypto.randomBytes(12).toString('hex')}`, domains: ['example.com'] });
  const sig = (await a.call('POST', '/api/signatures', { name: 'Vault check', image: png().toString('base64') })).signature;
  const picture = await a.call('GET', `/api/signatures/${sig.id}/image`, undefined, true);
  await stop(server, false);
  const key0 = fs.readFileSync(keyFile);
  const origId = keyId(key0);
  if (key0.length !== 32) throw new Error('vault.key is not a key');
  if (fs.existsSync(sealedFile)) fail('a server without the app sealed the key');
  const keys0 = await valueKeys(sig.id);
  if (keys0 && (keys0.secret !== origId || keys0.picture !== origId)) fail(`the secret and the picture should be sealed with vault.key (${origId}): ${JSON.stringify(keys0)}`);
  // Its marker keeps the app from sealing by itself for 30 days: taken away, as if they had passed.
  const marker = path.join(data, 'server-without-app.json');
  if (!fs.existsSync(marker)) fail('a server without the app did not note it in the data folder');
  fs.rmSync(marker, { force: true });
  ok(`a server without the app keeps ${SECRET} and a signature's picture (${picture.length} bytes) under vault.key (${origId})`);

  // ---- 2 and 3. the packed app, twice --------------------------------------------------------------------------------------
  const appEnv = { ...env0, DATA_DIR: data, HYDOR_DESKTOP_TRACE: traceFile, ELECTRON_ENABLE_LOGGING: '1' };
  if (WIN) Object.assign(appEnv, { LOCALAPPDATA: path.join(home, 'Local'), HYDOR_DESKTOP_NO_COMMAND: '1' });
  // (Linux: xvfb-run's and Chromium's temporary folders in the check's own, gone with it; a stopped xvfb-run leaves its own.)
  else if (LINUX) Object.assign(appEnv, { HOME: home, TMPDIR: path.join(home, 'tmp'), XDG_CONFIG_HOME: path.join(home, '.config'), XDG_DATA_HOME: path.join(home, '.local/share'), XDG_CACHE_HOME: path.join(home, '.cache'), ...gnomeEnv });
  if (LINUX) fs.mkdirSync(appEnv.TMPDIR, { recursive: true });
  if (WIN) fs.mkdirSync(appEnv.LOCALAPPDATA, { recursive: true });
  if (LINUX && !KEYRING) {
    // No keyring at all: no session bus (nor the one $XDG_RUNTIME_DIR/bus would give), so a keyring of the person's own
    // is never reached from here, and no desktop that would pick one.
    delete appEnv.DBUS_SESSION_BUS_ADDRESS;
    delete appEnv.XDG_CURRENT_DESKTOP;
    appEnv.XDG_RUNTIME_DIR = path.join(home, 'run');
    fs.mkdirSync(appEnv.XDG_RUNTIME_DIR, { recursive: true, mode: 0o700 });
  }
  let sealedIds = null;
  for (const round of [1, 2]) {
    const port = newPort();
    const args = ['--hidden', ...(LINUX ? ['--no-sandbox'] : [])];
    const env = { ...appEnv, PORT: String(port) };
    const child = LINUX ? spawn('xvfb-run', ['-a', program, ...args], { env, stdio: ['ignore', 'pipe', 'pipe'], detached: true }) : spawn(program, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    undo.push(() => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      if (WIN) execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      else process.kill(LINUX ? -child.pid : child.pid, 'SIGKILL');
    });
    const c = client(port);
    const what = round === 1 ? 'The app' : 'Started again, the app';
    // The first start on Windows copies the server out of the app, which takes a while.
    if (!(await waitHealth(c, child, 240_000))) throw new Error(`${what} did not start its server`);
    await c.signIn();
    // Until the store has answered (and with a key file, until it is sealed and replaced), or it failed.
    let s = null;
    const done = (v) =>
      v.mode === 'locked' || !!v.error || (SEALS ? v.mode === 'sealed' && (round === 2 || readSealed()?.ids?.length === 2) : v.mode === 'file' && v.why !== 'no-app');
    for (const started = Date.now(); Date.now() - started < 120_000; await sleep(1000)) {
      s = await c.vault();
      if (done(s)) break;
    }
    // The new ring is written before the store reads it back; the values are sealed again with the new key after that.
    if (SEALS && round === 1 && done(s)) await sleep(3000);
    const picture1 = await c.call('GET', `/api/signatures/${sig.id}/image`, undefined, true).catch((e) => e);
    await stop(child, LINUX);
    // Its server goes with it (Windows' with its tree): the next start must not find this one on the data folder.
    for (let i = 0; i < 30 && (await c.health()); i++) await sleep(1000);
    if (await c.health()) throw new Error(`${what}'s server kept running after the app quit`);
    console.log(`${what}: ${JSON.stringify({ mode: s?.mode, store: s?.store, why: s?.why, error: s?.error, canSeal: s?.canSeal })}`);
    if (!s || !done(s)) fail(`${what}: the key store did not answer in 2 minutes (${JSON.stringify(s)})`);
    if (s?.mode === 'locked' || s?.error) fail(`${what}: ${s.message ?? s.error}`);
    if (Buffer.isBuffer(picture1) && picture1.equals(picture)) ok(`${what}: the signature's picture opens through its route, the same bytes`);
    else fail(`${what}: the signature's picture did not open: ${picture1 instanceof Error ? picture1.message : `${picture1?.length} other bytes`}`);
    const f = readSealed();
    const keys = await valueKeys(sig.id);
    if (SEALS) {
      if (s?.mode !== 'sealed') fail(`${what}: the key should be sealed by the system's store, not ${s?.mode}${s?.why ? ` (${s.why})` : ''}`);
      if (LINUX && s?.store !== 'gnome_libsecret') fail(`${what}: the store should be the GNOME keyring (gnome_libsecret), not ${s?.store}`);
      if (!f) fail(`${what}: no vault.key.sealed`);
      for (const p of [keyFile, `${keyFile}.next`, `${keyFile}.old`]) if (fs.existsSync(p)) fail(`${what}: ${path.basename(p)} is still there`);
      if (f && round === 1) {
        sealedIds = f.ids;
        // Replaced: a new current key, the old one kept behind it for what it sealed.
        if (f.ids.length !== 2 || f.ids[1] !== origId || f.ids[0] === origId) fail(`the key should have been replaced, the old one kept second: ids ${JSON.stringify(f.ids)}, vault.key was ${origId}`);
        else ok(`sealed by ${f.store}: vault.key is gone, and the key was replaced (${origId} → ${f.ids[0]}, the old one kept in the sealed ring)`);
      }
      if (f && round === 2) {
        if (JSON.stringify(f.ids) !== JSON.stringify(sealedIds)) fail(`started again, the sealed keys changed: ${JSON.stringify(sealedIds)} → ${JSON.stringify(f.ids)}`);
        else ok(`started again, the store opened the same sealed keys (${f.ids.join(', ')})`);
      }
      // Opening each value with the old key and sealing it with the new one is what the rotation does.
      if (keys && f && (keys.secret !== f.ids[0] || keys.picture !== f.ids[0])) fail(`${what}: the secret and the picture should be sealed with the new key ${f.ids[0]}: ${JSON.stringify(keys)}`);
      else if (keys && f && round === 1) ok(`${SECRET} and the picture were opened and sealed again with the new key (${f.ids[0]})`);
      if (MAC && round === 1) {
        const items = spawnSync('security', ['dump-keychain', keychain], { encoding: 'utf8' }).stdout ?? '';
        const service = /"svce"<blob>="([^"]*Safe Storage[^"]*)"/.exec(items)?.[1];
        console.log(service ? `The Keychain item: “${service}”, in the check's own keychain.` : '(No Safe Storage item in the check’s own keychain.)');
      }
    } else {
      if (s?.mode !== 'file' || s?.why !== 'no-store') fail(`${what}: without a keyring the key should stay in its file (no-store): ${JSON.stringify(s)}`);
      if (f) fail(`${what}: vault.key.sealed was written without a key store`);
      let same = false;
      try {
        same = fs.readFileSync(keyFile).equals(key0);
      } catch {}
      if (!same) fail(`${what}: vault.key changed`);
      else ok(`${what}: no key store (${s?.store}), so the key stays in vault.key (${origId}), as it was`);
      if (keys && (keys.secret !== origId || keys.picture !== origId)) fail(`${what}: the values should still be sealed with vault.key: ${JSON.stringify(keys)}`);
    }
    if (failures) break;
  }
} catch (e) {
  fail(e.message);
}
if (failures) dumpLogs();
clearTimeout(deadline);
cleanup();
const where = MAC ? 'the macOS Keychain' : WIN ? 'DPAPI' : KEYRING ? 'a GNOME keyring' : 'Linux without a keyring';
console.log(failures ? `${failures} failed (${where})` : SEALS ? `The vault's key went into ${where}, was replaced, and what it sealed opens, also after a restart.` : `The vault's key stays in vault.key (${where}), and what it sealed opens, also after a restart.`);
process.exitCode = failures ? 1 : 0;
