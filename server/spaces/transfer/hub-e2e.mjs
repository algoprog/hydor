// End to end: two real Hydor servers (ports 18811 and 18812, each with its own HOME, data folder and sign-in) linked as machines,
// and a project sent from one to the other through the first one's hub routes: plan, copy, copy back, move, keep in sync (changes,
// additions, deletions and a conflict on both sides, details and notes, the marks, stop syncing) and cancelling a big copy midway.
// A shared folder (one folder under two paths): told apart from another, linked with a new project and with one that was there, what
// Hydor keeps of it in step both ways (details, settings, agents, skills, notes) while nothing in the folder is ever touched; agents
// and settings on an ordinary link, and on one whose row is from before them.
// Then the other way round: b is used by a, so b lists a as a machine that uses it, and a project sent to it from b's own pages is
// handed to a, which runs the sending (copy, sync, move, refused folders, cancel) while b keeps a mirror of it.
// Last, first b asks a to let it open it (a shows the ask, says Not now, b hears it, b asks again), then a lets b open it (a is the
// laptop that b cannot reach, here: a uses b, and turns on "Let b open this machine", which answers the ask): b lists a as a
// machine reached through its own connection, its pages and sockets and API answer through connections a opens back, projects go
// both ways (b keeps a project from a in sync, and sends one of its own to a), a's restart and turning it off and on again, and b
// removing the machine, leave the two in step.
// Builds the server from this checkout, starts and stops both servers itself and removes its scratch folder.
//   node server/spaces/transfer/hub-e2e.mjs            (from the checkout's root; node_modules must be there)
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const CHECKOUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-hub-e2e-'));
const OUT = `${ROOT}/server`;
const PORTS = { a: 18811, b: 18812, c: 18813 };
const dirs = (n) => ({ home: `${ROOT}/${n}/home`, data: `${ROOT}/${n}/data`, claude: `${ROOT}/${n}/claude`, codex: `${ROOT}/${n}/codex` });
const D = { a: dirs('a'), b: dirs('b'), c: dirs('c') };

let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (ok) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn, ms = 30_000, every = 150) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await sleep(every);
  }
};

// ---- servers ----------------------------------------------------------------------------------------------------

const children = {};
const tokens = {};
// The checkout's version may be below the one that first has these routes (it is set when the lead makes the release): the servers
// run from a copy of the checkout's top folder (links to everything, a package.json with a version that has them).
const APP = `${ROOT}/app`;
function makeApp() {
  fs.mkdirSync(APP, { recursive: true });
  for (const e of fs.readdirSync(CHECKOUT)) if (!['.git', 'package.json', 'package-lock.json'].includes(e)) fs.symlinkSync(path.join(CHECKOUT, e), path.join(APP, e));
  const pkg = JSON.parse(fs.readFileSync(path.join(CHECKOUT, 'package.json'), 'utf8'));
  const since = (fs.readFileSync(path.join(CHECKOUT, 'shared/transfer.ts'), 'utf8').match(/TRANSFER_SINCE = '([\d.]+)'/) ?? [])[1] ?? '0.120.0';
  const older = (a, b) => a.split('.').map(Number).some((x, i) => x !== Number(b.split('.')[i]) && (x < Number(b.split('.')[i]) ? true : false) && a.split('.').slice(0, i).join('.') === b.split('.').slice(0, i).join('.'));
  if (older(pkg.version, since)) pkg.version = since;
  fs.writeFileSync(path.join(APP, 'package.json'), JSON.stringify(pkg));
}
const env = (n) => ({
  ...process.env,
  HYDOR_ROOT: APP,
  HOME: D[n].home,
  DATA_DIR: D[n].data,
  CLAUDE_CONFIG_DIR: D[n].claude,
  CODEX_HOME: D[n].codex,
  PORT: String(PORTS[n]),
  // Ports of their own, so neither touches the preview or web apps' ports of the app that is really running.
  PREVIEW_PORT: String(PORTS[n] + 10),
  APPS_PORT: String(PORTS[n] + 20),
  HOST: '127.0.0.1',
  HYDOR_EMBED: 'off',
  NODE_ENV: 'development',
  CLAUDE_BIN: '/bin/false',
  CODEX_BIN: '/bin/false',
  CUDA_VISIBLE_DEVICES: '',
});

async function raw(n, method, p, body, headers = {}) {
  const r = await fetch(`http://127.0.0.1:${PORTS[n]}${p}`, {
    method,
    headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(tokens[n] ? { authorization: `Bearer ${tokens[n]}` } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: r.status, json, text };
}
/** A call that must work. */
async function api(n, method, p, body) {
  const r = await raw(n, method, p, body);
  if (r.status >= 400) throw new Error(`${n} ${method} ${p} → ${r.status} ${r.text.slice(0, 300)}`);
  return r.json;
}

async function spawnServer(n, append = false) {
  for (const k of Object.values(D[n])) fs.mkdirSync(k, { recursive: true });
  const log = fs.openSync(`${ROOT}/${n}.log`, append ? 'a' : 'w');
  const child = spawn('node', [`${OUT}/index.js`], { cwd: CHECKOUT, env: env(n), stdio: ['ignore', log, log] });
  children[n] = child;
  await until(`${n} up`, async () => {
    if (child.exitCode !== null) throw new Error(`server ${n} exited: ${fs.readFileSync(`${ROOT}/${n}.log`, 'utf8').slice(-800)}`);
    return (await fetch(`http://127.0.0.1:${PORTS[n]}/api/health`).then((r) => r.ok, () => false)) || false;
  }, 60_000);
}

async function startServer(n) {
  await spawnServer(n);
  // A password, as the app asks on its first start (the setup token is in its data folder).
  const token = await until(`${n} setup token`, () => (fs.existsSync(`${D[n].data}/setup-token`) ? fs.readFileSync(`${D[n].data}/setup-token`, 'utf8').trim() : ''), 10_000);
  const r = await raw(n, 'POST', '/api/auth/setup', { token, password: 'correct horse battery staple' }, { origin: `http://127.0.0.1:${PORTS[n]}` });
  if (r.status !== 200) throw new Error(`setup ${n}: ${r.status} ${r.text}`);
  // An access token for this script (and, on b, for a to use it).
  tokens[n] = execFileSync('node', [`${OUT}/cli.js`, 'access-token', n === 'b' ? 'hub' : 'script'], { cwd: CHECKOUT, env: env(n), encoding: 'utf8' }).trim();
}

function stopAll() {
  for (const [n, c] of Object.entries(children)) {
    if (c.exitCode === null) {
      try {
        process.kill(c.pid, 'SIGTERM');
      } catch {}
    }
    void n;
  }
}

// ---- files ------------------------------------------------------------------------------------------------------

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const put = (root, rel, text, mtimeMs) => {
  const f = path.join(root, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  if (mtimeMs) fs.utimesSync(f, mtimeMs / 1000, mtimeMs / 1000);
  return f;
};
/** path → {hash, mtime} of the files a sync keeps (no .git, no node_modules, no temporary names). */
const tree = (root, o = {}) => {
  const out = {};
  const go = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (!o.git && e.name === '.git') continue;
      // What Git ignores (the logs here) is not kept in step.
      if (e.name === 'node_modules' || e.name.startsWith('.hydor-') || e.name.endsWith('.log')) continue;
      if (e.isDirectory()) go(path.join(dir, e.name), r);
      else if (e.isFile()) {
        const st = fs.statSync(path.join(dir, e.name));
        out[r] = { hash: sha(fs.readFileSync(path.join(dir, e.name))), mtime: Math.round(st.mtimeMs) };
      }
    }
  };
  go(root, '');
  return out;
};
const hashes = (t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.hash]));
const same = (x, y) => JSON.stringify(Object.entries(x).sort()) === JSON.stringify(Object.entries(y).sort());
const diff = (x, y) => {
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  return [...keys].filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])).slice(0, 8).join(', ');
};

// ---- helpers over the hub ---------------------------------------------------------------------------------------

const projects = async (n) => (await api(n, 'GET', '/api/projects')).spaces;
const projectNamed = async (n, name) => (await projects(n)).find((s) => s.name === name);
const waitTransfer = async (id, states = ['done', 'failed', 'cancelled'], ms = 60_000) =>
  until(`transfer ${id}`, async () => (await api('a', 'GET', '/api/machines/projects/transfers')).transfers.find((t) => t.id === id && states.includes(t.state)), ms, 200);
const send = async (body) => (await api('a', 'POST', '/api/machines/projects/send', body)).transfer;
const noteTexts = async (n, space) => {
  const key = (await api(n, 'GET', `/api/projects/${space}`)).memoryKey;
  return (await api(n, 'GET', `/api/memory/entries?scope=repo&key=${encodeURIComponent(key)}&kind=note`)).entries.map((e) => e.text).sort();
};
const link = async () => (await api('a', 'GET', '/api/machines/projects/links')).links[0];
/** Waits for a round that started after now to end with the state ok. */
async function roundDone(after, ms = 40_000) {
  return until('a round', async () => {
    const l = await link();
    return l && l.state === 'ok' && (l.at ?? 0) > after ? l : null;
  }, ms, 200);
}

/** A page's socket (/ws) on a server, with the frames it has heard (it resolves once the server has said hello). */
const listen = (n) =>
  new Promise((resolve, reject) => {
    const frames = [];
    const w = new WebSocket(`ws://127.0.0.1:${PORTS[n]}/ws`, { headers: { authorization: `Bearer ${tokens[n]}`, origin: `http://127.0.0.1:${PORTS[n]}` } });
    const t = setTimeout(() => reject(new Error(`the page socket on ${n} did not open`)), 15_000);
    w.on('message', (d) => {
      let m;
      try {
        m = JSON.parse(String(d));
      } catch {
        return;
      }
      frames.push(m);
      if (m.t === 'hello') {
        clearTimeout(t);
        resolve({ frames, close: () => w.close() });
      }
    });
    w.on('error', reject);
  });
const filesFrames = (sock, folder) => sock.frames.filter((m) => m.t === 'feature' && m.id === 'files' && m.data?.folder === folder);
const secs = (ms) => (ms === null ? 'not seen' : `${(ms / 1000).toFixed(1)} s`);

/**
 * "Keep in sync" is live in both directions: once the link's first round is over and its rounds have settled, an edit made on the
 * machine that does NOT keep the link reaches the keeper within 10 s (its shortest timed round is 30 s: only the machine telling it
 * at once can do that), and an edit on the keeper reaches the other within 10 s; a page's socket on the machine that receives files
 * hears a 'files' feature event with that project's folder. K and P: { n: 'a' | 'b', dir, link: () => the link as its keeper lists it }.
 */
async function liveSync(label, K, P, files, T) {
  // The rounds the earlier changes brought are over (a timed round is 30 s or more away after each).
  await until(`${label}: the link is idle`, async () => (await K.link())?.state === 'ok', 60_000, 200);
  await sleep(5000);
  await until(`${label}: the link is idle again`, async () => (await K.link())?.state === 'ok', 60_000, 200);
  const sockK = await listen(K.n);
  const sockP = await listen(P.n);
  try {
    // P → K: an edit of a file, and a new one.
    const p0 = Date.now();
    put(P.dir, files.peerEdits, `edited live on ${P.n}\n`, Date.now());
    put(P.dir, 'live/from-peer.txt', `new live on ${P.n}\n`, Date.now());
    const edited = await until('edit on P', async () => fs.readFileSync(`${K.dir}/${files.peerEdits}`, 'utf8') === `edited live on ${P.n}\n` && fs.existsSync(`${K.dir}/live/from-peer.txt`), 10_000, 100).then(() => Date.now() - p0, () => null);
    check(`${label}: an edit on ${P.n} (it does not keep the link) reaches the keeper ${K.n} within 10 s (took ${secs(edited)})`, edited !== null, `${JSON.stringify(await K.link())}`);
    console.log(`     timing ${label} ${P.n}→${K.n}: ${edited} ms`);
    await sleep(300);
    check(`${label}: a page socket on ${K.n}, which got the files, heard a 'files' event with the project's folder`, filesFrames(sockK, K.dir).length > 0, JSON.stringify(sockK.frames.filter((m) => m.id === 'files')));
    // K → P.
    await sleep(4000);
    const k0 = Date.now();
    put(K.dir, files.keeperEdits, `edited live on ${K.n}\n`, Date.now());
    put(K.dir, 'live/from-keeper.txt', `new live on ${K.n}\n`, Date.now());
    const back = await until('edit on K', async () => fs.readFileSync(`${P.dir}/${files.keeperEdits}`, 'utf8') === `edited live on ${K.n}\n` && fs.existsSync(`${P.dir}/live/from-keeper.txt`), 10_000, 100).then(() => Date.now() - k0, () => null);
    check(`${label}: an edit on the keeper ${K.n} reaches ${P.n} within 10 s (took ${secs(back)})`, back !== null, `${JSON.stringify(await K.link())}`);
    console.log(`     timing ${label} ${K.n}→${P.n}: ${back} ms`);
    await sleep(300);
    check(`${label}: a page socket on ${P.n}, which got the files, heard a 'files' event with the project's folder`, filesFrames(sockP, P.dir).length > 0, JSON.stringify(sockP.frames.filter((m) => m.id === 'files')));
    // The round that wrote to P is followed by at most two more within 10 s (one for what P's watcher held while it wrote: the echo, which
    // finds nothing and writes nothing on P), and then the keeper is idle until the next change. A round counts when it ends in step: the link's `at`.
    const seen = new Set();
    for (let end = k0 + 10_000; Date.now() < end; await sleep(100)) {
      const l = await K.link();
      if (l?.at && l.at >= k0) seen.add(l.at);
    }
    const first = [...seen].sort();
    check(`${label}: the round that wrote to ${P.n} is followed by at most 2 more within 10 s (rounds ended: ${first.length})`, first.length >= 1 && first.length <= 3, JSON.stringify(first.map((x) => x - k0)));
    console.log(`     rounds ${label} within 10 s of the ${K.n} edit: ${first.length} (ended at +${first.map((x) => x - k0).join(' ms, +')} ms)`);
    const late = new Set();
    for (let end = Date.now() + 6000; Date.now() < end; await sleep(100)) {
      const l = await K.link();
      if (l?.at && l.at > first[first.length - 1]) late.add(l.at);
    }
    check(`${label}: the keeper is idle afterwards, no round for 6 s with nothing changed`, late.size === 0, JSON.stringify([...late].map((x) => x - k0)));
    check(`${label}: the live changes left both trees the same`, await until('same trees', async () => same(hashes(tree(K.dir)), hashes(tree(P.dir))), 20_000, 300).then(() => true, () => false), diff(tree(K.dir), tree(P.dir)));
    void T;
  } finally {
    sockK.close();
    sockP.close();
  }
}

async function main() {
  fs.symlinkSync(path.join(CHECKOUT, 'node_modules'), path.join(ROOT, 'node_modules'));
  makeApp();
  console.log('building the server…');
  execFileSync('node', ['scripts/build-server.mjs'], { cwd: CHECKOUT, env: { ...process.env, OUTDIR: OUT }, stdio: 'inherit' });
  await startServer('a');
  await startServer('b');
  await startServer('c');
  const added = await api('a', 'POST', '/api/machines', { name: 'GPU box', via: 'url', url: `http://127.0.0.1:${PORTS.b}`, token: tokens.b });
  await until('GPU box online', async () => (await api('a', 'GET', '/api/machines')).machines.find((m) => m.id === added.machine.id)?.status.state === 'online');
  const third = (await api('a', 'POST', '/api/machines', { name: 'Third machine', via: 'url', url: `http://127.0.0.1:${PORTS.c}`, token: tokens.c })).machine.id;
  await until('third machine online', async () => (await api('a', 'GET', '/api/machines')).machines.find((m) => m.id === third)?.status.state === 'online');
  const hubFolder = `${D.a.home}/work/hub-test`;
  put(hubFolder, 'initial.txt', 'initial');
  put(hubFolder, '.wiki/wiki/initial.md', '# Initial');
  const hub = await api('a', 'POST', '/api/projects', { name: 'Hub test', folder: hubFolder, wikiMemory: true });
  const hubFirst = await waitTransfer((await send({ project: hub.id, to: added.machine.id, how: 'sync' })).id);
  const firstOnly = (await api('a', 'GET', `/api/projects/${hub.id}`)).space.syncPeers;
  check('hub: single-peer state includes syncPeers', firstOnly?.some((p) => p.link === hubFirst.result.link));
  const competing = await Promise.all([0, 1].map(() => raw('a', 'POST', '/api/machines/projects/send', { project: hub.id, to: third, how: 'sync' })));
  check('hub: concurrent duplicate send is refused', competing.filter((r) => r.status === 200).length === 1 && competing.filter((r) => r.status === 409).length === 1, JSON.stringify(competing.map((r) => r.status)));
  const hubSecond = await waitTransfer(competing.find((r) => r.status === 200).json.transfer.id);
  check('hub: two leaves established', hubFirst.state === 'done' && hubSecond.state === 'done', JSON.stringify([hubFirst, hubSecond]));
  await api('a', 'PATCH', `/api/machines/${third}`, { name: 'Third renamed' });
  const peers = (await api('a', 'GET', `/api/projects/${hub.id}`)).space.syncPeers;
  check('hub: both peers exposed', peers?.length === 2 && peers.some((p) => p.peer.machine === third), JSON.stringify(peers));
  const leafMark = (await api('b', 'GET', `/api/projects/${hubFirst.result.project}`)).space.sync;
  const foreign = await raw('b', 'PUT', `/api/projects/${hubFirst.result.project}/sync/mark`, { mark: { ...leafMark, link: 'foreign-link' } });
  check('hub: leaf refuses a competing keeper', foreign.status === 409 && (await api('b', 'GET', `/api/projects/${hubFirst.result.project}`)).space.sync.link === hubFirst.result.link, foreign.text);
  const alias = (await api('a', 'POST', '/api/machines', { name: 'Third alias', via: 'url', url: `http://127.0.0.1:${PORTS.c}`, token: tokens.c })).machine.id;
  await until('alias online', async () => (await api('a', 'GET', '/api/machines')).machines.find((m) => m.id === alias)?.status.state === 'online');
  const duplicateAlias = await raw('a', 'POST', '/api/machines/projects/send', { project: hub.id, to: alias, how: 'sync' });
  check('hub: another reference to the same machine is refused', duplicateAlias.status === 409, duplicateAlias.text);
  await api('a', 'DELETE', `/api/machines/${alias}`);
  check('hub: machine rename preserves peer reference', peers.some((p) => p.peer.machine === third));
  const duplicate = await raw('a', 'POST', '/api/machines/projects/send', { project: hub.id, to: third, how: 'sync' });
  check('hub: duplicate machine refused', duplicate.status === 409, duplicate.text);
  children.a.kill('SIGTERM');
  await until('hub is down', async () => children.a.exitCode !== null, 30000);
  await spawnServer('a', true);
  await until('hub peers survive restart', async () => (await api('a', 'GET', '/api/machines/projects/links')).links.filter((l) => l.here.project === hub.id).length === 2, 30000);
  check('hub: both links survive restart', true);
  const bFolder = hubFirst.result.folder;
  const cFolder = hubSecond.result.folder;
  put(bFolder, 'from-b.txt', 'from b');
  await api('a', 'POST', `/api/machines/projects/links/${hubFirst.result.link}/sync`);
  await until('b to hub', () => fs.existsSync(`${hubFolder}/from-b.txt`), 60000);
  check('hub: file reaches other leaf', await until('b to c', () => fs.existsSync(`${cFolder}/from-b.txt`), 60000).then(() => true, () => false));
  const bKey = (await api('b', 'GET', `/api/projects/${hubFirst.result.project}`)).memoryKey;
  await api('b', 'POST', '/api/memory/entries', { scope: 'repo', key: bKey, text: 'Hub note from B' });
  put(bFolder, '.wiki/wiki/from-b.md', '# From B');
  await api('a', 'POST', `/api/machines/projects/links/${hubFirst.result.link}/sync`);
  await until('note from b reaches hub', async () => (await noteTexts('a', hub.id)).includes('Hub note from B'), 60000);
  await until('wiki from b reaches hub', () => fs.existsSync(`${hubFolder}/.wiki/wiki/from-b.md`), 60000);
  check('hub: note and wiki reach other leaf', await until('b notes and wiki to c', async () => (await noteTexts('c', hubSecond.result.project)).includes('Hub note from B') && fs.existsSync(`${cFolder}/.wiki/wiki/from-b.md`), 60000).then(() => true, () => false));
  put(cFolder, 'from-c.txt', 'from c');
  await api('a', 'POST', `/api/machines/projects/links/${hubSecond.result.link}/sync`);
  await until('c to hub', () => fs.existsSync(`${hubFolder}/from-c.txt`), 60000);
  check('hub: file travels in reverse', await until('c to b', () => fs.existsSync(`${bFolder}/from-c.txt`), 60000).then(() => true, () => false));
  const cKey = (await api('c', 'GET', `/api/projects/${hubSecond.result.project}`)).memoryKey;
  await api('c', 'POST', '/api/memory/entries', { scope: 'repo', key: cKey, text: 'Hub note from C' });
  put(cFolder, '.wiki/wiki/from-c.md', '# From C');
  await api('a', 'POST', `/api/machines/projects/links/${hubSecond.result.link}/sync`);
  await until('note and wiki from c reach hub', async () => (await noteTexts('a', hub.id)).includes('Hub note from C') && fs.existsSync(`${hubFolder}/.wiki/wiki/from-c.md`), 60000);
  check('hub: note and wiki travel in reverse', await until('c notes and wiki to b', async () => (await noteTexts('b', hubFirst.result.project)).includes('Hub note from C') && fs.existsSync(`${bFolder}/.wiki/wiki/from-c.md`), 60000).then(() => true, () => false));
  await api('a', 'DELETE', `/api/machines/projects/links/${hubFirst.result.link}`);
  check('hub: stopping one keeps the other', (await api('a', 'GET', `/api/projects/${hub.id}`)).space.sync?.link === hubSecond.result.link);
  await api('a', 'DELETE', `/api/machines/projects/links/${hubSecond.result.link}`);
  if (process.env.HYDOR_HUB_ONLY === '1') return;
  const gpu = added.machine.id;
  const self = (await api('a', 'GET', '/api/machines')).self;
  const selfB = await api('b', 'GET', '/api/machine');
  check('machine ids: stable, different, in /api/machine and self', !!self.id && !!selfB.id && self.id !== selfB.id && (await api('a', 'GET', '/api/machine')).id === self.id, `${self.id} ${selfB.id}`);
  const reserved = (await api('a', 'POST', '/api/machines', { name: 'Projects', via: 'url', url: `http://127.0.0.1:${PORTS.b}`, token: tokens.b })).machine.id;
  check('the id "projects" is never given to a machine', reserved !== 'projects', reserved);
  await api('a', 'DELETE', `/api/machines/${reserved}`);

  // ---- the project on a --------------------------------------------------------------------------------------------
  const folderA = `${D.a.home}/work/thesis`;
  fs.mkdirSync(folderA, { recursive: true });
  const T0 = Date.parse('2026-11-20T10:00:00Z');
  put(folderA, 'chapters/intro.md', '# Intro\n'.repeat(50), T0);
  put(folderA, 'chapters/method.md', '# Method\n'.repeat(80), T0 + 1000);
  put(folderA, 'data/results.csv', 'a,b\n1,2\n'.repeat(1000), T0 + 2000);
  put(folderA, 'bin/run.sh', '#!/bin/sh\necho run\n', T0 + 3000);
  fs.chmodSync(`${folderA}/bin/run.sh`, 0o755);
  fs.writeFileSync(`${folderA}/photo.bin`, crypto.randomBytes(2_000_000));
  fs.utimesSync(`${folderA}/photo.bin`, (T0 + 4000) / 1000, (T0 + 4000) / 1000);
  for (const f of ['del_a.txt', 'del_b.txt', 'edit_a.txt', 'edit_b.txt', 'both.md']) put(folderA, f, `original ${f}\n`, T0 + 5000);
  put(folderA, '.gitignore', 'node_modules/\n*.log\n', T0);
  put(folderA, 'node_modules/dep/index.js', 'rebuilt later', T0);
  put(folderA, 'debug.log', 'ignored', T0);
  const git = (...a) => execFileSync('git', ['-C', folderA, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { stdio: 'ignore' });
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'first');
  const made = await api('a', 'POST', '/api/projects', { name: 'Thesis', folder: folderA, description: 'My thesis', wikiMemory: false });
  const idA = made.id;
  await api('a', 'POST', `/api/projects/${idA}/skills`, { name: 'tidy-data', description: 'Use when tidying the data folder, to keep it in order', body: '# Tidy the data\n\n1. List the CSV files in data/.\n2. Sort them by name and check each has a header row.\n3. Report any file that has none, with its path.\n' });
  const keyA = (await api('a', 'GET', `/api/projects/${idA}`)).memoryKey;
  for (const text of ['The data lives in data/', 'Use the Greek spelling in chapter 2']) await api('a', 'POST', '/api/memory/entries', { scope: 'repo', key: keyA, text });

  // ---- plan --------------------------------------------------------------------------------------------------------
  const planR = await api('a', 'GET', `/api/machines/projects/plan?from=&project=${idA}&to=${gpu}&leaveOut=1&also=0`);
  check('plan: the files it carries, with .git, node_modules left out as rebuilt', planR.plan.git === true && planR.plan.leftOut.some((l) => l.path === 'node_modules' && l.why === 'rebuilt') && planR.plan.files.count >= 10, JSON.stringify(planR.plan.files));
  check('plan: skills and notes counted', planR.plan.skills === 1 && planR.plan.notes === 2, `${planR.plan.skills} skills ${planR.plan.notes} notes`);
  check('plan: the place on the other machine is the same place under its home', planR.place.folder === `${D.b.home}/work/thesis` && planR.place.home === D.b.home && planR.place.free > 0, JSON.stringify(planR.place));
  const bad = await raw('a', 'GET', `/api/machines/projects/plan?from=&project=${idA}&to=`);
  check('plan: the same machine is refused in words', bad.status === 400 && /already/.test(bad.json?.error ?? ''), bad.text);
  const noMachine = await raw('a', 'GET', `/api/machines/projects/plan?from=&project=${idA}&to=nothere`);
  check('plan: an unknown machine is a 404 in words', noMachine.status === 404 && /Settings/.test(noMachine.json?.error ?? ''), noMachine.text);

  // ---- copy ----------------------------------------------------------------------------------------------------------
  let t = await send({ from: '', project: idA, to: gpu, how: 'copy', folder: planR.place.folder });
  check('copy: starts as sending', t.state === 'sending' && t.how === 'copy' && t.to.name === 'GPU box');
  t = await waitTransfer(t.id);
  check('copy: done, with the project there', t.state === 'done' && !!t.result?.project, JSON.stringify(t));
  check('copy: progress counted', t.done.files > 0 && t.done.bytes > 2_000_000, JSON.stringify(t.done));
  const onB = await projectNamed('b', 'Thesis');
  check('copy: the project is on b, came from this machine as a copy', !!onB && onB.came?.how === 'copy' && !!onB.came.from && onB.folder === `${D.b.home}/work/thesis`, JSON.stringify(onB));
  const folderB = onB.folder;
  check('copy: its files are the same (hashes, times)', same(tree(folderA), tree(folderB)), diff(tree(folderA), tree(folderB)));
  check('copy: its Git history came, node_modules did not', fs.existsSync(`${folderB}/.git`) && !fs.existsSync(`${folderB}/node_modules`));
  check('copy: the executable stayed one', (fs.statSync(`${folderB}/bin/run.sh`).mode & 0o111) !== 0);
  check('copy: its skill is there', ((await api('b', 'GET', `/api/projects/${onB.id}/skills`)).skills ?? []).some((s) => s.name === 'tidy-data'));
  check('copy: its notes are there', JSON.stringify(await noteTexts('b', onB.id)) === JSON.stringify(['The data lives in data/', 'Use the Greek spelling in chapter 2'].sort()));
  check('copy: the original is untouched', !!(await projectNamed('a', 'Thesis')) && fs.existsSync(`${folderA}/chapters/intro.md`));
  check('copy: the done notice was made (transfers list keeps it)', (await api('a', 'GET', '/api/machines/projects/transfers')).transfers.some((x) => x.id === t.id));

  // ---- copy back -----------------------------------------------------------------------------------------------------
  const back = await waitTransfer((await send({ from: gpu, project: onB.id, to: '', how: 'copy', folder: `${D.a.home}/work/thesis-back` })).id);
  check('copy back: done', back.state === 'done' && back.from.name === 'GPU box', JSON.stringify(back));
  const backP = (await projects('a')).find((s) => s.id === back.result?.project);
  check('copy back: a new project on a with the same files', !!backP && backP.folder === `${D.a.home}/work/thesis-back` && same(tree(folderA), tree(backP.folder)), backP && diff(tree(folderA), tree(backP.folder)));
  check('copy back: came from GPU box', backP?.came?.from === 'GPU box');
  const dupe = await waitTransfer((await send({ from: '', project: idA, to: gpu, how: 'copy', folder: folderB })).id);
  check('copy: a folder with files in it is refused, in words, and nothing is added', dupe.state === 'failed' && /files at/.test(dupe.error ?? '') && (await projects('b')).filter((x) => x.name === 'Thesis').length === 1, JSON.stringify(dupe));

  // ---- move ----------------------------------------------------------------------------------------------------------
  const folderM = `${D.a.home}/work/mover`;
  put(folderM, 'one.txt', 'one', T0);
  put(folderM, 'two/three.txt', 'three', T0);
  const mover = await api('a', 'POST', '/api/projects', { name: 'Mover', folder: folderM, wikiMemory: false });
  const mv = await waitTransfer((await send({ from: '', project: mover.id, to: gpu, how: 'move', folder: `${D.b.home}/work/mover` })).id);
  check('move: done, its folder went to the Trash here', mv.state === 'done' && typeof mv.result?.trashed === 'string' && fs.existsSync(mv.result.trashed), JSON.stringify(mv.result));
  check('move: gone from a (project and folder), on b with its files', !(await projectNamed('a', 'Mover')) && !fs.existsSync(folderM) && fs.existsSync(`${D.b.home}/work/mover/two/three.txt`) && (await projectNamed('b', 'Mover'))?.came?.how === 'move');

  // ---- sync ----------------------------------------------------------------------------------------------------------
  const sy = await waitTransfer((await send({ from: '', project: idA, to: gpu, how: 'sync', folder: `${D.b.home}/work/thesis-sync` })).id);
  check('sync: the copy arrived and a link was made', sy.state === 'done' && !!sy.result?.link, JSON.stringify(sy));
  const idB = sy.result.project;
  const folderS = `${D.b.home}/work/thesis-sync`;
  let l = await until('first round', async () => {
    const x = await link();
    return x && x.state === 'ok' && x.at ? x : null;
  });
  check('sync: the link lists both projects', l.here.project === idA && l.there.project === idB && l.there.machine === gpu && l.there.machineName === 'GPU box', JSON.stringify(l));
  let sA = (await api('a', 'GET', `/api/projects/${idA}`)).space;
  let sB = (await api('b', 'GET', `/api/projects/${idB}`)).space;
  check('sync: both projects are marked ok, each naming the other', sA.sync?.state === 'ok' && sB.sync?.state === 'ok' && sA.sync.peer.name === 'GPU box' && sA.sync.link === sB.sync.link && sA.sync.by.id === self.id && sB.sync.by.id === self.id, JSON.stringify([sA.sync, sB.sync]));
  check('sync: the first round changed nothing', same(tree(folderA), tree(folderS)));
  const logB = hashes(tree(folderS));
  void logB;

  // Changes on both sides while both are on.
  const T1 = Date.now() - 60_000;
  put(folderA, 'edit_a.txt', 'edited on a\n', T1);
  put(folderS, 'edit_b.txt', 'edited on b\n', T1);
  put(folderA, 'new_a.txt', 'new on a\n', T1);
  put(folderS, 'sub/dir/new_b.txt', 'new on b\n', T1);
  fs.rmSync(`${folderA}/del_a.txt`);
  fs.rmSync(`${folderS}/del_b.txt`);
  put(folderA, 'both.md', 'a says this\n', T1 + 5000);
  put(folderS, 'both.md', 'b says that\n', T1 + 9000);
  put(folderA, 'debug2.log', 'ignored by git', T1);
  await api('b', 'PATCH', `/api/projects/${idB}`, { name: 'Thesis (b)' });
  await api('b', 'POST', '/api/memory/entries', { scope: 'repo', key: (await api('b', 'GET', `/api/projects/${idB}`)).memoryKey, text: 'A note written on b' });
  await api('a', 'POST', '/api/memory/entries', { scope: 'repo', key: keyA, text: 'A note written on a' });
  const before = Date.now();
  await api('a', 'POST', `/api/machines/projects/links/${l.id}/sync`, {});
  l = await roundDone(before);
  // A round may have started before the last change landed: another look settles it.
  await until('both sides match', async () => {
    const x = tree(folderA);
    const y = tree(folderS);
    if (same(x, y)) return true;
    await api('a', 'POST', `/api/machines/projects/links/${l.id}/sync`, {});
    await sleep(1500);
    return false;
  }, 40_000, 500).catch(() => null);
  const ta = tree(folderA);
  const tb = tree(folderS);
  check('sync: both sides match after the round', same(ta, tb), `${diff(ta, tb)} | ${JSON.stringify(await link())}`);
  check('sync: a change on a reached b, and one on b reached a', fs.readFileSync(`${folderS}/edit_a.txt`, 'utf8') === 'edited on a\n' && fs.readFileSync(`${folderA}/edit_b.txt`, 'utf8') === 'edited on b\n');
  check('sync: additions reached the other side (a folder made on the way)', fs.readFileSync(`${folderS}/new_a.txt`, 'utf8') === 'new on a\n' && fs.readFileSync(`${folderA}/sub/dir/new_b.txt`, 'utf8') === 'new on b\n');
  check('sync: deletions reached the other side', !fs.existsSync(`${folderS}/del_a.txt`) && !fs.existsSync(`${folderA}/del_b.txt`));
  check('sync: what was deleted is in the Trash of the machine it was deleted from by the sync', fs.readdirSync(`${D.a.data}/trash`).some((n) => n.endsWith('del_b.txt')) && fs.readdirSync(`${D.b.data}/trash`).some((n) => n.endsWith('del_a.txt')));
  check('sync: the times are the writer\'s (same on both sides)', ta['edit_a.txt'].mtime === tb['edit_a.txt'].mtime && Math.abs(ta['edit_a.txt'].mtime - T1) <= 1, `${ta['edit_a.txt'].mtime} ${tb['edit_a.txt'].mtime} ${T1}`);
  const conflictsA = Object.keys(ta).filter((k) => /^both \(conflict, .+, \d{4}-\d\d-\d\d \d\d\.\d\d\)\.md$/.test(k));
  const conflictsB = Object.keys(tb).filter((k) => /^both \(conflict, .+\)\.md$/.test(k));
  check('sync: a conflict kept both: the later (b) wins at its name, the other is a conflict copy, on both sides', conflictsA.length === 1 && conflictsB.length === 1 && fs.readFileSync(`${folderA}/both.md`, 'utf8') === 'b says that\n' && fs.readFileSync(`${folderA}/${conflictsA[0]}`, 'utf8') === 'a says this\n', JSON.stringify(conflictsA));
  check('sync: what Git ignores stayed where it was', fs.existsSync(`${folderA}/debug2.log`) && !fs.existsSync(`${folderS}/debug2.log`) && !fs.existsSync(`${folderS}/node_modules`));
  check('sync: no temporary file was left behind', [folderA, folderS].every((r) => !Object.keys(tree(r, { git: true })).some((k) => k.includes('.hydor-'))) && !fs.readdirSync(`${folderS}`).some((n) => n.startsWith('.hydor-')));
  check('sync: the name changed on b reached a', (await projectNamed('a', 'Thesis (b)'))?.id === idA);
  const nA = await noteTexts('a', idA);
  const nB = await noteTexts('b', idB);
  check('sync: notes written on each side reached the other', JSON.stringify(nA) === JSON.stringify(nB) && nA.includes('A note written on a') && nA.includes('A note written on b'), JSON.stringify([nA, nB]));
  l = await link();
  sA = (await api('a', 'GET', `/api/projects/${idA}`)).space;
  sB = (await api('b', 'GET', `/api/projects/${idB}`)).space;
  check('sync: the marks show ok on both sides, the conflict on the keeper\'s', sA.sync?.state === 'ok' && sB.sync?.state === 'ok' && (sA.sync.conflicts ?? []).some((c) => c.path === 'both.md' && c.copy === conflictsA[0]), JSON.stringify([sA.sync, sB.sync]));
  check('sync: the link says ok with when', l.state === 'ok' && l.at > before);
  // A change on a alone is picked up by itself (the folder is watched) within a few seconds.
  put(folderA, 'watched.txt', 'seen by the watcher\n', Date.now());
  const seen = await until('the watcher', async () => fs.existsSync(`${folderS}/watched.txt`), 25_000, 300).then(() => true, () => false);
  check('sync: a change in the folder is carried by itself, without Sync now', seen);
  await liveSync('live sync', { n: 'a', dir: folderA, link }, { n: 'b', dir: folderS }, { peerEdits: 'edit_b.txt', keeperEdits: 'edit_a.txt' }, T1);

  // A file that leaves a side's listing while it is still on disk is not deleted: a folder Git now ignores stays on both machines.
  const sync = async () => {
    const at = Date.now();
    await api('a', 'POST', `/api/machines/projects/links/${(await link()).id}/sync`, {});
    return roundDone(at);
  };
  for (const n of ['one', 'two', 'three']) put(folderA, `kept/${n}.txt`, `kept ${n}\n`, T1);
  await sync();
  await until('kept/ on b', async () => fs.existsSync(`${folderS}/kept/three.txt`), 30_000, 300).catch(() => null);
  check('ignored folder: first it is synced as any folder', fs.existsSync(`${folderS}/kept/one.txt`) && fs.existsSync(`${folderS}/kept/three.txt`));
  const trashB = () => fs.readdirSync(`${D.b.data}/trash`);
  const trashBefore = trashB().length;
  const gi = fs.readFileSync(`${folderA}/.gitignore`, 'utf8');
  put(folderA, '.gitignore', gi + 'kept/\n', Date.now());
  await sync();
  await sync();
  await sleep(1500);
  await sync();
  check('ignored folder: after it is added to .gitignore (which syncs too) its files are on both machines, none trashed on b, the link ok', ['one', 'two', 'three'].every((n) => fs.existsSync(`${folderA}/kept/${n}.txt`) && fs.existsSync(`${folderS}/kept/${n}.txt`)) && fs.readFileSync(`${folderS}/.gitignore`, 'utf8').includes('kept/') && !trashB().slice(trashBefore).some((n) => /(one|two|three)\.txt$/.test(n)) && (await link()).state === 'ok', JSON.stringify({ trash: trashB().slice(trashBefore), link: await link() }));
  // A change to an ignored file reaches nothing, and is not an error.
  put(folderA, 'kept/one.txt', 'changed after it was ignored\n', Date.now());
  await sync();
  check('ignored folder: later changes to it are left alone (no error, no copy)', fs.readFileSync(`${folderS}/kept/one.txt`, 'utf8') === 'kept one\n' && (await link()).state === 'ok' && !(await link()).error);
  // A Python environment in a Git repository with no ignore line for it is rebuilt, not sent.
  put(folderA, '.venv/pyvenv.cfg', 'home = /usr/bin\n', Date.now());
  put(folderA, '.venv/lib/site.py', 'print(1)\n', Date.now());
  put(folderA, 'after-venv.txt', 'a real file next to it\n', Date.now());
  await sync();
  await until('after-venv on b', async () => fs.existsSync(`${folderS}/after-venv.txt`), 30_000, 300).catch(() => null);
  await sync();
  check('python environment: a .venv with pyvenv.cfg never reaches the other machine, the files beside it do', fs.existsSync(`${folderS}/after-venv.txt`) && !fs.existsSync(`${folderS}/.venv`) && (await link()).state === 'ok');

  // Stop syncing.
  await api('a', 'DELETE', `/api/machines/projects/links/${l.id}`);
  sA = (await api('a', 'GET', `/api/projects/${idA}`)).space;
  sB = (await api('b', 'GET', `/api/projects/${idB}`)).space;
  check('stop syncing: both marks are gone, both copies stay, the link is gone', !sA.sync && !sB.sync && (await api('a', 'GET', '/api/machines/projects/links')).links.length === 0 && fs.existsSync(`${folderA}/new_a.txt`) && fs.existsSync(`${folderS}/new_a.txt`));
  put(folderA, 'after-stop.txt', 'x', Date.now());
  await sleep(4500);
  check('stop syncing: a change afterwards stays where it is', !fs.existsSync(`${folderS}/after-stop.txt`));

  // ---- stopped from the other side --------------------------------------------------------------------------------
  const folderO = `${D.a.home}/work/other`;
  put(folderO, 'x.txt', 'x', T0);
  const other = await api('a', 'POST', '/api/projects', { name: 'Other', folder: folderO, wikiMemory: false });
  const so = await waitTransfer((await send({ from: '', project: other.id, to: gpu, how: 'sync', folder: `${D.b.home}/work/other` })).id);
  await until('other link ok', async () => (await link())?.state === 'ok' && (await link())?.at);
  await api('b', 'PUT', `/api/projects/${so.result.project}/sync/mark`, { mark: null });
  const lo = await link();
  await api('a', 'POST', `/api/machines/projects/links/${lo.id}/sync`, {});
  const ended = await until('the link ends when the other side stopped it', async () => (await api('a', 'GET', '/api/machines/projects/links')).links.length === 0, 30_000);
  check('stopped on the other side: the link ends here, this side\'s mark is cleared', ended && !(await api('a', 'GET', `/api/projects/${other.id}`)).space.sync);

  // ---- the mass-delete guard ---------------------------------------------------------------------------------------
  const folderG = `${D.a.home}/work/guard`;
  for (let i = 0; i < 30; i++) put(folderG, `g${i}.txt`, `file ${i}`, T0);
  const guard = await api('a', 'POST', '/api/projects', { name: 'Guard', folder: folderG, wikiMemory: false });
  const sg = await waitTransfer((await send({ from: '', project: guard.id, to: gpu, how: 'sync', folder: `${D.b.home}/work/guard` })).id);
  const folderGB = `${D.b.home}/work/guard`;
  await until('guard link ok', async () => (await link())?.state === 'ok' && (await link())?.at);
  for (let i = 0; i < 25; i++) fs.rmSync(`${folderG}/g${i}.txt`);
  await api('a', 'POST', `/api/machines/projects/links/${(await link()).id}/sync`, {});
  const held = await until('held', async () => ((await link())?.state === 'held' ? await link() : null), 30_000, 200);
  check('guard: removing 25 of 30 files is held, in words, and nothing is removed on the other side', /Sync would remove 25 files on .*Sync anyway, or Stop syncing/.test(held.error ?? '') && fs.readdirSync(folderGB).filter((n) => n.endsWith('.txt')).length === 30, held.error);
  check('guard: the mark on the project says held', (await api('a', 'GET', `/api/projects/${guard.id}`)).space.sync?.state === 'held' && (await api('b', 'GET', `/api/projects/${sg.result.project}`)).space.sync?.state === 'held');
  await api('a', 'POST', `/api/machines/projects/links/${held.id}/sync`, { force: true });
  await until('forced', async () => fs.readdirSync(folderGB).filter((n) => n.endsWith('.txt')).length === 5 && (await link())?.state === 'ok', 30_000, 200).catch(() => null);
  check('guard: Sync anyway lets them through (to the Trash)', fs.readdirSync(folderGB).filter((n) => n.endsWith('.txt')).length === 5 && (await link())?.state === 'ok');
  await api('a', 'DELETE', `/api/machines/projects/links/${(await link()).id}`);

  // ---- the other machine goes away and comes back ------------------------------------------------------------------
  const folderW = `${D.a.home}/work/waiting`;
  put(folderW, 'w.txt', 'w', T0);
  const wp = await api('a', 'POST', '/api/projects', { name: 'Waiting', folder: folderW, wikiMemory: false });
  await waitTransfer((await send({ from: '', project: wp.id, to: gpu, how: 'sync', folder: `${D.b.home}/work/waiting` })).id);
  await until('waiting link ok', async () => (await link())?.state === 'ok' && (await link())?.at);
  const okAt = (await link()).at;
  children.b.kill('SIGTERM');
  await until('b is down', async () => children.b.exitCode !== null, 15_000);
  put(folderW, 'while-away.txt', 'written while b was off', Date.now());
  await api('a', 'POST', `/api/machines/projects/links/${(await link()).id}/sync`, {});
  const wl = await until('waiting', async () => ((await link())?.state === 'waiting' ? await link() : null), 40_000, 300);
  check('waiting: the link waits for the machine that is off, in words, keeping its last time', /GPU box/.test(wl.error ?? '') && wl.at === okAt, JSON.stringify(wl));
  check('waiting: the project here says so', (await api('a', 'GET', `/api/projects/${wp.id}`)).space.sync?.state === 'waiting');
  await spawnServer('b', true);
  const back2 = await until('b is back', async () => fs.existsSync(`${D.b.home}/work/waiting/while-away.txt`), 120_000, 500).then(() => true, () => false);
  check('waiting: when it is back, what was written meanwhile is carried and the state is ok again', back2 && (await until('ok again', async () => (await link())?.state === 'ok', 30_000, 300).then(() => true, () => false)));
  await api('a', 'DELETE', `/api/machines/projects/links/${(await link()).id}`);

  // ---- a shared folder -----------------------------------------------------------------------------------------------
  // The same folder through two paths: a has it as it is, b through a link outside its home (a NAS and a Mac over the network).
  const dbOf = async (n, fn, readonly = false) => {
    const { default: Database } = await import('better-sqlite3');
    const db = new Database(path.join(D[n].data, fs.readdirSync(D[n].data).find((f) => /\.db$/.test(f))), { readonly });
    try {
      return fn(db);
    } finally {
      db.close();
    }
  };
  /** Everything under a folder as it is, .git and hidden files too: what it is, its size, time, mode and bytes (a folder's own time too, but the top's). */
  const everything = (root) => {
    const out = {};
    const go = (dir, rel) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        const p = path.join(dir, e.name);
        const st = fs.lstatSync(p);
        out[r] = { kind: e.isDirectory() ? 'dir' : e.isSymbolicLink() ? 'link' : 'file', mtime: st.mtimeMs, mode: st.mode, ino: st.ino, ...(e.isFile() ? { size: st.size, hash: sha(fs.readFileSync(p)) } : {}) };
        if (e.isDirectory()) go(p, r);
      }
    };
    go(root, '');
    return out;
  };
  const shareA = `${ROOT}/volume2/dev/shop`;
  const shareB = `${ROOT}/mnt-b/dev/shop`;
  put(shareA, 'index.html', '<h1>Shop</h1>\n', T0);
  put(shareA, 'src/cart.ts', 'export const cart = [];\n'.repeat(40), T0 + 1000);
  put(shareA, 'node_modules/dep/index.js', 'rebuilt', T0);
  put(shareA, '.gitignore', 'node_modules/\n', T0);
  fs.symlinkSync('index.html', `${shareA}/home.html`);
  const gitS = (...x) => execFileSync('git', ['-C', shareA, '-c', 'user.name=t', '-c', 'user.email=t@t', ...x], { stdio: 'ignore' });
  gitS('init', '-q');
  gitS('add', '-A');
  gitS('commit', '-q', '-m', 'first');
  fs.mkdirSync(`${ROOT}/mnt-b/dev`, { recursive: true });
  fs.symlinkSync(shareA, shareB);
  const otherShop = `${ROOT}/mnt-b/old/shop`;
  put(otherShop, 'index.html', '<h1>Shop</h1>\n', T0);
  const untouched = everything(shareA);
  const untouchedOther = everything(otherShop);
  const marksLeft = () => [shareA, otherShop].flatMap((r) => fs.readdirSync(r).filter((n) => n.startsWith('.hydor-')));
  /** Whether nothing in the folder was written, renamed or removed, and no mark is left in it. */
  const asItWas = (want = untouched) => same(everything(shareA), want) && same(everything(otherShop), untouchedOther) && marksLeft().length === 0;
  const agentsOn = async (n) => (await api(n, 'GET', '/api/assistants')).assistants.filter((x) => !x.builtin);
  const agentNamed = async (n, name, project) => (await agentsOn(n)).find((x) => x.name === name && (!project || x.projects?.includes(project)));
  const makeAgent = async (n, body) => (await api(n, 'POST', '/api/assistants', body)).assistant;
  const changeAgent = async (n, a, body) => (await api(n, 'PUT', `/api/assistants/${a.id}`, { ...a, ...body })).assistant;
  const space = async (n, id) => (await api(n, 'GET', `/api/projects/${id}`)).space;
  const switchesOn = async (n, id) => (await api(n, 'GET', `/api/projects/${id}/skills`)).switches;
  const skillsOn = async (n, id) => ((await api(n, 'GET', `/api/projects/${id}/skills`)).skills ?? []).map((s) => s.name).sort();
  const linkById = async (id, n = 'a') => (await api(n, 'GET', '/api/machines/projects/links')).links.find((x) => x.id === id);
  /** Rounds of a link until what is asked holds (and says why not when it does not come to). */
  const inStep = async (id, what, fn, ms = 40_000, n = 'a') => {
    await api(n, 'POST', `/api/machines/projects/links/${id}/sync`, {});
    let asked = Date.now();
    return until(what, async () => {
      if (await fn()) return true;
      if (Date.now() - asked > 3000) {
        asked = Date.now();
        await api(n, 'POST', `/api/machines/projects/links/${id}/sync`, {});
      }
      return false;
    }, ms, 250).then(() => true, async () => (console.log(`     not in step: ${what}: ${JSON.stringify(await linkById(id, n))}`), false));
  };
  const okAgain = async (id, n = 'a') => inStep(id, 'ok', async () => (await linkById(id, n))?.state === 'ok', 40_000, n);
  const look = (n, body) => raw(n, 'POST', '/api/machines/projects/shared/look', body);

  const shop = await api('a', 'POST', '/api/projects', { name: 'Shop', folder: shareA, description: 'The shop', instructions: 'Be brief.', color: 'teal', wikiMemory: false });
  const house = await makeAgent('a', { name: 'House style', instructions: 'Write as the house does.' });
  const seller = await makeAgent('a', { name: 'Seller', instructions: 'Sell.', projects: [shop.id] });
  const buyer = await makeAgent('a', { name: 'Buyer', instructions: 'Buy.', projects: [shop.id], canAsk: ['researcher', seller.id, house.id], tools: ['read', 'web'], source: '/a/only.md', output: { to: [{ kind: 'library', page: 'page-on-a' }, { kind: 'notify' }] }, examples: [{ message: 'Buy two', checks: ['Says two'] }] });
  await api('a', 'PATCH', `/api/projects/${shop.id}`, { assistant: house.id, memoryShared: false, wikiDocumentLimit: 33 });
  await api('a', 'PUT', `/api/projects/${shop.id}/skill-switches`, { name: 'debugging-code', on: false });
  await api('a', 'POST', `/api/projects/${shop.id}/skills`, { name: 'restock', description: 'Use when restocking the shop, to keep the shelves full', body: '# Restock\n\n1. List what is low.\n2. Order it.\n3. Report what was ordered.\n' });
  const keyShop = (await api('a', 'GET', `/api/projects/${shop.id}`)).memoryKey;
  await api('a', 'POST', '/api/memory/entries', { scope: 'repo', key: keyShop, text: 'The till opens at nine' });

  // look
  let lk = await look('a', { from: '', project: shop.id, to: gpu });
  check('shared look: b knows no such folder: its path is asked for', lk.status === 200 && lk.json.folder === null && lk.json.same === false && /path/.test(lk.json.why ?? ''), lk.text);
  lk = await look('a', { from: '', project: shop.id, to: gpu, folder: shareB });
  check('shared look: by its path there it is the same folder', lk.json.same === true && lk.json.folder === shareB && !lk.json.why && !lk.json.project, lk.text);
  const t0Look = Date.now();
  lk = await look('a', { from: '', project: shop.id, to: gpu, folder: otherShop });
  check('shared look: another folder of that name is not, in words, after looking for a while', lk.json.same === false && lk.json.folder === otherShop && /^That is not the same folder: a file put in one did not show up in the other$/.test(lk.json.why ?? '') && Date.now() - t0Look > 7000, lk.text);
  lk = await look('a', { from: '', project: shop.id, to: gpu, folder: `${ROOT}/mnt-b/none` });
  check('shared look: no folder at that path, in words', lk.json.same === false && lk.json.why === `There is no folder at ${ROOT}/mnt-b/none on GPU box`, lk.text);
  check('shared look: no mark was left anywhere and nothing was touched', asItWas(), diff(everything(shareA), untouched));
  for (const [what, body, code, words] of [
    ['no project', { from: '', to: gpu }, 400, /Which project/],
    ['an unknown project', { from: '', project: 'spnone', to: gpu }, 404, /No such project/],
    ['the same machine', { from: '', project: shop.id, to: '' }, 400, /already/],
    ['a path that is not whole', { from: '', project: shop.id, to: gpu, folder: 'dev/shop' }, 400, /whole path/],
    ['an unknown machine', { from: '', project: shop.id, to: 'nothere' }, 404, /Settings/],
  ]) {
    const r = await look('a', body);
    check(`shared look: ${what} is refused in words`, r.status === code && words.test(r.json?.error ?? ''), r.text);
  }
  // A folder nothing can be written in from here: the mark is put on the other machine instead, or neither can tell.
  if (process.getuid() !== 0) {
    const ro = `${ROOT}/volume2/ro`;
    fs.mkdirSync(ro, { recursive: true });
    fs.symlinkSync(ro, `${ROOT}/mnt-b/ro`);
    const roP = await api('a', 'POST', '/api/projects', { name: 'Read only', folder: ro, wikiMemory: false });
    fs.chmodSync(ro, 0o555);
    lk = await look('a', { from: '', project: roP.id, to: gpu, folder: `${ROOT}/mnt-b/ro` });
    check('shared look: when neither machine can write there it says so', lk.json.same === false && lk.json.why === "Neither machine can write in that folder, so Hydor can't tell that it is the same one", lk.text);
    lk = await look('a', { from: '', project: roP.id, to: gpu });
    check('shared look: nor can it be looked for by itself', lk.json.folder === null && !!lk.json.why, lk.text);
    fs.chmodSync(ro, 0o755);
    await api('a', 'DELETE', `/api/projects/${roP.id}`);
  }

  // send: refused
  const sendRaw = (body, n = 'a') => raw(n, 'POST', '/api/machines/projects/send', body);
  let refusal = await sendRaw({ from: '', project: shop.id, to: gpu, how: 'shared' });
  check('shared send: without a folder it is refused in words', refusal.status === 400 && /whole path/.test(refusal.json?.error ?? ''), refusal.text);
  refusal = await sendRaw({ from: gpu, project: shop.id, to: gpu, how: 'shared', folder: shareB });
  check('shared send: one of the two must be this machine', refusal.status === 400 && /must be this machine/.test(refusal.json?.error ?? ''), refusal.text);
  let st = await waitTransfer((await send({ from: '', project: shop.id, to: gpu, how: 'shared', folder: otherShop })).id);
  check('shared send: another folder is refused, in words, and nothing is made there', st.state === 'failed' && /not the same folder/.test(st.error ?? '') && !(await projectNamed('b', 'Shop')), JSON.stringify(st));

  // link, with a new project there
  const started = await send({ from: '', project: shop.id, to: gpu, how: 'shared', folder: shareB });
  check('shared send: a transfer with nothing to carry, finishing at once', started.how === 'shared' && started.state === 'finishing' && started.total.files === 0 && started.total.bytes === 0, JSON.stringify(started));
  st = await waitTransfer(started.id);
  check('shared send: done, linked with a new project there', st.state === 'done' && !!st.result?.link && st.result.folder === shareB && !st.result.joined && st.result.leftOut.length === 0, JSON.stringify(st));
  const linkId = st.result.link;
  const idS = st.result.project;
  let sb = await space('b', idS);
  check('shared: the project there has its folder and details', sb.folder === shareB && sb.name === 'Shop' && sb.color === 'teal' && sb.description === 'The shop' && sb.instructions === 'Be brief.' && sb.memoryShared === false, JSON.stringify(sb));
  check('shared: its agents are there, and references to them, in step', await inStep(linkId, 'agents on b', async () => {
    const [h, s, y] = await Promise.all(['House style', 'Seller', 'Buyer'].map((x) => agentNamed('b', x, idS)));
    const here = await space('b', idS);
    return h && s && y && [...(y.canAsk ?? [])].sort().join() === ['researcher', s.id, h.id].sort().join() && here.assistant === h.id;
  }));
  let buyerB = await agentNamed('b', 'Buyer', idS);
  check('shared: an agent made there works in that project alone, with what it is and nothing of the other machine\'s', JSON.stringify(buyerB.projects) === JSON.stringify([idS]) && buyerB.id !== buyer.id && !buyerB.source && JSON.stringify(buyerB.output?.to) === JSON.stringify([{ kind: 'library' }, { kind: 'notify' }]) && JSON.stringify(buyerB.tools) === JSON.stringify(['read', 'web']) && buyerB.examples?.length === 1, JSON.stringify(buyerB));
  check('shared: here they are as they were', JSON.stringify((await agentNamed('a', 'Buyer')).canAsk) === JSON.stringify(buyer.canAsk) && (await agentNamed('a', 'Buyer')).source === '/a/only.md' && (await agentsOn('a')).length === 3 && !(await agentNamed('a', 'House style')).projects);
  check('shared: its settings, switches, skill and note are there', await inStep(linkId, 'the rest on b', async () => {
    const x = await space('b', idS);
    return x.wikiDocumentLimit === 33 && x.wikiMemory === false && (await switchesOn('b', idS))['debugging-code'] === false && (await skillsOn('b', idS)).join() === 'restock' && (await noteTexts('b', idS)).join() === 'The till opens at nine';
  }));
  check('shared: the link and both marks say it is one folder', await okAgain(linkId) && (await linkById(linkId)).shared === true && (await space('a', shop.id)).sync?.shared === true && (await space('b', idS)).sync?.shared === true, JSON.stringify([await linkById(linkId), (await space('b', idS)).sync]));
  check('shared: nothing in the folder was written, renamed or removed', asItWas(), diff(everything(shareA), untouched));
  lk = await look('a', { from: '', project: shop.id, to: gpu, folder: shareB });
  check('shared: a project that is linked is refused in words', lk.status === 409 && /kept in sync with GPU box already/.test(lk.json?.error ?? ''), lk.text);

  // changes on either side
  await api('b', 'PATCH', `/api/projects/${idS}`, { name: 'Shop (b)', instructions: 'Be briefer.', wikiDocumentLimit: 44 });
  await api('a', 'PATCH', `/api/projects/${shop.id}`, { description: 'Our shop', sharedKnowledge: false });
  await changeAgent('b', buyerB, { instructions: 'Buy less.', output: { to: [{ kind: 'library', page: 'page-on-b' }, { kind: 'notify' }] } });
  await changeAgent('a', await agentNamed('a', 'Buyer'), { description: 'Buys', budgetUsd: 4 });
  await makeAgent('b', { name: 'Packer', instructions: 'Pack.', projects: [idS] });
  await makeAgent('a', { name: 'Driver', instructions: 'Drive.', projects: [shop.id] });
  await api('b', 'PUT', `/api/projects/${idS}/skill-switches`, { name: 'restock', on: false });
  await api('a', 'PUT', `/api/projects/${shop.id}/skill-switches`, { name: 'debugging-code', on: null });
  await api('b', 'POST', `/api/projects/${idS}/skills`, { name: 'pack-boxes', description: 'Use when packing boxes for the shop, to pack them well', body: '# Pack\n\n1. Fold the box.\n2. Fill it.\n3. Report its weight.\n' });
  await api('b', 'POST', '/api/memory/entries', { scope: 'repo', key: (await api('b', 'GET', `/api/projects/${idS}`)).memoryKey, text: 'The van is blue' });
  const noteA = (await api('a', 'GET', `/api/memory/entries?scope=repo&key=${encodeURIComponent(keyShop)}&kind=note`)).entries[0];
  await api('a', 'DELETE', `/api/memory/entries/${noteA.id}`);
  check('shared: details and settings changed on either side reach the other', await inStep(linkId, 'details both ways', async () => {
    const [x, y] = [await space('a', shop.id), await space('b', idS)];
    return [x, y].every((z) => z.name === 'Shop (b)' && z.instructions === 'Be briefer.' && z.description === 'Our shop' && z.sharedKnowledge === false && z.wikiDocumentLimit === 44);
  }), JSON.stringify([await space('a', shop.id), await space('b', idS)]));
  check('shared: agents changed and made on either side reach the other, and what is a machine\'s own stays', await inStep(linkId, 'agents both ways', async () => {
    const [x, y] = [await agentNamed('a', 'Buyer', shop.id), await agentNamed('b', 'Buyer', idS)];
    return x.instructions === 'Buy less.' && y.description === 'Buys' && y.budgetUsd === 4 && x.output.to[0].page === 'page-on-a' && y.output.to[0].page === 'page-on-b' && x.source === '/a/only.md' && !y.source && (await agentNamed('a', 'Packer', shop.id)) && (await agentNamed('b', 'Driver', idS));
  }), JSON.stringify([await agentsOn('a'), await agentsOn('b')]));
  check('shared: an agent changed by the sync has that in its versions', (await api('a', 'GET', `/api/assistants/${(await agentNamed('a', 'Buyer')).id}/versions`)).versions.some((v) => /Kept in step with its project on GPU box/.test(v.line)));
  check('shared: switches, skills and notes both ways (one forgotten here is forgotten there)', await inStep(linkId, 'skills and notes both ways', async () => {
    const [sx, sy] = [await switchesOn('a', shop.id), await switchesOn('b', idS)];
    return [sx, sy].every((z) => z.restock === false && !('debugging-code' in z)) && (await skillsOn('a', shop.id)).join() === 'pack-boxes,restock' && (await noteTexts('a', shop.id)).join() === 'The van is blue' && (await noteTexts('b', idS)).join() === 'The van is blue';
  }), JSON.stringify([await switchesOn('a', shop.id), await switchesOn('b', idS), await noteTexts('a', shop.id), await noteTexts('b', idS)]));
  await api('a', 'PATCH', `/api/projects/${shop.id}`, { assistant: (await agentNamed('a', 'Packer')).id });
  check('shared: the agent its sessions start as is the same agent there; the one before, which works everywhere here, stays on both', await inStep(linkId, 'starts as', async () => (await space('b', idS)).assistant === (await agentNamed('b', 'Packer', idS)).id) && !!(await agentNamed('a', 'House style')) && !!(await agentNamed('b', 'House style')));
  // Changed on both at once: the keeper's.
  await changeAgent('a', await agentNamed('a', 'Driver'), { instructions: 'Drive, says a.' });
  await changeAgent('b', await agentNamed('b', 'Driver'), { instructions: 'Drive, says b.' });
  check('shared: an agent changed on both: the keeper\'s', await inStep(linkId, 'driver', async () => (await agentNamed('a', 'Driver')).instructions === 'Drive, says a.' && (await agentNamed('b', 'Driver')).instructions === 'Drive, says a.'));

  // deleted
  await api('a', 'DELETE', `/api/assistants/${(await agentNamed('a', 'Seller')).id}`);
  await api('b', 'DELETE', `/api/assistants/${(await agentNamed('b', 'Driver')).id}`);
  check('shared: an agent deleted on either side is gone from the other, and from what could ask it', await inStep(linkId, 'deleted', async () => !(await agentNamed('a', 'Driver')) && !(await agentNamed('b', 'Seller')) && (await agentNamed('b', 'Buyer')).canAsk.length === 2));
  const packerB = await agentNamed('b', 'Packer');
  await api('b', 'POST', '/api/tasks', { name: 'Pack at night', schedule: { kind: 'daily', time: '03:00' }, prompt: 'Pack.', agent: 'claude', cwd: shareB, extra: { assistant: packerB.id, space: idS }, enabled: false });
  await api('a', 'DELETE', `/api/assistants/${(await agentNamed('a', 'Packer')).id}`);
  await okAgain(linkId);
  await sleep(1500);
  await okAgain(linkId);
  check('shared: one with a schedule there stays there, and is not made here again', !!(await agentNamed('b', 'Packer')) && !(await agentNamed('a', 'Packer')) && (await api('b', 'GET', '/api/tasks')).tasks.length === 1 && (await linkById(linkId)).state === 'ok', JSON.stringify(await linkById(linkId)));
  // One that also works elsewhere there only loses this project.
  const q = await api('b', 'POST', '/api/projects', { name: 'Elsewhere', wikiMemory: false });
  await changeAgent('b', await agentNamed('b', 'Buyer'), { projects: [idS, q.id] });
  await okAgain(linkId);
  await api('a', 'DELETE', `/api/assistants/${(await agentNamed('a', 'Buyer')).id}`);
  check('shared: one that works in another project there as well only leaves this one', await inStep(linkId, 'buyer', async () => JSON.stringify((await agentNamed('b', 'Buyer')).projects) === JSON.stringify([q.id])));

  // a machine that lost its agents
  await makeAgent('a', { name: 'Keeper of keys', instructions: 'Keep.', projects: [shop.id] });
  await inStep(linkId, 'keys', async () => !!(await agentNamed('b', 'Keeper of keys', idS)));
  await okAgain(linkId);
  const had = await dbOf('b', (db) => {
    const v = db.prepare("select v from kv where k = 'assistants.mine'").get().v;
    db.prepare("update kv set v = '[]' where k = 'assistants.mine'").run();
    return v;
  });
  await api('a', 'POST', `/api/machines/projects/links/${linkId}/sync`, {});
  const heldL = await until('held', async () => ((await linkById(linkId))?.state === 'held' ? linkById(linkId) : null), 30_000, 200).catch(() => null);
  check('shared: a machine that lost all its agents takes none with it: held, in words', /^Sync would remove \d+ agents? on .*Sync anyway, or Stop syncing$/.test(heldL?.error ?? '') && !!(await agentNamed('a', 'Keeper of keys')), JSON.stringify(heldL));
  await dbOf('b', (db) => db.prepare("update kv set v = ? where k = 'assistants.mine'").run(had));
  check('shared: with them back it is in step again', await okAgain(linkId) && !!(await agentNamed('b', 'Keeper of keys')));

  // the files are the one folder's
  put(shareA, 'new.txt', 'written by hand\n', Date.now());
  fs.rmSync(`${shareA}/src/cart.ts`);
  const byHand = everything(shareA);
  await okAgain(linkId);
  await api('b', 'POST', `/api/projects/${idS}/skills`, { name: 'more', description: 'Use when there is more to do in the shop, to do it', body: '# More\n\n1. Look.\n2. Do it.\n3. Report it.\n' });
  await inStep(linkId, 'more', async () => (await skillsOn('a', shop.id)).includes('more'));
  check('shared: files changed by hand are no business of the link (no copy, no conflict copy, nothing brought back)', asItWas(byHand) && !((await linkById(linkId)).conflicts ?? []).length, diff(everything(shareA), byHand));
  // What another hub would ask of b for files is refused there too.
  const bApply = await api('b', 'POST', `/api/projects/${idS}/sync/apply`, { remove: [{ area: 'folder', path: 'new.txt', expect: { size: 16, mtime: 1 } }], rename: [{ area: 'folder', path: 'new.txt', expect: { size: 16, mtime: 1 }, to: 'x' }] });
  check('shared: the other side refuses any change in the folder itself', bApply.results.length === 2 && bApply.results.every((x) => !x.ok && x.why === 'shared'), JSON.stringify(bApply));
  const bState = await api('b', 'GET', `/api/projects/${idS}/sync/state`);
  check('shared: the other side does not list it', bState.files.folder === null && Array.isArray(bState.agents) && !!bState.settings);

  // a wiki: in the app\'s own folder it is kept in step, in the shared folder it is the folder\'s
  await api('a', 'PATCH', `/api/projects/${shop.id}`, { wikiMemory: true });
  check('shared: wiki memory turned on here is on there', await inStep(linkId, 'wiki on', async () => (await space('b', idS)).wikiMemory === true));
  check('shared: still nothing of it in the folder', asItWas(byHand), diff(everything(shareA), byHand));
  await api('a', 'PATCH', `/api/projects/${shop.id}`, { wikiMemory: false });
  await inStep(linkId, 'wiki off', async () => (await space('b', idS)).wikiMemory === false);

  // move, leave, copy
  refusal = await sendRaw({ from: '', project: shop.id, to: gpu, how: 'move', folder: `${D.b.home}/work/shop-moved` });
  check('shared: Move is refused before anything starts', refusal.status === 409 && refusal.json?.error === 'Its folder is shared with GPU box: stop that first', refusal.text);
  refusal = await sendRaw({ from: gpu, project: idS, to: '', how: 'move', folder: `${D.a.home}/work/shop-moved` });
  check('shared: from the other machine too', refusal.status === 409 && /Its folder is shared with/.test(refusal.json?.error ?? ''), refusal.text);
  for (const [n, p] of [['a', shop.id], ['b', idS]]) {
    refusal = await raw(n, 'POST', `/api/projects/${p}/leave`, { to: 'x' });
    check(`shared: leave is refused on ${n}`, refusal.status === 409 && /^Its folder is shared with .*: stop that first$/.test(refusal.json?.error ?? ''), refusal.text);
  }
  refusal = await sendRaw({ from: '', project: shop.id, to: gpu, how: 'sync', folder: `${D.b.home}/work/shop-sync` });
  check('shared: Keep in sync is refused while it is linked', refusal.status === 409 && /kept in sync/.test(refusal.json?.error ?? ''), refusal.text);
  st = await waitTransfer((await send({ from: '', project: shop.id, to: gpu, how: 'copy', folder: `${D.b.home}/work/shop-copy` })).id);
  check('shared: a copy is still possible', st.state === 'done' && fs.existsSync(`${D.b.home}/work/shop-copy/new.txt`) && !(await space('b', st.result.project)).sync, JSON.stringify(st));
  for (const x of (await agentsOn('b')).filter((y) => y.projects?.includes(st.result.project))) await api('b', 'DELETE', `/api/assistants/${x.id}`);
  await api('b', 'DELETE', `/api/projects/${st.result.project}`);
  check('shared: the folder is as it was after all that', asItWas(byHand), diff(everything(shareA), byHand));

  // the hub restarts, and a machine is off for a while
  children.a.kill('SIGTERM');
  await until('a is down', async () => children.a.exitCode !== null, 30_000);
  await changeAgent('b', await agentNamed('b', 'Keeper of keys'), { instructions: 'Keep them well.' });
  await spawnServer('a', true);
  await until('GPU box online again', async () => (await api('a', 'GET', '/api/machines')).machines.find((m) => m.id === gpu)?.status.state === 'online', 60_000);
  check('shared: after a restart of the keeper it carries on', await inStep(linkId, 'after restart', async () => (await agentNamed('a', 'Keeper of keys')).instructions === 'Keep them well.') && (await linkById(linkId)).shared === true && asItWas(byHand), JSON.stringify(await linkById(linkId)));

  // stop syncing
  await api('a', 'DELETE', `/api/machines/projects/links/${linkId}`);
  check('shared: Stop syncing leaves both projects, their agents and the folder', !(await space('a', shop.id)).sync && !(await space('b', idS)).sync && !!(await agentNamed('a', 'Keeper of keys')) && !!(await agentNamed('b', 'Keeper of keys')) && asItWas(byHand), diff(everything(shareA), byHand));
  await api('a', 'DELETE', `/api/assistants/${(await agentNamed('a', 'Keeper of keys')).id}`);
  await sleep(1500);
  check('shared: and what is deleted afterwards stays on the other', !!(await agentNamed('b', 'Keeper of keys')));

  // linked again: b has a project of it, which is found by itself and joined; where the two differ, the one it was sent from wins
  lk = await look('a', { from: '', project: shop.id, to: gpu });
  check('shared look: it finds the folder by itself where b has a project of it', lk.json.same === true && lk.json.folder === shareB && lk.json.project?.id === idS && !lk.json.why, lk.text);
  await api('a', 'PATCH', `/api/projects/${shop.id}`, { name: 'Shop', description: 'Says a', wikiDocumentLimit: 1 });
  await api('b', 'PATCH', `/api/projects/${idS}`, { description: 'Says b', wikiDocumentLimit: 2, color: 'pink' });
  await makeAgent('a', { name: 'keeper of keys', instructions: 'Keep, says a.', projects: [shop.id] });
  const countB = (await agentsOn('b')).length;
  st = await waitTransfer((await send({ from: '', project: shop.id, to: gpu, how: 'shared', folder: lk.json.folder })).id);
  check('shared: linked with the project that was there, none made', st.state === 'done' && st.result.joined === true && st.result.project === idS && (await projects('b')).filter((x) => x.folder === shareB).length === 1, JSON.stringify(st));
  check('shared: where the two differ, what it was sent from wins; agents of the same name are one', await inStep(st.result.link, 'joined', async () => {
    const x = await space('b', idS);
    const k = await agentNamed('b', 'keeper of keys', idS);
    return x.name === 'Shop' && x.description === 'Says a' && x.wikiDocumentLimit === 1 && x.color === 'teal' && k?.instructions === 'Keep, says a.';
  }) && (await agentsOn('b')).length === countB && !!(await agentNamed('a', 'Packer', shop.id)), JSON.stringify([await space('b', idS), await agentsOn('b'), await agentsOn('a')]));
  // Stopped on the other side: the link ends here.
  await api('b', 'PUT', `/api/projects/${idS}/sync/mark`, { mark: null });
  await api('a', 'POST', `/api/machines/projects/links/${st.result.link}/sync`, {});
  check('shared: stopped on the other side, the link ends here', await until('ended', async () => !(await linkById(st.result.link)), 30_000).then(() => true, () => false) && !(await space('a', shop.id)).sync);

  // From the other machine's project to this one: what it was sent from (b) wins
  await api('b', 'PATCH', `/api/projects/${idS}`, { description: 'Sent from b' });
  lk = await look('a', { from: gpu, project: idS, to: '' });
  check('shared look: from the other machine, its folder is found here', lk.json.same === true && lk.json.folder === shareA && lk.json.project?.id === shop.id, lk.text);
  st = await waitTransfer((await send({ from: gpu, project: idS, to: '', how: 'shared', folder: shareA })).id);
  check('shared: sent from the other machine, the project here is joined', st.state === 'done' && st.result.joined === true && st.result.project === shop.id, JSON.stringify(st));
  check('shared: and the other machine\'s wins where they differ', await inStep(st.result.link, 'from b', async () => (await space('a', shop.id)).description === 'Sent from b'));
  await okAgain(st.result.link);
  await api('a', 'DELETE', `/api/machines/projects/links/${st.result.link}`);
  check('shared: the folder is as it was at the end', asItWas(byHand), diff(everything(shareA), byHand));

  // ---- agents and settings on an ordinary Keep in sync link, and a link from before ----------------------------------
  const folderK = `${D.a.home}/work/kept`;
  put(folderK, 'k.txt', 'k', T0);
  const kept = await api('a', 'POST', '/api/projects', { name: 'Kept', folder: folderK, wikiMemory: false, memoryShared: false });
  await makeAgent('a', { name: 'Curator', instructions: 'Curate.', projects: [kept.id] });
  await api('a', 'PATCH', `/api/projects/${kept.id}`, { assistant: house.id });
  const ks = await waitTransfer((await send({ from: '', project: kept.id, to: gpu, how: 'sync', folder: `${D.b.home}/work/kept` })).id);
  const kLink = ks.result.link;
  const kB = ks.result.project;
  check('sync agents: a project kept in sync has its agents there, once each, and the one it starts as', await inStep(kLink, 'curator', async () => (await agentsOn('b')).filter((x) => x.name === 'Curator').length === 1 && (await space('b', kB)).assistant === (await agentNamed('b', 'House style', kB))?.id));
  await changeAgent('b', await agentNamed('b', 'Curator', kB), { instructions: 'Curate better.' });
  await api('b', 'PATCH', `/api/projects/${kB}`, { wikiDocumentLimit: 5 });
  put(folderK, 'k2.txt', 'k2', Date.now());
  check('sync agents: changes to agents and settings there reach this side, with files as ever', await inStep(kLink, 'curator back', async () => (await agentNamed('a', 'Curator', kept.id)).instructions === 'Curate better.' && (await space('a', kept.id)).wikiDocumentLimit === 5 && fs.existsSync(`${D.b.home}/work/kept/k2.txt`)));
  check('sync agents: an ordinary link says nothing of a shared folder', !('shared' in (await linkById(kLink))) && !(await space('b', kB)).sync.shared);
  await okAgain(kLink);
  // As a Hydor from before shared folders left it: a table without the new columns.
  children.a.kill('SIGTERM');
  await until('a is down', async () => children.a.exitCode !== null, 30_000);
  await dbOf('a', (db) => {
    for (const c of ['shared', 'first', 'base_settings', 'base_agents']) db.exec(`alter table project_links drop column ${c}`);
  });
  await changeAgent('b', await agentNamed('b', 'Curator', kB), { instructions: 'Differs on b.' });
  await api('b', 'PATCH', `/api/projects/${kB}`, { wikiDocumentLimit: 6 });
  await spawnServer('a', true);
  await until('GPU box online again', async () => (await api('a', 'GET', '/api/machines')).machines.find((m) => m.id === gpu)?.status.state === 'online', 60_000);
  check('link from before: it opens and carries on', await okAgain(kLink));
  await sleep(1500);
  await okAgain(kLink);
  check('link from before: agents found by their names, none made twice; where the two differ both stay as they are', (await agentsOn('a')).filter((x) => x.name === 'Curator').length === 1 && (await agentsOn('b')).filter((x) => x.name === 'Curator').length === 1 && (await agentNamed('a', 'Curator')).instructions === 'Curate better.' && (await agentNamed('b', 'Curator')).instructions === 'Differs on b.' && (await space('a', kept.id)).wikiDocumentLimit === 5 && (await space('b', kB)).wikiDocumentLimit === 6, JSON.stringify([await agentsOn('a'), await agentsOn('b')]));
  await changeAgent('b', await agentNamed('b', 'Curator', kB), { instructions: 'Changed on b.' });
  await api('a', 'PATCH', `/api/projects/${kept.id}`, { wikiDocumentLimit: 7 });
  put(`${D.b.home}/work/kept`, 'k3.txt', 'k3', Date.now());
  check('link from before: the next change on either side goes over', await inStep(kLink, 'from before', async () => (await agentNamed('a', 'Curator')).instructions === 'Changed on b.' && (await space('b', kB)).wikiDocumentLimit === 7 && fs.existsSync(`${folderK}/k3.txt`)));
  // A project that is moved away while it is kept in sync takes nothing of the other copy with it.
  await okAgain(kLink);
  st = await waitTransfer((await send({ from: '', project: kept.id, to: gpu, how: 'move', folder: `${D.b.home}/work/kept-moved` })).id);
  check('moved away while kept in sync: it left, and its copy there keeps its agents and files', st.state === 'done' && !(await projects('a')).some((x) => x.id === kept.id) && (await agentsOn('b')).some((x) => x.name === 'Curator' && x.projects?.includes(kB)) && fs.existsSync(`${D.b.home}/work/kept/k.txt`) && await until('link gone', async () => !(await linkById(kLink)), 60_000).then(() => true, () => false), JSON.stringify(st));

  // ---- cancel --------------------------------------------------------------------------------------------------------
  const folderBig = `${D.a.home}/work/big`;
  fs.mkdirSync(folderBig, { recursive: true });
  for (let i = 0; i < 12; i++) fs.writeFileSync(`${folderBig}/blob${i}.bin`, crypto.randomBytes(40_000_000));
  put(folderBig, 'small.txt', 'x', T0);
  const big = await api('a', 'POST', '/api/projects', { name: 'Big', folder: folderBig, wikiMemory: false });
  const bt = await send({ from: '', project: big.id, to: gpu, how: 'copy', folder: `${D.b.home}/work/big` });
  const mid = await until('some bytes sent', async () => {
    const x = (await api('a', 'GET', '/api/machines/projects/transfers')).transfers.find((y) => y.id === bt.id);
    if (x.state !== 'sending') throw new Error(`it ended before it could be cancelled: ${x.state} ${x.error ?? ''}`);
    return x.done.bytes > 30_000_000 ? x : null;
  }, 60_000, 100);
  check('cancel: progress is told while it runs', mid.done.bytes > 30_000_000 && mid.total.bytes > 480_000_000, JSON.stringify([mid.done, mid.total]));
  await api('a', 'DELETE', `/api/machines/projects/transfers/${bt.id}`);
  const cancelled = await waitTransfer(bt.id, ['done', 'failed', 'cancelled'], 30_000);
  check('cancel: ends as cancelled', cancelled.state === 'cancelled', cancelled.state + ' ' + (cancelled.error ?? ''));
  await sleep(3000);
  const left = fs.readdirSync(`${D.b.home}/work`).filter((n) => n === 'big' || n.startsWith('.hydor-'));
  check('cancel: nothing is left on the receiver (no project, no folder, no staging beside it)', !(await projectNamed('b', 'Big')) && left.length === 0, `${left}`);
  const stagingData = (() => {
    try {
      return execFileSync('find', [D.b.data, '-name', '.hydor-arriving-*', '-o', '-name', '*arriving*'], { encoding: 'utf8' }).trim();
    } catch {
      return '';
    }
  })();
  check('cancel: nor staging in its data folder', stagingData === '', stagingData);
  check('cancel: the original is untouched', fs.readdirSync(folderBig).length === 13 && !!(await projectNamed('a', 'Big')));

  // ---- handed over: b is used by a (a has b in its list), so b lists a as a machine that uses it and hands the sending to it ----
  // Everything here is driven through b's own API, as a browser on b's pages would, to a machine b cannot reach by itself.
  const ref = `c:${self.id}`;
  const clientOf = async () => ((await api('b', 'GET', '/api/machines')).clients ?? []).find((c) => c.ref === ref);
  // a had to connect to b again when b came back: it may take a minute.
  const client = await until('a is listed on b as a client', clientOf, 120_000, 500);
  check('handoff: b lists a as a client that takes projects, with its name and host', client.takes === true && client.name === 'hub' && client.version === (await api('a', 'GET', '/api/machine')).version && !!client.host, JSON.stringify(client));
  const sendB = async (body) => (await api('b', 'POST', '/api/machines/projects/send', body)).transfer;
  const transfersB = async () => (await api('b', 'GET', '/api/machines/projects/transfers')).transfers;
  const waitB = (id, ms = 90_000) => until(`b transfer ${id}`, async () => (await transfersB()).find((x) => x.id === id && ['done', 'failed', 'cancelled'].includes(x.state)), ms, 200);
  const transfersA = async () => (await api('a', 'GET', '/api/machines/projects/transfers')).transfers;
  const makeOnB = async (name, files) => {
    const dir = `${D.b.home}/work/${name.toLowerCase()}`;
    for (const [rel, text] of Object.entries(files)) put(dir, rel, text, T0);
    const sp = await api('b', 'POST', '/api/projects', { name, folder: dir, wikiMemory: false });
    return { id: sp.id, dir };
  };

  const hc = await makeOnB('Handoff', { 'one.txt': 'one\n', 'deep/two.txt': 'two\n'.repeat(100), 'bin/run.sh': '#!/bin/sh\n' });
  const hplan = await api('b', 'GET', `/api/machines/projects/plan?from=&project=${hc.id}&to=${encodeURIComponent(ref)}&leaveOut=1&also=0`);
  check('handoff: the plan is made here and the place comes from a', hplan.plan.files.count >= 3 && hplan.place.folder === `${D.a.home}/work/handoff` && hplan.place.home === D.a.home, JSON.stringify(hplan.place));

  // copy
  let ht = await sendB({ from: '', project: hc.id, to: ref, how: 'copy', folder: hplan.place.folder });
  check('handoff copy: starts as a mirror that is sending, from here to a', ht.state === 'sending' && ht.from.machine === '' && ht.to.machine === ref && ht.to.name === 'hub' && ht.project.id === hc.id, JSON.stringify(ht));
  ht = await waitB(ht.id);
  check('handoff copy: the mirror ends done, with the project on a and bytes counted', ht.state === 'done' && !!ht.result?.project && ht.done.files >= 3 && ht.done.bytes > 0 && ht.endedAt, JSON.stringify(ht));
  const hOnA = (await projects('a')).find((x) => x.id === ht.result?.project);
  check('handoff copy: it is in a\'s projects, as a copy that came from b, with the same files', !!hOnA && hOnA.name === 'Handoff' && hOnA.came?.how === 'copy' && hOnA.folder === `${D.a.home}/work/handoff` && same(tree(hc.dir), tree(hOnA.folder)), hOnA && diff(tree(hc.dir), tree(hOnA.folder)));
  check('handoff copy: the original stays on b', !!(await projectNamed('b', 'Handoff')) && fs.existsSync(`${hc.dir}/one.txt`));
  check('handoff copy: a ran it as its own sending (from b, to itself)', (await transfersA()).some((x) => x.project.id === hc.id && x.from.machine === gpu && x.to.machine === '' && x.state === 'done'));

  // no folder given (an agent's call): it goes to the place the plan gives there
  const hn = await makeOnB('HandoffNoFolder', { 'n.txt': 'n\n' });
  const htn = await waitB((await sendB({ from: '', project: hn.id, to: ref, how: 'copy' })).id);
  check('handoff copy: with no folder given, it goes to the place the plan gives there', htn.state === 'done' && htn.result?.folder === `${D.a.home}/work/handoffnofolder`, JSON.stringify(htn));

  // a folder that is not empty: a's own words reach b\'s mirror
  const dupeH = await waitB((await sendB({ from: '', project: hc.id, to: ref, how: 'copy', folder: hplan.place.folder })).id);
  check('handoff copy: a folder with files in it is refused by a, and its words are in the mirror', dupeH.state === 'failed' && /files at/.test(dupeH.error ?? ''), JSON.stringify(dupeH));

  // refused folders: outside a\'s home, hidden, with .. in it
  for (const [what, folder] of [['outside its home folder', `/tmp/hydor-hub-e2e-outside/handoff`], ['in a hidden folder', `${D.a.home}/.hidden/handoff`], ['with ..', `${D.a.home}/work/../../outside`]]) {
    const r = await raw('b', 'POST', '/api/machines/projects/send', { from: '', project: hc.id, to: ref, how: 'copy', folder });
    check(`handoff: a folder ${what} is refused in words`, r.status === 400 && /^From here, a project can go only to a folder in that machine's home folder: to put it elsewhere, send it from Hydor on that machine$/.test(r.json?.error ?? ''), r.text);
  }
  check('handoff: a refused sending leaves nothing behind (no mirror, nothing on a)', !(await transfersB()).some((x) => x.state === 'sending') && !fs.existsSync('/tmp/hydor-hub-e2e-outside') && !fs.existsSync(`${D.a.home}/.hidden`));
  const notThere = await raw('b', 'POST', '/api/machines/projects/send', { from: '', project: hc.id, to: 'c:00000000', how: 'copy', folder: hplan.place.folder });
  check('handoff: a machine that is not connected is a 404 in words', notThere.status === 404 && /not connected now/.test(notThere.json?.error ?? ''), notThere.text);
  const fromOther = await raw('b', 'POST', '/api/machines/projects/send', { from: 'somewhere', project: hc.id, to: ref, how: 'copy', folder: hplan.place.folder });
  check('handoff: a sending from another machine is refused', fromOther.status === 400 && /own pages/.test(fromOther.json?.error ?? ''), fromOther.text);

  // sync: a keeps the link, b\'s copy is marked as the other side of it
  const hs = await makeOnB('HandoffSync', { 'a.txt': 'a\n', 'sub/b.txt': 'b\n' });
  const syncFolder = `${D.a.home}/work/handoff-sync`;
  ht = await waitB((await sendB({ from: '', project: hs.id, to: ref, how: 'sync', folder: syncFolder })).id);
  check('handoff sync: the mirror ends done with the link', ht.state === 'done' && !!ht.result?.link && !!ht.result?.project, JSON.stringify(ht));
  const aLink = await until('the link on a', async () => (await api('a', 'GET', '/api/machines/projects/links')).links.find((x) => x.id === ht.result.link && x.state === 'ok' && x.at), 40_000, 300);
  check('handoff sync: a keeps the link, between its new project and b\'s', aLink.here.project === ht.result.project && aLink.there.project === hs.id && aLink.there.machine === gpu, JSON.stringify(aLink));
  const markB = await until('the mark on b', async () => (await api('b', 'GET', `/api/projects/${hs.id}`)).space.sync, 30_000, 300);
  check('handoff sync: b\'s project is marked, by a (its id), with the same link', markB.by.id === self.id && markB.link === ht.result.link, JSON.stringify(markB));
  check('handoff sync: b is not the keeper: it has no link of its own', (await api('b', 'GET', '/api/machines/projects/links')).links.length === 0);
  put(syncFolder, 'later.txt', 'written on a\n', Date.now());
  check('handoff sync: a change on a reaches b', await until('later.txt on b', async () => fs.existsSync(`${hs.dir}/later.txt`), 40_000, 300).then(() => true, () => false));
  await api('a', 'DELETE', `/api/machines/projects/links/${aLink.id}`);
  check('handoff sync: a stops syncing: the marks go from both', await until('marks gone', async () => !(await api('b', 'GET', `/api/projects/${hs.id}`)).space.sync && !(await api('a', 'GET', `/api/projects/${ht.result.project}`)).space.sync, 30_000, 300).then(() => true, () => false));

  // a shared folder: a machine that only uses this one is never linked from here (what it has of the folder would come without its person's word)
  const shareHB = `${ROOT}/volume3/till`;
  put(shareHB, 'till.txt', 'till\n', T0);
  const tillWas = everything(shareHB);
  const till = await api('b', 'POST', '/api/projects', { name: 'Till', folder: shareHB, wikiMemory: false });
  const hl = await look('b', { project: till.id, to: ref, folder: shareHB });
  check('shared: a machine that uses this one is not looked on', hl.status === 400 && /^Link it from Hydor on .*: this machine can't open it$/.test(hl.json?.error ?? ''), hl.text);
  const hn2 = await raw('b', 'POST', '/api/machines/projects/send', { from: '', project: till.id, to: ref, how: 'shared', folder: shareHB });
  check('shared: nor linked: no project on a, no mark on b, nothing put in the folder', hn2.status === 400 && /^Link it from Hydor on /.test(hn2.json?.error ?? '') && !(await projectNamed('a', 'Till')) && !(await space('b', till.id)).sync && same(everything(shareHB), tillWas), hn2.text);

  // move: it leaves b (its folder to b\'s Trash), a has it
  const hm = await makeOnB('HandoffMove', { 'm.txt': 'moved\n', 'x/y.txt': 'y\n' });
  ht = await waitB((await sendB({ from: '', project: hm.id, to: ref, how: 'move', folder: `${D.a.home}/work/handoffmove` })).id);
  check('handoff move: the mirror ends done, with b\'s Trash path', ht.state === 'done' && typeof ht.result?.trashed === 'string' && fs.existsSync(ht.result.trashed), JSON.stringify(ht.result));
  check('handoff move: it left b (project and folder) and is on a with its files', !(await projectNamed('b', 'HandoffMove')) && !fs.existsSync(hm.dir) && (await projectNamed('a', 'HandoffMove'))?.came?.how === 'move' && fs.existsSync(`${D.a.home}/work/handoffmove/x/y.txt`));

  // cancel a big one midway: both sides say cancelled
  const hb = await makeOnB('HandoffBig', { 'small.txt': 'x' });
  for (let i = 0; i < 12; i++) fs.writeFileSync(`${hb.dir}/blob${i}.bin`, crypto.randomBytes(40_000_000));
  const bigT = await sendB({ from: '', project: hb.id, to: ref, how: 'copy', folder: `${D.a.home}/work/handoffbig` });
  const midH = await until('some bytes sent by a', async () => {
    const x = (await transfersB()).find((y) => y.id === bigT.id);
    if (x.state !== 'sending') throw new Error(`it ended before it could be cancelled: ${x.state} ${x.error ?? ''}`);
    return x.done.bytes > 30_000_000 ? x : null;
  }, 90_000, 100);
  check('handoff cancel: the mirror shows the progress and the plan\'s total', midH.done.bytes > 30_000_000 && midH.total.bytes > 480_000_000, JSON.stringify([midH.done, midH.total]));
  await api('b', 'DELETE', `/api/machines/projects/transfers/${bigT.id}`);
  const endedH = await waitB(bigT.id, 40_000);
  check('handoff cancel: the mirror ends as cancelled', endedH.state === 'cancelled', `${endedH.state} ${endedH.error ?? ''}`);
  const onA = await until('a ended it too', async () => (await transfersA()).find((x) => x.project.id === hb.id && ['done', 'failed', 'cancelled'].includes(x.state)), 30_000, 200);
  check('handoff cancel: a\'s own transfer ended as cancelled', onA.state === 'cancelled', `${onA.state} ${onA.error ?? ''}`);
  await sleep(2000);
  const leftA = fs.readdirSync(`${D.a.home}/work`).filter((n) => n === 'handoffbig' || n.startsWith('.hydor-'));
  check('handoff cancel: nothing is left on a (no project, no folder, no staging)', !(await projectNamed('a', 'HandoffBig')) && leftA.length === 0, `${leftA}`);
  check('handoff cancel: the original is untouched on b', !!(await projectNamed('b', 'HandoffBig')) && fs.readdirSync(hb.dir).length === 13);

  // ---- back: a lets b open it ----------------------------------------------------------------------------------------
  // a uses b (b is `gpu` in a's list) and cannot be reached by b: a turns on the switch for b, and b gets a as a machine that
  // answers through connections a opens back when b asks.
  const B_URL = `http://127.0.0.1:${PORTS.b}`;
  const A_URL = `http://127.0.0.1:${PORTS.a}`;
  const aVersion = (await api('a', 'GET', '/api/machine')).version;
  // b's pages (/m/<id>/…) need a browser's sign-in, not an access token.
  const login = await fetch(`${B_URL}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: B_URL }, body: JSON.stringify({ password: 'correct horse battery staple' }) });
  const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  check('back: b signs in as a browser would', login.status === 200 && !!cookie, `${login.status}`);
  const viaB = (id, p, init = {}) => fetch(`${B_URL}/m/${id}${p}`, { ...init, headers: { cookie, ...(init.headers ?? {}) } });
  const backOn = async () => (await api('b', 'GET', '/api/machines')).machines.find((m) => m.via === 'back');
  const lendTokensOnA = async () => (await api('a', 'GET', '/api/access-tokens')).tokens.filter((t) => /to open this machine/.test(t.name));
  const lendsOnA = async () => (await api('a', 'GET', '/api/machines')).machines.find((m) => m.id === gpu)?.lends;
  check('back: a does not lend yet', (await lendsOnA()) === false && !(await backOn()) && (await lendTokensOnA()).length === 0);

  // b asks a to let it open it, and a's person answers: Not now, then (after b asks again) the switch.
  const asksOnA = async () => (await api('a', 'GET', '/api/machines')).machines.find((m) => m.id === gpu)?.asks;
  const clientAsk = async () => (await clientOf())?.ask;
  const askable = await until('b sees a askable', async () => ((await clientOf())?.askable ? await clientOf() : null), 60_000, 300);
  check('back ask: b lists a\'s client as one it can ask, with no ask yet', askable.askable === true && !askable.lends && askable.ask === undefined && (await asksOnA()) === undefined, JSON.stringify(askable));
  const asked1 = await api('b', 'POST', `/api/machines/clients/${self.id}/ask`);
  check('back ask: b\'s ask answers with a\'s client, asked, named as a\'s machine for b', asked1.client?.ref === ref && typeof asked1.client.ask?.at === 'number' && asked1.client.ask.notNow === undefined && asked1.client.askable === true, JSON.stringify(asked1));
  const at1 = await until('a keeps the ask', asksOnA, 20_000, 100);
  check('back ask: a\'s machine for b shows when it asked', typeof at1 === 'number' && Math.abs(at1 - asked1.client.ask.at) < 15_000, `${at1}`);
  check('back ask: b keeps it on a\'s client', (await clientAsk())?.at === asked1.client.ask.at);
  check('back ask: nothing is lent by asking', (await lendsOnA()) === false && !(await backOn()) && (await lendTokensOnA()).length === 0);
  const no = await api('a', 'DELETE', `/api/machines/${gpu}/ask`);
  check('back ask: a says not now', no.ok === true && (await asksOnA()) === undefined);
  const noOnB = await until('b hears not now', async () => (await clientAsk())?.notNow, 20_000, 100);
  check('back ask: b\'s client shows ask.notNow', typeof noOnB === 'number' && (await clientAsk()).at === asked1.client.ask.at, JSON.stringify(await clientAsk()));
  check('back ask: not now again, with nothing kept, is ok', (await api('a', 'DELETE', `/api/machines/${gpu}/ask`)).ok === true);
  const gone = await raw('a', 'DELETE', '/api/machines/nobody/ask');
  check('back ask: not now for a machine that is not in the list is a 404', gone.status === 404, `${gone.status} ${gone.text}`);
  const badId = await raw('b', 'POST', '/api/machines/clients/not-an-id/ask');
  const away = await raw('b', 'POST', '/api/machines/clients/0123456789abcdef/ask');
  check('back ask: a bad id is a 400 and a machine that is not connected a 404, in words', badId.status === 400 && away.status === 404 && /not connected now: open Hydor there/.test(away.json?.error ?? ''), `${badId.status} ${away.status} ${away.text}`);
  await sleep(50);
  const asked2 = await api('b', 'POST', `/api/machines/clients/${self.id}/ask`);
  check('back ask: b asks again: the Not now is gone on b', asked2.client.ask.notNow === undefined && asked2.client.ask.at >= asked1.client.ask.at && (await clientAsk()).notNow === undefined, JSON.stringify(asked2));
  check('back ask: and a\'s machine for b shows the ask again', typeof (await until('a shows the ask again', asksOnA, 20_000, 100)) === 'number');

  const lendRes = await api('a', 'PUT', `/api/machines/${gpu}/lend`, { on: true });
  check('back: turning it on answers with the machine, lending', lendRes.machine?.id === gpu && lendRes.machine.lends === true && lendRes.machine.via === 'url', JSON.stringify(lendRes));
  check('back: a made an access token for it', (await lendTokensOnA()).length === 1 && (await lendsOnA()) === true);
  check('back ask: turning the switch on answered the ask: a\'s machine for b has no asks', (await asksOnA()) === undefined);
  const bm = await until('b lists a as a back machine, online', async () => {
    const m = await backOn();
    return m?.status.state === 'online' ? m : null;
  }, 60_000, 300);
  check('back: b lists a as a machine reached through its own connection, named by its access token', bm.via === 'back' && bm.client === ref && bm.name === 'hub' && bm.url === undefined && bm.ssh === undefined && bm.status.id === self.id && bm.status.version === aVersion, JSON.stringify(bm));
  const listedAs = await clientOf();
  check('back: while a lends, b lists a\'s client with machine set to it, and lends', listedAs?.machine === bm.id && listedAs.lends === true && listedAs.takes === true, JSON.stringify(listedAs));
  check('back ask: b\'s client of a has no ask any more', listedAs.ask === undefined, JSON.stringify(listedAs));
  const lendingAsk = await raw('b', 'POST', `/api/machines/clients/${self.id}/ask`);
  check('back ask: asking a machine that lends is a 409, in words', lendingAsk.status === 409 && /lets this machine open it already$/.test(lendingAsk.json?.error ?? ''), `${lendingAsk.status} ${lendingAsk.text}`);

  const facts = await (await viaB(bm.id, '/api/machine')).json();
  check('back: b\'s /m/<id>/api/machine answers with a\'s facts, through the tunnel', facts.id === self.id && facts.version === aVersion && facts.home === D.a.home, JSON.stringify(facts));
  const hello = await new Promise((resolve) => {
    const w = new WebSocket(`ws://127.0.0.1:${PORTS.b}/m/${bm.id}/ws`, { headers: { cookie, origin: B_URL } });
    const t = setTimeout(() => {
      w.terminate();
      resolve(null);
    }, 15_000);
    w.on('message', (d) => {
      clearTimeout(t);
      w.close();
      resolve(JSON.parse(String(d)));
    });
    w.on('error', () => resolve(null));
  });
  check('back: b\'s /m/<id>/ws relay gets a\'s hello', hello?.t === 'hello' && hello.version === aVersion, JSON.stringify(hello));
  const sessionsA = await viaB(bm.id, '/api/sessions?limit=5');
  const sessionsJson = await sessionsA.json();
  check('back: another call works through it (a\'s session list)', sessionsA.status === 200 && Array.isArray(sessionsJson.sessions), `${sessionsA.status}`);
  const projectsViaB = await (await viaB(bm.id, '/api/projects')).json();
  check('back: a\'s projects are readable through it', Array.isArray(projectsViaB.spaces) && projectsViaB.spaces.some((x) => x.name === 'Thesis'), JSON.stringify(projectsViaB).slice(0, 200));

  // A project from a to b, kept in sync with b keeping the link (from: the back machine).
  const folderBS = `${D.a.home}/work/backsync`;
  for (const f of ['edit_a.txt', 'edit_b.txt', 'same.txt']) put(folderBS, f, `original ${f}\n`, T0);
  put(folderBS, 'sub/deep.txt', 'deep\n'.repeat(500), T0);
  fs.writeFileSync(`${folderBS}/blob.bin`, crypto.randomBytes(1_500_000));
  fs.utimesSync(`${folderBS}/blob.bin`, T0 / 1000, T0 / 1000);
  const bsA = await api('a', 'POST', '/api/projects', { name: 'BackSync', folder: folderBS, wikiMemory: false });
  const folderBSb = `${D.b.home}/work/backsync`;
  const bPlan = await api('b', 'GET', `/api/machines/projects/plan?from=${encodeURIComponent(bm.id)}&project=${bsA.id}&to=&leaveOut=1&also=0`);
  check('back sync: b plans a project of a\'s, and where it goes here', bPlan.plan.files.count >= 5 && bPlan.place.home === D.b.home, JSON.stringify(bPlan.place));
  const bsT = await waitB((await sendB({ from: bm.id, project: bsA.id, to: '', how: 'sync', folder: folderBSb })).id);
  check('back sync: b took it from a, with the link', bsT.state === 'done' && !!bsT.result?.link && bsT.from.machine === bm.id, JSON.stringify(bsT));
  check('back sync: the files are the same on both', same(tree(folderBS), tree(folderBSb)), diff(tree(folderBS), tree(folderBSb)));
  const linkB = async () => (await api('b', 'GET', '/api/machines/projects/links')).links.find((x) => x.id === bsT.result.link);
  const first = await until('b\'s first round', async () => {
    const x = await linkB();
    return x && x.state === 'ok' && x.at ? x : null;
  }, 60_000, 300);
  check('back sync: b keeps the link, between its project and a\'s', first.there.machine === bm.id && first.there.project === bsA.id && first.here.project === bsT.result.project, JSON.stringify(first));
  check('back sync: a keeps none', (await api('a', 'GET', '/api/machines/projects/links')).links.every((x) => x.there.project !== bsT.result.project));
  // An edit and a new file on each side, then a round.
  const T2 = Date.now() - 30_000;
  put(folderBS, 'edit_a.txt', 'edited on a\n', T2);
  put(folderBSb, 'edit_b.txt', 'edited on b\n', T2);
  put(folderBS, 'new_a.txt', 'new on a\n', T2);
  put(folderBSb, 'sub/new_b.txt', 'new on b\n', T2);
  const roundFrom = Date.now();
  await api('b', 'POST', `/api/machines/projects/links/${bsT.result.link}/sync`, {});
  await until('a round on b', async () => {
    const x = await linkB();
    return x && x.state === 'ok' && (x.at ?? 0) > roundFrom ? x : null;
  }, 60_000, 300);
  check('back sync: an edit made on a reaches b', fs.readFileSync(`${folderBSb}/edit_a.txt`, 'utf8') === 'edited on a\n');
  check('back sync: an edit made on b reaches a', fs.readFileSync(`${folderBS}/edit_b.txt`, 'utf8') === 'edited on b\n');
  check('back sync: a new file made on a reaches b', fs.existsSync(`${folderBSb}/new_a.txt`) && fs.readFileSync(`${folderBSb}/new_a.txt`, 'utf8') === 'new on a\n');
  check('back sync: a new file made on b reaches a', fs.existsSync(`${folderBS}/sub/new_b.txt`) && fs.readFileSync(`${folderBS}/sub/new_b.txt`, 'utf8') === 'new on b\n');
  check('back sync: both trees are the same after the round', same(hashes(tree(folderBS)), hashes(tree(folderBSb))), diff(tree(folderBS), tree(folderBSb)));
  await liveSync('live back sync', { n: 'b', dir: folderBSb, link: linkB }, { n: 'a', dir: folderBS }, { peerEdits: 'edit_b.txt', keeperEdits: 'edit_a.txt' }, T2);

  // One of b's own projects to a, through the back machine.
  const ownB = await makeOnB('BackOwn', { 'x.txt': 'x\n', 'd/y.txt': 'y\n'.repeat(200), 'bin/run.sh': '#!/bin/sh\n' });
  const toA = await waitB((await sendB({ from: '', project: ownB.id, to: bm.id, how: 'copy', folder: `${D.a.home}/work/backown` })).id);
  check('back copy: b sent its own project to a through the back machine', toA.state === 'done' && toA.to.machine === bm.id && !!toA.result?.project, JSON.stringify(toA));
  const ownOnA = (await projects('a')).find((x) => x.id === toA.result?.project);
  check('back copy: it is in a\'s projects, with the same files', !!ownOnA && ownOnA.name === 'BackOwn' && ownOnA.folder === `${D.a.home}/work/backown` && same(tree(ownB.dir), tree(ownOnA.folder)), ownOnA && diff(tree(ownB.dir), tree(ownOnA.folder)));
  check('back copy: it stays on b', !!(await projectNamed('b', 'BackOwn')));

  // a's server restarts: b's machine for it comes back by itself, when a connects again.
  children.a.kill('SIGTERM');
  await until('a is down', async () => children.a.exitCode !== null, 30_000);
  await until('b sees a gone', async () => (await backOn())?.status.state !== 'online', 60_000, 300);
  check('back restart: while a is off, b\'s machine says so in words', /Not connected now|did not answer|closed/.test((await backOn())?.status.error ?? ''), JSON.stringify((await backOn())?.status));
  await spawnServer('a', true);
  const again = await until('b\'s back machine is online again', async () => {
    const m = await backOn();
    return m?.status.state === 'online' ? m : null;
  }, 180_000, 500);
  check('back restart: after a\'s restart b\'s machine is online again, by itself, as the same machine', again.id === bm.id && again.status.id === self.id, JSON.stringify(again));
  check('back restart: and answers', (await (await viaB(bm.id, '/api/machine')).json()).id === self.id);
  check('back restart: a still lends (the token and the switch were kept)', (await lendsOnA()) === true && (await lendTokensOnA()).length === 1);

  // a turns it off: b's machine is gone, the token is revoked.
  const dbFile = fs.readdirSync(D.b.data).find((f) => /\.db$/.test(f));
  const lendToken = async () => {
    const { default: Database } = await import('better-sqlite3');
    const db = new Database(path.join(D.b.data, dbFile), { readonly: true });
    try {
      const row = db.prepare("select v from kv where k = 'machines'").get();
      return JSON.parse(row.v).find((d) => d.via === 'back')?.token;
    } finally {
      db.close();
    }
  };
  const heldToken = await lendToken();
  check('back off: the token b holds works on a', !!heldToken && (await fetch(`${A_URL}/api/machine`, { headers: { authorization: `Bearer ${heldToken}` } })).status === 200);
  // A page's socket to a, open on b (a's own news, through the tunnel): it closes when a stops lending.
  const openRelay = (id) =>
    new Promise((resolve, reject) => {
      const w = new WebSocket(`ws://127.0.0.1:${PORTS.b}/m/${id}/ws`, { headers: { cookie, origin: B_URL } });
      const t = setTimeout(() => reject(new Error('the relay did not open')), 15_000);
      w.on('message', () => {
        clearTimeout(t);
        resolve({ w, closed: new Promise((r) => w.on('close', () => r(true))) });
      });
      w.on('error', () => {});
    });
  const relay = await openRelay(bm.id);
  const offRes = await api('a', 'PUT', `/api/machines/${gpu}/lend`, { on: false });
  check('back off: a socket open through the tunnel (b\'s /m/<id>/ws relay) closes at once', await Promise.race([relay.closed, sleep(10_000).then(() => false)]) === true && relay.w.readyState === WebSocket.CLOSED);
  check('back off: a answers lends false', offRes.machine?.lends === false, JSON.stringify(offRes));
  await until('b\'s machine is gone', async () => !(await backOn()), 30_000, 200);
  check('back off: b\'s def is gone', !(await backOn()) && (await api('b', 'GET', '/api/machines')).machines.length === 0);
  check('back off: a\'s token is revoked: a request with it is a 401', (await fetch(`${A_URL}/api/machine`, { headers: { authorization: `Bearer ${heldToken}` } })).status === 401 && (await lendTokensOnA()).length === 0);
  check('back off: b\'s client entry for a stays, with no machine and no lend', await until('client without machine', async () => {
    const c = await clientOf();
    return c && !c.machine && !c.lends;
  }, 30_000, 200).then(() => true, () => false));
  check('back off: b\'s own call to a through the removed machine is a 404', (await viaB(bm.id, '/api/machine')).status === 404);

  // On again, then b removes the machine: a stops lending.
  await api('a', 'PUT', `/api/machines/${gpu}/lend`, { on: true });
  const bm2 = await until('b has it again', async () => {
    const m = await backOn();
    return m?.status.state === 'online' ? m : null;
  }, 60_000, 300);
  check('back on again: a new machine for it, online, with a new token', bm2.via === 'back' && (await lendsOnA()) === true && (await lendTokensOnA()).length === 1);
  // The token revoked in a's Access tokens list is the same as turning the switch off.
  const relay2 = await openRelay(bm2.id);
  await api('a', 'DELETE', `/api/access-tokens/${(await lendTokensOnA())[0].id}`);
  check('back revoked: revoking the token in a\'s Access tokens list closes an open relay at once', await Promise.race([relay2.closed, sleep(10_000).then(() => false)]) === true);
  await until('a stops lending', async () => (await lendsOnA()) === false, 30_000, 200);
  await until('b\'s machine is gone', async () => !(await backOn()), 30_000, 200);
  check('back revoked: a\'s lends is false, its token and b\'s machine are gone', (await lendsOnA()) === false && (await lendTokensOnA()).length === 0 && !(await backOn()));
  await api('a', 'PUT', `/api/machines/${gpu}/lend`, { on: true });
  const bm3 = await until('b has it a third time', async () => {
    const m = await backOn();
    return m?.status.state === 'online' ? m : null;
  }, 60_000, 300);
  await api('b', 'DELETE', `/api/machines/${bm3.id}`);
  await until('a stops lending', async () => (await lendsOnA()) === false, 30_000, 200);
  check('back removed: when b removes the machine, a\'s lends becomes false and its token is gone', (await lendsOnA()) === false && (await lendTokensOnA()).length === 0 && !(await backOn()));
  check('back removed: and b can no longer open a with the old token', (await fetch(`${A_URL}/api/machine`, { headers: { authorization: `Bearer ${heldToken}` } })).status === 401);
}

let code = 0;
try {
  await main();
} catch (e) {
  console.log(`FAIL (script) ${e.stack ?? e}`);
  for (const n of ['a', 'b', 'c']) {
    try {
      console.log(`--- ${n}.log (tail)\n${fs.readFileSync(`${ROOT}/${n}.log`, 'utf8').slice(-1500)}`);
    } catch {}
  }
  failed++;
} finally {
  stopAll();
  await sleep(1500);
  for (const c of Object.values(children)) {
    if (c.exitCode === null) {
      try {
        process.kill(c.pid, 'SIGKILL');
      } catch {}
    }
  }
  fs.rmSync(ROOT, { recursive: true, force: true });
  console.log(`${passed} passed, ${failed} failed`);
  code = failed ? 1 : 0;
}
process.exit(code);
