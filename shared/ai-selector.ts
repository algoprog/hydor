// The selectors an AI site's adapter may use (catalog/ai-sites/): a subset every browser reads and the tests' small matcher
// can read too. Parsed here, so a selector outside the subset is refused rather than meaning something else in a test.

export interface AttrTest {
  name: string;
  op?: '=' | '^=' | '*=' | '$=';
  value?: string;
}

export interface Compound {
  tag?: string;
  id?: string;
  classes: string[];
  attrs: AttrTest[];
  not: Compound[];
}

export interface Complex {
  /** The compounds, outermost first. */
  parts: Compound[];
  /** Between parts[i] and parts[i+1]: ' ' (somewhere inside) or '>' (its child). */
  joins: (' ' | '>')[];
}

const IDENT = /^[A-Za-z_-][A-Za-z0-9_-]*/;

/** One selector of the subset, read; null when it is outside it (or empty). No comma lists: an adapter lists selectors. */
export function parseSelector(text: string): Complex | null {
  if (typeof text !== 'string' || !text || text.length > 300 || /[{};<,\\]|\/\*|^\s*@/.test(text)) return null;
  let s = text.trim();
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(s);
    if (m) s = s.slice(m[0].length);
    return m;
  };
  const compound = (inNot: boolean): Compound | null => {
    const c: Compound = { classes: [], attrs: [], not: [] };
    let any = false;
    const tag = take(/^(?:[A-Za-z][A-Za-z0-9-]*|\*)/);
    if (tag) {
      if (tag[0] !== '*') c.tag = tag[0].toLowerCase();
      any = true;
    }
    for (;;) {
      if (take(/^#/)) {
        const m = take(IDENT);
        if (!m) return null;
        c.id = m[0];
      } else if (take(/^\./)) {
        const m = take(IDENT);
        if (!m) return null;
        c.classes.push(m[0]);
      } else if (s.startsWith('[')) {
        const m = take(/^\[([A-Za-z_][A-Za-z0-9_:-]*)(?:([\^*$]?=)"([^"\]]*)")?\]/);
        if (!m) return null;
        c.attrs.push(m[2] ? { name: m[1].toLowerCase(), op: m[2] as AttrTest['op'], value: m[3] } : { name: m[1].toLowerCase() });
      } else if (!inNot && take(/^:not\(/)) {
        const n = compound(true);
        if (!n || !take(/^\)/)) return null;
        c.not.push(n);
      } else break;
      any = true;
    }
    return any ? c : null;
  };
  const out: Complex = { parts: [], joins: [] };
  for (;;) {
    const c = compound(false);
    if (!c) return null;
    out.parts.push(c);
    if (!s) return out;
    const j = take(/^(\s*>\s*|\s+)/);
    if (!j) return null;
    out.joins.push(j[1].includes('>') ? '>' : ' ');
  }
}

export const safeAiSelector = (s: unknown): s is string => typeof s === 'string' && !!parseSelector(s);
