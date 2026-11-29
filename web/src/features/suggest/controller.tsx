// Word suggestions joined to this app: `createSuggest` of the `grayling` package gets the request to the server, the switches
// from the stores, this tab's id (a new request cancels the tab's one before, on the server and on the engine too), what the
// app's look is (look.tsx), and where the counts and the words kept as typed go. It gives the hook for a textarea, the
// suggester for a box that is not one (Docs' editor), and the chips Docs draws itself.
import type { ComponentProps } from 'react';
import { FixChip as BaseFixChip, MidChip as BaseMidChip, createSuggest, newClientId, typedLetters } from 'grayling/react';
import type { Adapter } from 'grayling/web';
import type { SuggestRequest, SuggestResponse } from '@shared/suggest';
import { Kbd } from '../../components/ui';
import { api } from '../../lib/api';
import { useUI } from '../../lib/store';
import { attributes, classes, labels } from './look';
import { gateNow, keepWord, useSuggest, warmSuggest } from './store';
import { recordJudged, recordUsage } from './usage';

export type { Adapter };
export type { TextareaSuggest } from 'grayling/react';
export { typedLetters };

/** The key beside a word on a chip: the app's own. */
const kbd = (label: string) => <Kbd>{label}</Kbd>;

/** This tab's id. */
export const CLIENT = newClientId();

/** POST /api/suggest: an answer, or null when there is nothing to show (204). */
export const askServer = (req: SuggestRequest, signal: AbortSignal) => api<SuggestResponse | null>('/api/suggest', { method: 'POST', body: req, signal });

/** What the boxes do again when the switches change: the settings and status from the server, and this browser's own switch. */
const subscribe = (cb: () => void) => {
  const a = useSuggest.subscribe(cb);
  const b = useUI.subscribe((s, p) => s.wordSuggestions !== p.wordSuggestions && cb());
  return () => (a(), b());
};

export const { useTextareaSuggest, makeSuggester } = createSuggest({
  send: askServer,
  gate: gateNow,
  subscribe,
  warm: warmSuggest,
  count: recordUsage,
  judge: recordJudged,
  keep: keepWord,
  client: CLIENT,
  classes,
  labels,
  kbd,
  attributes,
});

const look = { classes, labels, kbd, attributes };
/** The right word for one typed wrong, as this app draws it. */
export const FixChip = (p: ComponentProps<typeof BaseFixChip>) => <BaseFixChip {...look} {...p} />;
/** A word suggested inside a text, as this app draws it. */
export const MidChip = (p: ComponentProps<typeof BaseMidChip>) => <BaseMidChip {...look} {...p} />;
