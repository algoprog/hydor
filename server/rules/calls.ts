// Each program's tool calls as the rules read them: a command, a file read, written or deleted, a tool of an app or
// server, a web address fetched or sent to. One tool call may be several (a patch that changes three files). What cannot
// be read for sure stays unknown (a command '' or a path ''), which a rule's matcher treats as maybe: it asks.
import path from 'node:path';
import type { RuleCall } from '../../shared/rules.ts';
import { parsePatch } from '../agent/patch.ts';
import { commandOf, commandThere, filesOf, mcpToolOf } from '../agents/acp-modes.ts';

/** The app's own tool server, as agents name it (server/mcp.ts PAGE_SERVER). */
const PAGE_SERVER = 'hydor';

type Json = Record<string, any>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** mcp__server__tool as its server and tool. */
export function mcpName(name: string): { app: string; tool: string } | null {
  const m = /^mcp__(.+?)__(.+)$/.exec(name);
  return m ? { app: m[1].toLowerCase(), tool: m[2] } : null;
}

/** A shell command given as text, or as a list of words (Codex's), as one line the parser reads. */
function commandText(v: unknown): string {
  if (Array.isArray(v)) {
    const words = v.map(String);
    // ["bash", "-lc", "…"]: the script itself.
    if (words.length === 3 && /^(ba|z)?sh$/.test(words[0].replace(/^.*\//, '')) && /^-l?c$/.test(words[1])) return words[2];
    return words.map((w) => (/^[\w./:=@%+,-]+$/.test(w) ? w : `'${w.replace(/'/g, `'\\''`)}'`)).join(' ');
  }
  return str(v);
}

const fileCall = (op: 'read' | 'write' | 'delete', p: unknown, cwd: string): RuleCall => ({ kind: 'file', op, path: str(p) ? path.resolve(cwd, str(p)) : '', cwd });

/** The files a patch (apply_patch's format, or a unified diff) adds, changes, moves and deletes. */
export function patchCalls(patch: string, cwd: string): RuleCall[] {
  const ops = parsePatch(patch).ops;
  if (!ops.length) return [fileCall('write', '', cwd)];
  return ops.flatMap((o): RuleCall[] => {
    if (o.kind === 'delete') return [fileCall('delete', o.path, cwd)];
    if (o.kind === 'update' && o.to) return [fileCall('delete', o.path, cwd), fileCall('write', o.to, cwd)];
    return [fileCall('write', o.path, cwd)];
  });
}

/** Claude Code's own tools that only talk with the person or plan (their steps are none a rule is about). */
const CLAUDE_TALK = new Set(['AskUserQuestion', 'ExitPlanMode', 'EnterPlanMode', 'TodoWrite', 'Task', 'Agent', 'TaskOutput', 'TaskStop', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'KillShell', 'KillBash', 'BashOutput', 'ToolSearch', 'Skill', 'SlashCommand', 'ListMcpResourcesTool', 'ReadMcpResourceTool']);

/** Claude Code's tools (as its hooks and permission requests name them). */
export function claudeCalls(tool: string, input: Json, cwd: string): RuleCall[] {
  const i = obj(input);
  if (CLAUDE_TALK.has(tool)) return [];
  switch (tool) {
    case 'Bash':
      return [{ kind: 'command', command: str(i.command), cwd }];
    case 'PowerShell':
      // Not a shell the parser reads: whatever it runs is not known for sure.
      return [{ kind: 'command', command: '', cwd }];
    case 'Read':
    case 'NotebookRead':
      return [fileCall('read', i.file_path ?? i.notebook_path, cwd)];
    case 'Glob':
    case 'Grep':
    case 'LS':
      return [fileCall('read', str(i.path) || cwd, cwd)];
    case 'Edit':
    case 'MultiEdit':
    case 'Write':
    case 'NotebookEdit':
      return [fileCall('write', i.file_path ?? i.notebook_path, cwd)];
    case 'WebFetch':
      return str(i.url) ? [{ kind: 'web', url: str(i.url), send: false }] : [];
  }
  const m = mcpName(tool);
  if (m) return [{ kind: 'tool', app: m.app, tool: m.tool, args: i }];
  return [{ kind: 'tool', app: '', tool, args: i }];
}

/** Codex's tools, as its PreToolUse hook names them. */
export function codexCalls(tool: string, input: unknown, cwd: string): RuleCall[] {
  const i = obj(input);
  const t = tool.toLowerCase();
  if (t === 'update_plan' || t === 'request_user_input') return [];
  if (t === 'bash' || t === 'shell' || t === 'local_shell' || t === 'exec_command' || t === 'unified_exec' || t === 'container.exec') {
    const command = commandText(i.command ?? i.cmd ?? input);
    const dir = str(i.workdir) || str(i.cwd);
    return [{ kind: 'command', command, cwd: dir ? path.resolve(cwd, dir) : cwd }];
  }
  if (t === 'apply_patch' || t === 'edit' || t === 'write') return patchCalls(commandText(i.command ?? i.input ?? i.patch ?? input), cwd);
  if (t === 'view_image' || t === 'read_file') return [fileCall('read', i.path, cwd)];
  const m = mcpName(tool);
  if (m) return [{ kind: 'tool', app: m.app, tool: m.tool, args: i }];
  return [{ kind: 'tool', app: '', tool, args: i }];
}

/** Custom's tools (server/agent/tools.ts), and its MCP servers' (mcp__server__tool). */
export function customCalls(tool: string, args: Json, cwd: string): RuleCall[] {
  const a = obj(args);
  switch (tool) {
    case 'bash':
      return [{ kind: 'command', command: str(a.command), cwd }];
    case 'read_file':
    case 'list_dir':
    case 'glob':
    case 'grep':
      return [fileCall('read', str(a.path) || cwd, cwd)];
    case 'write_file':
    case 'edit_file':
    case 'multi_edit':
      return [fileCall('write', a.path, cwd)];
    case 'apply_patch':
      return patchCalls(str(a.patch), cwd);
    case 'web_fetch':
      return str(a.url) ? [{ kind: 'web', url: /^https?:\/\//i.test(str(a.url)) ? str(a.url) : `https://${str(a.url)}`, send: false }] : [];
    case 'todo_write':
    case 'skill':
      return [];
  }
  const m = mcpName(tool);
  if (m) return [{ kind: 'tool', app: m.app, tool: m.tool, args: a }];
  return [{ kind: 'tool', app: '', tool, args: a }];
}

/** A step an ACP agent asks about (its permission request's toolCall). */
export function acpCalls(tc: Json, cwd: string): RuleCall[] {
  const kind = str(tc.kind);
  const files = filesOf(tc);
  if (kind === 'execute') return [{ kind: 'command', command: commandOf(tc) ? commandThere(tc, cwd) : '', cwd }];
  if (kind === 'edit') return files.length ? files.map((f) => fileCall('write', f, cwd)) : [fileCall('write', '', cwd)];
  if (kind === 'delete') return files.length ? files.map((f) => fileCall('delete', f, cwd)) : [fileCall('delete', '', cwd)];
  if (kind === 'move') return files.length ? files.map((f, k) => fileCall(k === 0 ? 'delete' : 'write', f, cwd)) : [fileCall('write', '', cwd)];
  if (kind === 'read' || kind === 'search') return files.length ? files.map((f) => fileCall('read', f, cwd)) : [];
  const raw = obj(tc.rawInput);
  if (kind === 'fetch') {
    const url = str(raw.url) || str(raw.uri) || (/https?:\/\/\S+/.exec(str(tc.title))?.[0] ?? '');
    return url ? [{ kind: 'web', url, send: /^(POST|PUT|PATCH|DELETE)$/i.test(str(raw.method)) }] : [];
  }
  const mcp = mcpToolOf(tc);
  const m = mcp ? mcpName(mcp) : null;
  const args = str(tc.title) === 'use_tool' || str(tc.name) === 'use_tool' ? obj(raw.arguments ?? raw.args) : raw;
  if (m) return [{ kind: 'tool', app: m.app, tool: m.tool, args }];
  return [{ kind: 'tool', app: '', tool: str(tc.name) || str(tc.title), args: raw }];
}

/** One of Hydor's own tools: itself (app "hydor"), and the web address it fetches or sends to. */
export function hydorCalls(tool: string, args: Json): RuleCall[] {
  const a = obj(args);
  const out: RuleCall[] = [{ kind: 'tool', app: PAGE_SERVER, tool, args: a }];
  const url = str(a.url) || str(a.address);
  if (url && /^(read_page|http_request|browser_open|browser_act|fetch_page|download)$/.test(tool)) {
    const method = str(a.method).toUpperCase();
    out.push({ kind: 'web', url: /^https?:\/\//i.test(url) ? url : `https://${url}`, send: tool === 'http_request' && !!method && !/^(GET|HEAD|OPTIONS)$/.test(method) });
  }
  return out;
}

/** Whether a tool server's calls are checked by Hydor itself on their way (its own server, a connected app's relay or bridge). */
export const checkedByHydor = (app: string, connected: (id: string) => boolean) => app === PAGE_SERVER || app === 'naget-agent' || app === 'agent-console' || connected(app);
