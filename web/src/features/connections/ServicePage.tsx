// A service's own page (/apps/connected/<id>), laid out as an agent app's: what it is, then what to do to connect it, or,
// once it is connected, how its account stands, whether every session has it, and what its tools may do. Under them, what
// else there is for the same thing, agent apps and services alike.
import { useEffect, useState, type ReactNode } from 'react';
import { useSearch } from 'wouter';
import { ChevronRight, Info, PlugZap, RefreshCw, Unplug } from 'lucide-react';
import type { CatalogApp, ConnectionView } from '@shared/connections';
import { api } from '../../lib/api';
import { useFeatureEvent } from '../../lib/featureEvents';
import { go } from '../../lib/nav';
import { Button, Empty, Switch, Throbber } from '../../components/ui';
import { tr, trWith } from '../../i18n/runtime';
import type { Gallery } from '../apps/api';
import { backToApps } from '../apps/back';
import { AppTile, ServiceTile } from '../apps/ThingCards';
import { servicePath } from '../apps/places';
import { GRID } from '../apps/Tile';
import { inTopicOrder, placeOfApp, placeOfService, serviceOrder, topicOf } from '../apps/topics';
import { PageHeader } from '../layout/PageHeader';
import { ConnectDialog, ServiceFacts, useConnect } from './ConnectDialog';
import { Status, toolsLine, ToolList, useConnection } from './Connection';
import { MailAccounts } from './MailConnect';
import { useSignInReturn } from './signInReturn';
import { AppIcon, serviceName, shortServiceName, useConn } from './store';

function Card({ title, sub, action, children }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-panel">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 flex-1 basis-[220px]">
          <h2 className="text-[14.5px] font-semibold">{title}</h2>
          {sub && <div className="mt-0.5 text-[13px] leading-snug text-fg-3">{sub}</div>}
        </div>
        {action}
      </header>
      {children && <div className="border-t border-line">{children}</div>}
    </section>
  );
}

/** Not connected yet: the same steps as the dialog's, on the page. */
function ConnectCard({ a }: { a: CatalogApp }) {
  const { body, button } = useConnect(a, () => {}, true);
  return (
    <section className="overflow-hidden rounded-2xl border border-line-2 bg-panel">
      <div className="px-4 py-5 sm:px-6">{body}</div>
      <div className="flex justify-end border-t border-line bg-bg-1/60 px-4 py-3 sm:px-6">{button}</div>
    </section>
  );
}

function Connected({ a, c, onChange }: { a: CatalogApp; c: ConnectionView; onChange: () => void }) {
  const { testing, test, set, disconnect, confirmNode } = useConnection(c);
  const name = shortServiceName(a);
  const mail = a.server.transport === 'builtin';
  const oauth = a.auth.type === 'oauth';
  const change = mail || c.status === 'signin' ? null : oauth ? 'Sign in again' : a.auth.type === 'api_key' || a.fields?.length ? 'Change' : null;
  return (
    <>
      {c.status === 'signin' && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-warn/35 bg-warn/8 px-4 py-3.5 sm:px-5">
          <p translate="no" className="min-w-0 flex-1 basis-[220px] text-[13.5px] leading-snug text-fg-2">{trWith('{0} signed you out. Sign in again for agents to use it.', name)}</p>
          <Button variant="primary" onClick={onChange}>
            Sign in again
          </Button>
        </div>
      )}
      {c.catalogChanged && c.status !== 'signin' && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-warn/35 bg-warn/8 px-4 py-3.5 sm:px-5">
          <p className="min-w-0 flex-1 basis-[220px] text-[13.5px] leading-snug text-fg-2">This service has a new address or a new way to sign in. Your account keeps using the old one until you connect it again.</p>
          <Button onClick={onChange}>Connect it again</Button>
        </div>
      )}
      <Card
        title="Account"
        sub={
          <>
            {c.hint && <span translate="no" className="block text-fg-2">{c.hint}</span>}
            <Status c={c} />
          </>
        }
        action={
          <span className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" onClick={test} disabled={testing} icon={testing ? <Throbber /> : <RefreshCw size={13} />}>
              {testing ? 'Testing…' : 'Test'}
            </Button>
            {change && (
              <Button size="sm" onClick={onChange}>
                {change}
              </Button>
            )}
            <Button size="sm" variant="ghost" className="hover:!text-err" icon={<Unplug size={14} />} onClick={disconnect}>
              Disconnect
            </Button>
          </span>
        }
      >
        {mail && (
          <div className="px-4 py-3 sm:px-5">
            <MailAccounts />
          </div>
        )}
      </Card>
      <Card
        title="In every session"
        sub={c.enabled ? trWith('Every agent has {0}. A session can turn it off for itself, from its menu.', name) : trWith('Agents have {0} only in the sessions that turn it on, from their menu.', name)}
        action={<Switch on={c.enabled} onChange={(on) => set({ enabled: on })} label={trWith(c.enabled ? '{0} is on for every session' : '{0} is off unless a session turns it on', serviceName(c))} />}
      />
      {c.tools && c.tools.length > 0 && (
        <Card
          title="What agents may do with it"
          sub={
            <>
              <span className="tnum block">{toolsLine(c)}</span>
              <span className="mt-1 block">On: agents use it freely. Ask first: each call waits in your Outbox, in the Inbox, until you send it. Off: agents don’t get it.</span>
            </>
          }
        >
          <ToolList c={c} set={set} />
        </Card>
      )}
      <aside className="divide-y divide-line border-y border-line">
        <details className="group">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 px-1.5 text-[13.5px] font-medium text-fg-2 hover:text-fg [&::-webkit-details-marker]:hidden">
            <ChevronRight size={15} aria-hidden className="shrink-0 text-fg-3 transition-transform group-open:rotate-90" />
            <span>Details</span>
          </summary>
          <div className="px-1.5 pb-4 pl-8">
            <ServiceFacts a={a} />
          </div>
        </details>
      </aside>
      {confirmNode}
    </>
  );
}

/** What else there is for the same thing: agent apps and services of its topic. */
function Alongside({ a, onConnect }: { a: CatalogApp; onConnect: (s: CatalogApp) => void }) {
  const [g, setG] = useState<Gallery | null>(null);
  const apps = useConn((s) => s.apps);
  const connections = useConn((s) => s.connections);
  useEffect(() => {
    api<Gallery>('/api/apps').then(setG, () => {});
  }, []);
  const place = placeOfService(a);
  const topic = topicOf(place);
  const agent = inTopicOrder((g?.templates ?? []).filter((t) => t.installed && !t.block && placeOfApp(t) === place)).slice(0, 2);
  const services = serviceOrder((apps ?? []).filter((s) => s.id !== a.id && placeOfService(s) === place)).slice(0, 4 - agent.length);
  if (!topic || !g || agent.length + services.length === 0) return null;
  return (
    <section className="pt-3">
      <div className="mb-2.5 flex items-center gap-3">
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight">{topic.label}</h2>
        <button type="button" onClick={() => go(`/apps?topic=${topic.id}`)} className="inline-flex min-h-8 items-center gap-0.5 text-[13px] font-medium text-accent hover:underline">
          <span>Show all</span>
          <ChevronRight size={14} aria-hidden />
        </button>
      </div>
      <div className={GRID}>
        {agent.map((t) => <AppTile key={t.id} a={t} />)}
        {services.map((s) => <ServiceTile key={s.id} s={s} c={connections?.find((c) => c.id === s.id)} onConnect={onConnect} />)}
      </div>
    </section>
  );
}

export function ServicePage({ id }: { id: string }) {
  const apps = useConn((s) => s.apps);
  const connections = useConn((s) => s.connections);
  const c = connections?.find((x) => x.id === id);
  const a = apps?.find((x) => x.id === id) ?? c?.app;
  const [open, setOpen] = useState<CatalogApp | null>(null);
  const flow = new URLSearchParams(useSearch()).has('flow');
  useEffect(() => {
    void useConn.getState().loadCatalog();
    void useConn.getState().load();
  }, []);
  useFeatureEvent('connections', (e) => {
    if ((e.data as { changed?: string } | null)?.changed === 'apps') void useConn.getState().load();
  });
  useSignInReturn(() => void useConn.getState().load(), servicePath(id));

  const known = !!apps && !!connections;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="Connected apps" back={{ label: 'Back to Apps', onClick: backToApps }} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!known || flow ? (
          <div className="grid h-full place-items-center text-fg-3">
            <Throbber size={28} />
          </div>
        ) : !a ? (
          <Empty icon={<PlugZap size={20} />} title="This service is not in the catalog">
            <Button size="sm" className="mt-2" onClick={() => go('/apps/connected')}>
              Show all services
            </Button>
          </Empty>
        ) : (
          <div className="mx-auto max-w-[760px] space-y-4 px-4 py-6 sm:px-6 lg:py-8">
            <div className="flex items-start gap-3.5 pb-1">
              <AppIcon app={a} size={48} />
              <div className="min-w-0 flex-1">
                <h1 translate="no" className="text-[21px] leading-tight font-semibold tracking-tight sm:text-[23px]">{serviceName(a)}</h1>
                <p className="mt-1 text-[14px] leading-snug text-fg-2">{a.description}</p>
              </div>
            </div>
            {c ? (
              <>
                {a.notes && (
                  <p className="flex gap-2.5 text-[13px] leading-relaxed text-fg-2">
                    <Info size={15} className="mt-0.5 shrink-0 text-info" />
                    <span>{a.notes}</span>
                  </p>
                )}
                <Connected a={a} c={c} onChange={() => setOpen(a)} />
              </>
            ) : a.server.transport === 'builtin' ? (
              <section className="rounded-2xl border border-line-2 bg-panel px-4 py-5 sm:px-6">
                <MailAccounts />
              </section>
            ) : (
              <ConnectCard key={a.id} a={a} />
            )}
            <Alongside a={a} onConnect={setOpen} />
          </div>
        )}
      </div>
      <ConnectDialog app={open} open={!!open} onClose={() => setOpen(null)} onConnected={(x) => x.id !== id && go(servicePath(x.id))} />
    </div>
  );
}
