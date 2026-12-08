// Where each program can enforce a rule, and how:
//   Claude Code   a PreToolUse hook on every tool, which asks Hydor (claude.ts): Block refuses, Ask holds the call while
//                 a card asks you, Allow lets it through without Claude Code's own prompt. Settings that turn hooks off
//                 leave Hydor only the steps Claude Code asks you about.
//   Codex         a PreToolUse hook where its version has hooks (codex.ts), which Codex trusts for Hydor's command alone;
//                 else only its approval requests (the steps that leave its sandbox; in Full access, none).
//   Custom        its own check before each tool (server/agent/main.ts), from Hydor's verdict.
//   ACP agents    their permission requests: only the steps they ask about.
//   Hydor's own tools and connected apps: checked on their way through Hydor, for every program (the tools' server,
//                 the relay and bridge, which hold an Ask in the Outbox).
// What a program cannot enforce in a session's mode shows as Not enforced here, with why.
import type { Agent } from '../../shared/types.ts';
import type { Rule, RuleCall, RuleReach, RuleTarget, RuleVerdict } from '../../shared/rules.ts';

/** The rules' verdict for a session's steps, as its adapter asks for it (set when the session manager attaches it). */
export interface RulesCheck {
  /** `via`: the program, for the session's line; `quiet`: no line (a card read again after a restart). */
  check(calls: RuleCall[], o: { via: string; quiet?: boolean }): RuleVerdict;
}

/** Calls as an approval card keeps them (for the offer, which reads only their kind): no tool inputs, a command cut short. */
export const slimCalls = (calls: RuleCall[]): RuleCall[] =>
  calls.slice(0, 8).map((c) => (c.kind === 'tool' ? { ...c, args: {} } : c.kind === 'command' ? { ...c, command: c.command.slice(0, 4000) } : c));

export type Program = 'claude' | 'codex' | 'custom' | 'acp';

export interface SessionProgram {
  program: Program;
  /** The ACP agent's name (Grok Build, Antigravity CLI). */
  name?: string;
  mode?: string;
  /** Whether its process is running now, with the hook state it started with. */
  hook?: boolean;
  /** Why the hook is not there. */
  hookWhy?: string;
}

/** The hook each running session started with, by its key. */
const hooks = new Map<string, { on: boolean; why?: string }>();

export function setHook(key: string, on: boolean, why?: string) {
  hooks.set(key, { on, ...(why ? { why } : {}) });
  if (hooks.size > 2000) hooks.delete(hooks.keys().next().value!);
}

export const hookOf = (key: string) => hooks.get(key);

/** Whether the last Codex that started could take Hydor's hook (null until one has). */
let codexHooks: boolean | null = null;
export const setCodexHooks = (on: boolean) => void (codexHooks = on);
export const codexHooksKnown = () => codexHooks;

/** The program a session runs as. */
export function programOf(agent: Agent, acpAgent?: string): Program {
  if (agent === 'claude') return 'claude';
  if (agent === 'codex') return 'codex';
  return acpAgent === 'console' || !acpAgent ? 'custom' : 'acp';
}

export const programName = (p: SessionProgram) => (p.program === 'claude' ? 'Claude Code' : p.program === 'codex' ? 'Codex' : p.program === 'custom' ? 'Custom' : (p.name ?? 'This agent'));

/** Whether a program can enforce one target, and why not. `checked`: a tool server whose calls pass through Hydor. */
export function targetReach(t: RuleTarget, p: SessionProgram, checked: (app: string) => boolean): RuleReach {
  if (t.kind === 'tool' && t.app && t.app !== '*' && checked(t.app)) return { enforced: true };
  const name = programName(p);
  switch (p.program) {
    case 'custom':
      return { enforced: true };
    case 'claude':
      if (p.hook !== false) return { enforced: true };
      return {
        enforced: false,
        why: `${p.hookWhy ?? 'Claude Code’s settings here turn hooks off'}, so Hydor checks only the steps Claude Code asks you about${p.mode === 'bypassPermissions' ? ', and in Bypass it asks about none' : ''}.`,
      };
    case 'codex':
      if (p.hook !== false) return { enforced: true };
      return {
        enforced: false,
        why: `${p.hookWhy ?? 'This Codex cannot let Hydor check each step first'}, so Hydor sees only the steps it asks you about: those that leave its sandbox${p.mode === 'full' ? ' (in Full access, none)' : ''}.`,
      };
    case 'acp':
      return { enforced: false, why: `${name} lets Hydor check only the steps it asks you about first; it may take others without asking.` };
  }
}

/** Whether a program can enforce a whole rule (all its targets), and why not. */
export function ruleReach(r: Pick<Rule, 'targets'>, p: SessionProgram, checked: (app: string) => boolean): RuleReach {
  for (const t of r.targets) {
    const x = targetReach(t, p, checked);
    if (!x.enforced) return x;
  }
  return { enforced: true };
}

/** For tests. */
export const _resetEnforce = () => {
  hooks.clear();
  codexHooks = null;
};
