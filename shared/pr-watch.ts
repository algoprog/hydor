// A session that watches its pull request (server/prwatch): its agent is woken when checks fail or pass, someone writes on
// it, or it comes to conflict with its base. What the server and the pages share: the settings a session keeps while it
// watches, and the message it is woken with, which the conversation draws as one quiet row.

/** What a session keeps while it watches its pull request (SessionExtra.prWatch); gone once it no longer does. */
export interface PrWatch {
  /** The pull request, by its address: another one linked to the session ends the watch. */
  url: string;
  /** When it began. */
  at: number;
  /** What the agent said is left to do once it is merged (it is woken at the merge only with this). */
  then?: string;
  /** The host's time of the last comment read, in ms, and the ids of those read at it or after. */
  cursor: number;
  seen: string[];
  /** The commit the checks below were of; a new one starts them afresh. */
  sha?: string;
  /** The checks that failed on it and the agent was told of. */
  failed?: string[];
  /** The agent was told that they all passed. */
  passed?: true;
  /** It conflicts with its base, and the agent was told. */
  conflict?: true;
  /** One read said so (Gitea says the same while it works it out): told once the next one agrees. */
  maybe?: true;
  /** How many times in a row it was woken by comments alone, and how many reads in a row failed. */
  quiet?: number;
  misses?: number;
}

/** What a message from the watch is about; `news` when it is more than one of them. */
export const PR_NEWS = ['checks failed', 'checks passed', 'comments', 'conflict', 'merged', 'closed', 'news'] as const;
export type PrNews = (typeof PR_NEWS)[number];

export const prHead = (what: PrNews) => `[Pull request · ${what}]`;

/** A message the watch sent: what it is about and its text after the head line, or null for any other message. */
export function prNoticeOf(text: string): { what: PrNews; body: string } | null {
  const m = /^\[Pull request · ([a-z ]+)\][ \t]*\n/.exec(text);
  const what = PR_NEWS.find((w) => w === m?.[1]);
  return m && what ? { what, body: text.slice(m[0].length) } : null;
}
