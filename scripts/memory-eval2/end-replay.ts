// E2, the end of a task: every turn end of the sessions replayed through the build's own end-of-task code.
//   node end-replay.js --label E2-end --db /tmp/memory-eval2/store-e2.db [--sets dev,test,extra] [--stops final|all] [--guard]
// The store is the leaner one (store-steps.js --steps backfill: notes with the end items the trigger backfill proposed), as it is
// now: the question is what the rules would have said at those turn ends. `turns.js` made OUT/turns.jsonl from the transcripts.
// For each turn (and, with --stops all, each stop inside it) the build's `endFirings` is called with the turn's facts and
// `endReminder` makes the text, as `endCheck` does. Two readings of the store: `now` (every note it has) and `then` (only
// the notes that existed at that time, from notes.json): a note made after a turn could not have been given at its end.
//
// What the transcripts cannot say is what `git status` showed. `uncommitted` is approximated from the turn: a file the turn
// edited that lies in a git repository (its nearest .git, or a removed worktree's folder) and is not ignored counts as
// uncommitted unless a `git commit` that ran in the same repository came after its last edit in the turn (any commit there
// counts, whatever it staged). Edits to files outside a repository never count; a file whose repository is gone is judged by
// its path (node_modules, dist, logs and caches are ignored).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { endFirings, endPlaces, endReminder, etaProbe, noteRaised, type EndFiring, type TurnFacts, type Uncommitted } from '../../server/memory/end.ts';
import { checkoutOf } from '../../server/memory/given.ts';
import { segmentsWithFolders } from '../../server/memory/triggers.ts';
import { OUT, DB_BASE, aliveAt, readJsonl, writeJson, type SessionRec } from './common.ts';
import type { Stop, Turn, TurnAct } from './turns.ts';
import { loadNotes, loadSessions } from './world.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};

// ---- the approximation of `git status` --------------------------------------------------------------------------------

export const STANDIN = 900000;
const HOME = os.homedir();
const IGNORED_BY_PATH = /(^|\/)(node_modules|dist|build|\.cache|\.next|__pycache__|\.venv|coverage)(\/|$)|\.(log|pyc|tmp)$/;
const ignoredCache = new Map<string, boolean>();

/** The repository a path belongs to: its nearest checkout, a removed worktree's folder, or the session's own repository. */
export function repoOf(p: string, own: string): string | null {
  const top = checkoutOf(p);
  if (top && top !== HOME && top !== '/') return top;
  const wt = /^(.*\/\.web-agent\/worktrees\/[^/]+\/[^/]+)(?:\/|$)/.exec(p);
  if (wt) return wt[1];
  if (p === own || p.startsWith(`${own}/`)) return own;
  return null;
}

function ignored(file: string, repo: string): boolean {
  const k = `${repo}\u0000${file}`;
  const have = ignoredCache.get(k);
  if (have !== undefined) return have;
  let r: boolean;
  if (fs.existsSync(path.join(repo, '.git'))) {
    try {
      execFileSync('git', ['-C', repo, 'check-ignore', '-q', '--', path.relative(repo, file)], { stdio: 'ignore', timeout: 3000 });
      r = true;
    } catch {
      r = IGNORED_BY_PATH.test(path.relative(repo, file));
    }
  } else r = IGNORED_BY_PATH.test(path.relative(repo, file));
  ignoredCache.set(k, r);
  return r;
}

/** The repositories where a `git commit` ran in these acts: [order, repository]. */
export function commitsOf(acts: TurnAct[], own: string): { at: number; repo: string | null }[] {
  const out: { at: number; repo: string | null }[] = [];
  for (const a of acts) {
    if (!a.command) continue;
    let segs: ReturnType<typeof segmentsWithFolders> = [];
    try {
      segs = segmentsWithFolders(a.command, a.cwd, HOME);
    } catch {}
    for (const s of segs) {
      const w = s.words;
      let k = 0;
      while (k < w.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(w[k])) k++;
      if ((w[k] ?? '').replace(/^.*\//, '') !== 'git') continue;
      let j = k + 1;
      while (j < w.length) {
        if (w[j] === '-C' || w[j] === '-c') j += 2;
        else if (w[j].startsWith('-')) j++;
        else break;
      }
      if (w[j] === 'commit' && !w.includes('--dry-run')) out.push({ at: a.at, repo: s.cwd ? repoOf(s.cwd, own) : null });
    }
  }
  return out;
}

/** `git status` as the turn leaves it, approximated (see the header). At most five repositories, as the app looks at. */
export function approxUncommitted(acts: TurnAct[], own: string, maxRepos = 5): Uncommitted[] {
  const last = new Map<string, number>();
  for (const a of acts) if (a.edit) last.set(a.edit, a.at);
  const commits = commitsOf(acts, own);
  const byRepo = new Map<string, string[]>();
  for (const [f, at] of last) {
    if (/(^|\/)\.git\//.test(f)) continue;
    const repo = repoOf(f, own);
    if (!repo || ignored(f, repo)) continue;
    if (commits.some((c) => c.at > at && c.repo === repo)) continue;
    if (!byRepo.has(repo) && byRepo.size >= maxRepos) continue;
    byRepo.set(repo, [...(byRepo.get(repo) ?? []), f]);
  }
  return [...byRepo].map(([repo, files]) => ({ repo, files }));
}

// ---- the replay -------------------------------------------------------------------------------------------------------

export const factsOf = (t: Turn, upto: number, reply: string, wait?: Stop['wait']): TurnFacts => {
  const acts = t.acts.filter((a) => a.at < upto).map((a) => ({ at: a.at, ...(a.command ? { command: a.command } : {}), ...(a.tool ? { tool: a.tool } : {}), ...(a.edit ? { edit: a.edit } : {}), cwd: a.cwd }));
  return { turn: `${t.label}:${t.n}`, acts, edited: [...new Set(acts.flatMap((a) => (a.edit ? [a.edit] : [])))], reply, cwd: t.cwd, waiting: wait === 'asks' || wait === 'background' ? wait : null };
};

/** The approximation on synthetic turns: `end-replay.js --selftest`. */
function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'e2-self-'));
  fs.mkdirSync(path.join(tmp, 'repo/.git'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'repo/dist'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'repo/.gitignore'), 'dist/\n');
  const r = path.join(tmp, 'repo');
  const edit = (at: number, f: string): TurnAct => ({ at, edit: path.join(r, f), cwd: r });
  const cmd = (at: number, command: string, cwd = r): TurnAct => ({ at, command, cwd });
  const files = (acts: TurnAct[]) => approxUncommitted(acts, r).flatMap((u) => u.files.map((f) => path.relative(r, f))).sort();
  const cases: [string, TurnAct[], string[]][] = [
    ['edit only', [edit(0, 'a.ts')], ['a.ts']],
    ['edit then commit', [edit(0, 'a.ts'), cmd(1, 'git add -A && git commit -m x')], []],
    ['commit then edit', [cmd(0, 'git commit -m x'), edit(1, 'a.ts')], ['a.ts']],
    ['commit in the repo by cd', [edit(0, 'a.ts'), cmd(1, `cd ${r} && git commit -am x`, '/')], []],
    ['commit with -C', [edit(0, 'a.ts'), cmd(1, `git -C ${r} commit -m x`, '/')], []],
    ['dry run does not count', [edit(0, 'a.ts'), cmd(1, 'git commit --dry-run')], ['a.ts']],
    ['git log is not a commit', [edit(0, 'a.ts'), cmd(1, 'git log --oneline')], ['a.ts']],
    ['commit elsewhere', [edit(0, 'a.ts'), cmd(1, 'git commit -m x', tmp)], ['a.ts']],
    ['outside a repository', [{ at: 0, edit: '/tmp/e2-self-elsewhere.txt', cwd: r }], []],
  ];
  let bad = 0;
  for (const [name, acts, want] of cases) {
    const got = files(acts);
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${JSON.stringify(got)}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
}
if (process.argv.includes('--selftest')) selftest();

if (process.argv[1] && /end-replay\.(js|ts)$/.test(process.argv[1])) {
  const label = arg('label');
  if (!label) throw new Error('--label NAME is needed');
  const src = arg('db', DB_BASE) as string;
  const sets = (arg('sets', 'dev,test,extra') as string).split(',');
  const mode = arg('stops', 'final') as 'final' | 'all';
  const dir = path.join(OUT, 'runs', label);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'end.db');
  fs.copyFileSync(src, file);
  const db = new Database(file) as any;
  db.pragma('journal_mode = MEMORY');
  const notes = new Map(loadNotes().map((n) => [n.id, n]));
  const sessions = new Map(loadSessions(sets).map((s) => [s.label, s] as [string, SessionRec]));
  const turns = readJsonl<Turn>(path.join(OUT, 'turns.jsonl')).filter((t) => sets.includes(t.set) && sessions.has(t.label));
  const triggers = db.prepare("select count(*) as n from memory_triggers where kind = 'end'").get() as { n: number };
  console.log(`${turns.length} turns, ${triggers.n} end items in the store`);
  const rows: unknown[] = [];
  /** Every stop checked (what the turn did, whether or not a note fired): the denominators of the report. */
  const checked: unknown[] = [];
  let stopsChecked = 0;
  let guarded = 0;
  const guard = process.argv.includes('--guard');
  for (const t of turns) {
    const s = sessions.get(t.label)!;
    const stops = mode === 'all' ? t.stops : t.stops.filter((x) => x.final);
    // The reading of the store (every note it has, or the notes of that time) is a key of its own for "once a turn".
    for (const view of ['now', 'then'] as const) {
      const key = `${s.key}|${view}`;
      for (const [si, st] of stops.entries()) {
        // With --guard the app's check is skipped while the session is still at work or waiting for the user (the stop's `wait`, turns.ts):
        // nothing is looked at or raised there, so an obligation not told then comes at a later stop of the turn.
        if (guard && st.wait) {
          if (view === 'now') guarded++;
          continue;
        }
        const facts = factsOf(t, st.upto, st.reply, st.wait);
        const unc = approxUncommitted(facts.acts, s.repo);
        const places = endPlaces({ cwd: s.repo, key: s.key, facts });
        let firings: EndFiring[] = await endFirings(db, { key, places, facts, uncommitted: unc, project: s.repo, now: st.ts });
        // Ids from 900000 are the stand-in notes of the probes run (add-standins.sh): always there.
        if (view === 'then') firings = firings.filter((f) => f.entry.id >= STANDIN || (!!notes.get(f.entry.id) && aliveAt(notes.get(f.entry.id)!, st.ts)));
        if (view === 'now') {
          stopsChecked++;
          checked.push({ label: t.label, set: t.set, n: t.n, stop: si, at: t.stops.indexOf(st), final: st.final, wait: st.wait ?? null, ts: st.ts, acts: facts.acts.length, edited: facts.edited.length, uncommitted: unc.reduce((n, u) => n + u.files.length, 0), commits: commitsOf(facts.acts, s.repo).length, replyChars: facts.reply.length, eta: etaProbe(facts.reply)?.clock ?? null });
        }
        if (!firings.length) continue;
        const r = endReminder(firings);
        if (!r) continue;
        noteRaised(key, facts.turn, r.obligations);
        rows.push({
          label: t.label,
          set: t.set,
          n: t.n,
          stop: si,
          // The stop's place among all of the turn's stops (`stop` is its place among those checked: with --stops final always 0).
          at: t.stops.indexOf(st),
          stops: stops.length,
          final: st.final,
          wait: st.wait ?? null,
          ts: st.ts,
          view,
          ids: r.ids,
          open: firings.filter((f) => r.ids.includes(f.entry.id)).map((f) => ({ id: f.entry.id, when: `${f.trigger.kind === 'end' ? 'end:' : ''}${f.trigger.pattern}${f.trigger.here ? ' @project' : ''}`, open: f.open })),
          chars: r.text.length,
          text: r.text,
          uncommittedFiles: unc.reduce((n, u) => n + u.files.length, 0),
        });
      }
    }
  }
  fs.writeFileSync(path.join(dir, 'stops.jsonl'), checked.map((r) => JSON.stringify(r)).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'firings.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
  writeJson(path.join(dir, 'meta.json'), { label, db: src, sets, stops: mode, guard, guarded, turns: turns.length, stopsChecked, endItems: triggers.n, firings: rows.length, when: new Date().toISOString() });
  console.log(JSON.stringify({ label, turns: turns.length, stopsChecked, firings: rows.length }));
  db.close();
  fs.rmSync(file, { force: true });
  process.exit(0);
}
