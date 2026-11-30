// How word suggestions look and read in this app: the `grayling` package draws the grey words, the marks and the chips, and
// these are the class names (this app's Tailwind classes, so that they look as the rest of the app does), the words (spelled out
// here so that the app's translations find them), and the attributes the app's own parts look for. (The key beside a word is
// the app's own <Kbd>: controller.tsx.)
import type { Attributes, Classes, Labels } from 'grayling/web';

const BOX = 'flex items-stretch overflow-hidden rounded-lg border border-line bg-elevated text-[13px] leading-none shadow-[0_1px_4px_rgb(0_0_0/0.2)]';
const PART = 'flex min-h-7 items-center gap-2 px-2.5 text-fg-2 hover:bg-bg-2 [@media(hover:none)]:min-h-10 [@media(hover:none)]:px-3';

/** The class of every element drawn. */
export const classes: Classes = {
  // The layer over a textarea that holds the grey words, and the one that holds the marks (the text unseen).
  mirror: 'pointer-events-none absolute box-border overflow-hidden break-words',
  grey: 'text-fg-3',
  greyNext: 'text-fg-3/50',
  marks: 'pointer-events-none absolute box-border overflow-hidden break-words text-transparent',
  // A word typed wrong: a faint tint, and a dotted line under it.
  mark: 'rounded-[3px] bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] underline decoration-warn decoration-dotted decoration-2 underline-offset-2',
  // The fixed layer in the page's body, and inside it what fades in (styles.css).
  layer: 'fixed',
  chip: 'suggest-chip',
  chipBox: BOX,
  chipBar: 'w-[3px] shrink-0 bg-warn',
  chipPart: PART,
  chipStrong: 'font-semibold text-fg',
  chipTyped: 'text-fg',
  chipRest: 'text-fg-3',
  chipDim: 'opacity-40',
  kbd: '',
  // The × that keeps a word as typed (drawn with the app's own icon: controller.tsx).
  chipClose: 'flex min-w-6 items-center justify-center pr-1.5 pl-1 text-fg-3 hover:text-fg [@media(hover:none)]:min-w-10',
};

/** The words: sentences with the word in them as one string each, so that each is translated whole. */
export const labels: Labels = {
  replace: (word) => `Replace with ${word}`,
  keep: () => 'Keep as typed',
  complete: (word) => `Complete with ${word}`,
  tab: () => 'Tab',
  // What a screen reader is told about a suggestion that has stood a moment (the key is `tab` above).
  suggestion: (word, key) => `Suggestion: ${word}. ${key} takes it.`,
  correction: (word, typed, key) => `Correction: ${word} for ${typed}. ${key} takes it.`,
};

/** What the app's own parts look for: the tip about these words (features/tips) points at them, and a click on a chip leaves the caret where it is. */
export const attributes: Attributes = {
  // The box lets the pointer through, so the tip's hit test looks at the text box under it.
  grey: { 'data-tip': 'suggest', 'data-tip-through': '' },
  chip: { 'data-suggest-chip': '', 'data-keeps-editing': '' },
  marks: { 'data-suggest-marks': '' },
};
