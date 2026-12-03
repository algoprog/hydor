// The months and phases behind the "seasons" UI (plans-seasons.tsx): which phase each month of a row is in, however the agent
// wrote the bands (from and to, a list of months, or twelve cells), and how a phase's name sets its colour.

const NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');

/** A month from 1 to 12, from its name ("Jun", "june", "sept"), its number, or a date ("2026-06-15"); null when it is none. */
export function parseMonth(v: unknown): number | null {
  const t = text(v).trim().toLowerCase();
  if (!t) return null;
  if (/^\d{1,2}$/.test(t)) {
    const n = Number(t);
    return n >= 1 && n <= 12 ? n : null;
  }
  const iso = /^\d{4}-(\d{2})(?:-\d{2})?/.exec(t);
  if (iso) return Number(iso[1]) >= 1 && Number(iso[1]) <= 12 ? Number(iso[1]) : null;
  const i = NAMES.indexOf(t.slice(0, 3));
  return i >= 0 && /^[a-z]+\.?$/.test(t) ? i + 1 : null;
}

/** The months from one to another, inclusive, going round the year's end: Nov to Feb is 11, 12, 1, 2. */
export function monthsBetween(from: number, to: number): number[] {
  const out: number[] = [];
  for (let m = from, n = 0; n < 12; n++, m = (m % 12) + 1) {
    out.push(m);
    if (m === to) break;
  }
  return out;
}

/** What a band covers: its months (as a list, or from and to; a single month when only one end is given). */
export function bandMonths(b: Record<string, unknown>): number[] {
  if (Array.isArray(b.months)) return [...new Set(b.months.map(parseMonth).filter((m): m is number => m !== null))];
  const from = parseMonth(b.from ?? b.start ?? b.month);
  const to = parseMonth(b.to ?? b.end ?? b.until);
  if (from === null) return to === null ? [] : [to];
  return monthsBetween(from, to ?? from);
}

/** The phase of each month from January to December (null for none): a later band wins where two overlap. */
export function monthCells(bands: { phase: string; months: number[] }[]): (string | null)[] {
  const cells: (string | null)[] = Array(12).fill(null);
  for (const b of bands) if (b.phase) for (const m of b.months) cells[m - 1] = b.phase;
  return cells;
}

export interface Run {
  phase: string;
  /** The first month, from 0 for January. */
  from: number;
  length: number;
}

/** The cells as runs of one phase; a run that goes from December on into January is two (the bar is a calendar year). */
export function runsOf(cells: (string | null)[]): Run[] {
  const out: Run[] = [];
  cells.forEach((c, i) => {
    if (!c) return;
    const last = out[out.length - 1];
    if (last && last.phase === c && last.from + last.length === i) last.length++;
    else out.push({ phase: c, from: i, length: 1 });
  });
  return out;
}

export type PhaseTone = 'good' | 'warn' | 'bad' | 'info' | 'accent' | 'neutral';
export interface PhaseLook {
  tone: PhaseTone | null;
  /** A stronger fill (peak) or a lighter one. */
  strong: boolean;
}

/** How a phase is coloured from its name: green for in season and best, stronger for peak; blue for sowing; red for avoid and closed. */
export function phaseLook(name: string): PhaseLook {
  const t = name.toLowerCase();
  const strong = /\b(peak|best|prime|top|ideal|high|main)\b/.test(t);
  if (/\b(avoid|closed|off|worst|poor|dormant|low|no|not|wet|cold|rain|monsoon|hurricane|crowded)\b/.test(t)) return { tone: 'bad', strong: /\b(worst|closed|avoid)\b/.test(t) };
  if (/\b(sow|sowing|seed|seeds|start indoors|prepare|prune|pruning)\b/.test(t)) return { tone: 'info', strong };
  if (/\b(plant|planting|transplant|bloom|blossom|flowering|migration|migrate|spawn|run)\b/.test(t)) return { tone: 'accent', strong };
  if (/\b(shoulder|fair|ok|okay|mixed|early|late|limited|cool|warm|hot)\b/.test(t) && !strong) return { tone: 'warn', strong: false };
  if (/\b(harvest|season|good|open|best|peak|prime|ripe|available|fresh|great|ideal|go|visit)\b/.test(t) || strong) return { tone: 'good', strong };
  return { tone: null, strong };
}

/** The month (1 to 12) a moment is in. */
export const monthOf = (ms: number): number => new Date(ms).getMonth() + 1;
