// Whether a rule's target covers a call: yes, no, or maybe (it might, but cannot be read for sure). A command is read by
// the shell parser (server/agent/shell.ts) into the simple commands it runs (through pipes, &&, ;, subshells, $(…), sh -c,
// sudo, env, timeout, xargs, find -exec…), each with its words, the folder it runs in, the files it names, reads, writes
// and deletes, and the web addresses it reaches; git's branch, remote and repository are read from the repository itself.
// Paths are compared where they really are (.. resolved, links followed). Never a regular expression over a command's text.
//
// Maybe is the safe answer: a Block rule that maybe applies asks instead, an Ask rule asks, an Allow rule does not allow.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkCommand, within, type Part, type ShellCheck } from '../agent/shell.ts';
import { domainOf, repoName, type CommandTarget, type FileOp, type FileTarget, type RuleCall, type RuleTarget, type ToolTarget, type WebTarget } from '../../shared/rules.ts';

export type Tri = 'yes' | 'no' | 'maybe';

const UNKNOWN = '\u0000';
const HOME = os.homedir();

const and = (...xs: Tri[]): Tri => (xs.includes('no') ? 'no' : xs.includes('maybe') ? 'maybe' : 'yes');
const or = (...xs: Tri[]): Tri => (xs.includes('yes') ? 'yes' : xs.includes('maybe') ? 'maybe' : 'no');
const not = (x: Tri): Tri => (x === 'yes' ? 'no' : x === 'no' ? 'yes' : 'maybe');

// ---- wildcards ------------------------------------------------------------------------------------------------

const reCache = new Map<string, RegExp>();
/** A wildcard pattern as a regular expression: * within a path segment (anything, for words), ** across them, ? one character. */
function wild(pattern: string, o: { path?: boolean; nocase?: boolean } = {}): RegExp {
  const key = `${o.path ? 'p' : 'w'}${o.nocase ? 'i' : ''}:${pattern}`;
  let re = reCache.get(key);
  if (re) return re;
  let src = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*') {
      if (pattern[i + 1] === '*') {
        i++;
        // "a/**/b" also matches "a/b".
        if (o.path && pattern[i + 1] === '/') {
          i++;
          src += '(?:.*/)?';
        } else src += '.*';
      } else src += o.path ? '[^/]*' : '.*';
    } else if (c === '?') src += o.path ? '[^/]' : '.';
    else src += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  re = new RegExp(`^${src}$`, o.nocase ? 'i' : '');
  if (reCache.size > 2000) reCache.clear();
  reCache.set(key, re);
  return re;
}
export const wordMatch = (pattern: string, value: string, nocase = false) => pattern === '*' || wild(pattern, { nocase }).test(value);

/** A host under a domain: the domain itself or one of its subdomains; "*" for any. */
export function domainMatch(domain: string, host: string): boolean {
  const d = domainOf(domain);
  const h = host.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  if (d === '*') return true;
  if (d.includes('*')) return wild(d, { nocase: true }).test(h);
  return h === d || h.endsWith(`.${d}`);
}

// ---- paths ----------------------------------------------------------------------------------------------------

/** Where a path really is: symlinks followed (for a file not made yet, its folder's). */
export function realPath(p: string, depth = 0): string {
  try {
    return fs.realpathSync(p);
  } catch {
    try {
      if (depth < 8 && fs.lstatSync(p).isSymbolicLink()) return realPath(path.resolve(path.dirname(p), fs.readlinkSync(p)), depth + 1);
    } catch {}
    const parent = path.dirname(p);
    if (parent === p || depth > 40) return p;
    return path.join(realPath(parent, depth + 1), path.basename(p));
  }
}

const tilde = (p: string) => (p === '~' ? HOME : p.startsWith('~/') ? path.join(HOME, p.slice(2)) : p);

/** Whether a rule's path pattern covers a file: absolute, from the home folder (~), from the session folder, or a name anywhere. */
export function pathMatch(pattern: string, file: string, cwd: string): boolean {
  const pat = tilde(pattern.trim());
  if (!pat) return false;
  if (pat === '*' || pat === '**') return true;
  const forms = [...new Set([path.normalize(file), realPath(file)])];
  // A name with no slash: the file's own name, or a folder it is in ("node_modules", ".env*").
  if (!pat.includes('/')) {
    const re = wild(pat, { path: true });
    return forms.some((f) => f.split(path.sep).some((seg) => re.test(seg)));
  }
  const abs = path.isAbsolute(pat) ? path.normalize(pat) : path.join(cwd, pat);
  // The pattern where it really is too: its fixed folders' links followed ("~/notes/*" with ~/notes a link).
  const segs = abs.split('/');
  const k = segs.findIndex((x) => /[*?]/.test(x));
  const real = k < 0 ? realPath(abs) : path.join(realPath(segs.slice(0, k).join('/') || '/'), segs.slice(k).join('/'));
  const cands = [...new Set([abs, real])];
  return cands.some((c) => {
    const re = wild(c.replace(/\/$/, ''), { path: true });
    // A folder covers what is in it.
    const under = wild(`${c.replace(/\/$/, '')}/**`, { path: true });
    return forms.some((f) => re.test(f) || under.test(f));
  });
}

// ---- git ------------------------------------------------------------------------------------------------------

export interface GitInfo {
  /** The branch checked out; null when detached or not readable. */
  branch: string | null;
  remotes: Record<string, string>;
  /** Each branch's upstream remote and branch. */
  upstream: Record<string, { remote?: string; merge?: string }>;
}

const gitCache = new Map<string, { at: number; info: GitInfo | null }>();
let standIn: GitInfo | null = null;

/** Runs `fn` with every folder read as this repository (examples shown back for a rule, which name no real folder). */
export function withGit<T>(info: GitInfo, fn: () => T): T {
  const before = standIn;
  standIn = info;
  try {
    return fn();
  } finally {
    standIn = before;
  }
}

/** What a repository says of itself (its HEAD and config), read from its files; null outside one. */
export function gitInfo(dir: string): GitInfo | null {
  if (standIn) return standIn;
  const hit = gitCache.get(dir);
  if (hit && Date.now() - hit.at < 2000) return hit.info;
  let info: GitInfo | null = null;
  try {
    info = readGit(dir);
  } catch {
    info = null;
  }
  gitCache.set(dir, { at: Date.now(), info });
  if (gitCache.size > 200) gitCache.delete(gitCache.keys().next().value!);
  return info;
}

function readGit(start: string): GitInfo | null {
  let dir = path.resolve(start);
  let gitDir = '';
  for (let n = 0; n < 64; n++) {
    const dot = path.join(dir, '.git');
    const st = fs.statSync(dot, { throwIfNoEntry: false });
    if (st?.isDirectory()) {
      gitDir = dot;
      break;
    }
    if (st?.isFile()) {
      const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dot, 'utf8'));
      if (m) gitDir = path.resolve(dir, m[1].trim());
      break;
    }
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  if (!gitDir) return null;
  let common = gitDir;
  try {
    common = path.resolve(gitDir, fs.readFileSync(path.join(gitDir, 'commondir'), 'utf8').trim());
  } catch {}
  const head = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
  const branch = /^ref:\s*refs\/heads\/(.+)$/.exec(head)?.[1] ?? null;
  const remotes: Record<string, string> = {};
  const upstream: GitInfo['upstream'] = {};
  let section: { kind: string; name: string } | null = null;
  for (const raw of fs.readFileSync(path.join(common, 'config'), 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const sec = /^\[\s*([\w.-]+)(?:\s+"((?:\\.|[^"])*)")?\s*\]$/.exec(line);
    if (sec) {
      section = { kind: sec[1].toLowerCase(), name: (sec[2] ?? '').replace(/\\(.)/g, '$1') };
      continue;
    }
    const kv = /^([\w-]+)\s*=\s*(.*)$/.exec(line);
    if (!kv || !section) continue;
    const key = kv[1].toLowerCase();
    const value = kv[2].replace(/^"(.*)"$/, '$1').trim();
    if (section.kind === 'remote' && key === 'url' && !(section.name in remotes)) remotes[section.name] = value;
    if (section.kind === 'branch' && (key === 'remote' || key === 'merge')) (upstream[section.name] ??= {})[key] = value;
  }
  return { branch, remotes, upstream };
}

/** The host of a remote's address: https://github.com/a/b, git@github.com:a/b, ssh://git@host:22/a/b. */
export function remoteHost(url: string): string | null {
  try {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) return new URL(url).hostname.toLowerCase();
  } catch {}
  const scp = /^(?:[^@/\s]+@)?([A-Za-z0-9][\w.-]*):(?!\/\/)/.exec(url);
  return scp ? scp[1].toLowerCase() : null;
}

/** owner/name of a remote's address; null for a local path. */
export function remoteRepo(url: string): string | null {
  if (!remoteHost(url)) return null;
  const name = repoName(url);
  return name.includes('/') ? name : null;
}

// ---- a command, read once -------------------------------------------------------------------------------------

export interface CommandFacts {
  check: ShellCheck;
  cwd: string;
}

const isFlag = (w: string) => w.startsWith('-') && w !== '-' && w !== '--';
const base = (w: string) => w.slice(w.lastIndexOf('/') + 1);
const unknown = (w: string) => w.includes(UNKNOWN);

/** The words of a command that are not options, past the options that take a value (git -C dir, gh -R repo). */
function positionals(argv: string[]): { words: string[]; at: number[] } {
  const name = base(argv[0] ?? '');
  const valued = name === 'git' ? /^(-C|-c|--git-dir|--work-tree|--namespace|--exec-path|--config-env)$/ : name === 'gh' ? /^(-R|--repo|-B|--base|-H|--head|-t|--title|-b|--body|-F|--body-file|-l|--label|-a|--assignee|-m|--milestone)$/ : null;
  const words: string[] = [];
  const at: number[] = [];
  for (let k = 1; k < argv.length; k++) {
    const w = argv[k];
    if (w === '--') {
      for (let j = k + 1; j < argv.length; j++) (words.push(argv[j]), at.push(j));
      break;
    }
    if (isFlag(w)) {
      if (valued?.test(w)) k++;
      continue;
    }
    words.push(w);
    at.push(k);
  }
  return { words, at };
}

/** Where git runs for this part: its folder, moved by -C. */
function gitDir(p: Part): string | null {
  const argv = p.argv ?? p.raw;
  let dir = p.dir ?? '';
  for (let k = 1; k < argv.length; k++) {
    if (!isFlag(argv[k])) break;
    if (argv[k] === '-C') {
      const to = argv[k + 1] ?? '';
      if (unknown(to) || !dir) return null;
      dir = path.resolve(dir, to);
      k++;
    } else if (/^--(git-dir|work-tree)(=|$)/.test(argv[k])) return null;
  }
  return dir || null;
}

interface GitTargets {
  /** The branches it changes; null: could not be read. */
  branches: string[] | null;
  /** The remotes' addresses it acts on (or the repository's own, for a command that stays local); null: not known. */
  urls: string[] | null;
}

const PUSH_VALUED = /^(-o|--push-option|--receive-pack|--exec|--repo)$/;

/** What a git command changes: a push's branches on its remote; a branch's deletion or move; else the branch checked out. */
function gitTargets(p: Part): GitTargets {
  const argv = p.argv ?? p.raw;
  const dir = gitDir(p);
  const info = dir ? gitInfo(dir) : null;
  const { words } = positionals(argv);
  const sub = words[0];
  const cur = info?.branch ?? null;
  const allUrls = info ? Object.values(info.remotes) : null;
  const urlOf = (remote: string): string | null => {
    if (unknown(remote)) return null;
    if (info?.remotes[remote]) return info.remotes[remote];
    return remoteHost(remote) ? remote : null;
  };
  if (sub === 'push') {
    const k0 = argv.indexOf('push');
    const opts: string[] = [];
    const pos: string[] = [];
    let repoOpt: string | undefined;
    for (let k = k0 + 1; k < argv.length; k++) {
      const w = argv[k];
      if (w === '--') {
        pos.push(...argv.slice(k + 1));
        break;
      }
      if (isFlag(w)) {
        if (w.startsWith('--repo=')) repoOpt = w.slice(7);
        if (PUSH_VALUED.test(w)) {
          if (w === '--repo') repoOpt = argv[k + 1];
          k++;
        }
        opts.push(w);
        continue;
      }
      pos.push(w);
    }
    const remote = pos[0] ?? repoOpt ?? (cur ? info?.upstream[cur]?.remote : undefined) ?? (info && Object.keys(info.remotes).length === 1 ? Object.keys(info.remotes)[0] : 'origin');
    const url = urlOf(remote);
    const specs = pos.slice(1);
    const all = opts.some((o) => /^--(all|mirror|branches)$/.test(o));
    let branches: string[] | null = [];
    if (all) branches = null;
    else if (!specs.length) {
      if (opts.includes('--tags')) branches = [];
      else if (!cur) branches = null;
      else {
        const merge = info?.upstream[cur]?.merge;
        branches = [merge?.startsWith('refs/heads/') ? merge.slice(11) : cur];
        if (merge?.startsWith('refs/heads/') && merge.slice(11) !== cur) branches.push(cur);
      }
    } else {
      for (const spec of specs) {
        if (unknown(spec)) {
          branches = null;
          break;
        }
        const s = spec.replace(/^\+/, '');
        let dst = s.includes(':') ? s.slice(s.indexOf(':') + 1) : s;
        if (!dst && s.includes(':')) continue; // "src:" is refused by git
        if (dst === 'HEAD' || dst === '@') {
          if (!cur) {
            branches = null;
            break;
          }
          dst = cur;
        }
        if (dst.startsWith('refs/tags/')) continue;
        dst = dst.replace(/^refs\/heads\//, '');
        branches!.push(dst);
      }
    }
    return { branches, urls: url ? [url] : null };
  }
  if (sub === 'branch' && argv.some((a) => /^(-[dDmMcC]|--delete|--move|--copy)$/.test(a)))
    return { branches: words.slice(1).some(unknown) ? null : words.slice(1), urls: allUrls };
  if (sub === 'fetch' || sub === 'pull' || sub === 'clone' || sub === 'ls-remote') {
    const remote = words[1];
    if (sub === 'clone') return { branches: [], urls: remote && !unknown(remote) ? [remote] : null };
    const url = remote ? urlOf(remote) : cur && info?.upstream[cur]?.remote ? urlOf(info.upstream[cur].remote!) : urlOf('origin');
    return { branches: sub === 'pull' ? (cur ? [cur] : null) : [], urls: url ? [url] : null };
  }
  return { branches: cur ? [cur] : null, urls: allUrls };
}

/** The repositories a gh command acts on: -R's, else the folder's remotes. */
function ghRepos(p: Part): { repos: string[] | null; some: boolean } {
  const argv = p.argv ?? p.raw;
  for (let k = 1; k < argv.length; k++) {
    const w = argv[k];
    const v = w === '-R' || w === '--repo' ? argv[k + 1] : w.startsWith('--repo=') ? w.slice(7) : null;
    if (v == null) continue;
    if (unknown(v)) return { repos: null, some: false };
    const name = repoName(v);
    return { repos: [name.split('/').slice(-2).join('/')], some: false };
  }
  const info = p.dir ? gitInfo(p.dir) : null;
  if (!info) return { repos: null, some: false };
  const repos = Object.values(info.remotes).map(remoteRepo).filter((x): x is string => !!x);
  // Which of several remotes gh takes depends on its own settings: one that matches only maybe applies.
  return { repos: repos.length ? repos : null, some: repos.length > 1 };
}

/**
 * How a rule reads a condition with several values (the branches a push changes, the files a command names, the
 * recipients of a message). `any`: one value is enough, for a rule that blocks or asks: it applies when any part of what
 * is done falls under it. `all`: every value must, for an Allow: it covers a call only when all of it falls under it.
 */
export type Mode = 'any' | 'all';

const anyMatch = (patterns: string[], values: string[] | null, eq: (p: string, v: string) => boolean): Tri => {
  if (values === null) return 'maybe';
  return values.some((v) => !unknown(v) && patterns.some((p) => eq(p, v))) ? 'yes' : values.some(unknown) ? 'maybe' : 'no';
};

/** Every value matches (none: no); one not known makes it maybe. */
const allMatch = (patterns: string[], values: string[] | null, eq: (p: string, v: string) => boolean): Tri => {
  if (values === null) return 'maybe';
  if (!values.length) return 'no';
  let r: Tri = 'yes';
  for (const v of values) {
    if (unknown(v)) r = 'maybe';
    else if (!patterns.some((p) => eq(p, v))) return 'no';
  }
  return r;
};

const valuesMatch = (mode: Mode, patterns: string[], values: string[] | null, eq: (p: string, v: string) => boolean): Tri =>
  mode === 'any' ? anyMatch(patterns, values, eq) : allMatch(patterns, values, eq);

/** Whether an exception lifts a rule: for one that blocks or asks, only when it covers every value; for an Allow, any value excepted takes it back. */
const excepted = (mode: Mode, patterns: string[], values: string[] | null, eq: (p: string, v: string) => boolean): Tri =>
  mode === 'any' ? allMatch(patterns, values, eq) : anyMatch(patterns, values, eq);

/** Whether a short or long option is among a command's words: -f inside -fd, --force but not --force-with-lease. */
function hasFlag(argv: string[], flag: string): Tri {
  let maybe = false;
  for (const a of argv.slice(1)) {
    if (unknown(a)) {
      maybe = true;
      continue;
    }
    if (a === '--') break;
    if (a === flag) return 'yes';
    if (flag.startsWith('--') && a.startsWith(`${flag}=`)) return 'yes';
    if (/^-[A-Za-z0-9]$/.test(flag) && /^-[A-Za-z0-9]{2,}$/.test(a) && a.includes(flag[1])) return 'yes';
  }
  return maybe ? 'maybe' : 'no';
}

/** One simple command against a command target (`mode`: see Mode). */
export function partMatch(t: CommandTarget, p: Part, cwd: string, mode: Mode = 'any'): Tri {
  const argv = p.argv ?? p.raw;
  if (!argv.length) return 'no';
  const name = base(argv[0]);
  const names = [name, ...(p.via ?? [])];
  const prog: Tri = t.program === '*' || names.some((n) => wordMatch(t.program, n)) ? 'yes' : 'no';
  if (prog === 'no') {
    // Code given inline (python -c, a script on stdin) cannot be read: one that names the program (and its words) may run it.
    if (p.code && t.program !== '*') {
      const said = (w: string) => new RegExp(`(^|[^\\w-])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w-])`).test(p.code!);
      if (said(t.program) && (t.sub ?? []).every(said)) return 'maybe';
    }
    return 'no';
  }
  const conds: Tri[] = [];
  const pos = positionals(argv).words;
  if (t.sub?.length) {
    const head = pos.slice(0, t.sub.length);
    conds.push(head.length < t.sub.length ? 'no' : head.some(unknown) ? 'maybe' : t.sub.every((s, i) => wordMatch(s, head[i])) ? 'yes' : 'no');
  }
  if (t.flags?.length) {
    let f = or(...t.flags.map((fl) => hasFlag(argv, fl)));
    // A push's "+branch" forces it, as --force does.
    if (f !== 'yes' && name === 'git' && pos[0] === 'push' && t.flags.some((x) => x === '--force' || x === '-f') && pos.slice(2).some((s) => s.startsWith('+'))) f = 'yes';
    conds.push(f);
  }
  // Any word (options too) for a rule that blocks or asks; for an Allow, every word after the subcommand that is not an option.
  const words = mode === 'any' ? argv.slice(1) : pos.slice(t.sub?.length ?? 0);
  const eqWord = (pat: string, v: string) => wordMatch(pat, v);
  if (t.args?.length) conds.push(valuesMatch(mode, t.args, words, eqWord));
  const git = name === 'git' ? gitTargets(p) : null;
  if (t.branch?.length) conds.push(git ? valuesMatch(mode, t.branch, git.branches, eqWord) : name === 'gh' ? 'maybe' : 'no');
  const repoValues = (): { values: string[] | null; some: boolean } => {
    if (git) return { values: git.urls === null ? null : git.urls.map(remoteRepo).filter((x): x is string => !!x).concat(git.urls.some((u) => !remoteRepo(u)) ? [UNKNOWN] : []), some: false };
    if (name === 'gh') {
      const g = ghRepos(p);
      return { values: g.repos, some: g.some };
    }
    return { values: [], some: false };
  };
  const eqRepo = (pat: string, v: string) => wordMatch(repoName(pat), v, true);
  if (t.repo?.length) {
    const r = repoValues();
    const m = valuesMatch(mode, t.repo, r.values, eqRepo);
    conds.push(m === 'yes' && r.some && !r.values!.every((v) => t.repo!.some((pat) => eqRepo(pat, v))) ? 'maybe' : m);
  }
  const hostValues = (): string[] | null => {
    const out: string[] = [];
    for (const u of p.urls ?? []) {
      try {
        out.push(new URL(u.url).hostname);
      } catch {
        out.push(UNKNOWN);
      }
    }
    out.push(...(p.hosts ?? []));
    if (git) {
      if (git.urls === null) return null;
      for (const u of git.urls) out.push(remoteHost(u) ?? UNKNOWN);
    }
    return out;
  };
  const eqHost = (pat: string, v: string) => domainMatch(pat, v);
  if (t.host?.length) conds.push(valuesMatch(mode, t.host, hostValues(), eqHost));
  if (t.where) {
    const files = [...(p.names ?? []), ...(p.deletes ?? [])];
    const placed: Tri[] = files.map((f) => (!f || unknown(f) ? 'maybe' : where(f, cwd, t.where!)));
    // Words that name a file cannot be told apart from others where the command ran in a folder not known.
    const lost = !p.dir && argv.slice(1).some((a) => !isFlag(a) && !path.isAbsolute(a));
    const m = mode === 'any' ? or(...placed) : placed.length ? and(...placed) : 'no';
    conds.push(m === 'yes' ? (lost && mode === 'all' ? 'maybe' : 'yes') : m === 'no' && lost && mode === 'any' ? 'maybe' : m);
  }
  let result = and(...conds);
  if (result !== 'no' && t.except) {
    const ex: Tri[] = [];
    if (t.except.args?.length) ex.push(excepted(mode, t.except.args, mode === 'any' ? pos.slice(t.sub?.length ?? 0) : words, eqWord));
    if (t.except.branch?.length) ex.push(git ? excepted(mode, t.except.branch, git.branches, eqWord) : 'no');
    if (t.except.repo?.length) ex.push(excepted(mode, t.except.repo, repoValues().values, eqRepo));
    if (t.except.host?.length) ex.push(excepted(mode, t.except.host, hostValues(), eqHost));
    result = and(result, not(or(...ex)));
  }
  return result;
}

/**
 * Whether a file is inside or outside a folder: by its path as written and by where its links lead. When the two
 * disagree (a link inside the folder to a file outside it), it may be either.
 */
export function where(file: string, cwd: string, side: 'inside' | 'outside'): Tri {
  const real = within(realPath(file), realPath(cwd));
  const said = within(path.normalize(file), path.normalize(cwd)) || within(path.normalize(file), realPath(cwd));
  const isIn: Tri = real && said ? 'yes' : !real && !said ? 'no' : 'maybe';
  return side === 'inside' ? isIn : not(isIn);
}

// ---- what a call does, for every kind of target -----------------------------------------------------------------

export interface Facts {
  /** The simple commands of a command call. */
  parts: Part[];
  /** It is a command that could not be read with confidence. */
  opaque?: string;
  /** What it does to files ('' for one it cannot name). */
  files: { op: FileOp; path: string }[];
  webs: { url: string; send: boolean }[];
  tools: { app: string; tool: string; args: Record<string, unknown> }[];
  /** Commands Hydor counts as risky (sudo, deleting outside the folder…): an Allow rule never lets those through. */
  risk?: string;
  cwd: string;
}

/** What a call does, read once and matched against every rule. */
export function factsOf(call: RuleCall, cwd: string): Facts {
  switch (call.kind) {
    case 'command': {
      // A command the program did not say (or in a shell the parser does not read): it could be anything.
      if (!call.command.trim()) return { parts: [], opaque: 'the command is not known', files: [], webs: [], tools: [], cwd: call.cwd || cwd };
      const check = checkCommand(call.command, call.cwd || cwd);
      const files: Facts['files'] = [];
      const webs: Facts['webs'] = [];
      for (const p of check.paths) files.push({ op: p.write ? 'write' : 'read', path: p.path });
      for (const part of check.parts) {
        for (const d of part.deletes ?? []) files.push({ op: 'delete', path: d.includes(UNKNOWN) ? '' : d });
        // Words that may name files, for rules on reading them (a command's own reads and writes are above).
        for (const n of part.names ?? []) if (!files.some((f) => f.path === n)) files.push({ op: 'read', path: n });
        webs.push(...(part.urls ?? []));
      }
      return { parts: check.parts, opaque: check.opaque, files, webs, tools: [], risk: check.risk, cwd: call.cwd || cwd };
    }
    case 'file':
      return { parts: [], files: [{ op: call.op, path: call.path ? path.resolve(call.cwd || cwd, tilde(call.path)) : '' }], webs: [], tools: [], cwd: call.cwd || cwd };
    case 'web':
      return { parts: [], files: [], webs: [{ url: call.url, send: call.send }], tools: [], cwd };
    case 'tool':
      return { parts: [], files: [], webs: [], tools: [{ app: call.app, tool: call.tool, args: call.args }], cwd };
  }
}

/**
 * The value of an argument by name ("to", "file.id"), as text values to compare; undefined when it is not there. Names
 * joined by a slash that the call does not have as one ("owner/repo") are its arguments' values joined the same way.
 */
function argValues(args: Record<string, unknown>, name: string): string[] | undefined {
  if (name.includes('/') && !(name in args)) {
    const each = name.split('/').map((n) => argValues(args, n));
    if (each.some((x) => !x || x.length !== 1)) return undefined;
    return [each.map((x) => x![0]).join('/')];
  }
  let v: unknown = args;
  for (const k of name.split('.')) {
    if (!v || typeof v !== 'object') return undefined;
    v = (v as Record<string, unknown>)[k];
  }
  if (v === undefined || v === null) return undefined;
  const flat = (x: unknown): string[] => (Array.isArray(x) ? x.flatMap(flat) : x && typeof x === 'object' ? [JSON.stringify(x)] : [String(x)]);
  return flat(v);
}

/** Ids of what holds a thing rather than the thing itself (a file's folder, an event's calendar). */
const HOLDERS = /^(parent|folder|drive|calendar|team|channel|workspace|project|owner|user|account|org|organization|label|space|board|list|thread|conversation|chat|site|group|tenant|base|database|table|collection|repo|repository)s?(_?ids?)$/i;

/** The ids a call acts on (id, fileId, file_id, documentId…), for "made in this session"; not the ids of what holds it (parentId). */
export function idsOf(args: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(args))
    if (/^(id|\w*[a-z]Id|\w+_id|ids|\w*[a-z]Ids)$/.test(k) && !HOLDERS.test(k)) for (const x of Array.isArray(v) ? v : [v]) if (typeof x === 'string' || typeof x === 'number') out.push(String(x));
  return out;
}

export interface MatchCtx {
  /** The session's folder. */
  cwd: string;
  /** Whether a thing (by its app and id) was made in this session; undefined: not known. */
  made?: (app: string, id: string) => boolean | undefined;
}

function toolMatch(t: ToolTarget, c: Facts['tools'][number], ctx: MatchCtx, mode: Mode): Tri {
  if (t.app && t.app !== '*' && !wordMatch(t.app, c.app.toLowerCase(), true)) return 'no';
  if (!t.tools.some((n) => wordMatch(n, c.tool, true))) return 'no';
  const conds: Tri[] = [];
  const eq = (p: string, v: string) => wordMatch(p, v, true);
  for (const a of t.args ?? []) {
    const vs = argValues(c.args, a.name);
    // Not there (or named otherwise): it may still be what the rule is about.
    if (!vs) {
      conds.push('maybe');
      continue;
    }
    if (a.values) conds.push(valuesMatch(mode, a.values, vs, eq));
    if (a.except) conds.push(not(excepted(mode, a.except, vs, eq)));
  }
  if (t.made) {
    const ids = idsOf(c.args);
    // Each thing it acts on: made in this session or not (not known: maybe).
    const fits: Tri[] = ids.map((id) => {
      const k = ctx.made?.(c.app, id);
      return k === undefined ? 'maybe' : k === (t.made === 'here') ? 'yes' : 'no';
    });
    conds.push(!fits.length ? 'maybe' : mode === 'any' ? or(...fits) : and(...fits));
  }
  return and(...conds);
}

function fileMatch(t: FileTarget, f: Facts['files'][number], cwd: string): Tri {
  if (!(t.ops.includes(f.op) || (f.op === 'delete' && t.ops.includes('write')))) return 'no';
  if (!f.path) return 'maybe';
  const conds: Tri[] = [];
  if (t.paths) conds.push(t.paths.some((p) => pathMatch(p, f.path, cwd)) ? 'yes' : 'no');
  if (t.where) conds.push(where(f.path, cwd, t.where));
  let r = and(...conds);
  if (r !== 'no' && t.except?.some((p) => pathMatch(p, f.path, cwd))) r = 'no';
  return r;
}

function webMatch(t: WebTarget, w: Facts['webs'][number]): Tri {
  if (t.how === 'send' && !w.send) return 'no';
  if (t.how === 'fetch' && w.send) return 'no';
  let host: string;
  try {
    host = new URL(w.url).hostname;
  } catch {
    return 'maybe';
  }
  if (!t.domains.some((d) => domainMatch(d, host))) return 'no';
  return t.except?.some((d) => domainMatch(d, host)) ? 'no' : 'yes';
}

/**
 * Whether a rule's target applies to what a call does: any part of it (a rule that blocks or asks). An Allow's cover is
 * worked out part by part (store.ts `covers`), with `mode` all.
 */
export function targetMatch(t: RuleTarget, f: Facts, ctx: MatchCtx, mode: Mode = 'any'): Tri {
  switch (t.kind) {
    case 'command':
      return or(...f.parts.map((p) => partMatch(t, p, ctx.cwd, mode)), f.opaque ? 'maybe' : 'no');
    case 'file':
      return or(...f.files.map((x) => fileMatch(t, x, ctx.cwd)), f.opaque && t.ops.length ? 'maybe' : 'no');
    case 'tool':
      return or(...f.tools.map((x) => toolMatch(t, x, ctx, mode)));
    case 'web':
      return or(...f.webs.map((w) => webMatch(t, w)), f.opaque ? 'maybe' : 'no');
  }
}

/** For tests: forget what was read of repositories. */
export const forgetGit = () => gitCache.clear();
