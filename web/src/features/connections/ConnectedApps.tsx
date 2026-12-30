// Apps → Connected apps (/apps/connected): the accounts connected, each a row that opens its page, then every service there
// is to connect, by what it helps with. (It was Settings → Connections; /settings?s=connections comes here.)
import { useEffect, useRef } from 'react';
import { ExternalLink } from 'lucide-react';
import type { CatalogApp, ConnectionView } from '@shared/connections';
import { go } from '../../lib/nav';
import { Button } from '../../components/ui';
import { byTopic, Part, type Shelf } from '../apps/Shelves';
import { ServiceTile } from '../apps/ThingCards';
import { servicePath } from '../apps/places';
import { GRID } from '../apps/Tile';
import { TOPICS } from '../apps/topics';
import { ConnectionRow } from './Connection';
import { REPO_CATALOG } from './store';

function Accounts({ list, services, onConnect }: { list: ConnectionView[]; services: CatalogApp[]; onConnect: (s: CatalogApp) => void }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
      {list.map((c) => <ConnectionRow key={c.id} c={c} path={servicePath(c.id)} onConnect={() => onConnect(services.find((s) => s.id === c.id) ?? c.app)} />)}
    </ul>
  );
}

/** `to`: the part an address asked for (?tab=market, the services). */
export function ConnectedApps({ shelf, to }: { shelf: Shelf; to: 'market' | null }) {
  const { connections, services } = shelf.all;
  const market = useRef<HTMLDivElement>(null);
  const some = connections.length > 0;
  useEffect(() => {
    if (to === 'market' && some) market.current?.scrollIntoView({ block: 'start' });
  }, [to, some]);
  const topics = byTopic(shelf.all);
  const is = new Set(connections.map((c) => c.id));
  // What needs the person comes first.
  const accounts = [...connections].sort((a, b) => Number(b.status === 'signin' || b.status === 'error') - Number(a.status === 'signin' || a.status === 'error'));
  return (
    <div className="space-y-8">
      {some && (
        <Part title="Your accounts" sub={connections.length} note="Every agent has the ones that are on.">
          <Accounts list={accounts} services={services} onConnect={shelf.onConnect} />
        </Part>
      )}
      <div ref={market} className="scroll-mt-4 space-y-6">
        <div>
          <h2 className="text-[19px] font-semibold tracking-tight">Connect a service</h2>
          <p className="mt-0.5 text-[13.5px] text-fg-2">Sign in once, and every agent can work with it: read your mail, look at a design, file an issue.</p>
        </div>
        {TOPICS.map((t) => {
          const list = (topics.get(t.id)?.services ?? []).filter((s) => !is.has(s.id));
          if (!list.length) return null;
          return (
            <Part key={t.id} title={t.label} sub={list.length}>
              <div className={GRID}>{list.map((s) => <ServiceTile key={s.id} s={s} alone onConnect={shelf.onConnect} />)}</div>
            </Part>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-line bg-panel px-4 py-3.5">
        <div className="min-w-0 flex-1 basis-[260px]">
          <h2 className="text-[14px] font-semibold">Missing a service?</h2>
          <p className="text-[13px] leading-snug text-fg-2">Add any tool server by its address, or add the service to the catalog for everyone.</p>
        </div>
        <Button size="sm" onClick={() => go('/settings?s=mcp')}>Add a tool server</Button>
        <a href={REPO_CATALOG} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">
          <span>Add it to the catalog</span> <ExternalLink size={12} aria-hidden />
        </a>
      </div>
    </div>
  );
}
