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
export function requestText(text: string): string {
  let t = stripped(text);
  if (FROM_PARENT.test(t)) t = t.replace(FROM_PARENT, '').trim();
  if (!t || INJECTED_REQUEST.test(t) || isAppNotice(t)) return '';
  if (t.length < CONTINUE_MAX && CONTINUE_END.test(t)) return '';
  return t;
}
