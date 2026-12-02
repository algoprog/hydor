// What a person typed in a message: the app's notes, files they attached, pasted text, and what other sessions and the
// programs put into a turn (a subagent's reply, a task notification, "Continue where you left off") are not it. Shared
// by what learns from the person's words (suggest/texts.ts) and by memory's search for a message (index.ts).
import { isAppNotice } from '../../shared/app-notice.ts';
import { ownWords } from './learn.ts';

// What the app, other sessions and the programs put into a user's turn (never typed).
const INJECTED_PARTS = [
    String.raw`^\[Reply from the (?:Hydor subagent|child session)`,
    String.raw`^\[The (?:Hydor subagent|child session)`,
    String.raw`^\[Swarm board`,
    String.raw`^\[Coordination note`,
    String.raw`^\[Cross-session`,
    String.raw`^\[[A-Z][^\]\n]{0,60} (?:finished|failed|started)\b`,
    String.raw`^Message from the session that started you`,
    String.raw`^<agent-message\b`,
    String.raw`^<send_user_message_question_reply>`,
    String.raw`^<task-notification`,
    String.raw`^<local-command`,
    String.raw`^<cross-session-message`,
    String.raw`^Another Claude session sent`,
    String.raw`^Caveat: The messages below`,
    String.raw`^\[Request interrupted`,
    String.raw`^<conversation-handoff`,
    String.raw`^Work reached its usage limit`,
    String.raw`^Work \d+ reached its usage limit`,
    String.raw`^\S+@\S+ reached its usage limit`,
    String.raw`^Continue where you left off\.?$`,
    String.raw`^<codex_internal_context`,
    String.raw`^<environment_context`,
    String.raw`^<user_action`,
    String.raw`^<turn_aborted`,
];
const INJECTED = new RegExp(INJECTED_PARTS.join('|'));
// A message from the session that started this one (a lead's to its subagent) is a request to work on, not an injection.
const FROM_PARENT_LINE = String.raw`^Message from the session that started you`;
const INJECTED_REQUEST = new RegExp(INJECTED_PARTS.filter((x) => x !== FROM_PARENT_LINE).join('|'));
const FROM_PARENT = /^Message from the session that started you:?[ \t]*(?:\r?\n|$)/;
/** The head of a subagent's (or an agent inbox's) reply: `[Reply from the Hydor subagent "…" (…)]`. */
const REPLY_HEAD = /^\[Reply from [^\n]*?\][ \t]*(?:\r?\n)?/;
/** A program's note that a background task ended (Claude Code), with its summary and the agent's result when it has one. */
const TASK_NOTE = /^<task-notification>/;
const TASK_SUMMARY = /<summary>([\s\S]*?)<\/summary>/;
const TASK_RESULT = /<result>([\s\S]*?)<\/result>/;
const TASK_RESULT_CHARS = 1500;
/** The title in a reply's head: `[Reply from the Hydor subagent "Title" (…)]`, straight or curly quotes. */
const REPLY_TITLE = /^\[Reply from [^"“\n]*["“]([^"”\n]{1,200})["”]/;
/** The app's lines about a reply, not the reply: "(It wrote no reply…)", "(It is at work again…)", "Its reply is long (…)…". */
const REPLY_NOISE = /^\((?:It wrote no reply|It is at work again)[^\n]*\)[ \t]*$|^Its reply is long \([^\n]*$/gm;
const WRAP = new RegExp(String.raw`<(system-reminder|ide_selection|ide_opened_file|ide_diagnostics|user-prompt-submit-hook|local-command-caveat|command-message|command-name|command-args|local-command-stdout)>[\s\S]*?</\1>`, 'g');
const EXTERNAL = /<(external_[a-z_]+)>[\s\S]*?<\/\1>/g;
const PASTED = /<pasted_content\b[^>]*>[\s\S]*?(?:<\/pasted_content[^>]*>|$)/g;
const IDE = /^# (?:Context from my IDE setup|Files mentioned by the user|Files pasted by the user):[\s\S]*?\n## My request(?: for Codex)?:[ \t]*\n/;
const IDE_ONLY = /^# (?:Context from my IDE setup|Files mentioned by the user|Files pasted by the user):/;

/** A message without the app's wrappers, pasted text and attached files; '' for the IDE's list of files alone. */
function stripped(text: string): string {
  let t = ownWords(text.trim())
    .replace(PASTED, '')
    .replace(WRAP, '')
    .replace(EXTERNAL, '')
    .trim();
  const m = IDE.exec(t);
  if (m) t = t.slice(m[0].length).trim();
  else if (IDE_ONLY.test(t)) return '';
  return t;
}

/** The typed part of an indexed user message ('' when nothing typed is left). For learning from what the person wrote. */
export function cleanUser(text: string): string {
  const t = stripped(text);
  return INJECTED.test(t) ? '' : t;
}

/** A message that ends with this and is shorter than CONTINUE_MAX characters is the app's, not the person's (an account switch's notice). */
export const CONTINUE_END = /Continue where you left off\.?\s*$/;
export const CONTINUE_MAX = 300;

/**
 * What to search memory by for a message of a session ('' for nothing to search by). A message from the session that
 * started this one (its brief, a lead's later message) is a request to work on: kept, without its first line. A choice the
 * person clicked ("I’ll go with: …") is kept. Not searched: a subagent's reply to its lead, a task notification, a
 * coordination note, an account-switch notice, a "Continue where you left off." or a note of the app. (cleanUser, for
 * learning from what the person typed, also leaves out the lead's messages.)
 */
/** Whether a message is a subagent's (or an agent inbox's) reply to its lead, or its program's note that a task ended. */
export const isReply = (text: string): boolean => {
  const t = stripped(text);
  return REPLY_HEAD.test(t) || TASK_NOTE.test(t);
};

export function requestText(text: string): string {
  let t = stripped(text);
  if (FROM_PARENT.test(t)) t = t.replace(FROM_PARENT, '').trim();
  // A subagent's reply says what was done, which is what the lead acts on next (commit it, ship it): measured on past
  // sessions (December 2026), notes given at such replies helped more often than notes given at a first message. Its head
  // line and the app's own lines around it ("It wrote no reply", "Its reply is long…") are not part of it.
  else if (TASK_NOTE.test(t)) {
    // The program's note that a background command or agent ended says what ended ("Background command "Wait for the
    // desktop build check" completed"), the moment its next steps (a release, a commit) matter; measured on past sessions.
    const summary = TASK_SUMMARY.exec(t)?.[1]?.trim() ?? '';
    const result = TASK_RESULT.exec(t)?.[1]?.trim().slice(0, TASK_RESULT_CHARS) ?? '';
    t = [summary, result].filter(Boolean).join('\n');
  } else if (REPLY_HEAD.test(t)) {
    // Its title says in a few words what the work was ("Translations, third pass"): it stays, the rest of the head goes.
    const title = REPLY_TITLE.exec(t)?.[1]?.trim() ?? '';
    const body = t.replace(REPLY_HEAD, '').replace(REPLY_NOISE, '').trim();
    t = body ? [title, body].filter(Boolean).join('\n') : '';
  }
  if (!t || INJECTED_REQUEST.test(t) || isAppNotice(t)) return '';
  if (t.length < CONTINUE_MAX && CONTINUE_END.test(t)) return '';
  return t;
}
