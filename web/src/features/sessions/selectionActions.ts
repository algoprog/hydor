// What the selection bar does to the sessions picked in the sidebar (SelectionBar.tsx): one call to the server's bulk
// route for all of them, the list changed at once and put back for what the server would not do, a toast that says
// what happened (with Undo where there is one), and a small dialog for the sessions it left as they are when there
// are more than two.
import { create } from 'zustand';
import type { SessionSummary } from '@shared/types';
import { post } from '../../lib/api';
import { whenLabel } from '../../lib/flags';
import { go } from '../../lib/nav';
import { forgetSession } from '../../lib/starting';
import { markDeleted, toastError, unmarkDeleted, useSessions, useToasts } from '../../lib/store';
import { tr } from '../../i18n/runtime';
import { sessionFolderId, sessionSpaceId } from './groups';
import { clearSelection, getRows, selectedKeys } from './selection';

export type BulkAction = 'archive' | 'unarchive' | 'delete' | 'pin' | 'unpin' | 'snooze' | 'unsnooze' | 'settle' | 'folder' | 'project';

export interface BulkBody {
  /** 1 to 500 sessions. */
  keys: string[];
  action: BulkAction;
  /** Snooze: when they come back (epoch ms, ahead). */
  until?: number;
  /** Folder: its id, or null to take them out of their folders. */
  folder?: string | null;
  /** Project: its id, or null for no project. */
  space?: string | null;
  /** Say what would be done, and do nothing. */
  dryRun?: boolean;
}

export interface BulkSkipped {
  key: string;
  title?: string;
  /** A plain sentence, shown as it is. */
  reason: string;
}

export interface BulkResult {
  /** The keys it applied to. */
  done: string[];
  /** Subagent sessions that went with them (archive, unarchive, delete, project). */
  also: string[];
  skipped: BulkSkipped[];
}

/** The server's route for one action on many sessions. */
export const bulk = (body: BulkBody) => post<BulkResult>('/api/sessions/bulk', body);

/** The server takes this many at a time. */
export const BULK_MAX = 500;

// ---- the list, changed at once ----------------------------------------------------------------------------------

/** How an action shows in the list before the server answers, and how it is put back for one the server left out. */
interface Change {
  apply: (s: SessionSummary) => SessionSummary;
  revert: (now: SessionSummary, was: SessionSummary) => SessionSummary;
}

const withExtra = (s: SessionSummary, o: Record<string, unknown>): SessionSummary => {
  const extra = { ...s.extra, ...o };
  for (const k of Object.keys(o)) if (o[k] === undefined) delete extra[k];
  return { ...s, extra };
};

const changes = {
  archive: { apply: (s) => ({ ...s, archived: true }), revert: (n, w) => ({ ...n, archived: w.archived }) },
  unarchive: { apply: (s) => ({ ...s, archived: false }), revert: (n, w) => ({ ...n, archived: w.archived }) },
  snooze: (until: number): Change => ({ apply: (s) => ({ ...s, snoozedUntil: until }), revert: (n, w) => ({ ...n, snoozedUntil: w.snoozedUntil }) }),
  unsnooze: { apply: (s) => ({ ...s, snoozedUntil: undefined }), revert: (n, w) => ({ ...n, snoozedUntil: w.snoozedUntil }) },
  folder: (folder: string | null): Change => ({ apply: (s) => withExtra(s, { folder: folder ?? undefined }), revert: (n, w) => withExtra(n, { folder: sessionFolderId(w) }) }),
  // A session moved to another project leaves its folder, which belongs to the project it was in.
  project: (space: string | null): Change => ({
    apply: (s) => withExtra(s, { space: space ?? undefined, folder: undefined }),
    revert: (n, w) => withExtra(n, { space: sessionSpaceId(w), folder: sessionFolderId(w) }),
  }),
} satisfies Record<string, Change | ((x: never) => Change)>;

function change(keys: string[], c: Change['apply']) {
  const st = useSessions.getState();
  const list = keys.map((k) => st.byKey[k]).filter((s): s is SessionSummary => !!s);
  if (list.length) st.upsert(list.map(c));
}

function putBack(keys: string[], c: Change, before: Map<string, SessionSummary>) {
  const st = useSessions.getState();
  const list = keys.flatMap((k) => {
    const now = st.byKey[k];
    const was = before.get(k);
    return now && was ? [c.revert(now, was)] : [];
  });
  if (list.length) st.upsert(list);
}

// ---- what is said ----------------------------------------------------------------------------------------------

/** The sessions that were left as they are, as a sentence for a toast. */
function leftLine(skipped: BulkSkipped[], titles: (key: string) => string): string {
  const one = (x: BulkSkipped) => `${x.title ?? titles(x.key)}: ${x.reason}`;
  return skipped.length === 1 ? tr(`1 was left as it is: ${one(skipped[0])}`) : tr(`${skipped.length} were left as they are: ${skipped.map(one).join('; ')}`);
}

/** Sessions the server left as they are, more than a toast says: listed in a dialog. */
export const useLeft = create<{ list: BulkSkipped[] | null; text: string }>(() => ({ list: null, text: '' }));

/** The toast for what happened: what was done, then what was left, with an Undo for the first when it has one. */
function say(text: string, r: BulkResult, titles: (key: string) => string, undo?: () => void) {
  const toasts = useToasts.getState();
  const few = r.skipped.length > 0 && r.skipped.length <= 2;
  if (!r.done.length) {
    // Nothing happened: say why.
    if (few) toasts.push('error', leftLine(r.skipped, titles));
    else if (r.skipped.length) useLeft.setState({ list: r.skipped, text: tr(`Nothing was changed: ${r.skipped.length} sessions were left as they are.`) });
    else toasts.push('info', tr('Nothing was changed.'));
    return;
  }
  toasts.push('ok', few ? `${text}. ${leftLine(r.skipped, titles)}` : text, undo ? { label: 'Undo', run: undo } : undefined);
  if (r.skipped.length > 2) useLeft.setState({ list: r.skipped, text: tr(`${text}, and ${r.skipped.length} were left as they are:`) });
}

/** "1 session", "3 sessions and 2 of their subagent sessions" as a clause for a verb: the whole sentence for each count. */
export const archivedText = (n: number, m: number) =>
  m === 0
    ? n === 1
      ? 'Archived 1 session'
      : tr(`Archived ${n} sessions`)
    : n === 1
      ? m === 1
        ? 'Archived 1 session and 1 of its subagent sessions'
        : tr(`Archived 1 session and ${m} of its subagent sessions`)
      : m === 1
        ? tr(`Archived ${n} sessions and 1 of their subagent sessions`)
        : tr(`Archived ${n} sessions and ${m} of their subagent sessions`);

export const deletedText = (n: number, m: number) =>
  m === 0
    ? n === 1
      ? 'Deleted 1 session'
      : tr(`Deleted ${n} sessions`)
    : n === 1
      ? m === 1
        ? 'Deleted 1 session and 1 of its subagent sessions'
        : tr(`Deleted 1 session and ${m} of its subagent sessions`)
      : m === 1
        ? tr(`Deleted ${n} sessions and 1 of their subagent sessions`)
        : tr(`Deleted ${n} sessions and ${m} of their subagent sessions`);

export const snoozedText = (n: number, until: number) => (n === 1 ? tr(`Snoozed 1 session until ${whenLabel(until)}`) : tr(`Snoozed ${n} sessions until ${whenLabel(until)}`));

export const settledText = (n: number) => (n === 1 ? 'Settled 1 session' : tr(`Settled ${n} sessions`));

/** Moved to a folder or a project by name; with the subagent sessions that went with them. */
export const movedText = (n: number, m: number, name: string) =>
  m === 0
    ? n === 1
      ? tr(`Moved 1 session to ${name}`)
      : tr(`Moved ${n} sessions to ${name}`)
    : n === 1
      ? m === 1
        ? tr(`Moved 1 session and 1 of its subagent sessions to ${name}`)
        : tr(`Moved 1 session and ${m} of its subagent sessions to ${name}`)
      : m === 1
        ? tr(`Moved ${n} sessions and 1 of their subagent sessions to ${name}`)
        : tr(`Moved ${n} sessions and ${m} of their subagent sessions to ${name}`);

export const takenOutText = (n: number, what: 'folders' | 'project', m = 0) =>
  what === 'folders'
    ? n === 1
      ? 'Took 1 session out of its folder'
      : tr(`Took ${n} sessions out of their folders`)
    : m === 0
      ? n === 1
        ? 'Took 1 session out of its project'
        : tr(`Took ${n} sessions out of their project`)
      : n === 1
        ? tr(`Took 1 session and ${m} of its subagent sessions out of its project`)
        : tr(`Took ${n} sessions and ${m} of their subagent sessions out of their project`);

// ---- the actions -----------------------------------------------------------------------------------------------

const title = (key: string) => useSessions.getState().byKey[key]?.title ?? key;
/** Sessions of the list, by key, as they are now. */
const snapshot = (keys: string[]) => new Map(keys.flatMap((k) => (useSessions.getState().byKey[k] ? [[k, useSessions.getState().byKey[k]] as const] : [])));

/**
 * Calls the bulk route for `keys`, the list changed meanwhile by `c` (for the sessions the server then did not do, put
 * back). Resolves with the answer, or null when the call failed (the error is in a toast, the list as it was).
 */
async function call(keys: string[], body: Omit<BulkBody, 'keys'>, c?: Change): Promise<{ r: BulkResult; before: Map<string, SessionSummary> } | null> {
  const before = snapshot(keys);
  if (c) change(keys, c.apply);
  try {
    const r = await bulk({ keys, ...body });
    const left = keys.filter((k) => !r.done.includes(k));
    if (c) {
      putBack(left, c, before);
      // The subagent sessions that went with them (when the list has them) change too.
      change(r.also, c.apply);
    }
    return { r, before };
  } catch (e) {
    if (c) putBack(keys, c, before);
    toastError(e);
    return null;
  }
}

/** Undo for a call that went through: the same keys, the opposite action, then the list as it was. */
function undoer(run: () => Promise<unknown>): () => void {
  return () => void run().catch(toastError);
}

/** The picked sessions, or the first 500 of them (what the server takes at once). */
const picked = () => selectedKeys().slice(0, BULK_MAX);

export async function archiveSelected() {
  const keys = picked();
  const got = await call(keys, { action: 'archive' }, changes.archive);
  if (!got) return;
  const { r } = got;
  if (r.done.length) clearSelection();
  say(
    archivedText(r.done.length, r.also.length),
    r,
    title,
    undoer(async () => {
      const ks = [...r.done];
      change([...ks, ...r.also], changes.unarchive.apply);
      try {
        await bulk({ keys: ks, action: 'unarchive' });
      } catch (e) {
        change([...ks, ...r.also], changes.archive.apply);
        throw e;
      }
    }),
  );
}

export async function snoozeSelected(until: number) {
  const keys = picked();
  const c = changes.snooze(until);
  const got = await call(keys, { action: 'snooze', until }, c);
  if (!got) return;
  const { r, before } = got;
  if (r.done.length) clearSelection();
  say(
    snoozedText(r.done.length, until),
    r,
    title,
    undoer(async () => {
      change(r.done, changes.unsnooze.apply);
      try {
        await bulk({ keys: r.done, action: 'unsnooze' });
      } catch (e) {
        putBack(r.done, changes.unsnooze, before);
        throw e;
      }
    }),
  );
}

export async function settleSelected() {
  const keys = picked();
  const got = await call(keys, { action: 'settle' });
  if (!got) return;
  if (got.r.done.length) clearSelection();
  say(settledText(got.r.done.length), got.r, title);
}

/** Groups keys by what `by` says of each session (the session as it was before the change). */
function groupBy(keys: string[], before: Map<string, SessionSummary>, by: (s: SessionSummary | undefined) => string | null): Map<string | null, string[]> {
  const out = new Map<string | null, string[]>();
  for (const k of keys) {
    const g = by(before.get(k));
    out.set(g, [...(out.get(g) ?? []), k]);
  }
  return out;
}

/** Puts the sessions in a folder (null: out of their folders); a folder's own name is `name`. */
export async function folderSelected(folder: string | null, name: string, keys: string[] = picked()) {
  const c = changes.folder(folder);
  const got = await call(keys, { action: 'folder', folder }, c);
  if (!got) return;
  const { r, before } = got;
  if (r.done.length) clearSelection();
  say(
    folder === null ? takenOutText(r.done.length, 'folders') : movedText(r.done.length, 0, name),
    r,
    title,
    undoer(async () => {
      // Each back in the folder it was in: one call for each of those.
      const groups = groupBy(r.done, before, (s) => (s ? (sessionFolderId(s) ?? null) : null));
      putBack(r.done, c, before);
      const results = await Promise.allSettled([...groups].map(([f, ks]) => bulk({ keys: ks, action: 'folder', folder: f })));
      const bad = results.find((x): x is PromiseRejectedResult => x.status === 'rejected');
      if (bad) throw bad.reason;
    }),
  );
}

/** Moves the sessions to a project (null: to none); `name` is the project's. */
export async function projectSelected(space: string | null, name: string, keys: string[] = picked()) {
  const c = changes.project(space);
  const got = await call(keys, { action: 'project', space }, c);
  if (!got) return;
  const { r, before } = got;
  if (r.done.length) clearSelection();
  say(
    space === null ? takenOutText(r.done.length, 'project', r.also.length) : movedText(r.done.length, r.also.length, name),
    r,
    title,
    undoer(async () => {
      // Each back to the project it was in, then to the folder it was in there.
      const spaces = groupBy(r.done, before, (s) => (s ? (sessionSpaceId(s) ?? null) : null));
      putBack(r.done, c, before);
      for (const [sp, ks] of spaces) await bulk({ keys: ks, action: 'project', space: sp });
      const folders = groupBy(r.done, before, (s) => (s ? (sessionFolderId(s) ?? null) : null));
      folders.delete(null);
      for (const [f, ks] of folders) await bulk({ keys: ks, action: 'folder', folder: f });
    }),
  );
}

// ---- deleting ----------------------------------------------------------------------------------------------------

/** What the confirmation says: how many sessions go, and how many subagent sessions with them. */
export function deleteQuestion(n: number, m: number): { title: string; body: { first: string; kids?: string; last: string }; confirm: string } {
  return {
    title: n === 1 ? 'Delete 1 session?' : tr(`Delete ${n} sessions?`),
    body: {
      first: n === 1 ? 'Its transcript is removed from disk, so it disappears from the CLI and VS Code too.' : 'Their transcripts are removed from disk, so they disappear from the CLI and VS Code too.',
      kids: m === 0 ? undefined : m === 1 ? '1 subagent session under them is deleted too.' : tr(`${m} subagent sessions under them are deleted too.`),
      last: 'This cannot be undone.',
    },
    confirm: 'Delete',
  };
}

/**
 * Deletes the picked sessions after `ask` (the page's confirmation) said yes to what a dry run counted. They leave the list
 * at once; the ones the server leaves are listed again.
 */
export async function deleteSelected(ask: (q: ReturnType<typeof deleteQuestion>) => Promise<boolean>) {
  const keys = picked();
  let plan: BulkResult;
  try {
    plan = await bulk({ keys, action: 'delete', dryRun: true });
  } catch (e) {
    return toastError(e);
  }
  if (!plan.done.length) return say('', plan, title);
  if (!(await ask(deleteQuestion(plan.done.length, plan.also.length)))) return;
  const open = getRows().open;
  const going = [...plan.done, ...plan.also];
  // Off the list at once, and so is a stand-in of one started from the start page a moment ago (deleteSession does the same).
  for (const k of going) {
    const prev = useSessions.getState().byKey[k];
    markDeleted(k);
    forgetSession(k, prev);
  }
  let r: BulkResult;
  try {
    r = await bulk({ keys: plan.done, action: 'delete' });
  } catch (e) {
    unmarkDeleted(...going);
    return toastError(e);
  }
  // What the server left is listed again (the keys it did not delete).
  const kept = going.filter((k) => !r.done.includes(k) && !r.also.includes(k));
  if (kept.length) unmarkDeleted(...kept);
  if (r.done.length) clearSelection();
  if (open && (r.done.includes(open) || r.also.includes(open))) go('/');
  say(deletedText(r.done.length, r.also.length), r, title);
}
