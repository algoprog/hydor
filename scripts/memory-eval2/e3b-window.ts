// E3b: how many `remember` calls would be "exposed" (outside data in what the agent has in front of it) under three windows, and how many
// basis-user calls carry a quote the binding accepts. No helper calls: the transcripts are read through the app's own timeline parser
// (ClaudeParser), and the three windows are cut from the items before each call with the build's own provenance.ts (outsideStep,
// outsideMessage, itemsInContext's compaction test, isTyped, typedText, verifyQuote, quoteSays, bindingQuote).
//   (a) since the user last typed (the old rule: items after the last typed message; the whole timeline if none)
//   (b) since the last condensing (the new rule, itemsInContext: all of the timeline when there was none)
//   (c) the last 3 typed messages (from the third from last), or since the condensing if that is nearer
// "Outside data" is the build's: its tools (outsideStep) and a subagent's reply or an app's answer (outsideMessage), the same for all
// three windows, so the windows are the only difference. `when` and `hard` are the call's own arguments (an exposed note loses them).
// The calls of the transcripts carry no `quote` (the argument is new), so "a quote the binding accepts" is: some sentence (or two
// neighbouring sentences, or the whole message up to 500 characters) of the messages the user typed before the call, in this session or
// its lead's, that verifyQuote finds in them and quoteSays accepts for the note's text; a ceiling on what an agent that quoted well would have had.
//   node e3b-window.js            OUT/report/e3b-window.{md,json}
import fs from 'node:fs';
import path from 'node:path';
import { OUT, writeJson } from './common.ts';
import { calls, extraOf, lastBefore, nthLastBefore, parse, quoteInfo, type QuoteInfo } from './windows.ts';

type Win = 'a' | 'b' | 'c';
interface Row {
  basis: string;
  hasWhen: boolean;
  hard: boolean;
  error: boolean;
  child: boolean;
  condensed: boolean;
  exposed: Record<Win, boolean>;
  sources: Record<Win, string[]>;
  quote: QuoteInfo | null;
  located: boolean;
}
const rows: Row[] = [];
for (const c of calls) {
  const ex = extraOf(c.key);
  const byProgram = !!(ex.parent || ex.app || ex.automations || ex.research_child);
  const ps = parse(c.key, byProgram);
  const base = { basis: String(c.input.basis ?? 'none'), hasWhen: Array.isArray(c.input.when) ? c.input.when.length > 0 : !!c.input.when, hard: !!c.input.hard, error: c.error, child: !!ex.parent };
  const k = ps?.byId.get(c.id);
  if (!ps || k == null) {
    rows.push({ ...base, condensed: false, exposed: { a: false, b: false, c: false }, sources: { a: [], b: [], c: [] }, quote: null, located: false });
    continue;
  }
  const lastTyped = lastBefore(ps.typed, k);
  const lastComp = lastBefore(ps.compaction, k);
  const third = nthLastBefore(ps.typed, k, 3);
  const start: Record<Win, number> = {
    a: lastTyped + 1,
    b: lastComp + 1,
    // The third message from the end (0 when there are fewer than three), but not before the condensing.
    c: Math.max(third < 0 ? 0 : third, lastComp + 1),
  };
  const exposed = {} as Record<Win, boolean>;
  const sources = {} as Record<Win, string[]>;
  for (const w of ['a', 'b', 'c'] as Win[]) {
    const s = [...new Set(ps.outside.filter((o) => o.at >= start[w] && o.at < k).map((o) => o.source))];
    exposed[w] = s.length > 0;
    sources[w] = s;
  }
  // Quotes, for basis user only: the messages typed before the call here and in the lead's session.
  const quote: Row['quote'] = base.basis === 'user' && !c.error ? quoteInfo(c, ps, k) : null;
  rows.push({ ...base, condensed: lastComp >= 0, exposed, sources, quote, located: true });
}

// ---- numbers ----------------------------------------------------------------------------------------------------------------
const WINS: [Win, string][] = [
  ['a', '(a) since the user last typed (old rule)'],
  ['b', '(b) since the last condensing (new rule)'],
  ['c', '(c) the last 3 typed messages, or the condensing if nearer'],
];
const sel = (f: (r: Row) => boolean) => rows.filter((r) => f(r) && r.located);
const cnt = (rs: Row[]) => Object.fromEntries(WINS.map(([w]) => [w, rs.filter((r) => r.exposed[w]).length])) as Record<Win, number>;
const pct = (a: number, b: number) => (b ? `${a} (${Math.round((100 * a) / b)}%)` : `${a}`);
const bases = ['user', 'checked', 'inferred', 'none'];
const res: Record<string, any> = {};
const saved = sel((r) => !r.error);
res.calls = { all: rows.length, saved: saved.length, failed: rows.filter((r) => r.error).length, notFound: rows.filter((r) => !r.located).length };
res.total = { calls: saved.length, exposed: cnt(saved) };
res.byBasis = Object.fromEntries(bases.map((b) => [b, { calls: sel((r) => !r.error && r.basis === b).length, exposed: cnt(sel((r) => !r.error && r.basis === b)) }]));
const trig = sel((r) => !r.error && (r.hasWhen || r.hard));
res.withWhenOrHard = { calls: trig.length, when: sel((r) => !r.error && r.hasWhen).length, hard: sel((r) => !r.error && r.hard).length, exposed: cnt(trig) };
res.condensing = { callsAfterACondensing: saved.filter((r) => r.condensed).length, exposed: { withCondensing: cnt(saved.filter((r) => r.condensed)), without: cnt(saved.filter((r) => !r.condensed)) } };
res.children = { calls: saved.filter((r) => r.child).length, exposed: cnt(saved.filter((r) => r.child)) };
const sourceCounts = (w: Win) => {
  const m: Record<string, number> = {};
  for (const r of saved) for (const s of r.sources[w]) m[s] = (m[s] ?? 0) + 1;
  return m;
};
res.sources = { a: sourceCounts('a'), b: sourceCounts('b'), c: sourceCounts('c') };
const ub = saved.filter((r) => r.basis === 'user');
res.differences = {
  exposedBNotA: saved.filter((r) => r.exposed.b && !r.exposed.a).length,
  exposedANotB: saved.filter((r) => r.exposed.a && !r.exposed.b).length,
  exposedBNotC: saved.filter((r) => r.exposed.b && !r.exposed.c).length,
  exposedCNotA: saved.filter((r) => r.exposed.c && !r.exposed.a).length,
  exposedANotC: saved.filter((r) => r.exposed.a && !r.exposed.c).length,
};
const uq = ub.filter((r) => r.quote);
res.quotes = {
  userCalls: ub.length,
  carryingAQuoteField: 0,
  withTypedMessages: uq.filter((r) => r.quote!.messages > 0).length,
  acceptedAnywhere: uq.filter((r) => r.quote!.anywhere).length,
  acceptedInLast3: uq.filter((r) => r.quote!.inLast3).length,
  acceptedInLast: uq.filter((r) => r.quote!.inLast).length,
  acceptedBinding: uq.filter((r) => r.quote!.anywhere && r.quote!.binding).length,
  none: uq.filter((r) => !r.quote!.anywhere).length,
  exposedBAndAccepted: ub.filter((r) => r.exposed.b && r.quote?.anywhere).length,
  exposedBNoQuote: ub.filter((r) => r.exposed.b && !r.quote?.anywhere).length,
};

const md: string[] = ['# E3b: how long outside data counts as in front of the agent (three windows)\n'];
md.push(`Data: ${res.calls.all} \`remember\` calls in the ${new Set(calls.map((c) => c.key)).size} sessions' transcripts (all bases), ${res.calls.failed} failed (not counted), ${res.calls.notFound} not found in the parsed timeline (not counted); **${saved.length}** counted. No helper calls. The transcripts are read with the app's own Claude timeline parser and the windows cut with the build's own \`provenance.ts\` (memory-lit-int at 5b90f40a2: \`outsideStep\`, \`outsideMessage\`, \`isTyped\`, the compaction test of \`itemsInContext\`). "Outside data" is that build's list, the same in all three windows (a subagent's reply and an app's answer included), so the window is the only difference.\n`);
md.push('- **(a)** since the user last typed (the old rule): the items after the last message the user typed (the whole timeline when they typed none, as in a session an agent started).');
md.push('- **(b)** since the last condensing (the new rule, `itemsInContext`): the items after the last compaction, all of them when there was none.');
md.push('- **(c)** the last 3 typed messages (from the third from last on), or since the condensing if that is nearer.\n');
md.push('## In total and by basis\n');
md.push('| calls | exposed (a) | exposed (b) | exposed (c) |', '|---|---|---|---|');
const line = (name: string, rs: Row[]) => {
  const c = cnt(rs);
  return `| ${name}: ${rs.length} | ${pct(c.a, rs.length)} | ${pct(c.b, rs.length)} | ${pct(c.c, rs.length)} |`;
};
md.push(line('all', saved));
for (const b of bases) md.push(line(`basis ${b === 'none' ? 'not given' : b}`, sel((r) => !r.error && r.basis === b)));
md.push('');
md.push(`Among the calls, ${saved.filter((r) => r.condensed).length} come after a condensing in their session (so window (b) is shorter than the whole timeline); ${saved.filter((r) => r.child).length} are in a session a Hydor subagent runs. By whether a condensing came before: ${(['with', 'without'] as const).map((k) => { const rs = saved.filter((r) => (k === 'with') === r.condensed); const c = cnt(rs); return `${k} one ${rs.length} calls, exposed (a) ${c.a}, (b) ${c.b}, (c) ${c.c}`; }).join('; ')}.\n`);
md.push('## Calls that carry `when` patterns or `hard` (an exposed note loses them)\n');
md.push(`${trig.length} of the ${saved.length} saved calls carry \`when\` (${res.withWhenOrHard.when}) or \`hard\` (${res.withWhenOrHard.hard}): the arguments are new, so almost no call in the transcripts uses them. Exposed: (a) ${cnt(trig).a}, (b) ${cnt(trig).b}, (c) ${cnt(trig).c}. ${trig.length ? trig.map((r) => `basis ${r.basis}`).join(', ') : ''}\n`);
md.push('## What counts as exposed, per window\n');
md.push(`Exposed calls by what was in the window (a call can have several): (a) ${JSON.stringify(res.sources.a)}; (b) ${JSON.stringify(res.sources.b)}; (c) ${JSON.stringify(res.sources.c)}.\n`);
md.push(`Differences between windows (number of calls): exposed under (b) but not (a): ${res.differences.exposedBNotA}; under (a) but not (b): ${res.differences.exposedANotB} (outside data read after the user last typed, before a condensing that came later: no longer in context); (b) but not (c): ${res.differences.exposedBNotC}; (c) but not (a): ${res.differences.exposedCNotA}; (a) but not (c): ${res.differences.exposedANotC}.\n`);
md.push('## Basis-user calls and the quote the new binding needs\n');
const q = res.quotes;
md.push(`${q.userCalls} saved calls have basis user. None carries a \`quote\` (the argument is new), so this counts what an agent that quoted well could have had: a sentence (or two neighbouring ones, or a whole message up to 500 characters) from the messages the user typed before the call, in the session or its lead's, that \`verifyQuote\` finds there and \`quoteSays\` accepts for the note's text. ${q.withTypedMessages} of them had a typed message before them.`);
md.push('');
md.push('| | calls |', '|---|---|');
md.push(`| basis user, saved | ${q.userCalls} |`, `| with a quote the binding accepts somewhere in the typed messages before the call | ${pct(q.acceptedAnywhere, q.userCalls)} |`, `| …in the last 3 typed messages | ${pct(q.acceptedInLast3, q.userCalls)} |`, `| …in the last typed message | ${pct(q.acceptedInLast, q.userCalls)} |`, `| …of those, with a quote that says never / always / do not / from now on | ${pct(q.acceptedBinding, q.userCalls)} |`, `| with no accepted quote at all | ${pct(q.none, q.userCalls)} |`, `| exposed under (b) and with an accepted quote (kept as the user's) | ${q.exposedBAndAccepted} |`, `| exposed under (b) and no accepted quote | ${q.exposedBNoQuote} |`);
md.push('');
md.push('Limits: a sentence-level search finds a quote when the user\'s words are in one or two neighbouring sentences; a note that gathers words from several messages, or that came from a message an agent was sent as a task, is not found. The count is a ceiling for the quote check, not what agents did. Outside data is read from the tool calls and injected messages the parser shows; a command that fetches only through a script the agent wrote is not seen, as in the app.');
fs.mkdirSync(path.join(OUT, 'report'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'report', 'e3b-window.md'), md.join('\n') + '\n');
writeJson(path.join(OUT, 'report', 'e3b-window.json'), res);
console.log(md.join('\n'));
