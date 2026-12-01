// An answer card's data made to fit what its UI takes. An agent that looked a UI up (find_ui) writes its data right; one
// that writes it from the name alone, or after its conversation was condensed, guesses: a comparison's points under each
// option instead of in rows, a table's rows as plain lists, key figures under "items". The views draw only what they
// know, so such a card came out as an empty frame. fitCard reads what was written by the UI's own type (shape.ts) and
// puts each thing where that type has it: the main list under another name, a field by another word for it, words or a
// list or a name → value object where entries are expected, a list where words are. What has no place of its own goes in
// the entry's words (Location: Athens), and data that still lacks what the card is made of is shown as it is (`raw`), so
// nothing of an answer is lost. Data that fits is left alone. cardSlips says what does not fit, for the agent
// (server/answers/slips.ts). Shared: the pages draw with it, the server writes a card as text with it and tells agents.
import { humanize } from './text.ts';
import { shapeOf, type ObjType, type UiShape, type UiType } from './shape.ts';
import type { AnswerUiSpec } from './types.ts';

type Data = Record<string, unknown>;
type Spec = Pick<AnswerUiSpec, 'id' | 'shape' | 'ref'>;

const isObj = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const isPlain = (v: unknown): v is string | number | boolean => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
const blank = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);
/** A name without its capitals, spaces, dashes and underscores: "Best for", "bestFor" and best_for are one. */
const bare = (k: string) => k.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const ADDRESS = /^(https?:\/\/|data:image\/)/i;
/** An address, or a path on this computer. */
const PATH = /^(https?:|data:|file:|[~./])|\.[a-z0-9]{2,5}$/i;

/** Names for the same thing: a field given by one of them may stand for another that is not there, if it is the only one it may be. */
const SAME: string[][] = [
  ['title', 'name', 'label', 'heading', 'headline', 'header', 'subject', 'topic', 'term', 'word', 'item', 'task', 'event', 'step', 'stage', 'point', 'question', 'q', 'claim', 'feature', 'metric', 'key', 'option', 'activity', 'criterion', 'attribute', 'text', 'team', 'player', 'city', 'verb', 'front', 'prompt'],
  ['ask', 'message', 'prompt', 'query', 'send'],
  ['text', 'description', 'desc', 'detail', 'details', 'note', 'notes', 'body', 'content', 'summary', 'explanation', 'explain', 'comment', 'info', 'about', 'why', 'reason', 'reasoning', 'rationale', 'context', 'message', 'meaning', 'definition', 'answer', 'a', 'subtitle', 'sub', 'caption', 'blurb', 'tagline', 'back', 'value'],
  ['verdict', 'conclusion', 'recommendation', 'takeaway', 'bottom_line', 'summary', 'note'],
  ['url', 'link', 'href', 'website', 'page', 'source_url', 'site', 'web'],
  ['image', 'img', 'picture', 'photo', 'thumbnail', 'thumb', 'poster', 'cover', 'logo', 'avatar', 'portrait', 'src', 'image_url', 'icon_url'],
  ['date', 'day', 'when', 'time', 'year', 'month', 'start', 'at', 'published', 'period', 'kickoff', 'timeline', 'timeframe', 'quarter', 'eta'],
  ['due', 'deadline', 'due_date', 'date'],
  ['start', 'from', 'begin', 'begins', 'starts', 'start_date', 'start_time'],
  ['end', 'to', 'finish', 'ends', 'until', 'end_date', 'end_time'],
  ['high', 'max', 'hi', 'temp_max'],
  ['low', 'min', 'lo', 'temp_min'],
  ['temp', 'temperature'],
  ['place', 'location', 'where', 'venue', 'address', 'file', 'line', 'area', 'room', 'city', 'town'],
  ['day', 'weekday', 'column'],
  ['who', 'owner', 'person', 'assignee', 'responsible'],
  ['author', 'by', 'speaker', 'creator', 'artist', 'channel', 'director', 'host'],
  ['company', 'org', 'organization', 'employer'],
  ['role', 'position', 'job', 'job_title'],
  ['tag', 'badge', 'category', 'kind', 'type', 'group', 'section'],
  ['status', 'state', 'verdict', 'result', 'outcome'],
  ['done', 'checked', 'completed', 'complete', 'ticked'],
  ['duration', 'length', 'time', 'takes'],
  ['pros', 'advantages', 'benefits', 'upsides', 'strengths', 'positives'],
  ['cons', 'disadvantages', 'drawbacks', 'downsides', 'weaknesses', 'negatives', 'limitations'],
  ['lng', 'lon', 'long', 'longitude'],
  ['lat', 'latitude'],
  ['kind', 'type', 'chart_type', 'chart'],
  ['lang', 'language'],
  ['tags', 'features', 'amenities', 'keywords', 'labels', 'topics'],
  ['command', 'cmd', 'run'],
  ['move', 'san'],
  ['lines', 'log', 'logs', 'output', 'text', 'items'],
  ['expression', 'expr', 'cron', 'schedule'],
].map((g) => g.map(bare));
/** Names for the same figure. One only goes where the card needs it, or under a plain value: a price is no quantity, nor what something cost. */
const FIGURES: string[][] = [
  ['value', 'amount', 'total', 'sum', 'figure', 'number', 'count', 'quantity'],
  ['value', 'score', 'points', 'rating', 'grade'],
  ['value', 'percent', 'percentage', 'pct', 'share'],
  ['value', 'price', 'cost', 'amount', 'unit_price', 'fee', 'rate'],
  ['value', 'size', 'weight'],
  ['value', 'current', 'now', 'actual'],
  ['value', 'change', 'delta'],
  ['qty', 'quantity', 'count', 'units'],
  ['target', 'goal'],
  ['seconds', 'secs', 'sec'],
  ['principal', 'loan', 'loan_amount', 'amount'],
  ['rate', 'interest', 'interest_rate', 'apr'],
].map((g) => g.map(bare));
/** Fields that only say how something looks or sorts: with no place for them, nothing is lost. */
const LOOK = new Set(['ui', 'id', 'key', 'slug', 'index', 'order', 'rank', 'position', 'pos', 'no', 'icon', 'emoji', 'color', 'colour', 'tone', 'variant', 'style', 'size', 'width', 'height', 'align', 'highlight', 'featured', 'selected', 'active', 'default', 'type', 'lat', 'lng', 'lang', 'language', 'format', 'class', 'theme', 'component', 'version', 'schema', 'layout', 'sortable'].map(bare));
/** The field an entry is called by, in the order tried; and its words. */
const NAMES = ['title', 'name', 'label', 'text', 'task', 'q', 'term', 'word', 'claim', 'item', 'front', 'description', 'cmd', 'hex', 'city', 'team', 'person', 'part', 'problem', 'error', 'left'];
const WORDS = ['note', 'text', 'detail', 'description', 'summary', 'why', 'verdict', 'comment', 'caveat', 'notes', 'meaning', 'content', 'intro', 'caption'];

// ---- the type --------------------------------------------------------------------------------------------------------

/** What a type may be, one by one: a union's parts, a named type's own. */
function kinds(t: UiType, s: UiShape, depth = 0): UiType[] {
  if (depth > 8) return [];
  if (t.k === 'union') return t.of.flatMap((x) => kinds(x, s, depth + 1));
  if (t.k === 'name' && s.named[t.name]) return kinds(s.named[t.name], s, depth + 1);
  return [t];
}
const objectOf = (t: UiType, s: UiShape) => kinds(t, s).find((x): x is ObjType => x.k === 'obj');
const listOf = (t: UiType, s: UiShape) => kinds(t, s).find((x): x is Extract<UiType, { k: 'list' }> => x.k === 'list');
const TEXTS = new Set(['string', 'md', 'url', 'image', 'date', 'time', 'datetime', 'tone']);
const textKind = (t: UiType) => t.k === 'word' || (t.k === 'name' && TEXTS.has(t.name));
const takesText = (t: UiType, s: UiShape) => kinds(t, s).some(textKind);
const takesAny = (t: UiType) => t.k === 'name' && !TEXTS.has(t.name) && !['number', 'boolean', 'null'].includes(t.name);
const named = (t: UiType, s: UiShape, ...names: string[]) => kinds(t, s).some((x) => x.k === 'name' && names.includes(x.name));
/** Whether all it takes is an address or a picture, or a list of them. */
const pictures = (t: UiType, s: UiShape): boolean => kinds(t, s).every((x) => (x.k === 'list' ? pictures(x.of, s) : x.k === 'name' && (x.name === 'url' || x.name === 'image')));
const isList = (t: UiType, s: UiShape) => kinds(t, s).some((x) => x.k === 'list' || x.k === 'record');
const isWords = (t: UiType, s: UiShape) => kinds(t, s).every((x) => x.k === 'word');

/** What of a type `v` may be: the parts that are the same kind of thing (an object stays one, where words would do too), else all. */
function likes(t: UiType, v: unknown, s: UiShape): UiType[] {
  const of = kinds(t, s);
  const like = of.filter((x) => (isObj(v) ? x.k === 'obj' || x.k === 'record' : Array.isArray(v) ? x.k === 'list' || x.k === 'tuple' : x.k !== 'obj' && x.k !== 'record' && x.k !== 'list' && x.k !== 'tuple'));
  return like.length ? like : of;
}

// ---- what does not fit ------------------------------------------------------------------------------------------------

/** One thing in a card's data that is not as its UI takes it. */
export interface Slip {
  /** Where: "rows", "items[0].pros". */
  path: string;
  /** A field it needs that is not there; one it has no place for; one that is another kind of thing (a list for an object). */
  what: 'missing' | 'unknown' | 'kind';
  want?: string;
  have?: string;
}

const kindName = (v: unknown) => (Array.isArray(v) ? 'a list' : isObj(v) ? 'an object' : typeof v === 'number' ? 'a number' : typeof v === 'boolean' ? 'true or false' : 'words');
/** A number, or words the views read as one ("1,250", "$40", "25%"). */
const numeric = (v: unknown) => typeof v === 'number' || (typeof v === 'string' && /^\s*[$€£¥₹]?\s*[-+−]?(\d[\d,_ ]*(\.\d*)?|\.\d+)(e[-+]?\d+)?\s*%?\s*$/i.test(v));

function slipsOf(t: UiType, v: unknown, s: UiShape, path: string, out: Slip[], depth = 0): Slip[] {
  if (depth > 14 || v === undefined || v === null) return out;
  const wrong = (want: string) => void out.push({ path, what: 'kind', want, have: kindName(v) });
  if (t.k === 'name' && s.named[t.name]) return slipsOf(s.named[t.name], v, s, path, out, depth + 1);
  if (t.k === 'union') {
    let best: Slip[] | null = null;
    for (const x of likes(t, v, s)) {
      const mine = slipsOf(x, v, s, path, [], depth + 1);
      if (!best || off(mine) < off(best)) best = mine;
      if (!mine.length) break;
    }
    out.push(...(best ?? []));
  } else if (t.k === 'obj') {
    if (!isObj(v)) wrong('an object');
    else {
      const at = (k: string) => (path ? `${path}.${k}` : k);
      for (const [k, f] of Object.entries(t.fields)) {
        if (v[k] === undefined || v[k] === null) {
          if (!f.optional && v[k] === undefined) out.push({ path: at(k), what: 'missing' });
        } else slipsOf(f.type, v[k], s, at(k), out, depth + 1);
      }
      for (const k of Object.keys(v)) if (!t.fields[k] && k !== 'ui' && !blank(v[k])) out.push({ path: at(k), what: 'unknown' });
    }
  } else if (t.k === 'list') {
    if (!Array.isArray(v)) wrong('a list');
    else v.forEach((x, n) => slipsOf(t.of, x, s, `${path}[${n}]`, out, depth + 1));
  } else if (t.k === 'tuple') {
    if (!Array.isArray(v)) wrong('a list');
  } else if (t.k === 'record') {
    if (!isObj(v) && !(Array.isArray(v) && v.every(isObj))) wrong('an object');
  } else if (textKind(t)) {
    if (!isPlain(v)) wrong('words');
  } else if (t.k === 'name') {
    if (t.name === 'number' && !numeric(v)) wrong('a number');
    else if (t.name === 'boolean' && !isPlain(v)) wrong('true or false');
    else if (t.name === 'null') wrong('null');
  }
  return out;
}

/**
 * How far something is from a type: what it holds that the type does not weighs more than what is not there (yet), and
 * most when it is a part of its own rather than something in one of its entries.
 */
const off = (slips: Slip[]) => slips.reduce((n, x) => n + (x.what === 'missing' ? 1 : /[.[]/.test(x.path) ? 10 : 1000), 0);

/** The data's slips against the form of the UI's type it comes nearest to ([]: it fits). */
function nearest(s: UiShape, data: Data): { form: ObjType; slips: Slip[] } {
  let best: { form: ObjType; slips: Slip[] } | null = null;
  for (const form of s.forms) {
    const slips = slipsOf(form, data, s, '', []);
    if (!best || off(slips) < off(best.slips)) best = { form, slips };
  }
  return best!;
}

/** Whether the card reads its numbers from a source (`from`) instead of holding them: its data is the reference's. */
const reads = (spec: Spec, data: Data) => !!spec.ref && !blank(data.from);

/** What of a card's data is not as its UI takes it ([]: it fits). */
export function cardSlips(spec: Spec, data: unknown): Slip[] {
  const s = shapeOf(spec);
  if (!s.forms.length || !isObj(data) || reads(spec, data)) return [];
  return nearest(s, data).slips;
}

// ---- putting it right -------------------------------------------------------------------------------------------------

/** How many objects were made into words: a way of reading something that takes fewer is the better one. */
let flattened = 0;
const FLAT = 2000;

/** What `make` gives and how many objects it made into words, for weighing it against another way. */
function weighed<T>(make: () => T): { m: T; flat: number } {
  const before = flattened;
  const m = make();
  const flat = flattened - before;
  flattened = before;
  return { m, flat };
}

/** A value as words: a list as its parts, an object by its name or as label: value. */
function asText(v: unknown, joint = ', '): string {
  if (v === true) return '✓';
  if (v === false) return '✗';
  if (isPlain(v)) return String(v);
  if (Array.isArray(v)) return v.map((x) => asText(x)).filter(Boolean).join(joint);
  if (!isObj(v)) return '';
  flattened++;
  const name = NAMES.find((k) => isPlain(v[k]) && v[k] !== '');
  const rest = Object.entries(v).filter(([k, x]) => k !== name && !blank(x) && !LOOK.has(bare(k)));
  const said = rest.map(([k, x]) => (name && rest.length === 1 ? asText(x) : `${humanize(k)}: ${asText(x)}`)).join(' · ');
  return [name ? String(v[name]) : '', said].filter(Boolean).join(': ');
}

/** A list as Markdown points, when its parts are long enough to want lines of their own; else in a row. */
const points = (v: unknown[]) => {
  const parts = v.map((x) => asText(x)).filter(Boolean);
  return parts.length > 1 && parts.some((p) => p.length > 24) ? parts.map((p) => `- ${p}`).join('\n') : parts.join(', ');
};

/** The field an entry of this type is called by: its title, name, label…; else the first words it needs. */
function nameField(t: ObjType, s: UiShape): string | undefined {
  const texts = Object.keys(t.fields).filter((k) => takesText(t.fields[k].type, s) && !isWords(t.fields[k].type, s));
  return NAMES.find((k) => texts.includes(k)) ?? texts.find((k) => !t.fields[k].optional) ?? texts[0];
}

/** The field of an entry that takes `v`, beside the one it is called by: what it needs first, then its words, then any. */
function valueField(t: ObjType, s: UiShape, v: unknown, name?: string): string | undefined {
  const fit = (k: string) => k !== name && suits(t.fields[k].type, v, s);
  const all = Object.keys(t.fields);
  return (typeof v === 'number' ? all.find((k) => !t.fields[k].optional && fit(k) && named(t.fields[k].type, s, 'number')) : undefined) ?? all.find((k) => !t.fields[k].optional && fit(k)) ?? ['value', ...WORDS].find((k) => t.fields[k] && fit(k)) ?? all.find((k) => isList(t.fields[k].type, s) && Array.isArray(v) && fit(k));
}

/** Whether a field of this type can hold `v`, once put right. */
function suits(t: UiType, v: unknown, s: UiShape): boolean {
  if (blank(v)) return false;
  const ks = kinds(t, s);
  if (ks.some(takesAny)) return true;
  if (pictures(t, s) && !(Array.isArray(v) ? v : [v]).every((x) => isObj(x) || (typeof x === 'string' && PATH.test(x)))) return false;
  if (typeof v === 'string' && ks.every((k) => k.k === 'word')) return ks.some((k) => k.k === 'word' && bare(k.word) === bare(v));
  if (isPlain(v)) return ks.some((k) => (textKind(k) && typeof v !== 'boolean') || (k.k === 'name' && k.name === 'number' && numeric(v)) || (k.k === 'name' && k.name === 'boolean' && typeof v === 'boolean'));
  if (Array.isArray(v)) return ks.some((k) => k.k === 'list' || k.k === 'record' || k.k === 'tuple') || (v.every(isPlain) && ks.some(textKind) && !isWords(t, s));
  return ks.some((k) => k.k === 'obj' || k.k === 'record' || k.k === 'list');
}

/** One entry of a list: words, a plain list or an object as the entry they mean. */
function entry(of: UiType, x: unknown, s: UiShape, depth: number): unknown {
  const t = objectOf(of, s);
  if (!t || blank(x)) return mend(of, x, s, depth);
  if (isPlain(x)) {
    if (takesText(of, s) || kinds(of, s).some((k) => k.k === 'name' && (k.name === 'number' || k.name === 'boolean'))) return x;
    return named1(t, x, s);
  }
  // A plain list: each part in the next field that takes it, those it needs first.
  if (Array.isArray(x) && !listOf(of, s)) {
    const out: Data = {};
    const order = [...Object.keys(t.fields)].sort((a, b) => Number(t.fields[a].optional) - Number(t.fields[b].optional));
    const over: string[] = [];
    for (const v of x) {
      if (blank(v)) continue;
      const k = order.find((f) => out[f] === undefined && suits(t.fields[f].type, v, s) && (typeof v !== 'number' || named(t.fields[f].type, s, 'number'))) ?? order.find((f) => out[f] === undefined && suits(t.fields[f].type, v, s));
      if (k) out[k] = v;
      else over.push(asText(v));
    }
    if (over.length) inWords(out, t, s, [['', over.join(' · ')]]);
    return mend(t, out, s, depth);
  }
  return mend(of, x, s, depth);
}

/** Words as an entry: an address in its link or picture, "Name: the rest" in its first two fields, else its name. */
function named1(t: ObjType, x: string | number | boolean, s: UiShape): Data {
  const text = String(x);
  if (ADDRESS.test(text)) {
    const k = Object.keys(t.fields).find((f) => named(t.fields[f].type, s, 'url', 'image')) ?? ['src', 'url'].find((f) => t.fields[f]);
    if (k) return { [k]: text };
  }
  const needed = Object.keys(t.fields).filter((f) => !t.fields[f].optional && takesText(t.fields[f].type, s) && !isWords(t.fields[f].type, s));
  const cut = needed.length > 1 ? /^([^\n]{1,80}?)\s*(?::|=|→|\s[—–-])\s+(\S[\s\S]*)$/.exec(text) : null;
  if (cut && (/\d/.test(cut[1]) || !named(t.fields[needed[0]].type, s, 'date', 'time', 'datetime'))) return { [needed[0]]: cut[1], [needed[1]]: cut[2] };
  const k = nameField(t, s);
  return k ? { [k]: x } : {};
}

/** A list given another way (an object of name → value, one entry alone, lines of text) as a list. */
function asList(t: Extract<UiType, { k: 'list' }>, v: unknown, s: UiShape): unknown[] {
  if (Array.isArray(v)) return v;
  const el = objectOf(t.of, s);
  if (isObj(v)) {
    const keys = Object.keys(v);
    if (!el) return keys.map((k) => `${humanize(k)}: ${asText(v[k])}`);
    const known = keys.filter((k) => el.fields[k]);
    // One entry alone rather than entries by name: most of its fields are an entry's.
    if (known.length && known.length * 2 >= keys.length) return [v];
    const name = nameField(el, s);
    return keys.map((k) => {
      const x = v[k];
      const by = { ...(el.fields.id && !el.fields.id.optional ? { id: k } : {}), ...(name ? { [name]: k } : {}) };
      if (isObj(x)) return { ...by, ...x };
      const f = valueField(el, s, x, name);
      return { ...by, ...(f ? { [f]: x } : blank(x) ? {} : { value: x }) };
    });
  }
  if (typeof v === 'string') {
    const lines = v.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);
    if (lines.length > 1) return lines;
    if (!el && !named(t.of, s, 'md')) return v.split(/\s*[,;]\s*/).filter(Boolean);
  }
  return blank(v) ? [] : [v];
}

/** While it is only being weighed which field something is for (likeness). */
let quiet = 0;

/** What has no field of its own, in the entry's words: "Location: Athens". Says whether it has words to put it in. */
function inWords(out: Data, t: ObjType, s: UiShape, left: [string, unknown][]): boolean {
  if (quiet) return false;
  const f = WORDS.find((k) => t.fields[k] && named(t.fields[k].type, s, 'md', 'string') && (blank(out[k]) || isPlain(out[k])));
  if (!f) return false;
  const bold = named(t.fields[f].type, s, 'md');
  const say = left.map(([k, x]) => (k ? `${bold ? `**${humanize(k)}:**` : `${humanize(k)}:`} ${asText(x)}` : asText(x)));
  out[f] = [blank(out[f]) ? '' : String(out[f]), ...say].filter(Boolean).join(' · ');
  return true;
}

/** How far what is given is from a field's type once put right (0: it fits), and whether it plainly is one. */
function likeness(t: UiType, x: unknown, s: UiShape, depth: number): { off: number; sure: boolean } {
  // Not hidden in an entry's words here: what has no place counts against it.
  quiet++;
  let way: { m: unknown; flat: number };
  try {
    way = weighed(() => mend(t, x, s, depth + 1));
  } finally {
    quiet--;
  }
  const { m, flat } = way;
  const slips = slipsOf(t, m, s, '', []);
  const of = listOf(t, s)?.of;
  const el = of && objectOf(of, s);
  const known = el && Array.isArray(x) ? x.filter((e) => isObj(e) && Object.keys(e).some((n) => el.fields[n])).length / x.length : 0;
  const plain = !!of && Array.isArray(x) && x.every(isPlain) && takesText(of, s);
  const may = !pictures(t, s) || suits(t, x, s);
  return { off: (off(slips) + flat * FLAT) / Math.max(1, Array.isArray(m) ? m.length : 1) - known + (may ? 0 : 1e6), sure: may && !slips.length && !flat && (known === 1 || plain || (!of && isObj(x))) };
}

/** An object's fields each where its type has them. */
function mendObject(t: ObjType, v: Data, s: UiShape, depth: number): Data {
  const out: Data = {};
  let left: [string, unknown][] = [];
  for (const [k, x] of Object.entries(v)) {
    if (t.fields[k]) out[k] = x;
    else left.push([k, x]);
  }
  const fields = Object.keys(t.fields);
  const open = (f: string) => blank(out[f]);
  const place = (pick: (k: string, x: unknown) => string | undefined) => {
    left = left.filter(([k, x]) => {
      const f = pick(k, x);
      if (f) out[f] = x;
      return !f;
    });
  };
  // The same name written another way, then another word for it: one it needs, or the only one it may be.
  place((k, x) => (blank(x) ? undefined : fields.find((f) => open(f) && bare(f) === bare(k))));
  place((k, x) => {
    for (const group of SAME) {
      if (!group.includes(bare(k))) continue;
      const may = fields.filter((f) => open(f) && group.includes(bare(f)) && suits(t.fields[f].type, x, s) && (isPlain(x) || !isList(t.fields[f].type, s) || Array.isArray(x)));
      const some = may.filter((m) => m !== 'value');
      const f = may.find((m) => !t.fields[m].optional) ?? (some.length === 1 ? some[0] : undefined);
      if (f) return f;
    }
    return fields.find((f) => open(f) && (!t.fields[f].optional || f === 'value') && suits(t.fields[f].type, x, s) && FIGURES.some((g) => g.includes(bare(k)) && g.includes(bare(f))));
  });
  // What an entry is called, under a name of the agent's own: the only words with no place, when it has no name. An id
  // others go by is its name.
  const name = nameField(t, s);
  const words = left.filter(([k, x]) => typeof x === 'string' && !blank(x) && !ADDRESS.test(x) && !LOOK.has(bare(k)));
  if (depth > 0 && name && open(name) && !t.fields[name].optional && words.length === 1) {
    out[name] = words[0][1];
    left = left.filter((l) => l !== words[0]);
  }
  if (depth > 0 && t.fields.id && !t.fields.id.optional && open('id')) {
    const own = left.find(([k, x]) => ['name', 'key', 'code', 'variable'].includes(bare(k)) && isPlain(x) && !blank(x));
    left = left.filter((l) => l !== own);
    out.id = own ? own[1] : name && isPlain(out[name]) ? out[name] : undefined;
  }
  // What it is made of, under a name of the agent's own: the lists and objects it needs, then one it may have (any list,
  // when nothing it is made of is there; else the one that what is given plainly is).
  const list = (f: string) => isList(t.fields[f].type, s);
  const empty = !fields.some((f) => !open(f) && (list(f) || !t.fields[f].optional));
  for (const needed of [true, false])
    for (const lists of [true, false]) {
      const want = fields.filter((f) => open(f) && t.fields[f].optional !== needed && (lists ? list(f) : !list(f) && !!objectOf(t.fields[f].type, s)));
      const given = left.filter(([, x]) => !blank(x) && (isObj(x) || (lists && Array.isArray(x))));
      const pairs = want.flatMap((f) => given.map(([k, x]) => ({ f, k, ...likeness(t.fields[f].type, x, s, depth) })));
      for (const p of pairs.sort((x, y) => x.off - y.off)) {
        const x = left.find(([k]) => k === p.k);
        if (!x || !open(p.f) || !(needed || (lists && empty) || p.sure)) continue;
        out[p.f] = x[1];
        left = left.filter((l) => l !== x);
      }
    }
  // What is said beside the one object it needs (a pick's why): in it.
  const inner = fields.filter((f) => !t.fields[f].optional && !list(f) && objectOf(t.fields[f].type, s) && !open(f));
  if (inner.length === 1) {
    const el = objectOf(t.fields[inner[0]].type, s)!;
    left = left.filter(([k, x]) => {
      const o: Data = isObj(out[inner[0]]) ? (out[inner[0]] as Data) : isPlain(out[inner[0]]) ? named1(el, out[inner[0]] as string, s) : {};
      if (!el.fields[k] || !blank(o[k])) return true;
      out[inner[0]] = { ...o, [k]: x };
      return false;
    });
  }
  for (const f of Object.keys(out)) out[f] = mend(t.fields[f].type, out[f], s, depth + 1);
  const spoken = left.filter(([k, x]) => !blank(x) && x !== false && !LOOK.has(bare(k)) && !(depth === 0 && ['title', 'name', 'heading', 'subtitle'].includes(bare(k))));
  const told = spoken.length > 0 && inWords(out, t, s, spoken);
  for (const l of left) if (!told || !spoken.includes(l)) out[l[0]] = l[1];
  return out;
}

/** A value as its type has it; as it is when it fits, or when nothing can be made of it. */
function mend(t: UiType, v: unknown, s: UiShape, depth = 0): unknown {
  if (depth > 12 || v === undefined || v === null || !slipsOf(t, v, s, '', []).length) return v;
  if (t.k === 'name' && s.named[t.name]) return mend(s.named[t.name], v, s, depth + 1);
  if (t.k === 'union') {
    let best: { m: unknown; flat: number; bad: number } | null = null;
    for (const x of likes(t, v, s)) {
      const way = weighed(() => mend(x, v, s, depth + 1));
      const bad = off(slipsOf(x, way.m, s, '', [])) + way.flat * FLAT;
      if (!best || bad < best.bad) best = { ...way, bad };
      if (!bad) break;
    }
    flattened += best?.flat ?? 0;
    return best ? best.m : v;
  }
  if (t.k === 'list') return asList(t, v, s).map((x) => entry(t.of, x, s, depth + 1));
  if (t.k === 'obj') {
    if (isObj(v)) return mendObject(t, v, s, depth);
    if (isPlain(v)) return named1(t, v, s);
    // A plain list where one object is: its main list, when it has just one.
    const lists = Object.keys(t.fields).filter((f) => !t.fields[f].optional && isList(t.fields[f].type, s));
    return lists.length === 1 ? mendObject(t, { [lists[0]]: v }, s, depth) : v;
  }
  if (textKind(t)) {
    if (t.k === 'name' && (t.name === 'url' || t.name === 'image')) {
      const one = Array.isArray(v) ? v[0] : v;
      const at = isObj(one) ? (['url', 'src', 'href', 'image', 'path'].map((k) => one[k]).find(isPlain) ?? '') : one;
      return isPlain(at) ? at : v;
    }
    return Array.isArray(v) ? (t.k === 'name' && t.name === 'md' ? points(v) : asText(v)) : asText(v);
  }
  if (t.k === 'name' && t.name === 'number' && isObj(v)) {
    const n = ['value', 'amount', 'count', 'total'].map((k) => v[k]).find(numeric);
    return n ?? v;
  }
  return v;
}

// ---- the cards whose parts go by each other: a table's cells by its columns, a comparison's by its options -------------

/** The first of these fields that holds something. */
const first = (d: Data, ...names: string[]): unknown => names.map((k) => d[k]).find((v) => !blank(v));
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** What a thing is called: words, or an object's name. */
const called = (v: unknown): string => (isPlain(v) ? String(v) : isObj(v) ? String(['name', 'title', 'label', 'header', 'key', 'field', 'id'].map((k) => v[k]).find((x) => isPlain(x) && x !== '') ?? '') : '');
const without = (d: Data, ...names: string[]): Data => Object.fromEntries(Object.entries(d).filter(([k]) => !names.includes(k)));
/** The name of the first of these fields that holds something. */
const held = (d: Data, names: string[]): string => names.find((k) => !blank(d[k])) ?? '';
/** A value for each of these names, from an object that has them by name (in any case); null when it has none of them. */
function byName(names: string[], v: unknown): unknown[] | null {
  if (!isObj(v)) return null;
  const at = new Map(Object.keys(v).map((k) => [bare(k), v[k]]));
  const got = names.map((n) => at.get(bare(n)) ?? null);
  return got.some((x) => x !== null) ? got : null;
}

/** A table however it is written: its columns by name, its rows by those names. */
function table(d: Data): Data {
  const head = held(d, ['columns', 'headers', 'header', 'head', 'cols', 'fields']);
  const rest = held(d, ['rows', 'data', 'items', 'values', 'records', 'body', 'entries']);
  const given = d[head];
  const body = rest ? d[rest] : Object.fromEntries(Object.entries(d).filter(([, v]) => Array.isArray(v)));
  if (!Array.isArray(body)) {
    // A list for each column, by its name: { Task: […], Score: […] }.
    const cols = isObj(body) ? Object.entries(body).filter((e): e is [string, unknown[]] => Array.isArray(e[1])) : [];
    if (cols.length < 2) return d;
    const n = Math.max(...cols.map(([, v]) => v.length));
    return { ...without(d, ...(rest ? [rest] : cols.map(([k]) => k))), columns: cols.map(([k]) => ({ key: k, label: humanize(k) })), rows: Array.from({ length: n }, (_, i) => Object.fromEntries(cols.map(([k, v]) => [k, v[i] ?? null]))) };
  }
  let rows = body.map((r) => (isObj(r) && Array.isArray(first(r, 'cells', 'values', 'data')) ? [...(called(r) ? [called(r)] : []), ...(first(r, 'cells', 'values', 'data') as unknown[])] : r));
  let heads: unknown[] = isObj(given) ? Object.entries(given).map(([key, x]) => (isObj(x) ? { key, ...x } : { key, label: x })) : list(given);
  // Plain lists without columns: the first is their names, when it is all words.
  if (!heads.length && rows.length > 1 && rows.every(Array.isArray) && (rows[0] as unknown[]).every((x) => typeof x === 'string')) {
    heads = rows[0] as unknown[];
    rows = rows.slice(1);
  }
  if (!heads.length) heads = [...new Set(rows.filter(isObj).flatMap((r) => Object.keys(r)))];
  const wide = Math.max(0, ...rows.filter(Array.isArray).map((r) => r.length));
  // Rows a cell longer than the columns: the first is each row's own name.
  if (heads.length && wide === heads.length + 1) heads = ['', ...heads];
  while (heads.length < wide) heads.push('');
  const keys = [...new Set(rows.filter(isObj).flatMap((r) => Object.keys(r)))];
  const columns = heads.map((h, i) => {
    const o = isObj(h) ? h : {};
    const key = String(['key', 'field', 'id', 'accessor', 'dataKey', 'name'].map((k) => o[k]).find((x) => isPlain(x) && x !== '') ?? called(h)) || `c${i + 1}`;
    const label = String(['label', 'title', 'header', 'name'].map((k) => o[k]).find((x) => isPlain(x) && x !== '') ?? (isPlain(h) ? h : humanize(key)));
    // The rows' own name for it, when it differs only in how it is written.
    const own = keys.includes(key) ? key : (keys.find((k) => bare(k) === bare(key) || bare(k) === bare(label)) ?? key);
    return { ...without(o, 'field', 'id', 'accessor', 'dataKey', 'header', 'title', 'name'), key: own, label };
  });
  const seen = new Set<string>();
  for (const c of columns) {
    while (seen.has(c.key)) c.key += '_';
    seen.add(c.key);
  }
  return {
    ...without(d, head, rest),
    columns,
    rows: rows.map((r) => {
      const cells = Array.isArray(r) ? Object.fromEntries(columns.map((c, i) => [c.key, r[i] ?? null])) : isObj(r) ? r : { [columns[0]?.key ?? 'c1']: r };
      return Object.fromEntries(Object.entries(cells).map(([k, x]) => [k, isPlain(x) || x === null ? x : asText(x)]));
    }),
  };
}

const OPTIONS = ['items', 'options', 'products', 'choices', 'columns', 'headers', 'things', 'alternatives'];
const ROWS = ['rows', 'attributes', 'criteria', 'features', 'aspects', 'dimensions', 'metrics', 'specs', 'points', 'data'];
const ROW_NAMES = ['label', 'name', 'title', 'attribute', 'feature', 'criterion', 'aspect', 'dimension', 'metric', 'spec', 'row', 'key'];
const ROW_VALUES = ['values', 'cells', 'data', 'scores', 'options', 'items'];
const COLUMN = ['name', 'image', 'subtitle', 'badge', 'url'];
const PICKED = new Set(['winner', 'recommended', 'pick', 'best', 'highlight', 'selected', 'chosen']);

/** A comparison however it is written: its options by name, and each thing they are compared by with a value for each. */
function comparison(d: Data): Data {
  const colsAt = held(d, OPTIONS);
  const rowsAt = held(d, ROWS.filter((k) => k !== colsAt));
  const winAt = held(d, ['winner', 'pick', 'recommended', 'best']);
  const cols = d[colsAt];
  let heads: unknown[] = isObj(cols) ? Object.entries(cols).map(([name, x]) => (isObj(x) ? { name, ...x } : { name, value: x })) : list(cols).filter((x) => !blank(x) || x === '');
  const body = d[rowsAt];
  const lists = Array.isArray(body) && body.length > 0 && body.every(Array.isArray) ? (body as unknown[][]) : null;
  // A plain grid: its first column names the rows, and its heading there says nothing of an option.
  if (lists && heads.length && lists.every((r) => r.length === heads.length) && (!called(heads[0]) || /^(feature|attribute|criteri|aspect|metric|property|spec|dimension|category|row|what|item|name)/i.test(called(heads[0])) || lists.every((r) => typeof r[0] === 'string'))) heads = heads.slice(1);
  if (lists && !heads.length && lists[0].every((x) => typeof x === 'string')) heads = lists[0].slice(1);
  const names = heads.map((h, i) => called(h) || `${i + 1}`);
  const items = heads.map((h, i) => {
    const o = isObj(h) ? h : {};
    const subtitle = first(o, 'subtitle', 'sub', 'tagline');
    const image = first(o, 'image', 'img', 'picture', 'photo', 'logo');
    const badge = first(o, 'badge', 'tag');
    const url = first(o, 'url', 'link', 'href', 'website');
    return { name: names[i], ...(isPlain(image) ? { image } : {}), ...(isPlain(subtitle) ? { subtitle } : {}), ...(isPlain(badge) ? { badge } : {}), ...(isPlain(url) ? { url } : {}) };
  });
  const rows: Data[] = [];
  const have = () => new Set(rows.map((r) => bare(String(r.label))));
  const readRow = (r: unknown, i: number) => {
    if (Array.isArray(r)) return void rows.push({ label: asText(r[0]), values: r.slice(1) });
    if (!isObj(r)) {
      // Names alone: the options hold the values in the same order.
      const values = heads.map((h) => (isObj(h) ? list(first(h, ...ROW_VALUES, 'details'))[i] : undefined) ?? null);
      return void (isPlain(r) && rows.push({ label: r, values }));
    }
    const note = first(r, 'note', 'detail', 'description');
    const label = `${ROW_NAMES.map((k) => r[k]).find((x) => isPlain(x) && x !== '') ?? ''}${isPlain(note) ? ` (${note})` : ''}`;
    const v = ROW_VALUES.map((k) => r[k]).find((x) => Array.isArray(x) || isObj(x));
    const values = Array.isArray(v) ? v : (byName(names, v) ?? byName(names, r) ?? byName(heads.map((h, n) => (isObj(h) && isPlain(h.id) ? String(h.id) : names[n])), v ?? r) ?? (names.length === 2 ? byName(['left', 'right'], r) ?? byName(['a', 'b'], r) : null) ?? []);
    const win = isPlain(r.best) || isPlain(r.winner) ? (r.best ?? r.winner) : undefined;
    const at = typeof win === 'string' ? names.findIndex((n) => bare(n) === bare(win)) : -1;
    rows.push({ label, values, ...(at >= 0 ? { best: at } : win !== undefined ? { best: win } : {}), ...Object.fromEntries(['unit', 'prefix', 'group'].filter((k) => isPlain(r[k])).map((k) => [k, r[k]])) });
  };
  // A grid without options named apart: its first row names them.
  const from = lists && !colsAt ? lists.slice(1) : body;
  if (Array.isArray(from)) from.forEach(readRow);
  else if (isObj(from)) for (const [label, v] of Object.entries(from)) rows.push({ label: humanize(label), values: Array.isArray(v) ? v : (byName(names, v) ?? [v]) });
  // What the options say of themselves: a row for each thing, unless the rows have it already.
  const own: Data[] = [];
  const add = (label: string, get: (h: Data) => unknown) => {
    if (have().has(bare(label)) || own.some((r) => bare(String(r.label)) === bare(label))) return;
    const values = heads.map((h) => (isObj(h) ? (get(h) ?? null) : null));
    if (values.some((x) => !blank(x))) own.push({ label, values: values.map((x) => (isPlain(x) || x === null || (Array.isArray(x) && x.every(isPlain)) ? x : Array.isArray(x) ? x.map((y) => asText(y)) : asText(x))) });
  };
  const used = new Set([...COLUMN, 'title', 'label', 'sub', 'tagline', 'img', 'picture', 'photo', 'logo', 'tag', 'link', 'href', 'website', ...PICKED].map(bare));
  const listed = Array.isArray(from) && from.some((r) => !isObj(r) && !Array.isArray(r));
  for (const h of heads)
    if (isObj(h))
      for (const [k, x] of Object.entries(h)) {
        if (used.has(bare(k)) || LOOK.has(bare(k)) || blank(x) || (listed && ROW_VALUES.includes(k))) continue;
        // Its details by name (specs: { Weight: "2 kg" }), or as label and value: a row for each.
        if (isObj(x)) for (const n of Object.keys(x)) add(humanize(n), (o) => (isObj(o[k]) ? (o[k] as Data)[n] : undefined));
        else if (Array.isArray(x) && x.length && x.every((y) => isObj(y) && called(y) && !blank(first(y, 'value', 'text', 'detail')))) for (const y of x as Data[]) add(called(y), (o) => first((list(o[k]).filter(isObj) as Data[]).find((z) => bare(called(z)) === bare(called(y))) ?? {}, 'value', 'text', 'detail'));
        else add(humanize(k), (o) => o[k]);
      }
  const win = d[winAt];
  const said = isPlain(win) && typeof win !== 'boolean' ? names.findIndex((n) => bare(n) === bare(String(win))) : isObj(win) ? names.findIndex((n) => bare(n) === bare(called(win))) : -1;
  const marked = heads.findIndex((h) => isObj(h) && Object.entries(h).some(([k, x]) => PICKED.has(bare(k)) && x === true));
  const winner = typeof win === 'number' ? win : said >= 0 ? said : marked;
  return {
    ...without(d, colsAt, rowsAt, winAt),
    items,
    rows: [...own, ...rows],
    ...(winner >= 0 ? { winner } : {}),
  };
}

/** Two things head to head, however it is written: as a comparison is, with its first two options as the sides. */
function versus(d: Data): Data {
  const a = first(d, 'left', 'a');
  const b = first(d, 'right', 'b');
  const both = !blank(a) && !blank(b);
  // Its rows, under another name.
  const under = blank(d.rows) ? Object.keys(d).find((k) => Array.isArray(d[k]) && (d[k] as unknown[]).some((r) => isObj(r) && !blank(r.left) && !blank(r.right))) : undefined;
  if (under) return versus({ ...without(d, under), rows: d[under] });
  if (!both && Array.isArray(d.rows) && !held(d, OPTIONS)) return d;
  const c = comparison({ ...without(d, 'left', 'right', 'a', 'b', 'stats', 'winner'), ...(both ? { items: [a, b].map((x) => (isObj(x) ? x : { name: asText(x) })) } : {}), ...(blank(d.stats) || !blank(d.rows) ? {} : { rows: d.stats }) });
  const [left, right] = list(c.items);
  if (!left || !right) return d;
  const side = (r: Data): Data => {
    const given = list(d.rows ?? d.stats).find((x): x is Data => isObj(x) && String(r.label).startsWith(called(x)));
    if (given && isPlain(given.winner) && ['left', 'right', 'tie'].includes(String(given.winner))) return { winner: given.winner };
    if (typeof r.best === 'number') return { winner: r.best === 0 ? 'left' : 'right' };
    const [x, y] = list(r.values).map((v) => (typeof v === 'number' ? v : NaN));
    if ((r.best === 'high' || r.best === 'low') && Number.isFinite(x) && Number.isFinite(y)) return { winner: x === y ? 'tie' : x > y === (r.best === 'high') ? 'left' : 'right' };
    return {};
  };
  const cell = (v: unknown) => (Array.isArray(v) ? points(v) : v === true ? '✓' : v === false ? '✗' : (v ?? '—'));
  return {
    ...without(c, 'items', 'rows', 'winner'),
    left,
    right,
    rows: (c.rows as Data[]).map((r) => ({ label: r.label, left: cell(list(r.values)[0]), right: cell(list(r.values)[1]), ...side(r), ...without(r, 'label', 'values', 'best', 'group') })),
  };
}

/** A chart as other tools write one: labels and datasets, or a list of records with a field for each series. */
function chart(d: Data): Data {
  const { data, ...rest } = d;
  const o: Data = { ...rest };
  const inner = isObj(data) ? data : {};
  const set = (k: string, v: unknown) => {
    if (blank(o[k]) && !blank(v)) o[k] = v;
  };
  set('kind', first(d, 'kind', 'type', 'chart_type', 'chartType', 'chart'));
  set('x', first({ ...inner, ...rest }, 'labels', 'categories', 'x_labels', 'xLabels', 'axis'));
  set('series', first({ ...inner, ...rest }, 'datasets', 'lines', 'bars', 'ys'));
  const records = [data, o.series, first(rest, 'points', 'items', 'values', 'rows')].find((v): v is Data[] => Array.isArray(v) && v.length > 0 && v.every((x) => isObj(x) && !Object.values(x).some(Array.isArray)));
  if (records && o.kind !== 'scatter' && (o.series === undefined || o.series === records)) {
    // Records: the field that is words names the points, each field of numbers is a series.
    const keys = [...new Set(records.flatMap((r) => Object.keys(r)))];
    const xKey = [typeof d.xKey === 'string' ? d.xKey : '', typeof d.x === 'string' ? d.x : '', ...['x', 'label', 'name', 'date', 'month', 'year', 'category'], ...keys].find((k) => keys.includes(k) && records.some((r) => !blank(r[k])) && (records.some((r) => typeof r[k] === 'string' && !numeric(r[k])) || ['x', 'year', 'date', 'month', 'label', 'name', 'category'].includes(k)));
    const ys = keys.filter((k) => k !== xKey && records.some((r) => numeric(r[k])) && records.every((r) => blank(r[k]) || numeric(r[k])));
    if (xKey && ys.length) {
      o.x = records.map((r) => r[xKey]);
      o.series = ys.map((k) => ({ name: ys.length === 1 && ['y', 'value', 'count', 'amount'].includes(k) ? asText(first(d, 'title', 'y_label')) || humanize(k) : humanize(k), values: records.map((r) => r[k] ?? null) }));
      for (const k of ['points', 'items', 'values', 'rows', 'xKey']) if (o[k] === records || k === 'xKey') delete o[k];
    }
  } else if (Array.isArray(data) && data.length && data.every((v) => v === null || numeric(v)) && blank(o.series)) o.series = [{ name: asText(first(d, 'title', 'y_label')), values: data }];
  else if (isObj(data) && blank(o.series)) {
    // A value for each name.
    const at = Object.entries(data).filter(([, v]) => numeric(v));
    if (at.length && at.length === Object.keys(data).length) {
      o.x = at.map(([k]) => k);
      o.series = [{ name: asText(first(d, 'title', 'y_label')), values: at.map(([, v]) => v) }];
    } else o.data = data;
  } else if (!blank(data) && o.series === undefined) o.data = data;
  if (Array.isArray(o.series) && o.series.length && o.series.every((v) => v === null || isPlain(v))) o.series = [{ name: asText(first(d, 'title', 'y_label')), values: o.series }];
  // Each series' values by its name ({ Jan: 3, Feb: 5 }), or an object of series by name.
  if (isObj(o.series)) o.series = Object.entries(o.series).map(([name, v]) => (isObj(v) && Array.isArray(first(v, 'values', 'data')) ? { name, ...v } : { name, values: v }));
  if (Array.isArray(o.series)) {
    const x = list(o.x).map(String);
    o.series = o.series.map((v) => {
      if (Array.isArray(v)) return { name: '', values: v };
      if (!isObj(v)) return v;
      const vals = first(v, 'values', 'data', 'points', 'y');
      const name = first(v, 'name', 'label', 'title') ?? '';
      const keep = without(v, 'values', 'data', 'points', 'y', 'name', 'label', 'title');
      if (isObj(vals)) {
        if (!x.length) x.push(...Object.keys(vals));
        return { ...keep, name, values: byName(x, vals) ?? Object.values(vals) };
      }
      return { ...keep, name, values: vals ?? [] };
    });
    if (!list(o.x).length && x.length) o.x = x;
  }
  for (const k of ['type', 'chart_type', 'chartType', 'chart', 'labels', 'categories', 'x_labels', 'xLabels', 'axis', 'datasets', 'lines', 'bars', 'ys']) delete o[k];
  return o;
}

/** Scores or values given by the options' (the metrics') names, in their order. */
const inOrder = (heads: string, rows: string, values: string[]) => (d: Data): Data => {
  const names = list(d[heads]).map(called);
  if (!names.length || !Array.isArray(d[rows])) return d;
  return {
    ...d,
    [rows]: (d[rows] as unknown[]).map((r) => {
      if (!isObj(r)) return r;
      // Beside its other fields, or in an object of its own.
      const own = values.every((k) => blank(r[k])) ? byName(names, r) : null;
      if (own) return { ...Object.fromEntries(Object.entries(r).filter(([k]) => !names.some((n) => bare(n) === bare(k)))), [values[0]]: own };
      return { ...r, ...Object.fromEntries(values.flatMap((k) => (byName(names, r[k]) ? [[k, byName(names, r[k])]] : []))) };
    }),
  };
};

const ANSWERS = ['correct', 'correct_answer', 'correctAnswer', 'correct_index', 'correctIndex', 'correct_option', 'correctOption', 'solution'];
/** A quiz's right answers under another name, or by their letter (the view reads an index or the option's own words). */
function quiz(d: Data): Data {
  const qs = first(d, 'questions', 'items', 'quiz');
  if (!Array.isArray(qs)) return d;
  return {
    ...without(d, 'items', 'quiz'),
    questions: qs.map((q) => {
      if (!isObj(q)) return q;
      const answer = blank(q.answer) ? first(q, ...ANSWERS) : q.answer;
      const options = list(first(q, 'options', 'choices', 'answers')).map((o) => asText(o));
      const letter = typeof answer === 'string' && /^[A-Fa-f]$/.test(answer) && !options.includes(answer) ? answer.toUpperCase().charCodeAt(0) - 65 : answer;
      return { ...without(q, ...ANSWERS), ...(letter === undefined ? {} : { answer: letter }) };
    }),
  };
}

const OWN: Record<string, (d: Data) => Data> = {
  table,
  comparison,
  versus,
  chart,
  'decision-matrix': inOrder('options', 'criteria', ['scores']),
  results: inOrder('metrics', 'rows', ['values', 'std']),
  quiz,
};

// ---- a card ------------------------------------------------------------------------------------------------------------

/** Data inside a wrapper ({ data: { … } }, { comparison: { … } }, { type: "comparison", data: { … } }): what it holds. */
function unwrap(spec: Spec, d: Data, s: UiShape): Data {
  const keys = Object.keys(d).filter((k) => !(['ui', 'type', 'kind', 'component', 'card'].includes(k) && typeof d[k] === 'string' && (k === 'ui' || bare(d[k]) === bare(spec.id))));
  if (keys.length !== 1 || s.forms.some((f) => f.fields[keys[0]])) return d;
  const v = d[keys[0]];
  const wrapper = ['data', 'props', 'content', 'card', 'ui', 'value', 'payload', 'json'].includes(keys[0]) || bare(keys[0]) === bare(spec.id);
  if (!wrapper) return d;
  return isObj(v) ? v : Array.isArray(v) ? { items: v } : d;
}

/** The data with the card's only entry in its list, when the entry was written in the card itself (a paper's title and authors). */
function lone(form: ObjType, d: Data, s: UiShape): Data[] {
  const lists = Object.keys(form.fields).filter((f) => !form.fields[f].optional && isList(form.fields[f].type, s));
  const of = lists.length === 1 && blank(d[lists[0]]) ? listOf(form.fields[lists[0]].type, s)?.of : undefined;
  const el = of && objectOf(of, s);
  if (!el) return [];
  const goes = (k: string) => Object.keys(el.fields).some((f) => bare(f) === bare(k) || SAME.some((g) => g.includes(bare(f)) && g.includes(bare(k))));
  const mine = Object.entries(d).filter(([k, x]) => !blank(x) && goes(k) && (!form.fields[k] || form.fields[k].optional));
  // Something the card itself has no place for is among it.
  return mine.some(([k]) => !form.fields[k]) ? [{ ...without(d, ...mine.map(([k]) => k)), [lists[0]]: [Object.fromEntries(mine)] }] : [];
}

/** A card's data as its card draws it, for a card written as text: put right, or as it was written when it is shown raw. */
export function drawnData(spec: Spec | undefined, data: unknown): unknown {
  if (!spec || !isObj(data)) return data;
  const fit = fitCard(spec, data);
  return fit.raw ? data : fit.data;
}

export interface Fit {
  /** The card's data as its UI takes it. */
  data: Data;
  /** What the UI is made of is not in it, while it holds something else: show the data as it was written instead. */
  raw: boolean;
}

/**
 * Whether data put right as far as it goes still lacks what its card is made of, so that the card would be an empty
 * frame: a list or an object it needs is not there (in itself, or in each of its entries) while something else has no
 * place, nothing it needs is there at all, or its entries are only names, of which the card needs more.
 */
function bodiless(form: ObjType, d: Data, slips: Slip[], s: UiShape): boolean {
  const needs = Object.keys(form.fields).filter((f) => !form.fields[f].optional);
  // A title or a name left out only leaves its place empty.
  const part = (t: ObjType, f: string) => !!t.fields[f] && (isList(t.fields[f].type, s) || !!objectOf(t.fields[f].type, s));
  const gone = slips.some((x) => x.what !== 'unknown' && needs.includes(x.path) && part(form, x.path));
  const lost = slips.some((x) => x.what === 'kind' || (x.what === 'unknown' && !LOOK.has(bare(x.path.split('.').at(-1)!)) && !['title', 'name', 'heading', 'subtitle'].includes(x.path)));
  const nothing = (fs: string[]) => fs.every((f) => blank(d[f]));
  if ((gone && lost) || (needs.length > 1 && nothing(needs)) || nothing(Object.keys(form.fields).filter((f) => f !== 'title'))) return true;
  return needs.some((f) => {
    const of = listOf(form.fields[f].type, s)?.of;
    const el = of && objectOf(of, s);
    const entries = el ? list(d[f]) : [];
    const lacks = (i: number) => slips.filter((x) => x.what === 'missing' && x.path.startsWith(`${f}[${i}].`)).map((x) => x.path.slice(`${f}[${i}].`.length));
    return entries.length > 0 && entries.every((e, i) => isObj(e) && (Object.keys(e).length === 1 ? lacks(i).length > 0 : lost && lacks(i).some((k) => part(el!, k))));
  });
}

/**
 * A card's data as its UI takes it (the same object when it fits already). `done`: the block is whole; while it is being
 * written, what is not there yet is no reason to show it raw.
 */
export function fitCard(spec: Spec, data: Data, done = true): Fit {
  const s = shapeOf(spec);
  if (!s.forms.length || reads(spec, data)) return { data, raw: false };
  // What is only missing (still to come, or never written) is nothing to put right.
  if (!nearest(s, data).slips.some((x) => x.what !== 'missing')) return { data, raw: false };
  try {
    const d = unwrap(spec, data, s);
    const own = OWN[spec.id]?.(d) ?? d;
    const [best] = s.forms
      .flatMap((form) =>
        [own, ...(done ? lone(form, own, s) : [])].map((way) => {
          const { m, flat } = weighed(() => mendObject(form, way, s, 0));
          const slips = slipsOf(form, m, s, '', []);
          return { form, data: m, slips, bad: off(slips) + flat * FLAT };
        }),
      )
      .sort((a, b) => a.bad - b.bad);
    return { data: best.data, raw: done && bodiless(best.form, best.data, best.slips, s) };
  } catch {
    // Data no rule here expects: as it was written, as before there were any.
    return { data, raw: false };
  }
}
