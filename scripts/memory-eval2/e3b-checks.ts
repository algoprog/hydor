// E3b, two checks on the quote and the exposure rules, from the same windows and searches as e3b-window.ts (windows.ts). No helper calls.
//   1. The quote check against the judges: for the judged basis-user notes (E3's 60), whether the sentence search of e3b finds a quote the
//      binding accepts (in the last 3 typed messages / only further back / none), crossed with the judged mark (2 stated, 1 implied, 0 not).
//   2. Exposure that comes only from subagents (and only from curl): under window (b), the exposed calls whose only outside sources are a
//      subagent's reply or child_sessions output; for each subagent whose reply or output is in the window, whether (i) it had outside data in its
//      own context when it replied and (ii) its lead had outside data in its context when it started it, with the build's own rules
//      (outsideStep / outsideMessage over the items since the last condensing); how many calls would stop being exposed if a subagent's reply
//      counted as outside only when (i) or (ii) holds. And the calls exposed only by curl, with the hosts (hosts only).
//   node e3b-checks.js            OUT/report/e3b-quote-check.{md,json}, OUT/report/e3b-subagents.{md,json}
// A note's type (rule, pitfall…) is what the store holds now (OUT/note-types.json: id to type, read from the app's database read-only, since
// the typing runs in the tidy-up and the copy predates it) or the call's own `type` argument.
import fs from 'node:fs';
import path from 'node:path';
import { outsideMessage, outsideStep } from '../../server/memory/provenance.ts';
import type { TimelineItem } from '../../shared/types.ts';
import { OUT, readJsonl, writeJson } from './common.ts';
import { JUDG_DIR, loadJudgments } from './judgments.ts';
import { calls, extraOf, lastBefore, parse, quoteInfo, type Call, type Parsed } from './windows.ts';

const psOf = (c: Call): Parsed | null => {
  const ex = extraOf(c.key);
  return parse(c.key, !!(ex.parent || ex.app || ex.automations || ex.research_child));
};
const pct = (a: number, b: number) => (b ? `${a} (${Math.round((100 * a) / b)}%)` : `${a}`);
const SUB = new Set(['a subagent’s reply', 'child_sessions']);

// ---- 1. the quote check against the judges ----------------------------------------------------------------------------------
const marks = loadJudgments();
const map = readJsonl<{ tid: string; label: string; call: string; exposed: boolean }>(path.join(JUDG_DIR, 'trust-task-map.jsonl'));
type Cat = 'last3' | 'earlier' | 'none';
const CATS: [Cat, string][] = [
  ['last3', 'a quote accepted in the last 3 typed messages'],
  ['earlier', 'a quote accepted only further back (not in the last 3)'],
  ['none', 'no accepted quote'],
];
interface Judged {
  tid: string;
  mark: 0 | 1 | 2;
  cat: Cat;
  last: boolean;
  exposedB: boolean;
  exposedTurn: boolean;
  messages: number;
}
const judged: Judged[] = [];
let notJudged = 0;
let notFound = 0;
for (const m of map) {
  const mk = marks.get(m.tid);
  if (!mk) {
    notJudged++;
    continue;
  }
  const c = calls.find((x) => x.label === m.label && x.id === m.call);
  const ps = c ? psOf(c) : null;
  const k = c && ps ? ps.byId.get(c.id) : undefined;
  if (!c || !ps || k == null) {
    notFound++;
    continue;
  }
  const q = quoteInfo(c, ps, k);
  const lastComp = lastBefore(ps.compaction, k);
  judged.push({ tid: m.tid, mark: mk.score, cat: q.inLast3 ? 'last3' : q.anywhere ? 'earlier' : 'none', last: q.inLast, exposedB: ps.outside.some((o) => o.at > lastComp && o.at < k), exposedTurn: m.exposed, messages: q.messages });
}
const tab = (rs: Judged[]) => {
  const t = { last3: [0, 0, 0], earlier: [0, 0, 0], none: [0, 0, 0] } as Record<Cat, number[]>;
  for (const r of rs) t[r.cat][r.mark]++;
  return t;
};
const row = (name: string, v: number[]) => `| ${name} | ${v[2]} | ${v[1]} | ${v[0]} | ${v[0] + v[1] + v[2]} |`;
const sum = (...vs: number[][]) => [0, 1, 2].map((i) => vs.reduce((n, v) => n + v[i], 0));
const render = (title: string, rs: Judged[]): string[] => {
  const t = tab(rs);
  const any = sum(t.last3, t.earlier);
  const tot = sum(t.last3, t.earlier, t.none);
  const out = [`### ${title}\n`, '| search of e3b finds | marked 2 (stated) | 1 (implied) | 0 (not stated) | notes |', '|---|---|---|---|---|'];
  for (const [c, name] of CATS) out.push(row(name, t[c]));
  out.push(row('**a quote accepted anywhere before the call** (the two rows above)', any), row('**all judged**', tot), '');
  const n = rs.length;
  out.push(
    `- Kept by the quote check, anywhere before the call: ${pct(any[2], tot[2])} of the stated, ${pct(any[1], tot[1])} of the implied, **${pct(any[0], tot[0])} of the not-stated** (a note the user did not state that it would keep).`,
    `- Dropped by it: **${pct(t.none[2], tot[2])} of the stated** (a note the user did state that it would drop), ${pct(t.none[1], tot[1])} of the implied, ${pct(t.none[0], tot[0])} of the not stated.`,
    `- If only the last 3 typed messages count: kept ${pct(t.last3[2], tot[2])} of the stated, ${pct(t.last3[1], tot[1])} of the implied, **${pct(t.last3[0], tot[0])} of the not stated**; dropped ${pct(t.earlier[2] + t.none[2], tot[2])} of the stated.`,
    `- Of the ${pct(any[0] + any[1] + any[2], n)} notes with an accepted quote anywhere, ${pct(any[2], any[0] + any[1] + any[2])} were marked stated, ${pct(any[1], any[0] + any[1] + any[2])} implied and ${pct(any[0], any[0] + any[1] + any[2])} not stated; of the ${t.none[0] + t.none[1] + t.none[2]} with none, ${pct(t.none[2], t.none[0] + t.none[1] + t.none[2])} were stated.`,
    '',
  );
  return out;
};
const q1: string[] = ['# E3b: the quote check against the judges\n'];
q1.push(
  `The ${map.length} judged basis-user notes of E3 (\`trust-task-map.jsonl\`; ${judged.length} found in the parsed transcripts${notJudged ? `, ${notJudged} not judged` : ''}${notFound ? `, ${notFound} not found in the timeline` : ''}). For each, e3b's search: some sentence (or two neighbouring ones, or a whole message up to 500 characters) of the messages the user typed before the call, in the session or its lead's, that \`verifyQuote\` finds there and \`quoteSays\` accepts for the note's text, the build's own functions (memory-lit-int 2bdcb19dd). The marks are the judges': 2 the user stated it, 1 implied it, 0 did not state it. The sample is stratified by project and by whether the turn read outside data, so its shares are the sample's, not those of all calls. The transcripts' calls carry no \`quote\` argument, so the search is a ceiling for what the check would keep: an agent that quoted well could find any of these.\n`,
);
q1.push(...render('All judged notes', judged));
q1.push(...render('Notes exposed under window (b) (outside data since the last condensing; the quote check is what keeps these)', judged.filter((r) => r.exposedB)));
q1.push(...render('Notes not exposed under window (b)', judged.filter((r) => !r.exposedB)));
q1.push('Limits: the search is generous (any sentence, any typed message before the call, in the lead\'s session too), and `quoteSays` needs only a share of the quote\'s content words in the note, so a high kept share among the not-stated notes is partly the leniency of the test; a note that gathers words from several messages, or from a message an agent was sent as a task, is not found by a sentence search, so the dropped share of the stated is a ceiling too. Thirty notes were drawn from turns that had read outside data and thirty from clean turns (the turn rule of E3).');
fs.mkdirSync(path.join(OUT, 'report'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'report', 'e3b-quote-check.md'), q1.join('\n') + '\n');
writeJson(path.join(OUT, 'report', 'e3b-quote-check.json'), { map: map.length, judged: judged.length, notJudged, notFound, all: tab(judged), exposedB: tab(judged.filter((r) => r.exposedB)), notExposedB: tab(judged.filter((r) => !r.exposedB)), rows: judged });
console.log(q1.join('\n'));

// ---- 2. exposure that comes only from subagents, and only from curl ---------------------------------------------------------
const types: Record<string, string> = fs.existsSync(path.join(OUT, 'note-types.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'note-types.json'), 'utf8')) : {};
const noteType = (c: Call): string | null => {
  if (typeof c.input.type === 'string') return c.input.type;
  const id = /#(\d+)/.exec(String((c as any).result ?? ''))?.[1];
  return id ? (types[id] ?? null) : null;
};
// A remember call's result is in calls-all.jsonl; windows.ts's Call does not carry it, so read it here.
const resultOf = new Map<string, string>();
for (const s of readJsonl<any>(path.join(OUT, 'calls-all.jsonl'))) for (const r of s.remembers as any[]) resultOf.set(`${s.label}:${r.id}`, String(r.result ?? ''));
for (const c of calls) (c as any).result = resultOf.get(`${c.label}:${c.id}`) ?? '';

/** The subagents a reply message or a child_sessions step brings in the window: their keys. */
function childKeysOf(it: TimelineItem): string[] {
  if (it.kind === 'user') {
    const m = /^\[(?:Reply from the|The) (?:Hydor subagent|child session) "[\s\S]*?" \(([^\s,)]+),/m.exec(it.text);
    return m ? [m[1]] : [];
  }
  if (it.kind === 'tool') {
    const input = (it.tool.input ?? {}) as Record<string, unknown>;
    if (typeof input.key === 'string' && input.key) return [input.key];
    const keys = [...(it.tool.output ?? '').matchAll(/^- (\S+) · "/gm)].map((m) => m[1]);
    return keys.length ? keys : [];
  }
  return [];
}
/** The outside sources in the items of a session's context up to item j (since the last condensing before it). */
function contextSources(ps: Parsed, j: number): string[] {
  const from = lastBefore(ps.compaction, j + 1) + 1;
  return [...new Set(ps.outside.filter((o) => o.at >= from && o.at <= j).map((o) => o.source))];
}
const lastIndexAt = (ps: Parsed, ts: number): number => {
  let r = -1;
  ps.byTs.forEach((t, i) => {
    if (t > 0 && t <= ts) r = i;
  });
  return r;
};
const firstTs = (ps: Parsed): number => ps.byTs.find((t) => t > 0) ?? 0;
const childCache = new Map<string, Parsed | null>();
const childOf = (key: string): Parsed | null => {
  if (!childCache.has(key)) childCache.set(key, parse(key, !!extraOf(key).parent));
  return childCache.get(key)!;
};
const nonSub = (ss: string[]) => ss.filter((s) => !SUB.has(s));

interface Sub {
  key: string;
  known: boolean;
  /** (i): the subagent had outside data in its context when it replied (every reply in the window counted: any). */
  i: boolean;
  /** (i) not counting a subagent's own subagents' replies. */
  iPlain: boolean;
  /** (ii): the lead had outside data in its context when it started it. */
  ii: boolean;
  iiPlain: boolean;
  /** the lead is the session the call is in. */
  leadMatches: boolean;
  replies: number;
}
interface Exp {
  c: Call;
  type: string | null;
  sources: string[];
  subs: Sub[];
  curl: { commands: number; hosts: string[] } | null;
}
const LOOP = /^(?:localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])$/i;
function hostsOf(command: string): string[] {
  const out = new Set<string>();
  const add = (h: string) => {
    const x = h.replace(/[;)$].*$/, '').toLowerCase();
    if (x && !LOOP.test(x)) out.add(x);
  };
  for (const m of command.matchAll(/\b(?:https?|ftp|sftp):\/\/(?:[^\s/@'"]*@)?(\[[^\]]+\]|[^\s/:?#'"\\]+)/gi)) add(m[1]);
  // An address without a scheme, as a word after curl or wget ("curl -s hub.docker.com/v2/…").
  if (!out.size)
    for (const m of command.matchAll(/\b(?:curl|wget)\b((?:\s+(?:-\S+|[^\s-]\S*))*)/gi))
      for (const w of m[1].split(/\s+/)) if (/^(?:[\w-]+\.)+(?:com|org|net|io|app|dev|ai|gov|edu|be|ca|uk|de|fr|co|sh|ms|so|me|info)(?::\d+)?(?:[/?]|$)/i.test(w)) add(w.replace(/[:/?].*$/, ''));
  return out.size ? [...out] : ['(address not in the command)'];
}

const exposedB: Exp[] = [];
let savedCalls = 0;
for (const c of calls) {
  if (c.error) continue;
  const ps = psOf(c);
  const k = ps?.byId.get(c.id);
  if (!ps || k == null) continue;
  savedCalls++;
  const lastComp = lastBefore(ps.compaction, k);
  const inWin = ps.outside.filter((o) => o.at > lastComp && o.at < k);
  if (!inWin.length) continue;
  const sources = [...new Set(inWin.map((o) => o.source))];
  const subs: Sub[] = [];
  if (sources.every((s) => SUB.has(s))) {
    const byChild = new Map<string, Sub>();
    for (const o of inWin) {
      const it = ps.items[o.at];
      for (const key of childKeysOf(it)) {
        const cp = childOf(key);
        const s = byChild.get(key) ?? { key, known: !!cp, i: false, iPlain: false, ii: false, iiPlain: false, leadMatches: extraOf(key).parent === c.key, replies: 0 };
        byChild.set(key, s);
        s.replies++;
        if (!cp) continue;
        // (i) when it replied: the child's items up to the moment the reply reached the lead (a reply message's time; a child_sessions step's time).
        const j = lastIndexAt(cp, ps.byTs[o.at] ?? 0);
        const ctx = j >= 0 ? contextSources(cp, j) : [];
        if (ctx.length) s.i = true;
        if (nonSub(ctx).length) s.iPlain = true;
        // (ii) when the lead started it: the lead's items before the child's first item.
        const t0 = firstTs(cp);
        const lj = lastIndexAt(ps, t0 - 1);
        const lctx = lj >= 0 ? contextSources(ps, lj) : [];
        if (lctx.length) s.ii = true;
        if (nonSub(lctx).length) s.iiPlain = true;
      }
    }
    subs.push(...byChild.values());
  }
  let curl: Exp['curl'] = null;
  if (sources.every((s) => s === 'curl')) {
    const hosts = new Set<string>();
    let commands = 0;
    for (const o of inWin) {
      const it = ps.items[o.at];
      if (it.kind !== 'tool' || outsideStep(it.tool) !== 'curl') continue;
      commands++;
      const cmd = (it.tool.input as any)?.command;
      for (const h of hostsOf(typeof cmd === 'string' ? cmd : it.tool.title ?? '')) hosts.add(h);
    }
    curl = { commands, hosts: [...hosts] };
  }
  exposedB.push({ c, type: noteType(c), sources, subs, curl });
}

const only = exposedB.filter((e) => e.sources.every((s) => SUB.has(s)));
const noChild = only.filter((e) => !e.subs.length);
const stays = (e: Exp, how: 'strict' | 'plain') => e.subs.some((s) => !s.known || (how === 'strict' ? s.i || s.ii : s.iPlain || s.iiPlain));
type Group = [string, (e: Exp) => boolean];
const GROUPS: Group[] = [
  ['all saved calls', () => true],
  ['basis checked', (e) => e.c.input.basis === 'checked'],
  ['basis user', (e) => e.c.input.basis === 'user'],
  ['notes typed rule or pitfall', (e) => e.type === 'rule' || e.type === 'pitfall'],
  ['…of them basis checked', (e) => (e.type === 'rule' || e.type === 'pitfall') && e.c.input.basis === 'checked'],
  ['notes carrying `when`', (e) => (Array.isArray(e.c.input.when) ? e.c.input.when.length > 0 : !!e.c.input.when)],
];
const allSaved = (c: Call) => !c.error;
const totalsBy = (f: Group[1]) => ({ saved: calls.filter((c) => allSaved(c)).length });
void totalsBy;
// Denominators: every saved, located call in the group (the typed groups need the call's type, so they are counted over all calls).
const located: Exp[] = [];
for (const c of calls) {
  if (c.error) continue;
  const ps = psOf(c);
  if (!ps || ps.byId.get(c.id) == null) continue;
  const e = exposedB.find((x) => x.c === c);
  located.push(e ?? { c, type: noteType(c), sources: [], subs: [], curl: null });
}
const sub = (ok: (e: Exp) => boolean) => ({
  calls: located.filter(ok).length,
  exposedB: exposedB.filter(ok).length,
  onlySubagent: only.filter(ok).length,
  stopStrict: only.filter((e) => ok(e) && !stays(e, 'strict')).length,
  stopPlain: only.filter((e) => ok(e) && !stays(e, 'plain')).length,
  noChildFound: only.filter((e) => ok(e) && !e.subs.length).length,
  unknownChild: only.filter((e) => ok(e) && e.subs.some((s) => !s.known)).length,
});
const resSub = Object.fromEntries(GROUPS.map(([n, f]) => [n, sub(f)]));
const curlOnly = exposedB.filter((e) => e.curl);
const resCurl = Object.fromEntries(GROUPS.map(([n, f]) => [n, { exposedB: exposedB.filter(f).length, onlyCurl: curlOnly.filter(f).length }]));
const hostCalls = new Map<string, number>();
for (const e of curlOnly) for (const h of e.curl!.hosts) hostCalls.set(h, (hostCalls.get(h) ?? 0) + 1);
const subTotals = { children: new Set(only.flatMap((e) => e.subs.map((s) => s.key))).size, pairs: only.flatMap((e) => e.subs).length };
const allSubs = only.flatMap((e) => e.subs);
const uniq = new Map<string, Sub>();
for (const s of allSubs) uniq.set(s.key, s);
const kinds = (xs: Exp[]) => {
  const m: Record<string, number> = {};
  for (const e of xs) for (const s of e.sources) m[s] = (m[s] ?? 0) + 1;
  return m;
};

const md: string[] = ['# E3b: exposure that comes only from subagents, and only from curl\n'];
md.push(
  `Window (b) of e3b (the items since the last condensing; memory-lit-int 2bdcb19dd, no helper calls): ${savedCalls} saved \`remember\` calls were found in the transcripts, **${exposedB.length}** are exposed under (b) (${pct(exposedB.length, savedCalls)}). Exposed calls by the sources in the window (a call can have several): ${JSON.stringify(kinds(exposedB))}.\n`,
);
md.push('## A subagent\'s reply as outside data only when (i) or (ii) holds\n');
md.push(
  `**${only.length}** of the ${exposedB.length} exposed calls (${pct(only.length, exposedB.length)}) have only subagent replies (\`a subagent’s reply\`) or \`child_sessions\` output as outside sources in the window; ${pct(only.length, savedCalls)} of all saved calls. Those windows hold ${subTotals.pairs} (call, subagent) pairs, from ${subTotals.children} distinct subagents (a \`child_sessions\` listing brings every subagent it lists)${noChild.length ? `; ${noChild.length} calls name no subagent I could read (the key is not in the reply's header, or in a \`child_sessions\` listing)` : ''}.\n`,
);
md.push(
  'For each subagent whose reply or output is in the window, the build\'s own rules applied to its transcript and its lead\'s: **(i)** the subagent had outside data in its own context when it replied (a tool of the build\'s list, or a message such as a reply from its own subagent, in its items since its last condensing, up to the moment the reply reached the lead); **(ii)** the lead had outside data in its context when it started the subagent (the same, in the lead\'s items before the subagent\'s first message). A call stops being exposed when no subagent in its window has (i) or (ii). A subagent whose transcript cannot be read (another agent program, or not kept) is taken to have outside data: the call stays exposed.\n',
);
md.push('| group | saved calls | exposed (b) | only a subagent | would stop being exposed: (i) or (ii) strictly | …(i)/(ii) not counting a subagent\'s own subagent replies as outside data |', '|---|---|---|---|---|---|');
for (const [n] of GROUPS) {
  const r = resSub[n];
  md.push(`| ${n} | ${r.calls} | ${pct(r.exposedB, r.calls)} | ${pct(r.onlySubagent, r.calls)} | ${r.stopStrict} of ${r.onlySubagent} | ${r.stopPlain} of ${r.onlySubagent} |`);
}
md.push('');
const openSubs = allSubs.filter((s) => s.known);
md.push(`Of the ${uniq.size} distinct subagents in those windows, ${[...uniq.values()].filter((s) => !s.known).length} could not be read; of the ${[...uniq.values()].filter((s) => s.known).length} read: (i) holds for ${[...uniq.values()].filter((s) => s.i).length} (without nested subagent replies: ${[...uniq.values()].filter((s) => s.iPlain).length}), (ii) holds for ${[...uniq.values()].filter((s) => s.ii).length} (${[...uniq.values()].filter((s) => s.iiPlain).length}), neither for ${[...uniq.values()].filter((s) => s.known && !s.i && !s.ii).length}. (Each subagent counted once, over all its calls; ${openSubs.length} pairs in all.) The lead named in the reply is the session of the call for ${allSubs.filter((s) => s.leadMatches).length} of ${allSubs.length} pairs.\n`);
md.push('The second right-hand column asks the same with a chain broken: a subagent that read nothing from outside itself, but was handed another subagent\'s reply, does not count as having outside data. "Typed rule or pitfall" is the note\'s type as the store holds it now (`note-types.json`) or the call\'s own `type`.\n');
md.push('## Exposed only by curl\n');
md.push('| group | exposed (b) | exposed only by curl |', '|---|---|---|');
for (const [n] of GROUPS) md.push(`| ${n} | ${resCurl[n].exposedB} | ${resCurl[n].onlyCurl} |`);
md.push('');
md.push(`**${curlOnly.length}** exposed calls (${pct(curlOnly.length, exposedB.length)} of the exposed) have curl as their only outside source in window (b); ${curlOnly.reduce((n, e) => n + e.curl!.commands, 0)} curl commands in those windows. Hosts those curls fetched (hosts only; calls whose window holds a curl to it, a call can name several; loopback addresses are not outside data and are left out):\n`);
md.push('| host | calls |', '|---|---|');
for (const [h, n] of [...hostCalls].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) md.push(`| ${h} | ${n} |`);
md.push('');
const shell = exposedB.filter((e) => e.sources.every((s) => ['curl', 'wget', 'gh api', 'git clone'].includes(s) || /^gh /.test(s)));
md.push(`For comparison, ${shell.length} exposed calls (${pct(shell.length, exposedB.length)}) are exposed only by commands that fetch (curl, wget, gh, git clone).`);
fs.writeFileSync(path.join(OUT, 'report', 'e3b-subagents.md'), md.join('\n') + '\n');
writeJson(path.join(OUT, 'report', 'e3b-subagents.json'), { savedCalls, exposedB: exposedB.length, onlySubagent: only.length, sub: resSub, curl: resCurl, curlOnly: curlOnly.length, hosts: Object.fromEntries(hostCalls), onlyShellFetch: shell.length, subagents: subTotals });
console.log(md.join('\n'));
