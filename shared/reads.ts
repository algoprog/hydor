// Remember what pages say: what the Browser page and the server tell each other about the pages read (server/browser/reads/).

/** Why a page of a site is, or is not, remembered, as the padlock popover says it. */
export type ReadsSiteState = 'on' | 'setting-off' | 'site-off' | 'never' | 'private' | 'page';

export interface ReadsSite {
  host: string;
  /** Its pages are remembered now. */
  remembered: boolean;
  state: ReadsSiteState;
  /** For `never`: the list's group (mail, banking, health, tax, chat, passwords, accounts), `local`, `ai` or `person` (a site the person added). */
  group?: string;
  /** The site's own switch, as the person set it: true, false, or null when they did not. */
  mine: boolean | null;
}

export interface ReadsNeverGroup {
  id: string;
  name: string;
  /** How many sites the group lists. */
  sites: number;
}

export interface ReadsStatus {
  /** Browser settings → Pages → Remember what pages say. */
  on: boolean;
  /** Pages kept, and how many of them have text (the others are title and address only). */
  pages: number;
  withText: number;
  passages: number;
  /** Passages waiting for their vector. */
  vectorsWaiting: number;
  /** The text kept, in bytes before compression. */
  bytes: number;
  /** The list of sites never remembered that ships with the app, the sites the person added, and the sites with a switch of their own. */
  never: { groups: ReadsNeverGroup[]; added: string[] };
  sites: { host: string; on: boolean }[];
}

/** A page the search found by what it said. */
export interface ReadResult {
  id: number;
  url: string;
  title: string;
  readAt: number;
  /** A line of the passage that matched. */
  line: string;
}

export interface ReadCopy {
  read: { id: number; url: string; title: string; readAt: number; lang: string };
  text: string;
}
