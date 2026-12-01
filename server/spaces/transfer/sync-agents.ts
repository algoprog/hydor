// A project's agents and its own settings, as this machine has them and as the hub has them changed here: what the endpoint
// side of a sync (sync-endpoint.ts) says and does about them. agents-merge.ts and merge.ts decide what that is.
//
// What belongs to this machine never travels and is never changed from outside: an agent's id, the projects it works in, its
// schedules, inbox, results and versions, the pages its results go to, and where it was imported from. A change is made only to
// an agent of this project that still is what the hub saw (`expect`), so one made here in between is never lost; a built-in, an
// agent that works everywhere and one with schedules here are never deleted.
import type { Assistant, OutputTarget } from '../../../shared/assistants.ts';
import type { ScheduledTask } from '../../../shared/automations.ts';
import type { Space } from '../../../shared/spaces.ts';
import type { SyncAgent, SyncSettings } from '../../../shared/transfer.ts';
import { allAssistants, cleanAssistant, findAssistant, removeAssistant, saveAssistant } from '../../assistants/store.ts';
import { HttpError } from '../../auth.ts';
import { config } from '../../config.ts';
import type { DB } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { setSpaceSwitch, spaceSwitches } from '../../skillpack/spaceSkills.ts';
import { projectOfFolder } from '../found.ts';
import { allSpaces, spaceById, updateSpace } from '../index.ts';
import { defHash, type Def } from './agents-merge.ts';
import { agentsOf } from './carry.ts';
import type { SettingsPatch } from './merge.ts';

export type AgentDeps = Pick<Deps, 'db' | 'broadcast'> & { scheduler?: Pick<Deps['scheduler'], 'list'> };

/** The most agents a project may have on its way (an app keeps 200), and the most switches. */
const MAX_AGENTS = 400;
const MAX_FIELDS = 5000;

export interface AgentsBody {
  /** `id`: one to change (it must still be what `expect` says); none: it is made, and told by `key`. */
  save?: { id?: string; key: string; def: Def; expect?: string }[];
  /** `deleted`: it was deleted on the other side; else it only left the project there, and is never deleted here. */
  drop?: { id: string; expect?: string; deleted?: boolean }[];
}

export interface AgentsResult {
  op: 'agents';
  ok: boolean;
  why?: string;
  /** The agents made, by the key they were sent with. */
  made: { key: string; id: string }[];
  /** Every agent made or changed, as it is here now. */
  saved: { key: string; def: Def }[];
  /** Those that stay though they were to go (one with schedules here, one that works everywhere). */
  kept: string[];
  /** What could not be done, in words ('changed': it was not as the hub saw it). */
  failed: { key?: string; id?: string; why: string }[];
}

export interface SettingsResult {
  op: 'settings';
  ok: boolean;
  why?: string;
  /** The fields that could not be set, as merge.ts names them. */
  failed: string[];
}

// ---- what this machine has ---------------------------------------------------------------------------------------

/** A target of its results without the page it has here. */
const placeless = (t: OutputTarget): OutputTarget => {
  if (t.kind !== 'library' && t.kind !== 'sheet') return t;
  const { page: _p, ...rest } = t;
  return rest as OutputTarget;
};

/** What an agent is, without what belongs to its machine; as it would be saved, so the same agent is the same on both. */
export function agentDef(a: Assistant): Def {
  let d: Partial<Assistant> = a;
  try {
    d = cleanAssistant(a);
  } catch {
    // One kept by an earlier version that would not be saved like this now: as it is.
  }
  const { id: _i, projects: _p, builtin: _b, source: _s, ...def } = d;
  const to = def.output?.to;
  return JSON.parse(JSON.stringify(to ? { ...def, output: { ...def.output, to: to.map(placeless) } } : def)) as Def;
}

/** The agents of a project: those that work in it, and the one its sessions start as when that is the person's own and works everywhere. */
function projectAgents(db: DB, s: Space): Assistant[] {
  const list = agentsOf(db, s.id);
  const starts = s.assistant ? findAssistant(db, s.assistant) : null;
  return starts && !starts.builtin && !starts.projects?.length ? [...list, starts] : list;
}

export function syncAgents(db: DB, s: Space): { agents: SyncAgent[]; agentsInAll: number; agentsElsewhere: { id: string; everywhere?: true }[] } {
  const list = projectAgents(db, s);
  const ids = new Set(list.map((a) => a.id));
  const all = allAssistants(db).filter((a) => !a.builtin);
  return {
    agents: list.map((a) => ({ id: a.id, name: a.name, def: agentDef(a) })),
    agentsInAll: all.length,
    agentsElsewhere: all.filter((a) => !ids.has(a.id)).map((a) => ({ id: a.id, ...(a.projects?.length ? {} : { everywhere: true as const }) })),
  };
}

export function settingsOf(db: DB, s: Space): SyncSettings {
  const switches = spaceSwitches(db, s.id);
  return {
    ...(s.assistant ? { assistant: s.assistant } : {}),
    ...(s.sharedKnowledge === false ? { sharedKnowledge: false } : {}),
    ...(typeof s.wikiMemory === 'boolean' ? { wikiMemory: s.wikiMemory } : {}),
    ...(typeof s.wikiDocumentLimit === 'number' ? { wikiDocumentLimit: s.wikiDocumentLimit } : {}),
    ...(s.memoryShared === false ? { memoryShared: false } : {}),
    ...(Object.keys(switches).length ? { switches } : {}),
  };
}

// ---- agents, changed here ------------------------------------------------------------------------------------------

/** The places of another machine's agent with the pages this one's has: the same kind of place keeps its page. */
function withPages(output: unknown, mine: Assistant['output']): unknown {
  const o = output as { to?: unknown } | null | undefined;
  if (!o || typeof o !== 'object' || !Array.isArray(o.to)) return output;
  const pageOf = (kind: unknown) => mine?.to?.find((t): t is OutputTarget & { page?: string } => t.kind === kind && (kind === 'library' || kind === 'sheet'))?.page;
  return {
    ...o,
    to: o.to.map((t) => {
      if (!t || typeof t !== 'object') return t;
      const { page: _p, ...rest } = t as Record<string, unknown>;
      const page = pageOf(rest.kind);
      return page && rest.each !== 'new' ? { ...rest, page } : rest;
    }),
  };
}

/** Whether a schedule works in a project: its settings name it, or (most name none) its folder is in the project's. */
const inProject = (s: Space, t: Pick<ScheduledTask, 'extra' | 'cwd'>) => (t.extra?.space ? t.extra.space === s.id : !!projectOfFolder([s], t.cwd, config.home));

/** The agents the hub changes, makes and takes away here: each on its own, a bad one is said and the rest goes on. */
export function applyAgents(d: AgentDeps, id: string, body: unknown): AgentsResult {
  const { db } = d;
  const res: AgentsResult = { op: 'agents', ok: true, made: [], saved: [], kept: [], failed: [] };
  const fail = (x: { key?: string; id?: string }, why: string) => {
    res.ok = false;
    res.why ??= why;
    res.failed.push({ ...x, why });
  };
  const b = (body && typeof body === 'object' ? body : {}) as AgentsBody;
  const lists = [b.save ?? [], b.drop ?? []];
  if (lists.some((l) => !Array.isArray(l) || l.length > MAX_AGENTS)) {
    fail({}, `agents: lists of at most ${MAX_AGENTS}`);
    return res;
  }
  const space = () => {
    const s = spaceById(db, id);
    if (!s) throw new HttpError(404, 'No such project');
    return s;
  };
  const why = `Kept in step with its project on ${space().sync?.peer.name ?? 'another machine'}`;
  /** The agent, when it is one of this project here and is what the hub saw. */
  const mine = (aid: unknown, expect: unknown): Assistant => {
    const a = typeof aid === 'string' ? projectAgents(db, space()).find((x) => x.id === aid) : undefined;
    if (!a || (typeof expect === 'string' && expect !== defHash(agentDef(a)))) throw new Error('changed');
    return a;
  };
  let touched = false;

  for (const x of b.save ?? []) {
    const key = typeof x?.key === 'string' ? x.key : '';
    const at = { ...(key ? { key } : {}), ...(typeof x?.id === 'string' ? { id: x.id } : {}) };
    try {
      if (!key || !x.def || typeof x.def !== 'object' || Array.isArray(x.def)) throw new Error('It is not an agent');
      if (x.id !== undefined && findAssistant(db, x.id)?.builtin) throw new Error('A built-in agent stays as it is');
      const cur = x.id !== undefined ? mine(x.id, x.expect) : null;
      const { id: _i, projects: _p, builtin: _b, source: _s, ...def } = x.def as Partial<Record<keyof Assistant, unknown>>;
      const saved = saveAssistant(
        db,
        {
          ...def,
          output: withPages(def.output, cur?.output),
          // None given is none, not those it had.
          examples: def.examples ?? [],
          ...(cur ? { id: cur.id, projects: cur.projects, source: cur.source } : { projects: [id] }),
        },
        { why },
      );
      touched = true;
      if (!cur) res.made.push({ key, id: saved.id });
      res.saved.push({ key, def: agentDef(saved) });
    } catch (e) {
      fail(at, (e as Error).message);
    }
  }

  for (const x of b.drop ?? []) {
    const aid = typeof x?.id === 'string' ? x.id : '';
    try {
      const a = findAssistant(db, aid);
      // Already gone, or no longer of this project: what was asked is so.
      if (!a || !projectAgents(db, space()).some((y) => y.id === aid)) {
        if (a?.builtin) throw new Error('A built-in agent stays as it is');
        continue;
      }
      mine(aid, x.expect);
      const rest = (a.projects ?? []).filter((p) => p !== id);
      const schedules = d.scheduler?.list().filter((t) => t.extra?.assistant === aid);
      const keep =
        // It works everywhere: it is not this project's to take away.
        !a.projects?.length ||
        // It works in others too, and has no schedule in this one; or it has none at all, and was deleted on the other side.
        (rest.length ? (schedules ?? []).some((t) => inProject(space(), t)) : !x.deleted || !schedules || schedules.length > 0);
      if (keep) {
        res.kept.push(aid);
        continue;
      }
      if (rest.length) saveAssistant(db, { ...a, projects: rest }, { why });
      else {
        removeAssistant(db, aid);
        // Projects that started their sessions as it start as the default again, as when it is deleted by hand.
        const freed = allSpaces(db).filter((s) => s.assistant === aid);
        for (const s of freed) updateSpace(db, s.id, { assistant: '' });
        if (freed.length) d.broadcast({ t: 'feature', id: 'spaces', data: { changed: true } });
      }
      touched = true;
    } catch (e) {
      fail({ ...(aid ? { id: aid } : {}) }, (e as Error).message);
    }
  }
  if (touched) d.broadcast({ t: 'feature', id: 'assistants', data: { changed: true } });
  return res;
}

// ---- settings, changed here ----------------------------------------------------------------------------------------

/** The settings the hub changes here (null: as if it was never set): each on its own, one that cannot be set is said. */
export function applySettings(d: AgentDeps, id: string, patch: unknown): SettingsResult {
  const { db } = d;
  const res: SettingsResult = { op: 'settings', ok: true, failed: [] };
  const set = (field: string, fn: () => void) => {
    try {
      fn();
    } catch (e) {
      res.ok = false;
      res.why ??= (e as Error).message;
      res.failed.push(field);
    }
  };
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return { op: 'settings', ok: false, why: 'settings: an object', failed: [] };
  const p = patch as SettingsPatch;
  const before = spaceById(db, id);
  const expect = (v: unknown, type: string, field: string) => {
    if (v !== null && typeof v !== type) throw new HttpError(400, `${field}: ${type} or null`);
  };
  let space = false;
  const put = (b: Record<string, unknown>) => {
    updateSpace(db, id, b);
    space = true;
  };
  if (p.assistant !== undefined)
    set('assistant', () => {
      expect(p.assistant, 'string', 'assistant');
      const a = p.assistant === null ? null : findAssistant(db, p.assistant);
      if (p.assistant !== null && !a) throw new HttpError(400, 'the agent its sessions start as is not there');
      put({ assistant: a?.id ?? '' });
    });
  for (const f of ['sharedKnowledge', 'memoryShared'] as const)
    if (p[f] !== undefined)
      set(f, () => {
        expect(p[f], 'boolean', f);
        put({ [f]: p[f] ?? true });
      });
  if (p.wikiMemory !== undefined)
    set('wikiMemory', () => {
      expect(p.wikiMemory, 'boolean', 'wikiMemory');
      put({ wikiMemory: p.wikiMemory });
    });
  if (p.wikiDocumentLimit !== undefined)
    set('wikiDocumentLimit', () => {
      expect(p.wikiDocumentLimit, 'number', 'wikiDocumentLimit');
      put({ wikiDocumentLimit: p.wikiDocumentLimit });
    });
  let switches = false;
  const sw = p.switches && typeof p.switches === 'object' && !Array.isArray(p.switches) ? Object.entries(p.switches) : [];
  for (const [key, on] of sw.slice(0, MAX_FIELDS))
    set(`switches/${key}`, () => {
      const at = /^(claude|codex):(.+)$/.exec(key);
      setSpaceSwitch(db, id, { name: at ? at[2] : key, agent: at?.[1], on });
      switches = true;
    });
  const after = spaceById(db, id);
  if (space) d.broadcast({ t: 'feature', id: 'spaces', data: { changed: true } });
  if (before && after && (before.wikiMemory !== after.wikiMemory || before.wikiDocumentLimit !== after.wikiDocumentLimit)) d.broadcast({ t: 'feature', id: 'wiki', data: { space: id } });
  if (switches) d.broadcast({ t: 'feature', id: 'skillpack', data: { space: id, switches: true } });
  return res;
}

// ---- what another machine says, checked ------------------------------------------------------------------------------

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === 'string' && !!v && v.length <= 200;

/** The agents of a state, or null when they are not there or not all agents (one left out would look deleted). */
export function checkedAgents(v: { agents?: unknown; agentsInAll?: unknown; agentsElsewhere?: unknown }): { agents: SyncAgent[]; inAll: number; elsewhere: { id: string; everywhere?: true }[] } | null {
  const { agents, agentsInAll: n, agentsElsewhere: e } = v;
  if (!Array.isArray(agents) || agents.length > MAX_AGENTS || typeof n !== 'number' || !Array.isArray(e) || e.length > MAX_AGENTS) return null;
  if (!agents.every((a) => obj(a) && isId(a.id) && typeof a.name === 'string' && obj(a.def)) || !e.every((x) => obj(x) && isId(x.id))) return null;
  if (new Set(agents.map((a) => a.id)).size !== agents.length) return null;
  return {
    agents: agents.map((a) => ({ id: a.id, name: a.name.slice(0, 200), def: a.def })),
    inAll: Math.max(n, agents.length),
    elsewhere: e.map((x) => ({ id: x.id, ...(x.everywhere === true ? { everywhere: true as const } : {}) })),
  };
}

/** The settings of a state, or null when they are not there or not settings. */
export function checkedSettings(v: unknown): SyncSettings | null {
  if (!obj(v)) return null;
  const is = (k: string, t: string) => v[k] === undefined || typeof v[k] === t;
  if (!is('assistant', 'string') || !is('sharedKnowledge', 'boolean') || !is('wikiMemory', 'boolean') || !is('wikiDocumentLimit', 'number') || !is('memoryShared', 'boolean')) return null;
  if (v.switches !== undefined && (!obj(v.switches) || !Object.values(v.switches).every((x) => typeof x === 'boolean'))) return null;
  return v as SyncSettings;
}

/** What a machine said it did about agents, with every part there. */
export function checkedAgentsResult(v: unknown): AgentsResult | null {
  if (!obj(v) || v.op !== 'agents') return null;
  const list = (x: unknown) => (Array.isArray(x) ? x.filter(obj) : []);
  return {
    op: 'agents',
    ok: v.ok === true,
    made: list(v.made).flatMap((x) => (isId(x.key) && isId(x.id) ? [{ key: x.key, id: x.id }] : [])),
    saved: list(v.saved).flatMap((x) => (isId(x.key) && obj(x.def) ? [{ key: x.key, def: x.def }] : [])),
    kept: Array.isArray(v.kept) ? v.kept.filter(isId) : [],
    failed: list(v.failed).map((x) => ({ ...(isId(x.key) ? { key: x.key } : {}), ...(isId(x.id) ? { id: x.id } : {}), why: typeof x.why === 'string' ? x.why.slice(0, 300) : 'it could not be done' })),
  };
}
