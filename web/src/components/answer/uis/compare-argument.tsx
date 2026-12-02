// The argument map (compare.tsx's `argument-map`): a claim, the reasons for and against it, each with its own supporting
// and opposing points hanging under it, their strength marked, sources linked, branches folding, and a verdict.
import { useState } from 'react';
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, Minus, Plus, Scale } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, hostOf, isObj, Md, NameLink, num, str, textOf, useKept, webLink, type Data } from '../kit';

type Side = 'for' | 'against';
interface Reason {
  /** Its place in the tree ("0.1"): what its fold is kept by. */
  at: string;
  text: string;
  side: Side;
  /** 1 to 3, or 0 when not said. */
  strength: number;
  detail: string;
  sources: { title: string; url: string }[];
  points: Reason[];
}

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);
const sideOf = (v: unknown, fallback: Side = 'for'): Side => (/^(against|con|oppos|object|attack|rebut|no\b|counter)/i.test(str(v).trim()) ? 'against' : /^(for|pro|support|yes)/i.test(str(v).trim()) ? 'for' : fallback);

function strengthOf(v: unknown): number {
  const n = num(v);
  if (n !== null) return Math.max(0, Math.min(3, Math.round(n)));
  const s = str(v).toLowerCase();
  return /strong|high/.test(s) ? 3 : /fair|moderate|medium/.test(s) ? 2 : /weak|low/.test(s) ? 1 : 0;
}

function reasonsOf(v: unknown, at: string, depth: number, side?: Side): Reason[] {
  return arr(v)
    .map((x) => (isObj(x) ? x : { text: x }))
    .map((x, i) => {
      const here = at ? `${at}.${i}` : String(i);
      return {
        at: here,
        text: str(x.text ?? x.reason ?? x.point ?? x.title ?? x.claim),
        side: sideOf(x.side ?? x.stance, side),
        strength: strengthOf(x.strength ?? x.weight),
        detail: str(x.detail ?? x.note ?? x.explanation),
        sources: arr(x.sources ?? (x.source ? [x.source] : []))
          .map((s) => (isObj(s) ? { title: textOf(s, 'title', 'name', 'label') || hostOf(s.url), url: webLink(s.url) } : { title: webLink(s) ? hostOf(s) : str(s), url: webLink(s) }))
          .filter((s) => s.title || s.url),
        points: depth < 4 ? reasonsOf(x.points ?? x.reasons ?? x.children, here, depth + 1) : [],
      };
    })
    .filter((x) => x.text);
}

const all = (list: Reason[]): Reason[] => list.flatMap((r) => [r, ...all(r.points)]);

/** The side's colour classes: supporting green, opposing red. */
const SIDE = {
  for: { bar: 'var(--ok)', text: 'text-ok', soft: 'bg-ok/12 text-ok', label: () => tr('For') },
  against: { bar: 'var(--err)', text: 'text-err', soft: 'bg-err/12 text-err', label: () => tr('Against') },
} as const;

const STRENGTH = [() => '', () => tr('Weak'), () => tr('Fair'), () => tr('Strong')];

function Strength({ n, side }: { n: number; side: Side }) {
  if (!n) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[11.5px] text-fg-3">
      <span className="inline-flex items-end gap-[2px]" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className="w-[3px] rounded-sm" style={{ height: 4 + i * 2.5, background: i <= n ? SIDE[side].bar : 'var(--bg-3)' }} />
        ))}
      </span>
      {STRENGTH[n]()}
    </span>
  );
}

function ReasonView({ r, level, isOpen, toggle }: { r: Reason; level: number; isOpen: (r: Reason, level: number) => boolean; toggle: (r: Reason, level: number) => void }) {
  const open = isOpen(r, level);
  const s = SIDE[r.side];
  const nFor = r.points.filter((p) => p.side === 'for').length;
  const nAgainst = r.points.length - nFor;
  return (
    <li className="min-w-0">
      <div className={cx('min-w-0 rounded-r-lg border-y border-r border-l-[3px] border-line py-2 pr-2.5 pl-2.5', level === 0 ? 'bg-panel' : 'bg-bg-1/60')} style={{ borderLeftColor: s.bar }}>
        <div className="flex min-w-0 items-start gap-2">
          {level > 0 && (
            <span className={cx('mt-px grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full', s.soft)} title={r.side === 'for' ? tr('Supports it') : tr('Opposes it')} aria-label={r.side === 'for' ? tr('Supports it') : tr('Opposes it')}>
              {r.side === 'for' ? <Plus size={12} strokeWidth={3} /> : <Minus size={12} strokeWidth={3} />}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <Md text={r.text} className={cx('leading-snug', level === 0 ? 'text-[14px] font-semibold' : 'text-[13.5px]')} />
            {r.detail && <Md text={r.detail} className="mt-1 text-[13px] text-fg-2" />}
            {(r.strength > 0 || r.sources.length > 0) && (
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
                <Strength n={r.strength} side={r.side} />
                {r.sources.map((x, i) => (
                  <span key={i} className="min-w-0 text-[12px] text-fg-3">
                    <NameLink url={x.url}>
                      {x.title || hostOf(x.url)}
                    </NameLink>
                  </span>
                ))}
              </div>
            )}
            {r.points.length > 0 && (
              <button type="button" aria-expanded={open} onClick={() => toggle(r, level)} className="mt-1 inline-flex min-h-6 items-center gap-1.5 text-[12px] font-medium text-fg-3 transition-colors hover:text-fg">
                <ChevronRight size={13} className={cx('transition-transform', open && 'rotate-90')} />
                {r.points.length === 1 ? tr('1 point') : fill(tr('{0} points'), r.points.length)}
                <span className="inline-flex gap-1.5 tabular-nums" aria-hidden>
                  {nFor > 0 && <span className="text-ok">+{nFor}</span>}
                  {nAgainst > 0 && <span className="text-err">−{nAgainst}</span>}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
      {open && r.points.length > 0 && (
        <ul className="m-0 mt-1.5 ml-2.5 list-none space-y-1.5 border-l border-line-2 p-0 pl-2.5">
          {r.points.map((p) => (
            <ReasonView key={p.at} r={p} level={level + 1} isOpen={isOpen} toggle={toggle} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function ArgumentMap({ data, done }: { data: Data; done: boolean }) {
  const top = reasonsOf(data.reasons ?? data.arguments ?? data.points, '', 0);
  const every = all(top);
  const branches = every.filter((r) => r.points.length);
  // Folds asked for: what is not said follows the start, which opens the first level (all of it in a small map).
  const [folds, setFolds] = useKept<Record<string, boolean>>('open', {});
  const [only, setOnly] = useState<'' | Side>('');
  const kept: Record<string, boolean> = isObj(folds) ? folds : {};
  const isOpen = (r: Reason, level: number) => kept[r.at] ?? (level === 0 ? every.length <= 24 : every.length <= 12);
  const toggle = (r: Reason, level: number) => setFolds((p) => ({ ...(isObj(p) ? p : {}), [r.at]: !isOpen(r, level) }));
  const levelOf = (r: Reason) => r.at.split('.').length - 1;
  const anyClosed = branches.some((r) => !isOpen(r, levelOf(r)));
  const setAll = (v: boolean) => setFolds(Object.fromEntries(branches.map((r) => [r.at, v])));

  const sides = (['for', 'against'] as const).map((side) => {
    const list = top.filter((r) => r.side === side);
    return { side, list, weight: list.reduce((n, r) => n + (r.strength || 2), 0) };
  });
  const total = sides[0].weight + sides[1].weight;
  const lean = str(data.leaning ?? data.lean).toLowerCase();
  const leaning = /^(for|pro|support)/.test(lean) ? 'for' : /^(against|con|oppos)/.test(lean) ? 'against' : lean ? 'mixed' : '';
  const claim = str(data.claim ?? data.thesis ?? data.title);
  const shown = only ? sides.filter((s) => s.side === only) : sides.filter((s) => s.list.length);

  return (
    <Card>
      <div className="rounded-xl border border-line-2 bg-bg-1 p-3.5">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-1 text-[11.5px] font-semibold tracking-wide text-accent uppercase">{tr('Claim')}</div>
            <Md text={claim} className="aui-lead" />
            {str(data.context) && <Md text={data.context} className="mt-1 text-[13px] text-fg-3" />}
          </div>
          {done && branches.length > 0 && <Btn icon={anyClosed ? <ChevronsUpDown size={14} /> : <ChevronsDownUp size={14} />} title={anyClosed ? tr('Open all branches') : tr('Fold all branches')} onClick={() => setAll(anyClosed)} />}
        </div>
        {total > 0 && (
          <div className="mt-3">
            <div className="flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-bg-3" aria-hidden>
              {sides.map((s) => s.weight > 0 && <span key={s.side} className="h-full transition-[width] duration-300" style={{ width: `${(s.weight / total) * 100}%`, background: SIDE[s.side].bar }} />)}
            </div>
            <div className="mt-1 flex justify-between gap-3 text-[12px]">
              {sides.map((s) => (
                <button
                  key={s.side}
                  type="button"
                  disabled={!s.list.length || !sides.every((x) => x.list.length)}
                  aria-pressed={only === s.side}
                  onClick={() => setOnly((o) => (o === s.side ? '' : s.side))}
                  className={cx('min-h-6 rounded-md px-1.5 py-0.5 font-medium transition-colors enabled:hover:bg-bg-2 disabled:cursor-default', SIDE[s.side].text, only === s.side && 'bg-bg-3')}
                >
                  {s.list.length === 1 ? fill(s.side === 'for' ? tr('1 reason for') : tr('1 reason against')) : fill(s.side === 'for' ? tr('{0} reasons for') : tr('{0} reasons against'), s.list.length)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {shown.length > 0 && (
        <div className={cx('mt-3 grid gap-x-3 gap-y-4', shown.length > 1 && '@2xl:grid-cols-2')}>
          {shown.map((s) => (
            <section key={s.side} className="min-w-0">
              <h4 className={cx('aui-h4 mb-2', SIDE[s.side].text)} style={{ color: SIDE[s.side].bar }}>
                {SIDE[s.side].label()}
              </h4>
              <ul className="m-0 list-none space-y-2 p-0">
                {s.list.map((r) => (
                  <ReasonView key={r.at} r={r} level={0} isOpen={isOpen} toggle={toggle} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {str(data.verdict) && (
        <div className="mt-3.5 flex items-start gap-2.5 border-t border-line pt-3.5">
          <span className={cx('mt-px grid h-6 w-6 shrink-0 place-items-center rounded-full', leaning === 'for' ? SIDE.for.soft : leaning === 'against' ? SIDE.against.soft : 'bg-warn/12 text-warn')}>
            <Scale size={13} aria-hidden />
          </span>
          <div className="min-w-0">
            {leaning && <div className="text-[11.5px] font-semibold tracking-wide text-fg-3 uppercase">{leaning === 'for' ? tr('Leans for') : leaning === 'against' ? tr('Leans against') : tr('Mixed')}</div>}
            <Md text={data.verdict} className="text-[14px]" />
          </div>
        </div>
      )}
    </Card>
  );
}
