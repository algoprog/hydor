// Rules kept by layer (everyone, an agent, a project, a session), the verdict for a call across every layer that
// reaches its session (the strictest wins: Block over Ask over Allow), the quiet line a Block or an Ask leaves in the
// session, the count of approvals behind the offer to make a rule, and what a session made (for "only what it made").
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { HttpError } from '../auth.ts';
import type { DB } from '../db.ts';
import { addNote } from '../notes.ts';
import { sessionExtra } from '../sessionExtra.ts';
import { allSpaces, spaceById } from '../spaces/index.ts';
import { projectOfFolder } from '../spaces/found.ts';
import { isSecret } from '../agent/permissions.ts';
import { keyOf } from '../agent/shell.ts';
import { ensureRulesMarker, rulesMarker, syncRulesMarker } from './marker.ts';
import { factsOf, idsOf, partMatch, targetMatch, where, wordMatch, type Facts, type MatchCtx, type Tri } from './match.ts';
import {
  callText,
  cleanTargets,
  domainOf,
  RULE_ACTIONS,
  RULE_LAYERS,
  ruleText,
  SEVERITY,
  type Rule,
  type RuleAction,
  type RuleCall,
  type RuleLayer,
  type RuleNote,
  type RuleOffer,
  type RuleRef,
  type RuleTarget,
  type RuleVerdict,
} from '../../shared/rules.ts';

const made = new WeakSet<DB>();

/** The tables, made once per database (the Outbox and the sessions ask before the capability has registered, in tests). */
export function rulesTables(db: DB) {
  if (made.has(db)) return;
  made.add(db);
  db.exec(`create table if not exists rules (
    id text primary key, layer text not null, scope text not null default '', action text not null, words text not null,
    targets text not null, on_ integer not null default 1, created_at integer not null, updated_at integer not null
  );
  create index if not exists rules_scope on rules(layer, scope);
  create table if not exists rule_counts (kind text primary key, times integer not null, at integer not null, dismissed integer not null default 0);
  create table if not exists rule_made (key text not null, app text not null, id text not null, at integer not null, primary key (key, app, id));`);
}

interface Row {
  id: string;
  layer: RuleLayer;
  scope: string;
  action: RuleAction;
  words: string;
  targets: string;
  on_: number;
  created_at: number;
  updated_at: number;
}

const toRule = (r: Row): Rule => ({ id: r.id, layer: r.layer, scope: r.scope, action: r.action, words: r.words, targets: JSON.parse(r.targets), on: !!r.on_, createdAt: r.created_at, updatedAt: r.updated_at });

export function getRule(db: DB, id: string): Rule | null {
  rulesTables(db);
  const r = db.prepare('select * from rules where id = ?').get(id) as Row | undefined;
  return r ? toRule(r) : null;
}

/** Every rule, or one layer's (and one scope's in it). */
export function listRules(db: DB, o: { layer?: RuleLayer; scope?: string } = {}): Rule[] {
  rulesTables(db);
  const rows = (
    o.layer
      ? o.scope !== undefined
        ? db.prepare('select * from rules where layer = ? and scope = ? order by created_at').all(o.layer, o.scope)
        : db.prepare('select * from rules where layer = ? order by created_at').all(o.layer)
      : db.prepare('select * from rules order by created_at').all()
  ) as Row[];
  return rows.map(toRule);
}

const MAX_WORDS = 400;

/** A rule as given, checked: its layer and scope, action, words and targets. */
export function saveRule(db: DB, b: { id?: string; layer?: unknown; scope?: unknown; action?: unknown; words?: unknown; targets?: unknown; on?: unknown }): Rule {
  rulesTables(db);
  const prev = b.id ? getRule(db, b.id) : null;
  if (b.id && !prev) throw new HttpError(404, 'No such rule');
  const layer = (b.layer ?? prev?.layer ?? 'everyone') as RuleLayer;
  if (!RULE_LAYERS.includes(layer)) throw new HttpError(400, 'layer: everyone, agent, project or session');
  const scope = layer === 'everyone' ? '' : typeof b.scope === 'string' ? b.scope.trim() : (prev?.scope ?? '');
  if (layer !== 'everyone' && !scope) throw new HttpError(400, `scope: the ${layer === 'agent' ? 'agent’s' : layer === 'project' ? 'project’s' : 'session’s'} id`);
  if (layer === 'project' && !spaceById(db, scope)) throw new HttpError(400, 'scope: no project has that id (GET /api/projects lists them)');
  const action = (b.action ?? prev?.action) as RuleAction;
  if (!RULE_ACTIONS.includes(action)) throw new HttpError(400, 'action: allow, ask or block');
  const targets = b.targets !== undefined ? cleanTargets(b.targets) : prev?.targets;
  if (typeof targets === 'string') throw new HttpError(400, `targets: ${targets}`);
  if (!targets?.length) throw new HttpError(400, 'targets: what the rule covers');
  const words = (typeof b.words === 'string' ? b.words.trim() : prev?.words || ruleText({ action, targets })).slice(0, MAX_WORDS);
  const on = typeof b.on === 'boolean' ? b.on : (prev?.on ?? true);
  // The hook's marker before a rule that blocks or asks counts (marker.ts): never such a rule that the hook would skip.
  if (on && action !== 'allow')
    try {
      ensureRulesMarker();
    } catch (e) {
      throw new HttpError(500, `The rule was not saved: Hydor could not write ${rulesMarker()}, which tells Claude Code and Codex to check each step (${(e as Error).message}).`);
    }
  const now = Date.now();
  const id = prev?.id ?? crypto.randomBytes(6).toString('hex');
  db.prepare(
    `insert into rules (id, layer, scope, action, words, targets, on_, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)
     on conflict(id) do update set layer = excluded.layer, scope = excluded.scope, action = excluded.action, words = excluded.words, targets = excluded.targets, on_ = excluded.on_, updated_at = excluded.updated_at`,
  ).run(id, layer, scope, action, words || ruleText({ action, targets }), JSON.stringify(targets), on ? 1 : 0, prev?.createdAt ?? now, now);
  // Changed to an Allow or switched off: the marker goes when it was the last that blocks or asks.
  syncRulesMarker(db);
  return getRule(db, id)!;
}

export function deleteRule(db: DB, id: string): boolean {
  rulesTables(db);
  const gone = db.prepare('delete from rules where id = ?').run(id).changes > 0;
  if (gone) syncRulesMarker(db);
  return gone;
}

/** A session's rules go with it. */
export function dropSessionRules(db: DB, key: string) {
  rulesTables(db);
  const gone = db.prepare("delete from rules where layer = 'session' and scope = ?").run(key).changes;
  db.prepare('delete from rule_made where key = ?').run(key);
  if (gone) syncRulesMarker(db);
}

// ---- the layers that reach a session --------------------------------------------------------------------------

export interface Layers {
  agent?: string;
  /** Its project, the projects a group brings together, and the project of its folder. */
  projects: string[];
  session?: string;
}

/** Which agent, projects and session a session's rules come from. */
export function layersOf(db: DB, key: string | undefined, cwd?: string): Layers {
  const out: Layers = { projects: [] };
  if (!key) return out;
  out.session = key;
  let extra: ReturnType<typeof sessionExtra> = {};
  try {
    extra = sessionExtra(db, key);
  } catch {}
  if (typeof extra.assistant === 'string' && extra.assistant) out.agent = extra.assistant;
  const add = (id: string | undefined) => id && !out.projects.includes(id) && out.projects.push(id);
  if (typeof extra.space === 'string' && extra.space) {
    const s = spaceById(db, extra.space);
    if (s) {
      add(s.id);
      for (const m of s.members ?? []) add(m);
    }
  }
  if (cwd) {
    try {
      add(projectOfFolder(allSpaces(db), cwd, os.homedir())?.id);
    } catch {}
  }
  return out;
}

/** The rules that are on in these layers, everyone's first. */
export function rulesOf(db: DB, l: Layers): Rule[] {
  const out: Rule[] = listRules(db, { layer: 'everyone' });
  if (l.agent) out.push(...listRules(db, { layer: 'agent', scope: l.agent }));
  for (const p of l.projects) out.push(...listRules(db, { layer: 'project', scope: p }));
  if (l.session) out.push(...listRules(db, { layer: 'session', scope: l.session }));
  return out.filter((r) => r.on);
}

// ---- the verdict ----------------------------------------------------------------------------------------------

const refOf = (r: Rule): RuleRef => ({ id: r.id, words: r.words, layer: r.layer, action: r.action });

/** One rule against what a call does: any of its targets. */
export function ruleMatch(r: Rule, f: Facts, ctx: MatchCtx): Tri {
  let best: Tri = 'no';
  for (const t of r.targets) {
    const m = targetMatch(t, f, ctx);
    if (m === 'yes') return 'yes';
    if (m === 'maybe') best = 'maybe';
  }
  return best;
}

/**
 * The Allow rule that covers all a call does, or null. Never a command Hydor counts as risky (sudo, deleting outside
 * the folder…) or cannot read, nor a file that holds keys. A command is covered part by part: each simple command in
 * it that does more than look around (ls, cat, git status) by a command rule, and each file it writes or deletes
 * outside the session's folder by a file rule. Every value a condition reads must fit (mode all): "allow pushing to
 * feature/*" does not cover a push to feature/x and main.
 */
export function covers(allows: Rule[], f: Facts, ctx: MatchCtx): Rule | null {
  if (f.risk || f.opaque || f.files.some((x) => x.path && isSecret(x.path))) return null;
  const first = (test: (t: RuleTarget) => boolean) => allows.find((r) => r.targets.some(test)) ?? null;
  if (!f.parts.length) return first((t) => t.kind !== 'command' && targetMatch(t, f, ctx, 'all') === 'yes');
  let by: Rule | null = null;
  for (const p of f.parts) {
    if (p.safe) continue;
    const r = first((t) => t.kind === 'command' && partMatch(t, p, ctx.cwd, 'all') === 'yes');
    if (!r) return null;
    by ??= r;
  }
  for (const x of f.files) {
    if (x.op === 'read') continue;
    if (x.path && where(x.path, ctx.cwd, 'inside') === 'yes') continue;
    const one: Facts = { ...f, parts: [], files: [x], webs: [] };
    const r = x.path ? first((t) => t.kind === 'file' && targetMatch(t, one, ctx, 'all') === 'yes') : null;
    if (!r) return null;
    by ??= r;
  }
  return by;
}

/**
 * What the rules say of what an agent is about to do (one tool call may be several calls: a command and the files it
 * writes): the strictest. A rule that only maybe applies asks (it says so: `unsure`). Allow holds only when every call
 * is covered by an Allow rule (`covers`).
 */
export function judge(rules: Rule[], calls: RuleCall[], ctx: MatchCtx): RuleVerdict {
  let best: RuleVerdict = { action: null };
  const allows = rules.filter((r) => r.action === 'allow');
  let allowedAll = calls.length > 0 && allows.length > 0;
  let allowRule: Rule | undefined;
  let allowWhy: string | undefined;
  for (const call of calls) {
    const f = factsOf(call, ctx.cwd);
    for (const r of rules) {
      if (r.action === 'allow') continue;
      const m = ruleMatch(r, f, ctx);
      if (m === 'no') continue;
      const action: RuleAction = r.action === 'block' && m === 'yes' ? 'block' : 'ask';
      const unsure = m === 'maybe';
      const better = !best.action || SEVERITY[action] > SEVERITY[best.action] || (action === best.action && best.unsure && !unsure);
      if (better) best = { action, rule: refOf(r), why: callText(call), ...(unsure ? { unsure: true } : {}) };
    }
    if (allowedAll) {
      const r = covers(allows, f, ctx);
      if (!r) allowedAll = false;
      else {
        allowRule ??= r;
        allowWhy ??= callText(call);
      }
    }
  }
  if (best.action) return best;
  if (allowedAll && allowRule) return { action: 'allow', rule: refOf(allowRule), why: allowWhy };
  return { action: null };
}

/** The verdict for a session's call, from every layer that reaches it. */
export function verdictFor(db: DB, key: string | undefined, calls: RuleCall[], cwd: string, extra: Rule[] = []): RuleVerdict {
  if (!calls.length) return { action: null };
  const rules = [...rulesOf(db, layersOf(db, key, cwd)), ...extra];
  if (!rules.length) return { action: null };
  return judge(rules, calls, { cwd, made: key ? (app, id) => madeHere(db, key, app, id) : undefined });
}

/**
 * verdictFor, never failing open: a check that throws (a bug, a broken rule) asks when any rule reaches the session,
 * and says nothing only when there are no rules.
 */
export function safeVerdict(db: DB, key: string | undefined, calls: RuleCall[], cwd: string): RuleVerdict {
  try {
    return verdictFor(db, key, calls, cwd);
  } catch (e) {
    console.warn(`[rules] the check failed: ${(e as Error).message}`);
    let any = true;
    try {
      any = rulesOf(db, layersOf(db, key, cwd)).length > 0;
    } catch {}
    if (!any || !calls.length) return { action: null };
    return { action: 'ask', unsure: true, why: callText(calls[0]), rule: { id: '', words: 'Hydor could not check this step against your rules', layer: 'everyone', action: 'ask' } };
  }
}

/** Whether a card's answer lets its step go ahead (Allow, Allow for this session, Always allow…), not a refusal. */
export function allowsStep(card: { options: { id: string; style?: string }[] }, decision: string): boolean {
  if (/^(deny|decline|cancel|reject|answer|skip|no)/i.test(decision)) return false;
  const o = card.options.find((x) => x.id === decision);
  return !!o && o.style !== 'danger' && (o.style === 'primary' || /^(allow|accept|amend|always|grant|proceed|approve|yes)/i.test(decision));
}

/** A connected app's tools that a rule reaching the session blocks or asks about: refused should Hydor be out of reach. */
export function ruledTools(db: DB, key: string, cwd: string, app: string, tools: string[]): string[] {
  try {
    const out = new Set<string>();
    for (const r of rulesOf(db, layersOf(db, key, cwd)))
      if (r.action !== 'allow')
        for (const t of r.targets)
          if (t.kind === 'tool' && (!t.app || t.app === '*' || wordMatch(t.app, app.toLowerCase(), true))) for (const n of tools) if (t.tools.some((p) => wordMatch(p, n, true))) out.add(n);
    return [...out];
  } catch {
    return [...tools];
  }
}

// ---- the session's line ---------------------------------------------------------------------------------------

export type { RuleNote } from '../../shared/rules.ts';

const recent = new Map<string, number>();

/** A quiet line in the session naming the rule that blocked or asked; the same within a few seconds only once. */
export function noteVerdict(db: DB, key: string | undefined, v: RuleVerdict, o: { via?: string; anchor?: string } = {}) {
  if (!key || !v.rule || (v.action !== 'block' && v.action !== 'ask')) return;
  const sig = `${key}\0${v.rule.id}\0${v.action}\0${v.why ?? ''}`;
  const now = Date.now();
  if ((recent.get(sig) ?? 0) > now - 15_000) return;
  recent.set(sig, now);
  if (recent.size > 500) for (const [k, at] of recent) if (at < now - 15_000) recent.delete(k);
  const data: RuleNote = { action: v.action, rule: v.rule, call: (v.why ?? '').slice(0, 400), ...(v.unsure ? { unsure: true } : {}), ...(o.via ? { via: o.via } : {}) };
  try {
    addNote(db, { key, kind: 'rule', anchor: o.anchor, data });
  } catch {}
}

export { blockedText, declinedText } from './text.ts';

// ---- made in this session -------------------------------------------------------------------------------------

const MAKERS = new Set(['create', 'upload', 'new', 'add', 'insert', 'copy', 'make', 'duplicate', 'draft']);

/** Ids an app's tool returned when it made something (create_file, upload…): "only what this session made". */
export function noteMade(db: DB, key: string, app: string, tool: string, result: unknown) {
  rulesTables(db);
  const verbs = tool.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().split(/[_.\-\s]+/);
  if (!verbs.some((w) => MAKERS.has(w))) return;
  const ids = new Set<string>();
  const walk = (v: unknown, depth: number) => {
    if (depth > 6 || ids.size > 50 || !v) return;
    if (Array.isArray(v)) return v.slice(0, 50).forEach((x) => walk(x, depth + 1));
    if (typeof v === 'string') {
      // A tool's answer is often JSON written as text.
      const s = v.trim();
      if ((s.startsWith('{') || s.startsWith('[')) && s.length < 200_000) {
        try {
          walk(JSON.parse(s), depth + 1);
        } catch {}
      }
      return;
    }
    if (typeof v !== 'object') return;
    for (const id of idsOf(v as Record<string, unknown>)) ids.add(id);
    for (const x of Object.values(v as Record<string, unknown>)) if (x && typeof x === 'object') walk(x, depth + 1);
    const text = (v as { text?: unknown }).text;
    if (typeof text === 'string') walk(text, depth + 1);
  };
  walk(result, 0);
  const now = Date.now();
  const put = db.prepare('insert or ignore into rule_made (key, app, id, at) values (?, ?, ?, ?)');
  for (const id of ids) put.run(key, app.toLowerCase(), id, now);
}

export function madeHere(db: DB, key: string, app: string, id: string): boolean {
  rulesTables(db);
  return !!db.prepare('select 1 from rule_made where key = ? and app = ? and id = ?').get(key, app.toLowerCase(), id);
}

// ---- the offer after three approvals --------------------------------------------------------------------------

/** After this many approvals of the same kind of call, its card offers to make it a rule. */
export const OFFER_AFTER = 3;

const HOME = os.homedir();
const short = (p: string) => (p.startsWith(`${HOME}/`) ? `~${p.slice(HOME.length)}` : p);

/** The kind of call an approval was for, and the Allow rule that would cover that kind; null when none fits. */
export function kindOf(calls: RuleCall[], cwd: string): Omit<RuleOffer, 'times'> | null {
  for (const c of calls) {
    if (c.kind === 'command') {
      const f = factsOf(c, cwd);
      if (f.opaque || f.risk) return null;
      const part = f.parts.find((p) => !p.safe && !p.inline);
      if (!part) continue;
      const key = keyOf(part.argv ?? part.raw);
      const [program, ...sub] = key.split(' ');
      if (!program || /[\\/]/.test(program)) return null;
      return { kind: `cmd:${key}`, words: `Allow ${key}`, targets: [{ kind: 'command', program, ...(sub.length ? { sub } : {}) }] };
    }
    if (c.kind === 'tool') return { kind: `tool:${c.app}:${c.tool}`, words: `Allow ${c.app}: ${c.tool}`, targets: [{ kind: 'tool', app: c.app, tools: [c.tool] }] };
    if (c.kind === 'web') {
      let host = '';
      try {
        host = domainOf(new URL(c.url).hostname);
      } catch {
        return null;
      }
      return { kind: `web:${c.send ? 'send' : 'fetch'}:${host}`, words: `Allow ${c.send ? 'sending to' : 'fetching from'} ${host}`, targets: [{ kind: 'web', domains: [host], how: c.send ? 'send' : 'fetch' }] };
    }
    if (c.kind === 'file' && c.path) {
      const abs = path.resolve(c.cwd || cwd, c.path);
      if (isSecret(abs)) return null;
      const dir = path.dirname(abs);
      const op = c.op === 'read' ? 'read' : 'write';
      return { kind: `file:${op}:${dir}`, words: `Allow ${op === 'read' ? 'reading' : 'changing'} files in ${short(dir)}`, targets: [{ kind: 'file', ops: [op], paths: [`${dir}/**`] }] };
    }
  }
  return null;
}

/** The person allowed a call: counted by its kind. */
export function countApproval(db: DB, calls: RuleCall[], cwd: string) {
  rulesTables(db);
  const k = kindOf(calls, cwd);
  if (!k) return;
  db.prepare('insert into rule_counts (kind, times, at) values (?, 1, ?) on conflict(kind) do update set times = times + 1, at = excluded.at').run(k.kind, Date.now());
}

/** The offer for an approval card: after three approvals of its kind, unless dismissed or a rule covers it already. */
export function offerFor(db: DB, key: string | undefined, calls: RuleCall[], cwd: string): RuleOffer | null {
  rulesTables(db);
  const k = kindOf(calls, cwd);
  if (!k) return null;
  const r = db.prepare('select times, dismissed from rule_counts where kind = ?').get(k.kind) as { times: number; dismissed: number } | undefined;
  if (!r || r.dismissed || r.times < OFFER_AFTER) return null;
  // A rule says something of this kind already (one that blocks or asks is not overridden by an offer).
  if (verdictFor(db, key, calls, cwd).action) return null;
  return { ...k, times: r.times };
}

export function dismissOffer(db: DB, kind: string) {
  rulesTables(db);
  db.prepare('insert into rule_counts (kind, times, at, dismissed) values (?, 0, ?, 1) on conflict(kind) do update set dismissed = 1').run(kind, Date.now());
}

/** Rules with these targets, for checking a draft before it is saved. */
export const draftRule = (action: RuleAction, targets: RuleTarget[], words = ''): Rule => ({ id: 'draft', layer: 'session', scope: '', action, words, targets, on: true, createdAt: 0, updatedAt: 0 });
