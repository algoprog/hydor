// What the fill-in template UI works out: the {placeholders} of a text, the text with the fields' values put in, and which
// placeholders are still empty. Pure, so a test can hold it to known values (template-math-test.ts).

export type Seg = { kind: 'text'; text: string } | { kind: 'field'; key: string; raw: string };

/** {name} or {{name}}: letters, digits, spaces, dots, dashes and underscores, up to 40 (so code and JSON braces are not taken). */
const PLACEHOLDER = /\{\{\s*([\p{L}\p{N}][\p{L}\p{N} ._-]{0,39}?)\s*\}\}|\{\s*([\p{L}\p{N}][\p{L}\p{N} ._-]{0,39}?)\s*\}/gu;

/** The same placeholder written two ways ("Your name" and "your_name") is one field. */
export const keyOf = (s: string) => s.trim().toLowerCase().replace(/[\s._-]+/g, '_');

/** The template cut into text and placeholders, in order. */
export function parse(template: string): Seg[] {
  const out: Seg[] = [];
  let at = 0;
  for (const m of template.matchAll(PLACEHOLDER)) {
    const name = (m[1] ?? m[2]).trim();
    if (m.index > at) out.push({ kind: 'text', text: template.slice(at, m.index) });
    out.push({ kind: 'field', key: keyOf(name), raw: m[0] });
    at = m.index + m[0].length;
  }
  if (at < template.length) out.push({ kind: 'text', text: template.slice(at) });
  return out;
}

/** The placeholders in the order they first appear, with the way each was written first. */
export function placeholders(segs: Seg[]): { key: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const s of segs)
    if (s.kind === 'field' && !seen.has(s.key)) seen.set(s.key, s.raw.replace(/^\{\{?\s*|\s*\}?\}$/g, ''));
  return [...seen].map(([key, name]) => ({ key, name }));
}

export interface Piece {
  text: string;
  /** Plain text, a placeholder filled in, one left empty, or an optional one left out. */
  state: 'text' | 'filled' | 'missing' | 'skipped';
  key?: string;
}

/**
 * The template with the values in. An empty placeholder stays as it was written (`{name}`) and is marked missing, unless the
 * field is optional: then it is left out.
 */
export function fill(segs: Seg[], values: Record<string, string>, optional: ReadonlySet<string> = new Set()): { pieces: Piece[]; text: string; missing: string[] } {
  const pieces: Piece[] = [];
  const missing: string[] = [];
  for (const s of segs) {
    if (s.kind === 'text') {
      pieces.push({ text: s.text, state: 'text' });
      continue;
    }
    const v = (values[s.key] ?? '').trim();
    if (v) pieces.push({ text: v, state: 'filled', key: s.key });
    else if (optional.has(s.key)) pieces.push({ text: '', state: 'skipped', key: s.key });
    else {
      pieces.push({ text: s.raw, state: 'missing', key: s.key });
      if (!missing.includes(s.key)) missing.push(s.key);
    }
  }
  return { pieces, text: pieces.map((p) => p.text).join(''), missing };
}
