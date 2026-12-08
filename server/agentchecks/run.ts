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

/**
 * What the programs themselves kept of the run, in their own folders: Claude Code's project folder for each working folder and
 * the files that say a session of it is open, and the Codex rollouts that work in the run's folder. All taken away, so a run
 * leaves nothing in their histories (the app in use never listed them: server/indexer). Only what this run's own folder made:
 * a folder is the run's by its name (the folder's path with its dashes, whole), a rollout by the folder it names.
 */
export function tidyHistory(root: string, since: number, dirs: { claude: string[] | string; codex: string[] | string } = { claude: config.claudeProjectsDir, codex: path.join(config.codexHome, 'sessions') }): string[] {
  const gone: string[] = [];
  const prefix = encodeDir(root);
  for (const dir of [dirs.claude].flat()) {
    try {
      for (const d of fs.readdirSync(dir)) {
        if (d === prefix || d.startsWith(prefix + '-')) {
          fs.rmSync(path.join(dir, d), { recursive: true, force: true });
          gone.push(path.join(dir, d));
        }
      }
    } catch {}
    // <config folder>/sessions/<pid>.json: a session that is open, with its folder.
    const open = path.join(path.dirname(dir), 'sessions');
    try {
      for (const n of fs.readdirSync(open)) {
        const f = path.join(open, n);
        try {
          if (n.endsWith('.json') && inside(JSON.parse(fs.readFileSync(f, 'utf8')).cwd, root)) {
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
          if (fs.statSync(f).mtimeMs < since - 1000) continue;
          if (inside(codexRolloutCwd(f), root)) {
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
  const t0 = Date.now();
  try {
    if (ready.length && !o.signal?.aborted) {
      scratch = await startScratch({ root: o.root, env: o.env, server: o.server, log: o.log, prepare: o.prepare });
      o.log?.(`scratch app at ${scratch.api.base}, folder ${scratch.root}`);
      const api = scratch.api;
      // The agents that are added by name: the app’s own list has the presets only as offers, and a command of a stand-in.
      for (const f of ready) if (f.def) await api.ok('POST', '/api/acp-agents', { id: f.def.id, name: f.def.name, command: f.bin ?? f.def.command, args: f.def.args });
      // A scheduled task whose name only this run knows: what the tool check asks each program to read back.
      const taskName = `check-${crypto.randomBytes(3).toString('hex')}`;
      await api.ok('POST', '/api/tasks', { name: taskName, schedule: { kind: 'once', at: Date.now() + 10 * 365 * 86_400_000 }, prompt: 'Agent checks: never runs.', agent: 'claude', cwd: scratch.work, enabled: false });
      const probes = ready.map(
        (f) =>
          new Probe({
            api,
            info: f.info,
            cwd: path.join(scratch!.work, f.info.id),
            taskName,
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
      const root = scratch.root;
      await (o.keep ? scratch.stop() : scratch.remove()).catch(() => {});
      // The programs ended with the scratch app; what they wrote of the run is taken away (with --keep, left for a look).
      if (!o.keep) {
        const claude = [config.claudeProjectsDir, o.env?.CLAUDE_PROJECTS_DIR ?? (o.env?.CLAUDE_CONFIG_DIR ? path.join(o.env.CLAUDE_CONFIG_DIR, 'projects') : config.claudeProjectsDir)];
        const codex = [path.join(config.codexHome, 'sessions'), path.join(o.env?.CODEX_HOME ?? config.codexHome, 'sessions')];
        tidyHistory(root, t0, { claude: [...new Set(claude)], codex: [...new Set(codex)] });
      }
    }
  }
  run.programs = CHECK_PROGRAMS.map((p) => results.get(p.id)).filter((r): r is ProgramResult => !!r && (!o.only || o.only.includes(r.id)));
  for (const r of run.programs) {
    if (r.tokens && o.price) r.costUsd = o.price(r.model, r.tokens);
  }
  run.differences = differencesOf(run.programs);
  run.endedAt = Date.now();
  if (o.signal?.aborted) run.stopped = true;
  return run;
}

export { DEFAULT_LIMITS, isCheckProgram };
