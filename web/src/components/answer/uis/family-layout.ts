// The family tree's layout (people-family.tsx): who is whose parent, child and partner, which generation each person is
// drawn in, where each box goes (partners side by side, children under their parents, nothing over anything) and where
// the lines run. Pure, so that it can be checked (family-layout-test.ts).

export interface Kin {
  id: string;
  name: string;
  parents: string[];
  partners: string[];
}

export interface Relations {
  n: number;
  parents: number[][];
  children: number[][];
  partners: number[][];
}

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * The family as places in the list: parents and partners named by id or by name (those not listed are left out), at
 * most two parents each, nobody an ancestor of themselves (the link that would close such a loop is left out), partners
 * both ways, and two who have a child together partners too.
 */
export function relate(people: Kin[]): Relations {
  const n = people.length;
  const byId = new Map<string, number>();
  const byName = new Map<string, number>();
  people.forEach((p, i) => {
    if (p.id && !byId.has(key(p.id))) byId.set(key(p.id), i);
    if (p.name && !byName.has(key(p.name))) byName.set(key(p.name), i);
  });
  const find = (ref: string) => byId.get(key(ref)) ?? byName.get(key(ref));
  const parents: number[][] = people.map(() => []);
  const children: number[][] = people.map(() => []);
  const partners: Set<number>[] = people.map(() => new Set());
  const descends = (from: number, to: number) => {
    const seen = new Set<number>();
    const stack = [from];
    while (stack.length) {
      const x = stack.pop()!;
      if (x === to) return true;
      for (const c of children[x]) if (!seen.has(c)) seen.add(c), stack.push(c);
    }
    return false;
  };
  people.forEach((p, i) => {
    for (const ref of p.parents) {
      const j = find(ref);
      if (j === undefined || j === i || parents[i].includes(j) || parents[i].length >= 2 || descends(i, j)) continue;
      parents[i].push(j);
      children[j].push(i);
    }
  });
  const join = (a: number, b: number) => {
    if (a === b) return;
    partners[a].add(b);
    partners[b].add(a);
  };
  people.forEach((p, i) => {
    for (const ref of p.partners) {
      const j = find(ref);
      if (j !== undefined) join(i, j);
    }
  });
  parents.forEach((ps) => ps.length === 2 && join(ps[0], ps[1]));
  return { n, parents, children, partners: partners.map((s) => [...s]) };
}

/** Everyone above (`up`) or below a person, with how many steps away at the least. */
export function lineOf(rel: Relations, i: number, up: boolean): Map<number, number> {
  const out = new Map<number, number>();
  let level = [i];
  for (let d = 1; level.length; d++) {
    const next: number[] = [];
    for (const x of level)
      for (const y of up ? rel.parents[x] : rel.children[x])
        if (!out.has(y) && y !== i) {
          out.set(y, d);
          next.push(y);
        }
    level = next;
  }
  return out;
}

/** Brothers and sisters: those who share a parent. */
export const siblingsOf = (rel: Relations, i: number): number[] => [...new Set(rel.parents[i].flatMap((p) => rel.children[p]))].filter((x) => x !== i).sort((a, b) => a - b);

/**
 * Each person's generation (0 the oldest) and the groups drawn side by side: partners share a row, except where one is
 * the other's ancestor or close to it (an uncle and a niece keep their own rows). A child is below both parents, and
 * parents are drawn just above their children.
 */
export function generations(rel: Relations): { gen: number[]; group: number[] } {
  const up = Array.from({ length: rel.n }, (_, i) => lineOf(rel, i, true));
  const group = Array.from({ length: rel.n }, (_, i) => i);
  const members = Array.from({ length: rel.n }, (_, i) => [i]);
  const reaches = (from: number, to: number) => {
    const seen = new Set<number>([from]);
    const stack = [from];
    while (stack.length) {
      const g = stack.pop()!;
      for (const m of members[g])
        for (const c of rel.children[m]) {
          const h = group[c];
          if (h === to) return true;
          if (!seen.has(h)) seen.add(h), stack.push(h);
        }
    }
    return false;
  };
  const merge = (a: number, b: number) => {
    const [x, y] = [group[a], group[b]];
    if (x === y) return;
    if (up[a].has(b) || up[b].has(a)) return;
    for (const [c, da] of up[a]) {
      const db = up[b].get(c);
      if (db !== undefined && db !== da && Math.min(da, db) <= 1) return;
    }
    if (reaches(x, y) || reaches(y, x)) return;
    for (const m of members[y]) group[m] = x;
    members[x].push(...members[y]);
    members[y] = [];
  };
  rel.parents.forEach((ps) => ps.length === 2 && merge(ps[0], ps[1]));
  rel.partners.forEach((ps, a) => ps.forEach((b) => a < b && merge(a, b)));
  // The groups in an order with every parent before its children.
  const ids = [...new Set(group)];
  const order: number[] = [];
  const seen = new Set<number>();
  const visit = (g: number) => {
    if (seen.has(g)) return;
    seen.add(g);
    for (const m of members[g]) for (const c of rel.children[m]) if (group[c] !== g) visit(group[c]);
    order.unshift(g);
  };
  for (let k = ids.length - 1; k >= 0; k--) visit(ids[k]);
  const level = new Map<number, number>(order.map((g) => [g, 0]));
  for (const g of order) for (const m of members[g]) for (const c of rel.children[m]) if (group[c] !== g) level.set(group[c], Math.max(level.get(group[c])!, level.get(g)! + 1));
  for (let k = order.length - 1; k >= 0; k--) {
    const g = order[k];
    const below = members[g].flatMap((m) => rel.children[m]).map((c) => level.get(group[c])!);
    if (below.length) level.set(g, Math.max(level.get(g)!, Math.min(...below) - 1));
  }
  const gen = group.map((g) => level.get(g)!);
  const low = Math.min(...gen, Infinity);
  return { gen: gen.map((g) => g - low), group };
}

export interface Sizes {
  boxW: number;
  boxH: number;
  /** Between partners side by side. */
  pairGap: number;
  /** Between people who are not. */
  gap: number;
  /** Between two lines running across, under a row. */
  lane: number;
}

export interface Family {
  parents: number[];
  kids: number[];
  /** Partners side by side, joined by a line between their boxes. */
  adjacent: boolean;
  /** Where its line comes down from, for each parent (one point, between them, for partners side by side). */
  from: { x: number; y: number; parent: number }[];
  /** The height of its line across; null for partners side by side without children. */
  laneY: number | null;
}

export interface Layout {
  gen: number[];
  /** Each box's left and top. */
  x: number[];
  y: number[];
  /** The people of each row, left to right. */
  rows: number[][];
  families: Family[];
  width: number;
  height: number;
}

/** Partners of one group in a line: the one with the most partners in it in the middle, theirs on either side. */
function lineUp(group: number[], rel: Relations): number[] {
  if (group.length < 3) return group;
  const inside = new Set(group);
  const partnersIn = (i: number) => rel.partners[i].filter((p) => inside.has(p));
  const hub = [...group].sort((a, b) => partnersIn(b).length - partnersIn(a).length || a - b)[0];
  const line = [hub];
  const placed = new Set(line);
  let right = true;
  const queue = [hub];
  while (queue.length) {
    const x = queue.shift()!;
    for (const p of partnersIn(x).sort((a, b) => a - b)) {
      if (placed.has(p)) continue;
      const side = x === hub ? right : line.indexOf(x) > line.indexOf(hub);
      if (x === hub) right = !right;
      if (side) line.push(p);
      else line.unshift(p);
      placed.add(p);
      queue.push(p);
    }
  }
  return [...line, ...group.filter((i) => !placed.has(i))];
}

/** The positions closest to those wanted (weighted least squares) that keep the order and do not overlap (pool adjacent violators). */
export function settle(want: number[], weight: number[], width: number[], gap: number): number[] {
  const offset: number[] = [];
  let acc = 0;
  for (let i = 0; i < want.length; i++) {
    offset.push(acc);
    acc += width[i] + gap;
  }
  const blocks: { sum: number; w: number; n: number }[] = [];
  want.forEach((d, i) => {
    let b = { sum: (d - offset[i]) * weight[i], w: weight[i], n: 1 };
    while (blocks.length && blocks[blocks.length - 1].sum / blocks[blocks.length - 1].w >= b.sum / b.w) {
      const a = blocks.pop()!;
      b = { sum: a.sum + b.sum, w: a.w + b.w, n: a.n + b.n };
    }
    blocks.push(b);
  });
  const out: number[] = [];
  for (const b of blocks) for (let k = 0; k < b.n; k++) out.push(b.sum / b.w + offset[out.length]);
  return out;
}

export function layoutFamily(rel: Relations, s: Sizes): Layout {
  const { gen, group } = generations(rel);
  // The units: a group's people, side by side in a row.
  const byGroup = new Map<number, number[]>();
  group.forEach((g, i) => byGroup.set(g, [...(byGroup.get(g) ?? []), i]));
  const units = [...byGroup.values()].map((m) => lineUp(m, rel));
  const unitOf: number[] = [];
  units.forEach((u, k) => u.forEach((i) => (unitOf[i] = k)));
  const width = units.map((u) => u.length * s.boxW + (u.length - 1) * s.pairGap);
  const offsetIn = (i: number) => units[unitOf[i]].indexOf(i) * (s.boxW + s.pairGap);

  // The families: the children of the same parents, and partners without children.
  const fam = new Map<string, { parents: number[]; kids: number[] }>();
  rel.parents.forEach((ps, c) => {
    if (!ps.length) return;
    const k = [...ps].sort((a, b) => a - b).join(',');
    const f = fam.get(k) ?? { parents: [...ps].sort((a, b) => a - b), kids: [] };
    f.kids.push(c);
    fam.set(k, f);
  });
  rel.partners.forEach((ps, a) => ps.forEach((b) => a < b && !fam.has(`${a},${b}`) && fam.set(`${a},${b}`, { parents: [a, b], kids: [] })));
  const families = [...fam.values()];

  // A first order: down from the oldest, a family at a time, so that brothers and sisters stay together.
  const rows: number[][] = [];
  const done = new Set<number>();
  const place = (k: number) => {
    if (done.has(k)) return;
    done.add(k);
    const g = gen[units[k][0]];
    (rows[g] ??= []).push(k);
    for (const i of units[k]) for (const c of rel.children[i]) place(unitOf[c]);
  };
  units
    .map((_, k) => k)
    .sort((a, b) => gen[units[a][0]] - gen[units[b][0]])
    .forEach((k) => units[k].every((i) => !rel.parents[i].length) && place(k));
  units.forEach((_, k) => place(k));
  for (let g = 0; g < rows.length; g++) rows[g] ??= [];

  // Fewer crossings: each row sorted by where those it is joined to in the row beside it stand, there and back a few
  // times, the best order seen kept.
  const links: [number, number][] = [];
  rel.parents.forEach((ps, c) => ps.forEach((p) => links.push([p, c])));
  const spot = () => {
    const at: number[] = [];
    rows.forEach((r) => {
      let x = 0;
      for (const k of r) {
        for (const i of units[k]) at[i] = x + offsetIn(i);
        x += width[k] + s.gap;
      }
    });
    return at;
  };
  const crossings = () => {
    const at = spot();
    let n = 0;
    for (let a = 0; a < links.length; a++)
      for (let b = a + 1; b < links.length; b++) {
        const [p, c] = links[a];
        const [q, d] = links[b];
        if (gen[p] === gen[q] && gen[c] === gen[d] && (at[p] - at[q]) * (at[c] - at[d]) < 0) n++;
      }
    return n;
  };
  let best = rows.map((r) => [...r]);
  let fewest = crossings();
  for (let pass = 0; pass < 8 && fewest > 0; pass++) {
    const down = pass % 2 === 0;
    const order = rows.map((_, g) => g);
    if (!down) order.reverse();
    for (const g of order) {
      const at = spot();
      const score = new Map<number, number>();
      rows[g].forEach((k) => {
        const xs = units[k].flatMap((i) => (down ? rel.parents[i] : rel.children[i]).map((j) => at[j] - offsetIn(i)));
        score.set(k, xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : at[units[k][0]]);
      });
      rows[g].sort((a, b) => score.get(a)! - score.get(b)!);
    }
    const n = crossings();
    if (n < fewest) {
      fewest = n;
      best = rows.map((r) => [...r]);
    }
  }
  best.forEach((r, g) => (rows[g] = r));

  // Where each stands: packed, then each row moved toward its parents and its children in turn, keeping the order.
  const left: number[] = [];
  rows.forEach((r) => {
    let x = 0;
    for (const k of r) {
      left[k] = x;
      x += width[k] + s.gap;
    }
  });
  const centre = (i: number) => left[unitOf[i]] + offsetIn(i) + s.boxW / 2;
  /** Where a family's line starts across: between its parents when they stand together. */
  const anchor = (ps: number[]) => (ps.length === 2 && unitOf[ps[0]] === unitOf[ps[1]] ? (centre(ps[0]) + centre(ps[1])) / 2 : centre(ps[0]));
  const PASSES = 30;
  for (let pass = 0; pass < PASSES; pass++) {
    const mode = pass >= PASSES - 6 ? (pass % 2 ? 'down' : 'up') : pass % 2 ? 'up' : 'down';
    const order = rows.map((_, g) => g);
    if (mode === 'up') order.reverse();
    for (const g of order) {
      const r = rows[g];
      const want: number[] = [];
      const weight: number[] = [];
      for (const k of r) {
        let sum = 0;
        let w = 0;
        for (const f of families) {
          if (!f.kids.length) continue;
          // As a child: under the family's parents.
          for (const c of f.kids)
            if (unitOf[c] === k) {
              const wt = mode === 'down' ? 1 : 0.15;
              sum += (anchor(f.parents) - offsetIn(c) - s.boxW / 2) * wt;
              w += wt;
            }
          // As the parents: over the middle of the children.
          if (unitOf[f.parents[0]] === k) {
            const kids = f.kids.map(centre);
            const mid = (Math.min(...kids) + Math.max(...kids)) / 2;
            const wt = (mode === 'up' ? 1 : 0.15) * Math.min(3, f.kids.length);
            sum += (left[k] + mid - anchor(f.parents)) * wt;
            w += wt;
          }
        }
        want.push(w ? sum / w : left[k]);
        weight.push(w || 0.02);
      }
      settle(want, weight, r.map((k) => width[k]), s.gap).forEach((x, j) => (left[r[j]] = x));
    }
  }
  const low = Math.min(...left.filter((v) => v !== undefined), Infinity);
  const x = unitOf.map((k, i) => Math.round(left[k] - (Number.isFinite(low) ? low : 0) + offsetIn(i)));
  const peopleRows = rows.map((r) => r.flatMap((k) => units[k]));
  const total = Math.max(0, ...x.map((v) => v + s.boxW));

  // The lines: each family's line across gets a lane under its parents' row, those that overlap on lanes of their own.
  const adjacent = (a: number, b: number) => unitOf[a] === unitOf[b] && Math.abs(units[unitOf[a]].indexOf(a) - units[unitOf[a]].indexOf(b)) === 1;
  const routed = families.map((f) => {
    const adj = f.parents.length === 2 && adjacent(f.parents[0], f.parents[1]);
    return { ...f, adjacent: adj, row: Math.max(...f.parents.map((p) => gen[p])), lane: -1 };
  });
  // A parent with several lines coming down gets a point for each, spread along the bottom of the box.
  const drops = new Map<number, number[]>();
  routed.forEach((f, k) => !f.adjacent && f.parents.forEach((p) => drops.set(p, [...(drops.get(p) ?? []), k])));
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const aim = (k: number, p: number) => {
    const f = routed[k];
    const xs = [...f.kids, ...f.parents.filter((q) => q !== p)].map((i) => x[i]);
    return xs.length ? mean(xs) : x[p];
  };
  for (const [p, ks] of drops) ks.sort((a, b) => aim(a, p) - aim(b, p));
  const dropX = (k: number, p: number) => {
    const ks = drops.get(p)!;
    return Math.round(x[p] + (s.boxW * (ks.indexOf(k) + 1)) / (ks.length + 1));
  };
  const starts = routed.map((f, k) => {
    if (f.adjacent) {
      const [a, b] = x[f.parents[0]] <= x[f.parents[1]] ? f.parents : [f.parents[1], f.parents[0]];
      return [{ x: Math.round((x[a] + s.boxW + x[b]) / 2), parent: a, half: true }];
    }
    return f.parents.map((p) => ({ x: dropX(k, p), parent: p, half: false }));
  });
  const lanes: number[] = [];
  rows.forEach((_, g) => {
    const here = routed
      .map((f, k) => ({ f, k }))
      .filter((v) => v.f.row === g && (v.f.kids.length || !v.f.adjacent))
      .map((v) => {
        const xs = [...starts[v.k].map((p) => p.x), ...v.f.kids.map((c) => x[c] + s.boxW / 2)];
        return { ...v, a: Math.min(...xs), b: Math.max(...xs) };
      })
      .sort((p, q) => p.a - q.a || p.b - q.b);
    const ends: number[] = [];
    for (const h of here) {
      let l = ends.findIndex((e) => e < h.a - 6);
      if (l < 0) l = ends.length;
      ends[l] = h.b;
      h.f.lane = l;
    }
    lanes[g] = ends.length;
  });
  const top: number[] = [];
  let at = 0;
  rows.forEach((_, g) => {
    top[g] = at;
    at += s.boxH + (g < rows.length - 1 ? 22 + Math.max(1, lanes[g]) * s.lane : lanes[g] ? 6 + lanes[g] * s.lane : 0);
  });
  const out: Family[] = routed.map((f, k) => ({
    parents: f.parents,
    kids: f.kids,
    adjacent: f.adjacent,
    from: starts[k].map((p) => ({ x: p.x, y: p.half ? top[gen[p.parent]] + s.boxH / 2 : top[gen[p.parent]] + s.boxH, parent: p.parent })),
    laneY: f.lane >= 0 ? top[f.row] + s.boxH + 11 + f.lane * s.lane : null,
  }));
  return { gen, x, y: gen.map((g) => top[g]), rows: peopleRows, families: out, width: total, height: at };
}
