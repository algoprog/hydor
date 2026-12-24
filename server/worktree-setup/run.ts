// Runs a worktree's commands in the background: each in bash, in the worktree, its output into a file. They are processes
// of their own, so they go on while the app restarts; what is known of them is in a folder per worktree in the data
// folder, and the app reads it again when it starts.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { RepositoryCommands, WorktreeCommands, WorktreeStep } from '../../shared/worktree-setup.ts';
import type { WorktreeInfo } from '../../shared/types.ts';
import { config } from '../config.ts';
import { agentBaseEnv } from '../env.ts';
import { bashPath, killTree, noShell, WIN } from '../platform.ts';

export type StepName = 'setup' | 'start' | 'cleanup';

interface Step {
  command: string;
  at: number;
  endedAt?: number;
  code?: number;
  /** It was stopped on purpose, by the person or because the session was put away. */
  stopped?: true;
}

export interface WorktreeRun {
  worktree: WorktreeInfo;
  commands: WorktreeCommands;
  port: number;
  steps: Partial<Record<StepName, Step>>;
  /** The repository's own commands, while the person has not said whether they may run (and the project's, to add them to). */
  ask?: RepositoryCommands;
  own?: WorktreeCommands;
}

/** A setup or clean-up that runs longer than this is stopped. */
export const limits = { setupMs: 30 * 60_000, cleanupMs: 2 * 60_000 };
/** How much of the end of an output is shown. */
const TAIL = 6000;

const root = () => path.join(config.dataDir, 'worktree-runs');
export const folderOf = (worktree: string) => path.join(root(), crypto.createHash('sha1').update(path.resolve(worktree)).digest('hex').slice(0, 16));
export const fileOf = (worktree: string, step: StepName, what: 'log' | 'exit' | 'pid' | 'sh') => path.join(folderOf(worktree), `${step}.${what}`);

export function readRun(worktree: string): WorktreeRun | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(folderOf(worktree), 'run.json'), 'utf8'));
  } catch {
    return null;
  }
}

export function writeRun(r: WorktreeRun) {
  const dir = folderOf(r.worktree.path);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const f = path.join(dir, 'run.json');
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(r), { mode: 0o600 });
  fs.renameSync(`${f}.tmp`, f);
}

export function allRuns(): WorktreeRun[] {
  try {
    return fs.readdirSync(root()).flatMap((d) => {
      try {
        return [JSON.parse(fs.readFileSync(path.join(root(), d, 'run.json'), 'utf8')) as WorktreeRun];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

export const forget = (worktree: string) => fs.rmSync(folderOf(worktree), { recursive: true, force: true });

/** Whether nothing listens on a port, at any of this computer's addresses (one on 127.0.0.1 alone would miss some). */
const portFree = (port: number) =>
  new Promise<boolean>((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(false));
    s.listen(port, () => s.close(() => resolve(true)));
  });

/**
 * A port for a worktree's dev server, which starts only once the setup is done, minutes later perhaps: from below the
 * range systems take ports from for connections (32768 and up), and no other worktree's.
 */
export async function freePort(): Promise<number> {
  const taken = new Set(allRuns().map((r) => r.port));
  for (let i = 0; i < 200; i++) {
    const port = 20_000 + crypto.randomInt(10_000);
    if (!taken.has(port) && (await portFree(port))) return port;
  }
  throw new Error('No free port for this worktree');
}

const num = (f: string): number | null => {
  try {
    const t = fs.readFileSync(f, 'utf8').trim();
    return /^-?\d+$/.test(t) ? Number(t) : null;
  } catch {
    return null;
  }
};

/** Whether the process a step started is still the one with its id. */
function alive(worktree: string, step: StepName): boolean {
  const pid = num(fileOf(worktree, step, 'pid'));
  if (!pid || pid < 2) return false;
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(folderOf(worktree));
  } catch {
    return !fs.existsSync('/proc/self'); // no /proc (macOS, Windows): alive is what can be known
  }
}

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Starts one of a worktree's commands; what an earlier run of it left goes. */
export function launch(r: WorktreeRun, step: StepName, command: string) {
  const bash = bashPath();
  if (!bash) throw new Error(noShell()!);
  const wt = r.worktree.path;
  fs.mkdirSync(folderOf(wt), { recursive: true, mode: 0o700 });
  const f = (what: 'log' | 'exit' | 'pid' | 'sh') => fileOf(wt, step, what);
  for (const what of ['exit', 'pid'] as const) fs.rmSync(f(what), { force: true });
  fs.writeFileSync(f('sh'), `${command}\n`, { mode: 0o600 });
  fs.writeFileSync(f('log'), '', { mode: 0o600 });
  r.steps[step] = { command, at: Date.now() };
  writeRun(r);
  // -e: the first command that fails ends it.
  const script = [`echo $$ > ${q(f('pid'))}`, "trap '' HUP", `${q(bash)} -e ${q(f('sh'))} >> ${q(f('log'))} 2>&1 < /dev/null`, 'code=$?', `echo $code > ${q(`${f('exit')}.tmp`)} && mv ${q(`${f('exit')}.tmp`)} ${q(f('exit'))}`].join('\n');
  const env = { ...agentBaseEnv(), HYDOR_WORKTREE: wt, HYDOR_REPO: r.worktree.repo, HYDOR_PORT: String(r.port) };
  const p = spawn(bash, ['-c', script], { cwd: wt, env, detached: true, stdio: 'ignore', windowsHide: true });
  p.on('error', (e) => {
    fs.appendFileSync(f('log'), `${e.message}\n`);
    fs.writeFileSync(f('exit'), '127\n');
  });
  p.unref();
}

/** Brings a step up to date with its files: whether it ended, and how. True when it did just now. */
export function settle(r: WorktreeRun, step: StepName): boolean {
  const s = r.steps[step];
  if (!s || s.endedAt) return false;
  const code = num(fileOf(r.worktree.path, step, 'exit'));
  const limit = step === 'setup' ? limits.setupMs : step === 'cleanup' ? limits.cleanupMs : Infinity;
  if (code === null) {
    // Just started: its process has not written its id yet.
    if (alive(r.worktree.path, step) || Date.now() - s.at < 5000) {
      if (Date.now() - s.at < limit) return false;
      halt(r, step);
      fs.appendFileSync(fileOf(r.worktree.path, step, 'log'), `\nStopped by Hydor: it ran for more than ${Math.round(limit / 60_000)} minutes.\n`);
      s.code = 124;
    } else s.code = s.stopped ? undefined : 1; // it was killed, or the computer restarted
  } else s.code = code;
  s.endedAt = Date.now();
  writeRun(r);
  return true;
}

/** Ends a step's process and all it started. */
function halt(r: WorktreeRun, step: StepName) {
  const pid = alive(r.worktree.path, step) ? num(fileOf(r.worktree.path, step, 'pid')) : null;
  if (!pid) return;
  killTree(pid);
  if (!WIN) setTimeout(() => alive(r.worktree.path, step) && killTree(pid, 'SIGKILL'), 5000).unref();
}

export function stop(r: WorktreeRun, step: StepName) {
  const s = r.steps[step];
  if (!s || s.endedAt) return;
  s.stopped = true;
  halt(r, step);
  s.endedAt = Date.now();
  writeRun(r);
}

/** The end of what a step printed, its colours and rewritten lines taken out. */
export function tail(worktree: string, step: StepName, max = TAIL): string {
  try {
    const f = fileOf(worktree, step, 'log');
    const size = fs.statSync(f).size;
    const fd = fs.openSync(f, 'r');
    try {
      const n = Math.min(size, max * 2);
      const b = Buffer.alloc(n);
      fs.readSync(fd, b, 0, n, size - n);
      const text = b
        .toString('utf8')
        .replace(/\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07/g, '')
        .replace(/[^\n]*\r(?!\n)/g, '')
        .trimEnd();
      return text.length > max ? text.slice(-max).replace(/^[^\n]*\n/, '') : text;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
}

export function stepView(r: WorktreeRun, step: StepName): WorktreeStep | undefined {
  const s = r.steps[step];
  if (!s) return undefined;
  settle(r, step);
  return {
    command: s.command,
    state: !s.endedAt ? 'running' : s.stopped ? 'stopped' : s.code === 0 ? 'done' : 'failed',
    at: s.at,
    ...(s.endedAt ? { endedAt: s.endedAt } : {}),
    ...(s.code !== undefined ? { code: s.code } : {}),
    output: tail(r.worktree.path, step),
  };
}
