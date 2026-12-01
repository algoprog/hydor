// A machine for the tests of moving a schedule (carry-test.ts, move-test.ts): its own database, scheduler and routes,
// as a second computer would have, in this process. Not part of the app.
import { EventEmitter } from 'node:events';
import path from 'node:path';
import Fastify from 'fastify';
import { appTables } from '../connections/apps.ts';
import { vaultTables } from '../connections/vault.ts';
import { kvSet, openDb, type DB } from '../db.ts';
import { mailTables } from '../mail/accounts.ts';
import type { Deps } from '../features/types.ts';
import { ensureTables } from '../apps/store.ts';
import { initMedia } from '../media/store.ts';
import { initPages } from '../pages/store.ts';
import { Scheduler } from '../scheduler.ts';
import type { SessionManager } from '../sessions.ts';
import { automations } from './index.ts';
import type { MachineApi } from '../spaces/transfer/endpoints.ts';
import { RemoteError, Unreachable } from '../spaces/transfer/endpoints.ts';

class Sessions extends EventEmitter {
  summary() {
    return null;
  }
  queueSummary() {}
  resumeLookup?: unknown;
  noticeGate?: unknown;
}

export interface Machine {
  name: string;
  db: DB;
  scheduler: Scheduler;
  deps: Deps;
  app: ReturnType<typeof Fastify>;
}

/** A machine with its routes (the automations feature's, which include the carry routes), ready to be asked. */
export async function makeMachine(name: string, dir: string, tz: string): Promise<Machine> {
  const db = openDb(path.join(dir, `${name}.db`));
  kvSet(db, 'user.tz', tz);
  initPages(db);
  initMedia(db);
  ensureTables(db);
  vaultTables(db);
  appTables(db);
  mailTables(db);
  const sessions = new Sessions() as unknown as SessionManager;
  const scheduler = new Scheduler(db, sessions);
  const app = Fastify();
  app.setErrorHandler((err: Error & { status?: number; statusCode?: number }, _req, reply) => reply.code(err.status ?? err.statusCode ?? 500).send({ error: err.message }));
  const deps = { app, db, sessions, scheduler, models: null as never, broadcast: () => {}, toSubscribers: () => {}, publicBase: () => 'https://example.test' } as Deps;
  automations.routes!(deps);
  await app.ready();
  return { name, db, scheduler, deps, app };
}

/** How the hub would call this machine over its API, without a network: the request goes into its routes as it is. */
export function apiOf(m: Machine, o: { down?: () => string | null } = {}): MachineApi {
  return {
    ref: m.name,
    name: m.name,
    info: async () => ({ host: m.name, version: '0.128.0', home: '/', platform: 'linux', id: m.name }),
    async call(method, url, c) {
      const why = o.down?.();
      if (why) throw new Unreachable(`${m.name} is not reachable: ${why}`);
      const r = await m.app.inject({ method: method as 'GET', url, ...(c.body !== undefined ? { payload: JSON.stringify(c.body), headers: { 'content-type': 'application/json' } } : {}) });
      const j = r.body ? JSON.parse(r.body) : {};
      if (r.statusCode >= 400) throw new RemoteError(r.statusCode, j.error ?? `${m.name} answered ${r.statusCode}`);
      return j;
    },
  } as MachineApi;
}
