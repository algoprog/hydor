// What the Apps page's search found, over everything at once: agent apps, web apps, services and keys together, the best
// first, with buttons to keep to one kind. When nothing fits, what can be done about it instead.
import { useState } from 'react';
import { PlugZap, Search, Sparkles, SquareTerminal } from 'lucide-react';
import { tr } from '../../i18n/runtime';
import { go } from '../../lib/nav';
import { Button, cx, Empty } from '../../components/ui';
import { partOf, type Part as Kind, type Thing } from './everything';
import type { Shelf } from './Shelves';
import { useStartBuilder } from './startBuilder';
import { ThingTile } from './ThingCards';
import { servicePath } from './places';
import { GRID } from './Tile';

const KINDS: { value: Kind; label: string }[] = [
  { value: 'agent', label: 'Agent apps' },
  { value: 'connected', label: 'Connected apps' },
  { value: 'keys', label: 'Keys' },
];

export function Results({ q, found, close, kind, onKind, shelf }: { q: string; found: Thing[]; close: boolean; kind: Kind | null; onKind: (k: Kind | null) => void; shelf: Shelf }) {
  const count = (k: Kind) => found.filter((t) => partOf(t) === k).length;
  const kinds = KINDS.map((k) => ({ ...k, n: count(k.value) })).filter((k) => k.n);
  const on = kind && kinds.some((k) => k.value === kind) ? kind : null;
  const shown = on ? found.filter((t) => partOf(t) === on) : found;
  if (!found.length) return <Nothing q={q} shelf={shelf} />;
  const pill = (active: boolean) =>
    cx('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent', active ? 'border-fg bg-fg text-bg' : 'border-line bg-panel text-fg-2 hover:border-line-2 hover:text-fg');
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-[16px] font-semibold tracking-tight">{close ? 'Close to what you typed' : 'Search results'}</h2>
        <span role="status" className="tnum text-[13px] text-fg-3">{shown.length}</span>
        {kinds.length > 1 && (
          <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5 sm:ml-auto">
            <button type="button" aria-pressed={!on} onClick={() => onKind(null)} className={pill(!on)}>
              All
            </button>
            {kinds.map((k) => (
              <button key={k.value} type="button" aria-pressed={on === k.value} onClick={() => onKind(k.value)} className={pill(on === k.value)}>
                <span>{k.label}</span>
                <span className="tnum opacity-70">{k.n}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={GRID}>
        {shown.map((t, i) => <ThingTile key={t.key} t={t} first={i === 0} onConnect={shelf.onConnect} onInstall={shelf.onInstall} />)}
      </div>
    </section>
  );
}

/** Nothing fits: an agent can make an app for it, Zapier reaches services that are not here, and a tool server is added by its address. */
function Nothing({ q, shelf }: { q: string; shelf: Shelf }) {
  const startBuilder = useStartBuilder();
  const zapier = shelf.all.services.find((s) => s.id === 'zapier');
  const [asked, setAsked] = useState(false);
  const ways = [
    {
      icon: <Sparkles size={18} />,
      title: 'Have an agent make it',
      text: 'Describe the job, and an agent makes a small app for it.',
      button: 'Describe it',
      onClick: () => (setAsked(true), startBuilder(`${tr('Make me an app: ')}${q.trim()}`)),
      busy: asked,
    },
    ...(zapier
      ? [{ icon: <PlugZap size={18} />, title: 'Reach it through Zapier', text: 'One service that works with thousands of others.', button: 'Open Zapier', onClick: () => go(servicePath('zapier')), busy: false }]
      : []),
    { icon: <SquareTerminal size={18} />, title: 'Add a tool server', text: 'For a service that has its own MCP server: you need its address.', button: 'Open Settings', onClick: () => go('/settings?s=mcp'), busy: false },
  ];
  return (
    <div>
      <Empty icon={<Search size={20} />} title="No app or service matches">
        <span>Try another word for it, or one of these:</span>
      </Empty>
      <ul className="mx-auto max-w-[720px] divide-y divide-line rounded-2xl border border-line bg-panel">
        {ways.map((w) => (
          <li key={w.title} className="flex items-center gap-3.5 px-4 py-3.5">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-bg-2 text-fg-2">{w.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold">{tr(w.title)}</span>
              <span className="block text-[13px] leading-snug text-fg-2">{tr(w.text)}</span>
            </span>
            <Button size="sm" disabled={w.busy} onClick={w.onClick}>{w.button}</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
