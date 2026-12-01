// Connected apps (Apps → Connected apps), kept in step as which app it is and what each of its tools may do (on, off or Ask
// first). A sign-in, a key and any detail entered for it (a folder, an account) stay on each machine: an app that needs one is
// connected on each by hand, and once it is, its tool choices follow. Whether it is on stays each machine's own.
import type { CatalogApp } from '../../shared/connections.ts';
import type { MachineItem } from '../../shared/machine-items.ts';
import { HttpError } from '../auth.ts';
import { connection, connections, isRemote, replacePrefs } from '../connections/apps.ts';
import { catalogApp, APP_ID } from '../connections/catalog.ts';
import { connectPlain, testConnection } from '../connections/connect.ts';
import { isObject, sigOf, type ItemKindImpl, type ItemsCtx } from './common.ts';

const SIGN_IN = 'Sign in to it there';
const CONNECT = 'Connect it there: it takes details you enter on each machine';

/** Why an app cannot be connected by another machine's say, or null: a sign-in, a key, a secret field or a detail it asks for. */
export function staysFor(entry: CatalogApp): string | null {
  if (entry.server.transport === 'builtin' || entry.auth.type !== 'none' || (entry.fields ?? []).some((f) => f.secret)) return SIGN_IN;
  if ((entry.fields ?? []).length) return CONNECT;
  return null;
}

type Prefs = Record<string, boolean | 'ask'>;

/** The choices in an order that is the same everywhere. */
const canon = (prefs: Prefs) => Object.entries(prefs).sort(([a], [b]) => (a < b ? -1 : 1));

/** The tool choices of what came from outside: names of a sensible size and the three states, at most 500 of them. */
function prefsOf(v: unknown): Prefs {
  if (!isObject(v)) throw new HttpError(400, 'The tool choices did not come as they should');
  const entries = Object.entries(v);
  if (entries.length > 500) throw new HttpError(400, 'The app came with too many tool choices');
  const out: Prefs = {};
  for (const [k, x] of entries) {
    if (!k || k.length > 120 || k.includes('\0')) throw new HttpError(400, 'A tool has a name it should not have');
    if (typeof x !== 'boolean' && x !== 'ask') throw new HttpError(400, `The choice for the tool ${k.slice(0, 40)} is not on, off or Ask first`);
    out[k] = x;
  }
  return out;
}

/** What tests the new connection once it is made (the page's own route does this for a remote app); tests give their own. */
let tester: (c: ItemsCtx, id: string) => void = (c, id) => {
  const conn = connection(c.db, id);
  if (conn && isRemote(conn.entry)) void testConnection(c.db, conn).then(() => changed(c, id), () => changed(c, id));
};
export const setConnectionTester = (fn: typeof tester) => {
  tester = fn;
};

const changed = (c: ItemsCtx, id: string) => c.broadcast({ t: 'feature', id: 'connections', data: { changed: 'apps', app: id } });

export const connectionItems: ItemKindImpl = {
  list(c) {
    return connections(c.db).map((conn): MachineItem => {
      const stays = staysFor(conn.entry);
      return {
        kind: 'connection',
        id: conn.id,
        title: conn.entry.name,
        ...(conn.entry.description ? { detail: conn.entry.description.slice(0, 160) } : {}),
        sig: sigOf('connection', conn.id, canon(conn.prefs)),
        at: conn.updatedAt,
        on: conn.enabled,
        ...(stays ? { stays } : {}),
      };
    });
  },

  give(c, id) {
    const conn = connection(c.db, id);
    if (!conn) throw new HttpError(404, `${id} is not connected`);
    // The tool choices are all that goes: no detail, no sign-in, no key.
    return { fields: {}, prefs: conn.prefs };
  },

  async take(c, id, item) {
    if (!APP_ID.test(id)) throw new HttpError(400, 'That is not the name of an app');
    if (!isObject(item)) throw new HttpError(400, 'The app did not come as it should');
    const prefs = prefsOf(item.prefs ?? {});
    const entry = catalogApp(id);
    const have = connection(c.db, id);
    if (!have) {
      if (!entry) throw new HttpError(409, 'It is not in the list of apps there: update Hydor there');
      const why = staysFor(entry);
      if (why) throw new HttpError(409, why);
      connectPlain(c.db, entry, { fields: {} });
      changed(c, id);
      tester(c, id);
    }
    replacePrefs(c.db, id, prefs);
    changed(c, id);
  },
};
