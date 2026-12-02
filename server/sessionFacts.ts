// What the stats and the projects' work need of every session, the ones whose transcript is gone (deleted, or cleaned
// up as inactive: the `retired` table) too: its folder and its model (a session that changed models has its latest).
// A module of its own, so that server/stats.ts and server/spaces/activity.ts share it without importing each other.
import type { DB } from './db.ts';

/** Each session's folder and model, by its key. */
export function sessionFacts(db: DB): { cwdOf: Map<string, string>; modelOf: Map<string, string> } {
  const cwdOf = new Map<string, string>();
  const modelOf = new Map<string, string>();
  for (const table of ['retired', 'sessions']) {
    for (const r of db.prepare(`select key, cwd, model from ${table}`).all() as { key: string; cwd: string | null; model: string | null }[]) {
      if (r.cwd) cwdOf.set(r.key, r.cwd);
      // Each session's model prices its tokens (a session that changed models is priced at its latest one).
      if (r.model) modelOf.set(r.key, r.model);
    }
  }
  return { cwdOf, modelOf };
}
