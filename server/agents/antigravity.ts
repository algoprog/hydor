// Antigravity CLI's sign-in: which Google account the `agy` program is signed in as, signing in and out of it, and what its
// sessions say of the plan. Google's terms (antigravity.google/terms, point 6, rewritten on 30 November 2026) allow running its
// unmodified program through its supported interfaces (a third-party UI over ACP, a tool or subagent of another harness, its
// headless mode), but not its sign-in in other software nor the program as a raw model behind another agent; its staff say that
// several accounts on one computer and switching between them are not supported. So it has ONE sign-in only: no added
// accounts. On top of that Hydor keeps to the safe side: Antigravity CLI runs in sessions a person starts and drives, and as a
// Hydor subagent in them, never by itself (schedules, apps' runs, continuing after a limit, messages the app would send), and
// nothing here starts the program by itself. Sessions run over ACP (server/agents/acp.ts); this is only the account side, and the
// runs a person's question needs: `agy models` says whether it is signed in and which models there are, `agy -p "/usage"` and
// `/credits` what is left of the plan (read-only commands of its headless mode: no turn, no quota), `agy acp --login` signs in (a
// link to open, then the code Google's page shows pasted back here), and its ACP `logout` method signs out. What is left of the
// plan is read when a person looks (the Usage page opens, its Refresh, `hydor usage`, a finished sign-in), and once when Google's
// account check turns a session of theirs away (its page to verify the account on is in that reading), and never on a clock:
// Google's staff call the command fine on a press of Refresh and ask apps not to poll it (github.com/google-antigravity/antigravity-cli/issues/2053). Google asks apps not to bundle, change or pass on the program, and that
// people install it with its own installer: the app comes without it, and a person's Sign in runs that installer, as it is and
// in the background, when `agy` is not here (installAgy). Nothing else does.
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import type { AccountStatus, AgentUsage, LoginFlow, ModelOption, ProgramInstall, UsageWindow } from '../../shared/types.ts';
import { accountEnv } from '../accounts.ts';
import { config, paths } from '../config.ts';
import { kvGet, kvSet, type DB } from '../db.ts';
import { agentBaseEnv } from '../env.ts';
import { execProgram, launch, WIN } from '../platform.ts';
import { markVerified, needSignIn, needVerify, verifyNeed } from '../signin.ts';
import { findCommand } from './acp.ts';
import { limitHolds } from './control.ts';

type Json = Record<string, any>;

const ANSI = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g;
const clean = (text: string) => text.replace(ANSI, '').replace(/\r/g, '');

const NOT_INSTALLED = 'Antigravity CLI is not installed: press Sign in in Settings → Agents → Accounts, which installs it.';

/** Google’s own installer for Antigravity CLI on this computer’s system, and Google’s page on it. */
export function agyInstall(): ProgramInstall {
  return {
    command: WIN ? 'irm https://antigravity.google/cli/install.ps1 | iex' : 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
    url: 'https://antigravity.google/docs/getting-started?tab=cli',
  };
}
/** Whether the `agy` program is on this computer (where the agents run). */
export const agyInstalled = (): boolean => !!findCommand('agy', agentBaseEnv());
const SIGN_IN_FIRST = 'Sign in to Antigravity CLI in Settings → Agents → Accounts.';
/** What the usage card says before the plan was ever read here. */
const NOT_READ = 'Press Refresh to read how much of your plan is left.';
const TOO_OLD = 'This version of Antigravity CLI does not say how much of the plan is left. Update it with agy update.';
/** What the usage says while Google asks for the account to be verified (agyVerifyUrl); the card links to Google's page. */
const VERIFY = 'Google asks you to verify this account before Antigravity CLI works again.';

/** Where the sign-in is kept: who it is and the plan, as far as they are known (agy keeps the credentials itself). */
const SAVED_KEY = 'antigravity_signin';
/** Where the last reading of the plan's usage is kept, so that it is there after a restart too. */
const PLAN_KEY = 'antigravity_usage';
/** `agy models` answers stand this long for the start page's pickers. */
const MODELS_MS = 10 * 60_000;
/** How long the answer to "is it signed in" stands (a sign-in or sign-out forgets it). */
const KEEP_MS = 60_000;
/** A sign-in that nobody finishes is stopped after this. */
const LOGIN_MS = 15 * 60_000;
/** Google’s installer is stopped after this (it downloads some 100 MB). */
const INSTALL_MS = 10 * 60_000;
/** A limit noted without a time it lifts is forgotten after this. */
const LIMIT_MS = 6 * 3600_000;

/** What `agy acp --login` prints while it waits: Google's link, and whether it asks for the code yet (colours and CRLF too). */
export function agyLoginPrompt(text: string): { url?: string; asks: boolean } {
  const t = clean(text);
  // Only a link that is complete (a line break or a space follows): output arrives in pieces, and half of it is no link.
  const url = /https:\/\/accounts\.google\.com\/[^\s"'<>]+(?=\s)/.exec(t)?.[0];
  return { url, asks: /paste the authorization code[^\n]*press enter/i.test(t) };
}

/**
 * Google's page for verifying the account, when agy says Google wants it verified before the program works again (its account
 * check: "Eligibility check failed: Your current account is not eligible for Antigravity. Verify your account to continue. …
 * Please verify your account in your browser to continue:" and the link). Only a link to Google's own sites, which the usage
 * card opens; accounts.google.com's first.
 */
export function agyVerifyUrl(text: string): string | undefined {
  // Its JSON as printed writes & as \u0026 (and may write / as \/).
  const t = clean(text).replace(/\\u0026/gi, '&').replace(/\\\//g, '/');
  if (!/verify your account/i.test(t)) return undefined;
  const google = (t.match(/https:\/\/[^\s"'<>\\]+/g) ?? [])
    .map((u) => u.replace(/[.,;:!?)\]]+$/, ''))
    .map((u) => {
      try {
        return new URL(u);
      } catch {
        return null;
      }
    })
    .filter((u): u is URL => !!u && (u.hostname === 'google.com' || u.hostname.endsWith('.google.com') || u.hostname.endsWith('.google')));
  return (google.find((u) => u.hostname === 'accounts.google.com') ?? google[0])?.href;
}

/** Who `agy acp --login` says it signed in as ("Logged in as <email>"), when it says. */
export function agyLoggedInAs(text: string): string | undefined {
  const line = /Logged in as[ \t]+([^\n]*)/i.exec(clean(text))?.[1].trim();
  if (!line) return undefined;
  const email = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(line)?.[0];
  return email ?? line.replace(/[.,;:]+$/, '');
}

/**
 * Whether `agy models` says it is signed in: true when it lists models (exit code 0), false for the ways it says it is not
 * ("Please sign in to view available models", "Authentication required", "You are not logged into Antigravity", "stored
 * credentials are expired or revoked", "Authentication expired"), null when it cannot tell.
 */
export function agySignedIn(text: string, exitCode: number): boolean | null {
  const t = clean(text);
  if (/please sign in|sign in to view|authentication (?:required|expired)|not (?:logged|signed) (?:in|into)|log back in|credentials (?:are |have )?(?:expired|revoked)|expired or revoked|unauthori[sz]ed/i.test(t)) return false;
  if (exitCode !== 0 && /\b401\b/.test(t)) return false;
  return exitCode === 0 ? true : null;
}

/** The plan's name as people say it, from a session's tier: a string id, or an object with a name, display name, title or id. */
export function antigravityPlanName(tier: unknown): string | undefined {
  const given =
    typeof tier === 'string'
      ? [tier]
      : tier && typeof tier === 'object' && !Array.isArray(tier)
        ? ['name', 'displayName', 'display_name', 'title', 'id'].map((k) => (tier as Json)[k]).filter((v): v is string => typeof v === 'string')
        : [];
  const names = given.map((s) => s.trim()).filter(Boolean);
  if (!names.length) return undefined;
  const all = names.join(' ');
  if (/ultra/i.test(all)) return 'Google AI Ultra';
  if (/plus/i.test(all)) return 'Google AI Plus';
  if (/pro/i.test(all)) return 'Google AI Pro';
  if (/free/i.test(all)) return 'Free';
  const name = names[0].slice(0, 60);
  // An id (SNAKE_CASE, kebab-case or lower case with underscores) reads as words; a name people wrote stays as it is.
  if (/\s/.test(name) || !/^[A-Za-z0-9_-]+$/.test(name) || !(/[_-]/.test(name) || name === name.toUpperCase() || name === name.toLowerCase())) return name;
  return name
    .split(/[_-]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/** The limits a model counts against: the Gemini models share theirs, the others (Claude, GPT) have theirs. */
export const agyGroup = (model: string | null | undefined): string | null => (!model ? null : /^gemini/i.test(model) ? 'gemini' : '3p');

/** How long one of the plan's windows is, in minutes ("5h", "weekly"), when its name says. */
function windowMinutes(window: unknown): number | null {
  const w = String(window ?? '').toLowerCase();
  const n = /^(\d+)\s*([hd])$/.exec(w);
  if (n) return Number(n[1]) * (n[2] === 'h' ? 60 : 1440);
  return { daily: 1440, weekly: 10080, monthly: 43200 }[w] ?? null;
}

/** The windows Google's plans have today, by their ids. */
const WINDOW_LABELS: Record<string, string> = {
  'gemini-5h': '5 hours · Gemini models',
  'gemini-weekly': 'Weekly · Gemini models',
  '3p-5h': '5 hours · Claude and GPT models',
  '3p-weekly': 'Weekly · Claude and GPT models',
};

/**
 * The plan's windows from `agy -p "/usage" --output-format json` (its `command.data`): groups of models that share their limits,
 * each with its buckets (what is left of one as a fraction, and when it starts again; 1970 and an untouched one's are no time).
 */
export function agyWindows(data: unknown, now = Date.now()): UsageWindow[] {
  const groups: Json[] = Array.isArray((data as Json)?.groups) ? (data as Json).groups : [];
  return groups.flatMap((g) => {
    const buckets: Json[] = Array.isArray(g?.buckets) ? g.buckets : [];
    return buckets
      .filter((b) => typeof b?.remaining_fraction === 'number' && Number.isFinite(b.remaining_fraction))
      .map((b): UsageWindow => {
        const id = String(b.id ?? `${g.name}-${b.window}`);
        const left = Math.max(0, Math.min(1, b.remaining_fraction));
        const at = Date.parse(String(b.reset_time ?? ''));
        const span = String(b.name ?? b.window ?? 'Usage').replace(/\s*(limit\s*)?remaining$/i, '') || 'Usage';
        return {
          id,
          label: WINDOW_LABELS[id] ?? `${span} · ${String(g.name ?? 'all models')}`,
          usedPercent: Math.round((1 - left) * 1000) / 10,
          resetsAt: left < 1 && at > now ? at : null,
          windowMinutes: windowMinutes(b.window),
          ...(/^(gemini|3p)-/.test(id) ? { model: id.split('-')[0] } : {}),
        };
      })
      .sort((a, b) => (a.windowMinutes ?? Infinity) - (b.windowMinutes ?? Infinity));
  });
}

/**
 * What a read-only command of `agy -p … --output-format json` answered (its `command.data`), or why it did not. An answer without
 * the command is the model's own words: a version from before it knew the command in headless mode.
 */
export function agyCommand(stdout: string, name: string): { data?: Json; error?: string } {
  const line = clean(stdout)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('{'))
    .pop();
  let j: Json;
  try {
    j = JSON.parse(line ?? '');
  } catch {
    return {};
  }
  if (j.status !== 'SUCCESS') return { error: String(j.error ?? j.status ?? 'it failed') };
  return j.command?.name === name && j.command.data && typeof j.command.data === 'object' ? { data: j.command.data } : { error: TOO_OLD };
}

const LEVELS = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

/**
 * The models `agy models` lists, one line for each with each thinking level it has ("gemini-4-neon-high", a tab, "Gemini 4 Neon
 * (High)"): each model once, with its levels, as a session's own options have them. The first is the one a session starts with.
 * The Orchestrators (Google's pairs of a model that plans and Hydrogen that does the work) are kept out of the menus: Hydor's
 * own tiers do that, with subagents of their own.
 */
export function agyModels(text: string): ModelOption[] {
  const out: ModelOption[] = [];
  for (const l of clean(text).split('\n')) {
    const m = /^([\w.:/-]+)\t(.+)$/.exec(l.trim());
    if (!m) continue;
    const [, id, name] = m;
    const level = LEVELS.find((x) => id.endsWith(`-${x}`));
    const paired = !!level && /\s\([^()]+\)$/.test(name.trim());
    const value = paired ? id.slice(0, -level!.length - 1) : id;
    let o = out.find((x) => x.value === value);
    if (!o) {
      o = { value, label: paired ? name.trim().replace(/\s\([^()]+\)$/, '') : name.trim(), efforts: [] };
      if (!out.length) Object.assign(o, { isDefault: true }, paired ? { defaultEffort: level } : {});
      else if (/\borchestrator\b/i.test(`${value} ${name}`)) o.hidden = true;
      out.push(o);
    }
    if (paired && !o.efforts.includes(level!)) o.efforts.push(level!);
  }
  for (const o of out) o.efforts.sort((a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b));
  return out;
}

/** The last lines of a program's output, for a sign-in that failed. */
const lastLines = (text: string, n = 3) =>
  clean(text)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-n)
    .join(' · ')
    .slice(0, 300);

/** The keys and kinds of values in a tier, never the values: what the log shows of its shape. */
function shapeOf(v: unknown, depth = 0): unknown {
  if (Array.isArray(v)) return depth > 4 ? 'array' : v.length ? [`${v.length}×`, shapeOf(v[0], depth + 1)] : [];
  if (v && typeof v === 'object') return depth > 4 ? 'object' : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shapeOf(x, depth + 1)]));
  return v === null ? 'null' : typeof v;
}
let shapeLogged = false;

/** A call's answer from Antigravity CLI's agent: its result, or its error (an error is an answer too). */
export type AgyAnswer = { result?: Json; error?: { code?: number; message: string; data?: unknown } };

/**
 * Asks Antigravity CLI's agent something that is not about a session (signing out): starts `agy acp` for a moment, initializes
 * it, makes each call in turn and stops it. `env` is the environment it runs in. Throws when agy is not installed, does not start,
 * or takes longer than `timeoutMs`; an error the agent answers a call with is an answer.
 */
export async function agyAsk(env: Record<string, string>, calls: { method: string; params?: Json }[], timeoutMs = 20_000): Promise<{ init: Json; results: AgyAnswer[] }> {
  const bin = findCommand('agy', env);
  if (!bin) throw new Error('Antigravity CLI is not installed');
  fs.mkdirSync(paths.probe, { recursive: true });
  const run = launch(bin, ['acp'], env);
  const proc = spawn(run.cmd, run.args, { cwd: paths.probe, env, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  const waiting = new Map<number, (m: Json) => void>();
  let buf = '';
  proc.stdout!.on('data', (d: Buffer) => {
    buf += d.toString('utf8');
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      try {
        const m = JSON.parse(line);
        // Answers only: the agent's own notes and requests are not ours to answer here.
        if (m.id != null && !m.method) waiting.get(Number(m.id))?.(m);
      } catch {}
    }
  });
  proc.stdin!.on('error', () => {});
  const gone = new Promise<never>((_, reject) => {
    proc.on('error', reject);
    proc.on('exit', () => reject(new Error('Antigravity CLI stopped before it answered')));
  });
  gone.catch(() => {});
  let next = 1;
  const call = (method: string, params: Json = {}) =>
    Promise.race([
      new Promise<Json>((resolve) => {
        const id = next++;
        waiting.set(id, resolve);
        proc.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      }),
      gone,
    ]);
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Antigravity CLI did not answer in time')), timeoutMs);
  });
  late.catch(() => {});
  const work = async () => {
    const init = await call('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'hydor', title: 'Hydor', version: config.version } });
    if (init.error) throw new Error(String(init.error.message ?? 'Antigravity CLI did not start'));
    const results: AgyAnswer[] = [];
    for (const c of calls) {
      const r = await call(c.method, c.params);
      results.push(r.error ? { error: { code: r.error.code, message: String(r.error.message ?? 'error'), data: r.error.data } } : { result: r.result ?? {} });
    }
    return { init: init.result ?? {}, results };
  };
  try {
    return await Promise.race([work(), late]);
  } finally {
    clearTimeout(timer);
    proc.kill();
  }
}

let installer: Promise<string> | undefined;

/** Runs Google’s installer, once for all who ask meanwhile, and gives the program’s path. A person’s sign-in starts it (startLogin). */
export function installAgy(): Promise<string> {
  return (installer ??= runInstaller().finally(() => (installer = undefined)));
}

function runInstaller(): Promise<string> {
  const env = { ...agentBaseEnv() };
  const { command } = agyInstall();
  // A download that fails does not pass for an installer that had nothing to do.
  const [cmd, args] = WIN ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command]] : ['bash', ['-c', `set -o pipefail; ${command}`]];
  fs.mkdirSync(paths.probe, { recursive: true });
  return new Promise((resolve, reject) => {
    const proc = execProgram(cmd, args, { env, cwd: paths.probe, timeout: INSTALL_MS, maxBuffer: 4 << 20 }, (err, stdout, stderr) => {
      const bin = err ? null : findCommand('agy', env);
      if (bin) return resolve(bin);
      // Its errors go to stderr, its progress to stdout (a program that is not there then says nothing of why).
      const said = err ? lastLines(stderr, 2) || lastLines(stdout, 1) || err.message : 'the program is not where it puts it';
      reject(new Error(`Google’s installer did not finish: ${(err as { killed?: boolean } | null)?.killed ? 'it took too long' : said.replace(/[.\s]+$/, '')}`));
    });
    proc.stdin?.end();
  });
}

type Flow = LoginFlow & { proc?: ChildProcess; buf?: string; timer?: NodeJS.Timeout; expired?: boolean };

/** A limit of the whole plan: every group of models has a window used up. It lifts with the first of them that starts again. */
function allUsedUp(windows: UsageWindow[]): AgentUsage['limited'] {
  const groups = [...new Set(windows.map((w) => w.model ?? ''))];
  const full = groups.map((g) => windows.filter((w) => (w.model ?? '') === g && (w.usedPercent ?? 0) >= 100));
  if (!groups.length || full.some((f) => !f.length)) return null;
  // A group's windows all have to start again before its models run.
  const lifts = full.map((f) => f.reduce((a, b) => ((b.resetsAt ?? 0) > (a.resetsAt ?? 0) ? b : a)));
  const first = lifts.reduce((a, b) => ((b.resetsAt ?? Infinity) < (a.resetsAt ?? Infinity) ? b : a));
  return { label: first.label, resetsAt: first.resetsAt ?? null };
}

const ended = (f: Flow) => f.state === 'done' || f.state === 'failed' || f.state === 'cancelled';

/** The last reading of the plan's usage: when, its windows, and the AI credits left. */
interface PlanReading {
  at: number;
  windows: UsageWindow[];
  credits?: number;
}

/**
 * Antigravity CLI's one sign-in: whether `agy` is signed in, signing in with a link and a pasted code, signing out, what is left of
 * the plan and which models there are. The program is only ever started for a question the person asked (the sign-in check, a
 * sign-in, a sign-out, looking at the usage, picking a model), never on a clock.
 */
export class AntigravityControl extends EventEmitter {
  constructor(private db: DB) {
    super();
  }
  /** What the program starts with: the login shell's environment and the variables you set for Antigravity CLI's sign-in (Settings → Agents → Accounts). */
  private env = (): Record<string, string> => ({ ...agentBaseEnv(), ...accountEnv(this.db, 'antigravity', undefined) });
  flows = new Map<string, Flow>();
  /** The usage as last given out: the last reading of the plan, the last sign-in check, and what the sessions have said. */
  lastUsage: AgentUsage | null = null;

  /** The answer to "is it signed in", kept for a minute; `gen` changes when it is forgotten, so a check that was running does not bring it back. */
  private kept?: { at: number; status: AccountStatus };
  private asking?: Promise<AccountStatus>;
  private gen = 0;
  /** The last answer whatever its age: usage() says to sign in when it was signed out. */
  private last?: AccountStatus;
  private limit?: { label: string; resetsAt?: number | null; model?: string; at: number };
  /** The last reading of the plan's usage, from the app's data until the first one here (null: none). */
  private plan?: PlanReading | null;
  /** Why the last reading failed. */
  private planError?: string;
  /** Google's page for verifying the account, when that is why the last reading failed (agyVerifyUrl). */
  private verifyUrl?: string;
  private readingPlan?: Promise<AgentUsage>;
  private modelsKept?: { at: number; models: ModelOption[] };

  private saved(): { email?: string; plan?: string } {
    try {
      const j = JSON.parse(kvGet(this.db, SAVED_KEY) ?? '{}');
      return { ...(typeof j.email === 'string' && j.email ? { email: j.email } : {}), ...(typeof j.plan === 'string' && j.plan ? { plan: j.plan } : {}) };
    } catch {
      return {};
    }
  }
  private save(s: { email?: string; plan?: string }) {
    kvSet(this.db, SAVED_KEY, JSON.stringify(s));
  }
  private forgetSaved() {
    this.db.prepare('delete from kv where k in (?, ?)').run(SAVED_KEY, PLAN_KEY);
    this.plan = null;
    this.planError = this.verifyUrl = undefined;
    this.modelsKept = undefined;
  }

  private planReading(): PlanReading | null {
    if (this.plan === undefined) {
      try {
        const j = JSON.parse(kvGet(this.db, PLAN_KEY) ?? 'null');
        this.plan = j && typeof j.at === 'number' && Array.isArray(j.windows) ? j : null;
      } catch {
        this.plan = null;
      }
    }
    return this.plan ?? null;
  }
  private forgetAnswers() {
    this.gen++;
    this.kept = this.last = undefined;
  }

  /** The email this sign-in was last seen with, to name it in notes. */
  get email(): string | undefined {
    return this.saved().email;
  }

  /** Whether agy is signed in, from `agy models` (a quick call that needs no model turn), kept for a minute. */
  account(): Promise<AccountStatus> {
    if (this.kept && Date.now() - this.kept.at < KEEP_MS) return Promise.resolve(this.kept.status);
    return (this.asking ??= this.ask().finally(() => (this.asking = undefined)));
  }

  private async ask(): Promise<AccountStatus> {
    const gen = this.gen;
    const env = this.env();
    const bin = findCommand('agy', env);
    if (!bin) return { agent: 'antigravity', loggedIn: false, error: NOT_INSTALLED, install: agyInstall() };
    fs.mkdirSync(paths.probe, { recursive: true });
    const r = await new Promise<{ out: string; code: number; err?: Error }>((resolve) => {
      execProgram(bin, ['models'], { env, cwd: paths.probe, timeout: 30_000, maxBuffer: 4 << 20 }, (err, stdout, stderr) =>
        resolve({ out: `${stdout}\n${stderr}`, code: err ? (typeof err.code === 'number' ? err.code : -1) : 0, err: err ?? undefined }),
      );
    });
    const signedIn = agySignedIn(r.out, r.code);
    if (signedIn === null) return { agent: 'antigravity', loggedIn: false, error: `Could not ask Antigravity CLI about its sign-in: ${lastLines(r.out) || r.err?.message || 'no answer'}` };
    let status: AccountStatus;
    if (signedIn) {
      const listed = agyModels(r.out);
      if (listed.length) this.modelsKept = { at: Date.now(), models: listed };
      const s = this.saved();
      status = { agent: 'antigravity', loggedIn: true, ...(s.email ? { email: s.email } : {}), ...(s.plan ? { plan: s.plan } : {}), method: 'Google' };
    } else {
      status = { agent: 'antigravity', loggedIn: false };
      this.forgetSaved();
    }
    if (gen === this.gen) {
      // Signed in or out since the usage was last read: the next reading says so (it is kept a few minutes otherwise).
      if (this.last?.loggedIn !== status.loggedIn) this.lastUsage = null;
      this.kept = { at: Date.now(), status };
      this.last = status;
    }
    return status;
  }

  /**
   * The usage as it stands, without starting agy: the last reading of the plan (readUsage; a window that started again since is
   * unused), the sign-in as last seen, and a limit a session ran into while it lasts.
   */
  async usage(): Promise<AgentUsage> {
    const now = Date.now();
    if (this.last && !this.last.loggedIn && !this.last.error) return (this.lastUsage = { agent: 'antigravity', ok: false, signedOut: true, error: SIGN_IN_FIRST, fetchedAt: now, windows: [] });
    const s = this.saved();
    const plan = this.planReading();
    const windows = (plan?.windows ?? []).map((w) => (w.resetsAt && w.resetsAt <= now ? { ...w, usedPercent: 0, resetsAt: null } : w));
    const l = this.limit;
    let limited: AgentUsage['limited'] = null;
    if (l && (l.resetsAt != null ? l.resetsAt > now : now - l.at < LIMIT_MS)) limited = { label: l.label, resetsAt: l.resetsAt ?? null, ...(l.model ? { model: l.model } : {}) };
    else this.limit = undefined;
    limited ??= allUsedUp(windows);
    const account = { ...(s.email ? { email: s.email } : {}), ...(s.plan ? { plan: s.plan } : {}) };
    return (this.lastUsage = {
      agent: 'antigravity',
      ok: true,
      fetchedAt: plan?.at ?? now,
      windows,
      ...(Object.keys(account).length ? { account } : {}),
      ...(plan?.credits != null ? { credits: { balance: String(plan.credits), hasCredits: plan.credits > 0 } } : {}),
      ...(windows.length ? (this.planError ? { error: this.planError } : {}) : { note: this.planError ?? NOT_READ }),
      ...(this.verifyUrl ? { verifyUrl: this.verifyUrl } : {}),
      limited,
    });
  }

  /** When the plan's usage was last read. */
  get readAt(): number | undefined {
    return this.planReading()?.at;
  }

  /** The person pressed Check again on the prompt to verify the account, and the reading under way answers it. */
  private continueAsked = false;

  /**
   * Reads what is left of the plan with the program, because a person looks (see the top); one reading serves all who ask
   * meanwhile. `continue`: the person's Check again on the prompt to verify the account: if the reading works, the
   * sessions that waited continue as their doing (also when it joins a reading already under way).
   */
  readUsage(o: { continue?: boolean } = {}): Promise<AgentUsage> {
    if (o.continue) this.continueAsked = true;
    return (this.readingPlan ??= this.readPlan().finally(() => {
      this.readingPlan = undefined;
      // Whatever came of it: a Check again counts for the one reading.
      this.continueAsked = false;
    }));
  }

  private async readPlan(): Promise<AgentUsage> {
    const gen = this.gen;
    const env = this.env();
    const bin = findCommand('agy', env);
    const fail = (why: string, verify?: string) => {
      this.planError = why;
      this.verifyUrl = verify;
      return this.usage();
    };
    if (!bin) return fail(NOT_INSTALLED);
    fs.mkdirSync(paths.probe, { recursive: true });
    const run = (args: string[]) =>
      new Promise<{ out: string; err: string; code: number }>((resolve) => {
        const p = execProgram(bin, args, { env, cwd: paths.probe, timeout: 30_000, maxBuffer: 4 << 20 }, (e, out, err) => resolve({ out, err, code: e ? (typeof e.code === 'number' ? e.code : -1) : 0 }));
        p.stdin?.end();
      });
    const ask = async (command: string) => {
      const r = await run(['-p', `/${command}`, '--output-format', 'json']);
      const a = agyCommand(r.out, command);
      // Google's link whole: from the answer's error (its JSON writes & as \u0026), else from what the program printed.
      const verify = a.data ? undefined : (agyVerifyUrl(a.error ?? '') ?? agyVerifyUrl(r.err) ?? agyVerifyUrl(r.out));
      return { ...a, error: a.error ?? (a.data ? undefined : lastLines(r.err) || lastLines(r.out) || 'no answer'), signedOut: !a.data && agySignedIn(`${r.out}\n${r.err}`, r.code || 1) === false, verify };
    };
    // Headless mode answers these commands itself since 1.1.10; an older one would have the model answer them.
    const version = /(\d+)\.(\d+)\.(\d+)/.exec((await run(['--version'])).out);
    if (version && Number(version[1]) * 1e6 + Number(version[2]) * 1e3 + Number(version[3]) < 1_001_010) return fail(TOO_OLD);
    const u = await ask('usage');
    // Signed in or out meanwhile: what was read may be another person's.
    if (gen !== this.gen) return this.usage();
    if (u.signedOut) {
      this.signedOut();
      // Sessions that waited for it to be verified wait for a sign-in now.
      for (const session of verifyNeed('antigravity', undefined)?.sessions ?? []) needSignIn({ agent: 'antigravity', session });
      return this.usage();
    }
    // Google's account check stopped it: the card says so in plain words, with Google's page to verify the account on.
    // A prompt that asks for it already gets this link, the newest.
    if (u.verify) {
      if (verifyNeed('antigravity', undefined)) needVerify({ agent: 'antigravity', url: u.verify });
      return fail(VERIFY, u.verify);
    }
    if (!u.data) return fail(`Antigravity CLI could not say how much of the plan is left: ${u.error}`);
    const c = await ask('credits');
    if (gen !== this.gen) return this.usage();
    const credits = c.data?.remaining_credits;
    this.planError = this.verifyUrl = undefined;
    this.plan = { at: Date.now(), windows: agyWindows(u.data), ...(typeof credits === 'number' && Number.isFinite(credits) ? { credits } : {}) };
    kvSet(this.db, PLAN_KEY, JSON.stringify(this.plan));
    // A limit a session ran into is over when no window of those it counts against is used up any more.
    if (this.limit && !this.plan.windows.some((w) => (w.usedPercent ?? 0) >= 100 && limitHolds(w.model, this.limit!.model))) this.limit = undefined;
    const usage = await this.usage();
    this.emit('usage', usage);
    // The account works: sessions Google's account check stopped continue (by themselves only after Check again on the prompt).
    markVerified('antigravity', undefined, { byPerson: this.continueAsked });
    return usage;
  }

  /** The models of this account, each with its thinking levels (`agy models`, kept a while): what the start page offers before any session. */
  async models(): Promise<ModelOption[]> {
    if (this.modelsKept && Date.now() - this.modelsKept.at < MODELS_MS) return this.modelsKept.models;
    this.kept = undefined;
    await this.account();
    return this.modelsKept?.models ?? [];
  }

  /** A session said which plan this is (the tier its `session/new` answer carries). */
  notePlan(tier: unknown) {
    if (!shapeLogged && tier != null) {
      shapeLogged = true;
      console.warn('[antigravity] tier shape', JSON.stringify(shapeOf(tier)));
    }
    const plan = antigravityPlanName(tier);
    if (!plan) return;
    const s = this.saved();
    if (s.plan === plan) return;
    this.save({ ...s, plan });
    if (this.kept?.status.loggedIn) this.kept.status = { ...this.kept.status, plan };
    if (this.last?.loggedIn) this.last = { ...this.last, plan };
    this.emit('account');
  }

  /** A session ran into a usage limit, on a model whose limits are `model` (agyGroup): usage() shows it until it lifts. */
  noteLimit(l: { label: string; resetsAt?: number | null; model?: string | null }) {
    this.limit = { label: l.label, resetsAt: l.resetsAt, ...(l.model ? { model: l.model } : {}), at: Date.now() };
  }

  /** A session found it signed out: the answer to "is it signed in" is no from now on, and the saved sign-in goes. */
  noteSignedOut() {
    this.signedOut();
  }

  private signedOut() {
    this.forgetSaved();
    const status: AccountStatus = { agent: 'antigravity', loggedIn: false };
    this.gen++;
    this.kept = { at: Date.now(), status };
    this.last = status;
    this.lastUsage = null;
  }

  /**
   * A person's sign-in. Without `agy` here Google's installer runs first, and the flow says so meanwhile (longer than a page
   * should wait for one answer). Closing the dialog leaves the installer to finish: the next sign-in finds the program, or
   * waits for it.
   */
  async startLogin(): Promise<LoginFlow> {
    this.cancelAll();
    for (const [id, f] of this.flows) if (ended(f)) this.flows.delete(id);
    const id = crypto.randomBytes(8).toString('hex');
    const flow: Flow = { id, agent: 'antigravity', method: 'google', state: 'starting', buf: '' };
    this.flows.set(id, flow);
    // While the installer runs, the program may be there but not whole.
    const here = installer ? null : findCommand('agy', agentBaseEnv());
    if (here) return this.login(flow, here);
    flow.installing = true;
    void installAgy()
      .then((bin) => (flow.state === 'starting' ? this.login(flow, bin) : undefined))
      .catch((e: Error) => {
        if (flow.state !== 'starting') return;
        // (Still `installing` when it was the installer that failed: the page then shows how to run it by hand.)
        flow.state = 'failed';
        flow.error = e.message;
        this.emit('flow', flow);
      });
    return flow;
  }

  /** Runs the sign-in of a flow with the program: `agy acp --login` gives Google's link, then takes the code its page shows (or the page's whole address). */
  private async login(flow: Flow, bin: string): Promise<LoginFlow> {
    flow.installing = undefined;
    const env = this.env();
    fs.mkdirSync(paths.probe, { recursive: true });
    const run = launch(bin, ['acp', '--login'], env);
    const proc = spawn(run.cmd, run.args, { cwd: paths.probe, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    flow.proc = proc;
    proc.stdin.on('error', () => {});
    // A sign-in nobody finishes does not wait for ever.
    flow.timer = setTimeout(() => {
      if (!flow.proc) return;
      flow.expired = true;
      flow.proc.kill();
    }, LOGIN_MS);
    flow.timer.unref?.();
    const onData = (d: Buffer) => {
      flow.buf = ((flow.buf ?? '') + d.toString('utf8')).slice(-100_000);
      if (flow.url) return;
      const p = agyLoginPrompt(flow.buf);
      if (!p.url) return;
      flow.url = p.url;
      flow.state = 'waiting';
      flow.needsInput = 'code';
      flow.message = 'Open the link, sign in with your Google account, then paste the code the page shows (or the whole address of the page you land on).';
      this.emit('flow', flow);
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    const finish = (ok: boolean, why?: string) => {
      if (!flow.proc) return;
      flow.proc = undefined;
      clearTimeout(flow.timer);
      if (flow.state === 'cancelled') return;
      flow.needsInput = undefined;
      if (ok) {
        flow.state = 'done';
        flow.message = 'Signed in to Antigravity CLI';
        const email = agyLoggedInAs(flow.buf ?? '');
        const before = this.saved();
        // The plan stays only for the same person: a different account may have another one (a session tells it again), and its
        // own usage.
        if (!email || before.email !== email) this.forgetSaved();
        this.save({ ...(email ? { email } : {}), ...(email && before.email === email && before.plan ? { plan: before.plan } : {}) });
        this.forgetAnswers();
        this.lastUsage = null;
      } else {
        flow.state = 'failed';
        flow.message = undefined;
        // What the program said after it asked for the code (its link and instructions are not the reason).
        const said = (flow.buf ?? '').split(/press enter:/i).pop() ?? '';
        flow.error = (flow.expired ? why : lastLines(said)) || why || 'Sign-in failed';
      }
      this.emit('flow', flow);
      if (ok) {
        this.emit('account');
        // What is left of the plan, for the person who just signed in.
        void this.readUsage().catch(() => {});
      }
    };
    proc.on('error', (e) => finish(false, e.message));
    proc.on('close', (code) => finish(code === 0, flow.expired ? 'The sign-in took too long: start it again' : `agy stopped with code ${code}`));
    // Wait briefly for the link so the first response already has it.
    for (let i = 0; i < 60 && flow.proc && !flow.url; i++) await new Promise((r) => setTimeout(r, 100));
    return flow;
  }

  /** The code the page showed (or the whole address of the page, which holds it): passed to the program as its line. */
  submitCode(flowId: string, code: string): LoginFlow {
    const flow = this.flows.get(flowId);
    if (!flow?.proc || ended(flow)) throw new Error('This sign-in is no longer running');
    const text = code.trim();
    if (!text || text.length > 4000) throw new Error('Paste the code from the page');
    flow.state = 'verifying';
    flow.needsInput = undefined;
    flow.proc.stdin?.write(`${text}\n`);
    this.emit('flow', flow);
    return flow;
  }

  cancelLogin(flowId: string) {
    const flow = this.flows.get(flowId);
    if (!flow || ended(flow)) return;
    flow.state = 'cancelled';
    flow.needsInput = undefined;
    clearTimeout(flow.timer);
    flow.proc?.kill();
    flow.proc = undefined;
    this.emit('flow', flow);
  }

  /** Cancels the sign-in that is running, if there is one. */
  cancelAll() {
    for (const f of this.flows.values()) if (f.state === 'waiting' || f.state === 'starting' || f.state === 'verifying') this.cancelLogin(f.id);
  }

  /**
   * Signs out: agy has no command for it, but its agent has a `logout` method. Throws when the program could not do it (it
   * is still signed in then, and so is what the app keeps).
   */
  async logout() {
    const env = this.env();
    if (findCommand('agy', env)) {
      this.cancelAll();
      let failed: string | undefined;
      try {
        const a = (await agyAsk(env, [{ method: 'logout', params: {} }])).results[0];
        if (a?.error) failed = a.error.message;
      } catch (e) {
        failed = (e as Error).message;
      }
      if (failed) {
        this.forgetAnswers();
        throw new Error(`Antigravity CLI could not sign out: ${failed}`);
      }
    }
    this.signedOut();
    this.lastUsage = null;
    this.emit('account');
  }
}

/** Antigravity CLI's sign-in progress ('flow') and readings of its plan's usage ('usage'), for the pages (there is only the one, so no account goes with them). */
export const antigravityFlows = new EventEmitter();

let control: AntigravityControl | undefined;

/** The control of Antigravity CLI's sign-in: the program's own only, an added account never exists for it (accountEnv says so). */
export function antigravityControl(db: DB, account?: string | null): AntigravityControl {
  if (account) accountEnv(db, 'antigravity', account);
  if (!control) {
    control = new AntigravityControl(db);
    control.on('flow', (f: LoginFlow) => antigravityFlows.emit('flow', f, undefined));
    control.on('usage', (u: AgentUsage) => antigravityFlows.emit('usage', u));
  }
  return control;
}

/** Nothing is kept for an added account, as there are none: here for the sake of grok.ts's twin. */
export function dropAntigravityControl(_id: string) {}
