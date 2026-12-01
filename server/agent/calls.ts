// A call's arguments read by the tool's own schema. Agents call the app's tools without the schema in front of them (Claude
// Code defers MCP tools behind ToolSearch and forgets a schema when the conversation is condensed), so they guess names
// ("paths" for files, "session" for key) and send lists as JSON text. fitCall puts what they meant where the schema has it;
// wrongIn and takes say what is still wrong and what the tool takes. A call that already fits is left exactly as it is.
import { MISFIT } from '../../shared/tool-notes.ts';
import { repairJson } from './repair.ts';

type Obj = Record<string, unknown>;
interface Schema {
  type?: string | string[];
  properties?: Record<string, unknown>;
  required?: unknown;
  items?: unknown;
  enum?: unknown[];
  minItems?: number;
}
type Kind = 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
const KINDS = ['string', 'number', 'integer', 'boolean', 'array', 'object'];

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isSchema = (s: unknown): s is Schema => isObj(s);
const combined = (s: Schema) => has(s, 'anyOf') || has(s, 'oneOf') || has(s, 'allOf') || has(s, '$ref');
const norm = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, '');
const names = (s: unknown): string[] => (Array.isArray(s) ? s.filter((x): x is string => typeof x === 'string') : []);

/** The one kind a schema says (null aside), or undefined when it says none, several, or leaves it to anyOf, oneOf, allOf or $ref. */
function kindOf(s: unknown): Kind | undefined {
  if (!isSchema(s) || combined(s)) return undefined;
  const ts = (Array.isArray(s.type) ? s.type : [s.type]).filter((t) => t && t !== 'null');
  return ts.length === 1 && KINDS.includes(ts[0] as string) ? (ts[0] as Kind) : undefined;
}

const propsOf = (s: Schema): Record<string, unknown> => (isObj(s.properties) ? s.properties : {});

// ---- other names ---------------------------------------------------------------------------------------

/** Property → the names it may come under, tried in order (compared without case and separators). A name that is a property of the schema is never taken. */
const OTHER: Record<string, string[]> = {
  path: ['file_path', 'file', 'filename', 'filepath', 'target_file', 'absolute_path', 'src'],
  file: ['path', 'file_path', 'filepath', 'filename', 'image', 'picture', 'screenshot', 'img', 'src'],
  url: ['link', 'href', 'uri', 'address'],
  urls: ['url', 'links', 'addresses'],
  text: ['content', 'message', 'body', 'note', 'memory', 'fact', 'markdown'],
  key: ['session', 'session_key', 'session_id', 'id'],
  id: ['page_id', 'key', 'uuid'],
  query: ['q', 'search', 'search_query', 'keywords', 'question', 'text'],
  queries: ['query', 'q'],
  question: ['ask', 'prompt', 'query', 'text'],
  html: ['content', 'page', 'code', 'body', 'source', 'markup'],
  markdown: ['content', 'text', 'body', 'md'],
  source: ['content', 'latex', 'tex', 'text'],
  label: ['title', 'name', 'caption', 'screen'],
  title: ['name', 'label', 'heading', 'subject'],
  name: ['title', 'label', 'id'],
  files: ['paths', 'file_paths', 'file_path', 'documents', 'attachments', 'items', 'file', 'path'],
  shots: ['screenshots', 'images', 'pictures', 'photos', 'files', 'paths', 'items'],
  brief: ['prompt', 'task', 'instructions', 'message', 'description'],
  did: ['done', 'summary', 'report', 'what'],
  ways: ['options', 'choices'],
  command: ['cmd', 'script', 'shell', 'code'],
  items: ['list', 'entries', 'rows'],
  prompt: ['text', 'description', 'message'],
  message: ['text', 'content', 'body'],
  summary: ['text', 'description'],
  // What the app's other tools need (their required properties).
  steps: ['plan', 'items', 'tasks', 'todos'],
  todos: ['plan', 'items', 'tasks', 'steps'],
  checks: ['criteria', 'tests'],
  why: ['reason', 'rationale'],
  reason: ['why', 'rationale'],
  answer: ['text', 'content', 'reply'],
  code: ['source', 'script', 'content'],
  words: ['text'],
  idea: ['text', 'description'],
  pages: ['paths', 'files'],
  patch: ['diff'],
};

// ---- text that holds a value ----------------------------------------------------------------------------

/** What text written as JSON holds (a list or an object); only text that opens and closes like one is read, so "[WIP] fix it" stays text. */
function jsonText(v: string): unknown[] | Obj | undefined {
  const t = v.trim();
  const open = t[0];
  if ((open !== '[' || !t.endsWith(']')) && (open !== '{' || !t.endsWith('}'))) return undefined;
  let r: unknown;
  try {
    r = JSON.parse(t);
  } catch {
    r = repairJson(t).value;
  }
  return Array.isArray(r) || isObj(r) ? r : undefined;
}

const looksAddress = (t: string) => /^([a-z][a-z0-9+.-]*:\/\/|www\.)\S+$/i.test(t.trim());
function looksPath(t: string): boolean {
  const s = t.trim();
  if (!s || s.length > 1024 || /[\r\n]/.test(s)) return false;
  return /^(~|\.{1,2})?[\\/]/.test(s) || /^[a-z]:[\\/]/i.test(s) || looksAddress(s) || /^[\w.@+-]+(\/[\w.@+ -]+)+$/.test(s) || /^[^\s/\\]+\.[a-z0-9]{1,6}$/i.test(s);
}
const isIdName = (n: string) => n === 'id' || n === 'key' || /(_id|Id|_key)$/.test(n);

/** The property of an object schema that stands for it when only text is given: the first required text, else the first of the usual ones, else the only text. */
function mainOf(s: unknown): string | undefined {
  if (!isSchema(s) || kindOf(s) !== 'object') return undefined;
  const props = propsOf(s);
  const text = Object.keys(props).filter((k) => kindOf(props[k]) === 'string');
  return names(s.required).find((k) => text.includes(k)) ?? ['path', 'file', 'url', 'name', 'title', 'label', 'text', 'id', 'key'].find((k) => text.includes(k)) ?? (text.length === 1 ? text[0] : undefined);
}

// ---- values by their type (R2) --------------------------------------------------------------------------

const toNumber = (v: unknown, kind: Kind): unknown => {
  if (typeof v !== 'string' || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(v.trim())) return v;
  const n = Number(v.trim());
  return kind === 'integer' && !Number.isInteger(n) ? v : n;
};
const toBool = (v: unknown): unknown => {
  const t = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return t === 'true' || t === 'yes' ? true : t === 'false' || t === 'no' ? false : v;
};
const toText = (v: unknown): unknown => (typeof v === 'number' || typeof v === 'boolean' ? String(v) : Array.isArray(v) && v.length === 1 && typeof v[0] === 'string' ? v[0] : v);

/** Text equal to one of the schema's values when case, spaces, dashes and underscores are ignored: that value. */
function toEnum(v: unknown, s: Schema): unknown {
  if (typeof v !== 'string' || !Array.isArray(s.enum) || s.enum.includes(v)) return v;
  return s.enum.find((e) => typeof e === 'string' && norm(e) === norm(v)) ?? v;
}

const untyped = (s: unknown) => s === undefined || (isSchema(s) && !combined(s) && s.type === undefined);

function toList(v: unknown, s: Schema): unknown {
  let list: unknown[];
  if (typeof v === 'string') {
    const t = v.trim();
    const parsed = jsonText(t);
    const ik = kindOf(s.items);
    if (Array.isArray(parsed)) list = parsed;
    else if (parsed && ik === 'object') list = [parsed];
    // Plain text is a list of one only where it cannot be a list the tool reads itself (secrets "A, B", ids "a b", terms "1, 2, 3",
    // lines): one word for a list of text, one line for a list of objects. Other text stays as it was given.
    else if (!t) return v;
    else if (untyped(s.items) || ik === 'string') {
      if (!/^[^\s,;]+$/.test(t)) return v;
      list = [t];
    } else if (ik === 'object' && mainOf(s.items) && !/[\r\n]/.test(t)) list = [{ [mainOf(s.items)!]: t }];
    else return v;
  } else if (Array.isArray(v)) list = v;
  else if (isObj(v) && kindOf(s.items) === 'object') list = [v];
  else return v;
  return list.map((el) => toItem(el, s.items));
}

function toItem(el: unknown, items: unknown): unknown {
  if (kindOf(items) !== 'object' || !isSchema(items)) return convert(el, items);
  if (isObj(el)) return fitObject(el, items);
  if (typeof el !== 'string') return el;
  const parsed = jsonText(el);
  if (isObj(parsed)) return fitObject(parsed, items);
  const main = mainOf(items);
  return main && el.trim() ? { [main]: el.trim() } : el;
}

/** A value by its schema: numbers and booleans written as text, JSON text as the list or object, one thing as a list of one, an enum's value in other letters. */
function convert(v: unknown, s: unknown): unknown {
  if (v === null || v === undefined || !isSchema(s)) return v;
  const k = kindOf(s);
  if (!k) return v;
  let out: unknown = v;
  if (k === 'number' || k === 'integer') out = toNumber(v, k);
  else if (k === 'boolean') out = toBool(v);
  else if (k === 'string') out = toText(v);
  else if (k === 'array') out = toList(v, s);
  else if (typeof v === 'string') {
    const parsed = jsonText(v);
    out = isObj(parsed) ? fitObject(parsed, s) : v;
  } else if (isObj(v)) out = fitObject(v, s);
  return toEnum(out, s);
}

// ---- an object by its schema (R1, R3, R2) ----------------------------------------------------------------

const related = (a: string, b: string) => a === b || a + 's' === b || b + 's' === a || a + 'es' === b || b + 'es' === a || (a.endsWith('y') && a.slice(0, -1) + 'ies' === b) || (b.endsWith('y') && b.slice(0, -1) + 'ies' === a);

/** R1: a key that is not a property but is one in other case or separators, or in the singular or plural: renamed (when that property is not given). */
function spell(given: Obj, props: Record<string, unknown>): Obj {
  const keys = Object.keys(given);
  const taken = new Set(keys.filter((k) => has(props, k) && given[k] !== undefined));
  const rename = new Map<string, string>();
  for (const same of [true, false])
    for (const k of keys) {
      if (has(props, k) || rename.has(k)) continue;
      // Only to a property the value can be the value of: "query" is no "queries" when it is a sentence the tool reads as one.
      const p = Object.keys(props).find((p) => !taken.has(p) && (same ? norm(p) === norm(k) : related(norm(p), norm(k))) && fits(given[k], props[p], p, false));
      if (p) {
        rename.set(k, p);
        taken.add(p);
      }
    }
  return rename.size ? Object.fromEntries(keys.map((k) => [rename.get(k) ?? k, given[k]])) : { ...given };
}

/** Whether a value can be what a property takes (after R2); by elimination it must also be the same kind of thing, in plain words. */
function fits(v: unknown, s: unknown, name: string, strict: boolean): boolean {
  if (v === null || v === undefined || !isSchema(s)) return false;
  const k = kindOf(s);
  if (!k) return !strict;
  const c = convert(v, s);
  if (k === 'string') {
    if (typeof c !== 'string' || !c.trim() || (strict && typeof v !== 'string')) return false;
    if (Array.isArray(s.enum) && !s.enum.includes(c)) return false;
    return !strict || ((!isIdName(name) || /^\S+$/.test(c)) && (name !== 'url' || looksAddress(c)));
  }
  if (k === 'number' || k === 'integer') return typeof c === 'number';
  if (k === 'boolean') return typeof c === 'boolean';
  if (k === 'object') return isObj(c);
  if (!Array.isArray(c)) return false;
  if (strict && typeof v === 'string') {
    if (jsonText(v)) return true;
    const main = mainOf(s.items);
    return (main === 'path' || main === 'file' || main === 'url') && looksPath(v);
  }
  return !(strict && name === 'urls') || c.every((x) => typeof x === 'string' && looksAddress(x));
}

/** R3: required properties still missing, taken from keys the schema does not have: by other names, then (one and one) by elimination. */
function fill(out: Obj, schema: Schema, props: Record<string, unknown>): void {
  const required = names(schema.required).filter((p) => has(props, p));
  const missing = () => required.filter((p) => out[p] === undefined);
  const unknown = () => Object.keys(out).filter((k) => !has(props, k));
  const take = (p: string, u: string | undefined) => {
    if (u === undefined) return false;
    out[p] = out[u];
    delete out[u];
    return true;
  };
  for (const p of missing()) {
    for (const n of OTHER[p] ?? []) {
      if (has(props, n)) continue;
      if (take(p, unknown().find((k) => norm(k) === norm(n) && fits(out[k], props[p], p, false)))) break;
    }
    if (p === 'id' && out[p] === undefined) take(p, unknown().find((k) => /(_id|Id)$/.test(k) && fits(out[k], props[p], p, false)));
  }
  const m = missing();
  const u = unknown();
  if (m.length === 1 && u.length === 1 && fits(out[u[0]], props[m[0]], m[0], true)) take(m[0], u[0]);
}

function fitObject(given: Obj, schema: Schema): Obj {
  const props = propsOf(schema);
  if (!Object.keys(props).length) return { ...given };
  const out = spell(given, props);
  fill(out, schema, props);
  for (const k of Object.keys(out)) if (has(props, k) && out[k] !== undefined) out[k] = convert(out[k], props[k]);
  return out;
}

const WRAPPERS = ['arguments', 'args', 'input', 'params', 'parameters', 'payload'];

/** The arguments inside a wrapper ({"arguments": {…}}), when the call has nothing else and the schema has none of that name. */
function unwrap(given: Obj, props: Record<string, unknown>): Obj {
  const keys = Object.keys(given);
  if (keys.length !== 1 || has(props, keys[0]) || !WRAPPERS.includes(norm(keys[0]))) return given;
  const v = given[keys[0]];
  const inner = typeof v === 'string' ? jsonText(v) : v;
  return isObj(inner) && Object.keys(inner).some((k) => has(props, k)) ? inner : given;
}

/** A call's arguments read by the tool's schema: what it takes under another name, a list as JSON text, a number as text. A call that fits is left as it is. */
export function fitCall(given: unknown, schema: any): Record<string, any> {
  try {
    let g: unknown = given;
    if (typeof g === 'string') g = repairJson(g).value;
    if (!isObj(g)) return {};
    const s: Schema = isSchema(schema) ? schema : {};
    return fitObject(unwrap(g, propsOf(s)), s);
  } catch {
    return isObj(given) ? { ...given } : {};
  }
}

// ---- what is still wrong ----------------------------------------------------------------------------------

const MAX_WRONG = 5;
const show = (v: unknown) => {
  const t = (JSON.stringify(v) ?? String(v)).replace(/\s+/g, ' ');
  return t.length > 60 ? `${t.slice(0, 59)}…` : t;
};
const WANTED: Record<Kind, string> = { string: 'text', number: 'a number', integer: 'a whole number', boolean: 'true or false', array: 'a list', object: 'an object' };

/** What a value is, as short as it can be said next to what was wanted. */
function got(v: unknown, want: Kind): string {
  if (Array.isArray(v)) return 'a list';
  if (isObj(v)) return 'an object';
  if (want === 'array' || want === 'object') return typeof v === 'string' ? 'text' : typeof v === 'number' ? 'a number' : typeof v === 'boolean' ? 'true or false' : 'nothing';
  return show(v);
}

const enumText = (e: unknown[]) => e.slice(0, 8).map((x) => JSON.stringify(x)).join(', ') + (e.length > 8 ? ', …' : '');

function checkValue(v: unknown, s: unknown, at: string, out: string[]): void {
  const k = kindOf(s);
  if (!k || !isSchema(s) || out.length >= MAX_WRONG) return;
  const bad = () => void out.push(`${at} must be ${WANTED[k]}, not ${got(v, k)}`);
  if (k === 'string') {
    if (typeof v !== 'string') return bad();
  } else if (k === 'number' || k === 'integer') {
    if (typeof v !== 'number' || !Number.isFinite(v)) return bad();
    if (k === 'integer' && !Number.isInteger(v)) return void out.push(`${at} must be a whole number, not ${v}`);
  } else if (k === 'boolean') {
    if (typeof v !== 'boolean') return bad();
  } else if (k === 'array') {
    if (!Array.isArray(v)) return bad();
    const min = typeof s.minItems === 'number' ? s.minItems : 0;
    if (v.length < min) return void out.push(v.length ? `${at} has ${v.length}: it needs at least ${min}` : `${at} is empty: it needs at least ${min === 1 ? 'one' : min}`);
    v.slice(0, 20).forEach((el, i) => (kindOf(s.items) === 'object' && !isObj(el) ? out.push(`${at}[${i}] must be an object, not ${got(el, 'object')}`) : checkValue(el, s.items, `${at}[${i}]`, out)));
    return;
  } else if (!isObj(v)) return bad();
  else return checkObject(v, s, `${at}.`, out);
  if (Array.isArray(s.enum) && !s.enum.includes(v)) out.push(`${at} must be one of ${enumText(s.enum)}, not ${show(v)}`);
}

function checkObject(args: Obj, schema: Schema, at: string, out: string[]): void {
  const props = propsOf(schema);
  const required = names(schema.required);
  for (const p of required) {
    const v = args[p];
    if (v === undefined) out.push(`${at}${p} is missing`);
    else if (kindOf(props[p]) === 'string' && typeof v === 'string' && !v.trim()) out.push(`${at}${p} is empty`);
  }
  for (const k of Object.keys(props)) {
    const v = args[k];
    if (v === undefined || (v === null && !required.includes(k)) || (v === null && JSON.stringify(props[k]).includes('"null"'))) continue;
    if (v === null) out.push(`${at}${k} must be ${WANTED[kindOf(props[k]) ?? 'string']}, not null`);
    else checkValue(v, props[k], `${at}${k}`, out);
  }
}

/** What is still wrong with a call, in words ("files is missing", "shots is empty", "limit must be a number, not \"x\""); [] when nothing is. At most 5. */
export function wrongIn(args: Record<string, any>, schema: any): string[] {
  try {
    if (!isSchema(schema) || !isObj(args)) return [];
    const out: string[] = [];
    checkObject(args, schema, '', out);
    const props = propsOf(schema);
    const extra = Object.keys(args).filter((k) => !has(props, k));
    // A missing property and keys the tool does not have: say which, since one is probably the other.
    if (extra.length && names(schema.required).some((p) => args[p] === undefined)) return [...out.slice(0, MAX_WRONG - 1), `it has no ${extra.slice(0, 4).join(' or ')}`];
    return out.slice(0, MAX_WRONG);
  } catch {
    return [];
  }
}

// ---- what a tool takes ----------------------------------------------------------------------------------------

const MAX_TAKES = 1200;
type Detail = 'full' | 'flat' | 'kinds';

function render(s: unknown, level: number, detail: Detail): string {
  if (!isSchema(s) || combined(s)) return 'any';
  const types = (Array.isArray(s.type) ? s.type : s.type ? [s.type] : []).filter((t): t is string => typeof t === 'string');
  const k = kindOf(s);
  if (Array.isArray(s.enum) && s.enum.length && (!k || (k !== 'array' && k !== 'object'))) {
    if (detail === 'kinds') return k === 'number' || k === 'integer' ? 'number' : 'string';
    return s.enum.slice(0, 8).map((e) => JSON.stringify(e)).join(' | ') + (s.enum.length > 8 ? ' | …' : '');
  }
  if (!types.length) return 'any';
  return types.map((t) => one(t, s, level, detail)).join(' | ');
}

function one(t: string, s: Schema, level: number, detail: Detail): string {
  if (t === 'integer') return 'number';
  if (t === 'array') {
    if (detail === 'kinds') return 'list';
    const inner = render(s.items, level + 1, detail);
    if (!s.items) return 'any[]';
    if (kindOf(s.items) === 'object') return Object.keys(propsOf(s.items as Schema)).length ? (inner === 'object' ? '[object]' : `[${inner}]`) : 'object[]';
    return inner.includes(' | ') ? `(${inner})[]` : `${inner}[]`;
  }
  if (t === 'object') {
    const props = propsOf(s);
    const keys = Object.keys(props);
    if (!keys.length || (level >= 1 && detail !== 'full')) return 'object';
    const need = new Set(names(s.required));
    return `{ ${keys.map((k) => `${k}${need.has(k) ? '' : '?'}: ${render(props[k], level + 1, detail)}`).join(', ')} }`;
  }
  return t;
}

/** What a tool takes, on one line: { files: [{ path: string, caption?: string }] }. */
export function takes(schema: any): string {
  try {
    if (isSchema(schema) && kindOf(schema) === 'object' && !Object.keys(propsOf(schema)).length) return '{}';
    for (const detail of ['full', 'flat', 'kinds'] as const) {
      const t = render(schema, 0, detail);
      if (t.length <= MAX_TAKES) return t;
    }
    return `${render(schema, 0, 'kinds').slice(0, MAX_TAKES - 1)}…`;
  } catch {
    return 'any';
  }
}

/** What the agent is told with a failed call that does not fit. Starts with MISFIT (shared/tool-notes.ts). */
export function misfitNote(name: string, schema: any, wrong: string[]): string {
  return `${MISFIT} ${name} takes: ${wrong.join('; ')}. It takes ${takes(schema)}. Call it again that way.`;
}
