// What the transcript works out (media-transcript.tsx): the times of its lines, who spoke how much, the places a search
// matches (whatever the accents and capitals), and the text, SRT and VTT it copies.

/** A moment in a recording, in seconds, from a number or "75", "1:15", "[00:01:15]", "00:01:15,500", "1m 15s"; null otherwise. */
export function moment(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/^[[(<]+|[\])>]+$/g, '').replace(/,(\d{1,3})$/, '.$1').toLowerCase();
  if (!s) return null;
  const clocked = /^(?:(\d+):)?(\d{1,3}):(\d{2}(?:\.\d+)?)$/.exec(s);
  if (clocked) return Number(clocked[1] ?? 0) * 3600 + Number(clocked[2]) * 60 + Number(clocked[3]);
  if (/^\d+(\.\d+)?\s*s?$/.test(s)) return parseFloat(s);
  const parts = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?\s*(?:(\d+(?:\.\d+)?)\s*s)?$/.exec(s);
  if (parts && (parts[1] || parts[2] || parts[3])) return Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0);
  return null;
}

/** Seconds as a clock: 75 → "1:15", 3723 → "1:02:03". */
export function stamp(s: number): string {
  const whole = Math.max(0, Math.floor(s));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const x = String(whole % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
}

export interface Line {
  start: number | null;
  end: number | null;
  speaker: string;
  text: string;
}

const wordCount = (t: string) => {
  // Words, and for writing without spaces (Chinese, Japanese) about two characters a word.
  const cjk = (t.match(/[぀-ヿ㐀-鿿]/g) ?? []).length;
  return t.replace(/[぀-ヿ㐀-鿿]/g, ' ').split(/\s+/).filter(Boolean).length + Math.round(cjk / 2);
};
/** About how long saying a text takes: two and a half words a second, at least two seconds. */
const spoken = (t: string) => Math.max(2, Math.round((wordCount(t) / 2.5) * 10) / 10);

/**
 * Each line's end: its own, else where the next timed line starts, else its start and about as long as saying it takes.
 * Null for a line without a start.
 */
export function endTimes(lines: Line[]): (number | null)[] {
  return lines.map((l, i) => {
    if (l.start === null) return null;
    if (l.end !== null && l.end > l.start) return l.end;
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j].start;
      if (next === null) continue;
      if (next > l.start) return next;
      break;
    }
    return l.start + spoken(l.text);
  });
}

/** The line being said at a moment: the last that started by it; -1 before the first. */
export function lineAt(lines: Line[], t: number): number {
  let at = -1;
  let best = -Infinity;
  lines.forEach((l, i) => {
    if (l.start !== null && l.start <= t + 0.05 && l.start >= best) {
      best = l.start;
      at = i;
    }
  });
  return at;
}

/** The first line at or after a moment (a chapter's), else the line running then. */
export function lineFrom(lines: Line[], t: number): number {
  const i = lines.findIndex((l) => l.start !== null && l.start >= t - 0.5);
  return i >= 0 ? i : lineAt(lines, t);
}

/**
 * Each speaker's share of what was said, 0 to 1, in order of first speaking: by time when every line has a start (a
 * line's length being to where the next begins), else by words. `byTime` says which.
 */
export function shares(lines: Line[]): { byTime: boolean; list: { speaker: string; share: number; lines: number }[] } {
  const byTime = lines.length > 0 && lines.every((l) => l.start !== null);
  const ends = byTime ? endTimes(lines) : [];
  const sum = new Map<string, { weight: number; lines: number }>();
  lines.forEach((l, i) => {
    if (!l.speaker) return;
    const w = byTime ? Math.max(0, ends[i]! - l.start!) : wordCount(l.text);
    const s = sum.get(l.speaker) ?? { weight: 0, lines: 0 };
    s.weight += w;
    s.lines++;
    sum.set(l.speaker, s);
  });
  const total = [...sum.values()].reduce((a, s) => a + s.weight, 0);
  return { byTime, list: [...sum].map(([speaker, s]) => ({ speaker, share: total ? s.weight / total : 0, lines: s.lines })) };
}

/** Text with accents and capitals taken off, and where each of its characters was. */
function folded(text: string): { s: string; from: number[]; to: number[] } {
  let s = '';
  const from: number[] = [];
  const to: number[] = [];
  let at = 0;
  for (const c of text) {
    const f = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
    for (let k = 0; k < f.length; k++) {
      from.push(at);
      to.push(at + c.length);
    }
    s += f;
    at += c.length;
  }
  return { s, from, to };
}

export type Span = [number, number];

/** Where a search (or a quoted passage) is found in a text, whatever the accents, capitals and kinds of quote. */
export function findIn(text: string, query: string): Span[] {
  const q = folded(query.trim()).s;
  if (!q) return [];
  const f = folded(text);
  const out: Span[] = [];
  for (let i = f.s.indexOf(q); i >= 0; i = f.s.indexOf(q, i + q.length)) out.push([f.from[i], f.to[i + q.length - 1]]);
  return out;
}

export interface Piece {
  text: string;
  /** Part of a highlighted passage. */
  marked: boolean;
  /** Which search match it is part of (its place among the line's), or null. */
  hit: number | null;
}

/** A line cut where highlighted passages and search matches begin and end. */
export function pieces(text: string, marked: Span[], hits: Span[]): Piece[] {
  const cuts = new Set([0, text.length]);
  for (const [a, b] of [...marked, ...hits]) cuts.add(a).add(b);
  const at = [...cuts].filter((x) => x >= 0 && x <= text.length).sort((a, b) => a - b);
  const out: Piece[] = [];
  for (let i = 0; i + 1 < at.length; i++) {
    const [a, b] = [at[i], at[i + 1]];
    const hit = hits.findIndex(([x, y]) => x <= a && y >= b);
    out.push({ text: text.slice(a, b), marked: marked.some(([x, y]) => x <= a && y >= b), hit: hit < 0 ? null : hit });
  }
  return out;
}

const flat = (t: string) => t.replace(/\s+/g, ' ').trim();

/** The transcript as text, a line each: "[1:15] Maya: …". */
export function asText(lines: Line[]): string {
  return lines.map((l) => `${l.start !== null ? `[${stamp(l.start)}] ` : ''}${l.speaker ? `${l.speaker}: ` : ''}${flat(l.text)}`).join('\n');
}

function subtitleTime(s: number, comma: boolean): string {
  const ms = Math.max(0, Math.round(s * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${comma ? ',' : '.'}${p(ms % 1000, 3)}`;
}

/** Subtitles in SubRip's format; lines without a time are left out. */
export function asSrt(lines: Line[]): string {
  const ends = endTimes(lines);
  return lines
    .map((l, i) => ({ l, end: ends[i] }))
    .filter((x) => x.l.start !== null)
    .map((x, n) => `${n + 1}\n${subtitleTime(x.l.start!, true)} --> ${subtitleTime(x.end!, true)}\n${x.l.speaker ? `${x.l.speaker}: ` : ''}${flat(x.l.text)}\n`)
    .join('\n');
}

const vttText = (t: string) => flat(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Subtitles in WebVTT, with who speaks as voice spans. */
export function asVtt(lines: Line[]): string {
  const ends = endTimes(lines);
  const cues = lines
    .map((l, i) => ({ l, end: ends[i] }))
    .filter((x) => x.l.start !== null)
    .map((x) => `${subtitleTime(x.l.start!, false)} --> ${subtitleTime(x.end!, false)}\n${x.l.speaker ? `<v ${vttText(x.l.speaker)}>` : ''}${vttText(x.l.text)}\n`);
  return `WEBVTT\n\n${cues.join('\n')}`;
}
