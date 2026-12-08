// Hugging Face Jobs as a place runs go (kind "hf" among Where runs go's places, named "hf:<id>" by runs). Everything
// goes through the Hub's HTTP API with a token from the vault (its name is the place's; HF_TOKEN unless said), never
// with a program installed here: the run's code, packed as a run on this computer would run it (code.ts), goes to a
// private dataset repository of the place's as runs/<run>/code.tar.gz; a job is made there (its image, its flavor, the
// run's variables, the token only as the job's secret, a timeout from the run's hours) whose command is a small Python
// program (standard library only) that fetches and unpacks the code, runs the place's setup and the run's command, and
// sends back what the run wrote in its folder ($HYDOR_RUN_DIR) to runs/<run>/out/, which comes into the run's folder
// here when it ends. The queue follows it as a cluster's run (queue.ts): its stage from the job's own record, its log
// read as it grows, Cancel to stop it.
//
// The Jobs API, as huggingface_hub uses it (hf_api.py, _jobs_api.py): POST /api/jobs/<namespace> makes a job (body:
// command, arguments, environment, secrets, flavor, timeoutSeconds, labels, dockerImage) and answers with its record;
// GET /api/jobs/<namespace>/<id> is that record (status.stage: SCHEDULING, RUNNING, COMPLETED, ERROR, CANCELED,
// DELETED; status.message; startedAt, finishedAt); GET …/<id>/logs streams its log as server-sent events
// (`data: {"timestamp", "data"}`), from its start each time; POST …/<id>/cancel cancels it; GET /api/jobs/hardware
// lists the flavors with their prices (unitCostUSD per unitLabel). The Hub: GET /api/whoami-v2, POST /api/repos/create,
// POST /api/datasets/<repo>/preupload/main and /commit/main, the LFS batch for large or binary files, GET
// /api/datasets/<repo>/tree/main/<path> and /datasets/<repo>/resolve/main/<path>.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { HF_DEFAULTS, type ClusterSpec, type HfRun, type RunRecord } from '../../shared/experiments.ts';
import { HttpError } from '../auth.ts';
import { readSecret, serviceKey } from '../connections/vault.ts';
import type { DB } from '../db.ts';

/** What a place has unless it says otherwise, and the limits of what goes there and back. */
export const HF = {
  endpoint: 'https://huggingface.co',
  ...HF_DEFAULTS,
  /** The packed code, at most. */
  codeBytes: 100 * 1024 * 1024,
  /** What comes back from a run's folder: each file, all of them, how many. */
  outFile: 50 * 1024 * 1024,
  outAll: 200 * 1024 * 1024,
  outFiles: 500,
  /** A run without a time limit still needs one there (its default is 30 minutes): a week. */
  noLimitSeconds: 7 * 24 * 3600,
  /** Where the job keeps the code and the run's folder. */
  root: '/tmp/hydor',
};

/** How long calls may take (the tests make them short). */
export const hfTiming = { callMs: 30_000, uploadMs: 10 * 60_000, idleMs: 5000, logMs: 60_000 };

// ---- a place's settings ---------------------------------------------------------------------------------------------

export const hfEndpoint = (c: Pick<ClusterSpec, 'endpoint'>) => (c.endpoint || process.env.HF_ENDPOINT || HF.endpoint).replace(/\/+$/, '');
export const hfRepo = (c: Pick<ClusterSpec, 'repo' | 'namespace'>) => c.repo || `${c.namespace}/hydor-runs`;
export const hfKey = (c: Pick<ClusterSpec, 'tokenKey'>) => c.tokenKey || HF.tokenKey;
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};

const NAME = /^[A-Za-z0-9][\w.-]{0,95}$/;
const REPO = /^[A-Za-z0-9][\w.-]{0,95}\/[A-Za-z0-9][\w.-]{0,95}$/;
const FLAVOR = /^[a-z0-9][a-z0-9-]{0,47}$/;
const KEY = /^[A-Z][A-Z0-9_]{1,63}$/;

/** A flavor as a run or a place gives it, checked: one word as Hugging Face writes it. */
export function cleanFlavor(v: unknown): string | undefined {
  const s = String(v ?? '').trim();
  if (!s) return undefined;
  if (!FLAVOR.test(s)) throw new HttpError(400, 'The flavor is one word as Hugging Face writes it, like cpu-basic, t4-small or a10g-small');
  return s;
}

/** A Hub's address a place gives (for a Hub of one's own): https, or http on this computer only. */
function cleanEndpoint(v: string): string | undefined {
  if (!v) return undefined;
  const local = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/[^\s]*)?$/.test(v);
  if (!local && !/^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(v)) throw new HttpError(400, 'The address is the Hub’s, like https://huggingface.co');
  return v.replace(/\/+$/, '');
}

/** What the Check of a place not saved yet is given, checked as the place would be (its namespace may be left out). */
export function hfCheckPlace(b: Record<string, unknown>): ClusterSpec {
  const word = (k: string, max: number) => String(b[k] ?? '').trim().slice(0, max);
  const namespace = word('namespace', 96);
  if (namespace && !NAME.test(namespace)) throw new HttpError(400, 'The namespace is your Hugging Face user name, or an organization of yours');
  const tokenKey = word('tokenKey', 64) || HF.tokenKey;
  if (!KEY.test(tokenKey)) throw new HttpError(400, 'The token is the name of a key in the vault, like HF_TOKEN');
  const endpoint = cleanEndpoint(word('endpoint', 300));
  return { id: '', name: '', kind: 'hf', host: '', ...(namespace ? { namespace } : {}), tokenKey, flavor: cleanFlavor(word('flavor', 48)) ?? HF.flavor, ...(endpoint ? { endpoint } : {}) };
}

/** The Hugging Face Jobs settings of a place from what the form sent (with what it had before). */
export function hfSettings(b: Record<string, unknown>, prev?: ClusterSpec): Pick<ClusterSpec, 'namespace' | 'tokenKey' | 'flavor' | 'image' | 'setup' | 'repo' | 'endpoint' | 'host'> {
  const text = (k: keyof ClusterSpec, max: number) =>
    String(b[k] ?? prev?.[k] ?? '')
      .trim()
      .slice(0, max);
  const namespace = text('namespace', 96);
  if (!NAME.test(namespace)) throw new HttpError(400, 'Give the namespace: your Hugging Face user name, or an organization of yours that pays for the jobs');
  const tokenKey = text('tokenKey', 64) || HF.tokenKey;
  if (!KEY.test(tokenKey)) throw new HttpError(400, 'The token is the name of a key in the vault, like HF_TOKEN');
  const flavor = cleanFlavor(text('flavor', 48)) ?? HF.flavor;
  const image = text('image', 300) || HF.image;
  if (/\s/.test(image)) throw new HttpError(400, 'The image is one name, like pytorch/pytorch:2.6.0-cuda12.4-cudnn9-runtime or python:3.12');
  const repo = text('repo', 200) || `${namespace}/hydor-runs`;
  if (!REPO.test(repo)) throw new HttpError(400, 'The repository is a dataset’s id on the Hub, like you/hydor-runs');
  // b.setup may be "" on purpose (no setup); left out, the place keeps what it had, or the default.
  const setup = (b.setup !== undefined ? String(b.setup ?? '') : (prev?.setup ?? HF.setup)).trim().slice(0, 4000);
  const endpoint = cleanEndpoint(text('endpoint', 300));
  return { namespace, tokenKey, flavor, image, setup, repo, ...(endpoint ? { endpoint: endpoint.replace(/\/+$/, '') } : {}), host: hostOf(endpoint || process.env.HF_ENDPOINT || HF.endpoint) || 'huggingface.co' };
}

/**
 * The place's token: from the vault where the key may go to the Hub's host, else (for Hugging Face's own address, or
 * the server's HF_ENDPOINT) from the server's environment under a Hugging Face name (HF_…, HUGGING…). A place's own
 * address never gets one from the environment, and no other key of the environment is sent anywhere. Null: none.
 */
export function hfToken(db: DB, c: Pick<ClusterSpec, 'tokenKey' | 'endpoint'>): string | null {
  const name = hfKey(c);
  const host = hostOf(hfEndpoint(c));
  if (c.endpoint || !/^(HF_|HUGGING)/.test(name)) {
    let s: ReturnType<typeof readSecret> = null;
    try {
      s = readSecret(db, name);
    } catch {}
    return s && s.view.domains.some((d) => host === d || host.endsWith(`.${d}`)) ? s.value : null;
  }
  return serviceKey(db, name, host) ?? null;
}

/** Why there is no token, in words, with where to add it. */
export const noTokenWords = (c: Pick<ClusterSpec, 'tokenKey' | 'endpoint'>) =>
  `There is no key named ${hfKey(c)} in the vault that may go to ${hostOf(hfEndpoint(c))}: add your Hugging Face token (one that may write) in Apps → Connected apps → Keys, with ${hostOf(hfEndpoint(c))} among its hosts`;

// ---- calls --------------------------------------------------------------------------------------------------------

/** A call the Hub answered with an error (`status`), or could not be made (0). Its message never carries the token. */
export class HfError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Whether a failed call says nothing about the job (the Hub could not be reached, or was busy): try again later. */
export const passing = (e: unknown) => !(e instanceof HfError) || e.status === 0 || e.status === 429 || e.status >= 500;

/** Hugging Face's own words for an error: its JSON's error, or the start of its text. */
function said(status: number, text: string): string {
  let msg = text.trim();
  try {
    const j = JSON.parse(text) as { error?: unknown; message?: unknown };
    msg = String(j.error ?? j.message ?? msg);
  } catch {}
  msg = msg.replace(/\s+/g, ' ').slice(0, 300);
  return `Hugging Face answered ${status}${msg ? `: ${msg}` : ''}`;
}

interface Call {
  method?: string;
  json?: unknown;
  body?: Buffer | string;
  headers?: Record<string, string>;
  /** The token is sent (to the Hub's own host; never to an upload's address elsewhere). */
  auth?: boolean;
  timeoutMs?: number;
}

/**
 * A call: its response when it went well, else HfError. Redirects are followed here, not by fetch, so that the token
 * never goes to another host (a download is sent on to a CDN).
 */
async function call(url: string, token: string | null, o: Call = {}): Promise<Response> {
  const headers: Record<string, string> = { 'user-agent': 'hydor', ...(o.json !== undefined ? { 'content-type': 'application/json' } : {}), ...o.headers };
  const first = hostOf(url);
  const signal = AbortSignal.timeout(o.timeoutMs ?? hfTiming.callMs);
  let method = o.method ?? (o.json !== undefined || o.body !== undefined ? 'POST' : 'GET');
  let body: BodyInit | undefined = o.json !== undefined ? JSON.stringify(o.json) : typeof o.body === 'string' || !o.body ? o.body : (new Uint8Array(o.body.buffer as ArrayBuffer, o.body.byteOffset, o.body.length) as unknown as BodyInit);
  let res: Response;
  for (let hops = 0; ; hops++) {
    const auth: Record<string, string> = o.auth !== false && token && hostOf(url) === first ? { authorization: `Bearer ${token}` } : {};
    try {
      res = await fetch(url, { method, headers: { ...headers, ...auth }, body, signal, redirect: 'manual' });
    } catch (e) {
      const err = e as Error & { cause?: { code?: string; message?: string } };
      throw new HfError(0, `could not reach ${hostOf(url)} (${err.name === 'TimeoutError' ? 'no answer in time' : (err.cause?.code ?? err.cause?.message ?? err.message)})`);
    }
    const to = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !to || hops >= 5) break;
    await res.body?.cancel().catch(() => {});
    url = new URL(to, url).toString();
    // 303, and 301/302 after a POST, go on as a GET without a body (as browsers do); 307 and 308 keep both.
    if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) {
      method = 'GET';
      body = undefined;
    }
  }
  if (!res.ok) throw new HfError(res.status, said(res.status, await res.text().catch(() => '')));
  return res;
}

const getJson = async <T>(url: string, token: string | null, o: Call = {}): Promise<T> => (await (await call(url, token, o)).json()) as T;

// ---- who the token is, and the flavors ------------------------------------------------------------------------------

export interface WhoAmI {
  name: string;
  type?: string;
  orgs?: { name: string }[];
  auth?: { accessToken?: { role?: string } };
}

export const whoami = (endpoint: string, token: string) => getJson<WhoAmI>(`${endpoint}/api/whoami-v2`, token);

/** A flavor as the place's Check lists it. */
export interface Flavor {
  name: string;
  pretty: string;
  gpus: number;
  /** "1x A10G (24 GB)", or "2 vCPU · 16 GB" for one without a GPU. */
  what: string;
  /** US dollars an hour. */
  perHour: number;
  availability?: string;
}

interface Hardware {
  name: string;
  prettyName?: string;
  cpu?: string;
  ram?: string;
  accelerator?: { model?: string; quantity?: string | number; vram?: string } | null;
  unitCostUSD?: number;
  unitCostMicroUSD?: number;
  unitLabel?: string;
  availability?: string;
}

const PER: Record<string, number> = { second: 3600, minute: 60, hour: 1 };

function flavorOf(h: Hardware): Flavor {
  const unit = h.unitCostUSD ?? (h.unitCostMicroUSD !== undefined ? h.unitCostMicroUSD / 1e6 : 0);
  const gpus = h.accelerator ? Number(h.accelerator.quantity) || 1 : 0;
  return {
    name: h.name,
    pretty: h.prettyName ?? h.name,
    gpus,
    what: h.accelerator ? `${gpus}x ${h.accelerator.model ?? 'GPU'}${h.accelerator.vram ? ` (${h.accelerator.vram})` : ''}` : [h.cpu, h.ram].filter(Boolean).join(' · '),
    perHour: Math.round(unit * (PER[(h.unitLabel ?? 'minute').toLowerCase()] ?? 60) * 1e6) / 1e6,
    ...(h.availability ? { availability: h.availability } : {}),
  };
}

const flavorCache = new Map<string, { at: number; list: Flavor[] }>();
const FLAVORS_MS = 60 * 60_000;

/** The flavors there with their prices now (kept for an hour; `fresh` asks again). */
export async function flavors(endpoint: string, token: string | null, fresh = false): Promise<Flavor[]> {
  const kept = flavorCache.get(endpoint);
  if (kept && !fresh && Date.now() - kept.at < FLAVORS_MS) return kept.list;
  const list = (await getJson<Hardware[]>(`${endpoint}/api/jobs/hardware`, token)).filter((h) => h && typeof h.name === 'string').map(flavorOf);
  flavorCache.set(endpoint, { at: Date.now(), list });
  return list;
}

/** A flavor's price an hour on a place, or null when Hugging Face cannot say now (not reachable, or no such flavor). */
export async function priceOf(db: DB, c: ClusterSpec, flavor: string): Promise<number | null> {
  try {
    return (await flavors(hfEndpoint(c), hfToken(db, c))).find((f) => f.name === flavor)?.perHour ?? null;
  } catch {
    return null;
  }
}

/** For the tests: forget the flavors read. */
export const forgetFlavors = () => flavorCache.clear();

/** How many GPUs a flavor has: from the list when it was read, else by its name (cpu-…: none; …x4: four; else one). */
export function flavorGpus(name: string, endpoint?: string): number {
  const known = endpoint ? flavorCache.get(endpoint)?.list.find((f) => f.name === name) : undefined;
  if (known) return known.gpus;
  if (/^cpu/.test(name)) return 0;
  const m = /x(\d+)$/.exec(name);
  return m ? Number(m[1]) : 1;
}

/** "a10g-small, 1x A10G (24 GB), $1.00 an hour". */
const flavorLine = (f: Flavor) => `${f.name} (${f.what}) $${f.perHour.toFixed(2)}/h${f.availability && f.availability !== 'available' ? ` [${f.availability.replace(/_/g, ' ')}]` : ''}`;

/** The place's Check: the token (who it is, and whether it may run jobs for the namespace), then the flavors and their prices. */
export async function checkHf(db: DB, c: ClusterSpec): Promise<{ ok: boolean; text: string; flavors?: Flavor[]; namespaces?: string[] }> {
  const token = hfToken(db, c);
  if (!token) return { ok: false, text: noTokenWords(c) };
  const endpoint = hfEndpoint(c);
  let me: WhoAmI;
  try {
    me = await whoami(endpoint, token);
  } catch (e) {
    const s = (e as HfError).status;
    return { ok: false, text: s === 401 ? `Hugging Face does not take the token in ${hfKey(c)}: it may have been revoked. Make a new one (with Write) and save it under that name` : (e as Error).message };
  }
  const mine = [me.name, ...(me.orgs ?? []).map((o) => o.name)];
  const role = me.auth?.accessToken?.role;
  const notes: string[] = [];
  if (c.namespace && !mine.includes(c.namespace)) return { ok: false, text: `The token is ${me.name}’s, who is not ${c.namespace} nor a member of it: give your user name or one of your organizations (${mine.join(', ')})` };
  if (role === 'read') return { ok: false, text: `The token in ${hfKey(c)} only reads: jobs and the code’s repository need one that writes (a token with Write)` };
  let list: Flavor[] = [];
  try {
    list = await flavors(endpoint, token, true);
  } catch (e) {
    notes.push(`The flavors could not be read: ${(e as Error).message}`);
  }
  const def = list.find((f) => f.name === (c.flavor || HF.flavor));
  if (list.length && !def) notes.push(`There is no flavor ${c.flavor || HF.flavor} there now`);
  const head = `The token works: ${me.name}${role ? ` (${role})` : ''}, running jobs as ${c.namespace ?? me.name}.`;
  return { ok: !notes.some((n) => /no flavor/.test(n)), text: [head, ...notes, list.length ? `Flavors: ${list.map(flavorLine).join(', ')}` : ''].filter(Boolean).join(' '), ...(list.length ? { flavors: list } : {}), namespaces: mine };
}

// ---- the repository that carries the code -------------------------------------------------------------------------

/** Makes the place's dataset repository (private) when it is not there yet. */
export async function ensureRepo(endpoint: string, token: string, repo: string): Promise<void> {
  const [organization, name] = repo.split('/');
  try {
    await call(`${endpoint}/api/repos/create`, token, { json: { name, organization, type: 'dataset', private: true } });
  } catch (e) {
    if ((e as HfError).status !== 409) throw e;
  }
}

const LFS_HEADERS = { accept: 'application/vnd.git-lfs+json', 'content-type': 'application/vnd.git-lfs+json' };
const sha256 = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/');

interface LfsAction {
  href: string;
  header?: Record<string, string>;
}

/** The large or binary files of a commit, through the LFS batch: each uploaded in one piece or in parts, then verified. */
async function lfsUpload(endpoint: string, token: string, repo: string, files: { data: Buffer; oid: string }[]): Promise<void> {
  const res = await getJson<{ objects?: { oid: string; size: number; error?: { message?: string }; actions?: { upload?: LfsAction; verify?: LfsAction } }[] }>(`${endpoint}/datasets/${repo}.git/info/lfs/objects/batch`, token, {
    body: JSON.stringify({ operation: 'upload', transfers: ['basic', 'multipart'], objects: files.map((f) => ({ oid: f.oid, size: f.data.length })), hash_algo: 'sha256', ref: { name: 'main' } }),
    headers: LFS_HEADERS,
  });
  for (const o of res.objects ?? []) {
    if (o.error) throw new HfError(400, `The Hub did not take a file: ${o.error.message ?? 'no reason given'}`);
    const data = files.find((f) => f.oid === o.oid)?.data;
    const up = o.actions?.upload;
    if (!data || !up) continue;
    const header = up.header ?? {};
    if (header.chunk_size) {
      const size = Number(header.chunk_size);
      const urls = Object.keys(header)
        .filter((k) => /^\d+$/.test(k))
        .sort((a, b) => Number(a) - Number(b))
        .map((k) => header[k]);
      const parts: { partNumber: number; etag: string }[] = [];
      for (let i = 0; i < urls.length; i++) {
        const r = await call(urls[i], null, { method: 'PUT', body: data.subarray(i * size, (i + 1) * size), auth: false, timeoutMs: hfTiming.uploadMs });
        parts.push({ partNumber: i + 1, etag: r.headers.get('etag') ?? '' });
      }
      await call(up.href, null, { body: JSON.stringify({ oid: o.oid, parts }), headers: LFS_HEADERS, auth: false });
    } else await call(up.href, null, { method: 'PUT', body: data, headers: header, auth: false, timeoutMs: hfTiming.uploadMs });
    const verify = o.actions?.verify;
    if (verify) await call(verify.href, token, { body: JSON.stringify({ oid: o.oid, size: o.size }), headers: { ...LFS_HEADERS, ...verify.header } });
  }
}

/** Puts files into the repository in one commit: small text ones as they are, the others through LFS (as the Hub says of each). */
export async function uploadFiles(endpoint: string, token: string, repo: string, files: { path: string; data: Buffer }[], summary: string): Promise<void> {
  if (!files.length) return;
  const withSha = files.map((f) => ({ ...f, oid: sha256(f.data) }));
  const pre = await getJson<{ files?: { path: string; uploadMode?: string }[] }>(`${endpoint}/api/datasets/${repo}/preupload/main`, token, {
    json: { files: withSha.map((f) => ({ path: f.path, sample: f.data.subarray(0, 512).toString('base64'), size: f.data.length, sha: f.oid })) },
  });
  const lfs = new Set((pre.files ?? []).filter((f) => f.uploadMode === 'lfs').map((f) => f.path));
  if (lfs.size)
    await lfsUpload(
      endpoint,
      token,
      repo,
      withSha.filter((f) => lfs.has(f.path)),
    );
  const lines = [
    { key: 'header', value: { summary, description: '' } },
    ...withSha.map((f) => (lfs.has(f.path) ? { key: 'lfsFile', value: { path: f.path, algo: 'sha256', oid: f.oid, size: f.data.length } } : { key: 'file', value: { path: f.path, content: f.data.toString('base64'), encoding: 'base64' } })),
  ];
  await call(`${endpoint}/api/datasets/${repo}/commit/main`, token, { body: lines.map((l) => JSON.stringify(l)).join('\n'), headers: { 'content-type': 'application/x-ndjson' }, timeoutMs: hfTiming.uploadMs });
}

/** The files under a folder of the repository (recursively), as the tree lists them: path and size. */
export async function listFiles(endpoint: string, token: string, repo: string, dir: string): Promise<{ path: string; size: number }[]> {
  const out: { path: string; size: number }[] = [];
  let url: string | null = `${endpoint}/api/datasets/${repo}/tree/main/${enc(dir)}?recursive=true`;
  for (let page = 0; url && page < 20; page++) {
    let res: Response;
    try {
      res = await call(url, token);
    } catch (e) {
      // A run that sent nothing back has no such folder.
      if ((e as HfError).status === 404) return out;
      throw e;
    }
    for (const x of (await res.json()) as { type?: string; path?: string; size?: number }[]) if (x.type === 'file' && typeof x.path === 'string') out.push({ path: x.path, size: Number(x.size) || 0 });
    url = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get('link') ?? '')?.[1] ?? null;
  }
  return out;
}

/** A file of the repository, whole. */
export const download = async (endpoint: string, token: string, repo: string, file: string): Promise<Buffer> => Buffer.from(await (await call(`${endpoint}/datasets/${repo}/resolve/main/${enc(file)}`, token, { timeoutMs: hfTiming.uploadMs })).arrayBuffer());

// ---- jobs ---------------------------------------------------------------------------------------------------------

/** A job's record, as GET /api/jobs/<namespace>/<id> gives it (the fields read). */
export interface JobInfo {
  id: string;
  status?: { stage?: string; message?: string | null };
  createdAt?: string;
  startedAt?: string;
  finishedAt?: string;
  flavor?: string;
}

const jobsOf = (endpoint: string, namespace: string) => `${endpoint}/api/jobs/${encodeURIComponent(namespace)}`;

export const createJob = (endpoint: string, token: string, namespace: string, body: Record<string, unknown>) => getJson<JobInfo>(jobsOf(endpoint, namespace), token, { json: body });
export const inspectJob = (endpoint: string, token: string, namespace: string, id: string) => getJson<JobInfo>(`${jobsOf(endpoint, namespace)}/${encodeURIComponent(id)}`, token);
export const cancelJob = async (endpoint: string, token: string, namespace: string, id: string) => void (await call(`${jobsOf(endpoint, namespace)}/${encodeURIComponent(id)}/cancel`, token, { method: 'POST' }));
/**
 * The job made for a run already, if any (by its label): a call to make one that got no answer may still have made it,
 * and a run sent again must not be paid for twice. One that has ended is not taken.
 */
export async function findJob(endpoint: string, token: string, namespace: string, run: string): Promise<JobInfo | null> {
  const list = await getJson<(JobInfo & { labels?: Record<string, string> })[]>(`${jobsOf(endpoint, namespace)}?label=${encodeURIComponent(`hydor=${run}`)}`, token);
  return (Array.isArray(list) ? list : []).find((j) => j.labels?.hydor === run && (stageOf(j.status?.stage) === 'waiting' || stageOf(j.status?.stage) === 'running')) ?? null;
}

export const jobUrl = (endpoint: string, namespace: string, id: string) => `${endpoint}/jobs/${encodeURIComponent(namespace)}/${encodeURIComponent(id)}`;

/** A line of a job's log, as its stream sends it. */
export interface LogLine {
  t: string;
  d: string;
}

/**
 * A job's log as it is now: the stream is read until it ends (a job that has ended), goes quiet for a moment (all that
 * was there has come), or sends what came after the moment it was asked (the server's Date), as huggingface_hub reads it
 * without following. `tail`: only its last lines.
 */
async function readLog(endpoint: string, token: string, namespace: string, id: string, tail?: number): Promise<LogLine[]> {
  const ac = new AbortController();
  const all = setTimeout(() => ac.abort(), hfTiming.logMs);
  let idle: NodeJS.Timeout | undefined;
  const lines: LogLine[] = [];
  try {
    let res: Response;
    try {
      res = await fetch(`${jobsOf(endpoint, namespace)}/${encodeURIComponent(id)}/logs${tail ? `?tail=${tail}` : ''}`, { headers: { authorization: `Bearer ${token}`, accept: 'text/event-stream', 'user-agent': 'hydor' }, signal: ac.signal });
    } catch (e) {
      throw new HfError(0, `could not reach ${hostOf(endpoint)} (${(e as Error).message})`);
    }
    if (!res.ok) throw new HfError(res.status, said(res.status, await res.text().catch(() => '')));
    const date = Date.parse(res.headers.get('date') ?? '');
    const until = Number.isFinite(date) ? date + 1000 : Infinity;
    const reader = res.body!.getReader();
    const quiet = () => {
      clearTimeout(idle);
      idle = setTimeout(() => ac.abort(), hfTiming.idleMs);
    };
    quiet();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      let got: { done: boolean; value?: Uint8Array };
      try {
        got = await reader.read();
      } catch {
        // Quiet for a moment, or too long in all: what came is what there is.
        break;
      }
      if (got.done) break;
      quiet();
      buf += dec.decode(got.value, { stream: true });
      let nl: number;
      let past = false;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).replace(/\r$/, '');
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data: {')) continue;
        try {
          const e = JSON.parse(line.slice(6)) as { timestamp?: string; data?: string };
          if (e.timestamp && Date.parse(e.timestamp) > until) {
            past = true;
            break;
          }
          lines.push({ t: String(e.timestamp ?? ''), d: String(e.data ?? '') });
        } catch {}
      }
      if (past) break;
    }
    ac.abort();
  } finally {
    clearTimeout(all);
    clearTimeout(idle);
  }
  return lines;
}

/** Hugging Face's own line at the start of a job's log, which is not the run's. */
const JOB_STARTED = /^===== Job started/;

/**
 * The lines of a job's log that were not read yet: `seen` were, the last of them `last`. A long log is asked for its
 * end only, and read whole again when that does not reach back to the last line read.
 */
export async function newLogLines(endpoint: string, token: string, namespace: string, id: string, seen: number, last?: LogLine): Promise<{ lines: LogLine[]; seen: number; last?: LogLine }> {
  const TAIL = 1000;
  if (seen > TAIL && last) {
    const end = await readLog(endpoint, token, namespace, id, TAIL);
    const at = end.flatMap((l, i) => (l.t === last.t && l.d === last.d ? [i] : []));
    if (at.length === 1) {
      const fresh = end.slice(at[0] + 1);
      return { lines: fresh.filter((l) => !JOB_STARTED.test(l.d)), seen: seen + fresh.length, last: fresh.length ? fresh[fresh.length - 1] : last };
    }
  }
  const all = await readLog(endpoint, token, namespace, id);
  if (all.length <= seen) return { lines: [], seen, last };
  const fresh = all.slice(seen);
  return { lines: fresh.filter((l) => !JOB_STARTED.test(l.d)), seen: all.length, last: all[all.length - 1] };
}

// ---- what the job runs ----------------------------------------------------------------------------------------------

/** The lines the job's own program prints for Hydor, kept out of the run's log. */
export const MARK = '@@hydor ';

/**
 * The job's program: Python's standard library only. It fetches the code, unpacks it, runs the setup and the command in
 * the run's folder of the code (the command in a process group of its own, warned with Ctrl-C and given its grace
 * before the job's time limit, so it can save and its outputs go back), then sends back what the run wrote in its own
 * folder, and the metrics and scores files it names, and ends with the command's exit code. What it says for Hydor goes
 * on lines of their own that start with MARK.
 */
export const BOOT = String.raw`
import base64, hashlib, io, json, os, shutil, signal, subprocess, sys, tarfile, time, urllib.error, urllib.parse, urllib.request
C = json.loads(os.environ.pop("HYDOR_JOB"))
os.environ.pop("HYDOR_BOOT", None)
T = os.environ.get("HF_TOKEN", "")
E, R, ID = C["endpoint"].rstrip("/"), C["repo"], C["run"]
def say(m):
    print("@@hydor " + m, flush=True)
class Hop(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, hdrs, url):
        new = super().redirect_request(req, fp, code, msg, hdrs, url)
        if new is not None and urllib.parse.urlsplit(url).netloc != urllib.parse.urlsplit(req.full_url).netloc:
            new.remove_header("Authorization")
        return new
OPEN = urllib.request.build_opener(Hop())
def call(method, url, data=None, headers=None, auth=True, tries=5):
    for i in range(tries):
        h = {"User-Agent": "hydor-job", **(headers or {})}
        if auth:
            h["Authorization"] = "Bearer " + T
        try:
            with OPEN.open(urllib.request.Request(url, data=data, method=method, headers=h), timeout=300) as r:
                return dict(r.headers), r.read()
        except urllib.error.HTTPError as e:
            body = e.read()[:300].decode("utf8", "replace")
            if (e.code < 500 and e.code != 429) or i == tries - 1:
                raise RuntimeError("%s %s answered %s: %s" % (method, url.split("?")[0], e.code, body))
        except Exception:
            if i == tries - 1:
                raise
        time.sleep(2 ** i)
LFS = {"Accept": "application/vnd.git-lfs+json", "Content-Type": "application/vnd.git-lfs+json"}
def upload(files, summary):
    if not files:
        return
    sha = {p: hashlib.sha256(b).hexdigest() for p, b in files}
    pre = {"files": [{"path": p, "sample": base64.b64encode(b[:512]).decode(), "size": len(b), "sha": sha[p]} for p, b in files]}
    _, out = call("POST", E + "/api/datasets/" + R + "/preupload/main", json.dumps(pre).encode(), {"Content-Type": "application/json"})
    lfs = {f["path"] for f in json.loads(out).get("files", []) if f.get("uploadMode") == "lfs"}
    if lfs:
        data = {sha[p]: b for p, b in files if p in lfs}
        batch = {"operation": "upload", "transfers": ["basic", "multipart"], "objects": [{"oid": o, "size": len(b)} for o, b in data.items()], "hash_algo": "sha256", "ref": {"name": "main"}}
        _, out = call("POST", E + "/datasets/" + R + ".git/info/lfs/objects/batch", json.dumps(batch).encode(), LFS)
        for o in json.loads(out).get("objects", []):
            if o.get("error"):
                raise RuntimeError("the Hub did not take a file: %s" % o["error"])
            act = o.get("actions") or {}
            up = act.get("upload")
            if not up:
                continue
            b = data[o["oid"]]
            hd = up.get("header") or {}
            if "chunk_size" in hd:
                size = int(hd["chunk_size"])
                urls = [hd[k] for k in sorted((k for k in hd if k.isdigit()), key=int)]
                parts = []
                for i, u in enumerate(urls):
                    rh, _ = call("PUT", u, b[i * size:(i + 1) * size], auth=False)
                    parts.append({"partNumber": i + 1, "etag": next((v for k, v in rh.items() if k.lower() == "etag"), "")})
                call("POST", up["href"], json.dumps({"oid": o["oid"], "parts": parts}).encode(), LFS, auth=False)
            else:
                call("PUT", up["href"], b, hd, auth=False)
            v = act.get("verify")
            if v:
                call("POST", v["href"], json.dumps({"oid": o["oid"], "size": o["size"]}).encode(), {**LFS, **(v.get("header") or {})})
    lines = [{"key": "header", "value": {"summary": summary, "description": ""}}]
    for p, b in files:
        if p in lfs:
            lines.append({"key": "lfsFile", "value": {"path": p, "algo": "sha256", "oid": sha[p], "size": len(b)}})
        else:
            lines.append({"key": "file", "value": {"path": p, "content": base64.b64encode(b).decode(), "encoding": "base64"}})
    call("POST", E + "/api/datasets/" + R + "/commit/main", "\n".join(json.dumps(l) for l in lines).encode(), {"Content-Type": "application/x-ndjson"})
root = C["root"]
code_dir, run_dir = os.path.join(root, "code"), os.path.join(root, "run")
os.makedirs(code_dir, exist_ok=True)
os.makedirs(run_dir, exist_ok=True)
started = time.time()
deadline = None
if C.get("limit"):
    # The time limit counts from the job's start there (its image's download included): asked of the job itself.
    begun = started
    try:
        _, info = call("GET", E + "/api/jobs/" + os.environ["HF_JOB_OWNER"] + "/" + os.environ["HF_JOB_ID"], tries=2)
        at = json.loads(info).get("startedAt")
        if at:
            from datetime import datetime
            begun = min(started, datetime.fromisoformat(at.replace("Z", "+00:00")).timestamp())
    except Exception:
        begun = started - 120
    reserve = min(300, max(30, C["limit"] * 0.05))
    deadline = begun + C["limit"] - reserve - C["grace"] - 10
try:
    _, blob = call("GET", E + "/datasets/" + R + "/resolve/main/runs/" + ID + "/code.tar.gz")
    with tarfile.open(fileobj=io.BytesIO(blob), mode="r:gz") as t:
        try:
            t.extractall(code_dir, filter="data")
        except TypeError:
            t.extractall(code_dir)
except Exception as e:
    say("error its code could not be fetched: %s" % e)
    say("exit 1")
    sys.exit(1)
say("fetched %d" % len(blob))
cwd = os.path.join(code_dir, C["sub"]) if C.get("sub") else code_dir
os.makedirs(cwd, exist_ok=True)
env = dict(os.environ)
env.update({"HYDOR_RUN_DIR": run_dir, "HYDOR_CODE_DIR": cwd, "HYDOR_PROJECT_DIR": cwd})
sh = shutil.which("bash") or "/bin/sh"
code = 0
child = None
cancelled = False
def stop(sig, frame):
    global cancelled
    cancelled = True
    if child is not None and child.poll() is None:
        try:
            os.killpg(child.pid, signal.SIGINT)
        except Exception:
            pass
signal.signal(signal.SIGTERM, stop)
if C.get("setup"):
    code = subprocess.call([sh, "-c", C["setup"]], cwd=cwd, env=env)
    if code:
        say("setup %d" % code)
if cancelled and not code:
    code = 130
if not code:
    child = subprocess.Popen([sh, "-c", C["command"]], cwd=cwd, env=env, start_new_session=True)
    limited = False
    while True:
        try:
            code = child.wait(timeout=None if deadline is None else max(0.1, deadline - time.time()))
            break
        except subprocess.TimeoutExpired:
            limited = True
            say("limit")
            for sig, wait in ((signal.SIGINT, C["grace"]), (signal.SIGTERM, 10), (signal.SIGKILL, 10)):
                try:
                    os.killpg(child.pid, sig)
                except Exception:
                    pass
                try:
                    code = child.wait(timeout=wait)
                    break
                except subprocess.TimeoutExpired:
                    continue
            code = child.wait()
            break
    if code < 0:
        code = 128 - code
say("exit %d" % code)
try:
    files, total = [], 0
    def add(name, at):
        global total
        try:
            size = os.path.getsize(at)
        except OSError:
            return
        if size > C["outFile"] or total + size > C["outAll"] or len(files) >= C["outFiles"]:
            say("left %s" % name)
            return
        with open(at, "rb") as f:
            files.append(("runs/" + ID + "/out/" + name, f.read()))
        total += size
    for top, dirs, names in os.walk(run_dir):
        dirs.sort()
        for n in sorted(names):
            at = os.path.join(top, n)
            if os.path.isfile(at) and not os.path.islink(at):
                add(os.path.relpath(at, run_dir).replace(os.sep, "/"), at)
    for key, name in (("metrics", ".hydor/metrics"), ("scores", ".hydor/scores")):
        f = C.get(key)
        if f:
            f = f.replace("$" + "{HYDOR_RUN_DIR}", run_dir).replace("$HYDOR_RUN_DIR", run_dir)
            at = f if os.path.isabs(f) else os.path.join(cwd, f)
            if os.path.isfile(at):
                add(name, at)
    upload(files, "Hydor run " + ID + ": what it wrote in its folder")
    say("outputs %d" % len(files))
except Exception as e:
    say("error its outputs could not be sent back: %s" % e)
sys.exit(code)
`;

/** The job's command: the image's Python runs the program (python3, else python). */
export const BOOT_COMMAND = ['sh', '-c', 'py=$(command -v python3 || command -v python) || { echo "Hydor: this image has no Python, which a run needs to fetch its code" >&2; exit 127; }; exec "$py" -u -c "$HYDOR_BOOT"'];

/** What the program is told (in HYDOR_JOB): never the token, which is the job's secret. */
export interface BootConfig {
  endpoint: string;
  repo: string;
  run: string;
  root: string;
  /** Where the run's folder is in its repository. */
  sub: string;
  setup: string;
  command: string;
  /** Its time limit in seconds, and its grace before a stop. */
  limit?: number;
  grace: number;
  metrics?: string;
  scores?: string;
  outFile: number;
  outAll: number;
  outFiles: number;
}

/** A job's name for its page there: the run's name in a word. */
const jobName = (r: Pick<RunRecord, 'id' | 'name'>) =>
  `hydor-${
    (r.name ?? r.id)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || r.id
  }`;

/** The job to make for a run: the body POST /api/jobs/<namespace> takes. The token goes only into its secrets. */
export function jobBody(o: { run: Pick<RunRecord, 'id' | 'name' | 'hours'>; place: ClusterSpec; flavor: string; token: string; boot: BootConfig; env: Record<string, string> }): Record<string, unknown> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(o.env)) if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) && k !== 'HF_TOKEN') env[k] = v;
  return {
    command: BOOT_COMMAND,
    arguments: [],
    environment: { ...env, HYDOR_BOOT: BOOT, HYDOR_JOB: JSON.stringify(o.boot) },
    secrets: { HF_TOKEN: o.token },
    flavor: o.flavor,
    timeoutSeconds: o.run.hours ? Math.ceil(o.run.hours * 3600) : HF.noLimitSeconds,
    labels: { hydor: o.run.id, name: jobName(o.run) },
    dockerImage: o.place.image || HF.image,
  };
}

// ---- what comes back --------------------------------------------------------------------------------------------------

/** The names of a run's folder that are the app's own: a file the run sent back under one of them goes under out/ instead. */
const OWN = /^(log\.txt|exit|pid|command\.sh|run\.sh|changes\.patch|metrics\.json|code\.json|code\.tar\.gz|untracked|code-files|code|code-view|code-[\w.-]+|out)$/;

/** Where a file the run sent back goes in its folder here (its path in the run's folder there), or null for one that cannot. */
export function outputPlace(folder: string, rel: string): string | null {
  const parts = rel.split('/');
  if (!rel || parts.some((p) => !p || p === '.' || p === '..') || rel.includes('\\') || rel.includes('\0')) return null;
  return OWN.test(parts[0]) ? path.join(folder, 'out', ...parts) : path.join(folder, ...parts);
}

/** Brings what a run sent back into its folder here: how many files, and the paths of its named metrics and scores files there. */
export async function bringBack(endpoint: string, token: string, repo: string, id: string, folder: string): Promise<{ files: number; metrics?: string; scores?: string }> {
  const dir = `runs/${id}/out`;
  const list = (await listFiles(endpoint, token, repo, dir)).filter((f) => f.size <= HF.outFile).slice(0, HF.outFiles);
  let n = 0;
  const got: { metrics?: string; scores?: string } = {};
  for (const f of list) {
    const rel = f.path.slice(dir.length + 1);
    const to = outputPlace(folder, rel);
    if (!to) continue;
    const data = await download(endpoint, token, repo, f.path);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, data);
    n++;
    if (rel === '.hydor/metrics') got.metrics = to;
    if (rel === '.hydor/scores') got.scores = to;
  }
  return { files: n, ...got };
}

/** What the program said for Hydor on a line of the log, or null for a line of the run's own. */
export function markOf(line: string): { word: string; rest: string } | null {
  if (!line.startsWith(MARK)) return null;
  const s = line.slice(MARK.length).trim();
  const sp = s.indexOf(' ');
  return sp < 0 ? { word: s, rest: '' } : { word: s.slice(0, sp), rest: s.slice(sp + 1) };
}

/** The run's record of its job, from what it had and what changed. */
export const hfInfo = (r: Pick<RunRecord, 'hf'>, change: Partial<HfRun>): HfRun => ({ ...(r.hf as HfRun), ...change });

/** A job's stage as the run's status: still going (waiting or running), or ended (and how). */
export function stageOf(stage: string | undefined): 'waiting' | 'running' | 'done' | 'failed' | 'cancelled' | 'deleted' | 'unknown' {
  switch ((stage ?? '').toUpperCase()) {
    case 'SCHEDULING':
      return 'waiting';
    case 'RUNNING':
      return 'running';
    case 'COMPLETED':
      return 'done';
    case 'ERROR':
      return 'failed';
    case 'CANCELED':
    case 'CANCELLED':
      return 'cancelled';
    case 'DELETED':
      return 'deleted';
    default:
      return 'unknown';
  }
}

/** The exit code a job's message gives ("Job failed with exit code: 1. Reason: Error"), if any. */
export function messageCode(message?: string | null): number | null {
  const m = /exit code:?\s*(-?\d+)/i.exec(message ?? '');
  return m ? Number(m[1]) : null;
}
