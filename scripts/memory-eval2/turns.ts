// What each turn of the sessions did, read from the transcripts: the data side of the end-of-task evaluation (E2).
// A turn runs from a message the person typed (a resume counts too: the app sends it for them) to the next one; messages the
// app or a subagent puts in do not start a turn (the app's turnStart skips them as well). For each turn: the commands (with
// their working folders), the MCP tool calls and the files edited, in order and without the calls that failed (end.ts turnFacts
// leaves those out too), the final reply, and the stops inside it (a stop is where the agent finishes answering: at the end of
// the turn, and before every message the app puts in during it, such as a subagent's reply).
//   node turns.js [--sets dev,test,extra]      writes OUT/turns.jsonl, one turn a line
import fs from 'node:fs';
import path from 'node:path';
import { cleanUser } from '../../server/suggest/texts.ts';
import { OUT, writeJsonl, type SessionRec } from './common.ts';
import { loadSessions } from './world.ts';

export interface TurnAct {
  at: number;
  ts?: number;
  command?: string;
  tool?: string;
  edit?: string;
  cwd: string;
}
export interface Stop {
  ts: number;
  /** The acts with `at` below this had happened by then (failed acts are not in the list, their numbers are skipped). */
  upto: number;
  reply: string;
  /** The end of the turn (the next typed message follows), else a message the app put in does. */
  final: boolean;
  /** Why the app would skip its end check here (turns.ts, the guard): the last tool call asks the user, a background task started in the turn is not seen ending, or a Hydor subagent's reply is not in yet. */
  wait?: 'asks' | 'background' | 'subagent' | null;
}
export interface Turn {
  label: string;
  set: string;
  project: string;
  repo: string;
  cwd: string;
  /** Position among the session's turns. */
  n: number;
  /** The message that began it: its position among the session's messages, and its time. */
  msgI: number;
  ts: number;
  endTs: number;
  typed: string;
  acts: TurnAct[];
  stops: Stop[];
}

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const textOf = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b: any) => (b?.type === 'text' ? b.text : '')).join('\n') : '');
const CONTINUE = /Continue where you left off\.?\s*$/;
/** Tools that ask the user something and wait (Claude Code's own, and the app's by their end: mcp__server__ask_form). */
const ASKING = ['AskUserQuestion', 'ExitPlanMode', 'ask_form', 'browser_ask_user', 'request_secret', 'ask_signature'];
const isAsking = (name: string) => ASKING.some((n) => name === n || name.endsWith(`__${n}`));
/** What a program says when a task it ran in the background has ended (the notification's status). */
const TASK_ENDED = /^(?:completed|finished|failed|killed|stopped|exited|terminated|cancel(?:l)?ed)$/i;
const SUBAGENT_REPLY = /^\[Reply from (?:the )?(?:Hydor subagent|child session)/;
const REMINDER = /<system-reminder>\n?([\s\S]*?)<\/system-reminder>/g;

export function turnsOf(s: SessionRec): Turn[] {
  if (!s.path || !fs.existsSync(s.path)) return [];
  const turns: Turn[] = [];
  let cur: Turn | null = null;
  let msgI = -1;
  let lastText = '';
  let activity = false;
  // What is still under way in the turn (the guard): the last tool called, background tasks not seen ending, subagents not seen replying.
  let lastTool = '';
  const bg = new Map<string, { id?: string }>();
  let children = 0;
  /** tool_use id → the act it made (marked failed when its result is an error). */
  const made = new Map<string, TurnAct[]>();
  const failed = new Set<TurnAct>();
  const stop = (ts: number, final: boolean) => {
    if (!cur || !activity) return;
    cur.stops.push({ ts, upto: cur.acts.length, reply: lastText, final, wait: isAsking(lastTool) ? 'asks' : bg.size ? 'background' : children > 0 ? 'subagent' : null });
    activity = false;
    lastTool = '';
  };
  const close = (ts: number) => {
    if (!cur) return;
    stop(ts, true);
    cur.endTs = ts;
    cur.acts = cur.acts.filter((a) => !failed.has(a));
    cur = null;
    bg.clear();
    children = 0;
  };
  let lastTs = 0;
  for (const line of fs.readFileSync(s.path, 'utf8').split('\n')) {
    if (!line) continue;
    let o: any;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (o.isSidechain) continue;
    const ts = Date.parse(o.timestamp);
    if (!Number.isFinite(ts)) continue;
    lastTs = ts;
    if (o.type === 'assistant' && Array.isArray(o.message?.content)) {
      for (const b of o.message.content) {
        if (b?.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
          lastText = b.text;
          activity = true;
        }
        if (b?.type !== 'tool_use' || typeof b.name !== 'string' || !cur) continue;
        activity = true;
        lastTool = b.name;
        const input = (b.input ?? {}) as Record<string, unknown>;
        // Background work started, and ended by the agent itself (TaskStop).
        if ((b.name === 'Bash' || b.name === 'Agent') && input.run_in_background === true) bg.set(b.id, {});
        else if (b.name === 'Monitor') bg.set(b.id, {});
        else if (b.name === 'TaskStop') {
          const id = String(input.task_id ?? input.shell_id ?? '');
          for (const [k, v] of bg) if (v.id === id || k === id) bg.delete(k);
        } else if (b.name.endsWith('__start_child_session') || b.name.endsWith('__message_child')) children++;
        const cwd = String(o.cwd ?? s.cwd);
        const list: TurnAct[] = [];
        const add = (a: Omit<TurnAct, 'at' | 'ts'>) => {
          const act = { ...a, at: cur!.acts.length, ts } as TurnAct;
          cur!.acts.push(act);
          list.push(act);
        };
        if (b.name === 'Bash') {
          const command = String(input.command ?? '');
          if (command.trim()) add({ command: command.slice(0, 8000), cwd });
        } else if (b.name.startsWith('mcp__')) add({ tool: b.name, cwd });
        else if (EDIT_TOOLS.has(b.name)) {
          const p = input.file_path ?? input.notebook_path;
          if (typeof p === 'string' && p.trim() && p.length < 1000 && !/[\n\0]/.test(p)) add({ edit: path.resolve(cwd, p.trim()), cwd });
        }
        if (list.length) made.set(b.id, list);
      }
      continue;
    }
    if (o.type !== 'user' || o.isMeta || !o.message) continue;
    const c = o.message.content;
    if (Array.isArray(c) && c.some((b: any) => b?.type === 'tool_result')) {
      for (const b of c) {
        if (b?.type !== 'tool_result') continue;
        if (b.is_error) {
          for (const a of made.get(b.tool_use_id) ?? []) failed.add(a);
          bg.delete(b.tool_use_id);
          continue;
        }
        const started = bg.get(b.tool_use_id);
        if (started) started.id = /(?:ID|id|task_id|taskId|agentId)["':= ]+([A-Za-z0-9_-]{6,})/.exec(textOf(b.content))?.[1];
      }
      continue;
    }
    const full = textOf(c);
    if (!full.trim()) continue;
    msgI++;
    const typed = cleanUser(full);
    const raw = full.replace(REMINDER, '').trim();
    const resume = !typed && CONTINUE.test(raw) && raw.length < 300;
    if (typed || resume) {
      close(ts);
      cur = { label: s.label, set: s.set, project: s.project, repo: s.repo, cwd: s.cwd, n: turns.length, msgI, ts, endTs: ts, typed: typed || '(continue where you left off)', acts: [], stops: [] };
      turns.push(cur);
      lastText = '';
      activity = false;
    } else {
      stop(ts, false);
      // What this message tells, for the stops after it: a task's end (its notification), a subagent's reply.
      if (cur) {
        const t = full.trimStart();
        if (t.startsWith('<task-notification')) {
          const id = /<task-id>([^<]+)<\/task-id>/.exec(t)?.[1];
          const tool = /<tool-use-id>([^<]+)<\/tool-use-id>/.exec(t)?.[1];
          const status = /<status>([^<]+)<\/status>/.exec(t)?.[1] ?? '';
          if (TASK_ENDED.test(status.trim())) for (const [k, v] of bg) if ((id && v.id === id) || k === id || k === tool) bg.delete(k);
        } else if (SUBAGENT_REPLY.test(t) && !/It is at work again/.test(t.slice(0, 400))) children = Math.max(0, children - 1);
      }
    }
  }
  close(lastTs);
  return turns;
}

if (process.argv[1] && /turns\.(js|ts)$/.test(process.argv[1])) {
  const i = process.argv.indexOf('--sets');
  const sets = (i > 0 ? process.argv[i + 1] : 'dev,test,extra').split(',');
  const sessions = loadSessions(sets);
  const all: Turn[] = [];
  for (const s of sessions) all.push(...turnsOf(s));
  writeJsonl(path.join(OUT, 'turns.jsonl'), all);
  const by = (set: string) => all.filter((t) => t.set === set);
  const stat = (ts: Turn[]) => ({ turns: ts.length, withEdits: ts.filter((t) => t.acts.some((a) => a.edit)).length, withCommands: ts.filter((t) => t.acts.some((a) => a.command)).length, stops: ts.reduce((n, t) => n + t.stops.length, 0), emptyReply: ts.filter((t) => !t.stops.at(-1)?.reply).length });
  console.log(JSON.stringify({ sessions: sessions.length, dev: stat(by('dev')), test: stat(by('test')), extra: stat(by('extra')) }, null, 1));
}
