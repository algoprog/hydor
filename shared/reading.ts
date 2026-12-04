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

// ---- Paper mode (server/browser/reading/paper.ts) -------------------------------------------------------------------------

/** A page recognised as a paper: what the address bar's chip needs. */
export interface TabPaper {
  /** The paper's title, '' when the page gives none. */
  title: string;
}

/** A paper's record as the Paper panel shows it: what the page or a source says, nothing guessed ('' where it says nothing). */
export interface PaperRecordView {
  title: string;
  authors: string[];
  year: string;
  venue: string;
  doi: string;
  arxiv: string;
  url: string;
  abstract: string;
}

/** What a paper was looked up by: the only thing of it sent anywhere. */
export type PaperIdKind = 'doi' | 'arxiv' | 'title';

/** A paper you already keep in the Reading list. */
export interface PaperHeld {
  id: string;
  title: string;
  /** Its project's name, '' for none. */
  project: string;
  /** To read, Reading or Read. */
  status: string;
  url: string;
}

export interface PaperPanel {
  /** The page it is about. */
  page: string;
  record: PaperRecordView;
  /** What the lookup sent (absent before one: the record is the page's tags alone, and nothing was sent). */
  sent?: PaperIdKind | 'nothing';
  /** What could not be looked up, in sentences. */
  notes: string[];
  /** An open copy (null: none known; absent before the lookup). `pdf` is '' when only its page is known. */
  free?: { url: string; pdf: string; host: string } | null;
  /** How many works cite it (absent: not known), and whether their list can be asked for. */
  cited?: { count: number };
  /** The same paper, when the Reading list has it. */
  same?: PaperHeld;
  /** Papers you keep that are close to it. */
  close: PaperHeld[];
  bibtex: string;
  apa: string;
  /** Whether a PDF of it can be tried for: the page's own, or an open copy. */
  pdf: boolean;
}

export type CitedSort = 'most' | 'newest';

export interface CitingPaper {
  /** OpenAlex's id of the work. */
  id: string;
  title: string;
  authors: string;
  year: string;
  venue: string;
  url: string;
  cited: number;
}

export interface PaperCited {
  rows: CitingPaper[];
  /** Why there is no list, in a sentence. */
  error?: string;
}

export interface PaperSaved {
  /** Added now (false: the list had it, and its record was completed). */
  added: boolean;
  id: string;
  title: string;
  /** Its project's name, '' for none. */
  project: string;
  /** A PDF was saved with it, read through the tab's own sign-ins or from an open copy. */
  pdf?: 'tab' | 'open';
  /** The project's agents can read the PDF. */
  agents: boolean;
  notes: string[];
}
