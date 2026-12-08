// What a debate and a merge say to the models, and how their replies are read: the message each model gets in a
// round (the others' answers under letters, so nobody reads whose they are), its reply split into where it
// disagrees, its review comments and its answer, the helper's list of what is agreed and what is disputed, and
// the merge's message. Nothing here calls a model.
import { letterOf, type ArenaComment, type DebatePoint } from '../../shared/arena.ts';

/** What the diffs of a code debate may add to a message, per model and all together: the rest is cut, with a line saying so. */
export const DIFF_EACH = 24_000;
export const DIFF_ALL = 60_000;

export interface Shown {
  letter: string;
  text: string;
  /** The changes this model made in its worktree (a code match). */
  diff?: string;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}\n… (${s.length - n} more characters cut)` : s);

/** The answers (and diffs) of the other models, as one block of the message; the diffs share the room there is. */
function shownBlock(others: Shown[]): string {
  const each = Math.min(DIFF_EACH, Math.floor(DIFF_ALL / Math.max(1, others.length)));
  return others
    .map((o) => {
      const parts = [`### Answer ${o.letter}\n\n${o.text.trim() || '(no answer)'}`];
      if (o.diff !== undefined) parts.push(`#### Changes ${o.letter} made to the code\n\n\`\`\`diff\n${o.diff.trim() ? clip(o.diff.trim(), each) : '(no changes)'}\n\`\`\``);
      return parts.join('\n\n');
    })
    .join('\n\n');
}

/** The message a model gets in round `n` of `rounds`: the others' latest answers, and how to reply. `review`: a code match (each model's changes in its own worktree). */
export function roundMessage(o: { n: number; rounds: number; request: string; others: Shown[]; review: boolean }): string {
  const code = o.review;
  const lines = [
    `[Arena debate · round ${o.n} of ${o.rounds}]`,
    '',
    `You and ${o.others.length === 1 ? 'another model were' : `${o.others.length} other models were`} given the same request. ${o.others.length === 1 ? 'Its' : 'Their'} latest ${o.others.length === 1 ? 'answer is' : 'answers are'} below${code ? ', with the changes each made to its own copy of the code' : ''}. Yours is the one you gave above.`,
    '',
    'The request:',
    '',
    o.request.trim(),
    '',
    shownBlock(o.others),
    '',
    `Read ${o.others.length === 1 ? 'it' : 'them'} the way a careful reviewer would, wanting the best answer rather than defending yours. Where ${o.others.length === 1 ? 'it is' : 'they are'} right and you were wrong or missed something, say so and change yours. Where ${o.others.length === 1 ? 'it is' : 'they are'} wrong, say why and keep yours. Then reply in exactly this form:`,
    '',
    '## Where I disagree',
    `One bullet per point, starting with the letter of the answer it is about ("A: …"), and why. Write "Nothing" when you agree with ${o.others.length === 1 ? 'it' : 'all of them'}.`,
  ];
  if (code)
    lines.push(
      '',
      '## Review comments',
      `One bullet per comment on the changes you read, as "A: path/to/file.ext:42 — what is wrong or could be better" (leave out the line number for a whole file). Write "Nothing" when there is none. ${o.n < o.rounds ? 'You may also change your own files now where a reviewed idea is better; the next round shows what you did.' : 'You may also change your own files now where a reviewed idea is better.'}`,
    );
  lines.push('', '## My answer', `Your complete answer as you now stand by it${code ? ', describing your changes as they are now' : ''}: changed where the others convinced you, unchanged where they did not. Do not refer to this debate inside it.`);
  return lines.join('\n');
}

/** The marker a round's message begins with: how a turn is told to be that round's. */
export const roundMarker = (n: number, rounds: number) => `[Arena debate · round ${n} of ${rounds}]`;

/** A reply to a round, in its parts. A reply that does not keep to the form is taken whole as the answer. */
export function readReply(text: string, ids: { letter: string; key: string }[]): { text: string; disagrees?: string; comments?: ArenaComment[] } {
  const sections: { name: string; at: number; body: number }[] = [];
  const re = /^#{1,4}[ \t]*(where i disagree|review comments?|my (?:revised |final )?answer|revised answer)[ \t:]*$/gim;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) sections.push({ name: /answer/i.test(m[1]) ? 'answer' : /review/i.test(m[1]) ? 'review' : 'disagree', at: m.index, body: m.index + m[0].length });
  const part = (name: string) => {
    const i = sections.findIndex((s) => s.name === name);
    return i < 0 ? undefined : text.slice(sections[i].body, sections[i + 1]?.at ?? text.length).trim();
  };
  const answer = part('answer');
  const disagrees = part('disagree');
  const review = part('review');
  const gone = (s?: string) => !s || /^(nothing|none|no)\b\.?$/i.test(s.trim());
  const comments = review && !gone(review) ? commentsOf(review, ids) : [];
  return {
    text: (answer ?? text).trim(),
    ...(disagrees && !gone(disagrees) ? { disagrees } : {}),
    ...(comments.length ? { comments } : {}),
  };
}

/** The bullets of a review as comments: "A: src/a.ts:42 — text". A bullet that names no file stays out. */
export function commentsOf(review: string, ids: { letter: string; key: string }[]): ArenaComment[] {
  const out: ArenaComment[] = [];
  const re = /^\s*(?:[-*•]|\d+[.)])\s*(?:\*{0,2}\(?([A-C])\)?\*{0,2}\s*[:·\-–—)]\s*)?`?([^\s`:]+\.[A-Za-z0-9]+)(?::(\d+)(?:-\d+)?)?`?\s*(?:[:\-–—]+)\s*(.+)$/;
  for (const line of review.split('\n')) {
    const m = re.exec(line);
    if (!m) continue;
    const on = m[1] ? ids.find((i) => i.letter === m[1].toUpperCase())?.key : ids.length === 1 ? ids[0].key : undefined;
    if (!on) continue;
    out.push({ on, file: m[2], ...(m[3] ? { line: Number(m[3]) } : {}), text: m[4].trim() });
  }
  return out;
}

// ---- what is agreed and disputed ------------------------------------------------------------------------------

export const POINTS_SYSTEM =
  'You read the answers several models gave to the same request, after they read each other’s, and list what they agree on and what they still disagree on. ' +
  'Answer with one JSON object and nothing else: {"agreed": ["…"], "disputed": [{"point": "…", "views": {"A": "what A holds", "B": "what B holds"}}]}. ' +
  'Each item is one claim or decision in a short sentence (under 25 words), about substance, not wording or style. "agreed": what every answer holds. "disputed": where answers conflict; "views" gives each answer’s position, only for the answers that take one. At most 8 items in each list. Empty lists when there is nothing.';

export function pointsPrompt(request: string, answers: { letter: string; text: string }[]): string {
  return `The request:\n\n${clip(request.trim(), 3000)}\n\n${answers.map((a) => `### Answer ${a.letter}\n\n${clip(a.text.trim() || '(no answer)', 8000)}`).join('\n\n')}`;
}

/** The helper's JSON as points, checked: strings only, each short, no more than 8, views by the key of the session they belong to. */
export function readPoints(raw: unknown, ids: { letter: string; key: string }[]): { agreed: string[]; disputed: DebatePoint[] } {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { agreed?: unknown; disputed?: unknown };
  const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 300) : '');
  const agreed = (Array.isArray(o.agreed) ? o.agreed : []).map(str).filter(Boolean).slice(0, 8);
  const disputed: DebatePoint[] = [];
  for (const p of (Array.isArray(o.disputed) ? o.disputed : []).slice(0, 8)) {
    const q = (typeof p === 'string' ? { point: p } : p) as { point?: unknown; text?: unknown; views?: unknown };
    const text = str(q.point ?? q.text);
    if (!text) continue;
    const views: { key: string; view: string }[] = [];
    if (q.views && typeof q.views === 'object')
      for (const [l, v] of Object.entries(q.views as Record<string, unknown>)) {
        const key = ids.find((i) => i.letter === l.trim().toUpperCase())?.key;
        const view = str(v);
        if (key && view) views.push({ key, view });
      }
    disputed.push({ text, ...(views.length ? { views } : {}) });
  }
  return { agreed, disputed };
}

// ---- the merge ------------------------------------------------------------------------------------------------

/**
 * The merge's message, for the model that writes it in a session of its own. `disputed`: what the debate's last
 * round left disputed (none when there was no debate). `folder`: the letter of the answer whose changes are in the
 * folder it works in (a code match), with the others' changes as diffs in `answers`.
 */
export function mergeMessage(o: { request: string; answers: Shown[]; disputed: DebatePoint[]; agreed: string[]; folder?: string }): string {
  const code = o.folder !== undefined;
  const lines = [
    '[Arena merge]',
    '',
    `${o.answers.length} models were given the same request${code ? ', each in a copy of the code of its own' : ''}. Write one answer from the best of each.`,
    '',
    'The request:',
    '',
    o.request.trim(),
    '',
    shownBlock(o.answers),
  ];
  if (o.agreed.length || o.disputed.length) {
    lines.push('', '### What a debate between them settled');
    if (o.agreed.length) lines.push('', 'Agreed:', ...o.agreed.map((a) => `- ${a}`));
    if (o.disputed.length) lines.push('', 'Still disputed:', ...o.disputed.map((d) => `- ${d.text}${d.views?.length ? ` (${d.views.map((v) => `${v.view}`).join(' / ')})` : ''}`));
  }
  lines.push(
    '',
    code
      ? `The folder you work in holds the changes of answer ${o.folder}, not yet committed. Apply the best ideas of the other answers' changes to the files here (shown above as diffs), keep what is better in the changes already here, and run what checks the project has. Your answer says what you did.`
      : 'Take the best of each: where the answers agree, say it once; where they differ, choose the better and say why only if it matters to the reader. Do not average them into something none of them said.',
    '',
    'After each part that comes from one or more of the answers, put where it came from in square brackets: [from A], [from B, C]. A part that is yours and in none of them is marked [new]. Write it as the final answer to the request, in the form the request asks for.',
    '',
    'End with a section headed "## Still disputed": one bullet for each point where the answers disagree and the evidence does not settle it, or "Nothing" when there is none.',
  );
  return lines.join('\n');
}

export const MERGE_MARKER = '[Arena merge]';

export { letterOf };
