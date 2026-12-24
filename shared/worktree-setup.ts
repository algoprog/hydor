// What a project runs in the worktrees made for its sessions (server/worktree-setup): commands that set a new one up
// (install the dependencies), start its dev server, and clean up when the session is put away. They are kept with the
// project (Space.worktree) or in the repository, in .hydor/worktree.json, which runs only once the person has allowed it.

export interface WorktreeCommands {
  /** Run when a worktree is made, one command a line; the first that fails stops it. */
  setup?: string;
  /** The dev server: started once the setup is done, left running in the background. */
  start?: string;
  /** Run when the session is archived, or its worktree removed. */
  cleanup?: string;
  /** False: the agent starts at once, beside the setup. Absent or true: it gets its first message when the setup is done. */
  wait?: boolean;
}

export const COMMAND_FIELDS = ['setup', 'start', 'cleanup'] as const;
export const MAX_COMMANDS = 4000;
/** Where a repository keeps its own, from its root. */
export const WORKTREE_FILE = '.hydor/worktree.json';

/** A command as text: a list is one a line. Null for anything else. */
const textOf = (v: unknown): string | null =>
  typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : Array.isArray(v) && v.every((x) => typeof x === 'string') ? v.map((x: string) => x.trim()).filter(Boolean).join('\n') : null;

/** What is wrong with commands as given, in words, or null: said to who wrote them, since a wrong one is left out whole. */
export function worktreeCommandsProblem(v: unknown): string | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return 'It must be an object with setup, start or cleanup';
  const b = v as Record<string, unknown>;
  for (const k of COMMAND_FIELDS) {
    if (b[k] === undefined || b[k] === null) continue;
    const t = textOf(b[k]);
    if (t === null) return `${k} must be text, or a list of commands`;
    if (t.length > MAX_COMMANDS) return `${k} is longer than ${MAX_COMMANDS} characters: put it in a script and run that`;
  }
  return COMMAND_FIELDS.some((k) => textOf(b[k])) || b.wait === false ? null : 'It has no setup, start or cleanup';
}

/** Commands as given (a request, a file), trimmed; null when nothing is set. One too long is left out, never cut short: half a command is another command. */
export function cleanWorktreeCommands(v: unknown): WorktreeCommands | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const b = v as Record<string, unknown>;
  const out: WorktreeCommands = {};
  for (const k of COMMAND_FIELDS) {
    const t = textOf(b[k]);
    if (t && t.length <= MAX_COMMANDS) out[k] = t;
  }
  if (b.wait === false) out.wait = false;
  return Object.keys(out).length ? out : null;
}

/** The repository's own commands, and what the person said of exactly these: allowed, refused, or not asked yet. */
export interface RepositoryCommands {
  commands: WorktreeCommands;
  /** Of the commands: an answer holds for these alone, so changed ones are asked about again. */
  hash: string;
  allowed: boolean | null;
}

/** One of a worktree's commands, as it last ran. */
export interface WorktreeStep {
  command: string;
  state: 'running' | 'done' | 'failed' | 'stopped';
  at: number;
  endedAt?: number;
  code?: number;
  /** The end of what it printed. */
  output: string;
}

/** A session's worktree and its commands, for its window (GET /api/sessions/:key/worktree/setup). */
export interface WorktreeSetupView {
  setup?: WorktreeStep;
  start?: WorktreeStep;
  cleanup?: WorktreeStep;
  /** The commands there are, whether they ran or not. */
  commands: WorktreeCommands;
  /** The port kept for this worktree: HYDOR_PORT in its commands. */
  port?: number;
}

/** What the card of a session shows while its first message waits for the setup. */
export interface WorktreeSetupAsk {
  state: 'ask' | 'running' | 'failed';
  commands: WorktreeCommands;
  /** When the setup started. */
  at?: number;
  code?: number;
  output?: string;
}

export const SETUP_HEAD = '[Worktree · setup failed]';

/** The message an agent that did not wait for the setup gets when it failed: its text after the head line, or null for any other. */
export const setupNoticeOf = (text: string): { body: string } | null => (text.startsWith(`${SETUP_HEAD}\n`) ? { body: text.slice(SETUP_HEAD.length + 1) } : null);
