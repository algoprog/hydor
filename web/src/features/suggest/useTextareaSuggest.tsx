// Word suggestions in a plain textarea: the grey rest of the word after the caret (and the next word, dimmer) drawn by a
// mirror of the textarea laid over it, and the keys that take it; and, when "Fix whole sentences (preview)" is on, a sentence
// the person finishes corrected on a chip that Tab takes whole. A message box gives its ref, its value, its place (chat for a
// message to an agent, notes, docs, other) and what goes with the text; it draws `overlay` after the textarea inside the same
// positioned box, and offers each key press to `onKeyDown` first. The hook is textarea.tsx (the `grayling` package's pieces,
// joined to this app in controller.tsx); this file is where the app's boxes import it from.
export { useTextareaSuggest, type TextareaSuggest } from './textarea';
