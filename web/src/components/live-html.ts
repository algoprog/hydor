// Which ```html blocks of an agent's reply run in place (components/HtmlBlock) rather than show as code.

/** The word after ```html that runs the block in place: ```html live (or render, preview…). */
const LIVE = /^(live|render|preview|show|run|widget|demo|interactive|figure|app)$/i;

/**
 * The app's theme colours (var(--n-fg), var(--n-accent)…), which mean something only in the frame a live block runs in:
 * a block coloured with them was written to run there, whether or not its agent remembered the word.
 */
const APP_THEME = /var\(\s*--n-[a-z0-9-]/i;

/** Whether a ```html block (its info string after the language, and its code) runs in place; any other stays code. */
export function runsInPlace(meta: string, code: string): boolean {
  return meta.split(/\s+/).some((w) => LIVE.test(w)) || APP_THEME.test(code);
}
