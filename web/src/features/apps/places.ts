// The places of the Apps page and their addresses, so a link opens any of them:
//
//   /apps                       all of it: yours first, then every topic with its agent apps and services
//   /apps?place=yours           favorites, the ones used lately, those made here, connected accounts
//   /apps?place=agent           agent apps, by what they help with
//   /apps?topic=<id>            one topic (topics.ts), both kinds; ?kind=<name> a category of the person's own
//   /apps/connected             connected accounts, and every service there is to connect
//   /apps/connected?tab=keys    the keys (&key=<name> shows one)
//   /apps/connected/<service>   a service's own page (connections/ServicePage.tsx)
//   &q=<words>                  on any of them, what the search box holds
import { TOPICS, topicOf, topicOfCategory } from './topics';

export type Place = 'all' | 'yours' | 'agent' | 'connected' | 'keys' | `topic:${string}` | `kind:${string}`;

export const topicIn = (p: Place) => (p.startsWith('topic:') ? topicOf(p.slice(6)) : undefined);
export const kindIn = (p: Place) => (p.startsWith('kind:') ? p.slice(5) : null);

/** Where an address leads. The places the page had before (?place=own, ?kind=Research…) still lead to what took theirs. */
export function placeAt(path: string, q: URLSearchParams): Place {
  if (path === '/apps/connected') return q.get('tab') === 'keys' ? 'keys' : 'connected';
  const topic = q.get('topic');
  if (topic && topicOf(topic)) return `topic:${topic}`;
  const place = q.get('place');
  const kind = q.get('kind') ?? (place?.startsWith('kind:') ? place.slice(5) : null);
  if (kind && kind !== 'All') {
    const at = topicOfCategory(kind);
    return at ? `topic:${at}` : `kind:${kind}`;
  }
  if (place === 'agent') return 'agent';
  return place === 'yours' || place === 'own' || place === 'pinned' || place === 'recent' || place === 'web' ? 'yours' : 'all';
}

export function addressOf(p: Place, find = ''): string {
  const q = new URLSearchParams();
  let path = '/apps';
  if (p === 'connected' || p === 'keys') path = '/apps/connected';
  if (p === 'keys') q.set('tab', 'keys');
  if (p === 'yours' || p === 'agent') q.set('place', p);
  if (p.startsWith('topic:')) q.set('topic', p.slice(6));
  if (p.startsWith('kind:')) q.set('kind', p.slice(5));
  if (find.trim()) q.set('q', find.trim());
  return `${path}${q.size ? `?${q}` : ''}`;
}

/** A service's page: what it is, its account and its tools. */
export const servicePath = (id: string) => `/apps/connected/${encodeURIComponent(id)}`;

export const PLACE_LABEL: Record<'all' | 'yours' | 'agent' | 'connected' | 'keys', string> = {
  all: 'All apps',
  yours: 'Your apps',
  agent: 'Agent apps',
  connected: 'Connected apps',
  keys: 'Keys',
};

export const labelOf = (p: Place): string => topicIn(p)?.label ?? kindIn(p) ?? PLACE_LABEL[p as keyof typeof PLACE_LABEL] ?? PLACE_LABEL.all;

export { TOPICS };
