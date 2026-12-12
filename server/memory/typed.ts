// What a person typed in a message: the app's notes, files they attached, pasted text, and what other sessions and the
// programs put into a turn (a subagent's reply, a task notification, "Continue where you left off") are not it. Shared
// by what learns from the person's words (suggest/texts.ts), by memory's search for a message (index.ts) and by the
// judged sample (quality.ts).
import { isAppNotice } from '../../shared/app-notice.ts';
import { splitRunMessage } from '../../shared/automations.ts';
import { splitAlsoSent } from '../../shared/mentions.ts';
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
    String.raw`^<hydor-session-message`,
    String.raw`^<hydor-session-copy`,
    String.raw`^\[Delivery note\]`,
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
  let t = ownWords(splitAlsoSent(text.trim()).text.trim())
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

/** An option the user clicked on a card of an agent's reply: the agent's words, not typed ones. */
const PICKED = /^(?:I[’']ll go with:|Me quedo con:|Je choisis :|Vou com:|Ich entscheide mich für:|Διαλέγω:|こちらにします：|我选：)/;

/** What the user typed in a message ('' for the app's notices, runs of tasks, replies of other agents, clicks and commands). */
export function typedWords(text: string): string {
  if (isAppNotice(text) || splitRunMessage(text) || !requestText(text)) return '';
  const t = cleanUser(text);
  return !t || t.startsWith('/') || PICKED.test(t) ? '' : t;
}

/** A message that ends with this and is shorter than CONTINUE_MAX characters is the app's, not the person's (an account switch's notice). */
export const CONTINUE_END = /Continue where you left off\.?\s*$/;
export const CONTINUE_MAX = 300;

/** Whether a message is a subagent's (or an agent inbox's) reply to its lead. */
export const isReply = (text: string): boolean => REPLY_HEAD.test(stripped(text));

/**
 * What to search memory by for a message of a session ('' for nothing to search by). A message from the session that
 * started this one (its brief, a lead's later message) is a request to work on: kept, without its first line. A choice the
 * person clicked ("I’ll go with: …") is kept, and so is a subagent's reply to its lead, by its title and what it says.
 * Not searched: a program's note that a background task ended, a coordination note, an account-switch notice, a
 * "Continue where you left off." or a note of the app. (cleanUser, for learning from what the person typed, also leaves
 * out the lead's messages.)
 */
export function requestText(text: string): string {
  let t = stripped(text);
  if (FROM_PARENT.test(t)) t = t.replace(FROM_PARENT, '').trim();
  // A subagent's reply says what was done, which is what the lead acts on next (commit it, ship it): measured on past
  // sessions (December 2026), notes given at such replies helped more often than notes given at a first message. Its head
  // line and the app's own lines around it ("It wrote no reply", "Its reply is long…") are not part of it.
  else if (REPLY_HEAD.test(t)) {
    // Its title says in a few words what the work was ("Translations, third pass"): it stays, the rest of the head goes.
    const title = REPLY_TITLE.exec(t)?.[1]?.trim() ?? '';
    const body = t.replace(REPLY_HEAD, '').replace(REPLY_NOISE, '').trim();
    t = body ? [title, body].filter(Boolean).join('\n') : '';
  }
  // Not searched (INJECTED_REQUEST), among others: a program's note that a background task ended. On past sessions it
  // found the procedures that came next (commit, release steps) but brought about three unrelated items for each that
  // helped, at over half of all messages; the rules for those steps come with the commands themselves (triggers.ts).
  if (!t || INJECTED_REQUEST.test(t) || isAppNotice(t)) return '';
  if (t.length < CONTINUE_MAX && CONTINUE_END.test(t)) return '';
  return t;
}
