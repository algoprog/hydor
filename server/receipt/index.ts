// What a turn left, kept when it ends: the files it changed, the checks it ran (read from their output, shared/checks.ts)
// and where its changes stand in git. The sidebar's "Done" line and the row under the turn's reply tell it, at no
// cost in tokens. Git is asked only about the files the turn changed (other sessions may work in the same repository),
// with a short time limit, and a failed question leaves its part out.
import fs from 'node:fs/promises';
import path from 'node:path';
import { filesOf } from '../../shared/ending.ts';
import { checkLite, turnChecks } from '../../shared/receipt.ts';
import type { Agent, TimelineItem, TurnReceipt } from '../../shared/types.ts';
import type { DB } from '../db.ts';
import { git } from '../git.ts';
import { opensTurn } from '../opinion/turns.ts';

const GIT_LIMIT_MS = 3000;
/** Most files named to `git status` in one command. */
const MAX_PATHS = 300;

/** The items of a session's latest turn: from the message that opened it. */
export function lastTurn(items: TimelineItem[]): TimelineItem[] {
  for (let i = items.length - 1; i >= 0; i--) if (opensTurn(items[i])) return items.slice(i);
  return items;
}

/** A command that makes a commit by `git commit` (with options before it: `git -C dir commit`). */
const COMMIT = /\bgit\b(?:\s+-C\s+\S+|\s+-c\s+\S+|\s+--?[\w-]+(?:=\S+)?)*\s+commit\b/;

/** Whether the turn ran `git commit`. */
export const ranCommit = (turn: TimelineItem[]) => turn.some((it) => it.kind === 'tool' && it.tool.category === 'command' && COMMIT.test(it.tool.title));

/** The part of the receipt that needs no git: files and checks, from the turn's items. */
export function receiptOf(turn: TimelineItem[], at: number): { receipt: TurnReceipt; files: string[] } {
  const f = filesOf(turn);
  const { checks, stale } = turnChecks(turn);
  const receipt: TurnReceipt = { at, made: f.made.length, changed: f.changed.length, checks: checks.map(checkLite) };
  if (stale) receipt.stale = true;
  return { receipt, files: [...f.made, ...f.changed] };
}

/** The first line of git's answer as a whole number, undefined when it failed. */
async function count(cwd: string, args: string[]): Promise<number | undefined> {
  const r = await git(cwd, args, GIT_LIMIT_MS);
  const n = Number(r.out.trim());
  return r.ok && Number.isInteger(n) ? n : undefined;
}

/** The commit a folder's HEAD is at (taken when a turn begins), undefined outside a git work tree or on any failure. */
export async function headOf(cwd: string): Promise<string | undefined> {
  try {
    const r = await git(cwd, ['rev-parse', '--verify', '-q', 'HEAD'], GIT_LIMIT_MS);
    const h = r.out.trim();
    return r.ok && /^[0-9a-f]{7,64}$/.test(h) ? h : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Where the turn's changes stand in git: how many of `files` git still shows as changed, the commits made since `head`
 * (the commit the turn began at; else those dated since `since`), and whether HEAD is on its upstream. Undefined when
 * `cwd` is no git work tree, or the turn neither changed a file in it nor ran `git commit`.
 */
export async function gitReceipt(cwd: string, files: string[], o: { head?: string; since: number; committed: boolean }): Promise<TurnReceipt['git'] | undefined> {
  try {
    const top = await git(cwd, ['rev-parse', '--show-toplevel'], GIT_LIMIT_MS);
    if (!top.ok || !top.out.trim()) return undefined;
    // The files as git writes them (a folder reached by a symlink is spelled by its real path), those inside the repository.
    const realCwd = await fs.realpath(cwd).catch(() => cwd);
    const inside = files
      .map((f) => path.resolve(realCwd, path.relative(cwd, path.resolve(cwd, f))))
      .filter((f) => f === top.out.trim() || f.startsWith(top.out.trim() + path.sep));
    const names = inside.slice(0, MAX_PATHS);
    if (!names.length && !o.committed) return undefined;
    let uncommitted = 0;
    if (names.length) {
      const st = await git(cwd, ['status', '--porcelain', '--', ...names], GIT_LIMIT_MS);
      // A failed question says nothing about it: it must not read as "committed".
      if (!st.ok) return undefined;
      uncommitted = st.out.split('\n').filter((l) => l.trim()).length;
    }
    const commits = o.head ? await count(cwd, ['rev-list', '--count', `${o.head}..HEAD`]) : await count(cwd, ['rev-list', '--count', `--since=${Math.floor(o.since / 1000)}`, 'HEAD']);
    const ahead = await count(cwd, ['rev-list', '--count', '@{u}..HEAD']);
    const out: NonNullable<TurnReceipt['git']> = { uncommitted, commits: commits ?? 0 };
    if (ahead !== undefined) out.pushed = ahead === 0;
    return out;
  } catch {
    return undefined;
  }
}

/** Keeps a session's receipt (its latest turn's). */
export function recordReceipt(db: DB, key: string, agent: Agent, r: TurnReceipt) {
  db.prepare(
    `insert into app_sessions (key, agent, receipt, created_at, updated_at) values (?, ?, ?, ?, ?)
     on conflict(key) do update set receipt = excluded.receipt`,
  ).run(key, agent, JSON.stringify(r), r.at, r.at);
}

/** A kept receipt, read; undefined when there is none or it does not read. */
export function parseReceipt(s: string | null | undefined): TurnReceipt | undefined {
  if (!s) return undefined;
  try {
    const r = JSON.parse(s) as TurnReceipt;
    return r && typeof r.at === 'number' && Array.isArray(r.checks) ? r : undefined;
  } catch {
    return undefined;
  }
}
