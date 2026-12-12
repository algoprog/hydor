// Word suggestions joined to this app: the `grayling` package's suggester gets the request to the server, the switches from the stores, this
// tab's id (a new request cancels the tab's one before, on the server and on the engine too), what the app's look is (look.tsx), and where the
// counts and the words kept as typed go. `boxSuggester` makes one for a box (a textarea: textarea.tsx; Docs' editor: useDocSuggest.tsx) with its
// typo marks as whole sentences read them (sentence-fixer.ts); the chips Docs draws itself are here too.
import { X } from 'lucide-react';
import { createSuggest, newClientId, typedLetters } from 'grayling/react';
import { Suggester, type Adapter, type Outside, type View } from 'grayling/web';
import type { SentenceAnswer, SentenceRequest, SuggestRequest, SuggestResponse } from '@shared/suggest';
import { Kbd } from '../../components/ui';
import { api } from '../../lib/api';
import { useUI } from '../../lib/store';
import { attributes, classes, labels } from './look';
import { sentenceGate, typoFixesOf, type SentenceOutside, type TypoSource } from './sentence-fixer';
import { gateNow, keepWord, useSuggest, warmSuggest } from './store';
import { recordJudged, recordUsage } from './usage';

export type { Adapter };
export { typedLetters };

/** The key beside a word on a chip: the app's own. */
const kbd = (label: string) => <Kbd>{label}</Kbd>;

/** This tab's id. */
export const CLIENT = newClientId();

/** POST /api/suggest: an answer, or null when there is nothing to show (204). */
export const askServer = (req: SuggestRequest, signal: AbortSignal) => api<SuggestResponse | null>('/api/suggest', { method: 'POST', body: req, signal });

/** POST /api/suggest/correct: the corrected sentence, or null when there is nothing to show (204). */
export const askCorrection = (req: SentenceRequest, signal: AbortSignal) => api<SentenceAnswer | null>('/api/suggest/correct', { method: 'POST', body: req, signal });

/** What the boxes do again when the switches change: the settings and status from the server, and this browser's own switch. */
export const subscribe = (cb: () => void) => {
  const a = useSuggest.subscribe(cb);
  const b = useUI.subscribe((s, p) => s.wordSuggestions !== p.wordSuggestions && cb());
  return () => (a(), b());
};

/** What every box's suggester is given. */
const OUTSIDE: Outside = { send: askServer, gate: gateNow, client: CLIENT, count: recordUsage, judge: recordJudged, keep: keepWord };

/** What every box's whole sentences are given: the request, the switches as the stores have them, and this tab's id. */
export const SENTENCES: SentenceOutside = {
  send: askCorrection,
  client: CLIENT,
  gate: (place) => sentenceGate(gateNow(), !!useSuggest.getState().settings?.fixSentences, place),
};

/** The look shared by everything drawn (the chips, the marks, the grey words). */
export const LOOK = { classes, labels, kbd, attributes, icons: { close: <X size={13} aria-hidden="true" /> } };

export const { FixChip, MidChip } = createSuggest({ ...OUTSIDE, subscribe, warm: warmSuggest, ...LOOK });

/**
 * A word suggester for one box (`on` is told what to show whenever it changes), and its words typed wrong as whole sentences read them: a
 * sentence's set takes them in, and the ones dismissed with it (Esc) are not marked again in this box. Nothing is told to the engine about
 * those: unlike Esc on a word's own chip, the words are not said to be right.
 */
export function boxSuggester(adapter: Adapter, on: (v: View) => void): { ctl: Suggester; typos: TypoSource } {
  const dropped = new Set<string>();
  const send: Outside['send'] = async (req, signal) => {
    const r = await askServer(req, signal);
    return r?.fix?.typed && dropped.has(r.fix.typed.toLowerCase()) ? { ...r, fix: undefined } : r;
  };
  const ctl = new Suggester(adapter, on, { ...OUTSIDE, send });
  const without = (ats: number[]) => {
    if (!ats.length) return;
    ctl.marks = ctl.marks.filter((m) => !ats.includes(m.at));
    // (The box is the same: the suggester tells what it shows now, without the marks.)
    ctl.sync();
  };
  const typos: TypoSource = {
    list: (f) => typoFixesOf(ctl.marks, f),
    drop(ats) {
      for (const m of ctl.marks) if (ats.includes(m.at)) dropped.add(m.typed.toLowerCase());
      without(ats);
    },
    remove: without,
  };
  return { ctl, typos };
}
