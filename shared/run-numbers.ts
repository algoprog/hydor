// The numbers in a reply that came from a run's or a score's record, and those that did not. Agents here report only
// numbers they read from a run's record (experiment_get, experiment_list, experiment_table) or a score's
// (evaluation_score, evaluation_get); this makes that visible. `valuesOf` reads the values out of one step's result
// (JSON when it parses, else its `"name": value` lines), each with its metric, the run or evaluation it belongs to and
// where its page is; `markNumbers` finds, in a piece of a reply's text, the numbers that are one of those values at the
// precision the reply gave them, and the decimals and percentages that are none of them although the sentence names a
// metric the records have. Pure: no page state, so a test can run it. Tools are told apart by their name after the
// server's, as in shared/turn-reads.ts.
import type { ToolInfo } from './types.ts';
import { bareToolName } from './turn-reads.ts';

/** The steps whose results hold numbers a run or a score gave. */
const RECORD_TOOLS = new Set(['experiment_get', 'experiment_list', 'experiment_table', 'evaluation_score', 'evaluation_get', 'experiment_try']);

export const isRecordTool = (name: string) => RECORD_TOOLS.has(bareToolName(name));

export interface RunValue {
  value: number;
  /** The number as it is written in the record. */
  text: string;
  /** The metric: "ndcg@10", "val_loss"; for a table the column's label. */
  metric: string;
  /** What the metric is also called (a table column's metric when its label differs). */
  aka?: string;
  /** Whose it is: a run, an evaluation's score, a results table's row, a trial. */
  kind: 'run' | 'evaluation' | 'table' | 'trial';
  /** The run's name (its id when it has none), the evaluation's name, the row's label. */
  label: string;
  group?: string;
  /** The run's id, the evaluation's id or the table's. */
  id?: string;
  /** Which of its values: its last or best, a score's mean, one seed's, its spread, the baseline's, a difference. */
  part?: 'last' | 'best' | 'mean' | 'std' | 'seed' | 'baseline' | 'difference' | 'reference';
  /** Where its page is in the app. */
  href: string;
  /** Where it was read: the position of the step in the conversation (the reply's own for its place). */
  at: number;
}

// ---- reading a step's result -----------------------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** What a value is called when its record names nothing (a name in the card, kept as it is; scripts/i18n-extract.mjs keeps these keys out of the translations). */
const NAMELESS = { row: 'a row', evaluation: 'an evaluation', trial: 'the trial' };

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/** The JSON a result holds: as it is, or inside the content blocks a program wraps it in; undefined when it is none. */
function parseResult(output: string | undefined): unknown {
  if (!output) return undefined;
  const t = output.trim();
  if (!t || (t[0] !== '{' && t[0] !== '[')) return undefined;
  let v: unknown;
  try {
    v = JSON.parse(t);
  } catch {
    return undefined;
  }
  const blocks = Array.isArray(v) ? v : isObj(v) && Array.isArray(v.content) ? v.content : undefined;
  if (blocks && blocks.every((b) => isObj(b) && typeof b.text === 'string') && blocks.length) return parseResult(blocks.map((b) => b.text).join('\n'));
  return v;
}

/** A value as the record writes it: JSON has no more digits than its number does. */
const written = (n: number) => String(n);

function add(out: RunValue[], v: Omit<RunValue, 'text' | 'at'> & { at: number }) {
  if (!num(v.value)) return;
  // The same value of the same thing once.
  if (out.some((o) => o.value === v.value && o.metric === v.metric && o.kind === v.kind && o.id === v.id && o.label === v.label && o.part === v.part)) return;
  out.push({ ...v, text: written(v.value) });
}

const runHref = (r: Record<string, any>) => text(r.page) ?? (text(r.id) ? `/experiments/${encodeURIComponent(String(r.id))}` : '/experiments');

/** A run's record (experiment_get's `run`, one of experiment_list's `runs`): its last and best metrics, and its gain over the parent's. */
function fromRun(r: Record<string, any>, at: number, out: RunValue[]) {
  const id = text(r.id);
  if (!id) return;
  const label = text(r.name) ?? id;
  const group = text(r.group);
  const base = { kind: 'run' as const, label, id, href: runHref(r), at, ...(group ? { group } : {}) };
  const m = isObj(r.metrics) ? r.metrics : undefined;
  if (m) {
    for (const [k, v] of Object.entries(isObj(m.last) ? m.last : {})) add(out, { ...base, metric: k, value: v as number, part: 'last' });
    for (const [k, v] of Object.entries(isObj(m.best) ? m.best : {})) add(out, { ...base, metric: k, value: v as number, part: 'best' });
  }
  fromGain(r.gainOverParent, base, out);
}

/** A run against its experiment's parent: the reference run's value and the difference. */
function fromGain(g: unknown, own: Omit<RunValue, 'text' | 'at' | 'value' | 'metric'> & { at: number }, out: RunValue[]) {
  if (!isObj(g) || !Array.isArray(g.metrics)) return;
  const ref = text(g.reference);
  for (const m of g.metrics) {
    if (!isObj(m) || !text(m.metric)) continue;
    add(out, { ...own, metric: m.metric, value: m.diff, part: 'difference' });
    if (ref)
      add(out, {
        kind: 'run',
        label: text(g.referenceName) ?? ref,
        id: ref,
        ...(text(g.parent) ? { group: g.parent } : {}),
        metric: m.metric,
        value: m.parent,
        part: 'reference',
        href: `/experiments/${encodeURIComponent(ref)}`,
        at: own.at,
      });
  }
}

/** A results table: each cell's mean and spread, under its column's metric, for its row. */
function fromTable(t: Record<string, any>, at: number, out: RunValue[]) {
  const cols: any[] = isObj(t.spec) && Array.isArray(t.spec.columns) ? t.spec.columns : [];
  const id = text(t.id);
  const href = text(t.page) ?? (id ? `/experiments?table=${encodeURIComponent(id)}` : '/experiments');
  for (const row of Array.isArray(t.rows) ? t.rows : []) {
    if (!isObj(row) || !Array.isArray(row.cells)) continue;
    const label = text(row.label) ?? text(row.key) ?? NAMELESS.row;
    row.cells.forEach((c: unknown, i: number) => {
      const col = cols[i];
      if (!isObj(c) || !isObj(col) || !text(col.metric)) return;
      const metric = text(col.label) ?? col.metric;
      const base = { kind: 'table' as const, label, ...(id ? { id } : {}), metric, ...(metric !== col.metric ? { aka: col.metric as string } : {}), href, at };
      add(out, { ...base, value: c.mean as number, part: 'mean' });
      add(out, { ...base, value: c.std as number, part: 'std' });
    });
  }
}

/** A score and the evaluation it belongs to. */
function fromScore(s: Record<string, any>, ev: { id?: string; name?: string; metric?: string }, at: number, out: RunValue[]) {
  const evId = ev.id ?? text(s.evaluation);
  const metric = ev.metric ?? 'score';
  const label = ev.name ?? evId ?? NAMELESS.evaluation;
  const sid = text(s.id);
  const href = text(s.page) ?? (evId ? `/experiments?evaluation=${encodeURIComponent(evId)}${sid ? `&score=${encodeURIComponent(sid)}` : ''}` : '/experiments');
  const base = { kind: 'evaluation' as const, label, ...(evId ? { id: evId } : {}), metric, href, at };
  add(out, { ...base, value: s.mean, part: 'mean' });
  add(out, { ...base, value: s.std, part: 'std' });
  if (Array.isArray(s.values)) for (const v of s.values) add(out, { ...base, value: v, part: 'seed' });
  if (isObj(s.against)) add(out, { ...base, value: s.against.delta, part: 'difference' });
  for (const o of Array.isArray(s.others) ? s.others : []) {
    if (!isObj(o)) continue;
    const oh = text(o.score) ? `/experiments?evaluation=${encodeURIComponent(evId ?? '')}&score=${encodeURIComponent(o.score)}` : href;
    const ol = text(o.branch) ? `${label} (${o.branch})` : label;
    add(out, { ...base, label: ol, href: oh, value: o.mean, part: 'mean' });
    add(out, { ...base, label: ol, href: oh, value: o.std, part: 'std' });
  }
}

/** An evaluation as evaluation_get lists it: its baseline and its latest scores. */
function fromEvaluation(e: Record<string, any>, at: number, out: RunValue[]) {
  const ev = { id: text(e.id), name: text(e.name), metric: text(e.metric) };
  if (isObj(e.baseline)) {
    const href = text(e.page) ?? `/experiments?evaluation=${encodeURIComponent(ev.id ?? '')}`;
    const base = { kind: 'evaluation' as const, label: ev.name ?? ev.id ?? NAMELESS.evaluation, ...(ev.id ? { id: ev.id } : {}), metric: ev.metric ?? 'score', href, at };
    add(out, { ...base, value: e.baseline.mean, part: 'baseline' });
    add(out, { ...base, value: e.baseline.std, part: 'std' });
  }
  for (const s of Array.isArray(e.scores) ? e.scores : []) if (isObj(s)) fromScore(s, ev, at, out);
}

/** A trial run: the numbers it measured (hours, memory), not a result of a run. */
function fromTrial(t: Record<string, any>, at: number, out: RunValue[]) {
  const take = (o: Record<string, any>) => {
    for (const [k, v] of Object.entries(o)) if (num(v) && !Number.isInteger(v)) add(out, { kind: 'trial', label: NAMELESS.trial, metric: k, value: v, href: '/experiments', at });
  };
  take(t);
  if (isObj(t.ask)) take(t.ask);
}

/** What a result says when it is not (all) JSON: a cut one has its lines read as `"name": value`, in the blocks that hold metrics. */
function fromLines(output: string, at: number, out: RunValue[]) {
  let id: string | undefined;
  let name: string | undefined;
  let group: string | undefined;
  let metric: string | undefined;
  let evaluation: string | undefined;
  let block: 'last' | 'best' | undefined;
  for (const line of output.split('\n')) {
    let m = /^\s*"(last|best)":\s*\{\s*$/.exec(line);
    if (m) {
      block = m[1] as 'last' | 'best';
      continue;
    }
    if (block && /^\s*\},?\s*$/.test(line)) {
      block = undefined;
      continue;
    }
    m = /^\s*"(id|name|group|metric|evaluation)":\s*"([^"]*)"/.exec(line);
    if (m) {
      if (m[1] === 'id') (id = m[2]), (name = undefined);
      else if (m[1] === 'name') name = m[2];
      else if (m[1] === 'group') group = m[2];
      else if (m[1] === 'metric') metric = m[2];
      else evaluation = m[2];
      continue;
    }
    m = /^\s*"([^"]+)":\s*(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*,?\s*$/.exec(line);
    if (!m) continue;
    const value = Number(m[2]);
    if (block && id) {
      add(out, { kind: 'run', label: name ?? id, id, ...(group ? { group } : {}), metric: m[1], value, part: block, href: `/experiments/${encodeURIComponent(id)}`, at });
    } else if ((m[1] === 'mean' || m[1] === 'std') && (metric || evaluation)) {
      const evId = evaluation ?? id;
      add(out, { kind: 'evaluation', label: name ?? evId ?? NAMELESS.evaluation, ...(evId ? { id: evId } : {}), metric: metric ?? 'score', value, part: m[1], href: `/experiments${evId ? `?evaluation=${encodeURIComponent(evId)}` : ''}`, at });
    }
  }
}

/**
 * The values one step's result holds, when it is a step that reads a run's or a score's record. `at` is where the step
 * is in the conversation. Never throws: a result that cannot be read gives none.
 */
export function valuesOf(t: ToolInfo, at: number): RunValue[] {
  const n = bareToolName(t.name);
  if (!RECORD_TOOLS.has(n) || t.status === 'error' || t.error || !t.output) return [];
  const out: RunValue[] = [];
  try {
    const j = parseResult(t.output);
    if (!isObj(j)) {
      if (t.truncated || j === undefined) fromLines(t.output, at, out);
      return out;
    }
    if (n === 'experiment_list') {
      for (const r of Array.isArray(j.runs) ? j.runs : []) if (isObj(r)) fromRun(r, at, out);
    } else if (n === 'experiment_get') {
      if (isObj(j.run)) fromRun({ ...j.run, ...(j.gainOverParent && !j.run.gainOverParent ? { gainOverParent: j.gainOverParent } : {}) }, at, out);
    } else if (n === 'experiment_table') {
      fromTable(j, at, out);
    } else if (n === 'evaluation_score') {
      fromScore(j, isObj(j.evaluation) ? { id: text(j.evaluation.id), name: text(j.evaluation.name), metric: text(j.evaluation.metric) } : {}, at, out);
    } else if (n === 'evaluation_get') {
      if (Array.isArray(j.evaluations)) for (const e of j.evaluations) if (isObj(e)) fromEvaluation(e, at, out);
      if (text(j.id) && j.mean !== undefined) fromScore(j, {}, at, out);
    } else if (n === 'experiment_try') {
      fromTrial(j, at, out);
    }
  } catch {
    /* a result of a shape not known gives what was read so far */
  }
  return out;
}

/** Everything the steps of a conversation read from records, in order: one step's values keep its position. */
export function runValues(steps: Iterable<{ tool: ToolInfo; at: number }>): RunValue[] {
  const out: RunValue[] = [];
  for (const s of steps) out.push(...valuesOf(s.tool, s.at));
  return out;
}

/** What a value is, in words: "nDCG@10 of run A · exp-1", "best val_loss of run B", "std of nDCG@10 of evaluation Main". */
export function valueWords(v: RunValue, say: Say = plainSay): string {
  const of = v.kind === 'run' ? (v.group ? say('run {0} · {1}', v.label, v.group) : say('run {0}', v.label)) : v.kind === 'evaluation' ? say('evaluation {0}', v.label) : v.kind === 'table' ? say('{0} · results table', v.label) : v.label;
  const what = v.part === 'best' ? say('best {0}', v.metric) : v.part === 'baseline' ? say('baseline {0}', v.metric) : v.part === 'std' ? say('std of {0}', v.metric) : v.part === 'difference' ? say('difference in {0}', v.metric) : v.part === 'seed' ? say('one seed’s {0}', v.metric) : v.metric;
  const whole = say('{0} of {1}', what, of);
  return v.part === 'reference' ? say('{0} (the parent’s reference run)', whole) : whole;
}

/**
 * Says a phrase with its values in it ("run {0}"): a page gives one that translates the phrase first, so the words of
 * another language go around names that are not its own (a metric, a run).
 */
export type Say = (phrase: string, ...values: string[]) => string;
const plainSay: Say = (phrase, ...values) => phrase.replace(/\{(\d)\}/g, (_, i) => values[Number(i)] ?? '');

// ---- finding them in a reply -----------------------------------------------------------------------------------

export interface NumberToken {
  start: number;
  end: number;
  /** As written, with its percent sign. */
  text: string;
  /** Its size, without a sign or a percent sign. */
  value: number;
  decimals: number;
  percent: boolean;
  /** Written with a + or − in front: a change, not a value. */
  signed: boolean;
}

/** Numbers in a text: not parts of words, versions ("0.149.0"), dates, citations ("[3]"), ids or ranges' second number. */
const NUMBER = /(?<![\w.,:@#[/\-])([+\-−]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(\s?%)?(?!\w|\.\d|:\d|\/\d|-\d)/g;

export function numberTokens(s: string): NumberToken[] {
  const out: NumberToken[] = [];
  for (const m of s.matchAll(NUMBER)) {
    const whole = m[2].replace(/,/g, '');
    const decimals = m[3]?.length ?? 0;
    out.push({
      start: m.index!,
      end: m.index! + m[0].length,
      text: m[0],
      value: Number(`${whole}${m[3] ? `.${m[3]}` : ''}`),
      decimals,
      percent: !!m[4],
      signed: !!m[1],
    });
  }
  return out;
}

/** Names that are no metric: a count or a position, which a reply's integer must not be taken for. */
const NOT_A_METRIC = /^(?:step|steps|epoch|epochs|seed|seeds|n|runs?|count|attempt|iter(?:ation)?s?|total|done|year|id|port|pid|rank|batch(?:_?size)?|gpus?|hours?|workers?)$/i;
const metricLike = (v: RunValue) => v.kind !== 'trial' && !NOT_A_METRIC.test(v.metric.replace(/^.*[/.]/, ''));

/** Whether a number written in a reply is this value at the precision the reply gives it. */
export function matches(t: NumberToken, v: RunValue): boolean {
  const r = Math.abs(v.value);
  const s = t.value;
  const tol = 0.5 * 10 ** -t.decimals + 1e-9;
  if (t.percent) {
    // 41.2% is the fraction 0.412; a record already in percent (more than 1) is 41.234.
    return Math.abs(r * 100 - s) <= tol || (r > 1 && Math.abs(r - s) <= tol);
  }
  if (t.decimals === 0) {
    // A whole number matches the same whole number, under a name that is a metric's, and is no year.
    return Number.isInteger(r) && r === s && metricLike(v) && !(s >= 1900 && s <= 2100);
  }
  // A single decimal is any rounding of many values: it matches the record that has exactly it.
  if (t.decimals === 1) return Math.abs(r - s) < 1e-9;
  return Math.abs(r - s) <= tol;
}

export type NumberHit =
  /** The number is one of these values (the most fitting first). */
  | { kind: 'match'; start: number; end: number; values: RunValue[] }
  /** A decimal or percentage that none of the records has, beside a metric name they do. */
  | { kind: 'unmatched'; start: number; end: number };

/** The metric names of some values, as patterns a text is searched with ("val_loss" is also "val loss"). */
export function metricPatterns(values: RunValue[]): RegExp[] {
  const names = new Set<string>();
  for (const v of values) for (const n of [v.metric, v.aka]) if (n) (names.add(n), names.add(n.replace(/^.*[/]/, '')));
  const out: RegExp[] = [];
  for (const n of names) {
    const bare = n.trim();
    if (bare.replace(/[^A-Za-z0-9]/g, '').length < 3) continue;
    const body = bare
      .split(/[_\s-]+/)
      .map((p) => p.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'))
      .join('[_\\s-]?');
    out.push(new RegExp(`(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])`, 'i'));
  }
  return out;
}

const ofValue = new WeakMap<RunValue, RegExp[]>();
const patternsOf = (v: RunValue) => ofValue.get(v) ?? (ofValue.set(v, metricPatterns([v])), ofValue.get(v)!);

const UNIT_AFTER = /^\s?(?:[kKmMgGtT]i?B|bytes?|[mµun]?s|sec|secs|seconds?|mins?|minutes?|h|hrs?|hours?|days?|weeks?|months?|years?|x|×|times|px|pt|°|deg|degrees?|[kMG]?Hz|k?W|k?Wh|it\/s|\/s|fps|qps|steps?|epochs?|runs?|seeds?|examples?|samples?|tokens?|params?|parameters|pp|points?|percentage points?|gpus?|cores?)(?![A-Za-z])/;
const BEFORE_WORD = /(?:\b(?:v|version|section|sec|§|table|tab|figure|fig|step|epoch|python|node|chapter|ch|eq|line|lines|page|pages|rank|top|iteration|run|seed|gpu|cuda|release|rc|build|port|by)\.?\s*[#:=]?\s*|\bp\s*[=<>≈≤≥]=?\s*|\bp[- ]?values?\s*(?:of|is|was|=|<|>)?\s*|(?:α|β|γ|ε|alpha|beta|gamma|epsilon|lr|learning rate|temperature|temp|weight decay|dropout|threshold)\s*(?:of|is|=|:|to|at)?\s*)$/i;
const MONEY_BEFORE = /[$€£¥]\s?$/;
const MONEY_AFTER = /^\s?(?:USD|EUR|GBP|dollars?|euros?|pounds?|cents?)\b/i;
const CHANGE_WORDS = /\b(?:improv\w*|gain\w*|increas\w*|decreas\w*|drop\w*|reduc\w*|relative|better|worse|faster|slower|higher|lower|boost\w*|lift|delta|diff\w*|baseline|vs\.?|versus|up from|down from|change[sd]?|up|down|cut|saved?|more|less|fewer)\b/i;

/** The sentence a position is in: between the full stops (and semicolons, and line ends) around it. */
export function sentenceAt(s: string, pos: number): string {
  let a = pos;
  while (a > 0) {
    const c = s[a - 1];
    if (c === '\n' || c === ';' || (/[.!?]/.test(c) && /\s/.test(s[a] ?? ' '))) break;
    a--;
  }
  let b = pos;
  while (b < s.length) {
    const c = s[b];
    if (c === '\n' || c === ';' || (/[.!?]/.test(c) && (b + 1 >= s.length || /\s/.test(s[b + 1])))) break;
    b++;
  }
  return s.slice(a, b + 1);
}

/** Whether a number that matched no value may be marked: a decimal or percentage, no version, size, time, price, change or setting. */
function markable(s: string, t: NumberToken): boolean {
  if (t.signed || (t.decimals === 0 && !t.percent)) return false;
  const before = s.slice(Math.max(0, t.start - 40), t.start);
  const after = s.slice(t.end, t.end + 40);
  if (BEFORE_WORD.test(before) || MONEY_BEFORE.test(before) || MONEY_AFTER.test(after) || UNIT_AFTER.test(after)) return false;
  // A date or a version written with other marks, a range's end, a "±" spread of a number that has no value of its own.
  if (/[0-9]\s?[-–—/]\s?$/.test(before)) return false;
  return true;
}

/**
 * The numbers in `s` (one piece of a reply: a paragraph, a table cell) that are values of the records, and, when `strict`,
 * those that are not although their sentence (or `extra`: a table row and its heading) names a metric the records have.
 * `values` are those read at or before the reply.
 */
export function markNumbers(s: string, values: RunValue[], o: { strict?: boolean; extra?: string; patterns?: RegExp[] } = {}): NumberHit[] {
  if (!values.length || !/\d/.test(s)) return [];
  const hits: NumberHit[] = [];
  const patterns = o.patterns ?? (o.strict ? metricPatterns(values) : []);
  for (const t of numberTokens(s)) {
    const found = values.filter((v) => matches(t, v));
    if (found.length) {
      // Those whose metric the sentence names come first, then the latest read.
      const unit = `${sentenceAt(s, t.start)} ${o.extra ?? ''}`;
      const named = (v: RunValue) => patternsOf(v).some((p) => p.test(unit));
      const ranked = [...found].sort((a, b) => Number(named(b)) - Number(named(a)) || b.at - a.at);
      hits.push({ kind: 'match', start: t.start, end: t.end, values: ranked.slice(0, 4) });
      continue;
    }
    if (!o.strict || !markable(s, t)) continue;
    const unit = `${sentenceAt(s, t.start)} ${o.extra ?? ''}`;
    if (t.percent && CHANGE_WORDS.test(unit)) continue;
    if (patterns.some((p) => p.test(unit))) hits.push({ kind: 'unmatched', start: t.start, end: t.end });
  }
  return hits;
}
