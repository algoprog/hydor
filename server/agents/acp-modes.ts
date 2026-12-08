// The permission modes of Antigravity CLI and Grok Build, as the menus list them, and what the app answers in those of its own.
// Both programs ask the app before a step (session/request_permission), and over ACP neither has a mode that never asks:
// Antigravity CLI offers Default, Accept edits and Plan (its own Auto only where its terminal sandbox runs and Google has rolled
// it out), Grok Build lists no modes at all. So the app has modes on top of theirs, like Claude Code's and Codex's: in Bypass it
// answers every step with yes; in Antigravity CLI's Auto the routine ones, by the rules and the check of Custom's Auto
// (server/agent/review.ts, server/custom/review.ts); in Grok Build's Accept edits the edits in the folder. Grok Build has no Auto:
// its shell stays in the folder a command moved to, so what a command touches cannot be told from the command (Antigravity CLI
// runs each in the session's folder). What the app does not answer is a card for the person, and so is whatever is no plain yes
// or no: a question of the agent's, a plan to approve.
import path from 'node:path';
import type { ApprovalRequest, FileChange } from '../../shared/types.ts';
import { isSecret } from '../agent/permissions.ts';
import { rules, type Verdict } from '../agent/review.ts';
import { config } from '../config.ts';
import type { StepInfo } from '../custom/review.ts';

type Json = Record<string, any>;

export interface AcpMode {
  id: string;
  name: string;
  description?: string;
}

/** What the app answers for the agent in a mode of its own: every step, the routine ones, or edits in the folder. */
export type Answers = 'bypass' | 'auto' | 'edits';

/** A mode of the app's own: what it answers, and the program's mode meanwhile. */
export interface AppMode {
  id: string;
  answers: Answers;
  own: string;
}

type Program = 'antigravity' | 'grok';
type ModeDef = AcpMode & Partial<Pick<AppMode, 'answers' | 'own'>>;

const ASK = 'Asks before edits and commands';
const EDITS = 'Changes files freely, asks before commands';
const AUTO = 'Routine steps go ahead, risky ones ask you';
const BYPASS = 'Never ask (full access)';

/** In the order of Claude Code's: from asking to never asking, Bypass last. */
const MODES: Record<Program, ModeDef[]> = {
  antigravity: [
    { id: 'default', name: 'Ask', description: ASK },
    { id: 'accept-edits', name: 'Accept edits', description: EDITS },
    // Its own where it offers it. Every edit is asked about, so that the rules see it.
    { id: 'auto', name: 'Auto', description: AUTO, answers: 'auto', own: 'default' },
    { id: 'plan', name: 'Plan', description: 'Plans first and waits for your go-ahead' },
    { id: 'bypass', name: 'Bypass', description: BYPASS, answers: 'bypass', own: 'accept-edits' },
  ],
  grok: [
    { id: 'default', name: 'Ask', description: ASK },
    { id: 'edits', name: 'Accept edits', description: EDITS, answers: 'edits', own: 'default' },
    { id: 'bypass', name: 'Bypass', description: BYPASS, answers: 'bypass', own: 'default' },
  ],
};

/** The mode a session of these programs starts in when none is picked. */
export const DEFAULT_MODE = 'default';

/**
 * The modes a session's menu lists: the program's own as it offers them (`offered`; those it is known to have while it has not
 * said, before its first session), with the app's beside them. A mode the program has and the app does not know shows as the
 * program names it, and any other agent's list is its own.
 */
export function modeMenu(program: Program | null, offered: AcpMode[]): AcpMode[] {
  if (!program) return offered;
  const known = MODES[program];
  const menu = known.filter((m) => m.answers || !offered.length || offered.some((o) => o.id === m.id)).map(({ id, name, description }) => ({ id, name, description }));
  const more = offered.filter((o) => !known.some((m) => m.id === o.id));
  return [...menu.slice(0, -1), ...more, ...menu.slice(-1)];
}

/** The app's own mode by this id, unless the program offers one of that id itself (Antigravity CLI's Auto, where it can run). */
export function appMode(program: Program | null, id: string, offered: AcpMode[]): AppMode | undefined {
  const m = program && !offered.some((o) => o.id === id) ? MODES[program].find((x) => x.id === id) : undefined;
  return m?.answers && m.own ? { id: m.id, answers: m.answers, own: m.own } : undefined;
}

/** A mode as its line in the conversation and the menu name it. */
export const modeName = (modes: AcpMode[], id: string): string => modes.find((m) => m.id === id)?.name ?? id;

// ---- the steps an agent asks about ----------------------------------------------------------------

/**
 * The answer that lets a step go ahead this once, where a plain yes or no is asked: one way to allow it once, and a no beside it.
 * A question with several answers, a plan to approve, or a yes that would only count for good is the person's to answer.
 */
export function goAhead(tc: Json, options: Json[]): string | undefined {
  if (tc.kind === 'switch_mode') return undefined;
  const once = options.filter((o) => o?.kind === 'allow_once' && o.optionId != null);
  const no = options.some((o) => o?.kind === 'reject_once' || o?.kind === 'reject_always');
  return once.length === 1 && no ? once[0].optionId : undefined;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** What a step was called with under any of these names, as its program spells them (file_path, filePath, TargetFile). */
function given(tc: Json, names: string[]): string[] {
  const r: Json = tc.rawInput && typeof tc.rawInput === 'object' ? tc.rawInput : {};
  const said = Object.entries(r).filter(([k]) => names.includes(k.toLowerCase().replace(/_/g, '')));
  return [...new Set(said.map(([, v]) => (Array.isArray(v) ? v.join(' ') : str(v))).filter(Boolean))];
}

/**
 * The command a step runs, as its program says it: `command` (Grok Build and most), or Antigravity CLI's `CommandLine`. '' when it
 * says none, or two that differ (an argument the model added): which of them runs cannot be told.
 */
export function commandOf(tc: Json): string {
  const c = given(tc, ['command', 'commandline']);
  return c.length === 1 ? c[0] : '';
}

const quoted = (s: string) => (/^[\w./~-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);

/** That command as it runs: from the folder the step names, when that is not the session's. */
export function commandThere(tc: Json, cwd: string): string {
  const command = commandOf(tc);
  const dirs = given(tc, ['cwd', 'workdir', 'workingdirectory']).filter((d) => path.resolve(cwd, d) !== path.resolve(cwd));
  return command ? [...dirs.map((d) => ['cd', quoted(d)].join(' ')), command].join(' && ') : command;
}

/** The files a step reads or changes, as far as it says. */
export function filesOf(tc: Json): string[] {
  const out = given(tc, ['path', 'filepath', 'targetfile', 'absolutepath']);
  for (const c of Array.isArray(tc.content) ? tc.content : []) if (c?.type === 'diff') out.push(str(c.path));
  for (const l of Array.isArray(tc.locations) ? tc.locations : []) out.push(str(l?.path));
  return [...new Set(out.filter(Boolean))];
}

/** The MCP tool a step calls, as mcp__server__tool; '' for any other step. The program's own name of it, where it gives one. */
export function mcpToolOf(tc: Json): string {
  const named = str(tc.name) || str(tc.title);
  const name = named === 'use_tool' ? str(tc.rawInput?.tool_name) : named;
  const m = /^mcp__(.+?)__(\w+)$/.exec(name) ?? /^mcp_([^_]+)_(\w+)$/.exec(name) ?? /^(\w+?)__(\w+)$/.exec(name);
  return m ? `mcp__${m[1]}__${m[2]}` : '';
}

const inside = (p: string, dir: string) => p === dir || p.startsWith(dir + path.sep);

/**
 * What Auto's fixed rules say of a step: it goes ahead (looking around in the folder, the project's checks, an edit in the
 * folder), it waits for the person, or null, which leaves it to the check. They are Custom's.
 */
export function autoRules(tc: Json, cwd: string): Verdict | null {
  const step = { kind: str(tc.kind), title: str(tc.title) };
  if (tc.kind === 'execute') return commandOf(tc) ? rules({ ...step, key: 'cmd:', rawInput: { command: commandThere(tc, cwd) } }, cwd) : null;
  const files = filesOf(tc);
  if (tc.kind === 'edit') {
    const said = files.map((f) => rules({ ...step, key: 'edit', rawInput: { path: f } }, cwd));
    return said.find((v) => v?.decision === 'ask') ?? (said.length && said.every((v) => v?.decision === 'allow') ? said[0] : null);
  }
  if (tc.kind === 'read') {
    // The files a person attached and retained handoff bundles live in the app's own folder: the agent reads them freely.
    const keys = files.some((f) => {
      const p = path.resolve(cwd, f);
      return (
        (isSecret(p) || inside(p, config.dataDir)) &&
        !inside(p, path.join(config.dataDir, 'uploads')) &&
        !inside(p, path.join(config.dataDir, 'handoffs'))
      );
    });
    return keys ? { decision: 'ask', reason: 'reads a file that holds keys or passwords' } : null;
  }
  const mcp = mcpToolOf(tc);
  return mcp ? rules({ ...step, key: `mcp:${mcp}`, rawInput: tc.rawInput }, cwd) : null;
}

/** A step as the helper model's check reads it (server/custom/review.ts). */
export function reviewInfo(tc: Json, cwd: string): StepInfo {
  const kind = str(tc.kind) || 'other';
  const title = str(tc.title);
  const command = tc.kind === 'execute' ? commandThere(tc, cwd) : '';
  if (command) return { kind, key: 'cmd:', title, input: { command } };
  const files = filesOf(tc);
  if (tc.kind === 'edit' && files.length) {
    const change = (Array.isArray(tc.content) ? tc.content : []).find((c: Json) => c?.type === 'diff')?.newText;
    return { kind, key: 'edit', title, input: { path: files.join(', ') }, ...(typeof change === 'string' ? { change: change.slice(0, 4000) } : {}) };
  }
  if (tc.kind === 'read' && files.length) return { kind, key: 'read', title, input: { path: files.join(', ') } };
  const mcp = mcpToolOf(tc);
  return { kind, key: mcp ? `mcp:${mcp}` : kind, title, input: tc.rawInput };
}

// ---- the card -------------------------------------------------------------------------------------

/** What an ACP agent's card shows of a step: what kind it is, its title, what runs or changes, and the agent's own words for it. */
export function stepCard(tc: Json, text: string, diffs: FileChange[]): Pick<ApprovalRequest, 'kind' | 'title' | 'detail' | 'say'> {
  const kind = tc.kind === 'execute' ? 'command' : tc.kind === 'edit' || tc.kind === 'delete' || tc.kind === 'move' ? 'file' : 'other';
  const command = commandOf(tc);
  // A question from one of Pi's extensions (a select or confirm dialog) says it all in its title; its raw input is only the dialog's plumbing.
  const dialog = ['select', 'confirm', 'input', 'editor'].includes(str(tc.rawInput?.method));
  const changes = kind === 'file' ? diffs.map((d) => `${d.path}\n${d.diff}`).join('\n') : '';
  const read = tc.kind === 'read' ? filesOf(tc).join('\n') : '';
  const detail = command || changes || text || read || (dialog ? str(tc.rawInput.message) : tc.rawInput ? JSON.stringify(tc.rawInput, null, 2) : '');
  const say = (str(tc.rawInput?.description) || str(tc.rawInput?.toolSummary)).trim().slice(0, 300);
  return { kind, title: titleOf(tc, command), detail: detail.slice(0, 4000), ...(say ? { say } : {}) };
}

/** A card's title. Antigravity CLI titles a command with the command itself (which the card shows), and a file's step "File notes.txt", whatever it does with it. */
function titleOf(tc: Json, command: string): string {
  const named = str(tc.title) || 'The agent asks to go ahead';
  if (command && named === command) return 'Run a command';
  const file = /^File (.+)$/s.exec(named)?.[1];
  if (file && tc.kind === 'read') return 'Read a file';
  if (file && tc.kind === 'edit') return `Change ${file}`;
  return file && tc.kind === 'delete' ? `Delete ${file}` : named;
}
