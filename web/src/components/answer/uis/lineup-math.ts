// Where a lineup's players stand (people-lineup.tsx): a formation read, each sport's places, the players put in them,
// a short name for under a player's marker, and markers kept from covering one another.
//
// Places are in the team's own terms: x from 0 (its left, looking up the pitch) to 100 (its right), y from 0 (its own
// goal line) to 100 (as far forward as it goes).

export type Sport = 'football' | 'basketball' | 'rugby' | 'hockey' | 'field-hockey' | 'volleyball';

export function sportOf(v: string, players = 0): Sport {
  const s = v.trim().toLowerCase().replace(/[-_]+/g, ' ');
  if (/basket|nba|wnba/.test(s)) return 'basketball';
  if (/rugby/.test(s)) return 'rugby';
  if (/field hockey/.test(s)) return 'field-hockey';
  if (/hockey|nhl/.test(s)) return players > 8 && !/ice|nhl/.test(s) ? 'field-hockey' : 'hockey';
  if (/volley/.test(s)) return 'volleyball';
  return 'football';
}

/** "4-3-3", "4 2 3 1" or "433" as the lines from the back; null for anything else. */
export function readFormation(v: string): number[] | null {
  const s = v.trim().replace(/\s*\(.*\)$/, '');
  const parts = /^\d{3,5}$/.test(s) ? [...s] : s.split(/\s*[-–—:\s]\s*/);
  const n = parts.map(Number);
  return parts.length >= 1 && n.every((x) => Number.isInteger(x) && x > 0 && x <= 11) && n.reduce((a, b) => a + b, 0) <= 15 ? n : null;
}

export interface Spot {
  x: number;
  y: number;
}

export interface Lined {
  position: string;
  number: string;
  x: number | null;
  y: number | null;
}

const ACROSS: Record<number, number[]> = { 1: [50], 2: [34, 66], 3: [21, 50, 79], 4: [11, 37, 63, 89], 5: [8, 29, 50, 71, 92] };
const across = (n: number) => ACROSS[n] ?? Array.from({ length: n }, (_, i) => Math.round((8 + (84 * i) / (n - 1)) * 10) / 10);

/** Which side a position's name puts a player: -1 left, 1 right, ±0.5 left or right of the middle, 0 none. */
export function sideOf(position: string): number {
  const s = position.trim().toLowerCase();
  if (!s) return 0;
  if (/^(l|r)c(b|m|d|h|f|dm|am)$/.test(s)) return s[0] === 'l' ? -0.5 : 0.5;
  if (/^(l|r)(b|wb|m|w|f|d|h|wf|mf|dm|am)$/.test(s)) return s[0] === 'l' ? -1 : 1;
  const word = /\b(left|right)\b/.exec(s);
  if (!word) return 0;
  return (word[1] === 'left' ? -1 : 1) * (/cent|inside|half/.test(s) ? 0.5 : 1);
}

type Slot = Spot & { codes: RegExp };
const slot = (x: number, y: number, codes: RegExp): Slot => ({ x, y, codes });

const BASKETBALL: Slot[] = [
  slot(50, 80, /^(pg|point( guard)?|1)$/),
  slot(83, 62, /^(sg|shooting( guard)?|2)$/),
  slot(17, 54, /^(sf|small( forward)?|3)$/),
  slot(70, 32, /^(pf|power( forward)?|4)$/),
  slot(38, 20, /^(c|cent(er|re)|5)$/),
];
const ICE: Slot[] = [
  slot(50, 7, /^(g|gk|goal(ie|keeper|tender)?)$/),
  slot(29, 36, /^(ld|d|left def\w*|defen[cs]\w*)$/),
  slot(71, 36, /^(rd|d|right def\w*|defen[cs]\w*)$/),
  slot(18, 72, /^(lw|left wing(er)?)$/),
  slot(50, 66, /^(c|cent(er|re))$/),
  slot(82, 72, /^(rw|right wing(er)?)$/),
];
// Rugby union by shirt number, 1 to 15.
const UNION: [number, number][] = [[30, 91], [50, 93], [70, 91], [40, 79], [60, 79], [19, 73], [81, 73], [50, 67], [38, 55], [52, 44], [9, 27], [64, 34], [78, 25], [91, 16], [50, 7]];
// Rugby league by shirt number, 1 to 13.
const LEAGUE: [number, number][] = [[50, 7], [91, 27], [72, 38], [28, 38], [9, 27], [39, 51], [60, 59], [27, 83], [50, 87], [73, 83], [18, 69], [82, 69], [50, 68]];
// Volleyball's rotation zones, 1 to 6: back right, front right, front middle, front left, back left, back middle.
const ZONES: [number, number][] = [[80, 30], [80, 79], [50, 82], [20, 79], [20, 30], [50, 19]];

/** Each player to the slot their position names, then the rest of the slots in order to those left. */
function fill(slots: Slot[], players: Lined[]): (Spot | null)[] {
  const out: (Spot | null)[] = players.map(() => null);
  const free = new Set(slots.map((_, i) => i));
  players.forEach((p, i) => {
    const code = p.position.trim().toLowerCase();
    const s = code ? [...free].find((k) => slots[k].codes.test(code)) : undefined;
    if (s !== undefined) {
      out[i] = { x: slots[s].x, y: slots[s].y };
      free.delete(s);
    }
  });
  players.forEach((_, i) => {
    const s = out[i] ? undefined : [...free][0];
    if (s !== undefined) {
      out[i] = { x: slots[s].x, y: slots[s].y };
      free.delete(s);
    }
  });
  return out;
}

/** The lines of a football or field hockey team, from the back: the formation's, with the keeper added when it leaves them out. */
function linesOf(formation: number[] | null, n: number): number[] {
  let lines = formation;
  if (!lines) {
    const usual: Record<number, number[]> = { 11: [4, 3, 3], 10: [4, 3, 2], 9: [3, 3, 2], 8: [3, 3, 1], 7: [2, 3, 1], 6: [2, 2, 1], 5: [1, 2, 1], 4: [2, 1], 3: [1, 1], 2: [1] };
    lines = usual[Math.min(11, Math.max(2, n || 11))] ?? [4, 3, 3];
  }
  const sum = lines.reduce((a, b) => a + b, 0);
  // "1-4-3-3" counts the keeper; "4-3-3" does not.
  const withKeeper = formation && lines[0] === 1 && sum === n && lines.length > 3 ? lines : [1, ...lines];
  const placed = withKeeper.reduce((a, b) => a + b, 0);
  return n > placed ? [...withKeeper, n - placed] : withKeeper;
}

/** Where each starting player stands: where they say (x and y), else by the sport's places and the formation. */
export function placePlayers(sport: Sport, formation: string, players: Lined[]): Spot[] {
  const n = players.length;
  let by: (Spot | null)[];
  if (sport === 'basketball') by = n <= 5 && !readFormation(formation) ? fill(BASKETBALL, players) : rows(readFormation(formation) ?? [2, 3], n);
  else if (sport === 'hockey') by = fill(ICE, players);
  else if (sport === 'volleyball') {
    const zone = players.map((p) => /^(?:p|zone\s*)?([1-6])$/i.exec(p.position.trim())?.[1]);
    by = fill(
      ZONES.map(([x, y], i) => slot(x, y, new RegExp(`^(p|zone ?)?${i + 1}$`))),
      players.map((p, i) => ({ ...p, position: zone[i] ?? '' })),
    );
  } else if (sport === 'rugby') {
    const table = n === 13 || n === 12 ? LEAGUE : UNION;
    const slots = table.map(([x, y], i) => slot(x, y, new RegExp(`^${i + 1}$`)));
    // By shirt number when the starters wear 1 to 15 (or 13), else in the order given.
    const numbered = players.every((p) => /^\d+$/.test(p.number) && Number(p.number) >= 1 && Number(p.number) <= table.length);
    by = fill(slots, players.map((p) => ({ ...p, position: numbered ? p.number : '' })));
  } else {
    const lines = linesOf(readFormation(formation), n);
    const field = lines.slice(1);
    const spots: Spot[] = [];
    lines.forEach((k, l) => {
      const y = l === 0 ? 5 : field.length === 1 ? 55 : Math.round((24 + (66 * (l - 1)) / (field.length - 1)) * 10) / 10;
      across(k).forEach((x) => spots.push({ x, y }));
    });
    // Within a line, those whose position names a side go to it; the others stay in the order given.
    const order = players.map((_, i) => i);
    let at = 0;
    for (const k of lines) {
      const part = order.slice(at, at + k);
      const sorted = [...part].sort((a, b) => sideOf(players[a].position) - sideOf(players[b].position));
      order.splice(at, part.length, ...sorted);
      at += k;
    }
    by = players.map(() => null);
    order.forEach((i, s) => (by[i] = spots[s] ?? null));
  }
  let spare = 0;
  return players.map((p, i) => {
    if (p.x !== null && p.y !== null) return { x: clamp(p.x), y: clamp(p.y) };
    // More players than places: along the front.
    return by[i] ?? { x: clamp(10 + 20 * spare++), y: 98 };
  });
}

const clamp = (v: number) => Math.max(0, Math.min(100, v));

function rows(lines: number[], n: number): Spot[] {
  const all = lines.reduce((a, b) => a + b, 0) < n ? [...lines, n - lines.reduce((a, b) => a + b, 0)] : lines;
  return all.flatMap((k, l) => across(k).map((x) => ({ x, y: all.length === 1 ? 50 : Math.round(20 + (62 * l) / (all.length - 1)) })));
}

const PARTICLES = /^(van|von|de|der|den|da|das|di|dos|du|del|della|la|le|mac|mc|el|al|bin|ibn|st\.?|ter|ten)$/i;
const SUFFIX = /^(jr\.?|júnior|junior|sr\.?|ii|iii|iv|neto|filho)$/i;

/** Cut to `most` letters, with "…" for what is left out. */
export const clipped = (s: string, most: number) => (s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s);

/**
 * A name short enough for under a marker: the last name, with what belongs to it ("van Dijk", "Vinícius Júnior"),
 * without anything in brackets, and a word too long even for two lines cut.
 */
export function shortName(name: string, most = 11): string {
  const bare = name.replace(/\([^)]*\)/g, ' ').trim() || name.trim();
  const parts = bare.split(/\s+/);
  if (bare.length <= most || parts.length < 2) return clipped(parts.join(' '), 16);
  let from = parts.length - 1;
  if (SUFFIX.test(parts[from])) from--;
  while (from > 0 && PARTICLES.test(parts[from - 1])) from--;
  return clipped(parts.slice(from).join(' '), 16);
}

/**
 * Markers (in pixels) moved apart sideways until none covers another: two closer than `dx` across and `dy` down are
 * pushed apart, and kept within 0 to `width`.
 */
export function spread<T extends { x: number; y: number }>(points: T[], dx: number, dy: number, width: number): T[] {
  const out = points.map((p) => ({ ...p }));
  const keep = (v: number) => Math.max(dx / 2, Math.min(width - dx / 2, v));
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const [a, b] = out[i].x <= out[j].x ? [out[i], out[j]] : [out[j], out[i]];
        if (Math.abs(a.y - b.y) >= dy || b.x - a.x >= dx - 0.5) continue;
        const need = (dx - (b.x - a.x)) / 2;
        const [x, y] = [keep(a.x - need), keep(b.x + need)];
        if (x !== a.x || y !== b.x) moved = true;
        a.x = x;
        b.x = y;
      }
    if (!moved) break;
  }
  return out;
}

/** How wide each marker's name may be: to its nearest neighbour in the same band, and within the pitch. */
export function labelWidths(points: { x: number; y: number }[], band: number, width: number, most = 96): number[] {
  return points.map((p, i) => {
    let w = Math.min(most, 2 * Math.min(p.x, width - p.x));
    points.forEach((q, j) => {
      if (i !== j && Math.abs(p.y - q.y) < band) w = Math.min(w, Math.abs(p.x - q.x) - 3);
    });
    return Math.max(24, Math.floor(w));
  });
}

/** The least height a half (or a whole pitch for one team) needs for its rows to stand clear of one another. */
export function heightFor(spots: Spot[], room: number): number {
  const ys = spots.map((s) => s.y).sort((a, b) => a - b);
  // Rows: heights within 7 of the row's first.
  const found: number[] = [];
  for (const y of ys) if (!found.length || y - found[found.length - 1] > 7) found.push(y);
  let closest = 100;
  for (let i = 1; i < found.length; i++) closest = Math.min(closest, found[i] - found[i - 1]);
  return found.length < 2 ? room : Math.round((room * 100) / Math.max(8, closest));
}
