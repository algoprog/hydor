// Answer UIs that draw work as a diagram: a fishbone (cause and effect), a business model or lean canvas, and a customer
// journey map (shared/answer-ui/work.ts has what each takes).
import type { ReactNode } from 'react';
import { Annoyed, Boxes, Coins, Crosshair, Frown, Gift, Handshake, Heart, Laugh, Lightbulb, ListChecks, Meh, Puzzle, Receipt, Route, ShieldCheck, Smile, TriangleAlert, UserRound, Users, Wrench, Gauge, type LucideIcon } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Card, Chip, Copy, Head, isObj, Md, num, Section, seriesColor, str, textOf, TONE_FILL, yes, type AnswerUiView, type Data, type Tone } from '../kit';
import { clamp, lines, plainLine } from './work-bits';

// ---- fishbone -------------------------------------------------------------------------------------------------------------

interface Cause {
  text: string;
  root: boolean;
  sub: string[];
}
interface Bone {
  i: number;
  name: string;
  causes: Cause[];
}

function readBones(data: Data): Bone[] {
  return arr(data.categories ?? data.bones ?? data.groups)
    .map((c) => (isObj(c) ? c : { name: str(c), causes: [] }))
    .map((c, i) => ({
      i,
      name: textOf(c, 'name', 'category', 'title', 'label'),
      causes: arr(c.causes ?? c.items)
        .map((x) => (isObj(x) ? x : { cause: str(x) }))
        .map((x) => ({
          text: textOf(x, 'cause', 'text', 'title', 'name'),
          root: yes(x.root ?? x.root_cause ?? x.likely_root),
          sub: lines(x.sub ?? x.sub_causes ?? x.why, textOf, 'text', 'cause'),
        }))
        .filter((x) => x.text),
    }))
    .filter((c) => c.name || c.causes.length);
}

function CauseList({ causes, color }: { causes: Cause[]; color: string }) {
  return (
    <ul className="m-0 list-none space-y-1 p-0">
      {causes.map((c, k) => (
        <li key={k} className={cx('rounded-md text-[12.5px] leading-snug', c.root ? 'bg-accent-soft px-1.5 py-1' : 'px-1.5 py-0.5')}>
          <div className="flex items-start gap-1.5">
            {c.root ? <Crosshair size={13} className="mt-[3px] shrink-0 text-accent" aria-label={tr('Likely root cause')} /> : <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full" style={{ background: color }} />}
            <Md text={c.text} inline className={cx('min-w-0', c.root ? 'font-semibold text-fg' : 'text-fg-2')} />
          </div>
          {c.sub.length > 0 && (
            <ul className="m-0 mt-0.5 ml-[18px] list-none space-y-0.5 p-0">
              {c.sub.map((s, j) => (
                <li key={j} className="flex items-start gap-1.5 text-[12px] text-fg-3">
                  <span aria-hidden className="mt-px shrink-0">
                    ↳
                  </span>
                  <Md text={s} inline className="min-w-0" />
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

function BoneHead({ name, color }: { name: string; color: string }) {
  return (
    <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12.5px] font-semibold text-fg" style={{ borderColor: color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}>
      <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
    </div>
  );
}

function Fishbone({ data }: { data: Data; done: boolean }) {
  const bones = readBones(data);
  const problem = str(data.problem ?? data.effect ?? data.head);
  const roots = bones.flatMap((b) => b.causes.filter((c) => c.root).map((c) => ({ cat: b.name, text: c.text })));
  // The diagram needs room for up to four bones a side; more categories read as the list.
  const diagram = bones.length >= 2 && bones.length <= 8;
  const top = bones.filter((_, k) => k % 2 === 0);
  const bottom = bones.filter((_, k) => k % 2 === 1);
  const cols = Math.max(top.length, bottom.length, 1);
  const bone = (b: Bone, up: boolean) => {
    const color = seriesColor(b.i);
    const connector = (
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="block h-9 w-full overflow-visible">
        <line x1={up ? 0 : 100} y1={0} x2={up ? 100 : 0} y2={100} stroke={color} strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    );
    const body = (
      <div className="min-w-0 border-l-2 pl-2" style={{ borderColor: color }}>
        <CauseList causes={b.causes} color={color} />
      </div>
    );
    return (
      <div key={b.i} className={cx('flex min-w-0 flex-col px-1.5', up ? 'justify-end' : 'justify-start')}>
        {up ? (
          <>
            <div className="mb-1.5">
              <BoneHead name={b.name} color={color} />
            </div>
            {body}
            {connector}
          </>
        ) : (
          <>
            {connector}
            {body}
            <div className="mt-1.5">
              <BoneHead name={b.name} color={color} />
            </div>
          </>
        )}
      </div>
    );
  };
  const markdown = () =>
    [
      `## ${str(data.title) || problem}`,
      ...(problem && str(data.title) ? [`**${tr('Problem')}:** ${plainLine(problem)}`] : []),
      ...bones.flatMap((b) => ['', `### ${b.name}`, ...b.causes.flatMap((c) => [`- ${plainLine(c.text)}${c.root ? ` (${tr('likely root cause')})` : ''}`, ...c.sub.map((s) => `  - ${plainLine(s)}`)])]),
    ].join('\n');
  return (
    <Card>
      <Head title={data.title} aside={bones.length > 0 ? <Copy text={markdown} label={tr('Copy as Markdown')} /> : undefined} />
      {problem && (
        <div className={cx('mb-3 rounded-xl bg-accent px-3.5 py-2.5 text-accent-fg', diagram && '@2xl:hidden')}>
          <div className="text-[11px] font-semibold tracking-wide uppercase opacity-80">{tr('Problem')}</div>
          <div className="text-[14.5px] leading-snug font-semibold">{problem}</div>
        </div>
      )}
      {diagram && (
        <div className="mb-1 hidden @2xl:block">
          <div className="grid gap-x-3" style={{ gridTemplateColumns: 'minmax(0,1fr) 11rem', gridTemplateRows: '1fr auto 1fr' }}>
            <div className="grid items-end" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gridColumn: 1, gridRow: 1 }}>
              {top.map((b) => bone(b, true))}
            </div>
            <div aria-hidden className="relative self-center" style={{ gridColumn: 1, gridRow: 2 }}>
              <div className="h-[3px] rounded-full bg-fg-3/70" />
              <span className="absolute top-1/2 right-0 h-0 w-0 -translate-y-1/2 border-y-[6px] border-l-[9px] border-y-transparent border-l-fg-3/70" />
            </div>
            <div className="grid items-start" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gridColumn: 1, gridRow: 3 }}>
              {bottom.map((b) => bone(b, false))}
            </div>
            <div className="self-center rounded-xl bg-accent px-3.5 py-3 text-accent-fg" style={{ gridColumn: 2, gridRow: '1 / span 3' }}>
              <div className="text-[11px] font-semibold tracking-wide uppercase opacity-80">{tr('Problem')}</div>
              <div className="text-[14px] leading-snug font-semibold">{problem || '…'}</div>
            </div>
          </div>
        </div>
      )}
      <div className={cx('grid gap-2.5', diagram && '@2xl:hidden')}>
        {bones.map((b) => (
          <section key={b.i} className="rounded-xl border border-line bg-bg-1/60 p-3" style={{ borderLeft: `4px solid ${seriesColor(b.i)}` }}>
            <h4 className="mb-1.5 text-[13.5px] font-semibold text-fg">{b.name}</h4>
            <CauseList causes={b.causes} color={seriesColor(b.i)} />
          </section>
        ))}
      </div>
      {roots.length > 0 && (
        <Section title={tr('Likely root causes')} className="mt-4 border-t border-line pt-3.5">
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {roots.map((r, k) => (
              <li key={k}>
                {/* The category and the cause read as one sentence that wraps, not two columns squeezed side by side. */}
                <Chip tone="accent" className="!max-w-none !items-start !whitespace-normal">
                  <Crosshair size={11} className="mt-[3px] shrink-0" />
                  <span className="min-w-0">
                    <span className="text-fg-3">{r.cat}:</span> <span className="text-fg">{plainLine(r.text)}</span>
                  </span>
                </Chip>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Card>
  );
}

// ---- business model canvas and lean canvas ----------------------------------------------------------------------------------

interface Slot {
  /** The fields it may be given in, the first as the data's own name. */
  keys: string[];
  title: () => string;
  Icon: LucideIcon;
  /** Its place on a wide canvas: five columns of two grid columns each, three rows. */
  place: string;
  lead?: boolean;
}

const BUSINESS: Slot[] = [
  { keys: ['customer_segments', 'segments', 'customers'], title: () => tr('Customer segments'), Icon: Users, place: '@2xl:col-[9/11] @2xl:row-[1/3]' },
  { keys: ['value_propositions', 'value_proposition', 'value'], title: () => tr('Value propositions'), Icon: Gift, place: '@2xl:col-[5/7] @2xl:row-[1/3]', lead: true },
  { keys: ['channels'], title: () => tr('Channels'), Icon: Route, place: '@2xl:col-[7/9] @2xl:row-[2/3]' },
  { keys: ['customer_relationships', 'relationships'], title: () => tr('Customer relationships'), Icon: Heart, place: '@2xl:col-[7/9] @2xl:row-[1/2]' },
  { keys: ['revenue_streams', 'revenue'], title: () => tr('Revenue streams'), Icon: Coins, place: '@2xl:col-[6/11] @2xl:row-[3/4]' },
  { keys: ['key_resources', 'resources'], title: () => tr('Key resources'), Icon: Boxes, place: '@2xl:col-[3/5] @2xl:row-[2/3]' },
  { keys: ['key_activities', 'activities'], title: () => tr('Key activities'), Icon: ListChecks, place: '@2xl:col-[3/5] @2xl:row-[1/2]' },
  { keys: ['key_partners', 'partners'], title: () => tr('Key partners'), Icon: Handshake, place: '@2xl:col-[1/3] @2xl:row-[1/3]' },
  { keys: ['cost_structure', 'costs'], title: () => tr('Cost structure'), Icon: Receipt, place: '@2xl:col-[1/6] @2xl:row-[3/4]' },
];

const LEAN: Slot[] = [
  { keys: ['customer_segments', 'segments', 'customers'], title: () => tr('Customer segments'), Icon: Users, place: '@2xl:col-[9/11] @2xl:row-[1/3]' },
  { keys: ['problem', 'problems'], title: () => tr('Problem'), Icon: TriangleAlert, place: '@2xl:col-[1/3] @2xl:row-[1/3]' },
  { keys: ['unique_value_proposition', 'uvp', 'value_propositions', 'value_proposition'], title: () => tr('Unique value proposition'), Icon: Gift, place: '@2xl:col-[5/7] @2xl:row-[1/3]', lead: true },
  { keys: ['solution', 'solutions'], title: () => tr('Solution'), Icon: Puzzle, place: '@2xl:col-[3/5] @2xl:row-[1/2]' },
  { keys: ['channels'], title: () => tr('Channels'), Icon: Route, place: '@2xl:col-[7/9] @2xl:row-[2/3]' },
  { keys: ['unfair_advantage', 'advantage'], title: () => tr('Unfair advantage'), Icon: ShieldCheck, place: '@2xl:col-[7/9] @2xl:row-[1/2]' },
  { keys: ['key_metrics', 'metrics'], title: () => tr('Key metrics'), Icon: Gauge, place: '@2xl:col-[3/5] @2xl:row-[2/3]' },
  { keys: ['revenue_streams', 'revenue'], title: () => tr('Revenue streams'), Icon: Coins, place: '@2xl:col-[6/11] @2xl:row-[3/4]' },
  { keys: ['cost_structure', 'costs'], title: () => tr('Cost structure'), Icon: Receipt, place: '@2xl:col-[1/6] @2xl:row-[3/4]' },
];

/** The points of a block: a list, or one text with a line to each point. */
const pointsOf = (data: Data, keys: string[]): string[] => {
  const k = keys.find((x) => data[x] !== undefined || data[x.replace(/_/g, ' ')] !== undefined);
  return k ? lines(data[k] ?? data[k.replace(/_/g, ' ')], textOf, 'text', 'point', 'name', 'title') : [];
};

function Canvas({ data }: { data: Data; done: boolean }) {
  const kindWord = str(data.kind ?? data.type).trim().toLowerCase();
  const leanOnly = ['problem', 'solution', 'key_metrics', 'unfair_advantage', 'unique_value_proposition'].some((k) => data[k] !== undefined);
  const businessOnly = ['key_partners', 'key_activities', 'key_resources', 'value_propositions', 'customer_relationships'].some((k) => data[k] !== undefined);
  const lean = /lean/.test(kindWord) || (!kindWord && leanOnly && !businessOnly);
  const slots = lean ? LEAN : BUSINESS;
  const blocks = slots.map((s) => ({ s, points: pointsOf(data, s.keys) }));
  const markdown = () =>
    [
      `## ${str(data.title) || (lean ? tr('Lean canvas') : tr('Business model canvas'))}`,
      ...blocks.filter((b) => b.points.length).flatMap((b) => ['', `### ${b.s.title()}`, ...b.points.map((p) => `- ${plainLine(p)}`)]),
    ].join('\n');
  return (
    <Card>
      <Head title={data.title} kicker={lean ? tr('Lean canvas') : tr('Business model canvas')} aside={blocks.some((b) => b.points.length) ? <Copy text={markdown} label={tr('Copy as Markdown')} /> : undefined} />
      <div className="grid gap-2 @2xl:grid-cols-10">
        {blocks.map(({ s, points }) => (
          <section key={s.keys[0]} className={cx('flex min-w-0 flex-col rounded-xl border p-3', s.lead ? 'border-accent/50 bg-accent-soft/60' : 'border-line bg-bg-1/60', s.place)}>
            <h4 className="aui-h4 mb-2 flex items-center gap-1.5 !text-[11px] leading-tight">
              <s.Icon size={13} className={cx('shrink-0', s.lead ? 'text-accent' : 'text-fg-3')} aria-hidden />
              <span className="min-w-0">{s.title()}</span>
            </h4>
            {points.length > 0 ? (
              <ul className="m-0 list-none space-y-1.5 p-0">
                {points.map((p, k) => (
                  <li key={k} className="flex items-start gap-1.5 text-[12.5px] leading-snug text-fg-2">
                    <span aria-hidden className={cx('mt-[6px] h-1 w-1 shrink-0 rounded-full', s.lead ? 'bg-accent' : 'bg-fg-3')} />
                    <Md text={p} inline className="min-w-0" />
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-[12.5px] text-fg-3/70">–</span>
            )}
          </section>
        ))}
      </div>
    </Card>
  );
}

// ---- customer journey map -----------------------------------------------------------------------------------------------------

interface Stage {
  i: number;
  name: string;
  actions: string[];
  touchpoints: string[];
  thoughts: string[];
  emotion: number | null;
  pains: string[];
  opportunities: string[];
}

const LABEL_W = 120;
const COL_MIN = 156;
const CURVE_H = 104;
const CURVE_PAD = 18;

const EMOTION_ICON: LucideIcon[] = [Frown, Annoyed, Meh, Smile, Laugh];
const emotionTone = (e: number): Tone => (e <= 2 ? 'bad' : e < 4 ? 'warn' : 'good');

function JourneyMap({ data }: { data: Data; done: boolean }) {
  const raw = arr(data.stages ?? data.steps ?? data.phases).map((s) => (isObj(s) ? s : { name: str(s) }));
  // An emotion from 1 to 5; a scale that goes below zero (-2 to 2) is moved up to it.
  const below = raw.some((s) => (num(s.emotion ?? s.sentiment ?? s.mood) ?? 1) < 0);
  const stages: Stage[] = raw
    .map((s, i) => {
      const e = num(s.emotion ?? s.sentiment ?? s.mood);
      return {
        i,
        name: textOf(s, 'name', 'stage', 'title'),
        actions: lines(s.actions ?? s.action, textOf, 'text'),
        touchpoints: lines(s.touchpoints ?? s.touchpoint, textOf, 'text', 'name'),
        thoughts: lines(s.thoughts ?? s.thinking ?? s.feelings, textOf, 'text'),
        emotion: e === null ? null : clamp(Math.round(below ? e + 3 : e), 1, 5),
        pains: lines(s.pains ?? s.pain_points ?? s.painpoints, textOf, 'text'),
        opportunities: lines(s.opportunities ?? s.ideas, textOf, 'text'),
      };
    })
    .filter((s) => s.name || s.actions.length || s.thoughts.length);
  const n = stages.length;
  const felt = stages.filter((s) => s.emotion !== null);
  const low = felt.length > 1 ? felt.reduce((a, b) => (b.emotion! < a.emotion! ? b : a)) : null;
  const high = felt.length > 1 ? felt.reduce((a, b) => (b.emotion! > a.emotion! ? b : a)) : null;
  const point = (s: Stage) => ({ x: ((s.i + 0.5) / Math.max(1, n)) * 100, y: CURVE_PAD + ((5 - s.emotion!) / 4) * (CURVE_H - 2 * CURVE_PAD) });
  // A smooth line through the stages that have an emotion: level where it meets each stage, curving between.
  const path = felt
    .map((s, k) => {
      const p = point(s);
      if (!k) return `M ${p.x} ${p.y}`;
      const q = point(felt[k - 1]);
      const mid = (p.x + q.x) / 2;
      return `C ${mid} ${q.y}, ${mid} ${p.y}, ${p.x} ${p.y}`;
    })
    .join(' ');
  const has = (f: (s: Stage) => boolean) => stages.some(f);
  const template = `${LABEL_W}px repeat(${n}, minmax(${COL_MIN}px, 1fr))`;
  const row = (key: string, label: string, Icon: LucideIcon, cell: (s: Stage) => ReactNode, extra?: string) => (
    <div key={key} className={cx('grid border-t border-line', extra)} style={{ gridTemplateColumns: template }}>
      <div className="sticky left-0 z-[2] flex items-start gap-1.5 bg-panel py-2.5 pr-2 pl-3 text-[10.5px] leading-tight font-semibold tracking-normal break-normal text-fg-3 uppercase @lg:pl-5">
        <Icon size={13} className="mt-px shrink-0" aria-hidden />
        <span className="min-w-0">{label}</span>
      </div>
      {stages.map((s) => (
        <div key={s.i} className="min-w-0 border-l border-line/60 px-2.5 py-2.5">
          {cell(s)}
        </div>
      ))}
    </div>
  );
  const list = (items: string[], dot: string) => (
    <ul className="m-0 list-none space-y-1 p-0">
      {items.map((t, k) => (
        <li key={k} className="flex items-start gap-1.5 text-[12.5px] leading-snug text-fg-2">
          <span aria-hidden className={cx('mt-[6px] h-1 w-1 shrink-0 rounded-full', dot)} />
          <Md text={t} inline className="min-w-0" />
        </li>
      ))}
    </ul>
  );
  return (
    <Card pad={false}>
      <div className="p-4 pb-3 @lg:p-5 @lg:pb-3">
        <Head title={data.title} className="mb-1.5" />
        {(str(data.persona) || str(data.scenario)) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-fg-2">
            {str(data.persona) && (
              <span className="inline-flex items-center gap-1.5 font-medium text-fg">
                <UserRound size={14} className="text-fg-3" />
                {str(data.persona)}
              </span>
            )}
            {str(data.scenario) && <Md text={data.scenario} inline className="text-fg-3" />}
          </div>
        )}
        {low && high && low.i !== high.i && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <Chip className="whitespace-normal!" tone="bad">{`${tr('Lowest point')}: ${low.name}`}</Chip>
            <Chip className="whitespace-normal!" tone="good">{`${tr('Best moment')}: ${high.name}`}</Chip>
          </div>
        )}
      </div>
      {n > 0 && (
        <div className="overflow-x-auto">
          <div style={{ minWidth: LABEL_W + n * COL_MIN }}>
            <div className="grid" style={{ gridTemplateColumns: template }}>
              <div className="sticky left-0 z-[2] bg-panel" />
              {stages.map((s) => (
                <div key={s.i} className="min-w-0 px-1.5 pb-2">
                  <div className="flex items-center gap-2 rounded-lg bg-bg-2 px-2.5 py-1.5">
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-bold text-accent-fg tabular-nums">{s.i + 1}</span>
                    <span className="min-w-0 text-[13px] leading-tight font-semibold text-fg">{s.name}</span>
                  </div>
                </div>
              ))}
            </div>
            {has((s) => s.actions.length > 0) && row('actions', tr('Actions'), ListChecks, (s) => list(s.actions, 'bg-fg-3'))}
            {has((s) => s.touchpoints.length > 0) &&
              row('touch', tr('Touchpoints'), Route, (s) => (
                <div className="flex flex-wrap gap-1">
                  {s.touchpoints.map((t, k) => (
                    <Chip key={k} className="!max-w-full whitespace-normal!">
                      {t}
                    </Chip>
                  ))}
                </div>
              ))}
            {has((s) => s.thoughts.length > 0) &&
              row('thoughts', tr('Thoughts'), Lightbulb, (s) => (
                <div className="space-y-1">
                  {s.thoughts.map((t, k) => (
                    <Md key={k} text={t} className="text-[12.5px] leading-snug text-fg-2 italic" />
                  ))}
                </div>
              ))}
            {felt.length > 0 && (
              <div className="grid border-t border-line" style={{ gridTemplateColumns: template }}>
                <div className="sticky left-0 z-[2] flex items-start gap-1.5 bg-panel py-2.5 pr-2 pl-3 text-[10.5px] leading-tight font-semibold tracking-normal break-normal text-fg-3 uppercase @lg:pl-5">
                  <Smile size={13} className="mt-px shrink-0" aria-hidden />
                  <span className="min-w-0">{tr('Feeling')}</span>
                </div>
                <div className="relative border-l border-line/60" style={{ gridColumn: `2 / span ${n}`, height: CURVE_H, background: 'linear-gradient(to bottom, color-mix(in srgb, var(--ok) 9%, transparent), transparent 50%, color-mix(in srgb, var(--err) 9%, transparent))' }}>
                  <div aria-hidden className="absolute inset-x-0 border-t border-dashed border-line-2" style={{ top: CURVE_H / 2 }} />
                  {felt.length > 1 && (
                    <svg aria-hidden viewBox={`0 0 100 ${CURVE_H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
                      <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity={0.75} />
                    </svg>
                  )}
                  {felt.map((s) => {
                    const p = point(s);
                    const E = EMOTION_ICON[s.emotion! - 1];
                    const tone = emotionTone(s.emotion!);
                    return (
                      <span
                        key={s.i}
                        title={`${s.name}: ${s.emotion}/5`}
                        className="absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 bg-panel shadow-sm"
                        style={{ left: `${p.x}%`, top: p.y, borderColor: TONE_FILL[tone], color: TONE_FILL[tone] }}
                      >
                        <E size={16} aria-label={`${s.emotion}/5`} />
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
            {has((s) => s.pains.length > 0) &&
              row('pains', tr('Pain points'), TriangleAlert, (s) => (
                <div className="space-y-1">
                  {s.pains.map((t, k) => (
                    <div key={k} className="rounded-md bg-err/10 px-2 py-1 text-[12.5px] leading-snug text-fg-2">
                      <Md text={t} inline />
                    </div>
                  ))}
                </div>
              ))}
            {has((s) => s.opportunities.length > 0) &&
              row('ideas', tr('Opportunities'), Wrench, (s) => (
                <div className="space-y-1">
                  {s.opportunities.map((t, k) => (
                    <div key={k} className="rounded-md bg-ok/10 px-2 py-1 text-[12.5px] leading-snug text-fg-2">
                      <Md text={t} inline />
                    </div>
                  ))}
                </div>
              ))}
          </div>
        </div>
      )}
    </Card>
  );
}

export const WORK_DIAGRAM_UIS: Record<string, AnswerUiView> = {
  fishbone: Fishbone,
  canvas: Canvas,
  'journey-map': JourneyMap,
};
