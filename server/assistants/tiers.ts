// Settings → Models → Tiers: which model (and effort) Quick, Standard, Best and Max mean for each agent program, and
// how sessions use them (the team), kept in the kv table. An agent that thinks with a tier starts on its model; a
// session on Automatic starts on Best's (its agent may step up to Max's); a lead gives each helper a tier. Only the picks
// that were changed are kept: the others follow the models each program offers, remembered here each time a program
// lists them, so a tier left alone moves to its family's newest model by itself (Grok Build's and Antigravity CLI's with
// the efforts each takes). Custom's models are not remembered here: they are read from the agent file each time they may
// have changed.
import fs from 'node:fs';
import { AGENT_FILE } from '../models/config.ts';
import {
  cleanTeam,
  DEFAULT_TEAM,
  defaultTiers,
  tierOfModel,
  tierOverrides,
  tierProgram,
  withDefaults,
  type KnownModel,
  type TeamSettings,
  type Tier,
  type TierMap,
  type TierOverrides,
  type TierPick,
  type TierProgram,
} from '../../shared/tiers.ts';
import type { Agent, AgentModel, ModelOption } from '../../shared/types.ts';
import { kvGet, kvSet, type DB } from '../db.ts';

const KEY = 'models.tiers';
const TEAM = 'models.team';
const SEEN = 'models.tiers.seen';

type Seen = Partial<Record<TierProgram, KnownModel[]>>;

/** The kept list as it was last read, by database: asked for at every start, changed a few times a year. */
const read = new WeakMap<DB, { raw: string; seen: Seen }>();

/** The models each program but Custom offered when it last listed them (none before it ever did). */
export function seenModels(db: DB): Seen {
  const raw = kvGet(db, SEEN) ?? '';
  const had = read.get(db);
  if (had?.raw === raw) return had.seen;
  let seen: Seen = {};
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v === 'object') seen = v as Seen;
  } catch {}
  read.set(db, { raw, seen });
  return seen;
}

/** A program listed its models (the session manager's catalog): the tiers nobody changed follow them, those kept out of the menus left out. */
export function noteModels(db: DB, program: Exclude<TierProgram, 'console'>, models: ModelOption[]) {
  const efforts = program === 'grok' || program === 'antigravity';
  const slim: KnownModel[] = models
    .filter((m) => !m.hidden)
    .map((m) => ({ value: m.value, label: m.label, ...(m.resolved ? { resolved: m.resolved } : {}), ...(m.isDefault ? { isDefault: true } : {}), ...(efforts ? { efforts: m.efforts } : {}) }));
  if (!slim.length) return;
  const next = JSON.stringify({ ...seenModels(db), [program]: slim });
  if (next !== (kvGet(db, SEEN) ?? '')) kvSet(db, SEEN, next);
}

/** Custom's models as the agent file holds them now, read again only when the file's time or size changed (asked at every start). */
let customRead: { key: string; models: KnownModel[] } | undefined;

function customModels(): KnownModel[] {
  let st: fs.Stats;
  try {
    st = fs.statSync(AGENT_FILE);
  } catch {
    return [];
  }
  const key = `${st.mtimeMs}:${st.size}`;
  if (customRead?.key === key) return customRead.models;
  let models: KnownModel[] = [];
  try {
    const list = JSON.parse(fs.readFileSync(AGENT_FILE, 'utf8')).models;
    if (Array.isArray(list))
      models = list
        .filter((m: AgentModel) => m && typeof m.id === 'string')
        .map((m: AgentModel) => ({ value: m.id, label: String(m.label ?? m.id), provider: m.provider, local: !!m.local || m.provider === 'ollama' || m.provider === 'vllm' }));
  } catch {}
  customRead = { key, models };
  return models;
}

/** What each tier means until it is changed, for the models the programs offer now (Custom's: the ones in its agent file). */
export const tierDefaults = (db: DB): TierMap => defaultTiers({ ...seenModels(db), console: customModels() });

/** The picks that were changed. A table kept before 0.52 had every pick written out: those nobody changed are dropped. */
function kept(db: DB, defaults: TierMap): TierOverrides {
  let raw: unknown = null;
  try {
    raw = JSON.parse(kvGet(db, KEY) ?? 'null');
  } catch {}
  const o = raw && typeof raw === 'object' ? (raw as { v?: unknown; picks?: unknown }) : null;
  return o?.v === 2 ? tierOverrides(o.picks, defaults) : tierOverrides(raw, defaults, true);
}

/** The tiers as set, each one not set taking its default. */
export function tiersOf(db: DB): TierMap {
  const defaults = tierDefaults(db);
  return withDefaults(kept(db, defaults), defaults);
}

/** Keeps the tiers as sent (the whole table, or some picks): what differs from the defaults. */
export function setTiers(db: DB, v: unknown): TierMap {
  const defaults = tierDefaults(db);
  const picks = tierOverrides(v, defaults);
  kvSet(db, KEY, JSON.stringify({ v: 2, picks }));
  return withDefaults(picks, defaults);
}

/** A tier's model and effort for an agent program; null for the programs without tiers (the other ACP agents). */
export function tierPick(db: DB, tier: Tier, agent: Agent, acpAgent?: string): TierPick | null {
  const p = tierProgram(agent, acpAgent);
  return p ? tiersOf(db)[p][tier] : null;
}

/** How sessions use the tiers: the team on or off, and Max for hard problems. */
export function teamOf(db: DB): TeamSettings {
  try {
    return cleanTeam(JSON.parse(kvGet(db, TEAM) ?? 'null'));
  } catch {
    return cleanTeam(null);
  }
}

/**
 * Once per install, as the server starts and before anything else is kept: leading subagents was on until 0.163.0 and is
 * off since, so an install already in use that never set it keeps it on, and a new one starts with it off.
 */
export function settleTeam(db: DB) {
  if (kvGet(db, TEAM) !== undefined) return;
  const used = kvGet(db, 'tour.seen') !== undefined || !!db.prepare('select 1 from sessions limit 1').get();
  kvSet(db, TEAM, JSON.stringify({ ...DEFAULT_TEAM, on: used }));
}

/** Changes how sessions use the tiers: what is sent, the rest as it was. */
export function setTeam(db: DB, v: unknown): TeamSettings {
  const t = cleanTeam(v, teamOf(db));
  kvSet(db, TEAM, JSON.stringify(t));
  return t;
}

/**
 * The tier a session's model is for its program (`model` unset: the program's own default): the tier that names it,
 * or its family. Undefined for a model the tiers do not know, and for programs without tiers.
 */
export function tierOf(db: DB, o: { agent: Agent; acpAgent?: string; model?: string; effort?: string }): Tier | undefined {
  const p = tierProgram(o.agent, o.acpAgent);
  if (!p) return undefined;
  return tierOfModel(tiersOf(db)[p], seenModels(db)[p] ?? [], o.model, o.effort);
}

/** A model's name as people read it ("Fable 5.2" for claude-fable-5-2), from what its program listed; the name itself otherwise. */
export function modelName(db: DB, agent: Agent, acpAgent: string | undefined, model: string | undefined): string {
  const p = tierProgram(agent, acpAgent);
  const list = (p && seenModels(db)[p]) || [];
  const v = (model ?? '').toLowerCase();
  const hit = model ? (list.find((m) => m.value.toLowerCase() === v && m.value !== 'default') ?? list.find((m) => m.resolved?.toLowerCase() === v && m.value !== 'default')) : undefined;
  return hit?.label ?? model ?? '';
}
