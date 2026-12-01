// The hub for skills, plugins and connections kept in step between this machine and another (Settings → Machines → a machine's
// ⋯ → Skills, plugins and connections…). The machine the app was opened on keeps which items are picked for each machine and runs
// the rounds; each machine answers for its own through server/items/endpoint.ts (shared/machine-items.ts has the shapes).
//
// A round for a machine lists both sides, then for each picked item: only here → given there; only there → taken here; both the
// same → in step; both different → the side that changed since the base (the sigs kept when they were last in step) goes
// over, and when both changed or nothing is known the later `at` wins (no times: it waits for a person). An item that was on
// both and is gone from one is no longer picked (the other side keeps it), with a notice; removal never spreads. What a
// machine's sig is after taking is kept as its base, so a plugin that comes out a little different there is not sent back.
import { ITEM_KINDS, type ItemKind, type ItemPair, type MachineItem } from '../../shared/machine-items.ts';
import type { MachineView, NotifyEvent, ServerEvent } from '../../shared/types.ts';
import { HttpError } from '../auth.ts';
import type { DB } from '../db.ts';
import type { Feature } from '../features/types.ts';
import { Unreachable, RemoteError, machineApi, transferMachines } from '../spaces/transfer/endpoints.ts';
import type { ItemsCtx } from './common.ts';
import { giveItem, listItems, takeItem } from './endpoint.ts';

const enc = encodeURIComponent;
const NEEDS = 'to keep skills, plugins and connections in step with it';
const LONG = 120_000;
const SHORT = 30_000;
const KIND_ORDER = Object.fromEntries(ITEM_KINDS.map((k, i) => [k, i])) as Record<ItemKind, number>;

/** One machine's side of a round: what it has, and how an item goes out of it and into it. */
export interface Side {
  /** What to call it in words. */
  name: string;
  list(): Promise<{ items: MachineItem[]; unread: ItemKind[] }>;
  give(kind: ItemKind, id: string): Promise<unknown>;
  take(kind: ItemKind, id: string, item: unknown): Promise<{ sig: string }>;
}

/** What the hub needs of the world around it (tests give their own). */
export interface Seam {
  local: Side;
  /** The other machine, by its id in Settings → Machines; throws when it is not one. */
  remote(machine: string): Side;
  /** The machines of Settings → Machines, and whether each is on now. */
  machines(): { id: string; name: string; online: boolean }[];
  now(): number;
  /** How long an item stays missing on one side before it is no longer kept in step (a list that failed for a moment is not a removal). */
  goneAfterMs: number;
  /** How long a person waits at most for the round a pick starts. */
  pickWaitMs: number;
  tell(e: ServerEvent): void;
  notify(n: Pick<NotifyEvent, 'kind' | 'title' | 'body' | 'url'>): void;
}

interface Row {
  machine: string;
  kind: ItemKind;
  id: string;
  title: string;
  here_sig: string | null;
  there_sig: string | null;
  state: 'ok' | 'waiting' | 'error' | null;
  note: string | null;
  /** Where a person does something about the note: on this machine or on the other (null: on either). */
  side: 'here' | 'there' | null;
  at: number | null;
  kept_at: number;
}

const made = new WeakSet<DB>();
function tables(db: DB) {
  if (made.has(db)) return;
  db.exec(`create table if not exists machine_items (
    machine text not null, kind text not null, id text not null, title text not null default '',
    here_sig text, there_sig text, state text, note text, side text, at integer, kept_at integer not null,
    primary key (machine, kind, id)
  )`);
  made.add(db);
}

const sameStr = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);

/** The words of a failure for a person. */
const wordsOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** What a failed call means for the item: a 409 or 413 is something to do or wait for; the rest went wrong. */
const waits = (e: unknown) => e instanceof HttpError ? e.status === 409 || e.status === 413 : e instanceof RemoteError && (e.status === 409 || e.status === 413);

/** The machine a give or a take failed on (ItemsHub.fail says it). */
const sideOf = (e: unknown): 'here' | 'there' | null => (e as { side?: 'here' | 'there' } | null)?.side ?? null;

/** A machine that could not be reached (or does not do this): the whole round stops. */
const down = (e: unknown) => e instanceof Unreachable;

/** Words written for the machine that takes ("it differs there") said for this side: here, or on the machine's name. */
export const phrase = (words: string, taker: 'here' | { name: string }) => words.replace(/\bthere\b/g, taker === 'here' ? 'here' : `on ${taker.name}`);

export class ItemsHub {
  private running = new Map<string, Promise<void>>();
  private again = new Set<string>();
  /** When each missing item was first seen missing. */
  private missing = new Map<string, number>();

  constructor(
    private db: DB,
    private seam: Seam,
  ) {
    tables(db);
  }

  // ---- what is kept ---------------------------------------------------------------------------------------

  private rows(machine: string): Row[] {
    return this.db.prepare('select * from machine_items where machine = ?').all(machine) as Row[];
  }
  private row(machine: string, kind: string, id: string): Row | undefined {
    return this.db.prepare('select * from machine_items where machine = ? and kind = ? and id = ?').get(machine, kind, id) as Row | undefined;
  }
  private save(r: Row) {
    this.db
      .prepare(
        `insert into machine_items (machine, kind, id, title, here_sig, there_sig, state, note, side, at, kept_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         on conflict (machine, kind, id) do update set title = excluded.title, here_sig = excluded.here_sig, there_sig = excluded.there_sig, state = excluded.state, note = excluded.note, side = excluded.side, at = excluded.at`,
      )
      .run(r.machine, r.kind, r.id, r.title, r.here_sig, r.there_sig, r.state, r.note, r.side, r.at, r.kept_at);
  }
  private drop(r: Pick<Row, 'machine' | 'kind' | 'id'>) {
    this.db.prepare('delete from machine_items where machine = ? and kind = ? and id = ?').run(r.machine, r.kind, r.id);
    this.missing.delete(`${r.machine}\0${r.kind}\0${r.id}`);
  }

  /** Forgets what is kept for machines that are no longer in Settings → Machines. */
  forgetGone(): void {
    const known = new Set(this.seam.machines().map((m) => m.id));
    const rows = this.db.prepare('select distinct machine from machine_items').all() as { machine: string }[];
    for (const r of rows) if (!known.has(r.machine)) this.db.prepare('delete from machine_items where machine = ?').run(r.machine);
  }

  /** The machines something is kept for. */
  keptMachines(): string[] {
    return (this.db.prepare('select distinct machine from machine_items').all() as { machine: string }[]).map((r) => r.machine);
  }

  // ---- the lists ------------------------------------------------------------------------------------------

  /** Both sides' lists merged by kind and id, with what is kept. */
  async pairs(machine: string): Promise<ItemPair[]> {
    const [l, r] = await Promise.all([this.seam.local.list(), this.seam.remote(machine).list()]);
    return this.merge(machine, l.items, r.items);
  }

  private merge(machine: string, local: MachineItem[], remote: MachineItem[]): ItemPair[] {
    const rows = new Map(this.rows(machine).map((r) => [`${r.kind}\0${r.id}`, r]));
    const keys = new Map<string, { l?: MachineItem; r?: MachineItem }>();
    for (const i of local) keys.set(`${i.kind}\0${i.id}`, { l: i });
    for (const i of remote) keys.set(`${i.kind}\0${i.id}`, { ...keys.get(`${i.kind}\0${i.id}`), r: i });
    for (const [k, row] of rows) if (!keys.has(k)) keys.set(k, {});
    const out: ItemPair[] = [];
    for (const [k, v] of keys) {
      const row = rows.get(k);
      const [kind, id] = k.split('\0') as [ItemKind, string];
      const any = v.l ?? v.r;
      const inStep = !!v.l && !!v.r && (v.l.sig === v.r.sig || (!!row && row.here_sig === v.l.sig && row.there_sig === v.r.sig));
      out.push({
        kind,
        id,
        title: any?.title ?? row?.title ?? id,
        ...((v.l?.detail ?? v.r?.detail) ? { detail: v.l?.detail ?? v.r?.detail } : {}),
        ...(v.l ? { here: { on: v.l.on, ...(v.l.at ? { at: v.l.at } : {}) } } : {}),
        ...(v.r ? { there: { on: v.r.on, ...(v.r.at ? { at: v.r.at } : {}) } } : {}),
        same: inStep,
        kept: !!row,
        ...(row?.state ? { state: row.state } : {}),
        ...(row?.note ? { note: row.note } : {}),
        ...(row?.note && row.side ? { side: row.side } : {}),
        ...(row?.at ? { at: row.at } : {}),
      });
    }
    return out.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  }

  // ---- picking --------------------------------------------------------------------------------------------

  /** Picks an item to keep in step (a round for the machine at once, waited for a little), or lets it go: both stay as they are. */
  async keep(machine: string, kind: ItemKind, id: string, keep: boolean): Promise<ItemPair> {
    const remote = this.seam.remote(machine);
    const [l, r] = await Promise.all([this.seam.local.list(), remote.list()]);
    const found = [...l.items, ...r.items].find((i) => i.kind === kind && i.id === id);
    if (keep) {
      if (!found && !this.row(machine, kind, id)) throw new HttpError(404, 'That is on neither machine');
      if (!this.row(machine, kind, id)) {
        this.save({ machine, kind, id, title: found?.title ?? id, here_sig: null, there_sig: null, state: null, note: null, side: null, at: null, kept_at: this.seam.now() });
        this.seam.tell({ t: 'feature', id: 'items', data: { machine } });
      }
      await Promise.race([this.round(machine).catch(() => {}), new Promise((res) => setTimeout(res, this.seam.pickWaitMs).unref?.())]);
    } else {
      this.drop({ machine, kind, id });
      this.seam.tell({ t: 'feature', id: 'items', data: { machine } });
    }
    // As it is now (the round may have changed either side).
    const [l2, r2] = await Promise.all([this.seam.local.list(), remote.list()]).catch(() => [l, r] as const);
    const pair = this.merge(machine, l2.items, r2.items).find((p) => p.kind === kind && p.id === id);
    if (!pair) throw new HttpError(404, 'That is on neither machine');
    return pair;
  }

  // ---- a round --------------------------------------------------------------------------------------------

  /** A round for the machine now: one at a time for a machine (a call during one asks for another when it ends). */
  round(machine: string): Promise<void> {
    const running = this.running.get(machine);
    if (running) {
      this.again.add(machine);
      return running;
    }
    const p = (async () => {
      try {
        do {
          this.again.delete(machine);
          await this.once(machine);
        } while (this.again.has(machine));
      } finally {
        this.running.delete(machine);
      }
    })();
    this.running.set(machine, p);
    return p;
  }

  private async once(machine: string): Promise<void> {
    const rows = this.rows(machine);
    if (!rows.length) return;
    const there = this.seam.remote(machine);
    const [l, r] = await Promise.all([this.seam.local.list(), there.list()]);
    const L = new Map(l.items.map((i) => [`${i.kind}\0${i.id}`, i]));
    const R = new Map(r.items.map((i) => [`${i.kind}\0${i.id}`, i]));
    let changed = false;
    for (const row of rows) {
      // A kind that could not be read on a side just now says nothing about its items.
      if (l.unread.includes(row.kind) || r.unread.includes(row.kind)) continue;
      const key = `${row.kind}\0${row.id}`;
      const before = JSON.stringify(row);
      try {
        await this.settle(row, L.get(key), R.get(key), there);
      } catch (e) {
        if (down(e)) throw e;
        this.mark(row, waits(e) ? 'waiting' : 'error', wordsOf(e), { side: sideOf(e) });
      }
      const now = this.row(machine, row.kind, row.id);
      if (JSON.stringify(now) !== before) changed = true;
    }
    if (changed) this.seam.tell({ t: 'feature', id: 'items', data: { machine } });
  }

  private mark(row: Row, state: 'ok' | 'waiting' | 'error', note: string | null, patch: Partial<Row> = {}) {
    const cur = this.row(row.machine, row.kind, row.id);
    if (!cur) return;
    this.save({ ...cur, ...patch, state, note, side: patch.side ?? null, at: patch.at ?? cur.at });
  }

  private async settle(row: Row, l: MachineItem | undefined, r: MachineItem | undefined, there: Side): Promise<void> {
    const key = `${row.machine}\0${row.kind}\0${row.id}`;
    const hasBase = row.here_sig !== null && row.there_sig !== null;
    const now = this.seam.now();
    if (!l && !r) {
      // On neither: the pick goes.
      this.drop(row);
      return;
    }
    if (l && r) this.missing.delete(key);
    const title = (l ?? r)!.title;
    const ok = (hs: string, ts: string, at = now) => this.mark(row, 'ok', null, { title, here_sig: hs, there_sig: ts, at });

    if (!l || !r) {
      const missingHere = !l;
      if (hasBase) {
        // It was on both: one of them took it away. It is no longer kept in step, and the other keeps it.
        const first = this.missing.get(key) ?? now;
        this.missing.set(key, first);
        if (now - first >= this.seam.goneAfterMs) {
          this.drop(row);
          this.seam.notify({
            kind: 'done',
            title: `“${title}” is no longer kept in step with ${there.name}`,
            body: missingHere
              ? `It is gone from this machine, so it stays as it is on ${there.name}. Pick it again to keep it in step.`
              : `It is gone from ${there.name}, so it stays as it is here. Pick it again to keep it in step.`,
            url: '/settings?s=machines',
          });
        }
        return;
      }
      // Only on one side: given to the other (a sign-in or a key it needs stays where it is).
      const [giver, taker, takerIsHere] = missingHere ? ([there, this.seam.local, true] as const) : ([this.seam.local, there, false] as const);
      const have = (l ?? r)!;
      if (have.stays) {
        // Words that name the other machine ("Sign in to it there") are done on the one that would take it; the rest (a key in its files) on the one that has it.
        this.mark(row, 'waiting', phrase(have.stays, takerIsHere ? 'here' : there), { title, side: /\bthere\b/.test(have.stays) === takerIsHere ? 'here' : 'there' });
        return;
      }
      const item = await giver.give(row.kind, row.id).catch((e) => this.fail(e, takerIsHere, !takerIsHere, there));
      const res = await taker.take(row.kind, row.id, item).catch((e) => this.fail(e, takerIsHere, takerIsHere, there));
      if (missingHere) ok(res.sig || have.sig, have.sig);
      else ok(have.sig, res.sig || have.sig);
      return;
    }

    // On both.
    let way: 'same' | 'push' | 'pull' | 'wait' = 'same';
    if (l.sig !== r.sig) {
      if (hasBase) {
        const lc = l.sig !== row.here_sig;
        const rc = r.sig !== row.there_sig;
        way = !lc && !rc ? 'same' : lc && !rc ? 'push' : rc && !lc ? 'pull' : 'wait';
      } else way = 'wait';
      if (way === 'wait') way = l.at && r.at && l.at !== r.at ? (l.at > r.at ? 'push' : 'pull') : 'wait';
    }
    if (way === 'same') {
      if (row.state === 'ok' && row.here_sig === l.sig && row.there_sig === r.sig && row.title === title) return;
      ok(l.sig, r.sig, row.state === 'ok' && row.at ? row.at : now);
      return;
    }
    if (way === 'wait') {
      this.mark(row, 'waiting', 'It differs on the two: change it on one of them', { title });
      return;
    }
    const takerIsHere = way === 'pull';
    const [giver, taker] = takerIsHere ? ([there, this.seam.local] as const) : ([this.seam.local, there] as const);
    const item = await giver.give(row.kind, row.id).catch((e) => this.fail(e, takerIsHere, !takerIsHere, there));
    const res = await taker.take(row.kind, row.id, item).catch((e) => this.fail(e, takerIsHere, takerIsHere, there));
    if (takerIsHere) ok(res.sig || r.sig, r.sig);
    else ok(l.sig, res.sig || l.sig);
  }

  /** Rethrows what a give or a take answered, with the words said for this side and the machine it was answered on. */
  private fail(e: unknown, takerIsHere: boolean, onHere: boolean, there: Side): never {
    const said = phrase(wordsOf(e), takerIsHere ? 'here' : there);
    const err = waits(e) ? (e instanceof HttpError ? new HttpError(e.status, said) : new RemoteError((e as RemoteError).status, said)) : e;
    throw err instanceof Error ? Object.assign(err, { side: onHere ? 'here' : 'there' }) : err;
  }
}

// ---- this app's own --------------------------------------------------------------------------------------

/** An error as the page should see it: this app's own errors stay, a machine that cannot be reached is a gateway's. */
function http(e: unknown): Error {
  if (e instanceof HttpError) return e;
  if (e instanceof Unreachable) return new HttpError(502, e.message);
  if (e instanceof RemoteError) return new HttpError(e.status >= 400 && e.status < 600 ? e.status : 502, e.message);
  return e as Error;
}

const KINDS = new Set<string>(ITEM_KINDS);
const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max && !v.includes('\0') ? v : undefined);

/** What a machine listed, checked: an item with a part that is not as it should be is left out. */
export function checkList(raw: unknown): { items: MachineItem[]; unread: ItemKind[] } {
  const o = (raw ?? {}) as { items?: unknown; unread?: unknown };
  if (!Array.isArray(o.items)) throw new Unreachable('That machine did not answer as Hydor does');
  const items: MachineItem[] = [];
  for (const x of o.items.slice(0, 5000) as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object' || !KINDS.has(String(x.kind))) continue;
    const id = str(x.id, 200);
    const sig = str(x.sig, 200);
    if (!id || !sig || typeof x.on !== 'boolean') continue;
    const detail = str(x.detail, 400);
    const stays = str(x.stays, 300);
    items.push({
      kind: x.kind as ItemKind,
      id,
      title: str(x.title, 300) || id,
      ...(detail ? { detail } : {}),
      sig,
      ...(typeof x.at === 'number' && Number.isFinite(x.at) ? { at: x.at } : {}),
      on: x.on,
      ...(stays ? { stays } : {}),
    });
  }
  const unread = Array.isArray(o.unread) ? (o.unread.filter((k) => KINDS.has(String(k))) as ItemKind[]) : [];
  return { items, unread };
}

function remoteSide(ref: string): Side {
  const api = machineApi(ref);
  return {
    name: api.name,
    async list() {
      const ask = () => api.call('GET', '/api/items', { needs: NEEDS, timeoutMs: LONG });
      try {
        return checkList(await ask());
      } catch (e) {
        // A Hydor that has no such routes: asked for its version first, so the words can say it.
        if (!(e instanceof Unreachable) || !/an older version/.test(e.message)) throw e;
        await api.info().catch(() => undefined);
        return checkList(await ask());
      }
    },
    async give(kind, id) {
      return (await api.call<{ item?: unknown }>('GET', `/api/items/${kind}/${enc(id)}`, { needs: NEEDS, timeoutMs: LONG })).item;
    },
    async take(kind, id, item) {
      const r = await api.call<{ sig?: unknown }>('PUT', `/api/items/${kind}/${enc(id)}`, { body: { item }, needs: NEEDS, timeoutMs: 5 * 60_000 });
      return { sig: str(r.sig, 200) ?? '' };
    },
  };
}

let hub: ItemsHub | null = null;
let stopTimers: (() => void) | null = null;
const WATCHED = new Set(['skillpack', 'plugins', 'connections', 'mcpservers']);

export const itemsHub: Feature = {
  id: 'items',
  routes(d) {
    const c: ItemsCtx = { db: d.db, broadcast: (e) => d.broadcast(e) };
    const machines = () => transferMachines();
    const local: Side = {
      name: 'here',
      list: () => listItems(c),
      give: async (k, id) => (await giveItem(c, k, id)).item,
      take: (k, id, item) => takeItem(c, k, id, item),
    };
    hub = new ItemsHub(d.db, {
      local,
      remote: (id) => remoteSide(id),
      machines: () => (machines()?.list() ?? []).map((m: MachineView) => ({ id: m.id, name: m.name, online: m.status.state === 'online' })),
      now: () => Date.now(),
      goneAfterMs: 30_000,
      pickWaitMs: 20_000,
      tell: (e) => d.broadcast(e),
      notify: (n) => d.sessions.emit('notify', { key: '', agent: 'claude', at: Date.now(), ownWords: true, ...n } satisfies NotifyEvent),
    });
    const h = () => hub!;
    const known = (req: { params: unknown }) => {
      const id = String((req.params as { id: string }).id ?? '');
      if (!machines()?.list().some((m) => m.id === id)) throw new HttpError(404, 'No such machine');
      return id;
    };
    d.app.get('/api/machines/:id/items', async (req) => {
      const id = known(req);
      try {
        return { items: await h().pairs(id), reachable: true };
      } catch (e) {
        throw http(e);
      }
    });
    d.app.put('/api/machines/:id/items', async (req) => {
      const id = known(req);
      const b = (req.body ?? {}) as { kind?: unknown; id?: unknown; keep?: unknown };
      if (!KINDS.has(String(b.kind)) || !str(b.id, 200) || typeof b.keep !== 'boolean') throw new HttpError(400, 'Say which item and whether to keep it: { kind, id, keep }');
      try {
        return { item: await h().keep(id, b.kind as ItemKind, b.id as string, b.keep) };
      } catch (e) {
        throw http(e);
      }
    });
    d.app.post('/api/machines/:id/items/sync', async (req) => {
      const id = known(req);
      try {
        await Promise.race([h().round(id), new Promise((res) => setTimeout(res, 2 * 60_000).unref?.())]);
        return { items: await h().pairs(id) };
      } catch (e) {
        throw http(e);
      }
    });
  },

  start() {
    const m = transferMachines();
    const h = hub;
    if (!m || !h) return;
    const online = new Map<string, boolean>();
    const timers = new Map<string, NodeJS.Timeout>();
    /** A round for a machine soon (not again while one is waiting). */
    const soon = (machine: string, ms: number) => {
      if (timers.has(machine)) return;
      const t = setTimeout(() => {
        timers.delete(machine);
        h.round(machine).catch((e) => console.warn(`[items] ${machine}: ${wordsOf(e)}`));
      }, ms);
      t.unref();
      timers.set(machine, t);
    };
    const kept = () => new Set(h.keptMachines());
    /** A machine that came online gets a round; one that is no longer listed loses what was kept for it. */
    const check = () => {
      h.forgetGone();
      const list = m.list();
      const withPicks = kept();
      for (const x of list) {
        const on = x.status.state === 'online';
        if (on && !online.get(x.id) && withPicks.has(x.id)) soon(x.id, 2000);
        online.set(x.id, on);
      }
    };
    const onChanged = () => check();
    m.on('changed', onChanged);
    const poll = setInterval(check, 20_000);
    const every = setInterval(() => {
      const withPicks = kept();
      for (const x of m.list()) if (x.status.state === 'online' && withPicks.has(x.id)) soon(x.id, 0);
    }, 10 * 60_000);
    poll.unref();
    every.unref();
    check();
    watch = (e) => {
      if (e.t !== 'feature' || !WATCHED.has(e.id)) return;
      const withPicks = kept();
      for (const x of m.list()) if (x.status.state === 'online' && withPicks.has(x.id)) soon(x.id, 5000);
    };
    stopTimers = () => {
      m.off('changed', onChanged);
      clearInterval(poll);
      clearInterval(every);
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
      watch = null;
    };
  },

  event(e) {
    watch?.(e);
  },

  stop() {
    stopTimers?.();
    stopTimers = null;
  },
};

let watch: ((e: ServerEvent) => void) | null = null;
