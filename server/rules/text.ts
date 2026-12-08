// What an agent hears when a rule of the person's stops its step: kept apart from the store, so the programs' adapters
// (claude.ts, codex.ts) and Custom's own process can say it without loading the database.
import type { RuleVerdict } from '../../shared/rules.ts';

/** What the agent hears when a rule blocks its call. */
export const blockedText = (v: RuleVerdict) =>
  `A rule the user set blocks this (“${v.rule?.words ?? ''}”${v.rule ? `, ${v.rule.layer === 'everyone' ? 'for every agent' : `for this ${v.rule.layer}`}` : ''}): it was not done. Do not try it again or another way around the rule; carry on without it, or tell the user what you would need.`;

/** What the agent hears when the person said no to a call a rule asked about. */
export const declinedText = (v: RuleVerdict) => `A rule the user set asks first (“${v.rule?.words ?? ''}”), and the user said no: it was not done. Do not try it again; carry on without it, or ask the user.`;
