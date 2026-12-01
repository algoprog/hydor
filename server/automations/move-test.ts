// Script tests for the hub that moves a schedule to another machine (move.ts): the plan, the order of a move (carried, made there
// paused, taken from here, only then turned on) so it is never on both and never lost, what is undone when it cannot leave (and what
// is not, when it is not known whether it left), paused stays paused, a refused or failed turn-on, one move at a time, moving back,
// answers from another machine that are not Hydor's, and the routes. Two machines in one process, the other reached through its routes
// as the hub would reach it over its API. Run with a scratch folder:
//   OUTDIR=… node scripts/build-server.mjs server/automations/move-test.ts   (or: node scripts/test.mjs automations/move-test)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { MovePlan, Moved } from '../../shared/schedule-move.ts';
import { RemoteError, Unreachable } from '../spaces/transfer/endpoints.ts';
import { saveAssistant } from '../assistants/store.ts';
import { createSpace } from '../spaces/index.ts';
import { finishRun, startRun } from './runs.ts';
import { apiOf, makeMachine, type Machine } from './move-fixture.ts';
import { scheduleMove, sideOf, testing, type Side } from './move.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/') || !process.env.HOME?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… and HOME=/tmp/… so nothing touches real data.');
  process.exit(2);
}
for (const d of [process.env.DATA_DIR, process.env.HOME]) {
  fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(d, { recursive: true });
}
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-move-test-')));
const work = path.join(tmp, 'work');
fs.mkdirSync(work, { recursive: true });

let passed = 0;
const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);

const A = await makeMachine('Mac', tmp, 'UTC');
const B = await makeMachine('NAS', tmp, 'UTC');
const shop = createSpace(A.db, { name: 'Shop', folder: work });
createSpace(B.db, { name: 'Shop', folder: work });
const scout = saveAssistant(A.db, { name: 'Scout', instructions: 'Look things up.' });
saveAssistant(B.db, { name: 'Scout', instructions: 'Look things up.' });

const log: string[] = [];
/** Both machines, as the hub reaches them, with every call noted and what each call may do to the other beforehand. */
const make = (m: Machine, o: { before?: Partial<Record<keyof Side, (...a: any[]) => void>>; fail?: Partial<Record<keyof Side, () => Error>>; after?: Partial<Record<keyof Side, () => Error>> } = {}): Side => {
  const real = sideOf(apiOf(m));
  const wrapped = {} as Record<string, unknown>;
  for (const k of ['carry', 'arrival', 'arrive', 'leave', 'enable'] as const) {
    wrapped[k] = async (...a: any[]) => {
      log.push(`${m.name}.${k}`);
      o.before?.[k]?.(...a);
      const bad = o.fail?.[k]?.();
      if (bad) throw bad;
      const out = await (real[k] as any)(...a);
      const late = o.after?.[k]?.();
      if (late) throw late;
      return out;
    };
  }
  return { ...real, ref: m.name === 'Mac' ? 'mac' : 'nas', ...wrapped } as Side;
};
const wire = (a = make(A), b = make(B)) =>
  testing.sides((ref) => (ref === 'mac' ? a : ref === 'nas' ? b : null));

const sched = (m: Machine, name: string, o: Record<string, unknown> = {}) => m.scheduler.save({ name, prompt: 'Do it', agent: 'claude', cwd: work, schedule: { kind: 'daily', time: '08:00' }, ...o } as never);
const ids = (m: Machine) => m.scheduler.list().map((t) => t.name).sort();
const move = (o: Partial<{ from: string; task: string; to: string; project: string; folder: string; agent: string }>) => testing.move({ from: 'mac', to: 'nas', task: '', ...o });

test('the plan: both machines named, the schedule in words, what is checked there; the same machine and a machine that only uses this one are refused', async () => {
  wire();
  const t = sched(A, 'Morning brief', { extra: { space: shop.id, assistant: scout.id } });
  const { plan } = await testing.planFor({ from: 'mac', task: t.id, to: 'nas' });
  assert.deepEqual(plan.task, { id: t.id, name: 'Morning brief', when: 'Daily at 08:00', enabled: true });
  assert.deepEqual([plan.from, plan.to], [{ machine: 'mac', name: 'Mac' }, { machine: 'nas', name: 'NAS' }]);
  assert.equal(plan.can, true);
  assert.deepEqual(plan.checks.map((c) => [c.need, c.state]), [['project', 'ok'], ['agent', 'ok'], ['program', 'ok']]);
  assert.equal(plan.place.folder, work);
  assert.equal(plan.projects.length, 1);
  await assert.rejects(testing.planFor({ from: 'mac', task: t.id, to: 'mac' }), (e: any) => e.status === 400 && /already: pick another machine/.test(e.message));
  await assert.rejects(testing.planFor({ from: 'mac', task: t.id, to: 'c:phone' }), (e: any) => e.status === 400 && e.message === 'A schedule can go only to a machine that this one can open');
  await assert.rejects(testing.planFor({ from: 'c:phone', task: t.id, to: 'nas' }), (e: any) => e.status === 400 && /move only from a machine/.test(e.message));
  await assert.rejects(testing.planFor({ from: 'mac', task: '', to: 'nas' }), (e: any) => e.status === 400);
  await assert.rejects(testing.planFor({ from: 'mac', task: 'nope', to: 'nas' }), (e: any) => e.status === 404);
  A.scheduler.remove(t.id);
});

test('a move: carried, made there paused, taken from here, then turned on; never on both; what it kept goes along', async () => {
  const before: string[] = [];
  const t = sched(A, 'Morning brief', { extra: { space: shop.id } });
  A.db.prepare('update tasks set notepad = ? where id = ?').run('notes of a', t.id);
  const run = startRun(A.db, { taskId: t.id, trigger: 'schedule', input: 'x' });
  finishRun(A.db, run, { status: 'done', summary: 'Did it' });
  // At each step what each machine holds is looked at: it is never on at both.
  const state = () => `${A.scheduler.list().filter((x) => x.enabled).length}${B.scheduler.list().filter((x) => x.enabled).length}`;
  wire(
    make(A, { before: { leave: () => before.push(`before leave: ${state()}`) }, after: {} }),
    make(B, { before: { enable: () => before.push(`before enable: ${state()}`), arrive: () => before.push(`before arrive: ${state()}`) } }),
  );
  log.length = 0;
  const out = await move({ task: t.id });
  assert.deepEqual(log.filter((x) => !x.endsWith('arrival') && !x.endsWith('carry')), ['NAS.arrive', 'Mac.leave', 'NAS.enable']);
  assert.deepEqual(before, ['before arrive: 10', 'before leave: 10', 'before enable: 00']);
  assert.equal(out.task.enabled, true);
  assert.ok(out.task.nextAt && out.task.nextAt > Date.now());
  assert.deepEqual([out.machine, out.machineName, out.why], ['nas', 'NAS', undefined]);
  assert.deepEqual(ids(A), []);
  assert.deepEqual(ids(B), ['Morning brief']);
  const there = B.scheduler.task(out.task.id);
  assert.notEqual(there.id, t.id);
  assert.equal(there.enabled, true);
  assert.equal(B.scheduler.notes(there.id), 'notes of a');
  assert.deepEqual(B.scheduler.runs(there.id).map((r) => r.summary), ['Did it']);
  assert.equal(A.scheduler.runs(t.id).length, 0, 'its history left with it');
  // And back: the same.
  wire();
  const back = await testing.move({ from: 'nas', to: 'mac', task: there.id });
  assert.equal(back.machineName, 'Mac');
  assert.deepEqual([ids(A), ids(B)], [['Morning brief'], []]);
  assert.equal(A.scheduler.task(back.task.id).enabled, true);
  assert.equal(A.scheduler.notes(back.task.id), 'notes of a');
  A.scheduler.remove(back.task.id);
});

test('a paused schedule stays paused there, and says why', async () => {
  wire();
  const t = sched(A, 'Paused one');
  A.scheduler.setEnabled(t.id, false);
  log.length = 0;
  const out = await move({ task: t.id });
  assert.equal(out.task.enabled, false);
  assert.match(out.why!, /^It was paused on Mac, so it is paused there too/);
  assert.equal(log.includes('NAS.enable'), false);
  assert.equal(B.scheduler.task(out.task.id).enabled, false);
  assert.deepEqual(ids(A), []);
  B.scheduler.remove(out.task.id);
});

test('what the plan says would stop it stops the move in the same words, and nothing is made there', async () => {
  wire();
  const t = sched(A, 'Needs a project', { extra: { space: shop.id, assistant: scout.id } });
  B.db.prepare('delete from spaces').run();
  await assert.rejects(move({ task: t.id }), (e: any) => e.status === 409 && e.message === 'There is no such project there: pick one');
  assert.deepEqual([ids(A), ids(B)], [['Needs a project'], []]);
  // Picking one there settles it; its folder comes with it and the agent maps by name.
  fs.mkdirSync(path.join(tmp, 'else'));
  const other = createSpace(B.db, { name: 'Else', folder: path.join(tmp, 'else') });
  const plan = (await testing.planFor({ from: 'mac', task: t.id, to: 'nas', project: other.id })).plan;
  assert.equal(plan.can, true);
  const out = await move({ task: t.id, project: other.id });
  const there = B.scheduler.task(out.task.id);
  assert.equal(there.cwd, path.join(tmp, 'else'));
  assert.equal((there.extra as { space: string }).space, other.id);
  B.scheduler.remove(there.id);
  createSpace(B.db, { name: 'Shop', folder: work });
});

test('it cannot leave: the copy there is deleted again, and the error says it stays here', async () => {
  const t = sched(A, 'Stays');
  wire(make(A, { fail: { leave: () => new RemoteError(409, 'It is running now: move it when the run has ended') } }), make(B));
  await assert.rejects(move({ task: t.id }), (e: any) => e.status === 409 && e.message === 'It stays on Mac: it could not leave (It is running now: move it when the run has ended).');
  assert.deepEqual([ids(A), ids(B)], [['Stays'], []]);
  assert.equal(A.scheduler.task(t.id).enabled, true);
  // The copy that could not be deleted again is named, paused, and the error says so.
  wire(make(A, { fail: { leave: () => new Unreachable('Mac is not reachable') } }), make(B, { fail: { leave: () => new Unreachable('NAS is not reachable') } }));
  await assert.rejects(move({ task: t.id }), (e: any) => /could not leave Mac .* so it stays there\. A paused copy was made on NAS and could not be deleted again/.test(e.message));
  assert.equal(B.scheduler.list().length, 1);
  assert.equal(B.scheduler.list()[0].enabled, false, 'paused: it cannot run on both');
  B.scheduler.remove(B.scheduler.list()[0].id);
  A.scheduler.remove(t.id);
});

test('it left but the answer was lost: it is carried on there, not deleted', async () => {
  const t = sched(A, 'Left anyway');
  wire(make(A, { after: { leave: () => new Unreachable('Mac did not answer') } }), make(B));
  const out = await move({ task: t.id });
  assert.equal(out.task.enabled, true);
  assert.deepEqual([ids(A), ids(B)], [[], ['Left anyway']]);
  B.scheduler.remove(out.task.id);
});

test('it is not known whether it left: the copy stays there paused and the error says what to do', async () => {
  const t = sched(A, 'Unknown');
  let down = false;
  const api = apiOf(A, { down: () => (down ? 'it did not answer' : null) });
  const mac = sideOf(api);
  wire({ ...mac, ref: 'mac', leave: async () => { down = true; throw new Unreachable('Mac is not reachable'); } } as Side, make(B));
  await assert.rejects(move({ task: t.id }), (e: any) => e.status === 502 && /it is not known whether “Unknown” is still there/.test(e.message) && /delete the copy; if not, turn the copy on/.test(e.message));
  assert.equal(B.scheduler.list().length, 1, 'the copy is not deleted: it may be all there is');
  assert.equal(B.scheduler.list()[0].enabled, false);
  assert.equal(A.scheduler.task(t.id).enabled, true, 'and the one here still stands');
  B.scheduler.remove(B.scheduler.list()[0].id);
  A.scheduler.remove(t.id);
});

test('it cannot be turned on there: it is there but paused, and why', async () => {
  const t = sched(A, 'Cannot start');
  wire(make(A), make(B, { fail: { enable: () => new RemoteError(500, 'disk full') } }));
  const out = await move({ task: t.id });
  assert.equal(out.task.enabled, false);
  assert.equal(out.why, 'It could not be turned on (disk full): turn it on there');
  assert.deepEqual([ids(A), ids(B)], [[], ['Cannot start']]);
  assert.equal(B.scheduler.task(out.task.id).enabled, false);
  B.scheduler.remove(out.task.id);
});

test('it cannot be made there: nothing changes here', async () => {
  const t = sched(A, 'Not made');
  wire(make(A), make(B, { fail: { arrive: () => new Unreachable('NAS is not reachable: it did not answer') } }));
  await assert.rejects(move({ task: t.id }), /NAS is not reachable/);
  assert.equal(A.scheduler.task(t.id).enabled, true);
  assert.equal(B.scheduler.list().length, 0);
  A.scheduler.remove(t.id);
});

test('refused: a schedule that posts into a conversation, one that is running, and a second move of the same one at once', async () => {
  wire();
  const into = sched(A, 'Posts', { target: 'claude:chat' });
  await assert.rejects(move({ task: into.id }), (e: any) => e.status === 409 && /posts into a conversation/.test(e.message));
  const run = sched(A, 'Running');
  const r = startRun(A.db, { taskId: run.id, trigger: 'manual', input: 'x' });
  await assert.rejects(move({ task: run.id }), (e: any) => e.status === 409 && e.message === 'It is running now: move it when the run has ended');
  finishRun(A.db, r, { status: 'done' });
  // Two at once: one waits behind a slow turn-on and the other is told.
  let release = () => {};
  const held = new Promise<void>((res) => (release = res));
  wire(make(A), make(B, { before: { arrive: () => {} } }));
  const slow = sideOf(apiOf(B));
  testing.sides((ref) => (ref === 'mac' ? make(A) : ref === 'nas' ? ({ ...slow, ref: 'nas', arrive: async (...a: Parameters<Side['arrive']>) => { await held; return slow.arrive(...a); } } as Side) : null));
  const first = move({ task: run.id });
  await new Promise((res) => setTimeout(res, 20));
  await assert.rejects(move({ task: run.id }), (e: any) => e.status === 409 && e.message === 'It is being moved already');
  release();
  const out = await first;
  assert.equal(out.task.enabled, true);
  assert.equal(testing.locks.size, 0, 'the lock is let go');
  B.scheduler.remove(out.task.id);
  A.scheduler.remove(into.id);
});

test('answers that are not Hydor\'s are refused in words', async () => {
  const t = sched(A, 'Odd');
  const bad = (body: unknown) => ({ ref: 'nas', name: 'NAS', info: async () => ({}) as never, call: async () => body }) as never;
  wire(make(A), sideOf(bad({ checks: 'x' })));
  await assert.rejects(move({ task: t.id }), (e: any) => e instanceof Unreachable && /NAS did not answer as Hydor does/.test(e.message));
  wire(make(A), sideOf(bad({ checks: [{ need: 'weather', name: 'x', state: 'ok' }], can: true, place: { folder: '/x' } })));
  await assert.rejects(move({ task: t.id }), /did not answer as Hydor does/);
  wire(make(A), sideOf(bad({ checks: [], can: true, place: { folder: 5 } })));
  await assert.rejects(move({ task: t.id }), /did not answer as Hydor does/);
  // A good arrival, then no task in the answer to arrive.
  const good = { checks: [], can: true, place: { folder: work }, projects: [] };
  wire(make(A), sideOf({ ref: 'nas', name: 'NAS', info: async () => ({}) as never, call: async (_m: string, p: string) => (p.endsWith('/arrival') ? good : {}) } as never));
  await assert.rejects(move({ task: t.id }), /did not answer as Hydor does/);
  assert.equal(A.scheduler.task(t.id).enabled, true, 'and nothing left here');
  // A source that sends something that is not a schedule.
  wire(sideOf({ ref: 'mac', name: 'Mac', info: async () => ({}) as never, call: async () => ({ v: 1, task: 'x' }) } as never), make(B));
  await assert.rejects(move({ task: 'whatever' }), (e: any) => e instanceof Unreachable && /Mac sent a schedule that could not be read/.test(e.message));
  const parsed = testing.readArrival({ checks: [{ need: 'key', name: 'K', state: 'warn', why: 'The key is not in the vault there' }], can: true, place: { project: 'p', folder: '/f' }, projects: [{ id: 'p', name: 'P', folder: '/f', match: 'linked' }], agents: [{ id: 'a', name: 'A' }], agent: 'a' }, 'NAS');
  assert.equal(parsed.projects[0].match, 'linked');
  assert.throws(() => testing.readArrival({ checks: [], can: true, place: { folder: '/f' }, projects: [{ id: 5 }] }, 'NAS'), /did not answer as Hydor does/);
  A.scheduler.remove(t.id);
});

test('the routes: plan and move over HTTP, with the machine itself as one side ("" is this server)', async () => {
  const hub = Fastify();
  hub.setErrorHandler((err: Error & { status?: number; statusCode?: number }, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ error: err.message }));
  scheduleMove.routes!({ ...A.deps, app: hub });
  await hub.ready();
  testing.sides((ref) => (ref === 'nas' ? make(B) : null));
  const t = sched(A, 'Over HTTP');
  const plan = (await hub.inject({ method: 'GET', url: `/api/machines/schedules/plan?from=&task=${t.id}&to=nas` })).json() as MovePlan;
  assert.deepEqual([plan.task.name, plan.from.machine, plan.to.machine, plan.can], ['Over HTTP', '', 'nas', true]);
  assert.ok(plan.from.name);
  const same = await hub.inject({ method: 'GET', url: `/api/machines/schedules/plan?from=nas&task=${t.id}&to=nas` });
  assert.equal(same.statusCode, 400);
  const client = await hub.inject({ method: 'GET', url: `/api/machines/schedules/plan?task=${t.id}&to=c:phone` });
  assert.deepEqual([client.statusCode, client.json().error], [400, 'A schedule can go only to a machine that this one can open']);
  const long = await hub.inject({ method: 'GET', url: `/api/machines/schedules/plan?task=${'x'.repeat(300)}&to=nas` });
  assert.equal(long.statusCode, 400);
  const res = await hub.inject({ method: 'POST', url: '/api/machines/schedules/move', payload: JSON.stringify({ task: t.id, to: 'nas' }), headers: { 'content-type': 'application/json' } });
  assert.equal(res.statusCode, 200, res.body);
  const moved = res.json() as Moved;
  assert.deepEqual([moved.machine, moved.machineName, moved.task.enabled], ['nas', 'NAS', true]);
  assert.deepEqual([ids(A), ids(B)], [[], ['Over HTTP']]);
  const bad = await hub.inject({ method: 'POST', url: '/api/machines/schedules/move', payload: JSON.stringify({ task: 5, to: 'nas' }), headers: { 'content-type': 'application/json' } });
  assert.equal(bad.statusCode, 400);
  // And back to this server from the other.
  testing.sides((ref) => (ref === 'nas' ? make(B) : null));
  const back = await hub.inject({ method: 'POST', url: '/api/machines/schedules/move', payload: JSON.stringify({ from: 'nas', task: moved.task.id, to: '' }), headers: { 'content-type': 'application/json' } });
  assert.equal(back.statusCode, 200, back.body);
  assert.deepEqual([ids(A), ids(B)], [['Over HTTP'], []]);
  assert.equal(A.scheduler.list()[0].enabled, true);
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n`, e);
    process.exit(1);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${passed}/${tests.length} move tests passed`);
process.exit(0);
