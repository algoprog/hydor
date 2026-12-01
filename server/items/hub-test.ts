// Checks for the hub that keeps picked skills, plugins and connections in step between this machine and another (server/items/hub.ts),
// run as a script (no test framework), with two stand-in machines that keep their items in memory: what a round does for an item
// that is only here, only there, the same, changed on one side, changed on both, gone from one side or from both; what waits for a
// person and what failed; that nothing goes back and forth, that removal never spreads, that a kind that could not be read says
// nothing; picking and unpicking; the lists merged; and the routes over real HTTP to a stand-in machine.
//
//   OUTDIR=dist/dev node scripts/build-server.mjs server/items/hub-test.ts
//   HOME=/tmp/hydor-items-home DATA_DIR=/tmp/hydor-items-data node dist/dev/hub-test.js     (Run with HOME in a scratch folder)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { ITEM_KINDS, type ItemKind, type MachineItem } from '../../shared/machine-items.ts';
import type { MachineView, ServerEvent } from '../../shared/types.ts';
import { HttpError } from '../auth.ts';
import { config } from '../config.ts';
import { appTables } from '../connections/apps.ts';
import { vaultTables } from '../connections/vault.ts';
import { openDb } from '../db.ts';
import { signInTables } from '../mcpservers/signin.ts';
import { RemoteError, Unreachable, useTransferMachines, type MachinesFor } from '../spaces/transfer/endpoints.ts';
import { checkList, ItemsHub, itemsHub, phrase, type Seam, type Side } from './hub.ts';

const scratched = (p?: string) => !!p && [p, fs.existsSync(p) ? fs.realpathSync(p) : p].some((x) => x.startsWith(os.tmpdir() + path.sep) || x.startsWith(fs.realpathSync(os.tmpdir()) + path.sep));
if (!scratched(process.env.DATA_DIR) || !scratched(process.env.HOME)) {
  console.error('Run with DATA_DIR and HOME in scratch folders under the temporary folder, so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => unknown) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${(e as Error).stack?.split('\n').slice(0, 6).join('\n       ')}`);
  }
}

// ---- a machine in memory -----------------------------------------------------------------------------------------

interface Held {
  item: MachineItem;
  /** What is given of it: a text the other side keeps. */
  body: string;
}

/** A machine that lists, gives and takes as server/items/endpoint.ts does, with the refusals the real ones make, by what is set. */
class Fake implements Side {
  held = new Map<string, Held>();
  unread: ItemKind[] = [];
  down = false;
  /** Called with what each call did, in order. */
  calls: string[] = [];
  /** What a take answers instead, by `kind:id`: a status and words. */
  refuse = new Map<string, { status: number; words: string }>();
  /** Items that come out different from what was sent (a Git plugin updated to a newer commit): `kind:id` → the sig it has after. */
  becomes = new Map<string, string>();
  /** A take that takes this long (ms of real time). */
  slow = 0;
  constructor(
    public name: string,
    private clock: () => number,
  ) {}
  set(kind: ItemKind, id: string, sig: string, o: Partial<MachineItem> & { body?: string } = {}) {
    const { body, ...rest } = o;
    this.held.set(`${kind}:${id}`, { item: { kind, id, title: id, sig, on: true, at: this.clock(), ...rest }, body: body ?? `body of ${id} at ${sig}` });
  }
  del(kind: ItemKind, id: string) {
    this.held.delete(`${kind}:${id}`);
  }
  get(kind: ItemKind, id: string) {
    return this.held.get(`${kind}:${id}`);
  }
  async list() {
    if (this.down) throw new Unreachable(`${this.name} is not reachable`);
    this.calls.push('list');
    return { items: [...this.held.values()].map((h) => ({ ...h.item })), unread: [...this.unread] };
  }
  async give(kind: ItemKind, id: string) {
    this.calls.push(`give ${kind}:${id}`);
    log.push(`give ${kind}:${id}`);
    const h = this.get(kind, id);
    if (!h) throw new HttpError(404, 'There is none');
    return { sig: h.item.sig, body: h.body, at: h.item.at };
  }
  async take(kind: ItemKind, id: string, item: unknown) {
    if (this.slow) await new Promise((r) => setTimeout(r, this.slow));
    this.calls.push(`take ${kind}:${id}`);
    log.push(`take ${kind}:${id}`);
    const why = this.refuse.get(`${kind}:${id}`);
    if (why) throw this.name === 'here' ? new HttpError(why.status, why.words) : new RemoteError(why.status, why.words);
    const o = item as { sig: string; body: string };
    const sig = this.becomes.get(`${kind}:${id}`) ?? o.sig;
    const had = this.get(kind, id);
    this.set(kind, id, sig, { body: o.body, on: had ? had.item.on : true, title: had?.item.title ?? id });
    return { sig };
  }
}

// ---- the hub ---------------------------------------------------------------------------------------------------

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-items-hub-'));
let tick = 1_000_000;
const clock = () => (tick += 1000);
const here = new Fake('here', clock);
const there = new Fake('NAS', clock);
const told: ServerEvent[] = [];
const notices: { title: string; body: string; url?: string }[] = [];
let machines = [{ id: 'nas', name: 'NAS', online: true }];
const seam: Seam = {
  local: here,
  remote: (id) => {
    if (id !== 'nas') throw new HttpError(404, 'No such machine');
    return there;
  },
  machines: () => machines,
  now: () => tick,
  goneAfterMs: 0,
  pickWaitMs: 200,
  tell: (e) => told.push(e),
  notify: (n) => notices.push(n),
};
const db = openDb(path.join(root, 'test.db'));
vaultTables(db);
appTables(db);
signInTables(db);
// No program of the user's own is run.
config.codexBin = '/bin/false';
config.claudeBin = '/bin/false';
const hub = new ItemsHub(db, seam);

const reset = () => {
  db.prepare('delete from machine_items').run();
  for (const f of [here, there]) {
    f.held.clear();
    f.unread = [];
    f.down = false;
    f.calls = [];
    f.refuse.clear();
    f.becomes.clear();
    f.slow = 0;
  }
  notices.length = 0;
  told.length = 0;
  log.length = 0;
  seam.goneAfterMs = 0;
};
const pick = async (kind: ItemKind, id: string, o: { wait?: boolean } = {}) => {
  // Picked through the hub's own door, without waiting for the round unless asked to (the rounds are driven by the test).
  const slow = seam.pickWaitMs;
  seam.pickWaitMs = o.wait ? 5000 : 0;
  const pair = await hub.keep('nas', kind, id, true);
  seam.pickWaitMs = slow;
  return pair;
};
const pairOf = async (kind: ItemKind, id: string) => (await hub.pairs('nas')).find((p) => p.kind === kind && p.id === id)!;
const row = (kind: string, id: string) => db.prepare('select * from machine_items where machine = ? and kind = ? and id = ?').get('nas', kind, id) as any;
/** Every give and take of either machine, in the order they happened (each is told apart by the stand-in's name). */
const log: string[] = [];
const traffic = () => log.filter((c) => c.startsWith('give') || c.startsWith('take'));

console.log('a round');

await test('an item only here is given there; both end as the same and the pick is in step', async () => {
  reset();
  here.set('skill', 'trip', 'a1', { title: 'Trip notes' });
  const p = await pick('skill', 'trip', { wait: true });
  assert.ok(p.kept && p.same && p.state === 'ok' && !p.note, JSON.stringify(p));
  assert.equal(there.get('skill', 'trip')!.body, here.get('skill', 'trip')!.body);
  assert.deepEqual(traffic(), ['give skill:trip', 'take skill:trip']);
  assert.equal(row('skill', 'trip').here_sig, 'a1');
  assert.equal(row('skill', 'trip').there_sig, 'a1');
  assert.ok(told.some((e) => e.t === 'feature' && e.id === 'items'), 'the pages are told');
});

await test('an item only there is taken here', async () => {
  reset();
  there.set('skill', 'from-nas', 'b1');
  const p = await pick('skill', 'from-nas', { wait: true });
  assert.ok(p.same && p.state === 'ok');
  assert.equal(here.get('skill', 'from-nas')!.item.sig, 'b1');
  assert.deepEqual(traffic(), ['give skill:from-nas', 'take skill:from-nas']);
});

await test('the same on both is in step with nothing moved, and a hundred rounds later still nothing moves', async () => {
  reset();
  here.set('plugin', 'p', 's1');
  there.set('plugin', 'p', 's1');
  await pick('plugin', 'p', { wait: true });
  assert.deepEqual(traffic(), []);
  for (let i = 0; i < 100; i++) await hub.round('nas');
  assert.deepEqual(traffic(), []);
  assert.equal(row('plugin', 'p').state, 'ok');
});

await test('changed on one side since they were in step: that side’s goes over, whatever the times say', async () => {
  reset();
  here.set('skill', 's', 'v1');
  there.set('skill', 's', 'v1');
  await pick('skill', 's', { wait: true });
  // Here changes, but its time is the older of the two: it still wins, as the only one that changed.
  here.set('skill', 's', 'v2', { at: 5 });
  there.get('skill', 's')!.item.at = clock();
  await hub.round('nas');
  assert.equal(there.get('skill', 's')!.item.sig, 'v2');
  assert.deepEqual(traffic().slice(-2), ['give skill:s', 'take skill:s']);
  // Then it changes there, and comes back.
  there.set('skill', 's', 'v3');
  await hub.round('nas');
  assert.equal(here.get('skill', 's')!.item.sig, 'v3');
  assert.equal((await pairOf('skill', 's')).same, true);
});

await test('changed on both: the later change wins, and the loser’s text is what was overwritten', async () => {
  reset();
  here.set('skill', 'b', 'v1');
  there.set('skill', 'b', 'v1');
  await pick('skill', 'b', { wait: true });
  here.set('skill', 'b', 'here-2', { at: 9000, body: 'the text here' });
  there.set('skill', 'b', 'there-2', { at: 8000, body: 'the text there' });
  await hub.round('nas');
  assert.equal(there.get('skill', 'b')!.body, 'the text here', 'the later one (here) went over');
  here.set('skill', 'b', 'here-3', { at: 1000, body: 'older here' });
  there.set('skill', 'b', 'there-3', { at: 2000, body: 'newer there' });
  await hub.round('nas');
  assert.equal(here.get('skill', 'b')!.body, 'newer there');
});

await test('changed on both with no times, or the same time: it waits for a person, and says so', async () => {
  reset();
  here.set('mcp', 'claude:x', 'v1', { at: undefined });
  there.set('mcp', 'claude:x', 'v1', { at: undefined });
  await pick('mcp', 'claude:x', { wait: true });
  here.set('mcp', 'claude:x', 'v-here', { at: undefined });
  there.set('mcp', 'claude:x', 'v-there', { at: undefined });
  await hub.round('nas');
  const p = await pairOf('mcp', 'claude:x');
  assert.equal(p.state, 'waiting');
  assert.equal(p.note, 'It differs on the two: change it on one of them');
  assert.equal(p.same, false);
  assert.deepEqual(traffic(), []);
  // One of them is changed to match: in step again.
  there.set('mcp', 'claude:x', 'v-here', { at: undefined });
  await hub.round('nas');
  assert.equal((await pairOf('mcp', 'claude:x')).state, 'ok');
});

await test('picked when they already differ with no base: the later one wins', async () => {
  reset();
  here.set('connection', 'fetch', 'old', { at: 100 });
  there.set('connection', 'fetch', 'new', { at: 200 });
  const p = await pick('connection', 'fetch', { wait: true });
  assert.equal(here.get('connection', 'fetch')!.item.sig, 'new');
  assert.ok(p.same && p.state === 'ok');
});

await test('a sig that comes out different after a take is the base: it is not sent back, round after round', async () => {
  reset();
  here.set('plugin', 'git', 'commit-1');
  there.becomes.set('plugin:git', 'commit-2');
  await pick('plugin', 'git', { wait: true });
  assert.equal(there.get('plugin', 'git')!.item.sig, 'commit-2');
  assert.ok((await pairOf('plugin', 'git')).same, 'a pair that differs but has not changed since they were in step is in step');
  const n = traffic().length;
  for (let i = 0; i < 20; i++) await hub.round('nas');
  assert.equal(traffic().length, n, 'nothing went back and forth');
  // Then it really changes here: it goes over again.
  here.set('plugin', 'git', 'commit-3');
  there.becomes.set('plugin:git', 'commit-4');
  await hub.round('nas');
  assert.equal(there.get('plugin', 'git')!.item.sig, 'commit-4');
  const m = traffic().length;
  await hub.round('nas');
  await hub.round('nas');
  assert.equal(traffic().length, m);
});

console.log('what waits and what fails');

await test('a take that is refused with a 409 waits, in the words said for this side', async () => {
  reset();
  here.set('plugin', 'mine', 'f1');
  there.set('plugin', 'mine', 'f0');
  there.refuse.set('plugin:mine', { status: 409, words: 'It is used from a folder there: change it there' });
  here.get('plugin', 'mine')!.item.at = 500;
  there.get('plugin', 'mine')!.item.at = 100;
  const p = await pick('plugin', 'mine', { wait: true });
  assert.equal(p.state, 'waiting');
  assert.equal(p.note, 'It is used from a folder on NAS: change it on NAS');
  assert.equal(p.side, 'there', 'done on the machine that takes it');
  assert.equal(p.kept, true);
  // The same refusal when this machine takes: "here".
  here.refuse.set('plugin:mine', { status: 409, words: 'It is used from a folder there: change it there' });
  there.refuse.clear();
  there.set('plugin', 'mine', 'f9', { at: 9000_000 });
  await hub.round('nas');
  const back = await pairOf('plugin', 'mine');
  assert.equal(back.note, 'It is used from a folder here: change it here');
  assert.equal(back.side, 'here');
  // Once it is in step, nothing is left to do anywhere.
  here.refuse.clear();
  await hub.round('nas');
  const ok = await pairOf('plugin', 'mine');
  assert.deepEqual([ok.state, ok.note, ok.side], ['ok', undefined, undefined]);
});

await test('where something is done about an item is said by the hub: a key in its files where it is, a sign-in where it goes, and neither when it is on either', async () => {
  reset();
  here.set('plugin', 'keyed', 'k1', { stays: 'It holds what looks like a key or a password, so it is not sent: take that out to keep it in step' });
  assert.equal((await pick('plugin', 'keyed', { wait: true })).side, 'here');
  there.set('plugin', 'theirs', 'k1', { stays: 'It holds what looks like a key or a password, so it is not sent: take that out to keep it in step' });
  assert.equal((await pick('plugin', 'theirs', { wait: true })).side, 'there');
  here.set('plugin', 'two', 'a', { at: undefined });
  there.set('plugin', 'two', 'b', { at: undefined });
  const two = await pick('plugin', 'two', { wait: true });
  assert.deepEqual([two.state, two.side], ['waiting', undefined], 'it differs on the two, and either can be changed');
  // A failure is the machine's it happened on, whatever its words.
  here.set('mcp', 'custom:files', 'm1');
  there.refuse.set('mcp:custom:files', { status: 500, words: 'Disk full' });
  const failed = await pick('mcp', 'custom:files', { wait: true });
  assert.deepEqual([failed.state, failed.side], ['error', 'there']);
});

await test('another failure is an error with its words, one item does not stop the others, and it is tried again next round', async () => {
  reset();
  here.set('skill', 'a', 'a1');
  here.set('skill', 'b', 'b1');
  there.refuse.set('skill:a', { status: 500, words: 'Disk full there' });
  await pick('skill', 'a');
  await pick('skill', 'b');
  await hub.round('nas');
  const a = await pairOf('skill', 'a');
  assert.equal(a.state, 'error');
  assert.match(a.note ?? '', /Disk full/);
  assert.equal((await pairOf('skill', 'b')).state, 'ok');
  there.refuse.clear();
  await hub.round('nas');
  assert.equal((await pairOf('skill', 'a')).state, 'ok');
});

await test('an item that cannot go on its own (a sign-in) waits, and nothing is asked of the other side', async () => {
  reset();
  here.set('connection', 'github', 'g1', { stays: 'Sign in to it there' });
  const p = await pick('connection', 'github', { wait: true });
  assert.equal(p.state, 'waiting');
  assert.equal(p.note, 'Sign in to it on NAS');
  assert.equal(p.side, 'there');
  assert.deepEqual(traffic(), [], 'it was not even given');
  there.set('connection', 'airtable', 't1', { stays: 'Sign in to it there' });
  const q = await pick('connection', 'airtable', { wait: true });
  assert.equal(q.note, 'Sign in to it here');
  assert.equal(q.side, 'here');
  assert.deepEqual(traffic(), []);
  // Once it is there too, they are two of the same thing and in step.
  there.set('connection', 'github', 'g1', { stays: 'Sign in to it there' });
  await hub.round('nas');
  assert.equal((await pairOf('connection', 'github')).state, 'ok');
  // And what is chosen for its tools then goes over, though it needs a sign-in.
  here.set('connection', 'github', 'g2', { stays: 'Sign in to it there' });
  await hub.round('nas');
  assert.equal(there.get('connection', 'github')!.item.sig, 'g2');
});

await test('a machine that cannot be reached stops the round and changes nothing that was kept', async () => {
  reset();
  here.set('skill', 'k', 'k1');
  await pick('skill', 'k', { wait: true });
  const before = JSON.stringify(row('skill', 'k'));
  there.down = true;
  await assert.rejects(hub.round('nas'), /not reachable/);
  await assert.rejects(hub.pairs('nas'), /not reachable/);
  assert.equal(JSON.stringify(row('skill', 'k')), before);
  there.down = false;
  await hub.round('nas');
  assert.equal((await pairOf('skill', 'k')).state, 'ok');
});

await test('a kind that could not be read on a side says nothing about its items', async () => {
  reset();
  here.set('mcp', 'claude:a', 'm1');
  there.set('mcp', 'claude:a', 'm1');
  await pick('mcp', 'claude:a', { wait: true });
  // The other side could not read its MCP servers just now, so the list has none of them.
  there.del('mcp', 'claude:a');
  there.unread = ['mcp'];
  await hub.round('nas');
  assert.ok(row('mcp', 'claude:a'), 'still picked');
  assert.equal(notices.length, 0);
  assert.equal(here.get('mcp', 'claude:a')!.item.sig, 'm1');
  there.unread = [];
  there.set('mcp', 'claude:a', 'm1');
  await hub.round('nas');
  assert.equal((await pairOf('mcp', 'claude:a')).state, 'ok');
});

console.log('gone, and unpicked');

await test('on both before and gone on one: no longer kept in step, with a notice, and the other keeps it; removal never spreads', async () => {
  reset();
  here.set('skill', 'old', 'o1', { title: 'Old notes' });
  there.set('skill', 'old', 'o1');
  await pick('skill', 'old', { wait: true });
  there.del('skill', 'old');
  traffic();
  await hub.round('nas');
  assert.equal(row('skill', 'old'), undefined, 'the pick is gone');
  assert.ok(here.get('skill', 'old'), 'here it stays');
  assert.equal(there.get('skill', 'old'), undefined, 'and it did not come back there');
  assert.equal(notices.length, 1);
  assert.match(notices[0].title, /Old notes.*no longer kept in step with NAS/);
  assert.match(notices[0].body, /gone from NAS/);
  assert.equal(notices[0].url, '/settings?s=machines');
  // And the other way round.
  here.set('skill', 'old2', 'o2');
  there.set('skill', 'old2', 'o2');
  await pick('skill', 'old2', { wait: true });
  here.del('skill', 'old2');
  await hub.round('nas');
  assert.equal(row('skill', 'old2'), undefined);
  assert.ok(there.get('skill', 'old2'));
  assert.equal(here.get('skill', 'old2'), undefined);
  assert.match(notices[1].body, /gone from this machine/);
});

await test('gone for a moment is not gone: it must stay missing for a while, and coming back clears it', async () => {
  reset();
  seam.goneAfterMs = 30_000;
  here.set('skill', 'blink', 'z1');
  there.set('skill', 'blink', 'z1');
  await pick('skill', 'blink', { wait: true });
  there.del('skill', 'blink');
  await hub.round('nas');
  assert.ok(row('skill', 'blink'), 'not yet');
  assert.equal(notices.length, 0);
  there.set('skill', 'blink', 'z1');
  await hub.round('nas');
  tick += 60_000;
  there.del('skill', 'blink');
  await hub.round('nas');
  assert.ok(row('skill', 'blink'), 'it came back in between, so the wait starts again');
  tick += 31_000;
  await hub.round('nas');
  assert.equal(row('skill', 'blink'), undefined);
  assert.equal(notices.length, 1);
  seam.goneAfterMs = 0;
});

await test('on neither side: the pick goes, quietly; one that was never given and is gone from its only side goes too', async () => {
  reset();
  here.set('skill', 'x', 'x1');
  there.set('skill', 'x', 'x1');
  await pick('skill', 'x', { wait: true });
  here.del('skill', 'x');
  there.del('skill', 'x');
  await hub.round('nas');
  assert.equal(row('skill', 'x'), undefined);
  assert.equal(notices.length, 0);
  here.set('skill', 'y', 'y1');
  await pick('skill', 'y');
  here.del('skill', 'y');
  await hub.round('nas');
  assert.equal(row('skill', 'y'), undefined);
  assert.ok(there.get('skill', 'y'), 'what was given stays there');
});

await test('unpicking forgets the pick and leaves both machines as they are', async () => {
  reset();
  here.set('skill', 'u', 'u1');
  there.set('skill', 'u', 'u1');
  await pick('skill', 'u', { wait: true });
  const p = await hub.keep('nas', 'skill', 'u', false);
  assert.equal(p.kept, false);
  assert.equal(row('skill', 'u'), undefined);
  assert.ok(here.get('skill', 'u') && there.get('skill', 'u'));
  here.set('skill', 'u', 'u2');
  await hub.round('nas');
  assert.equal(there.get('skill', 'u')!.item.sig, 'u1', 'no longer followed');
});

await test('picking something on neither machine is refused; picking twice is one pick', async () => {
  reset();
  await assert.rejects(hub.keep('nas', 'skill', 'ghost', true), /neither machine/);
  here.set('skill', 'once', 'q1');
  await pick('skill', 'once', { wait: true });
  await pick('skill', 'once', { wait: true });
  assert.equal((db.prepare('select count(*) as n from machine_items').get() as { n: number }).n, 1);
});

await test('the answer to a pick waits only a little for a slow round, and the round goes on', async () => {
  reset();
  here.set('plugin', 'slow', 'w1');
  there.slow = 500;
  seam.pickWaitMs = 100;
  const t0 = Date.now();
  const p = await hub.keep('nas', 'plugin', 'slow', true);
  assert.ok(Date.now() - t0 < 450, 'did not wait for it all');
  assert.equal(p.kept, true);
  assert.equal(p.state, undefined);
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(there.get('plugin', 'slow')!.item.sig, 'w1');
  assert.equal(row('plugin', 'slow').state, 'ok');
  seam.pickWaitMs = 200;
});

await test('one round at a time for a machine: a call during one asks for another when it ends', async () => {
  reset();
  here.set('skill', 'r', 'r1');
  await pick('skill', 'r');
  there.slow = 150;
  const a = hub.round('nas');
  here.set('skill', 'r2', 'x', {});
  await pick('skill', 'r2');
  const b = hub.round('nas');
  await Promise.all([a, b]);
  assert.equal(there.calls.filter((c) => c.startsWith('take')).length, 2);
  assert.equal(there.get('skill', 'r2')!.item.sig, 'x');
  assert.equal((here.calls.filter((c) => c === 'list').length > 0), true);
});

console.log('the lists');

await test('both lists merged by kind, then title, with where each is and what is kept', async () => {
  reset();
  here.set('mcp', 'claude:zed', 'm', { title: 'zed' });
  here.set('skill', 'beta', 's2', { title: 'Beta' });
  there.set('skill', 'beta', 's2', { title: 'Beta' });
  here.set('skill', 'alpha', 's1', { title: 'Alpha', on: false, at: 10 });
  there.set('plugin', 'plug', 'p1', { title: 'Plug', on: true, at: 20 });
  here.set('connection', 'fetch', 'c1', { title: 'Fetch' });
  there.set('connection', 'fetch', 'c2', { title: 'Fetch' });
  await pick('skill', 'beta', { wait: true });
  const pairs = await hub.pairs('nas');
  assert.deepEqual(
    pairs.map((p) => `${p.kind}:${p.id}`),
    ['skill:alpha', 'skill:beta', 'plugin:plug', 'connection:fetch', 'mcp:claude:zed'],
  );
  const by = (id: string) => pairs.find((p) => p.id === id)!;
  assert.deepEqual(by('alpha'), { kind: 'skill', id: 'alpha', title: 'Alpha', here: { on: false, at: 10 }, same: false, kept: false });
  assert.equal(by('plug').here, undefined);
  assert.deepEqual(by('plug').there, { on: true, at: 20 });
  assert.ok(by('beta').same && by('beta').kept && by('beta').state === 'ok');
  assert.ok(!by('fetch').same);
  assert.ok(by('beta').here && by('beta').there);
  // A pick whose item is on neither side yet is still listed, by its kept title.
  db.prepare("insert into machine_items (machine, kind, id, title, kept_at) values ('nas', 'skill', 'vanished', 'Vanished', 1)").run();
  const again = await hub.pairs('nas');
  assert.ok(again.find((p) => p.id === 'vanished' && p.kept && p.title === 'Vanished' && !p.here && !p.there));
});

await test('what is kept for a machine that is no longer in the list goes', async () => {
  reset();
  here.set('skill', 'g', 'g1');
  await pick('skill', 'g');
  db.prepare("insert into machine_items (machine, kind, id, title, kept_at) values ('old-machine', 'skill', 'g', 'g', 1)").run();
  assert.deepEqual(hub.keptMachines().sort(), ['nas', 'old-machine']);
  hub.forgetGone();
  assert.deepEqual(hub.keptMachines(), ['nas']);
  machines = [];
  hub.forgetGone();
  assert.deepEqual(hub.keptMachines(), []);
  machines = [{ id: 'nas', name: 'NAS', online: true }];
});

await test('words written for the machine that takes are said for this side', () => {
  assert.equal(phrase('It differs there: change it on one of the two', 'here'), 'It differs here: change it on one of the two');
  assert.equal(phrase('Add it there: the values it needs (API_KEY) stay on each machine', { name: 'NAS' }), 'Add it on NAS: the values it needs (API_KEY) stay on each machine');
  assert.equal(phrase('Too big to keep in step', 'here'), 'Too big to keep in step');
  assert.equal(phrase('nowhere', { name: 'NAS' }), 'nowhere');
});

await test('what another machine lists is checked: items with a part that is wrong are left out', () => {
  const ok = { kind: 'skill', id: 'a', title: 'A', sig: 's', on: true };
  const r = checkList({
    items: [
      ok,
      { ...ok, id: 'b', at: 12, detail: 'd', stays: 'Sign in to it there' },
      { ...ok, kind: 'secrets' },
      { ...ok, id: '' },
      { ...ok, id: 'x'.repeat(300) },
      { ...ok, sig: undefined },
      { ...ok, on: 'yes' },
      { ...ok, id: 'c', title: 'T'.repeat(400) },
      { ...ok, id: 'd', at: 'soon' },
      null,
      'text',
    ],
    unread: ['mcp', 'nonsense'],
  });
  assert.deepEqual(
    r.items.map((i) => i.id),
    ['a', 'b', 'c', 'd'],
  );
  assert.equal(r.items[1].at, 12);
  assert.equal(r.items[2].title, 'c', 'a title that long is not taken');
  assert.equal(r.items[3].at, undefined);
  assert.deepEqual(r.unread, ['mcp']);
  assert.throws(() => checkList({ items: 'no' }), /did not answer as Hydor does/);
  assert.throws(() => checkList(null), /did not answer as Hydor does/);
  void ITEM_KINDS;
});

// ---- the routes, to a stand-in machine over real HTTP -----------------------------------------------------------

console.log('the routes');

// The other machine: its own routes over its own port, answering from the stand-in's memory as server/items/endpoint.ts does.
const nas = Fastify();
nas.get('/api/items', async () => there.list());
nas.get('/api/items/:kind/:id', async (req) => {
  const p = req.params as { kind: ItemKind; id: string };
  return { item: await there.give(p.kind, p.id) };
});
nas.put('/api/items/:kind/:id', async (req, reply) => {
  const p = req.params as { kind: ItemKind; id: string };
  try {
    return { ok: true, ...(await there.take(p.kind, p.id, (req.body as { item: unknown }).item)) };
  } catch (e) {
    return reply.code((e as { status?: number }).status ?? 500).send({ error: (e as Error).message });
  }
});
await nas.listen({ port: 0, host: '127.0.0.1' });
const nasPort = (nas.server.address() as { port: number }).port;

let view: MachineView = { id: 'nas', name: 'NAS', via: 'url', url: `http://127.0.0.1:${nasPort}`, status: { state: 'online', waiting: 0, working: 0 } } as MachineView;
let broken = false;
const stub: MachinesFor = {
  list: () => [view],
  get: () => ({
    def: { name: view.name },
    status: view.status,
    request: async (method, p, headers, timeoutMs) =>
      http.request({ host: '127.0.0.1', port: broken ? 1 : nasPort, method, path: p, headers, timeout: timeoutMs }),
    reason: (e) => (e as Error).message,
    tell: () => false,
  }),
  on: () => undefined,
  off: () => undefined,
  setCallHandler: () => undefined,
};
useTransferMachines(stub);

const app = Fastify();
app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => reply.code(err instanceof HttpError ? err.status : (err.statusCode ?? 500)).send({ error: err.message }));
const routed: ServerEvent[] = [];
const deps = { app, db, broadcast: (e: ServerEvent) => routed.push(e), sessions: { emit: () => true } } as never;
// This server's own items for the routes: the real local side is the endpoint's; here the hub is given the stand-in as "here" instead.
itemsHub.routes!(deps);
const call = async (method: 'GET' | 'PUT' | 'POST', url: string, payload?: unknown) => {
  const r = await app.inject({ method, url, payload: payload as never });
  return { status: r.statusCode, body: r.json() as any };
};

await test('the routes list this machine’s own and the other’s over HTTP, and answer in words when it cannot be reached', async () => {
  // The local side of the routes is the real endpoint over this scratch app's own (empty) data: the other side has an item.
  there.held.clear();
  there.calls.length = 0;
  there.set('skill', 'over-http', 'h1', { title: 'Over HTTP' });
  const r = await call('GET', '/api/machines/nas/items');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.reachable, true);
  assert.ok(r.body.items.find((p: any) => p.id === 'over-http' && p.there && !p.here && !p.kept));
  assert.equal((await call('GET', '/api/machines/nope/items')).status, 404);
  broken = true;
  const down = await call('GET', '/api/machines/nas/items');
  assert.equal(down.status, 502);
  assert.match(down.body.error, /NAS is not reachable/);
  broken = false;
  view = { ...view, status: { state: 'offline', error: 'connection refused', waiting: 0, working: 0 } } as MachineView;
  const off = await call('GET', '/api/machines/nas/items');
  assert.equal(off.status, 502);
  assert.match(off.body.error, /NAS is not reachable: connection refused/);
  view = { ...view, status: { state: 'online', waiting: 0, working: 0 } } as MachineView;
});

await test('picking over the route needs a kind, an id and a yes or no; unpicking and a round by hand work', async () => {
  assert.equal((await call('PUT', '/api/machines/nas/items', { kind: 'secrets', id: 'x', keep: true })).status, 400);
  assert.equal((await call('PUT', '/api/machines/nas/items', { kind: 'skill', id: 'x' })).status, 400);
  assert.equal((await call('PUT', '/api/machines/nas/items', { kind: 'skill', id: 'ghost', keep: true })).status, 404);
  const down = await call('PUT', '/api/machines/nas/items', { kind: 'skill', id: 'over-http', keep: false });
  assert.equal(down.status, 200);
  assert.equal(down.body.item.kept, false);
  const s = await call('POST', '/api/machines/nas/items/sync');
  assert.equal(s.status, 200);
  assert.ok(Array.isArray(s.body.items));
});

await test('an old Hydor that has no such routes is named in words', async () => {
  const old = Fastify();
  old.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'Not found' }));
  old.get('/api/machine', async () => ({ host: 'nas', version: '0.119.0', home: '/home/n', platform: 'linux', id: 'abc' }));
  await old.listen({ port: 0, host: '127.0.0.1' });
  const port = (old.server.address() as { port: number }).port;
  const keep = nasPort;
  void keep;
  const stub2: MachinesFor = { ...stub, get: () => ({ ...stub.get('nas'), request: async (method, p, headers, timeoutMs) => http.request({ host: '127.0.0.1', port, method, path: p, headers, timeout: timeoutMs }) }) };
  useTransferMachines(stub2);
  const r = await call('GET', '/api/machines/nas/items');
  assert.equal(r.status, 502);
  assert.match(r.body.error, /NAS runs Hydor 0\.119\.0: update it there to keep skills, plugins and connections in step with it/);
  useTransferMachines(stub);
  await old.close();
});

await nas.close();
await app.close();
fs.rmSync(root, { recursive: true, force: true });
console.log(`\n${passed} passed${failures.length ? `, ${failures.length} FAILED: ${failures.join('; ')}` : ''}`);
process.exit(failures.length ? 1 : 0);
