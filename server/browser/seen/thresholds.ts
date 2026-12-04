// The bar a match must pass to show the You've seen this before chip, for each source: a cosine of at least `T` and a
// stand-out of at least `Z` standard deviations over the bulk of that source (the same idea as zMin in memory/search.ts; a
// cosine alone is not trusted for what is shown unasked, project finding 840).
//
// PROVISIONAL. The plan sets them from the person's own labelled pages (scripts/browser-seen-eval/: about an hour of
// labelling, a source shipping only when the lower 95% Wilson bound of its precision is at least 0.8 over at least 50 shown
// pages). Until that is done the code ships strict guesses for each source, and the Browser setting is off at first. When
// the person has run the labelling, `choose.ts` writes catalog/seen-thresholds.json, which replaces these source by source
// (a source that could not pass is off there) and marks them no longer provisional.
import fs from 'node:fs';
import path from 'node:path';
import { APP_ROOT } from '../../config.ts';
import { SEEN_SOURCES, type SeenLevel, type SeenSource } from '../../../shared/seen.ts';

export interface Threshold {
  /** The least cosine of the page's vector and the match's. */
  T: number;
  /** The least stand-out, in standard deviations over the bulk of the source's items (not asked of a source of fewer than 12). */
  Z: number;
  /** A guess made before the labelled set: the source's thresholds were not chosen on the person's pages. */
  provisional: boolean;
  /** The source cannot show the chip (it could not pass the labelled set). */
  off?: boolean;
}

/** Strict on purpose: a chip that is wrong makes people stop looking at it. Highlights are short, so their cosines run lower and need more standing out. */
export const PROVISIONAL: Record<SeenSource, Threshold> = {
  notes: { T: 0.6, Z: 4, provisional: true },
  docs: { T: 0.6, Z: 4, provisional: true },
  wiki: { T: 0.6, Z: 4, provisional: true },
  highlights: { T: 0.62, Z: 4.5, provisional: true },
};

/** The file `choose.ts` writes: the chosen thresholds with the numbers they were chosen on. */
export const THRESHOLDS_FILE = path.join(APP_ROOT, 'catalog', 'seen-thresholds.json');

export interface ChosenFile {
  version: number;
  /** The embedding model the labels were made with (VECTOR_MODEL): thresholds do not carry to another. */
  model?: string;
  sources: Partial<Record<SeenSource, Threshold & { shown?: number; useful?: number; lower?: number; recall?: number; labelled?: number; reason?: string }>>;
}

let override: ChosenFile | null | undefined;
export const setThresholdsForTests = (v: ChosenFile | null | undefined) => void (override = v);

function chosen(): ChosenFile | null {
  if (override !== undefined) return override;
  try {
    const v = JSON.parse(fs.readFileSync(THRESHOLDS_FILE, 'utf8')) as ChosenFile;
    return (override = v && typeof v === 'object' && v.sources ? v : null);
  } catch {
    return (override = null);
  }
}

/** One step: the amount a source's cosine bar moves for Show fewer and Show more, and when too many chips are marked not useful. */
export const STEP_T = 0.02;
/** What each step does to the stand-out bar beside it. */
export const STEP_Z = 0.25;
const LEVEL_STEPS: Record<SeenLevel, number> = { fewer: 2, default: 0, more: -2 };

/** A source's bar now: as shipped (or chosen), moved by the setting's level and by the steps its dismissals earned. */
export function thresholdFor(source: SeenSource, level: SeenLevel = 'default', tuned = 0): Threshold {
  const base = { ...(chosen()?.sources[source] ?? PROVISIONAL[source]) };
  const steps = LEVEL_STEPS[level] + tuned;
  return { T: round(base.T + steps * STEP_T), Z: round(base.Z + steps * STEP_Z), provisional: base.provisional !== false, ...(base.off ? { off: true } : {}) };
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Whether every source's bar is still a guess. */
export const allProvisional = () => SEEN_SOURCES.every((s) => thresholdFor(s).provisional);
