// End to end: two real Hydor servers (ports 18821 and 18822, previews and web apps beside them, each with its own HOME, data folder
// and sign-in) linked as machines, and schedules moved from one to the other through the first one's hub routes: the plan (what is
// there and what is not), a move there (the project kept in sync with its copy maps to the copy, even beside a decoy of the same name;
// the notepad and past runs go along; paused until turned on; gone from the first), a move back, a missing agent picked, a project
// to pick, a paused one that stays paused, a webhook that gets a new address and carries no secret, and the ones that stay (one that
// posts into a conversation, one that is not there). Both sides' task lists are read after each step.
// Builds the server from this checkout, starts and stops both servers itself and removes its scratch folder.
//   node server/automations/move-e2e.mjs            (from the checkout's root; node_modules must be there)
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECKOUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ROOT = '/tmp/hydor-move-e2e';
const OUT = 'dist/server'; // inside the checkout: the bundle finds node_modules and its worker files from there
const OUT_EXISTED = fs.existsSync(path.join(CHECKOUT, OUT));
const PORTS = { a: 18821, b: 18822 };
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
// The servers run from a copy of the checkout's top folder (links to everything), as the project hub's end to end run does.
const APP = `${ROOT}/app`;
function makeApp() {
  fs.mkdirSync(APP, { recursive: true });
  for (const e of fs.readdirSync(CHECKOUT)) if (!['.git', 'package.json', 'package-lock.json'].includes(e)) fs.symlinkSync(path.join(CHECKOUT, e), path.join(APP, e));
  const pkg = JSON.parse(fs.readFileSync(path.join(CHECKOUT, 'package.json'), 'utf8'));
  const since = (fs.readFileSync(path.join(CHECKOUT, 'shared/transfer.ts'), 'utf8').match(/TRANSFER_SINCE = '([\d.]+)'/) ?? [])[1] ?? '0.120.0';
  const num = (v) => v.split('.').map(Number);
  const [x, y] = [num(pkg.version), num(since)];
  const older = x[0] !== y[0] ? x[0] < y[0] : x[1] !== y[1] ? x[1] < y[1] : x[2] < y[2];
  if (older) pkg.version = since;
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

// ---- helpers ----------------------------------------------------------------------------------------------------

const tasks = async (n) => (await api(n, 'GET', '/api/tasks')).tasks.filter((t) => !t.resume);
const names = async (n) => (await tasks(n)).map((t) => t.name).sort();
const plan = (q) => raw('a', 'GET', `/api/machines/schedules/plan?${new URLSearchParams(q)}`);
const move = (body) => raw('a', 'POST', '/api/machines/schedules/move', body);
const newTask = async (n, body) =>
  (await api(n, 'POST', '/api/tasks', { agent: 'claude', prompt: 'Look at the orders', schedule: { kind: 'daily', time: '08:00' }, cwd: D[n].home, ...body })).task;
const need = (checks, k) => checks.filter((c) => c.need === k);

async function main() {
  fs.rmSync(ROOT, { recursive: true, force: true });
  fs.mkdirSync(ROOT, { recursive: true });
  makeApp();
  console.log('building the server…');
  execFileSync('node', ['scripts/build-server.mjs'], { cwd: CHECKOUT, env: { ...process.env, OUTDIR: OUT }, stdio: 'inherit' });
  await startServer('a');
  await startServer('b');
  const added = await api('a', 'POST', '/api/machines', { name: 'NAS', via: 'url', url: `http://127.0.0.1:${PORTS.b}`, token: tokens.b });
  await until('NAS online', async () => (await api('a', 'GET', '/api/machines')).machines.find((m) => m.id === added.machine.id)?.status.state === 'online');
  const nas = added.machine.id;
  const check0 = (await api('a', 'GET', '/api/machines')).machines.map((m) => m.id);
  check('the id "schedules" is never given to a machine', !check0.includes('schedules'));

  // ---- a project on a, kept in sync with a copy on b (and a decoy of the same name on b) ----------------------------
  const folderA = `${D.a.home}/work/shop`;
  fs.mkdirSync(folderA, { recursive: true });
  fs.writeFileSync(`${folderA}/README.md`, '# Shop\n');
  const shopA = (await api('a', 'POST', '/api/projects', { name: 'Shop', folder: folderA, wikiMemory: false })).id;
  fs.mkdirSync(`${D.b.home}/work/shop`, { recursive: true });
  const decoy = (await api('b', 'POST', '/api/projects', { name: 'Shop', folder: `${D.b.home}/work/shop`, wikiMemory: false })).id;
  const sent = async () => {
    const t = (await api('a', 'POST', '/api/machines/projects/send', { from: '', project: shopA, to: nas, how: 'sync', folder: `${D.b.home}/copies/shop-copy` })).transfer;
    return until('sync copy', async () => {
      const x = (await api('a', 'GET', '/api/machines/projects/transfers')).transfers.find((y) => y.id === t.id && ['done', 'failed', 'cancelled'].includes(y.state));
      return x;
    }, 60_000, 200);
  };
  const sy = await sent();
  check('the project is kept in sync with a copy on b', sy.state === 'done' && !!sy.result?.project, JSON.stringify(sy));
  const copyB = sy.result.project;
  const mark = await until('marks on both', async () => {
    const s = (await api('a', 'GET', `/api/projects/${shopA}`)).space;
    return s?.sync?.peer?.project === copyB ? s.sync : null;
  }, 30_000, 200);
  check('a\'s project knows its peer', mark.peer.project === copyB, JSON.stringify(mark));

  // ---- the plan ---------------------------------------------------------------------------------------------------
  const agentA = (await api('a', 'POST', '/api/assistants', { name: 'Paper scout', instructions: 'Read papers. Use SCOUT_KEY.' })).assistant ?? null;
  const agentId = agentA?.id ?? (await api('a', 'GET', '/api/assistants')).assistants.find((x) => x.name === 'Paper scout').id;
  await api('a', 'POST', '/api/connections/secrets', { name: 'SCOUT_KEY', value: 'the-secret-value-of-the-key' }).catch(() => {});
  const morning = await newTask('a', { name: 'Morning brief', cwd: folderA, prompt: 'Brief me with SCOUT_KEY', extra: { space: shopA, assistant: agentId } });
  await api('a', 'PUT', `/api/automations/tasks/${morning.id}/notes`, { text: 'last order was 42' });
  const p1 = await plan({ from: '', task: morning.id, to: nas });
  check('plan: 200 with both machines named and the schedule in words', p1.status === 200 && p1.json.task.name === 'Morning brief' && /08:00/.test(p1.json.task.when) && p1.json.to.name === 'NAS' && p1.json.to.machine === nas && p1.json.from.machine === '', p1.text);
  check('plan: the project kept in sync with it is the one, not the decoy of the same name', p1.json.place.project === copyB && p1.json.projects[0].id === copyB && p1.json.projects[0].match === 'linked' && p1.json.projects.some((x) => x.id === decoy), JSON.stringify(p1.json.projects));
  check('plan: the place is the copy\'s folder', p1.json.place.folder === `${D.b.home}/copies/shop-copy`, JSON.stringify(p1.json.place));
  check('plan: the agent is not there, so it stops with the agents to pick', p1.json.can === false && need(p1.json.checks, 'agent')[0]?.state === 'stop' && p1.json.agents?.length > 0 && p1.json.agent === undefined, JSON.stringify(p1.json.checks));
  check('plan: the key is not in b\'s vault: a warning, and no value in the plan', need(p1.json.checks, 'key')[0]?.state === 'warn' && !p1.text.includes('the-secret-value-of-the-key'), p1.text.slice(0, 600));
  const carried = await api('a', 'GET', `/api/automations/tasks/${morning.id}/carry`);
  check('carry: its notepad, its project\'s sync mark, and no secret', carried.notes === 'last order was 42' && carried.project?.sync?.peer === copyB && !JSON.stringify(carried).includes('the-secret-value-of-the-key') && !JSON.stringify(carried).includes('hookPath'), JSON.stringify(carried).slice(0, 400));
  check('plan: the same machine and a machine that only uses this one are refused in words', (await plan({ from: '', task: morning.id, to: '' })).status === 400 && (await plan({ from: '', task: morning.id, to: 'c:phone' })).json?.error === 'A schedule can go only to a machine that this one can open');
  const noTask = await plan({ from: '', task: 'nothing', to: nas });
  check('plan: a task that is not there is a 404', noTask.status === 404, noTask.text);
  const refused = await move({ task: morning.id, to: nas });
  check('move: with the agent missing it is refused in the plan\'s words and nothing is made', refused.status === 409 && refused.json.error === 'There is no agent of that name there' && (await names('b')).length === 0 && (await names('a')).length === 1, refused.text);

  // ---- the agent picked, then moved --------------------------------------------------------------------------------
  const general = p1.json.agents.find((x) => x.id === 'general') ?? p1.json.agents[0];
  const p2 = await plan({ from: '', task: morning.id, to: nas, agent: general.id });
  check('plan: with an agent picked it can move, the program and the clock are checked', p2.json.can === true && p2.json.agent === general.id && need(p2.json.checks, 'program').length === 1, p2.text);
  const mv = await move({ task: morning.id, to: nas, agent: general.id });
  check('move: done, on NAS now with its next run', mv.status === 200 && mv.json.machine === nas && mv.json.machineName === 'NAS' && mv.json.task.enabled === true && mv.json.task.nextAt > Date.now() && !mv.json.why, mv.text);
  const onB = (await tasks('b'))[0];
  check('move: gone from a, on b: enabled, a new id, in the copy of the project with the picked agent, history and notepad along', (await names('a')).length === 0 && (await names('b')).join() === 'Morning brief' && onB.id === mv.json.task.id && onB.id !== morning.id && onB.enabled && onB.cwd === `${D.b.home}/copies/shop-copy` && onB.extra.space === copyB && onB.extra.assistant === general.id && onB.nextAt > Date.now(), JSON.stringify(onB));
  check('move: its notepad went along', (await api('b', 'GET', `/api/automations/tasks/${onB.id}/notes`)).text === 'last order was 42');
  check('move: the one on a is really gone (carry is a 404)', (await raw('a', 'GET', `/api/automations/tasks/${morning.id}/carry`)).status === 404);

  // ---- back ---------------------------------------------------------------------------------------------------------
  const pb = await plan({ from: nas, task: onB.id, to: '' });
  check('back: planned from b to this server: the project is a\'s, kept in sync with it', pb.status === 200 && pb.json.place.project === shopA && pb.json.projects[0].match === 'linked' && pb.json.from.name === 'NAS' && pb.json.can === true, pb.text);
  const back = await move({ from: nas, task: onB.id, to: '' });
  check('back: done, enabled on this server', back.status === 200 && back.json.machine === '' && back.json.task.enabled === true, back.text);
  const onA = (await tasks('a'))[0];
  check('back: both lists: a has it again, b has none; its project, agent and notepad are right', (await names('b')).length === 0 && onA?.name === 'Morning brief' && onA.cwd === folderA && onA.extra.space === shopA && onA.extra.assistant === general.id && (await api('a', 'GET', `/api/automations/tasks/${onA.id}/notes`)).text === 'last order was 42', JSON.stringify(onA));

  // ---- paused stays paused; a project to pick ----------------------------------------------------------------------
  const paused = await newTask('a', { name: 'Paused one', cwd: folderA, extra: { space: shopA }, enabled: false });
  await api('a', 'POST', `/api/automations/tasks/${paused.id}/enabled`, { on: false });
  const noCopy = await api('b', 'POST', '/api/projects', { name: 'Elsewhere', folder: (fs.mkdirSync(`${D.b.home}/else`, { recursive: true }), `${D.b.home}/else`), wikiMemory: false });
  await api('b', 'DELETE', `/api/projects/${copyB}?keepFolder=1`).catch(() => {});
  const p3 = await plan({ from: '', task: paused.id, to: nas });
  check('paused: the plan still says it can move', p3.status === 200 && p3.json.task.enabled === false, p3.text);
  const pm = await move({ task: paused.id, to: nas, project: noCopy.id });
  check('paused: moved, and paused there with its reason', pm.status === 200 && pm.json.task.enabled === false && /paused/i.test(pm.json.why ?? ''), pm.text);
  const pausedB = (await tasks('b')).find((t) => t.name === 'Paused one');
  check('paused: on b in the picked project\'s folder, still off, no next run', !!pausedB && pausedB.enabled === false && pausedB.nextAt === undefined && pausedB.cwd === `${D.b.home}/else`, JSON.stringify(pausedB));

  // ---- a webhook: a new address, no secret --------------------------------------------------------------------------
  const hook = await newTask('a', { name: 'Deploys', prompt: 'A deploy happened: {{body.ref}}', schedule: { kind: 'webhook', secret: 'whsec_the_signing_secret', header: 'x-signature' } });
  const hookCarry = await api('a', 'GET', `/api/automations/tasks/${hook.id}/carry`);
  check('webhook: carried with no signing secret and no address', !JSON.stringify(hookCarry).includes('whsec_the_signing_secret') && !JSON.stringify(hookCarry).includes(hook.hookPath.replace('/hooks/', '')) && hookCarry.hook?.signed === true);
  const hp = await plan({ from: '', task: hook.id, to: nas });
  check('webhook: the plan warns of the new address and the secret', need(hp.json.checks, 'webhook')[0]?.state === 'warn' && /new address/.test(need(hp.json.checks, 'webhook')[0].why) && /signing secret/.test(need(hp.json.checks, 'webhook')[0].why), hp.text);
  const hm = await move({ task: hook.id, to: nas });
  const hookB = (await tasks('b')).find((t) => t.name === 'Deploys');
  check('webhook: moved, with an address of its own there', hm.status === 200 && !!hookB?.hookPath && hookB.hookPath !== hook.hookPath && hookB.enabled, JSON.stringify(hookB));
  check('webhook: the signing secret did not go: the schedule there has none', hookB.schedule.kind === 'webhook' && !hookB.schedule.secret, JSON.stringify(hookB.schedule));

  // ---- the ones that stay ------------------------------------------------------------------------------------------
  const into = await newTask('a', { name: 'Posts into a chat', schedule: { kind: 'every', minutes: 60 }, target: 'claude:some-chat' });
  const pi = await plan({ from: '', task: into.id, to: nas });
  check('a schedule that posts into a conversation does not move, in words', pi.status === 409 && /posts into a conversation/.test(pi.json.error) && (await move({ task: into.id, to: nas })).status === 409, pi.text);
  const lonely = await newTask('a', { name: 'Needs a project', cwd: folderA, extra: { space: shopA } });
  await api('b', 'DELETE', `/api/projects/${noCopy.id}?keepFolder=1`).catch(() => {});
  for (const p of (await api('b', 'GET', '/api/projects')).spaces) await api('b', 'DELETE', `/api/projects/${p.id}?keepFolder=1`).catch(() => {});
  const ln = await plan({ from: '', task: lonely.id, to: nas });
  check('a project that is not there stops it, with the list of projects there empty', ln.status === 200 && ln.json.can === false && need(ln.json.checks, 'project')[0]?.why === 'There is no such project there: pick one', ln.text);
  const lm = await move({ task: lonely.id, to: nas });
  check('and the move says the same, with nothing changed on either side', lm.status === 409 && lm.json.error === 'There is no such project there: pick one' && (await names('a')).includes('Needs a project') && !(await names('b')).includes('Needs a project'), lm.text);
  // A machine that is not reachable: the error says so, the schedule stays.
  const down = await plan({ from: '', task: lonely.id, to: 'nowhere' });
  check('a machine that is not in the list is a 404 in words', down.status === 404 && /Settings/.test(down.json?.error ?? ''), down.text);
  // Bad bodies from another machine are refused in words (b's routes called with a token).
  const badBody = await raw('b', 'POST', '/api/automations/arrival', { carry: { v: 1, task: { name: 'x', agent: 'gpt' } } });
  check('b refuses a carry that is not one, in words', badBody.status === 400 && /task\.agent/.test(badBody.json?.error ?? ''), badBody.text);
  const noFrom = await raw('b', 'POST', '/api/automations/arrive', { carry: carried });
  check('b refuses to make a schedule without saying where it comes from', noFrom.status === 400 && /from/.test(noFrom.json?.error ?? ''), noFrom.text);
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
  if (!OUT_EXISTED) fs.rmSync(path.join(CHECKOUT, OUT), { recursive: true, force: true });
  console.log(`${passed} passed, ${failed} failed`);
  code = failed ? 1 : 0;
}
process.exit(code);
