/**
 * Word suggestions: the grey rest of the word after the caret (and the next word, dimmer), from the Grayling engine on this
 * computer (docs/plans/word-suggestions.md). The types and limits the text boxes, the server and the engine agree on come
 * from the `grayling` package (its README says what each is); what is Hydor's own is added here: the switch for whole
 * sentences (`fixSentences`, a preview, off until it is turned on) and the shapes of its request and answer.
 */
import { SUGGEST_DEFAULTS as PACKAGE_DEFAULTS, type SuggestCounts, type SuggestSettings as PackageSettings, type SuggestState as PackageState, type SuggestStatus as PackageStatus, type SuggestUsage as PackageUsage } from 'grayling';
export * from 'grayling';

/** The package's settings, and Hydor's own `fixSentences`: a sentence the person finishes is corrected, every change taken with one Tab. */
export interface SuggestSettings extends PackageSettings {
  /** Whole sentences (a preview): off until it is turned on; it needs the language model. */
  fixSentences: boolean;
}

export const SUGGEST_DEFAULTS: SuggestSettings = { ...PACKAGE_DEFAULTS, fixSentences: false };

/**
 * The counts of how suggestions helped: since the start, today, the last 7 days, and (from Grayling 0.1.15) the last 30 days
 * and the last 365. An older engine leaves `month` and `year` out: Settings then offers only the periods it has.
 */
export interface SuggestUsage extends PackageUsage {
  month?: SuggestCounts;
  year?: SuggestCounts;
}

export interface SuggestStatus extends Omit<PackageStatus, 'usage'> {
  usage: SuggestUsage;
}

export interface SuggestState extends Omit<PackageState, 'settings' | 'status'> {
  settings: SuggestSettings;
  status: SuggestStatus;
}

/** The periods the numbers of "How it's helping" can be of, in the order they are offered. */
export const USAGE_PERIODS = ['today', 'week', 'month', 'year', 'all'] as const;
export type UsagePeriod = (typeof USAGE_PERIODS)[number];
export const isUsagePeriod = (v: unknown): v is UsagePeriod => (USAGE_PERIODS as readonly unknown[]).includes(v);

const USAGE_FIELD = { today: 'today', week: 'week', month: 'month', year: 'year', all: 'total' } as const;

/** The counts of a period (`all` is everything since counting began); undefined when the engine did not send them. */
export const usageCounts = (u: SuggestUsage | undefined, p: UsagePeriod): SuggestCounts | undefined => u?.[USAGE_FIELD[p]];

/** The periods the engine has counts of: all five, or those an older engine sends (it leaves the last 30 days and 12 months out). */
export const usagePeriodsOf = (u: SuggestUsage | undefined): UsagePeriod[] => USAGE_PERIODS.filter((p) => usageCounts(u, p));

/** The period to show: the one chosen, or Today when the engine has no counts for it. */
export const usagePeriodShown = (chosen: UsagePeriod, u: SuggestUsage | undefined): UsagePeriod => (usagePeriodsOf(u).includes(chosen) ? chosen : 'today');

/** The longest sentence a correction is asked for, in characters. */
export const SENTENCE_MAX = 400;
/** The most of the text before a sentence that goes with it, in characters. */
export const SENTENCE_BEFORE_MAX = 300;

/** POST /api/suggest/correct: the sentence the person just finished, and what goes with it. */
export interface SentenceRequest {
  surface: 'chat' | 'doc' | 'text';
  /** The sentence, at most 400 characters. */
  text: string;
  /** The text before it in the box (its last 300 characters are read). */
  before?: string;
  /** Its language when known (`en`, `el`, `de-AT`). */
  lang?: string;
  /** The page's id: a newer correction of the same page drops the one before (word suggestions have their own). */
  client?: string;
}

/** One change of the sentence: its characters `start..end` (as `[...text]` counts them; `end` excluded) become `replacement`. */
export interface SentenceEdit {
  start: number;
  end: number;
  replacement: string;
  /** `case`, `punct`, `slip_nonword`, `slip_word`, `word_ins`, `word_del` or `other`. */
  kind: string;
}

/** The corrected sentence and its changes, in order and not overlapping. */
export interface SentenceAnswer {
  text: string;
  edits: SentenceEdit[];
}
