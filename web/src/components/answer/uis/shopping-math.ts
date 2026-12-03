// The numbers behind the shopping list: what a line costs, the totals of what is ticked and what is left, grouping by store
// section or by store, and the list as text.

export interface ShopLine {
  name: string;
  qty: number | null;
  unit: string;
  /** The price of the whole line, when given. */
  price: number | null;
  section: string;
  store: string;
  recipe: string;
  note: string;
  /** Whether it is ticked. */
  got: boolean;
}

/** An amount as an agent writes it: 2, "2", "1.5", "½", "1/2", "2 1/2"; null when it is none. */
export function qtyOf(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== 'string') return null;
  const t = v.trim().replace(',', '.');
  const glyph: Record<string, number> = { '½': 0.5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 0.25, '¾': 0.75, '⅛': 0.125 };
  let m = /^(\d+)?\s*([½⅓⅔¼¾⅛])$/.exec(t);
  if (m) return Number(m[1] ?? 0) + glyph[m[2]];
  m = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(t);
  if (m && Number(m[3]) > 0) return Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]);
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

export interface Totals {
  all: number;
  got: number;
  left: number;
  /** How many lines have a price, of all of them. */
  priced: number;
  lines: number;
  gotLines: number;
}

/** Totals of the lines given: what everything costs, what is ticked, what is left; lines without a price add nothing. */
export function totalsOf(lines: ShopLine[]): Totals {
  const t: Totals = { all: 0, got: 0, left: 0, priced: 0, lines: lines.length, gotLines: 0 };
  for (const l of lines) {
    if (l.got) t.gotLines++;
    if (l.price === null) continue;
    t.priced++;
    t.all += l.price;
    if (l.got) t.got += l.price;
    else t.left += l.price;
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  t.all = round(t.all);
  t.got = round(t.got);
  t.left = round(t.left);
  return t;
}

/** The lines in groups by one field, in the order the groups first appear; the ones without it go last under `other`. */
export function groupBy<T extends ShopLine>(lines: T[], by: 'section' | 'store', other: string): { name: string; lines: T[] }[] {
  const order: string[] = [];
  const map = new Map<string, T[]>();
  for (const l of lines) {
    const k = l[by].trim() || '';
    if (!map.has(k)) {
      map.set(k, []);
      order.push(k);
    }
    map.get(k)!.push(l);
  }
  const named = order.filter((k) => k !== '').map((k) => ({ name: k, lines: map.get(k)! }));
  return map.has('') ? [...named, { name: other, lines: map.get('')! }] : named;
}

/** The list as text to copy, grouped, with ticks and prices ("- [x] 2 × milk 1 l — 2.40"). */
export function listText(title: string, groups: { name: string; lines: ShopLine[] }[], fmt: (n: number) => string): string {
  const rows = groups.filter((g) => g.lines.length).map((g) => [g.name, ...g.lines.map((l) => `- [${l.got ? 'x' : ' '}] ${[l.qty !== null ? `${l.qty}${l.unit ? ` ${l.unit}` : ' ×'}` : '', l.name].filter(Boolean).join(' ')}${l.note ? ` (${l.note})` : ''}${l.price !== null ? ` — ${fmt(l.price)}` : ''}`)].filter(Boolean).join('\n'));
  return [title, ...rows].filter(Boolean).join('\n\n');
}
