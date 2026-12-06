// The hub: the server the user opened the app on, which reads a project from one machine and writes it to another (itself,
// '' , or a machine of Settings → Machines), with progress and a way to cancel, and keeps the copies of projects it was
// asked to keep in sync in step while both machines are on. shared/transfer.ts has the shapes; endpoints.ts says how a machine
// is asked; sync-endpoint.ts is what each machine does for a round.
//
// Transfers (copy, move, keep in sync, a shared folder) live in memory: the running ones and the last 20 that ended. A sync link
// is kept in this server's database (project_links, its files' last-known stats in project_link_files, its details, notes,
// settings and agents as last settled in the link's row) so a restart carries on where it was.
//
// A round of a link: both machines say what they hold (state) → merge against the base (twice when it needs hashes) →
// renames, removals, details, agents, settings and notes on each machine (one call each) → files copied (pulled from the
// machine that has them, pushed to the other, through tapBundle for progress) → the next base is settled from what happened and
// saved → marks on both projects. One round per link at a time, two links at once, the others wait their turn.
//
// A shared folder: both machines have the project's folder already, through paths of their own. Whether it is the same one is
// seen by a file put in it for a moment on one machine and looked for on the other (shared.ts); then its project there is found or
// made, and linked. Such a link never lists, watches or touches the folder: all the rest of the project is kept in step.
import crypto from 'node:crypto';
import type { Readable } from 'node:stream';
import fs from 'node:fs';
import path from 'node:path';
import type { NotifyEvent } from '../../../shared/types.ts';
import type { ArrivalPlace, CarryPlan, MachineRef, ProjectSyncMark, SendHow, SharedLook, SyncArea, SyncLink, SyncState, Transfer } from '../../../shared/transfer.ts';
import { isClientRef } from '../../../shared/transfer.ts';
import { isGroup } from '../../../shared/spaces.ts';
import { findAssistant } from '../../assistants/store.ts';
import { HttpError } from '../../auth.ts';
import { config } from '../../config.ts';
import type { DB } from '../../db.ts';
import type { Deps, Feature } from '../../features/types.ts';
import { machineId } from '../../machines.ts';
import { spaceById } from '../index.ts';
import { mergeAgents, pairsOf, settleAgents, stable, type AgentPair, type AgentsOutcome } from './agents-merge.ts';
import { arrivalPlace } from './arrive.ts';
import { endpointOf, isGone, LONG, RemoteError, SHORT, selfName, transferClients, transferMachines, Unreachable, useTransferLocal, wordsOf, type Endpoint, type ProjectAbout } from './endpoints.ts';
import { keyOf, mergeDetails, mergeFiles, mergeNotes, mergeSettings, noFolderOps, settingsBaseOf, settle, type Base, type BaseEntry, type FilePlan, type Outcome, type SettingsBase } from './merge.ts';
import { checkedAgents, checkedAgentsResult, checkedSettings } from './sync-agents.ts';
import { setSyncMark, syncRoutes, type ApplyBody, type ApplyResult } from './sync-endpoint.ts';
import { MAX_WATCHED_DIRS, startPeerWatch } from './peer-watch.ts';
import { sizeWords } from './safe.ts';
import { newMark, NOT_SAME, type MarkLook } from './shared.ts';
import { BundleError, tapBundle } from './stream.ts';

const enc = encodeURIComponent;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const newId = () => crypto.randomBytes(5).toString('hex');
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

let deps: Deps | null = null;
const dep = () => {
  if (!deps) throw new HttpError(503, 'The app is still starting');
  return deps;
};

/** An error as the page should see it: this app's own errors stay, a machine that cannot be reached is a gateway's. */
function http(e: unknown): Error {
  if (e instanceof HttpError) return e;
  if (e instanceof Unreachable) return new HttpError(502, e.message);
  if (e instanceof RemoteError) return new HttpError(e.status >= 400 && e.status < 600 ? e.status : 502, e.message);
  if (isGone(e)) return new HttpError(404, 'No such project');
  return e as Error;
}

// ---- where things are, in words ------------------------------------------------------------------------------

/** `p` under `home` as the other machine's system writes it ('/' between parts), or null. */
function relUnder(home: string, p: string, windows: boolean): string | null {
  const norm = (x: string) => x.replace(/\\/g, '/').replace(/\/+$/, '');
  const h = norm(home);
  const q = norm(p);
  if (!h) return null;
  const [hh, qq] = windows ? [h.toLowerCase(), q.toLowerCase()] : [h, q];
  return qq.startsWith(hh + '/') ? q.slice(h.length + 1) : null;
}

const projectUrl = (machine: MachineRef, id: string) => (machine ? `/m/${enc(machine)}/projects/${enc(id)}` : `/projects/${enc(id)}`);

function notice(n: Pick<NotifyEvent, 'kind' | 'title' | 'body' | 'url'>) {
  dep().sessions.emit('notify', { key: '', agent: 'claude', at: Date.now(), ownWords: true, ...n } satisfies NotifyEvent);
}

/** At most `per` ms between two calls: the last one is never lost. */
function throttled(per: number) {
  const last = new Map<string, number>();
  const timers = new Map<string, NodeJS.Timeout>();
  return (key: string, fn: () => void, force = false) => {
    const now = Date.now();
    clearTimeout(timers.get(key));
    timers.delete(key);
    const wait = (last.get(key) ?? 0) + per - now;
    if (force || wait <= 0) {
      last.set(key, now);
      fn();
    } else {
      const t = setTimeout(() => {
        timers.delete(key);
        last.set(key, Date.now());
        fn();
      }, wait);
      t.unref();
      timers.set(key, t);
    }
  };
}

// ---- plan ----------------------------------------------------------------------------------------------------

interface Planned {
  src: Endpoint;
  dst: Endpoint;
  plan: CarryPlan;
  place: ArrivalPlace;
}

/** What it would carry from one machine and where it would go on the other. */
async function planFor(o: { from: MachineRef; project: string; to: MachineRef; leaveOut: boolean; also: boolean }): Promise<Planned> {
  if (o.from === o.to) throw new HttpError(400, 'It is on that machine already: pick another machine');
  const src = endpointOf(o.from);
  const dst = endpointOf(o.to);
  const [srcInfo] = await Promise.all([src.info(), dst.info()]);
  const plan = await src.plan(o.project, { leaveOut: o.leaveOut, also: o.also });
  const windows = srcInfo.platform === 'win32';
  const rel = relUnder(srcInfo.home, plan.project.folder, windows);
  // Its other folders: where each goes under the other's home, '' for one that cannot go (by its position among them).
  const alsoRels = plan.also.map((a) => (a.home ? (relUnder(srcInfo.home, a.path, windows) ?? '') : ''));
  const place = await dst.place({ name: plan.project.name, ...(rel ? { rel } : {}), ...(o.also && alsoRels.length ? { also: alsoRels } : {}) });
  return { src, dst, plan, place };
}

// ---- transfers -----------------------------------------------------------------------------------------------

interface Running {
  t: Transfer;
  ac: AbortController;
  cancelled: boolean;
  /** Handed over by a machine of Settings → Machines that this one runs the sending for: its id there, and the id of the mirror it keeps. */
  handedFrom?: { machine: string; id: string };
  /**
   * The mirror of a sending that a machine that uses this one runs (it cannot be reached from here): that machine's ref, the
   * transfer's id there, and the timer that ends it when the machine stays away.
   */
  handedTo?: { ref: string; remote?: string; lost?: NodeJS.Timeout };
}
const transfers = new Map<string, Running>();
const tell = throttled(250);
const tellBack = throttled(250);

function emitTransfer(r: Running, force = false) {
  tell(`t:${r.t.id}`, () => dep().broadcast({ t: 'feature', id: 'transfers', data: { transfer: structuredClone(r.t) } }), force);
  relay(r, force);
}

/** A handed-over sending tells the machine that handed it over how it goes (it keeps the mirror there). */
function relay(r: Running, force = false) {
  const h = r.handedFrom;
  if (!h) return;
  tellBack(
    `h:${r.t.id}`,
    () => {
      try {
        transferMachines()?.get(h.machine).tell({ t: 'transfer', handoff: h.id, transfer: structuredClone(r.t) });
      } catch {
        // The machine was taken out of the list, or its socket is down: it is told again when the socket is back.
      }
    },
    force,
  );
}

/** The running transfers and the last 20 that ended, newest first. */
const listTransfers = () => [...transfers.values()].map((r) => structuredClone(r.t)).sort((a, b) => b.startedAt - a.startedAt);

function trimTransfers() {
  const ended = [...transfers.values()].filter((r) => r.t.endedAt).sort((a, b) => b.t.endedAt! - a.t.endedAt!);
  for (const r of ended.slice(20)) transfers.delete(r.t.id);
}

interface SendBody {
  from?: unknown;
  project?: unknown;
  to?: unknown;
  how?: unknown;
  folder?: unknown;
  leaveOut?: unknown;
  also?: unknown;
}

const HOWS: SendHow[] = ['copy', 'sync', 'move', 'shared'];
const HOW_WORDS = 'how: copy, sync, move or shared';
const isAbs = (p: string) => /^([\\/]|[A-Za-z]:[\\/])/.test(p);

/** Fails when a project's folder is one another machine has too: moving it would put that machine's files in the Trash. */
function notShared(machine: MachineRef, project: string, mark?: { shared?: boolean; peer: { name: string } } | null) {
  const own = [...lives.values()].find((l) => l.row.shared && (machine === '' ? l.row.here === project : l.row.machine === machine && l.row.there === project));
  const other = own ? (machine === '' ? own.row.machineName : selfName()) : mark?.shared ? mark.peer.name : null;
  if (other) throw new HttpError(409, `Its folder is shared with ${other}: stop that first`);
}

/** Fails when this project is being sent from there already. */
function notBusy(project: string, from: MachineRef) {
  const busy = [...transfers.values()].find((r) => !r.t.endedAt && r.t.project.id === project && r.t.from.machine === from);
  if (busy) throw new HttpError(409, `“${busy.t.project.name}” is being sent already`);
}

async function send(b: SendBody, o: { handedFrom?: { machine: string; id: string } } = {}): Promise<Transfer> {
  const from = typeof b.from === 'string' ? b.from : '';
  const to = typeof b.to === 'string' ? b.to : '';
  const project = typeof b.project === 'string' ? b.project : '';
  const how = b.how as SendHow;
  if (!project) throw new HttpError(400, 'Which project?');
  if (!HOWS.includes(how)) throw new HttpError(400, HOW_WORDS);
  if (how === 'sync' && from !== '' && to !== '') throw new HttpError(400, 'One of the two must be this machine to keep them in sync');
  if (how === 'shared') return sendShared(b, { from, to, project });
  if (isClientRef(to)) return handOff(b, { from, to, project, how });
  notBusy(project, from);
  if (how === 'move') notShared(from, project);
  const leaveOut = b.leaveOut !== false;
  const also = b.also === true;
  let planned: Planned;
  try {
    planned = await planFor({ from, project, to, leaveOut, also });
  } catch (e) {
    throw http(e);
  }
  const { src, dst, plan, place } = planned;
  // Planning yields to other requests; check again before reserving the transfer.
  notBusy(project, from);
  if (how === 'move') notShared(from, project, plan.sync);
  // A disk that is too small is said here: arrive() finds out mid-upload, which the sender sees as a connection reset.
  if (place.free != null && place.free < plan.total.bytes) throw new HttpError(507, `${dst.name} has ${sizeWords(place.free)} free; the project needs ${sizeWords(plan.total.bytes)}`);
  if (how === 'sync') {
    const owned = from === '' ? [...lives.values()].filter((l) => l.row.here === project) : [];
    const machines = transferMachines()?.list() ?? [];
    const identity = (ref: string) => machines.find((m) => m.id === ref)?.status.id;
    const targetId = identity(to);
    if (owned.some((l) => l.row.machine === to || (targetId && identity(l.row.machine) === targetId))) throw new HttpError(409, 'This project is already kept in sync with that machine');
    if (owned.some((l) => l.row.shared)) throw new HttpError(409, 'Stop the shared-folder link first');
    if (plan.sync && (!owned.some((l) => l.row.id === plan.sync!.link) || plan.sync.shared)) throw new HttpError(409, `“${plan.project.name}” is kept in sync with ${plan.sync.peer.name} already: stop that first`);
    if (owned.length && !plan.sync) throw new HttpError(409, 'The existing sync link has no mark: stop it before adding another');
  }
  const folder = typeof b.folder === 'string' && b.folder.trim() ? b.folder.trim() : place.folder;
  if (!isAbs(folder)) throw new HttpError(400, 'Where on that machine? Give the whole path of a new or empty folder');
  const r: Running = {
    ac: new AbortController(),
    cancelled: false,
    ...(o.handedFrom ? { handedFrom: o.handedFrom } : {}),
    t: {
      id: newId(),
      how,
      from: { machine: from, name: src.name },
      to: { machine: to, name: dst.name },
      project: { id: project, name: plan.project.name },
      state: 'sending',
      done: { files: 0, bytes: 0 },
      total: { files: plan.total.files, bytes: plan.total.bytes },
      startedAt: Date.now(),
    },
  };
  transfers.set(r.t.id, r);
  void runTransfer(r, planned, { folder, leaveOut, also });
  return structuredClone(r.t);
}

async function runTransfer(r: Running, p: Planned, o: { folder: string; leaveOut: boolean; also: boolean }) {
  const { t } = r;
  const { src, dst, place } = p;
  const signal = r.ac.signal;
  let bundle: Readable | null = null;
  let tapped: Readable | null = null;
  try {
    emitTransfer(r, true);
    bundle = await src.bundle(t.project.id, { leaveOut: o.leaveOut, also: o.also }, signal);
    tapped = tapBundle(bundle, (n) => {
      t.done = { files: n.files, bytes: n.bytes };
      emitTransfer(r);
    });
    const arrived = await dst.arrive(tapped, { folder: o.folder, how: t.how, from: src.name, ...(o.also && place.also ? { also: place.also } : {}), signal });
    t.state = 'finishing';
    t.done = { files: arrived.files, bytes: arrived.bytes };
    t.result = { project: arrived.project.id, folder: arrived.project.folder, leftOut: arrived.leftOut };
    emitTransfer(r, true);
    if (t.how === 'move') {
      try {
        const left = await src.leave(t.project.id, t.to.machine);
        t.result.trashed = left.trashed;
        if (left.kept) t.result.kept = left.kept;
      } catch (e) {
        t.result.kept = `It is on ${dst.name} now, but it could not leave ${src.name}: ${wordsOf(e)}`;
      }
    }
    if (t.how === 'sync') {
      const here = t.from.machine === '' ? t.project.id : arrived.project.id;
      const there = t.from.machine === '' ? arrived.project.id : t.project.id;
      const remote = t.from.machine === '' ? t.to : t.from;
      const link = await createLink({ here, there, machine: remote.machine, machineName: remote.name, hereName: t.project.name, thereName: arrived.project.name, first: t.from.machine === '' ? 'a' : 'b' });
      t.result.link = link.id;
    }
    t.state = 'done';
    t.endedAt = Date.now();
    emitTransfer(r, true);
    notice({
      kind: 'done',
      title: `“${t.project.name}” is on ${dst.name} now`,
      body: arrived.leftOut.length ? `${plural(arrived.leftOut.length, 'thing')} could not be placed there` : t.result.kept ? t.result.kept : '',
      url: projectUrl(t.to.machine, arrived.project.id),
    });
  } catch (e) {
    // The source's file handles are let go at once, whoever failed.
    tapped?.destroy();
    bundle?.destroy();
    t.endedAt = Date.now();
    if (r.cancelled || signal.aborted) {
      t.state = 'cancelled';
    } else {
      t.state = 'failed';
      t.error = wordsOf(e);
      notice({ kind: 'failed', title: `Could not send “${t.project.name}” to ${dst.name}`, body: t.error, url: projectUrl(t.from.machine, t.project.id) });
    }
    emitTransfer(r, true);
  } finally {
    trimTransfers();
  }
}

async function cancelTransfer(id: string): Promise<Transfer> {
  const r = transfers.get(id);
  if (!r) throw new HttpError(404, 'No such transfer');
  if (r.t.endedAt) return structuredClone(r.t);
  if (r.t.state !== 'sending') throw new HttpError(409, 'It is almost done: it cannot be stopped now');
  if (r.handedTo) {
    // It runs on the other machine: that one is asked to stop; it tells how it ended.
    const { ref, remote } = r.handedTo;
    if (!remote) throw new HttpError(409, 'It is only starting: try again in a moment');
    try {
      mergeHanded(r, (await transferClients()!.call(ref, 'cancel', { transfer: remote }, SHORT)) as Transfer);
    } catch (e) {
      throw http(e);
    }
    return structuredClone(r.t);
  }
  r.cancelled = true;
  r.ac.abort();
  return structuredClone(r.t);
}

// ---- a shared folder: both machines have it already -----------------------------------------------------------

/** Fails when a project cannot be linked with another at all, in words. */
function linkable(p: { name: string; group: boolean; sync?: { peer: string } | null }) {
  if (p.group) throw new HttpError(400, 'A group can’t be linked: link its projects one by one');
  if (p.sync) throw new HttpError(409, `“${p.name}” is kept in sync with ${p.sync.peer} already: stop that first`);
}

/**
 * A machine that uses this one, and does not let this one open it, is never linked from here: what it has of the folder (notes, agents,
 * skills, a project it may have of it) would come here without its person's word. From its own Hydor it can be.
 */
function notClient(to: MachineRef) {
  if (isClientRef(to)) throw new HttpError(400, `Link it from Hydor on ${transferClients()?.get(to)?.name ?? 'that machine'}: this machine can't open it`);
}

interface SharedEnds {
  src: Endpoint;
  dst: Endpoint;
  about: ProjectAbout;
}

/** The two machines and the project, checked: two machines, one of them this one, and a project that can be linked. */
async function sharedEnds(o: { from: MachineRef; project: string; to: MachineRef }): Promise<SharedEnds> {
  if (!o.project) throw new HttpError(400, 'Which project?');
  if (o.from === o.to) throw new HttpError(400, 'It is on that machine already: pick another machine');
  if (o.from !== '' && o.to !== '') throw new HttpError(400, 'One of the two must be this machine to link them');
  notClient(o.to);
  const src = endpointOf(o.from);
  const dst = endpointOf(o.to);
  const [a, b] = await Promise.all([src.info(), dst.info()]);
  // One machine under two names would be linked with itself.
  if (a.id && a.id === b.id) throw new HttpError(400, 'It is on that machine already: pick another machine');
  const about = await src.about(o.project);
  linkable(about);
  return { src, dst, about };
}

/** A folder there as the person gave it, or none. */
const givenFolder = (v: unknown): string | undefined => {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) return undefined;
  if (typeof v !== 'string' || v.length > 4096 || v.includes('\0') || !isAbs(v.trim())) throw new HttpError(400, 'Where is its folder on that machine? Give its whole path');
  return v.trim();
};

/**
 * Puts a file in the project's folder for a moment, looks for it on the other machine (in `folder`, or among the folders it
 * knows), and hands on what that says while the file is still there. When nothing can be written in the folder from where the
 * project is, the file is put in `folder` on the other machine and looked for here. It is taken away whatever happens.
 */
async function withMark<T>({ src, dst, about }: SharedEnds, folder: string | undefined, then: (look: SharedLook, mark: { name: string; text: string }) => Promise<T>): Promise<T> {
  const mark = newMark();
  const drops: (() => Promise<void>)[] = [];
  const no = (f: string | null, why: string): SharedLook => ({ folder: f, same: false, why });
  const outcome = (look: MarkLook): SharedLook => {
    if (!look.same || !look.folder) {
      if (!folder) return no(null, 'Give its path there');
      return no(folder, look.exists ? NOT_SAME : `There is no folder at ${folder} on ${dst.name}`);
    }
    const p = look.project;
    return { folder: look.folder, same: true, ...(p ? { project: { id: p.id, name: p.name } } : {}), ...(p?.synced ? { why: `“${p.name}” is kept in sync with ${p.synced} there already: stop that there first` } : {}) };
  };
  const look = async (): Promise<SharedLook> => {
    drops.push(() => src.dropMark(about.folder, mark.name));
    const put = await src.putMark(about.folder, mark.name, mark.text);
    if (put.put) return outcome(await dst.lookMark({ ...mark, ...(folder ? { folder } : {}), hint: about.folder.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? '' }));
    if (put.why === 'missing') throw new HttpError(400, `The folder of “${about.name}” is not there now (${about.folder})`);
    if (!folder) return no(null, 'Give its path there');
    drops.push(() => dst.dropMark(folder, mark.name));
    const there = await dst.putMark(folder, mark.name, mark.text);
    if (!there.put) return no(folder, there.why === 'missing' ? `There is no folder at ${folder} on ${dst.name}` : "Neither machine can write in that folder, so Hydor can't tell that it is the same one");
    const here = await src.lookMark({ ...mark, folder: about.folder });
    // Its own mark: what that machine says of the folder's project.
    return here.same ? outcome(await dst.lookMark({ ...mark, folder })) : no(folder, NOT_SAME);
  };
  try {
    return await then(await look(), mark);
  } finally {
    await Promise.all(drops.map((f) => f().catch(() => {})));
  }
}

/** Where the folder of a project is on another machine, and whether it is the same one (POST /api/machines/projects/shared/look). */
async function sharedLook(b: SendBody): Promise<SharedLook> {
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  const folder = givenFolder(b.folder);
  const ends = await sharedEnds({ from: text(b.from), project: text(b.project), to: text(b.to) });
  return withMark(ends, folder, async (look) => look);
}

/** Links a project with the one another machine has, or gets, of the same folder: nothing is copied. */
async function sendShared(b: SendBody, o: { from: MachineRef; to: MachineRef; project: string }): Promise<Transfer> {
  const { from, to, project } = o;
  if (from !== '' && to !== '') throw new HttpError(400, 'One of the two must be this machine to link them');
  notClient(to);
  const folder = givenFolder(b.folder);
  if (!folder) throw new HttpError(400, 'Where is its folder on that machine? Give its whole path');
  notBusy(project, from);
  let ends: SharedEnds;
  try {
    ends = await sharedEnds({ from, project, to });
  } catch (e) {
    throw http(e);
  }
  // Two asked for at once: the second finds the first at work.
  notBusy(project, from);
  const r: Running = {
    ac: new AbortController(),
    cancelled: false,
    t: {
      id: newId(),
      how: 'shared',
      from: { machine: from, name: ends.src.name },
      to: { machine: to, name: ends.dst.name },
      project: { id: project, name: ends.about.name },
      state: 'finishing',
      done: { files: 0, bytes: 0 },
      total: { files: 0, bytes: 0 },
      startedAt: Date.now(),
    },
  };
  transfers.set(r.t.id, r);
  void runShared(r, ends, folder);
  return structuredClone(r.t);
}

async function runShared(r: Running, ends: SharedEnds, folder: string) {
  const { t } = r;
  const { src, dst } = ends;
  try {
    emitTransfer(r, true);
    // Read first: the mark is there for a minute at most.
    const s = await src.state(t.project.id, { files: false });
    const joined = await withMark(ends, folder, async (look, mark) => {
      if (look.why || !look.same || !look.folder) throw new HttpError(409, look.why ?? NOT_SAME);
      return dst.joinShared({ folder: look.folder, ...mark, details: s.details, ...(s.settings ? { settings: s.settings } : {}) });
    });
    const sent = t.from.machine === '';
    const here = sent ? t.project.id : joined.project.id;
    const there = sent ? joined.project.id : t.project.id;
    const remote = sent ? t.to : t.from;
    const mine = spaceById(dep().db, here);
    if (!mine) throw new HttpError(404, 'No such project');
    linkable({ name: mine.name, group: isGroup(mine), sync: mine.sync && { peer: mine.sync.peer.name } });
    const link = await createLink({ here, there, machine: remote.machine, machineName: remote.name, hereName: sent ? t.project.name : joined.project.name, thereName: sent ? joined.project.name : t.project.name, first: sent ? 'a' : 'b', shared: true });
    t.result = { project: joined.project.id, folder: joined.project.folder, leftOut: [], link: link.id, ...(joined.made ? {} : { joined: true }) };
    t.state = 'done';
    t.endedAt = Date.now();
    emitTransfer(r, true);
    notice({ kind: 'done', title: `“${t.project.name}” is linked with ${sent ? dst.name : src.name} now`, body: '', url: projectUrl('', here) });
  } catch (e) {
    t.endedAt = Date.now();
    t.state = 'failed';
    t.error = wordsOf(e);
    notice({ kind: 'failed', title: `Could not link “${t.project.name}” with ${dst.name}`, body: t.error, url: projectUrl(t.from.machine, t.project.id) });
    emitTransfer(r, true);
  } finally {
    trimTransfers();
  }
}

// ---- handed over: a machine that uses this one runs the sending -----------------------------------------------

/** How long a machine may stay away before a sending it runs for this one counts as lost. */
const LOST_AFTER = 3 * 60_000;
const STATES_ENDED = ['done', 'failed', 'cancelled'];

/** Sending to a machine that uses this one: it is handed the job, and this keeps a mirror of its transfer for the page. */
async function handOff(b: SendBody, o: { from: MachineRef; to: MachineRef; project: string; how: SendHow }): Promise<Transfer> {
  const clients = transferClients();
  if (!clients) throw new HttpError(503, 'The app is still starting');
  if (o.from !== '') throw new HttpError(400, 'A machine that uses this one takes projects only from this machine’s own pages');
  const c = clients.get(o.to);
  if (!c) throw new HttpError(404, 'That machine is not connected now: open Hydor there');
  if (!c.takes) throw new HttpError(409, `${c.name} runs an older Hydor: update it there to send projects to it`);
  const space = spaceById(dep().db, o.project);
  if (!space) throw new HttpError(404, 'No such project');
  if (o.how === 'move') notShared('', o.project, space.sync);
  if (o.how === 'sync' && space.sync) throw new HttpError(409, 'Stop its existing sync before sending it to a machine that uses this one');
  notBusy(o.project, o.from);
  const r: Running = {
    ac: new AbortController(),
    cancelled: false,
    handedTo: { ref: o.to },
    t: {
      id: newId(),
      how: o.how,
      from: { machine: '', name: selfName() },
      to: { machine: o.to, name: c.name },
      project: { id: o.project, name: space.name },
      state: 'sending',
      done: { files: 0, bytes: 0 },
      total: { files: 0, bytes: 0 },
      startedAt: Date.now(),
    },
  };
  transfers.set(r.t.id, r);
  const leaveOut = b.leaveOut !== false;
  const also = b.also === true;
  try {
    // No folder given (an agent's call, say): the place the plan gives there, as for any other machine.
    let folder = typeof b.folder === 'string' ? b.folder.trim() : '';
    if (!folder) folder = (await planFor({ from: '', project: o.project, to: o.to, leaveOut, also })).place.folder;
    // That machine plans first, which may walk a big folder through this one's carry route.
    const started = (await clients.call(o.to, 'send', { project: o.project, how: o.how, folder, leaveOut, also, handoff: r.t.id }, LONG + 30_000)) as Transfer | null;
    if (!started || typeof started.id !== 'string') throw new Unreachable(`${c.name} did not answer as Hydor does`);
    r.handedTo!.remote = started.id;
    mergeHanded(r, started);
  } catch (e) {
    transfers.delete(r.t.id);
    throw http(e);
  }
  return structuredClone(r.t);
}

/** What the machine that runs a handed-over sending says about it now. */
function mergeHanded(r: Running, v: Transfer) {
  const t = r.t;
  if (t.endedAt || !v || !['sending', 'finishing', ...STATES_ENDED].includes(v.state)) return;
  // Its first news can come before the answer to the call that started it: the id there is known from either.
  if (r.handedTo && !r.handedTo.remote && typeof v.id === 'string') r.handedTo.remote = v.id;
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  t.state = v.state;
  t.done = { files: n(v.done?.files), bytes: n(v.done?.bytes) };
  t.total = { files: n(v.total?.files), bytes: n(v.total?.bytes) };
  if (typeof v.error === 'string') t.error = v.error;
  else delete t.error;
  if (v.result && typeof v.result === 'object') t.result = structuredClone(v.result);
  if (STATES_ENDED.includes(v.state)) {
    t.endedAt = typeof v.endedAt === 'number' ? v.endedAt : Date.now();
    endMirror(r);
  } else emitTransfer(r);
}

/** A mirror has ended (done, failed or cancelled): the notice, the page, and the list of the last 20. */
function endMirror(r: Running) {
  const t = r.t;
  if (r.handedTo) {
    clearTimeout(r.handedTo.lost);
    r.handedTo.lost = undefined;
  }
  if (t.state === 'done') {
    const left = t.result?.leftOut ?? [];
    notice({
      kind: 'done',
      title: `“${t.project.name}” is on ${t.to.name} now`,
      body: left.length ? `${plural(left.length, 'thing')} could not be placed there` : (t.result?.kept ?? ''),
      // A moved project is not here any more.
      ...(t.how === 'move' ? {} : { url: projectUrl('', t.project.id) }),
    });
  } else if (t.state === 'failed') {
    notice({ kind: 'failed', title: `Could not send “${t.project.name}” to ${t.to.name}`, body: t.error ?? '', url: projectUrl('', t.project.id) });
  }
  emitTransfer(r, true);
  trimTransfers();
}

/** The mirrors of a machine's sendings that have not ended. */
const mirrorsOf = (ref: string) => [...transfers.values()].filter((r) => r.handedTo?.ref === ref && !r.t.endedAt);

/** Listens to the machines that use this one: what they tell of the sendings they run, and when they go and come back. */
function watchClients(): () => void {
  const c = transferClients();
  if (!c) return () => {};
  const onTransfer = (ref: string, handoff: string, t: Transfer) => {
    const r = transfers.get(handoff);
    if (r?.handedTo?.ref === ref) mergeHanded(r, t);
  };
  const onGone = (ref: string) => {
    for (const r of mirrorsOf(ref)) {
      const h = r.handedTo!;
      if (h.lost) continue;
      h.lost = setTimeout(() => {
        h.lost = undefined;
        if (transfers.get(r.t.id) !== r || r.t.endedAt) return;
        r.t.state = 'failed';
        r.t.endedAt = Date.now();
        r.t.error = `Lost touch with ${r.t.to.name}: open Hydor there to see whether it arrived`;
        endMirror(r);
      }, LOST_AFTER);
      h.lost.unref();
    }
  };
  // It is back: it tells again how its sendings stand.
  const onBack = (ref: string) => {
    for (const r of mirrorsOf(ref)) {
      clearTimeout(r.handedTo!.lost);
      r.handedTo!.lost = undefined;
    }
  };
  c.on('transfer', onTransfer);
  c.on('gone', onGone);
  c.on('back', onBack);
  return () => {
    c.off('transfer', onTransfer);
    c.off('gone', onGone);
    c.off('back', onBack);
    for (const r of transfers.values()) if (r.handedTo) clearTimeout(r.handedTo.lost);
  };
}

/** Whether a folder is a place a machine that hands over a project may put it: in the home folder here, not in a hidden one. */
function underHome(folder: string): boolean {
  if (!path.isAbsolute(folder) || folder.split(/[\\/]/).includes('..')) return false;
  // The nearest folder that exists, as it really is (a link in the way cannot lead out of the home folder).
  const real = (p: string): string => {
    const rest: string[] = [];
    for (let q = path.resolve(p); ; q = path.dirname(q)) {
      try {
        return path.join(fs.realpathSync(q), ...rest.reverse());
      } catch {
        if (path.dirname(q) === q) return path.resolve(p);
        rest.push(path.basename(q));
      }
    }
  };
  const rel = path.relative(real(config.home), real(folder));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
  const parts = rel.split(path.sep);
  if (parts.some((x) => x.startsWith('.'))) return false;
  return !(process.platform === 'darwin' && parts[0].toLowerCase() === 'library');
}

const HANDOFF_ID = /^[a-f0-9]{6,20}$/;
const MAX_HANDED = 2;

/** What a machine of Settings → Machines asks of this one over its socket: to plan, to run a sending for it, to stop it. */
async function answerCall(machine: { id: string; name: string }, op: string, args: unknown): Promise<unknown> {
  const a = (args && typeof args === 'object' && !Array.isArray(args) ? args : {}) as Record<string, unknown>;
  if (op === 'info') return endpointOf('').info();
  if (op === 'place') {
    if (a.name !== undefined && (typeof a.name !== 'string' || a.name.length > 200)) throw new HttpError(400, 'name: up to 200 characters');
    if (a.rel !== undefined && (typeof a.rel !== 'string' || a.rel.length > 2000)) throw new HttpError(400, 'rel: a path');
    if (a.also !== undefined && (!Array.isArray(a.also) || a.also.length > 50 || !a.also.every((x) => typeof x === 'string' && x.length <= 2000))) throw new HttpError(400, 'also: a list of up to 50 folders');
    try {
      return arrivalPlace(dep().db, { name: a.name as string | undefined, rel: a.rel as string | undefined, also: a.also as string[] | undefined }, config.version);
    } catch (e) {
      if (e instanceof BundleError) throw new HttpError(400, `rel: ${e.message}`);
      throw e;
    }
  }
  if (op === 'send') {
    const how = a.how as SendHow;
    if (typeof a.project !== 'string' || !a.project) throw new HttpError(400, 'Which project?');
    // Not a shared folder: what this machine has of it would go there without its person's word (notClient, on the other side).
    if (!['copy', 'sync', 'move'].includes(how)) throw new HttpError(400, 'how: copy, sync or move');
    if (typeof a.handoff !== 'string' || !HANDOFF_ID.test(a.handoff)) throw new HttpError(400, 'handoff: an id');
    if (typeof a.folder !== 'string' || !a.folder.trim()) throw new HttpError(400, 'Where on that machine? Give the whole path of a new or empty folder');
    for (const k of ['leaveOut', 'also']) if (a[k] !== undefined && typeof a[k] !== 'boolean') throw new HttpError(400, `${k}: true or false`);
    const folder = a.folder.trim();
    if (!underHome(folder)) throw new HttpError(400, "From here, a project can go only to a folder in that machine's home folder: to put it elsewhere, send it from Hydor on that machine");
    if ([...transfers.values()].filter((r) => !r.t.endedAt && r.handedFrom?.machine === machine.id).length >= MAX_HANDED) throw new HttpError(429, 'That machine is taking two projects from here already: wait for one of them to end');
    return send({ from: machine.id, to: '', project: a.project, how, folder, leaveOut: a.leaveOut as boolean | undefined, also: a.also as boolean | undefined }, { handedFrom: { machine: machine.id, id: a.handoff } });
  }
  if (op === 'cancel') {
    const r = typeof a.transfer === 'string' ? transfers.get(a.transfer) : undefined;
    if (!r || r.handedFrom?.machine !== machine.id) throw new HttpError(404, 'No such transfer');
    return cancelTransfer(r.t.id);
  }
  throw new HttpError(400, 'Unknown call');
}

/** A machine's socket is open again: it is told once more how each sending it handed over stands. */
function handedBack(machine: { id: string; name: string }) {
  for (const r of transfers.values()) if (r.handedFrom?.machine === machine.id) relay(r, true);
}

// ---- links: what is kept --------------------------------------------------------------------------------------

interface LinkRow {
  id: string;
  here: string;
  machine: string;
  machineName: string;
  there: string;
  hereName: string;
  thereName: string;
  createdAt: number;
  state: ProjectSyncMark['state'];
  at?: number;
  error?: string;
  conflicts?: NonNullable<ProjectSyncMark['conflicts']>;
  lastMs?: number;
  /** The two are one folder that both machines have: no file of it is ever touched. */
  shared: boolean;
  /** The side that wins where the two differ and were never in step: the one it was sent from; null for a link from before this was kept. */
  first: 'a' | 'b' | null;
  baseDetails: { name: string; color: string; description?: string; instructions?: string } | null;
  baseNotes: Set<string> | null;
  baseSettings: SettingsBase | null;
  baseAgents: AgentPair[] | null;
}

const made = new WeakSet<DB>();
function tables(db: DB) {
  if (made.has(db)) return;
  db.exec(`
    create table if not exists project_links (
      id text primary key, here text not null, machine text not null, machine_name text not null, there text not null,
      here_name text not null, there_name text not null, created_at integer not null, state text not null,
      at integer, error text, conflicts text, last_ms integer, base_details text, base_notes text
    );
    create table if not exists project_link_files (
      link text not null, k text not null, a_size integer not null, a_mtime integer not null, b_size integer not null, b_mtime integer not null, hash text,
      primary key (link, k)
    ) without rowid;
  `);
  // A database from before shared folders, and agents and settings kept in step.
  const has = new Set((db.prepare('pragma table_info(project_links)').all() as { name: string }[]).map((c) => c.name));
  for (const [name, type] of [['shared', 'integer'], ['first', 'text'], ['base_settings', 'text'], ['base_agents', 'text']]) if (!has.has(name)) db.exec(`alter table project_links add column ${name} ${type}`);
  made.add(db);
}

interface Row {
  id: string;
  here: string;
  machine: string;
  machine_name: string;
  there: string;
  here_name: string;
  there_name: string;
  created_at: number;
  state: string;
  at: number | null;
  error: string | null;
  conflicts: string | null;
  last_ms: number | null;
  base_details: string | null;
  base_notes: string | null;
  shared: number | null;
  first: string | null;
  base_settings: string | null;
  base_agents: string | null;
}
const parse = <T>(s: string | null): T | null => {
  try {
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
};
const rowOf = (r: Row): LinkRow => ({
  id: r.id,
  here: r.here,
  machine: r.machine,
  machineName: r.machine_name,
  there: r.there,
  hereName: r.here_name,
  thereName: r.there_name,
  createdAt: r.created_at,
  state: r.state as LinkRow['state'],
  ...(r.at ? { at: r.at } : {}),
  ...(r.error ? { error: r.error } : {}),
  ...(r.conflicts ? { conflicts: parse(r.conflicts) ?? undefined } : {}),
  ...(r.last_ms ? { lastMs: r.last_ms } : {}),
  shared: r.shared === 1,
  first: r.first === 'a' || r.first === 'b' ? r.first : null,
  baseDetails: parse(r.base_details),
  baseNotes: (() => {
    const a = parse<string[]>(r.base_notes);
    return a ? new Set(a) : null;
  })(),
  baseSettings: settingsBaseOf(parse(r.base_settings)),
  baseAgents: pairsOf(parse(r.base_agents)),
});

function insertLink(db: DB, L: LinkRow) {
  tables(db);
  db.prepare('insert into project_links (id, here, machine, machine_name, there, here_name, there_name, created_at, state, shared, first) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(L.id, L.here, L.machine, L.machineName, L.there, L.hereName, L.thereName, L.createdAt, L.state, L.shared ? 1 : null, L.first);
}

/** What the settings and the agents were when last in step: written only when it changed (agents' instructions can be long). */
function saveSideBases(db: DB, L: LinkRow, next: { settings?: SettingsBase; agents?: AgentPair[] }) {
  if (next.settings && stable(next.settings) !== stable(L.baseSettings)) {
    L.baseSettings = next.settings;
    db.prepare('update project_links set base_settings = ? where id = ?').run(JSON.stringify(next.settings), L.id);
  }
  if (next.agents && stable(next.agents) !== stable(L.baseAgents)) {
    L.baseAgents = next.agents;
    db.prepare('update project_links set base_agents = ? where id = ?').run(JSON.stringify(next.agents), L.id);
  }
}

function saveLink(db: DB, L: LinkRow) {
  db.prepare('update project_links set machine_name = ?, here_name = ?, there_name = ?, state = ?, at = ?, error = ?, conflicts = ?, last_ms = ?, base_details = ?, base_notes = ? where id = ?').run(
    L.machineName,
    L.hereName,
    L.thereName,
    L.state,
    L.at ?? null,
    L.error ?? null,
    L.conflicts?.length ? JSON.stringify(L.conflicts) : null,
    L.lastMs ?? null,
    L.baseDetails ? JSON.stringify(L.baseDetails) : null,
    L.baseNotes ? JSON.stringify([...L.baseNotes]) : null,
    L.id,
  );
}

function loadBase(db: DB, link: string): Base {
  const base: Base = new Map();
  for (const r of db.prepare('select k, a_size, a_mtime, b_size, b_mtime, hash from project_link_files where link = ?').all(link) as { k: string; a_size: number; a_mtime: number; b_size: number; b_mtime: number; hash: string | null }[]) {
    const e: BaseEntry = { a: { size: r.a_size, mtime: r.a_mtime }, b: { size: r.b_size, mtime: r.b_mtime } };
    if (r.hash) e.hash = r.hash;
    base.set(r.k, e);
  }
  return base;
}

/** Writes what differs between two bases. */
function saveBase(db: DB, link: string, before: Base, after: Base) {
  const sig = (e: BaseEntry) => `${e.a.size}/${e.a.mtime}/${e.b.size}/${e.b.mtime}/${e.hash ?? ''}`;
  const put = db.prepare('insert into project_link_files (link, k, a_size, a_mtime, b_size, b_mtime, hash) values (?, ?, ?, ?, ?, ?, ?) on conflict(link, k) do update set a_size = excluded.a_size, a_mtime = excluded.a_mtime, b_size = excluded.b_size, b_mtime = excluded.b_mtime, hash = excluded.hash');
  const del = db.prepare('delete from project_link_files where link = ? and k = ?');
  db.transaction(() => {
    for (const [k, e] of after) {
      const o = before.get(k);
      if (!o || sig(o) !== sig(e)) put.run(link, k, e.a.size, e.a.mtime, e.b.size, e.b.mtime, e.hash ?? null);
    }
    for (const k of before.keys()) if (!after.has(k)) del.run(link, k);
  })();
}

function deleteLinkRows(db: DB, id: string) {
  db.transaction(() => {
    db.prepare('delete from project_link_files where link = ?').run(id);
    db.prepare('delete from project_links where id = ?').run(id);
  })();
}

interface Live {
  row: LinkRow;
  running: boolean;
  queued: boolean;
  /** Another round soon: a change, or Sync now, came while one was running. */
  again: boolean;
  force: boolean;
  /** A file changed while it was copied: look again in a few seconds. */
  retrySoon: boolean;
  dead: boolean;
  /** The other machine's project has this link's mark (made when the link was; false while that did not work yet). */
  remoteMarked: boolean;
  timer?: NodeJS.Timeout;
  watcher?: fs.FSWatcher;
  watched?: string;
  debounce?: NodeJS.Timeout;
  /** The other machine said its copy changed: a round starts soon. */
  poke?: NodeJS.Timeout;
  ac?: AbortController;
  progress?: SyncLink['progress'];
  /** The marks as last written, to write them only when they change. */
  lastMark: { here?: { json: string; at?: number }; there?: { json: string; at?: number } };
}

const lives = new Map<string, Live>();
let active = 0;
const activeProjects = new Set<string>();
const waiting: Live[] = [];
const MAX_ROUNDS = 2;
/** A round starts this long after the other machine says its copy changed (a burst of changes makes one). */
const POKE_MS = 500;
/** A round starts this long after the last change in the project's own folder (a burst of changes makes one). */
export const WATCH_MS = 1500;
const tellLink = throttled(250);

const linkOf = (L: LinkRow, live?: Live): SyncLink => ({
  id: L.id,
  here: { project: L.here, name: L.hereName },
  there: { machine: L.machine, machineName: L.machineName, project: L.there, name: L.thereName },
  createdAt: L.createdAt,
  state: L.state,
  ...(L.at ? { at: L.at } : {}),
  ...(L.error ? { error: L.error } : {}),
  ...(L.conflicts?.length ? { conflicts: L.conflicts } : {}),
  ...(L.shared ? { shared: true as const } : {}),
  ...(live?.progress ? { progress: live.progress } : {}),
});

function emitLink(live: Live, force = false) {
  tellLink(`l:${live.row.id}`, () => dep().broadcast({ t: 'feature', id: 'transfers', data: { link: linkOf(live.row, live) } }), force);
}

const markOf = (L: LinkRow, role: 'here' | 'there'): ProjectSyncMark => {
  const by = { id: machineId(dep().db), name: selfName() };
  return {
    link: L.id,
    by,
    peer: role === 'here' ? { name: L.machineName, project: L.there, projectName: L.thereName, machine: L.machine } : { name: by.name, project: L.here, projectName: L.hereName },
    ...(L.at ? { at: L.at } : {}),
    state: L.state,
    ...(L.error ? { error: L.error } : {}),
    ...(L.conflicts?.length ? { conflicts: L.conflicts } : {}),
    ...(L.shared ? { shared: true as const } : {}),
  };
};

/** Writes the marks on both projects that need it: the state or anything but `at` changed, or `at` moved by over a minute. */
async function writeMarks(live: Live, o: { remote: boolean; there?: Endpoint }) {
  const L = live.row;
  const wanted: ['here' | 'there', ProjectSyncMark][] = [['here', markOf(L, 'here')]];
  if (o.remote) wanted.push(['there', markOf(L, 'there')]);
  for (const [role, mark] of wanted) {
    const { at, ...rest } = mark;
    const json = JSON.stringify(rest);
    const prev = live.lastMark[role];
    if (prev && prev.json === json && (at ?? 0) - (prev.at ?? 0) <= 60_000) continue;
    try {
      if (role === 'here') setSyncMark(dep(), L.here, mark, undefined, true);
      else await (o.there ?? endpointOf(L.machine)).mark(L.there, mark);
      live.lastMark[role] = { json, at };
      if (role === 'there') live.remoteMarked = true;
    } catch {
      // The project went away, or the machine did: the next round says so.
    }
  }
}

async function setState(live: Live, state: ProjectSyncMark['state'], error?: string, o: { remote?: boolean; there?: Endpoint } = {}) {
  const L = live.row;
  if (L.state === state && (L.error ?? '') === (error ?? '')) return;
  L.state = state;
  if (error) L.error = error;
  else delete L.error;
  if (!live.dead) saveLink(dep().db, L);
  emitLink(live, true);
  await writeMarks(live, { remote: o.remote ?? false, there: o.there });
}

// ---- the runner ----------------------------------------------------------------------------------------------

function schedule(live: Live, ms: number) {
  clearTimeout(live.timer);
  if (live.dead) return;
  live.timer = setTimeout(() => want(live), ms);
  live.timer.unref();
}

/** A round for this link as soon as one can start (two links at a time). */
function want(live: Live, force = false) {
  if (live.dead) return;
  if (force) live.force = true;
  if (live.running) {
    live.again = true;
    return;
  }
  if (live.queued) return;
  live.queued = true;
  waiting.push(live);
  pump();
}

function pump() {
  while (active < MAX_ROUNDS && waiting.length) {
    const index = waiting.findIndex((candidate) => candidate.dead || !activeProjects.has(candidate.row.here));
    if (index < 0) return;
    const live = waiting.splice(index, 1)[0];
    live.queued = false;
    if (live.dead) continue;
    active++;
    activeProjects.add(live.row.here);
    void run(live).finally(() => {
      active--;
      activeProjects.delete(live.row.here);
      pump();
    });
  }
}

async function run(live: Live) {
  live.running = true;
  live.again = false;
  const force = live.force;
  live.force = false;
  live.retrySoon = false;
  const t0 = Date.now();
  try {
    await round(live, force);
  } catch (e) {
    if (!live.dead && !live.ac?.signal.aborted) {
      console.warn(`[transfer] a round of ${live.row.id} failed: ${wordsOf(e)}`);
      await setState(live, 'error', wordsOf(e)).catch(() => {});
    }
  } finally {
    live.running = false;
    live.ac = undefined;
    live.progress = undefined;
    if (!live.dead) {
      live.row.lastMs = Date.now() - t0;
      try {
        saveLink(dep().db, live.row);
      } catch {}
      emitLink(live, true);
      const delay = live.again ? 1000 : live.retrySoon ? 5000 : clamp(10 * live.row.lastMs, 30_000, 300_000);
      schedule(live, delay);
    }
  }
}

/** Watches the project's folder: a change there brings a round about a second and a half later. */
function watch(live: Live, folder: string | null, dirs: number) {
  if (live.watcher && (live.watched !== folder || !folder)) {
    live.watcher.close();
    live.watcher = undefined;
  }
  if (live.watcher || !folder || dirs >= MAX_WATCHED_DIRS || live.dead) return;
  try {
    live.watched = folder;
    live.watcher = fs.watch(folder, { recursive: true }, (_ev, name) => {
      const n = String(name ?? '').replace(/\\/g, '/');
      if (n.startsWith('.git/') || n === '.git' || n.includes('/.git/') || n.includes('node_modules/') || /(^|\/)\.hydor-(sync|arriving)-/.test(n)) return;
      clearTimeout(live.debounce);
      live.debounce = setTimeout(() => want(live), WATCH_MS);
      live.debounce.unref();
    });
    live.watcher.on('error', () => {
      live.watcher?.close();
      live.watcher = undefined;
    });
  } catch {
    live.watcher = undefined;
  }
}

const dirsOf = (state: SyncState) => new Set((state.files.folder ?? []).map((f) => path.posix.dirname(f.path))).size;

interface Why {
  /** Who said stop. */
  by: 'here' | 'there' | 'gone-here' | 'gone-there' | 'asked';
}

/** The link ends: nothing is kept in step any more, both copies stay as they are. */
async function endLink(live: Live, why: Why['by'], o: { clearHere: boolean; clearThere: boolean; there?: Endpoint }) {
  const L = live.row;
  if (live.dead) return;
  live.dead = true;
  live.ac?.abort();
  clearTimeout(live.timer);
  clearTimeout(live.debounce);
  clearTimeout(live.poke);
  live.watcher?.close();
  lives.delete(L.id);
  deleteLinkRows(dep().db, L.id);
  const d = dep();
  if (o.clearHere) {
    try {
      setSyncMark(d, L.here, null, L.id, true);
    } catch {}
  }
  if (o.clearThere) {
    try {
      await (o.there ?? endpointOf(L.machine)).mark(L.there, null, L.id);
    } catch {}
  }
  d.broadcast({ t: 'feature', id: 'transfers', data: { linkEnded: L.id } });
  if (why === 'there') notice({ kind: 'waiting', title: `Stopped keeping “${L.hereName}” in sync`, body: `It was stopped on ${L.machineName}. Both copies are kept as they are.`, url: projectUrl('', L.here) });
  if (why === 'gone-there') notice({ kind: 'waiting', title: `Stopped keeping “${L.hereName}” in sync`, body: `The copy on ${L.machineName} is gone. This one is kept as it is.`, url: projectUrl('', L.here) });
}

/** `first`: the side the project was sent from, which wins where the two differ and were never in step ('a': this machine). */
async function createLink(o: { here: string; there: string; machine: string; machineName: string; hereName: string; thereName: string; first: 'a' | 'b'; shared?: boolean }): Promise<LinkRow> {
  const d = dep();
  const L: LinkRow = { id: newId(), here: o.here, machine: o.machine, machineName: o.machineName, there: o.there, hereName: o.hereName, thereName: o.thereName, createdAt: Date.now(), state: 'ok', shared: !!o.shared, first: o.first, baseDetails: null, baseNotes: null, baseSettings: null, baseAgents: null };
  insertLink(d.db, L);
  const live: Live = { row: L, running: false, queued: false, again: false, force: false, retrySoon: false, dead: false, remoteMarked: false, lastMark: {} };
  lives.set(L.id, live);
  await writeMarks(live, { remote: true });
  emitLink(live, true);
  // The first round settles what the copy and the original hold.
  schedule(live, 300);
  return L;
}

/** Stops keeping a project in sync: both marks go (the other machine's when it answers), both copies stay as they are. */
async function stopLink(id: string) {
  const live = lives.get(id);
  if (!live) throw new HttpError(404, 'No such link');
  await endLink(live, 'asked', { clearHere: true, clearThere: true });
}

// ---- a round -------------------------------------------------------------------------------------------------

type Got = { v: SyncState } | { e: unknown };
const got = (p: Promise<SyncState>): Promise<Got> => p.then((v) => ({ v }), (e) => ({ e }));

/** Files and bytes in one pull-and-push, at most. */
const BATCH_FILES = 1000;
const BATCH_BYTES = 512 * 1024 * 1024;

async function round(live: Live, force: boolean) {
  const d = dep();
  const L = live.row;
  const here = endpointOf('');
  let there: Endpoint;
  try {
    there = endpointOf(L.machine);
  } catch (e) {
    await setState(live, 'error', wordsOf(e));
    return;
  }
  live.row.machineName = there.name;
  const ac = (live.ac = new AbortController());
  const signal = ac.signal;

  const files = !L.shared;
  const [ra, rb] = await Promise.all([got(here.state(L.here, { files })), got(there.state(L.there, { files }))]);
  if (live.dead || signal.aborted) return;
  if ('e' in ra) {
    // The project here is gone: nothing here to keep in step.
    if (isGone(ra.e)) return endLink(live, 'gone-here', { clearHere: false, clearThere: true, there });
    return setState(live, 'error', wordsOf(ra.e), { remote: true, there });
  }
  if ('e' in rb) {
    if (isGone(rb.e)) return endLink(live, 'gone-there', { clearHere: true, clearThere: false, there });
    if (rb.e instanceof Unreachable) return setState(live, 'waiting', rb.e.message.includes('not reachable') ? rb.e.message : `Waiting for ${there.name}: ${rb.e.message}`);
    return setState(live, 'error', `${there.name}: ${wordsOf(rb.e)}`);
  }
  const sa = ra.v;
  const sb = rb.v;
  if (L.shared) {
    // An older Hydor (it went back to one) lists the folder all the same, and a wiki in it: neither is looked at.
    for (const s of [sa, sb]) {
      if (s.files.folder) s.files.wiki = null;
      s.files.folder = null;
    }
  }

  // Who stopped it: the mark is gone from one of the two projects.
  const local = spaceById(d.db, L.here);
  if (!(local?.syncPeers ?? (local?.sync ? [local.sync] : [])).some((mark) => mark.link === L.id)) return endLink(live, 'here', { clearHere: false, clearThere: sb.mark?.link === L.id, there });
  if (sb.mark?.link !== L.id) {
    if (live.remoteMarked || sb.mark) return endLink(live, 'there', { clearHere: true, clearThere: false, there });
    // Its mark was never written (the machine went away just after it arrived): written now.
    await writeMarks(live, { remote: true, there });
    if (!live.remoteMarked) return setState(live, 'waiting', `Waiting to mark the project on ${there.name}`);
  }

  if (L.hereName !== sa.details.name || L.thereName !== sb.details.name) {
    L.hereName = sa.details.name;
    L.thereName = sb.details.name;
  }
  // A shared folder is never watched: its files are not this link's.
  watch(live, sa.files.folder && !L.shared ? spaceById(d.db, L.here)?.folder ?? null : null, dirsOf(sa));

  const base = loadBase(d.db, L.id);
  const names = { a: selfName(), b: there.name };
  // What each side lists is not all it has: a file that left a listing while it is still on disk (Git ignores it now, its folder
  // became a Python environment) is not deleted, and one that is new on the other side but there already is not new. So the merge
  // runs once without the mass-delete hold to see which paths those could be, the side that lacks them in its listing is asked
  // whether they are on disk, and the ones that are leave both listings and the base: they are no longer kept in step.
  let plan: FilePlan;
  let base2 = base;
  let planned: { a: SyncState['files']; b: SyncState['files'] };
  try {
    let hashes: Map<string, { a?: string | null; b?: string | null }> | undefined;
    let first = mergeFiles(sa.files, sb.files, base, { names, force: true });
    if (first.needHash.length) {
      const asked = first.needHash;
      const [ha, hb] = await Promise.all([here.hashes(L.here, asked), there.hashes(L.there, asked)]);
      hashes = new Map();
      for (const f of asked) {
        const k = keyOf(f.area, f.path);
        hashes.set(k, { a: ha[k] ?? null, b: hb[k] ?? null });
      }
      first = mergeFiles(sa.files, sb.files, base, { names, hashes, force: true });
    }
    const renamed = new Set(first.renames.map((r) => keyOf(r.area, r.path)));
    const ask = { a: new Map<string, { area: SyncArea; path: string }>(), b: new Map<string, { area: SyncArea; path: string }>() };
    // A removal on one side asks the other (it is gone from its listing); a copy onto a path it lacks asks it whether it is there.
    for (const r of first.removes) ask[r.side === 'a' ? 'b' : 'a'].set(keyOf(r.area, r.path), { area: r.area, path: r.path });
    for (const c of first.copies) if (c.expect === null && !renamed.has(keyOf(c.area, c.path))) ask[c.from === 'a' ? 'b' : 'a'].set(keyOf(c.area, c.path), { area: c.area, path: c.path });
    const onDisk = new Set<string>();
    await Promise.all(
      (['a', 'b'] as const).map(async (side) => {
        const files = [...ask[side].values()];
        for (let i = 0; i < files.length; i += 5000) {
          const stats = await (side === 'a' ? here : there).stats(side === 'a' ? L.here : L.there, files.slice(i, i + 5000));
          for (const [k, st] of Object.entries(stats)) if (st) onDisk.add(k);
        }
      }),
    );
    const without = (f: SyncState['files']): SyncState['files'] => ({
      folder: f.folder && f.folder.filter((x) => !onDisk.has(keyOf(x.area, x.path))),
      skills: f.skills && f.skills.filter((x) => !onDisk.has(keyOf(x.area, x.path))),
      wiki: f.wiki && f.wiki.filter((x) => !onDisk.has(keyOf(x.area, x.path))),
    });
    planned = onDisk.size ? { a: without(sa.files), b: without(sb.files) } : { a: sa.files, b: sb.files };
    if (onDisk.size) {
      base2 = new Map(base);
      for (const k of onDisk) base2.delete(k);
    }
    plan = mergeFiles(planned.a, planned.b, base2, { names, hashes, force });
    if (L.shared) noFolderOps(plan);
  } catch (e) {
    if (e instanceof Unreachable) return setState(live, 'waiting', e.message);
    throw e;
  }
  // Where the folder is not there now (a drive that is not connected), the place its notes are kept by cannot be told: they wait.
  const away = sa.away ? names.a : sb.away ? names.b : null;
  const notes = away ? null : mergeNotes(sa.notes, sb.notes, L.baseNotes, { force });
  const details = mergeDetails(sa.details, sb.details, L.baseDetails, { first: L.first });
  // Agents and settings: a side that does not say them (an older Hydor) keeps its own, and so does the other.
  const [ca, cb] = [checkedAgents(sa), checkedAgents(sb)];
  const [ga, gb] = [checkedSettings(sa.settings), checkedSettings(sb.settings)];
  const agents = ca && cb ? mergeAgents(ca, cb, L.baseAgents, { first: L.first, builtin: (x) => !!findAssistant(d.db, x)?.builtin, force }) : null;
  // A machine that lost its agents lost what is kept with them: its settings wait too, until it has some again or Sync anyway.
  const settings = agents && !agents.lost && ga && gb ? mergeSettings(ga, gb, L.baseSettings, { first: L.first, refs: agents.refs }) : null;

  // Stopped meanwhile (the walk and the hashes may take long): nothing is changed any more.
  if (live.dead || signal.aborted) return;

  const hasDetails = (x: object) => Object.keys(x).length > 0;
  const work = plan.renames.length + plan.removes.length + plan.copies.length;
  const flip = work ? setTimeout(() => void setState(live, 'syncing', undefined, { remote: true, there }), 2000) : null;
  flip?.unref();

  const outcome: Outcome = { copies: plan.copies.map(() => ({ ok: false })), removes: plan.removes.map(() => false), renames: plan.renames.map(() => ({ ok: false })) };
  const failures: { path: string; why: string; on: string }[] = [];
  const sideFailures: { what: string; why: string; on: string }[] = [];
  let stopped: unknown = null;
  let detailsDone = !hasDetails(details.toA) && !hasDetails(details.toB);
  let notesDone = false;
  const agentsOutcome: AgentsOutcome = { saves: agents?.saves.map(() => ({ ok: false as const })) ?? [], drops: agents?.drops.map(() => 'failed' as const) ?? [] };
  const settingsFailed: { a: string[]; b: string[] } = { a: [], b: [] };
  try {
    // Renames (a conflict's loser), removals, details, agents, settings and notes: one call to each machine.
    const bodyFor = (side: 'a' | 'b'): ApplyBody => {
      const b: ApplyBody = {};
      const rn = plan.renames.filter((r) => r.side === side).map((r) => ({ area: r.area, path: r.path, expect: { size: r.expect.size, mtime: r.expect.mtime }, to: r.to }));
      const rm = plan.removes.filter((r) => r.side === side).map((r) => ({ area: r.area, path: r.path, expect: { size: r.expect.size, mtime: r.expect.mtime } }));
      if (rn.length) b.rename = rn;
      if (rm.length) b.remove = rm;
      const dt = side === 'a' ? details.toA : details.toB;
      if (hasDetails(dt)) b.details = dt;
      const st = side === 'a' ? settings?.toA : settings?.toB;
      if (st && hasDetails(st)) b.settings = st;
      const save = agents?.saves.filter((x) => x.side === side).map((x) => ({ ...(x.id ? { id: x.id } : {}), key: x.key, def: x.def, ...(x.expect ? { expect: x.expect } : {}) })) ?? [];
      const drop = agents?.drops.filter((x) => x.side === side).map((x) => ({ id: x.id, expect: x.expect, deleted: x.deleted })) ?? [];
      if (save.length || drop.length) b.agents = { save, drop };
      const add = side === 'a' ? notes?.addToA : notes?.addToB;
      const forget = side === 'a' ? notes?.forgetOnA : notes?.forgetOnB;
      if (add?.length) b.addNotes = add;
      if (forget?.length) b.forgetNotes = forget;
      return b;
    };
    const apply = async (side: 'a' | 'b'): Promise<ApplyResult[] | null> => {
      const b = bodyFor(side);
      if (!Object.keys(b).length) return null;
      return (side === 'a' ? here : there).apply(side === 'a' ? L.here : L.there, b);
    };
    const [resA, resB] = await Promise.all([apply('a'), apply('b')]);
    const counters = { a: { rename: 0, remove: 0 }, b: { rename: 0, remove: 0 } };
    const take = (side: 'a' | 'b', res: ApplyResult[] | null, op: 'rename' | 'remove') => res?.filter((r) => r.op === op)[counters[side][op]++];
    plan.renames.forEach((r, i) => {
      const x = take(r.side, r.side === 'a' ? resA : resB, 'rename');
      outcome.renames[i] = { ok: !!x?.ok };
      if (x && !x.ok) failures.push({ path: r.path, why: x.why ?? 'changed', on: r.side });
    });
    plan.removes.forEach((r, i) => {
      const x = take(r.side, r.side === 'a' ? resA : resB, 'remove');
      outcome.removes[i] = !!x?.ok;
      if (x && !x.ok) failures.push({ path: r.path, why: x.why ?? 'changed', on: r.side });
    });
    const sideOk = (res: ApplyResult[] | null, op: 'details' | 'notes', needed: boolean) => !needed || !!res?.find((r) => r.op === op)?.ok;
    detailsDone = sideOk(resA, 'details', hasDetails(details.toA)) && sideOk(resB, 'details', hasDetails(details.toB));
    notesDone = !!notes && sideOk(resA, 'notes', notes.addToA.length + notes.forgetOnA.length > 0) && sideOk(resB, 'notes', notes.addToB.length + notes.forgetOnB.length > 0);
    for (const [side, res] of [['a', resA], ['b', resB]] as const) {
      const on = side === 'a' ? names.a : names.b;
      const did = checkedAgentsResult(res?.find((x) => x.op === 'agents'));
      agents?.saves.forEach((x, i) => {
        if (x.side !== side) return;
        const id = x.id ?? did?.made.find((m) => m.key === x.key)?.id;
        const def = did?.saved.find((m) => m.key === x.key)?.def;
        if (id && def) agentsOutcome.saves[i] = { ok: true, id, def };
        else sideFailures.push({ what: `The agent “${x.name}”`, why: did?.failed.find((f) => f.key === x.key)?.why ?? did?.failed.find((f) => !f.key && !f.id)?.why ?? 'it did not say why', on });
      });
      agents?.drops.forEach((x, i) => {
        if (x.side !== side) return;
        const bad = did ? did.failed.find((f) => f.id === x.id || (!f.id && !f.key)) : { why: 'it did not say why' };
        agentsOutcome.drops[i] = bad ? 'failed' : did!.kept.includes(x.id) ? 'kept' : 'dropped';
        if (bad) sideFailures.push({ what: `The agent “${x.name}”`, why: bad.why, on });
      });
      const set = res?.find((x) => x.op === 'settings');
      const asked = side === 'a' ? settings?.toA : settings?.toB;
      if (!asked || !hasDetails(asked) || set?.ok) continue;
      const fields = Object.entries(asked).flatMap(([k, v]) => (k === 'switches' ? Object.keys(v as object).map((s) => `switches/${s}`) : [k]));
      const said = Array.isArray(set?.failed) ? set.failed.filter((f): f is string => typeof f === 'string' && fields.includes(f)) : [];
      settingsFailed[side] = said.length ? said : fields;
      sideFailures.push({ what: 'A setting of the project', why: typeof set?.why === 'string' ? set.why.slice(0, 300) : 'it did not say why', on });
    }
    // Kept at once (the files may take long): what is not kept is found to be the same next time, by its name when it was made.
    if (live.dead) return;
    saveSideBases(d.db, L, { ...(agents ? { agents: settleAgents(agents, agentsOutcome) } : {}), ...(settings ? { settings: settings.settle(settingsFailed) } : {}) });
    // What names an agent that was just made (the agents that may ask it, the one sessions start as) goes over right after.
    if (agents?.saves.some((x, i) => !x.id && agentsOutcome.saves[i].ok)) live.again = true;

    // Files: from the machine that has the newer one, in batches.
    const progress = { files: 0, bytes: 0, total: { files: plan.copies.length, bytes: plan.copies.reduce((n, c) => n + c.stat.size, 0) } };
    const batches: { from: 'a' | 'b'; items: number[] }[] = [];
    for (const from of ['a', 'b'] as const) {
      let cur: number[] = [];
      let bytes = 0;
      plan.copies.forEach((c, i) => {
        if (c.from !== from) return;
        if (cur.length && (cur.length >= BATCH_FILES || bytes + c.stat.size > BATCH_BYTES)) {
          batches.push({ from, items: cur });
          cur = [];
          bytes = 0;
        }
        cur.push(i);
        bytes += c.stat.size;
      });
      if (cur.length) batches.push({ from, items: cur });
    }
    for (const batch of batches) {
      if (signal.aborted) throw new Error('Cancelled');
      const src = batch.from === 'a' ? here : there;
      const dst = batch.from === 'a' ? there : here;
      const sp = batch.from === 'a' ? L.here : L.there;
      const dp = batch.from === 'a' ? L.there : L.here;
      const files = batch.items.map((i) => {
        const c = plan.copies[i];
        return { area: c.area, path: c.path, size: c.stat.size, mtime: c.stat.mtime, expect: c.expect ? { size: c.expect.size, mtime: c.expect.mtime } : null };
      });
      const before = { files: progress.files, bytes: progress.bytes };
      let results;
      try {
        const raw = await src.pull(sp, files, signal);
        const tapped = tapBundle(raw, (n) => {
          live.progress = { files: before.files + n.files, bytes: before.bytes + n.bytes, total: progress.total };
          emitLink(live);
        });
        results = await dst.push(dp, tapped, signal);
      } catch (e) {
        if (e instanceof Unreachable || signal.aborted) throw e;
        for (const i of batch.items) failures.push({ path: plan.copies[i].path, why: wordsOf(e), on: batch.from === 'a' ? 'b' : 'a' });
        continue;
      }
      const byKey = new Map(results.map((r) => [keyOf(r.area as never, r.path), r]));
      for (const i of batch.items) {
        const c = plan.copies[i];
        const r = byKey.get(keyOf(c.area, c.path));
        progress.files++;
        progress.bytes += c.stat.size;
        if (r?.ok && r.size !== undefined && r.mtime !== undefined) outcome.copies[i] = { ok: true, written: { size: r.size, mtime: r.mtime } };
        else failures.push({ path: c.path, why: r?.why ?? 'changed', on: batch.from === 'a' ? 'b' : 'a' });
      }
    }
  } catch (e) {
    stopped = e;
  } finally {
    clearTimeout(flip ?? undefined);
  }
  if (live.dead) return;

  // What happened is what the next round starts from (also when it stopped half way).
  // Changes brought into the hub must be offered to its other leaves, including notes that have no file watcher.
  if (plan.copies.some((c, i) => c.from === 'b' && outcome.copies[i]?.ok) ||
      plan.removes.some((r, i) => r.side === 'a' && outcome.removes[i]) ||
      plan.renames.some((r, i) => r.side === 'a' && outcome.renames[i]?.ok) ||
      (notesDone && !!notes && (notes.addToA.length > 0 || notes.forgetOnA.length > 0)) ||
      (detailsDone && hasDetails(details.toA))) {
    for (const other of lives.values()) if (other !== live && other.row.here === L.here) want(other);
  }
  const next = settle(base2, plan, outcome);
  saveBase(d.db, L.id, base, next);
  if (detailsDone) L.baseDetails = details.base;
  if (notesDone && notes) L.baseNotes = notes.base;

  if (signal.aborted && !stopped) stopped = new Error('Cancelled');
  if (stopped && signal.aborted) return;

  // Conflicts kept both: told once.
  const found = plan.conflicts.filter((_, i) => outcome.renames[i]?.ok);
  if (found.length) {
    const at = Date.now();
    const week = at - 7 * 86_400_000;
    L.conflicts = [...found.map((c) => ({ path: c.path, copy: c.copy, at })), ...(L.conflicts ?? [])].filter((c) => c.at > week).slice(0, 10);
    notice({
      kind: 'waiting',
      title: `Changed on both machines: “${L.hereName}”`,
      body: found.length === 1 ? `${found[0].path} changed on both. Both are kept: ${found[0].copy}` : `${found[0].path} and ${plural(found.length - 1, 'other file')} changed on both. Both are kept.`,
      url: projectUrl('', L.here),
    });
  }

  const hard = failures.filter((f) => f.why !== 'changed');
  const hardSides = sideFailures.filter((f) => f.why !== 'changed');
  const heldWords = [
    ...plan.held.map((h) => `Sync would remove ${plural(h.count, 'file')} on ${h.side === 'a' ? names.a : names.b}`),
    ...(agents?.held ?? []).map((h) => `Sync would remove ${plural(h.count, 'agent')} on ${h.side === 'a' ? names.a : names.b}`),
    ...(notes?.held ?? []).map((h) => `Sync would forget ${plural(h.count, 'note')} on ${h.side === 'a' ? names.a : names.b}`),
  ];
  if (stopped) {
    if (stopped instanceof Unreachable) await setState(live, 'waiting', stopped.message, { remote: false });
    else await setState(live, 'error', wordsOf(stopped), { remote: true, there });
  } else if (heldWords.length) {
    await setState(live, 'held', `${heldWords.join('; ')}: Sync anyway, or Stop syncing`, { remote: true, there });
  } else if (hard.length) {
    const f = hard[0];
    await setState(live, 'error', `${plural(hard.length, 'file')} could not be updated on ${f.on === 'a' ? names.a : names.b} (${f.path}: ${f.why})`, { remote: true, there });
  } else if (hardSides.length) {
    const f = hardSides[0];
    await setState(live, 'error', `${f.what} could not be updated on ${f.on} (${f.why})${hardSides.length > 1 ? `, and ${plural(hardSides.length - 1, 'more change')}` : ''}`, { remote: true, there });
  } else if (away) {
    await setState(live, 'waiting', `Its folder is not there now on ${away}: its notes are kept in step when it is back`, { remote: true, there });
  } else {
    L.at = Date.now();
    if (failures.length || sideFailures.length) live.retrySoon = true;
    L.state = 'ok';
    delete L.error;
    saveLink(d.db, L);
    emitLink(live, true);
    await writeMarks(live, { remote: true, there });
    return;
  }
  saveLink(d.db, L);
  if (failures.length || sideFailures.some((f) => f.why === 'changed')) live.retrySoon = true;
}

// ---- the routes ----------------------------------------------------------------------------------------------

function hubRoutes(d: Deps) {
  const q = (req: { query: unknown }) => (req.query ?? {}) as Record<string, string | undefined>;
  const id = (req: { params: unknown }) => String((req.params as { id: string }).id);
  const wrap = async <T>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      throw http(e);
    }
  };

  // What it would carry from one machine and where it would go on the other.
  d.app.get('/api/machines/projects/plan', async (req) => {
    const a = q(req);
    if (!a.project) throw new HttpError(400, 'Which project?');
    return wrap(async () => {
      const { plan, place } = await planFor({ from: a.from ?? '', project: a.project!, to: a.to ?? '', leaveOut: a.leaveOut !== '0', also: a.also === '1' });
      return { plan, place };
    });
  });
  // Where the folder of a project is on another machine that has it too (nothing is copied).
  d.app.post('/api/machines/projects/shared/look', async (req) => wrap(() => sharedLook((req.body ?? {}) as SendBody)));
  d.app.post('/api/machines/projects/send', async (req) => ({ transfer: await send((req.body ?? {}) as SendBody) }));
  d.app.get('/api/machines/projects/transfers', async () => ({ transfers: listTransfers() }));
  d.app.delete('/api/machines/projects/transfers/:id', async (req) => ({ transfer: await cancelTransfer(id(req)) }));
  d.app.get('/api/machines/projects/links', async () => ({ links: [...lives.values()].map((l) => linkOf(l.row, l)) }));
  d.app.post('/api/machines/projects/links/:id/sync', async (req) => {
    const live = lives.get(id(req));
    if (!live) throw new HttpError(404, 'No such link');
    want(live, (req.body as { force?: unknown } | null)?.force === true);
    return { link: linkOf(live.row, live) };
  });
  d.app.delete('/api/machines/projects/links/:id', async (req) => {
    await stopLink(id(req));
    return { ok: true };
  });
}

let stopClients: (() => void) | null = null;
let stopPeers: (() => void) | null = null;

/** What a poke needs of a link (a test gives its own). */
export type PokeTarget = Pick<Live, 'row' | 'dead' | 'poke'>;

/**
 * The machine on the other side of a link says its copy changed (peer-watch.ts there): a round soon, so a change made there
 * reaches this side in seconds. Only the machine the link points at may say so; a frame for a link this server does not keep is ignored.
 */
export function syncChanged(machine: string, link: string, seam: { links?: Map<string, PokeTarget>; start?: (live: PokeTarget) => void; ms?: number } = {}) {
  const live = (seam.links ?? lives).get(link);
  if (!live || live.dead || live.row.machine !== machine) return;
  clearTimeout(live.poke);
  live.poke = setTimeout(() => {
    live.poke = undefined;
    (seam.start ?? ((l) => want(l as Live)))(live);
  }, seam.ms ?? POKE_MS);
  live.poke.unref();
}

export const projectHub: Feature = {
  id: 'project-hub',
  routes(d) {
    deps = d;
    useTransferLocal(d);
    syncRoutes(d);
    hubRoutes(d);
  },
  start(d) {
    deps = d;
    stopClients = watchClients();
    transferMachines()?.setCallHandler({ call: answerCall, back: handedBack });
    transferMachines()?.on('sync-changed', syncChanged);
    // Projects another machine keeps in sync: a change here is told to it at once (peer-watch.ts).
    stopPeers = startPeerWatch({ db: d.db, self: () => machineId(d.db), tell: (ref, frame) => transferClients()?.tell(ref, frame) ?? false });
    tables(d.db);
    d.db.prepare("update project_links set state = 'ok' where state = 'syncing'").run();
    const rows = (d.db.prepare('select * from project_links order by created_at').all() as Row[]).map(rowOf);
    rows.forEach((L, i) => {
      const live: Live = { row: L, running: false, queued: false, again: false, force: false, retrySoon: false, dead: false, remoteMarked: true, lastMark: {} };
      lives.set(L.id, live);
      // A round at start, a few at a time once the machines have connected.
      schedule(live, 4000 + i * 1000);
    });
  },
  stop() {
    stopClients?.();
    stopClients = null;
    transferMachines()?.setCallHandler(null);
    transferMachines()?.off('sync-changed', syncChanged);
    stopPeers?.();
    stopPeers = null;
    for (const live of lives.values()) {
      live.dead = true;
      live.ac?.abort();
      clearTimeout(live.timer);
      clearTimeout(live.debounce);
      clearTimeout(live.poke);
      live.watcher?.close();
    }
    for (const r of transfers.values()) if (!r.t.endedAt) r.ac.abort();
  },
};
