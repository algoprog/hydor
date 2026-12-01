// The hub for moving a schedule to another machine: the machine the app was opened on reads it from one machine (itself, '',
// or a machine of Settings → Machines), has the other make it paused, takes it away from the first, and only then turns it
// on, so it never runs on both and is never lost. shared/schedule-move.ts has the shapes; carry.ts is what each machine does.
//
//   carry (from) → arrival there says what is missing → arrive there (paused) → leave (from) → turn it on there
//
// When it cannot leave, the copy made there is deleted again: after asking the first machine whether the schedule is still
// there, because an answer that was lost on the way is not a no. When that cannot be known, the copy stays there, paused,
// and the error says so: a schedule can be on two machines then, but runs on one.
import { scheduleText } from '../../shared/automations.ts';
import type { MoveCheck, MoveNeed, MovePlan, MoveProject, MoveRequest, Moved } from '../../shared/schedule-move.ts';
import { isClientRef, type MachineRef } from '../../shared/transfer.ts';
import { HttpError } from '../auth.ts';
import type { Deps, Feature } from '../features/types.ts';
import { machineApi, RemoteError, selfName, Unreachable, type MachineApi } from '../spaces/transfer/endpoints.ts';
import { arrival as arrivalHere, arrive as arriveHere, carryOf, leave as leaveHere, readCarry, type Arrival, type Asked, type ScheduleCarry } from './carry.ts';

/** An error as the page should see it: this app's own stay, a machine that cannot be reached is a gateway's. */
function http(e: unknown): Error {
  if (e instanceof HttpError) return e;
  if (e instanceof Unreachable) return new HttpError(502, e.message);
  if (e instanceof RemoteError) return new HttpError(e.status >= 400 && e.status < 600 ? e.status : 502, e.message);
  return e as Error;
}
const status = (e: unknown) => (e instanceof HttpError || e instanceof RemoteError ? e.status : 0);
const words = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A schedule as the other machine says it stands now. */
interface TaskView {
  id: string;
  name: string;
  enabled: boolean;
  nextAt?: number;
}

/** One machine, as the hub talks to it: this server's own functions, or a machine of Settings → Machines over its API. */
export interface Side {
  ref: MachineRef;
  name: string;
  carry(task: string): Promise<ScheduleCarry>;
  arrival(a: Asked): Promise<Arrival>;
  arrive(a: Asked, from: string): Promise<TaskView>;
  leave(task: string, to: string): Promise<void>;
  enable(task: string): Promise<TaskView>;
}

const enc = encodeURIComponent;
const OLD = (what: string) => `to move schedules ${what}`;

let deps: Deps | null = null;
const dep = () => {
  if (!deps) throw new HttpError(503, 'The app is still starting');
  return deps;
};

const viewOf = (t: { id: string; name: string; enabled: boolean; nextAt?: number }): TaskView => ({ id: t.id, name: t.name, enabled: t.enabled, ...(t.nextAt ? { nextAt: t.nextAt } : {}) });

/** The task an answer holds ({ task }), checked. */
function readTask(x: unknown, what: string): TaskView {
  const t = (x as { task?: Record<string, unknown> } | null)?.task;
  if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !t.id || t.id.length > 200 || typeof t.name !== 'string' || t.name.length > 400 || typeof t.enabled !== 'boolean') throw new Unreachable(`${what} did not answer as Hydor does`);
  return viewOf({ id: t.id, name: t.name, enabled: t.enabled, nextAt: typeof t.nextAt === 'number' && Number.isFinite(t.nextAt) ? t.nextAt : undefined });
}

const NEEDS = new Set<MoveNeed>(['project', 'folder', 'agent', 'program', 'app', 'connection', 'key', 'watch', 'clock', 'webhook']);
const str = (x: unknown, max: number) => (typeof x === 'string' && x.length <= max ? x : null);

/** What a machine answers to "would it come here", checked: each part's type and length. */
function readArrival(x: unknown, what: string): Arrival {
  const bad = () => new Unreachable(`${what} did not answer as Hydor does`);
  const a = x as Record<string, any> | null;
  if (!a || typeof a !== 'object' || !Array.isArray(a.checks) || a.checks.length > 200 || typeof a.can !== 'boolean' || !a.place || typeof a.place !== 'object') throw bad();
  const checks: MoveCheck[] = a.checks.map((c: any) => {
    const need = c?.need as MoveNeed;
    const name = str(c?.name, 400);
    if (!NEEDS.has(need) || name === null || !['ok', 'warn', 'stop'].includes(c?.state)) throw bad();
    const why = c.why === undefined ? undefined : str(c.why, 600);
    if (why === null) throw bad();
    return { need, name, state: c.state, ...(why ? { why } : {}) };
  });
  const folder = str(a.place.folder, 4096);
  const project = a.place.project === undefined ? undefined : str(a.place.project, 100);
  if (folder === null || project === null) throw bad();
  const list = (v: unknown, max: number) => {
    if (v === undefined) return undefined;
    if (!Array.isArray(v) || v.length > max) throw bad();
    return v as Record<string, unknown>[];
  };
  const projects: MoveProject[] = (list(a.projects, 1000) ?? []).map((p) => {
    const id = str(p?.id, 100);
    const name = str(p?.name, 400);
    const f = str(p?.folder, 4096);
    if (id === null || name === null || f === null) throw bad();
    return { id, name, folder: f, ...(p.match === 'linked' || p.match === 'folder' || p.match === 'name' ? { match: p.match } : {}) };
  });
  const agents = list(a.agents, 1000)?.map((g) => {
    const id = str(g?.id, 120);
    const name = str(g?.name, 400);
    if (id === null || name === null) throw bad();
    return { id, name };
  });
  const agent = a.agent === undefined ? undefined : str(a.agent, 200);
  if (agent === null) throw bad();
  return { checks, place: { ...(project ? { project } : {}), folder }, projects, ...(agents ? { agents } : {}), ...(agent !== undefined ? { agent } : {}), can: a.can };
}

function localSide(): Side {
  const d = dep();
  return {
    ref: '',
    name: selfName(),
    carry: async (id) => carryOf(d, id),
    arrival: (a) => arrivalHere(d, a),
    arrive: async (a) => viewOf((await arriveHere(d, a)).task),
    leave: async (id, to) => void leaveHere(d, id, { to }),
    enable: async (id) => viewOf(d.scheduler.setEnabled(id, true)),
  };
}

/** A machine reached through its API (a stand-in in the tests). */
export function sideOf(m: MachineApi): Side {
  const ref = m.ref;
  const call = <T>(method: string, path: string, needs: string, body?: unknown) => m.call<T>(method, path, { ...(body !== undefined ? { body } : {}), needs });
  return {
    ref,
    name: m.name,
    carry: async (id) => {
      try {
        return readCarry(await call('GET', `/api/automations/tasks/${enc(id)}/carry`, OLD('from it')));
      } catch (e) {
        // A machine that sent something unreadable did not answer as Hydor does.
        if (e instanceof HttpError && e.status === 400) throw new Unreachable(`${m.name} sent a schedule that could not be read: ${e.message}`);
        throw e;
      }
    },
    arrival: async (a) => readArrival(await call('POST', '/api/automations/arrival', OLD('to it'), a), m.name),
    arrive: async (a, from) => readTask(await call('POST', '/api/automations/arrive', OLD('to it'), { ...a, from: from.slice(0, 80) }), m.name),
    leave: async (id, to) => void (await call('POST', `/api/automations/tasks/${enc(id)}/leave`, OLD('from it'), { to: to.slice(0, 80) })),
    enable: async (id) => readTask(await call('POST', `/api/automations/tasks/${enc(id)}/enabled`, OLD('to it'), { on: true }), m.name),
  };
}

/** Tests give their own machines. */
let fake: ((ref: MachineRef) => Side | null) | null = null;

/** A machine for a move: this server (''), or one of Settings → Machines. One that only uses this server cannot be opened from here. */
function side(ref: MachineRef, which: 'from' | 'to'): Side {
  if (isClientRef(ref)) throw new HttpError(400, which === 'to' ? 'A schedule can go only to a machine that this one can open' : 'A schedule can move only from a machine that this one can open');
  return fake?.(ref) ?? (ref === '' ? localSide() : sideOf(machineApi(ref)));
}

// ---- plan ----------------------------------------------------------------------------------------------------

interface Planned {
  src: Side;
  dst: Side;
  carry: ScheduleCarry;
  answer: Arrival;
  plan: MovePlan;
}

async function planFor(o: { from: MachineRef; task: string; to: MachineRef; project?: string; folder?: string; agent?: string }): Promise<Planned> {
  if (o.from === o.to) throw new HttpError(400, 'It is on that machine already: pick another machine');
  if (!o.task) throw new HttpError(400, 'Which schedule?');
  const src = side(o.from, 'from');
  const dst = side(o.to, 'to');
  const carry = await src.carry(o.task);
  const answer = await dst.arrival({ carry, project: o.project, folder: o.folder, agent: o.agent });
  const plan: MovePlan = {
    task: { id: o.task, name: carry.task.name, when: scheduleText(carry.task.schedule, carry.timezone), enabled: carry.task.enabled },
    from: { machine: o.from, name: src.name },
    to: { machine: o.to, name: dst.name },
    checks: answer.checks,
    place: answer.place,
    projects: answer.projects,
    ...(answer.agents ? { agents: answer.agents } : {}),
    ...(answer.agent !== undefined ? { agent: answer.agent } : {}),
    can: answer.can,
  };
  return { src, dst, carry, answer, plan };
}

// ---- move ----------------------------------------------------------------------------------------------------

/** Moves in progress, by machine and task: one at a time for the same schedule. */
const moving = new Set<string>();

/** Whether the schedule is still on its machine: 'there', 'gone' (it said no such task), or 'unknown' (no answer). */
async function stillThere(src: Side, task: string): Promise<'there' | 'gone' | 'unknown'> {
  try {
    await src.carry(task);
    return 'there';
  } catch (e) {
    if (status(e) === 404) return 'gone';
    return e instanceof Unreachable || !status(e) ? 'unknown' : 'there';
  }
}

async function move(r: MoveRequest): Promise<Moved> {
  const from = r.from ?? '';
  const lock = `${from}\n${r.task}`;
  if (moving.has(lock)) throw new HttpError(409, 'It is being moved already');
  moving.add(lock);
  try {
    const { src, dst, carry, plan } = await planFor({ from, task: r.task, to: r.to, project: r.project, folder: r.folder, agent: r.agent });
    const stop = plan.checks.find((c) => c.state === 'stop');
    if (!plan.can || stop) throw new HttpError(409, stop ? (stop.why ?? `${stop.name} is not there`) : 'It cannot move like this');

    // 1. Made there, paused. Nothing has changed here: a failure now leaves things as they were.
    const made = await dst.arrive({ carry, project: plan.place.project, ...(plan.place.project ? {} : { folder: plan.place.folder }), ...(plan.agent !== undefined ? { agent: plan.agent } : {}) }, src.name);

    // 2. Gone from here. When it cannot be, the copy there goes again, once it is known this one is still here.
    try {
      await src.leave(r.task, dst.name);
    } catch (e) {
      const why = words(e);
      const now = await stillThere(src, r.task);
      if (now === 'there') {
        try {
          await dst.leave(made.id, src.name);
        } catch (undo) {
          throw new HttpError(status(e) || 502, `It could not leave ${src.name} (${why}), so it stays there. A paused copy was made on ${dst.name} and could not be deleted again (${words(undo)}): delete it there.`);
        }
        throw new HttpError(status(e) || 502, `It stays on ${src.name}: it could not leave (${why}).`);
      }
      if (now === 'unknown') {
        throw new HttpError(502, `${src.name} did not answer, so it is not known whether “${carry.task.name}” is still there (${why}). A paused copy is on ${dst.name}: if it is still on ${src.name}, delete the copy; if not, turn the copy on.`);
      }
      // It was gone already: the answer was lost on the way, which is the same as it leaving.
    }

    // 3. On there, when it was on here.
    const out = (t: TaskView, why?: string): Moved => ({ task: t, machine: dst.ref, machineName: dst.name, ...(why ? { why } : {}) });
    if (!carry.task.enabled) return out(made, `It was paused on ${src.name}, so it is paused there too: turn it on when you want it to run`);
    try {
      return out(await dst.enable(made.id));
    } catch (e) {
      return out({ ...made, enabled: false }, `It could not be turned on (${words(e)}): turn it on there`);
    }
  } finally {
    moving.delete(lock);
  }
}

// ---- the routes ----------------------------------------------------------------------------------------------

export const scheduleMove: Feature = {
  id: 'schedule-move',
  routes(d) {
    deps = d;
    const q = (req: { query: unknown }) => (req.query ?? {}) as Record<string, string | undefined>;
    const given = (v: unknown, what: string, max: number): string | undefined => {
      if (v === undefined || v === null) return undefined;
      if (typeof v !== 'string' || v.length > max) throw new HttpError(400, `${what}: too long or not text`);
      return v;
    };
    d.app.get('/api/machines/schedules/plan', async (req) => {
      const a = q(req);
      try {
        return (await planFor({ from: given(a.from, 'from', 120) ?? '', task: given(a.task, 'task', 200) ?? '', to: given(a.to, 'to', 120) ?? '', project: given(a.project, 'project', 100), folder: given(a.folder, 'folder', 4096), agent: given(a.agent, 'agent', 200) })).plan;
      } catch (e) {
        throw http(e);
      }
    });
    d.app.post('/api/machines/schedules/move', async (req) => {
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        return await move({ from: given(b.from, 'from', 120) ?? '', task: given(b.task, 'task', 200) ?? '', to: given(b.to, 'to', 120) ?? '', project: given(b.project, 'project', 100), folder: given(b.folder, 'folder', 4096), agent: given(b.agent, 'agent', 200) });
      } catch (e) {
        throw http(e);
      }
    });
  },
};

/** For the tests: the hub's moves with its own sides. */
export const testing = {
  planFor,
  move,
  readArrival,
  sides: (f: typeof fake) => {
    fake = f;
  },
  locks: moving,
};
