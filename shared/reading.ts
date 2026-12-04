// What the Browser's reading features show of a tab (server/browser/reading/): a reading job and its progress, the levels
// of Simpler words, and the marks a job puts on a page. Passages and jobs are the shared parts under them.

/** The kinds of reading job a tab can have: one at a time. */
export type ReadingKind = 'quiz' | 'claims' | 'coverage' | 'terms';

/** A tab's reading job (server/browser/reading/job.ts), as its view reports it. */
export interface TabReading {
  kind: ReadingKind;
  state: 'working' | 'done' | 'failed';
  /** What it is doing, by a short name of its kind's ("reading", "asking"). */
  step: string;
  done: number;
  total: number;
  /** Why it failed, in a sentence. */
  error?: string;
  /** The model it asks, by its name ("Claude Haiku"). */
  model?: string;
}

/**
 * A mark on a page's words: a highlight of yours, the three results of a checked claim (underlines that differ in shape as
 * well as colour: solid, wavy, dotted), and a term explained (a dotted underline).
 */
export type MarkKind = 'highlight' | 'claim-supported' | 'claim-disputed' | 'claim-unclear' | 'term';

/** The levels of Simpler words, in the order offered: the one that leaves nothing out first. */
export const SIMPLIFY_LEVELS = ['plain', 'simple', 'very-simple'] as const;
export type SimplifyLevel = (typeof SIMPLIFY_LEVELS)[number];
export const isSimplifyLevel = (v: unknown): v is SimplifyLevel => (SIMPLIFY_LEVELS as readonly unknown[]).includes(v);

/** Explain hard words on a tab: on, and how many terms are marked. */
export interface TabTerms {
  count: number;
}
