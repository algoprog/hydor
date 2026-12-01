// What the plans' programs share (server/models/subscription.ts, grok-plan.ts): the errors that hand a step to the next
// account, the conversation as the one message these programs take, the tag a reply may open or close with, and the effort
// to ask for.
import { effortsOf } from '../../shared/efforts.ts';
import type { AgentModel } from '../../shared/types.ts';
import type { ChatMessage, Part } from '../agent/llm.ts';

/** The account is at its plan's usage limit (the next one may answer). */
export class PlanLimit extends Error {}
/** The program turned the account away for its sign-in. */
export class PlanSignedOut extends Error {}

export const textOf = (c: ChatMessage['content']): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => (p.type === 'text' ? p.text : '')).join('') : '');
export const partsOf = (c: ChatMessage['content']): Part[] => (typeof c === 'string' ? (c ? [{ type: 'text', text: c }] : []) : (c ?? []));

/** The effort to ask for: the one chosen when the model takes it, else none (the program's own default). */
export function effortFor(m: AgentModel, chosen: string | undefined): string | undefined {
  const e = (chosen ?? '').toLowerCase();
  return effortsOf(m).includes(e) ? e : undefined;
}

/** A program's refusal because the conversation is longer than the model takes. */
export const tooLong = (t: string) => /prompt is too long|context (?:window|length)|too many tokens|exceeds? the (?:max|context)|input length and `max_tokens` exceed/i.test(t);

export const STALL_MS = Number(process.env.HYDOR_STALL_MS) || 10 * 60_000;

/** What Claude is told of the conversation it is given as one message. */
export const TRANSCRIPT_HEAD =
  'The conversation so far follows, oldest first. <user> blocks are the user’s messages (and notes the app adds), <assistant> blocks are your own earlier replies with the tool calls you wrote in them, and <tool_response> blocks are what those calls returned. After the last block, write only your next reply as the assistant: your tool calls, then end the reply there (the app runs them, and their results come in the next message), or your answer once the work is done. Never write <tool_response>, <assistant> or <user> blocks yourself: only the app does.';

/** A picture as Claude takes it: from a data: address, else by its address. */
function claudeImage(url: string): object {
  const d = /^data:(image\/[a-z+.-]+);base64,(.*)$/s.exec(url);
  return d ? { type: 'image', source: { type: 'base64', media_type: d[1], data: d[2] } } : { type: 'image', source: { type: 'url', url } };
}

/**
 * The conversation as one message's blocks: the first request as it is; after that a head, then each message in its
 * own block (pictures right after the words they came with), so each step's message starts with the last one's and
 * the provider's cache of it holds.
 */
export function claudeBlocks(rest: ChatMessage[]): object[] {
  const blocks: object[] = [];
  const add = (parts: Part[], wrap?: string) => {
    const text = parts.map((x) => (x.type === 'text' ? x.text : '')).join('');
    if (text.trim() || wrap) blocks.push({ type: 'text', text: wrap ? `<${wrap}>\n${text}\n</${wrap}>` : text });
    for (const x of parts) if (x.type === 'image_url') blocks.push(claudeImage(x.image_url.url));
  };
  if (rest.length === 1 && rest[0].role === 'user') {
    add(partsOf(rest[0].content));
    return blocks.length ? blocks : [{ type: 'text', text: '(no message)' }];
  }
  blocks.push({ type: 'text', text: TRANSCRIPT_HEAD });
  for (const msg of rest) {
    const parts = partsOf(msg.content);
    if (msg.role === 'assistant') add(parts, 'assistant');
    // What tools returned keeps its own tags; anything else from that side is the user's (or a note of the app's).
    else if (/^\s*<tool_response[\s>]/.test(textOf(msg.content)) && /<\/tool_response>\s*$/.test(textOf(msg.content))) add(parts);
    else add(parts, 'user');
  }
  return blocks;
}

/** Holds back the end of the text until it is over, so a closing tag the model wrote after the transcript's can be dropped. */
export class TagTrim {
  private start = '';
  private started = false;
  private tail = '';
  constructor(private emit: (t: string) => void) {}
  push(t: string) {
    if (!this.started) {
      this.start += t;
      // A reply that opens with the transcript's own tag: the tag goes.
      if (this.start.length < 12 && '<assistant>'.startsWith(this.start.trimStart())) return;
      this.started = true;
      t = this.start.replace(/^\s*<assistant>\s*/, '');
      this.start = '';
    }
    this.tail += t;
    if (this.tail.length > 16) {
      this.emit(this.tail.slice(0, -16));
      this.tail = this.tail.slice(-16);
    }
  }
  end() {
    if (!this.started) this.tail = this.start.replace(/^\s*<assistant>\s*/, '');
    this.emit(this.tail.replace(/\s*<\/assistant>\s*$/, ''));
    this.tail = '';
  }
}

/**
 * The conversation as one text, for a program that takes the turn as a prompt (Grok Build): what claudeBlocks writes, the same
 * head and tags and a first message alone as it is, with the pictures left out (a command line holds too little for them).
 */
export const transcriptText = (rest: ChatMessage[]): string =>
  (claudeBlocks(rest) as { type: string; text?: string }[])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n\n');
