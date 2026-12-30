// The cards of the Apps page, by what they are of: an agent app, a service, a key (a web app's is in webapps/Card.tsx), and
// the small ones at the top of the page for what is the person's own.
import { useId, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, CircleAlert, Download, KeyRound, LayoutDashboard, MoreHorizontal, TextCursorInput } from 'lucide-react';
import type { AppDef, AppRun } from '@shared/apps';
import type { CatalogApp, ConnectionView, SecretView } from '@shared/connections';
import { appDesign } from '@shared/app-design';
import { isActive } from '@shared/apps';
import { tr, trWith } from '../../i18n/runtime';
import { timeAgo } from '../../lib/format';
import { go } from '../../lib/nav';
import { cx, IconButton, MenuItem, Throbber } from '../../components/ui';
import { AppIcon as ServiceIcon, serviceName } from '../connections/store';
import { webAppPath } from '../webapps/api';
import { WebAppCard } from '../webapps/Card';
import { appPath, runPath, type ReadyApp } from './api';
import { AppIcon } from './AppIcon';
import { outputPages } from './discovery';
import { idOf, type AgentApp, type Thing } from './everything';
import { DownloadDialog } from './Install';
import { MovePinItems, PinMenuItem } from './Pinned';
import { servicePath } from './places';
import { Act, Does, LibraryMenu, Tile, TONE, type Tone } from './Tile';

/** When an app last ran, in words. */
const ranLine = (at: number) => (timeAgo(at) === 'just now' ? tr('Ran just now') : tr(`Ran ${timeAgo(at)} ago`));

// ---- an agent app ----------------------------------------------------------------------------------------------------

/** What it asks for and gives, then what can be done with it: open, a favorite or not, moved among the favorites, kept as a file. */
function AppMenu({ a, movable }: { a: AgentApp; movable?: boolean }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const ready = 'installed' in a;
  const words = (s: string) => (ready ? tr(s) : s);
  const fields = open ? a.fields.map((f) => words(f.label)).join(' · ') : '';
  const outputs = open ? outputPages(a).map(words).join(' · ') : '';
  const id = idOf(a);
  // A ready-made app downloads by its id ("tpl:<id>"), as a file named after it.
  const asFile = (ready ? { ...a, id, slug: a.id } : a) as AppDef;
  return (
    <>
      <IconButton ref={btn} size="sm" label={tr(`More about ${words(a.name)}`)} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <MoreHorizontal size={16} />
      </IconButton>
      <LibraryMenu anchor={btn} open={open} onClose={() => setOpen(false)} align="end" width={248}>
        <div className="mb-1 max-h-36 overflow-y-auto border-b border-line px-2.5 py-2 text-[12.5px] text-fg-2">
          <div className="mb-1 flex items-center gap-1.5 font-medium text-fg-3">
            <TextCursorInput size={14} aria-hidden />
            <span>What it asks for</span>
          </div>
          <span translate="no" className="wrap-anywhere">{fields || tr('Ready to run')}</span>
          {outputs && (
            <>
              <div className="mt-2 mb-1 flex items-center gap-1.5 font-medium text-fg-3">
                <LayoutDashboard size={14} aria-hidden />
                <span>What you get</span>
              </div>
              <span translate="no" className="wrap-anywhere">{outputs}</span>
            </>
          )}
        </div>
        <MenuItem icon={<ArrowRight size={15} />} onClick={() => (setOpen(false), go(appPath(id)))}>
          Open
        </MenuItem>
        {(!ready || a.installed) && <PinMenuItem id={id} onDone={() => setOpen(false)} />}
        {movable && <MovePinItems id={id} onDone={() => setOpen(false)} />}
        <MenuItem icon={<Download size={15} />} onClick={() => (setOpen(false), setSaving(true))}>
          Download as a file
        </MenuItem>
      </LibraryMenu>
      <DownloadDialog app={asFile} open={saving} onClose={() => setSaving(false)} />
    </>
  );
}

/** What stands in the way of running it, if anything. */
function needsOf(a: AgentApp): string | null {
  if (a.needsPlugin?.length) return a.needsPlugin.length === 1 ? tr(`Needs the ${a.needsPlugin[0]} plugin`) : tr(`Needs the plugins ${a.needsPlugin.join(', ')}`);
  return a.needsKey ? tr('Needs a key') : null;
}

/** `alone`: every card around it is an agent app too, so it does not say so. */
export function AppTile({ a, first, movable, alone, onInstall }: { a: AgentApp; first?: boolean; movable?: boolean; alone?: boolean; onInstall?: (t: ReadyApp) => void }) {
  const ready = 'installed' in a ? a : null;
  const installed = !ready || ready.installed;
  const needs = installed ? needsOf(a) : null;
  const kind = alone ? '' : tr(a.block ? 'Building block' : ready ? 'Agent app' : 'Your app');
  const line = needs ?? (installed ? [kind, a.lastRunAt ? ranLine(a.lastRunAt) : ''].filter(Boolean).join(' · ') : tr('Not installed'));
  return (
    <Tile
      icon={<AppIcon icon={a.icon} color={a.color} size={40} />}
      name={a.name}
      own={!ready}
      what={line && <span translate="no" className="truncate">{line}</span>}
      tone={needs ? 'warn' : undefined}
      about={ready ? tr(appDesign(ready.id)?.summary || ready.description) : a.description}
      action={installed || !onInstall ? <Does>Use</Does> : <Act onClick={() => onInstall(ready!)}>Install</Act>}
      menu={<AppMenu a={a} movable={movable} />}
      first={first}
      onOpen={() => (installed || !onInstall ? go(appPath(idOf(a))) : onInstall(ready!))}
    />
  );
}

// ---- a service -------------------------------------------------------------------------------------------------------

/** `alone`: every card around it is a service too, so it does not say so. */
export function ServiceTile({ s, c, first, alone, onConnect }: { s: CatalogApp; c?: ConnectionView; first?: boolean; alone?: boolean; onConnect: (s: CatalogApp) => void }) {
  const bad = c?.status === 'signin' || c?.status === 'error';
  const line = [alone ? '' : tr('Service'), c?.hint ?? ''].filter(Boolean).join(' · ');
  return (
    <Tile
      icon={<ServiceIcon app={s} size={40} />}
      name={serviceName(s)}
      own
      what={line && <span translate="no" className="truncate">{line}</span>}
      about={tr(s.description)}
      action={
        !c ? (
          <Act aria-label={trWith('Connect {0}', serviceName(s))} onClick={() => onConnect(s)}>Connect</Act>
        ) : bad ? (
          <Act tone="warn" onClick={() => (c.status === 'signin' ? onConnect(s) : go(servicePath(s.id)))}>{c.status === 'signin' ? 'Sign in again' : 'Not working'}</Act>
        ) : (
          <span className="inline-flex h-7.5 items-center gap-1 pr-0.5 text-[12.5px] font-medium text-ok"><Check size={14} strokeWidth={2.5} aria-hidden /><span>Connected</span></span>
        )
      }
      first={first}
      onOpen={() => go(servicePath(s.id))}
    />
  );
}

// ---- a key -----------------------------------------------------------------------------------------------------------

export function KeyTile({ k, first }: { k: SecretView; first?: boolean }) {
  return (
    <Tile
      icon={<span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-bg-2 text-fg-2 ring-1 ring-line ring-inset"><KeyRound size={18} /></span>}
      name={k.name}
      own
      what={<span translate="no" className="truncate">{[tr('Key'), k.hint].filter(Boolean).join(' · ')}</span>}
      about={k.note || k.domains.join(', ')}
      action={<Does>Open</Does>}
      first={first}
      onOpen={() => go(`/apps/connected?tab=keys&key=${encodeURIComponent(k.name)}`)}
    />
  );
}

/** Any of them. */
export function ThingTile({ t, first, onConnect, onInstall }: { t: Thing; first?: boolean; onConnect: (s: CatalogApp) => void; onInstall: (a: ReadyApp) => void }) {
  if (t.kind === 'app') return <AppTile a={t.app} first={first} onInstall={onInstall} />;
  if (t.kind === 'web') return <WebAppCard a={t.web} first={first} />;
  if (t.kind === 'service') return <ServiceTile s={t.service} c={t.c} first={first} onConnect={onConnect} />;
  return <KeyTile k={t.secret} first={first} />;
}

/** Opens what a search found, as a click on its card does. */
export function openThing(t: Thing) {
  if (t.kind === 'app') go(appPath(t.key));
  else if (t.kind === 'web') go(webAppPath(t.web.id));
  else if (t.kind === 'service') go(servicePath(t.service.id));
  else go(`/apps/connected?tab=keys&key=${encodeURIComponent(t.secret.name)}`);
}

// ---- the person's own, at the top of the page ------------------------------------------------------------------------

/** What waits for the person: an app that asks something, a service to sign in to again. It comes before the rest. */
export const asksForYou = (t: Thing, run?: AppRun): boolean => run?.status === 'waiting' || (t.kind === 'service' && (t.c?.status === 'signin' || t.c?.status === 'error'));

/** An app of the person's, small: a click opens it, or the run that waits for them or is at work. `icons`: on a phone, its icon with its name under it. */
export function MineTile({ t, run, icons, onConnect }: { t: Thing; run?: AppRun; icons?: boolean; onConnect: (s: CatalogApp) => void }) {
  const nameId = useId();
  const lineId = useId();
  let icon: ReactNode;
  let line: ReactNode;
  let tone: Tone | undefined;
  let name: string;
  let own = true;
  let open = () => openThing(t);
  const size = icons ? 52 : 34;
  if (t.kind === 'app') {
    const a = t.app;
    own = !('installed' in a);
    name = a.name;
    icon = <AppIcon icon={a.icon} color={a.color} size={size} />;
    if (run && (run.status === 'waiting' || isActive(run.status))) {
      open = () => go(runPath(run.id));
      if (run.status === 'waiting') tone = 'warn';
      line = run.status === 'waiting' ? tr('Waiting for your answer') : <><Throbber size={11} /><span className="truncate">Running</span></>;
    } else {
      const at = a.lastRunAt ?? run?.createdAt;
      line = at ? ranLine(at) : tr(own ? 'Your app' : 'Agent app');
    }
  } else if (t.kind === 'web') {
    name = t.web.name;
    icon = <AppIcon icon="app-window" color="indigo" size={size} />;
    line = tr('Web app');
  } else if (t.kind === 'service') {
    name = serviceName(t.service);
    icon = <ServiceIcon app={t.service} size={size} />;
    if (t.c?.status === 'signin') {
      tone = 'warn';
      line = tr('Sign in again');
      open = () => onConnect(t.service);
    } else if (t.c?.status === 'error') {
      tone = 'err';
      line = tr('Not working');
    } else line = tr('Connected');
  } else {
    name = t.secret.name;
    icon = <KeyRound size={18} />;
    line = tr('Key');
  }
  const working = run?.status !== 'waiting' && !!run && isActive(run.status);
  if (icons)
    return (
      <button
        type="button"
        aria-labelledby={nameId}
        aria-describedby={lineId}
        onClick={open}
        className="press flex min-w-0 flex-col items-center gap-1.5 rounded-xl text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <span className="relative">
          {icon}
          {(tone || working) && (
            <span aria-hidden className={cx('absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border-2 border-bg', tone === 'err' ? 'bg-err text-bg' : tone ? 'bg-warn text-bg' : 'bg-bg-2 text-fg-2')}>
              {tone ? <span className="text-[12px] leading-none font-bold">!</span> : <Throbber size={10} />}
            </span>
          )}
        </span>
        <span id={nameId} translate={own ? 'no' : undefined} className="line-clamp-2 w-full text-[11.5px] leading-[1.25] font-medium text-fg-2 wrap-anywhere">{name}</span>
        <span id={lineId} className="sr-only">{line}</span>
      </button>
    );
  return (
    <button
      type="button"
      aria-labelledby={nameId}
      aria-describedby={lineId}
      onClick={open}
      className="flex min-h-14 min-w-0 items-center gap-2.5 rounded-xl border border-line bg-panel px-3 py-2 text-left transition-colors hover:border-line-2 hover:bg-bg-1 focus-visible:outline-2 focus-visible:outline-accent"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span id={nameId} translate={own ? 'no' : undefined} title={name} className="block truncate text-[13.5px] leading-snug font-semibold">{name}</span>
        <span id={lineId} className={cx('flex items-center gap-1 truncate text-[12px] leading-snug', tone ? TONE[tone] : 'text-fg-3')}>
          {tone && <CircleAlert size={12} aria-hidden className="shrink-0" />}
          {typeof line === 'string' ? <span className="truncate">{line}</span> : line}
        </span>
      </span>
    </button>
  );
}
