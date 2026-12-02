// The answer UI for probabilities: a diagnostic test as natural frequencies and icons, or a probability tree with each
// path's joint probability (science-math.ts has the maths; shared/answer-ui/science.ts what it takes).
import { useMemo, useState, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { Btn, Card, Chip, fmtNum, Head, isObj, Md, NameLink, obj, Section, str, textOf, useAui, useKept, type Data } from '../kit';
import { fill } from './data-math';
import { crowd, frequencies, outcomes, prob, readTree, testOdds, type Branch, type Frequencies } from './science-math';

/** A probability as a percentage, with as many decimals as keep it from reading as 0 or 100 when it is not. */
function chance(p: number | null): string {
  if (p === null) return '—';
  const x = p * 100;
  if (x > 0 && x < 1) return `${fmtNum(x, { maximumSignificantDigits: 2, maximumFractionDigits: 8 })}%`;
  if (x > 99.9 && x < 100) return x > 99.99 ? `>${fmtNum(99.99)}%` : `${fmtNum(x, { maximumFractionDigits: 2 })}%`;
  return `${fmtNum(x, { maximumFractionDigits: 1 })}%`;
}

// ---- a diagnostic test --------------------------------------------------------------------------------------------------

type Group = 'tp' | 'fn' | 'fp' | 'tn';
const GROUPS: Group[] = ['tp', 'fn', 'fp', 'tn'];
const FILL: Record<Group, string> = {
  tp: 'var(--viz-8)',
  fn: 'color-mix(in oklab, var(--viz-8) 42%, var(--panel))',
  fp: 'var(--viz-4)',
  tn: 'color-mix(in oklab, var(--fg-3) 45%, var(--panel))',
};
const GROUP_NAME: Record<Group, () => string> = {
  tp: () => tr('Have it, test positive'),
  fn: () => tr('Have it, test negative (missed)'),
  fp: () => tr('Do not have it, test positive (false alarm)'),
  tn: () => tr('Do not have it, test negative'),
};

/** Everyone as squares, one each (or a few each in very large crowds), those with the same fate together. */
function Icons({ f, focus }: { f: Frequencies; focus: 'positive' | 'negative' | null }) {
  const count = Math.min(f.total, 10_000);
  const per = f.total / count;
  const cols = count > 1000 ? 125 : 50;
  const cell = 10;
  const dot = count > 1000 ? 8.2 : 7.8;
  // Each group's squares; a group with anyone in it keeps at least one.
  const sizes = GROUPS.map((g) => (f[g] > 0 ? Math.max(1, Math.round(f[g] / per)) : 0));
  sizes[3] = Math.max(0, count - sizes[0] - sizes[1] - sizes[2]);
  let at = 0;
  const paths = sizes.map((n) => {
    let d = '';
    for (let i = 0; i < n; i++, at++) d += `M${(at % cols) * cell} ${Math.floor(at / cols) * cell}h${dot}v${dot}h-${dot}z`;
    return d;
  });
  const rows = Math.ceil(count / cols);
  return (
    <svg viewBox={`0 0 ${cols * cell - (cell - dot)} ${rows * cell - (cell - dot)}`} className="block h-auto w-full" role="img" aria-label={GROUPS.map((g) => `${GROUP_NAME[g]()}: ${fmtNum(f[g])}`).join('; ')}>
      {GROUPS.map((g, i) => (
        <path key={g} d={paths[i]} fill={FILL[g]} opacity={focus === null || (focus === 'positive') === (g === 'tp' || g === 'fp') ? 1 : 0.3} className="transition-opacity duration-200" />
      ))}
    </svg>
  );
}

/** A box of the tree of whole people. */
function People({ n, label, swatch, className, dim }: { n: number; label: string; swatch?: string; className?: string; dim?: boolean }) {
  return (
    <div className={cx('min-w-0 rounded-lg border border-line bg-bg-1 px-1.5 py-1 text-center transition-opacity', dim && 'opacity-40', className)}>
      <div className="flex items-center justify-center gap-1 text-[15px] leading-tight font-semibold tabular-nums">
        {swatch && <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: swatch }} />}
        {fmtNum(n)}
      </div>
      <div className="text-[11px] leading-tight break-words text-fg-3">{label}</div>
    </div>
  );
}

const Fork = () => (
  <div className="relative mx-[25%] h-3" aria-hidden>
    <span className="absolute top-0 left-1/2 h-1.5 w-px bg-line-2" />
    <span className="absolute inset-x-0 top-1.5 h-1.5 border-x border-t border-line-2" />
  </div>
);

const LOGIT = (p: number) => Math.log(p / (1 - p));
const FROM = LOGIT(0.0001);
const TO = LOGIT(0.99);

function Slider({ label, value, text, onChange, at, from, disabled }: { label: ReactNode; value: number; text: string; onChange: (v: number) => void; at: (p: number) => number; from: (t: number) => number; disabled: boolean }) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="min-w-0 text-fg-2">{label}</span>
        <span className="shrink-0 font-semibold tabular-nums">{text}</span>
      </div>
      <input type="range" min={0} max={1000} step={1} value={Math.round(Math.max(0, Math.min(1, at(value))) * 1000)} disabled={disabled} onChange={(e) => onChange(from(Number(e.target.value) / 1000))} aria-label={typeof label === 'string' ? label : undefined} aria-valuetext={text} className="mt-0.5 block h-6 w-full cursor-pointer accent-[var(--accent)] disabled:cursor-default disabled:opacity-60" />
    </div>
  );
}

/** Three figures: a rounder share from a slider's place. */
const rounded = (p: number) => Number(p.toPrecision(p < 0.1 ? 2 : 3));

function Test({ test }: { test: Data }) {
  const { done } = useAui();
  const given = { prev: prob(test.prevalence), sens: prob(test.sensitivity), spec: prob(test.specificity) };
  const [mine, setMine] = useKept<Partial<Record<'prev' | 'sens' | 'spec', number>>>('test', {});
  const [focus, setFocus] = useState<'positive' | 'negative' | null>('positive');
  const prev = mine.prev ?? given.prev;
  const sens = mine.sens ?? given.sens;
  const spec = mine.spec ?? given.spec;
  const condition = str(test.condition) || tr('the condition');
  if (prev === null || sens === null || spec === null) return done ? <div className="text-[13px] text-warn">{tr('A test needs its prevalence, sensitivity and specificity, each from 0 to 1.')}</div> : null;
  const odds = testOdds(prev, sens, spec);
  const f = frequencies(prev, sens, spec, crowd(prev));
  const changed = Object.keys(mine).length > 0;
  const positives = f.tp + f.fp;
  const negatives = f.tn + f.fn;
  const answers = [
    { key: 'positive' as const, p: odds.ppv, head: tr('If the test is positive'), text: fill(tr('chance of having {0}'), condition), detail: fill(tr('{0} of {1} positives have it'), fmtNum(f.tp), fmtNum(positives)) },
    { key: 'negative' as const, p: odds.npv, head: tr('If the test is negative'), text: fill(tr('chance of not having {0}'), condition), detail: fill(tr('{0} of {1} negatives are clear'), fmtNum(f.tn), fmtNum(negatives)) },
  ];
  const set = (k: 'prev' | 'sens' | 'spec') => (v: number) => setMine((m) => ({ ...m, [k]: v }));
  return (
    <>
      <div className="grid gap-2 @md:grid-cols-2">
        {answers.map((a) => (
          <button key={a.key} type="button" aria-pressed={focus === a.key} onClick={() => setFocus((x) => (x === a.key ? null : a.key))} className={cx('min-w-0 rounded-xl border px-3.5 py-2.5 text-left transition-colors', focus === a.key ? 'border-accent bg-accent-soft' : 'border-line bg-bg-1 hover:border-line-2')}>
            <span className="block text-[12.5px] text-fg-3">{a.head}</span>
            <span className="block text-[26px] leading-tight font-semibold tracking-tight tabular-nums">{chance(a.p)}</span>
            <span className="block text-[13px]">{a.text}</span>
            <span className="block text-[12px] text-fg-3 tabular-nums">{a.detail}</span>
          </button>
        ))}
      </div>
      <Section title={str(test.population) ? fill(tr('Out of {0}: {1}'), fmtNum(f.total), str(test.population)) : fill(tr('Out of {0} people'), fmtNum(f.total))} className="mt-4">
        <People n={f.total} label={tr('people')} className="mx-auto w-1/2 @md:w-1/3" />
        <Fork />
        <div className="grid grid-cols-2 gap-1.5">
          <div className="min-w-0">
            <People n={f.sick} label={fill(tr('have {0}'), condition)} className="mx-auto max-w-56" />
            <Fork />
            <div className="grid grid-cols-2 gap-1">
              <People n={f.tp} label={tr('test positive')} swatch={FILL.tp} dim={focus === 'negative'} />
              <People n={f.fn} label={tr('test negative')} swatch={FILL.fn} dim={focus === 'positive'} />
            </div>
          </div>
          <div className="min-w-0">
            <People n={f.well} label={tr('do not')} className="mx-auto max-w-56" />
            <Fork />
            <div className="grid grid-cols-2 gap-1">
              <People n={f.fp} label={tr('test positive')} swatch={FILL.fp} dim={focus === 'negative'} />
              <People n={f.tn} label={tr('test negative')} swatch={FILL.tn} dim={focus === 'positive'} />
            </div>
          </div>
        </div>
      </Section>
      <div className="mt-4">
        <Icons f={f} focus={focus} />
        <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-fg-2">
          {GROUPS.map((g) => (
            <span key={g} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: FILL[g] }} />
              {GROUP_NAME[g]()} <b className="font-semibold tabular-nums">{fmtNum(f[g])}</b>
            </span>
          ))}
        </div>
        {f.total > 10_000 && <div className="mt-1 text-[11.5px] text-fg-3">{fill(tr('Each square stands for {0} people.'), fmtNum(f.total / 10_000))}</div>}
      </div>
      <div className="mt-4 grid gap-x-6 gap-y-2.5 rounded-xl bg-bg-1 px-3.5 py-3 @2xl:grid-cols-3">
        <Slider label={tr('How common (prevalence)')} value={prev} text={chance(prev)} onChange={set('prev')} at={(p) => (LOGIT(Math.max(0.0001, Math.min(0.99, p))) - FROM) / (TO - FROM)} from={(t) => rounded(1 / (1 + Math.exp(-(FROM + t * (TO - FROM)))))} disabled={!done} />
        <Slider label={tr('Sensitivity: catches those who have it')} value={sens} text={chance(sens)} onChange={set('sens')} at={(p) => (p - 0.5) / 0.5} from={(t) => rounded(0.5 + t * 0.5)} disabled={!done} />
        <Slider label={tr('Specificity: clears those who do not')} value={spec} text={chance(spec)} onChange={set('spec')} at={(p) => (p - 0.5) / 0.5} from={(t) => rounded(0.5 + t * 0.5)} disabled={!done} />
        {changed && (
          <Btn icon={<RotateCcw size={13} />} onClick={() => setMine({})} className="justify-self-start @2xl:col-span-3">
            {tr('Back to the given figures')}
          </Btn>
        )}
      </div>
      <div className="mt-2 text-[11.5px] text-fg-3">{tr('Whole people are rounded; the percentages are exact.')}</div>
      {str(obj(test.source).name) && (
        <div className="mt-1 text-[11.5px] text-fg-3">
          {tr('Source')}: <NameLink url={obj(test.source).url}>{str(obj(test.source).name)}</NameLink>
        </div>
      )}
    </>
  );
}

// ---- a tree ----------------------------------------------------------------------------------------------------------

function Node({ b, picked, toggle }: { b: Branch; picked: string[]; toggle: (id: string) => void }) {
  const leaf = !b.children.length;
  const on = picked.includes(b.id);
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="rounded-md bg-bg-2 px-1.5 py-0.5 text-[11.5px] font-semibold text-fg-2 tabular-nums">{chance(b.p)}</span>
        <span className={cx('min-w-0 text-[13.5px]', b.highlight && 'font-semibold text-accent')} translate="no">
          {b.label}
        </span>
      </span>
      {b.joint !== null && (b.path.length > 1 || leaf) && (
        <span className="flex shrink-0 items-center gap-2">
          <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-bg-3 @md:block">
            <span className="block h-full rounded-full" style={{ width: `${b.joint * 100}%`, background: on || b.highlight ? 'var(--accent)' : leaf ? 'var(--viz-1)' : 'var(--fg-3)' }} />
          </span>
          <span className={cx('w-16 text-right text-[13px] tabular-nums', leaf ? 'font-semibold' : 'text-fg-3')}>{chance(b.joint)}</span>
        </span>
      )}
    </>
  );
  const row = 'flex w-full items-start gap-2 rounded-lg border px-2 py-1.5 text-left';
  return (
    <li className="relative">
      {leaf ? (
        <button type="button" aria-pressed={on} onClick={() => toggle(b.id)} className={cx(row, 'transition-colors', on ? 'border-accent bg-accent-soft' : b.highlight ? 'border-accent/50' : 'border-line hover:border-line-2')}>
          {body}
        </button>
      ) : (
        <div className={cx(row, 'border-transparent bg-bg-1')}>{body}</div>
      )}
      {b.note && <Md text={b.note} className="mt-0.5 px-2 text-[12px] text-fg-3" />}
      {b.off !== null && <div className="mt-0.5 px-2 text-[12px] text-warn">{fill(tr('The branches from here add up to {0}, not 100%.'), chance(b.off))}</div>}
      {b.children.length > 0 && <Branches list={b.children} picked={picked} toggle={toggle} nested />}
    </li>
  );
}

function Branches({ list, picked, toggle, nested }: { list: Branch[]; picked: string[]; toggle: (id: string) => void; nested?: boolean }) {
  return (
    <ul className={cx('m-0 flex list-none flex-col gap-1.5 p-0', nested && 'mt-1.5 ml-3 border-l border-line-2 pl-3 @md:ml-4 @md:pl-4')}>
      {list.map((b) => (
        <Node key={b.id} b={b} picked={picked} toggle={toggle} />
      ))}
    </ul>
  );
}

function ProbTree({ raw }: { raw: unknown }) {
  const { done } = useAui();
  const tree = useMemo(() => readTree(raw, done), [raw, done]);
  const [picked, setPicked] = useKept<string[]>('picked', []);
  const toggle = (id: string) => setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const chosen = tree.leaves.filter((l) => picked.includes(l.id) && l.joint !== null);
  const all = outcomes(tree);
  return (
    <>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[11.5px] text-fg-3">
        <span>{tr('Given the branch before it')}</span>
        <span>{tr('Whole path')}</span>
      </div>
      <Branches list={tree.branches} picked={picked} toggle={toggle} />
      {tree.off !== null && <div className="mt-1 text-[12px] text-warn">{fill(tr('The first branches add up to {0}, not 100%.'), chance(tree.off))}</div>}
      {done && tree.leaves.length > 1 && (
        <div className="mt-2 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
          {chosen.length ? (
            <>
              <span>
                {chosen.length === 1 ? tr('The path picked:') : fill(tr('Any of the {0} paths picked:'), fmtNum(chosen.length))} <b className="font-semibold tabular-nums">{chance(chosen.reduce((a, l) => a + (l.joint as number), 0))}</b>
              </span>
              <Btn icon={<RotateCcw size={13} />} onClick={() => setPicked([])} className="!h-7">
                {tr('Clear')}
              </Btn>
            </>
          ) : (
            <span className="text-[12.5px] text-fg-3">{tr('Tap the ends of paths to add their chances up.')}</span>
          )}
        </div>
      )}
      {done && all.length > 0 && (
        <Section title={tr('By outcome')} className="mt-3 border-t border-line pt-3">
          <div className="flex flex-col gap-2">
            {all.map((o) => (
              <div key={o.label} className="rounded-xl bg-bg-1 px-3 py-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-semibold" translate="no">
                    {o.label}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{chance(o.p)}</span>
                </div>
                {o.from.length > 1 && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-fg-3">
                    <span>{tr('Given this, it came by')}</span>
                    {o.from.map((x) => (
                      <Chip key={x.label}>
                        <span translate="no">{x.label}</span> <b className="font-semibold text-fg tabular-nums">{chance(x.given)}</b>
                      </Chip>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

export function ProbabilityTree({ data }: { data: Data }) {
  const test = isObj(data.test) ? data.test : null;
  const tree = data.tree ?? data.branches;
  return (
    <Card>
      <Head title={data.title} sub={test ? textOf(test, 'name') : undefined} />
      {test ? <Test test={test} /> : Array.isArray(tree) ? <ProbTree raw={tree} /> : null}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
