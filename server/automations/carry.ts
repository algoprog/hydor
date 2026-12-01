// What each machine does for its own schedules when one moves to another machine (shared/schedule-move.ts has the shapes;
// move.ts is the hub that drives these). Four things, each a route on every machine:
//   carry   (GET  /api/automations/tasks/:id/carry)  what a schedule is and what it needs, with nothing secret in it
//   arrival (POST /api/automations/arrival)          whether what it needs is here, and where it would work here
//   arrive  (POST /api/automations/arrive)           makes it here, paused, with its notepad, its watcher's state and its history
//   leave   (POST /api/automations/tasks/:id/leave)  takes it away, once the other machine has it
// What comes from another machine is checked here (types, lengths, names) and nothing it names is written: the only things
// it chooses are the settings of a schedule made through Scheduler.save, which checks them again.
import fs from 'node:fs';
import path from 'node:path';
import type { ScheduledTask, TaskDraft, TaskRun, WatchSpec } from '../../shared/automations.ts';
import type { Assistant } from '../../shared/assistants.ts';
import { inScope } from '../../shared/assistants.ts';
import type { MoveCheck, MoveProject } from '../../shared/schedule-move.ts';
import { PROGRAM_LABEL, isProgram } from '../../shared/programs.ts';
import { isGroup, type Space } from '../../shared/spaces.ts';
import { SECRET_NAME } from '../../shared/connections.ts';
import { acpAgents, findCommand } from '../agents/acp.ts';
import { programStatus } from '../agents/programs.ts';
import { allAssistants, findAssistant } from '../assistants/store.ts';
import { HttpError } from '../auth.ts';
import { config } from '../config.ts';
import { connection, sessionChoices } from '../connections/apps.ts';
import { listSecrets } from '../connections/vault.ts';
import type { DB } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { listAccounts } from '../mail/accounts.ts';
import { projectOfFolder } from '../spaces/found.ts';
import { allSpaces, spaceById } from '../spaces/index.ts';
import { getApp, listApps } from '../apps/store.ts';
import { templateById } from '../apps/templates.ts';
import { isInstalled } from '../apps/builtins.ts';
import { userTimezone } from '../userPrefs.ts';
import { listRuns, type KeptRun } from './runs.ts';
import { tzOffset } from './schedule.ts';
import type { Scheduler, WatchState } from '../scheduler.ts';

/** What a connected account is needed for: the agent it starts as, the settings that switch it on, its watcher, or its watcher's mail address. */
export type ConnectionUse = 'agent' | 'settings' | 'watch' | 'mail';

export interface ScheduleCarry {
  v: 1;
  /** The task's own fields, and whether it was on. Its webhook's signing secret is not here (`hook` says there was one). */
  task: TaskDraft & { enabled: boolean };
  hook?: { signed: boolean };
  /** What its runs keep between them. */
  notes: string;
  watchState?: WatchState;
  lastAt?: number;
  /** Its last 50 runs, newest first: how each went, with no session and no input. */
  runs: KeptRun[];
  /** Where it works, as given, and relative to the home folder when it is under it ('/' between parts). */
  cwd: string;
  cwdRel?: string;
  /**
   * The project it works in, with the mark that keeps it in sync with a copy on another machine: the one its settings name
   * (extra.space), or the one whose folder it works in (`byFolder`: nothing but its folder says so).
   */
  project?: { id: string; name: string; folder: string; folderRel?: string; byFolder?: boolean; sync?: { link: string; peer: string } };
  /** The agent it starts as (extra.assistant). */
  agent?: { id: string; name: string; builtin?: boolean };
  /** What runs it: claude, codex or an ACP agent, and its name as the app shows it. */
  program: { agent: ScheduledTask['agent']; acpAgent?: string; name: string };
  app?: { id: string; name: string; readyMade: boolean };
  connections: { id: string; name: string; use: ConnectionUse }[];
  /** Names (never values) of the keys of this vault that its words name. */
  keys: string[];
  /** The time zone its times are in. */
  timezone: string;
  machine: { home: string; platform: string };
}

/** The part of this machine the checks look at; tests give another home. */
export interface Here {
  home: string;
  platform: string;
}
const hereNow = (): Here => ({ home: config.home, platform: process.platform });

type Core = Pick<Deps, 'db' | 'scheduler'>;

const MAX_NOTES = 8000;
const MAX_STATE = 1_000_000;
const MAX_RUNS = 50;

// ---- paths ---------------------------------------------------------------------------------------------------

const slashes = (x: string) => x.replace(/\\/g, '/').replace(/\/+$/, '');

/** `p` under `home` as the system it is from writes it ('/' between parts), or null. */
export function relUnder(home: string, p: string, windows: boolean): string | null {
  const h = slashes(home);
  const q = slashes(p);
  if (!h) return null;
  const [hh, qq] = windows ? [h.toLowerCase(), q.toLowerCase()] : [h, q];
  return qq.startsWith(`${hh}/`) ? q.slice(h.length + 1) : null;
}

/** A relative path from another machine that stays below where it is joined: no '..', no drive, no empty parts. */
const safeRel = (rel: unknown): string | null => {
  if (typeof rel !== 'string' || !rel || rel.length > 2000 || /^[/\\]|^[a-z]:/i.test(rel) || rel.includes('\0')) return null;
  const parts = rel.split(/[\\/]/);
  return parts.some((x) => !x || x === '.' || x === '..') ? null : parts.join(path.sep);
};

const under = (home: string, rel: unknown): string | null => {
  const r = safeRel(rel);
  return r ? path.join(home, r) : null;
};

const isDir = (p: string) => {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
};

/** A folder a person typed: '~', '~/x' or an absolute path; null for anything else. */
function typed(p: string, home: string): string | null {
  const s = p.trim();
  if (s === '~') return home;
  if (s.startsWith('~/')) return path.join(home, s.slice(2));
  return path.isAbsolute(s) ? path.resolve(s) : null;
}

const same = (a: string, b: string) => slashes(a) === slashes(b);

// ---- what a schedule carries ---------------------------------------------------------------------------------

const wholeWord = (text: string, name: string) => new RegExp(`(?<![A-Za-z0-9_])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_])`).test(text);

/** The names of the keys in this vault that the words of a schedule name (in capitals, as whole words). */
function keysIn(db: DB, ...texts: (string | undefined)[]): string[] {
  const all = texts.filter(Boolean).join('\n');
  return listSecrets(db)
    .map((s) => s.name)
    .filter((n) => SECRET_NAME.test(n) && wholeWord(all, n));
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

/** Why a schedule cannot go to another machine, in words; null when it can. */
export function stays(d: Core, t: ScheduledTask): string | null {
  if (d.scheduler.isBoard(t.id)) return 'It refreshes a board’s card, which stays on this machine: stop it on its board instead';
  if (t.target) return 'It posts into a conversation on this machine, so it stays here';
  return d.scheduler.busy(t.id);
}

/** What a schedule of this machine is and needs, to move it. 404, or 409 in words when it cannot move. */
export function carryOf(d: Core, id: string, here: Here = hereNow()): ScheduleCarry {
  const { db, scheduler } = d;
  const t = scheduler.task(id);
  const why = stays(d, t);
  if (why) throw new HttpError(409, why);
  const kept = scheduler.kept(id);
  const windows = here.platform === 'win32';
  const named = typeof t.extra?.space === 'string' ? spaceById(db, t.extra.space) : null;
  // Most schedules only have a folder: the project is the one whose folder that is. An app's run goes by the app, not by a folder.
  const sp = named ?? (t.app ? null : (projectOfFolder(allSpaces(db), t.cwd, here.home) ?? null));
  const assistant = typeof t.extra?.assistant === 'string' ? findAssistant(db, t.extra.assistant) : null;
  const w = t.schedule.kind === 'watch' ? t.schedule.watch : undefined;

  const connections = new Map<string, { id: string; name: string; use: ConnectionUse }>();
  const need = (id: string, use: ConnectionUse, name?: string) => connections.set(`${use === 'mail' ? 'mail:' : ''}${id}`, { id, name: name ?? connection(db, id)?.entry.name ?? id, use });
  for (const [cid, on] of Object.entries(sessionChoices(t.extra ?? {}))) if (on) need(cid, 'settings');
  for (const cid of assistant?.connections ?? []) need(cid, 'agent');
  if (w?.kind === 'account') need(w.app, 'watch', w.name);
  if (w?.kind === 'mail') need(w.account, 'mail', w.account);

  const acp = t.agent === 'acp' ? acpAgents(db).find((a) => a.id === t.acpAgent) : undefined;
  const signed = t.schedule.kind === 'webhook' && !!t.schedule.secret;
  const schedule = t.schedule.kind === 'webhook' ? { kind: 'webhook' as const, ...(t.schedule.filter ? { filter: t.schedule.filter } : {}) } : t.schedule;
  const runs: KeptRun[] = listRuns(db, id, MAX_RUNS)
    .filter((r) => r.status !== 'running')
    .map((r: TaskRun) => ({
      trigger: r.trigger,
      startedAt: r.startedAt,
      ...(r.endedAt ? { endedAt: r.endedAt } : {}),
      status: r.status,
      ...(r.summary ? { summary: r.summary } : {}),
      ...(r.error ? { error: r.error } : {}),
      ...(r.costUsd !== undefined ? { costUsd: r.costUsd } : {}),
    }));
  const state = kept.watchState && JSON.stringify(kept.watchState).length <= MAX_STATE ? kept.watchState : undefined;

  return {
    v: 1,
    task: {
      id: t.id,
      name: t.name,
      schedule,
      prompt: t.prompt,
      agent: t.agent,
      ...(t.acpAgent ? { acpAgent: t.acpAgent } : {}),
      cwd: t.cwd,
      ...(t.model ? { model: t.model } : {}),
      ...(t.effort ? { effort: t.effort } : {}),
      ...(t.mode ? { mode: t.mode } : {}),
      ...(t.extra ? { extra: t.extra } : {}),
      ...(t.failLimit !== undefined ? { failLimit: t.failLimit } : {}),
      ...(t.origin ? { origin: t.origin } : {}),
      ...(t.app ? { app: t.app } : {}),
      enabled: t.enabled,
    },
    ...(t.schedule.kind === 'webhook' ? { hook: { signed } } : {}),
    notes: kept.notepad,
    ...(state ? { watchState: state } : {}),
    ...(kept.lastAt ? { lastAt: kept.lastAt } : {}),
    runs,
    cwd: t.cwd,
    ...(relUnder(here.home, t.cwd, windows) !== null ? { cwdRel: relUnder(here.home, t.cwd, windows)! } : {}),
    ...(sp
      ? {
          project: {
            id: sp.id,
            name: sp.name,
            folder: sp.folder,
            ...(relUnder(here.home, sp.folder, windows) !== null ? { folderRel: relUnder(here.home, sp.folder, windows)! } : {}),
            ...(named ? {} : { byFolder: true }),
            ...(sp.sync ? { sync: { link: sp.sync.link, peer: sp.sync.peer.project } } : {}),
          },
        }
      : {}),
    ...(assistant ? { agent: { id: assistant.id, name: assistant.name, ...(assistant.builtin ? { builtin: true } : {}) } } : typeof t.extra?.assistant === 'string' && t.extra.assistant ? { agent: { id: t.extra.assistant, name: t.extra.assistant } } : {}),
    program: { agent: t.agent, ...(t.acpAgent ? { acpAgent: t.acpAgent } : {}), name: isProgram(t.agent) ? PROGRAM_LABEL[t.agent] : (acp?.name ?? t.acpAgent ?? 'Custom') },
    ...(t.app ? { app: { id: t.app.id, name: scheduler.templateName(t.app.id) ?? t.app.id, readyMade: t.app.id.startsWith('tpl:') } } : {}),
    connections: [...connections.values()],
    keys: keysIn(db, t.prompt, w?.kind === 'command' ? w.command : undefined, assistant?.instructions),
    timezone: userTimezone(db),
    machine: { home: here.home, platform: here.platform },
  };
}

// ---- checking what arrives -----------------------------------------------------------------------------------

const BAD = (what: string) => new HttpError(400, `${what}: this is not a schedule as Hydor carries it`);

const obj = (x: unknown, what: string): Record<string, unknown> => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw BAD(what);
  return x as Record<string, unknown>;
};
const text = (x: unknown, what: string, max: number, o: { empty?: boolean } = {}): string => {
  if (typeof x !== 'string' || x.length > max || x.includes('\0') || (!o.empty && !x.trim())) throw BAD(what);
  return x;
};
const maybeText = (x: unknown, what: string, max: number): string | undefined => (x === undefined || x === null || x === '' ? undefined : text(x, what, max));
const time = (x: unknown, what: string): number => {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 8.64e15) throw BAD(what);
  return Math.round(x);
};

const STATUSES = new Set(['done', 'partial', 'blocked', 'failed', 'silent', 'error']);
const OUTCOMES = new Set(['done', 'partial', 'blocked', 'failed', 'silent']);
const TRIGGERS = new Set(['schedule', 'webhook', 'watch', 'manual', 'rerun', 'test']);

/** A schedule's carry from another machine, checked: every field's type, length and name. Throws a 400 in words. */
export function readCarry(x: unknown): ScheduleCarry {
  const c = obj(x, 'carry');
  if (c.v !== 1) throw new HttpError(400, 'This schedule comes from a Hydor that carries schedules differently: update it there');
  const t = obj(c.task, 'task');
  const agent = t.agent;
  if (agent !== 'claude' && agent !== 'codex' && agent !== 'acp') throw BAD('task.agent');
  const schedule = obj(t.schedule, 'task.schedule');
  if (typeof schedule.kind !== 'string') throw BAD('task.schedule');
  if (schedule.kind === 'webhook' && ('secret' in schedule || 'header' in schedule)) throw BAD('task.schedule: a webhook’s secret does not travel');
  if (t.extra !== undefined && (t.extra === null || typeof t.extra !== 'object' || Array.isArray(t.extra) || JSON.stringify(t.extra).length > 8000)) throw BAD('task.extra');
  if (t.app !== undefined && t.app !== null) {
    const a = obj(t.app, 'task.app');
    text(a.id, 'task.app.id', 80);
    obj(a.inputs, 'task.app.inputs');
  }
  const task = {
    name: text(t.name, 'task.name', 120),
    schedule,
    prompt: text(t.prompt ?? '', 'task.prompt', 50_000, { empty: true }),
    agent,
    ...(maybeText(t.acpAgent, 'task.acpAgent', 200) ? { acpAgent: t.acpAgent as string } : {}),
    cwd: text(t.cwd, 'task.cwd', 4096),
    ...(maybeText(t.model, 'task.model', 200) ? { model: t.model as string } : {}),
    ...(maybeText(t.effort, 'task.effort', 100) ? { effort: t.effort as string } : {}),
    ...(maybeText(t.mode, 'task.mode', 100) ? { mode: t.mode as string } : {}),
    ...(t.extra ? { extra: t.extra } : {}),
    ...(typeof t.failLimit === 'number' && Number.isFinite(t.failLimit) ? { failLimit: t.failLimit } : {}),
    ...(maybeText(t.origin, 'task.origin', 60) ? { origin: t.origin as string } : {}),
    ...(t.app ? { app: t.app } : {}),
    ...(maybeText(t.id, 'task.id', 200) ? { id: t.id as string } : {}),
    enabled: t.enabled === true,
  } as unknown as ScheduleCarry['task'];

  const runs = Array.isArray(c.runs) ? c.runs : [];
  if (runs.length > MAX_RUNS) throw BAD('runs: at most 50');
  const kept: KeptRun[] = runs.map((r) => {
    const o = obj(r, 'runs');
    if (typeof o.status !== 'string' || !STATUSES.has(o.status)) throw BAD('runs.status');
    if (typeof o.trigger !== 'string' || !TRIGGERS.has(o.trigger)) throw BAD('runs.trigger');
    const outcome = typeof o.outcome === 'string' && OUTCOMES.has(o.outcome) ? o.outcome : undefined;
    return {
      trigger: o.trigger as KeptRun['trigger'],
      startedAt: time(o.startedAt, 'runs.startedAt'),
      ...(o.endedAt !== undefined ? { endedAt: time(o.endedAt, 'runs.endedAt') } : {}),
      status: o.status as KeptRun['status'],
      ...(outcome ? { outcome: outcome as KeptRun['outcome'] } : {}),
      ...(typeof o.summary === 'string' && o.summary ? { summary: clip(o.summary, 400) } : {}),
      ...(typeof o.error === 'string' && o.error ? { error: clip(o.error, 1000) } : {}),
      ...(typeof o.costUsd === 'number' && Number.isFinite(o.costUsd) && o.costUsd >= 0 ? { costUsd: o.costUsd } : {}),
    };
  });

  let watchState: WatchState | undefined;
  if (c.watchState !== undefined && c.watchState !== null) {
    watchState = obj(c.watchState, 'watchState') as WatchState;
    if (JSON.stringify(watchState).length > MAX_STATE) throw BAD('watchState: too big');
  }

  let project: ScheduleCarry['project'];
  if (c.project !== undefined && c.project !== null) {
    const p = obj(c.project, 'project');
    const sync = p.sync === undefined || p.sync === null ? undefined : obj(p.sync, 'project.sync');
    project = {
      id: text(p.id, 'project.id', 100),
      name: text(p.name, 'project.name', 200),
      folder: text(p.folder, 'project.folder', 4096),
      ...(safeRel(p.folderRel) ? { folderRel: (p.folderRel as string).replace(/\\/g, '/') } : {}),
      ...(p.byFolder === true ? { byFolder: true } : {}),
      ...(sync ? { sync: { link: text(sync.link, 'project.sync.link', 100), peer: text(sync.peer, 'project.sync.peer', 100) } } : {}),
    };
  }
  let agentOf: ScheduleCarry['agent'];
  if (c.agent !== undefined && c.agent !== null) {
    const a = obj(c.agent, 'agent');
    agentOf = { id: text(a.id, 'agent.id', 120), name: text(a.name, 'agent.name', 200), ...(a.builtin === true ? { builtin: true } : {}) };
  }
  const program = obj(c.program, 'program');
  let app: ScheduleCarry['app'];
  if (c.app !== undefined && c.app !== null) {
    const a = obj(c.app, 'app');
    app = { id: text(a.id, 'app.id', 80), name: text(a.name, 'app.name', 200), readyMade: a.readyMade === true };
  }
  const conns = Array.isArray(c.connections) ? c.connections : [];
  if (conns.length > 100) throw BAD('connections: at most 100');
  const keys = Array.isArray(c.keys) ? c.keys : [];
  if (keys.length > 200 || keys.some((k) => typeof k !== 'string' || !SECRET_NAME.test(k))) throw BAD('keys');
  const timezone = text(c.timezone, 'timezone', 100);
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
  } catch {
    throw BAD('timezone');
  }
  const machine = obj(c.machine, 'machine');
  const hook = c.hook === undefined || c.hook === null ? undefined : obj(c.hook, 'hook');
  const cwdRel = c.cwdRel !== undefined && safeRel(c.cwdRel) ? (c.cwdRel as string).replace(/\\/g, '/') : undefined;

  return {
    v: 1,
    task,
    ...(hook ? { hook: { signed: hook.signed === true } } : {}),
    notes: clip(typeof c.notes === 'string' ? c.notes : '', MAX_NOTES),
    ...(watchState ? { watchState } : {}),
    ...(typeof c.lastAt === 'number' && Number.isFinite(c.lastAt) && c.lastAt > 0 ? { lastAt: Math.round(c.lastAt) } : {}),
    runs: kept,
    cwd: text(c.cwd, 'cwd', 4096),
    ...(cwdRel ? { cwdRel } : {}),
    ...(project ? { project } : {}),
    ...(agentOf ? { agent: agentOf } : {}),
    program: {
      agent,
      ...(maybeText(program.acpAgent, 'program.acpAgent', 200) ? { acpAgent: program.acpAgent as string } : {}),
      name: text(program.name ?? 'Custom', 'program.name', 200),
    },
    ...(app ? { app } : {}),
    connections: conns.map((k) => {
      const o = obj(k, 'connections');
      const use = o.use;
      if (use !== 'agent' && use !== 'settings' && use !== 'watch' && use !== 'mail') throw BAD('connections.use');
      return { id: text(o.id, 'connections.id', 320), name: text(o.name ?? o.id, 'connections.name', 320), use };
    }),
    keys: keys as string[],
    timezone,
    machine: { home: text(machine.home, 'machine.home', 4096), platform: text(machine.platform, 'machine.platform', 40) },
  };
}

// ---- what this machine says of a schedule arriving -----------------------------------------------------------

export interface Asked {
  carry: ScheduleCarry;
  /** A project here picked for it; a folder here picked for one that works in no project; an agent here ('' for none). */
  project?: string;
  folder?: string;
  agent?: string;
}

/** What arrival answers: the parts of the plan that this machine knows. */
export interface Arrival {
  checks: MoveCheck[];
  place: { project?: string; folder: string };
  projects: MoveProject[];
  agents?: { id: string; name: string }[];
  agent?: string;
  can: boolean;
}

/** Arrival and what making the schedule needs to know of it (so both go by the same answer). */
interface Settled extends Arrival {
  acp?: string;
  app?: string;
  watch?: WatchSpec;
}

/** What its times come to in the zone it moves to: "Its times are in UTC there: 08:00 comes 2 hours later than here". */
function clockWords(from: string, to: string, time: string | null, at = Date.now()): string {
  const h = (tzOffset(from, at) - tzOffset(to, at)) / 3_600_000;
  if (h === 0) return `Its times are in ${to} there: the same as here at this time of the year, but not all year`;
  const n = Math.abs(h);
  const much = `${Number.isInteger(n) ? n : n.toFixed(1)} ${n === 1 ? 'hour' : 'hours'}`;
  if (!time) return h > 0 ? `Its times are in ${to} there: they come ${much} later than here` : `Its times are in ${to} there: they come ${much} earlier than here`;
  return h > 0 ? `Its times are in ${to} there: ${time} comes ${much} later than here` : `Its times are in ${to} there: ${time} comes ${much} earlier than here`;
}

const timesOf = (s: ScheduleCarry['task']['schedule'], zone: string): string | null => {
  const x = s as { kind: string; time?: string; at?: number };
  if (x.kind === 'daily' && x.time) return x.time;
  if (x.kind === 'once' && x.at) return new Date(x.at).toLocaleTimeString('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' });
  return null;
};

/** Looks at what a schedule needs against this machine. */
async function settle(d: Core, a: Asked, here: Here): Promise<Settled> {
  const { db } = d;
  const c = a.carry;
  const checks: MoveCheck[] = [];
  const add = (need: MoveCheck['need'], name: string, state: MoveCheck['state'], why?: string) => checks.push({ need, name, state, ...(why ? { why } : {}) });
  const t = c.task;
  const windows = c.machine.platform === 'win32';

  // Where it works.
  const place: { project?: string; folder: string } = { folder: '' };
  let projects: MoveProject[] = [];
  // The same place under the home folder (the homes differ between machines), else the same path.
  const guess = (c.cwdRel ? under(here.home, c.cwdRel) : null) ?? (same(c.cwd, c.machine.home) || c.cwd === '~' ? here.home : c.cwd);
  const inFolder = (folder: string, given = false) => {
    place.folder = folder;
    if (isDir(folder)) add('folder', folder, 'ok');
    else add('folder', folder, 'stop', c.project && !given ? `Neither the project “${c.project.name}” nor this folder is there: send the project there first, or give a folder` : 'There is no such folder there');
  };
  const pickFolder = () => {
    if (a.folder === undefined || a.folder === '') return inFolder(guess);
    const f = typed(a.folder, here.home);
    if (f) return inFolder(f, true);
    place.folder = a.folder;
    add('folder', a.folder, 'stop', 'Give the folder’s full path, or start it with ~/');
  };
  if (c.project) {
    const spaces = allSpaces(db).filter((s) => !isGroup(s));
    const norm = (p: string) => path.resolve(p);
    const linked = (s: Space) => !!c.project!.sync && (s.sync?.link === c.project!.sync.link || s.id === c.project!.sync.peer);
    const sameFolder = (s: Space) => {
      const there = c.project!.folderRel ? under(here.home, c.project!.folderRel) : null;
      return (!!there && same(norm(s.folder), norm(there))) || same(s.folder, c.project!.folder);
    };
    const sameName = (s: Space) => s.name.trim().toLowerCase() === c.project!.name.trim().toLowerCase();
    const matchOf = (s: Space): MoveProject['match'] => (linked(s) ? 'linked' : sameFolder(s) ? 'folder' : sameName(s) ? 'name' : undefined);
    const rank = { linked: 0, folder: 1, name: 2 } as const;
    projects = spaces
      .map((s) => ({ id: s.id, name: s.name, folder: s.folder, ...(matchOf(s) ? { match: matchOf(s) } : {}) }))
      .sort((x, y) => (x.match ? rank[x.match] : 3) - (y.match ? rank[y.match] : 3));
    const picked = a.project ? spaces.find((s) => s.id === a.project) : undefined;
    const hit = a.project ? picked : spaces.find((s) => matchOf(s) === 'linked') ?? spaces.find((s) => matchOf(s) === 'folder') ?? spaces.find((s) => matchOf(s) === 'name');
    if (!hit && c.project.byFolder && !a.project) {
      // Only its folder says which project it is, and there is none here: it can work in a folder.
      projects = [];
      pickFolder();
    } else if (!hit) add('project', c.project.name, 'stop', 'There is no such project there: pick one');
    else if (!isDir(hit.folder)) add('project', hit.name, 'stop', 'The project’s folder is not there');
    else {
      add('project', hit.name, 'ok');
      place.project = hit.id;
      // Under the project's folder here as it was under its folder there, else the project's folder.
      const rel = relUnder(c.project.folder, c.cwd, windows);
      const sub = rel ? path.join(hit.folder, ...rel.split('/')) : null;
      place.folder = sub && safeRel(rel) && isDir(sub) ? sub : hit.folder;
    }
    if (!place.project && !place.folder) place.folder = guess;
  } else pickFolder();

  // The agent it starts as.
  let agents: Arrival['agents'];
  let agent: string | undefined;
  if (c.agent) {
    const mine = allAssistants(db).filter((x: Assistant) => inScope(x, place.project));
    const list = mine.map((x) => ({ id: x.id, name: x.name }));
    const auto = mine.find((x) => x.builtin && x.id === c.agent!.id) ?? mine.find((x) => x.id === c.agent!.id) ?? mine.find((x) => x.name.trim().toLowerCase() === c.agent!.name.trim().toLowerCase());
    if (a.agent === '') {
      agent = '';
      add('agent', 'No agent', 'warn', 'It starts without an agent');
    } else if (a.agent !== undefined) {
      const x = mine.find((m) => m.id === a.agent);
      if (x) {
        agent = x.id;
        add('agent', x.name, 'ok');
      } else add('agent', c.agent.name, 'stop', 'There is no agent of that name there');
    } else if (auto) {
      agent = auto.id;
      add('agent', auto.name, 'ok');
    } else add('agent', c.agent.name, 'stop', 'There is no agent of that name there');
    if (!auto) agents = list;
  }

  // What runs it. A schedule that runs an app goes by the app's own program.
  let acp: string | undefined;
  if (!c.app) {
    const name = c.program.name;
    if (isProgram(c.program.agent)) {
      if ((await programStatus())[c.program.agent]) add('program', name, 'ok');
      else add('program', name, 'warn', 'It is not signed in there: its runs fail until you sign in');
    } else {
      const all = acpAgents(db);
      const found = all.find((x) => x.id === c.program.acpAgent) ?? all.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase());
      if (!found) add('program', name, 'stop', 'It is not set up there: add it in Settings → More agents');
      else {
        acp = found.id;
        if (found.builtin || findCommand(found.command)) add('program', found.name, 'ok');
        else add('program', found.name, 'warn', 'It is not installed there: its runs fail until it is');
      }
    }
  }

  // The app it runs.
  let app: string | undefined;
  if (c.app) {
    if (c.app.id.startsWith('tpl:')) {
      const tpl = templateById(c.app.id.slice(4));
      if (!tpl) add('app', c.app.name, 'stop', 'The app it runs is not there');
      else if (!isInstalled(db, tpl.id)) add('app', tpl.name, 'warn', 'It is not installed there: install it on the Apps page');
      else add('app', tpl.name, 'ok');
      if (tpl) app = c.app.id;
    } else {
      const hit = getApp(db, c.app.id) ?? listApps(db).find((x) => x.name.trim().toLowerCase() === c.app!.name.trim().toLowerCase());
      if (!hit) add('app', c.app.name, 'stop', 'The app it runs is not there');
      else {
        add('app', hit.name, 'ok');
        app = hit.id;
      }
    }
  }

  // The connected accounts it needs.
  for (const k of c.connections) {
    if (k.use === 'mail') {
      const have = listAccounts(db).some((m) => m.address.toLowerCase() === k.id.toLowerCase());
      if (have) add('connection', k.name, 'ok');
      else add('connection', k.name, 'stop', 'That mail account is not connected there, so it cannot look');
      continue;
    }
    const x = connection(db, k.id);
    if (!x) add('connection', k.name, k.use === 'watch' ? 'stop' : 'warn', k.use === 'watch' ? 'Its watcher’s account is not connected there, so it cannot look' : 'It is not connected there');
    else if (x.status === 'signin' || x.status === 'error') add('connection', k.name, k.use === 'watch' ? 'stop' : 'warn', k.use === 'watch' ? 'Its watcher’s account is signed out there, so it cannot look: sign in there' : 'It is signed out there: sign in to it there');
    else if (!x.enabled && k.use !== 'settings') add('connection', k.name, 'warn', 'It is connected there but switched off');
    else add('connection', k.name, 'ok');
  }

  // The keys its words name.
  const vault = new Set(listSecrets(db).map((s) => s.name));
  for (const k of c.keys) add('key', k, vault.has(k) ? 'ok' : 'warn', vault.has(k) ? undefined : 'The key is not in the vault there');

  // What it watches.
  let watch: WatchSpec | undefined;
  const s = t.schedule as { kind: string; watch?: WatchSpec };
  if (s.kind === 'watch' && s.watch?.kind === 'folder') {
    const p = typed(s.watch.path, here.home);
    const of = c.project?.folder;
    const at = place.project ? projects.find((x) => x.id === place.project)?.folder : undefined;
    // The same place in the project here; else under the home folder here (the homes differ between machines); else the same path.
    const moved = [
      of && at ? (same(s.watch.path, of) ? at : under(at, relUnder(of, s.watch.path, windows))) : null,
      under(here.home, relUnder(c.machine.home, s.watch.path, windows)),
    ].find((x) => x && isDir(x));
    if (moved) {
      add('watch', moved, 'ok');
      if (!same(moved, s.watch.path)) watch = { ...s.watch, path: moved };
    } else if (p && isDir(p)) add('watch', s.watch.path, 'ok');
    else add('watch', s.watch.path, 'stop', 'The folder it watches is not there');
  } else if (s.kind === 'watch' && s.watch?.kind === 'command') add('watch', 'Its command', 'warn', 'Its command runs on that machine');

  // Its times.
  const mine = userTimezone(db);
  if (['daily', 'cron', 'once'].includes(s.kind) && mine !== c.timezone) {
    add('clock', `${c.timezone} → ${mine}`, 'warn', clockWords(c.timezone, mine, timesOf(t.schedule, c.timezone)));
  }

  if (s.kind === 'webhook') add('webhook', 'Its address', 'warn', c.hook?.signed ? 'It gets a new address there: give it to what calls it. Its signing secret does not travel: set it again there' : 'It gets a new address there: give it to what calls it');

  return { checks, place, projects, ...(agents ? { agents } : {}), ...(agent !== undefined ? { agent } : {}), can: !checks.some((x) => x.state === 'stop'), ...(acp ? { acp } : {}), ...(app ? { app } : {}), ...(watch ? { watch } : {}) };
}

/** What this machine says of a schedule arriving: what it needs, there or not, and where it would work. */
export async function arrival(d: Core, a: Asked, here: Here = hereNow()): Promise<Arrival> {
  const { acp: _acp, app: _app, watch: _watch, ...out } = await settle(d, a, here);
  return out;
}

/** The body of the arrival and arrive routes, checked. */
export function readAsked(x: unknown): Asked {
  const b = obj(x, 'body');
  const opt = (v: unknown, what: string, max: number) => (v === undefined || v === null ? undefined : text(v, what, max, { empty: true }));
  return { carry: readCarry(b.carry), project: opt(b.project, 'project', 100), folder: opt(b.folder, 'folder', 4096), agent: opt(b.agent, 'agent', 200) };
}

/** Makes the schedule here, paused, with what it kept and its history. */
export async function arrive(d: Core, a: Asked, here: Here = hereNow()): Promise<{ task: ScheduledTask }> {
  const { scheduler } = d;
  const c = a.carry;
  const r = await settle(d, a, here);
  const stop = r.checks.find((x) => x.state === 'stop');
  if (stop) throw new HttpError(409, `${stop.why ?? 'It cannot run here'} (${stop.name})`);

  const { id: _id, enabled: _on, ...rest } = c.task;
  const extra: Record<string, unknown> = { ...(rest.extra ?? {}) };
  // These name things of the other machine: the project, the agent and the sidebar folder there.
  delete extra.space;
  delete extra.assistant;
  delete extra.folder;
  if (r.place.project && !c.project?.byFolder) extra.space = r.place.project;
  if (r.agent) extra.assistant = r.agent;
  const draft: Partial<ScheduledTask> = {
    ...rest,
    cwd: r.place.folder,
    extra: Object.keys(extra).length ? extra : undefined,
    ...(r.acp ? { acpAgent: r.acp } : {}),
    ...(c.task.app && r.app ? { app: { ...c.task.app, id: r.app } } : {}),
    ...(r.watch && rest.schedule.kind === 'watch' ? { schedule: { ...rest.schedule, watch: r.watch } } : {}),
    enabled: false,
  };
  const task = scheduler.save(draft, { origin: c.task.origin?.slice(0, 60) });
  try {
    scheduler.keep(task.id, { notepad: c.notes, watchState: c.watchState, lastAt: c.lastAt, runs: c.runs });
  } catch (e) {
    scheduler.remove(task.id);
    throw e;
  }
  return { task: scheduler.task(task.id) };
}

/** Takes a schedule away after the other machine has it, as Delete does. Refused while it runs. */
export function leave(d: Core, id: string, body: unknown): { ok: true } {
  const b = obj(body ?? {}, 'body');
  text(b.to, 'to', 80);
  const t = d.scheduler.task(id);
  const why = stays(d, t);
  if (why) throw new HttpError(409, why);
  d.scheduler.remove(id);
  return { ok: true };
}

/** The routes every machine has for its own schedules (machine to machine: the hub in move.ts is the only caller). */
export function carryRoutes(d: Deps) {
  const id = (req: { params: unknown }) => String((req.params as { id: string }).id);
  d.app.get('/api/automations/tasks/:id/carry', async (req) => carryOf(d, id(req)));
  d.app.post('/api/automations/arrival', async (req) => arrival(d, readAsked(req.body)));
  d.app.post('/api/automations/arrive', async (req) => {
    const a = readAsked(req.body);
    const from = (req.body as { from?: unknown }).from;
    if (typeof from !== 'string' || !from.trim() || from.length > 80) throw new HttpError(400, 'from: the machine it comes from, in words');
    return arrive(d, a);
  });
  d.app.post('/api/automations/tasks/:id/leave', async (req) => leave(d, id(req), req.body));
}
