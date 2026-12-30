// The Apps page: agent apps (they do a job) and connected apps (services every agent can work with) in one place, with one
// search over everything. The column beside it, or a row of buttons where there is no room for one, has its places
// (places.ts); a search shows over whichever is open, and going to a place ends it. Runs, web apps, keys and connections
// update live. An app file dropped on the page opens its install preview.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation, useSearch } from 'wouter';
import { AppWindow, ChevronDown, FilePlus2, FileUp, LayoutGrid, PlugZap, Plus, Search, Sparkles, X } from 'lucide-react';
import type { CatalogApp } from '@shared/connections';
import { RECENT_APPS, USED_SOURCES } from '@shared/apps';
import { tr } from '../../i18n/runtime';
import { api } from '../../lib/api';
import { useFeatureEvent } from '../../lib/featureEvents';
import { go } from '../../lib/nav';
import { toastError, useUI } from '../../lib/store';
import { Button, Kbd, MenuItem, MenuSep, Throbber, useMediaQuery } from '../../components/ui';
import { ConnectDialog } from '../connections/ConnectDialog';
import { ConnectedApps } from '../connections/ConnectedApps';
import { Keys } from '../connections/Keys';
import { useSignInReturn } from '../connections/signInReturn';
import { useConn } from '../connections/store';
import { PageHeader } from '../layout/PageHeader';
import { SideColumn } from '../layout/SideColumn';
import { AddWebApp } from '../webapps/AddWebApp';
import { webAppPath, useWebApps } from '../webapps/api';
import { InstallReadyDialog } from './About';
import { useRunEvents, type Gallery, type ReadyApp } from './api';
import { leaveApps, wasAt } from './back';
import { everything, indexOf, search, type Part as Kind } from './everything';
import { findWords } from './find';
import { InstallFromFile, type InstallHandle } from './Install';
import { gotPins, usePins } from './pins';
import { PlacesColumn, PlacesRow, type PlaceItem } from './PlaceNav';
import { addressOf, kindIn, labelOf, placeAt, servicePath, topicIn, TOPICS, type Place } from './places';
import { Results } from './Results';
import { AgentShelf, byTopic, Home, KindShelf, mine, TopicShelf, YoursShelf, type Shelf } from './Shelves';
import { statusBadge } from './status';
import { openThing } from './ThingCards';
import { LibraryMenu } from './Tile';

export { statusBadge };

/** New app: choose what to make, describe it, start from scratch or install one from a file; or connect a service. One menu. */
function NewAppMenu({ onAddWeb, onChoose, onInstall, onConnect }: { onInstall: () => void; onAddWeb?: () => void; onChoose?: () => void; onConnect: () => void }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pick = (f: () => void) => () => (setOpen(false), f());
  return (
    <>
      <Button ref={btn} size="sm" variant="primary" icon={<Plus size={15} />} title="New app" data-tip="make-app" className="@max-[235px]/nav-head:w-8 @max-[235px]/nav-head:px-0" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="@max-[235px]/nav-head:sr-only">New app</span>
        <ChevronDown size={14} className="-mr-1 opacity-70 @max-[235px]/nav-head:hidden" />
      </Button>
      <LibraryMenu anchor={btn} open={open} onClose={() => setOpen(false)} align="end" width={290}>
        {onChoose && (
          <MenuItem icon={<LayoutGrid size={15} />} onClick={pick(onChoose)}>
            Choose what to make
          </MenuItem>
        )}
        <MenuItem icon={<Sparkles size={15} />} onClick={pick(() => go('/apps/new?mode=describe'))}>
          Describe it to an agent
        </MenuItem>
        <MenuItem icon={<FilePlus2 size={15} />} onClick={pick(() => go('/apps/new'))}>
          Start from scratch
        </MenuItem>
        {onAddWeb && (
          <MenuItem icon={<AppWindow size={15} />} onClick={pick(onAddWeb)}>
            Add a web app from a folder
          </MenuItem>
        )}
        <MenuItem icon={<FileUp size={15} />} onClick={pick(onInstall)}>
          Install from a file
        </MenuItem>
        <MenuSep />
        <MenuItem icon={<PlugZap size={15} />} onClick={pick(onConnect)}>
          Connect a service
        </MenuItem>
      </LibraryMenu>
    </>
  );
}

/** What the search box holds, kept in the address a moment after it is typed, so Back from an app finds the results again. */
function useFind(place: Place, q: string) {
  const [find, setFind] = useState(q);
  // What this wrote into the address last: any other change of it came from outside (Back, a link).
  const wrote = useRef(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (q === wrote.current) return;
    wrote.current = q;
    clearTimeout(timer.current);
    setFind(q);
  }, [q]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const write = (v: string) => {
    clearTimeout(timer.current);
    wrote.current = v.trim();
    go(addressOf(place, v), true);
  };
  const type = (v: string) => {
    setFind(v);
    clearTimeout(timer.current);
    if (!v.trim()) return write('');
    timer.current = setTimeout(() => write(v), 350);
  };
  return { find, type, keep: () => find.trim() !== wrote.current && write(find) };
}

export function GalleryPage() {
  const [loc] = useLocation();
  const params = new URLSearchParams(useSearch());
  const place = placeAt(loc, params);
  const sideOpen = useUI((s) => s.sideOpen);
  const technical = useUI((s) => s.technicalDetails);
  // Without the column, the same places are a row of buttons.
  const wide = useMediaQuery('(min-width: 1024px)');
  const [g, setG] = useState<Gallery | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    api<Gallery>('/api/apps').then(
      (x) => {
        setG(x);
        if (x.pins) gotPins(x.pins);
      },
      (e) => {
        setFailed(true);
        toastError(e);
      },
    );
  };
  useEffect(load, []);
  const pins = usePins((s) => s.ids);
  const web = useWebApps();
  const services = useConn((s) => s.apps);
  const connections = useConn((s) => s.connections);
  const secrets = useConn((s) => s.secrets);
  const reload = () => void useConn.getState().load();
  useEffect(() => {
    void useConn.getState().loadCatalog();
    reload();
  }, []);
  useFeatureEvent('connections', (e) => {
    const changed = (e.data as { changed?: string } | null)?.changed;
    if (changed === 'apps' || changed === 'secrets') reload();
  });
  useSignInReturn(reload, '/apps/connected');
  // A run changing shows in the latest runs and the apps used lately; a new one from a form, a page or a chat joins them.
  useRunEvents((run) =>
    setG((x) => {
      if (!x) return x;
      const recent = x.recent.some((r) => r.id === run.id) ? x.recent.map((r) => (r.id === run.id ? run : r)) : run.source === 'web' || run.source === 'test' ? [run, ...x.recent].slice(0, 6) : x.recent;
      let used = x.used ?? [];
      const here = x.apps.some((a) => a.id === run.app) || x.templates.some((t) => `tpl:${t.id}` === run.app && t.installed);
      if (here && USED_SOURCES.includes(run.source) && !run.parent && !run.flow) {
        const was = used.find((u) => u.app === run.app);
        if (was?.run.id === run.id) used = used.map((u) => (u.app === run.app ? { app: u.app, run } : u));
        else if (!was || was.run.createdAt <= run.createdAt) used = [{ app: run.app, run }, ...used.filter((u) => u.app !== run.app)].slice(0, RECENT_APPS);
      }
      return { ...x, recent, used };
    }),
  );

  const all = useMemo(() => everything(g, web.list?.apps ?? [], services ?? [], connections ?? [], secrets ?? []), [g, web.list, services, connections, secrets]);
  const index = useMemo(() => indexOf(all, tr), [all]);
  const { find, type, keep } = useFind(place, params.get('q') ?? '');
  const finding = findWords(find).length > 0;
  const { found, close } = useMemo(() => search(find, index), [find, index]);
  const [only, setOnly] = useState<Kind | null>(null);
  useEffect(() => {
    if (!finding) setOnly(null);
  }, [finding]);

  const [adding, setAdding] = useState<ReadyApp | null>(null);
  const [addingWeb, setAddingWeb] = useState(false);
  const [connecting, setConnecting] = useState<CatalogApp | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const toPlace = (p: Place) => go(addressOf(p));

  // The search box from anywhere on the page: "/", or just typing.
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || !box.current) return;
      if (e.key !== '/' && !/^[\p{L}\p{N}]$/u.test(e.key)) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return;
      if (document.querySelector('[role="dialog"], dialog[open]')) return;
      if (e.key === '/') e.preventDefault();
      box.current.focus();
      box.current.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // Enter opens the best fit; Escape empties the box.
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && finding && found[0]) {
      keep();
      leaveApps(addressOf(place, find), 0);
      openThing(found[0]);
    }
    if (e.key === 'Escape' && find) {
      e.preventDefault();
      e.stopPropagation();
      type('');
    }
  };

  // An app file dropped anywhere on the page: the card that installs it.
  const installer = useRef<InstallHandle>(null);
  const [dropping, setDropping] = useState(false);
  const files = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  const drop = {
    onDragOver: (e: DragEvent) => {
      if (!files(e)) return;
      e.preventDefault();
      setDropping(true);
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
    },
    onDrop: (e: DragEvent) => {
      if (!files(e)) return;
      e.preventDefault();
      setDropping(false);
      const f = e.dataTransfer.files[0];
      if (f) installer.current?.open(f);
    },
  };

  const topics = useMemo(() => byTopic(all), [all]);
  const yours = g ? mine({ g, all, pins: pins ?? [] }).length : 0;
  const main: PlaceItem[] = [
    { place: 'all', count: all.apps.length + all.web.length + all.services.length },
    { place: 'yours', count: yours },
    { place: 'agent', count: all.apps.length },
    { place: 'connected', count: all.connections.length },
    { place: 'keys', count: all.keys.length },
  ];
  const kind = kindIn(place);
  const size = (id: string) => (topics.get(id)?.apps.length ?? 0) + (topics.get(id)?.services.length ?? 0);
  const topicItems: PlaceItem[] = [
    ...TOPICS.map((t) => ({ place: `topic:${t.id}` as Place, count: size(t.id) })).filter((t) => t.count || t.place === place),
    // Categories the person made up, after the topics.
    ...[...new Set([...[...topics.keys()].filter((k) => k.startsWith('kind:')), ...(kind !== null ? [place] : [])])].map((k) => ({ place: k as Place, count: size(k) })),
  ];
  const at = finding ? null : place;

  // Keep the file input and its preview mounted after the menu closes.
  const newApp = (
    <InstallFromFile
      trigger={(pick) => (
        <NewAppMenu onInstall={pick} onAddWeb={web.off || !technical ? undefined : () => setAddingWeb(true)} onChoose={web.off ? undefined : () => go('/apps/make')} onConnect={() => toPlace('connected')} />
      )}
    />
  );
  const tip = place === 'connected' ? 'connections' : 'apps';
  const ready = !!g && !!services && !!connections;
  // From the top in another place or for other words; back from an app, as far down as it was left.
  const here = addressOf(place, find);
  const [from] = useState(() => wasAt(here));
  const shown = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!ready || shown.current === here) return;
    scroll.current?.scrollTo(0, shown.current === null ? from : 0);
    shown.current = here;
  }, [ready, here, from]);
  const shelf: Shelf | null = g && { g, all, pins: pins ?? [], web, onPlace: toPlace, onConnect: setConnecting, onInstall: setAdding };
  let body: ReactNode;
  if (!ready || !shelf) body = <div className="flex justify-center py-20 text-fg-3">{failed ? <Button onClick={load}>Try again</Button> : <Throbber size={28} />}</div>;
  else if (finding) body = <Results q={find} found={found} close={close} kind={only} onKind={setOnly} shelf={shelf} />;
  else if (place === 'yours') body = <YoursShelf shelf={shelf} askedWeb={params.get('place') === 'web'} onAddWeb={() => setAddingWeb(true)} />;
  else if (place === 'agent') body = <AgentShelf shelf={shelf} />;
  else if (place === 'connected') body = <ConnectedApps shelf={shelf} to={params.get('tab') === 'market' ? 'market' : null} />;
  else if (place === 'keys') body = <Keys show={params.get('key')} />;
  else if (kind !== null) body = <KindShelf kind={kind} shelf={shelf} />;
  else if (topicIn(place)) body = <TopicShelf id={topicIn(place)!.id} shelf={shelf} />;
  else body = <Home shelf={shelf} />;

  return (
    <div className="flex h-full min-h-0">
      {wide && (
        <SideColumn label="Apps" tip={tip} actions={newApp}>
          <PlacesColumn place={at} main={main} topics={topicItems} onPlace={toPlace} />
        </SideColumn>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <PageHeader
          title={wide ? <span translate={kind !== null && !finding ? 'no' : undefined}>{finding ? 'Search' : labelOf(place)}</span> : 'Apps'}
          tip={wide && sideOpen ? undefined : tip}
          actions={(!wide || !sideOpen) && newApp}
        />
        <div className="mx-auto w-full max-w-[1280px] space-y-3 px-3.5 pt-3 pb-3 sm:px-6 sm:pt-4">
          <div className="flex h-11 min-w-0 items-center gap-2.5 rounded-xl border border-line-2 bg-panel px-3.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15">
            <Search size={18} aria-hidden className="shrink-0 text-fg-3" />
            <input
              ref={box}
              aria-keyshortcuts="/"
              type="search"
              aria-label="Search all apps and services"
              placeholder={wide ? 'Search all apps and services: Slack, plan a trip, invoices…' : 'Search all apps and services'}
              value={find}
              onChange={(e) => type(e.target.value)}
              onKeyDown={keys}
              enterKeyHint="go"
              className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-fg-3 sm:text-[14.5px] [&::-webkit-search-cancel-button]:hidden"
            />
            {!find && wide && <Kbd>/</Kbd>}
            {find && (
              <button type="button" onClick={() => (type(''), box.current?.focus())} className="grid size-7 shrink-0 place-items-center rounded-md text-fg-3 hover:bg-bg-2 hover:text-fg" aria-label="Clear search">
                <X size={15} />
              </button>
            )}
          </div>
          {!wide && <PlacesRow place={at} main={main} topics={topicItems} onPlace={toPlace} />}
        </div>
        <div ref={scroll} className="relative min-h-0 flex-1 overflow-y-auto" {...drop}>
          {dropping && (
            <div className="pointer-events-none absolute inset-3 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-accent bg-accent/8 backdrop-blur-[1px]">
              <div className="text-center">
                <FileUp size={28} className="mx-auto text-accent" />
                <div className="mt-2 text-[15px] font-semibold">Drop an app file to install it</div>
                <div className="text-[13px] text-fg-3">A .hydor-app or .json: you see what it does before anything is installed</div>
              </div>
            </div>
          )}
          <div
            className="mx-auto max-w-[1280px] px-3.5 pt-2 pb-12 sm:px-6"
            onClickCapture={() => {
              keep();
              leaveApps(here, scroll.current?.scrollTop ?? 0);
            }}
          >
            {body}
          </div>
        </div>
      </div>
      {adding && <InstallReadyDialog t={adding} open onClose={() => setAdding(null)} />}
      <InstallFromFile ref={installer} trigger={() => null} />
      <AddWebApp open={addingWeb} onClose={() => setAddingWeb(false)} onAdded={(a) => go(webAppPath(a.id))} />
      <ConnectDialog app={connecting} open={!!connecting} onClose={() => setConnecting(null)} onConnected={(c) => go(servicePath(c.id))} />
    </div>
  );
}
