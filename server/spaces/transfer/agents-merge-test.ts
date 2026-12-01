// Script tests for what agents are made, changed and taken away when a project is kept in step: pairing (by name, by what they
// are, again after one was deleted and made anew), field by field with a base per side, who wins, references to other agents,
// removals (dropped, kept, left alone, held, made again), a machine that lost its agents, and what is settled when a part did
// not work, a machine restarted mid-round, or the other side does not know a setting. Pure: build and run anywhere:
//   OUTDIR=dist/dev-hub node scripts/build-server.mjs server/spaces/transfer/agents-merge-test.ts && node dist/dev-hub/agents-merge-test.js
import assert from 'node:assert/strict';
import type { SyncAgent } from '../../../shared/transfer.ts';
import { defHash, mergeAgents, neutral, pairsOf, settleAgents, stable, tokenOf, type AgentPair, type AgentsOutcome, type AgentsPlan, type AgentsSide, type Def } from './agents-merge.ts';

let passed = 0;
function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}`);
    throw e;
  }
}

const builtin = (id: string) => id === 'general' || id === 'researcher';
const ag = (id: string, name: string, def: Def = {}): SyncAgent => ({ id, name, def: { name, icon: 'bot', description: '', instructions: 'do', folder: 'task', ...def } });
const side = (agents: SyncAgent[], o: Partial<AgentsSide> = {}): AgentsSide => ({ agents, inAll: agents.length + (o.elsewhere?.length ?? 0), elsewhere: [], ...o });
const merge = (a: AgentsSide, b: AgentsSide, base: AgentPair[] | null, o: { first?: 'a' | 'b' | null; force?: boolean } = {}) => mergeAgents(a, b, base, { first: o.first === undefined ? 'a' : o.first, builtin, force: o.force });

/** A machine's own store of agents, to carry a plan out on: what it makes gets ids of its own. */
class Store {
  list: SyncAgent[];
  n = 0;
  constructor(
    private tag: string,
    list: SyncAgent[] = [],
  ) {
    this.list = list;
  }
  side(): AgentsSide {
    return side(this.list);
  }
  get(name: string) {
    return this.list.find((x) => x.name === name)!;
  }
  set(name: string, def: Def) {
    const x = this.get(name);
    x.def = { ...x.def, ...def };
    for (const k of Object.keys(def)) if (def[k] === undefined) delete x.def[k];
    if (typeof def.name === 'string') x.name = def.name;
  }
  remove(name: string) {
    const gone = this.get(name).id;
    this.list = this.list.filter((x) => x.name !== name);
    for (const x of this.list) {
      const ask = (x.def.canAsk as string[] | undefined)?.filter((y) => y !== gone);
      if (ask?.length) x.def = { ...x.def, canAsk: ask };
      else delete x.def.canAsk;
    }
  }
  /** Carries out the plan's part for this side. */
  carry(plan: AgentsPlan, s: 'a' | 'b', out: AgentsOutcome, fails: (name: string) => boolean = () => false) {
    plan.saves.forEach((x, i) => {
      if (x.side !== s) return;
      if (fails(x.name)) return void (out.saves[i] = { ok: false });
      const def = JSON.parse(JSON.stringify(x.def)) as Def;
      if (x.id) {
        const cur = this.list.find((y) => y.id === x.id)!;
        assert.equal(x.expect, defHash(cur.def), 'a change says what it expects to find');
        cur.def = def;
        cur.name = String(def.name);
        out.saves[i] = { ok: true, id: x.id, def };
      } else {
        const id = `${this.tag}${++this.n}`;
        this.list.push({ id, name: String(def.name), def });
        out.saves[i] = { ok: true, id, def };
      }
    });
    plan.drops.forEach((x, i) => {
      if (x.side !== s) return;
      this.remove(x.name);
      out.drops[i] = 'dropped';
    });
  }
}
const emptyOutcome = (plan: AgentsPlan): AgentsOutcome => ({ saves: plan.saves.map(() => ({ ok: false as const })), drops: plan.drops.map(() => 'failed' as const) });
/** One whole round between two stores; returns the next base and what the plan was. */
function round(A: Store, B: Store, base: AgentPair[] | null, o: { first?: 'a' | 'b' | null; force?: boolean } = {}) {
  const plan = merge(A.side(), B.side(), base, o);
  const out = emptyOutcome(plan);
  A.carry(plan, 'a', out);
  B.carry(plan, 'b', out);
  return { plan, base: settleAgents(plan, out) };
}
const idle = (A: Store, B: Store, base: AgentPair[] | null, o: { first?: 'a' | 'b' | null } = {}) => {
  const plan = merge(A.side(), B.side(), base, o);
  assert.deepEqual([plan.saves, plan.drops, plan.held], [[], [], []], 'nothing is left to do');
  return settleAgents(plan, emptyOutcome(plan));
};
/** Two stores already in step, with their base. */
function inStep(...agents: SyncAgent[]) {
  const A = new Store('A', agents);
  const B = new Store('B');
  let { base } = round(A, B, null);
  ({ base } = round(A, B, base)); // references
  return { A, B, base };
}

// ---- pairs

test('an agent one side alone has is made on the other, and the pair is kept with the id it got there', () => {
  const A = new Store('A', [ag('a1', 'Scout', { tier: 'best', tools: ['read'] })]);
  const B = new Store('B');
  const { plan, base } = round(A, B, null);
  assert.deepEqual(plan.saves.map((x) => [x.side, x.id, x.key, x.name]), [['b', undefined, 'a1', 'Scout']]);
  assert.deepEqual(B.list, [{ id: 'B1', name: 'Scout', def: A.list[0].def }]);
  assert.deepEqual(base.map((p) => [p.a, p.b]), [['a1', 'B1']]);
  idle(A, B, base);
  // And the other way.
  B.list.push(ag('b9', 'Writer'));
  const next = round(A, B, base);
  assert.equal(A.get('Writer').id, 'A1');
  idle(A, B, next.base);
});

test('agents without a pair: one of the same name becomes it (spaces and case aside), and nothing is made', () => {
  const plan = merge(side([ag('a1', 'Paper Scout')]), side([{ ...ag('b1', 'paper scout '), def: ag('b1', 'Paper Scout').def }]), null);
  assert.deepEqual([plan.saves, plan.drops], [[], []]);
  assert.deepEqual(settleAgents(plan, emptyOutcome(plan)).map((p) => [p.a, p.b]), [['a1', 'b1']]);
});

test('several of the same name: those that are the same in all become pairs first, the one left over is made', () => {
  const a = side([ag('a1', 'Bot', { instructions: 'one' }), ag('a2', 'Bot', { instructions: 'two' }), ag('a3', 'Bot', { instructions: 'three' })]);
  const b = side([ag('b2', 'Bot', { instructions: 'two' }), ag('b1', 'Bot', { instructions: 'one' })]);
  const plan = merge(a, b, null);
  assert.deepEqual(plan.saves.map((x) => [x.side, x.id, x.key]), [['b', undefined, 'a3']]);
  const out = emptyOutcome(plan);
  out.saves[0] = { ok: true, id: 'b3', def: plan.saves[0].def };
  assert.deepEqual(settleAgents(plan, out).map((p) => `${p.a}-${p.b}`).sort(), ['a1-b1', 'a2-b2', 'a3-b3']);
});

test('a machine that restarted before the pairs were kept: what was made there is found by its name, not made twice', () => {
  const A = new Store('A', [ag('a1', 'Scout'), ag('a2', 'Writer')]);
  const B = new Store('B');
  round(A, B, null); // the base is lost
  const plan = merge(A.side(), B.side(), null);
  assert.deepEqual([plan.saves, plan.drops], [[], []]);
  idle(A, B, settleAgents(plan, emptyOutcome(plan)));
});

test('a pair whose agents are both gone leaves the base', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout'));
  A.remove('Scout');
  B.remove('Scout');
  // (Others are left, so neither side looks as if it lost them all.)
  A.list.push(ag('a2', 'Writer'));
  const r = round(A, B, base);
  assert.deepEqual(r.base.map((p) => p.a), ['a2']);
});

test('a base from a database that is not one, or that names an agent twice, does no harm', () => {
  assert.equal(pairsOf('x'), null);
  assert.equal(pairsOf(null), null);
  assert.deepEqual(pairsOf([1, { a: null, b: null }, { a: 'x', b: 5 }, { a: 'a1', b: 'b1', defA: [], defB: { x: 1 }, held: true }]), [{ a: 'a1', b: 'b1', defA: null, defB: { x: 1 }, held: true }]);
  const pair: AgentPair = { a: 'a1', b: 'b1', defA: null, defB: null };
  const plan = merge(side([ag('a1', 'Scout')]), side([ag('b1', 'Scout')]), [pair, { ...pair }, { a: 'a1', b: 'b7', defA: null, defB: null }]);
  assert.deepEqual([plan.saves, plan.drops], [[], []]);
  assert.equal(settleAgents(plan, emptyOutcome(plan)).length, 1);
});

// ---- fields

test('field by field: changed on one side goes to the other, both ways at once; unchanged on both is nothing', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout', { tier: 'best' }));
  A.set('Scout', { instructions: 'from a', tier: undefined });
  B.set('Scout', { description: 'from b', budgetUsd: 5 });
  const r = round(A, B, base);
  assert.deepEqual(r.plan.saves.map((x) => x.side).sort(), ['a', 'b']);
  assert.deepEqual(A.get('Scout').def, B.get('Scout').def);
  assert.deepEqual(A.get('Scout').def, ag('a1', 'Scout', { instructions: 'from a', description: 'from b', budgetUsd: 5 }).def);
  idle(A, B, r.base);
});

test('changed on both: the keeper\'s wins, field by field', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout'));
  A.set('Scout', { instructions: 'a says' });
  B.set('Scout', { instructions: 'b says', description: 'only b' });
  const r = round(A, B, base);
  assert.equal(B.get('Scout').def.instructions, 'a says');
  assert.equal(A.get('Scout').def.instructions, 'a says');
  assert.equal(A.get('Scout').def.description, 'only b');
  idle(A, B, r.base);
});

test('a renamed agent stays the same agent, whichever side renamed it', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout'));
  B.set('Scout', { name: 'Ranger' });
  const r = round(A, B, base);
  assert.equal(A.get('Ranger').id, 'a1');
  assert.equal(A.list.length, 1);
  idle(A, B, r.base);
});

test('an empty list of what it may use is not "everything"', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout', { tools: [] }));
  assert.deepEqual(B.get('Scout').def.tools, []);
  A.set('Scout', { tools: undefined });
  const r = round(A, B, base);
  assert.equal('tools' in B.get('Scout').def, false);
  idle(A, B, r.base);
});

test('its program, which of them and its model go together', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout', { agent: 'claude', model: 'opus' }));
  A.set('Scout', { agent: 'codex', model: 'gpt' });
  B.set('Scout', { model: 'haiku' });
  const r = round(A, B, base);
  assert.deepEqual([A.get('Scout').def.agent, A.get('Scout').def.model], ['codex', 'gpt']);
  assert.deepEqual([B.get('Scout').def.agent, B.get('Scout').def.model], ['codex', 'gpt'], 'never claude with gpt, or codex with haiku');
  B.set('Scout', { agent: undefined, model: undefined });
  const n = round(A, B, r.base);
  assert.equal('agent' in A.get('Scout').def || 'model' in A.get('Scout').def, false);
  idle(A, B, n.base);
});

test('no base: fields that differ go by `first`, and what one side alone has goes to the other', () => {
  const both = () => [new Store('A', [ag('a1', 'Scout', { instructions: 'a', tier: 'best' })]), new Store('B', [ag('b1', 'Scout', { instructions: 'b', budgetUsd: 3 })])] as const;
  for (const [first, win] of [['a', 'a'], ['b', 'b']] as const) {
    const [A, B] = both();
    const r = round(A, B, null, { first });
    for (const S of [A, B]) assert.deepEqual([S.get('Scout').def.instructions, S.get('Scout').def.tier, S.get('Scout').def.budgetUsd], [win, 'best', 3], `first ${first}`);
    idle(A, B, r.base, { first });
  }
});

test('no base and no `first` (a link from before): both stay as they are, and the next change on either goes over', () => {
  const A = new Store('A', [ag('a1', 'Scout', { instructions: 'a', tier: 'best' })]);
  const B = new Store('B', [ag('b1', 'Scout', { instructions: 'b' })]);
  const r = round(A, B, null, { first: null });
  assert.deepEqual([r.plan.saves, A.get('Scout').def.instructions, B.get('Scout').def.instructions, 'tier' in B.get('Scout').def], [[], 'a', 'b', false]);
  let base = idle(A, B, r.base, { first: null });
  B.set('Scout', { description: 'changed on b' });
  ({ base } = round(A, B, base, { first: null }));
  assert.deepEqual([A.get('Scout').def.description, A.get('Scout').def.instructions, B.get('Scout').def.instructions], ['changed on b', 'a', 'b'], 'only that field');
  A.set('Scout', { instructions: 'a again' });
  ({ base } = round(A, B, base, { first: null }));
  assert.equal(B.get('Scout').def.instructions, 'a again');
  idle(A, B, base, { first: null });
});

test('a side that does not know a setting keeps saying so, and that is no change: it is not taken from the other', () => {
  // B is newer: it keeps `newThing`. A drops what it does not know when it saves.
  const A = new Store('A', [ag('a1', 'Scout')]);
  const B = new Store('B', [ag('b1', 'Scout', { newThing: { x: 1 } })]);
  const step = (base: AgentPair[] | null) => {
    const plan = merge(A.side(), B.side(), base);
    const out = emptyOutcome(plan);
    A.carry(plan, 'a', out);
    for (const x of A.list) delete x.def.newThing;
    plan.saves.forEach((s, i) => {
      const o = out.saves[i];
      if (s.side === 'a' && o.ok) o.def = A.list.find((x) => x.id === o.id)!.def;
    });
    B.carry(plan, 'b', out);
    return { plan, base: settleAgents(plan, out) };
  };
  let { base } = step(null);
  assert.deepEqual(B.get('Scout').def.newThing, { x: 1 });
  ({ base } = { base: idle(A, B, base) });
  A.set('Scout', { instructions: 'changed on a' });
  ({ base } = step(base));
  assert.deepEqual([B.get('Scout').def.instructions, B.get('Scout').def.newThing], ['changed on a', { x: 1 }], 'a change made on the older side leaves it');
  idle(A, B, base);
});

// ---- references

test('agents it may ask: built-ins are the same everywhere, a pair is the agent there, others stay their machine\'s own', () => {
  const A = new Store('A', [ag('a1', 'Lead', { canAsk: ['general', 'a2', 'only-on-a'] }), ag('a2', 'Helper')]);
  const B = new Store('B');
  const r1 = round(A, B, null);
  // The helper has no agent there yet in the round it is made in.
  assert.deepEqual(B.get('Lead').def.canAsk, ['general']);
  const r2 = round(A, B, r1.base);
  assert.deepEqual([...(B.get('Lead').def.canAsk as string[])].sort(), ['general', B.get('Helper').id].sort(), 'it goes over in the next round');
  assert.deepEqual(A.get('Lead').def.canAsk, ['general', 'a2', 'only-on-a'], 'and is as it was here');
  idle(A, B, r2.base);
  // Changed there: what is this machine's own stays.
  B.set('Lead', { canAsk: [B.get('Helper').id, 'only-on-b'] });
  const r3 = round(A, B, r2.base);
  assert.deepEqual([...(A.get('Lead').def.canAsk as string[])].sort(), ['a2', 'only-on-a']);
  assert.deepEqual(B.get('Lead').def.canAsk, [B.get('Helper').id, 'only-on-b']);
  idle(A, B, r3.base);
  // And one that may ask none any more.
  A.set('Lead', { canAsk: undefined });
  const r4 = round(A, B, r3.base);
  assert.deepEqual(B.get('Lead').def.canAsk, ['only-on-b']);
  idle(A, B, r4.base);
});

test('the order of the agents it may ask is no change', () => {
  const { A, B, base } = inStep(ag('a1', 'Lead', { canAsk: ['general', 'researcher'] }));
  A.set('Lead', { canAsk: ['researcher', 'general'] });
  idle(A, B, base);
});

test('an agent that was deleted is no change of the one that could ask it', () => {
  const { A, B, base } = inStep(ag('a1', 'Lead', { canAsk: ['a2', 'general'] }), ag('a2', 'Helper'));
  A.remove('Helper');
  const r = round(A, B, base);
  assert.deepEqual(r.plan.drops.map((x) => [x.side, x.name, x.deleted]), [['b', 'Helper', true]]);
  assert.deepEqual(B.get('Lead').def.canAsk, ['general']);
  idle(A, B, r.base);
});

test('two agents of an id of their own machine that happen to be the same are not one', () => {
  const refs = merge(side([ag('x', 'One')]), side([ag('x', 'Two')]), null).refs;
  assert.equal(tokenOf('a', 'x', refs), null);
  assert.equal(tokenOf('a', 'general', refs), 'built-in:general');
  assert.deepEqual(neutral({ canAsk: ['x', 'general'] }, 'b', refs).canAsk, ['built-in:general']);
});

// ---- gone on one side

test('deleted on one side: dropped on the other, whichever it is', () => {
  for (const which of ['A', 'B'] as const) {
    const { A, B, base } = inStep(ag('a1', 'Scout'), ag('a2', 'Writer'));
    (which === 'A' ? A : B).remove('Scout');
    const r = round(A, B, base);
    assert.deepEqual(r.plan.drops.map((x) => [x.side, x.name, x.deleted]), [[which === 'A' ? 'b' : 'a', 'Scout', true]]);
    assert.deepEqual([A.list.length, B.list.length, r.base.length], [1, 1, 1]);
    idle(A, B, r.base);
  }
});

test('deleted on one side and changed on the other since: it is made again on the side that lost it', () => {
  for (const which of ['A', 'B'] as const) {
    const { A, B, base } = inStep(ag('a1', 'Scout'), ag('a2', 'Writer', { canAsk: ['a1'] }));
    const [lost, kept] = which === 'A' ? [A, B] : [B, A];
    lost.remove('Scout');
    kept.set('Scout', { instructions: 'changed meanwhile' });
    const r = round(A, B, base);
    assert.deepEqual(r.plan.drops, []);
    assert.equal(lost.get('Scout').def.instructions, 'changed meanwhile');
    assert.deepEqual(r.base.map((p) => [p.a, p.b]).sort(), [[A.get('Scout').id, B.get('Scout').id], [A.get('Writer').id, B.get('Writer').id]].sort());
    // Who could ask it can again, in the next round.
    const r2 = round(A, B, r.base);
    assert.deepEqual([A.get('Writer').def.canAsk, B.get('Writer').def.canAsk], [[A.get('Scout').id], [B.get('Scout').id]], which);
    idle(A, B, r2.base);
  }
});

test('a pair that was never in step and is gone on one side is made again, not dropped', () => {
  const plan = merge(side([ag('a1', 'Scout'), ag('a2', 'W')]), side([ag('b2', 'W')]), [{ a: 'a1', b: 'b1', defA: null, defB: null }]);
  assert.deepEqual([plan.drops, plan.saves.filter((x) => x.name === 'Scout').map((x) => [x.side, x.id])], [[], [['b', undefined]]]);
});

test('deleted and made again under its name on one side: it is the same agent, what it is now goes over, the other\'s is not deleted', () => {
  for (const which of ['A', 'B'] as const) {
    const { A, B, base } = inStep(ag('a1', 'Scout', { description: 'old', tier: 'best' }), ag('a2', 'Writer'));
    const [again, other] = which === 'A' ? [A, B] : [B, A];
    const id = other.get('Scout').id;
    again.remove('Scout');
    again.list.push(ag('new', 'scout', { description: 'new' }));
    other.set('Scout', { instructions: 'changed meanwhile' });
    const r = round(A, B, base);
    assert.deepEqual(r.plan.drops, []);
    const [x, y] = [other.list.find((z) => z.id === id)!, again.list.find((z) => z.id === 'new')!];
    assert.deepEqual([x.def.description, x.def.tier, y.def.tier], ['new', 'best', 'best'], 'what one side alone has is kept');
    assert.equal(x.def.instructions, which === 'A' ? 'do' : 'changed meanwhile', 'changed on both: the keeper\'s');
    assert.deepEqual(x.def, y.def);
    assert.equal(again.list.length, 2);
    idle(A, B, r.base);
  }
});

test('it left the project there but still exists: taken out here only (never deleted), and left alone when it changed here', () => {
  const { A, base } = inStep(ag('a1', 'Scout'), ag('a2', 'Writer'));
  const b = side([ag('B2', 'Writer')], { elsewhere: [{ id: 'B1' }] });
  let plan = merge(A.side(), b, base);
  assert.deepEqual(plan.drops.map((x) => [x.side, x.id, x.deleted, x.expect]), [['a', 'a1', false, defHash(A.get('Scout').def)]]);
  assert.deepEqual(plan.saves, []);
  // The side kept it (it works only here): left alone from then on.
  let out = emptyOutcome(plan);
  out.drops[0] = 'kept';
  let next = settleAgents(plan, out);
  assert.deepEqual(next.find((p) => p.a === 'a1'), { a: 'a1', b: null, defA: null, defB: null });
  plan = merge(A.side(), b, next);
  assert.deepEqual([plan.saves, plan.drops, plan.held], [[], [], []]);
  // Changed here meanwhile: not even asked.
  A.set('Scout', { instructions: 'mine' });
  plan = merge(A.side(), b, base);
  assert.deepEqual([plan.drops, plan.saves], [[], []]);
  out = emptyOutcome(plan);
  next = settleAgents(plan, out);
  assert.deepEqual(next.find((p) => p.a === 'a1'), { a: 'a1', b: null, defA: null, defB: null });
});

test('it works everywhere there now (the project no longer starts as it, say): nothing is dropped, and the pair waits', () => {
  const { A, base } = inStep(ag('a1', 'Scout'), ag('a2', 'Writer'));
  const b = side([ag('B2', 'Writer')], { elsewhere: [{ id: 'B1', everywhere: true }] });
  const plan = merge(A.side(), b, base);
  assert.deepEqual([plan.saves, plan.drops, plan.held], [[], [], []]);
  const next = settleAgents(plan, emptyOutcome(plan));
  assert.deepEqual(next.find((p) => p.a === 'a1'), base.find((p) => p.a === 'a1'));
  // Neither lists it: kept while both exist.
  const none = merge(side([ag('a2', 'Writer')], { elsewhere: [{ id: 'a1', everywhere: true }] }), b, next);
  assert.ok(settleAgents(none, emptyOutcome(none)).some((p) => p.a === 'a1'));
  const gone = merge(side([ag('a2', 'Writer')]), b, next);
  assert.ok(!settleAgents(gone, emptyOutcome(gone)).some((p) => p.a === 'a1'));
});

test('kept there because it has schedules: left alone, until an agent of its name is made on the other side again', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout'), ag('a2', 'Writer'));
  A.remove('Scout');
  let plan = merge(A.side(), B.side(), base);
  const out = emptyOutcome(plan);
  out.drops[0] = 'kept';
  let next = settleAgents(plan, out);
  assert.deepEqual(next.find((p) => p.b === 'B1'), { a: null, b: 'B1', defA: null, defB: null });
  // Not made on the other side, however it changes here.
  B.set('Scout', { instructions: 'still at work' });
  plan = merge(A.side(), B.side(), next);
  assert.deepEqual([plan.saves, plan.drops], [[], []]);
  next = settleAgents(plan, emptyOutcome(plan));
  // Made again by hand on the other side: the two are one again, and no second one is made here.
  A.list.push(ag('a9', 'Scout', { instructions: 'anew' }));
  const r = round(A, B, next);
  assert.deepEqual([A.list.length, B.list.length], [2, 2]);
  assert.deepEqual(r.base.filter((p) => p.b === 'B1').map((p) => p.a), ['a9']);
  idle(A, B, r.base);
  // Gone here too: the pair goes.
  B.remove('Scout');
  const last = merge(side([ag('a2', 'Writer')]), B.side(), next);
  assert.ok(!settleAgents(last, emptyOutcome(last)).some((p) => p.b === 'B1'));
});

// ---- held

test('a side with no agent of its own at all lost them: nothing is dropped or made because of it, until Sync anyway', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout'), ag('a2', 'Writer'));
  B.list = [];
  let plan = merge(A.side(), B.side(), base);
  assert.deepEqual([plan.drops, plan.saves, plan.held, plan.lost], [[], [], [{ side: 'a', count: 2, of: 2 }], true]);
  assert.equal(merge(A.side(), B.side(), base, { force: true }).lost, false);
  let next = settleAgents(plan, emptyOutcome(plan));
  // It stays held when the person makes one anew there, or here: the rest did not come back.
  B.list = [ag('b9', 'Other')];
  A.list.push(ag('a3', 'Third'));
  plan = merge(A.side(), B.side(), next);
  assert.deepEqual(plan.drops, []);
  assert.deepEqual(plan.held, [{ side: 'a', count: 2, of: 2 }]);
  const out = emptyOutcome(plan);
  A.carry(plan, 'a', out);
  B.carry(plan, 'b', out);
  next = settleAgents(plan, out);
  assert.deepEqual([A.list.map((x) => x.name).sort(), B.list.map((x) => x.name).sort()], [['Other', 'Scout', 'Third', 'Writer'], ['Other', 'Third']]);
  // One of them made again by hand there is that one again.
  B.list.push(ag('b8', 'Scout', { instructions: 'from memory' }));
  const r = round(A, B, next);
  assert.deepEqual(r.plan.held, [{ side: 'a', count: 1, of: 4 }]);
  assert.equal(A.get('Scout').def.instructions, 'from memory');
  assert.equal(A.list.length, 4);
  // Sync anyway lets the rest go.
  const f = round(A, B, r.base, { force: true });
  assert.deepEqual(f.plan.drops.map((x) => x.name), ['Writer']);
  idle(A, B, f.base);
});

test('the keeper lost its agents: the other side keeps its own', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout'), ag('a2', 'Writer'));
  A.list = [];
  const plan = merge(A.side(), B.side(), base);
  assert.deepEqual([plan.drops, plan.saves, plan.held, plan.lost], [[], [], [{ side: 'b', count: 2, of: 2 }], true]);
});

test('a project that never had agents on one side is not one that lost them', () => {
  const plan = merge(side([ag('a1', 'Scout')]), side([]), []);
  assert.deepEqual([plan.saves.length, plan.lost], [1, false]);
});

test('more than 3 removals on a side that are over half of the pairs are held, and stay held; Sync anyway lets them through', () => {
  const seven = [1, 2, 3, 4, 5, 6, 7].map((i) => ag(`a${i}`, `Agent ${i}`));
  const { A, B, base } = inStep(...seven);
  for (const i of [1, 2, 3, 4]) B.remove(`Agent ${i}`);
  const plan = merge(A.side(), B.side(), base);
  assert.deepEqual([plan.drops, plan.held], [[], [{ side: 'a', count: 4, of: 7 }]]);
  const next = settleAgents(plan, emptyOutcome(plan));
  // Many more pairs since: the share is under half now, but they are held still.
  for (let i = 10; i < 20; i++) A.list.push(ag(`a${i}`, `Agent ${i}`));
  const r = round(A, B, next);
  assert.deepEqual([r.plan.drops, r.plan.held.map((h) => h.count)], [[], [4]]);
  const f = round(A, B, r.base, { force: true });
  assert.equal(f.plan.drops.length, 4);
  idle(A, B, f.base);
});

test('3 removals, or 4 that are not over half, pass', () => {
  for (const [n, gone] of [[3, 3], [8, 4]]) {
    const { A, B, base } = inStep(...Array.from({ length: n }, (_, i) => ag(`a${i}`, `Agent ${i}`)));
    for (let i = 0; i < gone; i++) B.remove(`Agent ${i}`);
    B.list.push(ag('bx', 'Extra'));
    const plan = merge(A.side(), B.side(), base);
    assert.deepEqual([plan.drops.length, plan.held], [gone, []], `${gone} of ${n}`);
  }
});

test('an agent that is back by itself is no longer held', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout'), ag('a2', 'Writer'));
  const had = B.list;
  B.list = [];
  const plan = merge(A.side(), B.side(), base);
  const next = settleAgents(plan, emptyOutcome(plan));
  B.list = had;
  A.set('Scout', { instructions: 'changed while it was away' });
  const r = round(A, B, next);
  assert.equal(B.get('Scout').def.instructions, 'changed while it was away');
  assert.ok(r.base.every((p) => !p.held));
  idle(A, B, r.base);
});

// ---- what did not work

test('a change that did not work keeps the pair as it was: it is tried again, and the other side\'s part is not undone', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout'));
  A.set('Scout', { instructions: 'from a' });
  B.set('Scout', { description: 'from b' });
  const plan = merge(A.side(), B.side(), base);
  const out = emptyOutcome(plan);
  A.carry(plan, 'a', out);
  B.carry(plan, 'b', out, () => true);
  const next = settleAgents(plan, out);
  assert.equal(A.get('Scout').def.description, 'from b');
  const r = round(A, B, next);
  assert.deepEqual(r.plan.saves.map((x) => x.side), ['b']);
  assert.deepEqual(A.get('Scout').def, B.get('Scout').def);
  idle(A, B, r.base);
});

test('one that could not be made is no pair: it is made the next time; a drop that failed is tried again', () => {
  const A = new Store('A', [ag('a1', 'Scout')]);
  const B = new Store('B');
  const plan = merge(A.side(), B.side(), null);
  assert.deepEqual(settleAgents(plan, emptyOutcome(plan)), []);
  const r = round(A, B, []);
  assert.equal(B.list.length, 1);
  A.remove('Scout');
  A.list.push(ag('a2', 'Writer'));
  const d = merge(A.side(), B.side(), r.base);
  const next = settleAgents(d, emptyOutcome(d));
  assert.ok(next.some((p) => p.b === 'B1' && p.a === 'a1'), 'the pair stays');
  assert.equal(merge(A.side(), B.side(), next).drops.length, 1);
});

test('one found by its name whose change failed is a pair all the same, never in step yet', () => {
  const A = new Store('A', [ag('a1', 'Scout', { instructions: 'a' })]);
  const B = new Store('B', [ag('b1', 'Scout', { instructions: 'b' })]);
  const plan = merge(A.side(), B.side(), null);
  const next = settleAgents(plan, emptyOutcome(plan));
  assert.deepEqual(next, [{ a: 'a1', b: 'b1', defA: null, defB: null }]);
  const r = round(A, B, next);
  assert.equal(B.get('Scout').def.instructions, 'a');
  idle(A, B, r.base);
});

test('done on a side whose answer was lost: the next round finds it the same', () => {
  const { A, B, base } = inStep(ag('a1', 'Scout'), ag('a2', 'Writer'));
  A.set('Scout', { instructions: 'new' });
  A.remove('Writer');
  A.list.push(ag('a3', 'Third'));
  round(A, B, base); // carried out, and its base lost
  const plan = merge(A.side(), B.side(), base);
  assert.deepEqual([plan.saves, plan.drops], [[], []]);
  idle(A, B, settleAgents(plan, emptyOutcome(plan)));
});

test('stable: keys in any order, what is not set left out', () => {
  assert.equal(stable({ b: 1, a: [{ d: undefined, c: 2 }] }), stable({ a: [{ c: 2 }], b: 1 }));
  assert.notEqual(stable({ a: [] }), stable({}));
  assert.equal(defHash({ a: 1, b: undefined }), defHash({ a: 1 }));
});

test('any changes on both sides, rounds that fail half way, answers and bases lost: it settles, the two are the same, and only what was deleted is gone', () => {
  let seed = 7;
  const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >>> 8) % n;
  let drops = 0;
  let remade = 0;
  for (let run = 0; run < 400; run++) {
    const A = new Store('A');
    const B = new Store('B');
    let base: AgentPair[] | null = null;
    let serial = 0;
    /** Agents nobody deleted: each must be there at the end, on both sides. */
    const alive = new Set<string>();
    const first = ([null, 'a', 'b'] as const)[rnd(3)];
    for (let step = 0; step < 8; step++) {
      for (const S of [A, B])
        for (let i = rnd(4); i > 0; i--) {
          const names = S.list.map((x) => x.name);
          const what = rnd(6);
          if (what < 2 || !names.length) {
            const name = `Agent ${serial++}`;
            S.list.push(ag(`${S === A ? 'x' : 'y'}${serial}`, name, { tag: serial }));
            alive.add(name);
          } else if (what < 5) {
            const x = S.get(names[rnd(names.length)]);
            S.set(x.name, rnd(4) ? { [['instructions', 'description', 'tier', 'model', 'agent', 'budgetUsd'][rnd(6)]]: `v${rnd(50)}` } : { canAsk: rnd(2) ? [S.list[rnd(S.list.length)].id, 'general'] : undefined });
          } else {
            const name = names[rnd(names.length)];
            S.remove(name);
            alive.delete(name);
          }
        }
      const plan = merge(A.side(), B.side(), base, { first, force: true });
      drops += plan.drops.length;
      remade += plan.saves.filter((x) => !x.id).length;
      const out = emptyOutcome(plan);
      const bad = rnd(4);
      if (bad === 0) {
        // The machine stops after one side did its part: no base is kept.
        if (rnd(2)) A.carry(plan, 'a', out);
        else B.carry(plan, 'b', out);
        continue;
      }
      A.carry(plan, 'a', out, () => bad === 1 && !rnd(2));
      if (bad === 2) continue; // B never heard, and what A answered is lost with the round
      B.carry(plan, 'b', out, () => bad === 1 && !rnd(2));
      base = settleAgents(plan, out);
      base = pairsOf(JSON.parse(JSON.stringify(base)));
    }
    for (let i = 0; i < 4; i++) ({ base } = round(A, B, base, { first, force: true }));
    idle(A, B, base, { first });
    const names = (S: Store) => S.list.map((x) => x.name).sort();
    assert.deepEqual(names(A), names(B), `run ${run}`);
    assert.equal(new Set(names(A)).size, A.list.length, 'none twice');
    for (const name of alive) assert.ok(A.list.some((x) => x.name === name), `run ${run}: ${name} was not deleted`);
    if (first !== null) {
      const { refs } = merge(A.side(), B.side(), base, { first });
      for (const x of A.list) assert.equal(stable(neutral(x.def, 'a', refs)), stable(neutral(B.get(x.name).def, 'b', refs)), `run ${run}: ${x.name}`);
    }
  }
  assert.ok(drops > 100 && remade > 1000, `exercised (${drops} dropped, ${remade} made)`);
});

console.log(`${passed} agents-merge tests passed`);
