// The files an agent handed over (present_files), as cards with its reply: an icon by type (a
// thumbnail for pictures), the name, what it is and its size, the agent's caption, then Open (the
// app's file viewer, which previews documents), Download and ⋯ (a session with it, a project, a kept notebook,
// a document, a spreadsheet or a LaTeX file, Files).
import { useEffect, useState } from 'react';
import { Download, FileQuestion, PanelRight } from 'lucide-react';
import { kindLabel, docKind, isMadeDoc } from '@shared/documents';
import type { ToolItem } from '@shared/types';
import { api } from '../../lib/api';
import { basename, bytes } from '../../lib/format';
import { mu } from '../../lib/machine';
import { openFile } from '../../lib/nav';
import { useApp, useSessions } from '../../lib/store';
import { Button, cx, IconButton, useMediaQuery } from '../../components/ui';
import { FileIcon, resolveIn } from './fileTypes';
import { FileMore } from '../files/SpaceMenu';
import { CANVAS_MEDIA, onScreen, useCanvas } from '../pages/state';

export interface Card {
  path: string;
  caption?: string;
  /** What happened to it in the turn that shows it ("New", "Updated"): ahead of its kind on the second line. */
  note?: string;
}

/** Files to show, from the call's arguments. */
function cardsOf(item: ToolItem, cwd?: string, home?: string): Card[] {
  const input = (item.tool.input ?? {}) as { files?: unknown };
  const list = Array.isArray(input.files) ? input.files : [];
  return list
    .map((f): Card | null => {
      const p = typeof f === 'string' ? f : (f as { path?: unknown })?.path;
      const caption = typeof f === 'object' && f ? (f as { caption?: unknown }).caption : undefined;
      return typeof p === 'string' && p.trim() ? { path: resolveIn(p, cwd, home), caption: typeof caption === 'string' && caption.trim() ? caption.trim() : undefined } : null;
    })
    .filter((c): c is Card => !!c)
    .slice(0, 12);
}

export const download = (path: string) => {
  const a = document.createElement('a');
  a.href = mu(`/api/fs/raw?path=${encodeURIComponent(path)}&download=1`);
  a.download = basename(path);
  document.body.appendChild(a);
  a.click();
  a.remove();
};

/** The files a present_files call hands over, as absolute paths. */
export const presentedPaths = (item: ToolItem, cwd?: string, home?: string): string[] => cardsOf(item, cwd, home).map((c) => c.path);

export type Stat = { exists: boolean; size?: number } | undefined;

/** What each of the files is, from the server: whether it is there and how big. Nothing until `ready`. */
export function useFileStats(paths: string[], ready = true): Record<string, Stat> {
  const [stats, setStats] = useState<Record<string, Stat>>({});
  const key = paths.join('\n');
  useEffect(() => {
    if (!ready || !key) return;
    let alive = true;
    Promise.all(
      key.split('\n').map((p) =>
        api<{ exists: boolean; size?: number }>(`/api/fs/stat?path=${encodeURIComponent(p)}`)
          .then((s) => [p, s] as const)
          .catch(() => [p, undefined] as const),
      ),
    ).then((list) => alive && setStats((was) => ({ ...was, ...Object.fromEntries(list) })));
    return () => {
      alive = false;
    };
  }, [key, ready]);
  return stats;
}

/** The cards' grid: two across when there are several and the conversation is wide enough for both (a document beside it, or the sidebar, takes from the window's width), else one per line. */
export const cardsGrid = (n: number) => cx('tl-item my-1.5 grid gap-2', n > 1 ? 'grid-cols-[repeat(auto-fit,minmax(min(100%,384px),1fr))]' : 'sm:max-w-[30rem]');

export function FileCard({ card, stat, sessionKey }: { card: Card; stat: Stat; sessionKey: string }) {
  const name = basename(card.path);
  const gone = stat && !stat.exists;
  const image = docKind(card.path) === 'image' && !gone;
  const [thumbOk, setThumbOk] = useState(true);
  // A document (not a picture, code or an archive) shows beside the conversation too, where there is room: its card
  // says so while it does, as a page's card does.
  const wide = useMediaQuery(CANVAS_MEDIA);
  const beside = wide && !gone && isMadeDoc(card.path) && onScreen(sessionKey);
  const here = useCanvas((x) => {
    const t = x.open[sessionKey];
    return beside && t?.kind === 'file' && t.id === card.path;
  });
  return (
    <div
      className={cx(
        'flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border bg-panel py-2.5 pr-2 pl-2.5 transition-colors',
        gone ? 'border-line opacity-60' : here ? 'border-accent/50 shadow-[0_0_0_3px_var(--accent-soft)]' : 'border-line hover:border-line-2',
      )}
    >
      {/* The least its icon and text take before the buttons go on a line below them. A card without the panel's button counts its room too, so a list's cards change together. */}
      <button type="button" disabled={gone} onClick={() => openFile(card.path)} className={cx('flex min-w-0 flex-1 items-center gap-3 text-left', wide && !beside ? 'basis-[204px]' : 'basis-[168px]')} title={card.path}>
        {image && thumbOk ? (
          <img src={mu(`/api/fs/raw?path=${encodeURIComponent(card.path)}`)} alt="" loading="lazy" onError={() => setThumbOk(false)} className="h-10 w-10 shrink-0 rounded-[10px] border border-line object-cover" />
        ) : gone ? (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-bg-2 text-fg-3">
            <FileQuestion size={19} strokeWidth={1.8} />
          </span>
        ) : (
          <FileIcon path={card.path} />
        )}
        <span className="min-w-0 flex-1">
          <span translate="no" className="block truncate text-[13.5px] leading-5 font-medium text-fg">
            {name}
          </span>
          <span className="block truncate text-[12px] leading-4 text-fg-3">
            {gone ? 'No longer there' : `${card.note ? `${card.note} · ` : ''}${kindLabel(card.path)}${stat?.size != null ? ` · ${bytes(stat.size)}` : ''}`}
          </span>
          {card.caption && (
            <span translate="no" className="mt-1 line-clamp-2 block text-[12.5px] leading-snug text-fg-2">
              {card.caption}
            </span>
          )}
        </span>
      </button>
      {!gone && (
        <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-0.5">
          <Button size="sm" variant="subtle" onClick={() => openFile(card.path)} className="h-8 px-2.5">
            Open
          </Button>
          {beside && (
            <IconButton label="Open beside the conversation" active={here} onClick={() => useCanvas.getState().show(sessionKey, { kind: 'file', id: card.path })}>
              <PanelRight size={16} />
            </IconButton>
          )}
          <IconButton label={`Download ${name}`} onClick={() => download(card.path)}>
            <Download size={16} />
          </IconButton>
          <FileMore path={card.path} size={stat?.size} sessionKey={sessionKey} />
        </div>
      )}
    </div>
  );
}

export function FileCards({ item, sessionKey }: { item: ToolItem; sessionKey: string }) {
  const cwd = useSessions((s) => s.byKey[sessionKey]?.cwd);
  const home = useApp((s) => s.boot?.home);
  const cards = cardsOf(item, cwd, home);
  const done = item.tool.status === 'ok';
  const stats = useFileStats(cards.map((c) => c.path), done);
  if (item.tool.status === 'error') {
    return <div className="tl-item my-1 px-1 text-[12.5px] text-fg-3">Could not show the files: {(item.tool.output ?? item.tool.error ?? '').replace(/^Nothing was shown\.\s*/, '').slice(0, 300)}</div>;
  }
  if (!cards.length) return null;
  return (
    <div data-tip="files-made" className={cardsGrid(cards.length)}>
      {cards.map((c) => (
        <FileCard key={c.path} card={c} stat={done ? stats[c.path] : undefined} sessionKey={sessionKey} />
      ))}
    </div>
  );
}
