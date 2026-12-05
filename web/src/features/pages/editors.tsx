// Which editor each kind of page opens in (a page of HTML opens in the Studio; a notebook in the notebook page's view; a board in its grid of cards). Each loads the first time a page
// of its kind opens (a page's own place asks for them once it shows), so the app itself starts no slower for them.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type { PageInfo } from '@shared/pages';
import { applyModelOp } from '@shared/collab';
import { CollabBar } from '../../components/CollabBar';
import { Throbber } from '../../components/ui';
import { useCollabRoom } from '../../lib/collab';
import type { ModelEditorProps } from './kinds';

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
 * Live collaboration around a structured editor: presence in its top bar, what is saved sent to the others open on the
 * page, and what they (or an agent) save shown here at once, unless something here is changed and not saved yet.
 */
function LiveEditor({ Editor, p }: { Editor: ComponentType<EditorProps>; p: EditorProps }) {
  const baseKey = p.doc?.key;
  const [remote, setRemote] = useState<{ base: string | undefined; model: unknown; n: number } | null>(null);
  const modelRef = useRef<unknown>(p.doc?.model);
  const dirtyRef = useRef(false);
  useEffect(() => {
    modelRef.current = p.doc?.model;
    setRemote(null);
  }, [baseKey]);
  const collab = useCollabRoom({
    room: `page:${p.pageId}`,
    shareToken: p.collab?.shareToken,
    shareKey: p.collab?.shareKey,
    guestName: p.collab?.guestName,
    onModelUpdate: (op) => {
      if (dirtyRef.current) return;
      const next = applyModelOp(modelRef.current, op);
      modelRef.current = next;
      setRemote((r) => ({ base: baseKey, model: next, n: (r?.n ?? 0) + 1 }));
    },
  });
  const { sendModelOp } = collab;
  const { onSave, onDirty } = p;
  const save = useCallback(
    async (model: unknown) => {
      const ok = (await onSave?.(model)) ?? false;
      if (ok) {
        modelRef.current = model;
        sendModelOp({ kind: 'model-replace', model });
      }
      return ok;
    },
    [onSave, sendModelOp],
  );
  const dirty = useCallback(
    (d: boolean) => {
      dirtyRef.current = d;
      onDirty?.(d);
    },
    [onDirty],
  );
  const doc = useMemo(() => {
    if (!p.doc || !remote || remote.base !== baseKey) return p.doc;
    return { ...p.doc, key: `${p.doc.key}:live${remote.n}`, model: remote.model };
  }, [p.doc, remote, baseKey]);
  const bar = collab.connected || collab.peers.length > 1 ? <CollabBar connected={collab.connected} peers={collab.peers} self={collab.self} className="mx-1" /> : null;
  return (
    <Editor
      {...p}
      doc={doc}
      onSave={p.onSave ? save : undefined}
      onDirty={dirty}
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
          {live && p.pageId && !p.readOnly ? <LiveEditor Editor={Editor} p={p} /> : <Editor {...p} />}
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
