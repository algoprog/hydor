// One list of all there is on the Apps page (agent apps, web apps, services and keys) and the search over it: typing
// "slack" anywhere finds the service, "trip" the trip planner and the flights, "invoice" what reads or sends one.
import { CONNECTION_CATEGORIES, namedInWords, type CatalogApp, type ConnectionView, type SecretView } from '@shared/connections';
import type { WebApp } from '@shared/webapps';
import type { Gallery, ReadyApp } from './api';
import { searchText } from './discovery';
import { findIn, foldAll, type Findable } from './find';
import { placeOfApp, placeOfService, topicOf } from './topics';

export type OwnApp = Gallery['apps'][number];
export type AgentApp = OwnApp | ReadyApp;

export type Thing =
  | { kind: 'app'; key: string; app: AgentApp }
  | { kind: 'web'; key: string; web: WebApp }
  | { kind: 'service'; key: string; service: CatalogApp; c?: ConnectionView }
  | { kind: 'secret'; key: string; secret: SecretView };

/** The parts of the page a thing can be in, as the search's filter names them. */
export type Part = 'agent' | 'connected' | 'keys';
export const partOf = (t: Thing): Part => (t.kind === 'service' ? 'connected' : t.kind === 'secret' ? 'keys' : 'agent');

/** An app's id as its page and the favorites have it: yours as it is, a ready-made one "tpl:<id>". */
export const idOf = (a: AgentApp) => ('installed' in a ? `tpl:${a.id}` : a.id);

export const thingOfApp = (app: AgentApp): Thing => ({ kind: 'app', key: idOf(app), app });
export const thingOfWeb = (web: WebApp): Thing => ({ kind: 'web', key: `web:${web.id}`, web });
export const thingOfService = (service: CatalogApp, c?: ConnectionView): Thing => ({ kind: 'service', key: `svc:${service.id}`, service, ...(c ? { c } : {}) });
export const thingOfKey = (secret: SecretView): Thing => ({ kind: 'secret', key: `key:${secret.name}`, secret });

export const nameOf = (t: Thing) => (t.kind === 'app' ? t.app.name : t.kind === 'web' ? t.web.name : t.kind === 'service' ? t.service.name : t.secret.name);

export interface Everything {
  /** Yours first, then the ready-made ones that are installed. */
  apps: AgentApp[];
  /** Building blocks, yours and the ready-made ones. */
  blocks: AgentApp[];
  /** Ready-made apps uninstalled here. */
  removed: ReadyApp[];
  web: WebApp[];
  services: CatalogApp[];
  connections: ConnectionView[];
  keys: SecretView[];
}

/** What the server sent, sorted into the parts of the page. */
export function everything(g: Pick<Gallery, 'apps' | 'templates'> | null, web: WebApp[], services: CatalogApp[], connections: ConnectionView[], keys: SecretView[]): Everything {
  const own = g?.apps ?? [];
  const ready = g?.templates ?? [];
  return {
    apps: [...own.filter((a) => !a.block), ...ready.filter((t) => !t.block && t.installed)],
    blocks: [...own.filter((a) => a.block), ...ready.filter((t) => t.block)],
    removed: ready.filter((t) => !t.block && !t.installed),
    web,
    // A service the catalog no longer has is still here while it is connected.
    services: [...services, ...connections.filter((c) => !services.some((s) => s.id === c.id)).map((c) => c.app)],
    connections,
    keys,
  };
}

interface Entry {
  item: Thing;
  text: Findable;
  weight: number;
}

/** The words each thing is found by, ready to compare. `tr`: into the app's language. */
export function indexOf(all: Everything, tr: (s: string) => string): Entry[] {
  const both = (...values: (string | undefined)[]) => [...new Set(values.filter((v): v is string => !!v).flatMap((v) => [v, tr(v)]))];
  const topic = (id: string | null) => (id && !id.startsWith('kind:') ? topicOf(id)?.label : undefined);
  const app = (a: AgentApp, weight: number): Entry => {
    const text = searchText(a, tr);
    return { item: thingOfApp(a), text: foldAll({ ...text, kind: [...text.kind, ...both(topic(placeOfApp(a)))] }), weight };
  };
  const connected = new Map(all.connections.map((c) => [c.id, c]));
  return [
    ...all.apps.map((a) => app(a, 'installed' in a ? 1 : 1.15)),
    ...all.web.map((w) => ({ item: thingOfWeb(w), text: foldAll({ name: [w.name], kind: both('Web apps'), about: [w.slug] }), weight: 1.15 })),
    ...all.services.map((s) => {
      const c = connected.get(s.id);
      return {
        item: thingOfService(s, c),
        text: foldAll({ name: namedInWords(s) ? both(s.name) : [s.name], kind: both(CONNECTION_CATEGORIES[s.category], topic(placeOfService(s))), about: [...both(s.description), ...(s.keywords ?? []), s.id, c?.hint ?? ''] }),
        weight: c ? 1.1 : s.featured ? 1.04 : 1,
      };
    }),
    ...all.keys.map((k) => ({ item: thingOfKey(k), text: foldAll({ name: [k.name], kind: both('Keys'), about: [k.note, ...k.domains] }), weight: 0.9 })),
    ...all.blocks.map((a) => app(a, 0.8)),
    ...all.removed.map((a) => app(a, 0.7)),
  ];
}

/** What fits the words typed, the best first (names in order where it is a tie). */
export function search(q: string, index: Entry[]): { found: Thing[]; close: boolean } {
  const { hits, close } = findIn(q, index);
  return { found: hits.sort((a, b) => b.fit - a.fit || nameOf(a.item).localeCompare(nameOf(b.item))).map((h) => h.item), close };
}
