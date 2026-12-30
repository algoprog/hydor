// What the Apps page shows in each of its places: all of it (yours first, then every topic, agent apps and services
// together), a topic, the agent apps, and yours. Connected apps are in connections/ConnectedApps.tsx, a search in Results.tsx.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { AppWindow, ArrowUpDown, ChevronDown, ChevronRight, LayoutGrid, Plus, Puzzle, UserRound } from 'lucide-react';
import type { AppDef, AppRun } from '@shared/apps';
import type { CatalogApp } from '@shared/connections';
import { inputsLine, isActive } from '@shared/apps';
import { LOCALE } from '../../i18n/locale';
import { tr } from '../../i18n/runtime';
import { timeAgo } from '../../lib/format';
import { go } from '../../lib/nav';
import { useUI } from '../../lib/store';
import { Button, cx, Empty, MenuItem } from '../../components/ui';
import type { WebApps } from '../webapps/api';
import { WebAppCard } from '../webapps/Card';
import { runPath, type Gallery, type ReadyApp, type UsedApp } from './api';
import { AppIcon } from './AppIcon';
import { byTask } from './discovery';
import { idOf, thingOfApp, thingOfService, thingOfWeb, type AgentApp, type Everything, type OwnApp, type Thing } from './everything';
import { PinnedRow } from './Pinned';
import { TOPICS, type Place } from './places';
import { isNew, RecentlyUsed, starters } from './Recent';
import { statusBadge } from './status';
import { AppTile, asksForYou, MineTile, ServiceTile } from './ThingCards';
import { fits, GRID, ICON_GRID, LibraryMenu, SMALL_GRID, useWidth } from './Tile';
import { inTopicOrder, placeOfApp, placeOfService, POPULAR, serviceOrder } from './topics';

/** What every place of the page is made from, and what its cards can do. */
export interface Shelf {
  g: Gallery;
  all: Everything;
  pins: string[];
  web: WebApps;
  onPlace: (p: Place) => void;
  onConnect: (s: CatalogApp) => void;
  onInstall: (t: ReadyApp) => void;
}

/** A part of the page: its title, a quiet line beside it, and what it holds. */
export function Part({ title, sub, note, children, action }: { title: ReactNode; sub?: ReactNode; note?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>
        {sub != null && <span className="tnum text-[13px] text-fg-3">{sub}</span>}
        {note && <p className="order-last min-w-0 basis-full text-[13px] leading-snug text-fg-3 sm:order-none sm:basis-auto">{note}</p>}
        {action && <span className="ml-auto flex items-center gap-3">{action}</span>}
      </div>
      {children}
    </section>
  );
}

export function ShowAll({ n, onClick }: { n?: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex min-h-8 items-center gap-0.5 text-[13px] font-medium text-accent hover:underline">
      {n ? <span>Show all {n}</span> : <span>Show all</span>}
      <ChevronRight size={14} aria-hidden />
    </button>
  );
}

// ---- yours -----------------------------------------------------------------------------------------------------------

/** Everything of the person's, each once: what waits for them, then favorites, the ones used lately, those made here, and what is connected. */
export function mine({ g, all, pins }: Pick<Shelf, 'g' | 'all' | 'pins'>): { t: Thing; run?: AppRun }[] {
  const byId = new Map<string, AgentApp>([...g.apps.map((a) => [a.id, a] as const), ...g.templates.filter((t) => t.installed).map((t) => [idOf(t), t] as const)]);
  const runs = new Map((g.used ?? []).map((u) => [u.app, u.run]));
  const ids = [...pins, ...(g.used ?? []).map((u) => u.app), ...[...g.apps].filter((a) => !a.block).sort((a, b) => b.updatedAt - a.updatedAt).map((a) => a.id)];
  const services = new Map(all.services.map((s) => [s.id, s]));
  const things = [
    ...[...new Set(ids)].map((id) => byId.get(id)).filter((a): a is AgentApp => !!a).map((a) => ({ t: thingOfApp(a), run: runs.get(idOf(a)) })),
    ...all.web.map((w) => ({ t: thingOfWeb(w) })),
    ...all.connections.map((c) => ({ t: thingOfService(services.get(c.id) ?? c.app, c) })),
  ] as { t: Thing; run?: AppRun }[];
  return [...things.filter((x) => asksForYou(x.t, x.run)), ...things.filter((x) => !asksForYou(x.t, x.run))];
}

// ---- all of it -------------------------------------------------------------------------------------------------------

/** A topic on the page of all: a row of its agent apps and a row of its services, whichever it has more of filling the rest. */
function TopicRows({ apps, services, columns, shelf }: { apps: AgentApp[]; services: CatalogApp[]; columns: number; shelf: Shelf }) {
  const room = columns === 1 ? 4 : columns * 2;
  const row = columns === 1 ? 2 : columns;
  const a = apps.slice(0, Math.max(row, room - services.length));
  const s = services.slice(0, Math.max(0, room - a.length));
  const connected = new Map(shelf.all.connections.map((c) => [c.id, c]));
  return (
    <div className={GRID}>
      {a.map((x) => <AppTile key={idOf(x)} a={x} />)}
      {s.map((x) => <ServiceTile key={x.id} s={x} c={connected.get(x.id)} onConnect={shelf.onConnect} />)}
    </div>
  );
}

/** What each topic holds: agent apps in their order (yours first), services with the best known first. */
export function byTopic(all: Everything): Map<string, { apps: AgentApp[]; services: CatalogApp[] }> {
  const topics = new Map<string, { apps: AgentApp[]; services: CatalogApp[] }>(TOPICS.map((t) => [t.id, { apps: [], services: [] }]));
  const own: OwnApp[] = [];
  const ready: ReadyApp[] = [];
  for (const a of all.apps) 'installed' in a ? ready.push(a) : own.push(a);
  for (const a of [...own, ...inTopicOrder(ready)]) {
    const at = placeOfApp(a);
    if (!at) continue;
    if (!topics.has(at)) topics.set(at, { apps: [], services: [] });
    topics.get(at)!.apps.push(a);
  }
  for (const s of serviceOrder(all.services)) topics.get(placeOfService(s))?.services.push(s);
  return topics;
}

export function Home({ shelf }: { shelf: Shelf }) {
  const { g, all } = shelf;
  const [box, width] = useWidth();
  const columns = fits(width, 284, 12);
  const icons = columns === 1;
  const yours = mine(shelf);
  const fresh = isNew(g.used, g.recent) && !all.apps.some((a) => !('installed' in a)) && !all.web.length;
  // A favorite is up there already.
  const start = fresh ? starters(g.templates).filter((t) => !shelf.pins.includes(idOf(t))) : [];
  const topics = byTopic(all);
  const popular = all.connections.length ? [] : POPULAR.map((id) => all.services.find((s) => s.id === id)).filter((s): s is CatalogApp => !!s);
  // Two rows of them.
  const shown = 2 * (icons ? fits(width, 76, 4) : fits(width, 210, 10));
  return (
    <div ref={box} className="space-y-8">
      {yours.length > 0 && (
        <Part title="Your apps" action={yours.length > shown && <ShowAll n={yours.length} onClick={() => shelf.onPlace('yours')} />}>
          <div className={icons ? ICON_GRID : SMALL_GRID}>
            {yours.slice(0, shown).map(({ t, run }) => <MineTile key={t.key} t={t} run={run} icons={icons} onConnect={shelf.onConnect} />)}
          </div>
        </Part>
      )}
      {start.length > 0 && (
        <Part title="Start with an agent app" note="Answer a few questions, and an agent does the job." action={<ShowAll onClick={() => shelf.onPlace('agent')} />}>
          <div className={GRID}>
            {start.slice(0, columns === 1 ? 4 : columns < 4 ? columns : 4).map((t) => <AppTile key={t.id} a={t} />)}
          </div>
        </Part>
      )}
      {popular.length > 0 && (
        <Part title="Connect what you use" note="Sign in once, and every agent can work with it." action={<ShowAll onClick={() => shelf.onPlace('connected')} />}>
          <div className={GRID}>
            {popular.slice(0, columns === 1 ? 4 : columns * (6 % columns ? 1 : 2)).map((s) => <ServiceTile key={s.id} s={s} onConnect={shelf.onConnect} />)}
          </div>
        </Part>
      )}
      {TOPICS.map((t) => {
        const { apps, services } = topics.get(t.id)!;
        const n = apps.length + services.length;
        if (!n) return null;
        return (
          <Part key={t.id} title={t.label} action={n > (columns === 1 ? 4 : columns * 2) && <ShowAll n={n} onClick={() => shelf.onPlace(`topic:${t.id}`)} />}>
            <TopicRows apps={apps} services={services} columns={columns} shelf={shelf} />
          </Part>
        );
      })}
    </div>
  );
}

/** One topic, whole: its agent apps, then its services, the connected ones first. */
export function TopicShelf({ id, shelf }: { id: string; shelf: Shelf }) {
  const { apps, services } = byTopic(shelf.all).get(id) ?? { apps: [], services: [] };
  const connected = new Map(shelf.all.connections.map((c) => [c.id, c]));
  const ordered = [...services.filter((s) => connected.has(s.id)), ...services.filter((s) => !connected.has(s.id))];
  if (!apps.length && !services.length)
    return (
      <Empty icon={<LayoutGrid size={20} />} title="Nothing here yet">
        <Button size="sm" className="mt-2" onClick={() => shelf.onPlace('all')}>Show all apps</Button>
      </Empty>
    );
  return (
    <div className="space-y-8">
      {apps.length > 0 && (
        <Part title="Agent apps" sub={apps.length}>
          <div className={GRID}>{apps.map((a) => <AppTile key={idOf(a)} a={a} alone={apps.every((x) => 'installed' in x)} />)}</div>
        </Part>
      )}
      {ordered.length > 0 && (
        <Part title="Services" sub={ordered.length}>
          <div className={GRID}>{ordered.map((s) => <ServiceTile key={s.id} s={s} c={connected.get(s.id)} alone onConnect={shelf.onConnect} />)}</div>
        </Part>
      )}
    </div>
  );
}

// ---- agent apps ------------------------------------------------------------------------------------------------------

export function AgentShelf({ shelf }: { shelf: Shelf }) {
  const { all } = shelf;
  const own = all.apps.filter((a): a is OwnApp => !('installed' in a));
  const ready = all.apps.filter((a): a is ReadyApp => 'installed' in a);
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-8">
      {own.length > 0 && <OwnApps own={own} />}
      {byTask(ready).map(({ label, apps }) => (
        <Part key={label} title={label}>
          <div className={GRID}>{apps.map((t) => <AppTile key={t.id} a={t} alone />)}</div>
        </Part>
      ))}
      {all.removed.length > 0 && (
        <Part title="Uninstalled apps" sub={all.removed.length} note="Install one again to have it back.">
          <div className={GRID}>{all.removed.map((t) => <AppTile key={t.id} a={t} onInstall={shelf.onInstall} />)}</div>
        </Part>
      )}
      {all.blocks.length > 0 && (
        <section className="rounded-2xl border border-line">
          <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left" aria-expanded={open}>
            <Puzzle size={17} className="shrink-0 text-fg-3" />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-medium">Building blocks</span>
              <span className="block text-[12.5px] text-fg-3">Small apps made to be steps of your own: sum up a page, translate, answer from the web…</span>
            </span>
            <span className="tnum text-[12.5px] text-fg-3">{all.blocks.length}</span>
            <ChevronRight size={16} className={cx('shrink-0 text-fg-3 transition-transform', open && 'rotate-90')} />
          </button>
          {open && <div className={cx(GRID, 'border-t border-line p-3')}>{all.blocks.map((a) => <AppTile key={idOf(a)} a={a} alone />)}</div>}
        </section>
      )}
    </div>
  );
}

type Sort = 'used' | 'az' | 'new';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'used', label: 'Most used' },
  { value: 'az', label: 'A to Z' },
  { value: 'new', label: 'Newest' },
];
const SORT_KEY = 'wa.apps.sort';
/** From this many of your own apps, the order they show in is yours to pick. */
const SORT_FROM = 4;

function keptSort(): Sort {
  try {
    const s = localStorage.getItem(SORT_KEY);
    return s === 'az' || s === 'new' ? s : 'used';
  } catch {
    return 'used';
  }
}

function sorted(list: OwnApp[], sort: Sort): OwnApp[] {
  if (sort === 'az') return [...list].sort((a, b) => a.name.localeCompare(b.name, LOCALE, { sensitivity: 'base' }));
  if (sort === 'new') return [...list].sort((a, b) => b.createdAt - a.createdAt);
  // Most used: how often each ran, then when it last ran, then the latest changed.
  return [...list].sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0) || (b.lastRunAt ?? 0) - (a.lastRunAt ?? 0) || b.updatedAt - a.updatedAt);
}

/** The apps made here, in the order the person picked: agent apps, and web apps after them. */
function OwnApps({ own, web }: { own: OwnApp[]; web?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const [sort, setSort] = useState<Sort>(keptSort);
  const shown = useMemo(() => sorted(own, sort), [own, sort]);
  return (
    <Part
      title="Made by you"
      action={
        own.length >= SORT_FROM && (
          <>
            <button ref={btn} type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)} title="Sort your apps" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg">
              <ArrowUpDown size={13} aria-hidden />
              <span>{SORTS.find((s) => s.value === sort)!.label}</span>
            </button>
            <LibraryMenu anchor={btn} open={open} onClose={() => setOpen(false)} align="end" width={180}>
              {SORTS.map((s) => (
                <MenuItem
                  key={s.value}
                  checked={s.value === sort}
                  onClick={() => {
                    setOpen(false);
                    setSort(s.value);
                    try {
                      localStorage.setItem(SORT_KEY, s.value);
                    } catch {}
                  }}
                >
                  {s.label}
                </MenuItem>
              ))}
            </LibraryMenu>
          </>
        )
      }
    >
      <div className={GRID}>
        {shown.map((a) => <AppTile key={a.id} a={a} alone={!web} />)}
        {web}
      </div>
    </Part>
  );
}

/** A run to pick up again: its app, what it was asked, how it stands. */
function RecentRun({ r, a }: { r: AppRun; a?: { icon: string; color: string; fields?: AppDef['fields'] } }) {
  return (
    <button type="button" onClick={() => go(runPath(r.id))} className="flex w-full items-center gap-3 border-b border-line px-4 py-2.5 text-left last:border-0 hover:bg-bg-1">
      <AppIcon icon={a?.icon ?? 'sparkles'} color={a?.color ?? 'slate'} size={28} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-medium" translate={r.app.startsWith('tpl:') ? undefined : 'no'}>
          {r.appName}
        </span>
        <span className="block truncate text-[12.5px] text-fg-3" translate="no">
          {(a?.fields ? inputsLine(a.fields, r.inputs, 90, r.project) : Object.values(r.inputs).filter(Boolean).join(' · ')) || '—'}
        </span>
      </span>
      {statusBadge(r)}
      <span className={cx('tnum hidden w-14 shrink-0 text-right text-[12px] text-fg-3 sm:block', isActive(r.status) && 'invisible')}>{timeAgo(r.endedAt ?? r.createdAt)}</span>
      <ChevronRight size={15} className="shrink-0 text-fg-3" />
    </button>
  );
}

export function YoursShelf({ shelf, askedWeb, onAddWeb }: { shelf: Shelf; askedWeb: boolean; onAddWeb: () => void }) {
  const { g, all, pins, web } = shelf;
  const technical = useUI((s) => s.technicalDetails);
  const [runsOpen, setRunsOpen] = useState(false);
  const faces: Record<string, AgentApp | undefined> = useMemo(() => Object.fromEntries([...g.apps, ...g.templates].map((a) => [idOf(a), a])), [g]);
  const pinned = pins.filter((id) => faces[id]);
  const own = all.apps.filter((a): a is OwnApp => !('installed' in a));
  const used: UsedApp[] = (g.used ?? []).filter((u) => faces[u.app]);
  const runs = g.recent;
  // Why there are no web apps to show, for a link that asked for them.
  const webNote = askedWeb && (web.off ? (technical ? 'Web apps are turned off on this computer. Set APPS_PORT to a port number, or take it out, and restart Hydor to turn them on.' : 'Web apps are turned off on this computer. Whoever looks after this Hydor can turn them on.') : web.error);
  if (!pinned.length && !own.length && !used.length && !runs.length && !all.web.length && !all.connections.length)
    return (
      <Empty icon={<UserRound size={20} />} title="Nothing of yours yet">
        <span className="block">{webNote || 'The apps you use, make and connect are kept here.'}</span>
        <span className="mt-3 flex flex-wrap justify-center gap-2">
          <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => go(web.off ? '/apps/new' : '/apps/make')}>Make an app</Button>
          <Button size="sm" onClick={() => shelf.onPlace('connected')}>Connect a service</Button>
        </span>
      </Empty>
    );
  return (
    <div className="space-y-8">
      {webNote && <p className="rounded-xl border border-line bg-panel px-4 py-3 text-[13.5px] text-fg-2">{webNote}</p>}
      {pinned.length > 0 && (
        <Part title="Favorites" action={pinned.length > 1 && <span className="text-[12.5px] text-fg-3">Drag to change the order</span>}>
          <PinnedRow ids={pinned} className={GRID}>{(id) => <AppTile a={faces[id]!} movable />}</PinnedRow>
        </Part>
      )}
      {(used.length > 0 || runs.length > 0) && (
        <Part
          title={used.length ? 'Recent' : 'Latest runs'}
          action={
            used.length > 0 && runs.length > 0 && (
              <button type="button" onClick={() => setRunsOpen((o) => !o)} aria-expanded={runsOpen} className="inline-flex min-h-8 items-center gap-1 text-[13px] font-medium text-fg-3 hover:text-fg">
                <span>Latest runs</span>
                <ChevronDown size={14} aria-hidden className={cx('transition-transform', runsOpen && 'rotate-180')} />
              </button>
            )
          }
        >
          {used.length > 0 && <RecentlyUsed used={used} faces={faces} />}
          {(runsOpen || !used.length) && (
            <div className={cx('overflow-hidden rounded-2xl border border-line bg-panel', used.length > 0 && 'mt-3')}>
              {runs.map((r) => <RecentRun key={r.id} r={r} a={faces[r.app]} />)}
            </div>
          )}
        </Part>
      )}
      {(own.length > 0 || all.web.length > 0) && <OwnApps own={own} web={all.web.length > 0 && all.web.map((w) => <WebAppCard key={w.id} a={w} />)} />}
      {technical && !web.off && !web.error && askedWeb && (
        <Button size="sm" variant="ghost" icon={<AppWindow size={14} />} onClick={onAddWeb}>
          Add a web app from a folder
        </Button>
      )}
      {all.connections.length > 0 && (
        <Part title="Connected apps" action={<ShowAll onClick={() => shelf.onPlace('connected')} />}>
          <div className={GRID}>
            {all.connections.map((c) => <ServiceTile key={c.id} s={all.services.find((s) => s.id === c.id) ?? c.app} c={c} alone onConnect={shelf.onConnect} />)}
          </div>
        </Part>
      )}
    </div>
  );
}

/** The apps in a category the person made up. */
export function KindShelf({ kind, shelf }: { kind: string; shelf: Shelf }) {
  const apps = byTopic(shelf.all).get(`kind:${kind}`)?.apps ?? [];
  if (!apps.length)
    return (
      <Empty icon={<LayoutGrid size={20} />} title="Nothing here yet">
        <Button size="sm" className="mt-2" onClick={() => shelf.onPlace('all')}>Show all apps</Button>
      </Empty>
    );
  return <div className={GRID}>{apps.map((a) => <AppTile key={idOf(a)} a={a} />)}</div>;
}
