// Fill this form from my documents (docs/plans/browser-features/3-memory-forms.md): what the server and the column
// beside the page share. A form in a tab of your own browsing is read into questions; the ones a model may answer are
// answered from your profile, notes and documents, checked on this computer and typed into the page. Nothing is ever
// submitted: there is no code that presses a button.

/** The kinds of field a form can have. 'checkbox' is a single box (yes or no), 'checkboxes' a group to tick several of. */
export type FormFieldKind = 'text' | 'textarea' | 'number' | 'email' | 'tel' | 'url' | 'date' | 'select' | 'radio' | 'checkbox' | 'checkboxes' | 'file' | 'other';

/** Why a question is never answered by a model: it is yours alone. */
export type FormNever =
  | 'consent'
  | 'captcha'
  | 'payment'
  | 'sensitive'
  | 'identity'
  | 'demographic'
  | 'authorization'
  | 'disability'
  | 'veteran'
  | 'criminal'
  | 'salary'
  | 'notice';

/** What the column says of a question that is yours alone. */
export const NEVER_WHY: Record<FormNever, string> = {
  consent: 'Agreeing, consenting or certifying is yours to do.',
  captcha: 'A check that you are human is yours to answer.',
  payment: 'Payment details are never filled.',
  sensitive: 'Passwords, codes and security questions are never filled.',
  identity: 'Identity and bank numbers are never filled.',
  demographic: 'Questions about who you are (such as gender, age or nationality) are never answered for you.',
  authorization: 'Work authorization and sponsorship are never answered for you.',
  disability: 'Disability questions are never answered for you.',
  veteran: 'Veteran status is never answered for you.',
  criminal: 'Questions about criminal or immigration records are never answered for you.',
  salary: 'Salary is never answered for you.',
  notice: 'Your notice period and start date are never answered for you.',
};

/** Why Hydor cannot fill a field at all in this version. */
export type FormUnsupported = 'file' | 'custom' | 'other';
export const UNSUPPORTED_WHY: Record<FormUnsupported, string> = {
  file: 'Files are yours to attach.',
  custom: 'This field is drawn by the site’s own code: fill it yourself.',
  other: 'This kind of field is not filled yet.',
};

/** Why a question is left to you, or an answer not typed: shown beside it in the column, and translated there. */
export const FORM_WHY = {
  notSaid: 'Your things do not say.',
  nothingFits: 'Nothing in your profile, notes or documents fits this.',
  left: 'Left for an agent session, which is not here yet.',
  holds: 'It already holds something.',
  noName: 'The page gives this field no name.',
  changed: 'The page changed since the form was read: read it again',
  redrawn: 'The page has drawn this field again: read the form once more.',
  notTaken: 'The page did not take what was typed.',
  invalid: 'The page says what was typed does not fit the field: look at it.',
  fixed: 'The field cannot be changed.',
  notTyped: 'This kind of field is not typed into.',
  noFocus: 'The field would not take the focus.',
  notDate: 'This is not a date field.',
  notList: 'This is not a list to pick from.',
  choiceGone: 'The choice is no longer in the list.',
  yoursToTick: 'This choice is yours to tick.',
  choiceMissing: 'The choice is no longer there.',
  unknown: 'Unknown step.',
  notFilled: 'This kind of field is not filled.',
  notAmong: 'The answer is not among the choices.',
  noAnswer: 'There was no answer.',
  notYesNo: 'The answer is neither yes nor no.',
  notNumber: 'The answer is not a number.',
  numberRange: 'The number is outside what the field allows.',
  notWholeDate: 'The answer is not a whole date.',
  dateRange: 'The date is outside what the field allows.',
  notEmail: 'The answer is not an email address.',
  notPhone: 'The answer is not a phone number.',
  notAddress: 'The answer is not a web address.',
  tooLong: 'The answer is longer than the field allows.',
  format: 'The answer does not have the format the field asks for.',
  notWritten: 'The answer is not written that way in the source.',
  numberNotWritten: 'The number is not written in the source.',
  dateNotWritten: 'The date is not written in the source.',
  otherNumber: 'The answer has a number the source does not.',
  nothingShared: 'The answer shares nothing with its source.',
  noSource: 'It names no source it was given.',
  noQuote: 'Its quote is not in the source.',
} as const;


export interface FormQuestion {
  /** q1, q2… in the order of the page. */
  id: string;
  label: string;
  /** The heading or group it is under, when there is one. */
  section?: string;
  kind: FormFieldKind;
  /** The choices of a select, radio group or checkbox group (all of them; at most 40 go to a model). */
  options?: string[];
  required?: boolean;
  /** It already holds something (what is not read). */
  filled?: boolean;
  /** A long-answer box: over 400 characters asked, or it asks why, to describe or to explain. */
  long?: boolean;
  never?: FormNever;
  unsupported?: FormUnsupported;
}

/** A form read from a tab. */
export interface FormRead {
  id: string;
  tab: string;
  host: string;
  /** In the order of the page. */
  questions: FormQuestion[];
  /** The page has more fields than are read at once. */
  more?: boolean;
  /** Whether the Fill this form chip is off on this site. */
  chipOff?: boolean;
}

export interface FormProject {
  id: string;
  name: string;
  /** How many documents it has. */
  docs: number;
}

/** What you can tick as sources: whether there is anything in each. */
export interface FormSourcesHere {
  profile: boolean;
  notes: number;
  /** Projects with documents, the one used last first; "" is your shared documents. */
  projects: FormProject[];
}

export interface FormSourcesPicked {
  profile: boolean;
  notes: boolean;
  documents: boolean;
  /** The project to take documents from ("" or absent: your shared documents). */
  project?: string;
}

export const DEFAULT_SOURCES: FormSourcesPicked = { profile: true, notes: true, documents: true };

/** A short form is answered with one quick call: at most this many questions for a model, and no long-answer box. */
export const SHORT_FORM = 15;

export interface FormPlan {
  id: string;
  read: string;
  /** Over the short-form test: it would need an agent session, which is not built yet. */
  long: boolean;
  /** You chose the quick model for a long form: it gets the first questions only. */
  quick: boolean;
  /** The ids of the questions the model is asked. */
  asked: string[];
  /** The ids left to you because the form is long. */
  left: string[];
  /** How many facts go with them. */
  facts: { profile: number; notes: number; documents: number };
  model: { name: string; local: boolean };
  /** Exactly what is sent when you press Fill: null when nothing would be (nothing to ask, or nothing known). */
  goes: { system: string; prompt: string } | null;
}

export type FormSourceKind = 'profile' | 'note' | 'document';

/** Where an answer came from, with the words of it that give the answer. */
export interface FormSource {
  from: FormSourceKind;
  /** The note's number, the document's path, or "" for the profile. */
  ref: string;
  title: string;
  /** The line, note or passage the model was given. */
  text: string;
  /** The words of it the model quoted. */
  quote: string;
  /** A part of a document (a page, a heading). */
  part?: string;
}

/**
 * filled: typed into the page. unverified: an answer whose quote was not found, not typed (Use it types it).
 * needs: yours to fill, with why. kept: it already held something and was left alone. waiting: not filled yet.
 */
export type FormState = 'waiting' | 'filled' | 'unverified' | 'needs' | 'kept';
/** found: an answer found in your things. drafted: worked out or written from them. yours: one you typed in the column. */
export type FormMark = 'found' | 'drafted' | 'yours';

export interface FormAnswer {
  q: string;
  state: FormState;
  /** The answer as shown (a checkbox group's choices joined). */
  value?: string;
  values?: string[];
  mark?: FormMark;
  source?: FormSource;
  why?: string;
}

export interface FormResult {
  plan: string;
  answers: FormAnswer[];
  /** How many model calls this form has taken. */
  calls: number;
}

/** What the column asks of the page while it shows a result. */
export interface FormPoll {
  /** A mark on the page was clicked: its question. */
  clicked: string | null;
  /** The page is not the one that was read any more. */
  gone: boolean;
}

/** The tab's page has a long form: the address bar offers Fill this form. */
export interface TabForm {
  fields: number;
}

/** The chip's size rule: this many empty fields in one form, a required long-answer box counting as three. */
export const LONG_FORM_FIELDS = 10;
export const LONG_BOX_WEIGHT = 3;
