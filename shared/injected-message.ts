// The openings of what the app, other sessions and the programs put into a session's user turn: never what the person typed.
// Shared by what learns from the person's words (server/memory/typed.ts) and by the activity stats' count of typed messages.
// What the app, other sessions and the programs put into a user's turn (never typed).
export const INJECTED_PARTS = [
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

/** A message that ends with this and is shorter than CONTINUE_MAX characters is the app's, not the person's (an account switch's notice). */
export const CONTINUE_END = /Continue where you left off\.?\s*$/;
export const CONTINUE_MAX = 300;

const INJECTED = new RegExp(INJECTED_PARTS.join('|'));

/** Whether the app, another session or a program put this message into the turn (a run's task, a notice, a subagent's reply, a lead's brief). */
export function isInjectedMessage(text: string): boolean {
  const t = text.trim();
  return INJECTED.test(t) || (t.length < CONTINUE_MAX && CONTINUE_END.test(t));
}
