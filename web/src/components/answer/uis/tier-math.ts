// The tiers of a tier list and where each item stands in them (compare-tiers.tsx): plain functions, so the list is right
// whatever an agent wrote and whatever the user moved.

/** A tier: its label and the colour an agent gave it (a tone word or a hex colour; '' for the default). */
export interface TierDef {
  label: string;
  color: string;
}

export const DEFAULT_TIERS = ['S', 'A', 'B', 'C', 'D'];

const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');

/** The tiers as agents write them: labels, or { label, color } (also name, title, tone). S to D unless none are given. */
export function parseTiers(v: unknown): TierDef[] {
  const out: TierDef[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    if (x && typeof x === 'object') {
      const o = x as Record<string, unknown>;
      const label = text(o.label ?? o.name ?? o.title ?? o.tier).trim();
      if (label && !out.some((t) => t.label.toLowerCase() === label.toLowerCase())) out.push({ label, color: text(o.color ?? o.colour ?? o.tone).trim() });
    } else {
      const label = text(x).trim();
      if (label && !out.some((t) => t.label.toLowerCase() === label.toLowerCase())) out.push({ label, color: '' });
    }
  }
  return out.length ? out : DEFAULT_TIERS.map((label) => ({ label, color: '' }));
}

/** The tier a label names: its place in the list; -1 when it names none. A number is a place from 1 ("1" is the first tier). */
export function tierIndex(tiers: TierDef[], v: unknown): number {
  const t = text(v).trim().toLowerCase();
  if (!t) return -1;
  const i = tiers.findIndex((x) => x.label.toLowerCase() === t);
  return i;
}

/**
 * The items of each tier, in the agent's order: `tierOf[i]` is item i's tier (-1: none), `moved` what the user moved (item
 * → tier, -1 for taken out of every tier). The last list is the items in no tier.
 */
export function arrange(tierOf: number[], moved: Record<string, number>, tiers: number): number[][] {
  const rows: number[][] = Array.from({ length: tiers + 1 }, () => []);
  tierOf.forEach((t, i) => {
    const m = moved[i];
    const at = typeof m === 'number' && Number.isInteger(m) && m >= -1 && m < tiers ? m : t;
    rows[at >= 0 && at < tiers ? at : tiers].push(i);
  });
  return rows;
}

/** A move that changes nothing is not kept: the moves with those that put an item where the agent had it left out. */
export function cleanMoves(tierOf: number[], moved: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(moved)) {
    const i = Number(k);
    if (i in tierOf && typeof v === 'number' && v !== tierOf[i]) out[k] = v;
  }
  return out;
}

/** The tier list as words, for the message: "S: Bulbasaur, Pikachu" a line a tier (empty tiers left out). */
export function tierText(tiers: TierDef[], rows: number[][], names: string[], noneLabel: string): string {
  const lines = rows.map((r, t) => (r.length ? `${t < tiers.length ? tiers[t].label : noneLabel}: ${r.map((i) => names[i]).join(', ')}` : ''));
  return lines.filter(Boolean).join('\n');
}
