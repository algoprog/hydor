// Answer UIs for managing work: a risk matrix, a RACI matrix and OKRs (shared/answer-ui/work.ts has what each takes).
import { useState, type KeyboardEvent } from 'react';
import { CircleAlert, ShieldAlert, TriangleAlert, UserRound } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Avatar, Card, Chip, Head, isObj, Md, Meter, num, Ring, Section, str, textOf, TONE, TONE_FILL, withUnit, type AnswerUiView, type Data, type Tone } from '../kit';
import { clamp, mean } from './work-bits';

// ---- risk matrix -------------------------------------------------------------------------------------------------------------

type Level = 'low' | 'medium' | 'high' | 'critical';

const LEVELS: Level[] = ['low', 'medium', 'high', 'critical'];
const LEVEL: Record<Level, { label: () => string; tone: Tone; bg: string }> = {
  low: { label: () => tr('Low'), tone: 'good', bg: 'color-mix(in srgb, var(--ok) 16%, transparent)' },
  medium: { label: () => tr('Medium'), tone: 'warn', bg: 'color-mix(in srgb, var(--warn) 16%, transparent)' },
  high: { label: () => tr('High'), tone: 'bad', bg: 'color-mix(in srgb, var(--err) 16%, transparent)' },
  critical: { label: () => tr('Critical'), tone: 'bad', bg: 'color-mix(in srgb, var(--err) 34%, transparent)' },
};

/** How serious a score is, by its share of the grid's top score (so a 3×3 and a 5×5 grid read alike). */
const levelOf = (score: number, scale: number): Level => {
  const share = score / (scale * scale);
  return share <= 0.16 ? 'low' : share <= 0.36 ? 'medium' : share <= 0.6 ? 'high' : 'critical';
};

const STATUS_LABEL: Record<string, () => string> = {
  open: () => tr('Open'),
  mitigating: () => tr('Being mitigated'),
  accepted: () => tr('Accepted'),
  closed: () => tr('Closed'),
};
const statusOf = (v: unknown): string => {
  const s = str(v).trim().toLowerCase();
  if (/^(mitigat|in progress|doing|treat|reduc)/.test(s)) return 'mitigating';
  if (/^(accept|tolerat)/.test(s)) return 'accepted';
  if (/^(closed|resolved|done|retired|eliminated)/.test(s)) return 'closed';
  return s ? 'open' : '';
};

const LIKELIHOOD_WORDS = [() => tr('Rare'), () => tr('Unlikely'), () => tr('Possible'), () => tr('Likely'), () => tr('Almost certain')];
const IMPACT_WORDS = [() => tr('Negligible'), () => tr('Minor'), () => tr('Moderate'), () => tr('Major'), () => tr('Severe')];
const THREE_WORDS = [() => tr('Low'), () => tr('Medium'), () => tr('High')];

interface Risk {
  n: number;
  name: string;
  l: number | null;
  i: number | null;
  score: number | null;
  owner: string;
  mitigation: string;
  status: string;
}

function RiskMatrix({ data }: { data: Data; done: boolean }) {
  const raw = arr(data.risks ?? data.items).map((x) => (isObj(x) ? x : { name: str(x) }));
  const given = num(data.scale ?? data.size);
  const topOf = Math.max(0, ...raw.flatMap((r) => [num(r.likelihood ?? r.probability) ?? 0, num(r.impact ?? r.severity) ?? 0]));
  const scale = given === 3 || given === 5 ? given : given === null && topOf > 0 && topOf <= 3 ? 3 : 5;
  const risks: Risk[] = raw
    .map((r, k) => {
      const l = num(r.likelihood ?? r.probability);
      const i = num(r.impact ?? r.severity);
      const lc = l === null ? null : clamp(Math.round(l), 1, scale);
      const ic = i === null ? null : clamp(Math.round(i), 1, scale);
      return {
        n: k + 1,
        name: textOf(r, 'name', 'risk', 'title', 'text'),
        l: lc,
        i: ic,
        score: lc !== null && ic !== null ? lc * ic : null,
        owner: textOf(r.owner, 'name'),
        mitigation: str(r.mitigation ?? r.response ?? r.plan),
        status: statusOf(r.status),
      };
    })
    .filter((r) => r.name);
  const [picked, setPicked] = useState<number | null>(null);
  const placed = risks.filter((r) => r.score !== null);
  const sorted = [...risks].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.n - b.n);
  const counts = LEVELS.map((lv) => ({ lv, n: placed.filter((r) => levelOf(r.score!, scale) === lv).length })).filter((c) => c.n > 0);
  const rows = Array.from({ length: scale }, (_, k) => scale - k);
  const cols = Array.from({ length: scale }, (_, k) => k + 1);
  const word = (axis: 'l' | 'i', v: number) => (scale === 3 ? THREE_WORDS[v - 1]() : (axis === 'l' ? LIKELIHOOD_WORDS : IMPACT_WORDS)[v - 1]());
  const toggle = (n: number) => setPicked((p) => (p === n ? null : n));
  const key = (n: number) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle(n);
    }
  };
  return (
    <Card>
      <Head title={data.title} sub={data.subject} aside={risks.length > 0 ? <span className="text-[12px] text-fg-3 tabular-nums">{tr('{0} risks').replace('{0}', String(risks.length))}</span> : undefined} />
      {counts.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {counts.map((c) => (
            <Chip key={c.lv} tone={LEVEL[c.lv].tone} className={c.lv === 'critical' ? 'ring-1 ring-err/50' : undefined}>
              {`${c.n} ${LEVEL[c.lv].label().toLowerCase()}`}
            </Chip>
          ))}
        </div>
      )}
      {placed.length > 0 && (
        <div className="mb-4">
          <div className="mb-1 pl-7 text-[11px] font-semibold tracking-wide text-fg-3 uppercase @md:pl-[6.5rem]">{tr('Likelihood')} ↑</div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `auto repeat(${scale}, minmax(0, 1fr))` }}>
            {rows.map((lv) => (
              <div key={lv} className="contents">
                <div className="flex items-center justify-end gap-1.5 pr-1 text-right text-[11.5px] leading-tight text-fg-3">
                  <span className="hidden @md:inline">{word('l', lv)}</span>
                  <span className="w-3 font-semibold text-fg-2 tabular-nums">{lv}</span>
                </div>
                {cols.map((im) => {
                  const here = placed.filter((r) => r.l === lv && r.i === im);
                  const level = levelOf(lv * im, scale);
                  return (
                    <div key={im} className="relative flex min-h-[46px] flex-wrap content-center items-center justify-center gap-1 rounded-md p-1 @md:min-h-[56px]" style={{ background: LEVEL[level].bg }}>
                      <span aria-hidden className="absolute right-1 bottom-0.5 text-[10px] leading-none text-fg-3/70 tabular-nums">
                        {lv * im}
                      </span>
                      {here.map((r) => (
                        <button
                          key={r.n}
                          type="button"
                          onClick={() => toggle(r.n)}
                          title={`${r.n}. ${r.name}`}
                          aria-label={`${r.n}. ${r.name}`}
                          aria-pressed={picked === r.n}
                          className={cx(
                            'relative z-[1] grid h-6 min-w-6 place-items-center rounded-full border px-1 text-[11.5px] leading-none font-semibold tabular-nums transition-all',
                            picked === r.n ? 'scale-110 border-accent bg-accent text-accent-fg shadow-sm ring-2 ring-accent/40' : picked !== null ? 'border-line-2 bg-panel/70 text-fg-3' : 'border-fg-3/50 bg-panel text-fg hover:border-accent',
                          )}
                        >
                          {r.n}
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}
            <div />
            {cols.map((im) => (
              <div key={im} className="pt-0.5 text-center text-[11.5px] leading-tight text-fg-3">
                <span className="font-semibold text-fg-2 tabular-nums">{im}</span>
                <span className="hidden @md:block">{word('i', im)}</span>
              </div>
            ))}
          </div>
          <div className="mt-1 text-center text-[11px] font-semibold tracking-wide text-fg-3 uppercase">{tr('Impact')} →</div>
        </div>
      )}
      {sorted.length > 0 && (
        <Section title={tr('By score')}>
          <ul className="m-0 list-none space-y-1.5 p-0">
            {sorted.map((r) => {
              const level = r.score === null ? null : levelOf(r.score, scale);
              const on = picked === r.n;
              return (
                <li
                  key={r.n}
                  role="button"
                  tabIndex={0}
                  aria-pressed={on}
                  onClick={() => toggle(r.n)}
                  onKeyDown={key(r.n)}
                  className={cx('flex cursor-pointer gap-2.5 rounded-xl border p-2.5 transition-colors', on ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-2 hover:bg-bg-1')}
                >
                  <span className={cx('mt-px grid h-6 min-w-6 shrink-0 place-items-center rounded-full border px-1 text-[11.5px] leading-none font-semibold tabular-nums', on ? 'border-accent bg-accent text-accent-fg' : 'border-fg-3/50 bg-panel text-fg')}>{r.n}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 text-[13.5px] font-semibold text-fg">{r.name}</span>
                      {level && r.score !== null && (
                        <Chip tone={LEVEL[level].tone} title={`${tr('Likelihood')} ${r.l} × ${tr('Impact')} ${r.i}`}>
                          {`${r.score} · ${LEVEL[level].label()}`}
                        </Chip>
                      )}
                      {r.status && <Chip className="whitespace-normal!">{(STATUS_LABEL[r.status] ?? (() => r.status))()}</Chip>}
                    </div>
                    {(r.owner || r.score !== null) && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12px] text-fg-3">
                        {r.score !== null && <span className="tabular-nums">{`${tr('Likelihood')} ${r.l} × ${tr('Impact')} ${r.i}`}</span>}
                        {r.owner && (
                          <span className="inline-flex items-center gap-1">
                            <UserRound size={12} />
                            {r.owner}
                          </span>
                        )}
                      </div>
                    )}
                    {r.mitigation && (
                      <div className="mt-1 text-[12.5px] text-fg-2">
                        <span className="font-medium text-fg-3">{tr('Mitigation')}: </span>
                        <Md text={r.mitigation} inline />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </Card>
  );
}

// ---- RACI -------------------------------------------------------------------------------------------------------------------

type Letter = 'R' | 'A' | 'C' | 'I';
const LETTERS: Letter[] = ['R', 'A', 'C', 'I'];
const LETTER: Record<Letter, { tone: Tone; name: () => string; help: () => string }> = {
  R: { tone: 'good', name: () => tr('Responsible'), help: () => tr('does the work') },
  A: { tone: 'accent', name: () => tr('Accountable'), help: () => tr('owns the result and signs it off') },
  C: { tone: 'warn', name: () => tr('Consulted'), help: () => tr('gives input before') },
  I: { tone: 'neutral', name: () => tr('Informed'), help: () => tr('is told afterwards') },
};

/** The letters a cell holds: "A/R", "AR", "R, A", "Responsible"… */
function lettersOf(v: unknown): Letter[] {
  const s = str(v)
    .toUpperCase()
    .replace(/RESPONSIBLE/g, 'R')
    .replace(/ACCOUNTABLE/g, 'A')
    .replace(/CONSULTED?/g, 'C')
    .replace(/INFORMED?/g, 'I');
  return /^[RACI\s/,&+.-]+$/.test(s) ? LETTERS.filter((l) => s.includes(l)) : [];
}

interface RaciTask {
  i: number;
  task: string;
  held: Map<string, Letter[]>;
}

const personName = (v: unknown) => textOf(v, 'name', 'person', 'role', 'title');

function Raci({ data }: { data: Data; done: boolean }) {
  const people: string[] = arr(data.people ?? data.roles ?? data.columns).map(personName).filter(Boolean);
  const tasks: RaciTask[] = arr(data.tasks ?? data.rows ?? data.items)
    .map((x) => (isObj(x) ? x : { task: str(x) }))
    .map((x, i) => {
      const held = new Map<string, Letter[]>();
      const add = (p: string, ls: Letter[]) => {
        if (!p || !ls.length) return;
        held.set(p, [...new Set([...(held.get(p) ?? []), ...ls])].sort((a, b) => LETTERS.indexOf(a) - LETTERS.indexOf(b)) as Letter[]);
      };
      const roles = isObj(x.roles ?? x.assignments ?? x.raci) ? (x.roles ?? x.assignments ?? x.raci) : {};
      for (const [p, v] of Object.entries(roles)) add(p.trim(), lettersOf(v));
      for (const l of LETTERS) for (const p of Array.isArray(x[l.toLowerCase()]) ? x[l.toLowerCase()] : typeof x[l.toLowerCase()] === 'string' ? str(x[l.toLowerCase()]).split(/\s*[,;]\s*/) : []) add(personName(p).trim(), [l]);
      return { i, task: textOf(x, 'task', 'name', 'title', 'activity'), held };
    })
    .filter((t) => t.task);
  // People named only in the cells still get a column.
  const columns = [...people];
  for (const t of tasks) for (const p of t.held.keys()) if (!columns.includes(p)) columns.push(p);
  const [who, setWho] = useState<string | null>(null);
  const count = (t: RaciTask, l: Letter) => [...t.held.values()].filter((ls) => ls.includes(l)).length;
  const flagged = tasks.filter((t) => count(t, 'A') !== 1);
  const mine = who ? tasks.map((t) => ({ t, ls: t.held.get(who) ?? [] })).filter((x) => x.ls.length) : [];
  return (
    <Card pad={false}>
      <div className="p-4 pb-3 @lg:p-5 @lg:pb-3">
        <Head
          title={data.title}
          className="mb-2"
          aside={
            flagged.length > 0 ? (
              <Chip tone="warn">
                <TriangleAlert size={12} />
                {flagged.length === 1 ? tr('1 task to fix') : tr('{0} tasks to fix').replace('{0}', String(flagged.length))}
              </Chip>
            ) : undefined
          }
        />
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {LETTERS.map((l) => (
            <span key={l} className="inline-flex items-center gap-1.5 text-[12.5px] text-fg-2">
              <LetterChip l={l} />
              <span>
                <span className="font-medium text-fg">{LETTER[l].name()}</span>
                <span className="hidden text-fg-3 @md:inline">{` · ${LETTER[l].help()}`}</span>
              </span>
            </span>
          ))}
        </div>
      </div>
      {tasks.length > 0 && columns.length > 0 && (
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-max border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-[2] w-[9.5rem] min-w-[9.5rem] bg-panel px-3 py-2 text-left align-bottom text-[11.5px] font-semibold tracking-wide text-fg-3 uppercase @md:w-[14rem] @md:min-w-[14rem] @lg:pl-5">{tr('Task')}</th>
                {columns.map((p) => (
                  <th key={p} className={cx('px-1 py-1.5 text-center align-bottom font-normal', who === p && 'bg-accent-soft')}>
                    <button
                      type="button"
                      onClick={() => setWho((w) => (w === p ? null : p))}
                      aria-pressed={who === p}
                      title={tr('See what {0} holds').replace('{0}', p)}
                      className={cx('flex w-full min-w-[4.25rem] flex-col items-center gap-1 rounded-lg px-1 py-1 transition-colors', who === p ? 'text-fg' : 'text-fg-2 hover:bg-bg-2')}
                    >
                      <Avatar name={p} className="h-7 w-7 text-[10px]" />
                      <span className="max-w-[5.5rem] text-[12px] leading-tight font-medium [overflow-wrap:anywhere]">{p}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => {
                const a = count(t, 'A');
                const r = count(t, 'R');
                return (
                  <tr key={t.i} className="border-t border-line/70">
                    <th scope="row" className="sticky left-0 z-[1] bg-panel px-3 py-2 text-left align-top font-normal @lg:pl-5">
                      <div className="text-[13px] font-medium text-fg">{t.task}</div>
                      {(a !== 1 || r === 0) && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {a === 0 && (
                            <Chip tone="bad">
                              <CircleAlert size={11} />
                              {tr('No one accountable')}
                            </Chip>
                          )}
                          {a > 1 && (
                            <Chip tone="bad">
                              <CircleAlert size={11} />
                              {tr('{0} accountable, needs one').replace('{0}', String(a))}
                            </Chip>
                          )}
                          {r === 0 && <Chip tone="warn">{tr('No one responsible')}</Chip>}
                        </div>
                      )}
                    </th>
                    {columns.map((p) => (
                      <td key={p} className={cx('px-1 py-2 text-center align-middle', who === p && 'bg-accent-soft')}>
                        <span className="inline-flex gap-0.5">
                          {(t.held.get(p) ?? []).map((l) => (
                            <LetterChip key={l} l={l} />
                          ))}
                        </span>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="px-4 pb-4 @lg:px-5">
        {!who && tasks.length > 0 && <p className="mt-3 mb-0 text-[12px] text-fg-3">{tr('Tap a name to see what they hold.')}</p>}
        {who && (
          <div className="mt-3 rounded-xl bg-bg-1 p-3">
            <div className="mb-2 flex items-center gap-2">
              <Avatar name={who} className="h-6 w-6 text-[10px]" />
              <span className="text-[13.5px] font-semibold">{who}</span>
              <span className="text-[12px] text-fg-3">{mine.length ? tr('is on {0} of {1} tasks').replace('{0}', String(mine.length)).replace('{1}', String(tasks.length)) : tr('has no tasks here')}</span>
            </div>
            <div className="space-y-1.5">
              {LETTERS.map((l) => {
                const list = mine.filter((x) => x.ls.includes(l));
                if (!list.length) return null;
                return (
                  <div key={l} className="flex items-start gap-2">
                    <LetterChip l={l} />
                    <div className="min-w-0 text-[13px] text-fg-2">
                      <span className="font-medium text-fg">{`${LETTER[l].name()} (${list.length}): `}</span>
                      {list.map((x) => x.t.task).join(' · ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

function LetterChip({ l }: { l: Letter }) {
  return (
    <span title={LETTER[l].name()} className={cx('inline-grid h-6 w-6 shrink-0 place-items-center rounded-md text-[12px] font-bold', TONE[LETTER[l].tone])}>
      {l}
    </span>
  );
}

// ---- OKRs ---------------------------------------------------------------------------------------------------------------------

type Conf = 'track' | 'risk' | 'off' | '';
const CONF: Record<Exclude<Conf, ''>, { tone: Tone; label: () => string; rank: number }> = {
  track: { tone: 'good', label: () => tr('On track'), rank: 0 },
  risk: { tone: 'warn', label: () => tr('At risk'), rank: 1 },
  off: { tone: 'bad', label: () => tr('Off track'), rank: 2 },
};
const confOf = (v: unknown): Conf => {
  const s = str(v).trim().toLowerCase();
  if (!s) return '';
  if (/off|behind|late|red|bad|miss/.test(s)) return 'off';
  if (/risk|amber|yellow|warn|slip|caution/.test(s)) return 'risk';
  if (/track|green|good|ok|ahead|well/.test(s)) return 'track';
  return '';
};
const worst = (cs: Conf[]): Conf => cs.reduce<Conf>((w, c) => (c && (!w || CONF[c].rank > CONF[w].rank) ? c : w), '');

/** A unit as an amount's prefix ($) or suffix (%, min, teams). */
const amount = (n: number, unit: string) => (/^[$€£¥₹]$/.test(unit) ? withUnit(n, '', unit) : withUnit(n, unit));

interface KeyResult {
  text: string;
  start: number;
  current: number | null;
  target: number | null;
  unit: string;
  owner: string;
  conf: Conf;
  p: number;
}
interface Objective {
  text: string;
  owner: string;
  conf: Conf;
  krs: KeyResult[];
  p: number;
}

function Okrs({ data }: { data: Data; done: boolean }) {
  const objectives: Objective[] = arr(data.objectives ?? data.okrs ?? data.items)
    .map((o) => (isObj(o) ? o : { objective: str(o) }))
    .map((o) => {
      const krs: KeyResult[] = arr(o.results ?? o.key_results ?? o.krs)
        .map((k) => (isObj(k) ? k : { result: str(k) }))
        .map((k) => {
          const start = num(k.start ?? k.from ?? k.baseline) ?? 0;
          const current = num(k.current ?? k.now ?? k.value);
          const target = num(k.target ?? k.goal ?? k.to);
          // Where it stands between where it began and where it should end (a target below the start means less is better).
          const p = current === null || target === null ? 0 : target === start ? (current >= target ? 1 : 0) : clamp((current - start) / (target - start), 0, 1);
          return { text: textOf(k, 'result', 'key_result', 'text', 'title', 'name'), start, current, target, unit: str(k.unit).trim(), owner: textOf(k.owner, 'name'), conf: confOf(k.confidence ?? k.status), p };
        })
        .filter((k) => k.text);
      const conf = confOf(o.confidence ?? o.status) || worst(krs.map((k) => k.conf));
      return { text: textOf(o, 'objective', 'text', 'title', 'name'), owner: textOf(o.owner, 'name'), conf, krs: krs.map((k) => ({ ...k, conf: k.conf || conf })), p: mean(krs.map((k) => k.p)) };
    })
    .filter((o) => o.text);
  const all = objectives.flatMap((o) => o.krs);
  const overall = mean(objectives.filter((o) => o.krs.length).map((o) => o.p));
  const tally = (['track', 'risk', 'off'] as const).map((c) => ({ c, n: all.filter((k) => k.conf === c).length })).filter((x) => x.n > 0);
  return (
    <Card>
      <Head
        title={data.title}
        sub={str(data.period)}
        aside={
          all.length > 0 ? (
            <div className="flex items-center gap-2.5">
              <div className="text-right leading-tight">
                <div className="text-[11.5px] text-fg-3">{tr('Overall')}</div>
              </div>
              <Ring value={overall * 100} size={52} stroke={5} tone={overall >= 1 ? 'good' : undefined}>
                <span className="text-[13px] font-semibold tabular-nums">{`${Math.round(overall * 100)}%`}</span>
              </Ring>
            </div>
          ) : undefined
        }
      />
      {tally.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {tally.map(({ c, n }) => (
            <Chip key={c} tone={CONF[c].tone}>
              {`${n} ${CONF[c].label().toLowerCase()}`}
            </Chip>
          ))}
          <span className="self-center text-[12px] text-fg-3">{tr('key results')}</span>
        </div>
      )}
      <div className="space-y-3">
        {objectives.map((o, k) => (
          <section key={k} className="rounded-xl border border-line">
            <div className="flex items-start gap-2.5 p-3 pb-2.5">
              <span className="grid h-6 shrink-0 place-items-center rounded-md bg-accent-soft px-1.5 text-[11.5px] font-bold text-accent">{`O${k + 1}`}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] leading-snug font-semibold text-fg">{o.text}</div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {o.owner && (
                    <span className="inline-flex items-center gap-1.5 text-[12px] text-fg-3">
                      <Avatar name={o.owner} className="h-6 w-6 text-[10px]" />
                      {o.owner}
                    </span>
                  )}
                  {o.conf && <Chip tone={CONF[o.conf].tone}>{CONF[o.conf].label()}</Chip>}
                </div>
              </div>
              {o.krs.length > 0 && <span className="text-[15px] font-semibold text-fg tabular-nums">{`${Math.round(o.p * 100)}%`}</span>}
            </div>
            {o.krs.length > 0 && (
              <ul className="m-0 list-none space-y-3 border-t border-line/70 p-3 pt-2.5">
                {o.krs.map((r, j) => {
                  const tone: Tone | undefined = r.p >= 1 ? 'good' : r.conf ? CONF[r.conf].tone : undefined;
                  return (
                    <li key={j}>
                      <div className="flex items-baseline gap-2">
                        <span className="text-[11px] font-semibold text-fg-3 tabular-nums">{`KR${j + 1}`}</span>
                        <Md text={r.text} inline className="min-w-0 flex-1 text-[13.5px] text-fg" />
                        <span className="text-[13px] font-semibold text-fg tabular-nums">{`${Math.round(r.p * 100)}%`}</span>
                      </div>
                      <Meter value={r.p * 100} tone={tone} className="mt-1.5" thin />
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-fg-3 tabular-nums">
                        <span>
                          {r.current !== null ? <span className="font-medium text-fg-2">{amount(r.current, r.unit)}</span> : '–'}
                          {r.target !== null && ` → ${amount(r.target, r.unit)}`}
                        </span>
                        {r.start !== 0 && <span>{tr('started at {0}').replace('{0}', amount(r.start, r.unit))}</span>}
                        {r.owner && (
                          <span className="inline-flex items-center gap-1">
                            <UserRound size={11} />
                            {r.owner}
                          </span>
                        )}
                        {r.conf && r.conf !== 'track' && r.conf !== o.conf && (
                          <span className="inline-flex items-center gap-1 font-medium" style={{ color: TONE_FILL[CONF[r.conf].tone] }}>
                            <ShieldAlert size={11} />
                            {CONF[r.conf].label()}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </Card>
  );
}

export const WORK_RISK_UIS: Record<string, AnswerUiView> = {
  'risk-matrix': RiskMatrix,
  raci: Raci,
  okrs: Okrs,
};
