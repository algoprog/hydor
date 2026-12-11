// Binds Claude Code's edit-check hook to one running Hydor run, without giving it the run's MCP token (as memory's hooks do:
// server/memory/hook-auth.ts). Signed for its purpose alone: it opens the aware-edit route, nothing else.
import crypto from 'node:crypto';
import { signWithKey } from '../links.ts';

/** The scoped bearer for one run's edit-check hook. */
export function awareHookToken(runId: string): string {
  return `${runId}.${signWithKey(`aware-hook:${runId}`).slice(0, 22)}`;
}

/** The run a bearer was signed for, or null. */
export function awareHookRunOf(token: string): string | null {
  const runId = token.split('.')[0];
  if (!/^[a-f0-9]{12}$/.test(runId)) return null;
  const expected = awareHookToken(runId);
  return expected.length === token.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token)) ? runId : null;
}
