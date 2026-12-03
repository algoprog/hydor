// What the git-graph UI (code-git-graph.tsx) works out itself: from commits with their parents, the order they are drawn
// in (children above parents), the lane each sits in, the lines between them, and what a step of a command changed. No
// React here, so it is tested as it is (git-layout-test.ts).

export interface CommitIn {
  id: string;
  parents: string[];
}

export interface Edge {
  /** The child and its parent, by row. */
  from: number;
  to: number;
  /** The lane the line runs down in; it bends there from the child's lane at the start, and into the parent's lane at the end. */
  lane: number;
  /** The child's and the parent's lanes. */
  fromLane: number;
  toLane: number;
  /** A second or later parent: a merge. */
  merge: boolean;
}

export interface Layout {
  /** The commits' indexes into the input, in the order drawn (top to bottom). */
  order: number[];
  /** By row. */
  lanes: number[];
  edges: Edge[];
  laneCount: number;
}

/** The index of the commit a parent's name means: the whole id, or a short one that starts the other (four letters at least). */
export function resolve(ids: string[], name: string): number {
  const exact = ids.indexOf(name);
  if (exact >= 0) return exact;
  if (name.length < 4) return -1;
  return ids.findIndex((id) => id.length >= 4 && (id.startsWith(name) || name.startsWith(id)));
}

/**
 * The commits in an order where every commit comes before its parents, keeping the order given where it already is one
 * (newest first). Commits that are each other's ancestors in a loop come last in the order given.
 */
export function topoOrder(commits: CommitIn[]): number[] {
  const ids = commits.map((c) => c.id);
  const parents = commits.map((c) => c.parents.map((p) => resolve(ids, p)).filter((p) => p >= 0));
  const waiting = commits.map(() => 0);
  parents.forEach((ps) => new Set(ps).forEach((p) => waiting[p]++));
  const done = new Set<number>();
  const out: number[] = [];
  while (out.length < commits.length) {
    let next = commits.findIndex((_, i) => !done.has(i) && waiting[i] === 0);
    if (next < 0) next = commits.findIndex((_, i) => !done.has(i));
    done.add(next);
    out.push(next);
    new Set(parents[next]).forEach((p) => waiting[p]--);
  }
  return out;
}

/**
 * Lays commits out in lanes, as gitk does: each lane waits for the commit its line leads to; a commit takes the leftmost
 * lane waiting for it (the others end there: branches that meet), else the first free lane (a branch tip); its first
 * parent keeps its lane, each other parent takes the lane already waiting for it or a new one.
 */
export function layoutCommits(commits: CommitIn[]): Layout {
  const ids = commits.map((c) => c.id);
  const order = topoOrder(commits);
  const rowOf = new Map<number, number>();
  order.forEach((ci, r) => rowOf.set(ci, r));
  const lanes: number[] = [];
  const waiting: (number | null)[] = [];
  const edges: Edge[] = [];
  const open: { child: number; parent: number; lane: number; merge: boolean; fromLane: number }[] = [];
  const free = () => {
    const i = waiting.findIndex((w) => w === null);
    if (i >= 0) return i;
    waiting.push(null);
    return waiting.length - 1;
  };
  order.forEach((ci, r) => {
    const mine = waiting.map((w, i) => (w === ci ? i : -1)).filter((i) => i >= 0);
    const lane = mine.length ? mine[0] : free();
    lanes.push(lane);
    for (const o of mine.slice(1)) waiting[o] = null;
    waiting[lane] = null;
    // The lines that were running to this commit end here.
    for (const o of open.filter((x) => x.parent === ci)) edges.push({ from: rowOf.get(o.child)!, to: r, lane: o.lane, fromLane: o.fromLane, toLane: lane, merge: o.merge });
    for (let k = open.length - 1; k >= 0; k--) if (open[k].parent === ci) open.splice(k, 1);
    const ps = commits[ci].parents.map((p) => resolve(ids, p)).filter((p, i, a) => p >= 0 && a.indexOf(p) === i);
    ps.forEach((p, k) => {
      if (k === 0) {
        waiting[lane] = p;
        open.push({ child: ci, parent: p, lane, merge: false, fromLane: lane });
      } else {
        let w = waiting.indexOf(p);
        if (w < 0) {
          w = free();
          waiting[w] = p;
        }
        open.push({ child: ci, parent: p, lane: w, merge: true, fromLane: lane });
      }
    });
  });
  return { order, lanes, edges, laneCount: Math.max(1, waiting.length, ...lanes.map((l) => l + 1)) };
}

export interface StepCommit {
  id: string;
  parents: string[];
  labels: string[];
}

export interface StepDiff {
  /** Commits not in the step before. */
  added: Set<string>;
  /** "id\u0000label" for a branch or tag that is on another commit than before (or new). */
  moved: Set<string>;
  /** Commits that were in the step before and are not now. */
  removed: string[];
}

/** What a step changed against the one before: new commits, labels that moved, commits gone. */
export function diffSteps(prev: StepCommit[], next: StepCommit[]): StepDiff {
  const before = new Set(prev.map((c) => c.id));
  const now = new Set(next.map((c) => c.id));
  const where = new Map<string, string>();
  prev.forEach((c) => c.labels.forEach((l) => where.set(l, c.id)));
  const moved = new Set<string>();
  next.forEach((c) => c.labels.forEach((l) => where.get(l) !== c.id && moved.add(`${c.id}\u0000${l}`)));
  return { added: new Set(next.filter((c) => !before.has(c.id)).map((c) => c.id)), moved, removed: prev.filter((c) => !now.has(c.id)).map((c) => c.id) };
}
