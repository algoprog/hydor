// Rules at the moment of action. A rule or pitfall note may say when it applies: a command's words ("git commit", "npm
// run build @project") or a tool's name ("tool:ui_screenshot"). When an agent is about to run a command or call a tool
// that one of those names, the note comes with it: Claude Code's PreToolUse hook adds it to the call (or refuses the
// call once, for a rule the user said as never or always), Custom asks before each shell or tool call, Codex and ACP
// agents get the notes of the commands a turn ran with the next message. The `end:` items are checked when a turn ends
// (end.ts), not before a call. SQL and string matching only, no model, so a
// command is answered in a few milliseconds; the helper is asked only in the tidy-up (triggers-backfill.ts).
//
// The grammar of a `when` item (`parseWhen`):
//   "git commit"          the words, in order, within one segment of the command (segments split on && || ; | & and
//                         newlines, outside quotes). A pattern word matches a command word that is equal to it or starts
//                         with it followed by one of / . = : (npm run build matches npm run build:web).
//   "tool:ui_screenshot"  a tool whose name is that, or ends in __ui_screenshot.
//   "… @project"          only when the command's working folder (the hook's cwd, moved by each `cd` before the segment)
//                         is inside the note's own project folder, not in a worktree or another folder.
//   "end:uncommitted"     when a turn ends: files the turn edited, in a git repository, are still not committed.
//   "end:eta"             when a turn ends: the final reply names a clock time and no time from now.
//   "end:after <act> [unless <act>]"   when a turn ends: an <act> ran in the turn and no `unless` act ran after it. An act is
//                         command words as above ("git push * main": a `*` stands for any words), "tool:<name>" or
//                         "edit:<glob>" (a file the turn edited). The probes are in end.ts; a bare "end" is refused.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { MemoryEntry } from '../../shared/memory.ts';
import type { TimelineItem } from '../../shared/types.ts';
import type { DB } from '../db.ts';
import { runOf } from '../mcp.ts';
import { sessionExtra } from '../sessionExtra.ts';
import type { SessionManager } from '../sessions.ts';
import { ADD_BUDGET, disputeLines, memClass, type MemClass } from './deliver.ts';
import { givenRefs, noteRef, recordGiven } from './given.ts';
import { memoryHookRunOf } from './hook-auth.ts';
import { actProjects, openProjects, projectIntros } from './other.ts';
import { isExposed } from './provenance.ts';
import { entries, markGiven, memorySchema, parentsOf, repoRoot, sessionMemoryOn } from './store.ts';

// ---- what can be tuned ------------------------------------------------------------------------------------------------

/** At most this many patterns a note. */
export const MAX_TRIGGERS = 4;
/** A command pattern has at most this many words, and each word and the whole pattern are at most this long. */
export const MAX_PATTERN_WORDS = 6;
export const MAX_WORD = 60;
export const MAX_PATTERN = 120;
/** Commands too common to be a pattern by themselves: a pattern of one word needs another word, or a word not in this list. */
export const COMMON_ALONE = new Set(['git', 'npm', 'node', 'npx', 'python', 'python3', 'bash', 'sh', 'cd', 'ls', 'cat', 'echo', 'grep', 'rg', 'sed', 'find', 'make', 'docker', 'curl']);
/** What one command or tool call may bring: notes, and characters (the file-touch budget of the class: ADD_BUDGET). */
export const ACT_HEAD = 'From memory, about this command:';
export const ACT_HEAD_TOOL = 'From memory, about this tool:';
export const ACT_HEAD_LATER = 'From memory, about commands run since the last message:';
/** Commands a turn's notes are looked for in, at most, for the next message (Codex and ACP agents). */
export const MAX_ACTS = 40;
/** A hard note refuses its call once in a session. */
export const DENY_TAIL = 'If it does not apply here, run it again: memory will not stop it twice in this session.';
/**
 * Whether a hard rule refuses even when the session was given the note already (at the start, or with a message): a
 * rule the user said as never or always is worth one stop at the moment of action. False: only when it was not given.
 */
export const actTuning = { hardAfterGiven: true };

// ---- the grammar ------------------------------------------------------------------------------------------------------

export interface Trigger {
  kind: 'cmd' | 'tool' | 'end';
  /** The command's words joined by single spaces, or the tool's name; for an end item its form without `end:` ("uncommitted", "eta", "after git push * main unless tool:x"). */
  pattern: string;
  /** "@project": only in the note's own project folder. */
  here: boolean;
}

/** A `when` item as agents write it. */
export const whenText = (t: Trigger) => `${t.kind === 'tool' ? 'tool:' : t.kind === 'end' ? 'end:' : ''}${t.pattern}${t.here ? ' @project' : ''}`;

/** The end forms a note may name (`end:` and one of these). */
export const END_FORMS = ['uncommitted', 'eta', 'after <act> [unless <act>]'];

/** One act of an `after`/`unless` item: command words, a tool's name, or a glob of files edited. */
export interface EndAct {
  kind: 'cmd' | 'tool' | 'edit';
  pattern: string;
}

/** What an end item says to check when a turn ends. */
export type EndForm = { form: 'uncommitted' } | { form: 'eta' } | { form: 'after'; act: EndAct; unless?: EndAct };

export const endActText = (a: EndAct) => `${a.kind === 'tool' ? 'tool:' : a.kind === 'edit' ? 'edit:' : ''}${a.pattern}`;

/** Most runs of `*` and `?` in a glob of an end item (end.ts matches in linear time; this keeps globs readable). */
export const MAX_GLOB_WILDCARDS = 8;

/** A glob of edited files: `docs/**`, `*.md`, `server/memory/*-test.ts`. */
const GLOB = /^[A-Za-z0-9_./*?@+-]{1,120}$/;

/** One act of an end item, or why it is not one. */
function parseAct(text: string, raw: string): { act: EndAct } | { error: string } {
  const t = text.trim();
  if (!t) return { error: `“${raw}”: an act is missing: give a command’s words, tool:<name> or edit:<glob>.` };
  if (/^edit:/i.test(t)) {
    const glob = t.slice(5).trim();
    if (!GLOB.test(glob) || /^[*/.?]+$/.test(glob)) return { error: `“${raw}”: an edit act is edit: and a glob of file paths (letters, digits, / . _ - * ?), such as edit:docs/** or edit:*.md; not every file.` };
    if ((glob.match(/[*?]+/g) ?? []).length > MAX_GLOB_WILDCARDS) return { error: `“${raw}”: at most ${MAX_GLOB_WILDCARDS} wildcards (* or ?) in a glob.` };
    return { act: { kind: 'edit', pattern: glob } };
  }
  if (/^end\b/i.test(t) || / @project$/i.test(t)) return { error: `“${raw}”: an act is plain command words, tool:<name> or edit:<glob>; put @project at the end of the whole item.` };
  const r = parseWhen(t);
  if ('error' in r) return { error: r.error };
  return { act: { kind: r.trigger.kind === 'tool' ? 'tool' : 'cmd', pattern: r.trigger.pattern } };
}

/** The form an end item's pattern stands for (the stored text), or null when it is none. */
export function endFormOf(pattern: string): EndForm | null {
  if (pattern === 'uncommitted' || pattern === 'eta') return { form: pattern };
  const m = /^after (.+?)(?: unless (.+))?$/.exec(pattern);
  if (!m) return null;
  const a = parseAct(m[1], pattern);
  const u = m[2] ? parseAct(m[2], pattern) : null;
  if ('error' in a || (u && 'error' in u)) return null;
  return { form: 'after', act: a.act, ...(u && 'act' in u ? { unless: u.act } : {}) };
}

/** `end:<rest>`, `rest` as written (no @project): the trigger, or why not. */
function parseEnd(rest: string, here: boolean, raw: string): { trigger: Trigger } | { error: string } {
  const r = rest.trim().replace(/\s+/g, ' ');
  const shown = raw.trim();
  if (!r) return { error: `“${shown}”: a bare “end” says nothing. Name what to check when the turn ends: end:uncommitted, end:eta or end:after <command> [unless <command>].` };
  if (/^(uncommitted|eta)$/i.test(r)) return { trigger: { kind: 'end', pattern: r.toLowerCase(), here } };
  if (/^after\b/i.test(r)) {
    const body = r.slice(5).trim();
    // An `unless` with nothing before or after it names no act.
    if (/^unless\b/i.test(body) || /(?:^| )unless$/i.test(body)) return { error: `“${shown}”: “unless” needs an act on each side: end:after git push * main unless systemctl restart.` };
    const parts = body.split(/ unless /i);
    if (parts.length > 2) return { error: `“${shown}”: only one “unless” an item.` };
    const a = parseAct(parts[0], shown);
    if ('error' in a) return a;
    const u = parts.length === 2 ? parseAct(parts[1], shown) : null;
    if (u && 'error' in u) return u;
    return { trigger: { kind: 'end', pattern: `after ${endActText(a.act)}${u && 'act' in u ? ` unless ${endActText(u.act)}` : ''}`, here } };
  }
  return { error: `“${shown}”: when a turn ends one can check ${END_FORMS.map((f) => `end:${f}`).join(', ')}. ("after" needs a command, a tool or an edit: end:after git push * main unless tool:ui_screenshot.)` };
}

/**
 * One `when` item as a trigger, or why it is not one. `project`: the note is a project's (only those may say @project).
 */
export function parseWhen(raw: unknown, o: { project?: boolean } = {}): { trigger: Trigger } | { error: string } {
  if (typeof raw !== 'string') return { error: 'A "when" item is a string, such as "git commit", "tool:ui_screenshot" or "end:uncommitted".' };
  let s = raw.trim().replace(/\s+/g, ' ');
  if (!s) return { error: 'A "when" item is empty.' };
  if (s.length > MAX_PATTERN + 10) return { error: `“${s.slice(0, 40)}…” is too long for a pattern.` };
  let here = false;
  const at = /(?:^| )@project$/.exec(s);
  if (at) {
    here = true;
    s = s.slice(0, at.index).trim();
    if (!o.project) return { error: `“${raw.trim()}”: @project is for notes about a project (scope "repo").` };
  }
  if (s.length > MAX_PATTERN) return { error: `“${s.slice(0, 40)}…” is too long for a pattern.` };
  if (/^end(?::|$)/i.test(s)) return parseEnd(s.slice(4), here, raw);
  if (/^tool:/i.test(s)) {
    const name = s.slice(5).trim();
    if (!/^[A-Za-z][A-Za-z0-9_-]{1,63}$/.test(name)) return { error: `“${raw.trim()}”: a tool pattern is tool: and the tool's name (letters, digits, _ and -), such as tool:ui_screenshot.` };
    if (/^bash$/i.test(name)) return { error: `“${raw.trim()}”: every shell command is a Bash call; name the command's words instead (“git commit”).` };
    return { trigger: { kind: 'tool', pattern: name, here } };
  }
  if (!s) return { error: '“@project” alone says nothing: give the command’s words first.' };
  if (/[;&|<>()`$"'\\]/.test(s)) return { error: `“${raw.trim()}”: a pattern is the plain words of one command, with no quotes, pipes, && or ; (they split a command into segments).` };
  const words = s.split(' ');
  if (words.length > MAX_PATTERN_WORDS) return { error: `“${raw.trim()}”: at most ${MAX_PATTERN_WORDS} words.` };
  if (words.some((w) => w.length > MAX_WORD)) return { error: `“${raw.trim()}”: a word is too long.` };
  // A `*` stands for any words between the others: the words that are left must say something.
  const real = words.filter((w) => w !== '*');
  if (!real.length) return { error: `“${raw.trim()}”: a pattern needs the command's words, not only *.` };
  if (real.length === 1 && (COMMON_ALONE.has(real[0]) || real[0].length < 3))
    return { error: `“${raw.trim()}”: “${real[0]}” alone fires on too many commands. Add the words that make the case (“${COMMON_ALONE.has(real[0]) ? `${real[0]} commit` : `${real[0]} …`}”).` };
  return { trigger: { kind: 'cmd', pattern: words.join(' '), here } };
}

/**
 * A note's `when` items as triggers (each once), or the first thing wrong with them. Empty is fine: no triggers.
 */
export function checkWhen(list: unknown, o: { project?: boolean } = {}): { triggers: Trigger[] } | { error: string } {
  if (list == null) return { triggers: [] };
  const items = Array.isArray(list) ? list : [list];
  if (items.length > MAX_TRIGGERS) return { error: `At most ${MAX_TRIGGERS} patterns a note.` };
  const out: Trigger[] = [];
  for (const it of items) {
    const r = parseWhen(it, o);
    if ('error' in r) return { error: r.error };
    if (!out.some((t) => whenText(t) === whenText(r.trigger))) out.push(r.trigger);
  }
  return { triggers: out };
}

// ---- reading a command ------------------------------------------------------------------------------------------------

/** What a command holds, in order: a segment's words (a quoted string is one word), or a subshell opening or closing. */
type Part = { words: string[] } | { sub: 'open' | 'close' };

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);

/**
 * A command's segments: split on `&&`, `||`, `;`, `|`, `&`, newlines, backticks and parentheses outside quotes, each as
 * its words with quotes taken off (so a command inside a quoted string, as in `echo "git commit"`, is a word, not a
 * command). Here-documents' bodies are skipped, and a comment ends its line.
 */
export function segmentsOf(command: string): Part[] {
  const out: Part[] = [];
  let words: string[] = [];
  let cur = '';
  let has = false;
  let quote: '' | "'" | '"' = '';
  const heredocs: { tag: string; dash: boolean }[] = [];
  const endWord = () => {
    if (has) words.push(cur);
    cur = '';
    has = false;
  };
  const endSegment = () => {
    endWord();
    if (words.length) out.push({ words });
    words = [];
  };
  const s = command.length > 20_000 ? command.slice(0, 20_000) : command;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote === "'") {
      if (c === "'") quote = '';
      else cur += c;
      continue;
    }
    if (quote === '"') {
      if (c === '"') quote = '';
      else if (c === '\\' && i + 1 < s.length && '"\\$`\n'.includes(s[i + 1])) cur += s[++i];
      else cur += c;
      continue;
    }
    if (c === '\\') {
      if (i + 1 < s.length && s[i + 1] !== '\n') (cur += s[++i]), (has = true);
      else i++;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      has = true;
      continue;
    }
    if (c === '#' && !has) {
      while (i + 1 < s.length && s[i + 1] !== '\n') i++;
      continue;
    }
    if (c === '\n') {
      endSegment();
      // The bodies of here-documents opened on this line are not commands.
      for (const h of heredocs.splice(0)) {
        let j = i + 1;
        while (j <= s.length) {
          const e = s.indexOf('\n', j);
          const line = s.slice(j, e < 0 ? s.length : e);
          j = e < 0 ? s.length + 1 : e + 1;
          if ((h.dash ? line.trim() : line) === h.tag) break;
        }
        i = j - 2;
      }
      continue;
    }
    if (c === '<' && s[i + 1] === '<' && s[i + 2] !== '<') {
      const m = /^<<(-?)\s*(?:'([^'\n]*)'|"([^"\n]*)"|([A-Za-z_][\w-]*))/.exec(s.slice(i));
      if (m) {
        heredocs.push({ tag: m[2] ?? m[3] ?? m[4], dash: m[1] === '-' });
        i += m[0].length - 1;
        has = true;
        cur += '<<';
        endWord();
        continue;
      }
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      endWord();
      continue;
    }
    if (c === ';' || c === '|' || c === '`') {
      endSegment();
      if (c !== '`' && s[i + 1] === c) i++;
      continue;
    }
    if (c === '&') {
      // 2>&1, >&2, &> are redirections, not a separator.
      if (s[i + 1] === '>' || (i > 0 && (s[i - 1] === '>' || s[i - 1] === '<'))) {
        cur += c;
        has = true;
        continue;
      }
      endSegment();
      if (s[i + 1] === '&') i++;
      continue;
    }
    if (c === '(' || c === ')') {
      // $( … ) and ( … ): a subshell; a command inside is a segment of its own.
      if (c === '(' && has && cur.endsWith('$')) cur = cur.slice(0, -1), (has = cur.length > 0);
      endSegment();
      out.push({ sub: c === '(' ? 'open' : 'close' });
      continue;
    }
    cur += c;
    has = true;
  }
  endSegment();
  return out;
}

/** A command word as the names a pattern word may be matched against: itself, without ./, and after each folder. */
function names(word: string): string[] {
  const w = word.startsWith('./') ? word.slice(2) : word;
  const out = [w];
  for (let i = w.indexOf('/'); i >= 0 && i < w.length - 1; i = w.indexOf('/', i + 1)) out.push(w.slice(i + 1));
  return out;
}

/** A pattern word matches a command word that is equal to it, or starts with it followed by one of / . = : */
export function wordMatches(pattern: string, word: string): boolean {
  return names(word).some((n) => n === pattern || (n.length > pattern.length && n.startsWith(pattern) && '/.=:'.includes(n[pattern.length])));
}

/** The pattern's words, in order, among the words (not necessarily next to each other). */
export function wordsMatch(pattern: string[], words: string[]): boolean {
  let at = 0;
  for (const w of words) {
    if (at < pattern.length && wordMatches(pattern[at], w)) at++;
    if (at === pattern.length) return true;
  }
  return false;
}

/** A command's segments with the folder each runs in: `cwd` moved by the `cd` (and `pushd`) before it, a subshell's kept to it; null when not known. */
export interface Seg {
  words: string[];
  cwd: string | null;
}

export function segmentsWithFolders(command: string, cwd: string | null, home = os.homedir(), depth = 0): Seg[] {
  const out: Seg[] = [];
  let at = cwd;
  const stack: (string | null)[] = [];
  for (const part of segmentsOf(command)) {
    if ('sub' in part) {
      if (part.sub === 'open') stack.push(at);
      else if (stack.length) at = stack.pop()!;
      continue;
    }
    // Leading VAR=value words are not the command.
    const w = part.words;
    let k = 0;
    while (k < w.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(w[k])) k++;
    const head = (w[k] ?? '').replace(/^.*\//, '');
    let here = at;
    if ((head === 'git' || head === 'make') && at) {
      const c = w.indexOf('-C', k + 1);
      if (c >= 0 && w[c + 1]) here = folderOf(at, w[c + 1], home);
    }
    out.push({ words: w, cwd: here });
    if (head === 'cd' || head === 'pushd') {
      const arg = w.slice(k + 1).find((x) => !x.startsWith('-'));
      at = head === 'cd' && arg === '-' ? null : folderOf(at, arg, home);
    }
    // bash -c "…": the string is a command of its own.
    if (depth < 2 && SHELLS.has(head)) {
      const c = w.findIndex((x, i) => i > k && /^-[a-z]*c$/.test(x));
      if (c >= 0 && w[c + 1]) out.push(...segmentsWithFolders(w[c + 1], at, home, depth + 1));
    }
  }
  return out;
}

/** Where `cd arg` goes from `from`: null when that cannot be known (a variable, a glob, nowhere to start from). */
function folderOf(from: string | null, arg: string | undefined, home: string): string | null {
  if (arg == null || arg === '' || arg === '~') return home;
  if (/[$*?`{]/.test(arg)) return null;
  if (arg.startsWith('~/')) return path.join(home, arg.slice(2));
  if (path.isAbsolute(arg)) return path.resolve(arg);
  return from ? path.resolve(from, arg) : null;
}

/**
 * A folder is in a project when it is inside the project's folder and in no worktree of it (a folder whose nearest
 * checkout has a `.git` file, not a `.git` folder, is a worktree: its sessions and commands are not the project's own).
 */
export function inProject(folder: string | null, root: string): boolean {
  if (!folder) return false;
  const rel = path.relative(root, folder);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return false;
  for (let d = path.resolve(folder); ; ) {
    try {
      const st = fs.statSync(path.join(d, '.git'));
      return st.isDirectory() && path.resolve(d) === path.resolve(root);
    } catch {
      // No .git here: look one folder up, as far as the project's own.
    }
    if (path.resolve(d) === path.resolve(root)) return true;
    const up = path.dirname(d);
    if (up === d) return false;
    d = up;
  }
}

// ---- what a call is, and whether a trigger fires on it ----------------------------------------------------------------

/** A command (a shell call) or a tool call, with the folder it runs in. */
export interface Act {
  command?: string;
  tool?: string;
  cwd?: string;
}

/** A tool's name is the pattern, or ends in __ and the pattern (mcp__server__tool). */
export const toolMatches = (pattern: string, tool: string) => tool === pattern || tool.endsWith(`__${pattern}`);

/**
 * Whether a trigger fires on a call. `root`: the note's project folder (for @project). `within`: the note is another
 * project's than the session's: it fires only on a command that runs in that project's folder (a `cd` or `git -C` there).
 */
export function fires(t: Trigger, act: Act, root: string | null, home = os.homedir(), within = false): boolean {
  // An end item is checked when a turn ends (end.ts), never before a call.
  if (t.kind === 'end') return false;
  if (within && (t.kind === 'tool' || !root)) return false;
  if (t.kind === 'tool') return !!act.tool && toolMatches(t.pattern, act.tool) && (!t.here || (!!root && inProject(act.cwd ?? null, root)));
  if (!act.command) return false;
  // A `*` stands for any words: the words in order skip them anyway.
  const pattern = t.pattern.split(' ').filter((w) => w !== '*');
  for (const seg of segmentsWithFolders(act.command, act.cwd ?? null, home)) {
    if (!wordsMatch(pattern, seg.words)) continue;
    if (within && !(seg.cwd && repoRoot(seg.cwd) === root)) continue;
    if (!t.here || (root && inProject(seg.cwd, root))) return true;
  }
  return false;
}

// ---- the table --------------------------------------------------------------------------------------------------------

const ready = new WeakSet<DB>();

/** Makes the table of triggers (once per connection): `hard` per pattern, `source` 'agent' (remember) or 'auto' (the tidy-up). */
export function triggersSchema(db: DB) {
  if (ready.has(db)) return;
  memorySchema(db);
  db.exec(`
    create table if not exists memory_triggers (
      entry integer not null references memory_entries(id) on delete cascade,
      kind text not null,
      pattern text not null,
      here integer not null default 0,
      hard integer not null default 0,
      source text not null default 'agent',
      primary key (entry, kind, pattern, here)
    );
  `);
  ready.add(db);
}

export interface StoredTrigger extends Trigger {
  entry: number;
  hard: boolean;
  source: 'agent' | 'auto';
}

/** A note's triggers, replaced by these (none: taken away). */
export function setTriggers(db: DB, entry: number, list: Trigger[], o: { hard?: boolean; source?: 'agent' | 'auto' } = {}) {
  triggersSchema(db);
  const put = db.prepare('insert or replace into memory_triggers (entry, kind, pattern, here, hard, source) values (?, ?, ?, ?, ?, ?)');
  db.transaction(() => {
    db.prepare('delete from memory_triggers where entry = ?').run(entry);
    // Hard stops a call: an end item has none to stop.
    for (const t of list.slice(0, MAX_TRIGGERS)) put.run(entry, t.kind, t.pattern, t.here ? 1 : 0, o.hard && t.kind !== 'end' ? 1 : 0, o.source ?? 'agent');
  })();
}

/** Adds triggers to a note's own (the tidy-up's), up to MAX_TRIGGERS in all; those it added. None to an exposed note. */
export function addTriggers(db: DB, entry: number, list: Trigger[], o: { source: 'agent' | 'auto' }): Trigger[] {
  triggersSchema(db);
  if (isExposed(db, entry)) return [];
  const have = triggersOf(db, [entry]).get(entry) ?? [];
  const put = db.prepare('insert or ignore into memory_triggers (entry, kind, pattern, here, hard, source) values (?, ?, ?, ?, 0, ?)');
  const added: Trigger[] = [];
  db.transaction(() => {
    for (const t of list) {
      if (have.length + added.length >= MAX_TRIGGERS) break;
      if ([...have, ...added].some((x) => whenText(x) === whenText(t))) continue;
      put.run(entry, t.kind, t.pattern, t.here ? 1 : 0, o.source);
      added.push(t);
    }
  })();
  return added;
}

/** Takes these `when` items away from a note (undoing what the tidy-up added). */
export function removeTriggers(db: DB, entry: number, when: string[]) {
  triggersSchema(db);
  const del = db.prepare('delete from memory_triggers where entry = ? and kind = ? and pattern = ? and here = ?');
  db.transaction(() => {
    for (const w of when) {
      const r = parseWhen(w, { project: true });
      if ('trigger' in r) del.run(entry, r.trigger.kind, r.trigger.pattern, r.trigger.here ? 1 : 0);
    }
  })();
}

/** Notes' triggers, by note. */
export function triggersOf(db: DB, ids: number[]): Map<number, StoredTrigger[]> {
  triggersSchema(db);
  const out = new Map<number, StoredTrigger[]>();
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500);
    const rows = db.prepare(`select entry, kind, pattern, here, hard, source from memory_triggers where entry in (${part.map(() => '?').join(',')}) order by rowid`).all(...part) as { entry: number; kind: 'cmd' | 'tool' | 'end'; pattern: string; here: number; hard: number; source: 'agent' | 'auto' }[];
    for (const r of rows) out.set(r.entry, [...(out.get(r.entry) ?? []), { entry: r.entry, kind: r.kind, pattern: r.pattern, here: !!r.here, hard: !!r.hard, source: r.source }]);
  }
  return out;
}

/** Notes with triggers, among these ids (or all). */
export function withTriggers(db: DB): Set<number> {
  triggersSchema(db);
  return new Set((db.prepare('select distinct entry from memory_triggers').all() as { entry: number }[]).map((r) => r.entry));
}

/** How a note's triggers read to agents: ` · when: git commit, tool:ui_screenshot` (empty with none). */
export function whenLine(list: StoredTrigger[] | undefined): string {
  if (!list?.length) return '';
  return ` · when: ${list.map(whenText).join(', ')}${list.some((t) => t.hard) ? ' (hard)' : ''}`;
}

// ---- which notes fire -------------------------------------------------------------------------------------------------

export interface Fired {
  entry: MemoryEntry;
  hard: boolean;
  /** The words of the pattern that fired, most words first. */
  words: number;
}

/**
 * The notes whose triggers fire on these calls: the active notes of the project (`project`, the session's) and the
 * user's own, and those of another project a command runs in (a `cd` or `git -C` into it), hard ones first, then those
 * whose pattern says most, then the most used. Only `cmd` and `tool` items fire here; `end` items are end.ts's.
 */
export function firings(db: DB, o: { project: string | null; acts: Act[]; now?: number }): Fired[] {
  triggersSchema(db);
  const now = o.now ?? Date.now();
  if (!o.acts.length) return [];
  // Another project's rules, unless it keeps its memory to itself (across.ts).
  const others = openProjects(db, [...new Set(o.acts.flatMap((a) => actProjects(a, o.project)))].slice(0, 4));
  const projects = [o.project ?? '\u0000', ...others];
  const rows = db
    .prepare(
      `select t.entry as entry, t.kind as kind, t.pattern as pattern, t.here as here, t.hard as hard, e.scope as scope, e.scope_key as scope_key
       from memory_triggers t join memory_entries e on e.id = t.entry
       where e.status = 'active' and e.kind = 'note' and t.kind in ('cmd', 'tool') and (e.expires_at is null or e.expires_at > ?)
         and (e.scope = 'global' or (e.scope = 'repo' and e.scope_key in (${projects.map(() => '?').join(',')})))`,
    )
    .all(now, ...projects) as { entry: number; kind: 'cmd' | 'tool'; pattern: string; here: number; hard: number; scope: string; scope_key: string }[];
  if (!rows.length) return [];
  const best = new Map<number, { hard: boolean; words: number }>();
  for (const r of rows) {
    const t: Trigger = { kind: r.kind, pattern: r.pattern, here: !!r.here };
    // @project belongs to a project's note: a user's own has no folder, so it never fires.
    const root = r.scope === 'repo' ? r.scope_key : null;
    if (t.here && !root) continue;
    // Another project's note applies to what runs in that project's folder.
    const within = !!root && root !== o.project;
    if (!o.acts.some((a) => fires(t, a, root, os.homedir(), within))) continue;
    const words = t.kind === 'tool' ? 1 : t.pattern.split(' ').filter((w) => w !== '*').length;
    const was = best.get(r.entry);
    best.set(r.entry, { hard: !!r.hard || !!was?.hard, words: Math.max(words, was?.words ?? 0) });
  }
  if (!best.size) return [];
  const list = entries(db, { ids: [...best.keys()], live: now, limit: best.size });
  return list
    .map((entry) => ({ entry, ...best.get(entry.id)! }))
    .sort((a, b) => Number(b.hard) - Number(a.hard) || b.words - a.words || b.entry.uses - a.entry.uses || b.entry.id - a.entry.id);
}

/** A rule as a line: its text and number, cut to fit `room` (not under 120 characters of text), or null. */
export function line(e: MemoryEntry, room: number): string | null {
  const t = e.text.replace(/\s+/g, ' ');
  const tail = ` [#${e.id}${e.basis === 'inferred' ? ', unchecked' : ''}]`;
  const full = `- ${t}${tail}`;
  if (full.length + 1 <= room) return full;
  const keep = room - tail.length - 4;
  return keep < 120 ? null : `- ${t.slice(0, keep).trimEnd()}…${tail}`;
}

/** Notes a session has in view already: given to it (its refs), or summed up by a topic it was given. */
function inViewAlready(db: DB, refs: Set<string>, id: number): boolean {
  return refs.has(noteRef(id)) || parentsOf(db, id).some((p) => refs.has(noteRef(p)));
}

/** A rule that stopped a call once in this session (`x:<id>`): it does not stop the next try. */
export const stoppedRef = (id: number) => `x:${id}`;

export type ActAnswer = { kind: 'none' } | { kind: 'context'; text: string; ids: number[] } | { kind: 'deny'; text: string; ids: number[] };

/**
 * What an agent is told as it is about to run one call: the notes whose triggers fire on it and that its session was
 * not given yet, at most `notes` and `chars` of them. A hard note not stopped yet in this session (or, with
 * actTuning.hardAfterGiven false, not given yet) refuses the call once, its text the reason. Records what it gives.
 */
export function actNow(db: DB, o: { key: string; project: string | null; act: Act; cls?: MemClass; now?: number; mark?: boolean }): ActAnswer {
  const r = rulesNow(db, o);
  if (!ADD_BUDGET[o.cls ?? 'full'].touch.notes || !o.act.command) return r;
  // A command that runs in another project (a `cd` or `git -C` there): that project's profile and the rules the user
  // stated come once to this session (other.ts), after the rules of the command.
  const intro = projectIntros(db, { key: o.key, projects: actProjects(o.act, o.project), now: o.now, mark: o.mark });
  if (!intro) return r;
  if (r.kind === 'none') return { kind: 'context', text: intro.text, ids: intro.ids };
  const tail = r.kind === 'deny' && r.text.endsWith(`\n${DENY_TAIL}`) ? `\n${DENY_TAIL}` : '';
  return { kind: r.kind, text: `${tail ? r.text.slice(0, -tail.length) : r.text}\n\n${intro.text}${tail}`, ids: [...r.ids, ...intro.ids] };
}

function rulesNow(db: DB, o: { key: string; project: string | null; act: Act; cls?: MemClass; now?: number; mark?: boolean }): ActAnswer {
  const now = o.now ?? Date.now();
  const budget = ADD_BUDGET[o.cls ?? 'full'].touch;
  if (!budget.notes || (!o.act.command && !o.act.tool)) return { kind: 'none' };
  const fired = firings(db, { project: o.project, acts: [o.act], now });
  if (!fired.length) return { kind: 'none' };
  const refs = givenRefs(db, o.key);
  const stops = (f: Fired) => f.hard && !refs.has(stoppedRef(f.entry.id)) && (actTuning.hardAfterGiven || !inViewAlready(db, refs, f.entry.id));
  const fresh = fired.filter((f) => stops(f) || !inViewAlready(db, refs, f.entry.id));
  if (!fresh.length) return { kind: 'none' };
  const deny = fresh.some(stops);
  const head = deny ? 'Memory has a rule about this command, kept from what the user said:' : o.act.command ? ACT_HEAD : ACT_HEAD_TOOL;
  const lines: string[] = [];
  const ids: number[] = [];
  const stopped: number[] = [];
  let room = (deny ? Math.max(0, budget.chars - DENY_TAIL.length - 1) : budget.chars) - head.length - 1;
  for (const f of fresh) {
    if (ids.length >= budget.notes) break;
    const l = line(f.entry, room);
    if (!l) continue;
    // What disputes the rule comes right after it.
    const d = disputeLines(db, f.entry.id, { seen: (id) => ids.includes(id) || inViewAlready(db, refs, id), room: room - l.length - 1 });
    lines.push(`${l}${d.mark}`, ...d.lines);
    ids.push(f.entry.id, ...d.ids);
    if (stops(f)) stopped.push(f.entry.id);
    room -= [l + d.mark, ...d.lines].join('\n').length + 1;
  }
  if (!ids.length) return { kind: 'none' };
  // Given now: not again to this session (a refused call's retry goes through).
  recordGiven(db, o.key, [...ids.map(noteRef), ...stopped.map(stoppedRef)], now);
  if (o.mark !== false) markGiven(db, ids, now);
  const text = [head, ...lines].join('\n');
  return deny && stopped.length ? { kind: 'deny', text: `${text}\n${DENY_TAIL}`, ids } : { kind: 'context', text, ids };
}

/**
 * The notes of commands and tools an agent ran since the last message, for agents without a hook (Codex, ACP): not
 * given yet, within the file-touch budget, none refused. Records what it gives.
 */
export function actNotes(db: DB, o: { key: string; project: string | null; acts: Act[]; notes: number; chars: number; now?: number; mark?: boolean }): { text: string; refs: string[]; ids: number[] } {
  const now = o.now ?? Date.now();
  if (!o.acts.length || o.notes <= 0) return { text: '', refs: [], ids: [] };
  const fired = firings(db, { project: o.project, acts: o.acts, now });
  const refs = givenRefs(db, o.key);
  const lines: string[] = [];
  const ids: number[] = [];
  let room = o.chars - ACT_HEAD_LATER.length - 1;
  let count = 0;
  for (const f of fired) {
    if (count >= o.notes) break;
    if (ids.includes(f.entry.id) || inViewAlready(db, refs, f.entry.id)) continue;
    const l = line(f.entry, room);
    if (!l) continue;
    const d = disputeLines(db, f.entry.id, { seen: (id) => ids.includes(id) || inViewAlready(db, refs, id), room: room - l.length - 1 });
    lines.push(`${l}${d.mark}`, ...d.lines);
    ids.push(f.entry.id, ...d.ids);
    room -= [l + d.mark, ...d.lines].join('\n').length + 1;
    count++;
  }
  if (!ids.length) return { text: '', refs: [], ids: [] };
  const given = ids.map(noteRef);
  recordGiven(db, o.key, given, now);
  if (o.mark !== false) markGiven(db, ids, now);
  return { text: [ACT_HEAD_LATER, ...lines].join('\n'), refs: given, ids };
}

// ---- the commands a turn ran, for the next message --------------------------------------------------------------------

const pending = new Map<string, Act[]>();

/** The commands and tool calls these timeline items made (from `from` on), as `touchedFiles` does for files. */
export function actsOf(items: TimelineItem[], cwd: string, from = 0): Act[] {
  const out: Act[] = [];
  const seen = new Set<string>();
  for (const it of items.slice(Math.max(0, from))) {
    if (it.kind !== 'tool') continue;
    const t = it.tool;
    if (t.status === 'declined') continue;
    let act: Act | null = null;
    if (t.category === 'command' && typeof t.title === 'string' && t.title.trim() && !/^(Read output of|Stop task|Poll process|stdin →)/.test(t.title)) act = { command: t.title.slice(0, 8000), cwd: t.cwd ? path.resolve(cwd, t.cwd) : cwd };
    else if (t.category === 'mcp' && t.name) act = { tool: t.name, cwd };
    if (!act) continue;
    const k = `${act.command ?? `tool:${act.tool}`}\u0000${act.cwd}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(act);
    if (out.length >= MAX_ACTS) break;
  }
  return out;
}

export function addActs(key: string, acts: Act[]) {
  if (!acts.length) return;
  const list = pending.get(key) ?? [];
  for (const a of acts) if (list.length < MAX_ACTS) list.push(a);
  pending.set(key, list);
}

export function takeActs(key: string): Act[] {
  const list = pending.get(key);
  pending.delete(key);
  return list ?? [];
}

// ---- the agents' routes -----------------------------------------------------------------------------------------------

const absolute = (v: unknown) => (typeof v === 'string' && v.length < 4096 && (v.startsWith('/') || /^[a-z]:[\\/]/i.test(v)) ? v : undefined);

/**
 * Where an agent is about to run a command or call a tool: Claude Code's PreToolUse hook (claude.ts) and Custom's runtime.
 */
export function triggerRoutes(app: FastifyInstance, d: { db: DB; sessions: Pick<SessionManager, 'liveByRun'> }) {
  const { db, sessions } = d;
  /**
   * Claude Code's PreToolUse hook, for Bash and MCP tools. Its bearer is signed for this run's memory hook alone. Body:
   * `{ session_id, tool_name, command?, cwd? }`. Answers `{}`, or `{ hookSpecificOutput: { hookEventName: "PreToolUse",
   * additionalContext } }` (the notes, added to what the tool returns), or for a rule the user said as never or always,
   * not given yet, `{ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny",
   * permissionDecisionReason } }`: the call is not made, and the same call goes through the next time.
   */
  app.post('/agent/claude/memory-act', { bodyLimit: 128 * 1024 }, async (req, reply) => {
    const match = /^Bearer ([a-f0-9]{12}\.[A-Za-z0-9_-]{22})$/.exec(String(req.headers.authorization ?? ''));
    const runId = match ? memoryHookRunOf(match[1]) : null;
    const live = runId ? sessions.liveByRun(runId) : null;
    const b = (req.body ?? {}) as { session_id?: unknown; tool_name?: unknown; command?: unknown; cwd?: unknown };
    if (!live || live.agent !== 'claude' || typeof b.session_id !== 'string' || live.key !== `claude:${b.session_id}`) return reply.code(403).send({});
    if (typeof b.tool_name !== 'string' || b.tool_name.length > 200 || !sessionMemoryOn(db, live.key) || sessionExtra(db, live.key).confidential === true) return {};
    const cwd = absolute(b.cwd) ?? live.cwd;
    const act: Act = b.tool_name === 'Bash' ? { command: typeof b.command === 'string' ? b.command.slice(0, 20_000) : undefined, cwd } : { tool: b.tool_name, cwd };
    try {
      const r = actNow(db, { key: live.key, project: repoRoot(live.cwd), act, cls: 'full' });
      if (r.kind === 'none') return {};
      return { hookSpecificOutput: r.kind === 'deny' ? { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: r.text } : { hookEventName: 'PreToolUse', additionalContext: r.text } };
    } catch (e) {
      console.warn(`[memory] action rules: ${(e as Error).message}`);
      return {};
    }
  });

  /**
   * Custom is about to run a shell command or call a tool. Body: `{ tool, command?, cwd?, window?, lean? }`. Answers
   * `{ text, deny? }`: the notes to add to the tool's output, or (`deny`) a rule that refuses the call once, its text the
   * reason. `{ text: '' }` for most calls.
   */
  app.post('/agent/run/:token/memory-act', { bodyLimit: 128 * 1024 }, async (req, reply) => {
    const runId = runOf((req.params as { token: string }).token);
    const live = runId ? sessions.liveByRun(runId) : null;
    if (!runId || !live) return reply.code(403).send({ error: 'Not a running agent' });
    const b = (req.body ?? {}) as { tool?: unknown; command?: unknown; cwd?: unknown; window?: unknown; lean?: unknown };
    if (typeof b.tool !== 'string' || !b.tool || b.tool.length > 200 || !sessionMemoryOn(db, live.key) || sessionExtra(db, live.key).confidential === true) return { text: '' };
    const w = Number(b.window);
    const cls = memClass({ window: Number.isInteger(w) && w > 0 && w < 100_000_000 ? w : undefined, lean: b.lean === true || b.lean === '1' });
    const cwd = absolute(b.cwd) ?? live.cwd;
    const act: Act = b.tool === 'bash' ? { command: typeof b.command === 'string' ? b.command.slice(0, 20_000) : undefined, cwd } : { tool: b.tool, cwd };
    try {
      const r = actNow(db, { key: live.key, project: repoRoot(live.cwd), act, cls });
      return r.kind === 'none' ? { text: '' } : r.kind === 'deny' ? { text: r.text, deny: true } : { text: r.text };
    } catch (e) {
      console.warn(`[memory] action rules: ${(e as Error).message}`);
      return { text: '' };
    }
  });
}

