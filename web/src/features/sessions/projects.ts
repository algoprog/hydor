// Moving a session to another project (or out of its project) from the sidebar: by dragging it onto a project's
// heading, or from its menu (Move to project). The session's working folder stays; its project changes, and it leaves
// the folder you put it in (a folder belongs to one project). Its subagent sessions go with it, on the server.
import type { SessionSummary } from '@shared/types';
import { enc, post } from '../../lib/api';
import { toastError, useSessions, useToasts } from '../../lib/store';
import { tr } from '../../i18n/runtime';
import { sessionFolderId, sessionSpaceId } from './groups';
import { useSpacesStore } from '../spaces/state';

/** Shows the session in this project and folder in the list at once (`space` null: none; `folder` undefined: none). */
function show(key: string, space: string | null, folder: string | undefined) {
  const cur = useSessions.getState().byKey[key];
  if (!cur) return;
  const extra = { ...cur.extra, space: space ?? undefined, folder };
  useSessions.getState().upsert([{ ...cur, extra }]);
}

/** Moves the session to a project on the server, and back in the list if the server will not. */
async function change(key: string, space: string | null, folder: string | undefined, back: { space: string | null; folder: string | undefined }) {
  show(key, space, folder);
  try {
    await post(`/api/sessions/${enc(key)}/project`, { space });
    // Putting it back in a folder of its project is a second step: the project's change takes it out of every folder.
    if (folder) await post(`/api/sessions/${enc(key)}/folder`, { folder });
  } catch (e) {
    show(key, back.space, back.folder);
    toastError(e);
  }
}

/**
 * Moves a session to a project (null: out of any project), here at once and on the server a moment later; put back,
 * with the reason, if the server refuses. A toast says where it went, with Undo (back to its project and its folder).
 */
export function moveToProject(s: SessionSummary, space: string | null) {
  const before = useSessions.getState().byKey[s.key] ?? s;
  const was = { space: sessionSpaceId(before) ?? null, folder: sessionFolderId(before) };
  if (was.space === space) return;
  const name = space ? useSpacesStore.getState().list?.find((x) => x.id === space)?.name : undefined;
  const title = before.title;
  void change(s.key, space, undefined, was);
  useToasts.getState().push('info', name ? tr(`Moved to ${name} · ${title}`) : tr(`Taken out of its project · ${title}`), {
    label: 'Undo',
    run: () => void change(s.key, was.space, was.folder, { space, folder: undefined }),
  });
}
