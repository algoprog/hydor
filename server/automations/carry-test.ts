// Script tests for what each machine does when a schedule moves to another (carry.ts): what is carried (and that nothing secret
// is), the schedules that cannot move, every check a machine makes of one arriving, how a project, an agent, a program and an app
// map to those of the machine it comes to, the schedule made there paused with its notepad, watcher state and history, leaving,
// and what a machine refuses that another one sends. Machines in one process, each with its own database; run with a scratch
// folder (a test says so when it is not given one):
//   OUTDIR=dist/dev-engine node scripts/build-server.mjs server/automations/carry-test.ts
//   HOME=/tmp/hy-i30-c-t/home DATA_DIR=/tmp/hy-i30-c-t/data node dist/dev-engine/carry-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { MoveCheck, MoveNeed } from '../../shared/schedule-move.ts';
import type { AccountStatus } from '../../shared/types.ts';
import { initPrograms, resetPrograms } from '../agents/programs.ts';
import { saveAcpAgent } from '../agents/acp.ts';
import { saveApp } from '../apps/store.ts';
import { cleanRecipe } from '../../shared/apps.ts';
import { saveAssistant, setSettings } from '../assistants/store.ts';
import { saveConnection, setStatus } from '../connections/apps.ts';
import { catalogApp } from '../connections/catalog.ts';
import { saveSecret } from '../connections/vault.ts';
import { kvGet, kvSet } from '../db.ts';
import { saveAccount } from '../mail/accounts.ts';
import { createSpace, spaceById } from '../spaces/index.ts';
import { arrival, arrive, carryOf, leave, readAsked, readCarry, relUnder, type Asked, type Here, type ScheduleCarry } from './carry.ts';
import { finishRun, setRun, startRun } from './runs.ts';
import { makeMachine, type Machine } from './move-fixture.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/') || !process.env.HOME?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… and HOME=/tmp/… so nothing touches real data.');
  process.exit(2);
}
for (const d of [process.env.DATA_DIR, process.env.HOME]) {
  fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(d, { recursive: true });
}
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-carry-test-')));

// Two homes: what is under one is under the other by the same relative path.
const aHome = path.join(tmp, 'a-home');
const bHome = path.join(tmp, 'b-home');
const hereA: Here = { home: aHome, platform: 'linux' };
const hereB: Here = { home: bHome, platform: 'linux' };
const dir = (...p: string[]) => {
  fs.mkdirSync(path.join(...p), { recursive: true });
  return path.join(...p);
};
dir(aHome, 'work', 'shop');
dir(aHome, 'Inbox');
dir(aHome, 'Documents', 'plans');
dir(bHome, 'work', 'shop');
dir(bHome, 'Inbox');

let passed = 0;
const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);

let n = 0;
const machine = (tz: string) => makeMachine(`m${++n}`, tmp, tz);
const A = await machine('Europe/Athens');
const signed = { claude: true, codex: false };
initPrograms({ db: A.db, accounts: () => [undefined], account: async (p) => ({ agent: p, loggedIn: signed[p] }) as AccountStatus });

const SECRET = 'sk-live-very-secret-123';
saveSecret(A.db, { name: 'GITHUB_TOKEN', value: SECRET });
saveSecret(A.db, { name: 'UNUSED_KEY', value: 'other-secret-value' });
saveConnection(A.db, catalogApp('airtable')!, { status: 'ok' });
const scout = saveAssistant(A.db, { name: 'Paper scout', instructions: 'Read papers. Use SCOUT_KEY for the index.', connections: ['airtable'] });
saveSecret(A.db, { name: 'SCOUT_KEY', value: 'scout-secret-value' });
const shopA = createSpace(A.db, { name: 'Shop', folder: path.join(aHome, 'work', 'shop') });

const base = { agent: 'claude' as const, prompt: 'Check the orders with GITHUB_TOKEN', cwd: path.join(aHome, 'work', 'shop') };
const morning = A.scheduler.save({ ...base, name: 'Morning brief', schedule: { kind: 'daily', time: '08:00' }, extra: { space: shopA.id, assistant: scout.id, connections: { airtable: true }, capUsd: 2, folder: 'sidebar-1' }, origin: 'chat' });
A.db.prepare("update tasks set notepad = ?, watch_state = ? where id = ?").run('Last seen: order 42', JSON.stringify({ data: { seen: ['a', 'b'] }, at: 1700000000000, ok: true }), morning.id);
const run1 = startRun(A.db, { taskId: morning.id, trigger: 'schedule', input: 'PRIVATE INPUT' });
setRun(A.db, run1, { key: 'claude:session-1', summary: 'Found 3 orders' });
finishRun(A.db, run1, { status: 'done', summary: 'Found 3 orders', costUsd: 0.12, reply: 'THE WHOLE REPLY' });

const asked = (c: ScheduleCarry, o: Partial<Asked> = {}): Asked => ({ carry: c, ...o });
const check = (checks: MoveCheck[], need: MoveNeed) => checks.find((c) => c.need === need);
const checksOf = (checks: MoveCheck[], need: MoveNeed) => checks.filter((c) => c.need === need);

test('what is carried: the task, its notepad, watcher state, history, project, agent, program, keys, time zone; nothing secret', async () => {
  const c = carryOf(A.deps, morning.id, hereA);
  assert.equal(c.v, 1);
  assert.equal(c.task.name, 'Morning brief');
  assert.equal(c.task.enabled, true);
  assert.equal(c.task.origin, 'chat');
  assert.deepEqual(c.task.schedule, { kind: 'daily', time: '08:00' });
  assert.equal(c.notes, 'Last seen: order 42');
  assert.deepEqual((c.watchState as { data: unknown }).data, { seen: ['a', 'b'] });
  assert.equal(c.cwd, path.join(aHome, 'work', 'shop'));
  assert.equal(c.cwdRel, 'work/shop');
  assert.deepEqual(c.project, { id: shopA.id, name: 'Shop', folder: path.join(aHome, 'work', 'shop'), folderRel: 'work/shop' });
  assert.deepEqual(c.agent, { id: scout.id, name: 'Paper scout' });
  assert.deepEqual(c.program, { agent: 'claude', name: 'Claude Code' });
  assert.deepEqual(c.connections.map((k) => [k.id, k.use]), [['airtable', 'agent']]);
  assert.deepEqual(c.keys.sort(), ['GITHUB_TOKEN', 'SCOUT_KEY']);
  assert.equal(c.timezone, 'Europe/Athens');
  assert.deepEqual(c.machine, { home: aHome, platform: 'linux' });
  assert.equal(c.runs.length, 1);
  assert.deepEqual(c.runs[0], { trigger: 'schedule', startedAt: c.runs[0].startedAt, endedAt: c.runs[0].endedAt, status: 'done', summary: 'Found 3 orders', costUsd: 0.12 });
  const all = JSON.stringify(c);
  for (const secret of [SECRET, 'other-secret-value', 'scout-secret-value', 'PRIVATE INPUT', 'THE WHOLE REPLY', 'claude:session-1']) assert.equal(all.includes(secret), false, `${secret} must not be carried`);
  assert.equal(readCarry(JSON.parse(all)).task.name, 'Morning brief', 'what is carried is what is accepted');
});

test('a webhook goes without its signing secret, its address or its filter loss', async () => {
  const hook = A.scheduler.save({ ...base, name: 'Deploys', prompt: 'A deploy: {{body.ref}}', schedule: { kind: 'webhook', secret: 'whsec_topsecret', header: 'x-signature', filter: { path: 'body.action', value: 'opened' } } });
  assert.ok(hook.hookPath);
  const c = carryOf(A.deps, hook.id, hereA);
  assert.deepEqual(c.task.schedule, { kind: 'webhook', filter: { path: 'body.action', value: 'opened' } });
  assert.deepEqual(c.hook, { signed: true });
  const all = JSON.stringify(c);
  assert.equal(all.includes('whsec_topsecret'), false);
  assert.equal(all.includes(hook.hookPath!.replace('/hooks/', '')), false, 'the address is not carried');
  assert.equal(all.includes('hookPath'), false);
  // And a carry that has a signing secret in it is refused.
  const bad = JSON.parse(all);
  bad.task.schedule.secret = 'x';
  assert.throws(() => readCarry(bad), /secret does not travel/);
});

test('a schedule that posts into a conversation, one that refreshes a board and one that is running do not move', async () => {
  const into = A.scheduler.save({ ...base, name: 'Posts', schedule: { kind: 'every', minutes: 60 }, target: 'claude:chat-1' });
  assert.throws(() => carryOf(A.deps, into.id, hereA), (e: any) => e.status === 409 && /posts into a conversation/.test(e.message));
  A.scheduler.useBoards({ owns: (id: string) => id.startsWith('board-'), describe: () => ({ page: 'p', card: 'c', title: 'T', cardTitle: 'C' }) } as never);
  const board = A.scheduler.save({ ...base, name: 'Card', schedule: { kind: 'every', minutes: 60 } }, { as: 'board-p-c' });
  assert.throws(() => carryOf(A.deps, board.id, hereA), (e: any) => e.status === 409 && /board/.test(e.message));
  const busy = A.scheduler.save({ ...base, name: 'Busy', schedule: { kind: 'every', minutes: 60 } });
  const r = startRun(A.db, { taskId: busy.id, trigger: 'manual', input: 'x' });
  assert.throws(() => carryOf(A.deps, busy.id, hereA), (e: any) => e.status === 409 && e.message === 'It is running now: move it when the run has ended');
  assert.throws(() => leave(A.deps, busy.id, { to: 'NAS' }), (e: any) => e.status === 409 && /running now/.test(e.message));
  finishRun(A.db, r, { status: 'done' });
  assert.equal(carryOf(A.deps, busy.id, hereA).task.name, 'Busy');
  assert.throws(() => carryOf(A.deps, 'nope', hereA), (e: any) => e.status === 404);
});

test('a project: the one kept in sync with it, else the same folder, else the same name; none stops, and picking settles it', async () => {
  const c = { ...carryOf(A.deps, morning.id, hereA), agent: undefined };
  const B = await machine('UTC');
  const sameFolder = createSpace(B.db, { name: 'Webshop', folder: path.join(bHome, 'work', 'shop') });
  const sameName = createSpace(B.db, { name: 'shop', folder: dir(bHome, 'elsewhere') });
  const other = createSpace(B.db, { name: 'Other', folder: dir(bHome, 'other') });
  createSpace(B.db, { name: 'A group', members: [other.id] });
  let r = await arrival(B.deps, asked(c), hereB);
  assert.equal(check(r.checks, 'project')!.name, 'Webshop');
  assert.equal(r.place.project, sameFolder.id);
  assert.equal(r.place.folder, path.join(bHome, 'work', 'shop'));
  assert.deepEqual(r.projects.map((p) => [p.name, p.match]), [['Webshop', 'folder'], ['shop', 'name'], ['Other', undefined]], 'the matching first, groups left out');
  assert.equal(r.can, true);
  // The one kept in sync with it beats the others.
  const linked = createSpace(B.db, { name: 'Different', folder: dir(bHome, 'linked') });
  B.db.prepare('update spaces set data = ? where id = ?').run(JSON.stringify({ ...spaceById(B.db, linked.id)!, sync: { link: 'L1', by: { id: 'x', name: 'A' }, peer: { name: 'A', project: shopA.id, projectName: 'Shop' }, state: 'ok' } }), linked.id);
  const withMark = { ...c, project: { ...c.project!, sync: { link: 'L1', peer: linked.id } } };
  r = await arrival(B.deps, asked(withMark), hereB);
  assert.equal(r.place.project, linked.id);
  assert.equal(r.projects[0].match, 'linked');
  // Only the peer's id is known: still it.
  r = await arrival(B.deps, asked({ ...c, project: { ...c.project!, sync: { link: 'unknown', peer: linked.id } } }), hereB);
  assert.equal(r.place.project, linked.id);
  // The name alone.
  fs.rmSync(path.join(bHome, 'work', 'shop'), { recursive: true });
  B.db.prepare('delete from spaces where id = ?').run(sameFolder.id);
  r = await arrival(B.deps, asked(c), hereB);
  assert.equal(check(r.checks, 'project')!.name, 'shop');
  assert.equal(r.projects[0].match, 'name');
  // None: stop, in words; the plan still lists the projects.
  B.db.prepare('delete from spaces where id = ?').run(sameName.id);
  r = await arrival(B.deps, asked(c), hereB);
  assert.deepEqual(check(r.checks, 'project'), { need: 'project', name: 'Shop', state: 'stop', why: 'There is no such project there: pick one' });
  assert.equal(r.can, false);
  assert.ok(r.projects.some((p) => p.name === 'Other') && !r.projects.some((p) => p.name === 'A group'));
  // Picking one settles it; its folder comes with it; a pick that is not a project stops.
  r = await arrival(B.deps, asked(c, { project: other.id }), hereB);
  assert.equal(check(r.checks, 'project')!.state, 'ok');
  assert.deepEqual(r.place, { project: other.id, folder: path.join(bHome, 'other') });
  r = await arrival(B.deps, asked(c, { project: 'nope' }), hereB);
  assert.equal(check(r.checks, 'project')!.state, 'stop');
  // A project whose folder is gone stops.
  fs.rmSync(path.join(bHome, 'other'), { recursive: true });
  r = await arrival(B.deps, asked(c, { project: other.id }), hereB);
  assert.equal(check(r.checks, 'project')!.why, 'The project’s folder is not there');
  dir(bHome, 'work', 'shop');
});

test('a schedule that works in no project: the same folder under the home folder, the home stays home, a picked folder must exist', async () => {
  const B = await machine('Europe/Athens');
  const mk = (cwd: string) => carryOf(A.deps, A.scheduler.save({ ...base, cwd, name: `In ${cwd}`, schedule: { kind: 'every', minutes: 60 } }).id, hereA);
  let r = await arrival(B.deps, asked(mk(path.join(aHome, 'Documents', 'plans'))), hereB);
  assert.deepEqual(check(r.checks, 'folder'), { need: 'folder', name: path.join(bHome, 'Documents', 'plans'), state: 'stop', why: 'There is no such folder there' });
  assert.equal(r.can, false);
  assert.equal(r.place.folder, path.join(bHome, 'Documents', 'plans'), 'the folder it would have, to edit');
  dir(bHome, 'Documents', 'plans');
  r = await arrival(B.deps, asked(mk(path.join(aHome, 'Documents', 'plans'))), hereB);
  assert.equal(check(r.checks, 'folder')!.state, 'ok');
  assert.equal(r.place.folder, path.join(bHome, 'Documents', 'plans'));
  assert.deepEqual(r.projects, []);
  r = await arrival(B.deps, asked(mk(aHome)), hereB);
  assert.equal(r.place.folder, bHome);
  r = await arrival(B.deps, asked(mk(path.join(aHome, 'Documents', 'plans')), { folder: '~/Inbox' }), hereB);
  assert.equal(check(r.checks, 'folder')!.state, 'ok');
  assert.equal(r.place.folder, path.join(bHome, 'Inbox'));
  r = await arrival(B.deps, asked(mk(path.join(aHome, 'Documents', 'plans')), { folder: path.join(bHome, 'nowhere') }), hereB);
  assert.equal(check(r.checks, 'folder')!.state, 'stop');
  r = await arrival(B.deps, asked(mk(path.join(aHome, 'Documents', 'plans')), { folder: 'relative/path' }), hereB);
  assert.match(check(r.checks, 'folder')!.why!, /full path/);
});

test('a schedule whose project only its folder names: the project there, at its own folder and the same place in it; none and it works in a folder', async () => {
  const B = await machine('Europe/Athens');
  const sub = dir(aHome, 'work', 'shop', 'reports');
  const t = A.scheduler.save({ ...base, cwd: sub, name: 'By its folder', schedule: { kind: 'every', minutes: 60 } });
  const c = carryOf(A.deps, t.id, hereA);
  assert.deepEqual(c.project, { id: shopA.id, name: 'Shop', folder: path.join(aHome, 'work', 'shop'), folderRel: 'work/shop', byFolder: true });
  // A NAS: the project's copy (a shared folder, say) is at another path, outside the home folder, and named differently.
  const nas = dir(tmp, 'volume2', 'dev', 'shop');
  const linked = createSpace(B.db, { name: 'Shop on the NAS', folder: nas });
  B.db.prepare('update spaces set data = ? where id = ?').run(JSON.stringify({ ...spaceById(B.db, linked.id)!, sync: { link: 'L9', by: { id: 'x', name: 'A' }, peer: { name: 'A', project: shopA.id, projectName: 'Shop' }, state: 'ok', shared: true } }), linked.id);
  const marked = { ...c, project: { ...c.project!, sync: { link: 'L9', peer: linked.id } } };
  let r = await arrival(B.deps, asked(marked), hereB);
  assert.deepEqual([check(r.checks, 'project')!.state, r.place.project, r.place.folder, r.projects[0].match], ['ok', linked.id, nas, 'linked'], 'the folder in it is not there: the project’s own');
  dir(nas, 'reports');
  r = await arrival(B.deps, asked(readAsked({ carry: JSON.parse(JSON.stringify(marked)) }).carry), hereB);
  assert.equal(r.place.folder, path.join(nas, 'reports'), 'the same place in it');
  const { task } = await arrive(B.deps, asked(marked), hereB);
  assert.equal(task.cwd, path.join(nas, 'reports'));
  assert.equal(task.extra?.space, undefined, 'its folder says which project it is, there as here');
  // No such project there: the folder itself, the same place under the home folder or one that is given.
  const C = await machine('Europe/Athens');
  fs.rmSync(path.join(bHome, 'work'), { recursive: true, force: true });
  r = await arrival(C.deps, asked(c), hereB);
  assert.equal(check(r.checks, 'project'), undefined);
  assert.deepEqual([check(r.checks, 'folder')!.state, r.projects, r.can], ['stop', [], false]);
  assert.match(check(r.checks, 'folder')!.why!, /Neither the project “Shop” nor this folder is there/);
  r = await arrival(C.deps, asked(c, { folder: nas }), hereB);
  assert.deepEqual([check(r.checks, 'folder')!.state, r.place, r.can], ['ok', { folder: nas }, true]);
  dir(bHome, 'work', 'shop', 'reports');
  r = await arrival(C.deps, asked(c), hereB);
  assert.deepEqual([check(r.checks, 'folder')!.state, r.place], ['ok', { folder: path.join(bHome, 'work', 'shop', 'reports') }]);
  // In no project's folder: none is carried.
  assert.equal(carryOf(A.deps, A.scheduler.save({ ...base, cwd: path.join(aHome, 'Inbox'), name: 'In no project', schedule: { kind: 'every', minutes: 60 } }).id, hereA).project, undefined);
});

test('the agent: a built-in of the same id, an agent of the same id, one of the same name in scope; none stops with the agents to pick; no agent is allowed', async () => {
  const c = carryOf(A.deps, morning.id, hereA);
  const B = await machine('Europe/Athens');
  createSpace(B.db, { name: 'Shop', folder: path.join(bHome, 'work', 'shop') });
  const general = A.scheduler.save({ ...base, name: 'Gen', schedule: { kind: 'every', minutes: 60 }, extra: { assistant: 'general' } });
  let r = await arrival(B.deps, asked(carryOf(A.deps, general.id, hereA)), hereB);
  assert.deepEqual([check(r.checks, 'agent')!.state, r.agent], ['ok', 'general']);
  assert.equal(r.agents, undefined);
  // None of that name: stop, with the agents to pick (the built-ins, and the project-bound ones only for their project).
  const bound = saveAssistant(B.db, { name: 'Bound', instructions: 'x', projects: ['someone-elses'] });
  const reviewer = saveAssistant(B.db, { name: 'Reviewer', instructions: 'x' });
  r = await arrival(B.deps, asked(c), hereB);
  assert.deepEqual(check(r.checks, 'agent'), { need: 'agent', name: 'Paper scout', state: 'stop', why: 'There is no agent of that name there' });
  assert.ok(r.agents!.some((a) => a.id === 'general') && r.agents!.some((a) => a.id === reviewer.id), 'the ones that could be picked');
  assert.ok(!r.agents!.some((a) => a.id === bound.id), 'an agent bound to other projects is not offered');
  const free = saveAssistant(B.db, { name: 'paper SCOUT', instructions: 'x' });
  r = await arrival(B.deps, asked(c), hereB);
  assert.equal(r.agent, free.id, 'the same name, whatever its case');
  assert.equal(check(r.checks, 'agent')!.state, 'ok');
  assert.equal(r.agents, undefined);
  // The same id wins over the name: carry B's own list over, as one machine's agents kept in step have the same ids.
  kvSet(B.db, 'assistants.mine', JSON.stringify([{ id: scout.id, name: 'Renamed scout', icon: 'bot', description: '', instructions: 'x' }]));
  r = await arrival(B.deps, asked(c), hereB);
  assert.equal(r.agent, scout.id);
  assert.equal(r.agents, undefined);
  // Picked agents: one that is there settles it, one that is not stops, none ('') warns.
  kvSet(B.db, 'assistants.mine', '[]');
  r = await arrival(B.deps, asked(c, { agent: 'general' }), hereB);
  assert.deepEqual([check(r.checks, 'agent')!.state, r.agent, r.can], ['ok', 'general', true]);
  assert.ok(r.agents, 'the ones to pick stay in the answer');
  r = await arrival(B.deps, asked(c, { agent: 'nope' }), hereB);
  assert.equal(check(r.checks, 'agent')!.state, 'stop');
  r = await arrival(B.deps, asked(c, { agent: '' }), hereB);
  assert.deepEqual([check(r.checks, 'agent'), r.agent, r.can], [{ need: 'agent', name: 'No agent', state: 'warn', why: 'It starts without an agent' }, '', true]);
  // A schedule that starts as no agent has no agent check.
  const plain = A.scheduler.save({ ...base, name: 'Plain', schedule: { kind: 'every', minutes: 60 } });
  r = await arrival(B.deps, asked(carryOf(A.deps, plain.id, hereA)), hereB);
  assert.equal(check(r.checks, 'agent'), undefined);
  assert.equal(r.agent, undefined);
});

test('the program: signed in or not, an agent of More agents by id or name, and one that is not there at all stops', async () => {
  const B = await machine('Europe/Athens');
  const mkC = (o: Record<string, unknown>) => carryOf(A.deps, A.scheduler.save({ ...base, name: `P ${Math.random()}`, schedule: { kind: 'every', minutes: 60 }, ...o } as never).id, hereA);
  let r = await arrival(B.deps, asked(mkC({})), hereB);
  assert.deepEqual(check(r.checks, 'program'), { need: 'program', name: 'Claude Code', state: 'ok' });
  r = await arrival(B.deps, asked(mkC({ agent: 'codex' })), hereB);
  assert.deepEqual(check(r.checks, 'program'), { need: 'program', name: 'Codex', state: 'warn', why: 'It is not signed in there: its runs fail until you sign in' });
  assert.equal(r.can, true);
  // Custom is always there.
  r = await arrival(B.deps, asked(mkC({ agent: 'acp', acpAgent: 'console' })), hereB);
  assert.equal(check(r.checks, 'program')!.state, 'ok');
  // An agent of More agents: not here at all stops; by name it maps to its id here; its command must be found.
  const onA = saveAcpAgent(A.db, { name: 'Gemini CLI', command: process.execPath, args: [] });
  const c = mkC({ agent: 'acp', acpAgent: onA.id });
  assert.equal(c.program.name, 'Gemini CLI');
  r = await arrival(B.deps, asked(c), hereB);
  assert.deepEqual(check(r.checks, 'program'), { need: 'program', name: 'Gemini CLI', state: 'stop', why: 'It is not set up there: add it in Settings → More agents' });
  assert.equal(r.can, false);
  const onB = saveAcpAgent(B.db, { name: 'gemini cli', command: process.execPath, args: [] });
  r = await arrival(B.deps, asked(c), hereB);
  assert.equal(check(r.checks, 'program')!.state, 'ok');
  assert.equal(r.can, true);
  const made = await arrive(B.deps, asked(c, {}), hereB);
  assert.equal(made.task.acpAgent, onB.id, 'its id there is used');
  saveAcpAgent(B.db, { id: onB.id, name: 'gemini cli', command: '/nowhere/gemini-not-here', args: [] });
  r = await arrival(B.deps, asked(c), hereB);
  assert.equal(check(r.checks, 'program')!.state, 'warn');
});

test('an app: a ready-made one by id (installed or not), one of the user\'s by id or name (its id there is used); none stops', async () => {
  const apps = { id: (x: string) => x, name: (x: string) => x, start: async () => ({ id: 'r' }), ended: () => undefined };
  A.scheduler.useApps(apps);
  const B = await machine('Europe/Athens');
  B.scheduler.useApps(apps);
  const mk = (id: string) => carryOf(A.deps, A.scheduler.save({ ...base, name: `App ${id}`, schedule: { kind: 'every', minutes: 60 }, app: { id, inputs: { topic: 'x' } } } as never).id, hereA);
  const ready = mk('tpl:compare-products');
  assert.deepEqual(ready.app, { id: 'tpl:compare-products', name: 'tpl:compare-products', readyMade: true });
  assert.equal(check((await arrival(B.deps, asked(ready), hereB)).checks, 'program'), undefined, 'the app goes by its own program');
  let r = await arrival(B.deps, asked(ready), hereB);
  assert.deepEqual([check(r.checks, 'app')!.state, r.can], ['ok', true]);
  B.db.prepare("insert into kv (k, v) values ('apps.builtins', ?) on conflict(k) do update set v = excluded.v").run(JSON.stringify({ removed: ['compare-products'], quiet: [] }));
  r = await arrival(B.deps, asked(ready), hereB);
  assert.deepEqual([check(r.checks, 'app')!.state, check(r.checks, 'app')!.why], ['warn', 'It is not installed there: install it on the Apps page']);
  r = await arrival(B.deps, asked(mk('tpl:no-such-app-anywhere')), hereB);
  assert.deepEqual([check(r.checks, 'app'), r.can], [{ need: 'app', name: 'tpl:no-such-app-anywhere', state: 'stop', why: 'The app it runs is not there' }, false]);
  // One of the user's: found by its id there, else by its name; its id there is the one used.
  const mine = saveApp(B.db, { recipe: cleanRecipe({ name: 'Paper digest', agent: 'claude', fields: [{ id: 'topic', label: 'Topic', type: 'text', required: true }], answer: [], tools: null, limits: {} }) });
  const byName = { ...mk('tpl:compare-products'), app: { id: 'some-id-on-a', name: 'paper DIGEST', readyMade: false } };
  r = await arrival(B.deps, asked(byName), hereB);
  assert.deepEqual([check(r.checks, 'app')!.name, check(r.checks, 'app')!.state], ['Paper digest', 'ok']);
  const body = { ...byName, task: { ...byName.task, app: { id: 'some-id-on-a', inputs: { topic: 'x' } } } };
  createSpace(B.db, { name: 'Shop', folder: path.join(bHome, 'work', 'shop') });
  const made = await arrive(B.deps, asked({ ...body, project: undefined, agent: undefined, cwd: bHome, task: { ...body.task, cwd: bHome, extra: undefined } }), hereB);
  assert.equal(made.task.app!.id, mine.id);
  assert.deepEqual(made.task.app!.inputs, { topic: 'x' });
  r = await arrival(B.deps, asked({ ...byName, app: { id: mine.id, name: 'whatever', readyMade: false } }), hereB);
  assert.equal(check(r.checks, 'app')!.state, 'ok');
  r = await arrival(B.deps, asked({ ...byName, app: { id: 'gone', name: 'Not here', readyMade: false } }), hereB);
  assert.equal(check(r.checks, 'app')!.state, 'stop');
});

test('connections: ok, off, signed out and not connected there; a watcher\'s own account missing stops', async () => {
  const c = { ...carryOf(A.deps, morning.id, hereA), agent: undefined, project: undefined };
  const B = await machine('Europe/Athens');
  let r = await arrival(B.deps, asked(c), hereB);
  assert.deepEqual(check(r.checks, 'connection'), { need: 'connection', name: 'Airtable', state: 'warn', why: 'It is not connected there' });
  saveConnection(B.db, catalogApp('airtable')!, { status: 'ok' });
  r = await arrival(B.deps, asked(c), hereB);
  assert.equal(check(r.checks, 'connection')!.state, 'ok');
  B.db.prepare("update conn_apps set enabled = 0 where id = 'airtable'").run();
  r = await arrival(B.deps, asked(c), hereB);
  assert.deepEqual(check(r.checks, 'connection'), { need: 'connection', name: 'Airtable', state: 'warn', why: 'It is connected there but switched off' });
  setStatus(B.db, 'airtable', 'signin');
  r = await arrival(B.deps, asked(c), hereB);
  assert.match(check(r.checks, 'connection')!.why!, /signed out there/);
  assert.equal(r.can, true);
  // A watcher's account: missing, it cannot look.
  const w = { ...c, connections: [{ id: 'asana', name: 'Asana', use: 'watch' as const }] };
  r = await arrival(B.deps, asked(w), hereB);
  assert.deepEqual([check(r.checks, 'connection')!.state, r.can], ['stop', false]);
  // A watcher's mail address.
  const m = { ...c, connections: [{ id: 'me@example.com', name: 'me@example.com', use: 'mail' as const }] };
  r = await arrival(B.deps, asked(m), hereB);
  assert.deepEqual([check(r.checks, 'connection')!.state, r.can], ['stop', false]);
  saveAccount(B.db, { address: 'ME@example.com', username: 'me', imap: { host: 'imap.example.com', port: 993, secure: true }, smtp: { host: 'smtp.example.com', port: 465, secure: true } } as never, 'pw');
  r = await arrival(B.deps, asked(m), hereB);
  assert.equal(check(r.checks, 'connection')!.state, 'ok');
});

test('keys: in the vault there or not (only names travel)', async () => {
  const c = { ...carryOf(A.deps, morning.id, hereA), agent: undefined, project: undefined };
  const B = await machine('Europe/Athens');
  saveSecret(B.db, { name: 'GITHUB_TOKEN', value: 'b-side-value' });
  const r = await arrival(B.deps, asked(c), hereB);
  assert.deepEqual(checksOf(r.checks, 'key').map((k) => [k.name, k.state, k.why]), [
    ['GITHUB_TOKEN', 'ok', undefined],
    ['SCOUT_KEY', 'warn', 'The key is not in the vault there'],
  ]);
  assert.equal(r.can, true);
});

test('what it watches: a folder must be there (and is found under the home folder), a command runs on that machine', async () => {
  const B = await machine('Europe/Athens');
  const watch = (w: object) => carryOf(A.deps, A.scheduler.save({ ...base, name: `W ${Math.random()}`, schedule: { kind: 'watch', minutes: 15, watch: w } } as never).id, hereA);
  let r = await arrival(B.deps, asked(watch({ kind: 'folder', path: path.join(aHome, 'Inbox') })), hereB);
  assert.deepEqual(check(r.checks, 'watch'), { need: 'watch', name: path.join(bHome, 'Inbox'), state: 'ok' });
  r = await arrival(B.deps, asked(watch({ kind: 'folder', path: path.join(aHome, 'Missing') })), hereB);
  assert.deepEqual([check(r.checks, 'watch')!.state, check(r.checks, 'watch')!.why, r.can], ['stop', 'The folder it watches is not there', false]);
  r = await arrival(B.deps, asked(watch({ kind: 'command', command: 'ls' })), hereB);
  assert.deepEqual(check(r.checks, 'watch'), { need: 'watch', name: 'Its command', state: 'warn', why: 'Its command runs on that machine' });
  r = await arrival(B.deps, asked(watch({ kind: 'feed', url: 'https://example.com/feed.xml' })), hereB);
  assert.equal(check(r.checks, 'watch'), undefined);
});

test('what it watches in its project is the same place in the project there, wherever that one’s folder is', async () => {
  const B = await machine('Europe/Athens');
  // A NAS: the project's folder is at another path there, and not below the home folder.
  const nas = dir(tmp, 'volume3', 'dev', 'shop');
  dir(nas, 'incoming', 'orders');
  const linked = createSpace(B.db, { name: 'Shop on the NAS', folder: nas });
  B.db.prepare('update spaces set data = ? where id = ?').run(JSON.stringify({ ...spaceById(B.db, linked.id)!, sync: { link: 'L7', by: { id: 'x', name: 'A' }, peer: { name: 'A', project: shopA.id, projectName: 'Shop' }, state: 'ok', shared: true } }), linked.id);
  const watch = (p: string) => ({ ...carryOf(A.deps, A.scheduler.save({ ...base, name: `P ${Math.random()}`, cwd: shopA.folder, schedule: { kind: 'watch', minutes: 15, watch: { kind: 'folder', path: p } } } as never).id, hereA) });
  const asLinked = (c: ReturnType<typeof watch>) => ({ ...c, project: { ...c.project!, sync: { link: 'L7', peer: linked.id } } });
  for (const [from, to] of [
    [path.join(shopA.folder, 'incoming', 'orders'), path.join(nas, 'incoming', 'orders')],
    [shopA.folder, nas],
  ]) {
    const c = asLinked(watch(from));
    const r = await arrival(B.deps, asked(c), hereB);
    assert.equal(r.place.project, linked.id);
    assert.deepEqual(check(r.checks, 'watch'), { need: 'watch', name: to, state: 'ok' });
    const { task } = await arrive(B.deps, asked(c), hereB);
    assert.equal((task.schedule as { watch: { path: string } }).watch.path, to, 'and it watches it once it is there');
  }
  // One that is not in the project there goes by the home folder or its path, as before.
  const r = await arrival(B.deps, asked(asLinked(watch(path.join(shopA.folder, 'nowhere')))), hereB);
  assert.deepEqual([check(r.checks, 'watch')!.state, r.can], ['stop', false]);
  const inbox = await arrival(B.deps, asked(asLinked(watch(path.join(aHome, 'Inbox')))), hereB);
  assert.equal(check(inbox.checks, 'watch')!.name, path.join(bHome, 'Inbox'));
});

test('the clock: a time zone that differs warns for a schedule with a time, never for one without; a webhook warns of its new address', async () => {
  const c = carryOf(A.deps, morning.id, hereA);
  const same = await machine('Europe/Athens');
  const utc = await machine('UTC');
  assert.equal(check((await arrival(same.deps, asked(c), hereB)).checks, 'clock'), undefined);
  const w = check((await arrival(utc.deps, asked(c), hereB)).checks, 'clock')!;
  assert.equal(w.state, 'warn');
  assert.match(w.why!, /^Its times are in UTC there: 08:00 comes [23] hours later than here$/);
  const cron = A.scheduler.save({ ...base, name: 'Cron', schedule: { kind: 'cron', expr: '0 9 * * 1' } });
  assert.match(check((await arrival(utc.deps, asked(carryOf(A.deps, cron.id, hereA)), hereB)).checks, 'clock')!.why!, /^Its times are in UTC there: they come [23] hours later than here$/);
  const every = A.scheduler.save({ ...base, name: 'Every', schedule: { kind: 'every', minutes: 30 } });
  assert.equal(check((await arrival(utc.deps, asked(carryOf(A.deps, every.id, hereA)), hereB)).checks, 'clock'), undefined);
  const hook = A.scheduler.save({ ...base, name: 'Hooked', schedule: { kind: 'webhook' } });
  assert.deepEqual(check((await arrival(utc.deps, asked(carryOf(A.deps, hook.id, hereA)), hereB)).checks, 'webhook'), { need: 'webhook', name: 'Its address', state: 'warn', why: 'It gets a new address there: give it to what calls it' });
  const signedHook = A.scheduler.save({ ...base, name: 'Signed', schedule: { kind: 'webhook', secret: 'abc' } });
  assert.match(check((await arrival(utc.deps, asked(carryOf(A.deps, signedHook.id, hereA)), hereB)).checks, 'webhook')!.why!, /Its signing secret does not travel/);
});

test('arriving: made here paused, with a new id, its notepad, watcher state and history; the project and agent are those here; the key names never matter', async () => {
  const B = await machine('Europe/Athens');
  const shopB = createSpace(B.db, { name: 'Shop', folder: path.join(bHome, 'work', 'shop') });
  const general = A.scheduler.save({ ...base, name: 'Moves', schedule: { kind: 'watch', minutes: 15, watch: { kind: 'folder', path: path.join(aHome, 'Inbox') } }, extra: { space: shopA.id, assistant: 'general', capUsd: 3, folder: 'sidebar-1' }, origin: 'session' });
  A.db.prepare('update tasks set notepad = ?, watch_state = ? where id = ?').run('remember', JSON.stringify({ data: { files: ['x'] }, at: 5, ok: true }), general.id);
  const run = startRun(A.db, { taskId: general.id, trigger: 'watch', input: 'x' });
  finishRun(A.db, run, { status: 'silent', summary: 'Nothing new' });
  const c = carryOf(A.deps, general.id, hereA);
  const { task } = await arrive(B.deps, asked(c), hereB);
  assert.notEqual(task.id, general.id);
  assert.equal(task.enabled, false, 'paused');
  assert.equal(task.nextAt, undefined);
  assert.equal(task.origin, 'session');
  assert.equal(task.cwd, path.join(bHome, 'work', 'shop'));
  assert.deepEqual(task.extra, { space: shopB.id, assistant: 'general', capUsd: 3 }, 'its project and agent there; the sidebar folder of the other machine is gone');
  assert.deepEqual((task.schedule as { watch: { path: string } }).watch.path, path.join(bHome, 'Inbox'), 'the folder it watches there');
  assert.equal(B.scheduler.notes(task.id), 'remember');
  assert.deepEqual(B.scheduler.kept(task.id).watchState, { data: { files: ['x'] }, at: 5, ok: true });
  const runs = B.scheduler.runs(task.id);
  assert.deepEqual(runs.map((r) => [r.status, r.trigger, r.summary]), [['silent', 'watch', 'Nothing new']]);
  assert.equal(runs[0].key, undefined);
  assert.equal(runs[0].hasInput, false);
  assert.equal(B.scheduler.list().length, 1);
  // Turned on, it carries on where it was: the watcher's state is kept.
  const on = B.scheduler.setEnabled(task.id, true);
  assert.equal(on.enabled, true);
  assert.ok(on.nextAt);
  assert.deepEqual(B.scheduler.kept(task.id).watchState, { data: { files: ['x'] }, at: 5, ok: true });
  // The one that was here is untouched until it leaves.
  assert.equal(A.scheduler.task(general.id).enabled, true);
  // A paused one stays paused; a webhook gets an address of its own there.
  A.scheduler.setEnabled(morning.id, false);
  const hook = A.scheduler.save({ ...base, name: 'Hook', schedule: { kind: 'webhook' } });
  const made = await arrive(B.deps, asked(carryOf(A.deps, hook.id, hereA)), hereB);
  assert.ok(made.task.hookPath && made.task.hookPath !== A.scheduler.task(hook.id).hookPath);
  A.scheduler.setEnabled(morning.id, true);
});

test('arriving with something that stops is refused in words, and nothing is made', async () => {
  const c = carryOf(A.deps, morning.id, hereA);
  const B = await machine('Europe/Athens');
  await assert.rejects(arrive(B.deps, asked(c), hereB), (e: any) => e.status === 409 && /There is no such project there: pick one/.test(e.message));
  assert.equal(B.scheduler.list().length, 0);
  // A folder that is not a folder: Scheduler.save refuses it.
  const lone = carryOf(A.deps, A.scheduler.save({ ...base, name: 'Lone', schedule: { kind: 'every', minutes: 60 } }).id, hereA);
  await assert.rejects(arrive(B.deps, asked(lone, { folder: path.join(bHome, 'missing') }), hereB), /There is no such folder there/);
  assert.equal(B.scheduler.list().length, 0);
});

test('leaving deletes it as Delete does; one already gone is a 404; a body without the machine is refused', async () => {
  const t = A.scheduler.save({ ...base, name: 'Leaver', schedule: { kind: 'every', minutes: 60 } });
  const r = startRun(A.db, { taskId: t.id, trigger: 'schedule', input: 'x' });
  finishRun(A.db, r, { status: 'done' });
  assert.throws(() => leave(A.deps, t.id, {}), /to: this is not a schedule/);
  assert.throws(() => leave(A.deps, t.id, { to: 3 }), /to: this is not a schedule/);
  assert.deepEqual(leave(A.deps, t.id, { to: 'NAS' }), { ok: true });
  assert.throws(() => A.scheduler.task(t.id), (e: any) => e.status === 404);
  assert.equal(A.scheduler.runs(t.id).length, 0, 'its history goes with it');
  assert.throws(() => leave(A.deps, t.id, { to: 'NAS' }), (e: any) => e.status === 404);
  A.scheduler.useBoards({ owns: (id: string) => id.startsWith('board-'), describe: () => null } as never);
  assert.throws(() => leave(A.deps, 'board-p-c', { to: 'NAS' }), (e: any) => e.status === 409);
});

test('over HTTP: the routes answer, and bad bodies from another machine are refused in words', async () => {
  const B = await machine('UTC');
  createSpace(B.db, { name: 'Shop', folder: path.join(bHome, 'work', 'shop') });
  const get = await A.app.inject({ method: 'GET', url: `/api/automations/tasks/${morning.id}/carry` });
  assert.equal(get.statusCode, 200);
  const c = JSON.parse(get.body) as ScheduleCarry;
  const post = (m: Machine, url: string, body: unknown) => m.app.inject({ method: 'POST', url, payload: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
  const ok = await post(B, '/api/automations/arrival', { carry: c });
  assert.equal(ok.statusCode, 200);
  assert.ok(Array.isArray(JSON.parse(ok.body).checks));
  const refuse = async (url: string, body: unknown, words: RegExp) => {
    const r = await post(B, url, body);
    assert.equal(r.statusCode, 400, r.body);
    assert.match(JSON.parse(r.body).error, words);
  };
  await refuse('/api/automations/arrival', {}, /carry: this is not a schedule/);
  await refuse('/api/automations/arrival', { carry: { ...c, v: 2 } }, /update it there/);
  await refuse('/api/automations/arrival', { carry: { ...c, task: { ...c.task, agent: 'gpt' } } }, /task\.agent/);
  await refuse('/api/automations/arrival', { carry: { ...c, task: { ...c.task, name: 'x'.repeat(500) } } }, /task\.name/);
  await refuse('/api/automations/arrival', { carry: { ...c, runs: new Array(51).fill(c.runs[0]) } }, /runs: at most 50/);
  await refuse('/api/automations/arrival', { carry: { ...c, runs: [{ ...c.runs[0], status: 'running' }] } }, /runs\.status/);
  await refuse('/api/automations/arrival', { carry: { ...c, keys: ['not a key name'] } }, /keys/);
  await refuse('/api/automations/arrival', { carry: { ...c, timezone: 'Mars/Base' } }, /timezone/);
  await refuse('/api/automations/arrival', { carry: { ...c, cwdRel: '../../etc' }, project: 3 }, /project/);
  await refuse('/api/automations/arrival', { carry: { ...c, watchState: 'x' } }, /watchState/);
  await refuse('/api/automations/arrival', { carry: { ...c, project: { ...c.project, id: 5 } } }, /project\.id/);
  await refuse('/api/automations/arrive', { carry: c }, /from: the machine it comes from/);
  const odd = await post(B, '/api/automations/arrival', { carry: { ...c, cwdRel: '../../etc' } });
  assert.equal(odd.statusCode, 200, 'a path that climbs out of the home folder is dropped, not followed');
  assert.equal(readCarry({ ...c, cwdRel: '../../etc' }).cwdRel, undefined);
  assert.equal(readCarry({ ...c, project: { ...c.project, folderRel: '/etc' } }).project!.folderRel, undefined);
  assert.equal((await post(B, '/api/automations/tasks/nope/leave', { to: 'x' })).statusCode, 404);
  assert.throws(() => readAsked({ carry: c, folder: 5 }), /folder/);
});

test('relative paths: under the home folder as each system writes them', async () => {
  assert.equal(relUnder('/home/me', '/home/me/work/x', false), 'work/x');
  assert.equal(relUnder('/home/me', '/home/me', false), null);
  assert.equal(relUnder('/home/me', '/home/meme/x', false), null);
  assert.equal(relUnder('C:\\Users\\Me', 'c:\\users\\me\\Work\\x', true), 'Work/x');
  assert.equal(relUnder('/home/me/', '/elsewhere/x', false), null);
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n`, e);
    resetPrograms();
    process.exit(1);
  }
}
resetPrograms();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${passed}/${tests.length} carry tests passed`);
process.exit(0);
