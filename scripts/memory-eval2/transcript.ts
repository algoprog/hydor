// Reads one Claude Code transcript (JSONL) into what the evaluation needs: the messages with their origin and what Hydor
// delivered at each, the commands and tool calls with their working folders, and the memory tool calls with their results.
import fs from 'node:fs';
import { cleanUser } from '../../server/suggest/texts.ts';
import type { Cmd, HistDelivery, Msg, Origin, RecallCall, RememberCall, SessionRec } from './common.ts';

const REMINDER = /<system-reminder>\n?([\s\S]*?)<\/system-reminder>/g;
const START_HEAD = 'From memory (see Memory from earlier sessions in your instructions)';
const TURN_HEAD = 'From memory, newly relevant to this message:';
const WIKI_HEAD = 'From this project’s wiki (wiki_read opens one):';
const SKILL_HEAD = 'Skills that fit this task, found by its first message';
const OPTION = /^I[’']ll go with:/;
const CONTINUE = /Continue where you left off\.?\s*$/;

/** What kind of injected message: for the tables. */
function subOf(raw: string): string {
  const t = raw.trimStart();
  if (/^\[Reply from the (?:Hydor subagent|child session)|^\[The (?:Hydor subagent|child session)|^<task-notification/.test(t)) return 'subagent';
  if (/^<cross-session-message|^Another Claude session sent|^Message from the session that started you|^\[Cross-session/.test(t)) return 'cross-session';
  if (/usage limit/.test(t.slice(0, 120))) return 'usage-limit';
  if (/^\[Swarm board|^\[Coordination note/.test(t)) return 'swarm';
  if (/^<local-command|^Caveat: The messages below|^\[Request interrupted/.test(t)) return 'local';
  if (/^\[[A-Z][^\]\n]{0,60} (?:finished|failed|started)\b/.test(t)) return 'job';
  return 'other';
}

/** The notes, wiki lines and skills Hydor put in a message (parsed from its reminders). */
export function parseDelivery(text: string): HistDelivery {
  const out: HistDelivery = { kind: 'none', notes: [], wiki: [], skills: [], chars: 0 };
  for (const m of text.matchAll(REMINDER)) {
    const body = m[1];
    const start = body.startsWith(START_HEAD);
    const turn = body.startsWith(TURN_HEAD) || body.includes(`\n${TURN_HEAD}`);
    const wiki = body.includes(WIKI_HEAD);
    const skill = body.includes(SKILL_HEAD);
    if (!start && !turn && !wiki && !skill) continue;
    if (start) out.kind = 'start';
    else if (out.kind === 'none') out.kind = 'turn';
    out.chars += body.length;
    let part: 'notes' | 'wiki' | 'skills' = 'notes';
    for (const line of body.split('\n')) {
      if (line.startsWith(WIKI_HEAD)) part = 'wiki';
      else if (line.startsWith(SKILL_HEAD)) part = 'skills';
      else if (line.startsWith(TURN_HEAD) || line.startsWith(START_HEAD)) part = 'notes';
      else if (!line.startsWith('- ')) continue;
      else if (part === 'notes') {
        const id = /\[#(\d+)(?:[,\]])/.exec(line)?.[1] ?? /\[#(\d+)\]\s*$/.exec(line)?.[1];
        if (id) out.notes.push(Number(id));
      } else if (part === 'wiki') out.wiki.push(line.slice(2));
      else if (part === 'skills') out.skills.push(line.slice(2).split(':')[0]);
    }
  }
  return out;
}

const textOf = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b: any) => (b?.type === 'text' ? b.text : '')).join('\n') : '');
const resultText = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b: any) => b?.text ?? '').join('\n') : '');
const backticks = (t: string) => [...t.matchAll(/`([^`\n]{6,80})`/g)].map((m) => m[1].trim());

export interface Parsed extends Pick<SessionRec, 'msgs' | 'cmds' | 'remembers' | 'recalls' | 'forgets' | 'other'> {}

/** Parses a transcript. `common`: spans too common to say anything (npm run build …), found by the caller; may be empty. */
export function readTranscript(file: string, common: Set<string> = new Set()): Parsed | null {
  if (!fs.existsSync(file)) return null;
  const msgs: Msg[] = [];
  const cmds: Cmd[] = [];
  const remembers: RememberCall[] = [];
  const forgets: Parsed['forgets'] = [];
  const recalls: RecallCall[] = [];
  const other: Record<string, number> = {};
  const seen = new Set<string>();
  const pending = new Map<string, { kind: 'cmd' | 'remember' | 'recall'; ref: any }>();
  let typedNo = 0;
  let after = -1;
  /** For the cited/used of recalls: text said and commands run, with their times. */
  const said: { ts: number; text: string }[] = [];
  const ran: { ts: number; text: string }[] = [];
  const noteTexts = new Map<number, string>();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    let o: any;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (o.isSidechain) continue;
    const ts = Date.parse(o.timestamp);
    if (o.type === 'assistant' && Array.isArray(o.message?.content)) {
      for (const b of o.message.content) {
        if (b?.type === 'text' && typeof b.text === 'string') said.push({ ts, text: b.text });
        if (b?.type !== 'tool_use' || typeof b.name !== 'string' || seen.has(b.id)) continue;
        seen.add(b.id);
        const input = (b.input ?? {}) as Record<string, unknown>;
        if (/(^|__)remember$/.test(b.name)) {
          const r: RememberCall = { ts, id: b.id, after, input, result: '', error: false };
          remembers.push(r);
          pending.set(b.id, { kind: 'remember', ref: r });
          said.push({ ts, text: JSON.stringify(input) });
        } else if (/(^|__)forget$/.test(b.name)) {
          forgets.push({ ts, id: b.id, input });
          said.push({ ts, text: JSON.stringify(input) });
        } else if (/(^|__)recall$/.test(b.name)) {
          const r: RecallCall = { ts, id: b.id, after, query: String(input.query ?? ''), result: '', shown: [], cited: [], used: [] };
          recalls.push(r);
          pending.set(b.id, { kind: 'recall', ref: r });
        } else if (b.name === 'Bash' || b.name.startsWith('mcp__')) {
          const command = b.name === 'Bash' ? String(input.command ?? '') : JSON.stringify(input).slice(0, 600);
          const c: Cmd = { ts, id: b.id, tool: b.name, command, cwd: String(o.cwd ?? ''), after, ...(input.run_in_background ? { bg: true } : {}) };
          cmds.push(c);
          pending.set(b.id, { kind: 'cmd', ref: c });
          if (b.name === 'Bash') ran.push({ ts, text: command });
        } else other[b.name] = (other[b.name] ?? 0) + 1;
      }
      continue;
    }
    if (o.type !== 'user' || o.isMeta || !o.message) continue;
    const c = o.message.content;
    if (Array.isArray(c) && c.some((b: any) => b?.type === 'tool_result')) {
      for (const b of c) {
        if (b?.type !== 'tool_result') continue;
        const p = pending.get(b.tool_use_id);
        if (!p) continue;
        const res = resultText(b.content);
        if (p.kind === 'cmd') p.ref.error = !!b.is_error;
        else if (p.kind === 'remember') Object.assign(p.ref, { result: res.slice(0, 4000), error: !!b.is_error });
        else {
          p.ref.result = res.slice(0, 40_000);
          const parts = res.split(/^(?=#\d+ · )/m);
          for (const part of parts) {
            const m = /^#(\d+) · /.exec(part);
            if (!m) continue;
            p.ref.shown.push(Number(m[1]));
            noteTexts.set(Number(m[1]), part);
          }
        }
      }
      continue;
    }
    const full = textOf(c);
    if (!full.trim()) continue;
    const hist = parseDelivery(full);
    const raw = full.replace(REMINDER, '').trim();
    const typed = cleanUser(full);
    let origin: Origin;
    let sub: string | undefined;
    if (typed) {
      origin = typedNo === 0 ? 'first' : OPTION.test(typed) ? 'option' : 'later';
    } else if (CONTINUE.test(raw) && raw.length < 300) origin = 'resume';
    else {
      origin = 'injected';
      sub = subOf(raw);
    }
    const via: Msg['via'] = origin === 'first' || origin === 'resume' || hist.kind === 'start' ? 'spawn' : 'about';
    after = msgs.length;
    msgs.push({ i: msgs.length, typedNo: typed ? typedNo : -1, ts, origin, ...(sub ? { sub } : {}), raw: raw.slice(0, 20_000), typed, via, hist });
    if (typed) typedNo++;
  }
  // What a recall's notes led to: named as #id later in what the agent said or in a memory tool call, or a span of the
  // note in a later command.
  for (const r of recalls) {
    const later = said.filter((s) => s.ts > r.ts).map((s) => s.text).join('\n');
    const cmdsLater = ran.filter((s) => s.ts > r.ts).map((s) => s.text).join('\n');
    for (const id of r.shown) {
      if (new RegExp(`#${id}(?!\\d)`).test(later)) r.cited.push(id);
      const spans = backticks(noteTexts.get(id) ?? '').filter((s) => !common.has(s));
      if (spans.some((s) => cmdsLater.includes(s))) r.used.push(id);
    }
  }
  if (!msgs.length) return null;
  return { msgs, cmds, remembers, recalls, forgets, other };
}
