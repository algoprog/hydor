// MCP servers of Settings → MCP servers, as the user's own scope of Claude Code, Codex and Custom has them (id "claude:files").
// What is kept in step is how it starts or where it is: its command and arguments, or its address. The values of its variables
// and headers never leave a machine (no machine is even asked for them): such a server is added by hand on each machine, and
// once both have it, it counts as in step. A server whose address or arguments hold a key goes the same way.
import os from 'node:os';
import type { MachineItem } from '../../shared/machine-items.ts';
import type { McpEntry, McpSpec, McpTarget, SetupResult } from '../../shared/types.ts';
import { HttpError } from '../auth.ts';
import { config } from '../config.ts';
import { listCustom } from '../mcpservers/index.ts';
import { execProgram } from '../platform.ts';
import { addMcp, checkSpec, listMcp } from '../setup.ts';
import { holdsSecret, isObject, sigOf, type ItemKindImpl, type ItemsCtx } from './common.ts';

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const AGENTS: McpTarget[] = ['claude', 'codex', 'custom'];
const AGENT_NAME: Record<McpTarget, string> = { claude: 'Claude Code', codex: 'Codex', custom: 'Custom' };

/** How this module reaches the programs (its tests give their own, so none of the user's own is read or run). */
export interface McpIo {
  list(c: ItemsCtx): Promise<McpEntry[]>;
  add(spec: McpSpec): Promise<(SetupResult & { agent: McpTarget })[]>;
  installed(agent: McpTarget): Promise<boolean>;
}

const real: McpIo = {
  async list(c) {
    const home = os.homedir();
    return [...(await listMcp(home)).filter((e) => e.scope === 'user'), ...listCustom(c.db, home).filter((e) => !e.from)];
  },
  add: addMcp,
  installed: (agent) =>
    agent === 'custom'
      ? Promise.resolve(true)
      : new Promise((resolve) => {
          const p = execProgram(agent === 'claude' ? config.claudeBin : config.codexBin, ['--version'], { timeout: 10_000 }, (e) => resolve(!e));
          p.stdin?.end();
        }),
};
let io: McpIo = real;
/** Other ways to reach the programs (a test's own); none puts the real ones back. */
export const setMcpIo = (x: Partial<McpIo> | null) => {
  io = { ...real, ...(x ?? {}) };
};

// ---- keys in an address or in arguments ------------------------------------------------------------------

const SECRETY = /^(?:api[-_]?key|key|token|access[-_]?token|auth(?:orization)?|bearer|secret|client[-_]?secret|password|passwd|pwd|sig(?:nature)?|credential)s?$/i;
/** A piece of an address or a command line that looks made of random letters and digits: a key, not a word. */
const tokenLike = (s: string) => s.length >= 20 && /^[A-Za-z0-9_\-+=~]+$/.test(s) && ((/[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s)) || /^[0-9a-f]{32,}$/i.test(s));

/** Whether an address holds a key: a user and password in it, a query that has one, or a long random piece in its path. */
export function urlHoldsKey(url: string | undefined): boolean {
  if (!url) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return true;
  }
  if (u.username || u.password) return true;
  for (const [k, v] of new URLSearchParams(u.search)) if (SECRETY.test(k.replace(/^-+/, '')) || tokenLike(v)) return true;
  if (u.hash.length > 1) return true;
  return u.pathname.split('/').some(tokenLike);
}

/** Whether a command's arguments hold a key: a flag that names one with its value, NAME=value, or a piece that is one. */
export function argsHoldKey(args: string[] | undefined): boolean {
  const a = args ?? [];
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const flag = /^--?([A-Za-z][\w-]*)(?:=(.*))?$/.exec(x);
    if (flag && SECRETY.test(flag[1])) {
      if (flag[2] !== undefined ? flag[2].trim() !== '' : i + 1 < a.length && !a[i + 1].startsWith('-')) return true;
    }
    const env = /^([A-Za-z_][A-Za-z0-9_]*)=(.+)$/.exec(x);
    if (env && SECRETY.test(env[1].replace(/^.*_(?=[^_]+$)/, '')) && env[2].trim()) return true;
    if (/^[a-z][\w+.-]*:\/\//i.test(x) && urlHoldsKey(x)) return true;
    if (tokenLike(x) || holdsSecret(Buffer.from(x))) return true;
  }
  return false;
}

// ---- the item ----------------------------------------------------------------------------------------------

const names = (o: string[] | undefined) => [...new Set(o ?? [])].sort();

interface Shape {
  transport: string;
  command?: string;
  args?: string[];
  url?: string;
  envKeys: string[];
  headerKeys: string[];
  bearerEnv?: string;
}

const shapeOf = (e: McpEntry | McpSpec): Shape => ({
  transport: e.transport,
  command: e.command,
  args: e.args,
  url: e.url,
  envKeys: names('envKeys' in e ? e.envKeys : Object.keys((e as McpSpec).env ?? {})),
  headerKeys: names('headerKeys' in e ? e.headerKeys : Object.keys((e as McpSpec).headers ?? {})),
  bearerEnv: e.bearerEnv,
});

const holdsKey = (s: Shape) => urlHoldsKey(s.url) || argsHoldKey(s.args);

/** What tells two servers apart (an address or arguments that hold a key count as one thing, so the key is not even hashed). */
const sigShape = (s: Shape) => sigOf('mcp', s.transport, s.command ?? '', holdsKey(s) ? 'key' : (s.args ?? []), holdsKey(s) ? '' : (s.url ?? ''), s.envKeys, s.headerKeys, s.bearerEnv ?? '');

/** Why the server cannot be given and taken, in words for the machine that has to add it, or null. */
function staysOf(s: Shape): string | null {
  const needs = [...s.envKeys, ...s.headerKeys, ...(s.bearerEnv ? [s.bearerEnv] : [])];
  if (needs.length) return `Add it there: the values it needs (${needs.slice(0, 4).join(', ')}${needs.length > 4 ? ', …' : ''}) stay on each machine`;
  if (holdsKey(s)) return 'Add it there: its address or arguments hold a key, which stays on each machine';
  return null;
}

/** A line about the server that shows no key: how it starts, or the address without what follows it. */
function detailOf(s: Shape): string {
  if (s.transport === 'stdio') return `Runs ${(s.command ?? '').split(/[\\/]/).pop() ?? ''}`.trim();
  try {
    const u = new URL(s.url ?? '');
    return `${u.origin}${u.pathname.length > 1 && !urlHoldsKey(s.url) ? u.pathname : ''}`;
  } catch {
    return '';
  }
}

const idOf = (e: Pick<McpEntry, 'agent' | 'name'>) => `${e.agent}:${e.name}`;

export const mcpItems: ItemKindImpl = {
  async list(c) {
    return (await io.list(c))
      .filter((e) => AGENTS.includes(e.agent) && NAME.test(e.name))
      .map((e): MachineItem => {
        const s = shapeOf(e);
        const stays = staysOf(s);
        return { kind: 'mcp', id: idOf(e), title: e.name, detail: `${AGENT_NAME[e.agent]} · ${detailOf(s)}`, sig: sigShape(s), on: e.enabled !== false, ...(stays ? { stays } : {}) };
      });
  },

  async give(c, id) {
    const e = (await io.list(c)).find((x) => idOf(x) === id);
    if (!e) throw new HttpError(404, `There is no MCP server ${id}`);
    const s = shapeOf(e);
    if (holdsKey(s)) throw new HttpError(409, staysOf(s)!);
    // The spec with no values: names of variables and headers only.
    return { agent: e.agent, name: e.name, transport: e.transport, ...(e.command ? { command: e.command } : {}), ...(e.args ? { args: e.args } : {}), ...(e.url ? { url: e.url } : {}), envKeys: s.envKeys, headerKeys: s.headerKeys, ...(s.bearerEnv ? { bearerEnv: s.bearerEnv } : {}) };
  },

  async take(c, id, item) {
    const m = /^(claude|codex|custom):(.+)$/.exec(id);
    if (!m || !NAME.test(m[2])) throw new HttpError(400, 'That is not the name of an MCP server');
    const agent = m[1] as McpTarget;
    if (!isObject(item)) throw new HttpError(400, 'The server did not come as it should');
    const transport = item.transport;
    if (transport !== 'stdio' && transport !== 'http' && transport !== 'sse') throw new HttpError(400, 'The server is not one that starts a program or has an address');
    const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max && !v.includes('\0') ? v : undefined);
    const list = (v: unknown, count: number, max: number) => (Array.isArray(v) && v.length <= count && v.every((x) => typeof x === 'string' && x.length <= max && !x.includes('\0')) ? (v as string[]) : undefined);
    const command = item.command === undefined ? undefined : str(item.command, 500);
    const args = item.args === undefined ? undefined : list(item.args, 50, 2000);
    const url = item.url === undefined ? undefined : str(item.url, 2000);
    const envKeys = item.envKeys === undefined ? [] : list(item.envKeys, 50, 80);
    const headerKeys = item.headerKeys === undefined ? [] : list(item.headerKeys, 50, 80);
    const bearerEnv = item.bearerEnv === undefined ? undefined : str(item.bearerEnv, 80);
    if (command === undefined && item.command !== undefined) throw new HttpError(400, 'The server came with a command that is not text');
    if (args === undefined && item.args !== undefined) throw new HttpError(400, 'The server came with arguments that are not text');
    if (url === undefined && item.url !== undefined) throw new HttpError(400, 'The server came with an address that is not text');
    if (!envKeys || !headerKeys || (bearerEnv === undefined && item.bearerEnv !== undefined)) throw new HttpError(400, 'The server came with names that are not text');
    const spec: McpSpec = { agents: [agent], name: m[2], transport, ...(command ? { command } : {}), ...(args ? { args } : {}), ...(url ? { url } : {}), scope: 'user' };
    try {
      checkSpec(spec);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    const shape: Shape = { ...shapeOf(spec), envKeys: names(envKeys), headerKeys: names(headerKeys), bearerEnv };
    const why = staysOf(shape);
    const here = (await io.list(c)).find((e) => idOf(e) === id);
    if (here) {
      if (sigShape(shapeOf(here)) === sigShape(shape)) return;
      throw new HttpError(409, 'It differs there: change it on one of the two');
    }
    if (why) throw new HttpError(409, why);
    if (!(await io.installed(agent))) throw new HttpError(409, `${AGENT_NAME[agent]} is not installed there`);
    const r = (await io.add(spec))[0];
    if (!r?.ok) throw new HttpError(409, `${AGENT_NAME[agent]} could not add it there${r?.output ? `: ${r.output.replace(/\s+/g, ' ').slice(0, 200)}` : ''}`);
    c.broadcast({ t: 'feature', id: 'mcpservers', data: { changed: 'servers' } });
  },
};
