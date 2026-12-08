// Custom's side of the person's rules (server/rules): before each tool it asks the app (POST <runtime>/rules), which answers
// with the verdict, holding the request while a rule's card asks the person. It never fails open: when the app does not
// answer, it tries again for half a minute, then refuses the step.

export interface RulesAnswer {
  /** A rule allows it, or the person said yes to a rule's card: Custom does not ask again. */
  ok?: boolean;
  /** A rule blocks it, or the person said no: the step is refused with this text. */
  refuse?: string;
}

export const RULES_UNANSWERED = 'Hydor could not check this step against the user’s rules (the app did not answer), so it was not done. Try again in a minute; if it keeps failing, tell the user.';

export async function askRules(runtime: string, body: { tool: string; args: Record<string, unknown>; cwd: string }, signal: AbortSignal, o: { tries?: number; waitMs?: number } = {}): Promise<RulesAnswer> {
  const tries = o.tries ?? 30;
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(`${runtime}/rules`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
      if (r.ok) {
        const d = (await r.json()) as { action?: unknown; text?: unknown };
        if (d.action === 'block') return { refuse: String(d.text || 'A rule the user set blocks this: it was not done.') };
        return d.action === 'allow' ? { ok: true } : {};
      }
    } catch {}
    if (signal.aborted) return { refuse: 'Stopped' };
    if (n >= tries) return { refuse: RULES_UNANSWERED };
    await new Promise((resolve) => setTimeout(resolve, o.waitMs ?? 1000));
  }
}
