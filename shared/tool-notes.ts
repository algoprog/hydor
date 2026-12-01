// What an app's own tools and Claude Code add to the answer of a failed call, for the agent alone: the app's note on what
// the tool takes (server/agent/calls.ts misfitNote) and Claude Code's notes on a schema that was not in its prompt. People
// reading the conversation are shown the answer without them. No regular expression runs over the whole text: answers can
// be hundreds of kilobytes, so only lastIndexOf, startsWith and endsWith touch it.

/** How the app's own note on a call that did not fit starts. */
export const MISFIT = 'This call did not fit what';

const MISFIT_END = 'Call it again that way.';
const OPEN = '<tool_use_error>';
const CLOSE = '</tool_use_error>';

// Claude Code 2.1.333: three notes at the very end of a failed call's text (A with the schema, A2 without it, B), each whole.
const A = "This tool's input schema was not in your prompt when you called it.";
const A_HEAD = ' The input schema is: ';
const A_MID = '\nIf your input does not match this schema, correct it and call the tool again. If it matches, the error above has another cause. If the corrected call fails the same way, call ToolSearch with query "select:';
const A2_HEAD = ' If the error above is about the input, call ToolSearch with query "select:';
const A_TAIL = /^[^"\s]*" to load the tool, then call it again\.$/;
const B = "This tool's schema was not sent to the API — it was not in the discovered-tool set derived from message history.";
const B_HEAD = ' Without the schema in your prompt, typed parameters (arrays, numbers, booleans) get emitted as strings and the client-side parser rejects them. Load the tool first: call ToolSearch with query "select:';
const B_END = '", then retry this call.';
const B_REF = " For reference, this tool's input schema is: {";

/** Where the last note that opens with `first` starts (after its blank line), or -1; it counts at the text's very start too. */
function lastNote(t: string, first: string): number {
  const i = t.lastIndexOf(`\n\n${first}`);
  if (i >= 0) return i;
  return t.startsWith(first) ? 0 : -1;
}

/** Where the last whole note of Claude Code starts (the cut), or -1: quoted sentences in the middle of a text are not a note. */
function claudeNote(t: string): number {
  for (const first of [A, B]) {
    const i = lastNote(t, first);
    if (i < 0) continue;
    const body = t.slice(i === 0 && t.startsWith(first) ? 0 : i + 2);
    if (first === A && wholeA(body)) return i;
    if (first === B && wholeB(body)) return i;
  }
  return -1;
}

function wholeA(body: string): boolean {
  const rest = body.slice(A.length);
  if (rest.startsWith(A2_HEAD)) return A_TAIL.test(rest.slice(A2_HEAD.length));
  if (!rest.startsWith(A_HEAD)) return false;
  const j = rest.lastIndexOf(A_MID);
  return j >= A_HEAD.length && A_TAIL.test(rest.slice(j + A_MID.length));
}

function wholeB(body: string): boolean {
  const rest = body.slice(B.length);
  if (!rest.startsWith(B_HEAD)) return false;
  const tail = rest.slice(B_HEAD.length);
  const end = tail.indexOf(B_END);
  // The tool's name has no space or quote; "For reference" and the schema may follow, whole to the end.
  if (end < 0 || end > 200 || /[\s"]/.test(tail.slice(0, end))) return false;
  const after = tail.slice(end + B_END.length);
  return after === '' || (after.startsWith(B_REF) && after.endsWith('}'));
}

/** Where the app's own note starts, or -1; the text must end with its closing words. */
function appNote(t: string): number {
  if (!t.endsWith(MISFIT_END)) return -1;
  const i = t.lastIndexOf(`\n\n${MISFIT} `);
  if (i >= 0) return i;
  return t.startsWith(`${MISFIT} `) ? 0 : -1;
}

/** Whether a failed call's answer says the call did not fit (misfitNote). */
export function misfitted(text: string): boolean {
  let t = unwrap(text).trimEnd();
  for (let n = 0; n < 8; n++) {
    if (appNote(t) >= 0) return true;
    const c = claudeNote(t);
    if (c < 0) return false;
    t = t.slice(0, c).trimEnd();
  }
  return false;
}

/** The text inside a whole-text <tool_use_error> wrapper, or the text itself. */
function unwrap(text: string): string {
  const t = text.trim();
  return t.startsWith(OPEN) && t.endsWith(CLOSE) ? t.slice(OPEN.length, t.length - CLOSE.length) : text;
}

/** A failed call's answer without what was added to it for the agent alone: the app's note on what the tool takes, and Claude Code's notes on a schema that was not in its prompt. */
export function forPeople(text: string): string {
  let t = text;
  let changed = false;
  const bare = unwrap(t);
  if (bare !== t) {
    t = bare;
    changed = true;
  }
  for (let n = 0; n < 8; n++) {
    const s = t.trimEnd();
    let cut = claudeNote(s);
    if (cut < 0) cut = appNote(s);
    if (cut < 0) break;
    t = s.slice(0, cut);
    changed = true;
  }
  return changed ? t.trimEnd() : text;
}
