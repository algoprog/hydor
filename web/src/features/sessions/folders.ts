// What the pages know of the folders you made for sessions in the sidebar (shared/sidebar.ts SessionFolder): the
// list, loaded once and kept up to date by the server's news, and what you do with them. Which folder a session is in
// is the session's own (`extra.folder`).
import { useEffect } from 'react';
import { create } from 'zustand';
import { sessionFolderList, type SessionFolder } from '@shared/sidebar';
import { placeKey } from '@shared/start';
import type { SessionSummary } from '@shared/types';
import { api, del, enc, patch, post } from '../../lib/api';
import { onFeatureEvent } from '../../lib/featureEvents';
import { go } from '../../lib/nav';
import { placePicks, saveStart, startSettings } from '../../lib/start';
import { isAdminNow, toastError, useApp, useSessions } from '../../lib/store';
import { useSpacesStore } from '../spaces/state';

export const useSessionFolderStore = create<{ list: SessionFolder[] | null }>(() => ({ list: null }));

const NONE: SessionFolder[] = [];
const keep = (v: unknown) => useSessionFolderStore.setState({ list: sessionFolderList(v) });

let listening = false;
/** Reads the folders the server keeps, and follows its changes. */
export function loadSessionFolders() {
  if (!isAdminNow()) return keep([]);
  if (!listening) {
    listening = true;
    onFeatureEvent('session-folders', (e) => keep((e.data as { folders?: unknown } | undefined)?.folders));
  }
  api<{ folders: unknown }>('/api/session-folders')
    .then((r) => keep(r.folders))
    .catch(() => {});
}

/** The folders you made ([] until known), loaded on first use. */
export function useSessionFolders(): SessionFolder[] {
  const list = useSessionFolderStore((s) => s.list);
  useEffect(() => {
    if (!list) loadSessionFolders();
  }, [list]);
  return list ?? NONE;
}

/** Makes a folder, at the top or inside a project (its id); rejects with the server's reason when it will not. */
export async function createSessionFolder(name: string, space?: string): Promise<SessionFolder> {
  const r = await post<{ folder: SessionFolder; folders: unknown }>('/api/session-folders', { name, ...(space ? { space } : {}) });
  keep(r.folders);
  return r.folder;
}

export async function renameSessionFolder(id: string, name: string): Promise<void> {
  const r = await patch<{ folders: unknown }>(`/api/session-folders/${enc(id)}`, { name });
  keep(r.folders);
}

/** Deletes a folder: its sessions are not touched, and show where they would without it. */
export async function deleteSessionFolder(id: string): Promise<void> {
  const r = await del<{ folders: unknown }>(`/api/session-folders/${enc(id)}`);
  keep(r.folders);
}

/** Puts a session in a folder (null: takes it out), here at once and on the server a moment later; put back if the server will not. */
export function moveToFolder(s: SessionSummary, folder: string | null) {
  const st = useSessions.getState();
  const before = st.byKey[s.key] ?? s;
  st.upsert([{ ...before, extra: { ...before.extra, folder: folder ?? undefined } }]);
  post(`/api/sessions/${enc(s.key)}/folder`, { folder }).catch((e) => {
    const now = useSessions.getState().byKey[s.key] ?? before;
    useSessions.getState().upsert([{ ...now, extra: { ...now.extra, folder: before.extra?.folder } }]);
    toastError(e);
  });
}

/**
 * The start page for a new session in a folder you made: in its project for a folder inside one (as the project's own
 * pen does), else in a place outside any project (the folder shown last if it is none, else the default folder). The
 * folder goes in the address (/?folder=<id>): the start page says so in a chip, and the session starts in it. It is for
 * this one start and not kept with the start settings.
 */
export function startInFolder(f: SessionFolder) {
  const s = startSettings();
  if (f.space) {
    const sp = useSpacesStore.getState().list?.find((x) => x.id === f.space);
    if (!sp) return;
    saveStart({ space: sp.id, cwd: sp.folder, task: false, ...placePicks(s, placeKey({ space: sp.id }), placeKey({ cwd: sp.folder })) }, true);
  } else {
    // The place picked last is a project (or its own folder): back to the default folder, in no project.
    const list = useSpacesStore.getState().list;
    const inProject = !!s.space || (!s.task && !!s.cwd && !!list?.some((x) => x.folder.replace(/[\\/]+$/, '') === s.cwd!.replace(/[\\/]+$/, '')));
    const dir = useApp.getState().boot?.defaultCwd;
    if (inProject && dir) saveStart({ space: null, cwd: dir, task: false, ...placePicks(s, placeKey({ cwd: dir })) }, true);
  }
  window.dispatchEvent(new CustomEvent('wa:place', { detail: { folder: f.id } }));
  go(`/?folder=${enc(f.id)}`);
}
