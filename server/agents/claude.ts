// Live Claude Code session over the stream-json protocol:
//   claude --input-format stream-json --output-format stream-json --permission-prompt-tool stdio ...
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { ApprovalRequest, ModelOption, TimelineItem, ToolItem } from '../../shared/types.ts';
import { config } from '../config.ts';
import { claudeModelPaused, claudeSubscriptionRefused, describeClaudeTool, questionsFrom } from '../history/claude.ts';
import { firstLine, snippetDiff, stripWrappers, wholeFileDiff } from '../history/common.ts';
import type { Runner, RunSpec } from '../runner/client.ts';
import { approvalTitleFor, LiveAdapter, type ApprovalAnswer, type ImageInput, type LiveConfig, type ModelCall } from './live.ts';
import { splitHandoff } from '../handoff.ts';
import type { GivenAdditions } from '../features/types.ts';
import { PAGE_SERVER, runOf } from '../mcp.ts';
import { wikiHookToken } from '../wiki/session/hook-auth.ts';
import { memoryHookToken } from '../memory/hook-auth.ts';
import { awareHookToken } from '../aware/hook-auth.ts';
import { JsonFields } from '../pages/drafts.ts';
import { signedOutText } from '../signin.ts';
import { claudeCalls } from '../rules/calls.ts';
import { slimCalls } from '../rules/enforce.ts';
import { claudeRulesHook, rulesHookToken } from '../rules/hook.ts';
import { blockedText } from '../rules/text.ts';

type Json = Record<string, any>;

/** How long one of the app's own tools may go unstarted after the model asked for it before it shows as waiting its turn. */
const QUEUE_AFTER_MS = 1500;
const SUBSCRIPTION_ERROR = "Claude Code couldn't use this account's subscription.";
/** The app's tools that save a page, a deck, a document, a spreadsheet or a LaTeX document, given its id to save it again
 * (named naget-agent or agent-console in sessions started before the renames). */
const SAVES_PAGE = new RegExp(`^mcp__(?:${PAGE_SERVER}|naget-agent|agent-console)__save_(?:page|slides|doc|sheet|latex)$`);

export interface ClaudeOpts {
  cwd: string;
  /** Resume this session; otherwise a new one is created with `sessionId`. */
  resume?: boolean;
  sessionId: string;
  /** Start `sessionId` as a copy of that session, or of that transcript file (up to the entry `forkAt`, when given). */
  forkFrom?: string;
  forkAt?: string;
  model?: string;
  effort?: string;
  mode?: string;
  /** This app's MCP address for the session (show_html, web_search…). */
  pageServer?: string;
  /** What the app's capabilities add: instructions, MCP servers (server/features). */
  add?: GivenAdditions;
  /** On an added account: the user's own MCP servers, as Claude Code's settings have them (accounts.ts ownMcpServers). */
  ownMcp?: Record<string, unknown>;
  /** The run this process is: its files of MCP servers and instructions are its own (mcpRunFiles). */
  runId?: string;
}

export const CLAUDE_MODES = [
  { value: 'default', label: 'Ask', description: 'Ask before edits and commands that are not allowed in settings' },
  { value: 'acceptEdits', label: 'Accept edits', description: 'Edit files freely, ask before other commands' },
  { value: 'auto', label: 'Auto', description: 'A safety classifier approves routine actions and asks about risky ones' },
  { value: 'plan', label: 'Plan', description: 'Read and plan only; propose a plan for approval' },
  { value: 'bypassPermissions', label: 'Bypass', description: 'Never ask (full access)' },
];

/**
 * The files a run's process reads at its start: its MCP servers (their addresses carry the run's own token) and, on
 * Windows, its instructions. Named by the run, never by the session: a second run of one session (two starts at once)
 * rewriting the first's file gave the first process the second's token, and once the app followed only one of them,
 * the other's tools answered "No session runs with that address" for good.
 */
export function mcpRunFiles(name: string): { config: string; instructions: string } {
  const base = path.join(config.dataDir, 'mcp', name.replace(/[^\w-]/g, ''));
  return { config: `${base}.json`, instructions: `${base}-instructions.md` };
}

/** Removes a run's files once its process is gone. */
export function removeMcpRunFiles(runId: string) {
  const f = mcpRunFiles(runId);
  for (const p of [f.config, f.instructions]) fs.rmSync(p, { force: true });
}

/** The MCP servers for a session's run, written where only this user can read them; returns the path. */
function mcpConfigFile(name: string, cfg: object): string {
  fs.mkdirSync(path.join(config.dataDir, 'mcp'), { recursive: true, mode: 0o700 });
  const file = mcpRunFiles(name).config;
  fs.writeFileSync(file, JSON.stringify(cfg), { mode: 0o600 });
  return file;
}

/**
 * Claude Code resumes a session from its last compaction on, so a reply from before a compaction is not there
 * to fork from ("No message found with message.uuid of"). When the entry `at` comes before one, this writes the
 * transcript as it was just before that compaction to a new file in `dir` and returns its path: Claude Code
 * resumes from a transcript's path as well as from a session's id. Null when `at` needs no copy, or is not there.
 */
export function precompactCopy(transcript: string, at: string, dir: string): string | null {
  let buf: Buffer;
  try {
    buf = fs.readFileSync(transcript);
  } catch {
    return null;
  }
  // Lines split on the newline byte, which UTF-8 never uses inside a character: the cut is a byte offset.
  const lineOf = (i: number): [number, number] => {
    const end = buf.indexOf(0x0a, i);
    return [buf.lastIndexOf(0x0a, i) + 1, end < 0 ? buf.length : end];
  };
  const entry = ([s, e]: [number, number]): Record<string, unknown> | null => {
    try {
      return JSON.parse(buf.toString('utf8', s, e));
    } catch {
      return null;
    }
  };
  const find = (needle: string, from: number, is: (e: Record<string, unknown>) => boolean): [number, number] | null => {
    const n = Buffer.from(needle);
    for (let i = buf.indexOf(n, from); i >= 0; ) {
      const line = lineOf(i);
      const e = entry(line);
      if (e && is(e)) return line;
      i = buf.indexOf(n, line[1]);
    }
    return null;
  };
  const target = find(`"uuid":"${at}"`, 0, (e) => e.uuid === at);
  const boundary = target && find('"compact_boundary"', target[1], (e) => e.type === 'system' && e.subtype === 'compact_boundary');
  if (!boundary) return null;
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  // A copy left behind by a start that never finished.
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    try {
      if (Date.now() - fs.statSync(p).mtimeMs > 3_600_000) fs.rmSync(p, { force: true });
    } catch {}
  }
  const file = path.join(dir, `${crypto.randomUUID()}.jsonl`);
  fs.writeFileSync(file, buf.subarray(0, boundary[0]), { mode: 0o600 });
  return file;
}

/** How long a call to the app's own tools (and the capabilities' servers) may take: ten minutes, as for Codex. */
const TOOL_TIMEOUT_MS = 600_000;

/** Do not register a second compaction hook when existing settings or plugins may already capture it. */
export function claudeWikiHooksMayOverlap(o: ClaudeOpts, env: Record<string, string>): boolean {
  if (o.add?.args?.some((arg) => /^(?:--plugin-dir|--plugin-url)(?:=|$)/.test(arg)) || settingsOf(o.add?.args ?? []).bad) return true;
  const base = env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  const files = [path.join(base, 'settings.json'), path.join(o.cwd, '.claude', 'settings.json'), path.join(o.cwd, '.claude', 'settings.local.json')];
  for (const file of files) {
    try {
      if (!fs.existsSync(file)) continue;
      const settings = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (settings.disableAllHooks || settings.allowManagedHooksOnly) return true;
      if (Object.values(settings.enabledPlugins ?? {}).some((enabled) => enabled === true)) return true;
      if (['PreCompact', 'PostCompact'].some((name) => Array.isArray(settings.hooks?.[name]) && settings.hooks[name].length > 0)) return true;
    } catch { return true; }
  }
  return false;
}

/**
 * Another capability's own --settings among its arguments (a project's skill switches), taken out so it can be merged
 * with the app's hooks into one: Claude Code keeps a single --settings. `bad`: one that does not read as JSON, which is
 * then passed on as it was and no hooks are added beside it.
 */
export function settingsOf(args: string[]): { settings: Record<string, unknown>; rest: string[]; bad: boolean } {
  const rest: string[] = [];
  let settings: Record<string, unknown> = {};
  let bad = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const inline = a.startsWith('--settings=') ? a.slice('--settings='.length) : null;
    const value = a === '--settings' ? args[i + 1] : inline;
    if (value == null) {
      rest.push(a);
      continue;
    }
    if (a === '--settings') i++;
    try {
      const v = JSON.parse(value);
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not an object');
      settings = { ...settings, ...v };
    } catch {
      bad = true;
      rest.push('--settings', value);
    }
  }
  return { settings, rest, bad };
}

/** Whether the user's settings turn hooks off (disableAllHooks), or allow only managed ones (allowManagedHooksOnly). */
export function claudeHooksOff(o: ClaudeOpts, env: Record<string, string>): boolean {
  // Another capability's --settings is merged with the app's hooks (settingsOf), unless it does not read as JSON.
  if (settingsOf(o.add?.args ?? []).bad) return true;
  const base = env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  for (const file of [path.join(base, 'settings.json'), path.join(o.cwd, '.claude', 'settings.json'), path.join(o.cwd, '.claude', 'settings.local.json')]) {
    try {
      if (!fs.existsSync(file)) continue;
      const settings = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (settings.disableAllHooks || settings.allowManagedHooksOnly) return true;
    } catch {
      return true;
    }
  }
  return false;
}

/**
 * Memory's hook after Claude Code reads or changes a file: it sends the file's path (never its content) to the app,
 * which answers with the notes about that file and its area not given yet, and prints the answer for Claude Code to
 * add to what the tool returned. Its bearer is inherited at runtime, never written in settings. Gives up after 5 s.
 */
const MEMORY_HOOK_SCRIPT = `let b='';process.stdin.setEncoding('utf8');process.stdin.on('data',x=>{if(b.length<1048576)b+=x});process.stdin.on('end',async()=>{try{const v=JSON.parse(b);const i=v.tool_input||{};const f=typeof i.file_path==='string'?i.file_path:typeof i.notebook_path==='string'?i.notebook_path:'';if(!f)return;const r=await fetch(process.argv[1],{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+process.env.HYDOR_MEMORY_HOOK_TOKEN},body:JSON.stringify({session_id:v.session_id,tool_name:v.tool_name,file_path:f}),signal:AbortSignal.timeout(5000)});if(r.ok)process.stdout.write(await r.text())}catch{}});`;
/** The tools whose files memory hears of. */
const MEMORY_HOOK_TOOLS = 'Read|Edit|MultiEdit|Write|NotebookEdit';

/**
 * Memory's hook before Claude Code runs a command or calls an MCP tool (server/memory/triggers.ts): it sends the tool's
 * name, the command (Bash) and the folder, and prints the app's answer: the rule notes whose triggers fire on it, added to
 * what the tool returns, or for a rule the user said as never or always, a refusal of the call, once. Its bearer is the
 * same as the file hook's, inherited at runtime. Gives up after 4 s: the call then goes on as it was. It uses the http module,
 * not fetch: Node's fetch takes about 30 ms to load, on every command.
 */
const MEMORY_ACT_SCRIPT = `let b='';process.stdin.setEncoding('utf8');process.stdin.on('data',x=>{if(b.length<1048576)b+=x});process.stdin.on('end',()=>{try{const v=JSON.parse(b);const n=typeof v.tool_name==='string'?v.tool_name:'';if(!n)return;const i=v.tool_input||{};const u=new URL(process.argv[1]);const d=JSON.stringify({session_id:v.session_id,tool_name:n,command:n==='Bash'&&typeof i.command==='string'?i.command.slice(0,20000):undefined,cwd:typeof v.cwd==='string'?v.cwd:undefined});setTimeout(()=>process.exit(0),4500).unref();const q=require('http').request({host:u.hostname,port:u.port,path:u.pathname,method:'POST',timeout:4000,headers:{'content-type':'application/json','content-length':Buffer.byteLength(d),authorization:'Bearer '+process.env.HYDOR_MEMORY_HOOK_TOKEN}},r=>{let o='';r.setEncoding('utf8');r.on('data',x=>o+=x);r.on('end',()=>{if(r.statusCode===200)process.stdout.write(o)})});q.on('error',()=>{});q.on('timeout',()=>q.destroy());q.end(d)}catch{}});`;
/** The calls whose rules memory hears of: shell commands and the MCP tools. */
const MEMORY_ACT_TOOLS = 'Bash|mcp__.+';

/**
 * The hook before Claude Code edits or writes a file (server/aware): it sends the file's path (never its content) and prints
 * the app's answer, a warning when another of the person's sessions at work changed that file and has not committed it,
 * added to the call as context (never a refusal). Its bearer is inherited at runtime. Gives up after 4 s: the edit then
 * goes on as it was. The http module, not fetch, which takes about 30 ms to load.
 */
const AWARE_EDIT_SCRIPT = `let b='';process.stdin.setEncoding('utf8');process.stdin.on('data',x=>{if(b.length<4194304)b+=x});process.stdin.on('end',()=>{try{const v=JSON.parse(b);const i=v.tool_input||{};const f=typeof i.file_path==='string'?i.file_path:typeof i.notebook_path==='string'?i.notebook_path:'';if(!f)return;const u=new URL(process.argv[1]);const d=JSON.stringify({session_id:v.session_id,file_path:f,cwd:typeof v.cwd==='string'?v.cwd:undefined});setTimeout(()=>process.exit(0),4500).unref();const q=require('http').request({host:u.hostname,port:u.port,path:u.pathname,method:'POST',timeout:4000,headers:{'content-type':'application/json','content-length':Buffer.byteLength(d),authorization:'Bearer '+process.env.HYDOR_AWARE_HOOK_TOKEN}},r=>{let o='';r.setEncoding('utf8');r.on('data',x=>o+=x);r.on('end',()=>{if(r.statusCode===200)process.stdout.write(o)})});q.on('error',()=>{});q.on('timeout',()=>q.destroy());q.end(d)}catch{}});`;
/** The tools whose files the edit check hears of: those that change a file. */
const AWARE_EDIT_TOOLS = 'Edit|MultiEdit|Write|NotebookEdit';

/**
 * Memory's hook when Claude Code is about to stop (server/memory/end.ts): it sends the stop's own fields (`stop_hook_active`,
 * the last thing the agent said, the folder) and prints the app's answer: nothing, or a refusal to stop once with the rules
 * the turn left open (`{"decision":"block","reason":…}`). The same bearer as the other memory hooks, inherited at runtime.
 * It answers within 5 s (the hook's limit is 8): a stop is never held up longer, and goes on as it was if the app does not answer.
 */
const MEMORY_END_SCRIPT = `let b='';process.stdin.setEncoding('utf8');process.stdin.on('data',x=>{if(b.length<1048576)b+=x});process.stdin.on('end',()=>{try{const v=JSON.parse(b);if(v.stop_hook_active===true)return;const u=new URL(process.argv[1]);const d=JSON.stringify({session_id:v.session_id,stop_hook_active:false,cwd:typeof v.cwd==='string'?v.cwd:undefined,last_assistant_message:typeof v.last_assistant_message==='string'?v.last_assistant_message.slice(-20000):undefined});setTimeout(()=>process.exit(0),5000).unref();const q=require('http').request({host:u.hostname,port:u.port,path:u.pathname,method:'POST',timeout:5000,headers:{'content-type':'application/json','content-length':Buffer.byteLength(d),authorization:'Bearer '+process.env.HYDOR_MEMORY_HOOK_TOKEN}},r=>{let o='';r.setEncoding('utf8');r.on('data',x=>o+=x);r.on('end',()=>{if(r.statusCode===200)process.stdout.write(o)})});q.on('error',()=>{});q.on('timeout',()=>q.destroy());q.end(d)}catch{}});`;

// A synchronous command hook sends only bounded fields; its bearer is inherited at runtime, never written in settings.
const WIKI_HOOK_SCRIPT = `let b='';process.stdin.setEncoding('utf8');process.stdin.on('data',x=>{if(b.length<1048576)b+=x});process.stdin.on('end',async()=>{try{const v=JSON.parse(b);if(v.trigger!=='auto'||!['PreCompact','PostCompact'].includes(v.hook_event_name))return;const body={session_id:v.session_id,hook_event_name:v.hook_event_name,trigger:v.trigger,...(typeof v.compact_summary==='string'?{compact_summary:v.compact_summary.slice(0,12000)}:{})};await fetch(process.argv[1],{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+process.env.HYDOR_WIKI_HOOK_TOKEN},body:JSON.stringify(body),signal:AbortSignal.timeout(18000)})}catch{}});`;

export function claudeSpec(o: ClaudeOpts, env: Record<string, string>): RunSpec {
  const args = [
    '--output-format',
    'stream-json',
    '--verbose',
    '--input-format',
    'stream-json',
    '--include-partial-messages',
    '--permission-prompt-tool',
    'stdio',
    '--replay-user-messages',
    '--allow-dangerously-skip-permissions',
  ];
  if (o.forkFrom) args.push('--resume', o.forkFrom, '--fork-session', '--session-id', o.sessionId, ...(o.forkAt ? ['--resume-session-at', o.forkAt] : []));
  else if (o.resume) args.push('--resume', o.sessionId);
  else args.push('--session-id', o.sessionId);
  if (o.model) args.push('--model', o.model);
  if (o.effort) args.push('--effort', o.effort);
  if (o.mode) args.push('--permission-mode', o.mode);
  // The app's hooks, in one --settings: each kind keeps its own conditions.
  const hooks: Record<string, unknown[]> = {};
  const runId = o.pageServer ? runOf(new URL(o.pageServer).pathname.split('/').pop() ?? '') : null;
  // Auto-only avoids duplicating Hydor's existing manual compaction checkpoint.
  if (env.HYDOR_WIKI_AUTO_HOOKS === '1' && runId && !claudeWikiHooksMayOverlap(o, env)) {
    env = { ...env, HYDOR_WIKI_HOOK_TOKEN: wikiHookToken(runId) };
    const hook = { type: 'command', command: process.execPath, args: ['-e', WIKI_HOOK_SCRIPT, `http://127.0.0.1:${config.port}/agent/claude/wiki-event`], timeout: 20 };
    hooks.PreCompact = [{ matcher: 'auto', hooks: [hook] }];
    hooks.PostCompact = [{ matcher: 'auto', hooks: [hook] }];
  }
  // Memory's notes about the files Claude Code reads and changes, as it does, and its rules about the commands and tools it
  // is about to use (memory on for the session: index.ts).
  if (env.HYDOR_MEMORY_HOOKS === '1' && runId && !claudeHooksOff(o, env)) {
    env = { ...env, HYDOR_MEMORY_HOOK_TOKEN: memoryHookToken(runId) };
    const hook = { type: 'command', command: process.execPath, args: ['-e', MEMORY_HOOK_SCRIPT, `http://127.0.0.1:${config.port}/agent/claude/memory-touch`], timeout: 6 };
    hooks.PostToolUse = [{ matcher: MEMORY_HOOK_TOOLS, hooks: [hook] }];
    // And the rules about the command or tool it is about to use (memory_triggers).
    const act = { type: 'command', command: process.execPath, args: ['-e', MEMORY_ACT_SCRIPT, `http://127.0.0.1:${config.port}/agent/claude/memory-act`], timeout: 5 };
    hooks.PreToolUse = [{ matcher: MEMORY_ACT_TOOLS, hooks: [act] }];
    // And what a rule asks before the turn is done (end items): checked when it is about to stop, never for a Hydor subagent (index.ts).
    if (env.HYDOR_MEMORY_END_HOOK === '1') {
      const end = { type: 'command', command: process.execPath, args: ['-e', MEMORY_END_SCRIPT, `http://127.0.0.1:${config.port}/agent/claude/memory-end`], timeout: 8 };
      hooks.Stop = [{ hooks: [end] }];
    }
  }
  // Another session's uncommitted changes to a file Claude Code is about to change (server/aware): a warning with the call.
  if (env.HYDOR_AWARE_HOOKS === '1' && runId && !claudeHooksOff(o, env)) {
    env = { ...env, HYDOR_AWARE_HOOK_TOKEN: awareHookToken(runId) };
    const hook = { type: 'command', command: process.execPath, args: ['-e', AWARE_EDIT_SCRIPT, `http://127.0.0.1:${config.port}/agent/claude/aware-edit`], timeout: 5 };
    hooks.PreToolUse = [...(hooks.PreToolUse ?? []), { matcher: AWARE_EDIT_TOOLS, hooks: [hook] }];
  }
  // The person's rules (server/rules): every step is checked before it runs, and an Ask is held while a card asks them.
  // Hooks turned off in the user's settings leave Hydor only the steps Claude Code asks about (the session says so).
  if (env.HYDOR_RULES_HOOKS === '1' && runId && !claudeHooksOff(o, env)) {
    env = { ...env, HYDOR_RULES_HOOK_TOKEN: rulesHookToken(runId) };
    hooks.PreToolUse = [...(hooks.PreToolUse ?? []), claudeRulesHook()];
  }
  const extra = settingsOf(o.add?.args ?? []);
  const settings: Record<string, unknown> = { ...extra.settings };
  if (Object.keys(hooks).length) {
    const theirs = (settings.hooks && typeof settings.hooks === 'object' ? settings.hooks : {}) as Record<string, unknown[]>;
    const merged: Record<string, unknown[]> = { ...theirs };
    for (const [event, list] of Object.entries(hooks)) merged[event] = [...(Array.isArray(theirs[event]) ? theirs[event] : []), ...list];
    settings.hooks = merged;
  }
  if (Object.keys(settings).length) args.push('--settings', JSON.stringify(settings));
  // The app's own server (and the capabilities' servers) join the user's MCP servers. The app's tools
  // need no approval here: those that need the user's say ask in the conversation themselves.
  // Their tools may take minutes (a video model at work, a form waiting for the user): over HTTP, Claude Code
  // gives up on a call after 60 seconds unless the server's entry says how long to wait, as Codex's does.
  const servers: Record<string, unknown> = o.add?.strictMcp ? {} : { ...o.ownMcp };
  for (const [name, d] of Object.entries(o.add?.mcpServers ?? {})) servers[name] = { ...(d.type === 'http' ? { type: 'http', url: d.url, ...(d.headers ? { headers: d.headers } : {}) } : { type: 'stdio', command: d.command, args: d.args ?? [], env: d.env ?? {} }), timeout: TOOL_TIMEOUT_MS };
  if (o.pageServer) servers[PAGE_SERVER] = { type: 'http', url: o.pageServer, timeout: TOOL_TIMEOUT_MS };
  // In a file only this user can read, not on the command line: its addresses carry the run's token.
  if (Object.keys(servers).length) args.push('--mcp-config', mcpConfigFile(o.runId ?? o.sessionId, { mcpServers: servers }));
  // The page server's tools, and a connected account's tools on Ask first (Hydor holds their calls for your OK
  // in the Outbox, so Claude Code asking first as well would only ask twice).
  const allowed = [...(o.pageServer ? [`mcp__${PAGE_SERVER}`] : []), ...(o.add?.allowedTools ?? [])];
  if (allowed.length) args.push('--allowedTools', allowed.join(','));
  if (o.add?.instructions.length) {
    const text = o.add.instructions.join('\n\n');
    // Windows takes command lines of 32,767 characters at most: there the instructions go in a file of their own.
    if (process.platform === 'win32') {
      fs.mkdirSync(path.join(config.dataDir, 'mcp'), { recursive: true, mode: 0o700 });
      const file = mcpRunFiles(o.runId ?? o.sessionId).instructions;
      fs.writeFileSync(file, text, { mode: 0o600 });
      args.push('--append-system-prompt-file', file);
    } else args.push('--append-system-prompt', text);
  }
  if (extra.rest.length) args.push(...extra.rest);
  // An assistant's limits: tools switched off, and none of the user's own MCP servers.
  if (o.add?.disallowedTools?.length) args.push('--disallowedTools', o.add.disallowedTools.join(','));
  if (o.add?.strictMcp) args.push('--strict-mcp-config');
  // Only these built-in tools (none, for a browser-only session): a list to keep, so a tool a later version adds stays off.
  if (o.add?.builtinTools) args.push('--tools', o.add.builtinTools.join(','));
  return { cmd: config.claudeBin, args, cwd: o.cwd, env };
}

export function claudeModels(init: Json | undefined): ModelOption[] {
  const list: Json[] = Array.isArray(init?.models) ? init.models : [];
  return list.map((m) => ({
    value: String(m.value),
    label: String(m.displayName ?? m.value),
    resolved: m.resolvedModel ? String(m.resolvedModel) : undefined,
    description: m.description,
    efforts: Array.isArray(m.supportedEffortLevels) ? m.supportedEffortLevels : [],
    isDefault: m.value === 'default',
  }));
}

/**
 * A turn or background subagent failure that the plan's usage limit caused, as Claude Code phrases it:
 * "You've hit your 5-hour limit · resets 4:20am (UTC)", "You've reached your weekly limit", "You're out of extra usage".
 */
const LIMIT_FAILURE = /\b(?:hit|reached) your\b.{0,40}?\blimit\b|\busage limit\b|\bout of (?:extra )?usage\b/i;

/** Readable reasons for a turn that stopped early. */
const RESULT_ERRORS: Record<string, string> = {
  error_max_turns: 'Stopped: the turn limit was reached',
  error_max_budget_usd: 'Stopped: the budget limit was reached',
};

/**
 * What a local command printed (`/model`, as the app's own model switch runs it), which Claude Code echoes
 * as a user message: the command is over by then and no turn follows it, so it does not start one.
 */
export function localCommandOutput(content: unknown): boolean {
  const text = typeof content === 'string' ? content : Array.isArray(content) && content.length && content.every((b: Json) => b?.type === 'text') ? content.map((b: Json) => b.text).join('') : null;
  return text !== null && /^\s*<local-command-(?:stdout|stderr)>[\s\S]*<\/local-command-(?:stdout|stderr)>\s*$/.test(text);
}

export class ClaudeLive extends LiveAdapter {
  readonly agent = 'claude' as const;
  init?: Json;
  private nonce = crypto.randomBytes(3).toString('hex');
  private seq = 0;
  private pending = new Map<string, { resolve: (v: Json) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }>();
  private raw = new Map<string, Json>();
  /** The session's folder, where the rules read its steps' paths from. */
  private cwd: string;
  protected override readonly writesInOrder = true;
  private msgId: string | null = null;
  /** The message `msgId` is still being written: one that begins, or a new prompt, while it is means it was cut off. */
  private writing = false;
  private genStart = 0;
  private genOut = 0;
  private blocks = new Map<number, string>();
  private toolJson = new Map<string, string>();
  private toolNames = new Map<string, string>();
  /** A call saving a page again, while the model writes it: the page's id, read as soon as it comes (SAVES_PAGE). */
  private savedIds = new Map<string, JsonFields>();
  /** When the model finished asking for each of the app's own tools (by step id), until its result is in. */
  private askedAt = new Map<string, number>();
  /** The same steps' timers: when one runs out with the step not started, it shows as waiting its turn. */
  private queueTimers = new Map<string, NodeJS.Timeout>();
  /** When each of them really started, for those that began later than they were asked for. */
  private startedAt = new Map<string, number>();
  /** This process sent a call of the app's own tool with its step id (Claude Code 2.x does); one without it, and none is marked waiting. */
  private callIds: 'unknown' | 'sent' | 'missing' = 'unknown';
  /** How long a step may stay unstarted before it shows as waiting (ms): steps that start at once never flash it. */
  queueAfterMs = QUEUE_AFTER_MS;
  /** Tasks the CLI's list of background tasks has named: only these end by leaving it (a foreground subagent is never on it). */
  private listed = new Set<string>();
  /**
   * This process says what becomes of each message it is sent (command_lifecycle: queued, started, completed, cancelled),
   * as Claude Code does since 2.1.33x: what joins a turn is then known to have been taken in, and can be taken back.
   */
  private tellsMessages = false;
  /** Messages it said it holds and has not taken in (ones a person sent too). */
  private holds = new Set<string>();

  constructor(runner: Runner, opts: ClaudeOpts) {
    super(runner);
    this.cwd = opts.cwd;
    this.sessionId = opts.sessionId;
    this.state.model = opts.model;
    this.state.effort = opts.effort;
    this.state.mode = opts.mode;
    runner.on('line', (line: string, replay: boolean) => this.onLine(line, replay));
  }

  /** First contact with a freshly started CLI. */
  async initialize(): Promise<void> {
    const res = await this.control({ subtype: 'initialize', perTaskStopAffordance: true }, 60_000);
    this.onInit(res);
  }

  private onInit(res: Json) {
    this.init = res;
    if (res.current_permission_mode && !this.state.mode) this.state.mode = res.current_permission_mode;
    if (this.state.status === 'starting') this.state.status = 'idle';
    this.changed();
  }

  /** Puts files back as they were before a message (Claude Code's own file checkpoints). */
  async rewindFiles(userMessageId: string, dryRun = false): Promise<Json> {
    return this.control({ subtype: 'rewind_files', user_message_id: userMessageId, dry_run: dryRun }, 120_000);
  }

  private control(request: Json, timeoutMs = 30_000): Promise<Json> {
    const id = `wa-${this.nonce}-${++this.seq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${request.subtype} timed out`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.runner.writeLine({ type: 'control_request', request_id: id, request });
    });
  }

  private onLine(line: string, replay: boolean) {
    // Partial-message deltas only matter live. But for whose they are: a message under way as the app restarts goes on
    // after it, and the transcript has its next parts under its id.
    const past = replay && line.startsWith('{"type":"stream_event"');
    if (past && !line.slice(0, 300).includes('"type":"message_start"')) return;
    let m: Json;
    try {
      m = JSON.parse(line);
    } catch {
      return;
    }
    if (past) {
      if (!m.parent_tool_use_id) this.msgId = m.event?.message?.id ?? null;
      return;
    }
    // An answer to the app's own request (a usage read, a rename) is not the agent at work. The app reads each account's
    // usage every few minutes through one of its running sessions, which kept that one in the sidebar's Active group,
    // on top of the list, and running for good (never idle long enough to be stopped).
    if (m.type !== 'control_response') this.touch();
    switch (m.type) {
      case 'control_response':
        this.onControlResponse(m.response ?? {});
        break;
      case 'control_request':
        this.onControlRequest(m, replay);
        break;
      case 'control_cancel_request':
        if (this.approvals.delete(m.request_id)) this.setWorking();
        break;
      case 'system':
        this.onSystem(m, replay);
        break;
      case 'stream_event':
        if (!m.parent_tool_use_id) this.onStream(m.event ?? {});
        break;
      case 'assistant':
        // "You've hit your session limit": the plan's usage ran out mid-turn.
        if (!m.parent_tool_use_id && m.error === 'rate_limit') {
          this.limitStopped = true;
          this.modelPaused = undefined;
          // "Fable 5.2 requires usage credits": the account's plan does not include the session's model, so the account is
          // passed over for it. Read again after a restart too, at the time it was said.
          if (m.api_error === 'model_requires_usage_credits' || m.api_error_code === 'credits_required') this.emit('modelrefused', Date.parse(m.timestamp) || Date.now());
          if (!replay) this.emit('limithit');
        }
        if (!replay) this.callFrom(m);
        if (!m.parent_tool_use_id) {
          // Asked for again without streaming: it comes whole, under an id of its own.
          if (m.message?.id && m.message.id !== this.msgId && m.message.model !== '<synthetic>') this.dropCut();
          if (claudeSubscriptionRefused(m)) {
            const content = m.message?.content;
            const message = Array.isArray(content) ? content.find((block) => block.type === 'text')?.text : undefined;
            this.subscriptionError = typeof message === 'string' && message.trim() ? message : SUBSCRIPTION_ERROR;
          }
          this.onAssistant(m);
        }
        break;
      case 'user':
        if (!m.parent_tool_use_id) this.onUser(m);
        // A subagent's step ran (or was refused): an approval it asked for is settled, read again after a restart too.
        else this.settle(m.message?.content);
        break;
      case 'result':
        this.onResult(m, replay);
        break;
      case 'command_lifecycle':
        this.onMessage(String(m.command_uuid ?? ''), m.state);
        break;
      case 'rate_limit_event':
        this.emit('ratelimit', m.rate_limit_info);
        break;
      case 'tool_progress':
        if (m.tool_use_id && !m.parent_tool_use_id) {
          this.patches.set(m.tool_use_id, { ...(this.patches.get(m.tool_use_id) ?? {}), durationMs: Math.round((m.elapsed_time_seconds ?? 0) * 1000) });
        }
        break;
    }
    this.emit('activity');
    this.changed();
  }

  /** What became of a message it was sent. */
  private onMessage(id: string, state: unknown) {
    this.tellsMessages = true;
    if (!id) return;
    if (state === 'queued') {
      if (!this.took(id)) this.holds.add(id);
      return;
    }
    this.holds.delete(id);
    if (state === 'started' || state === 'completed') this.tookIn(id);
    // Taken back (unjoin); one it had taken in is cancelled too, with the turn it was in.
    else if (state === 'cancelled') this.notTaken(id);
  }

  private onControlResponse(r: Json) {
    const id = r.request_id;
    const p = this.pending.get(id);
    const payload = r.response ?? {};
    // The init reply (ours or one replayed from before a restart) lists models and the account.
    if (r.subtype === 'success' && Array.isArray(payload.models) && Array.isArray(payload.commands)) {
      if (!p) this.onInit(payload);
    }
    if (!p) return;
    clearTimeout(p.timer);
    this.pending.delete(id);
    if (r.subtype === 'error') p.reject(new Error(String(r.error ?? 'request failed')));
    else p.resolve(payload);
  }

  private onControlRequest(m: Json, replay = false) {
    const r = m.request ?? {};
    const id = String(m.request_id);
    if (r.subtype === 'can_use_tool') {
      // The person's rules (server/rules), for a step Claude Code asks about: its hook has checked every step already,
      // so this matters where hooks are off. A Block refuses, an Allow lets it through (never in Plan), and an Ask
      // shows the card with its rule, which Bypass does not answer by itself.
      const tool = String(r.tool_name ?? '');
      const calls = this.rules && !ASKS_USER.has(tool) ? claudeCalls(tool, r.input ?? {}, this.cwd) : [];
      const v = calls.length ? this.rules!.check(calls, { via: 'Claude Code', quiet: replay }) : null;
      const reply = (response: Json) => this.runner.writeLine({ type: 'control_response', response: { subtype: 'success', request_id: id, response } });
      if (!replay && v?.action === 'block') return reply({ behavior: 'deny', message: blockedText(v) });
      if (!replay && v?.action === 'allow' && this.state.mode !== 'plan') return reply({ behavior: 'allow', updatedInput: r.input ?? {} });
      const asked = v?.action === 'ask' || v?.action === 'block';
      // Bypass never asks, yet Claude Code asks about a few steps in every mode (a removal whose target it cannot work
      // out, a command whose check did not finish…): the app allows them, as the user chose. Questions and plans still show.
      if (!replay && !asked && this.bypasses(r)) return reply({ behavior: 'allow', updatedInput: r.input ?? {} });
      this.raw.set(id, r);
      const card = buildApproval(id, r);
      if (calls.length) card.calls = slimCalls(calls);
      if (asked && v?.rule) card.rule = { ...v.rule, ...(v.unsure ? { unsure: true } : {}) };
      this.approvals.set(id, card);
      this.state.status = 'waiting';
      // Read again after a restart, it may have been answered before: the lines after it say so (its step's result, a
      // cancel, the turn's end), and they are all read at once. One still open after them is answered then.
      if (replay && !asked && this.bypasses(r)) {
        setImmediate(() => {
          if (this.approvals.has(id) && this.bypasses(r)) this.answer(id, { decision: 'allow' }).catch(() => {});
        });
      }
      return;
    }
    if (r.subtype === 'request_user_dialog') return; // never declared, never answered
    this.runner.writeLine({
      type: 'control_response',
      response: { subtype: 'error', request_id: id, error: `${r.subtype} is not supported by this client` },
    });
  }

  /** In Bypass the app answers a permission request itself: all but a question for the user or a plan to approve. */
  private bypasses(r: Json): boolean {
    return this.state.mode === 'bypassPermissions' && !ASKS_USER.has(String(r.tool_name));
  }

  /** Whether an open approval card is already permitted after switching modes (Bypass, or Accept edits when Claude suggested it). */
  private allowsOnSwitch(r: Json, card?: ApprovalRequest): boolean {
    // A card a rule of the person's asks with waits for them in every mode.
    if (card?.rule) return false;
    if (this.bypasses(r)) return true;
    return (
      this.state.mode === 'acceptEdits' &&
      !ASKS_USER.has(String(r.tool_name)) &&
      Array.isArray(r.permission_suggestions) &&
      r.permission_suggestions.some((s: Json) => s?.type === 'setMode' && s.mode === 'acceptEdits')
    );
  }

  /** Lets open approval cards go ahead right away when a permission mode switch now allows them. */
  private reconsiderPending() {
    let settled = false;
    for (const [id, r] of [...this.raw.entries()]) {
      if (!this.approvals.has(id) || !this.allowsOnSwitch(r, this.approvals.get(id))) continue;
      this.runner.writeLine({ type: 'control_response', response: { subtype: 'success', request_id: id, response: { behavior: 'allow', updatedInput: r.input ?? {} } } });
      this.approvals.delete(id);
      this.raw.delete(id);
      settled = true;
    }
    if (settled) this.setWorking();
  }

  /** The steps among these results ran (or were refused): an approval any of them waited on is settled. */
  private settle(content: unknown) {
    if (!Array.isArray(content)) return;
    let settled = false;
    for (const b of content) {
      if (b?.type !== 'tool_result') continue;
      for (const [id, a] of this.approvals) {
        if (a.itemId !== b.tool_use_id) continue;
        this.approvals.delete(id);
        this.raw.delete(id);
        settled = true;
      }
    }
    if (settled && this.state.status === 'waiting') this.setWorking();
  }

  /** `replay`: re-read after a restart, so a task did not start now: the session's transcript tells when (SessionManager.dateTasks). */
  private onSystem(m: Json, replay: boolean) {
    switch (m.subtype) {
      case 'init':
        if (m.session_id && m.session_id !== this.sessionId) {
          this.sessionId = m.session_id;
          this.emit('identity');
        }
        if (m.model) this.state.model = m.model;
        if (m.permissionMode) this.state.mode = m.permissionMode;
        if (this.state.status === 'starting') this.state.status = 'idle';
        break;
      case 'status':
        if (m.permissionMode) this.state.mode = m.permissionMode;
        break;
      case 'session_state_changed':
        if (m.state === 'idle' && !this.approvals.size && this.state.status !== 'error') this.state.status = 'idle';
        else if (m.state === 'running') this.setWorking();
        else if (m.state === 'requires_action') this.state.status = 'waiting';
        break;
      case 'task_started':
        this.tasks.set(m.task_id, {
          id: m.task_id,
          description: m.description ?? m.task_id,
          kind: m.task_type ?? m.subagent_type,
          status: 'running',
          startedAt: replay ? undefined : Date.now(),
          toolUseId: m.tool_use_id,
        });
        this.limitTasks.delete(m.task_id);
        break;
      case 'task_updated': {
        const t = this.tasks.get(m.task_id);
        if (t && m.patch?.status) t.status = m.patch.status === 'killed' ? 'stopped' : m.patch.status;
        if (t && m.patch?.description) t.description = m.patch.description;
        if (m.patch?.status === 'running') this.limitTasks.delete(m.task_id);
        break;
      }
      case 'task_notification': {
        const t = this.tasks.get(m.task_id);
        if (t) t.status = m.status;
        // A subagent the plan's usage limit stopped: its work is kept, and a message continues it on an account with usage.
        if (m.status === 'failed' && LIMIT_FAILURE.test(String(m.summary ?? ''))) {
          this.limitTasks.set(m.task_id, t?.description ?? /"([^"]+)"/.exec(String(m.summary))?.[1] ?? m.task_id);
        } else this.limitTasks.delete(m.task_id);
        break;
      }
      case 'background_tasks_changed': {
        const running = new Set<string>((m.tasks ?? []).map((t: Json) => t.task_id));
        for (const t of m.tasks ?? []) {
          if (!this.tasks.has(t.task_id)) {
            this.tasks.set(t.task_id, { id: t.task_id, description: t.description, kind: t.task_type, status: 'running', startedAt: replay ? undefined : Date.now() });
          }
        }
        for (const id of running) this.listed.add(id);
        for (const t of this.tasks.values()) if (t.status === 'running' && this.listed.has(t.id) && !running.has(t.id)) t.status = 'completed';
        break;
      }
      case 'api_retry':
        this.overlayItems.set('retry', {
          kind: 'system',
          id: 'retry',
          seq: 0,
          ts: Date.now(),
          level: 'warn',
          text: `API error${m.error_status ? ` ${m.error_status}` : ''}, retrying (${m.attempt}/${m.max_retries})`,
        });
        break;
      case 'compact_boundary':
        this.overlayItems.delete('retry');
        break;
    }
  }

  /** Output decode speed for the reply that just finished streaming (tokens over its generation wall time). */
  private finishReply() {
    if (this.genStart && this.genOut > 0) {
      const sec = (Date.now() - this.genStart) / 1000;
      if (sec > 0.05) this.state.tokPerSec = Math.round(this.genOut / sec);
    }
    this.genStart = 0;
    this.genOut = 0;
  }

  private setWorking() {
    if (this.state.status === 'stopping') return;
    if (this.state.status === 'error') this.state.error = undefined;
    if (this.approvals.size) this.state.status = 'waiting';
    else {
      if (this.state.status !== 'working') this.state.turnStartedAt = this.state.turnStartedAt ?? Date.now();
      this.state.status = 'working';
    }
  }

  // ---- streaming overlay -------------------------------------------------

  /**
   * What a message that was cut off had written leaves the conversation: Claude Code asks for it again under a new id
   * (the connection broke), or the turn was stopped and another begins. The transcript has what it kept of it.
   */
  private dropCut() {
    if (!this.writing) return;
    this.writing = false;
    for (const id of this.blocks.values()) this.overlayItems.delete(id);
    this.blocks.clear();
  }

  private onStream(ev: Json) {
    switch (ev.type) {
      case 'message_start':
        this.dropCut();
        this.msgId = ev.message?.id ?? null;
        this.writing = true;
        this.blocks.clear();
        this.overlayItems.delete('retry');
        this.genStart = Date.now();
        this.genOut = 0;
        this.state.cacheAt = this.genStart; // this request refreshes the prompt cache
        this.setWorking();
        break;
      case 'message_delta': {
        const out = ev.usage?.output_tokens;
        if (typeof out === 'number') this.genOut = out;
        if (ev.delta?.stop_reason) this.finishReply();
        break;
      }
      case 'message_stop':
        this.writing = false;
        this.finishReply();
        break;
      case 'content_block_start': {
        const b = ev.content_block ?? {};
        const idx = Number(ev.index);
        const ts = Date.now();
        if (b.type === 'text' || b.type === 'thinking') {
          // Without its message's id nothing in the transcript would ever match it: it shows once it is there.
          if (!this.msgId) break;
          const id = `${this.msgId}:${idx}`;
          this.blocks.set(idx, id);
          const item: TimelineItem =
            b.type === 'text'
              ? { kind: 'assistant', id, seq: 0, ts, text: b.text ?? '', streaming: true }
              : { kind: 'thinking', id, seq: 0, ts, text: b.thinking ?? '', streaming: true };
          this.overlayItems.set(id, item);
        } else if (b.type === 'tool_use' || b.type === 'server_tool_use') {
          const id = String(b.id);
          this.blocks.set(idx, id);
          this.toolJson.set(id, '');
          this.toolNames.set(id, b.name);
          if (SAVES_PAGE.test(String(b.name))) this.savedIds.set(id, new JsonFields(new Set(['id'])));
          const tool = describeClaudeTool(String(b.name), {});
          this.overlayItems.set(id, { kind: 'tool', id, seq: 0, ts, tool: { ...tool, title: tool.title || b.name, status: 'pending' } });
          this.emit('toolstream', { id, name: String(b.name), at: 'start' });
        }
        break;
      }
      case 'content_block_delta': {
        const id = this.blocks.get(Number(ev.index));
        if (!id) break;
        const item = this.overlayItems.get(id);
        const d = ev.delta ?? {};
        if (d.type === 'text_delta' && item?.kind === 'assistant') item.text += d.text ?? '';
        else if (d.type === 'thinking_delta' && item?.kind === 'thinking') item.text += d.thinking ?? '';
        else if (d.type === 'input_json_delta') {
          const acc = (this.toolJson.get(id) ?? '') + (d.partial_json ?? '');
          this.toolJson.set(id, acc);
          if (d.partial_json) this.emit('toolstream', { id, name: this.toolNames.get(id) ?? '', at: 'delta', delta: d.partial_json });
          // The page a save changes, before its long input is written whole: its card in the reply knows it at once.
          const ids = this.savedIds.get(id);
          if (ids && d.partial_json && ids.feed(d.partial_json).has('id')) {
            const page = ids.fields.get('id') ?? '';
            if (/^[a-f0-9]{10}$/.test(page) && item?.kind === 'tool') {
              item.tool = { ...item.tool, input: { id: page } };
              this.savedIds.delete(id);
            }
          }
          if (item?.kind === 'tool') {
            const peek = acc.match(/"(?:command|file_path|pattern|query|url|description)"\s*:\s*"((?:[^"\\]|\\.)*)/);
            if (peek) {
              try {
                item.tool = { ...item.tool, title: JSON.parse(`"${peek[1]}"`) };
              } catch {}
            }
          }
        }
        break;
      }
      case 'content_block_stop': {
        const id = this.blocks.get(Number(ev.index));
        if (!id) break;
        const item = this.overlayItems.get(id);
        if (item?.kind === 'assistant' || item?.kind === 'thinking') item.streaming = false;
        if (item?.kind === 'tool') {
          let input: Json = {};
          try {
            input = JSON.parse(this.toolJson.get(id) || '{}');
          } catch {}
          (item as ToolItem).tool = { ...describeClaudeTool(this.toolNames.get(id) ?? item.tool.name, input), status: 'running' };
          this.toolJson.delete(id);
          this.savedIds.delete(id);
          this.watchStart(id, this.toolNames.get(id) ?? item.tool.name);
          this.emit('toolstream', { id, name: this.toolNames.get(id) ?? item.tool.name, at: 'end', input });
        }
        break;
      }
    }
  }

  // ---- steps that wait their turn ----------------------------------------------------------------
  // Claude Code runs a step that changes things (a command, an edit, a tool without a read-only hint) on its own: the steps
  // asked for after it in the same message wait until it ends. The app's own tools are served here, so their real start is
  // known (callStarted); the page counts a step's clock from then, and shows it as waiting until then.

  /** A step for one of the app's own tools was written whole: if it has not started by the delay, it waits its turn. */
  private watchStart(id: string, name: string) {
    if (!name.startsWith(`mcp__${PAGE_SERVER}__`)) return;
    this.askedAt.set(id, Date.now());
    if (this.callIds !== 'sent') return;
    this.queueTimers.set(
      id,
      setTimeout(() => {
        this.queueTimers.delete(id);
        if (this.exited || this.startedAt.has(id) || !this.askedAt.has(id) || this.callIds !== 'sent') return;
        this.patches.set(id, { ...(this.patches.get(id) ?? {}), queued: true });
        this.changed();
      }, this.queueAfterMs),
    );
  }

  /** The app was asked to run one of its tools: `id` is the step's ('' when Claude Code does not send it). */
  callStarted(id: string): void {
    if (this.exited) return;
    if (!id) {
      // An older Claude Code: no step can be told apart, so none is shown as waiting.
      this.callIds = 'missing';
      for (const t of this.queueTimers.values()) clearTimeout(t);
      this.queueTimers.clear();
      this.dropWaiting(true);
      return;
    }
    if (this.callIds === 'unknown') this.callIds = 'sent';
    const now = Date.now();
    const timer = this.queueTimers.get(id);
    if (timer) clearTimeout(timer);
    this.queueTimers.delete(id);
    const asked = this.askedAt.get(id);
    const { queued, ...rest } = this.patches.get(id) ?? {};
    if (queued || (asked !== undefined && now - asked > this.queueAfterMs)) {
      this.startedAt.set(id, now);
      this.patches.set(id, { ...rest, startedAt: now });
      this.changed();
    }
  }

  /** A step's result came in: it took from when it really started, not from when it was asked for. */
  private stepEnded(id: string) {
    const timer = this.queueTimers.get(id);
    if (timer) clearTimeout(timer);
    this.queueTimers.delete(id);
    this.askedAt.delete(id);
    const began = this.startedAt.get(id);
    this.startedAt.delete(id);
    const p = this.patches.get(id);
    if (!p || (!p.queued && began === undefined)) return;
    const { queued, ...rest } = p;
    this.patches.set(id, began === undefined ? rest : { ...rest, durationMs: Date.now() - began });
    if (!Object.keys(this.patches.get(id)!).length) this.patches.delete(id);
  }

  /** Forgets what is known of unstarted steps (the turn ended, the process exited); `onlyMarks`: just the "waiting" marks. */
  private dropWaiting(onlyMarks = false) {
    if (!onlyMarks) {
      for (const t of this.queueTimers.values()) clearTimeout(t);
      this.queueTimers.clear();
      this.askedAt.clear();
      this.startedAt.clear();
    }
    let changed = false;
    for (const [id, p] of this.patches) {
      if (!p.queued) continue;
      const { queued, ...rest } = p;
      if (Object.keys(rest).length) this.patches.set(id, rest);
      else this.patches.delete(id);
      changed = true;
    }
    if (changed && onlyMarks) this.changed();
  }

  /** What a model call used (a subagent's too): each block of its message repeats it, under the message's id. */
  private callFrom(m: Json) {
    const msg = m.message ?? {};
    const u = msg.usage;
    if (!u || !msg.id || msg.model === '<synthetic>') return;
    const call: ModelCall = { id: String(msg.id), model: msg.model, tokens: { in: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), cached: u.cache_read_input_tokens ?? 0, out: u.output_tokens ?? 0 } };
    this.emit('call', call);
  }

  private onAssistant(m: Json) {
    const u = m.message?.usage;
    if (u) {
      this.state.contextTokens = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
      // Prompt-cache TTL: the creation bucket tells whether this prefix was written for 5 min or 1 hour.
      const cc = u.cache_creation ?? {};
      if ((cc.ephemeral_1h_input_tokens ?? 0) > 0) this.state.cacheTtlMs = 3_600_000;
      else if ((cc.ephemeral_5m_input_tokens ?? 0) > 0) this.state.cacheTtlMs = 300_000;
      else if (!this.state.cacheTtlMs && ((u.cache_read_input_tokens ?? 0) > 0 || (u.cache_creation_input_tokens ?? 0) > 0)) this.state.cacheTtlMs = 300_000;
      if ((u.cache_read_input_tokens ?? 0) > 0 || (u.cache_creation_input_tokens ?? 0) > 0) this.state.cacheAt = Date.now();
    }
    if (m.message?.model && m.message.model !== '<synthetic>') this.state.model = m.message.model;
    this.setWorking();
  }

  private onUser(m: Json) {
    const content = m.message?.content;
    if (Array.isArray(content)) {
      for (const b of content) {
        if (b?.type !== 'tool_result') continue;
        // The tool ran (or was refused): any approval for it is settled, and so is a page it was writing.
        for (const [id, a] of this.approvals) if (a.itemId === b.tool_use_id) this.approvals.delete(id);
        // A foreground subagent ends with its call; one sent to the background has its result at launch instead.
        for (const t of this.tasks.values()) if (t.status === 'running' && t.toolUseId === b.tool_use_id && (t.kind ?? '').includes('agent') && !this.listed.has(t.id) && !/async_launched|Async agent launched/i.test(JSON.stringify(m.tool_use_result ?? b.content ?? ''))) t.status = 'completed';
        if (typeof b.tool_use_id === 'string') this.stepEnded(b.tool_use_id);
        if (typeof b.tool_use_id === 'string' && this.toolNames.has(b.tool_use_id)) this.emit('toolstream', { id: b.tool_use_id, name: this.toolNames.get(b.tool_use_id), at: 'result', error: b.is_error === true });
      }
    }
    const isPrompt = !(Array.isArray(content) && content.some((b: Json) => b?.type === 'tool_result'));
    if (isPrompt && !m.isSynthetic && !m.isMeta && !localCommandOutput(content)) {
      this.setWorking();
      this.state.turnStartedAt = this.state.turnStartedAt ?? Date.now();
    }
  }

  private subscriptionError?: string;

  /** `replay`: re-read after a restart; an old turn's error is already in the transcript, so it is not re-added. */
  private onResult(m: Json, replay = false) {
    const said = typeof m.result === 'string' ? m.result : '';
    const subscriptionError = m.terminal_reason === 'aborted_streaming'
      ? undefined
      : this.subscriptionError ?? (claudeSubscriptionRefused(m) ? said.trim() || SUBSCRIPTION_ERROR : undefined);
    const stopping = this.state.status === 'stopping';
    this.subscriptionError = undefined;
    // Anthropic paused the session's model for the account's organization (a 403 that says until when): neither a usage
    // limit nor a sign-out, so it never moves the session to another account.
    const paused = !subscriptionError && m.is_error && m.terminal_reason !== 'aborted_streaming' ? claudeModelPaused(m) : null;
    // Signed out ("Not logged in · Please run /login") or a token the API turned away (401): not a limit, and another
    // account may do the work. Each result decides afresh, a quiet turn the CLI starts by itself included.
    this.signedOut = !subscriptionError && !paused && !!m.is_error && !LIMIT_FAILURE.test(said) && (m.api_error_status === 401 || signedOutText('claude', said));
    // A turn the CLI starts by itself (a background task's notice) while the plan is still used up can end
    // without asking the model anything: that does not show the limit lifted, so the session stays stopped on it.
    const kept = this.limitStopped === true && !m.is_error && !((m.usage?.output_tokens ?? 0) > 0);
    // A subscription Claude Code refused stops the session as its account's limit does (it waits for an account, after a
    // restart too), but it is no limit hit: the session manager handles it on its own ('subscriptionrefused').
    // A paused model stops it the same way. What stopped the turn before by a pause says nothing of a limit in this one.
    const limited = this.limitStopped === true && !this.modelPaused;
    this.modelPaused = paused ?? (kept ? this.modelPaused : undefined);
    this.limitStopped = !!subscriptionError || !!paused || kept || (!this.signedOut && !!m.is_error && (limited || LIMIT_FAILURE.test(said)));
    if (!replay && this.limitStopped && !kept && !subscriptionError && !paused) this.emit('limithit');
    if (!replay && this.signedOut) this.emit('signedout');
    this.approvals.clear();
    this.dropWaiting();
    const failed = subscriptionError ?? (paused ? said.trim() || 'Anthropic paused this model for the account for a while' : undefined);
    if (!stopping) this.state.status = failed ? 'error' : 'idle';
    this.state.error = failed;
    this.state.turnStartedAt = undefined;
    this.overlayItems.delete('retry');
    for (const it of this.overlayItems.values()) if (it.kind === 'assistant' || it.kind === 'thinking') it.streaming = false;
    // Overlay items normally leave as the transcript catches up (prune); sweep any that never match.
    const endedAt = Date.now();
    setTimeout(() => {
      let swept = false;
      for (const [id, it] of this.overlayItems) {
        if ((it.ts ?? 0) <= endedAt && !id.startsWith('result:')) {
          this.overlayItems.delete(id);
          swept = true;
        }
      }
      if (swept) this.changed();
    }, 15_000);
    const mu = m.modelUsage && Object.values(m.modelUsage as Json)[0];
    if (mu?.contextWindow) this.state.contextWindow = mu.contextWindow;
    // An interrupt ends the turn as error_during_execution/aborted_streaming; the transcript already
    // says "Interrupted by user", so that is not an error to show.
    if (m.is_error && m.subtype !== 'success' && m.terminal_reason !== 'aborted_streaming' && !replay) {
      const raw = Array.isArray(m.errors) && m.errors.length ? String(m.errors[0]) : '';
      // "[ede_diagnostic] …" is the CLI's internal trace, not a message for people: keep it as the detail.
      const internal = raw.startsWith('[ede_diagnostic]');
      const text = RESULT_ERRORS[m.subtype] ?? (raw && !internal ? raw : 'The turn ended unexpectedly');
      const id = `result:${m.uuid ?? Date.now()}`;
      this.overlayItems.set(id, { kind: 'system', id, seq: 0, ts: Date.now(), level: internal ? 'warn' : 'error', text, detail: internal ? raw : undefined });
    }
    if (subscriptionError && !replay && !stopping) this.emit('subscriptionrefused');
    if (paused && !replay && !stopping) this.emit('modelpaused');
    this.emit('result', m, replay);
  }

  // ---- actions -------------------------------------------------------------

  private writeMessage(uuid: string, content: Json[]) {
    this.runner.writeLine({
      type: 'user',
      message: { role: 'user', content },
      parent_tool_use_id: null,
      session_id: this.sessionId ?? '',
      uuid,
      origin: { kind: 'human' },
    });
  }

  canJoin(): boolean {
    return this.tellsMessages && !this.exited && (this.state.status === 'working' || this.state.status === 'waiting');
  }

  /**
   * Claude Code holds it and takes it in after the step under way, with all else it holds; a turn that ends first is
   * followed at once by one that begins with it. The id must be new: it passes over one it had before (it repeats the
   * message as if it had it, and the model never sees it), also when that one was taken back (seen in 2.1.333).
   */
  async join(id: string, text: string): Promise<boolean> {
    if (!this.canJoin()) return false;
    this.joining.set(id, text);
    this.writeMessage(id, [{ type: 'text', text }]);
    return true;
  }

  async unjoin(id: string): Promise<boolean> {
    if (!this.joining.has(id)) return false;
    const r = await this.control({ subtype: 'cancel_async_message', message_uuid: id }, 10_000).catch(() => null);
    if (r?.cancelled !== true) return false;
    this.notTaken(id);
    return true;
  }

  adopt(id: string, text: string): void {
    if (this.holds.has(id)) this.joining.set(id, text);
  }

  async sendMessage(text: string, images: ImageInput[]): Promise<void> {
    const uuid = crypto.randomUUID();
    if (this.state.status === 'idle' || this.state.status === 'error') this.dropCut();
    const content: Json[] = images.map((img) => ({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } }));
    if (text) content.push({ type: 'text', text });
    this.writeMessage(uuid, content);
    // What the app added for the agent alone (<system-reminder>) is not shown, as in the transcript.
    const shown = stripWrappers(text).text;
    const ho = splitHandoff(shown);
    this.overlayItems.set(uuid, { kind: 'user', id: uuid, seq: 0, ts: Date.now(), text: ho?.request ?? shown, images: images.length || undefined, handoff: ho?.handoff });
    this.setWorking();
    this.state.turnStartedAt = this.state.turnStartedAt ?? Date.now();
    this.touch();
    this.changed();
  }

  /**
   * Claude Code stops the turn's foreground command itself (its Bash tool's command ends with the turn); a command it was
   * told to run in the background goes on, and shows among its background tasks. Read from its behaviour, not verified
   * with an account. So no count of open commands here (LiveState.openCommands is Codex's).
   */
  async interrupt(): Promise<void> {
    // What joins the turn and was not taken in comes back first: stopped, Claude Code begins a new turn with what it still
    // holds. It reads these in order, so the stop waits for no answer.
    for (const id of [...this.joining.keys()]) void this.unjoin(id);
    await this.control({ subtype: 'interrupt' }, 15_000).catch(() => {});
  }

  async answer(id: string, a: ApprovalAnswer): Promise<void> {
    const r = this.raw.get(id);
    const appr = this.approvals.get(id);
    if (!r || !appr) throw new Error('This request was already answered');
    let response: Json;
    switch (a.decision) {
      case 'deny':
        response = { behavior: 'deny', message: a.message?.trim() || 'The user declined this action.' };
        break;
      case 'allow_always':
        response = { behavior: 'allow', updatedInput: r.input, updatedPermissions: r.permission_suggestions ?? [] };
        break;
      case 'allow_accept_edits':
        response = { behavior: 'allow', updatedInput: r.input, updatedPermissions: [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }] };
        break;
      case 'answer':
        response = { behavior: 'allow', updatedInput: { ...r.input, answers: a.answers ?? {} } };
        break;
      default:
        response = { behavior: 'allow', updatedInput: r.input };
    }
    this.runner.writeLine({ type: 'control_response', response: { subtype: 'success', request_id: id, response } });
    this.approvals.delete(id);
    this.raw.delete(id);
    if (a.decision === 'allow_accept_edits') {
      this.state.mode = 'acceptEdits';
      this.reconsiderPending();
    }
    this.setWorking();
    this.changed();
  }

  async configure(cfg: LiveConfig): Promise<void> {
    if (cfg.model !== undefined) {
      await this.control({ subtype: 'set_model', model: cfg.model || 'default' });
      this.state.model = cfg.model || undefined;
      // The pause was of the model before.
      this.modelPaused = undefined;
    }
    if (cfg.effort !== undefined && cfg.effort) {
      await this.control({ subtype: 'apply_flag_settings', settings: { effortLevel: cfg.effort } });
      this.state.effort = cfg.effort;
    }
    if (cfg.mode !== undefined && cfg.mode) {
      await this.control({ subtype: 'set_permission_mode', mode: cfg.mode });
      this.state.mode = cfg.mode;
      this.reconsiderPending();
    }
    this.changed();
  }

  async stopTask(taskId: string): Promise<void> {
    await this.control({ subtype: 'stop_task', task_id: taskId });
    const t = this.tasks.get(taskId);
    if (t) t.status = 'stopped';
    this.changed();
  }

  async rename(title: string): Promise<void> {
    await this.control({ subtype: 'rename_session', title, source: 'host' }).catch(() => {});
  }

  async usage(): Promise<Json> {
    return this.control({ subtype: 'get_usage', skip_behaviors: true }, 20_000);
  }

  stop() {
    // Ask the turn to stop first so the CLI can write a clean transcript tail.
    if (this.state.status === 'working' || this.state.status === 'waiting') this.interrupt().catch(() => {});
    setTimeout(() => this.runner.stop(), 600);
  }

  protected onExited() {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error('session ended'));
    }
    this.pending.clear();
    this.dropWaiting();
  }
}

/** Tools that ask the user something rather than for leave: shown in every mode (their cards: buildApproval). */
const ASKS_USER = new Set(['AskUserQuestion', 'ExitPlanMode']);

function buildApproval(id: string, r: Json): ApprovalRequest {
  const tool = String(r.tool_name ?? 'tool');
  const input: Json = r.input ?? {};
  const base = { id, itemId: r.tool_use_id, createdAt: Date.now(), title: r.title ?? approvalTitleFor(tool, input), ...(typeof input.description === 'string' && input.description.trim() ? { say: input.description.trim().slice(0, 300) } : {}) };
  const allowAlways = !r.suppress_always_allow_rule && Array.isArray(r.permission_suggestions) && r.permission_suggestions.length > 0;
  const std = [
    { id: 'allow', label: 'Allow', style: 'primary' as const },
    ...(allowAlways ? [{ id: 'allow_always', label: suggestionLabel(r.permission_suggestions), style: 'default' as const }] : []),
    { id: 'deny', label: 'Deny', style: 'danger' as const },
  ];
  const reason = r.decision_reason ? String(r.decision_reason).replace(/\x1b\[[0-9;]*m/g, '') : undefined;
  if (tool === 'AskUserQuestion') {
    return { ...base, kind: 'question', questions: questionsFrom(input.questions), options: [{ id: 'answer', label: 'Send answers', style: 'primary' }, { id: 'deny', label: 'Skip', style: 'default' }] };
  }
  if (tool === 'ExitPlanMode') {
    return {
      ...base,
      kind: 'plan',
      detail: String(input.plan ?? ''),
      options: [
        { id: 'allow_accept_edits', label: 'Approve, auto-accept edits', style: 'primary' },
        { id: 'allow', label: 'Approve, ask before edits', style: 'default' },
        { id: 'deny', label: 'Keep planning', style: 'default' },
      ],
    };
  }
  if (tool === 'Bash' || tool === 'PowerShell') {
    const detail = String(input.command ?? '');
    return { ...base, kind: 'command', detail: input.description ? `# ${input.description}\n${detail}` : detail, options: std, ...(reason ? { title: `${base.title} — ${firstLine(reason, 90)}` } : {}) };
  }
  if (tool === 'Edit' || tool === 'MultiEdit' || tool === 'Write') {
    const diff =
      tool === 'Write'
        ? wholeFileDiff(String(input.content ?? ''), '+')
        : tool === 'Edit'
          ? snippetDiff(String(input.old_string ?? ''), String(input.new_string ?? ''))
          : (input.edits ?? []).map((e: Json) => snippetDiff(String(e.old_string ?? ''), String(e.new_string ?? ''))).join('\n');
    return { ...base, kind: 'file', detail: `${input.file_path}\n${diff}`, options: std };
  }
  const detail = JSON.stringify(input, null, 2);
  return { ...base, kind: 'tool', detail: reason ? `${reason}\n\n${detail}` : detail, options: std };
}

function suggestionLabel(s: Json[]): string {
  const first = s[0] ?? {};
  if (first.type === 'setMode' && first.mode === 'acceptEdits') return 'Allow all edits this session';
  if (first.type === 'addRules' && Array.isArray(first.rules) && first.rules[0]) {
    const rule = first.rules[0];
    return `Always allow ${rule.toolName}${rule.ruleContent ? ` ${String(rule.ruleContent).slice(0, 40)}` : ''}`;
  }
  return 'Always allow';
}
