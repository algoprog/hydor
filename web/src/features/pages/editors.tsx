// Which editor each kind of page opens in (a page of HTML opens in the Studio; a notebook in the notebook page's view; a board in its grid of cards). Each loads the first time a page
// of its kind opens (a page's own place asks for them once it shows), so the app itself starts no slower for them.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type { PageInfo } from '@shared/pages';
import { CollabBar } from '../../components/CollabBar';
import { Throbber } from '../../components/ui';
import { useLiveChannel } from '../../lib/live-model';
import type { ModelDoc, ModelEditorProps } from './kinds';

export type Kind = NonNullable<PageInfo['kind']>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type EditorProps = ModelEditorProps<any> & { startPresent?: boolean };
type Load = () => Promise<{ default: ComponentType<EditorProps> }>;

const LOADS: Partial<Record<Kind, Load>> = {
  slides: () => import('./slides/SlidesEditor').then((m) => ({ default: m.SlidesEditor })),
  doc: () => import('./docs/DocEditor').then((m) => ({ default: m.DocEditor })),
  sheet: () => import('./sheets/SheetEditor').then((m) => ({ default: m.SheetEditor })),
  tex: () => import('./latex/LatexEditor').then((m) => ({ default: m.LatexEditor })),
  notebook: () => import('./notebook/NotebookEditor').then((m) => ({ default: m.NotebookEditor })),
  diagram: () => import('./diagram/DiagramEditor').then((m) => ({ default: m.DiagramEditor })),
  board: () => import('./board/BoardEditor').then((m) => ({ default: m.BoardEditor })),
};

/** A spinner only when loading takes a moment (most times the editor is there before it would show). */
function Loading() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 400);
    return () => clearTimeout(t);
  }, []);
  return <div className="flex h-full min-h-40 flex-1 items-center justify-center text-fg-3">{show && <Throbber size={30} />}</div>;
}

/** Kinds whose model is edited live by several people (room page:<id>); LaTeX syncs its source text itself. */
const LIVE_KINDS = new Set(['doc', 'sheet', 'slides', 'diagram']);

/**
 * Live editing around a structured editor (web/src/lib/live-model.ts): the editor gets the page's live channel
 * (`coedit`), reports each change through it and makes the others' (and agents' saves) as they come, without opening
 * again; the page keeps itself, and Save makes the version a checkpoint. Presence is in its top bar. The page as it
 * opened stays the editor's: versions saved meanwhile reach it through the channel, not by opening it again. A
 * view-only shared link gets a channel too, read-only, and follows the others.
 */
function LiveEditor({ Editor, p }: { Editor: ComponentType<EditorProps>; p: EditorProps }) {
  const [opened, setOpened] = useState<ModelDoc<unknown> | null>(p.doc);
  useEffect(() => {
    if (!opened && p.doc) setOpened(p.doc);
  }, [opened, p.doc]);
  const title = p.doc?.title;
  const version = p.doc?.version;
  const doc = useMemo(() => (opened ? { ...opened, ...(title !== undefined ? { title } : {}), ...(version !== undefined ? { version } : {}) } : p.doc), [opened, title, version, p.doc]);
  const live = useLiveChannel<unknown>({
    room: `page:${p.pageId}`,
    initial: opened?.model,
    enabled: !!opened,
    readOnly: !!p.readOnly,
    share: p.collab,
  });
  // Save goes through the channel only, never as a version saved beside it (that one's base would be older than what the
  // room keeps, and it would ask about a conflict there is not): before the channel is there, nothing is saved.
  const liveRef = useRef(live);
  liveRef.current = live;
  const save = useCallback(async (model: unknown) => {
    const ch = liveRef.current;
    if (!ch) return false;
    ch.changed(model);
    return ch.saveNow();
  }, []);
  const bar = live && (live.connected || live.peers.length > 1) ? <CollabBar connected={live.connected} peers={live.peers} status={live.status} className="mx-1" /> : null;
  return (
    <Editor
      {...p}
      doc={doc}
      coedit={live}
      readOnly={p.readOnly || (live ? !live.canEdit && live.connected : false)}
      onSave={live && !live.canEdit ? undefined : save}
      tail={
        <>
          {bar}
          {p.tail}
        </>
      }
    />
  );
}

function lazyEditor(load: Load, kind: string): ComponentType<EditorProps> {
  const Editor = lazy(load);
  const live = LIVE_KINDS.has(kind);
  return function KindEditor(p: EditorProps) {
    return (
      <Suspense fallback={<Loading />}>
        {/* Its kind, for the words that mean something else in it (i18n/runtime.ts). */}
        <div data-i18n={kind} className="contents">
          {/* An older version (read-only, no shared link) opens on its own; a view-only link's page follows live. */}
          {live && p.pageId && (!p.readOnly || p.collab) ? <LiveEditor key={p.pageId} Editor={Editor} p={p} /> : <Editor {...p} />}
        </div>
      </Suspense>
    );
  };
}

export const EDITORS: Partial<Record<Kind, ComponentType<EditorProps>>> = Object.fromEntries(
  Object.entries(LOADS).map(([k, load]) => [k, lazyEditor(load, k)]),
);

let preloaded = false;
/** Loads every editor while nothing else is going on, so the first page opened shows at once. */
export function preloadEditors() {
  if (preloaded) return;
  preloaded = true;
  const go = () => Object.values(LOADS).forEach((load) => void load().catch(() => (preloaded = false)));
  if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 4000 });
  else setTimeout(go, 1500);
}
