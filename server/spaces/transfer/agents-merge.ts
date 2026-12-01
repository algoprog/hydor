// What to make, change or take away when the agents of a project are kept in step between two machines: from what each side
// has now, the pairs (which agent here is which there) and what each was when the two were last in step (the base, one per
// side: a side that does not know a setting keeps its own idea of it, and that is not a change). Pure: no files, no network,
// no clock. The hub (hub.ts) asks both sides for their agents, calls mergeAgents, has each side carry out its part, and
// settles the pairs with what happened.
//
// What an agent of one machine names of others of that machine (`canAsk`) is compared in words both sides share: a built-in
// by its id (the same everywhere), an agent of a pair as that pair; any other belongs to its machine, is left out of the
// comparing and kept as it is there. What runs it (the program, which of them and its model) is one thing: half of one
// side's choice with half of the other's would be a model the program does not have.
import { createHash } from 'node:crypto';
import type { SyncAgent } from '../../../shared/transfer.ts';

export type Def = Record<string, unknown>;
export type Side = 'a' | 'b';

/** JSON with every object's keys in order and what is not set left out: the same value comes out the same. */
export function stable(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
    .join(',')}}`;
}

/** What an agent is, in 32 characters: a machine changes or drops it only while it still is what the hub saw. */
export const defHash = (def: Def): string => createHash('sha256').update(stable(def)).digest('hex').slice(0, 32);

const same = (x: unknown, y: unknown) => stable(x ?? null) === stable(y ?? null);

/** An agent here and the one that is the same there. A null side: the agent is left alone (it was dropped there and had to stay here). */
export interface AgentPair {
  a: string | null;
  b: string | null;
  /** What each was when the two were last in step, as `shared` words (null: they never were). */
  defA: Def | null;
  defB: Def | null;
  /** Gone on one side, and its removal on the other is held: until it is back there, or Sync anyway. */
  held?: true;
}

/** The agents of the project on one machine, and what it says of its others. */
export interface AgentsSide {
  agents: SyncAgent[];
  /** How many agents of the person's own it has in all. */
  inAll: number;
  /** Those of them that are not the project's; `everywhere`: they work in every project. */
  elsewhere: { id: string; everywhere?: true }[];
}

export interface AgentSave {
  side: Side;
  /** Its place in the plan's pairs. */
  pair: number;
  /** The agent to change; none: it is made. */
  id?: string;
  /** The agent it is of, on the other side (what is made is told by it). */
  key: string;
  name: string;
  def: Def;
  /** defHash of what the side has now: else it changed meanwhile and is looked at again. */
  expect?: string;
}

export interface AgentDrop {
  side: Side;
  pair: number;
  id: string;
  name: string;
  expect: string;
  /** It was deleted on the other side; false: it only left the project there, so it is never deleted here. */
  deleted: boolean;
}

interface Planned {
  /** As it was kept; null: found this round. */
  was: AgentPair | null;
  /** The agents as listed now. */
  a?: SyncAgent;
  b?: SyncAgent;
  /** How it is kept when there is nothing to do, or all of it worked (a null `next` is dropped from the pairs). */
  next: AgentPair | null;
  /** It was deleted and made again on that side: what it is there now is new, and the other's is as it was in `base`, or changed. */
  anew?: { side: Side; base: Def };
}

export interface AgentsPlan {
  pairs: Planned[];
  saves: AgentSave[];
  drops: AgentDrop[];
  /** Removals held, by the side they would be on. */
  held: { side: Side; count: number; of: number }[];
  /** One of the machines has none of the agents it had: it lost them. */
  lost: boolean;
  refs: Refs;
}

/** Which agent here is which there, of the pairs both sides list now, and those that wait for theirs. */
export interface Refs {
  toB: Map<string, string>;
  toA: Map<string, string>;
  builtin(id: string): boolean;
  /** Agents listed on a side that have no agent on the other yet: what names them waits for the next round. */
  waiting: { a: Set<string>; b: Set<string> };
}

/** An agent's id as both sides know it: a built-in's, or its pair's; null: it belongs to its machine alone. */
export function tokenOf(side: Side, id: string, refs: Refs): string | null {
  if (refs.builtin(id)) return `built-in:${id}`;
  if (side === 'a') return refs.toB.has(id) ? `pair:${id}` : null;
  const a = refs.toA.get(id);
  return a === undefined ? null : `pair:${a}`;
}

/** The id of a token on a side; null: that side has none. */
export function idOf(side: Side, token: string, refs: Refs): string | null {
  if (token.startsWith('built-in:')) return token.slice('built-in:'.length);
  if (!token.startsWith('pair:')) return null;
  const a = token.slice('pair:'.length);
  return side === 'a' ? (refs.toB.has(a) ? a : null) : (refs.toB.get(a) ?? null);
}

/** One field for the three that go together. */
const PROGRAM = '~program';
const asked = (def: Def): string[] => (Array.isArray(def.canAsk) ? def.canAsk.filter((x): x is string => typeof x === 'string') : []);

/** An agent as both sides can compare it. */
export function neutral(def: Def, side: Side, refs: Refs): Def {
  const { canAsk: _c, agent, acpAgent, model, ...rest } = def;
  const out: Def = { ...rest };
  if (agent !== undefined || acpAgent !== undefined || model !== undefined) out[PROGRAM] = { agent, acpAgent, model };
  const ask = [...new Set(asked(def).flatMap((id) => tokenOf(side, id, refs) ?? []))].sort();
  if (ask.length) out.canAsk = ask;
  return out;
}

/** A side's agent with some fields as the other side has them; what is its machine's own (agents it may ask there) stays. */
function withFields(def: Def, side: Side, set: Map<string, unknown>, refs: Refs): Def {
  const out: Def = { ...def };
  for (const [f, v] of set) {
    if (f === PROGRAM) {
      const p = (v ?? {}) as Def;
      for (const k of ['agent', 'acpAgent', 'model']) {
        if (p[k] === undefined) delete out[k];
        else out[k] = p[k];
      }
    } else if (f === 'canAsk') {
      const own = asked(def).filter((id) => tokenOf(side, id, refs) === null);
      const now = [...((v as string[] | undefined) ?? []).flatMap((t) => idOf(side, t, refs) ?? []), ...own];
      if (now.length) out.canAsk = now;
      else delete out.canAsk;
    } else if (v === undefined) delete out[f];
    else out[f] = v;
  }
  return out;
}

/** An agent to be made on the other side: what it may ask there is what both have. */
const madeOf = (def: Def, from: Side, refs: Refs): Def => withFields({ ...def, canAsk: undefined }, from === 'a' ? 'b' : 'a', new Map([['canAsk', neutral(def, from, refs).canAsk]]), refs);

/** A base with the references that mean something now: an agent that has gone since is no change of the one that could ask it. */
function baseNow(def: Def | null, refs: Refs): Def | null {
  if (!def || !Array.isArray(def.canAsk)) return def;
  const { canAsk, ...rest } = def;
  const ask = (canAsk as unknown[]).filter((t): t is string => typeof t === 'string' && idOf('a', t, refs) !== null);
  return ask.length ? { ...rest, canAsk: ask } : rest;
}

const nameKey = (name: string) => name.normalize('NFC').trim().toLowerCase();
/** This many removals on a side pass without a word, whatever the share. */
const GUARD_MIN = 3;

/**
 * What to do on each side. `first`: the side that wins where the two differ and were never in step ('a' or 'b'; null, a link
 * from before: both stay as they are, and the next change on either goes over). `force`: Sync anyway, removals held go through.
 */
export function mergeAgents(a: AgentsSide, b: AgentsSide, base: AgentPair[] | null, o: { first: Side | null; builtin(id: string): boolean; force?: boolean }): AgentsPlan {
  const onA = new Map(a.agents.map((x) => [x.id, x]));
  const onB = new Map(b.agents.map((x) => [x.id, x]));
  const elseA = new Map(a.elsewhere.map((x) => [x.id, x]));
  const elseB = new Map(b.elsewhere.map((x) => [x.id, x]));
  const hasA = (id: string) => onA.has(id) || elseA.has(id);
  const hasB = (id: string) => onB.has(id) || elseB.has(id);

  // The pairs kept, each agent in one at most; one whose agents are both gone means nothing any more.
  const usedA = new Set<string>();
  const usedB = new Set<string>();
  const planned: Planned[] = [];
  /** Agents left alone by an earlier round: found again by an agent of their name that is new on the other side. */
  const alone: { was: AgentPair; a?: SyncAgent; b?: SyncAgent }[] = [];
  let paired = 0;
  for (const p of base ?? []) {
    if ((p.a !== null && usedA.has(p.a)) || (p.b !== null && usedB.has(p.b))) continue;
    if (!(p.a !== null && hasA(p.a)) && !(p.b !== null && hasB(p.b))) continue;
    if (p.a !== null) usedA.add(p.a);
    if (p.b !== null) usedB.add(p.b);
    const x = { was: p, ...(p.a !== null && onA.has(p.a) ? { a: onA.get(p.a)! } : {}), ...(p.b !== null && onB.has(p.b) ? { b: onB.get(p.b)! } : {}) };
    if (p.a === null || p.b === null) alone.push(x);
    else {
      paired++;
      planned.push({ ...x, next: p });
    }
  }

  // Agents without a pair: one of the same name on the other side becomes it, one that is the same in all before another.
  const freeA = a.agents.filter((x) => !usedA.has(x.id));
  const freeB = b.agents.filter((x) => !usedB.has(x.id));
  const none: Refs = { toB: new Map(), toA: new Map(), builtin: o.builtin, waiting: { a: new Set(), b: new Set() } };
  const alike = (x: SyncAgent, y: SyncAgent) => same(neutral(x.def, 'a', none), neutral(y.def, 'b', none));
  const match = (x: SyncAgent, y: SyncAgent, was: AgentPair | null) => planned.push({ was, a: x, b: y, next: null });
  for (const exact of [true, false])
    for (const x of [...freeA]) {
      const i = freeB.findIndex((y) => nameKey(y.name) === nameKey(x.name) && (!exact || alike(x, y)));
      if (i < 0) continue;
      match(x, freeB[i], null);
      freeA.splice(freeA.indexOf(x), 1);
      freeB.splice(i, 1);
    }
  // One deleted and made again on a side under its name is the same agent still.
  planned.forEach((p, i) => {
    if (!p.was || (p.a && p.b) || (!p.a && !p.b)) return;
    const gone: Side = p.a ? 'b' : 'a';
    if (gone === 'b' ? hasB(p.was.b!) : hasA(p.was.a!)) return;
    const stays = (p.a ?? p.b)!;
    const list = gone === 'b' ? freeB : freeA;
    const n = list.findIndex((y) => nameKey(y.name) === nameKey(stays.name));
    if (n < 0) return;
    const now = list.splice(n, 1)[0];
    const [x, y] = gone === 'b' ? [stays, now] : [now, stays];
    planned[i] = { was: { a: x.id, b: y.id, defA: null, defB: null }, a: x, b: y, next: null, ...(p.was.defA && p.was.defB ? { anew: { side: gone, base: (gone === 'b' ? p.was.defA : p.was.defB)! } } : {}) };
  });
  for (const p of alone) {
    const x = p.a ?? p.b;
    const list = p.a ? freeB : freeA;
    const i = x ? list.findIndex((y) => nameKey(y.name) === nameKey(x.name)) : -1;
    if (x && i >= 0) {
      match(p.a ?? list[i], p.b ?? list[i], null);
      list.splice(i, 1);
    } else planned.push({ ...p, next: p.was });
  }

  // References are by the pairs both sides list now; agents still to be made wait for the next round.
  const refs: Refs = { ...none, waiting: { a: new Set(freeA.map((x) => x.id)), b: new Set(freeB.map((x) => x.id)) } };
  for (const p of planned) {
    if (!p.a || !p.b) continue;
    refs.toB.set(p.a.id, p.b.id);
    refs.toA.set(p.b.id, p.a.id);
  }

  // A side with no agent of its own left at all, where there were some, lost them: nothing is removed or made because of it.
  const lost = { a: !o.force && a.inAll === 0 && usedA.size > 0, b: !o.force && b.inAll === 0 && usedB.size > 0 };
  const plan: AgentsPlan = { pairs: planned, saves: [], drops: [], held: [], lost: lost.a || lost.b, refs };
  const heldCount = { a: 0, b: 0 };

  planned.forEach((p, i) => {
    if (p.was && (p.was.a === null || p.was.b === null)) return; // left alone
    if (p.a && p.b) return mergePair(plan, p, i, o.first);
    const gone: Side = p.a ? 'b' : 'a';
    const stays = p.a ?? p.b;
    // Neither lists it: one that works everywhere now may come back to the project; a pair is kept while both exist.
    if (!stays) {
      if (!hasA(p.was!.a!) || !hasB(p.was!.b!)) p.next = null;
      return;
    }
    const side: Side = gone === 'b' ? 'a' : 'b';
    const there = gone === 'b' ? elseB.get(p.was!.b!) : elseA.get(p.was!.a!);
    // It works in every project of that machine (it was the one sessions start as, or no longer keeps to this project): not gone.
    if (there?.everywhere) return;
    const before = baseNow(side === 'a' ? p.was!.defA : p.was!.defB, refs);
    const changed = !before || !same(neutral(stays.def, side, refs), before);
    if (there && changed) {
      // It left the project there and changed here: left alone here.
      p.next = { a: side === 'a' ? stays.id : null, b: side === 'b' ? stays.id : null, defA: null, defB: null };
      return;
    }
    if (!o.force && (p.was!.held || (lost[gone] && !there))) {
      p.next = { ...p.was!, held: true };
      heldCount[side]++;
      return;
    }
    if (!there && changed) {
      plan.saves.push({ side: gone, pair: i, key: stays.id, name: stays.name, def: madeOf(stays.def, side, refs) });
      return;
    }
    p.next = null;
    plan.drops.push({ side, pair: i, id: stays.id, name: stays.name, expect: defHash(stays.def), deleted: !there });
  });

  // What one side alone has is made on the other.
  for (const [side, list] of [['a', freeA], ['b', freeB]] as const) {
    const to: Side = side === 'a' ? 'b' : 'a';
    if (lost[to]) continue;
    for (const x of list) {
      planned.push({ was: null, ...(side === 'a' ? { a: x } : { b: x }), next: null });
      plan.saves.push({ side: to, pair: planned.length - 1, key: x.id, name: x.name, def: madeOf(x.def, side, refs) });
    }
  }

  // Many removals at once, most of what there is: held, as files are.
  for (const side of ['a', 'b'] as const) {
    const mine = plan.drops.filter((x) => x.side === side);
    if (!o.force && mine.length > GUARD_MIN && mine.length > paired / 2) {
      for (const x of mine) planned[x.pair].next = { ...planned[x.pair].was!, held: true };
      heldCount[side] += mine.length;
      plan.drops = plan.drops.filter((x) => x.side !== side);
    }
    if (heldCount[side]) plan.held.push({ side, count: heldCount[side], of: paired });
  }
  return plan;
}

/** Both sides have it: field by field, what changed on one side goes to the other. */
function mergePair(plan: AgentsPlan, p: Planned, i: number, first: Side | null) {
  const { refs } = plan;
  const na = neutral(p.a!.def, 'a', refs);
  const nb = neutral(p.b!.def, 'b', refs);
  const baseA = baseNow(p.was?.defA ?? null, refs);
  const baseB = baseNow(p.was?.defB ?? null, refs);
  const toA = new Map<string, unknown>();
  const toB = new Map<string, unknown>();
  for (const f of new Set([...Object.keys(na), ...Object.keys(nb)])) {
    const [va, vb] = [na[f], nb[f]];
    if (same(va, vb)) continue;
    if (p.anew && va !== undefined && vb !== undefined) {
      const other = baseNow(p.anew.base, refs)!;
      // Made anew here: the keeper's. There: it wins unless the one here changed since.
      if (p.anew.side === 'a' || !same(va, other[f])) toB.set(f, va);
      else toA.set(f, vb);
    } else if (baseA && baseB) {
      const changedA = !same(va, baseA[f]);
      const changedB = !same(vb, baseB[f]);
      // Both changed it: the keeper's. Neither: each keeps its own.
      if (changedA) toB.set(f, va);
      else if (changedB) toA.set(f, vb);
    } else if (first !== null || p.anew) {
      // Never in step: what one side alone has goes to the other, else the side the project was sent from.
      if (va === undefined || (vb !== undefined && first === 'b')) toA.set(f, vb);
      else toB.set(f, va);
    }
  }
  p.next = { a: p.a!.id, b: p.b!.id, defA: na, defB: nb };
  if (toA.size) plan.saves.push({ side: 'a', pair: i, id: p.a!.id, key: p.b!.id, name: p.a!.name, def: withFields(p.a!.def, 'a', toA, refs), expect: defHash(p.a!.def) });
  if (toB.size) plan.saves.push({ side: 'b', pair: i, id: p.b!.id, key: p.a!.id, name: p.b!.name, def: withFields(p.b!.def, 'b', toB, refs), expect: defHash(p.b!.def) });
}

/** What came of the plan: aligned with its saves (the agent's id and what it is there now) and its drops. */
export interface AgentsOutcome {
  saves: ({ ok: true; id: string; def: Def } | { ok: false })[];
  drops: ('dropped' | 'kept' | 'failed')[];
}

/** The pairs the next round starts from. What did not work keeps the pair as it was, so it is tried again. */
export function settleAgents(plan: AgentsPlan, outcome: AgentsOutcome): AgentPair[] {
  const out: AgentPair[] = [];
  plan.pairs.forEach((p, i) => {
    const saves = plan.saves.map((s, n) => ({ s, r: outcome.saves[n] })).filter((x) => x.s.pair === i);
    const drop = plan.drops.findIndex((x) => x.pair === i);
    if (drop >= 0) {
      const how = outcome.drops[drop];
      const x = plan.drops[drop];
      if (how === 'kept') out.push({ a: x.side === 'a' ? x.id : null, b: x.side === 'b' ? x.id : null, defA: null, defB: null });
      else if (how !== 'dropped') out.push(p.was!);
      return;
    }
    if (!saves.length) {
      if (p.next) out.push(p.next);
      return;
    }
    if (saves.some((x) => !x.r?.ok)) {
      // One that was found by its name is a pair all the same; one that could not be made is none.
      if (p.was) out.push(p.was);
      else if (p.a && p.b) out.push({ a: p.a.id, b: p.b.id, defA: null, defB: null });
      return;
    }
    const of = (side: Side): { id: string; def: Def } => {
      const x = saves.find((y) => y.s.side === side)?.r;
      if (x?.ok) return { id: x.id, def: x.def };
      const seen = side === 'a' ? p.a! : p.b!;
      return { id: seen.id, def: seen.def };
    };
    const [x, y] = [of('a'), of('b')];
    out.push({ a: x.id, b: y.id, defA: neutral(x.def, 'a', plan.refs), defB: neutral(y.def, 'b', plan.refs) });
  });
  return out;
}

/** Pairs as a database has them: those that are not pairs are left out. */
export function pairsOf(v: unknown): AgentPair[] | null {
  if (!Array.isArray(v)) return null;
  const id = (x: unknown) => x === null || (typeof x === 'string' && !!x);
  const def = (x: unknown): Def | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Def) : null);
  return v
    .filter((p) => p && typeof p === 'object' && id(p.a) && id(p.b) && (p.a !== null || p.b !== null))
    .map((p) => ({ a: p.a, b: p.b, defA: def(p.defA), defB: def(p.defB), ...(p.held === true ? { held: true as const } : {}) }));
}
