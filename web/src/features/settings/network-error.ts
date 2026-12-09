/**
 * Whether the error a sign-in check came back with is one a proxy may cause: a computer that reaches the internet only
 * through one gets timeouts and refused connections from the agents' programs until it is set in Environment variables
 * (Settings → Agents → Accounts). The words are the programs' own, in English as the server passes them on.
 */
export const NETWORK_ERROR = /timed? ?out|timeout|ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|network|connect(ion)? (error|failed|refused)|error sending request|dns|could not resolve|certificate/i;

/** What Claude Code's check says when `claude auth status` printed nothing it could read: a hang or crash as much as a network. */
export const CLAUDE_STATUS_UNREAD = 'Could not read Claude Code sign-in status';

/**
 * `network`: the error reads like a network failure (say so). `maybe`: it says nothing of the cause but may well be one
 * (ask: "Behind a proxy?"). `null`: no hint.
 */
export function networkHint(error: string | undefined | null): 'network' | 'maybe' | null {
  if (!error) return null;
  if (NETWORK_ERROR.test(error)) return 'network';
  return error.includes(CLAUDE_STATUS_UNREAD) ? 'maybe' : null;
}
