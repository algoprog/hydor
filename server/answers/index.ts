// Answer UIs (shared/answer-ui): an agent shows part of its reply as a card, a table, a chart, a map, a gallery or a small
// tool, by writing a ```ui <name> block of JSON that the pages draw in place (web/src/components/answer); an answer with
// several parts may hold several, and a session as many as its answers need. Every agent hears how when it starts
// (server/formatting): what a UI is for and the kinds there are, not their names. This gives it find_ui, which finds the
// UIs that fit what its answer shows, or each of its parts (search.ts: by words and by meaning): the best few a line each,
// and the data and an example of the best, so it can fill them in and sees what else fits. With each message the app
// names the few UIs its words find (suggest.ts). Cards whose data was written another way are told to the agent with the
// next message (slips.ts).
import { ANSWER_UI_GROUPS, ANSWER_UIS, answerUi, type AnswerUiSpec } from '../../shared/answer-ui/index.ts';
import type { Feature, RunTool } from '../features/types.ts';
import { dataRoutes } from './data.ts';
import { findUis, UI_K, UI_MAX } from './search.ts';
import { checkCards, takeCardNote } from './slips.ts';
import { suggestsFor, suggestUis } from './suggest.ts';
import { CONSOLE_ID } from '../agents/acp.ts';
import { sessionExtra } from '../sessionExtra.ts';

/** How agents write any UI: said once at the top of what find_ui returns. */
export const HOW_TO_WRITE = [
  'To show one, write it in your reply where it should appear: a line ```ui <name>, its data as one JSON object, then a line ``` . It draws in place as you write.',
  'In the types: md is Markdown (bold, links, `code`, $maths$); image is a picture’s address from a search, find_media or a page you read (never a guessed one), or a path on this computer; url is the address of that thing’s own page, from a search or a page you read (never a guessed one): fill it for each thing the user may want to open, and its name links to it; date is YYYY-MM-DD, time HH:MM, datetime YYYY-MM-DDTHH:MM; tone is "good", "warn", "bad", "info" or "neutral"; a field with ? may be left out. Give numbers as numbers. The example only shows the form: fill it with your own answer’s content.',
  'An answer with several parts may hold several blocks, each where it belongs, with a line of text between them. This holds for every answer in the conversation: in later turns use these UIs again without looking them up (the same UI again with its data brought up to date, too) while this is still in your context, and call find_ui again whenever an answer needs others, or once the conversation has been condensed: each UI has fields of its own, so never write one from its name alone.',
  'Keep a sentence or two of text with them, and do not repeat their content in words.',
].join(' ');

/**
 * How a card reads its numbers from a saved spreadsheet or a data file (shared/answer-ui/data-ref.ts): said once,
 * after the UIs, when find_ui gives one that can.
 */
export const REF_HOW = [
  'Reading numbers from a spreadsheet or a file: the UIs above that say "Or from a spreadsheet or a file" take, in place of their values, where the numbers are and what of them to show, and read them each time they are shown (a card pinned to a board stays current with its spreadsheet). Use it when the numbers live in a spreadsheet the user saved or in a data file, when there are more than a few dozen rows, or for a card the user may pin and keep; type the values in for a few numbers of your own.',
  '- from: {"sheet": "Shop numbers", "range": "Sales"}: a saved spreadsheet by its name or id; range a tab’s name for all of it (rows added later are read too: best for a card to keep), whole columns ("Sales!A:D"), cells ("Sales!A1:D400": those alone) or a named range; the first tab unless set; the first row holds the headings. Or {"file": "data/sales.csv"}: a CSV, TSV, JSON, JSONL or GeoJSON file in the session’s folder (a path from it) or its project’s (a full path), up to 50 MB (JSON 20 MB) and 1,000,000 rows.',
  '- Columns by their headings, as they are or summed up: sum(Revenue), avg, median, count() (rows), count(Revenue) (filled cells), distinct (different values), min, max, first, last; "… as Label" names one. Grouped rows give a column that is not grouped by its first value.',
  "- where: a filter such as \"Region = 'EU' and Revenue > 1000\": = != < <= > >=, in ('A', 'B'), contains 'x', starts with, ends with, is empty, is not empty, between 1 and 5, and, or, not, brackets. Words go in single quotes and match in any case; a heading with spaces goes in [brackets]; dates written 2026-01-31 compare in order.",
  '- groupBy: a heading (or a list): a row for each of its values. sort: a heading or what the card shows, "-" first for the highest first ("-sum(Revenue)"). limit: how many rows.',
  'Read the headings first (get_page for a spreadsheet, the first lines of a file) so the names match. The card names its source and when it was read; a name that does not match shows in it as a plain message, so check the card drew.',
].join('\n');

/** The rules for reading from a source, when any of these UIs can. */
const refHow = (specs: AnswerUiSpec[]) => (specs.some((s) => s.ref) ? [REF_HOW] : []);

/** How many parts of one answer find_ui looks for at once. */
export const MAX_QUERIES = 6;
/**
 * What find_ui gives for what an answer shows: the best UI_K for a lone query and fewer for each of several parts (UI_MAX
 * lines in all), a line each, with the data and an example of only the best (FULL for a lone query, one for each part,
 * SPECS in all with the ones named), so an agent sees what else fits without the whole of each in its context; another
 * one's data is a find_ui by name away. In real sessions agents used the ones described in full.
 */
const FULL = 2;
const SPECS = 6;
/** The most UIs given by name at once. */
const NAMED_MAX = 12;
const lineOf = (s: AnswerUiSpec) => `${s.id}: ${s.title}. ${s.use}`;

/** A UI as find_ui gives it: its name and title, what it is for, its data's type and an example of it. */
export function describeUi(s: AnswerUiSpec, example = true): string {
  return [
    `## ${s.id}: ${s.title}`,
    s.use,
    'Data:',
    s.shape,
    ...(example ? ['Example:', `\`\`\`ui ${s.id}`, JSON.stringify(s.example), '```'] : []),
    ...(s.ref ? ['Or from a spreadsheet or a file (how: at the end), in place of its values:', s.ref.shape, ...(example ? ['Example:', `\`\`\`ui ${s.id}`, JSON.stringify(s.ref.example), '```'] : [])] : []),
  ].join('\n');
}

/** Every UI by name, group by group: what find_ui says when nothing matched, to pick from by name. */
export function allUiNames(): string {
  return ANSWER_UI_GROUPS.map((g) => {
    const list = ANSWER_UIS.filter((s) => s.group === g.id);
    return list.length ? `${g.label}: ${list.map((s) => `${s.id} (${s.title.toLowerCase()})`).join(', ')}` : '';
  })
    .filter(Boolean)
    .join('\n');
}

export function findUiTool(): RunTool {
  return {
    name: 'find_ui',
    annotations: { readOnlyHint: true },
    description: [
      `Finds the app's answer UIs that fit what your answer shows, among ${ANSWER_UIS.length} (cards, comparison tables, charts, maps, recipes, forecasts, itineraries, timelines, quizzes, calculators, galleries, product grids, code and more), with the data the best take and an example, so you can show your answer in one: a \`\`\`ui <name> block of JSON in your reply, drawn in place in the app's look.`,
      `Give query: what the answer shows, in a few words with a synonym or two ("compare three laptops by price and battery", "weather forecast for the week", "places to eat on a map"). It searches by words and by meaning; you get the best ${UI_K}, a line each, the first ${FULL} with the data each takes and an example (k for more or fewer); get another one's data by its name.`,
      `For an answer with several parts that each want a UI of their own, give queries instead, one for each part (["day-by-day trip itinerary", "weather forecast", "packing list"], up to ${MAX_QUERIES}): you get the best few for each, a line each, the best of each with its data and an example. Give names to get the UIs you already know you want by name (["comparison", "follow-ups"]), with or without queries for the other parts.`,
      'Call it in any turn of the conversation, as often as answers need: a part of an answer that is something to look at, compare, choose from, follow, try or practise reads better in a UI than in prose. Plain conversation, short answers and code changes stay text.',
    ].join(' '),
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'What the answer shows, in a few words.' },
        queries: { type: 'array', items: { type: 'string' }, description: `The parts of one answer that each want a UI, a few words each (up to ${MAX_QUERIES}).` },
        k: { type: 'number', description: `How many to get for each (1 to ${UI_MAX}; ${UI_K} for a query, a share of ${UI_MAX} for each of queries, unless set).` },
        names: { type: 'array', items: { type: 'string' }, description: 'UIs to get by name (the ones you know you want), alone or beside query or queries.' },
      },
    },
    async run(args, ctx) {
      // One name or one part may come as text.
      const listed = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? [v] : []);
      const names = listed(args.names).map(String).filter((n) => n.trim());
      const named = [...new Map(names.map((n) => answerUi(n)).filter((s): s is AnswerUiSpec => !!s).map((s) => [s.id, s])).values()].slice(0, NAMED_MAX);
      const unknown = names.filter((n) => !answerUi(n));
      const multi = listed(args.queries).length > 0;
      const parts = [...new Set([...listed(args.queries), ...listed(args.query)].map((q) => String(q ?? '').trim()).filter(Boolean))].slice(0, MAX_QUERIES);
      if (names.length && !parts.length) {
        if (!named.length) return { text: `No answer UI is called ${unknown.map((n) => `“${n}”`).join(', ')}. The UIs:\n${allUiNames()}`, isError: true };
        return [HOW_TO_WRITE, unknown.length ? `(No UI is called ${unknown.map((n) => `“${n}”`).join(', ')}.)` : '', ...named.map((s) => describeUi(s)), ...refHow(named)].filter(Boolean).join('\n\n');
      }
      if (!parts.length) return { text: 'Give query (what your answer shows, in a few words), queries (one for each part) or names.', isError: true };
      return fits(ctx.deps.db, named, unknown, parts, multi, Math.round(Number(args.k)) || 0);
    },
  };
}

/**
 * What the queries find, after the UIs named: each part's best few a line each, best first, and the best of each
 * described in full (FULL of a lone query's), each UI once.
 */
async function fits(db: Parameters<typeof findUis>[0], named: AnswerUiSpec[], unknown: string[], parts: string[], multi: boolean, k: number): Promise<string> {
  const several = parts.length > 1 || multi;
  const per = k ? Math.max(1, Math.min(UI_MAX, k)) : several ? Math.max(3, Math.min(UI_K, Math.floor(UI_MAX / parts.length))) : UI_K;
  const full = several ? 1 : FULL;
  const taken = new Set(named.map((s) => s.id));
  const each = await Promise.all(parts.map(async (q) => ({ q, found: (await findUis(db, q, Math.min(UI_MAX, per + named.length))).found.filter((f) => !taken.has(f.spec.id)).slice(0, per) })));
  if (!each.some((e) => e.found.length) && !named.length) {
    const asked = parts.length > 1 ? `any of ${parts.map((q) => `“${q}”`).join(', ')}` : `“${parts[0]}”`;
    return `No answer UI matched ${asked}: answer in text, or call find_ui with other words, or by name. The UIs, by group:\n${allUiNames()}`;
  }
  const described: AnswerUiSpec[] = [];
  for (let r = 0; r < full; r++)
    for (const e of each) {
      const s = e.found[r]?.spec;
      if (s && !described.some((d) => d.id === s.id) && described.length + named.length < SPECS) described.push(s);
    }
  const below = new Set(described.map((s) => s.id));
  const list = (e: (typeof each)[number]) => (e.found.length ? e.found.map((f, i) => `${i + 1}. ${lineOf(f.spec)}${below.has(f.spec.id) ? ' (described in full below: ready to use)' : ''}`).join('\n') : 'None fits: text.');
  const namedHead = named.length ? `The UIs you named (${named.map((s) => s.id).join(', ')}) are described below. ` : '';
  const head = several
    ? `${namedHead}The answer UIs that fit each part of your answer, best first. The best of each part is described in full below (its data and an example), ready to use without asking again; only for another one listed, call find_ui with its name for its data. Use the one that fits each part best, or text where none does.`
    : `${namedHead}The answer UIs that fit “${parts[0]}”, best first (${each[0].found.length} of ${ANSWER_UIS.length}); those marked are described in full below (their data and an example), ready to use without asking again. Only for another one listed, call find_ui with its name for its data. Use the one that fits best, or none if none does; find_ui with other words finds others.`;
  const lists = several ? each.map((e) => `“${e.q}”:\n${list(e)}`) : [list(each[0])];
  const notes = unknown.length ? [`(No UI is called ${unknown.map((n) => `“${n}”`).join(', ')}.)`] : [];
  return [head, ...lists, HOW_TO_WRITE, ...notes, ...named.map((s) => describeUi(s)), ...described.map((s) => describeUi(s)), ...refHow([...named, ...described])].join('\n\n');
}

/** Custom, Hydor's own agent, which hears what goes with a message with its turn (turnNotes). */
const isCustom = (s: { agent?: string; acpAgent?: string } | null | undefined) => s?.agent === 'acp' && s.acpAgent === CONSOLE_ID;

export const answers: Feature = {
  id: 'answers',
  // Cards that read their data from a saved spreadsheet or a data file (data.ts).
  routes: dataRoutes,
  tools: () => [findUiTool()],
  // The cards of the turn's replies that did not hold what their UI takes, with the next message.
  turnEnd: checkCards,
  beforeMessage: (key) => takeCardNote(key),
  // The few UIs a message's words find, with it (suggest.ts): Claude Code, Codex and the other agents' programs here,
  // Custom with its turn, unless its model is a small one, told nothing of UIs.
  aboutMessage(text, key, d) {
    const s = d.sessions.summary(key);
    if (!s || isCustom(s) || !suggestsFor(sessionExtra(d.db, key))) return null;
    return suggestUis(d.db, text);
  },
  turnNotes: (s, d) => (s.lean || !suggestsFor(s.extra) ? null : suggestUis(d.db, s.query)),
};
