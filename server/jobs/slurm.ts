// The SLURM jobs agents submit, followed as jobs of their sessions. Sessions' tool calls are read for sbatch
// (sbatch.ts): the ids their output prints are confirmed on the host (it must know each with a submit time inside the
// call's own time), and a submission that printed none is asked of that host's queue. `job slurm` names others. Each is
// kept as a registered job (store.ts) with no process here; a look every minute at its host (squeue, and sacct for those
// that left the queue) says whether it waits, runs or how it ended, and Stop cancels it there (scancel). Hosts are
// reached with the app's own ssh (experiments/clusters.ts), one call to a host at a time.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { normalTags, type JobLog, type JobSlurmAdd, type JobSlurmAdded, type JobState } from '../../shared/jobs.ts';
import type { TimelineItem, ToolInfo } from '../../shared/types.ts';
import { HttpError } from '../auth.ts';
import { redact } from '../connections/vault.ts';
import { agentBaseEnv } from '../env.ts';
import { endOfSlurm, listClusters, parseSqueue, reasonWords, runSsh, sacctState, slurmEnded, slurmTime, sshWhy, getCluster, type SlurmState, type Ssh, type SshResult } from '../experiments/clusters.ts';
import { q } from '../experiments/capture.ts';
import { runsOfClusterJob } from '../experiments/records.ts';
import type { Deps } from '../features/types.ts';
import { WIN } from '../platform.ts';
import { plain, taskOutputPath } from '../tasklog.ts';
import { baseId, callWindow, hostKey, hostSaid, parseVia, printedIds, readCommand, SLACK_MS, taskCount, validHost, type CommandRead } from './sbatch.ts';
import { end, newId, said, save } from './schedule.ts';
import { activeRegistered, getRegistered, isEnded, jobKey, slurmRegistered, type Registered } from './store.ts';

/** SLURM on this computer: whether sbatch is on the agents' PATH, and how a script runs here. */
export interface LocalSlurm {
  has(): boolean;
  run: Ssh;
}

export interface SlurmOptions {
  /** How long a question to a host waits for others to the same host. */
  batchMs?: number;
  /** Between two looks at a host with jobs at work. */
  pollMs?: number;
  /** When a reading of a tool call is tried again, after its host could not be reached. */
  retryMs?: number[];
  local?: LocalSlurm;
}

const CALL_MS = 30_000;
/** The longest wait between two looks at a host that cannot be reached. */
const BACKOFF_MS = 5 * 60_000;
/** A job whose host has not been reached for this long ends, as nobody can say how. */
const LOST_MS = 3 * 24 * 3600_000;
/** Looks in a row that find a job neither queued nor ended before it is given up: when the accounting knows nothing of it, and when it still has it going or does not answer. */
const MISSING_UNKNOWN = 3;
const MISSING_STALE = 10;
/** A tool call that ended longer ago than this is old history (a transcript read again), whatever it says. */
const OLD_MS = 24 * 3600_000;
/** A background task that ran longer than this says too little of which jobs of the queue are its own. */
const OWN_QUEUE_MS = 3600_000;
/** The most of a background task's output read at once, and how far before what was new each read starts, for a line cut in two. */
const TASK_BYTES = 1 << 20;
const TASK_OVERLAP = 256;
/** The most bare numbers of one background task that are looked up. */
const TASK_IDS = 200;
const LOG_BYTES = 64 << 10;
const LOG_AGAIN_MS = 10_000;
const MAX_HANDLED = 20_000;
const SESSION_HOSTS = 5;
/** Hosts of an agent's ssh that are no cluster. */
const NOT_A_CLUSTER = /(^|@|\/\/)(git@|github\.com|gitlab\.com|bitbucket\.org|ssh\.dev\.azure\.com)/i;

const PENDING = /^(PENDING|REQUEUE)/i;
const LOST_WORDS = 'It left the queue, and the cluster’s accounting does not say how it ended';

export const whereSaid = (host: string) => (host ? hostSaid(host) : 'this computer');

// ---- running a script on a host -----------------------------------------------------------------------------------

const localRun: Ssh = (_host, script, o = {}) =>
  new Promise((resolve) => {
    let out = '';
    let err = '';
    let p;
    try {
      p = spawn('bash', ['-c', script], { env: agentBaseEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      return resolve({ code: 255, out: '', err: (e as Error).message });
    }
    const timer = setTimeout(() => p.kill('SIGKILL'), o.timeoutMs ?? CALL_MS);
    p.stdout.setEncoding('utf8').on('data', (d: string) => {
      if (out.length < 8 << 20) out += d;
    });
    p.stderr.setEncoding('utf8').on('data', (d: string) => {
      if (err.length < 64 << 10) err += d;
    });
    p.on('error', (e) => {
      clearTimeout(timer);
      resolve({ code: 255, out: '', err: e.message });
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 255, out, err });
    });
  });

const localSlurm: LocalSlurm = {
  has: () => !WIN && (agentBaseEnv().PATH ?? '').split(path.delimiter).some((d) => d && fs.existsSync(path.join(d, 'sbatch'))),
  run: localRun,
};

const NEEDS_SQUEUE = "command -v squeue >/dev/null 2>&1 || { echo 'squeue is not on the PATH there' >&2; exit 3; }";

/** The parts of a script's output, each after its line "@@name" or "@@name word". */
function sections(out: string): { name: string; arg: string; text: string }[] {
  const parts: { name: string; arg: string; lines: string[] }[] = [];
  for (const line of out.split('\n')) {
    const m = /^@@(\w+)(?: (\S+))?$/.exec(line);
    if (m) parts.push({ name: m[1], arg: m[2] ?? '', lines: [] });
    else parts.at(-1)?.lines.push(line);
  }
  return parts.map((p) => ({ name: p.name, arg: p.arg, text: p.lines.join('\n').trim() }));
}

const lastLineOf = (s: string) => s.trim().split('\n').pop() ?? '';

// ---- asking a host about jobs ----------------------------------------------------------------------------------------

/** A job as a host lists it, an array as one. */
export interface Listed {
  id: string;
  name: string;
  state: string;
  /** When it was submitted. */
  submit?: number;
  array?: boolean;
}

type Answer = { ok: true; jobs: Map<string, Listed>; /** Your jobs in its queue (asked for with `me`). */ mine: Listed[] | null } | { ok: false; why: string };

/** Lines "id|name|state|submit" (a name may have bars of its own), one job for each id. */
export function parseListed(out: string, zone?: string): Listed[] {
  const jobs = new Map<string, Listed>();
  for (const line of out.split('\n')) {
    const f = line.trim().split('|');
    if (f.length < 4 || !/^\d/.test(f[0])) continue;
    const id = baseId(f[0]);
    const state = f[f.length - 2].split(' ')[0];
    const was = jobs.get(id);
    const j: Listed = { id, name: f.slice(1, -2).join('|'), state, submit: slurmTime(f[f.length - 1], zone), array: was?.array || f[0].includes('_') || undefined };
    // Of an array's lines: one that runs says how it stands, and the earliest submit time when it came.
    if (was) {
      if (!PENDING.test(was.state) && !slurmEnded(was.state)) j.state = was.state;
      if (was.submit !== undefined) j.submit = Math.min(was.submit, j.submit ?? was.submit);
    }
    jobs.set(id, j);
  }
  return [...jobs.values()];
}

/** The script that asks about ids (squeue and sacct), and with `me` for your own jobs in the queue. */
export function askScript(ids: string[], me: boolean): string {
  const lines = [NEEDS_SQUEUE, `printf '@@z\\n'; date +%z`];
  if (ids.length) {
    const list = ids.join(',');
    lines.push(`o=$(squeue -h -j ${list} -o '%i|%j|%T|%V' 2>&1); printf '@@q %s\\n%s\\n' "$?" "$o"`);
    lines.push(`o=$(sacct -n -P -X -j ${list} -o JobID,JobName,State,Submit 2>/dev/null); printf '@@a %s\\n%s\\n' "$?" "$o"`);
  }
  if (me) lines.push(`o=$(squeue --me -h -o '%i|%j|%T|%V' 2>&1); printf '@@m %s\\n%s\\n' "$?" "$o"`);
  return lines.join('\n');
}

/** Why an SSH call failed, for a sentence that already says the host could not be reached. */
const sshTrouble = (r: SshResult) => sshWhy(r).replace(/^Could not reach it: /, '');

function readAnswer(r: SshResult, ids: string[], me: boolean): Answer {
  if (r.code !== 0) return { ok: false, why: sshTrouble(r) };
  const parts = sections(r.out);
  const part = (name: string) => parts.find((p) => p.name === name);
  const zone = part('z')?.text;
  const jobs = new Map<string, Listed>();
  if (ids.length) {
    const sq = part('q');
    const sa = part('a');
    const acct = sa?.arg === '0' ? parseListed(sa.text, zone) : [];
    const queue = sq?.arg === '0' ? parseListed(sq.text, zone) : [];
    // squeue errs for ids it has forgotten: an answer. Any other failure of it, with nothing from sacct, is none.
    if (sq?.arg !== '0' && !/invalid job id/i.test(sq?.text ?? '') && !acct.length) return { ok: false, why: lastLineOf(sq?.text ?? '') || 'squeue did not answer' };
    for (const j of acct) jobs.set(j.id, j);
    for (const j of queue) jobs.set(j.id, { ...j, array: j.array || jobs.get(j.id)?.array });
  }
  const m = part('m');
  return { ok: true, jobs, mine: me && m?.arg === '0' ? parseListed(m.text, zone) : null };
}

// ---- looking after followed jobs --------------------------------------------------------------------------------------

/** The script of one look at a host: its jobs in the queue, how those that left it ended, and where the new ones write. */
export function pollScript(jobs: { id: string; wantsOut: boolean }[]): string {
  const ids = jobs.map((j) => j.id);
  const lines = [
    NEEDS_SQUEUE,
    `printf '@@z\\n'; date +%z`,
    `o=$(squeue -h -j ${ids.join(',')} -o '%i|%T|%r|%M|%N|%S' 2>&1); printf '@@q %s\\n%s\\n' "$?" "$o"`,
    'gone=',
    `for i in ${ids.join(' ')}; do printf '%s\\n' "$o" | grep -Eq "^[[:space:]]*$i[_+|]" || gone="$gone,$i"; done`,
    `if [ -n "$gone" ]; then o=$(sacct -n -P -X -j "\${gone#,}" -o JobID,State,ExitCode,Elapsed,Start,End 2>/dev/null); printf '@@a %s\\n%s\\n' "$?" "$o"; fi`,
  ];
  for (const j of jobs) if (j.wantsOut) lines.push(`printf '@@o ${j.id}\\n'; scontrol show job ${j.id} 2>/dev/null | sed -n 's/^[[:space:]]*StdOut=//p' | head -n 1`);
  // (A job scontrol no longer knows is no failure of the look.)
  lines.push('true');
  return lines.join('\n');
}

interface Looked {
  zone?: string;
  /** squeue's lines of each job that is in the queue. */
  queue: Map<string, (SlurmState & { id: string })[]>;
  /** sacct's lines of each job that left it: the id as written, and the rest. */
  acct: Map<string, { id: string; rest: string; start: string; ended: string }[]>;
  /** sacct answered. */
  acctOk: boolean;
  out: Map<string, string>;
}

function readLook(r: SshResult): Looked | { why: string } {
  if (r.code !== 0) return { why: sshTrouble(r) };
  const parts = sections(r.out);
  const sq = parts.find((p) => p.name === 'q');
  if (!sq) return { why: lastLineOf(r.err || r.out) || 'It gave no answer' };
  if (sq.arg !== '0' && !/invalid job id/i.test(sq.text)) return { why: lastLineOf(sq.text) || 'squeue did not answer' };
  const sa = parts.find((p) => p.name === 'a');
  const looked: Looked = { zone: parts.find((p) => p.name === 'z')?.text, queue: new Map(), acct: new Map(), acctOk: sa?.arg === '0', out: new Map() };
  if (sq.arg === '0') {
    for (const line of sq.text.split('\n')) {
      const written = line.trim().split('|')[0];
      for (const [id, s] of parseSqueue(line)) {
        const key = baseId(id);
        if (key) looked.queue.set(key, [...(looked.queue.get(key) ?? []), { ...s, id: written }]);
      }
    }
  }
  if (sa?.arg === '0') {
    for (const line of sa.text.split('\n')) {
      const f = line.trim().split('|');
      const key = baseId(f[0] ?? '');
      if (!key || f.length < 3) continue;
      looked.acct.set(key, [...(looked.acct.get(key) ?? []), { id: f[0], rest: f.slice(1, 4).join('|'), start: f[4] ?? '', ended: f[5] ?? '' }]);
    }
  }
  for (const p of parts) if (p.name === 'o') looked.out.set(p.arg, p.text.startsWith('/') ? lastLineOf(p.text).trim() : '');
  return looked;
}

type Change = { state: 'running' | 'queued' } | { end: JobState; at: number; reason?: string; exitCode?: number; unknown?: boolean } | null;

/** What one look says of a job, writing what it learns into it. */
export function judge(j: Registered, looked: Looked, now: number): Change {
  const s = j.slurm!;
  s.unreachable = s.lostSince = undefined;
  if (looked.out.has(s.id) && s.out === undefined) s.out = s.array ? '' : looked.out.get(s.id);
  const time = (t: string | undefined) => slurmTime(t, looked.zone);
  const inQueue = looked.queue.get(s.id) ?? [];
  if (inQueue.some((l) => l.id.includes('_'))) s.array = true;
  const live = inQueue.filter((l) => !slurmEnded(l.state));
  if (live.length) {
    s.missing = undefined;
    const running = live.filter((l) => !PENDING.test(l.state));
    if (running.length) {
      const started = running.map((l) => time(l.start)).filter((t): t is number => t !== undefined);
      j.startedAt = Math.min(j.startedAt ?? Infinity, ...started);
      if (!Number.isFinite(j.startedAt)) j.startedAt = now;
      s.why = s.starts = undefined;
      return { state: 'running' };
    }
    const words = reasonWords(live[0].reason);
    s.why = live[0].reason ? `In the cluster’s queue: ${words}` : 'In the cluster’s queue';
    const expected = live.map((l) => time(l.start)).filter((t): t is number => t !== undefined && t > now);
    s.starts = expected.length ? Math.min(...expected) : undefined;
    return { state: 'queued' };
  }

  // It left the queue (or squeue shows it ended): sacct says how it went.
  const lines = looked.acct.get(s.id) ?? [];
  if (lines.some((l) => l.id.includes('_'))) s.array = true;
  // One cancelled while it waited may be given a start: it ran for no time at all.
  const starts = lines
    .filter((l) => !(/^CANCELLED/i.test(l.rest) && /\|00:00:00$/.test(l.rest)))
    .map((l) => time(l.start))
    .filter((t): t is number => t !== undefined);
  const ends = lines.map((l) => time(l.ended)).filter((t): t is number => t !== undefined);
  const states = lines.map((l) => ({ id: l.id, s: sacctState(l.rest) })).filter((x): x is { id: string; s: SlurmState } => !!x.s?.state);
  const over = states.length > 0 && states.every((x) => slurmEnded(x.s.state));
  const finish = (state: JobState, o: { reason?: string; exitCode?: number } = {}): Change => {
    if (starts.length) j.startedAt = Math.min(j.startedAt ?? Infinity, ...starts);
    const at = ends.length ? Math.max(...ends) : now;
    // One that never started was cancelled while it waited.
    if (state === 'stopped' && !j.startedAt) return { end: 'cancelled', at, reason: j.stopAsked ? 'Stopped while it waited' : o.reason };
    return { end: state, at, reason: state === 'stopped' && j.stopAsked ? 'Stopped' : o.reason, exitCode: o.exitCode };
  };
  const fromState = (x: SlurmState): Change => {
    const e = endOfSlurm(x);
    // What it asked for is not known here: no word of the cluster's default.
    const why = /^OUT_OF_ME/i.test(x.state) ? 'The cluster stopped it for memory: give it more memory, or use a smaller batch' : e.why;
    return finish(j.stopAsked && e.status !== 'done' ? 'stopped' : e.status, { reason: why, exitCode: x.exitCode });
  };

  if (over) {
    s.missing = undefined;
    if (!s.array) return fromState(states[0].s);
    const count = (list: typeof states) => list.reduce((n, x) => n + taskCount(x.id), 0);
    const bad = states.filter((x) => !(x.s.state.toUpperCase() === 'COMPLETED' && !x.s.exitCode));
    if (!bad.length) return finish('done', { exitCode: 0 });
    if (j.stopAsked || bad.every((x) => x.s.state.toUpperCase().startsWith('CANCELLED'))) return finish('stopped', { reason: endOfSlurm(bad[0].s.state.toUpperCase().startsWith('CANCELLED') ? bad[0].s : { state: 'CANCELLED' }).why });
    return finish('failed', { reason: `${count(bad)} of ${count(states)} tasks failed` });
  }
  // No accounting, but squeue itself still shows how it ended.
  if (!lines.length && inQueue.length && !s.array) return fromState(inQueue[0]);
  s.missing = (s.missing ?? 0) + 1;
  if (s.missing >= (looked.acctOk && !lines.length ? MISSING_UNKNOWN : MISSING_STALE)) return { end: 'done', at: now, reason: LOST_WORDS, unknown: true };
  return null;
}

// ---- reading sessions' tool calls -----------------------------------------------------------------------------------

/** Tools in the "command" category that run no command of their own. */
const NO_COMMAND = new Set(['BashOutput', 'TaskOutput', 'KillShell', 'write_stdin']);
const runsShell = (t: ToolInfo) => t.name === 'mcp__hydor__run_with_secrets' || (t.category === 'command' && !NO_COMMAND.has(t.name));

function commandOf(t: ToolInfo): string {
  const c = (t.input as { command?: unknown } | undefined)?.command;
  if (typeof c === 'string' && c) return c;
  if (Array.isArray(c) && c.every((x) => typeof x === 'string')) {
    // ["bash", "-lc", script]: the script.
    return c.length === 3 && /^-\w*c$/.test(c[1]) ? c[2] : c.join(' ');
  }
  return t.title ?? '';
}

/** A call the person or a guard refused never ran. */
const refused = (t: ToolInfo) => !!t.blocked || (t.status === 'error' && /(doesn['’]t want to proceed|permission to use .{0,200}? (has been )?denied|request interrupted by user|rejected by (the )?user)/i.test(`${t.error ?? ''}\n${(t.output ?? '').slice(0, 600)}`));

/** A command that may have submitted something, as it is looked into. */
export interface Call {
  key: string;
  command: string;
  cwd: string;
  read: CommandRead;
  output: string;
  /** The ids to look for, when they are not all of those the output prints. */
  ids?: { said: string[]; bare: string[] };
  window: { from: number; to: number };
  /** Ask the queue when it submits and prints no id. */
  askQueue: boolean;
}

interface Task {
  key: string;
  taskId: string;
  command: string;
  cwd: string;
  start: number;
  since: number;
  seen: boolean;
  /** The size of its output when last read. */
  size: number;
  /** The ids it printed that were looked into: never asked about again. */
  asked: Set<string>;
  /** Bare numbers (--parsable) waiting to be looked up, and when some last were. */
  held: Set<string>;
  askedAt: number;
  /** It printed that sbatch failed. */
  failed: boolean;
}

/** What a file got between two of its sizes, from the start of a line a little before the earlier one: TASK_BYTES at most. */
function readAdded(file: string, from: number, to: number): string {
  // A file now shorter was written anew: all of it is new.
  const start = Math.max(0, from > to ? 0 : from - TASK_OVERLAP, to - TASK_BYTES);
  // One byte more, so a read that begins right at a line's start keeps that line.
  const at = Math.max(0, start - 1);
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(to - at);
    const text = buf.toString('utf8', 0, fs.readSync(fd, buf, 0, buf.length, at));
    if (!at) return text;
    const nl = text.indexOf('\n');
    return nl < 0 ? '' : text.slice(nl + 1);
  } finally {
    fs.closeSync(fd);
  }
}

export class SlurmJobs {
  private batchMs: number;
  private pollMs: number;
  private retryMs: number[];
  private local: LocalSlurm;
  /** Tool calls read already, by session and item. */
  private handled = new Set<string>();
  /** The ssh hosts each session's commands reached, the newest first. */
  private hosts = new Map<string, string[]>();
  /** Calls being looked into, by session: each keeps its session working meanwhile. */
  private busy = new Map<string, number>();
  /** Claude Code's background tasks, whose output is read as it grows and when they end. */
  private tasks = new Map<string, Task>();
  private waiting = new Map<string, { ids: Set<string>; me: boolean; answer: Promise<Answer> }>();
  /** One call to a host at a time. */
  private chains = new Map<string, Promise<unknown>>();
  private looks = new Map<string, { next: number; fails: number; going: boolean }>();
  private inflight = new Set<Promise<unknown>>();
  private logs = new Map<string, { at: number; log: JobLog }>();
  private timers = new Set<NodeJS.Timeout>();
  private closed = false;

  constructor(
    private d: () => Deps,
    o: SlurmOptions,
    /** Jobs were added or changed. */
    private changed: () => void,
    /** A session's count of calls being looked into changed. */
    private relist: (key: string) => void,
  ) {
    this.batchMs = o.batchMs ?? 3000;
    this.pollMs = o.pollMs ?? 60_000;
    this.retryMs = o.retryMs ?? [30_000, 120_000, 600_000];
    this.local = o.local ?? localSlurm;
  }

  private get db() {
    return this.d().db;
  }

  /** Whether a session has a submission being looked into: 1 or 0, beside its jobs. */
  looking(key: string): number {
    return this.busy.has(key) ? 1 : 0;
  }

  lookingSessions(): string[] {
    return [...this.busy.keys()];
  }

  close() {
    this.closed = true;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }

  /** Resolves when nothing is being asked of any host (the tests'). */
  async settle() {
    while (this.inflight.size) await Promise.allSettled([...this.inflight]);
  }

  private track<T>(p: Promise<T>): Promise<T> {
    this.inflight.add(p);
    void p.finally(() => this.inflight.delete(p)).catch(() => {});
    return p;
  }

  private later(ms: number, fn: () => void) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    t.unref();
    this.timers.add(t);
  }

  private run(host: string, script: string, timeoutMs = CALL_MS): Promise<SshResult> {
    return host ? runSsh(host, script, { timeoutMs }) : this.local.run('', script, { timeoutMs });
  }

  private inTurn<T>(host: string, fn: () => Promise<T>): Promise<T> {
    const next = (this.chains.get(host) ?? Promise.resolve()).catch(() => {}).then(fn);
    this.chains.set(host, next);
    return next;
  }

  /** Asks a host about ids, and with `me` for your jobs in its queue; questions that come close together share one call. */
  private ask(host: string, ids: string[], me: boolean): Promise<Answer> {
    let w = this.waiting.get(host);
    if (!w) {
      const asked = { ids: new Set<string>(), me: false, answer: null as unknown as Promise<Answer> };
      asked.answer = new Promise<Answer>((resolve, reject) => {
        this.later(this.batchMs, () => {
          this.waiting.delete(host);
          this.inTurn(host, async () => readAnswer(await this.run(host, askScript([...asked.ids], asked.me)), [...asked.ids], asked.me)).then(resolve, reject);
        });
      });
      this.waiting.set(host, (w = asked));
    }
    for (const id of ids) w.ids.add(id);
    w.me ||= me;
    return this.track(w.answer);
  }

  // ---- tool calls -------------------------------------------------------------------------------------------------

  /** A session's timeline items as they come (never those its transcript held when first read). */
  observe(key: string, items: TimelineItem[], now = Date.now()) {
    for (const it of items) {
      if (it.kind !== 'tool') continue;
      try {
        this.item(key, it.id, it.ts, it.tool, now);
      } catch (e) {
        console.error(`[jobs] reading ${key} for SLURM jobs: ${(e as Error).message}`);
      }
    }
  }

  private item(key: string, id: string, ts: number | undefined, t: ToolInfo, now: number) {
    if ((t.status !== 'ok' && t.status !== 'error') || !runsShell(t)) return;
    const command = commandOf(t);
    const output = t.output ?? '';
    const claude = key.startsWith('claude:');
    const task = claude && t.background && t.taskId ? t.taskId : undefined;
    const reaches = t.status === 'ok' && command.includes('ssh');
    const may = command.includes('sbatch') || output.includes('Submitted batch job');
    if (!reaches && !may && !task) return;
    // Codex's command that is still running: what it printed so far counts, and it is read whole once it has ended.
    const partial = !claude && !!t.background && t.exitCode == null && t.name === 'exec_command';
    const once = `${key}\n${id}${partial ? '\npartial' : ''}`;
    if (this.handled.has(once) || (partial && !output.includes('Submitted batch job'))) return;
    this.handled.add(once);
    if (this.handled.size > MAX_HANDLED) this.handled.delete(this.handled.values().next().value!);
    const window = callWindow({ ts, tool: t }, now);
    if (window.to < now - OLD_MS || refused(t)) return;
    const read = readCommand(command);
    if (reaches) this.reached(key, read.sshHosts);
    const cwd = t.cwd ?? this.d().sessions.summary(key)?.cwd ?? '';
    if (task) {
      this.tasks.set(`${key}\n${task}`, { key, taskId: task, command, cwd, start: window.from + SLACK_MS, since: now, seen: false, size: 0, asked: new Set(), held: new Set(), askedAt: 0, failed: false });
      return;
    }
    if (may) this.look({ key, command, cwd, read, output, window, askQueue: !partial });
  }

  private reached(key: string, hosts: string[]) {
    const clusters = hosts.filter((h) => !NOT_A_CLUSTER.test(h));
    if (clusters.length) this.hosts.set(key, [...new Set([...clusters, ...(this.hosts.get(key) ?? [])])].slice(0, SESSION_HOSTS));
  }

  /** Looks into a call, keeping its session working meanwhile; tried again later when its host could not be reached. */
  look(call: Call, attempt = 0) {
    const submits = call.read.submissions.length > 0;
    const { said: told, bare } = call.ids ?? printedIds(call.output, call.read.submissions.some((s) => s.parsable));
    if (!told.length && !bare.length && !(submits && call.askQueue)) return;
    const first = attempt === 0;
    if (first) {
      this.busy.set(call.key, (this.busy.get(call.key) ?? 0) + 1);
      this.relist(call.key);
    }
    void this.track(
      this.find(call, told, bare)
        .then((again) => {
          if (again && attempt < this.retryMs.length && !this.closed) this.later(this.retryMs[attempt], () => this.look(call, attempt + 1));
        })
        .catch((e) => console.error(`[jobs] looking for ${call.key}’s SLURM jobs: ${(e as Error).message}`))
        .finally(() => {
          if (!first) return;
          const n = this.busy.get(call.key)! - 1;
          if (n) this.busy.set(call.key, n);
          else this.busy.delete(call.key);
          this.relist(call.key);
        }),
    );
  }

  /** True when a host the command itself reaches did not answer, and something may still be there to find. */
  private async find(call: Call, told: string[], bare: string[]): Promise<boolean> {
    const { read, window } = call;
    const hasLocal = this.local.has();
    const usable = (h: string | null): h is string => h !== null && (h !== '' || hasLocal);
    const submitsOn = [...new Set(read.submissions.map((s) => s.host))].filter(usable);
    const own = new Set([...submitsOn, ...read.sshHosts]);
    const inWindow = (j: Listed) => j.submit !== undefined && j.submit >= window.from && j.submit <= window.to;
    let unanswered = false;
    let found = 0;
    const ids = [...told, ...bare];
    if (ids.length) {
      // The command's own hosts, this computer, the clusters of Experiments, then where the session's ssh went before.
      const there = [
        ...submitsOn.filter((h) => h !== ''),
        ...read.sshHosts,
        ...(hasLocal ? [''] : []),
        ...listClusters(this.db)
          .filter((c) => c.kind === 'slurm')
          .map((c) => c.host),
        ...(this.hosts.get(call.key) ?? []),
      ];
      let left = ids;
      for (const host of [...new Set(there)]) {
        if (!left.length) break;
        const a = await this.ask(host, left, false);
        if (!a.ok) {
          unanswered ||= own.has(host);
          continue;
        }
        left = left.filter((id) => {
          const j = a.jobs.get(id);
          if (!j || !inWindow(j)) return true;
          found++;
          this.take(host, j, call);
          return false;
        });
      }
      if (!left.length) return false;
    }
    // It submits and said no id that holds: its host's queue is asked what came while it ran.
    const failedOutright = read.submissions.length === 1 && /sbatch: error: Batch job submission failed/.test(call.output);
    if (!told.length && !found && call.askQueue && !failedOutright) {
      for (const host of submitsOn) {
        const a = await this.ask(host, [], true);
        if (!a.ok || !a.mine) {
          unanswered = true;
          continue;
        }
        for (const j of a.mine) if (inWindow(j)) this.take(host, j, call);
      }
    }
    return unanswered;
  }

  // ---- registering -----------------------------------------------------------------------------------------------

  /** A run of Experiments has this job: Experiments submits and follows its own. */
  private ofExperiments(id: string, host: string, name: string): boolean {
    return runsOfClusterJob(this.db, id).some((r) => {
      const cluster = r.where?.startsWith('cluster:') ? getCluster(this.db, r.where.slice('cluster:'.length)) : null;
      return name.startsWith('hydor-') || (!!cluster && hostKey(cluster.host) === hostKey(host));
    });
  }

  /** The job kept for this id of this host, whoever's: also under another of the host's names, when it was submitted at the same second. */
  private followed(host: string, j: { id: string; submit?: number }): Registered | undefined {
    return slurmRegistered(this.db).find((r) => r.slurm!.id === j.id && (hostKey(r.slurm!.host) === hostKey(host) || (j.submit !== undefined && r.slurm!.submitted === j.submit)));
  }

  private add1(host: string, j: Listed, o: { session?: string; runId?: string; command: string; cwd: string; name?: string; etaMs?: number; tags?: string[] }): Registered {
    const now = Date.now();
    const waits = PENDING.test(j.state) || slurmEnded(j.state);
    const tags = normalTags(o.tags);
    const job: Registered = {
      id: newId(this.db),
      state: waits ? 'queued' : 'running',
      name: said(o.name || j.name, 200) || `SLURM ${j.id}`,
      command: said(o.command, 20_000),
      cwd: o.cwd,
      pid: 0,
      log: '',
      after: [],
      etaMs: o.etaMs,
      tags: tags.length ? tags : undefined,
      tagsBy: tags.length ? 'agent' : undefined,
      session: o.session,
      runId: o.runId,
      queuedAt: Math.min(now, j.submit ?? now),
      slurm: { host, id: j.id, array: j.array, submitted: j.submit, ...(waits ? { why: 'In the cluster’s queue' } : {}) },
    };
    save(this.db, job);
    this.soon(host);
    return job;
  }

  private take(host: string, j: Listed, call: Call) {
    if (this.followed(host, j) || this.ofExperiments(j.id, host, j.name)) return;
    this.add1(host, j, { session: call.key, command: call.command, cwd: call.cwd });
    this.changed();
  }

  /** `job slurm`: follows jobs named by their ids, each looked up on its host first. */
  async add(b: Partial<JobSlurmAdd>, who: { session?: string; runId?: string }): Promise<{ added: JobSlurmAdded['jobs']; tags: string[] }> {
    const given = Array.isArray(b.ids) ? b.ids.map((i) => String(i).trim()).filter(Boolean) : [];
    if (!given.length || given.length > 100 || !given.every((i) => /^\d{1,12}([_+][\w[\]%,:-]*)?$/.test(i))) throw new HttpError(400, 'Which SLURM jobs? Their ids, such as 123456 (100 at most)');
    const ids = [...new Set(given.map(baseId))];
    let host = '';
    let dropped: string[] = [];
    if (b.via) {
      const via = parseVia(String(b.via));
      if ('error' in via) throw new HttpError(400, via.error);
      ({ host, dropped } = via);
    } else if (b.host) {
      host = String(b.host).trim();
      if (!validHost(host)) throw new HttpError(400, 'Give the host as you would type it after ssh');
    } else if (!this.local.has()) throw new HttpError(400, 'sbatch is not on this computer: say where the jobs are, such as --via "ssh login.example.org"');
    const a = await this.ask(host, ids, false);
    const options = dropped.length ? `. Of ssh’s options only -p and -l are kept: put ${dropped.join(', ')} in ~/.ssh/config` : '';
    if (!a.ok) throw new HttpError(502, `Cannot reach ${whereSaid(host)} to check it: ${a.why}${options}`);
    const missing = ids.filter((id) => !a.jobs.has(id));
    if (missing.length) throw new HttpError(400, `There is no SLURM job ${missing.join(', ')} on ${whereSaid(host)}${options}`);
    const theirs = ids.find((id) => this.ofExperiments(id, host, a.jobs.get(id)!.name));
    if (theirs) throw new HttpError(400, `SLURM job ${theirs} is a run of Experiments, which follows it already`);
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    const tags = normalTags(b.tags);
    const etaMs = typeof b.etaMs === 'number' && Number.isFinite(b.etaMs) && b.etaMs > 0 ? Math.round(b.etaMs) : undefined;
    const added = ids.map((id) => {
      const listed = a.jobs.get(id)!;
      const had = this.followed(host, listed);
      if (had) {
        // Followed already (its sbatch was seen): what is said of it now is what it is.
        if (!isEnded(had.state)) {
          Object.assign(had, { ...(name ? { name: said(name, 200) } : {}), ...(etaMs ? { etaMs } : {}), ...(tags.length ? { tags, tagsBy: 'agent' as const } : {}) });
          save(this.db, had);
        }
        return { id: had.id, slurm: id, host: had.slurm!.host, name: had.name, state: had.state, already: true as const };
      }
      const job = this.add1(host, listed, { ...who, command: '', cwd: typeof b.cwd === 'string' ? b.cwd.slice(0, 4000) : '', name, etaMs, tags });
      return { id: job.id, slurm: id, host, name: job.name, state: job.state };
    });
    this.changed();
    return { added, tags };
  }

  // ---- background tasks --------------------------------------------------------------------------------------------

  /** Reads what Claude Code's background commands add to their output, and once more when each ends. */
  private checkTasks(now: number) {
    if (!this.tasks.size) return;
    const work = new Map(this.d().sessions.backgroundWork().map((w) => [w.key, w]));
    for (const [at, t] of this.tasks) {
      const w = work.get(t.key);
      const running = !!w?.running.some((x) => x.id === t.taskId);
      const ended = w?.ended.find((x) => x.id === t.taskId);
      t.seen ||= running;
      // Just started, it may not be listed yet.
      const over = !!ended || (!running && (t.seen || now - t.since > 60_000));
      if (over || now - t.since > OLD_MS) this.tasks.delete(at);
      const session = this.d().sessions.summary(t.key);
      const file = session ? taskOutputPath(session.id, t.taskId) : null;
      const due = () => t.held.size > 0 && now - t.askedAt >= this.pollMs;
      let output = '';
      try {
        if (!file) continue;
        const size = fs.statSync(file).size;
        if (!over && size === t.size && !due()) continue;
        output = plain(readAdded(file, t.size, size));
        // A line still being written waits for its end.
        if (!over) output = output.slice(0, output.lastIndexOf('\n') + 1);
        t.size = size;
      } catch {
        continue;
      }
      const read = readCommand(t.command);
      if (!t.command.includes('sbatch') && !output.includes('Submitted batch job') && !t.held.size) continue;
      t.failed ||= output.includes('sbatch: error: Batch job submission failed');
      const printed = printedIds(output, read.submissions.some((s) => s.parsable));
      const said = printed.said.filter((id) => !t.asked.has(id));
      for (const id of printed.bare) if (!t.asked.has(id) && t.asked.size + t.held.size < TASK_IDS) t.held.add(id);
      for (const id of said) t.held.delete(id);
      // A bare number may be any line of a log the task goes on to follow: while it runs, they are looked up no more
      // often than a host is polled, unless there is a call to make anyway.
      const bare = over || said.length || due() ? [...t.held] : [];
      if (!over && !said.length && !bare.length) continue;
      const until = ended?.endedAt ?? now;
      const askQueue = over && !t.asked.size && until - t.start <= OWN_QUEUE_MS && !(t.failed && read.submissions.length === 1);
      this.look({ key: t.key, command: t.command, cwd: t.cwd, read, output, ids: { said, bare }, window: { from: t.start - SLACK_MS, to: until + SLACK_MS }, askQueue });
      for (const id of [...said, ...bare]) t.asked.add(id);
      if (bare.length) t.askedAt = now;
      for (const id of bare) t.held.delete(id);
    }
  }

  // ---- looking at followed jobs ----------------------------------------------------------------------------------------

  /** Has a host looked at as soon as may be. */
  private soon(host: string) {
    const l = this.looks.get(host);
    if (l) l.next = 0;
  }

  tick(now: number) {
    this.checkTasks(now);
    void this.pollDue(now);
  }

  /** Looks at every host with jobs at work whose turn has come; resolves when those looks are done. */
  async pollDue(now: number): Promise<void> {
    const hosts = new Set(activeRegistered(this.db).flatMap((j) => (j.slurm ? [j.slurm.host] : [])));
    const going: Promise<void>[] = [];
    for (const host of hosts) {
      const l = this.looks.get(host) ?? { next: 0, fails: 0, going: false };
      this.looks.set(host, l);
      if (l.going || now < l.next) continue;
      l.going = true;
      // Whatever asks for a look while this one goes (a job added, a Stop) gets one after it.
      l.next = Infinity;
      going.push(
        this.track(
          this.inTurn(host, () => this.pollHost(host, now))
            .then((reached) => {
              l.fails = reached ? 0 : l.fails + 1;
              const wait = reached ? this.pollMs : Math.min(this.pollMs * 2 ** (l.fails - 1), BACKOFF_MS);
              l.next = l.next === 0 ? 0 : now + wait;
            })
            .catch((e) => {
              l.next = now + this.pollMs;
              console.error(`[jobs] looking at ${whereSaid(host)}: ${(e as Error).message}`);
            })
            .finally(() => {
              l.going = false;
            }),
        ),
      );
    }
    await Promise.all(going);
  }

  /** One look at a host: one call, whatever it has. False when it did not answer. */
  private async pollHost(host: string, now: number): Promise<boolean> {
    const jobs = activeRegistered(this.db).filter((j) => j.slurm?.host === host);
    if (!jobs.length) return true;
    const looked = readLook(await this.run(host, pollScript(jobs.map((j) => ({ id: j.slurm!.id, wantsOut: j.slurm!.out === undefined })))));
    let changed = false;
    for (const asked of jobs) {
      // As it is now: stopped or retagged while the host was asked, perhaps.
      const j = getRegistered(this.db, jobKey(asked.id));
      if (!j?.slurm || isEnded(j.state)) continue;
      const before = JSON.stringify(j);
      if ('why' in looked) {
        j.slurm.unreachable = looked.why.slice(0, 400);
        j.slurm.lostSince ??= now;
        if (now - j.slurm.lostSince >= LOST_MS) {
          j.exitUnknown = true;
          end(this.db, j, 'done', now, { reason: host ? `Hydor could not reach ${hostSaid(host)} to check it for 3 days` : 'Hydor could not reach SLURM on this computer for 3 days' });
          changed = true;
          continue;
        }
      } else {
        const to = judge(j, looked, now);
        if (to && 'end' in to) {
          if (to.unknown) j.exitUnknown = true;
          end(this.db, j, to.end, to.at, { reason: to.reason, exitCode: to.exitCode });
          changed = true;
          continue;
        }
        if (to) j.state = to.state;
      }
      if (JSON.stringify(j) === before) continue;
      save(this.db, j);
      changed = true;
    }
    if (changed) this.changed();
    return !('why' in looked);
  }

  // ---- stopping and output -------------------------------------------------------------------------------------------

  /** Cancels a followed job on its host; the next look says it is cancelled. */
  async stop(j: Registered): Promise<void> {
    const { host, id } = j.slurm!;
    const r = await this.run(host, `command -v scancel >/dev/null 2>&1 || { echo 'scancel is not on the PATH there' >&2; exit 3; }\nscancel ${id} 2>&1`);
    if (r.code !== 0) throw new HttpError(502, `Cannot cancel it on ${whereSaid(host)}: ${lastLineOf(r.out) || sshTrouble(r)}`);
    const now = getRegistered(this.db, jobKey(j.id));
    if (now && !isEnded(now.state)) {
      now.stopAsked = Date.now();
      save(this.db, now);
    }
    this.soon(host);
  }

  /** The end of its SLURM output file, read over ssh (not more often than every few seconds). */
  async log(j: Registered): Promise<JobLog | null> {
    const { host, out } = j.slurm!;
    if (!out) return null;
    const had = this.logs.get(j.id);
    if (had && Date.now() - had.at < LOG_AGAIN_MS) return had.log;
    const file = q(out);
    const r = await this.run(host, `[ -r ${file} ] || exit 4\nprintf '%s %s\\n' "$(wc -c < ${file} | tr -d ' ')" "$(date -r ${file} +%s 2>/dev/null || echo 0)"\ntail -c ${LOG_BYTES} ${file}`);
    if (r.code === 4) return null;
    if (r.code !== 0) throw new HttpError(502, `Cannot reach ${whereSaid(host)} to read its output: ${sshTrouble(r)}`);
    const nl = r.out.indexOf('\n');
    const [size, mtime] = r.out.slice(0, nl).split(' ').map(Number);
    const truncated = size > LOG_BYTES;
    let text = r.out.slice(nl + 1);
    // A cut tail starts mid-line.
    if (truncated) text = text.slice(text.indexOf('\n') + 1);
    const log: JobLog = { text: redact(plain(text)), size, truncated, updatedAt: mtime ? mtime * 1000 : Date.now() };
    this.logs.set(j.id, { at: Date.now(), log });
    if (this.logs.size > 50) this.logs.delete(this.logs.keys().next().value!);
    return log;
  }
}
