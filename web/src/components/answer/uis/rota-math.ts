// The shifts, hours and cover behind the "rota" UI (plans-rota.tsx): what each cell is, how long a shift is (overnight ones
// too), the hours of each person and day, and where cover falls short of what is needed. Plain functions of what was written.

const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');

/** A time of day ("06:00", "6am", "18.30", "0600") in minutes past midnight; 24:00 is the day's end; null when it is not one. */
export function clock(v: unknown): number | null {
  const m = /^(\d{1,2})(?::?|\.|h)(\d{2})?\s*(?:([ap])\.?m\.?)?$/i.exec(text(v).trim()) ?? /^(\d{2})(\d{2})$/.exec(text(v).trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = (m as RegExpExecArray)[3];
  if (ap) h = (h % 12) + (ap.toLowerCase() === 'p' ? 12 : 0);
  return h > 24 || min > 59 || (h === 24 && min > 0) ? null : h * 60 + min;
}

/** A shift's minutes of work: end past start the same day, or into the next day (22:00 to 06:00 is 8 hours), less its break. */
export function shiftMinutes(start: number | null, end: number | null, breakMin = 0): number | null {
  if (start === null || end === null) return null;
  const span = end > start ? end - start : end + 1440 - start;
  return Math.max(0, span - Math.max(0, breakMin));
}

/** A shift defined once and used by name in the cells. */
export interface ShiftDef {
  name: string;
  start: number | null;
  end: number | null;
  breakMin: number;
  /** How many people each day needs on it; null for no figure. */
  needed: number | null;
  tone: string;
}

export function parseShiftDef(o: Record<string, unknown>): ShiftDef {
  const raw = o.needed ?? o.need ?? o.cover ?? o.people;
  const needed = raw === undefined || raw === null || raw === '' ? NaN : Number(raw);
  return {
    name: text(o.name ?? o.label ?? o.shift ?? o.code ?? o.title).trim(),
    start: clock(o.start ?? o.from),
    end: clock(o.end ?? o.to),
    breakMin: Number(o.break ?? o.break_minutes ?? o.breakMin) || 0,
    needed: Number.isFinite(needed) ? needed : null,
    tone: text(o.color ?? o.colour ?? o.tone).trim(),
  };
}

export type CellKind = 'shift' | 'off' | 'leave';
export interface Cell {
  kind: CellKind;
  /** A shift's name ("Early"), or what the leave is called ("Holiday"); '' for a bare time range or an empty cell. */
  name: string;
  start: number | null;
  end: number | null;
  /** The minutes worked (null where the shift has no times: a chore). */
  minutes: number | null;
  note: string;
}

const OFF = /^(|-|–|—|\/|off|day off|free|rest|x)$/i;
const LEAVE = /^(leave|holiday|vacation|pto|annual leave|sick|sick leave|absent|away|training|l)$/i;
const RANGE = /^(\d{1,2}(?:[:.]\d{2})?\s*(?:[ap]m)?)\s*(?:-|–|—|to|until)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:[ap]m)?)$/i;

/** What a cell holds: a shift's name (or code), "off", "leave", a time range ("06:00-14:00") or { shift, start, end, note }. */
export function resolveCell(raw: unknown, defs: Map<string, ShiftDef>): Cell {
  const empty: Cell = { kind: 'off', name: '', start: null, end: null, minutes: null, note: '' };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>;
    const name = text(o.shift ?? o.name ?? o.label ?? o.code).trim();
    const note = text(o.note);
    if (o.off === true || (!name && o.start === undefined)) return { ...empty, note };
    if (o.leave === true) return { ...empty, kind: 'leave', name: name || 'Leave', note };
    const def = defs.get(name.toLowerCase());
    const start = clock(o.start ?? o.from) ?? def?.start ?? null;
    const end = clock(o.end ?? o.to) ?? def?.end ?? null;
    return { kind: 'shift', name, start, end, minutes: shiftMinutes(start, end, Number(o.break) || def?.breakMin || 0), note };
  }
  const t = text(raw).trim();
  if (OFF.test(t)) return empty;
  if (LEAVE.test(t)) return { ...empty, kind: 'leave', name: t };
  const def = defs.get(t.toLowerCase());
  if (def) return { kind: 'shift', name: def.name, start: def.start, end: def.end, minutes: shiftMinutes(def.start, def.end, def.breakMin), note: '' };
  const r = RANGE.exec(t);
  if (r) {
    const start = clock(r[1]);
    const end = clock(r[2]);
    if (start !== null && end !== null) return { kind: 'shift', name: '', start, end, minutes: shiftMinutes(start, end), note: '' };
  }
  return { kind: 'shift', name: t, start: null, end: null, minutes: null, note: '' };
}

/** The hours each person works (a row of cells each), in hours; null where nobody's cells have times. */
export function hoursByPerson(grid: Cell[][]): (number | null)[] {
  return grid.map((row) => {
    const timed = row.filter((c) => c.kind === 'shift' && c.minutes !== null);
    return timed.length ? timed.reduce((m, c) => m + (c.minutes as number), 0) / 60 : row.some((c) => c.kind === 'shift') ? null : 0;
  });
}

/** The hours worked each day (a shift counts on the day it starts). */
export function hoursByDay(grid: Cell[][], days: number): number[] {
  return Array.from({ length: days }, (_, d) => grid.reduce((m, row) => m + (row[d]?.kind === 'shift' ? (row[d].minutes ?? 0) : 0), 0) / 60);
}

export interface Cover {
  /** How many people work that day. */
  total: number;
  /** How many on each named shift. */
  by: Record<string, number>;
  /** Each shortfall: the shift ('' for the day's total), how many are needed and how many there are. */
  gaps: { shift: string; need: number; have: number }[];
}

/** The cover of each day against what each shift needs, and against `perDay` people in all (null for no such figure). */
export function coverByDay(grid: Cell[][], days: number, defs: ShiftDef[], perDay: number | null): Cover[] {
  return Array.from({ length: days }, (_, d) => {
    const by: Record<string, number> = {};
    let total = 0;
    for (const row of grid) {
      const c = row[d];
      if (c?.kind !== 'shift') continue;
      total++;
      by[c.name.toLowerCase()] = (by[c.name.toLowerCase()] ?? 0) + 1;
    }
    const gaps: Cover['gaps'] = [];
    for (const s of defs) if (s.needed !== null && (by[s.name.toLowerCase()] ?? 0) < s.needed) gaps.push({ shift: s.name, need: s.needed, have: by[s.name.toLowerCase()] ?? 0 });
    if (perDay !== null && total < perDay) gaps.push({ shift: '', need: perDay, have: total });
    return { total, by, gaps };
  });
}

/** Hours as "7.5 h" style text parts: whole hours and minutes, "38:30". */
export const hoursText = (h: number): string => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};

/** A time of day written 24-hour, "06:00" (24:00 for the end of the day). */
export const clockText = (m: number): string => `${String(Math.floor(m / 60) % 25).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
