// Skills, plugins and connections kept the same on this machine and another (Settings → Machines → a machine's ⋯ → Skills,
// plugins and connections…): what each has, where it is, and a switch to keep it in step. Whether each is on, its sign-in and its
// keys stay on each machine. The server that is asked is always this one (its hub, server/items/hub.ts), whichever machine's pages
// are open.
import { useEffect, useMemo, useState } from 'react';
import { Check, Plug, Puzzle, Search, Server, Sparkles, TriangleAlert } from 'lucide-react';
import { ITEM_KINDS, type ItemKind, type ItemPair } from '@shared/machine-items';
import type { MachineView } from '@shared/types';
import { api, enc, post, put } from '../../lib/api';
import { tr } from '../../i18n/runtime';
import { useFeatureEvent } from '../../lib/featureEvents';
import { ago } from '../../lib/format';
import { machineId, machinePath } from '../../lib/machine';
import { useMachines } from '../../lib/machines';
import { go } from '../../lib/nav';
import { toastError } from '../../lib/store';
import { RefreshIcon } from '../../components/RefreshIcon';
import { Badge, Button, cx, Dialog, inputCls, Switch, Throbber } from '../../components/ui';
import { servicePath } from '../apps/places';
import { EmptyRow, Group, Notice, Row } from '../settings/kit';

const GROUPS: Record<ItemKind, { title: string; icon: React.ReactNode }> = {
  skill: { title: 'Skills', icon: <Sparkles size={15} /> },
  plugin: { title: 'Plugins', icon: <Puzzle size={15} /> },
  connection: { title: 'Connected apps', icon: <Plug size={15} /> },
  mcp: { title: 'MCP servers', icon: <Server size={15} /> },
};

/** More than this and a search field shows. */
const SEARCH_FROM = 12;

const keyOf = (p: Pick<ItemPair, 'kind' | 'id'>) => `${p.kind}\0${p.id}`;

/** Where to go to do what a waiting item asks for: the page for its kind, on the machine the words speak of. */
function placeFor(p: ItemPair): string {
  if (p.kind === 'connection') return servicePath(p.id);
  if (p.kind === 'mcp') return '/settings?s=mcp';
  if (p.kind === 'plugin') return `/settings?s=plugins&plugin=${enc(p.id)}`;
  return '/settings?s=skills';
}

export function ItemsDialog({ machine, onClose }: { machine: MachineView | null; onClose: () => void }) {
  const self = useMachines((s) => s.self);
  const [pairs, setPairs] = useState<ItemPair[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [syncing, setSyncing] = useState(false);
  const [find, setFind] = useState('');
  const id = machine?.id;
  const name = machine?.name ?? '';
  // This server is "here", but on another machine's pages, where it is called by its own name.
  const own = machineId ? (self?.host ?? tr('the main machine')) : null;

  const load = async () => {
    if (!id) return;
    try {
      const r = await api<{ items: ItemPair[] }>(`/api/machines/${enc(id)}/items`);
      setPairs(r.items);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setPairs((cur) => cur ?? []);
    }
  };
  useEffect(() => {
    setPairs(null);
    setError(null);
    setFind('');
    setBusy(new Set());
    if (id) void load();
  }, [id]);
  // A round changed something (on its own, or the one a switch started): look again.
  useFeatureEvent('items', (e) => {
    if (id && (e.data as { machine?: string } | undefined)?.machine === id) void load();
  });

  const withBusy = async (k: string, fn: () => Promise<void>) => {
    setBusy((b) => new Set(b).add(k));
    try {
      await fn();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy((b) => {
        const n = new Set(b);
        n.delete(k);
        return n;
      });
    }
  };
  const keep = (p: ItemPair, on: boolean) =>
    withBusy(keyOf(p), async () => {
      const r = await put<{ item: ItemPair }>(`/api/machines/${enc(id!)}/items`, { kind: p.kind, id: p.id, keep: on });
      setPairs((cur) => (cur ?? []).flatMap((x) => (keyOf(x) !== keyOf(p) ? [x] : !r.item.kept && !r.item.here && !r.item.there ? [] : [r.item])));
    });
  const sync = async () => {
    setSyncing(true);
    try {
      const r = await post<{ items: ItemPair[] }>(`/api/machines/${enc(id!)}/items/sync`);
      setPairs(r.items);
      setError(null);
    } catch (e) {
      toastError(e);
    } finally {
      setSyncing(false);
    }
  };

  const all = pairs ?? [];
  const shown = useMemo(() => {
    const q = find.trim().toLowerCase();
    return q ? all.filter((p) => `${p.title} ${p.detail ?? ''} ${p.id}`.toLowerCase().includes(q)) : all;
  }, [all, find]);
  const anyKept = all.some((p) => p.kept);

  const where = (p: ItemPair) => (p.here && p.there ? (p.same ? tr('On both') : tr('On both, different')) : p.here && !own ? tr('Only here') : tr(`Only on ${p.here ? own : name}`));

  const line = (p: ItemPair) => {
    if (!p.kept) return null;
    if (busy.has(keyOf(p)) && !p.state) return null;
    if (!p.state)
      return (
        <div className="flex items-center gap-1.5 text-[12.5px] leading-snug text-fg-3">
          <Throbber size={12} /> {tr('Getting it in step…')}
        </div>
      );
    if (p.state === 'ok')
      return (
        <div className="flex items-center gap-1.5 text-[12.5px] leading-snug text-ok">
          <Check size={13} className="shrink-0" /> <span>{p.at ? tr(`In step, ${ago(p.at)}`) : tr('In step')}</span>
        </div>
      );
    // Waiting for something a person does, or a round that failed: its words, and where to go for it.
    const there = p.side === 'there';
    // On another machine's pages "here" is this server by its name, and its page is its own.
    const note = p.note && tr(own ? p.note.replace(/\bhere\b/g, `on ${own}`) : p.note);
    const openIt = () => (there ? (location.href = machinePath(id!, placeFor(p))) : own ? (location.href = machinePath(null, placeFor(p))) : go(placeFor(p)));
    return (
      <div className={cx('flex items-start gap-1.5 text-[12.5px] leading-snug', p.state === 'error' ? 'text-err' : 'text-warn')}>
        <TriangleAlert size={13} className="mt-px shrink-0" />
        <span className="min-w-0 break-words">
          <span translate="no">{note}</span>
          {p.kind !== 'skill' && (
            <>
              {' · '}
              <button type="button" onClick={openIt} className="text-accent hover:underline">
                {there ? tr(`Open on ${name}`) : own ? tr(`Open on ${own}`) : tr('Open here')}
              </button>
            </>
          )}
        </span>
      </div>
    );
  };

  const group = (kind: ItemKind) => {
    const rows = shown.filter((p) => p.kind === kind);
    if (!rows.length) return null;
    return (
      <Group key={kind} title={GROUPS[kind].title}>
        {rows.map((p) => {
          const k = keyOf(p);
          const row = line(p);
          return (
            <Row
              key={k}
              icon={GROUPS[kind].icon}
              label={<span translate="no">{p.title}</span>}
              hint={
                p.detail ? (
                  <span translate="no" className="line-clamp-2">
                    {p.detail}
                  </span>
                ) : undefined
              }
              control={
                <>
                  <Badge tone={p.here && p.there ? (p.same ? 'ok' : 'info') : 'neutral'}>{where(p)}</Badge>
                  {busy.has(k) ? <Throbber className="mx-1.5 text-fg-3" /> : <Switch on={p.kept} onChange={(on) => keep(p, on)} label={tr(`Keep ${p.title} in step`)} />}
                </>
              }
            >
              {row}
            </Row>
          );
        })}
      </Group>
    );
  };

  return (
    <Dialog
      open={!!machine}
      onClose={onClose}
      title={tr(`Skills, plugins and connections with ${name}`)}
      width={640}
      footer={
        anyKept && (
          <Button variant="secondary" icon={syncing ? <Throbber size={14} /> : <RefreshIcon size={14} />} onClick={sync} disabled={syncing}>
            {syncing ? 'Syncing…' : 'Sync now'}
          </Button>
        )
      }
    >
      <div className="space-y-4 text-[13px]">
        <p className="leading-relaxed text-fg-3" translate="no">
          {own
            ? tr(`Pick the ones to keep the same on ${own} and on ${name}. Whether each is on, its sign-in and its keys stay on each machine.`)
            : tr(`Pick the ones to keep the same here and on ${name}. Whether each is on, its sign-in and its keys stay on each machine.`)}
        </p>
        {pairs === null ? (
          <div className="py-6">
            <Throbber className="text-fg-3" />
          </div>
        ) : error ? (
          <Notice
            tone="warn"
            action={
              <Button size="sm" variant="secondary" onClick={() => (setPairs(null), void load())}>
                Try again
              </Button>
            }
          >
            <span translate="no">{tr(error)}</span>
          </Notice>
        ) : !all.length ? (
          <div className="rounded-xl border border-line bg-panel">
            <EmptyRow>
              <span translate="no">{own ? tr(`Nothing to keep in step yet: a skill, plugin or connection you add on ${own} or on ${name} shows here.`) : tr(`Nothing to keep in step yet: a skill, plugin or connection you add here or on ${name} shows here.`)}</span>
            </EmptyRow>
          </div>
        ) : (
          <>
            {all.length > SEARCH_FROM && (
              <label className="relative block">
                <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-3" />
                <input value={find} onChange={(e) => setFind(e.target.value)} placeholder={tr('Search')} className={cx(inputCls, 'pl-8')} spellCheck={false} />
              </label>
            )}
            {ITEM_KINDS.map(group)}
            {!shown.length && <p className="py-4 text-center text-fg-3">{tr('Nothing matches')}</p>}
          </>
        )}
      </div>
    </Dialog>
  );
}
