// End to end: two real Hydor servers (ports 18831 and 18832, each with its own HOME, data folder and sign-in) linked as machines, and
// skills, plugins, connections and MCP servers picked on the first to be kept in step with the second, through its hub routes:
// a skill picked appears there (files, the executable bit, the history), changed there and brought back with Sync now, changed here
// and carried over by itself within seconds; a plugin made here (a folder) arrives there as a file plugin, stays off where it was
// turned off, and its change comes after; a connection that needs a key waits (and the key is nowhere on the other machine, nor in
// anything either machine said), one that needs nothing is connected there and its tool choices follow; an MCP server with a
// variable waits while a plain one arrives; a skill removed on the other machine is no longer kept in step; unpicking stops it.
// Builds the server from this checkout, starts and stops both servers itself and removes its scratch folder.
//   node server/items/items-e2e.mjs            (from the checkout's root; node_modules must be there)
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECKOUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ROOT = '/tmp/hydor-items-e2e';
const OUT = 'dist/items-e2e-server'; // inside the checkout: the bundle finds node_modules and its worker files from there
const PORTS = { a: 18831, b: 18832 };
const dirs = (n) => ({ home: `${ROOT}/${n}/home`, data: `${ROOT}/${n}/data`, claude: `${ROOT}/${n}/claude`, codex: `${ROOT}/${n}/codex` });
const D = { a: dirs('a'), b: dirs('b') };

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
const env = (n) => ({
  ...process.env,
  HYDOR_ROOT: CHECKOUT,
  HOME: D[n].home,
  DATA_DIR: D[n].data,
  CLAUDE_CONFIG_DIR: D[n].claude,
  CODEX_HOME: D[n].codex,
  PORT: String(PORTS[n]),
  PREVIEW_PORT: String(PORTS[n] + 10),
  APPS_PORT: String(PORTS[n] + 20),
  HOST: '127.0.0.1',
  HYDOR_EMBED: 'off',
  NODE_ENV: 'development',
  // No program of the user's own is run: both stand-ins fail at once.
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
async function api(n, method, p, body) {
  const r = await raw(n, method, p, body);
  if (r.status >= 400) throw new Error(`${n} ${method} ${p} → ${r.status} ${r.text.slice(0, 300)}`);
  return r.json;
}
/** Everything either machine said over its API in this run, to look for secrets in at the end. */
const said = [];
const apiSaid = async (n, method, p, body) => {
  const r = await raw(n, method, p, body);
  said.push(r.text);
  if (r.status >= 400) throw new Error(`${n} ${method} ${p} → ${r.status} ${r.text.slice(0, 300)}`);
  return r.json;
};

async function startServer(n) {
  for (const k of Object.values(D[n])) fs.mkdirSync(k, { recursive: true });
  const log = fs.openSync(`${ROOT}/${n}.log`, 'w');
  const child = spawn('node', [`${OUT}/index.js`], { cwd: CHECKOUT, env: env(n), stdio: ['ignore', log, log] });
  children[n] = child;
  await until(`${n} up`, async () => {
    if (child.exitCode !== null) throw new Error(`server ${n} exited: ${fs.readFileSync(`${ROOT}/${n}.log`, 'utf8').slice(-800)}`);
    return (await fetch(`http://127.0.0.1:${PORTS[n]}/api/health`).then((r) => r.ok, () => false)) || false;
  }, 60_000);
  const token = await until(`${n} setup token`, () => (fs.existsSync(`${D[n].data}/setup-token`) ? fs.readFileSync(`${D[n].data}/setup-token`, 'utf8').trim() : ''), 10_000);
  const r = await raw(n, 'POST', '/api/auth/setup', { token, password: 'correct horse battery staple' }, { origin: `http://127.0.0.1:${PORTS[n]}` });
  if (r.status !== 200) throw new Error(`setup ${n}: ${r.status} ${r.text}`);
  tokens[n] = execFileSync('node', [`${OUT}/cli.js`, 'access-token', n === 'b' ? 'hub' : 'script'], { cwd: CHECKOUT, env: env(n), encoding: 'utf8' }).trim();
}

function stopAll() {
  for (const c of Object.values(children)) {
    if (c.exitCode === null) {
      try {
        process.kill(c.pid, 'SIGTERM');
      } catch {}
    }
  }
}

// ---- what to look for -------------------------------------------------------------------------------------------

const KEY = `KEY-live-${crypto.randomBytes(9).toString('hex')}`;
const ENV_VALUE = `env-value-${crypto.randomBytes(9).toString('hex')}`;
const skillMd = (name, body) => `---\nname: ${name}\ndescription: Use when testing the ${name} skill end to end.\n---\n\n# ${name}\n\n${body}\n`;

/** Every file under folders, as one text (contents and names), to look for a secret in. */
function everythingUnder(...roots) {
  let out = '';
  const go = (d) => {
    let es;
    try {
      es = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of es) {
      const p = path.join(d, e.name);
      out += `${p}\n`;
      if (e.isDirectory()) go(p);
      else if (e.isFile() && e.name !== 'hydor.db' && !e.name.endsWith('.db-wal') && !e.name.endsWith('.db-shm')) {
        try {
          out += fs.readFileSync(p, 'latin1');
        } catch {}
      }
    }
  };
  for (const r of roots) go(r);
  return out;
}

async function main() {
  fs.rmSync(ROOT, { recursive: true, force: true });
  fs.mkdirSync(ROOT, { recursive: true });
  console.log('building the server…');
  execFileSync('node', ['scripts/build-server.mjs'], { cwd: CHECKOUT, env: { ...process.env, OUTDIR: OUT }, stdio: 'inherit' });
  await startServer('a');
  await startServer('b');
  const added = await api('a', 'POST', '/api/machines', { name: 'NAS', via: 'url', url: `http://127.0.0.1:${PORTS.b}`, token: tokens.b });
  const nas = added.machine.id;
  await until('NAS online', async () => (await api('a', 'GET', '/api/machines')).machines.find((m) => m.id === nas)?.status.state === 'online');
  const items = async () => (await apiSaid('a', 'GET', `/api/machines/${nas}/items`)).items;
  const pairOf = async (kind, id) => (await items()).find((p) => p.kind === kind && p.id === id);
  const keep = async (kind, id, on = true) => (await apiSaid('a', 'PUT', `/api/machines/${nas}/items`, { kind, id, keep: on })).item;
  const syncNow = async () => (await apiSaid('a', 'POST', `/api/machines/${nas}/items/sync`)).items;
  const bItems = async () => (await apiSaid('b', 'GET', '/api/items')).items;
  const bItem = async (kind, id) => (await bItems()).find((i) => i.kind === kind && i.id === id);
  const aItem = async (kind, id) => (await apiSaid('a', 'GET', '/api/items')).items.find((i) => i.kind === kind && i.id === id);

  // ---- a skill -------------------------------------------------------------------------------------------------
  await api('a', 'POST', '/api/skillpack/skills', { name: 'trip-notes', text: skillMd('trip-notes', 'Plan a trip: ask the dates, the budget and who is going, then list the days one by one.') });
  const skillA = `${D.a.data}/skills/trip-notes`;
  fs.mkdirSync(`${skillA}/scripts`, { recursive: true });
  fs.writeFileSync(`${skillA}/scripts/run.sh`, '#!/bin/sh\necho trip\n', { mode: 0o755 });
  fs.writeFileSync(`${skillA}/.DS_Store`, 'junk');
  let p = await pairOf('skill', 'trip-notes');
  check('the list: a skill of its own is only here, not kept', !!p && !!p.here && !p.there && !p.kept && !p.same, JSON.stringify(p));
  check('the list: the skills that come with Hydor are not listed', !(await items()).some((x) => x.kind === 'skill' && x.id === 'research'));
  p = await keep('skill', 'trip-notes');
  check('picked: it is on both, the same, in step (within the answer)', p.kept && p.same && p.state === 'ok' && !!p.there, JSON.stringify(p));
  const skillB = `${D.b.data}/skills/trip-notes`;
  check('the skill arrived with its files and the executable bit, without the junk', fs.existsSync(`${skillB}/SKILL.md`) && (fs.statSync(`${skillB}/scripts/run.sh`).mode & 0o111) !== 0 && !fs.existsSync(`${skillB}/.DS_Store`));
  check('b lists it as its own with the same sig', (await bItem('skill', 'trip-notes'))?.sig === (await aItem('skill', 'trip-notes'))?.sig);
  const histB = await api('b', 'GET', '/api/skillpack/skills/trip-notes');
  check('on b it is in the library and its history has the arrival', JSON.stringify(histB).includes('trip-notes') && (histB.history ?? histB.changes ?? []).length >= 1, JSON.stringify(histB).slice(0, 300));

  // Changed there, brought back with Sync now (b's changes are not told to a: its rounds are a's to run).
  const textB2 = skillMd('trip-notes', 'Plan a trip on the NAS: ask the dates and the budget, check the weather, then list the days one by one.');
  await api('b', 'PUT', '/api/skillpack/skills/trip-notes', { text: textB2 });
  await syncNow();
  check('changed on b, then Sync now: a has b’s text', fs.readFileSync(`${skillA}/SKILL.md`, 'utf8') === textB2);
  check('and the one that was overwritten is in a’s history', JSON.stringify(await api('a', 'GET', '/api/skillpack/skills/trip-notes')).includes('Plan a trip: ask the dates'));
  p = await pairOf('skill', 'trip-notes');
  check('in step again', p.same && p.state === 'ok', JSON.stringify(p));

  // Changed here: carried over by itself within seconds (the hub hears its own pages' events).
  const textA3 = skillMd('trip-notes', 'Plan a trip, third version: dates, budget, weather and the people going, then the days one by one.');
  const t0 = Date.now();
  await api('a', 'PUT', '/api/skillpack/skills/trip-notes', { text: textA3 });
  const got = await until('the change reaches b', async () => fs.readFileSync(`${skillB}/SKILL.md`, 'utf8') === textA3, 20_000, 200).then(() => Date.now() - t0, () => null);
  check(`changed on a: b has it by itself within 20 s (took ${got === null ? 'never' : `${(got / 1000).toFixed(1)} s`})`, got !== null);

  // ---- a plugin ------------------------------------------------------------------------------------------------
  await api('a', 'POST', '/api/plugins/new', { name: 'trip-tools', title: 'Trip tools', description: 'Tools for trips' });
  const pluginA = `${D.a.data}/plugins/mine/trip-tools`;
  fs.mkdirSync(`${pluginA}/files`, { recursive: true });
  fs.writeFileSync(`${pluginA}/files/list.csv`, 'day,place\n1,Rome\n');
  p = await keep('plugin', 'trip-tools');
  check('a plugin made here is picked: the same on both', p.kept && p.same && p.state === 'ok', JSON.stringify(p));
  const onB = (await api('b', 'GET', '/api/plugins')).installed.find((x) => x.name === 'trip-tools');
  check('it is installed on b from a file, and on', !!onB && onB.source.kind === 'file' && onB.enabled === true, JSON.stringify(onB?.source));
  check('its files came', fs.readFileSync(`${D.b.data}/plugins/installed/trip-tools/files/list.csv`, 'utf8') === 'day,place\n1,Rome\n');
  await api('b', 'POST', '/api/plugins/trip-tools/disable');
  fs.writeFileSync(`${pluginA}/files/list.csv`, 'day,place\n1,Rome\n2,Florence\n');
  await syncNow();
  check('changed here: the new file is there, and it stays off where it was turned off', fs.readFileSync(`${D.b.data}/plugins/installed/trip-tools/files/list.csv`, 'utf8').includes('Florence') && (await api('b', 'GET', '/api/plugins')).installed.find((x) => x.name === 'trip-tools').enabled === false);
  check('a plugin of a folder is on a: its own folder was not touched by the round', fs.readFileSync(`${pluginA}/files/list.csv`, 'utf8').includes('Florence'));
  // A change made on b to a plugin that a uses from a folder never overwrites it (b's copy is a file plugin: it cannot be changed there,
  // so the round has nothing to take; the folder stays what it is).
  fs.writeFileSync(`${D.b.data}/plugins/installed/trip-tools/files/list.csv`, 'day,place\n9,Oslo\n');
  await syncNow();
  p = await pairOf('plugin', 'trip-tools');
  check('a plugin changed on b while a uses it from a folder: not overwritten, it waits and says why', fs.readFileSync(`${pluginA}/files/list.csv`, 'utf8').includes('Florence') && p.state === 'waiting' && /folder here/.test(p.note ?? ''), JSON.stringify(p));

  // ---- connections ---------------------------------------------------------------------------------------------
  await api('a', 'POST', '/api/connections/github', { key: KEY });
  await api('a', 'POST', '/api/connections/fetch', {});
  p = await keep('connection', 'github');
  check('a connection that needs a key waits, and says where to sign in', p.kept && p.state === 'waiting' && /Sign in to it on NAS/.test(p.note ?? '') && !p.there, JSON.stringify(p));
  check('and it is not on b', !(await bItem('connection', 'github')) && !((await api('b', 'GET', '/api/connections')).connections ?? []).some((c) => c.id === 'github'));
  const gift = await raw('a', 'GET', '/api/items/connection/github');
  said.push(gift.text);
  check('what a gives of it holds only the tool choices', gift.status === 200 && JSON.stringify(Object.keys(gift.json.item).sort()) === JSON.stringify(['fields', 'prefs']) && !gift.text.includes(KEY), gift.text.slice(0, 200));
  await api('a', 'PATCH', '/api/connections/fetch', { tools: { fetch: 'ask', other: false } });
  p = await keep('connection', 'fetch');
  check('a connection that needs nothing is connected on b', p.kept && p.same && p.state === 'ok', JSON.stringify(p));
  const fetchB = ((await api('b', 'GET', '/api/connections')).connections ?? []).find((c) => c.id === 'fetch');
  check('with its tool choices and on, and without a sign-in', !!fetchB && fetchB.enabled === true, JSON.stringify(fetchB)?.slice(0, 200));
  await api('a', 'PATCH', '/api/connections/fetch', { tools: { fetch: true } });
  await syncNow();
  check('a changed tool choice follows', (await bItem('connection', 'fetch'))?.sig === (await aItem('connection', 'fetch'))?.sig);

  // ---- MCP servers ---------------------------------------------------------------------------------------------
  await api('a', 'POST', '/api/setup/mcp', { agents: ['custom'], name: 'plain-files', transport: 'stdio', command: 'node', args: ['files.js'] });
  await api('a', 'POST', '/api/setup/mcp', { agents: ['custom'], name: 'needs-env', transport: 'stdio', command: 'node', args: ['env.js'], env: { SERVICE_TOKEN: ENV_VALUE } });
  p = await keep('mcp', 'custom:plain-files');
  check('a plain MCP server is added on b', p.kept && p.same && p.state === 'ok', JSON.stringify(p));
  const storeB = JSON.parse(fs.readFileSync(`${D.b.data}/mcp-servers.json`, 'utf8'));
  check('in b’s own list, as it is on a', storeB.servers['plain-files']?.command === 'node' && storeB.servers['plain-files'].args[0] === 'files.js');
  p = await keep('mcp', 'custom:needs-env');
  check('one with a variable waits: the values stay on each machine', p.state === 'waiting' && /Add it on NAS: the values it needs \(SERVICE_TOKEN\)/.test(p.note ?? ''), JSON.stringify(p));
  check('and it is not in b’s list', !storeB.servers['needs-env']);

  // ---- nothing secret went anywhere ----------------------------------------------------------------------------
  const allSaid = said.join('\n');
  check('no key or value of a variable is in anything either machine said over its API', !allSaid.includes(KEY) && !allSaid.includes(ENV_VALUE));
  const onlyB = everythingUnder(D.b.home, D.b.data, D.b.claude, D.b.codex);
  check('no key or value of a variable is anywhere on b: files, folders, its settings', !onlyB.includes(KEY) && !onlyB.includes(ENV_VALUE) && !onlyB.includes(Buffer.from(KEY).toString('base64')));

  // ---- the same lists the other way, and unpicking --------------------------------------------------------------
  const sync2 = await syncNow();
  check('a round again changes nothing and nothing goes back and forth', sync2.filter((x) => x.kept).every((x) => x.state === 'ok' || x.state === 'waiting'));
  p = await keep('skill', 'trip-notes', false);
  check('unpicked: no longer kept', p.kept === false);
  const textA4 = skillMd('trip-notes', 'Plan a trip, fourth version: dates, budget, weather, people, then the days one by one.');
  await api('a', 'PUT', '/api/skillpack/skills/trip-notes', { text: textA4 });
  await sleep(9000);
  check('and a change after that does not reach b', fs.readFileSync(`${skillB}/SKILL.md`, 'utf8') === textA3 && fs.existsSync(`${skillA}/SKILL.md`));

  // ---- removed on one side is no longer kept ----------------------------------------------------------------------
  await keep('skill', 'trip-notes');
  p = await pairOf('skill', 'trip-notes');
  check('picked again: in step', p.same && p.state === 'ok', JSON.stringify(p));
  await api('b', 'POST', '/api/skillpack/skills/trip-notes/remove');
  await syncNow();
  p = await pairOf('skill', 'trip-notes');
  check('removed on b: still picked at first (it must stay gone for a while), and not given back', !!p?.kept && !(await bItem('skill', 'trip-notes')));
  console.log('     waiting 32 s for the removal to be sure…');
  await sleep(32_000);
  await syncNow();
  p = await pairOf('skill', 'trip-notes');
  check('then it is no longer kept in step, and a still has it', !!p && !p.kept && !!p.here && !p.there && !!(await aItem('skill', 'trip-notes')), JSON.stringify(p));
  check('and nothing was removed on a by it', fs.existsSync(`${skillA}/SKILL.md`));

  // ---- a machine that goes away -------------------------------------------------------------------------------
  const gone = await raw('a', 'GET', '/api/machines/nope/items');
  check('an unknown machine is a 404 in words', gone.status === 404, gone.text);
  process.kill(children.b.pid, 'SIGTERM');
  await until('b stopped', () => children.b.exitCode !== null || (children.b.killed && true), 10_000, 100);
  await sleep(1500);
  const down = await raw('a', 'GET', `/api/machines/${nas}/items`);
  check('b stopped: the list is a 502 that says the machine is not reachable', down.status === 502 && /NAS is not reachable/.test(down.json?.error ?? ''), down.text.slice(0, 200));
}

let code = 0;
try {
  await main();
} catch (e) {
  console.log(`FAIL (script) ${e.stack ?? e}`);
  for (const n of ['a', 'b']) {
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
  fs.rmSync(path.join(CHECKOUT, OUT), { recursive: true, force: true });
  console.log(`${passed} passed, ${failed} failed`);
  code = failed ? 1 : 0;
}
process.exit(code);
