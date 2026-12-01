// The cards of a reply whose data was not what their UI takes. The pages draw them all the same (shared/answer-ui/fit.ts),
// but the agent that wrote one knows nothing of it and writes the next the same way: a session wrote five empty tables in
// an hour after its conversation had been condensed. So once its turn has ended, each reply's cards are checked, and the
// agent hears with the next message what did not fit, with the data the UI takes.
import { answerUi } from '../../shared/answer-ui/index.ts';
import { uiBlocks } from '../../shared/answer-ui/blocks.ts';
import { cardSlips, fitCard, type Slip } from '../../shared/answer-ui/fit.ts';
import type { Deps, TurnInfo } from '../features/types.ts';
import { turnAt } from '../opinion/turns.ts';

/** How many UIs a note gives the data of, and how many things wrong with a card it names. */
const MAX_UIS = 3;
const MAX_SLIPS = 5;

const several = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`);

/** What does not fit, in words: "rows is missing; an entry of items has no fields pros, cons or price". */
export function slipText(slips: Slip[]): string {
  const parts: string[] = [];
  const extra = new Map<string, string[]>();
  const say = (t: string) => void (parts.includes(t) || parts.push(t));
  for (const x of slips) {
    const path = x.path.replace(/\[\d+\]/g, '[]');
    const at = path.lastIndexOf('.');
    const parent = at < 0 ? '' : path.slice(0, at).replace(/\[\]$/, '');
    const field = path.slice(at + 1);
    if (x.what === 'unknown') extra.set(parent, [...new Set([...(extra.get(parent) ?? []), field])]);
    else if (x.what === 'missing') say(parent ? `an entry of ${parent} needs ${field}` : `${field} is missing`);
    else say(`${/\[\]$/.test(path) ? `an entry of ${path.replace(/\[\]$/, '')}` : path} should be ${x.want}, not ${x.have}`);
  }
  for (const [parent, fields] of extra) parts.push(`${parent ? `an entry of ${parent}` : 'it'} has no ${fields.length > 1 ? 'fields' : 'field'} ${several(fields.slice(0, 8))}`);
  return [...parts.slice(0, MAX_SLIPS), ...(parts.length > MAX_SLIPS ? ['…'] : [])].join('; ');
}

/** What the agent should hear of a reply's cards; null when each fits (a field only left out is no reason to tell). */
export function cardNote(reply: string): string | null {
  const told = new Map<string, string>();
  for (const b of uiBlocks(reply)) {
    const spec = answerUi(b.name);
    if (!spec || told.has(spec.id)) continue;
    let data: unknown;
    try {
      data = JSON.parse(b.body);
    } catch {
      continue;
    }
    if (Array.isArray(data)) data = { items: data };
    if (!data || typeof data !== 'object') continue;
    const slips = cardSlips(spec, data);
    if (!slips.some((x) => x.what !== 'missing')) continue;
    const { raw } = fitCard(spec, data as Record<string, unknown>);
    told.set(spec.id, `- ${spec.id}${raw ? ' (it could not be drawn: its data shows as plain labels and values)' : ''}: ${slipText(slips)}. Its data:\n${spec.shape.trim()}`);
  }
  if (!told.size) return null;
  const list = [...told.values()];
  return [
    `In your last reply, ${list.length > 1 ? 'some cards did' : 'a card did'} not hold the data ${list.length > 1 ? 'their UIs take' : 'its UI takes'}. The app put right what it could, so the user saw it: no need to mention it, but write ${list.length > 1 ? 'them' : 'it'} as below from now on. Write a UI only with what find_ui says of it in front of you, never from its name alone: look it up before you first use it, and again once the conversation has been condensed.`,
    ...list.slice(0, MAX_UIS),
    ...(list.length > MAX_UIS ? [`- and ${[...told.keys()].slice(MAX_UIS).join(', ')}: look them up with find_ui.`] : []),
  ].join('\n');
}

/** What each session's agent hears with its next message. In memory: after a restart the next slip tells again. */
const waiting = new Map<string, string>();
const MAX_WAITING = 300;

/** A turn ended: its replies' cards are checked. */
export async function checkCards(t: TurnInfo, d: Pick<Deps, 'sessions'>): Promise<void> {
  if (t.external) return;
  const turn = turnAt((await d.sessions.timeline(t.key)).parser.items, t.endedAt);
  if (!turn) return;
  const note = cardNote(turn.items.flatMap((i) => (i.kind === 'assistant' && i.text.includes('ui') ? [i.text] : [])).join('\n\n'));
  if (!note) return;
  waiting.delete(t.key);
  waiting.set(t.key, note);
  for (const k of waiting.keys()) {
    if (waiting.size <= MAX_WAITING) break;
    waiting.delete(k);
  }
}

/** The note for a session's next message, once. */
export function takeCardNote(key: string): string | null {
  const note = waiting.get(key) ?? null;
  waiting.delete(key);
  return note;
}
