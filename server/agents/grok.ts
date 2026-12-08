// Grok Build's accounts: which account the `grok` program is signed in as, signing in and out of it, and what its agent says
// of the account (its models and their efforts). Grok keeps everything in its home folder (GROK_HOME, ~/.grok): the default
// account is that folder, an added account is a folder of its own (server/accounts.ts). Sessions run over ACP
// (server/agents/acp.ts); this is only the account side, a program run for each question (`grok models` says whether it is
// signed in; `grok login --device-auth` signs in with a code, nothing to paste; its agent, started briefly, answers the rest).
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import type { AccountStatus, AgentUsage, LoginFlow, ModelOption, UsageWindow } from '../../shared/types.ts';
import { accountEnv } from '../accounts.ts';
import { noteSignIn } from '../signin.ts';
import { ensureCommand } from '../clients.ts';
import { config, paths } from '../config.ts';
import type { DB } from '../db.ts';
import { agentBaseEnv } from '../env.ts';
import { execProgram, launch } from '../platform.ts';
import { acpModelOptions, findCommand } from './acp.ts';

type Json = Record<string, any>;

const ANSI = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g;
const clean = (text: string) => text.replace(ANSI, '').replace(/\r/g, '');

/** The link and the code `grok login --device-auth` prints (colours and all) while it waits for you. */
export function grokLoginPrompt(text: string): { url?: string; code?: string } {
  const t = clean(text);
  const url = /https:\/\/[^\s"'<>]+/.exec(t)?.[0].replace(/[.,;:)]+$/, '');
  // The line after "Confirm this code…", else the code the link carries.
  const after = /Confirm this code[^\n]*\n\s*(?:\n\s*)?([A-Za-z0-9]{3,}(?:-[A-Za-z0-9]{3,})+)\s*$/m.exec(t)?.[1];
  const inUrl = url ? /[?&]user_code=([A-Za-z0-9-]+)/.exec(url)?.[1] : undefined;
  return { url, code: after ?? inUrl };
}

/** What `grok models` says of the sign-in (its first line), or null when it says neither. */
export function grokSignedIn(text: string): { loggedIn: boolean; detail?: string; email?: string } | null {
  const first = clean(text)
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean);
  if (!first) return null;
  if (/not (authenticated|logged in|signed in)/i.test(first)) return { loggedIn: false };
  const on = /^You are logged in with\s+(.*)$/i.exec(first);
  if (!on) return null;
  const detail = on[1].trim().replace(/[.:]$/, '') || undefined;
  return { loggedIn: true, detail, email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(detail ?? '')?.[0] };
}

/** The email in what Grok's agent answers `_x.ai/auth/info` with, when it is there. */
export function grokEmail(answer: Json | undefined): string | undefined {
  const v = answer?.email ?? answer?.result?.email;
  return typeof v === 'string' && /^[^\s@]+@[^\s@]+$/.test(v) ? v : undefined;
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

/** Every run of grok the app makes: its own auto-updater stays off (the app updates it: Settings → Agents), unless you set it. */
function grokEnv(extra: Record<string, string>): Record<string, string> {
  const env = { ...agentBaseEnv(), ...extra };
  if (!env.GROK_DISABLE_AUTOUPDATER) env.GROK_DISABLE_AUTOUPDATER = '1';
  return env;
}

type Flow = LoginFlow & { proc?: ChildProcess; buf?: string };

// ---- plan usage: Grok's `_x.ai/billing` answer -----------------------------------------------------------------------
// The answer is the `BillingConfigResponse` of Grok Build's public source (billing.rs): `config` in camelCase, and the two
// top-level names as the source serializes them (`on_demand_enabled`, `subscription_tier`). It is proto3 JSON: a zero amount is
// `{}`, and a zero percentage or a missing field is left out. Amounts are US cents: `{ "val": 1250 }` is $12.50.

/** Dollars from a cent amount: `{ val: 1250 }` (`{}` is zero), or a plain number or numeric string of cents. Null when there is none. */
function dollarsOf(v: unknown): number | null {
  const raw = v && typeof v === 'object' && !Array.isArray(v) ? ((v as Json).val ?? 0) : v;
  const cents = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(raw) ? Number(raw) : null;
  return cents == null || !Number.isFinite(cents) ? null : cents / 100;
}

/** A time in ms from an RFC 3339 string (the source's period start and end), or null. */
function timeOf(v: unknown): number | null {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isNaN(t) ? null : t;
}

/** The plan's name as people say it: Grok's tier codes (SUPER_GROK_HEAVY…) or names, tidied. */
function planName(v: string): string {
  const t = v.replace(/^(subscription[_ ]?tier|tier|plan)[_ ]?/i, '').trim();
  if (/heavy/i.test(t)) return 'SuperGrok Heavy';
  if (/super[_ ]?grok[_ ]?plus|grok[_ ]?plus/i.test(t)) return 'SuperGrok Plus';
  if (/super[_ ]?grok/i.test(t)) return 'SuperGrok';
  return /^[A-Z0-9_]+$/.test(t) ? t.toLowerCase().replace(/(^|_)(\w)/g, (_m, a, c) => (a ? ' ' : '') + c.toUpperCase()) : t;
}

/**
 * Grok Build's plan usage from its `_x.ai/billing` answer, read by the names the answer has (see above):
 * - the window: `config.creditUsagePercent` (0 to 100); else the deprecated `used` over `monthlyLimit`; else 0 when there is a
 *   `currentPeriod`; else no window. Its period is `currentPeriod`, else `billingPeriodStart` and `billingPeriodEnd`: weekly,
 *   monthly or daily by its type, else by its length, else "Usage". Its reset is the period's end;
 * - credits: `prepaidBalance`, in dollars, when the answer has it;
 * - pay as you go: on unless `on_demand_enabled` is false, with an `onDemandCap` above zero: the cap and `onDemandUsed`, in dollars;
 * - a limit reached: the window at 100% with no prepaid balance and no pay as you go left under its cap ("Spending cap" when
 *   the cap is what is used up, else "Weekly limit", "Monthly limit", "Daily limit" or "Plan limit");
 * - the plan from `subscription_tier` (SuperGrok Heavy, Premium+, Ultra).
 * The history of past periods is not read.
 */
export function grokUsage(raw: Json): AgentUsage {
  const c: Json = raw.config && typeof raw.config === 'object' ? raw.config : {};
  const period: Json | undefined = c.currentPeriod ?? (c.billingPeriodStart || c.billingPeriodEnd ? { start: c.billingPeriodStart, end: c.billingPeriodEnd } : undefined);
  const start = timeOf(period?.start);
  const end = timeOf(period?.end);
  const days = start != null && end != null ? (end - start) / 86_400_000 : null;

  // The window's kind: by the period's type, else by its length (a week is 6 to 8 days, a month 27 to 32, a day 0.9 to 1.1).
  const type = typeof period?.type === 'string' ? period.type.toUpperCase() : '';
  const kind = /WEEK/.test(type) ? 'weekly' : /MONTH/.test(type) ? 'monthly' : /DAY/.test(type) ? 'daily' : days == null ? 'usage' : days >= 6 && days <= 8 ? 'weekly' : days >= 27 && days <= 32 ? 'monthly' : days >= 0.9 && days <= 1.1 ? 'daily' : 'usage';
  const label = { weekly: 'Weekly', monthly: 'Monthly', daily: 'Daily', usage: 'Usage' }[kind];
  const windowMinutes = kind === 'weekly' ? 10080 : kind === 'daily' ? 1440 : days != null ? Math.round(days * 1440) : null;

  const limit = dollarsOf(c.monthlyLimit);
  let usedPercent: number | null = null;
  if (typeof c.creditUsagePercent === 'number' && Number.isFinite(c.creditUsagePercent)) usedPercent = c.creditUsagePercent;
  else if (limit != null && limit > 0) usedPercent = ((dollarsOf(c.used) ?? 0) / limit) * 100;
  else if (c.currentPeriod) usedPercent = 0;
  const windows: UsageWindow[] = [];
  if (usedPercent != null) windows.push({ id: kind, label, usedPercent: Math.max(0, Math.round(usedPercent * 10) / 10), resetsAt: end, windowMinutes });

  // Credits: the prepaid balance, when the answer has one.
  const prepaid = dollarsOf(c.prepaidBalance) ?? 0;
  const credits: AgentUsage['credits'] = c.prepaidBalance != null ? { balance: String(prepaid), hasCredits: prepaid > 0 } : null;

  // Pay as you go: on unless the answer turns it off, and with a cap above zero.
  const onDemandOn = (raw.on_demand_enabled ?? raw.onDemandEnabled) !== false;
  const cap = dollarsOf(c.onDemandCap);
  const onDemand = onDemandOn && cap != null && cap > 0 ? { cap, used: dollarsOf(c.onDemandUsed) ?? 0 } : null;
  const extra: AgentUsage['extra'] = onDemand ? { enabled: true, monthlyLimit: onDemand.cap, used: onDemand.used, utilization: (onDemand.used / onDemand.cap) * 100, currency: 'USD' } : null;

  // A limit reached: the window is full, and nothing is left to go on with.
  let limited: AgentUsage['limited'] = null;
  const full = windows.find((w) => (w.usedPercent ?? 0) >= 100);
  const paygLeft = onDemand != null && onDemand.used < onDemand.cap;
  if (full && prepaid <= 0 && !paygLeft) limited = { label: onDemand ? 'Spending cap' : full.id === 'usage' ? 'Plan limit' : `${full.label} limit`, resetsAt: full.resetsAt ?? null };

  const tier = raw.subscription_tier ?? raw.subscriptionTier;
  const plan = typeof tier === 'string' && tier.trim() ? planName(tier) : undefined;

  // An answer in which nothing was recognised logs its shape once (its keys and kinds, never its values).
  if (!windows.length && !credits && !plan && !shapeLogged) {
    shapeLogged = true;
    console.warn('[grok] billing shape', JSON.stringify(shapeOf(raw)));
  }

  const u: AgentUsage = { agent: 'grok', ok: true, fetchedAt: Date.now(), windows };
  if (plan) u.account = { plan };
  if (credits) u.credits = credits;
  if (extra) u.extra = extra;
  if (limited) u.limited = limited;
  return u;
}

/** What Grok's agent said to `_x.ai/billing`: the usage, or why there is none (`keep`: the last numbers still stand). */
export function grokBilling(a: GrokAnswer | undefined): { usage: AgentUsage } | { error: string; keep: boolean; signedOut?: boolean } {
  const e = a?.error;
  if (!e) return { usage: grokUsage(a?.result ?? {}) };
  // The reason is text in `data` when the agent has one ("Billing service error: HTTP 403"); "Internal error" alone hides it.
  const detail = typeof e.data === 'string' && e.data ? e.data : e.message;
  if (e.code === -32000 || /authentication|sign.?in|log.?in|HTTP 401/i.test(`${e.message} ${detail}`)) return { error: "Sign in to see Grok's plan usage.", keep: false, signedOut: true };
  if (e.code === -32601) return { error: 'This version of Grok Build does not report plan usage. Update it in Settings → Agents.', keep: false };
  return { error: `Grok Build could not read the plan usage: ${detail}`, keep: true };
}

/** The keys and kinds of values in an answer, never the values: what the log shows of the billing answer. */
function shapeOf(v: unknown, depth = 0): unknown {
  if (Array.isArray(v)) return depth > 6 ? 'array' : v.length ? [`${v.length}×`, shapeOf(v[0], depth + 1)] : [];
  if (v && typeof v === 'object') return depth > 6 ? 'object' : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shapeOf(x, depth + 1)]));
  return v === null ? 'null' : typeof v;
}
let shapeLogged = false;

/** A call's answer from Grok Build's agent: its result, or its error (an error is an answer too). */
export type GrokAnswer = { result?: Json; error?: { code?: number; message: string; data?: unknown } };

/**
 * Asks Grok Build's agent about the account rather than a session (its models, its plan's billing): starts
 * `grok agent --no-leader stdio` for a moment, initializes it, makes each call in turn and stops it. `extraEnv` points it at an
 * added account (GROK_HOME). Throws when grok is not installed, does not start, or takes longer than `timeoutMs`.
 */
export async function grokAsk(extraEnv: Record<string, string>, calls: { method: string; params?: Json }[], timeoutMs = 30_000): Promise<{ init: Json; results: GrokAnswer[] }> {
  const env = grokEnv(extraEnv);
  const bin = findCommand('grok', env);
  if (!bin) throw new Error('Grok Build is not installed');
  fs.mkdirSync(paths.probe, { recursive: true });
  const run = launch(bin, ['agent', '--no-leader', 'stdio'], env);
  const proc = spawn(run.cmd, run.args, { cwd: paths.probe, env, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  const waiting = new Map<number, (m: Json) => void>();
  let buf = '';
  proc.stdout!.on('data', (d: Buffer) => {
    buf += d.toString('utf8');
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      try {
        const m = JSON.parse(line);
        // Answers only: the agent's own notes and requests (session setup, MCP servers) are not ours to answer here.
        if (m.id != null && !m.method) waiting.get(Number(m.id))?.(m);
      } catch {}
    }
  });
  proc.stdin!.on('error', () => {});
  const gone = new Promise<never>((_, reject) => {
    proc.on('error', reject);
    proc.on('exit', () => reject(new Error('Grok Build stopped before it answered')));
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
    timer = setTimeout(() => reject(new Error('Grok Build did not answer in time')), timeoutMs);
  });
  late.catch(() => {});
  const work = async () => {
    const init = await call('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'hydor', title: 'Hydor', version: config.version } });
    if (init.error) throw new Error(String(init.error.message ?? 'Grok Build did not start'));
    const results: GrokAnswer[] = [];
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

/** Account calls for one Grok Build account: its sign-in status, signing in with a device code, and signing out. */
export class GrokControl extends EventEmitter {
  /** `envSource` is the environment its program starts with: GROK_HOME for an added account, and the variables you set for it. A function is asked at each use. */
  constructor(private envSource: Record<string, string> | (() => Record<string, string>) = {}) {
    super();
  }
  private get extraEnv(): Record<string, string> {
    return typeof this.envSource === 'function' ? this.envSource() : this.envSource;
  }
  flows = new Map<string, Flow>();
  private modelsKept?: { at: number; models: ModelOption[] };
  /** The last reading of the plan's usage (also one that failed), and the last that worked. */
  lastUsage: AgentUsage | null = null;
  private lastGood: AgentUsage | null = null;
  private reading?: Promise<AgentUsage>;
  /** The email this account was last seen signed in as (account()), to name it in notes. */
  email?: string;
  /** Who is signed in, as Grok's agent says (`grok models` says only that someone is): until a sign-in or sign-out, ten minutes at most. */
  private who?: { at: number; email?: string };

  /**
   * The plan's usage, as Grok's agent answers `_x.ai/billing` (it starts for a second: do not call it often). Signed out or
   * not installed is an answer in plain words, not a throw; a read that fails for another reason keeps the last numbers.
   */
  usage(): Promise<AgentUsage> {
    return (this.reading ??= this.readUsage().finally(() => (this.reading = undefined)));
  }

  private async readUsage(): Promise<AgentUsage> {
    const fetchedAt = Date.now();
    const fail = (error: string, keep = false, signedOut = false): AgentUsage => {
      const u: AgentUsage = keep && this.lastGood ? { ...this.lastGood, ok: false, error, fetchedAt } : { agent: 'grok', ok: false, ...(signedOut ? { signedOut } : {}), error, fetchedAt, windows: [] };
      if (!keep) this.lastGood = null;
      return (this.lastUsage = u);
    };
    try {
      const a = (await grokAsk(this.extraEnv, [{ method: '_x.ai/billing', params: {} }])).results[0];
      const b = grokBilling(a);
      if ('error' in b) {
        // With an xAI API key there is no plan to read, and no sign-in is missing.
        const out = !!b.signedOut && !grokEnv(this.extraEnv).XAI_API_KEY;
        if (out) this.emit('signin', false);
        return fail(b.error, b.keep, out);
      }
      this.emit('signin', true);
      // The billing does not say who is signed in: the quick sign-in check gives the email for the card, once.
      if (this.email === undefined) await this.account().catch(() => undefined);
      const account = { ...b.usage.account, ...(this.email && !b.usage.account?.email ? { email: this.email } : {}) };
      return (this.lastUsage = this.lastGood = { ...b.usage, ...(Object.keys(account).length ? { account } : {}), fetchedAt });
    } catch (e) {
      const m = (e as Error).message;
      return fail(/not installed/i.test(m) ? 'Grok Build is not installed yet: it installs itself the first time you sign in or start a session.' : `Grok Build could not read the plan usage: ${m}`, !/not installed/i.test(m));
    }
  }

  /**
   * Grok Build's models for this account, each with the efforts it takes, as its agent lists them (before any session:
   * the start page's pickers). Kept ten minutes; a sign-in or sign-out forgets them, since the list depends on it.
   */
  async models(): Promise<ModelOption[]> {
    if (this.modelsKept && Date.now() - this.modelsKept.at < 10 * 60_000) return this.modelsKept.models;
    const { init, results } = await grokAsk(this.extraEnv, [{ method: '_x.ai/models/list' }]);
    // Grok's agent wraps this answer once more ({ result: { availableModels } }).
    const listed = results[0]?.result?.result ?? results[0]?.result;
    const models = acpModelOptions(Array.isArray(listed?.availableModels) ? listed : init._meta?.modelState);
    this.modelsKept = { at: Date.now(), models };
    return models;
  }

  /** The email of the account signed in, from Grok's agent: asked once for a sign-in, as it starts for a moment. */
  private async askEmail(): Promise<string | undefined> {
    if (!this.who || Date.now() - this.who.at > 10 * 60_000) {
      const said = await grokAsk(this.extraEnv, [{ method: '_x.ai/auth/info' }], 10_000).catch(() => null);
      this.who = { at: Date.now(), email: grokEmail(said?.results[0]?.result) };
    }
    return this.who.email;
  }

  /** Whether grok is signed in here, from `grok models` (a quick call that needs no model turn), and as whom. */
  async account(): Promise<AccountStatus> {
    const env = grokEnv(this.extraEnv);
    const bin = findCommand('grok', env);
    if (!bin) return { agent: 'grok', loggedIn: false, error: 'Grok Build is not installed yet: it installs itself the first time you sign in or start a session.' };
    fs.mkdirSync(paths.probe, { recursive: true });
    const r = await new Promise<{ out: string; err?: Error }>((resolve) => {
      execProgram(bin, ['models'], { env, cwd: paths.probe, timeout: 20_000, maxBuffer: 4 << 20 }, (err, stdout, stderr) => resolve({ out: `${stdout}\n${stderr}`, err: err ?? undefined }));
    });
    const s = grokSignedIn(r.out);
    if (s) this.emit('signin', s.loggedIn);
    if (s?.loggedIn) {
      // An xAI API key (XAI_API_KEY) is billed by use, not a plan.
      const key = /\bapi key\b/i.test(s.detail ?? '');
      this.email = s.email ?? (key ? undefined : await this.askEmail());
      const plan = key ? undefined : this.lastGood?.account?.plan;
      return { agent: 'grok', loggedIn: true, ...(this.email ? { email: this.email } : {}), ...(plan ? { plan } : {}), method: key ? 'API key' : 'Grok', detail: s.detail };
    }
    if (s) {
      this.email = this.who = undefined;
      return { agent: 'grok', loggedIn: false, detail: s.detail };
    }
    return {
      agent: 'grok',
      loggedIn: false,
      error: r.err ? `Could not ask Grok Build about its sign-in: ${lastLines(r.out) || r.err.message}` : `Grok Build did not say whether it is signed in: ${lastLines(r.out, 1) || 'no output'}`,
    };
  }

  /** `grok login --device-auth`: the link and the code to confirm, then it waits for the approval. */
  async startLogin(): Promise<LoginFlow> {
    this.cancelAll();
    const id = crypto.randomBytes(8).toString('hex');
    const flow: Flow = { id, agent: 'grok', method: 'device', state: 'starting', buf: '' };
    this.flows.set(id, flow);
    // Signing in needs Grok Build: when it is not here it is installed first, and the flow says so meanwhile (a minute or two,
    // longer than a page should wait for one answer).
    const here = findCommand('grok', grokEnv(this.extraEnv));
    if (here) return this.login(flow, here);
    flow.installing = true;
    void ensureCommand('grok').then(
      (bin) => (flow.state === 'starting' ? this.login(flow, bin ?? 'grok') : undefined),
      (e: Error) => {
        if (flow.state !== 'starting') return;
        flow.state = 'failed';
        flow.installing = undefined;
        flow.error = e.message;
        this.emit('flow', flow);
      },
    );
    return flow;
  }

  /** Runs the sign-in of a flow, once the program is here. */
  private async login(flow: Flow, bin: string): Promise<LoginFlow> {
    flow.installing = undefined;
    fs.mkdirSync(paths.probe, { recursive: true });
    // The program is not asked to open a browser on this computer: the page shows the link.
    const env = { ...grokEnv(this.extraEnv), BROWSER: 'true' };
    const run = launch(bin, ['login', '--device-auth'], env);
    const proc = spawn(run.cmd, run.args, { cwd: paths.probe, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    flow.proc = proc;
    const onData = (d: Buffer) => {
      flow.buf = ((flow.buf ?? '') + d.toString('utf8')).slice(-100_000);
      const p = grokLoginPrompt(flow.buf);
      let changed = false;
      if (p.url && !flow.url) {
        flow.url = p.url;
        flow.state = 'waiting';
        flow.message = 'Open the link, sign in to your Grok account and confirm the code.';
        changed = true;
      }
      if (p.code && !flow.code) {
        flow.code = p.code;
        changed = true;
      }
      if (changed) this.emit('flow', flow);
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    const finish = (ok: boolean, why?: string) => {
      if (!flow.proc) return;
      flow.proc = undefined;
      if (flow.state === 'cancelled') return;
      flow.state = ok ? 'done' : 'failed';
      if (ok) flow.message = 'Signed in to Grok';
      else {
        flow.message = undefined;
        flow.error = lastLines(flow.buf ?? '') || why || 'Sign-in failed';
      }
      this.emit('flow', flow);
      if (ok) {
        this.modelsKept = this.who = undefined;
        this.lastUsage = this.lastGood = null;
        this.emit('account');
      }
    };
    proc.on('error', (e) => finish(false, e.message));
    proc.on('close', (code) => finish(code === 0, `grok stopped with code ${code}`));
    // Wait briefly for the link (and the code that comes with it) so the first response already has them.
    const sleep = () => new Promise((r) => setTimeout(r, 100));
    for (let i = 0; i < 60 && flow.proc && !flow.url; i++) await sleep();
    for (let i = 0; i < 5 && flow.proc && flow.url && !flow.code; i++) await sleep();
    return flow;
  }

  cancelLogin(flowId: string) {
    const flow = this.flows.get(flowId);
    if (!flow) return;
    if (flow.state === 'done' || flow.state === 'failed' || flow.state === 'cancelled') return;
    flow.state = 'cancelled';
    flow.proc?.kill();
    flow.proc = undefined;
    this.emit('flow', flow);
  }

  /** Cancels the sign-in that is running, if there is one. */
  cancelAll() {
    for (const f of this.flows.values()) if (f.state === 'waiting' || f.state === 'starting' || f.state === 'verifying') this.cancelLogin(f.id);
  }

  async logout() {
    const env = grokEnv(this.extraEnv);
    const bin = findCommand('grok', env);
    if (bin) {
      fs.mkdirSync(paths.probe, { recursive: true });
      await new Promise<void>((resolve) => execProgram(bin, ['logout'], { env, cwd: paths.probe, timeout: 20_000 }, () => resolve()));
    }
    this.modelsKept = this.who = this.email = undefined;
    this.lastUsage = this.lastGood = null;
    this.emit('signin', false);
    this.emit('account');
  }
}

/** Every Grok sign-in's progress (the program's own account's and the added ones'), for the page. */
export const grokFlows = new EventEmitter();

const controls = new Map<string, GrokControl>();

/** The control of a Grok Build account: the program's own (none), or an added one by its id. */
export function grokControl(db: DB, account?: string | null): GrokControl {
  const key = account || '';
  let c = controls.get(key);
  if (!c) {
    c = new GrokControl(() => accountEnv(db, 'grok', key || undefined));
    // With the account it is for (none: the program's own sign-in), so a finished sign-in clears just that one (server/signin.ts).
    c.on('flow', (f: LoginFlow) => grokFlows.emit('flow', f, key || undefined));
    // What its program says of its sign-in, whenever it is read: a signed-out account is passed over (server/signin.ts).
    c.on('signin', (ok: boolean) => noteSignIn('grok', key || undefined, ok));
    controls.set(key, c);
  }
  return c;
}

/** An added account was removed: a sign-in that runs for it stops, and its control goes. */
export function dropGrokControl(id: string) {
  controls.get(id)?.cancelAll();
  controls.delete(id);
}
