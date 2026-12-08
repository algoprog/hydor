// Experiments built on one another, as the page lists and words them: the list nests each experiment's children under
// it (a child whose parent is not in the list stays at the top), and a gain over the parent is a signed number.

/** What the list needs of an experiment: its group, and the group it is built on. */
export interface Nestable {
  group: string;
  parent?: string;
}

/**
 * The experiments of a list, nested: `tops` are those shown at the top level, in the order given (an experiment whose
 * parent is not in the list is one, and so is one on a loop of parents, which cannot be made but is read safely), and
 * `kids` each experiment's children, in the order given too.
 */
export function nest<T extends Nestable>(list: T[]): { tops: T[]; kids: Map<string, T[]> } {
  const named = new Map(list.filter((e) => e.group).map((e) => [e.group, e]));
  // On a loop of parents: following them leads back.
  const loops = (e: T) => {
    const seen = new Set([e.group]);
    for (let p = e.parent; p && named.has(p); p = named.get(p)!.parent) {
      if (seen.has(p)) return true;
      seen.add(p);
    }
    return false;
  };
  const under = (e: T) => !!e.group && !!e.parent && e.parent !== e.group && named.has(e.parent) && !loops(e);
  const kids = new Map<string, T[]>();
  for (const e of list) {
    if (!under(e)) continue;
    const k = kids.get(e.parent!);
    if (k) k.push(e);
    else kids.set(e.parent!, [e]);
  }
  return { tops: list.filter((e) => !under(e)), kids };
}

/** An experiment with those built on it (and on them), each with how deep it is, the parent first. */
export function branch<T extends Nestable>(e: T, kids: Map<string, T[]>, max = 4): { e: T; depth: number }[] {
  const out: { e: T; depth: number }[] = [];
  const walk = (x: T, depth: number, path: Set<string>) => {
    out.push({ e: x, depth });
    for (const c of kids.get(x.group) ?? []) if (!path.has(c.group) && depth < max) walk(c, depth + 1, new Set([...path, c.group]));
  };
  walk(e, 0, new Set([e.group]));
  return out;
}

/** A difference with its sign, in the page's own number words: "+0.012", "-0.5". */
export function signed(diff: number, fmt: (v: number) => string): string {
  const s = fmt(Math.abs(diff));
  return diff > 0 ? `+${s}` : diff < 0 ? `-${s}` : s;
}
