// What the team maker works out (people-teams.tsx): how many teams, and a random split of the names into them, even in
// size, balanced by skill when asked (a snake draft, ties and near-ties shuffled), keeping some together or apart.

export interface Member {
  name: string;
  skill: number | null;
}

export interface Rules {
  teams: number;
  balance: boolean;
  /** Groups of names kept on one team, and groups whose names go on different ones. */
  together: string[][];
  apart: string[][];
}

export interface Split {
  /** Each team's members, by their places in the list. */
  teams: number[][];
  /** What could not be kept: pairs on one team that should be apart. */
  broken: [number, number][];
}

/** A number from 0 up to 1. */
export type Rng = () => number;

/** How many teams: as asked; else enough that no team is larger than the size asked; else two. Never more than the people. */
export function teamCount(people: number, teams: number | null, size: number | null): number {
  const k = teams !== null && teams >= 1 ? Math.round(teams) : size !== null && size >= 1 ? Math.ceil(people / Math.round(size)) : 2;
  return Math.max(1, Math.min(k, Math.max(1, people), 50));
}

export function shuffled<T>(list: T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const key = (s: string) => s.trim().toLowerCase();

/** Pairs of places named by the rules. */
function pairsOf(groups: string[][], at: Map<string, number>): [number, number][] {
  return groups.flatMap((g) => {
    const ids = [...new Set(g.map((n) => at.get(key(n))).filter((i): i is number => i !== undefined))];
    return ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b] as [number, number]));
  });
}

/** Skills with those missing given the others' average. */
export function skillsOf(people: Member[]): number[] {
  const known = people.map((p) => p.skill).filter((s): s is number => s !== null);
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
  return people.map((p) => p.skill ?? avg);
}

/** The team a draft's turn goes to: 0, 1, …, k−1, then back k−1, …, 0, and again. */
export const snakeTurn = (turn: number, k: number) => (Math.floor(turn / k) % 2 ? k - 1 - (turn % k) : turn % k);

/** How uneven teams are in skill: the gap between the best and worst team's total, per player of the largest team. */
export function spreadOf(teams: number[][], skill: number[]): number {
  const size = Math.max(1, ...teams.map((t) => t.length));
  // A short-handed team is weighed as if its missing places were filled by an average player.
  const all = teams.flat();
  const avg = all.length ? all.reduce((a, i) => a + skill[i], 0) / all.length : 0;
  const totals = teams.map((t) => t.reduce((a, i) => a + skill[i], 0) + (size - t.length) * avg * 0.5);
  return (Math.max(...totals) - Math.min(...totals)) / size;
}

/** The same split, whatever the teams' order and the order within them. */
export const signature = (teams: number[][]) => teams.map((t) => [...t].sort((a, b) => a - b).join(',')).sort().join('|');

/**
 * A random split. Many drafts are made (larger groups first, then by skill with a little chance, so that near equals
 * change places) and one is picked at random among those that keep the most rules, are the most even in size and, when
 * balancing, about as even in skill as the best; not the one in `avoid` when there is another.
 */
export function makeTeams(people: Member[], rules: Rules, rng: Rng, avoid = ''): Split {
  const n = people.length;
  const k = Math.max(1, Math.min(rules.teams, Math.max(1, n)));
  if (!n) return { teams: Array.from({ length: k }, () => []), broken: [] };
  const at = new Map<string, number>();
  people.forEach((p, i) => !at.has(key(p.name)) && at.set(key(p.name), i));
  const root = people.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (const [a, b] of pairsOf(rules.together, at)) root[find(a)] = find(b);
  const blocks = new Map<number, number[]>();
  people.forEach((_, i) => blocks.set(find(i), [...(blocks.get(find(i)) ?? []), i]));
  const apart = pairsOf(rules.apart, at);
  const foes = people.map(() => new Set<number>());
  for (const [a, b] of apart) foes[a].add(b), foes[b].add(a);
  const skill = skillsOf(people);
  const balance = rules.balance && people.some((p) => p.skill !== null);
  const lo = Math.min(...skill);
  const range = Math.max(...skill) - lo;
  const cap = Math.ceil(n / k);

  const draft = (jitter: number): number[][] => {
    const teams: number[][] = Array.from({ length: k }, () => []);
    const order = shuffled([...blocks.values()], rng)
      .map((b) => ({ b, s: balance ? b.reduce((a, i) => a + skill[i], 0) / b.length + (rng() - 0.5) * jitter * range : 0 }))
      .sort((x, y) => y.b.length - x.b.length || y.s - x.s)
      .map((x) => x.b);
    // The order teams are offered a pick in: shuffled once, so that the first team is not always the strongest player's.
    const seats = shuffled(teams.map((_, i) => i), rng);
    let turn = 0;
    for (const block of order) {
      const next = seats[snakeTurn(turn, k)];
      const clash = (t: number) => block.reduce((c, i) => c + teams[t].filter((j) => foes[i].has(j)).length, 0);
      const over = (t: number) => Math.max(0, teams[t].length + block.length - cap);
      const total = (t: number) => teams[t].reduce((a, i) => a + skill[i], 0);
      const pick = seats
        .map((t) => ({ t, r: rng() }))
        .sort((a, b) => clash(a.t) - clash(b.t) || over(a.t) - over(b.t) || (balance ? Number(b.t === next) - Number(a.t === next) || teams[a.t].length - teams[b.t].length || total(a.t) - total(b.t) : teams[a.t].length - teams[b.t].length) || a.r - b.r)[0].t;
      teams[pick].push(...block);
      turn += block.length;
    }
    return teams;
  };
  const clashes = (teams: number[][]) => apart.filter(([a, b]) => teams.some((t) => t.includes(a) && t.includes(b)));
  const sizeCost = (teams: number[][]) => Math.max(...teams.map((t) => t.length)) - Math.min(...teams.map((t) => t.length));

  const found = new Map<string, { teams: number[][]; broken: number; size: number; spread: number }>();
  for (let tries = 0; tries < 400; tries++) {
    const teams = draft(tries % 4 === 0 ? 0 : tries % 4 === 3 ? 0.9 : 0.35);
    const sig = signature(teams);
    if (!found.has(sig)) found.set(sig, { teams, broken: clashes(teams).length, size: sizeCost(teams), spread: balance ? spreadOf(teams, skill) : 0 });
  }
  const all = [...found.entries()];
  const broken = Math.min(...all.map(([, v]) => v.broken));
  const kept = all.filter(([, v]) => v.broken === broken);
  const size = Math.min(...kept.map(([, v]) => v.size));
  const even = kept.filter(([, v]) => v.size === size);
  const best = Math.min(...even.map(([, v]) => v.spread));
  // About as even as the best: within a twentieth of the range of skill.
  let good = even.filter(([, v]) => v.spread <= best + range * 0.05 + 1e-9);
  // Only one split that good, and it is the one there is: the next best ones too, so that a new shuffle gives new teams.
  if (avoid && good.every(([s]) => s === avoid)) good = [...even].sort((a, b) => a[1].spread - b[1].spread).slice(0, 4);
  const others = good.filter(([s]) => s !== avoid);
  const list = others.length ? others : good;
  const chosen = list[Math.floor(rng() * list.length)][1];
  // Within a team, in the order the names were given; teams in a random order.
  const teams = shuffled(chosen.teams, rng).map((t) => [...t].sort((a, b) => a - b));
  return { teams, broken: clashes(teams) };
}
