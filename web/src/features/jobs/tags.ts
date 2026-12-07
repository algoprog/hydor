// Jobs search and filters, tag colors and the days of what finished. The tag filter uses the job's first tag.
import type { JobEntry, JobsList } from '@shared/jobs';
import { endedReason, kindLabel, progressText, slurmWords, stateWords, waitingWords } from './words';

/** The broad tags' own colours (shared/jobs.ts BROAD_TAGS), so the kinds of work keep theirs everywhere and no two of
 *  them share one; red is left to failures, and maintenance is quiet grey. */
const BROAD_TONES: Record<string, string> = {
  experiments: 'var(--viz-1)',
  'data-collection': 'var(--viz-2)',
  'data-processing': 'var(--viz-4)',
  development: 'var(--viz-7)',
  builds: 'var(--viz-5)',
  tests: 'var(--viz-3)',
  deployment: 'var(--viz-6)',
  analysis: 'var(--tag-cyan)',
  maintenance: 'var(--fg-3)',
};

/** A tag's colour, the same wherever it shows: a broad tag's own, else one of the charts' eight, picked by its name. */
export function tagTone(name: string): string {
  if (Object.hasOwn(BROAD_TONES, name)) return BROAD_TONES[name];
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return `var(--viz-${1 + ((h >>> 0) % 8)})`;
}

export const firstTag = (job: JobEntry): string | null => job.tags?.[0] ?? null;

/** The project a job belongs to: as the server says (its session's, else its folder's), else its session's. */
export const projectOf = (job: JobEntry): JobEntry['project'] => job.project ?? job.session?.project;

/** In the address, the jobs of no project (/jobs?project=none); a project's id never is this. */
export const NO_PROJECT = 'none';

export interface JobFilter {
  /** Only the jobs under this tag. */
  tag?: string;
  /** Only the jobs with no tag. */
  untagged?: boolean;
  /** Only the jobs of these projects (a project, with the projects it brings together when it is a group), or of none. */
  projects?: readonly string[] | typeof NO_PROJECT;
  /** Every word must occur somewhere in the job's searchable details. */
  query?: string;
}

export const filtering = (f: JobFilter): boolean => !!(f.tag || f.untagged || f.projects || f.query?.trim());

export function inProjects(job: JobEntry, projects: JobFilter['projects']): boolean {
  if (!projects) return true;
  const id = projectOf(job)?.id;
  return projects === NO_PROJECT ? !id : !!id && projects.includes(id);
}

export function matches(job: JobEntry, filter: JobFilter): boolean {
  if (!inProjects(job, filter.projects)) return false;
  if (filter.tag && firstTag(job) !== filter.tag) return false;
  if (!filter.tag && filter.untagged && firstTag(job) !== null) return false;
  const terms = filter.query?.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean) ?? [];
  if (!terms.length) return true;
  const fields = [
    job.id, job.name, job.command, job.cwd, job.slurm?.id, job.slurm?.host, job.slurm?.unreachable,
    job.session?.title, projectOf(job)?.name, ...(job.tags ?? []),
    job.kind, kindLabel(job.kind), job.exitUnknown ? undefined : job.state, stateWords(job),
    job.queue, job.waitingFor, waitingWords(job, job.after?.length ?? 0), slurmWords(job),
    job.lastLine, job.reason, endedReason(job), job.exitCode == null ? undefined : ['exit', 'code', job.exitCode].join(' '),
    progressText(job),
  ].filter((s): s is string => typeof s === 'string').map((s) => s.normalize('NFKC').toLowerCase());
  return terms.every((term) => fields.some((field) => field.includes(term)));
}

/** Subagents never say how long they take: the end of everything is told without them (as server/jobs does). */
const timed = (j: JobEntry) => j.kind !== 'subagent' && j.kind !== 'hydor-subagent';

/** When all of these should be done: nothing while one of them has no estimate still to come. */
function doneBy(jobs: JobEntry[], now: number): number | undefined {
  const ends = jobs.filter(timed).map((j) => j.estimate?.endsAt);
  return ends.length && ends.every((t): t is number => t !== undefined && t > now) ? Math.max(...(ends as number[])) : undefined;
}

/** The list with only the jobs the filter leaves, and the end of everything worked out again from those. */
export function filterList(list: JobsList, filter: JobFilter): JobsList {
  const keep = (jobs: JobEntry[] | undefined) => (jobs ?? []).filter((j) => matches(j, filter));
  const running = keep(list.running);
  const queued = keep(list.queued);
  return { ...list, running, queued, servers: keep(list.servers), ended: keep(list.ended), allDoneAt: doneBy([...running, ...queued], list.at) };
}

export interface TagCount {
  name: string;
  /** Running and queued. */
  atWork: number;
  /** All of its jobs in the list, servers and finished ones too. */
  total: number;
  /** When the last of its finished jobs ended; 0 when none has. */
  lastAt: number;
}

/** The chips: tags with work running or queued first (the most first), then the others, the one that ended last first. */
export function tagChips(list: JobsList): { tags: TagCount[]; untagged: { atWork: number; total: number } } {
  const by = new Map<string, TagCount>();
  const untagged = { atWork: 0, total: 0 };
  const count = (jobs: JobEntry[], atWork: boolean, ended: boolean) => {
    for (const j of jobs) {
      const name = firstTag(j);
      let c: { atWork: number; total: number } = untagged;
      if (name !== null) {
        let t = by.get(name);
        if (!t) by.set(name, (t = { name, atWork: 0, total: 0, lastAt: 0 }));
        if (ended) t.lastAt = Math.max(t.lastAt, j.endedAt ?? 0);
        c = t;
      }
      c.total++;
      if (atWork) c.atWork++;
    }
  };
  count(list.running, true, false);
  count(list.queued, true, false);
  count(list.servers ?? [], false, false);
  count(list.ended, false, true);
  const tags = [...by.values()].sort((a, b) => b.atWork - a.atWork || b.lastAt - a.lastAt || a.name.localeCompare(b.name));
  return { tags, untagged };
}

export interface ProjectCount {
  id: string;
  name: string;
  /** Running and queued. */
  atWork: number;
  /** All of its jobs in the list, servers and finished ones too. */
  total: number;
}

/** The projects the jobs belong to, for the project menu: those with work running or queued first (the most first), then
 *  by name; and how many jobs belong to none. */
export function projectCounts(list: JobsList): { projects: ProjectCount[]; none: { atWork: number; total: number } } {
  const by = new Map<string, ProjectCount>();
  const none = { atWork: 0, total: 0 };
  const count = (jobs: JobEntry[], atWork: boolean) => {
    for (const j of jobs) {
      const p = projectOf(j);
      let c: { atWork: number; total: number } = none;
      if (p) {
        let x = by.get(p.id);
        if (!x) by.set(p.id, (x = { id: p.id, name: p.name, atWork: 0, total: 0 }));
        c = x;
      }
      c.total++;
      if (atWork) c.atWork++;
    }
  };
  count(list.running, true);
  count(list.queued, true);
  count(list.servers ?? [], false);
  count(list.ended, false);
  const projects = [...by.values()].sort((a, b) => b.atWork - a.atWork || a.name.localeCompare(b.name));
  return { projects, none };
}

export interface ProjectJobGroup {
  project: JobEntry['project'];
  running: JobEntry[];
  queued: JobEntry[];
  servers: JobEntry[];
  ended: JobEntry[];
}

/** Group jobs for browsing by project, keeping each source list's order. Unassigned jobs form the final group. */
export function groupProjects(list: JobsList): ProjectJobGroup[] {
  const by = new Map<string, ProjectJobGroup>();
  let unassigned: ProjectJobGroup | undefined;
  const push = (jobs: JobEntry[], bucket: 'running' | 'queued' | 'servers' | 'ended') => {
    for (const job of jobs) {
      const project = projectOf(job);
      let group: ProjectJobGroup;
      if (project) {
        group = by.get(project.id)!;
        if (!group) {
          group = { project, running: [], queued: [], servers: [], ended: [] };
          by.set(project.id, group);
        }
      } else {
        group = unassigned ??= { project: undefined, running: [], queued: [], servers: [], ended: [] };
      }
      group[bucket].push(job);
    }
  };
  push(list.running, 'running');
  push(list.queued, 'queued');
  push(list.servers ?? [], 'servers');
  push(list.ended, 'ended');
  const lastEnded = (g: ProjectJobGroup) => Math.max(0, ...g.ended.map((j) => j.endedAt ?? 0));
  const groups = [...by.values()].sort((a, b) =>
    b.running.length - a.running.length || b.queued.length - a.queued.length || b.servers.length - a.servers.length ||
    lastEnded(b) - lastEnded(a) || (a.project?.name ?? '').localeCompare(b.project?.name ?? ''),
  );
  if (unassigned) groups.push(unassigned);
  return groups;
}

/** Midnight at the start of the day a time is in, here. */
export function startOfDay(t: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export interface JobDay {
  /** The day's midnight. */
  day: number;
  label: 'today' | 'yesterday' | 'date';
  jobs: JobEntry[];
}

/** Finished jobs (newest first) by the day they ended. */
export function byDay(ended: JobEntry[], now: number): JobDay[] {
  const today = startOfDay(now);
  // By the calendar, not by 24 hours: a day the clocks change is longer or shorter.
  const yesterday = startOfDay(today - 1);
  const days: JobDay[] = [];
  for (const job of ended) {
    const day = startOfDay(job.endedAt ?? job.startedAt ?? job.queuedAt ?? now);
    const last = days.at(-1);
    if (last?.day === day) last.jobs.push(job);
    else days.push({ day, label: day >= today ? 'today' : day === yesterday ? 'yesterday' : 'date', jobs: [job] });
  }
  return days;
}
