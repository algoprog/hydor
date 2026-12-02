// Another project's memory, for an agent that works in it from a session of its own project: a session that starts in one
// repository and runs a command in another (`cd ../other && npm test`, `git -C ../other commit`) or edits a file there has
// not been given that project's notes, which went only to sessions started in it. The first time it does, it is given that
// project's profile and the rules the user stated about it (basis user, type rule or pitfall), once, within a small budget;
// the project's command and tool triggers apply there from the first call (triggers.ts firings). Nothing but SQL: the
// answer to a call stays a few milliseconds.
import path from 'node:path';
import type { DB } from '../db.ts';
import { isGroup } from '../../shared/spaces.ts';
import { allSpaces } from '../spaces/index.ts';
import { checkoutOf, givenRefs, noteRef, recordGiven } from './given.ts';
import { entries, markGiven, repoRoot } from './store.ts';
import { segmentsWithFolders, type Act } from './triggers.ts';

/** What another project's first touch may bring: its stated rules at most, and characters with its profile. */
export const otherTuning = { maxRules: 3, maxChars: 800 };

/** A project's introduction was given to a session (`o:<project folder>`). */
export const introRef = (project: string) => `o:${project}`;

/**
 * The projects (repositories) a command runs in other than the session's own: the folder it starts in and every folder a
 * `cd` or `git -C` before a segment moves to. Tool calls have no folder of their own: none.
 */
export function actProjects(act: Act, own: string | null): string[] {
  if (!act.command) return [];
  const out = new Set<string>();
  const add = (folder: string | null | undefined) => {
    if (!folder) return;
    const r = repoRoot(folder);
    if (r && r !== own) out.add(r);
  };
  try {
    const start = act.cwd ?? null;
    add(start);
    for (const seg of segmentsWithFolders(act.command, start)) if (seg.cwd !== start) add(seg.cwd);
  } catch {
    // A command that does not read: no other project.
  }
  return [...out];
}

/**
 * Whether a project keeps its memory to itself (Space.memoryShared false, see across.ts): then no other project's session is
 * given anything of it, nor are its rules applied there. The project is the space whose folder is in that repository.
 */
export function memoryShut(db: DB, root: string): boolean {
  try {
    return allSpaces(db).some((sp) => !isGroup(sp) && sp.memoryShared === false && !!sp.folder && repoRoot(sp.folder) === root);
  } catch {
    return false;
  }
}

/** The projects among these that agents of another project may read from: not those that keep themselves to themselves. */
export const openProjects = (db: DB, roots: string[]): string[] => roots.filter((r) => !memoryShut(db, r));

/** The project a file belongs to (its checkout's project, a worktree's main repository), or null outside git. */
export function projectOfFile(file: string): string | null {
  const top = checkoutOf(path.resolve(file));
  return top ? repoRoot(top) : null;
}

/** A line cut to fit `room`, its number kept; null when even 120 characters of it do not fit. */
function fit(prefix: string, text: string, id: number, room: number): string | null {
  const t = text.replace(/\s+/g, ' ');
  const tail = ` [#${id}]`;
  const full = `${prefix}${t}${tail}`;
  if (full.length + 1 <= room) return full;
  const keep = room - prefix.length - tail.length - 2;
  return keep < 120 ? null : `${prefix}${t.slice(0, keep).trimEnd()}…${tail}`;
}

/**
 * What a session is given of a project that is not its own, once: its profile and the rules and pitfalls the user stated,
 * the most used first, at most `otherTuning.maxRules` of them and `maxChars` characters in all, not those it was given
 * already. Records what it gives (and that the project was looked at: it is not looked at again this session).
 */
export function projectIntro(db: DB, o: { key: string; project: string; now?: number; mark?: boolean }): { text: string; ids: number[] } | null {
  const now = o.now ?? Date.now();
  const refs = givenRefs(db, o.key);
  if (refs.has(introRef(o.project))) return null;
  // A project that keeps itself to itself gives nothing to another project's session.
  if (memoryShut(db, o.project)) return null;
  const head = `From memory, about the project ${path.basename(o.project)} (not this session’s own project):`;
  let room = otherTuning.maxChars - head.length - 1;
  const lines: string[] = [];
  const ids: number[] = [];
  const profile = entries(db, { scope: 'repo', scopeKey: o.project, kinds: ['profile'], live: now, limit: 1 })[0];
  if (profile && !refs.has(noteRef(profile.id))) {
    const l = fit('Profile: ', profile.text, profile.id, Math.min(room, Math.floor(otherTuning.maxChars / 2)));
    if (l) (lines.push(l), ids.push(profile.id), (room -= l.length + 1));
  }
  const rules = entries(db, { scope: 'repo', scopeKey: o.project, kinds: ['note'], live: now, limit: 400 })
    .filter((e) => e.basis === 'user' && (e.type === 'rule' || e.type === 'pitfall') && !refs.has(noteRef(e.id)))
    .sort((a, b) => b.uses - a.uses || b.updatedAt - a.updatedAt || b.id - a.id);
  for (const e of rules) {
    if (ids.length - (profile && ids.includes(profile.id) ? 1 : 0) >= otherTuning.maxRules) break;
    const l = fit('- ', e.text, e.id, room);
    if (!l) continue;
    lines.push(l);
    ids.push(e.id);
    room -= l.length + 1;
  }
  recordGiven(db, o.key, [introRef(o.project), ...ids.map(noteRef)], now);
  if (!ids.length) return null;
  if (o.mark !== false) markGiven(db, ids, now);
  return { text: [head, ...lines].join('\n'), ids };
}

/** The introductions of several projects (each looked at once), as one text; null when nothing is new. */
export function projectIntros(db: DB, o: { key: string; projects: string[]; now?: number; mark?: boolean }): { text: string; ids: number[] } | null {
  const parts: string[] = [];
  const ids: number[] = [];
  for (const project of o.projects.slice(0, 3)) {
    const r = projectIntro(db, { key: o.key, project, now: o.now, mark: o.mark });
    if (!r) continue;
    parts.push(r.text);
    ids.push(...r.ids);
  }
  return parts.length ? { text: parts.join('\n\n'), ids } : null;
}
