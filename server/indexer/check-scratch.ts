// Transcripts of the agent checks' own sessions (shared/check-scratch.ts) are no sessions of the person using the app: the indexer
// does not list them, so the app never keeps a link to them or shows them, while the run is going or after.
import fs from 'node:fs';
import path from 'node:path';
import { isCheckScratchPath, isCheckScratchProjectDir } from '../../shared/check-scratch.ts';

/** Where a Codex rollout's working folder is written: in its first line, after its id. */
export function codexRolloutCwd(file: string): string | null {
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(8192);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    const head = buf.toString('utf8', 0, n).split('\n')[0];
    return /"cwd":"((?:[^"\\]|\\.)*)"/.exec(head)?.[1]?.replace(/\\(.)/g, '$1') ?? null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

const rollouts = new Map<string, boolean>();

/** A Codex rollout of a session that worked in a scratch folder of the checks (read once for each file). */
export function isCheckRollout(file: string): boolean {
  let v = rollouts.get(file);
  if (v === undefined) {
    const cwd = codexRolloutCwd(file);
    // Not decided while its first line is not written yet.
    if (cwd === null) return false;
    v = isCheckScratchPath(cwd);
    rollouts.set(file, v);
  }
  return v;
}

/**
 * An index row of a session of the checks: one that worked in a scratch folder of theirs, or whose Claude Code transcript is
 * in such a folder's project folder. Rows the app listed before it left these out are taken away (server/indexer/worker.ts).
 */
export const isCheckRow = (r: { path: string; cwd?: string | null }): boolean => isCheckScratchPath(r.cwd) || isCheckScratchProjectDir(path.basename(path.dirname(r.path)));

/** This app's own data is inside a scratch folder of the checks: it is the scratch app, which reads what its programs write. */
export const ownsCheckScratch = (dbPath: string): boolean => isCheckScratchPath(dbPath);

export { isCheckScratchProjectDir };
