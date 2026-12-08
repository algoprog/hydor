// Rules: what agents may do, by target. A rule says what (a command, files, a connected app's tool, the web), where
// (its conditions) and what happens: Allow, Ask or Block. Rules are kept for everyone, for one agent, one project or
// one session; every layer that reaches a session counts, and the strictest verdict wins (Block over Ask over Allow).
// What people write in words is turned into a rule by the helper model and shown back in these words before it counts
// (server/rules/words.ts); the matcher is server/rules/match.ts, and each program's enforcement is server/rules/enforce.ts.

export type RuleAction = 'allow' | 'ask' | 'block';
export type RuleLayer = 'everyone' | 'agent' | 'project' | 'session';
export type FileOp = 'read' | 'write' | 'delete';

/** A command: a program and its arguments, as the shell parser reads it (never by matching the text). */
export interface CommandTarget {
  kind: 'command';
  /** The program, as named on the command line without its folder ("git", "rm", "curl"); "*" for any. */
  program: string;
  /** The words after it that say what it does: ["push"], ["pr", "merge"]. */
  sub?: string[];
  /** Any of these options: ["--force", "-f"] (also inside a group of short options, "-fd"). */
  flags?: string[];
  /** Any other word of it matches one of these (wildcards *). */
  args?: string[];
  /** git: the branch it changes (where a push goes; else the branch checked out). */
  branch?: string[];
  /** The repository it acts on, as owner/name (from its remote); git and gh. */
  repo?: string[];
  /** A host it reaches: a web address in it, ssh's machine, git's remote. */
  host?: string[];
  /** A file it names is inside, or outside, the session's folder. */
  where?: 'inside' | 'outside';
  /** Not when one of these holds. */
  except?: { branch?: string[]; repo?: string[]; host?: string[]; args?: string[] };
}

/** Files: what an agent reads, writes or deletes, by any tool or command. */
export interface FileTarget {
  kind: 'file';
  /** "write" covers deleting too. */
  ops: FileOp[];
  /** Paths, with * (within a folder) and ** (across folders), ~ for the home folder; a name without a slash matches anywhere. */
  paths?: string[];
  /** Inside, or outside, the session's folder (where the file really is: links followed). */
  where?: 'inside' | 'outside';
  /** Not these paths. */
  except?: string[];
}

/** A tool of a connected app or of another tool server, with conditions on its arguments. */
export interface ToolTarget {
  kind: 'tool';
  /** The app or tool server, by its id ("gmail", "github"; "hydor" for the app's own tools); "*" or none for any. */
  app?: string;
  /** Its tools, by name (wildcards: "send_*"). */
  tools: string[];
  /** Each must hold: the argument's value is one of `values` (wildcards), and none of `except`. */
  args?: { name: string; values?: string[]; except?: string[] }[];
  /** Only on what this session made ("here"), or only on what it did not ("elsewhere"). */
  made?: 'here' | 'elsewhere';
}

/** The web: domains an agent fetches from or sends to (any tool, and commands such as curl). */
export interface WebTarget {
  kind: 'web';
  /** "github.com" covers its subdomains too; "*" for any. */
  domains: string[];
  except?: string[];
  /** Fetching, sending (a form, data, a file, any method but GET and HEAD), or either (the default). */
  how?: 'fetch' | 'send' | 'any';
}

export type RuleTarget = CommandTarget | FileTarget | ToolTarget | WebTarget;
export type TargetKind = RuleTarget['kind'];

export interface Rule {
  id: string;
  layer: RuleLayer;
  /** The agent's, project's or session's id; "" for everyone. */
  scope: string;
  action: RuleAction;
  /** What the person wrote. */
  words: string;
  /** What it covers: any of these. */
  targets: RuleTarget[];
  /** Off: kept, but not checked. */
  on: boolean;
  createdAt: number;
  updatedAt: number;
}

/** One thing an agent is about to do, as the matcher reads it. */
export type RuleCall =
  | { kind: 'command'; command: string; cwd: string }
  | { kind: 'file'; op: FileOp; path: string; cwd: string }
  | { kind: 'tool'; app: string; tool: string; args: Record<string, unknown> }
  | { kind: 'web'; url: string; send: boolean };

/** What the rules say of a call: the strictest that applies, the rule behind it, and why. Null action: no rule applies. */
export interface RuleVerdict {
  action: RuleAction | null;
  rule?: RuleRef;
  /** Why, in a few words ("the command git push to main"; "it may push to main: the branch could not be read"). */
  why?: string;
  /** A Block rule might apply but could not be read for sure, so it asks. */
  unsure?: boolean;
}

export interface RuleRef {
  id: string;
  words: string;
  layer: RuleLayer;
  action: RuleAction;
}

/** A program's enforcement of a rule in a session as it runs now. */
export interface RuleReach {
  enforced: boolean;
  /** Why not, for **Not enforced here**. */
  why?: string;
}

/** A draft made from words: the rule, shown back in words with what it would match and not, before it is saved. */
export interface RuleDraft {
  action: RuleAction;
  targets: RuleTarget[];
  /** What the model could not put in the rule, for the person to read. */
  unsure?: string;
  examples: { match: RuleExample[]; noMatch: RuleExample[] };
}

/** An example call, as text (a command, a path with what is done to it, a tool call, a web address), with the matcher's verdict. */
export interface RuleExample {
  text: string;
  call: RuleCall;
}

/** A rule an approval card offers to make: the kind of call the person allowed again and again. */
export interface RuleOffer {
  /** What it counts ("cmd:git push", "tool:github:create_issue", "file:write:/home/me/notes", "web:example.com"). */
  kind: string;
  times: number;
  /** The rule it would make (Allow), and the words for it. */
  words: string;
  targets: RuleTarget[];
}

/** The quiet line a Block or an Ask leaves in the session (a note of kind "rule"). */
export interface RuleNote {
  action: 'block' | 'ask';
  rule: RuleRef;
  /** The step, in a few words. */
  call: string;
  unsure?: boolean;
  /** Which program it stopped or asked for ("Claude Code", "Custom", "Hydor’s tools", a connected app's name). */
  via?: string;
}

export const RULE_ACTIONS: RuleAction[] = ['allow', 'ask', 'block'];
export const RULE_LAYERS: RuleLayer[] = ['everyone', 'agent', 'project', 'session'];
/** Block over Ask over Allow. */
export const SEVERITY: Record<RuleAction, number> = { allow: 0, ask: 1, block: 2 };

export const actionLabel = (a: RuleAction) => (a === 'allow' ? 'Allow' : a === 'ask' ? 'Ask' : 'Block');
export const layerLabel = (l: RuleLayer) => (l === 'everyone' ? 'Everyone' : l === 'agent' ? 'This agent' : l === 'project' ? 'This project' : 'This session');

// ---- reading a rule from outside (the API, the model) ------------------------------------------------------------

const MAX_LIST = 24;
const words = (v: unknown, max = MAX_LIST): string[] | undefined => {
  if (v == null) return undefined;
  const list = (Array.isArray(v) ? v : [v]).map((x) => (typeof x === 'string' || typeof x === 'number' ? String(x).trim() : '')).filter(Boolean);
  return list.length ? [...new Set(list)].slice(0, max).map((x) => x.slice(0, 300)) : undefined;
};
const oneOf = <T extends string>(v: unknown, all: readonly T[]): T | undefined => (all.includes(v as T) ? (v as T) : undefined);

/** A target as given (by the API or the model), cleaned; an error says what is wrong with it. */
export function cleanTarget(raw: unknown): RuleTarget | string {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  switch (t.kind) {
    case 'command': {
      const program = typeof t.program === 'string' ? t.program.trim().replace(/^.*\//, '') : '';
      if (!program || /\s/.test(program)) return 'a command target needs its program, one word ("git"), or "*" for any';
      const out: CommandTarget = { kind: 'command', program };
      const sub = words(t.sub, 4);
      if (sub) out.sub = sub;
      for (const k of ['flags', 'args', 'branch', 'repo', 'host'] as const) {
        const w = words(t[k]);
        if (w) out[k] = k === 'repo' ? w.map(repoName) : k === 'host' ? w.map((h) => h.toLowerCase()) : w;
      }
      const where = oneOf(t.where, ['inside', 'outside'] as const);
      if (where) out.where = where;
      const ex = t.except && typeof t.except === 'object' ? t.except : {};
      const except: NonNullable<CommandTarget['except']> = {};
      for (const k of ['branch', 'repo', 'host', 'args'] as const) {
        const w = words(ex[k]);
        if (w) except[k] = k === 'repo' ? w.map(repoName) : k === 'host' ? w.map((h) => h.toLowerCase()) : w;
      }
      if (Object.keys(except).length) out.except = except;
      return out;
    }
    case 'file': {
      const ops = (words(t.ops) ?? []).filter((o): o is FileOp => o === 'read' || o === 'write' || o === 'delete');
      if (!ops.length) return 'a file target needs what is done to the files: read, write or delete';
      const out: FileTarget = { kind: 'file', ops: [...new Set(ops)] };
      const paths = words(t.paths);
      if (paths) out.paths = paths;
      const where = oneOf(t.where, ['inside', 'outside'] as const);
      if (where) out.where = where;
      const except = words(t.except);
      if (except) out.except = except;
      if (!out.paths && !out.where) return 'a file target needs paths, or where the files are (inside or outside the session folder)';
      return out;
    }
    case 'tool': {
      const tools = words(t.tools ?? t.tool);
      if (!tools) return 'a tool target needs the names of its tools ("send_email", or "*" for all of the app’s)';
      const out: ToolTarget = { kind: 'tool', tools };
      if (typeof t.app === 'string' && t.app.trim()) out.app = t.app.trim().toLowerCase();
      if (Array.isArray(t.args)) {
        const args = t.args
          .map((a: any) => ({ name: typeof a?.name === 'string' ? a.name.trim() : '', values: words(a?.values), except: words(a?.except) }))
          .filter((a: any) => a.name && (a.values || a.except))
          .map((a: any) => ({ name: a.name, ...(a.values ? { values: a.values } : {}), ...(a.except ? { except: a.except } : {}) }))
          .slice(0, 8);
        if (args.length) out.args = args;
      }
      const made = oneOf(t.made, ['here', 'elsewhere'] as const);
      if (made) out.made = made;
      return out;
    }
    case 'web': {
      const domains = words(t.domains ?? t.domain)?.map(domainOf).filter(Boolean);
      if (!domains?.length) return 'a web target needs its domains ("example.com"), or "*" for any';
      const out: WebTarget = { kind: 'web', domains };
      const except = words(t.except)?.map(domainOf).filter(Boolean);
      if (except?.length) out.except = except;
      const how = oneOf(t.how, ['fetch', 'send', 'any'] as const);
      if (how && how !== 'any') out.how = how;
      return out;
    }
  }
  return 'each target is one of: command, file, tool, web';
}

/** Targets as given; the first error, if any. */
export function cleanTargets(raw: unknown): RuleTarget[] | string {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  if (!list.length) return 'a rule needs at least one target';
  if (list.length > 8) return 'a rule has at most 8 targets';
  const out: RuleTarget[] = [];
  for (const t of list) {
    const c = cleanTarget(t);
    if (typeof c === 'string') return c;
    out.push(c);
  }
  return out;
}

/** "https://github.com/a/b" and "*.github.com" as the domain "github.com"; "*" stays. */
export function domainOf(s: string): string {
  const v = s.trim().toLowerCase();
  if (v === '*') return '*';
  try {
    if (/^[a-z][a-z0-9+.-]*:\/\//.test(v)) return new URL(v).hostname.replace(/^www\./, '');
  } catch {}
  return v.replace(/^\*\./, '').replace(/\/.*$/, '').replace(/:\d+$/, '').replace(/^www\./, '');
}

/** "https://github.com/Algoprog/Hydor.git" and "algoprog/hydor" both as "algoprog/hydor". */
export function repoName(s: string): string {
  const v = s.trim().replace(/\.git$/, '').replace(/\/+$/, '');
  const m = /[:/]([^/:]+\/[^/:]+)$/.exec(v);
  return (m && /[:/].*[:/]/.test(v) ? m[1] : v).toLowerCase();
}

// ---- in words --------------------------------------------------------------------------------------------------

/** One piece of a rule in words: a label the pages translate, and a value shown as it is (a command, a path). */
export interface RulePiece {
  label: string;
  value?: string;
}

const list = (v: string[]) => v.join(', ');

/** A target in pieces: "Command: git push", "Branch: main", "Repository: algoprog/hydor". */
export function targetPieces(t: RuleTarget): RulePiece[] {
  const out: RulePiece[] = [];
  switch (t.kind) {
    case 'command': {
      out.push(t.program === '*' ? { label: 'Any command' } : { label: 'Command', value: [t.program, ...(t.sub ?? [])].join(' ') });
      if (t.flags) out.push({ label: 'With the option', value: t.flags.join(' or ') });
      if (t.args) out.push({ label: 'With', value: list(t.args) });
      if (t.branch) out.push({ label: 'Branch', value: list(t.branch) });
      if (t.repo) out.push({ label: 'Repository', value: list(t.repo) });
      if (t.host) out.push({ label: 'Reaching', value: list(t.host) });
      if (t.where) out.push({ label: t.where === 'outside' ? 'On files outside the session folder' : 'On files inside the session folder' });
      if (t.except?.branch) out.push({ label: 'Except the branch', value: list(t.except.branch) });
      if (t.except?.repo) out.push({ label: 'Except the repository', value: list(t.except.repo) });
      if (t.except?.host) out.push({ label: 'Except reaching', value: list(t.except.host) });
      if (t.except?.args) out.push({ label: 'Except with', value: list(t.except.args) });
      break;
    }
    case 'file': {
      const ops = t.ops.includes('write') ? (t.ops.includes('read') ? 'Reading or changing files' : 'Changing or deleting files') : t.ops.includes('delete') ? (t.ops.includes('read') ? 'Reading or deleting files' : 'Deleting files') : 'Reading files';
      out.push({ label: ops });
      if (t.paths) out.push({ label: 'Paths', value: list(t.paths) });
      if (t.where) out.push({ label: t.where === 'outside' ? 'Outside the session folder' : 'Inside the session folder' });
      if (t.except) out.push({ label: 'Except', value: list(t.except) });
      break;
    }
    case 'tool': {
      out.push(t.app && t.app !== '*' ? { label: 'App', value: t.app } : { label: 'Any app' });
      out.push(t.tools.length === 1 && t.tools[0] === '*' ? { label: 'Any of its tools' } : { label: 'Tool', value: list(t.tools) });
      for (const a of t.args ?? []) {
        if (a.values) out.push({ label: `When ${a.name} is`, value: list(a.values) });
        if (a.except) out.push({ label: `When ${a.name} is not`, value: list(a.except) });
      }
      if (t.made) out.push({ label: t.made === 'here' ? 'Only on what this session made' : 'Only on what this session did not make' });
      break;
    }
    case 'web': {
      out.push({ label: t.how === 'send' ? 'Sending to the web' : t.how === 'fetch' ? 'Fetching from the web' : 'Fetching from or sending to the web' });
      out.push(t.domains.includes('*') ? { label: 'Any site' } : { label: 'Sites', value: list(t.domains) });
      if (t.except) out.push({ label: 'Except', value: list(t.except) });
      break;
    }
  }
  return out;
}

/** The whole rule in one plain sentence, for agents and the API: "Block: Command git push · Branch main". */
export function ruleText(r: { action: RuleAction; targets: RuleTarget[] }): string {
  const parts = r.targets.map((t) => targetPieces(t).map((p) => (p.value ? `${p.label} ${p.value}` : p.label)).join(' · '));
  return `${actionLabel(r.action)}: ${parts.join('; or ')}`;
}

/** Text for a call, as the Test a rule box and the session's lines show it. */
export function callText(c: RuleCall): string {
  switch (c.kind) {
    case 'command':
      return c.command;
    case 'file':
      return `${c.op === 'read' ? 'read' : c.op === 'delete' ? 'delete' : 'write'} ${c.path}`;
    case 'tool':
      return `${c.app}: ${c.tool}${Object.keys(c.args).length ? ` ${JSON.stringify(c.args).slice(0, 200)}` : ''}`;
    case 'web':
      return `${c.send ? 'send to' : 'fetch'} ${c.url}`;
  }
}

/**
 * A call written in the Test a rule box, read as what it looks like: a web address (with "send to"/"post" first to
 * send), "read|write|delete <path>", "<app>: <tool> {json}", else a command.
 */
export function readCall(text: string, cwd: string): RuleCall {
  const s = text.trim();
  const web = /^(?:(send to|post to|post|send|fetch|get)\s+)?((?:https?):\/\/\S+)$/i.exec(s);
  if (web) return { kind: 'web', url: web[2], send: !!web[1] && /^(send|post)/i.test(web[1]) };
  const file = /^(read|write|change|edit|delete|remove)\s+(\S.*)$/i.exec(s);
  if (file && /^[~/.]/.test(file[2])) {
    const op = /^read$/i.test(file[1]) ? 'read' : /^(delete|remove)$/i.test(file[1]) ? 'delete' : 'write';
    return { kind: 'file', op, path: file[2].trim(), cwd };
  }
  const tool = /^([a-z0-9][\w.-]*)\s*[:.]\s*([A-Za-z_][\w.-]*)\s*(\{[\s\S]*\})?$/.exec(s);
  if (tool) {
    let args: Record<string, unknown> = {};
    try {
      const v = tool[3] ? JSON.parse(tool[3]) : {};
      if (v && typeof v === 'object' && !Array.isArray(v)) args = v;
    } catch {}
    return { kind: 'tool', app: tool[1].toLowerCase(), tool: tool[2], args };
  }
  return { kind: 'command', command: s, cwd };
}
