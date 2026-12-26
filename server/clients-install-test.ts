// Script tests for how the app installs the agents' programs (server/clients.ts install), with the real npm and a small
// registry of stand-in packages made like Claude Code's: a stub as its command, the program itself in a package for each
// platform, and an install script that puts it in the stub's place. What an npm killed in the middle leaves (packages set
// aside, a stub that can't be run, every later install failing with ENOTEMPTY) is made for real, then put right; an
// install under way, cut short or of a version that does not work leaves the program in use as it was.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/clients-install-test.ts
//   DATA_DIR=/tmp/hydor-test-clients-install node dist/dev/clients-install-test.js
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { CLIENTS_BIN, CLIENTS_DIR, clients, clientUpdates, clientUpdatesRunning, ensureClaude, ensureCommand, install, lookup, managedVersion, npmWhy, PACKAGES, repairClients, startClientUpdates, tidyClients, watchClients } from './clients.ts';
import { config } from './config.ts';
import { openDb } from './db.ts';
import { agentBaseEnv } from './env.ts';
import { which } from './platform.ts';

const inTmp = ['/tmp/', '/private/tmp/', fs.realpathSync(os.tmpdir()) + path.sep, os.tmpdir() + path.sep].some((d) => config.dataDir.startsWith(d));
if (!inTmp) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
if (process.platform === 'win32') {
  console.log('clients-install tests: not on Windows (the stand-in programs are shell scripts)');
  process.exit(0);
}

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-clients-install-')));
// The data folder is reached through a link, as /tmp is on a Mac and a data folder kept on another disk: npm minds.
if (!process.env.HYDOR_TEST_LINKED) {
  fs.mkdirSync(path.join(tmp, 'real'));
  fs.symlinkSync(path.join(tmp, 'real'), path.join(tmp, 'link'));
  const r = spawnSync(process.execPath, [process.argv[1]], { stdio: 'inherit', env: { ...process.env, HYDOR_TEST_LINKED: '1', DATA_DIR: path.join(tmp, 'link') } });
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(r.status ?? 1);
}
const db = openDb(path.join(tmp, 'test.db'));
const here = `${process.platform}-${process.arch}`;

// ---- a registry of stand-ins -------------------------------------------------------------------

const tarballs = new Map<string, Buffer>();
const docs = new Map<string, { name: string; 'dist-tags': Record<string, string>; versions: Record<string, object> }>();
/** Downloads of these wait until they are let go, as on a slow network. */
const held = new Set<string>();
const waiting: (() => void)[] = [];
let origin = '';

function publish(name: string, version: string, json: object, files: Record<string, string>) {
  const dir = fs.mkdtempSync(path.join(tmp, 'pkg-'));
  const at = path.join(dir, 'package');
  const all = { ...files, 'package.json': JSON.stringify({ name, version, ...json }) };
  for (const [f, body] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(at, f)), { recursive: true });
    fs.writeFileSync(path.join(at, f), body, { mode: 0o644 });
  }
  const file = `${name.replace(/[@/]/g, '_')}-${version}.tgz`;
  execFileSync('tar', ['-czf', path.join(dir, file), '-C', dir, 'package'], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
  const data = fs.readFileSync(path.join(dir, file));
  tarballs.set(file, data);
  const doc = docs.get(name) ?? { name, 'dist-tags': {}, versions: {} };
  doc.versions[version] = { name, version, ...json, dist: { tarball: `${origin}/-/${file}`, integrity: `sha512-${crypto.createHash('sha512').update(data).digest('base64')}` } };
  doc['dist-tags'].latest = version;
  docs.set(name, doc);
  return file;
}

/** A program as Claude Code is packed; `body`: the program itself. */
function program(cmd: string, version: string, body = `echo "${version} (stand-in)"`) {
  const pkg = PACKAGES[cmd].pkg;
  const platform = `${pkg}-${here}`;
  const native = publish(platform, version, { os: [process.platform], cpu: [process.arch] }, { program: `#!/bin/sh\n${body}\n` });
  publish(
    pkg,
    version,
    { bin: { [cmd]: 'bin/program.exe' }, scripts: { postinstall: 'node install.cjs' }, optionalDependencies: { [platform]: version, [`${pkg}-elsewhere`]: version } },
    {
      'bin/program.exe': 'echo "the program is not installed" >&2\nexit 1\n',
      'install.cjs': `const fs = require('fs'); const to = require('path').join(__dirname, 'bin/program.exe'); fs.rmSync(to); fs.copyFileSync(require.resolve('${platform}/program'), to); fs.chmodSync(to, 0o755);`,
    },
  );
  publish(`${pkg}-elsewhere`, version, { os: ['sunos'], cpu: ['s390x'] }, { program: '' });
  return native;
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url ?? '');
  const file = url.startsWith('/-/') && url.slice(3);
  if (file && tarballs.has(file)) {
    const send = () => res.end(tarballs.get(file));
    return held.has(file) ? void waiting.push(send) : send();
  }
  const doc = docs.get(url.slice(1));
  res.statusCode = doc ? 200 : 404;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(doc ?? { error: 'not found' }));
});

// ---- the tests -----------------------------------------------------------------------------------

const until = async (what: string, ok: () => boolean, ms = 60_000) => {
  for (const t = Date.now(); !ok(); await new Promise((r) => setTimeout(r, 20))) if (Date.now() - t > ms) throw new Error(`waited too long: ${what}`);
};
const cmd = 'auggie';
const live = path.join(CLIENTS_DIR, 'node_modules');
const scope = path.join(live, '@augmentcode');
const bin = path.join(CLIENTS_BIN, cmd);
const says = (file = bin) => {
  const r = spawnSync(file, ['--version'], { encoding: 'utf8' });
  return r.error ? (r.error as NodeJS.ErrnoException).code : r.stdout.trim();
};
/** What an install must never leave: unfinished folders beside the app's, and packages npm set aside. */
const leftovers = () => [...fs.readdirSync(config.dataDir).filter((n) => /^clients\./.test(n)), ...fs.readdirSync(live), ...(fs.existsSync(scope) ? fs.readdirSync(scope) : [])].filter((n) => /^clients\.|^\..+-[A-Za-z0-9]{8}$/.test(n));
const clean = () => until(`nothing left over (${leftovers()})`, () => leftovers().length === 0, 10_000);

const npmPath = fs.existsSync(path.join(path.dirname(process.execPath), 'npm')) ? path.join(path.dirname(process.execPath), 'npm') : 'npm';
const npmArgs = (spec: string) => ['install', '--prefix', CLIENTS_DIR, spec, '--no-audit', '--no-fund', '--loglevel=error'];

/** npm on the app's folder itself, to its end (not waited for in one go: the registry answers from this process). */
const npmItself = (spec: string) =>
  new Promise<{ status: number | null; stderr: string }>((resolve) => {
    const npm = spawn(npmPath, npmArgs(spec), { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    npm.stderr.on('data', (d: Buffer) => (stderr += d));
    npm.on('close', (status) => resolve({ status, stderr }));
  });

/** npm at work on the app's folder itself, as the app ran it before, killed while a download holds it up: what users were left with. */
async function killedMidway(version: string, file: string) {
  held.add(file);
  fs.rmSync(path.join(tmp, 'cache'), { recursive: true, force: true });
  const npm = spawn(npmPath, npmArgs(`${PACKAGES[cmd].pkg}@${version}`), { stdio: 'ignore', detached: true });
  await until('npm sets the old packages aside', () => fs.readdirSync(scope).some((n) => n.startsWith('.')) && waiting.length > 0);
  process.kill(-npm.pid!, 'SIGKILL');
  await new Promise((r) => npm.on('exit', r));
  held.delete(file);
  waiting.length = 0;
}

const main = async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  Object.assign(process.env, { npm_config_registry: origin, npm_config_cache: path.join(tmp, 'cache'), npm_config_userconfig: path.join(tmp, 'npmrc'), npm_config_update_notifier: 'false', npm_config_fetch_retries: '0' });
  delete process.env.npm_config_ignore_scripts;
  const updated: string[][] = [];
  watchClients(db, (ids) => updated.push(ids));

  if (which(cmd, agentBaseEnv(), (d) => d === CLIENTS_BIN)) {
    console.log(`clients-install tests: skipped, this computer has a ${cmd} of its own`);
    return;
  }

  // A first install, when the program is needed.
  program(cmd, '1.0.0');
  assert.equal(await ensureCommand(cmd), bin);
  assert.equal(says(), '1.0.0 (stand-in)');
  assert.equal(managedVersion(cmd), '1.0.0');
  const lock = Object.keys(JSON.parse(fs.readFileSync(path.join(CLIENTS_DIR, 'package-lock.json'), 'utf8')).packages);
  assert.ok(lock.includes(`node_modules/${PACKAGES[cmd].pkg}`) && !lock.some((k) => k.startsWith('..')), 'npm’s lock names its own folder only');
  await clean();

  // npm killed in the middle of an update leaves no program, and npm by itself fails from then on.
  const held11 = program(cmd, '1.1.0');
  await killedMidway('1.1.0', held11);
  assert.notEqual(says(), '1.0.0 (stand-in)', 'the program is gone');
  assert.ok(leftovers().length > 0, 'packages set aside are left');
  const again = await npmItself(`${PACKAGES[cmd].pkg}@1.1.0`);
  assert.notEqual(again.status, 0, 'npm by itself does not get over it');
  assert.match(again.stderr, /ENOTEMPTY/);
  assert.match(npmWhy(again.stderr), /^ENOTEMPTY: directory not empty, rename /, 'said without npm’s codes and its log’s place');
  assert.equal((await clients()).find((c) => c.id === cmd)?.source, 'missing', 'a copy that can’t be run does not count as installed');

  // The next start of the app installs it again, as it was.
  assert.deepEqual(await repairClients(), [cmd]);
  assert.equal(says(), '1.0.0 (stand-in)');
  await clean();
  assert.deepEqual(await repairClients(), [], 'once');

  // And so does the first need of it, when that comes first (Sign in, a session).
  await killedMidway('1.1.0', held11);
  assert.equal(await ensureCommand(cmd), bin);
  assert.equal(says(), '1.0.0 (stand-in)');
  fs.chmodSync(fs.realpathSync(bin), 0o644);
  assert.equal(says(), 'EACCES', 'as users saw it: spawn … EACCES');
  assert.equal(await ensureCommand(cmd), bin);
  assert.equal(says(), '1.0.0 (stand-in)', 'one that can’t be run is installed again');
  // The stub, able to run but not the program: an install whose script never ran.
  fs.writeFileSync(fs.realpathSync(bin), '#!/bin/sh\necho "the program is not installed" >&2\nexit 1\n', { mode: 0o755 });
  assert.equal(await ensureCommand(cmd), bin);
  assert.equal(says(), '1.0.0 (stand-in)');

  // While an update downloads, the program in use stays; an app that stops then leaves it so.
  held.add(held11);
  fs.rmSync(path.join(tmp, 'cache'), { recursive: true, force: true });
  const update = install(cmd, '1.1.0');
  await until('the download is asked for', () => waiting.length > 0);
  assert.equal(says(), '1.0.0 (stand-in)', 'the program in use is not touched while the new one comes');
  assert.ok(fs.readdirSync(config.dataDir).some((n) => n.startsWith('clients.next-')));
  held.delete(held11);
  for (const go of waiting.splice(0)) go();
  await update;
  assert.equal(says(), '1.1.0 (stand-in)');
  await clean();

  // Cut short as the new programs take the old ones' place: the old ones go back at the next start.
  fs.renameSync(live, path.join(config.dataDir, 'clients.old-1-1-1'));
  fs.mkdirSync(path.join(config.dataDir, 'clients.next-1-1-1'));
  tidyClients();
  assert.equal(says(), '1.1.0 (stand-in)');
  await clean();

  // A new version that does not work here never takes the place of the one that does.
  program(cmd, '1.2.0', 'echo "Illegal instruction" >&2; exit 132');
  lookup.newest = async (c) => (c === cmd ? '1.2.0' : null);
  startClientUpdates('now');
  await until('the update is done', () => !clientUpdatesRunning());
  const item = clientUpdates().last?.items.find((i) => i.id === cmd);
  assert.deepEqual({ to: item?.to, ok: item?.ok, kept: item?.kept }, { to: '1.2.0', ok: false, kept: '1.1.0' });
  assert.match(item?.error ?? '', /Illegal instruction/);
  assert.equal(says(), '1.1.0 (stand-in)');
  await assert.rejects(install(cmd, '1.2.0'), /Could not install Auggie: it does not start: .*Illegal instruction/);
  assert.equal(says(), '1.1.0 (stand-in)');
  // One that npm can't get leaves it too, and says why in a line.
  await assert.rejects(install(cmd, '9.9.9'), /Could not install Auggie: .*No matching version found/);
  assert.equal(says(), '1.1.0 (stand-in)');
  await clean();

  // Update now puts a broken one right too, though it is of the newest version already.
  fs.chmodSync(fs.realpathSync(bin), 0o644);
  lookup.newest = async (c) => (c === cmd ? '1.1.0' : null);
  updated.length = 0;
  startClientUpdates('now');
  await until('the update is done', () => !clientUpdatesRunning());
  assert.equal(says(), '1.1.0 (stand-in)');
  assert.deepEqual(updated, [[cmd]]);

  // Two programs at once: one after the other, and both are there.
  program('qwen', '3.0.0');
  program(cmd, '1.3.0');
  await Promise.all([install('qwen'), install(cmd)]);
  assert.equal(says(), '1.3.0 (stand-in)');
  assert.equal(says(path.join(CLIENTS_BIN, 'qwen')), '3.0.0 (stand-in)');

  // Where the folder can't be moved (Windows, with a program of it running), npm changes it in place, with what an
  // earlier try left out of its way.
  await killedMidway('1.1.0', held11);
  const rename = fs.renameSync;
  fs.renameSync = ((from: fs.PathLike, to: fs.PathLike) => {
    if (String(from) === live) throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' });
    rename(from, to);
  }) as typeof fs.renameSync;
  try {
    await install(cmd, '1.3.0');
  } finally {
    fs.renameSync = rename;
  }
  assert.equal(says(), '1.3.0 (stand-in)');
  assert.equal(says(path.join(CLIENTS_BIN, 'qwen')), '3.0.0 (stand-in)', 'the others stay');
  await clean();

  // Claude Code, where this computer has none of its own: Sign in puts a broken one right.
  if (!which('claude', agentBaseEnv(), (d) => d === CLIENTS_BIN) && !process.env.CLAUDE_BIN) {
    program('claude', '2.0.0');
    const claude = path.join(CLIENTS_BIN, 'claude');
    assert.equal(await ensureClaude(), claude);
    fs.chmodSync(fs.realpathSync(claude), 0o644);
    assert.equal(says(claude), 'EACCES');
    assert.equal(await ensureClaude(), claude);
    assert.equal(says(claude), '2.0.0 (stand-in)');
  } else console.log('clients-install tests: Claude Code’s part left out, this computer has one of its own');
};

main()
  .then(() => {
    console.log('clients-install tests passed');
    return 0;
  })
  .catch((e) => {
    console.error(e);
    return 1;
  })
  .then((code) => {
    db.close();
    server.closeAllConnections();
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(code);
  });
