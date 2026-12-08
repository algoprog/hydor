// Checks for runs on Hugging Face Jobs (hf.ts and the queue's part for them), against a made-up Hub: an HTTP server
// in this test that keeps repositories, LFS objects and jobs in memory, and a second one on another host name that a
// download is sent on to. Nothing here reaches Hugging Face, and the token is made up. Covered: the job made for a run
// (the token only in its secrets; flavor, time limit, labels, environment), its code packed and put in the repository
// (as a file and through LFS), its log followed into the run's log and its metrics, every stage of a job, Stop
// cancelling it, a job made whose answer never came taken instead of a second, a job Hugging Face no longer has, a Hub
// that cannot be reached (the run goes on), the price kept and the card's money line, what it sent back brought into
// its folder (the token not sent to the other host), refusals, Check, and the job's own program run with this
// computer's Python against the made-up Hub.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/experiments/hf-test.ts
//   DATA_DIR=/tmp/hydor-test-hf CUDA_VISIBLE_DEVICES= node dist/dev/hf-test.js
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { hostedCost, hostedCostWords, type RunRecord } from '../../shared/experiments.ts';
import type { ApprovalRequest } from '../../shared/types.ts';
import { HttpError } from '../auth.ts';
import { openDb } from '../db.ts';
import type { Deps, RunCtx } from '../features/types.ts';
import { budgetNow, giveBudget } from './budget.ts';
import { saveCluster } from './clusters.ts';
import { BOOT, flavors, forgetFlavors, HF, hfTiming, hfToken, jobBody, outputPlace, stageOf, uploadFiles, type BootConfig } from './hf.ts';
import { experiments } from './index.ts';
import { cleanJob, codeTaken, HF_FLAVOR_SAYS, HF_NIGHT, HF_RESUME, HF_SHARE, runAgain, stopRun, submit, tick, timing, useDeps } from './queue.ts';
import { getRun, getRunWithEvents, runFolder } from './records.ts';
import { experimentTools, SPAWN_NOTE } from './tools.ts';
import { setUsageReader } from './usage.ts';
import { setGpuReader } from './gpus.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
if (process.env.CUDA_VISIBLE_DEVICES !== '') {
  console.error('Run with CUDA_VISIBLE_DEVICES= (empty): these tests never use a GPU.');
  process.exit(2);
}

// No real token is ever read: the ones of the environment go, and the place's key is a made-up one.
for (const k of ['HF_TOKEN', 'HUGGING_FACE_HUB_TOKEN', 'HF_ENDPOINT']) delete process.env[k];
const KEY = 'HF_TEST_HYDOR';
const TOKEN = `hf_madeup${crypto.randomBytes(8).toString('hex')}`;
process.env[KEY] = TOKEN;

setGpuReader(async () => ({ gpus: [] }));
setUsageReader({ gpus: async () => [], apps: async () => [], processes: () => null, memory: () => null });
// Short, but not 0: each look wakes the queue, and a tick goes on while it is woken.
timing.cluster = 300;
hfTiming.callMs = 4000;
hfTiming.uploadMs = 8000;
hfTiming.idleMs = 150;
hfTiming.logMs = 3000;

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-hf-test-')));
const db = openDb(path.join(tmp, 'test.db'));
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- the made-up Hub ------------------------------------------------------------------------------------------------

interface Job {
  id: string;
  ns: string;
  stage: string;
  message?: string;
  startedAt?: string;
  finishedAt?: string;
  labels: Record<string, string>;
  flavor: string;
  logs: { timestamp: string; data: string }[];
}

const hub = {
  repos: new Map<string, Record<string, unknown>>(),
  /** "<repo>/<path>" → its bytes. */
  files: new Map<string, Buffer>(),
  lfs: new Map<string, Buffer>(),
  /** Paths the preupload says go through LFS. */
  lfsWhen: (p: string) => p.endsWith('.bin'),
  jobs: new Map<string, Job>(),
  made: [] as Record<string, unknown>[],
  cancels: [] as string[],
  /** Every request: what it was and the token it carried. */
  seen: [] as { method: string; url: string; auth?: string; host?: string }[],
  /** Answer nothing at all (the connection is cut). */
  down: false,
  /** Make the job, then cut the connection before answering. */
  dropCreateAnswer: false,
  /** A job that goes on keeps its log's stream open, as the Hub does (the client stops reading when it goes quiet). */
  keepOpen: false,
  n: 0,
};

const HARDWARE = [
  { name: 'cpu-basic', prettyName: 'CPU basic', cpu: '2 vCPU', ram: '16 GB', accelerator: null, unitCostUSD: 0.01 / 60, unitLabel: 'minute' },
  { name: 't4-small', prettyName: 'Nvidia T4 - small', cpu: '4 vCPU', ram: '15 GB', accelerator: { model: 'T4', quantity: '1', vram: '16 GB' }, unitCostUSD: 0.4 / 60, unitLabel: 'minute' },
  { name: 'a10g-small', prettyName: 'Nvidia A10G - small', cpu: '4 vCPU', ram: '15 GB', accelerator: { model: 'A10G', quantity: '1', vram: '24 GB' }, unitCostUSD: 1 / 60, unitLabel: 'minute' },
  { name: 'a10g-largex2', prettyName: '2x Nvidia A10G - large', cpu: '24 vCPU', ram: '92 GB', accelerator: { model: 'A10G', quantity: '2', vram: '48 GB' }, unitCostUSD: 5 / 60, unitLabel: 'minute' },
];

const body = (req: http.IncomingMessage) =>
  new Promise<Buffer>((resolve) => {
    const parts: Buffer[] = [];
    req.on('data', (c: Buffer) => parts.push(c));
    req.on('end', () => resolve(Buffer.concat(parts)));
  });
const send = (res: http.ServerResponse, status: number, v: unknown, headers: Record<string, string> = {}) => {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(v));
};
const jobView = (j: Job) => ({ id: j.id, status: { stage: j.stage, message: j.message ?? null }, createdAt: new Date().toISOString(), ...(j.startedAt ? { startedAt: j.startedAt } : {}), ...(j.finishedAt ? { finishedAt: j.finishedAt } : {}), flavor: j.flavor, labels: j.labels, owner: { name: j.ns } });

/** The host a download is sent on to: "localhost" where the Hub is "127.0.0.1", so another host to the client. */
const cdn = http.createServer((req, res) => {
  hub.seen.push({ method: req.method!, url: `cdn${req.url}`, auth: req.headers.authorization, host: req.headers.host });
  const key = decodeURIComponent(req.url!.slice('/blob/'.length));
  const data = hub.files.get(key);
  if (!data) return send(res, 404, { error: 'no such file' });
  res.writeHead(200, { 'content-type': 'application/octet-stream' });
  res.end(data);
});

let base = '';
let cdnBase = '';
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url!, base);
  const p = decodeURIComponent(url.pathname);
  hub.seen.push({ method: req.method!, url: req.url!, auth: req.headers.authorization });
  if (hub.down) return req.socket.destroy();
  const data = await body(req);
  // An upload's address takes no token: it is another place.
  if (p.startsWith('/lfs/') && req.method === 'PUT') {
    hub.lfs.set(p.slice(5), data);
    res.writeHead(200, { etag: '"e"' });
    return res.end();
  }
  if (p === '/api/jobs/hardware') return send(res, 200, HARDWARE);
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(res, 401, { error: 'Invalid credentials in Authorization header' });
  if (p === '/api/whoami-v2') return send(res, 200, { name: 'tester', orgs: [{ name: 'lab' }], auth: { accessToken: { role: 'write' } } });
  if (p === '/api/repos/create' && req.method === 'POST') {
    const b = JSON.parse(data.toString());
    const id = `${b.organization}/${b.name}`;
    if (hub.repos.has(id)) return send(res, 409, { error: 'You already created this dataset repo' });
    hub.repos.set(id, b);
    return send(res, 200, { url: `${base}/datasets/${id}` });
  }
  let m = /^\/api\/datasets\/([^/]+\/[^/]+)\/preupload\/main$/.exec(p);
  if (m) {
    const b = JSON.parse(data.toString()) as { files: { path: string }[] };
    return send(res, 200, { files: b.files.map((f) => ({ path: f.path, uploadMode: hub.lfsWhen(f.path) ? 'lfs' : 'regular' })) });
  }
  m = /^\/datasets\/([^/]+\/[^/]+)\.git\/info\/lfs\/objects\/batch$/.exec(p);
  if (m) {
    const b = JSON.parse(data.toString()) as { objects: { oid: string; size: number }[] };
    return send(res, 200, { objects: b.objects.map((o) => ({ ...o, actions: { upload: { href: `${base}/lfs/${o.oid}`, header: {} } } })) }, { 'content-type': 'application/vnd.git-lfs+json' });
  }
  m = /^\/api\/datasets\/([^/]+\/[^/]+)\/commit\/main$/.exec(p);
  if (m) {
    const repo = m[1];
    for (const line of data.toString().split('\n').filter(Boolean)) {
      const l = JSON.parse(line) as { key: string; value: { path: string; content?: string; oid?: string } };
      if (l.key === 'file') hub.files.set(`${repo}/${l.value.path}`, Buffer.from(l.value.content!, 'base64'));
      if (l.key === 'lfsFile') {
        const blob = hub.lfs.get(l.value.oid!);
        if (!blob) return send(res, 422, { error: `no LFS object ${l.value.oid}` });
        hub.files.set(`${repo}/${l.value.path}`, blob);
      }
    }
    return send(res, 200, { commitOid: 'abc' });
  }
  m = /^\/api\/datasets\/([^/]+\/[^/]+)\/tree\/main\/(.*)$/.exec(p);
  if (m) {
    const [, repo, dir] = m;
    const list = [...hub.files].filter(([k]) => k.startsWith(`${repo}/${dir}/`)).map(([k, v]) => ({ type: 'file', path: k.slice(repo.length + 1), size: v.length }));
    return list.length ? send(res, 200, list) : send(res, 404, { error: 'Entry not found' });
  }
  m = /^\/datasets\/([^/]+\/[^/]+)\/resolve\/main\/(.*)$/.exec(p);
  if (m) {
    if (!hub.files.has(`${m[1]}/${m[2]}`)) return send(res, 404, { error: 'Entry not found' });
    res.writeHead(302, { location: `${cdnBase}/blob/${encodeURIComponent(`${m[1]}/${m[2]}`)}` });
    return res.end();
  }
  m = /^\/api\/jobs\/([^/]+)$/.exec(p);
  if (m && req.method === 'POST') {
    const b = JSON.parse(data.toString()) as Record<string, any>;
    hub.made.push(b);
    const j: Job = { id: `job${++hub.n}`, ns: m[1], stage: 'SCHEDULING', labels: b.labels ?? {}, flavor: b.flavor, logs: [] };
    hub.jobs.set(j.id, j);
    if (hub.dropCreateAnswer) return req.socket.destroy();
    return send(res, 200, jobView(j));
  }
  if (m && req.method === 'GET') {
    const label = url.searchParams.get('label');
    const [k, v] = (label ?? '').split('=');
    return send(
      res,
      200,
      [...hub.jobs.values()].filter((j) => j.ns === m![1] && (!label || j.labels[k] === v)).map(jobView),
    );
  }
  m = /^\/api\/jobs\/([^/]+)\/([^/]+)(\/logs|\/cancel)?$/.exec(p);
  if (m) {
    const j = hub.jobs.get(m[2]);
    if (!j || j.ns !== m[1]) return send(res, 404, { error: 'Job not found' });
    if (m[3] === '/cancel') {
      hub.cancels.push(j.id);
      j.stage = 'CANCELED';
      j.finishedAt = new Date().toISOString();
      return send(res, 200, {});
    }
    if (m[3] === '/logs') {
      res.writeHead(200, { 'content-type': 'text/event-stream', date: new Date().toUTCString() });
      for (const l of j.logs) res.write(`data: ${JSON.stringify(l)}\n\n`);
      // A job that goes on keeps its stream open, as the Hub does.
      if (hub.keepOpen && ['SCHEDULING', 'RUNNING'].includes(j.stage)) {
        const t = setTimeout(() => res.end(), 5000);
        res.on('close', () => clearTimeout(t));
        return;
      }
      return res.end();
    }
    return send(res, 200, jobView(j));
  }
  send(res, 404, { error: `nothing at ${req.method} ${p}` });
});
server.listen(0, '127.0.0.1');
cdn.listen(0, '127.0.0.1');
await Promise.all([new Promise((r) => server.once('listening', r)), new Promise((r) => cdn.once('listening', r))]);
base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
cdnBase = `http://localhost:${(cdn.address() as AddressInfo).port}`;
// The Hub's address is the server's (HF_ENDPOINT), so its token may come from the environment.
process.env.HF_ENDPOINT = base;

/** A line of a job's log now. */
const say = (j: Job, ...lines: string[]) => {
  for (const data of lines) j.logs.push({ timestamp: new Date().toISOString(), data });
};
const jobOf = (r: RunRecord | string) => hub.jobs.get(getRun(db, typeof r === 'string' ? r : r.id)!.hf!.job!)!;

// ---- the app ---------------------------------------------------------------------------------------------------------

class Sessions extends EventEmitter {
  answer: string | null = 'accept';
  cards: ApprovalRequest[] = [];
  summary(key: string) {
    return key.startsWith('claude:') ? ({ key, title: key, queue: undefined, live: null } as any) : null;
  }
  inbox() {
    return [];
  }
  async deliverOrQueue() {}
  adapterByRun() {
    return {
      state: { mode: 'default' },
      ask: async (card: ApprovalRequest) => {
        this.cards.push(card);
        return this.answer ? { decision: this.answer } : null;
      },
    };
  }
}
const sessions = new Sessions();
const app = Fastify();
app.setErrorHandler((err: Error, _req, reply) => {
  reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message });
});
const deps = { app, db, sessions: sessions as any, scheduler: null as any, models: null as any, broadcast: () => {}, toSubscribers: () => {}, publicBase: () => 'http://test.local' } as Deps;
experiments.routes!(deps);
useDeps(deps);
await app.ready();

const place = saveCluster(db, { name: 'HF', kind: 'hf', namespace: 'tester', tokenKey: KEY, flavor: 'cpu-basic' });
assert.equal(place.id, 'hf');

async function until(fn: () => boolean, what = 'it', ms = 20_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await tick();
    if (fn()) return;
    await sleep(60);
  }
  assert.fail(`timed out waiting for ${what}: ${JSON.stringify(getRun(db, lastId) ?? {})}`);
}
let lastId = '';
/** One look of the queue once the next poll is due. */
const poll = async () => {
  await sleep(timing.cluster + 30);
  await tick();
};
const statusOf = (id: string) => getRun(db, id)!.status;

const gitIn =
  (dir: string) =>
  (...a: string[]) =>
    execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=T', ...a], { cwd: dir, stdio: 'pipe' }).toString();
/** A git repository with a training script and a subfolder, committed. */
function project(name: string): string {
  const dir = path.join(tmp, name);
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'train.sh'), 'echo step=1 loss=0.5\n');
  fs.writeFileSync(path.join(dir, 'README.md'), 'a project\n');
  const git = gitIn(dir);
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'init');
  return dir;
}
const proj = project('proj');

/** A run sent to the made-up Hub: queued, its code taken, then followed until its job is made. */
async function sent(more: Record<string, unknown> = {}): Promise<RunRecord> {
  const r = await submit(deps, await cleanJob(db, { command: 'bash train.sh', cwd: path.join(proj, 'src'), where: 'hf:hf', hours: 2, ...more }), {});
  lastId = r.id;
  await codeTaken(r.id);
  await until(() => !!getRun(db, r.id)?.hf?.job, 'its job to be made');
  return getRun(db, r.id)!;
}
/** The run's events in a line each. */
const eventsOf = (id: string) => (getRunWithEvents(db, id)!.events ?? []).map((e) => e.text);
/** Nothing kept of a run, nor said of it, holds the token. */
const noToken = (id: string) => {
  const all = JSON.stringify(getRunWithEvents(db, id));
  assert.ok(!all.includes(TOKEN), 'the token is in the run’s record or events');
  const folder = runFolder(id);
  for (const f of fs.existsSync(folder) ? fs.readdirSync(folder, { recursive: true }) : []) {
    const at = path.join(folder, String(f));
    if (fs.statSync(at).isFile()) assert.ok(!fs.readFileSync(at).includes(TOKEN), `the token is in ${f}`);
  }
};

// ---- tests -----------------------------------------------------------------------------------------------------------

test('a run goes as one job: its code in the repository, the token only in the job’s secrets', async () => {
  const r = await sent({ seed: 7, env: { FOO: 'bar', HF_TOKEN: 'not-this' }, name: 'First run', metricsFile: '$HYDOR_RUN_DIR/m.jsonl' });
  // The repository: made once, a private dataset.
  assert.deepEqual(hub.repos.get('tester/hydor-runs'), { name: 'hydor-runs', organization: 'tester', type: 'dataset', private: true });
  const pack = hub.files.get(`tester/hydor-runs/runs/${r.id}/code.tar.gz`);
  assert.ok(pack, 'its code is in the repository');
  const out = path.join(tmp, 'unpacked');
  fs.mkdirSync(out);
  fs.writeFileSync(path.join(tmp, 'code.tar.gz'), pack);
  execFileSync('tar', ['-xzf', path.join(tmp, 'code.tar.gz'), '-C', out]);
  assert.equal(fs.readFileSync(path.join(out, 'src', 'train.sh'), 'utf8'), 'echo step=1 loss=0.5\n');
  assert.ok(!fs.existsSync(path.join(out, '.git')), 'no .git goes');
  // The job.
  assert.equal(hub.made.length, 1);
  const b = hub.made[0] as Record<string, any>;
  assert.deepEqual(b.secrets, { HF_TOKEN: TOKEN });
  const rest = JSON.stringify({ ...b, secrets: undefined });
  assert.ok(!rest.includes(TOKEN), 'the token is only in the secrets');
  assert.equal(b.environment.HF_TOKEN, undefined, 'the run’s own HF_TOKEN is not sent as a plain variable');
  assert.equal(b.flavor, 'cpu-basic');
  assert.equal(b.timeoutSeconds, 7200);
  assert.equal(b.dockerImage, HF.image);
  assert.deepEqual(b.labels, { hydor: r.id, name: 'hydor-first-run' });
  assert.deepEqual(b.command.slice(0, 2), ['sh', '-c']);
  assert.equal(b.environment.HYDOR_RUN, r.id);
  assert.equal(b.environment.HYDOR_SEED, '7');
  assert.equal(b.environment.FOO, 'bar');
  assert.equal(b.environment.HYDOR_RUN_DIR, '/tmp/hydor/run');
  assert.equal(b.environment.HYDOR_BOOT, BOOT);
  const job = JSON.parse(b.environment.HYDOR_JOB) as BootConfig;
  assert.equal(job.command, 'bash train.sh');
  assert.equal(job.sub, 'src');
  assert.equal(job.limit, 7200);
  assert.equal(job.repo, 'tester/hydor-runs');
  assert.equal(job.endpoint, base);
  assert.equal(job.metrics, '$HYDOR_RUN_DIR/m.jsonl');
  // What the run says.
  const now = getRun(db, r.id)!;
  assert.equal(now.status, 'waiting');
  assert.equal(now.why, 'Hugging Face is getting cpu-basic ready');
  assert.equal(now.hf!.flavor, 'cpu-basic');
  assert.equal(now.hf!.perHour, 0.01, 'its price is kept when it is sent');
  assert.equal(now.hf!.url, `${base}/jobs/tester/${now.hf!.job}`);
  assert.ok(eventsOf(r.id).some((t) => t === `Sent to Hugging Face Jobs as job ${now.hf!.job} (cpu-basic, $0.01 an hour)`));
  assert.ok(eventsOf(r.id).some((t) => /^Its code went to tester\/hydor-runs \(runs\/\w+\/code\.tar\.gz, /.test(t)));
  assert.ok(!fs.existsSync(path.join(runFolder(r.id), 'code.tar.gz')), 'the pack is not kept here');
  noToken(r.id);
});

test('its log follows into the run’s log and metrics; RUNNING runs it from the job’s start', async () => {
  const r = getRun(db, lastId)!;
  const j = jobOf(r);
  hub.keepOpen = true;
  const began = new Date(Date.now() - 90_000).toISOString();
  j.stage = 'RUNNING';
  j.startedAt = began;
  say(j, '===== Job started at 2026-12-08 10:00:00 =====', '@@hydor fetched 1234', 'step=1 loss=0.9', 'step=2 loss=0.5');
  await until(() => getRun(db, r.id)!.metrics?.last?.loss === 0.5, 'its metrics');
  let now = getRun(db, r.id)!;
  assert.equal(now.status, 'running');
  assert.equal(now.startedAt, Date.parse(began), 'it started when its job did');
  assert.ok(!now.why);
  const log = () => fs.readFileSync(path.join(runFolder(r.id), 'log.txt'), 'utf8');
  assert.equal(log(), 'step=1 loss=0.9\nstep=2 loss=0.5\n', 'the job’s own lines and the program’s marks are not in it');
  say(j, 'step=3 loss=0.25');
  await until(() => getRun(db, r.id)!.metrics?.last?.loss === 0.25, 'the next line');
  assert.equal(log(), 'step=1 loss=0.9\nstep=2 loss=0.5\nstep=3 loss=0.25\n', 'each line once');
  hub.keepOpen = false;
  now = getRun(db, r.id)!;
  assert.equal(now.hf!.logLines, 5);
  // About $0.01 an hour, for a minute and a half so far.
  assert.equal(hostedCostWords(now), 'About $0.01 an hour · under $0.01 so far');
});

test('it ends as its job does, and what it sent back comes into its folder', async () => {
  const r = getRun(db, lastId)!;
  const j = jobOf(r);
  const out = `tester/hydor-runs/runs/${r.id}/out`;
  hub.files.set(`${out}/scores.jsonl`, Buffer.from('{"id":"a","acc":1}\n{"id":"b","acc":0}\n'));
  hub.files.set(`${out}/preds/test.txt`, Buffer.from('a\nb\n'));
  hub.files.set(`${out}/log.txt`, Buffer.from('the run’s own log.txt'));
  hub.files.set(`${out}/.hydor/metrics`, Buffer.from('{"step":4,"acc":0.75}\n'));
  say(j, 'done', '@@hydor exit 0', '@@hydor outputs 4');
  j.stage = 'COMPLETED';
  j.finishedAt = new Date(Date.now() - 1000).toISOString();
  await until(() => statusOf(r.id) === 'done', 'it to end');
  const now = getRun(db, r.id)!;
  assert.equal(now.exitCode, 0);
  assert.equal(now.endedAt, Date.parse(j.finishedAt));
  const folder = runFolder(r.id);
  assert.equal(fs.readFileSync(path.join(folder, 'scores.jsonl'), 'utf8'), '{"id":"a","acc":1}\n{"id":"b","acc":0}\n');
  assert.equal(fs.readFileSync(path.join(folder, 'preds', 'test.txt'), 'utf8'), 'a\nb\n');
  assert.equal(fs.readFileSync(path.join(folder, 'out', 'log.txt'), 'utf8'), 'the run’s own log.txt', 'a name of the app’s own goes under out/');
  assert.ok(fs.readFileSync(path.join(folder, 'log.txt'), 'utf8').endsWith('step=3 loss=0.25\ndone\n'));
  assert.equal(now.scores, true, 'its scores are kept as a run here keeps them');
  assert.equal(now.metrics?.last?.acc, 0.75, 'its metrics file is read');
  assert.equal(now.hf!.outputs, 4);
  assert.equal(now.hf!.marks?.exit, 0);
  // The downloads went on to the other host without the token.
  const there = hub.seen.filter((s) => s.url.startsWith('cdn/blob/'));
  assert.ok(there.length >= 4);
  assert.ok(there.every((s) => !s.auth), 'the token went to another host');
  // Its cost: its price for the time it ran.
  const cost = hostedCost(now)!;
  assert.ok(Math.abs(cost - (0.01 * (now.endedAt! - now.startedAt!)) / 3_600_000) < 1e-9);
  assert.equal(hostedCostWords(now), 'Under $0.01');
  noToken(r.id);
});

test('a failed job: its exit code, its setup, Hugging Face’s own error (its code through LFS)', async () => {
  hub.lfsWhen = (p) => p.endsWith('.bin') || p.endsWith('.tar.gz');
  const a = await sent();
  const pack = hub.files.get(`tester/hydor-runs/runs/${a.id}/code.tar.gz`);
  assert.ok(pack && hub.lfs.has(crypto.createHash('sha256').update(pack).digest('hex')), 'its code went through LFS');
  assert.ok(hub.seen.some((s) => s.method === 'PUT' && s.url.startsWith('/lfs/') && !s.auth));
  say(jobOf(a), 'Traceback (most recent call last):', 'ValueError: bad', '@@hydor exit 3');
  Object.assign(jobOf(a), { stage: 'ERROR', message: 'Job failed with exit code: 3', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString() });
  await until(() => statusOf(a.id) === 'failed', 'it to fail');
  assert.equal(getRun(db, a.id)!.exitCode, 3);
  const b = await sent();
  say(jobOf(b), 'pip: no such package', '@@hydor setup 2', '@@hydor exit 2');
  Object.assign(jobOf(b), { stage: 'ERROR', message: 'Job failed with exit code: 2', finishedAt: new Date().toISOString() });
  await until(() => statusOf(b.id) === 'failed', 'it to fail');
  assert.equal(getRun(db, b.id)!.exitCode, 2);
  assert.match(getRun(db, b.id)!.why ?? '', /^Its setup ended with exit code 2/);
  const c = await sent();
  Object.assign(jobOf(c), { stage: 'ERROR', message: 'OOMKilled', finishedAt: new Date().toISOString() });
  await until(() => statusOf(c.id) === 'failed', 'it to fail');
  assert.equal(getRun(db, c.id)!.exitCode, 1);
  assert.equal(getRun(db, c.id)!.why, 'Hugging Face ended it with an error: OOMKilled');
  // Its time limit: said by the program, or by Hugging Face.
  const d = await sent();
  say(jobOf(d), '@@hydor limit', '@@hydor exit 130');
  Object.assign(jobOf(d), { stage: 'COMPLETED', finishedAt: new Date().toISOString() });
  await until(() => statusOf(d.id) === 'stopped', 'it to stop');
  assert.equal(getRun(db, d.id)!.why, 'It reached its time limit of 2 h');
});

test('Stop cancels its job; one cancelled there is said so; one Hugging Face no longer has is lost', async () => {
  const a = await sent();
  await stopRun(deps, a.id, 'Stopped by you');
  assert.deepEqual(hub.cancels, [getRun(db, a.id)!.hf!.job]);
  await until(() => statusOf(a.id) === 'stopped', 'it to stop');
  assert.equal(getRun(db, a.id)!.why, 'Stopped by you');
  const b = await sent();
  Object.assign(jobOf(b), { stage: 'CANCELED', finishedAt: new Date().toISOString() });
  await until(() => statusOf(b.id) === 'stopped', 'it to stop');
  assert.equal(getRun(db, b.id)!.why, 'It was cancelled on Hugging Face, not from here');
  // Gone: asked twice before it is given up.
  const c = await sent();
  hub.jobs.delete(getRun(db, c.id)!.hf!.job!);
  await poll();
  assert.equal(statusOf(c.id), 'waiting');
  assert.match(getRun(db, c.id)!.why ?? '', /no such job: it is asked again/);
  await until(() => statusOf(c.id) === 'lost', 'it to be lost');
  assert.match(getRun(db, c.id)!.why ?? '', /^Hugging Face no longer has its job \(job\d+\)/);
  // A run that has not been sent yet stops at once.
  hub.down = true;
  const r = await submit(deps, await cleanJob(db, { command: 'bash train.sh', cwd: proj, where: 'hf:hf', hours: 1 }), {});
  await codeTaken(r.id);
  await poll();
  await stopRun(deps, r.id);
  hub.down = false;
  assert.equal(statusOf(r.id), 'stopped');
  await poll();
  assert.ok(!hub.made.some((m) => (m.labels as Record<string, string>).hydor === r.id), 'no job is made for it');
});

test('a Hub that cannot be reached never ends a run', async () => {
  const r = await sent();
  Object.assign(jobOf(r), { stage: 'RUNNING', startedAt: new Date().toISOString() });
  await until(() => statusOf(r.id) === 'running', 'it to run');
  hub.down = true;
  for (let i = 0; i < 4; i++) {
    await poll();
  }
  assert.equal(statusOf(r.id), 'running');
  assert.match(getRun(db, r.id)!.why ?? '', /^Could not reach Hugging Face just now/);
  hub.down = false;
  await until(() => !getRun(db, r.id)!.why, 'it to be followed again');
  assert.equal(statusOf(r.id), 'running');
  await stopRun(deps, r.id);
  await until(() => statusOf(r.id) === 'stopped', 'it to stop');
});

test('a job whose answer never came is found, not made twice; sending waits while the Hub is away', async () => {
  const made = hub.made.length;
  hub.dropCreateAnswer = true;
  const r = await submit(deps, await cleanJob(db, { command: 'bash train.sh', cwd: proj, where: 'hf:hf', hours: 1 }), {});
  lastId = r.id;
  await codeTaken(r.id);
  await until(() => hub.made.length === made + 1, 'its job to be made');
  assert.equal(statusOf(r.id), 'waiting');
  assert.match(getRun(db, r.id)!.why ?? '', /did not answer when its job was made/);
  hub.dropCreateAnswer = false;
  await until(() => !!getRun(db, r.id)!.hf?.job, 'its job to be found');
  assert.equal(hub.made.length, made + 1, 'no second job');
  assert.equal(getRun(db, r.id)!.hf!.job, `job${hub.n}`);
  await stopRun(deps, r.id);
  await until(() => statusOf(r.id) === 'stopped', 'it to stop');
  // Away before it is sent: it waits, and is sent once the Hub is back.
  hub.down = true;
  const s = await submit(deps, await cleanJob(db, { command: 'bash train.sh', cwd: proj, where: 'hf:hf', hours: 1 }), {});
  await codeTaken(s.id);
  await poll();
  assert.equal(statusOf(s.id), 'waiting');
  assert.match(getRun(db, s.id)!.why ?? '', /could not reach Hugging Face just now/);
  hub.down = false;
  await until(() => !!getRun(db, s.id)!.hf?.job, 'it to be sent');
  await stopRun(deps, s.id);
});

test('what a run there cannot do is refused in plain words', async () => {
  const job = (b: Record<string, unknown>) => cleanJob(db, { command: 'bash train.sh', cwd: proj, where: 'hf:hf', ...b });
  await assert.rejects(job({ when: 'night' }), (e: Error) => e.message === HF_NIGHT);
  await assert.rejects(job({ resume: 'python train.py --resume last.pt' }), (e: Error) => e.message === HF_RESUME);
  await assert.rejects(job({ gpuMemGb: 10 }), (e: Error) => e.message === HF_SHARE);
  await assert.rejects(job({ cpus: 4 }), (e: Error) => e.message === HF_FLAVOR_SAYS);
  await assert.rejects(job({ gpus: 1 }), /cpu-basic has none: give a GPU flavor/);
  await assert.rejects(job({ gpus: 2, flavor: 'a10g-small' }), /a10g-small has 1/);
  await assert.rejects(job({ flavor: 'A10G small' }), /The flavor is one word/);
  await assert.rejects(cleanJob(db, { command: 'x', cwd: proj, flavor: 't4-small' }), /flavor is for a run on Hugging Face Jobs/);
  await assert.rejects(job({ cwd: tmp }), /is not in one: run git init/);
  await assert.rejects(cleanJob(db, { command: 'x', cwd: proj, where: 'hf:nope' }), /There is no Hugging Face Jobs place "nope"/);
  // GPUs follow the flavor; "c:<id>" of the place is the same place.
  assert.equal((await job({ flavor: 'a10g-largex2' })).gpus, 2);
  assert.equal((await job({})).gpus, 0);
  assert.equal((await cleanJob(db, { command: 'x', cwd: proj, where: 'c:hf' })).where, 'hf:hf');
});

test('Run again elsewhere leaves behind what only its place took', async () => {
  const r = await sent({ flavor: 't4-small' });
  await stopRun(deps, r.id);
  await until(() => statusOf(r.id) === 'stopped', 'it to stop');
  // (Tonight, so that it waits rather than runs here.)
  const here = await runAgain(deps, r.id, { where: 'local', gpus: 0, when: 'night' });
  assert.equal(here.flavor, undefined);
  await stopRun(deps, here.id);
  const back = await runAgain(deps, here.id, { where: 'hf:hf', flavor: 'a10g-small' });
  assert.equal(back.gpus, 1, 'its GPUs are its flavor’s');
  assert.equal(back.when, undefined, 'it does not wait for the night there');
  await stopRun(deps, back.id);
});

test('Check: the token, the namespace and the flavors with their prices', async () => {
  const check = async (b: Record<string, unknown>) => (await app.inject({ method: 'POST', url: '/api/experiments/clusters/check', payload: b })).json();
  const ok = await check({ id: 'hf' });
  assert.equal(ok.ok, true);
  assert.match(ok.text, /^The token works: tester \(write\), running jobs as tester\. Flavors: cpu-basic \(2 vCPU · 16 GB\) \$0\.01\/h, t4-small \(1x T4 \(16 GB\)\) \$0\.40\/h/);
  assert.deepEqual(ok.namespaces, ['tester', 'lab']);
  assert.equal(ok.flavors.find((f: { name: string }) => f.name === 'a10g-small').perHour, 1);
  assert.ok(!JSON.stringify(ok).includes(TOKEN));
  const other = await check({ kind: 'hf', namespace: 'someone', tokenKey: KEY });
  assert.equal(other.ok, false);
  assert.match(other.text, /not someone nor a member of it/);
  const none = await check({ kind: 'hf', namespace: 'tester', tokenKey: 'HF_NOT_THERE' });
  assert.equal(none.ok, false);
  assert.match(none.text, /^There is no key named HF_NOT_THERE in the vault that may go to 127\.0\.0\.1/);
  const bad = await app.inject({ method: 'POST', url: '/api/experiments/clusters/check', payload: { kind: 'hf', tokenKey: 'lower case' } });
  assert.equal(bad.statusCode, 400);
  const fl = (await app.inject({ method: 'GET', url: '/api/experiments/clusters/hf/flavors' })).json();
  assert.equal(fl.flavor, 'cpu-basic');
  assert.equal(fl.flavors.length, HARDWARE.length);
});

test('a token goes only where it may: never the environment’s to a place’s own address, nor another key of it', () => {
  assert.equal(hfToken(db, place), TOKEN);
  assert.equal(hfToken(db, { ...place, endpoint: 'https://hub.example.org' }), null, 'a place’s own address gets no key from the environment');
  process.env.SOME_OTHER_SECRET = 'secret';
  assert.equal(hfToken(db, { ...place, tokenKey: 'SOME_OTHER_SECRET' }), null, 'only a Hugging Face name is read from the environment');
  delete process.env.SOME_OTHER_SECRET;
  assert.throws(() => saveCluster(db, { name: 'X', kind: 'hf', namespace: 'tester', endpoint: 'http://hub.example.org' }), /The address is the Hub’s/);
  const b = jobBody({ run: { id: 'r1', name: 'n' }, place, flavor: 'cpu-basic', token: TOKEN, boot: { endpoint: base, repo: 'a/b', run: 'r1', root: '/tmp/hydor', sub: '', setup: '', command: 'x', grace: 30, outFile: 1, outAll: 1, outFiles: 1 }, env: { HF_TOKEN: 'x', A: 'b' } });
  assert.equal(b.timeoutSeconds, HF.noLimitSeconds, 'a run without a time limit still has one there');
  assert.ok(!JSON.stringify({ ...b, secrets: undefined }).includes(TOKEN));
});

test('stages, and where what comes back goes', () => {
  assert.deepEqual(
    ['SCHEDULING', 'RUNNING', 'COMPLETED', 'ERROR', 'CANCELED', 'DELETED', 'WHATEVER', undefined].map(stageOf),
    ['waiting', 'running', 'done', 'failed', 'cancelled', 'deleted', 'unknown', 'unknown'],
  );
  assert.equal(outputPlace('/f', 'a/b.txt'), '/f/a/b.txt');
  assert.equal(outputPlace('/f', 'exit'), '/f/out/exit');
  assert.equal(outputPlace('/f', '../x'), null);
  assert.equal(outputPlace('/f', 'a//b'), null);
});

test('an agent’s card says the money, and its answer the price; a budget of GPU hours never covers it', async () => {
  forgetFlavors();
  const ctx = { runId: 'r-ask', key: 'claude:money', agent: 'claude', cwd: proj, deps } as RunCtx;
  const t = experimentTools(ctx).find((x) => x.name === 'experiment_run')!;
  const props = (t.inputSchema as { properties: Record<string, { description: string }> }).properties;
  assert.match(props.where.description, /Hugging Face Jobs: "hf:hf" \(HF, as tester, flavor cpu-basic unless the run gives one\)/);
  assert.match(props.flavor.description, /^On Hugging Face Jobs only/);
  assert.match(props.hours.description, /Always give it for a run on Hugging Face Jobs/);
  assert.match(t.description, /A run on Hugging Face Jobs \(where "hf:<id>"/);
  assert.match(SPAWN_NOTE, /Hugging Face Jobs is paid by the hour.*only when they asked, always with hours/);
  giveBudget(db, ctx.key, 1000, 'a plan');
  sessions.answer = 'deny';
  let out = await t.run({ command: 'bash train.sh', cwd: path.join(proj, 'src'), where: 'hf:hf', flavor: 'a10g-small', hours: 2 }, ctx);
  assert.ok(typeof out !== 'string' && out.isError, 'denied');
  let card = sessions.cards.at(-1)!;
  assert.equal(card.title, 'Run a job on Hugging Face Jobs (a10g-small)');
  assert.ok(card.detail!.split('\n').includes('# At most $2.00 (2 h on a10g-small at $1.00 an hour)'), card.detail);
  out = await t.run({ command: 'bash train.sh', cwd: path.join(proj, 'src'), where: 'hf:hf', flavor: 'a10g-small' }, ctx);
  card = sessions.cards.at(-1)!;
  assert.ok(card.detail!.split('\n').includes('# No time limit: about $1.00 an hour until it ends'), card.detail);
  // Allowed: it is sent, and the answer gives its price, not GPU hours.
  sessions.answer = 'accept';
  const ticking = setInterval(() => void tick(), 50);
  try {
    out = await t.run({ command: 'bash train.sh', cwd: path.join(proj, 'src'), where: 'hf:hf', flavor: 'a10g-small', hours: 2 }, ctx);
  } finally {
    clearInterval(ticking);
  }
  const a = JSON.parse(typeof out === 'string' ? out : out.text);
  assert.deepEqual(a.price, { flavor: 'a10g-small', perHour: 1, atMost: 2 });
  assert.equal(a.gpuHours, undefined);
  assert.equal(a.status, 'waiting');
  assert.equal(getRun(db, a.id)!.hf!.perHour, 1);
  // Not counted against the session's budget of GPU hours.
  assert.equal(budgetNow(db, ctx.key)!.reserved, 0);
  // A sweep: the money of all its runs.
  sessions.answer = 'deny';
  const sweep = experimentTools(ctx).find((x) => x.name === 'experiment_sweep')!;
  await sweep.run({ command: 'bash train.sh --lr {lr}', params: { lr: [1, 2, 3] }, group: 'g', cwd: path.join(proj, 'src'), where: 'hf:hf', flavor: 't4-small', hours: 0.5 }, ctx);
  card = sessions.cards.at(-1)!;
  assert.equal(card.title, 'Start a sweep of 3 runs on Hugging Face Jobs (t4-small)');
  assert.ok(card.detail!.split('\n').includes('# At most $0.60 (3 runs × 0.5 h on t4-small at $0.40 an hour)'), card.detail);
  // Hugging Face away: the card says the price is not known.
  forgetFlavors();
  hub.down = true;
  await t.run({ command: 'bash train.sh', cwd: path.join(proj, 'src'), where: 'hf:hf', hours: 1 }, ctx);
  hub.down = false;
  card = sessions.cards.at(-1)!;
  assert.ok(card.detail!.includes('# Price not known: Hugging Face did not say what cpu-basic costs just now (at most 1 h)'), card.detail);
  await stopRun(deps, a.id);
  await until(() => statusOf(a.id) === 'stopped', 'it to stop');
});

// ---- the job's own program, with this computer's Python --------------------------------------------------------------

const python = ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)']).status === 0);

/** Runs the program as a job would, against the made-up Hub: its output, and its exit code. */
async function boot(c: Partial<BootConfig> & { command: string; run: string }, env: Record<string, string> = {}) {
  const root = fs.mkdtempSync(path.join(tmp, 'job-'));
  const cfg: BootConfig = { endpoint: base, repo: 'tester/hydor-runs', root, sub: 'src', setup: 'echo setting up', grace: 2, outFile: HF.outFile, outAll: HF.outAll, outFiles: HF.outFiles, ...c };
  const p = (await import('node:child_process')).spawn(python!, ['-I', '-u', '-c', BOOT], { env: { PATH: process.env.PATH!, HF_TOKEN: TOKEN, HYDOR_JOB: JSON.stringify(cfg), ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  p.stdout.on('data', (b: Buffer) => (out += b.toString()));
  p.stderr.on('data', (b: Buffer) => (out += b.toString()));
  const code = await new Promise<number | null>((r) => p.on('close', r));
  return { out, code, root };
}

/** A run's code as the app packs it, put where the program fetches it. */
async function codeFor(run: string) {
  const dir = fs.mkdtempSync(path.join(tmp, 'code-'));
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src', 'train.sh'), 'echo "step=1 loss=0.5"\necho "{\\"id\\":\\"a\\",\\"acc\\":1}" > "$HYDOR_RUN_DIR/scores.jsonl"\nhead -c 2000 /dev/zero > "$HYDOR_RUN_DIR/model.bin"\nmkdir -p "$HYDOR_RUN_DIR/sub"\necho hi > "$HYDOR_RUN_DIR/sub/x.txt"\necho "{\\"acc\\":0.5}" > m.jsonl\nexit 3\n');
  const pack = path.join(tmp, `${run}.tar.gz`);
  execFileSync('tar', ['-czf', pack, '-C', dir, '.']);
  await uploadFiles(base, TOKEN, 'tester/hydor-runs', [{ path: `runs/${run}/code.tar.gz`, data: fs.readFileSync(pack) }], 'code');
}

test('the job’s program: fetches its code, runs setup and command, sends back its folder (LFS too), ends with its code', async () => {
  if (!python) return console.log('    (no Python 3.8+ here: the program is not run)');
  await codeFor('boot1');
  const { out, code } = await boot({ run: 'boot1', command: 'bash train.sh', metrics: 'm.jsonl' });
  assert.equal(code, 3, out);
  const lines = out.split('\n');
  assert.ok(lines.some((l) => /^@@hydor fetched \d+$/.test(l)), out);
  assert.ok(lines.includes('setting up'));
  assert.ok(lines.includes('step=1 loss=0.5'));
  assert.ok(lines.includes('@@hydor exit 3'));
  assert.ok(lines.includes('@@hydor outputs 4'), out);
  const back = (f: string) => hub.files.get(`tester/hydor-runs/runs/boot1/out/${f}`)?.toString();
  assert.equal(back('scores.jsonl'), '{"id":"a","acc":1}\n');
  assert.equal(back('sub/x.txt'), 'hi\n');
  assert.equal(back('.hydor/metrics'), '{"acc":0.5}\n');
  assert.equal(hub.files.get('tester/hydor-runs/runs/boot1/out/model.bin')?.length, 2000, 'a large file goes through LFS');
  assert.ok(!out.includes(TOKEN));
  // The token went to the Hub only: never to LFS's address, nor to the other host a download went on to.
  for (const s of hub.seen) if (s.url.startsWith('/lfs/') || s.url.startsWith('cdn/')) assert.ok(!s.auth, `${s.method} ${s.url} got the token`);
});

test('the job’s program: warned with Ctrl-C before the time limit, and what it wrote still goes back', async () => {
  if (!python) return;
  await codeFor('boot2');
  const j: Job = { id: 'jboot', ns: 'tester', stage: 'RUNNING', startedAt: new Date().toISOString(), labels: {}, flavor: 'cpu-basic', logs: [] };
  hub.jobs.set(j.id, j);
  const began = Date.now();
  const { out, code } = await boot(
    { run: 'boot2', command: 'trap \'echo saved > "$HYDOR_RUN_DIR/ckpt.txt"; exit 0\' INT; while true; do sleep 0.2; done', limit: 45, setup: '' },
    { HF_JOB_OWNER: 'tester', HF_JOB_ID: 'jboot' },
  );
  assert.ok(Date.now() - began < 15_000, 'it did not wait for its command');
  assert.ok(out.split('\n').includes('@@hydor limit'), out);
  assert.equal(code, 0, out);
  assert.equal(hub.files.get('tester/hydor-runs/runs/boot2/out/ckpt.txt')?.toString(), 'saved\n');
  // A setup that fails says so and runs nothing.
  const failed = await boot({ run: 'boot2', command: 'echo never', setup: 'exit 4' });
  assert.equal(failed.code, 4);
  assert.ok(failed.out.split('\n').includes('@@hydor setup 4'));
  assert.ok(!failed.out.split('\n').includes('never'));
  // Code that is not there: it says why.
  const none = await boot({ run: 'nothing', command: 'echo never' });
  assert.equal(none.code, 1);
  assert.match(none.out, /@@hydor error its code could not be fetched: /);
});

test('the price of a flavor, from the hardware list', async () => {
  forgetFlavors();
  const list = await flavors(base, TOKEN);
  assert.deepEqual(
    list.map((f) => [f.name, f.gpus, f.perHour, f.what]),
    [
      ['cpu-basic', 0, 0.01, '2 vCPU · 16 GB'],
      ['t4-small', 1, 0.4, '1x T4 (16 GB)'],
      ['a10g-small', 1, 1, '1x A10G (24 GB)'],
      ['a10g-largex2', 2, 5, '2x A10G (48 GB)'],
    ],
  );
  // A run that ended without a recorded price has no cost to show, and one that has not started costs nothing yet.
  assert.equal(hostedCost({ hf: { namespace: 'x', flavor: 'y' } } as RunRecord), null);
  assert.equal(hostedCost({ hf: { namespace: 'x', flavor: 'y', perHour: 1 } } as RunRecord), 0);
});

// ---- run them ----------------------------------------------------------------------------------------------------------

let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${(e as Error).stack ?? e}`);
  }
}
server.close();
cdn.close();
server.closeAllConnections();
cdn.closeAllConnections();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
