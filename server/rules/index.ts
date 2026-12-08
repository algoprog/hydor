// Rules: what agents may do, by target (Settings → Capabilities → Rules, and the Rules of an agent, a project and a
// session). A rule says what (a command, files, a connected app's tool, the web), where, and what happens: Allow, Ask or
// Block; the strictest of the layers that reach a session wins (store.ts). Each program enforces them its own way
// (enforce.ts): Claude Code's and Codex's hooks call /agent/rules/hook/:program before every step, Custom asks
// /agent/run/:token/rules before each tool, ACP agents' permission requests and the steps Claude Code and Codex ask about
// are checked by their adapters, Hydor's own tools here (aroundTool), and connected apps in the Outbox's gate.
//
//   GET    /api/rules                     the rules, by layer and scope, with where each is not enforced
//   POST   /api/rules                     a new rule        PUT /api/rules/:id   a change      DELETE /api/rules/:id
//   POST   /api/rules/draft               words → a rule, shown back with examples it would and would not match
//   POST   /api/rules/examples            the examples again, for a rule changed by hand
//   POST   /api/rules/test                a command or a tool call → the verdict and the rule behind it
//   POST   /api/rules/offers/dismiss      an offer to make a rule, not wanted
//   GET    /api/sessions/:key/rules       the rules that reach a session, and whether its program enforces them
import crypto from 'node:crypto';
import os from 'node:os';
import { callText, cleanTargets, readCall, RULE_ACTIONS, RULE_LAYERS, ruleText, type Rule, type RuleCall, type RuleLayer, type RuleReach, type RuleVerdict } from '../../shared/rules.ts';
import type { ApprovalRequest } from '../../shared/types.ts';
import { acpAgents, CONSOLE_ID } from '../agents/acp.ts';
import { claudeHooksOff } from '../agents/claude.ts';
import { findAssistant } from '../assistants/store.ts';
import { HttpError } from '../auth.ts';
import { connection } from '../connections/apps.ts';
import type { DB } from '../db.ts';
import type { AroundTool, Deps, Feature, RunCtx } from '../features/types.ts';
import { runOf } from '../mcp.ts';
import { spaceById } from '../spaces/index.ts';
import { checkedByHydor, claudeCalls, codexCalls, customCalls, hydorCalls } from './calls.ts';
import { codexHooksKnown, hookOf, programName, programOf, ruleReach, type SessionProgram } from './enforce.ts';
import { RULES_HOLD_MS, rulesHookRunOf } from './hook.ts';
import { syncRulesMarker } from './marker.ts';
import { ruleLine } from './line.ts';
import { blockedText, declinedText, deleteRule, dismissOffer, draftRule, judge, madeHere, layersOf, listRules, rulesOf, rulesTables, safeVerdict, saveRule } from './store.ts';
import { draftFromWords, examplesFor, type Ask } from './words.ts';

/** For tests: the helper model's stand-in (no test calls a real model). */
let askModel: Ask | undefined;
export const _setRulesModel = (a: Ask | undefined) => void (askModel = a);

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const absolute = (v: unknown) => (typeof v === 'string' && v.length < 4096 && (v.startsWith('/') || /^[a-z]:[\\/]/i.test(v)) ? v : undefined);

/** Whether a tool server's calls pass through Hydor (its own server, a connected app): those are checked there, not again. */
const checkedHere = (db: DB) => (app: string) => checkedByHydor(app, (id) => !!connection(db, id));

// ---- asking the person -------------------------------------------------------------------------------------------

const NOT_ANSWERED = 'A rule the user set asks first, and nobody answered the card (it was withdrawn, or the session ended): it was not done. Ask the user in your reply whether to go ahead.';

/** The card a rule's Ask shows in the session: the step, the rule, Allow or Deny. */
export function ruleCard(v: RuleVerdict, calls: RuleCall[]): ApprovalRequest {
  const cmd = calls.find((c) => c.kind === 'command');
  // A tool of Hydor's that fetches a page is named by what it does (the page), not by the tool.
  const first = calls.find((c) => c.kind !== 'tool') ?? calls[0];
  const title =
    cmd ? 'Run a command'
    : first?.kind === 'file' ? (first.op === 'read' ? 'Read a file' : first.op === 'delete' ? 'Delete a file' : 'Change a file')
    : first?.kind === 'web' ? (first.send ? 'Send to a site' : 'Open a page')
    : first?.kind === 'tool' ? `Use ${first.app ? `${first.app}: ` : ''}${first.tool}`
    : 'A step';
  return {
    id: `rule-${crypto.randomBytes(6).toString('hex')}`,
    kind: cmd ? 'command' : calls.every((c) => c.kind === 'file') ? 'file' : 'tool',
    title,
    detail: cmd ? cmd.command.slice(0, 6000) : calls.map(callText).join('\n').slice(0, 6000),
    ...(v.rule ? { rule: { ...v.rule, ...(v.unsure ? { unsure: true } : {}) } } : {}),
    options: [
      { id: 'accept', label: 'Allow', style: 'primary' },
      { id: 'deny', label: 'Deny', style: 'danger' },
    ],
    createdAt: Date.now(),
  };
}

/** Holds a step while its card asks the person: yes, no (with what they said), or null when nobody answered. */
export async function askPerson(d: Pick<Deps, 'sessions'>, runId: string, v: RuleVerdict, calls: RuleCall[], signal?: AbortSignal): Promise<{ yes: boolean; said?: string } | null> {
  const adapter = d.sessions.adapterByRun(runId);
  if (!adapter) return null;
  const limit = AbortSignal.timeout(RULES_HOLD_MS);
  const a = await adapter.ask(ruleCard(v, calls), { signal: signal ? AbortSignal.any([signal, limit]) : limit });
  if (!a) return null;
  return { yes: a.decision === 'accept', ...(a.message?.trim() ? { said: a.message.trim() } : {}) };
}

const saidNo = (v: RuleVerdict, a: { said?: string }) => `${declinedText(v)}${a.said ? ` They said: “${a.said}”` : ''}`;

/** Aborted when the program hangs up (its hook was cut off, the step given up): the card goes. */
function hungUp(reply: { raw: NodeJS.EventEmitter & { writableFinished?: boolean } }): AbortSignal {
  const ac = new AbortController();
  reply.raw.once('close', () => {
    if (!reply.raw.writableFinished) ac.abort();
  });
  return ac.signal;
}

// ---- the hook's answer -------------------------------------------------------------------------------------------

type Hooked = 'claude' | 'codex';

const deny = (why: string) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } });
const allow = (why: string) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: why } });

/**
 * What a hook prints for a verdict. Claude Code: a Block or a no denies; an Allow or a yes allows (so it does not ask
 * again), never in Plan, where nothing is said and Claude Code keeps to its own mode. Codex: only a deny (it has no
 * allow that skips its own approval; its approval requests are checked again, codex.ts).
 */
export async function hookAnswer(d: Pick<Deps, 'db' | 'sessions'>, program: Hooked, live: { key: string; cwd: string }, runId: string, calls: RuleCall[], o: { plan?: boolean; signal?: AbortSignal } = {}): Promise<object> {
  if (!calls.length) return {};
  const v = safeVerdict(d.db, live.key, calls, live.cwd);
  if (!v.action) return {};
  const via = program === 'claude' ? 'Claude Code' : 'Codex';
  if (v.action === 'allow') return program === 'claude' && !o.plan ? allow(`Allowed by a rule the user set: “${v.rule?.words ?? ''}”`) : {};
  void ruleLine(d, live.key, v, via).catch(() => {});
  if (v.action === 'block') return deny(blockedText(v));
  const a = await askPerson(d, runId, v, calls, o.signal);
  if (!a) return deny(NOT_ANSWERED);
  if (!a.yes) return deny(saidNo(v, a));
  return program === 'claude' && !o.plan ? allow(`The user allowed it when a rule of theirs asked: “${v.rule?.words ?? ''}”`) : {};
}

// ---- what a session's program enforces ----------------------------------------------------------------------------

/** How a running or stopped session's program enforces rules. */
function sessionProgram(d: Deps, key: string): SessionProgram | null {
  const s = d.sessions.summary(key);
  if (!s) return null;
  const program = programOf(s.agent, s.acpAgent);
  const h = hookOf(key);
  return { program, ...(program === 'acp' ? { name: s.acpName ?? s.acpAgent } : {}), mode: s.live?.mode, ...(h ? { hook: h.on, ...(h.why ? { hookWhy: h.why } : {}) } : {}) };
}

/** The programs on this computer whose sessions a rule reaches, as they enforce it now (Custom always does). */
function programsHere(d: Deps): SessionProgram[] {
  const out: SessionProgram[] = [];
  let claudeOff = false;
  try {
    claudeOff = claudeHooksOff({ cwd: os.homedir(), sessionId: '' }, process.env as Record<string, string>);
  } catch {}
  out.push({ program: 'claude', hook: !claudeOff, ...(claudeOff ? { hookWhy: 'Claude Code’s settings on this computer turn hooks off' } : {}) });
  const codex = codexHooksKnown();
  out.push({ program: 'codex', ...(codex === false ? { hook: false, hookWhy: 'The Codex on this computer cannot let Hydor check each step first' } : {}) });
  try {
    for (const a of acpAgents(d.db)) if (a.id !== CONSOLE_ID) out.push({ program: 'acp', name: a.name });
  } catch {}
  return out;
}

export interface RuleView extends Rule {
  /** The rule's structure in plain words, as the app shows it back. */
  text: string;
  /** Where it is not enforced: each program that cannot, and why. */
  gaps: { program: string; why: string }[];
  /** The agent's, the project's or the session's name. */
  scopeName?: string;
}

function scopeName(d: Deps, r: Rule): string | undefined {
  try {
    if (r.layer === 'agent') return findAssistant(d.db, r.scope)?.name;
    if (r.layer === 'project') return spaceById(d.db, r.scope)?.name;
    if (r.layer === 'session') return d.sessions.summary(r.scope)?.title;
  } catch {}
  return undefined;
}

function view(d: Deps, r: Rule, programs = programsHere(d)): RuleView {
  const checked = checkedHere(d.db);
  const gaps: RuleView['gaps'] = [];
  for (const p of programs) {
    const x = ruleReach(r, p, checked);
    if (!x.enforced && x.why) gaps.push({ program: programName(p), why: x.why });
  }
  const name = scopeName(d, r);
  return { ...r, text: ruleText(r), gaps, ...(name ? { scopeName: name } : {}) };
}

// ---- the rules on Hydor's own tools --------------------------------------------------------------------------------

/** Before one of Hydor's own tools runs: a Block refuses it, an Ask holds it while a card asks the person. */
async function aroundOwnTool(name: string, ctx: RunCtx, args: Record<string, unknown>): Promise<AroundTool> {
  // An app's step is the app's own flow, not an agent's choice.
  if (ctx.step || !ctx.key) return null;
  const calls = hydorCalls(name, args);
  const v = safeVerdict(ctx.deps.db, ctx.key, calls, ctx.cwd);
  if (v.action !== 'block' && v.action !== 'ask') return null;
  void ruleLine(ctx.deps, ctx.key, v, 'Hydor’s tools').catch(() => {});
  if (v.action === 'block') return { refuse: blockedText(v) };
  const a = await askPerson(ctx.deps, ctx.runId, v, calls, ctx.signal);
  if (!a) return { refuse: NOT_ANSWERED };
  return a.yes ? null : { refuse: saidNo(v, a) };
}

// ---- the routes ----------------------------------------------------------------------------------------------------

/** Tells the pages that rules changed, so the lists open anywhere read them again. */
const changed = (d: Deps) => d.broadcast({ t: 'feature', id: 'rules', data: { changed: true } });

function routes(d: Deps) {
  const { app, db } = d;
  rulesTables(db);

  app.get('/api/rules', async (req) => {
    const q = req.query as { layer?: string; scope?: string };
    const layer = RULE_LAYERS.includes(q.layer as RuleLayer) ? (q.layer as RuleLayer) : undefined;
    const programs = programsHere(d);
    return { rules: listRules(db, { layer, ...(layer && q.scope !== undefined ? { scope: q.scope } : {}) }).map((r) => view(d, r, programs)) };
  });

  app.post('/api/rules', async (req) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (b.layer === 'agent' && !findAssistant(db, b.scope)) throw new HttpError(400, 'scope: no agent has that id (GET /api/assistants lists them)');
    const { id: _, ...rest } = b;
    const rule = view(d, saveRule(db, rest));
    changed(d);
    return { rule };
  });

  app.put('/api/rules/:id', async (req) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (b.layer === 'agent' && !findAssistant(db, b.scope)) throw new HttpError(400, 'scope: no agent has that id (GET /api/assistants lists them)');
    const rule = view(d, saveRule(db, { ...b, id: (req.params as { id: string }).id }));
    changed(d);
    return { rule };
  });

  app.delete('/api/rules/:id', async (req) => {
    if (!deleteRule(db, (req.params as { id: string }).id)) throw new HttpError(404, 'No such rule');
    changed(d);
    return { ok: true };
  });

  app.post('/api/rules/draft', async (req) => {
    const b = (req.body ?? {}) as { words?: unknown; cwd?: unknown };
    const words = str(b.words).trim();
    if (!words) throw new HttpError(400, 'words: the rule as you would say it');
    if (words.length > 400) throw new HttpError(400, 'words: 400 characters at most');
    const draft = await draftFromWords(db, words, { cwd: absolute(b.cwd), ask: askModel });
    return { ...draft, text: ruleText({ action: draft.action, targets: draft.targets }) };
  });

  app.post('/api/rules/examples', async (req) => {
    const b = (req.body ?? {}) as { action?: unknown; targets?: unknown; cwd?: unknown };
    const r = shapeOf(b);
    return { examples: examplesFor(r.action, r.targets, absolute(b.cwd) ?? os.homedir()), text: ruleText(r) };
  });

  app.post('/api/rules/test', async (req) => {
    const b = (req.body ?? {}) as { text?: unknown; key?: unknown; agent?: unknown; project?: unknown; cwd?: unknown; rule?: { action?: unknown; targets?: unknown } };
    const text = str(b.text).trim();
    if (!text) throw new HttpError(400, 'text: a command, "read <path>", "write <path>", "<app>: <tool> {json}" or a web address');
    const key = str(b.key) || undefined;
    const cwd = absolute(b.cwd) ?? (key ? d.sessions.summary(key)?.cwd : undefined) ?? (str(b.project) ? spaceById(db, str(b.project))?.folder : undefined) ?? os.homedir();
    const calls = [readCall(text, cwd)];
    // The layers it is tested in: a session's own, else everyone's with the agent's or the project's.
    const layers = key ? layersOf(db, key, cwd) : { projects: str(b.project) ? [str(b.project)] : [], ...(str(b.agent) ? { agent: str(b.agent) } : {}) };
    const rules = rulesOf(db, layers);
    if (b.rule) {
      const r = shapeOf(b.rule);
      rules.push(draftRule(r.action, r.targets, 'This rule'));
    }
    const verdict = judge(rules, calls, { cwd, made: key ? (app, id) => madeHere(db, key, app, id) : () => false });
    return { verdict, calls, call: calls.map(callText).join('\n'), rules: rules.length };
  });

  app.post('/api/rules/offers/dismiss', async (req) => {
    const kind = str((req.body as { kind?: unknown } | undefined)?.kind);
    if (!kind) throw new HttpError(400, 'kind: the offer’s kind');
    dismissOffer(db, kind);
    return { ok: true };
  });

  app.get('/api/sessions/:key/rules', async (req) => {
    const key = (req.params as { key: string }).key;
    const s = d.sessions.summary(key);
    if (!s) throw new HttpError(404, 'No such session');
    const l = layersOf(db, key, s.cwd);
    const p = sessionProgram(d, key);
    const checked = checkedHere(db);
    const rules = rulesOf(db, l).map((r) => ({ ...view(d, r, []), reach: p ? ruleReach(r, p, checked) : ({ enforced: true } as RuleReach) }));
    const agent = l.agent ? { id: l.agent, name: findAssistant(db, l.agent)?.name ?? l.agent } : undefined;
    const projects = l.projects.map((id) => ({ id, name: spaceById(db, id)?.name ?? id }));
    return { rules, program: p ? programName(p) : undefined, layers: { ...(agent ? { agent } : {}), projects } };
  });

  // ---- the programs' own checks (not /api/: their bearers stand in for the sign-in) ----

  /**
   * Claude Code's and Codex's hook before every step (hook.ts). Body: the step as the program gives it
   * (`{ tool_name, tool_input, cwd, permission_mode, … }`). Answers what the hook prints: `{}` (nothing to say), or
   * `{ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow" | "deny", permissionDecisionReason } }`.
   * An Ask holds the request until the person answers the card.
   */
  app.post('/agent/rules/hook/:program', { bodyLimit: 16 * 1024 * 1024 }, async (req, reply) => {
    const program = (req.params as { program: string }).program;
    if (program !== 'claude' && program !== 'codex') return reply.code(404).send({});
    const m = /^Bearer ([a-f0-9]{12}\.[A-Za-z0-9_-]{22})$/.exec(String(req.headers.authorization ?? ''));
    const runId = m ? rulesHookRunOf(m[1]) : null;
    const live = runId ? await d.sessions.liveByRunSoon(runId) : null;
    if (!runId || !live || live.agent !== program) return reply.code(403).send({});
    const b = (req.body ?? {}) as { tool_name?: unknown; tool_input?: unknown; cwd?: unknown; permission_mode?: unknown };
    const tool = str(b.tool_name);
    if (!tool || tool.length > 300) return {};
    const cwd = absolute(b.cwd) ?? live.cwd;
    const input = b.tool_input && typeof b.tool_input === 'object' ? (b.tool_input as Record<string, unknown>) : {};
    const checked = checkedHere(db);
    const calls = (program === 'claude' ? claudeCalls(tool, input, cwd) : codexCalls(tool, b.tool_input, cwd)).filter((c) => !(c.kind === 'tool' && checked(c.app)));
    return hookAnswer(d, program, live, runId, calls, { plan: b.permission_mode === 'plan', signal: hungUp(reply) });
  });

  /**
   * Custom, before each tool (server/agent/main.ts). Body: `{ tool, args, cwd }`. Answers `{ action: null }`,
   * `{ action: "allow" }` (a rule allows it, or the person said yes to a rule's card), or `{ action: "block", text }`.
   */
  app.post('/agent/run/:token/rules', { bodyLimit: 16 * 1024 * 1024 }, async (req, reply) => {
    const runId = runOf((req.params as { token: string }).token);
    const live = runId ? await d.sessions.liveByRunSoon(runId) : null;
    if (!runId || !live) return reply.code(403).send({ error: 'Not a running agent' });
    const b = (req.body ?? {}) as { tool?: unknown; args?: unknown; cwd?: unknown };
    const tool = str(b.tool);
    if (!tool || tool.length > 300) return { action: null };
    const cwd = absolute(b.cwd) ?? live.cwd;
    const checked = checkedHere(db);
    const calls = customCalls(tool, b.args && typeof b.args === 'object' ? (b.args as Record<string, unknown>) : {}, cwd).filter((c) => !(c.kind === 'tool' && checked(c.app)));
    if (!calls.length) return { action: null };
    const v = safeVerdict(db, live.key, calls, live.cwd);
    if (!v.action) return { action: null };
    if (v.action === 'allow') return { action: 'allow', rule: v.rule };
    void ruleLine(d, live.key, v, 'Custom').catch(() => {});
    if (v.action === 'block') return { action: 'block', text: blockedText(v), rule: v.rule };
    const a = await askPerson(d, runId, v, calls, hungUp(reply));
    if (!a) return { action: 'block', text: NOT_ANSWERED, rule: v.rule };
    return a.yes ? { action: 'allow', asked: true, rule: v.rule } : { action: 'block', text: saidNo(v, a), rule: v.rule };
  });
}

/** A rule's action and targets as given, checked as saving would (without saving). */
function shapeOf(b: { action?: unknown; targets?: unknown }): Pick<Rule, 'action' | 'targets'> {
  if (!RULE_ACTIONS.includes(b.action as Rule['action'])) throw new HttpError(400, 'action: allow, ask or block');
  const t = cleanTargets(b.targets);
  if (typeof t === 'string') throw new HttpError(400, `targets: ${t}`);
  if (!t.length) throw new HttpError(400, 'targets: what the rule covers');
  return { action: b.action as Rule['action'], targets: t };
}

// ---- what an agent hears at its start --------------------------------------------------------------------------------

/** The rules that reach a starting session, for its first message: what it may not do, and what waits for the person. */
function startNotes(db: DB, key: string | undefined, cwd: string): string | undefined {
  if (!key) return undefined;
  let rules: Rule[] = [];
  try {
    rules = rulesOf(db, layersOf(db, key, cwd)).filter((r) => r.action !== 'allow');
  } catch {
    return undefined;
  }
  if (!rules.length) return undefined;
  const lines = rules.slice(0, 20).map((r) => `- ${r.action === 'block' ? 'Never' : 'Ask first'}: ${r.words}`);
  return `Rules the user set for what you may do here. Hydor checks each step against them: a step a rule blocks is refused, and one a rule asks about waits for the user's OK. Keep to them; never try a way around one.\n${lines.join('\n')}`;
}

export const rules: Feature = {
  id: 'rules',
  routes,
  aroundTool: aroundOwnTool,
  spawn(s, d) {
    const note = startNotes(d.db, s.key, s.cwd);
    // Claude Code and Codex get the hook before every step (claude.ts, codex.ts read this). It asks Hydor only while a
    // rule blocks or asks (its marker, marker.ts), so it costs next to nothing otherwise, and a rule made mid-session counts.
    const env = s.agent === 'claude' || s.agent === 'codex' ? { HYDOR_RULES_HOOKS: '1' } : undefined;
    if (!note && !env) return undefined;
    return { ...(env ? { env } : {}), ...(note ? { notes: [note] } : {}) };
  },
  start(d) {
    rulesTables(d.db);
    // The hook's marker as the rules are now, in case the app stopped between a change and the marker (marker.ts).
    syncRulesMarker(d.db);
  },
};

