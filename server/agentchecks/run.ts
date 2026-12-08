// A run of the checks: the programs found installed, the scratch app, each program's checks (phase one, all programs at
// once up to a limit), the scratch app restarted, phase two, what came of it compared with what the code declares, and
// everything of the run taken away again (the scratch folder, and the history the programs themselves kept of it).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CHECK_PROGRAMS, differencesOf, isCheckProgram, type CheckId, type CheckProgram, type CheckProgramInfo, type CheckRun, type CheckTrigger, type ProgramResult } from '../../shared/agent-checks.ts';
import type { AcpAgentDef } from '../../shared/types.ts';
import { ACP_PRESETS, findCommand } from '../agents/acp.ts';
import { config } from '../config.ts';
import { agentBaseEnv } from '../env.ts';
import { programFile, which } from '../platform.ts';
import { Aborted, Probe, DEFAULT_LIMITS, type Limits } from './checks.ts';
import { codexRolloutCwd } from '../indexer/check-scratch.ts';
import { isCheckScratchPath, isCheckScratchProjectDir } from '../../shared/check-scratch.ts';
import { startScratch, type Scratch } from './scratch.ts';

/** Where a run is, for the page. */
export interface Progress {
  done: number;
  total: number;
  program?: CheckProgram;
  check?: CheckId;
  note?: string;
}

export interface RunOptions {
  trigger?: CheckTrigger;
  /** Only these programs (default: all that are installed). */
  only?: CheckProgram[];
  signal?: AbortSignal;
  onProgress?: (p: Progress) => void;
  /** How many programs at once. */
  concurrency?: number;
  limits?: Partial<Limits>;
  /** The programs' versions, as the app in use knows them (clients.ts versionOf); without it `--version` is read here. */
  versionOf?: (bin: string) => Promise<string | null>;
  /** The Quick and Standard picks of each program with tiers, as the app in use has them. */
  tiers?: Partial<Record<NonNullable<CheckProgramInfo['tier']>, { quick?: { model?: string; effort?: string }; standard?: { model?: string; effort?: string } }>>;
  /** Commands to use instead of the programs' own (the stand-ins of the tests and of `--demo`). */
  commands?: Partial<Record<CheckProgram, { command: string; args?: string[] }>>;
  /** More environment for the scratch app (CLAUDE_BIN, CODEX_BIN…). */
  env?: Record<string, string>;
  /** Called with the scratch app's data folder before it starts: Custom's models are put there. */
  prepare?: (dataDir: string) => void;
  /** Where the built server is, when not this app's own. */
  server?: string;
  /** The folder to work in; a new temporary one when not given. */
  root?: string;
  /** Dollars for tokens at a model's price, when the app in use knows it. */
  price?: (model: string | undefined, t: { in: number; out: number; cached: number }) => number | null;
  /** The app's version, kept with the run. */
  app?: string;
  /** How long the programs of the run may take to end when it is over, in ms, before they are ended by force. */
  endMs?: number;
  /** Keep the scratch folder (its log) when it is over. */
  keep?: boolean;
  log?: (line: string) => void;
}

/** What to install-check and how to run each program: its binary or command, found as the app would find it. */
export interface Found {
  info: CheckProgramInfo;
  installed: boolean;
  /** The file that runs it. */
  bin?: string;
  def?: AcpAgentDef;
}

const exists = (bin: string): string | null => {
  if (!bin) return null;
  if (/[\\/]/.test(bin)) return programFile(bin);
  return which(bin, agentBaseEnv());
};

/** Which programs are installed, as the app would find them. */
export function findPrograms(o: Pick<RunOptions, 'commands' | 'env'> = {}): Found[] {
  return CHECK_PROGRAMS.map((info): Found => {
    if (info.id === 'claude') {
      const bin = exists(o.env?.CLAUDE_BIN ?? config.claudeBin);
      return { info, installed: !!bin, bin: bin ?? undefined };
    }
    if (info.id === 'codex') {
      const bin = exists(o.env?.CODEX_BIN ?? config.codexBin);
      return { info, installed: !!bin, bin: bin ?? undefined };
    }
    if (info.id === 'custom') return { info, installed: true };
    const preset = ACP_PRESETS.find((p) => p.id === info.acp);
    const own = o.commands?.[info.id];
    const def: AcpAgentDef = { id: info.acp!, name: info.name, command: own?.command ?? preset?.command ?? info.acp!, args: own?.args ?? preset?.args ?? [], hint: preset?.hint };
    const bin = findCommand(def.command, agentBaseEnv());
    return { info, installed: !!bin, bin: bin ?? undefined, def };
  });
}

/** `--version` of a program, in its own words (a number is looked for in what it prints). */
export async function readVersion(bin: string): Promise<string | undefined> {
  const { execFile } = await import('node:child_process');
  return new Promise((resolve) => {
    execFile(bin, ['--version'], { timeout: 15_000, env: agentBaseEnv() as NodeJS.ProcessEnv }, (err, out) => resolve(err ? undefined : (/\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?/.exec(String(out))?.[0] ?? undefined)));
  });
}

const encodeDir = (p: string) => p.replace(/[^a-zA-Z0-9]/g, '-');
const inside = (cwd: string | null | undefined, root: string) => !!cwd && (cwd === root || cwd.startsWith(root + path.sep));

/** The folders the programs keep their histories in: Claude Code's projects, Codex's sessions. */
export interface HistoryDirs {
  claude: string[] | string;
  codex: string[] | string;
}

/**
 * Takes away what matches from the programs' histories: Claude Code's project folders (by name) and the files that say a session of
 * it is open (<config folder>/sessions/<pid>.json, by folder), and the Codex rollouts (by the folder in their first line, among
 * those written since `since`).
 */
function removeHistory(dirs: HistoryDirs, pick: { dir: (name: string) => boolean; cwd: (cwd: string) => boolean }, since: number): string[] {
  const gone: string[] = [];
  for (const dir of [dirs.claude].flat()) {
    try {
      for (const d of fs.readdirSync(dir)) {
        if (pick.dir(d)) {
          fs.rmSync(path.join(dir, d), { recursive: true, force: true });
          gone.push(path.join(dir, d));
        }
      }
    } catch {}
    const open = path.join(path.dirname(dir), 'sessions');
    try {
      for (const n of fs.readdirSync(open)) {
        const f = path.join(open, n);
        try {
          const cwd = n.endsWith('.json') ? JSON.parse(fs.readFileSync(f, 'utf8')).cwd : null;
          if (typeof cwd === 'string' && pick.cwd(cwd)) {
            fs.rmSync(f, { force: true });
            gone.push(f);
          }
        } catch {}
      }
    } catch {}
  }
  const walk = (dir: string, depth: number) => {
    let names: fs.Dirent[] = [];
    try {
      names = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const n of names) {
      const f = path.join(dir, n.name);
      if (n.isDirectory() && depth < 4) walk(f, depth + 1);
      else if (n.isFile() && n.name.endsWith('.jsonl')) {
        try {
          if (fs.statSync(f).mtimeMs < since) continue;
          const cwd = codexRolloutCwd(f);
          if (cwd && pick.cwd(cwd)) {
            fs.rmSync(f, { force: true });
            gone.push(f);
          }
        } catch {}
      }
    }
  };
  for (const dir of [dirs.codex].flat()) walk(dir, 0);
  return gone;
}

const defaultDirs = (): HistoryDirs => ({ claude: config.claudeProjectsDir, codex: path.join(config.codexHome, 'sessions') });

/**
 * What the programs themselves kept of the run, in their own folders, all taken away, so a run leaves nothing in their histories
 * (the app in use never listed them: server/indexer). Only what this run's own folder made: a folder is the run's by its name (the
 * folder's path with its dashes, whole), a rollout by the folder it names. `root` can be several paths of the one folder (a link
 * and the folder it leads to: a program names the real one).
 */
export function tidyHistory(root: string | string[], since: number, dirs: HistoryDirs = defaultDirs()): string[] {
  const roots = [root].flat();
  return removeHistory(
    dirs,
    {
      dir: (d) => roots.some((r) => d === encodeDir(r) || d.startsWith(encodeDir(r) + '-')),
      cwd: (c) => roots.some((r) => inside(c, r)),
    },
    since - 1000,
  );
}

/** Whether a folder whose path is written with dashes (Claude Code's project names) is there under any name: its path is found by looking. */
function encodedFolderExists(head: string, from = path.parse(process.cwd()).root): boolean {
  let names: fs.Dirent[];
  try {
    names = fs.readdirSync(from, { withFileTypes: true });
  } catch {
    // Not to be looked into: it cannot be said to be gone.
    return true;
  }
  for (const e of names) {
    if (!e.isDirectory() && !e.isSymbolicLink()) continue;
    const p = path.join(from, e.name);
    const enc = encodeDir(p);
    if (enc === head) return true;
    if (head.startsWith(enc + '-') && encodedFolderExists(head, p)) return true;
  }
  return false;
}

/** The scratch folder a path is in: the path as far as the folder named like one of a run's. */
function checkRootOf(cwd: string): string | null {
  const parts = cwd.split(/[\\/]/);
  const at = parts.findIndex((s) => isCheckScratchPath(s));
  return at < 0 ? null : parts.slice(0, at + 1).join(path.sep) || path.sep;
}

/**
 * What earlier runs left in the programs' histories: Claude Code's project folders for a scratch folder of the checks, and the Codex
 * rollouts that worked in one, where that folder is gone. A folder that is still there may belong to a run under way, and is left.
 * Only the rollouts of the last two months are looked at.
 */
export function sweepHistory(dirs: HistoryDirs = defaultDirs(), now = Date.now()): string[] {
  const rootAlive = new Map<string, boolean>();
  const alive = (head: string) => rootAlive.get(head) ?? (rootAlive.set(head, encodedFolderExists(head)), rootAlive.get(head)!);
  return removeHistory(
    dirs,
    {
      dir: (d) => {
        const head = /^(.*?(?:^|-)hydor-agent-checks-[A-Za-z0-9]{6})(?:-|$)/.exec(d)?.[1];
        return !!head && isCheckScratchProjectDir(d) && !alive(head);
      },
      cwd: (c) => {
        const root = checkRootOf(c);
        return !!root && !fs.existsSync(root);
      },
    },
    now - 60 * 86_400_000,
  );
}

/** Where the run's programs keep their histories: the app in use's, and the ones the run's environment names. */
function historyDirsOf(o: Pick<RunOptions, 'env'>): HistoryDirs {
  const claude = [config.claudeProjectsDir, o.env?.CLAUDE_PROJECTS_DIR ?? (o.env?.CLAUDE_CONFIG_DIR ? path.join(o.env.CLAUDE_CONFIG_DIR, 'projects') : config.claudeProjectsDir)];
  const codex = [path.join(config.codexHome, 'sessions'), path.join(o.env?.CODEX_HOME ?? config.codexHome, 'sessions')];
  return { claude: [...new Set(claude)], codex: [...new Set(codex)] };
}

/** Runs `fns` with at most `n` at a time. */
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, async () => {
    for (let x = queue.shift(); x !== undefined; x = queue.shift()) await fn(x);
  }));
}

export async function runChecks(o: RunOptions = {}): Promise<CheckRun> {
  const run: CheckRun = { id: crypto.randomUUID(), trigger: o.trigger ?? 'manual', startedAt: Date.now(), app: o.app ?? config.version, programs: [], differences: [] };
  const found = findPrograms(o).filter((f) => !o.only || o.only.includes(f.info.id));
  const versionOf = o.versionOf ?? readVersion;
  const results = new Map<CheckProgram, ProgramResult>();
  const note = (info: CheckProgramInfo, state: ProgramResult['state'], text: string, version?: string) =>
    results.set(info.id, { id: info.id, state, note: text, ...(version ? { version } : {}), checks: {} });
  const ready: Found[] = [];
  await Promise.all(
    found.map(async (f) => {
      if (!f.installed) return note(f.info, 'not-installed', f.def?.hint ? `Not installed. Install it with: ${f.def.hint}` : 'Not installed');
      ready.push(f);
      if (f.bin) {
        const v = await versionOf(f.bin).catch(() => null);
        if (v) results.set(f.info.id, { id: f.info.id, state: 'done', version: v, checks: {} });
      }
    }),
  );
  const total = ready.length * 2;
  let done = 0;
  const say = (p: Partial<Progress>) => o.onProgress?.({ done, total, ...p });
  say({});
  let scratch: Scratch | undefined;
  let roots: string[] = [];
  let tidied = 0;
  const t0 = Date.now();
  const dirs = historyDirsOf(o);
  try {
    if (ready.length && !o.signal?.aborted) {
      // What earlier runs left behind (one that was killed, or whose programs wrote after it was tidied) goes first.
      const swept = sweepHistory(dirs);
      tidied += swept.length;
      if (swept.length) o.log?.(`removed ${swept.length} ${swept.length === 1 ? 'leftover' : 'leftovers'} of earlier runs from the programs’ histories: ${swept.join(', ')}`);
      scratch = await startScratch({ root: o.root, env: o.env, server: o.server, log: o.log, prepare: o.prepare, endMs: o.endMs });
      // A program names the folder it works in by its real path; the folder may be reached by a link.
      roots = [scratch.root];
      try {
        roots.push(fs.realpathSync(scratch.root));
      } catch {}
      o.log?.(`scratch app at ${scratch.api.base}, folder ${scratch.root}`);
      const api = scratch.api;
      // The agents that are added by name: the app’s own list has the presets only as offers, and a command of a stand-in.
      for (const f of ready) if (f.def) await api.ok('POST', '/api/acp-agents', { id: f.def.id, name: f.def.name, command: f.bin ?? f.def.command, args: f.def.args });
      // A scheduled task whose name only this run knows: what the tool check asks each program to read back.
      const taskName = `check-${crypto.randomBytes(3).toString('hex')}`;
      const made = await api.ok<{ task?: { id?: string } }>('POST', '/api/tasks', { name: taskName, schedule: { kind: 'once', at: Date.now() + 10 * 365 * 86_400_000 }, prompt: 'Agent checks: never runs.', agent: 'claude', cwd: scratch.work, enabled: false });
      const probes = ready.map(
        (f) =>
          new Probe({
            api,
            info: f.info,
            cwd: path.join(scratch!.work, f.info.id),
            taskName,
            taskId: made.task?.id,
            limits: o.limits,
            signal: o.signal,
            tiers: f.info.tier ? o.tiers?.[f.info.tier] : undefined,
            progress: (check, text) => say({ program: f.info.id, ...(check !== 'program' ? { check } : {}), note: text }),
          }),
      );
      const conc = o.concurrency ?? 3;
      const aborted = (e: unknown, p: Probe) => {
        if (e instanceof Aborted) {
          p.result.state = o.signal?.aborted ? 'error' : 'timed-out';
          p.result.note = e.message;
          return;
        }
        p.result.state = 'error';
        p.result.note = (e as Error).message;
      };
      await pool(probes, conc, async (p) => {
        try {
          await p.phaseOne();
        } catch (e) {
          aborted(e, p);
        }
        done++;
        say({ program: p.info.id });
      });
      await Promise.all(probes.map((p) => p.stopAll()));
      // The programs are stopped; the app starts again, as after a restart of the computer.
      if (!o.signal?.aborted) await scratch.restart();
      await pool(probes, conc, async (p) => {
        if (p.result.state === 'done' && !o.signal?.aborted) {
          try {
            await p.phaseTwo();
          } catch (e) {
            aborted(e, p);
          }
        }
        done++;
        say({ program: p.info.id });
      });
      for (const p of probes) {
        const r = await p.finish();
        await p.stopAll();
        const was = results.get(r.id);
        results.set(r.id, { ...r, ...(was?.version ? { version: was.version } : {}) });
      }
    }
  } finally {
    if (scratch) {
      // The programs end with the scratch app, and the app waits until each has gone: one asked to end can take a while and
      // write its history once more as it goes, so what they wrote of the run is taken away only after (with --keep, left for a look).
      const left = await (o.keep ? scratch.stop() : scratch.remove()).catch(() => 0);
      if (!o.keep) {
        const gone = tidyHistory([...new Set(roots)], t0, dirs);
        if (left) {
          await new Promise((r) => setTimeout(r, 2000));
          gone.push(...tidyHistory([...new Set(roots)], t0, dirs));
        }
        tidied += gone.length;
        if (gone.length) o.log?.(`removed ${gone.length} ${gone.length === 1 ? 'file or folder' : 'files and folders'} the programs kept of this run: ${gone.join(', ')}`);
        if (left) o.log?.(`${left} ${left === 1 ? 'process' : 'processes'} of the run did not end in time and were ended by force`);
      }
    }
  }
  run.programs = CHECK_PROGRAMS.map((p) => results.get(p.id)).filter((r): r is ProgramResult => !!r && (!o.only || o.only.includes(r.id)));
  for (const r of run.programs) {
    if (r.tokens && o.price) r.costUsd = o.price(r.model, r.tokens);
  }
  run.differences = differencesOf(run.programs);
  if (tidied) run.tidied = tidied;
  run.endedAt = Date.now();
  if (o.signal?.aborted) run.stopped = true;
  return run;
}

export { DEFAULT_LIMITS, isCheckProgram };
