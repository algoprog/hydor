// Spaces: a project's sessions, files, documents, memory, instructions, skills and assistant in one place,
// picked by name on the start page in place of a folder. Each space has a folder of its own (its files, and so
// its project memory), and can work with other folders of yours where they are; knowledge bases of its own
// (shared/knowledge.ts) that only its sessions search, instructions every session in it gets, skills of its
// own its sessions get with the skill library (shared/skillpack.ts), and the assistant its sessions start as.
// What the server and the pages share.

import type { NotifySetting } from './notify-level.ts';
import type { ProjectSyncMark, SendHow } from './transfer.ts';
import type { WorktreeCommands } from './worktree-setup.ts';

export interface Space {
  id: string;
  name: string;
  /** A name from SPACE_COLORS. */
  color: string;
  description?: string;
  /** Where its sessions work, its files are and its memory is kept. */
  folder: string;
  /** Folders of yours it works with besides, where they are (a project, a folder of papers): its sessions get them too. */
  folders?: string[];
  /** What every session in it is told (who it is for, how to work, what to keep in mind). */
  instructions?: string;
  /** The assistant its sessions start as (General, Researcher…). */
  assistant?: string;
  /** Notifications for its sessions: Only when it needs me or None, for a time or until changed (shared/notify-level.ts); absent: All. */
  notify?: NotifySetting;
  /** Rules in words for the titles of its sessions, added to the title prompt (a date in front, a ticket number, a language); absent: Settings → General → Title rules alone. */
  titleRules?: string;
  /** What runs in the worktrees made for its sessions: setup, dev server, clean-up (shared/worktree-setup.ts). */
  worktree?: WorktreeCommands;
  /** False: its sessions search only the space's own knowledge, not the shared knowledge too. */
  sharedKnowledge?: boolean;
  /** Wiki memory for this project: true on, false off; absent: as Settings → Memory → Wiki memory says for projects (shared/wiki.ts). */
  wikiMemory?: boolean;
  /**
   * Whether agents in the user's other projects may search and read this project's notes, wiki, documents and
   * conversations (read only, only when they look for them). Absent or true: they may; false: they may not.
   */
  memoryShared?: boolean;
  /** The most documents its knowledge may hold for its wiki to read them (0 to 100000); absent: as Settings → Memory → Wiki memory says. */
  wikiDocumentLimit?: number;
  /**
   * The spaces it brings together, by id: a group. Its sessions get theirs too: their documents, instructions,
   * skills and folders. A group brings in plain spaces, not other groups.
   */
  members?: string[];
  /**
   * A project the app made by itself for a folder Claude Code or Codex worked in (server/spaces/found.ts): the
   * programs whose sessions it found there, or Codex's own project it came from. Absent for one you made.
   */
  found?: FoundIn[];
  /** It came from another machine (Settings → Machines): that machine's name, when, and how it was sent (shared/transfer.ts). */
  came?: { from: string; at: number; how: SendHow };
  /** It is kept in sync with its copy on another machine (shared/transfer.ts); only the sync routes set it. */
  sync?: ProjectSyncMark;
  /** All sync peers managed by this machine. */
  syncPeers?: ProjectSyncMark[];
  createdAt: number;
}

/** A program whose work made the app find a project. */
export type FoundIn = 'claude' | 'codex';

/** A space with how many sessions it has, when one was last at work, how many documents its knowledge holds, its skills, and what it holds kept. */
export interface SpaceView extends Space {
  sessions: number;
  lastAt?: number;
  docs: number;
  /** How many skills of its own it has (its Skills tab). */
  skills: number;
  /** How many things it holds kept: pages, slides, documents, pictures and videos. */
  library: number;
  /** How many people it is shared with now (links that work); absent when none. */
  people?: number;
  /** It has research in it (runs in its folder, a finding, an evaluation): its page shows the Research tab. Absent when none. */
  research?: true;
}

/** A project's work over the days asked for (the Projects page's Where the work went). */
export interface SpaceActivity {
  id: string;
  /** How many of its sessions were at work in those days. */
  sessions: number;
  /** How many messages its sessions were sent in those days. */
  prompts: number;
  /** Messages per day, oldest first, one for each of `days`. */
  byDay: number[];
  /** Its sessions' tokens in those days: input not served from the cache, input from the cache, and output. */
  tokensIn: number;
  tokensCached: number;
  tokensOut: number;
  /** What those tokens would cost at API prices, in dollars (the models with a known price only). */
  cost: number;
}

/** The projects' work, day by day (GET /api/projects/activity). */
export interface SpacesActivity {
  /** The days, oldest first, the last one today in the time zone asked for: `key` "2026-11-18", `start` its date as UTC midnight (ms). */
  days: { key: string; start: number }[];
  /** The projects at work in those days, the busiest first; those with none are left out. */
  projects: SpaceActivity[];
}

/** A space's colour, by name (as templates have theirs). */
export const SPACE_COLORS: Record<string, string> = {
  amber: '#d99a06',
  blue: '#3b82f6',
  green: '#22a55e',
  pink: '#ec4899',
  violet: '#8b5cf6',
  teal: '#14b8a6',
  orange: '#f97316',
  slate: '#64748b',
};

export const spaceColor = (s: Pick<Space, 'color'>) => SPACE_COLORS[s.color] ?? SPACE_COLORS.blue;

/** A space's guidelines (Agent Guidelines), as long as any level's. */
export const MAX_SPACE_INSTRUCTIONS = 20_000;
/** The most characters of rules for session titles, in Settings → General and in a project. */
export const MAX_TITLE_RULES = 600;
/** Most spaces a group brings together. */
export const MAX_GROUP = 12;
/** Most folders a space works with besides its own. */
export const MAX_FOLDERS = 12;

/** A space that brings others together. */
export const isGroup = (s: Pick<Space, 'members'>) => !!s.members?.length;

/** A folder worth a space of its own (the Spaces page's suggestions): sessions worked in it lately, or changed its files, and no space has it yet. */
export interface SpaceSuggestion {
  path: string;
  /** Sessions that worked in it or changed files in it, in the last 90 days. */
  sessions: number;
  /** Of those, how many only changed its files (they ran in another folder). */
  changed: number;
  /** When one of them was last at work. */
  lastAt: number;
}
