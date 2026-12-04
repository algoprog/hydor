// The commands that list and look after things: sessions, a session's conversation, a message to one, stopping one,
// the models, the tiers, your agents, scheduled tasks, plan usage, the server's status, running the server, and the
// web app's address. Each prints plain aligned text, or with --json the API's own objects as one JSON document. The
// chat's slash commands (/tiers, /usage…) draw the same lines.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Assistant } from '../../shared/assistants.ts';
import type { SessionNote } from '../../shared/features.ts';
import { isAddedTierProgram, TIER_PROGRAMS, type TierProgram } from '../../shared/tiers.ts';
import type { AgentAccount, AgentCatalog, AgentUsage, LiveOverlay, LiveState, SessionSummary, TimelinePage } from '../../shared/types.ts';
import { UsageError, type Opts } from './args.ts';
import { ApiError, enc, health, localBase, type Conn } from './client.ts';
import { modelLabel, tierName, type Look } from './lines.ts';
import { busy, historyLines } from './session.ts';
import { catalogOf, programName, type TiersState } from './start.ts';
import { table } from './areas/kit.ts';
import { asciiWanted, columns, forTerminal, money, strWidth, tildify, timeAgo, truncate, type Paint } from './term.ts';

/** Prints lines to stdout. */
const say = (lines: string[] | string) => process.stdout.write(`${forTerminal(Array.isArray(lines) ? lines : [lines], asciiWanted(process.env, process.platform, process.stdout)).join('\n')}\n`);
const json = (v: unknown) => process.stdout.write(`${JSON.stringify(v, null, 2)}\n`);

/**
 * A session named on the command line: its full key (claude:…), or the start of its id or key as `hydor sessions`
 * shows it (it must be the start of one session's only).
 */
export async function resolveKey(conn: Conn, given: string | undefined): Promise<string> {
  if (!given) throw new UsageError('Say which session: its key, or the start of it (hydor sessions shows them)');
  if (/^(claude|codex|acp):[A-Za-z0-9._-]{4,80}$/.test(given)) return given;
  const { sessions } = await conn.api<{ sessions: SessionSummary[] }>('GET', '/api/sessions?limit=1000');
  const g = given.toLowerCase();
  const hits = sessions.filter((s) => s.id.toLowerCase().startsWith(g) || s.key.toLowerCase().startsWith(g));
  if (hits.length === 1) return hits[0].key;
  if (!hits.length) throw new ApiError(404, `No session starts with “${given}”: hydor sessions shows them`);
  throw new UsageError(`“${given}” starts ${hits.length} sessions: give more of it`);
}

/** What a session is doing, as one of a few kinds ('' when nothing is). */
function statusKind(s: SessionSummary): 'needs' | 'starting' | 'working' | 'stopping' | 'error' | 'outside' | 'finished' | '' {
  const l = s.live;
  if (l?.status === 'waiting' || (l?.pendingApprovals ?? 0) > 0) return 'needs';
  if (l?.status === 'starting') return 'starting';
  if (l?.status === 'working') return 'working';
  if (l?.status === 'stopping') return 'stopping';
  if (l?.status === 'error') return 'error';
  // Between turns, but background tasks or subagents it started still run: it is not finished.
  if ((l?.status === 'idle' && l.backgroundTasks?.some((t) => t.status === 'running')) || (s.helpers ?? 0) > 0) return 'working';
  if (s.external && (s.external.status !== 'idle' || s.external.backgroundTasks?.length)) return 'outside';
  if (s.doneAt && (!s.seenAt || s.seenAt < s.doneAt)) return 'finished';
  return '';
}

/** A session's state in the app's words: Working, Needs you, Starting, Finished (not read yet), or nothing. */
export function statusWord(s: SessionSummary, p: Paint): string {
  switch (statusKind(s)) {
    case 'needs':
      return p.yellow('Needs you');
    case 'starting':
      return p.accent('Starting');
    case 'working':
      return p.accent('Working');
    case 'stopping':
      return p.dim('Stopping');
    case 'error':
      return p.red('Error');
    case 'outside':
      return p.accent(s.external!.status === 'waiting' ? `Needs you in ${s.external!.client}` : `Working in ${s.external!.client}`);
    case 'finished':
      return p.green('Finished');
    default:
      return '';
  }
}

/** The mark before a session's state: ● accent when it works, ● yellow when it needs you, ✓ green when it finished, ✗ red on an error, · dim otherwise. */
export function statusMark(s: SessionSummary, p: Paint): string {
  switch (statusKind(s)) {
    case 'needs':
      return p.yellow('●');
    case 'starting':
    case 'working':
    case 'outside':
      return p.accent('●');
    case 'error':
      return p.red('✗');
    case 'finished':
      return p.green('✓');
    default:
      return p.dim('·');
  }
}

/**
 * How much of each session's id `hydor sessions` shows: the shortest start (8 characters at least) that tells the
 * listed ones apart (Codex's ids begin with the time they were made, so theirs need more).
 */
export function keyLength(list: Pick<SessionSummary, 'id'>[]): number {
  let n = 8;
  while (n < 36 && new Set(list.map((s) => s.id.slice(0, n))).size < list.length) n++;
  return n;
}

/** A session's id, short: what `hydor sessions` shows and the other commands take. */
export const shortKey = (s: Pick<SessionSummary, 'id'>, n = 8) => s.id.slice(0, n);

/** A folder, cut from its start to fit (its end says most). */
const folderIn = (p: string, max: number) => (strWidth(p) <= max ? p : `…${p.slice(p.length - max + 1)}`);

/** The sessions as aligned lines, latest first (cut to the width on a terminal only, with a mark before each state). */
export function sessionLines(list: SessionSummary[], look: Look, fit = true, marks = false): string[] {
  const { p } = look;
  if (!list.length) return ['No sessions yet: `hydor` starts one here.'];
  const n = keyLength(list);
  const rows = list.map((s) => [
    p.dim(shortKey(s, n)),
    marks ? `${statusMark(s, p)}${statusWord(s, p) ? ` ${statusWord(s, p)}` : ''}` : statusWord(s, p) || p.dim('·'),
    (s.title || s.firstPrompt || '(untitled)').replace(/\s+/g, ' '),
    p.dim([s.acpName ?? (s.agent === 'claude' ? 'Claude Code' : s.agent === 'codex' ? 'Codex' : 'Agent'), modelLabel(s.live?.model ?? s.model)].filter(Boolean).join(' · ')),
    p.dim(folderIn(tildify(s.cwd, look.home), fit ? 28 : 200)),
    p.dim(timeAgo(s.updatedAt)),
  ]);
  // The title takes what the width leaves; on a narrow terminal the agent and model go whole, then the folder, before it is cut.
  return table({ look, fit }, rows, { grow: 2, fixed: [0], free: [], drop: [3, 4] });
}

/** `hydor sessions`: the latest sessions (subagents only with --all). */
async function sessions(conn: Conn, o: Opts, look: Look) {
  const limit = o.all ? 300 : (o.limit ?? 25);
  const { sessions: all, total } = await conn.api<{ sessions: SessionSummary[]; total: number }>('GET', `/api/sessions?limit=${o.all ? 300 : Math.min(300, limit * 3)}`);
  const list = (o.all ? all : all.filter((s) => !s.extra?.parent)).slice(0, limit);
  if (o.json) return json({ sessions: list, total });
  say(sessionLines(list, look, !!process.stdout.isTTY, !!process.stdout.isTTY));
}

/** A session's whole conversation (every page of it). */
export async function wholeTimeline(conn: Conn, key: string): Promise<TimelinePage> {
  let page = await conn.api<TimelinePage>('GET', `/api/sessions/${enc(key)}/timeline?limit=2000&whole=1`);
  const items = [...page.items];
  let start = page.start;
  while (start > 0) {
    page = await conn.api<TimelinePage>('GET', `/api/sessions/${enc(key)}/timeline?before=${start}&limit=2000&whole=1`);
    if (!page.items.length) break;
    items.unshift(...page.items);
    start = page.start;
  }
  return { items, total: items.length, start: 0 };
}

/** A session's conversation as lines, with a head line (its title, program, folder, state). */
export async function conversationLines(conn: Conn, key: string, look: Look, o: { turns?: number } = {}): Promise<string[]> {
  const [one, tl, notes] = await Promise.all([
    conn.api<{ summary: SessionSummary | null; live: LiveState | null; overlay: LiveOverlay }>('GET', `/api/sessions/${enc(key)}`),
    wholeTimeline(conn, key),
    conn.api<{ notes: SessionNote[] }>('GET', `/api/sessions/${enc(key)}/notes`).catch(() => ({ notes: [] as SessionNote[] })),
  ]);
  const s = one.summary;
  const { p } = look;
  const head = s ? [p.bold(s.title || '(untitled)'), p.dim([s.acpName ?? programName(s.agent, s.acpAgent), tildify(s.cwd, look.home), statusWord({ ...s, live: one.live }, p)].filter(Boolean).join(' · '))] : [p.bold(key)];
  return [...head, '', ...historyLines(tl.items, notes.notes, { ...look, cwd: s?.cwd ?? look.cwd }, o)];
}

/** `hydor show <key>`. */
async function show(conn: Conn, o: Opts, look: Look) {
  const key = await resolveKey(conn, o.args[0]);
  if (o.json) {
    const [one, tl, notes] = await Promise.all([
      conn.api('GET', `/api/sessions/${enc(key)}`),
      wholeTimeline(conn, key),
      conn.api<{ notes: SessionNote[] }>('GET', `/api/sessions/${enc(key)}/notes`).catch(() => ({ notes: [] })),
    ]);
    return json({ ...one, items: tl.items, notes: notes.notes });
  }
  say(await conversationLines(conn, key, look, { turns: o.limit }));
}

/** `hydor send <key> <message>`: now when it is free, else after its turn. */
async function send(conn: Conn, o: Opts) {
  const key = await resolveKey(conn, o.args[0]);
  const text = o.args.slice(1).join(' ').trim() || (!process.stdin.isTTY ? (await readStdin()).trim() : '');
  if (!text) throw new UsageError('Give the message: hydor send <key> "…"');
  const one = await conn.api<{ live: LiveState | null }>('GET', `/api/sessions/${enc(key)}`);
  const queue = busy(one.live);
  await conn.api('POST', `/api/sessions/${enc(key)}/${queue ? 'queue' : 'message'}`, { text });
  if (o.json) return json({ ok: true, key, queued: queue });
  say(queue ? 'Queued: it goes when the agent’s turn ends.' : 'Sent.');
}

/** `hydor stop <key>`: stops its turn (the agent stays ready). */
async function stop(conn: Conn, o: Opts) {
  const key = await resolveKey(conn, o.args[0]);
  try {
    await conn.api('POST', `/api/sessions/${enc(key)}/interrupt`, {});
  } catch (e) {
    if ((e as ApiError).status === 409) {
      if (o.json) return json({ ok: false, error: (e as Error).message });
      return say('It is not working.');
    }
    throw e;
  }
  if (o.json) return json({ ok: true });
  say('Stopped its turn.');
}

/** The programs the commands about models speak of, by the names people type (Grok Build and Antigravity CLI only where they are set up). */
const PROGRAMS: { name: string; alias?: string; agent: 'claude' | 'codex' | 'acp'; acp?: string; tier: TierProgram }[] = [
  { name: 'claude', agent: 'claude', tier: 'claude' },
  { name: 'codex', agent: 'codex', tier: 'codex' },
  { name: 'custom', agent: 'acp', acp: 'console', tier: 'console' },
  { name: 'grok', alias: 'grok-build', agent: 'acp', acp: 'grok', tier: 'grok' },
  { name: 'antigravity', alias: 'agy', agent: 'acp', acp: 'antigravity', tier: 'antigravity' },
];

/** The models a person may pick or see listed: a hidden one (Antigravity CLI's Orchestrators) is only found by name. */
const visibleModels = (cat: AgentCatalog) => cat.models.filter((m) => !m.hidden);

/** A program's name as people read it ("Grok Build", "Custom"). */
const programLabel = (prog: TierProgram) => TIER_PROGRAMS.find((x) => x.id === prog)?.label ?? prog;

/** Whether a program's column or listing is shown: Grok Build and Antigravity CLI only when they have models here. */
const shownProgram = (x: (typeof PROGRAMS)[number], cat: AgentCatalog) => !isAddedTierProgram(x.tier) || visibleModels(cat).length > 0;

function programArg(name: string | undefined) {
  if (!name) return undefined;
  const n = name.toLowerCase();
  const p = PROGRAMS.find((x) => x.name === n || x.tier === n || x.alias === n || (n === 'claude-code' && x.name === 'claude'));
  if (!p) throw new UsageError(`No program “${name}”: claude, codex, custom, grok or antigravity`);
  return p;
}

/** A program's models and modes as lines. */
export function modelLines(name: string, cat: AgentCatalog, look: Look): string[] {
  const { p } = look;
  const out = [p.bold(name)];
  const models = visibleModels(cat);
  if (!models.length) out.push(p.dim(`  ${cat.modelsError ?? 'No models to pick here.'}`));
  const rows = models.map((m) => [`  ${m.value}`, `${m.label}${m.isDefault && !/default/i.test(m.label) ? p.dim(' (default)') : ''}`, p.dim(m.efforts.length ? `effort: ${m.efforts.join(', ')}` : '')]);
  out.push(...columns(rows).map((l) => truncate(l, look.width)));
  if (cat.modes.length) out.push(p.dim(`  Modes: ${cat.modes.map((m) => `${m.label} (${m.value})${m.value === cat.defaultMode ? ' default' : ''}`).join(', ')}`));
  return out;
}

/** `hydor models [program]`. */
async function models(conn: Conn, o: Opts, look: Look) {
  const one = programArg(o.args[0]);
  const all = await Promise.all((one ? [one] : PROGRAMS).map(async (x) => ({ x, cat: await catalogOf(conn, x.agent, x.acp) })));
  const shown = all.filter(({ x, cat }) => one || shownProgram(x, cat));
  if (o.json) return json(Object.fromEntries(shown.map(({ x, cat }) => [x.name, { ...cat, models: visibleModels(cat) }])));
  const out: string[] = [];
  for (const { x, cat } of shown) {
    if (out.length) out.push('');
    out.push(...modelLines(programLabel(x.tier), cat, look));
  }
  say(out);
}

// ---- tiers -------------------------------------------------------------------------------------------------

const TIER_IDS = ['quick', 'standard', 'best', 'max'];

/** The tiers this server has (Max only where it knows it). */
const tierIds = (t: TiersState) => TIER_IDS.filter((id) => id !== 'max' || Object.values(t.defaults ?? {}).some((x) => x && 'max' in x) || Object.values(t.tiers).some((x) => x && 'max' in x));

/** The tiers as a table (a row per tier, a column per program) and the team's settings. */
export async function tierLines(conn: Conn, look: Look, t?: TiersState | null): Promise<string[]> {
  const { p } = look;
  const st = t ?? (await conn.api<TiersState>('GET', '/api/models/tiers'));
  const cats = await Promise.all(PROGRAMS.map((x) => catalogOf(conn, x.agent, x.acp)));
  // A model's label is looked up in the whole list, hidden ones too: a tier may name one.
  const cell = (prog: string, tier: string, cat: AgentCatalog) => {
    const pick = st.tiers[prog]?.[tier] ?? {};
    const m = pick.model ? modelLabel(pick.model, cat.models) : p.dim('its default');
    return `${m}${pick.effort ? p.dim(` · ${pick.effort}`) : ''}`;
  };
  const cols = PROGRAMS.map((x, i) => ({ x, cat: cats[i] })).filter(({ x, cat }) => shownProgram(x, cat));
  const rows = [['', ...cols.map(({ x }) => p.bold(programLabel(x.tier)))], ...tierIds(st).map((id) => [p.bold(tierName(id)), ...cols.map(({ x, cat }) => cell(x.tier, id, cat))])];
  const out = columns(rows, '   ');
  if (st.team) out.push('', `Lead with subagents: ${st.team.on ? p.green('on') : 'off'}    Max for hard problems: ${st.team.hard ? p.green('on') : 'off'}`);
  return out;
}

/** `hydor tiers [show|set|reset|team|hard]`. */
async function tiers(conn: Conn, o: Opts, look: Look) {
  const [sub = 'show', ...rest] = o.args;
  let st: TiersState;
  try {
    st = await conn.api<TiersState>('GET', '/api/models/tiers');
  } catch (e) {
    if ((e as ApiError).status === 404) throw new ApiError(404, 'This Hydor has no tiers: it is an older version');
    throw e;
  }
  const done = async (next: TiersState) => {
    if (o.json) return json(next);
    say(await tierLines(conn, look, next));
  };
  switch (sub) {
    case 'show':
      if (o.json) return json(st);
      return say(await tierLines(conn, look, st));
    case 'set': {
      const [progName, tier, model] = rest;
      const prog = programArg(progName);
      if (!prog || !tier || (!model && !o.effort)) throw new UsageError('hydor tiers set <claude|codex|custom|grok|antigravity> <tier> <model|default> [--effort <level>]');
      if (!tierIds(st).includes(tier)) throw new UsageError(`No tier “${tier}” here: ${tierIds(st).join(', ')}`);
      const pick = { ...(model && model !== 'default' ? { model } : {}), ...(o.effort && o.effort !== 'default' ? { effort: o.effort } : {}) };
      if (!model && st.tiers[prog.tier]?.[tier]?.model) Object.assign(pick, { model: st.tiers[prog.tier][tier].model });
      const next = { ...st.tiers, [prog.tier]: { ...st.tiers[prog.tier], [tier]: pick } };
      return done(await conn.api<TiersState>('PUT', '/api/models/tiers', { tiers: next }));
    }
    case 'reset':
      return done(await conn.api<TiersState>('PUT', '/api/models/tiers', { tiers: {} }));
    case 'team':
    case 'hard': {
      if (!st.team) throw new ApiError(404, 'This Hydor has no team settings yet: it is an older version');
      const on = rest[0];
      if (on !== 'on' && on !== 'off') throw new UsageError(`hydor tiers ${sub} on|off`);
      return done(await conn.api<TiersState>('PUT', '/api/models/tiers', { team: { ...st.team, [sub === 'team' ? 'on' : 'hard']: on === 'on' } }));
    }
    default:
      throw new UsageError('hydor tiers [show | set <program> <tier> <model> | reset | team on|off | hard on|off]');
  }
}

// ---- agents, tasks, usage ----------------------------------------------------------------------------------

/** A bar of `n` cells, `pct` full. */
const bar = (pct: number, n: number, p: Paint) => {
  const full = Math.round((Math.max(0, Math.min(100, pct)) / 100) * n);
  const c = pct >= 90 ? p.red : pct >= 70 ? p.yellow : p.accent;
  return c('█'.repeat(full)) + p.dim('░'.repeat(n - full));
};

/** "in 1h 20m". */
function inTime(at?: number | null): string {
  if (!at) return '';
  const m = Math.max(0, Math.round((at - Date.now()) / 60_000));
  if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `in ${h}h ${m % 60}m` : `in ${Math.round(h / 24)} days`;
}

/** Why a turn ended with no reply: the agent's error, or its plan at its usage limit, in a sentence. */
export async function whyNoReply(conn: Conn, view: { live: LiveState | null; items: TimelineItemLike[]; summary?: SessionSummary | null }, agent: string): Promise<string> {
  if (view.live?.error) return `The agent stopped: ${view.live.error}`;
  const err = [...view.items].reverse().find((i) => i.kind === 'system' && (i as { level?: string }).level === 'error') as { text?: string } | undefined;
  if (err?.text) return err.text;
  if (agent === 'claude' || agent === 'codex') {
    try {
      const u = await conn.api<{ claude?: AgentUsage; codex?: AgentUsage; accounts?: Record<string, AgentUsage> }>('GET', '/api/usage', undefined, { timeoutMs: 20_000 });
      // The account the session ran as: an added one, else the program's own.
      const on = view.summary?.account;
      const a = on ? u.accounts?.[on] : agent === 'claude' ? u.claude : u.codex;
      if (a?.limited) return `${agent === 'claude' ? 'Claude Code' : 'Codex'} is at its usage limit (${a.limited.label})${a.limited.resetsAt ? `: it lifts ${inTime(a.limited.resetsAt)}` : ''}`;
    } catch {}
  }
  return 'The agent stopped without a reply';
}

type TimelineItemLike = { kind: string };

/** One plan's usage as indented lines: its limit when used up, each window with a bar, extra usage. */
export function planLines(a: AgentUsage, look: Look): string[] {
  const { p } = look;
  if (a.signedOut) return [p.dim('  Not signed in')];
  if (!a.ok) return [p.dim(`  ${a.error ?? 'Not signed in, or nothing to show'}`)];
  const out: string[] = [];
  if (a.limited) out.push(`  ${p.red(`At its limit (${a.limited.label})`)}${a.limited.resetsAt ? p.dim(`, lifts ${inTime(a.limited.resetsAt)}`) : ''}`);
  const rows = a.windows.map((w) => [`  ${w.label}`, w.usedPercent == null ? p.dim('–') : `${bar(w.usedPercent, 20, p)} ${Math.round(w.usedPercent)}%`, p.dim(w.resetsAt ? `resets ${inTime(w.resetsAt)}` : '')]);
  out.push(...columns(rows));
  if (a.credits && a.agent === 'antigravity') out.push(p.dim(`  AI credits: ${a.credits.balance ?? 0}`));
  if (a.error) out.push(p.dim(`  Last known numbers: ${a.error}`));
  if (a.verifyUrl) out.push(`  Verify your account: ${a.verifyUrl}`);
  if (a.extra?.enabled && a.extra.used != null) out.push(p.dim(`  Extra usage: ${a.extra.used}${a.extra.monthlyLimit ? ` of ${a.extra.monthlyLimit}` : ''} ${a.extra.currency ?? ''}`.trimEnd()));
  return out;
}

/** Plan usage as lines: each program's own account and its added accounts, each with its windows and a bar, its limit when used up. */
export function usageLines(
  u: { claude?: AgentUsage; codex?: AgentUsage; grok?: AgentUsage; antigravity?: AgentUsage; accounts?: Record<string, AgentUsage> },
  look: Look,
  // The added accounts (GET /api/bootstrap → accounts): their usage is in u.accounts by id.
  added: AgentAccount[] = [],
): string[] {
  const { p } = look;
  const out: string[] = [];
  const block = (heading: string, a: AgentUsage) => {
    if (out.length) out.push('');
    const who = [a.account?.plan, a.account?.email].filter(Boolean).join(' · ');
    out.push(`${p.bold(heading)}${who ? p.dim(`  ${who}`) : ''}`);
    out.push(...planLines(a, look));
    if (a.ok && !a.windows.length && a.note) out.push(p.dim(`  ${a.note}`));
  };
  for (const [agent, name, own] of [['claude', 'Claude Code', u.claude], ['codex', 'Codex', u.codex], ['grok', 'Grok Build', u.grok], ['antigravity', 'Antigravity CLI', u.antigravity]] as const) {
    const mine = added.filter((x) => x.agent === agent);
    // A signed-out own sign-in is left out when the program has added accounts: they are what it runs on.
    if (own && !(own.signedOut && mine.length)) block(name, own);
    for (const x of mine) block(`${name} · ${x.name}`, u.accounts?.[x.id] ?? { agent, ok: false, fetchedAt: 0, windows: [], error: 'Not signed in, or nothing to show' });
  }
  return out.length ? out : ['No usage to show.'];
}

/**
 * Every account's usage, and the added accounts it names. `look`: a person looks at it now, at a terminal, so Antigravity CLI's is
 * read afresh (Google asks apps not to read it by themselves: a script gets the last reading).
 */
export async function readUsage(conn: Conn, look = false): Promise<{ usage: Parameters<typeof usageLines>[0]; added: AgentAccount[] }> {
  const [usage, boot] = await Promise.all([
    conn.api<Parameters<typeof usageLines>[0]>('GET', '/api/usage', undefined, { timeoutMs: 60_000 }),
    conn.api<{ accounts?: AgentAccount[] }>('GET', '/api/bootstrap').catch((): { accounts?: AgentAccount[] } => ({})),
  ]);
  if (look && usage.antigravity?.ok) {
    const read = await conn.api<{ usage?: AgentUsage }>('POST', '/api/usage/antigravity/read', {}, { timeoutMs: 60_000 }).catch(() => undefined);
    if (read?.usage) usage.antigravity = read.usage;
  }
  return { usage, added: boot.accounts ?? [] };
}

async function usage(conn: Conn, o: Opts, look: Look) {
  const { usage: u, added } = await readUsage(conn, !!process.stdout.isTTY && !o.json);
  if (o.json) return json(u);
  say(usageLines(u, look, added));
}

// ---- the server ----------------------------------------------------------------------------------------------

async function status(o: Opts, look: Look) {
  const { p } = look;
  const { connect } = await import('./client.ts');
  const remote = !!(o.server ?? process.env.HYDOR_URL);
  const base = remote ? (o.server ?? process.env.HYDOR_URL)!.replace(/\/+$/, '') : await localBase();
  const v = await health(base);
  const { UNIT, UNIT_PATH } = await import('../service.ts');
  const { config } = await import('../config.ts');
  const service = remote ? undefined : fs.existsSync(UNIT_PATH) ? (spawnSync('systemctl', ['--user', 'is-active', UNIT], { encoding: 'utf8' }).stdout?.trim() || 'unknown') : null;
  let list: SessionSummary[] = [];
  if (v) {
    try {
      const conn = await connect({ server: o.server, token: o.token, start: false });
      list = (await conn.api<{ sessions: SessionSummary[] }>('GET', '/api/sessions?limit=300')).sessions;
      conn.close();
    } catch {}
  }
  const working = list.filter((s) => busy(s.live) && s.live?.status !== 'waiting');
  const waiting = list.filter((s) => s.live?.status === 'waiting' || (s.live?.pendingApprovals ?? 0) > 0);
  if (o.json) return json({ server: base, local: !remote, version: v, running: !!v, dataDir: remote ? undefined : config.dataDir, service: service === undefined ? undefined : service === null ? { installed: false } : { installed: true, unit: UNIT, state: service }, working: working.map((s) => s.key), waiting: waiting.map((s) => s.key) });
  const out = [v ? `${p.green('●')} ${p.bold(`Hydor ${v}`)}  running at ${base}${remote ? '' : p.dim(' (this computer)')}` : `${p.red('✗')} ${p.red('Nothing answers')} at ${base}${remote ? '' : p.dim(': hydor starts it when you run it, or hydor serve')}`];
  const rows: string[][] = [];
  if (!remote) {
    rows.push([p.dim('Data'), tildify(config.dataDir, look.home)]);
    if (process.platform === 'linux') rows.push([p.dim('Service'), service === null ? 'not installed (hydor service install keeps it running, also after a restart)' : `${UNIT}, ${service}`]);
  }
  if (v) rows.push([p.dim('Sessions'), `${working.length} working, ${waiting.length} ${waiting.length === 1 ? 'needs' : 'need'} you`]);
  out.push(...columns(rows).map((l) => `  ${l}`));
  if (v) {
    const shown = [...waiting, ...working].slice(0, 10);
    const n = keyLength(list);
    for (const s of shown) out.push(`    ${statusMark(s, p)} ${statusWord(s, p)}  ${truncate(s.title || '(untitled)', look.width - 24)} ${p.dim(shortKey(s, n))}`);
  }
  say(out);
}

/** `hydor serve`: the server here, in the foreground (as npm start). */
async function serve() {
  const { APP_ROOT } = await import('../config.ts');
  const base = await localBase();
  const v = await health(base);
  if (v) {
    say(`Hydor ${v} runs at ${base} already.`);
    return 1;
  }
  // The app's own command (its launcher sets HYDOR_APP_BUNDLE on a Mac, the shim on Linux and Windows HYDOR_APP_OPEN): the app runs the server, a second one would hold its port.
  if (process.env.HYDOR_APP_BUNDLE || process.env.HYDOR_APP_OPEN) throw new ApiError(0, 'The Hydor app runs the server: open the app (hydor opens it by itself when it is closed).');
  const entry = path.join(APP_ROOT, 'dist/server/index.js');
  if (!fs.existsSync(entry)) throw new ApiError(0, `It is not built yet: npm ci && npm run build (in ${APP_ROOT})`);
  const child = spawn(process.execPath, [entry], { cwd: APP_ROOT, stdio: 'inherit', env: { NODE_ENV: 'production', ...process.env } });
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(sig, () => child.kill(sig));
  return new Promise<number>((resolve) => child.on('exit', (code, signal) => resolve(code ?? (signal ? 0 : 1))));
}

/** Opens an address in the browser here. */
export function openBrowser(url: string) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(cmd, args as string[], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

/** Reads all of stdin (a message piped in). */
export function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let s = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => (s += c));
    process.stdin.on('end', () => resolve(s));
    process.stdin.on('error', reject);
  });
}

/** Runs one of the listing commands; its exit code. */
export async function listCommand(conn: Conn | null, o: Opts, look: Look): Promise<number> {
  if (o.cmd === 'status') return (await status(o, look), 0);
  if (o.cmd === 'serve') return serve();
  if (!conn) throw new Error('No connection');
  switch (o.cmd) {
    case 'sessions':
      await sessions(conn, o, look);
      return 0;
    case 'show':
      await show(conn, o, look);
      return 0;
    case 'send':
      await send(conn, o);
      return 0;
    case 'stop':
      await stop(conn, o);
      return 0;
    case 'models':
      await models(conn, o, look);
      return 0;
    case 'tiers':
      await tiers(conn, o, look);
      return 0;
    case 'usage':
      await usage(conn, o, look);
      return 0;
    default:
      throw new UsageError(`Unknown command: ${o.cmd}`);
  }
}

