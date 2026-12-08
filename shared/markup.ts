// Mark up a page for the agent: the marks a person puts on a page (parts picked with a number and an outline, boxes, arrows and
// freehand, each with a note), and the message an agent gets from them beside the picture of the page with the marks drawn on it.
// Shared by the pages that mark up (the Browser page, a web app's pane, Preview) and by the server, which resolves where a picked part
// comes from in the app's own files. Pure: no page, no network.

/** A place on the page, in the page's own pixels (CSS pixels of the picture's page). */
export interface MarkRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface MarkPoint {
  x: number;
  y: number;
}

/** One line of a script's stack as the page saw it (where a part was made, for a web app being built). */
export interface MarkFrame {
  url: string;
  line: number;
  col: number;
  /** The framework named the source file itself (a path, not a script to look up in source maps). */
  direct?: boolean;
}

/** Where a picked part comes from in the app's own files: a path inside its folder, a line (0 when only the file is known), a column. */
export interface MarkSource {
  file: string;
  line: number;
  col?: number;
}

/** A part of the page picked by pointing at it. */
export interface MarkPart {
  /** A CSS selector that finds it (as short as stays unique). */
  selector: string;
  tag: string;
  /** The words it shows, at most TEXT_MAX characters. */
  text: string;
  /** A short piece of its HTML (its own tag and attributes, a little of what is inside), at most HTML_MAX characters. */
  html: string;
  /** Size and place on the page. */
  rect: MarkRect;
  /** Where the page's scripts made it, as the page's frameworks say (React, Vue, Svelte): resolved to `source` by the server. */
  frames?: MarkFrame[];
  source?: MarkSource;
}

export type Mark =
  | { id: string; kind: 'pick'; part: MarkPart; note: string }
  | { id: string; kind: 'box'; rect: MarkRect; note: string }
  | { id: string; kind: 'arrow'; from: MarkPoint; to: MarkPoint; note: string }
  | { id: string; kind: 'draw'; points: MarkPoint[]; note: string };

export type MarkKind = Mark['kind'];

/** The page as it was marked. */
export interface MarkPage {
  url: string;
  title: string;
  /** The size of the picture's page in its own pixels (marks are in these). */
  w: number;
  h: number;
  /** How far the page was scrolled down when it was taken, when known. */
  scrollY?: number;
}

export const MARKS_MAX = 24;
export const TEXT_MAX = 160;
export const HTML_MAX = 400;
export const NOTE_MAX = 600;
export const SAY_MAX = 2000;
export const SELECTOR_MAX = 300;
export const FRAMES_MAX = 6;
export const POINTS_MAX = 400;

const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const round = (n: number) => Math.round(n);
// eslint-disable-next-line no-control-regex
const oneLine = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

export function cleanRect(v: unknown): MarkRect {
  const r = (v ?? {}) as Record<string, unknown>;
  return { x: round(num(r.x)), y: round(num(r.y)), w: Math.max(0, round(num(r.w))), h: Math.max(0, round(num(r.h))) };
}
const cleanPoint = (v: unknown): MarkPoint => {
  const p = (v ?? {}) as Record<string, unknown>;
  return { x: round(num(p.x)), y: round(num(p.y)) };
};

/** A path inside the app's folder as a person reads it: relative, with slashes, never leaving the folder. */
export function cleanSourceFile(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const f = v.replace(/\\/g, '/').replace(/^\.\//, '');
  // eslint-disable-next-line no-control-regex
  if (!f || f.length > 300 || f.startsWith('/') || /^[a-z]:/i.test(f) || f.split('/').includes('..') || /[\u0000-\u001f]/.test(f)) return null;
  return f;
}

/** A part as the pages and the helper send it, cleaned to what the message may hold. */
export function cleanPart(v: unknown): MarkPart | null {
  const p = v as Record<string, unknown> | null;
  if (!p || typeof p !== 'object') return null;
  const selector = oneLine(p.selector, SELECTOR_MAX);
  if (!selector) return null;
  const tag = /^[a-z][a-z0-9-]{0,30}$/.test(String(p.tag)) ? String(p.tag) : 'div';
  const frames = Array.isArray(p.frames)
    ? p.frames
        .slice(0, FRAMES_MAX)
        .map((f) => {
          const x = f as Record<string, unknown>;
          return typeof x?.url === 'string' && x.url.length <= 2000 ? { url: x.url, line: Math.max(0, round(num(x.line))), col: Math.max(0, round(num(x.col))), ...(x.direct === true ? { direct: true } : {}) } : null;
        })
        .filter((f): f is MarkFrame => !!f)
    : [];
  const s = p.source as Record<string, unknown> | undefined;
  const file = s ? cleanSourceFile(s.file) : null;
  return {
    selector,
    tag,
    text: oneLine(p.text, TEXT_MAX),
    html: oneLine(p.html, HTML_MAX),
    rect: cleanRect(p.rect),
    ...(frames.length ? { frames } : {}),
    ...(file ? { source: { file, line: Math.max(0, round(num(s?.line, 0))), ...(num(s?.col) > 0 ? { col: round(num(s?.col)) } : {}) } } : {}),
  };
}

/** Marks cleaned: at most MARKS_MAX of them, kinds known, numbers finite, notes cut. */
export function cleanMarks(v: unknown): Mark[] {
  if (!Array.isArray(v)) return [];
  const out: Mark[] = [];
  for (const m of v.slice(0, MARKS_MAX)) {
    const x = (m ?? {}) as Record<string, unknown>;
    const id = oneLine(x.id, 40) || `m${out.length + 1}`;
    const note = oneLine(x.note, NOTE_MAX);
    if (x.kind === 'pick') {
      const part = cleanPart(x.part);
      if (part) out.push({ id, kind: 'pick', part, note });
    } else if (x.kind === 'box') out.push({ id, kind: 'box', rect: cleanRect(x.rect), note });
    else if (x.kind === 'arrow') out.push({ id, kind: 'arrow', from: cleanPoint(x.from), to: cleanPoint(x.to), note });
    else if (x.kind === 'draw' && Array.isArray(x.points) && x.points.length) out.push({ id, kind: 'draw', points: x.points.slice(0, POINTS_MAX).map(cleanPoint), note });
  }
  return out;
}

/** The bounds of a freehand line. */
export function boundsOf(points: MarkPoint[]): MarkRect {
  if (!points.length) return { x: 0, y: 0, w: 0, h: 0 };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: round(x0), y: round(y0), w: round(x1 - x0), h: round(y1 - y0) };
}

/** Where a mark is on the page, as one rectangle (for placing its number and its note). */
export function markRect(m: Mark): MarkRect {
  if (m.kind === 'pick') return m.part.rect;
  if (m.kind === 'box') return m.rect;
  if (m.kind === 'draw') return boundsOf(m.points);
  return boundsOf([m.from, m.to]);
}

/** Where the number of a mark sits: the top left corner of a part, a box or a line; the tail of an arrow. */
export function markAnchor(m: Mark): MarkPoint {
  if (m.kind === 'arrow') return m.from;
  const r = markRect(m);
  return { x: r.x, y: r.y };
}

const size = (r: MarkRect) => `${r.w} × ${r.h} px at ${r.x}, ${r.y}`;

/** The page's address as the message gives it: no fragment, no more than 300 characters. */
const addressOf = (url: string): string => {
  try {
    const u = new URL(url);
    u.hash = '';
    return u.href.slice(0, 300);
  } catch {
    return oneLine(url, 300);
  }
};

/** One mark as the lines of the message. */
export function markLines(m: Mark, n: number): string[] {
  const lines: string[] = [];
  if (m.kind === 'pick') {
    const p = m.part;
    lines.push(`${n}. Picked part: <${p.tag}>${p.text ? ` “${p.text}”` : ''}`);
    lines.push(`   Selector: ${p.selector}`);
    if (p.html) lines.push(`   HTML: ${p.html}`);
    lines.push(`   Size and place: ${size(p.rect)}`);
    if (p.source) lines.push(`   Source: ${p.source.file}${p.source.line ? `:${p.source.line}${p.source.col ? `:${p.source.col}` : ''}` : ''}`);
  } else if (m.kind === 'box') lines.push(`${n}. Box: ${size(m.rect)}`);
  else if (m.kind === 'arrow') lines.push(`${n}. Arrow: from ${m.from.x}, ${m.from.y} to ${m.to.x}, ${m.to.y} (the head is at the end)`);
  else lines.push(`${n}. Freehand line: ${size(boundsOf(m.points))}`);
  lines.push(`   Note: ${m.note || '(none)'}`);
  return lines;
}

/**
 * What the agent is sent: the person's words (when there are any), the page, and each mark by its number as the picture shows
 * it (picked parts with their selector, words, a piece of HTML, size and place, and the source file and line when they are
 * known; boxes, arrows and lines with where they are), each with its note. The picture goes beside it as a file.
 */
export function markupMessage(input: { page: MarkPage; marks: Mark[]; say?: string }): string {
  const marks = cleanMarks(input.marks);
  const say = oneLine(input.say, SAY_MAX);
  const { page } = input;
  const out: string[] = [];
  if (say) out.push(say, '');
  out.push(`I marked up a page. The attached picture shows it with ${marks.length === 1 ? 'the mark' : 'the marks'} drawn on it, numbered.`);
  out.push('');
  out.push(`Page: ${oneLine(page.title, 120) ? `${oneLine(page.title, 120)} · ` : ''}${addressOf(page.url)}`);
  out.push(`Picture: ${Math.round(page.w)} × ${Math.round(page.h)} px${page.scrollY ? `, scrolled down ${Math.round(page.scrollY)} px` : ''}. Places and sizes below are in these pixels, from the top left of the picture.`);
  out.push('');
  if (!marks.length) out.push('There are no marks: only the picture.');
  marks.forEach((m, i) => out.push(...markLines(m, i + 1)));
  return out.join('\n').trimEnd();
}

/** The name of the picture file the message goes with. */
export function markupFileName(page: MarkPage, now = new Date()): string {
  let host = 'page';
  try {
    host = new URL(page.url).host.replace(/[^\w.-]+/g, '-') || 'page';
  } catch {}
  return `marked-up-${host}-${now.toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`;
}

/** What the people's pages say in the number of the next mark: the marks that count are the ones that stay. */
export const nextMarkId = (marks: Mark[]): string => {
  let n = marks.length + 1;
  const have = new Set(marks.map((m) => m.id));
  while (have.has(`m${n}`)) n++;
  return `m${n}`;
};
