// Work agents left running on its own: processes that carry an agent's marks (env.ts) and have left its process tree
// (setsid, nohup, a trailing &, also from run_with_secrets). This reads the computer's processes and picks them out;
// index.ts makes each a job of its session. Linux reads /proc, macOS asks `ps`; elsewhere nothing is found.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { endianness } from 'node:os';
import path from 'node:path';
import { MARKS } from './env.ts';
import { runsJob } from './gather.ts';

export interface Proc {
  pid: number;
  ppid: number;
  pgid: number;
  /** When it started, as processAlive (schedule.ts) compares it on Linux (clock ticks since the computer did); as `ps` words it on macOS. */
  start: string;
  comm: string;
  /** Its arguments joined by spaces. */
  cmd: string;
  /** The session and the run of its agent, when it is marked. */
  session?: string;
  run?: string;
  /** A run of Experiments, which Experiments follows. */
  experiment?: boolean;
}

type Marks = Pick<Proc, 'session' | 'run' | 'experiment'>;

/** Programs that put themselves in the background to serve others, which is no work of the agent's. */
const NOT_WORK = new Set(['gpg-agent', 'ssh-agent', 'keyboxd', 'dirmngr', 'scdaemon', 'dbus-daemon', 'dbus-launch', 'git', 'watchman', 'sccache']);
/** An ssh connection kept open for later commands (ControlPersist). */
const SSH_MUX = /^ssh: .*\[mux\]$/;
/** The most parents walked up from a process: a guard against a loop in a list read while processes came and went. */
const MAX_DEPTH = 200;

const marked = (p: Proc | undefined) => !!p && (p.session !== undefined || p.run !== undefined);

// ---- a tool's shell, left behind --------------------------------------------------------------------------------------

/**
 * The shell an agent's program runs a tool's command in (Claude Code's reads its snapshot first): `cd x && setsid … &`
 * leaves a copy of it waiting. Its words are the program's, not the work's.
 */
const TOOL_SHELL = /[\\/]shell-snapshots[\\/]snapshot-/;

function onlyChild(procs: Map<number, Proc>, p: Proc): Proc | undefined {
  let found: Proc | undefined;
  for (const c of procs.values()) {
    if (c.ppid !== p.pid) continue;
    if (found) return undefined;
    found = c;
  }
  return found;
}

/** Past a tool's shell that only waits for a command that took a group of its own: that command is the work, and is stopped as one. */
function waitedFor(procs: Map<number, Proc>, p: Proc): Proc {
  for (let depth = 0; depth < MAX_DEPTH && TOOL_SHELL.test(p.cmd); depth++) {
    const child = onlyChild(procs, p);
    if (!child || child.pgid !== child.pid) break;
    p = child;
  }
  return p;
}

/**
 * What a found process is doing, and which process says where it writes: itself; but for a tool's shell the one command
 * under it, or when there is not one (a loop in the background) the words the agent gave the tool.
 */
export function workOf(procs: Map<number, Proc>, p: Proc): { at: Proc; command: string } {
  for (let depth = 0; depth < MAX_DEPTH && TOOL_SHELL.test(p.cmd); depth++) {
    const child = onlyChild(procs, p);
    if (!child) break;
    p = child;
  }
  const given = TOOL_SHELL.test(p.cmd) ? /\beval '([\s\S]*)'(?: < \/dev\/null)? && pwd -P >\| \S+/.exec(p.cmd)?.[1]?.replaceAll(`'"'"'`, "'") : undefined;
  return { at: p, command: given || p.cmd || p.comm };
}

// ---- Linux ------------------------------------------------------------------------------------------------------------

/** What was read of a process once: its arguments and marks. Read again only when it becomes another program. */
const read = new Map<number, Marks & { start: string; comm: string; cmd: string }>();

function statOf(pid: number): { state: string; ppid: number; pgid: number; start: string; comm: string } | null {
  try {
    const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    // The name is in brackets and may hold spaces and brackets itself: the fields follow the last one.
    const close = s.lastIndexOf(')');
    const f = s.slice(close + 2).split(' ');
    return { state: f[0]!, ppid: Number(f[1]), pgid: Number(f[2]), start: f[19]!, comm: s.slice(s.indexOf('(') + 1, close) };
  } catch {
    return null;
  }
}

/** A file of /proc as its NUL-separated entries; none when it cannot be read (gone, or kept from us). */
function entries(file: string): string[] {
  try {
    const out = fs.readFileSync(file).toString('utf8').split('\0');
    while (out.length && !out[out.length - 1]) out.pop();
    return out;
  } catch {
    return [];
  }
}

/** The marks among variables, each `NAME=value`. */
function marksOf(vars: string[]): Marks {
  const value = (name: string) => vars.find((v) => v.startsWith(`${name}=`))?.slice(name.length + 1) || undefined;
  const out: Marks = {};
  const session = value(MARKS.session);
  const run = value(MARKS.run);
  if (session) out.session = session;
  if (run) out.run = run;
  if (value(MARKS.experiment)) out.experiment = true;
  return out;
}

function linuxProcesses(): Map<number, Proc> {
  const uid = process.getuid!();
  const out = new Map<number, Proc>();
  for (const name of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(name)) continue;
    try {
      if (fs.statSync(`/proc/${name}`).uid !== uid) continue;
    } catch {
      continue;
    }
    const pid = Number(name);
    // Read every time: a process's parent and group change when its parent dies.
    const s = statOf(pid);
    if (!s || s.state === 'Z' || s.state === 'X') continue;
    let r = read.get(pid);
    if (!r || r.start !== s.start || r.comm !== s.comm) {
      const args = entries(`/proc/${pid}/cmdline`);
      r = { start: s.start, comm: s.comm, cmd: args.join(' '), ...marksOf(entries(`/proc/${pid}/environ`)) };
      // One with no arguments yet is being replaced by another program: read again at the next look.
      if (args.length) read.set(pid, r);
    }
    out.set(pid, { ...r, pid, ppid: s.ppid, pgid: s.pgid });
  }
  for (const pid of read.keys()) if (!out.has(pid)) read.delete(pid);
  // Another user's processes above ours (sudo, sshd) are walked through too, so what runs under them is seen to be in a tree.
  for (const p of [...out.values()]) {
    for (let up = p.ppid; up > 1 && !out.has(up); ) {
      const s = statOf(up);
      if (!s) break;
      out.set(up, { pid: up, ppid: s.ppid, pgid: s.pgid, start: s.start, comm: s.comm, cmd: '' });
      up = s.ppid;
    }
  }
  return out;
}

const LITTLE_ENDIAN = endianness() === 'LE';
const LOOPBACK_V6 = LITTLE_ENDIAN ? '00000000000000000000000001000000' : '00000000000000000000000000000001';
const MAPPED_V4 = LITTLE_ENDIAN ? '0000000000000000FFFF0000' : '00000000000000000000FFFF';

/** TCP listeners in this network namespace, by socket inode. The kernel prints addresses in native-endian words. */
export function tcpListeners(): Map<string, boolean> {
  const listeners = new Map<string, boolean>();
  for (const table of ['tcp', 'tcp6']) {
    let rows: string;
    try {
      rows = fs.readFileSync(`/proc/net/${table}`, 'utf8');
    } catch {
      continue;
    }
    for (const row of rows.split('\n')) {
      const fields = row.trim().split(/\s+/);
      if (fields[3] !== '0A' || !fields[9]) continue;
      const address = fields[1]!.split(':')[0]!;
      const ipv4 = address.startsWith(MAPPED_V4) ? address.slice(-8) : address;
      const loopback = address === LOOPBACK_V6 || (ipv4.length === 8 && (LITTLE_ENDIAN ? ipv4.endsWith('7F') : ipv4.startsWith('7F')));
      listeners.set(`socket:[${fields[9]}]`, loopback);
    }
  }
  return listeners;
}

/** A reparented process that owns a TCP listener and binds its TCP listeners only to this computer. */
export function servesLoopback(p: Proc, listeners: () => Map<string, boolean>): boolean {
  if (process.platform !== 'linux' || p.ppid !== 1) return false;
  let hasListener = false;
  let fds: string[];
  const dir = `/proc/${p.pid}/fd`;
  try {
    fds = fs.readdirSync(dir);
  } catch {
    return false;
  }
  for (const fd of fds) {
    let target: string;
    try {
      target = fs.readlinkSync(`${dir}/${fd}`);
    } catch {
      continue;
    }
    if (!target.startsWith('socket:[')) continue;
    const local = listeners().get(target);
    if (local === false) return false;
    if (local === true) hasListener = true;
  }
  return hasListener && statOf(p.pid)?.start === p.start;
}

// ---- macOS ------------------------------------------------------------------------------------------------------------

/** pid, ppid, pgid, the five words of lstart, and the command with its environment after it. */
const PS_LINE = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(.*)$/;
/** Where the variables `ps -E` puts after a command begin, as near as can be told. */
const FIRST_VARIABLE = /\s[A-Za-z_][A-Za-z0-9_]*=/;

function marksIn(text: string): Marks {
  const value = (name: string) => new RegExp(`(?:^|\\s)${name}=(\\S+)`).exec(text)?.[1];
  return marksOf([MARKS.session, MARKS.run, MARKS.experiment].flatMap((n) => (value(n) ? [`${n}=${value(n)}`] : [])));
}

const commOf = (cmd: string) => path.basename(cmd.split(' ')[0] ?? '');

/**
 * What `ps -A -ww -E -o pid=,ppid=,pgid=,lstart=,command=` prints: each process, with its command cut where its
 * variables seem to begin (they are not kept: they hold keys), and `rest`, the command and variables as printed.
 */
export function parsePs(out: string): { proc: Proc; rest: string }[] {
  return out.split('\n').flatMap((line) => {
    const m = PS_LINE.exec(line);
    if (!m) return [];
    const rest = m[5]!.trimEnd();
    const at = FIRST_VARIABLE.exec(rest)?.index;
    const cmd = at === undefined ? rest : rest.slice(0, at);
    const proc: Proc = { pid: Number(m[1]), ppid: Number(m[2]), pgid: Number(m[3]), start: m[4]!.replace(/\s+/g, ' '), comm: commOf(cmd), cmd, ...marksIn(rest) };
    return [{ proc, rest }];
  });
}

const PS_FRESH_MS = 15_000;
const PS_ENV = () => ({ ...process.env, LC_ALL: 'C' });
let lastPs: { at: number; procs: Map<number, Proc> } | null = null;
/** The commands read without their variables, by pid and start. */
const commands = new Map<string, string>();

const ps = (args: string[]) => execFileSync('ps', args, { encoding: 'utf8', timeout: 5000, maxBuffer: 64 << 20, env: PS_ENV(), stdio: ['ignore', 'pipe', 'ignore'] });

function macProcesses(force: boolean): Map<number, Proc> | null {
  const now = Date.now();
  if (!force && lastPs && now - lastPs.at < PS_FRESH_MS) return lastPs.procs;
  let rows: ReturnType<typeof parsePs>;
  try {
    rows = parsePs(ps(['-A', '-ww', '-E', '-o', 'pid=,ppid=,pgid=,lstart=,command=']));
  } catch (e) {
    console.error(`[jobs] ps: ${(e as Error).message}`);
    return null;
  }
  const procs = new Map(rows.map((r) => [r.proc.pid, r.proc]));
  const tops = rows.filter(({ proc: p }) => marked(p) && !p.experiment && !marked(procs.get(p.ppid)));
  const seen = new Set<string>();
  // The top of a marked tree may be work left running: its command is read alone, so its arguments and variables are told apart.
  for (const { proc: p, rest } of tops) {
    const key = `${p.pid} ${p.start}`;
    seen.add(key);
    let cmd = commands.get(key);
    if (cmd === undefined) {
      try {
        cmd = ps(['-ww', '-o', 'command=', '-p', String(p.pid)]).trim();
        commands.set(key, cmd);
      } catch {
        cmd = '';
      }
    }
    delete p.session;
    delete p.run;
    // Gone meanwhile: it keeps no mark.
    if (cmd) Object.assign(p, { cmd, comm: commOf(cmd) }, marksIn(rest.startsWith(cmd) ? rest.slice(cmd.length) : rest));
  }
  for (const key of commands.keys()) if (!seen.has(key)) commands.delete(key);
  lastPs = { at: now, procs };
  return procs;
}

// ---- both ---------------------------------------------------------------------------------------------------------------

/** This user's processes by pid (and any above them), or null where they cannot be read. `force`: not one read a moment ago (macOS). */
export function listProcesses(force = false): Map<number, Proc> | null {
  if (process.platform === 'linux') return linuxProcesses();
  if (process.platform === 'darwin') return macProcesses(force);
  return null;
}

/**
 * Whether a process, or one above it, is among `known`, or is one of the app's runners (its command names their folder):
 * what is under those is in an agent's tree, or a job already.
 */
function under(procs: Map<number, Proc>, p: Proc, known: (pid: number) => boolean, runsDir: string): boolean {
  let pid = p.pid;
  for (let depth = 0; depth < MAX_DEPTH && pid > 1; depth++) {
    if (known(pid)) return true;
    const at = procs.get(pid);
    if (!at) return false;
    if (at.cmd.includes(runsDir)) return true;
    pid = at.ppid;
  }
  return false;
}

/**
 * The work left running on its own: each marked process that is the top of its marked tree (or the command a tool's
 * shell left there waits for) and is neither under an `anchor` (the app itself and its live runners: the agent's own
 * commands, background tasks and tool servers are under those) nor under a process that is a job already (`skip`). Never
 * a run of Experiments, a `job run` (it registers itself), one of the app's runners or what is under one, or a helper
 * that puts itself in the background.
 */
export function detachedRoots(procs: Map<number, Proc>, anchors: Set<number>, skip: Set<number>, runsDir: string): Proc[] {
  const known = (pid: number) => anchors.has(pid) || skip.has(pid);
  return [...procs.values()]
    .filter((p) => marked(p) && !marked(procs.get(p.ppid)))
    .map((p) => waitedFor(procs, p))
    .filter((p) => {
      if (p.experiment || under(procs, p, known, runsDir)) return false;
      const { at, command } = workOf(procs, p);
      return !NOT_WORK.has(at.comm) && !SSH_MUX.test(command) && !runsJob(command);
    });
}
