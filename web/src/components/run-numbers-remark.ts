// The remark plugin that marks a reply's numbers which are values of the runs and scores its session read
// (shared/run-numbers.ts), apart from React so a test can run it. RunNumbers.tsx draws what it marks.
import { markNumbers, metricPatterns, type RunValue } from '@shared/run-numbers';

export interface NumbersFor {
  /** What was read at or before the reply. */
  values: RunValue[];
  /** The reply's turn read records: numbers none of them has may be marked. */
  strict: boolean;
}

/** What a piece of text holds that is a value of the records: the candidates (indexes into the values) or a miss. */
export const MISS = 'u';

/** The text nodes of a paragraph, a heading or a table cell, read as one text (a mark of emphasis passes, other things are one gap). */
function flatten(block: any): { flat: string; parts: { node: any; parent: any; start: number }[] } {
  const parts: { node: any; parent: any; start: number }[] = [];
  let flat = '';
  const walk = (parent: any) => {
    for (const c of parent.children ?? []) {
      if (c.type === 'text') {
        parts.push({ node: c, parent, start: flat.length });
        flat += c.value;
      } else if (c.type === 'emphasis' || c.type === 'strong' || c.type === 'delete') walk(c);
      else flat += c.type === 'break' ? '\n' : '￼';
    }
  };
  walk(block);
  return { flat, parts };
}

/** The text of every cell of a row (for the metric names a cell's number may be next to). */
const textOf = (n: any): string => (n.type === 'text' || n.type === 'inlineCode' ? String(n.value) : (n.children ?? []).map(textOf).join(' '));

/**
 * Marks the numbers of a reply's paragraphs, headings and table cells: each as a <span data-rn="m:3,7"> (the values it is,
 * by their place in `values`) or <span data-rn="u"> (none of them), which `runNumberComponents` draws.
 */
export function remarkRunNumbers(o: NumbersFor) {
  const patterns = o.strict ? metricPatterns(o.values) : [];
  const index = new Map(o.values.map((v, i) => [v, i] as const));
  const SKIP = new Set(['link', 'linkReference', 'inlineCode', 'code', 'definition', 'math', 'inlineMath', 'html', 'yaml']);
  const block = (node: any, extra?: string) => {
    const { flat, parts } = flatten(node);
    const hits = markNumbers(flat, o.values, { strict: o.strict, extra, patterns });
    if (!hits.length) return;
    // Each part's hits that lie within it, last first, so the earlier offsets stay as they were.
    for (const p of [...parts].reverse()) {
      const len = p.node.value.length;
      const mine = hits.filter((h) => h.start >= p.start && h.end <= p.start + len).sort((a, b) => b.start - a.start);
      if (!mine.length) continue;
      const out: any[] = [];
      let at = 0;
      for (const h of [...mine].reverse()) {
        const s = h.start - p.start;
        const e = h.end - p.start;
        if (s > at) out.push({ type: 'text', value: p.node.value.slice(at, s) });
        out.push({
          type: 'runNumber',
          data: { hName: 'span', hProperties: { dataRn: h.kind === 'match' ? `m:${h.values.map((v) => index.get(v)).join(',')}` : MISS }, hChildren: [{ type: 'text', value: p.node.value.slice(s, e) }] },
        });
        at = e;
      }
      if (at < len) out.push({ type: 'text', value: p.node.value.slice(at) });
      const i = p.parent.children.indexOf(p.node);
      if (i >= 0) p.parent.children.splice(i, 1, ...out);
    }
  };
  const visit = (node: any, head?: string) => {
    if (!node.children || SKIP.has(node.type)) return;
    if (node.type === 'table') {
      const rows: any[] = node.children;
      const heading = rows.length ? textOf(rows[0]) : '';
      for (const row of rows) {
        const rowText = textOf(row);
        for (const cell of row.children ?? []) block(cell, `${rowText} ${heading}`);
      }
      return;
    }
    if (node.type === 'paragraph' || node.type === 'heading') {
      block(node, head);
      return;
    }
    for (const c of node.children) visit(c, head);
  };
  return (tree: any) => visit(tree);
}

