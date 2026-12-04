// The parts of the labelled-set method for You've seen this before (docs/plans/browser-features/3-memory-forms.md, "Choosing T and
// Z for precision") that need nothing but numbers: what a labelled pair is, the lower 95% Wilson bound, which pairs a threshold
// would show, and the choice of a source's thresholds. The scripts around it (pairs.ts, label.ts, choose.ts) only read and write.
import type { SeenSource } from '../../shared/seen.ts';
import { SEEN_SOURCES } from '../../shared/seen.ts';

/** A page of the person's browsing, as it is looked at. */
export interface PageRow {
  id: string;
  url: string;
  title: string;
  site: string;
  /** The text that is embedded for it (what the app embeds: title, description, the start of the article). */
  text: string;
  /** Where the article's words came from: a capture of the page, or only its title (a weaker test of the chip). */
  from: 'captured' | 'title';
}

/** A page and one thing of the person's that is close to it, to be labelled. */
export interface Pair {
  id: string;
  page: string;
  source: SeenSource;
  ref: string;
  title: string;
  place: string;
  passage: string;
  cosine: number;
  /** How far it stands out of its source's bulk; null where the source is too small to measure it. */
  stand: number | null;
  /** How many items the stand-out is measured against. */
  n: number;
}

export type Label = 'useful' | 'not';
export type Labels = Record<string, Label>;

/** What the pairs file says of what was left out of it (the most pairs a person is asked to label). */
export interface PairsFile {
  version: 1;
  /** The embedding model the vectors came from (thresholds do not carry to another). */
  model: string;
  pages: PageRow[];
  pairs: Pair[];
  /** Per source: how many pairs there were above the loose floor, and the weakest that was kept when some were left out. */
  coverage: Record<SeenSource, { found: number; kept: number; minStand?: number; minCosine?: number; truncated: boolean }>;
}

/** The sources a small bulk has no stand-out for: the floor alone decides (as decide.ts has it). */
export const FEW = 12;

/** The loosest a pair may be and still be asked about: precision counts only what a chip would show. */
export const LOOSE = { cosine: 0.4, stand: 2 };
/** The most pairs one person is asked to label. */
export const MAX_PAIRS = 300;
/** The least shown pages a threshold may be chosen on, and the lower bound its precision must reach. */
export const MIN_SHOWN = 50;
export const MIN_LOWER = 0.8;

/** The lower end of the 95% Wilson score interval of a proportion `k` of `n` (0 for no trials). */
export function wilsonLower(k: number, n: number, z = 1.96): number {
  if (n <= 0) return 0;
  const p = k / n;
  const z2 = z * z;
  return (p + z2 / (2 * n) - z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / (1 + z2 / n);
}

/** Whether a pair passes a source's thresholds: its cosine, and its stand-out (not asked of a small source). */
export const passesAt = (p: Pick<Pair, 'cosine' | 'stand' | 'n'>, T: number, Z: number): boolean => p.cosine >= T && (p.n < FEW || (p.stand !== null && p.stand >= Z));

export interface Shown {
  /** Pages that would show the chip, and those among them where a labelled match is useful. */
  shown: number;
  useful: number;
  lower: number;
  precision: number;
  /** Of the pages that have a useful match in this source, the share whose chip would carry one. */
  recall: number;
}

/** What thresholds would do to one source's labelled pairs: a page shows the chip when one of its pairs passes, and is right when a passing pair is useful. */
export function evaluate(pairs: readonly Pair[], labels: Labels, source: SeenSource, T: number, Z: number): Shown {
  const mine = pairs.filter((p) => p.source === source && labels[p.id]);
  const pages = new Map<string, { passed: boolean; right: boolean; anyUseful: boolean }>();
  for (const p of mine) {
    const s = pages.get(p.page) ?? { passed: false, right: false, anyUseful: false };
    if (labels[p.id] === 'useful') s.anyUseful = true;
    if (passesAt(p, T, Z)) {
      s.passed = true;
      if (labels[p.id] === 'useful') s.right = true;
    }
    pages.set(p.page, s);
  }
  let shown = 0;
  let useful = 0;
  let withUseful = 0;
  let caught = 0;
  for (const s of pages.values()) {
    if (s.passed) shown++;
    if (s.right) useful++;
    if (s.anyUseful) withUseful++;
    if (s.anyUseful && s.right) caught++;
  }
  return { shown, useful, lower: wilsonLower(useful, shown), precision: shown ? useful / shown : 0, recall: withUseful ? caught / withUseful : 0 };
}

export interface Chosen {
  source: SeenSource;
  /** Chosen: the thresholds and the numbers they were chosen on. */
  T?: number;
  Z?: number;
  shown?: number;
  useful?: number;
  lower?: number;
  recall?: number;
  /** How many pairs of this source were labelled. */
  labelled: number;
  /** Not chosen: why, in a line; the source stays off. */
  reason?: string;
}

const grid = (from: number, to: number, step: number) => {
  const out: number[] = [];
  for (let x = from; x <= to + 1e-9; x += step) out.push(Math.round(x * 1000) / 1000);
  return out;
};
/** The cosines and stand-outs tried. */
export const T_GRID = grid(0.4, 0.95, 0.01);
export const Z_GRID = grid(2, 9, 0.25);

/**
 * A source's thresholds: the lowest T (with the lowest Z that keeps it) at which at least MIN_SHOWN labelled pages would show
 * the chip and the lower Wilson bound of their precision is at least MIN_LOWER. None is ever chosen on fewer than MIN_SHOWN
 * shown pages, whatever its precision, and none where pairs were left out of the labelling (`coverage` says the weakest kept):
 * a threshold looser than that would show pages that were never asked about. Recall is reported, not chased.
 */
/**
 * Pairs the labelling left out are weaker than the weakest it kept, so a bar at or below that one would show pages that were never
 * asked about: it is not chosen from. `minStand` is the weakest stand-out kept, `minCosine` the weakest cosine kept among the
 * pairs of a source too small to have a stand-out.
 */
export function covered(coverage: PairsFile['coverage'][SeenSource] | undefined, T: number, Z: number): boolean {
  if (!coverage?.truncated) return true;
  if (coverage.minStand !== undefined && Z <= coverage.minStand) return false;
  if (coverage.minCosine !== undefined && T <= coverage.minCosine) return false;
  return true;
}

export function chooseFor(pairs: readonly Pair[], labels: Labels, source: SeenSource, coverage?: PairsFile['coverage'][SeenSource], o: { minShown?: number; minLower?: number } = {}): Chosen {
  // The floor of 50 is not a default a caller can lower: below it a bound says nothing.
  const minShown = Math.max(MIN_SHOWN, o.minShown ?? MIN_SHOWN);
  const minLower = o.minLower ?? MIN_LOWER;
  const labelled = pairs.filter((p) => p.source === source && labels[p.id]).length;
  const base: Chosen = { source, labelled };
  if (labelled < minShown) return { ...base, reason: `only ${labelled} pairs were labelled; at least ${minShown} are needed` };
  let best: { T: number; Z: number; s: Shown } | null = null;
  let seen = 0;
  for (const T of T_GRID) {
    for (const Z of Z_GRID) {
      if (!covered(coverage, T, Z)) continue;
      const s = evaluate(pairs, labels, source, T, Z);
      seen = Math.max(seen, s.shown);
      if (s.shown >= minShown && s.lower >= minLower) {
        best = { T, Z, s };
        break;
      }
    }
    if (best) break;
  }
  if (!best) return { ...base, reason: seen < minShown ? `no thresholds show the chip on ${minShown} labelled pages (at most ${seen} would)` : `no thresholds reach a lower bound of ${minLower} over at least ${minShown} shown pages` };
  return { ...base, T: best.T, Z: best.Z, shown: best.s.shown, useful: best.s.useful, lower: Math.round(best.s.lower * 1000) / 1000, recall: Math.round(best.s.recall * 1000) / 1000 };
}

export function chooseAll(file: Pick<PairsFile, 'pairs' | 'coverage'>, labels: Labels, o: { minShown?: number; minLower?: number } = {}): Chosen[] {
  return SEEN_SOURCES.map((s) => chooseFor(file.pairs, labels, s, file.coverage[s], o));
}

/** The pairs to ask about: above the loose floor, at most `max`, shared between the sources, the strongest of each kept. */
export function pickPairs(all: readonly Pair[], max = MAX_PAIRS): { pairs: Pair[]; coverage: PairsFile['coverage'] } {
  const power = (p: Pair) => p.stand ?? p.cosine * 10;
  const by = new Map<SeenSource, Pair[]>(SEEN_SOURCES.map((s) => [s, all.filter((p) => p.source === s).sort((a, b) => power(b) - power(a))]));
  // Each source gets an equal share; what a small one leaves unused goes to the others.
  const quota = new Map<SeenSource, number>();
  let left = max;
  let open = SEEN_SOURCES.filter((s) => by.get(s)!.length > 0);
  while (open.length && left > 0) {
    const share = Math.floor(left / open.length) || 1;
    const next: SeenSource[] = [];
    for (const s of open) {
      const want = Math.min(share, by.get(s)!.length - (quota.get(s) ?? 0), left);
      quota.set(s, (quota.get(s) ?? 0) + want);
      left -= want;
      if ((quota.get(s) ?? 0) < by.get(s)!.length) next.push(s);
    }
    if (next.length === open.length && next.every((s) => !by.get(s)!.length)) break;
    open = next;
  }
  const pairs: Pair[] = [];
  const coverage = {} as PairsFile['coverage'];
  for (const s of SEEN_SOURCES) {
    const list = by.get(s)!;
    const kept = list.slice(0, quota.get(s) ?? 0);
    pairs.push(...kept);
    const truncated = kept.length < list.length;
    const withStand = kept.filter((p) => p.stand !== null);
    const without = kept.filter((p) => p.stand === null);
    coverage[s] = { found: list.length, kept: kept.length, truncated, ...(truncated && withStand.length ? { minStand: Math.min(...withStand.map((p) => p.stand!)) } : {}), ...(truncated && without.length ? { minCosine: Math.min(...without.map((p) => p.cosine)) } : {}) };
  }
  return { pairs, coverage };
}

// ---- a sample of pages --------------------------------------------------------------------------------------------------

export interface HistoryRow {
  url: string;
  title: string;
  at: number;
}

/** Addresses that do something when loaded again: they are not read, never sampled. */
export const ACTION_LIKE = /sign[-_]?out|log[-_]?out|unsubscribe|confirm|delete|remove|verify|activate|reset|token=|[?&](code|key|auth)=|\/(callback|oauth|invite)\b/i;

const weekOf = (t: number) => Math.floor(t / (7 * 86_400_000));
const siteOf = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

/**
 * Up to `n` pages of the history spread over sites and weeks: one page of each (site, week) in turn, round after round, none
 * twice. `skip` leaves out what is never remembered; addresses that look like actions and a search engine's results are left out.
 */
export function sampleHistory(rows: readonly HistoryRow[], n: number, skip: (url: string) => boolean = () => false): HistoryRow[] {
  const ok = rows.filter((r) => /^https?:\/\//i.test(r.url) && !ACTION_LIKE.test(r.url) && !skip(r.url) && r.title.trim());
  const cells = new Map<string, HistoryRow[]>();
  const seenUrl = new Set<string>();
  for (const r of ok.sort((a, b) => b.at - a.at)) {
    const u = r.url.split('#')[0];
    if (seenUrl.has(u)) continue;
    seenUrl.add(u);
    const k = `${siteOf(r.url)}|${weekOf(r.at)}`;
    cells.set(k, [...(cells.get(k) ?? []), r]);
  }
  const queues = [...cells.values()];
  const out: HistoryRow[] = [];
  for (let round = 0; out.length < n; round++) {
    let any = false;
    for (const q of queues) {
      if (round < q.length && out.length < n) (out.push(q[round]), (any = true));
    }
    if (!any) break;
  }
  return out;
}

// ---- where the files live -----------------------------------------------------------------------------------------------

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

/** The repository's root: labels hold the person's own browsing, which never goes into it. */
export const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
export const OUT = process.env.SEEN_EVAL_OUT ?? path.join(os.homedir(), 'hydor-seen-eval');

/** Refuses a folder inside the repository (labels and pairs hold pages the person visited), and the live data folder. */
export function assertOutside(dir: string): string {
  const d = path.resolve(dir);
  const inside = (root: string) => d === root || d.startsWith(root + path.sep);
  if (inside(REPO_ROOT)) throw new Error(`${d} is inside the repository: labels hold the pages you visited and stay outside it. Set SEEN_EVAL_OUT to a folder elsewhere.`);
  if (inside(path.join(os.homedir(), '.web-agent'))) throw new Error('Work on a copy of the database in a folder of its own, not in the live data folder.');
  return d;
}

/** A short stable id for a string. */
export const idOf = (s: string) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

export const pairsPath = (dir: string) => path.join(dir, 'pairs.json');
export const labelsPath = (dir: string) => path.join(dir, 'labels.json');

export function readPairs(dir: string): PairsFile {
  return JSON.parse(fs.readFileSync(pairsPath(dir), 'utf8')) as PairsFile;
}
export function readLabels(dir: string): Labels {
  try {
    const v = JSON.parse(fs.readFileSync(labelsPath(dir), 'utf8')) as Labels;
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}
/** Writes the labels whole, through a temporary file, so an interrupted write never loses what was labelled. */
export function writeLabels(dir: string, labels: Labels) {
  const f = labelsPath(dir);
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(labels));
  fs.renameSync(`${f}.tmp`, f);
}
