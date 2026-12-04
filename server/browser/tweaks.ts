// Your own site tweaks (Change this site… and Pick what to hide): a table of the app's database, the check every style sheet and selector
// passes before it is kept or tried, and their compile into the rules the desktop app's frames take (server/browser/tweaks-index.ts gets
// them as a source). Private to you: the routes are under /api/browser/browsing/, which agents are refused, and nothing here is copied into
// a project, memory or a session.
//
// A tweak can only change how a page looks: it cannot read the page, call out or send anything. So a style sheet may not import, declare a
// font or a namespace, use a function that fetches (url() but for a data: picture, image-set(), src(), cross-fade()), or the old ways of
// running code (expression(), behavior, -moz-binding); it is at most 20 KB and 200 selectors, and no selector of it matches html or body
// alone. What is checked is the sheet as a browser reads it: comments gone and escapes read, so that none of these can be spelt another way.
import crypto from 'node:crypto';
import { patternRegex } from '../../shared/serp.ts';
import type { CompiledTweak, OwnTweakSource, StoredRule, Tweak, TweakRule } from '../../shared/tweaks.ts';
import { HttpError } from '../auth.ts';
import type { DB } from '../db.ts';
import { forgetHealth } from './tweaks-health.ts';

/** The most bytes of a style sheet, and of one tweak's rules as the app puts them in. */
export const CSS_MAX = 20 * 1024;
/** The most selectors of a style sheet, and of one tweak. */
export const SELECTORS_MAX = 200;
const SELECTOR_MAX = 400;
const RULES_MAX = 40;
const NAME_MAX = 80;
const WHAT_MAX = 80;
const WORDS_KEPT = 600;
/** The most tweaks kept (the desktop app takes as many). */
export const TWEAKS_MAX = 500;

// ---- reading CSS ----------------------------------------------------------------------------------------------------

/** The sheet without its comments (those inside strings stay: they are words). Null when a string or a comment never ends. */
function withoutComments(css: string): string | null {
  let out = '';
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end < 0) return null;
      out += ' ';
      i = end + 1;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      for (; j < css.length && css[j] !== c; j++) {
        if (css[j] === '\\') j++;
        else if (css[j] === '\n') return null;
      }
      if (j >= css.length) return null;
      out += css.slice(i, j + 1);
      i = j;
    } else if (c === '\\') {
      out += css.slice(i, i + 2);
      i++;
    } else out += c;
  }
  return out;
}

/** CSS with its escapes read (`\75 rl(` is `url(`): what a browser would take its names to be. */
function unescapeCss(css: string): string {
  return css.replace(/\\(?:([0-9a-fA-F]{1,6})[ \t\n\f\r]?|(\r\n|[\n\f\r])|([\s\S]))/g, (_m, hex, newline, other) => {
    if (hex) {
      const n = parseInt(hex, 16);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '�';
    }
    return newline ? '' : other;
  });
}

/** Where the bracket or quote opened at `i` closes, or -1. */
function closing(s: string, i: number): number {
  const open = s[i];
  if (open === '"' || open === "'") {
    for (let j = i + 1; j < s.length; j++) {
      if (s[j] === '\\') j++;
      else if (s[j] === open) return j;
    }
    return -1;
  }
  const close = open === '(' ? ')' : open === '[' ? ']' : '}';
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') j++;
    else if (c === close) return j;
    else if (c === '(' || c === '[' || c === '{' || c === '"' || c === "'") {
      j = closing(s, j);
      if (j < 0) return -1;
    } else if (c === ')' || c === ']' || c === '}') return -1;
  }
  return -1;
}

/** `text` cut at `sep` where it stands outside brackets and strings. Null when a bracket or a string is not closed. */
function split(text: string, sep: string): string[] | null {
  const out: string[] = [];
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '(' || c === '[' || c === '{' || c === '"' || c === "'") {
      i = closing(text, i);
      if (i < 0) return null;
    } else if (c === ')' || c === ']' || c === '}') return null;
    else if (c === sep) {
      out.push(text.slice(from, i));
      from = i + 1;
    }
  }
  out.push(text.slice(from));
  return out;
}

/** Whether declarations open a block of their own: a rule nested in the rule, whose selectors would go unread. */
function holdsBlock(body: string): boolean {
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '\\') i++;
    else if (c === '(' || c === '[' || c === '"' || c === "'") {
      i = closing(body, i);
      if (i < 0) return true;
    } else if (c === '{') return true;
  }
  return false;
}

/** One block of a sheet: a style rule (`selectors` and its declarations) or an at-rule that holds more of them. */
type Node = { selectors: string[]; body: string } | { at: string; head: string; nodes: Node[] } | { at: string; head: string; raw: string };

/** At-rules that hold style rules, and those kept as written. */
const GROUPS = new Set(['media', 'supports', 'container', 'layer', 'starting-style']);
const FRAMES = new Set(['keyframes', '-webkit-keyframes']);

/** The sheet as blocks, or why it cannot be read as one. */
function parse(css: string, depth = 0): Node[] | string {
  if (depth > 4) return 'rules are nested too deeply';
  const nodes: Node[] = [];
  let i = 0;
  while (i < css.length) {
    if (/\s/.test(css[i])) {
      i++;
      continue;
    }
    // Up to the block, or the semicolon of a statement.
    let j = i;
    for (; j < css.length && css[j] !== '{' && css[j] !== ';'; j++) {
      const c = css[j];
      if (c === '\\') j++;
      else if (c === '(' || c === '[' || c === '"' || c === "'") {
        j = closing(css, j);
        if (j < 0) return 'a bracket or a string is not closed';
      } else if (c === '}') return 'a bracket is closed that was never opened';
    }
    if (j >= css.length) return 'the last rule has no declarations';
    const head = css.slice(i, j).trim();
    if (css[j] === ';') {
      if (head.startsWith('@layer')) {
        nodes.push({ at: 'layer', head, raw: ';' });
        i = j + 1;
        continue;
      }
      return head.startsWith('@') ? `${head.split(/\s/)[0]} is not allowed` : 'there is a line that is not a rule';
    }
    const end = closing(css, j);
    if (end < 0) return 'a bracket is not closed';
    const body = css.slice(j + 1, end);
    if (head.startsWith('@')) {
      const at = unescapeCss(head.slice(1).split(/[\s(]/)[0]).toLowerCase();
      if (GROUPS.has(at)) {
        const inner = parse(body, depth + 1);
        if (typeof inner === 'string') return inner;
        nodes.push({ at, head, nodes: inner });
      } else if (FRAMES.has(at)) nodes.push({ at, head, raw: `{${body}}` });
      else return `@${at} is not allowed`;
    } else {
      const selectors = split(head, ',')?.map((s) => s.trim());
      if (!selectors || selectors.some((s) => !s)) return 'a selector is empty';
      if (holdsBlock(body)) return 'a rule inside a rule is not allowed';
      nodes.push({ selectors, body });
    }
    i = end + 1;
  }
  return nodes;
}

// ---- selectors ------------------------------------------------------------------------------------------------------

/** The last compound of a selector (what it is about), and whether others come before it. */
function subjectOf(selector: string): { subject: string; alone: boolean } {
  let from = 0;
  let alone = true;
  const s = selector.trim();
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') i++;
    else if (c === '(' || c === '[' || c === '"' || c === "'") {
      const end = closing(s, i);
      if (end < 0) break;
      i = end;
    } else if (/[\s>+~]/.test(c)) {
      from = i + 1;
      alone = false;
    }
  }
  return { subject: s.slice(from), alone };
}

/** The simple selectors of a compound, in the order written: `body.dark:not(.x)` → body, .dark, :not(.x). */
function simples(compound: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (let i = 0; i < compound.length; i++) {
    const c = compound[i];
    if (c === '\\') i++;
    else if (c === '(' || c === '[' || c === '"' || c === "'") {
      const end = closing(compound, i);
      if (end < 0) break;
      if (c === '[' && i > from) {
        out.push(compound.slice(from, i));
        from = i;
      }
      i = end;
    } else if ((c === '.' || c === '#' || c === ':') && i > from && !(c === ':' && compound[i - 1] === ':')) {
      out.push(compound.slice(from, i));
      from = i;
    }
  }
  out.push(compound.slice(from));
  return out.filter(Boolean);
}

/** Whether a selector matches html or body alone: its subject names them, or says nothing that would tell another element from them. */
function wholePage(selector: string, depth = 0): boolean {
  const { subject, alone } = subjectOf(unescapeCss(selector));
  const parts = simples(subject);
  let names = false;
  for (const p of parts) {
    const low = p.toLowerCase();
    if (low === 'html' || low === 'body' || low === ':root') return true;
    if (/^(?:\*\|)?[a-z]/i.test(p) || p.startsWith('.') || p.startsWith('#') || p.startsWith('[')) names = true;
    // :is() and :where() are what they hold.
    const any = /^:(?:is|where|-webkit-any|-moz-any)\(([\s\S]*)\)$/i.exec(p);
    if (any && depth < 3) {
      const list = split(any[1], ',') ?? [];
      if (list.some((s) => wholePage(s, depth + 1))) return true;
      names = true;
    }
  }
  // Nothing but `*`, `:not(…)`, `:first-child`…: after a combinator it is about some child; alone it takes in the page itself.
  return !names && alone;
}

/** Why a selector may not be used in a rule, or null. */
export function selectorProblem(selector: unknown): string | null {
  if (typeof selector !== 'string' || !selector.trim()) return 'an empty selector';
  const s = selector.trim();
  if (s.length > SELECTOR_MAX) return 'a selector longer than 400 characters';
  const plain = withoutComments(s);
  if (plain === null || plain !== s) return 'a selector with a comment or an unclosed string';
  if (/[{};<\n\r\f]|^@/.test(s) || /\\0|\\(?:3c|7b|7d)/i.test(s)) return 'a selector that is not one';
  const list = split(s, ',');
  if (!list || list.length !== 1) return 'a selector that is not one';
  if (FORBIDDEN.some((f) => f.test(unescapeCss(s)))) return 'a selector that is not allowed';
  if (wholePage(s)) return 'a selector for the whole page (html or body alone)';
  return null;
}

// ---- the style sheet check ------------------------------------------------------------------------------------------

/** What a sheet may not hold, looked for with its escapes read (the desktop app looks for the same again: desktop/tweaks.cjs). */
const REFUSED: [RegExp, string][] = [
  [/@import/i, '@import'],
  [/@font-face/i, '@font-face'],
  [/@namespace/i, '@namespace'],
  [/url\s*\(\s*(?!["']?data:image\/)/i, 'url() (only a picture written into the sheet, data:image/…, is allowed)'],
  [/image-set\s*\(/i, 'image-set()'],
  [/\bsrc\s*\(/i, 'src()'],
  [/cross-fade\s*\(/i, 'cross-fade()'],
  [/expression\s*\(/i, 'expression()'],
  // Not scroll-behavior and the like, which only move the page.
  [/(?<![\w-])(?:-ms-)?behavior\s*:/i, 'behavior'],
  [/-moz-binding/i, '-moz-binding'],
  [/<\/?\s*style/i, 'a closing style tag'],
];
const FORBIDDEN = REFUSED.map((r) => r[0]);

export type CssCheck = { ok: true; css: string; selectors: string[] } | { ok: false; why: string };

/** The style sheet check: the sheet as it may be kept (comments gone), or why it is refused. */
export function checkCss(css: unknown): CssCheck {
  if (typeof css !== 'string' || !css.trim()) return { ok: false, why: 'it is empty' };
  if (Buffer.byteLength(css) > CSS_MAX) return { ok: false, why: 'it is larger than 20 KB' };
  const clean = withoutComments(css);
  if (clean === null) return { ok: false, why: 'a comment or a string is not closed' };
  const read = unescapeCss(clean);
  // The sheet as written too (the desktop app looks at it that way), and as read.
  for (const [re, what] of REFUSED) if (re.test(read) || re.test(clean)) return { ok: false, why: `${what} is not allowed` };
  const nodes = parse(clean);
  if (typeof nodes === 'string') return { ok: false, why: nodes };
  const selectors: string[] = [];
  let why = '';
  const walk = (list: Node[]) => {
    for (const n of list) {
      if ('selectors' in n) {
        for (const s of n.selectors) {
          const bad = selectorProblem(s);
          if (bad) why ||= bad;
          selectors.push(s);
        }
      } else if ('nodes' in n) walk(n.nodes);
    }
  };
  walk(nodes);
  if (selectors.length > SELECTORS_MAX) return { ok: false, why: `it has more than ${SELECTORS_MAX} selectors` };
  if (why) return { ok: false, why };
  if (!nodes.length) return { ok: false, why: 'it has no rules' };
  return { ok: true, css: clean.trim(), selectors };
}

/** A selector given two ids' weight, so that it wins over the page's own rules for the same elements. */
function boost(selector: string): string {
  // Before a part of an element (::after, or the old :after), which has to stay last.
  const part = /(?<!\\)(?:::[a-z-]+(?:\([^)]*\))?(?::[a-z-]+)*$|:(?:before|after|first-line|first-letter)$)/i.exec(selector);
  const at = part ? part.index : selector.length;
  const head = selector.slice(0, at);
  return `${head}${!head || /[\s>+~]$/.test(head) ? '*' : ''}:not(#_h):not(#_h)${selector.slice(at)}`;
}

/** Every declaration `!important`: the sheet is the person's say over the page's. */
function important(body: string): string {
  const parts = split(body, ';') ?? [];
  return parts
    .map((d) => d.trim())
    .filter((d) => /^[^:]+:\s*\S/s.test(d))
    .map((d) => (/!\s*important\s*$/i.test(d) ? d : `${d} !important`))
    .join('; ');
}

function write(nodes: Node[]): string {
  return nodes
    .map((n) => {
      if ('selectors' in n) {
        const body = important(n.body);
        return body ? `${n.selectors.map(boost).join(', ')} { ${body}; }` : '';
      }
      if ('nodes' in n) return `${n.head} {\n${write(n.nodes)}\n}`;
      return n.raw === ';' ? `${n.head};` : `${n.head} ${n.raw}`;
    })
    .filter(Boolean)
    .join('\n');
}

/** A checked sheet as the app puts it in: stronger than the page's own rules. */
export function compileCss(css: string): string {
  const nodes = parse(css);
  return typeof nodes === 'string' ? '' : write(nodes);
}

// ---- rules, patterns and drafts ---------------------------------------------------------------------------------------

export interface CompiledRules {
  rules: StoredRule[];
  compiled: TweakRule[];
  /** Why each rule that was left out was. */
  problems: string[];
}

const short = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * The rules of a words or picker tweak as they are kept and as the app applies them: `css` and `hide` only (`redirect` and `click` are in
 * the schema for later, and refused), each checked; what fails is left out and said. A selector that fails is left out of its hide rule.
 */
export function compileRules(rules: unknown): CompiledRules {
  const out: CompiledRules = { rules: [], compiled: [], problems: [] };
  if (!Array.isArray(rules)) return out;
  let selectors = 0;
  let size = 0;
  for (const r of rules.slice(0, RULES_MAX) as Record<string, unknown>[]) {
    if (!r || typeof r !== 'object') {
      out.problems.push('something that is not a rule');
      continue;
    }
    const what = short(r.what, WHAT_MAX);
    const named = what ? { what } : {};
    let stored: StoredRule;
    let compiled: TweakRule;
    let bytes: number;
    let n: number;
    if (r.kind === 'hide') {
      const good: string[] = [];
      for (const s of Array.isArray(r.selectors) ? r.selectors.slice(0, SELECTORS_MAX) : []) {
        const why = selectorProblem(s);
        if (why) out.problems.push(why);
        else good.push((s as string).trim());
      }
      if (!good.length) {
        if (!Array.isArray(r.selectors) || !r.selectors.length) out.problems.push('a hide rule with no selector');
        continue;
      }
      stored = { kind: 'hide', selectors: good, ...named };
      compiled = { kind: 'hide', selectors: good };
      // What the app writes for each selector (desktop/serp-core.cjs `rule`) is about 70 characters more than it.
      bytes = good.reduce((sum, s) => sum + s.length + 80, 0);
      n = good.length;
    } else if (r.kind === 'css') {
      const check = checkCss(r.css);
      if (!check.ok) {
        out.problems.push(`a style sheet: ${check.why}`);
        continue;
      }
      const sheet = compileCss(check.css);
      if (!sheet) {
        out.problems.push('a style sheet that changes nothing');
        continue;
      }
      stored = { kind: 'css', css: check.css, ...named };
      compiled = { kind: 'css', css: sheet };
      bytes = Buffer.byteLength(sheet) + 1;
      n = check.selectors.length;
    } else {
      out.problems.push(r.kind === 'redirect' || r.kind === 'click' ? `a ${r.kind} rule: this version only hides and restyles` : 'a kind of rule that does not exist');
      continue;
    }
    if (selectors + n > SELECTORS_MAX || size + bytes > CSS_MAX) {
      out.problems.push('more rules than a tweak holds (200 selectors, 20 KB)');
      continue;
    }
    selectors += n;
    size += bytes;
    out.rules.push(stored);
    out.compiled.push(compiled);
  }
  return out;
}

/** The pattern of the tweaks made on a page: every address of its site, as it is written there. Null when the address is no web page. */
export function siteMatch(url: string): string | null {
  try {
    const u = new URL(url);
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname || u.hostname.includes('*')) return null;
    const pattern = `${u.protocol}//${u.host}/*`;
    return patternRegex(pattern) ? pattern : null;
  } catch {
    return null;
  }
}

/** Whether a pattern may be a words or picker tweak's: one site (a star only as its first label or in the path), http or https. */
export function patternOk(pattern: unknown): pattern is string {
  if (typeof pattern !== 'string' || pattern.length > 500) return false;
  const m = /^https?:\/\/([^/?#]+)\/[^#\s]*$/.exec(pattern);
  if (!m) return false;
  const host = m[1].replace(/^\*\./, '');
  return /^(?:[a-z0-9_-]+\.)*[a-z0-9_-]+(?::\d{1,5})?$|^\[[0-9a-f:.]+\](?::\d{1,5})?$/i.test(host) && (m[1] === host || host.includes('.')) && !!patternRegex(pattern);
}

/** A name for a tweak: what was given, else what was asked, else what its parts are. */
export function tweakName(name: unknown, words: string, rules: StoredRule[]): string {
  const out = short(name, NAME_MAX) || short(words, NAME_MAX) || short(rules.map((r) => r.what).filter(Boolean).join(', '), NAME_MAX) || 'Tweak';
  // A name begins with a capital in the lists; one whose first word has capitals of its own (iPhone) is left as it is.
  return /^\p{Ll}+(?=[\s.,:;]|$)/u.test(out) ? out.charAt(0).toLocaleUpperCase() + out.slice(1) : out;
}

// ---- the table -------------------------------------------------------------------------------------------------------

const ready = new WeakSet<DB>();
export function table(db: DB) {
  if (ready.has(db)) return;
  db.exec(`create table if not exists browser_tweaks (
    id text primary key,
    name text not null,
    source text not null check (source in ('words', 'picker', 'serp')),
    matches text not null,
    words text not null default '',
    rules text not null,
    enabled integer not null default 1,
    createdAt integer not null,
    changedAt integer not null
  )`);
  ready.add(db);
}

interface Row {
  id: string;
  name: string;
  source: string;
  matches: string;
  words: string;
  rules: string;
  enabled: number;
  createdAt: number;
  changedAt: number;
}

const json = <T>(s: string, fallback: T): T => {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

const fromRow = (r: Row): Tweak => ({
  id: r.id,
  name: r.name,
  source: r.source === 'picker' ? 'picker' : 'words',
  matches: json<string[]>(r.matches, []),
  words: r.words,
  rules: json<StoredRule[]>(r.rules, []),
  enabled: r.enabled === 1,
  createdAt: r.createdAt,
  changedAt: r.changedAt,
});

/** Every tweak of your own, the newest first. */
export function listTweaks(db: DB): Tweak[] {
  table(db);
  return (db.prepare("select * from browser_tweaks where source in ('words', 'picker') order by createdAt desc, id").all() as Row[]).map(fromRow);
}

export function getTweak(db: DB, id: string): Tweak | null {
  table(db);
  const row = db.prepare("select * from browser_tweaks where id = ? and source in ('words', 'picker')").get(id) as Row | undefined;
  return row ? fromRow(row) : null;
}

export interface TweakIn {
  name?: unknown;
  source: OwnTweakSource;
  matches: unknown;
  words?: unknown;
  rules: unknown;
}

/** Checks what is to be kept: the patterns, and every rule (any that fails refuses the whole: what is kept is what was tried). */
function checked(t: TweakIn): { name: string; source: OwnTweakSource; matches: string[]; words: string; rules: StoredRule[] } {
  if (t.source !== 'words' && t.source !== 'picker') throw new HttpError(400, 'source should be "words" or "picker"');
  const matches = Array.isArray(t.matches) ? t.matches : [];
  if (!matches.length || matches.length > 10 || !matches.every(patternOk)) throw new HttpError(400, 'matches should be address patterns of a site, such as https://www.example.com/*');
  const c = compileRules(t.rules);
  if (c.problems.length) throw new HttpError(400, `The rules cannot be kept: ${c.problems[0]}`);
  if (!c.rules.length) throw new HttpError(400, 'There is no rule to keep');
  const words = String(t.words ?? '').trim().slice(0, WORDS_KEPT);
  return { name: tweakName(t.name, words, c.rules), source: t.source, matches: matches as string[], words, rules: c.rules };
}

export function addTweak(db: DB, t: TweakIn, now = Date.now()): Tweak {
  table(db);
  const c = checked(t);
  if ((db.prepare('select count(*) as n from browser_tweaks').get() as { n: number }).n >= TWEAKS_MAX) throw new HttpError(400, `${TWEAKS_MAX} tweaks are the most that fit: delete some first`);
  const id = `tw-${crypto.randomUUID()}`;
  db.prepare('insert into browser_tweaks (id, name, source, matches, words, rules, enabled, createdAt, changedAt) values (?, ?, ?, ?, ?, ?, 1, ?, ?)').run(id, c.name, c.source, JSON.stringify(c.matches), c.words, JSON.stringify(c.rules), now, now);
  return getTweak(db, id)!;
}

/** Writes a tweak again (Keep over Change the words or Write it again): its rules and words; it stays on or off, and its counts start over. */
export function replaceTweak(db: DB, id: string, t: TweakIn, now = Date.now()): Tweak {
  const had = getTweak(db, id);
  if (!had) throw new HttpError(404, 'That tweak is gone');
  const c = checked(t);
  db.prepare('update browser_tweaks set name = ?, source = ?, matches = ?, words = ?, rules = ?, changedAt = ? where id = ?').run(c.name, c.source, JSON.stringify(c.matches), c.words, JSON.stringify(c.rules), now, id);
  forgetHealth(db, id);
  return getTweak(db, id)!;
}

/** Switches a tweak on or off, or names it. */
export function changeTweak(db: DB, id: string, patch: { enabled?: unknown; name?: unknown }, now = Date.now()): Tweak {
  const had = getTweak(db, id);
  if (!had) throw new HttpError(404, 'That tweak is gone');
  if (patch.enabled !== undefined && typeof patch.enabled !== 'boolean') throw new HttpError(400, 'enabled should be true or false');
  const name = patch.name === undefined ? had.name : short(patch.name, NAME_MAX);
  if (!name) throw new HttpError(400, 'A tweak needs a name');
  const enabled = patch.enabled === undefined ? had.enabled : (patch.enabled as boolean);
  db.prepare('update browser_tweaks set name = ?, enabled = ?, changedAt = ? where id = ?').run(name, enabled ? 1 : 0, now, id);
  return getTweak(db, id)!;
}

export function deleteTweak(db: DB, id: string): boolean {
  table(db);
  const gone = db.prepare("delete from browser_tweaks where id = ? and source in ('words', 'picker')").run(id).changes > 0;
  if (gone) forgetHealth(db, id);
  return gone;
}

/** The tweaks that are on, compiled for the desktop app: the source the index asks (registerTweakSource). */
export function compiledTweaks(db: DB): CompiledTweak[] {
  return listTweaks(db)
    .filter((t) => t.enabled)
    .reverse()
    .map((t) => ({ id: t.id, source: t.source, matches: t.matches, rules: compileRules(t.rules).compiled }))
    .filter((t) => t.rules.length);
}
