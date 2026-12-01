// A step of Custom's models of your Grok plan, through Grok Build (xAI's `grok`, headless: xAI documents running it in
// scripts and from other apps), as claudeStep does for Claude (server/models/subscription.ts): one step at a time, with
// none of the program's own tools, settings, memory or search, and nothing kept. The conversation goes to it as one text
// in a file, Custom's tools described in the instructions with their calls written as text, and the reply ends where its
// calls end (CallGate), the program stopped there.
//
// The sign-in stays in the program's own file: the program is pointed at it (GROK_AUTH_PATH) and refreshes it there; the
// app never reads or sends it. The program gets a home of its own for each step (its config, sessions and logs, about
// 2 MB), removed afterwards, so the account's own folder holds no trace of these steps and the program makes no small
// calls of its own beyond one for a session title, which cannot be turned off. That folder is its user's home too (HOME):
// in the person's own it would run their Claude Code hooks, start their MCP servers and add their CLAUDE.md and rules to
// what the model reads, at every step (seen with Grok Build 1.0.97).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import type { AgentModel } from '../../shared/types.ts';
import { ContextOverflow, StreamCut, type ChatOptions, type Reply } from '../agent/llm.ts';
import { CallGate } from '../agent/parse.ts';
import { grokHome } from '../accounts.ts';
import { findCommand, planLimitHit } from '../agents/acp.ts';
import { EXE } from '../config.ts';
import { agentBaseEnv } from '../env.ts';
import { spawnProgram } from '../platform.ts';
import { signedOutText } from '../signin.ts';
import { effortFor, PlanLimit, PlanSignedOut, STALL_MS, TagTrim, textOf, tooLong, transcriptText } from './plan-parts.ts';

type Env = Record<string, string>;

/** The program's own small calls (a summary of the turn, a recap, a refreshed title) that this step has no use for. */
const CONFIG = '[features]\nturn_summary = false\nsession_recap = false\ntitle_refresh = false\n';

/** The sentence inside the program's "Internal error: { "message": "…", "http_status": 403 }". */
function sentenceOf(raw: string): string {
  const t = raw.trim();
  const json = /^Internal error:\s*(\{[\s\S]*\})\s*$/.exec(t)?.[1];
  if (json) {
    try {
      const m = JSON.parse(json)?.message;
      if (typeof m === 'string' && m.trim()) return m.replace(/\s+/g, ' ').trim();
    } catch {}
  }
  return t.replace(/\s+/g, ' ');
}

/** The program says the plan has no usage to give: a limit reached, or no active subscription or credits. */
const planWords = (t: string) => /active Grok subscription|run out of (?:available resources|credits)/i.test(t);

/**
 * The program itself, where its installers put it (its home's bin), else the command found. npm's launcher looks for it in
 * GROK_HOME, a step's own folder here: it would unpack the whole program (200 MB) there at every step.
 */
function programOf(env: Env): string | null {
  const own = path.join(grokHome(), 'bin', `grok${EXE}`);
  return fs.existsSync(own) ? own : findCommand('grok', env);
}

/** Tools it lists that this step does not want (it goes on: one turn and dontAsk keep it from using them). */
let warned = false;

export async function grokStep(m: AgentModel, o: ChatOptions, a: { account?: string; env: Env }): Promise<Reply> {
  const [sys, ...rest] = o.messages;
  // A folder of this step's own, this user's alone, gone afterwards whatever happens.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-grok-plan-'));
  try {
    fs.chmodSync(dir, 0o700);
    const home = path.join(dir, 'home');
    const work = path.join(dir, 'work');
    fs.mkdirSync(home, { mode: 0o700 });
    fs.mkdirSync(work, { mode: 0o700 });
    fs.writeFileSync(path.join(home, 'config.toml'), CONFIG, { mode: 0o600 });
    const promptFile = path.join(dir, 'prompt.txt');
    const systemFile = path.join(dir, 'system.txt');
    fs.writeFileSync(promptFile, transcriptText(rest), { mode: 0o600 });
    fs.writeFileSync(systemFile, sys?.role === 'system' ? textOf(sys.content) : '', { mode: 0o600 });
    const env: Env = {
      ...agentBaseEnv(),
      ...a.env,
      HOME: home,
      USERPROFILE: home,
      GROK_HOME: home,
      GROK_AUTH_PATH: path.join(a.env.GROK_HOME ?? grokHome(), 'auth.json'),
      GROK_MEMORY: '0',
      GROK_WORKFLOWS: '0',
      GROK_DISABLE_AUTOUPDATER: '1',
    };
    // A billed key must never answer for the plan; the person's own folders are named nowhere.
    for (const k of ['XAI_API_KEY', 'GROK_CODE_XAI_API_KEY', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_CACHE_HOME', 'XDG_STATE_HOME', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME']) delete env[k];
    const bin = programOf(env);
    if (!bin) throw new Error('Grok Build is not installed here');
    const effort = effortFor(m, o.effort);
    const args = [
      '--prompt-file', promptFile,
      '--verbatim',
      '-m', m.model,
      ...(effort ? ['--effort', effort] : []),
      '--output-format', 'streaming-json',
      '--system-prompt-file', systemFile,
      // An allowlist of one tool that is denied too leaves it none.
      '--tools', 'todo_write',
      '--disallowed-tools', 'todo_write,search_tool,use_tool,update_goal',
      '--no-plan', '--no-subagents', '--no-memory', '--disable-web-search',
      '--max-turns', '1',
      '--permission-mode', 'dontAsk',
    ];
    return await run(m, o, bin, args, env, work, Math.ceil((textOf(sys?.content ?? '').length + fs.statSync(promptFile).size) / 4));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** `asked`: roughly what the program was given in tokens, for a step stopped before the program said what it used. */
async function run(m: AgentModel, o: ChatOptions, bin: string, args: string[], env: Env, cwd: string, asked: number): Promise<Reply> {
  const child = spawnProgram(bin, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  // Stopped when asked (the step was aborted, stalled or is over at its calls); a program that does not stop is made to.
  const stop = () => {
    child.kill('SIGTERM');
    setTimeout(() => child.exitCode === null && child.signalCode === null && child.kill('SIGKILL'), 5000).unref();
  };
  o.signal.addEventListener('abort', stop, { once: true });
  let stalled = false;
  let timer = setTimeout(() => ((stalled = true), stop()), STALL_MS);
  const trim = new TagTrim(o.onText);
  // The reply ends where its calls end: what the model writes after them is never shown or kept, and the program stops there.
  const gate = new CallGate((t) => trim.push(t));
  let cut = false;
  const cutHere = () => {
    if (cut) return;
    cut = true;
    stop();
  };
  let text = '';
  let reasoning = '';
  let end: Record<string, any> | null = null;
  let usage: Record<string, any> = {};
  let errText = '';
  let stderr = '';
  child.stderr.on('data', (b: Buffer) => (stderr = (stderr + b.toString()).slice(-4000)));
  child.on('error', (e) => (errText ||= e.message));
  try {
    const lines = createInterface({ input: child.stdout });
    const closed = new Promise<number | null>((resolve) => child.on('close', (code) => resolve(code)));
    for await (const line of lines) {
      clearTimeout(timer);
      timer = setTimeout(() => ((stalled = true), stop()), STALL_MS);
      let e: Record<string, any>;
      try {
        e = JSON.parse(line);
      } catch {
        continue;
      }
      // Once the reply is over at its calls, the rest the program prints goes unread.
      if (cut) continue;
      if (e.type === 'text' && typeof e.data === 'string') {
        text += e.data;
        if (gate.push(e.data)) cutHere();
      } else if (e.type === 'thought' && typeof e.data === 'string') {
        reasoning += e.data;
        o.onReasoning(e.data);
      } else if (e.type === 'usage' && e.usage) usage = e.usage;
      else if (e.type === 'end') {
        end = e;
        if (e.usage) usage = e.usage;
      } else if (e.type === 'error') errText ||= String(e.message ?? '');
      else if (e.type === 'available_commands' && !warned && Array.isArray(e.tools) && e.tools.length) {
        // The step goes on: one turn and dontAsk keep it from using them.
        warned = true;
        console.warn('[grok-plan] Grok Build lists tools in a step that allows none:', e.tools.map((t: any) => (typeof t === 'string' ? t : (t?.name ?? '?'))).join(', '));
      }
    }
    await closed;
  } finally {
    clearTimeout(timer);
    o.signal.removeEventListener('abort', stop);
  }
  if (o.signal.aborted) throw new Error('aborted');
  if (stalled) throw new StreamCut(`${m.label} sent nothing for a long time`);
  const cachedIn = Number(usage.cache_read_input_tokens ?? 0);
  const prompt = Number(usage.input_tokens ?? 0) + Number(usage.cache_creation_input_tokens ?? 0) + cachedIn;
  const used = (completion: number) => ({ prompt, completion, ...(cachedIn ? { cached: cachedIn } : {}) });
  const clip = (t: string) => t.replace(/^\s*<assistant>\s*/, '').replace(/\s*<\/assistant>\s*$/, '');
  // Stopped where its calls end: the reply is what came before, and what it used is what the stream said before the stop,
  // else a rough count (the program says it at the end, which this step does not wait for; words after the cut count too).
  if (cut) {
    const kept = gate.end();
    trim.end();
    const u = used(Math.max(Number(usage.output_tokens ?? 0), Math.ceil(text.length / 4)));
    return { text: clip(kept), reasoning, calls: [], finish: 'stop', usage: usage.input_tokens == null ? { ...u, prompt: asked } : u };
  }
  if (!end || errText) {
    const why = sentenceOf(errText || stderr.trim().split('\n').pop() || 'Grok Build gave no answer').slice(0, 600);
    if (signedOutText('grok', why)) throw new PlanSignedOut(why);
    if (planLimitHit({ error: why }) || planWords(why)) throw new PlanLimit(why);
    if (tooLong(why)) throw new ContextOverflow(why, Number(/(\d{5,7})\s*(?:token )?(?:maximum|limit|context)/i.exec(why)?.[1]) || undefined);
    if (text) throw new StreamCut(`${m.label} stopped mid-reply: ${why}`);
    throw new Error(`${m.label} (through Grok Build): ${why}`);
  }
  const kept = gate.end();
  trim.end();
  return { text: clip(kept), reasoning, calls: [], finish: gate.stopped ? 'stop' : /max_tokens|length/i.test(String(end.stopReason ?? '')) ? 'length' : 'stop', usage: used(Number(usage.output_tokens ?? 0)) };
}
