// The page map: what Change this site… sends the helper model about a page, so it can write rules without seeing the page. The desktop
// app's script (desktop/tweaks-page.cjs) draws it in a tab's page; this checks what came (whoever sent it) and writes it as the text that
// is sent, the same text Show what is sent shows. It holds the page's structure: elements with their names, classes, roles and sizes, the
// shapes of the addresses its links go to, and counts. Never the page's text, a field's value or an address with a query: the page script
// leaves them out, and everything that comes is checked again here, field by field.

/** The most the text of a map may be, in bytes. */
export const MAP_MAX_BYTES = 6 * 1024;

const MAX_REGIONS = 140;
const MAX_LINKS = 12;
const MAX_BUTTONS = 16;
const MAX_PICKED = 12;
const LABEL_MAX = 40;

/** One element as the map describes it. */
export interface MapElement {
  tag: string;
  id?: string;
  /** Classes that look written by hand. */
  cls?: string[];
  /** Classes that look made by a build step (hashes): they change when the site is released again. */
  gen?: string[];
  role?: string;
  /** Its data-testid. */
  test?: string;
  /** The label of a landmark (its aria-label), cut short. */
  label?: string;
  /** The share of the screen it covers, in percent (more than 100 for what is longer than the screen). */
  area: number;
  /** How many element children it has. */
  kids: number;
}

export interface MapRegion extends MapElement {
  /** How deep it is under the regions shown. */
  depth: number;
  /** It stays on the screen when the page scrolls. */
  fixed?: boolean;
  /** It stands for this many alike siblings in a row (a list, a feed): only one's shape is given. */
  rows?: number;
  /** The shapes of the addresses its links go to (on this site), with how many. */
  links?: [string, number][];
  /** How many headings of each level are inside, h1 first. */
  headings?: number[];
}

export interface MapButton {
  label: string;
  /** A selector for it, as short as it can be. */
  sel: string;
}

export interface PageMap {
  host: string;
  /** The shape of the page's path, ids masked, no query. */
  path: string;
  /** The screen's size in CSS pixels. */
  screen: [number, number];
  regions: MapRegion[];
  /** The most frequent shapes of the page's links to its own site. */
  links: [string, number][];
  /** How many headings of each level the page has, h1 first. */
  headings: number[];
  buttons: MapButton[];
  /** The part picked on the page, and what holds it, innermost first. */
  picked?: MapElement[];
  /** The selector of the part picked. */
  pickedSelector?: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const int = (v: unknown, max = 100000): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);

const TAG = /^[a-z][a-z0-9-]{0,40}$/;
const IDENT = /^[A-Za-z_-][\w-]{0,40}$/;
const CLASS = /^[^\s"'<>{}\\@?&=]{1,60}$/;
const ROLE = /^[a-z]{1,30}$/;
const TESTID = /^[\w.:-]{1,40}$/;
const HOST = /^(?:[a-z0-9_-]+\.)*[a-z0-9_-]+(?::\d{1,5})?$|^\[[0-9a-f:.]+\](?::\d{1,5})?$/i;
/** A path's shape: plain segments and `:name` marks; nothing a query, a fragment, an address or an e-mail could be written with. */
const SHAPE = /^\/(?:[A-Za-z0-9_.:~-]+\/?)*$/;

/** A label that may be sent: one short line with nothing in it that looks like an address, an e-mail address or a number of someone's. */
export function safeLabel(v: unknown): string {
  const one = str(v).replace(/\s+/g, ' ').trim();
  if (!one || /@|:\/\/|www\.|\?\S*=|\d{5,}|[<>{}]/i.test(one)) return '';
  return one.slice(0, LABEL_MAX).trim();
}

/** A selector that may be in a map or a rule: no way out of its rule, no address. */
export function safeSelector(v: unknown, max = 400): string {
  const s = str(v).trim();
  if (!s || s.length > max || /[{};<]|\/\*|\*\/|[\r\n\f]/.test(s) || /:\/\/|@/.test(s)) return '';
  return s;
}

export const safeShape = (v: unknown): string => {
  const s = str(v);
  return s.length <= 120 && SHAPE.test(s) ? s : '';
};

function element(v: unknown): MapElement | null {
  if (!isObj(v) || !TAG.test(str(v.tag))) return null;
  const classes = (a: unknown) => (Array.isArray(a) ? a.filter((c): c is string => typeof c === 'string' && CLASS.test(c)).slice(0, 4) : []);
  const out: MapElement = { tag: str(v.tag), area: int(v.area, 10000), kids: int(v.kids) };
  if (IDENT.test(str(v.id))) out.id = str(v.id);
  const cls = classes(v.cls);
  if (cls.length) out.cls = cls;
  const gen = classes(v.gen);
  if (gen.length) out.gen = gen;
  if (ROLE.test(str(v.role))) out.role = str(v.role);
  if (TESTID.test(str(v.test))) out.test = str(v.test);
  const label = safeLabel(v.label);
  if (label) out.label = label;
  return out;
}

function linkList(v: unknown, max: number): [string, number][] {
  if (!Array.isArray(v)) return [];
  const out: [string, number][] = [];
  for (const x of v) {
    if (!Array.isArray(x)) continue;
    const shape = safeShape(x[0]);
    if (shape) out.push([shape, int(x[1])]);
    if (out.length >= max) break;
  }
  return out;
}

const levels = (v: unknown): number[] => Array.from({ length: 6 }, (_, i) => (Array.isArray(v) ? int(v[i], 9999) : 0));

/**
 * A map as it may be used: only the fields above, each checked, whatever was sent. Null when it is not a map at all (no host, no
 * regions).
 */
export function cleanPageMap(raw: unknown): PageMap | null {
  if (!isObj(raw)) return null;
  const host = str(raw.host).toLowerCase();
  if (!HOST.test(host) || host.length > 260 || !Array.isArray(raw.regions)) return null;
  const regions: MapRegion[] = [];
  for (const r of raw.regions.slice(0, MAX_REGIONS)) {
    const e = element(r);
    if (!e || !isObj(r)) continue;
    const out: MapRegion = { ...e, depth: int(r.depth, 12) };
    if (r.fixed === true) out.fixed = true;
    const rows = int(r.rows, 100000);
    if (rows > 1) {
      out.rows = rows;
      // One of many alike: nothing that names the one.
      delete out.id;
      delete out.label;
    }
    const links = linkList(r.links, 4);
    if (links.length) out.links = links;
    const h = levels(r.headings);
    if (h.some(Boolean)) out.headings = h;
    regions.push(out);
  }
  const screen = Array.isArray(raw.screen) ? raw.screen : [];
  const buttons: MapButton[] = [];
  for (const b of Array.isArray(raw.buttons) ? raw.buttons : []) {
    if (!isObj(b)) continue;
    const label = safeLabel(b.label);
    const sel = safeSelector(b.sel, 120);
    if (label && sel) buttons.push({ label, sel });
    if (buttons.length >= MAX_BUTTONS) break;
  }
  const map: PageMap = {
    host,
    path: safeShape(raw.path) || '/',
    screen: [int(screen[0], 20000), int(screen[1], 20000)],
    regions,
    links: linkList(raw.links, MAX_LINKS),
    headings: levels(raw.headings),
    buttons,
  };
  if (Array.isArray(raw.picked)) {
    const picked = raw.picked.slice(0, MAX_PICKED).map(element).filter((e): e is MapElement => !!e);
    const sel = safeSelector(raw.pickedSelector);
    if (picked.length && sel) {
      map.picked = picked;
      map.pickedSelector = sel;
    }
  }
  return map;
}

/** An element in a line: `div#main.wide ~css-1a2b [role=main] [data-testid=feed] "Label"`. */
function describe(e: MapElement): string {
  let s = e.tag + (e.id ? `#${e.id}` : '') + (e.cls ?? []).map((c) => `.${c}`).join('');
  if (e.gen?.length) s += ` ~${e.gen.join(' ~')}`;
  if (e.role) s += ` [role=${e.role}]`;
  if (e.test) s += ` [data-testid=${e.test}]`;
  if (e.label) s += ` "${e.label}"`;
  return s;
}

const headingText = (h: number[]) =>
  h
    .map((n, i) => (n ? `h${i + 1}×${n}` : ''))
    .filter(Boolean)
    .join(' ');
const linkText = (l: [string, number][]) => l.map(([shape, n]) => `${shape}×${n}`).join(', ');

function regionLine(r: MapRegion): string {
  let s = `${'  '.repeat(r.depth)}- ${describe(r)}`;
  if (r.rows) s += ` ×${r.rows} alike in a row, each`;
  s += ` ${r.area}% k${r.kids}`;
  if (r.fixed) s += ' fixed';
  if (r.headings) s += ` ${headingText(r.headings)}`;
  if (r.links) s += ` links: ${linkText(r.links)}`;
  return s;
}

function render(m: PageMap, left: number): string {
  const lines = [`host: ${m.host}`, `path: ${m.path}`, `screen: ${m.screen[0]}×${m.screen[1]}`];
  lines.push('regions (indented under what holds them; % of the screen; k = children; ~ marks a class that looks generated):');
  for (const r of m.regions) lines.push(regionLine(r));
  if (left) lines.push(`(${left} smaller parts left out)`);
  if (m.headings.some(Boolean)) lines.push(`headings on the page: ${headingText(m.headings)}`);
  if (m.links.length) lines.push(`link shapes on the page: ${linkText(m.links)}`);
  if (m.buttons.length) lines.push(`buttons: ${m.buttons.map((b) => `"${b.label}" ${b.sel}`).join('; ')}`);
  if (m.picked && m.pickedSelector) {
    lines.push(`the part the person picked on the page (selector: ${m.pickedSelector}), then what holds it:`);
    for (const e of m.picked) lines.push(`- ${describe(e)} ${e.area}% k${e.kids}`);
  }
  return lines.join('\n');
}

export const mapBytes = (text: string): number => new TextEncoder().encode(text).length;

/**
 * The map as the text that is sent, at most MAP_MAX_BYTES: when it is longer, the deepest and smallest parts are left out first (and
 * said to be), then the buttons, then the end of the text.
 */
export function mapText(map: PageMap): string {
  const m: PageMap = { ...map, regions: [...map.regions], buttons: [...map.buttons] };
  let left = 0;
  let text = render(m, left);
  while (mapBytes(text) > MAP_MAX_BYTES && m.regions.length > 12) {
    // The part with nothing under it that is deepest, then smallest, then last.
    let worst = -1;
    for (let i = 0; i < m.regions.length; i++) {
      const next = m.regions[i + 1];
      if (next && next.depth > m.regions[i].depth) continue;
      if (worst < 0 || m.regions[i].depth > m.regions[worst].depth || (m.regions[i].depth === m.regions[worst].depth && m.regions[i].area <= m.regions[worst].area)) worst = i;
    }
    if (worst < 0) break;
    // A good few at once when it is far too long.
    m.regions.splice(worst, 1);
    left++;
    text = render(m, left);
  }
  while (mapBytes(text) > MAP_MAX_BYTES && m.buttons.length) {
    m.buttons.pop();
    text = render(m, left);
  }
  while (mapBytes(text) > MAP_MAX_BYTES) text = text.slice(0, Math.floor(text.length * 0.95));
  return text;
}
