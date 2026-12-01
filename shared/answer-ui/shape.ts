// An answer UI's data type (its spec's `shape`, the TypeScript-like text agents read) as a tree, so that what it says can
// be checked and worked with: a card's data against it (fit.ts, shared/boards.ts). The text stays the one place a type is
// written down; every UI's is read here, and the tests hold each UI's example to it.
import type { AnswerUiSpec } from './types.ts';

export type ObjType = { k: 'obj'; fields: Record<string, { optional: boolean; type: UiType }> };
export type UiType =
  | ObjType
  | { k: 'list'; of: UiType }
  | { k: 'union'; of: UiType[] }
  /** A word it may be, as it is written ("high"). */
  | { k: 'word'; word: string }
  | { k: 'record'; of: UiType }
  | { k: 'tuple'; of: UiType[] }
  /** A plain kind (string, md, number…), or a type of the same shape by its name (Fact). */
  | { k: 'name'; name: string };

export interface UiShape {
  /** What the data may be: one object, or one of several (pros-cons: one subject's, or several options'). */
  forms: ObjType[];
  /** The types it names: Fact = { … }. */
  named: Record<string, UiType>;
}

/** A shape's text read: its notes (// …) and the sentences around its types are passed over. */
export function readShape(text: string): UiShape {
  const s = text.replace(/\/\/[^\n]*/g, '');
  let i = 0;
  const space = () => {
    while (i < s.length && /[\s;]/.test(s[i])) i++;
  };
  const word = () => {
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
    if (m) i += m[0].length;
    return m?.[0];
  };
  const expect = (ch: string) => {
    space();
    if (s[i] !== ch) throw new Error(`“${ch}” expected at “${s.slice(i, i + 30)}”`);
    i++;
  };
  const type = (): UiType => {
    space();
    if (s[i] === '|') i++;
    const parts = [postfix()];
    for (;;) {
      const at = i;
      space();
      if (s[i] !== '|') {
        i = at;
        break;
      }
      i++;
      parts.push(postfix());
    }
    return parts.length > 1 ? { k: 'union', of: parts } : parts[0];
  };
  const postfix = (): UiType => {
    let t = plain();
    while (s.startsWith('[]', i)) {
      i += 2;
      t = { k: 'list', of: t };
    }
    return t;
  };
  const plain = (): UiType => {
    space();
    if (s[i] === '{') return object();
    if (s[i] === '(') {
      i++;
      const t = type();
      expect(')');
      return t;
    }
    if (s[i] === '[') {
      i++;
      const of: UiType[] = [];
      for (;;) {
        space();
        if (s[i] === ']') break;
        of.push(type());
        space();
        if (s[i] === ',') i++;
      }
      i++;
      return { k: 'tuple', of };
    }
    if (s[i] === '"') {
      const end = s.indexOf('"', i + 1);
      const w = s.slice(i + 1, end);
      i = end + 1;
      return { k: 'word', word: w };
    }
    const n = word();
    if (!n) throw new Error(`a type expected at “${s.slice(i, i + 30)}”`);
    if (n === 'Record' && s[i] === '<') {
      i++;
      type();
      expect(',');
      const of = type();
      expect('>');
      return { k: 'record', of };
    }
    return { k: 'name', name: n };
  };
  const object = (): ObjType => {
    i++;
    const fields: ObjType['fields'] = {};
    for (;;) {
      space();
      if (s[i] === ',') {
        i++;
        continue;
      }
      if (s[i] === '}') break;
      const n = word();
      if (!n) throw new Error(`a field expected at “${s.slice(i, i + 30)}”`);
      space();
      const optional = s[i] === '?';
      if (optional) i++;
      expect(':');
      fields[n] = { optional, type: type() };
    }
    i++;
    return { k: 'obj', fields };
  };
  const forms: ObjType[] = [];
  const named: Record<string, UiType> = {};
  while (i < s.length) {
    space();
    if (s[i] === '{') {
      forms.push(object());
      continue;
    }
    const m = /^([A-Z][A-Za-z]*) = /.exec(s.slice(i));
    if (m) {
      i += m[0].length;
      named[m[1]] = type();
      continue;
    }
    // A sentence about it: on to the next line.
    const nl = s.indexOf('\n', i);
    if (nl < 0) break;
    i = nl + 1;
  }
  return { forms, named };
}

const shapes = new Map<string, UiShape>();

/** A UI's type, read once. */
export function shapeOf(spec: Pick<AnswerUiSpec, 'id' | 'shape'>): UiShape {
  let got = shapes.get(spec.id);
  if (!got) {
    try {
      got = readShape(spec.shape);
    } catch {
      // A shape written another way (the tests catch one): a type that takes anything, so its card draws as before.
      got = { forms: [], named: {} };
    }
    shapes.set(spec.id, got);
  }
  return got;
}
