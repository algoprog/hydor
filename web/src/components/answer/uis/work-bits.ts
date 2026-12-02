// Small helpers the newer work UIs share (risk matrix, RACI, OKRs, fishbone, canvas, journey map, persona, inbox).
import { str } from '../kit';

/** Markdown as plain words (for the message box and copied text): no stars, backticks or link addresses. */
export const plainMd = (s: string): string =>
  s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\(([^)]*)\)/g, '$1')
    .replace(/\*\*|__|`/g, '')
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,;:!?]|$)/g, '$1$2')
    .trim();

/** The same on one line. */
export const plainLine = (s: string): string => plainMd(s).replace(/\s*\n+\s*/g, ' ');

/** A number clamped between two ends. */
export const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

/** The average of some numbers (0 for none). */
export const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** A word with its first letter capitalised ("urgent" → "Urgent"); a short one such as "fyi" in capitals. */
export const capital = (s: string): string => (s.length <= 3 ? s.toUpperCase() : s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** A list of items given as a list (of words or objects with `keys`) or as one text with line breaks. */
export function lines(v: unknown, textOf: (x: unknown, ...k: string[]) => string, ...keys: string[]): string[] {
  if (Array.isArray(v)) return v.map((x) => textOf(x, ...keys).trim()).filter(Boolean);
  const t = str(v).trim();
  return t ? t.split(/\n+/).map((x) => x.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean) : [];
}
