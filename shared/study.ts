// Study: cards made from what you read (Quiz me on this page, Cards from your highlights), kept in decks and reviewed on a
// schedule on the Study page (server/study/). Shared by the server and the pages.

/** A card is a question and its answer, or a sentence with a gap. */
export type CardKind = 'qa' | 'cloze';
export const isCardKind = (v: unknown): v is CardKind => v === 'qa' || v === 'cloze';

/** The most characters a card's sides, its quote and a deck's name may hold. */
export const CARD_FRONT_MAX = 600;
export const CARD_BACK_MAX = 1500;
export const CARD_QUOTE_MAX = 600;
export const DECK_TITLE_MAX = 120;
/** The most cards one request adds, and the most a deck holds. */
export const CARDS_PER_ADD = 100;

/** A card as the pages show it. */
export interface StudyCard {
  id: string;
  deck: string;
  deckTitle: string;
  kind: CardKind;
  /** Markdown, with maths: a question, or a sentence whose gap reads […]. */
  front: string;
  /** Markdown: the answer, or the whole sentence with the gap's words in bold. */
  back: string;
  /** The page it came from ('' for none) and its title. */
  url: string;
  title: string;
  /** The words of the page it came from, with a little before and after, to mark them again. */
  quote: string;
  prefix: string;
  suffix: string;
  /** Where in a video it came from, in seconds. */
  startS: number | null;
  /** 0 new, 1 learning, 2 review, 3 relearning (server/study/fsrs.ts). */
  state: 0 | 1 | 2 | 3;
  due: number;
  reps: number;
  lapses: number;
  created: number;
}

/** A card to add. */
export interface NewCard {
  kind: CardKind;
  front: string;
  back: string;
  url?: string;
  title?: string;
  quote?: string;
  prefix?: string;
  suffix?: string;
  startS?: number | null;
}

export interface StudyDeck {
  id: string;
  title: string;
  /** The project's id, or null for none. */
  project: string | null;
  created: number;
  cards: number;
  /** Cards due now, and new ones still to see today. */
  due: number;
  fresh: number;
}

/** What is to be reviewed: the cards in order (due first, then new ones up to the day's limit) and the counts. */
export interface StudyQueue {
  cards: StudyCard[];
  /** Due now (also those past `limit`), and new ones left today. */
  due: number;
  fresh: number;
  /** Cards reviewed today. */
  today: number;
  /** When the next card not due yet is due, or null. */
  next: number | null;
}

export interface StudySettings {
  /** New cards shown a day. */
  newPerDay: number;
  /** One note a day when cards are due (Settings → Notifications → Cards to review). */
  remind: boolean;
  /** The hour of the day for it, in your time zone. */
  hour: number;
}

/** GET /api/study/settings: the settings, and the name of the model cards are made by. */
export type StudySettingsView = StudySettings & { model: string };

export const NEW_PER_DAY_MAX = 200;
/** The fewest cards due for a reminder to go. */
export const REMIND_LEAST = 5;
/** The grades, by name. */
export const GRADE_NAMES = ['Again', 'Hard', 'Good', 'Easy'] as const;

/** Where the Study page opens, and what the reminder opens. */
export const STUDY_PATH = '/study';

// ---- Quiz me on this page (server/browser/reading/quiz.ts) ----------------------------------------------------------

/** Where an item came from: the passage it names, and the words of it that back the item (checked to be in the passage). */
export interface QuizSource {
  passage: string;
  /** The passage's own words for the quote, with a little round them. */
  quote: string;
  prefix: string;
  suffix: string;
  /** Where in a video it starts, in seconds. */
  startS?: number;
}

export interface QuizCard extends QuizSource {
  id: string;
  kind: CardKind;
  front: string;
  back: string;
  /** The passage, for the panel to show under the card. */
  text: string;
  /** The page it is from, when that is not the result's own (cards from highlights of several pages). */
  url?: string;
  title?: string;
}

export interface QuizQuestion extends QuizSource {
  id: string;
  q: string;
  options: string[];
  answer: number;
  explain: string;
  text: string;
}

/** What a quiz job made, and what it left out. */
export interface QuizResult {
  /** The page it is about, and its title. */
  url: string;
  title: string;
  cards: QuizCard[];
  questions: QuizQuestion[];
  /** Items asked of the model and items kept: the rest were dropped because their quote is not in their passage (or they were broken). */
  asked: { cards: number; questions: number };
  dropped: { cards: number; questions: number };
  /** Part of a long page: how many parts it was read in. */
  parts: number;
  /** The model it went to ("Claude Haiku"). */
  model: string;
  /** Shorter than a page's whole text: the text was cut at this many characters. */
  cut?: number;
}

export interface QuizState {
  /** none: nothing asked on this page; working; done (with the result); failed. */
  state: 'none' | 'working' | 'done' | 'failed';
  result?: QuizResult;
  error?: string;
  /** The model the text goes to, for the line that says so. */
  model: string;
}

export interface QuizAsk {
  kinds?: CardKind[];
  /** About how many cards (up to 12). */
  count?: number;
}
export const QUIZ_CARDS_MAX = 12;
export const QUIZ_QUESTIONS = 5;
