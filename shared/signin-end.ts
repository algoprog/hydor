// When a Claude sign-in ends, in words: the card that asks to sign in again, Settings → Agents → Accounts, the notification
// and `hydor accounts` say it alike. claude.ai ends each sign-in about four weeks after it was made, however much it is used;
// Claude Code gives the latest time (`claude auth status`: loginExpiresAt), and says it can be up to three days sooner.
export const DAY_MS = 86_400_000;

/** How much sooner than the time Claude Code gives a sign-in may end. */
export const EARLY_MS = 3 * DAY_MS;
/** From when Hydor asks to sign in again: five days before the latest end, two before the earliest. */
export const SOON_MS = 5 * DAY_MS;

/** Whether the sign-in ends within the days in which Hydor asks to make it again. */
export const endsSoon = (endsAt: number | undefined, now = Date.now()): boolean => endsAt !== undefined && endsAt - now <= SOON_MS;

/** The days left until it can end and until it has: `from` is 0 once it can end any time (a quarter of a day early counts as the day). */
export function daysLeft(endsAt: number, now = Date.now()): { from: number; to: number } {
  return { from: Math.max(0, Math.floor((endsAt - EARLY_MS - now) / DAY_MS + 0.25)), to: Math.max(0, Math.ceil((endsAt - now) / DAY_MS)) };
}

/** "Its sign-in ends in 2 to 5 days." (or within some days, a day, any moment now). */
export function endsText(endsAt: number, now = Date.now()): string {
  const { from, to } = daysLeft(endsAt, now);
  if (!to) return 'Its sign-in ends any moment now.';
  if (from) return `Its sign-in ends in ${from} to ${to} days.`;
  return to === 1 ? 'Its sign-in ends within a day.' : `Its sign-in ends within ${to} days.`;
}
