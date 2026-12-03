// What the truth-table UI (learn-truth.tsx) works out itself: a logic expression read from words, symbols or code,
// its table of every row, whether it is a tautology, its minterms and a sum-of-products form, and whether two
// expressions mean the same. No React here, so it is tested as it is (learn-logic-math-test.ts).

export type Op = 'and' | 'or' | 'xor' | 'nand' | 'nor' | 'implies' | 'iff';
export type Node = { t: 'var'; name: string } | { t: 'const'; v: boolean } | { t: 'not'; a: Node } | { t: 'bin'; op: Op; a: Node; b: Node };

export const MAX_VARS = 6;

// How tightly each operator binds: higher holds its operands closer. Implies leans right; the others lean left.
const PREC: Record<Op, number> = { iff: 1, implies: 2, or: 3, nor: 3, xor: 4, and: 5, nand: 5 };
const SYMBOL: Record<Op, string> = { and: '∧', or: '∨', xor: '⊕', nand: '⊼', nor: '⊽', implies: '→', iff: '↔' };
/** Operators whose grouping does not change the value, so a chain of them needs no brackets. */
const ASSOCIATIVE: Op[] = ['and', 'or', 'xor', 'iff'];

type Token = { k: 'var'; name: string; at: number } | { k: 'const'; v: boolean; at: number } | { k: 'not' | 'lp' | 'rp'; at: number } | { k: 'op'; op: Op; at: number };

// Words and signs for each operator, longest first so "<->" is not read as "<" then "->".
const SIGNS: [string, Op | 'not'][] = [
  ['<=>', 'iff'],
  ['<->', 'iff'],
  ['⇔', 'iff'],
  ['↔', 'iff'],
  ['≡', 'iff'],
  ['==', 'iff'],
  ['=>', 'implies'],
  ['->', 'implies'],
  ['⇒', 'implies'],
  ['→', 'implies'],
  ['⊃', 'implies'],
  ['&&', 'and'],
  ['||', 'or'],
  ['∧', 'and'],
  ['∨', 'or'],
  ['⊕', 'xor'],
  ['⊻', 'xor'],
  ['⊼', 'nand'],
  ['↑', 'nand'],
  ['⊽', 'nor'],
  ['↓', 'nor'],
  ['¬', 'not'],
  ['&', 'and'],
  ['·', 'and'],
  ['⋅', 'and'],
  ['*', 'and'],
  ['|', 'or'],
  ['+', 'or'],
  ['^', 'xor'],
  ['!', 'not'],
  ['~', 'not'],
  ['−', 'not'],
];
const WORDS: Record<string, Op | 'not' | boolean> = {
  and: 'and',
  or: 'or',
  not: 'not',
  xor: 'xor',
  nand: 'nand',
  nor: 'nor',
  implies: 'implies',
  imply: 'implies',
  iff: 'iff',
  xnor: 'iff',
  true: true,
  false: false,
};

export class LogicError extends Error {
  constructor(
    message: string,
    public at: number,
  ) {
    super(message);
  }
}

function tokens(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  scan: while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '(' || c === '[') {
      out.push({ k: 'lp', at: i++ });
      continue;
    }
    if (c === ')' || c === ']') {
      out.push({ k: 'rp', at: i++ });
      continue;
    }
    if (c === '⊤') {
      out.push({ k: 'const', v: true, at: i++ });
      continue;
    }
    if (c === '⊥') {
      out.push({ k: 'const', v: false, at: i++ });
      continue;
    }
    for (const [s, op] of SIGNS)
      if (src.startsWith(s, i)) {
        out.push(op === 'not' ? { k: 'not', at: i } : { k: 'op', op, at: i });
        i += s.length;
        continue scan;
      }
    const m = /^[A-Za-z_][A-Za-z0-9_]*|^[01](?![A-Za-z0-9_])/.exec(src.slice(i));
    if (!m) throw new LogicError(`Unexpected “${c}”`, i);
    const w = m[0];
    const word = WORDS[w.toLowerCase()];
    if (w === '1' || w === '0') out.push({ k: 'const', v: w === '1', at: i });
    else if (word === undefined) out.push({ k: 'var', name: w, at: i });
    else if (word === true || word === false) out.push({ k: 'const', v: word, at: i });
    else if (word === 'not') out.push({ k: 'not', at: i });
    else out.push({ k: 'op', op: word, at: i });
    i += w.length;
  }
  return out;
}

/** The expression as a tree; throws a LogicError saying what is wrong and where. */
export function parse(src: string): Node {
  const ts = tokens(src);
  if (!ts.length) throw new LogicError('Nothing to work out yet', 0);
  let p = 0;
  const peek = () => ts[p];
  const at = () => peek()?.at ?? src.length;
  const unary = (): Node => {
    const t = peek();
    if (!t) throw new LogicError('The expression ends too soon', src.length);
    if (t.k === 'not') {
      p++;
      return { t: 'not', a: unary() };
    }
    if (t.k === 'lp') {
      p++;
      const e = binary(0);
      if (peek()?.k !== 'rp') throw new LogicError('A bracket is not closed', at());
      p++;
      return e;
    }
    if (t.k === 'var') {
      p++;
      return { t: 'var', name: t.name };
    }
    if (t.k === 'const') {
      p++;
      return { t: 'const', v: t.v };
    }
    throw new LogicError(t.k === 'rp' ? 'A bracket has nothing in it' : 'An operator needs something before it', t.at);
  };
  const binary = (min: number): Node => {
    let left = unary();
    for (;;) {
      const t = peek();
      if (!t || t.k !== 'op' || PREC[t.op] < min) return left;
      p++;
      // Implies leans right (A → B → C is A → (B → C)); the others lean left.
      const right = binary(t.op === 'implies' ? PREC[t.op] : PREC[t.op] + 1);
      left = { t: 'bin', op: t.op, a: left, b: right };
    }
  };
  const e = binary(0);
  if (p < ts.length) {
    const t = ts[p];
    throw new LogicError(t.k === 'rp' ? 'A bracket is closed that was never opened' : t.k === 'var' || t.k === 'const' ? 'Two names side by side need an operator between them' : 'An operator is out of place', t.at);
  }
  return e;
}

/** The variables of an expression in the order they first appear. */
export function variables(n: Node, into: string[] = []): string[] {
  if (n.t === 'var') {
    if (!into.includes(n.name)) into.push(n.name);
  } else if (n.t === 'not') variables(n.a, into);
  else if (n.t === 'bin') {
    variables(n.a, into);
    variables(n.b, into);
  }
  return into;
}

const prec = (n: Node): number => (n.t === 'bin' ? PREC[n.op] : n.t === 'not' ? 9 : 10);

/** An expression written with the logic symbols and as few brackets as keep its meaning. */
export function show(n: Node): string {
  if (n.t === 'var') return n.name;
  if (n.t === 'const') return n.v ? '1' : '0';
  if (n.t === 'not') return `¬${n.a.t === 'bin' ? `(${show(n.a)})` : show(n.a)}`;
  const side = (c: Node, right: boolean) => {
    if (c.t !== 'bin') return show(c);
    const same = prec(c) === PREC[n.op];
    const bare = prec(c) > PREC[n.op] || (same && c.op === n.op && ASSOCIATIVE.includes(n.op)) || (same && n.op === 'implies' && right && c.op === 'implies');
    return bare ? show(c) : `(${show(c)})`;
  };
  return `${side(n.a, false)} ${SYMBOL[n.op]} ${side(n.b, true)}`;
}

export function apply(op: Op, a: boolean, b: boolean): boolean {
  switch (op) {
    case 'and':
      return a && b;
    case 'or':
      return a || b;
    case 'xor':
      return a !== b;
    case 'nand':
      return !(a && b);
    case 'nor':
      return !(a || b);
    case 'implies':
      return !a || b;
    case 'iff':
      return a === b;
  }
}

export function evaluate(n: Node, env: Record<string, boolean>): boolean {
  if (n.t === 'var') return !!env[n.name];
  if (n.t === 'const') return n.v;
  if (n.t === 'not') return !evaluate(n.a, env);
  return apply(n.op, evaluate(n.a, env), evaluate(n.b, env));
}

/** The parts of an expression that are neither a name nor a constant, smallest first, each once (by how it is written). */
export function subexpressions(n: Node): Node[] {
  const seen = new Set<string>();
  const out: Node[] = [];
  const walk = (x: Node) => {
    if (x.t === 'not') walk(x.a);
    else if (x.t === 'bin') {
      walk(x.a);
      walk(x.b);
    }
    if (x.t === 'var' || x.t === 'const') return;
    const s = show(x);
    if (!seen.has(s)) {
      seen.add(s);
      out.push(x);
    }
  };
  walk(n);
  return out;
}

export interface Row {
  /** The inputs, in the order of the variables; the first variable is the highest bit of `index`. */
  inputs: boolean[];
  index: number;
  /** The value of each sub-expression column. */
  parts: boolean[];
  out: boolean;
}

export interface Analysis {
  expr: Node;
  text: string;
  vars: string[];
  /** The sub-expressions written out, the last being the whole expression when it is not just a name. */
  columns: string[];
  rows: Row[];
  kind: 'tautology' | 'contradiction' | 'satisfiable';
  minterms: number[];
  maxterms: number[];
  /** The canonical sum of products (every minterm) and a simplified one. */
  sop: string;
  simplified: string;
}

function rowsOf(vars: string[], f: (env: Record<string, boolean>) => boolean[]): { inputs: boolean[]; index: number; values: boolean[] }[] {
  const n = vars.length;
  return Array.from({ length: 1 << n }, (_, index) => {
    const inputs = vars.map((_, i) => ((index >> (n - 1 - i)) & 1) === 1);
    const env: Record<string, boolean> = {};
    vars.forEach((v, i) => (env[v] = inputs[i]));
    return { inputs, index, values: f(env) };
  });
}

/** Reads an expression and works out everything about it. Throws a LogicError for what cannot be read or is too big. */
export function analyse(src: string): Analysis {
  const expr = parse(src);
  const vars = variables(expr);
  if (vars.length > MAX_VARS) throw new LogicError(`That has ${vars.length} variables: up to ${MAX_VARS} fit in a table`, 0);
  const subs = subexpressions(expr);
  const cols = subs.length ? subs : [expr];
  const rows: Row[] = rowsOf(vars, (env) => cols.map((c) => evaluate(c, env))).map((r) => ({ inputs: r.inputs, index: r.index, parts: r.values, out: evaluate(expr, Object.fromEntries(vars.map((v, i) => [v, r.inputs[i]]))) }));
  const minterms = rows.filter((r) => r.out).map((r) => r.index);
  const maxterms = rows.filter((r) => !r.out).map((r) => r.index);
  const kind = minterms.length === rows.length ? 'tautology' : minterms.length === 0 ? 'contradiction' : 'satisfiable';
  return { expr, text: show(expr), vars, columns: cols.map(show), rows, kind, minterms, maxterms, sop: canonical(vars, minterms), simplified: simplify(vars, minterms) };
}

const literal = (name: string, positive: boolean) => (positive ? name : `¬${name}`);

/** Every minterm as a product of all the variables, joined by ∨. */
export function canonical(vars: string[], minterms: number[]): string {
  if (!minterms.length) return '0';
  if (minterms.length === 1 << vars.length) return '1';
  const n = vars.length;
  const terms = minterms.map((m) => vars.map((v, i) => literal(v, ((m >> (n - 1 - i)) & 1) === 1)).join(' ∧ '));
  return terms.length === 1 ? terms[0] : terms.map((t) => (n > 1 ? `(${t})` : t)).join(' ∨ ');
}

interface Implicant {
  value: number;
  /** The bits that are free (either value covers them). */
  free: number;
}

/** Prime implicants by the Quine–McCluskey method. */
function primes(n: number, minterms: number[]): Implicant[] {
  let level: Implicant[] = minterms.map((m) => ({ value: m, free: 0 }));
  const result: Implicant[] = [];
  const key = (i: Implicant) => `${i.value}/${i.free}`;
  while (level.length) {
    const next = new Map<string, Implicant>();
    const used = new Set<string>();
    for (let a = 0; a < level.length; a++)
      for (let b = a + 1; b < level.length; b++) {
        const x = level[a];
        const y = level[b];
        if (x.free !== y.free) continue;
        const diff = x.value ^ y.value;
        if (diff && (diff & (diff - 1)) === 0) {
          const merged = { value: x.value & ~diff, free: x.free | diff };
          next.set(key(merged), merged);
          used.add(key(x));
          used.add(key(y));
        }
      }
    for (const i of level) if (!used.has(key(i))) result.push(i);
    level = [...next.values()];
  }
  void n;
  return result;
}

const covers = (i: Implicant, m: number) => (m & ~i.free) === i.value;

/** A short sum of products: the essential prime implicants, then the fewest more that cover the rest (found greedily). */
export function simplify(vars: string[], minterms: number[]): string {
  const n = vars.length;
  if (!minterms.length) return '0';
  if (minterms.length === 1 << n) return '1';
  const pis = primes(n, minterms);
  const chosen: Implicant[] = [];
  let left = [...minterms];
  for (const m of minterms) {
    const from = pis.filter((p) => covers(p, m));
    if (from.length === 1 && !chosen.includes(from[0])) chosen.push(from[0]);
  }
  left = left.filter((m) => !chosen.some((c) => covers(c, m)));
  while (left.length) {
    const best = pis.map((p) => ({ p, n: left.filter((m) => covers(p, m)).length })).sort((a, b) => b.n - a.n || popcount(b.p.free) - popcount(a.p.free))[0];
    chosen.push(best.p);
    left = left.filter((m) => !covers(best.p, m));
  }
  const term = (i: Implicant) => {
    const lits = vars.flatMap((v, k) => {
      const bit = 1 << (n - 1 - k);
      return i.free & bit ? [] : [literal(v, (i.value & bit) !== 0)];
    });
    return lits.join(' ∧ ');
  };
  // Terms that use the first variables come first.
  const all = (1 << n) - 1;
  const terms = [...chosen].sort((a, b) => (all & ~b.free) - (all & ~a.free) || a.value - b.value).map(term);
  return terms.length === 1 ? terms[0] : terms.map((t) => (t.includes('∧') ? `(${t})` : t)).join(' ∨ ');
}

const popcount = (x: number): number => (x ? (x & 1) + popcount(x >> 1) : 0);

export interface Comparison {
  vars: string[];
  a: Node;
  b: Node;
  rows: { inputs: boolean[]; index: number; a: boolean; b: boolean; differs: boolean }[];
  equivalent: boolean;
  /** The rows (by index) where they give different answers. */
  differing: number[];
}

/** Two expressions side by side over all the variables of either. */
export function compare(srcA: string, srcB: string): Comparison {
  const a = parse(srcA);
  const b = parse(srcB);
  const vars = variables(b, variables(a));
  if (vars.length > MAX_VARS) throw new LogicError(`Together they have ${vars.length} variables: up to ${MAX_VARS} fit in a table`, 0);
  const rows = rowsOf(vars, (env) => [evaluate(a, env), evaluate(b, env)]).map((r) => ({ inputs: r.inputs, index: r.index, a: r.values[0], b: r.values[1], differs: r.values[0] !== r.values[1] }));
  const differing = rows.filter((r) => r.differs).map((r) => r.index);
  return { vars, a, b, rows, equivalent: differing.length === 0, differing };
}
