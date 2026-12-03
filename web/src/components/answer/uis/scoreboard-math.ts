// What the score keeper works out (people-scoreboard.tsx): a game's rounds of points, totals, who leads and by how much,
// when someone has won, and the steps taken, to undo them.

export interface Game {
  /** A row a round, a place a player: null for a score not yet entered. */
  rounds: (number | null)[][];
}

/** The game as the agent gave it: each player's scores so far, with `rounds` rounds at the least (one at the least). */
export function startGame(scores: (number | null)[][], rounds: number): Game {
  const n = Math.max(1, Math.min(200, Math.round(rounds) || 0), ...scores.map((s) => Math.min(200, s.length)));
  return { rounds: Array.from({ length: n }, (_, r) => scores.map((s) => s[r] ?? null)) };
}

/** A kept game made to fit the players there are now. */
export const fitGame = (g: Game, players: number): Game => ({ rounds: g.rounds.map((r) => Array.from({ length: players }, (_, p) => r[p] ?? null)) });

export function setScore(g: Game, round: number, player: number, value: number | null): Game {
  return { rounds: g.rounds.map((r, i) => (i === round ? r.map((v, p) => (p === player ? value : v)) : r)) };
}

/** Points added to a score (an empty one counting as nothing). */
export const addPoints = (g: Game, round: number, player: number, by: number) => setScore(g, round, player, round2((g.rounds[round]?.[player] ?? 0) + by));

export const addRound = (g: Game, players: number): Game => ({ rounds: [...g.rounds, Array.from({ length: players }, () => null)] });

const round2 = (v: number) => Math.round(v * 1000) / 1000;

export const totalsOf = (g: Game, players: number): number[] => Array.from({ length: players }, (_, p) => round2(g.rounds.reduce((t, r) => t + (r[p] ?? 0), 0)));

/** Has anyone scored yet? */
export const started = (g: Game) => g.rounds.some((r) => r.some((v) => v !== null));

/** Each player's place (equal totals share one) and how far behind the leader. */
export function standings(totals: number[], lowest: boolean): { rank: number; gap: number }[] {
  if (!totals.length) return [];
  const best = lowest ? Math.min(...totals) : Math.max(...totals);
  return totals.map((t) => ({ rank: 1 + totals.filter((u) => (lowest ? u < t : u > t)).length, gap: round2(Math.abs(t - best)) }));
}

/**
 * Whether the game is over, and who won (several when they are level). With a target: once someone's total reaches it
 * (where the lowest wins, as in hearts, once the round it happened in is complete). Without one: once a set number of
 * rounds is all filled in.
 */
export function outcome(g: Game, players: number, o: { target: number | null; lowest: boolean; length: number | null }): { over: boolean; winners: number[] } {
  const none = { over: false, winners: [] as number[] };
  if (players < 1 || !started(g)) return none;
  const totals = totalsOf(g, players);
  const full = (r: (number | null)[]) => Array.from({ length: players }, (_, p) => r[p]).every((v) => v !== null && v !== undefined);
  let over = false;
  if (o.target !== null) {
    over = totals.some((t) => t >= o.target!);
    if (over && o.lowest) over = g.rounds.every((r) => r.every((v) => v === null) || full(r));
  } else if (o.length !== null) over = g.rounds.length >= o.length && g.rounds.slice(0, o.length).every(full);
  if (!over) return none;
  const best = o.lowest ? Math.min(...totals) : Math.max(...totals);
  return { over, winners: totals.flatMap((t, i) => (t === best ? [i] : [])) };
}

export interface History {
  now: Game;
  past: Game[];
  /** What the last step changed: the same cell typed into again is one step. */
  last: string;
}

/** A step taken: the game before it kept to undo (at most 60), unless it goes on from the last one (`tag`). */
export function step(h: History, next: Game, tag = ''): History {
  if (JSON.stringify(next) === JSON.stringify(h.now)) return h;
  if (tag && tag === h.last) return { ...h, now: next };
  return { now: next, past: [...h.past, h.now].slice(-60), last: tag };
}

export const undo = (h: History): History => (h.past.length ? { now: h.past[h.past.length - 1], past: h.past.slice(0, -1), last: '' } : h);
