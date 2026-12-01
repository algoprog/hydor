// The bar that takes the place of New session and the filters while sessions are picked in the sidebar's list
// (selection.ts): how many, a ✕ to let them go, and one button for each action on all of them (selectionActions.ts).
// SelectionHost stays put in the sidebar: Escape to let go, and the dialog for the sessions an action left as they are.
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { AlarmClock, Archive, Ban, Boxes, CheckCheck, Folder, FolderInput, FolderOutput, FolderPlus, Search, Trash2, X } from 'lucide-react';
import type { SessionSummary } from '@shared/types';
import { Button, cx, Dialog, IconButton, MenuItem, MenuLabel, MenuSep, Popover, useConfirm } from '../../components/ui';
import { useSessions, useUI } from '../../lib/store';
import { tr } from '../../i18n/runtime';
import { SpaceMark } from '../spaces/parts';
import { useSpaces } from '../spaces/state';
import { openNewFolder } from './FolderDialog';
import { useSessionFolders } from './folders';
import { sessionFolderId, sessionSpaceId } from './groups';
import { clearSelection, pruneKeys, setSelection, useSelection } from './selection';
import { archiveSelected, deleteSelected, folderSelected, projectSelected, settleSelected, snoozeSelected, useLeft } from './selectionActions';
import { SnoozePicker } from './SnoozeMenu';

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
/** Past this many projects the menu gets a box to find one by name. */
const FIND_PAST = 8;

/** The picked sessions, as the list has them now. */
function usePicked(): SessionSummary[] {
  const keys = useSelection((s) => s.keys);
  const byKey = useSessions((s) => s.byKey);
  return useMemo(() => keys.flatMap((k) => (byKey[k] ? [byKey[k]] : [])), [keys, byKey]);
}

/** The project each picked session is in, when it still exists: one id (null: none), or undefined when they are in different ones. */
function useCommonProject(picked: SessionSummary[]): string | null | undefined {
  const spaces = useSpaces();
  const ids = new Set(
    picked.map((s) => {
      const id = sessionSpaceId(s);
      return id && spaces?.some((x) => x.id === id) ? id : null;
    }),
  );
  return ids.size > 1 ? undefined : (ids.values().next().value ?? null);
}

function FolderChoices({ picked, onDone }: { picked: SessionSummary[]; onDone: () => void }) {
  const spaces = useSpaces();
  const folders = useSessionFolders();
  const at = useCommonProject(picked);
  if (at === undefined)
    return (
      <>
        <MenuLabel>Move to folder</MenuLabel>
        <p className="px-2.5 pt-0.5 pb-2 text-[12.5px] leading-snug text-fg-3">These sessions are in different projects. A folder takes only its own project’s sessions: select sessions of one project.</p>
      </>
    );
  const space = at ? spaces?.find((x) => x.id === at) : undefined;
  const here = folders.filter((f) => (f.space ?? null) === at).sort(byName);
  const inSome = picked.some((s) => here.some((f) => f.id === sessionFolderId(s)));
  return (
    <>
      <MenuLabel>{space ? tr(`Folders in ${space.name}`) : 'Move to folder'}</MenuLabel>
      {here.map((f) => (
        <MenuItem key={f.id} icon={<Folder size={14} />} checked={picked.length > 0 && picked.every((s) => sessionFolderId(s) === f.id)} onClick={() => (onDone(), void folderSelected(f.id, f.name))}>
          <span translate="no">{f.name}</span>
        </MenuItem>
      ))}
      {!here.length && <div className="px-2.5 pb-1.5 text-[12.5px] text-fg-3">No folders yet.</div>}
      {inSome && (
        <MenuItem icon={<FolderOutput size={14} />} onClick={() => (onDone(), void folderSelected(null, ''))}>
          Take out of their folders
        </MenuItem>
      )}
      <MenuSep />
      <MenuItem icon={<FolderPlus size={14} />} onClick={() => (onDone(), openNewFolder({ space, moving: picked }))}>
        New folder…
      </MenuItem>
    </>
  );
}

function ProjectChoices({ picked, onDone }: { picked: SessionSummary[]; onDone: () => void }) {
  const spaces = useSpaces() ?? [];
  const at = useCommonProject(picked);
  const [q, setQ] = useState('');
  const low = q.trim().toLowerCase();
  const shown = spaces.filter((s) => !low || s.name.toLowerCase().includes(low));
  return (
    <>
      <MenuLabel>Move to project</MenuLabel>
      {spaces.length > FIND_PAST && (
        <label className="mx-1 mb-1 flex h-8 items-center gap-2 rounded-lg bg-bg-2 px-2.5">
          <Search size={13} className="shrink-0 text-fg-3" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a project" aria-label="Find a project" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-fg-3" />
        </label>
      )}
      <div className={cx(spaces.length > FIND_PAST && 'max-h-[260px] overflow-y-auto')}>
        {shown.map((s) => (
          <MenuItem key={s.id} icon={<SpaceMark s={s} size={16} />} checked={at === s.id} onClick={() => (onDone(), void projectSelected(s.id, s.name))}>
            <span translate="no">{s.name}</span>
          </MenuItem>
        ))}
        {!shown.length && <div className="px-3 py-2 text-[12.5px] text-fg-3">{spaces.length ? 'No project’s name has that in it' : 'No projects yet.'}</div>}
      </div>
      <MenuSep />
      <MenuItem icon={<Ban size={15} />} checked={at === null} onClick={() => (onDone(), void projectSelected(null, ''))}>
        No project
      </MenuItem>
    </>
  );
}

type Menu = 'snooze' | 'folder' | 'project';

/** One of the bar's buttons: an icon, its label for a tooltip and for screen readers. */
function Act({ label, children, onClick, danger, disabled, active, haspopup, expanded }: { label: string; children: ReactNode; onClick: (e: ReactMouseEvent<HTMLButtonElement>) => void; danger?: boolean; disabled?: boolean; active?: boolean; haspopup?: boolean; expanded?: boolean }) {
  return (
    <IconButton label={label} size="sm" onClick={onClick} disabled={disabled} active={active} aria-haspopup={haspopup ? 'menu' : undefined} aria-expanded={haspopup ? !!expanded : undefined} className={cx('h-7 w-7', danger && 'hover:bg-err/10 hover:text-err')}>
      {children}
    </IconButton>
  );
}

/** In the sidebar in place of New session and the filters while any session is picked. */
export function SelectionBar() {
  const keys = useSelection((s) => s.keys);
  const picked = usePicked();
  const byFolder = useUI((s) => s.groupByFolder);
  const spaceFilter = useUI((s) => s.spaceFilter);
  const loaded = useSessions((s) => s.loaded);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, confirmNode] = useConfirm();
  const anchor = useRef<HTMLElement | null>(null);
  // Sessions that left the list (deleted, archived, on another machine's say) drop out of the selection.
  useEffect(() => {
    if (!loaded) return;
    const now = useSelection.getState();
    const alive = new Set(picked.filter((s) => !s.archived).map((s) => s.key));
    const next = pruneKeys(now.keys, (k) => alive.has(k));
    if (next.length !== now.keys.length) setSelection(next, now.anchor && next.includes(now.anchor) ? now.anchor : null);
  }, [picked, loaded]);
  const n = keys.length;
  const run = async (f: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await f();
    } finally {
      setBusy(false);
    }
  };
  const open = (m: Menu) => (e: ReactMouseEvent<HTMLButtonElement>) => {
    anchor.current = e.currentTarget;
    setMenu((x) => (x === m ? null : m));
  };
  const close = () => setMenu(null);
  return (
    <div role="toolbar" aria-label="Selected sessions" className="rounded-[10px] bg-bg-2 p-1 ring-1 ring-line-2 ring-inset">
      <div className="flex items-center gap-1 pl-2">
        <span aria-live="polite" className="min-w-0 flex-1 truncate text-[13px] font-medium text-fg">
          {n === 1 ? 'One session selected' : tr(`${n} sessions selected`)}
        </span>
        <IconButton label="Clear selection" size="sm" onClick={clearSelection} className="h-6 w-6">
          <X size={13} />
        </IconButton>
      </div>
      <div className="mt-0.5 flex items-center gap-0.5">
        <Act label="Archive" disabled={busy} onClick={() => void run(archiveSelected)}>
          <Archive size={15} />
        </Act>
        <Act label="Snooze" disabled={busy} haspopup expanded={menu === 'snooze'} active={menu === 'snooze'} onClick={open('snooze')}>
          <AlarmClock size={15} />
        </Act>
        {/* Folders show while the list is grouped, as in a session's own menu. */}
        {byFolder && !spaceFilter && (
          <Act label="Move to folder" disabled={busy} haspopup expanded={menu === 'folder'} active={menu === 'folder'} onClick={open('folder')}>
            <FolderInput size={15} />
          </Act>
        )}
        <Act label="Move to project" disabled={busy} haspopup expanded={menu === 'project'} active={menu === 'project'} onClick={open('project')}>
          <Boxes size={15} />
        </Act>
        <Act label="Settle" disabled={busy} onClick={() => void run(settleSelected)}>
          <CheckCheck size={15} />
        </Act>
        <span className="flex-1" />
        <Act label="Delete" danger disabled={busy} onClick={() => void run(() => deleteSelected((q) => confirm({ title: q.title, confirm: q.confirm, danger: true, body: <DeleteBody body={q.body} /> })))}>
          <Trash2 size={15} />
        </Act>
      </div>
      <Popover anchor={anchor} open={!!menu} onClose={close} width={240} align="start" title={menu === 'snooze' ? 'Snooze' : menu === 'folder' ? 'Move to folder' : 'Move to project'}>
        {menu === 'snooze' && <SnoozePicker heading={false} onPick={(until) => (close(), void snoozeSelected(until))} />}
        {menu === 'folder' && <FolderChoices picked={picked} onDone={close} />}
        {menu === 'project' && <ProjectChoices picked={picked} onDone={close} />}
      </Popover>
      {confirmNode}
    </div>
  );
}

function DeleteBody({ body }: { body: { first: string; kids?: string; last: string } }) {
  return (
    <div className="space-y-2">
      <p>{body.first}</p>
      {body.kids && <p>{body.kids}</p>}
      <p>{body.last}</p>
    </div>
  );
}

/** Always in the sidebar: Escape lets the picked sessions go, and what an action left as it is shows in a dialog. */
export function SelectionHost() {
  const left = useLeft((s) => s.list);
  const text = useLeft((s) => s.text);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !useSelection.getState().keys.length) return;
      // A menu or a dialog that is open takes the key first; so does a box someone is typing in.
      if (document.querySelector('[role="dialog"]')) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      clearSelection();
    };
    // Before the menu's own handler closes it (and takes it out of the page).
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  const close = () => useLeft.setState({ list: null });
  return (
    <Dialog
      open={!!left}
      onClose={close}
      title="Left as they are"
      width={460}
      footer={
        <Button variant="primary" onClick={close}>
          OK
        </Button>
      }
    >
      <p className="mb-2 text-[13.5px] text-fg-2">{text}</p>
      <ul className="max-h-[300px] space-y-1.5 overflow-y-auto text-[13px]">
        {(left ?? []).map((x) => (
          <li key={x.key}>
            <span className="font-medium text-fg" translate="no">
              {x.title ?? useSessions.getState().byKey[x.key]?.title ?? x.key}
            </span>
            <span className="text-fg-3">: {x.reason}</span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
