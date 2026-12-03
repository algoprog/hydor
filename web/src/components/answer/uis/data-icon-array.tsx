// The answer UI for a share or a risk as icons out of 100 or 1,000: one or several categories, or two (or three) groups
// side by side with the difference worked out (risk-math.ts). shared/answer-ui/data.ts has what it takes.
import { createElement, useEffect, useId, useMemo, useState } from 'react';
import { User } from 'lucide-react';
import type { IconNode } from '@shared/slides';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { fill } from './data-math';
import { bothFit, defaultTotal, difference, iconCounts, perText } from './risk-math';
import { useWidth } from '../charts';
import { arr, Card, fmtNum, Head, isObj, Md, num, Seg, seriesColor, str, textOf, TONE_FILL, toneOf, useKept, yes, type Data } from '../kit';

// ---- the icon ---------------------------------------------------------------------------------------------------------

const cache = new Map<string, IconNode[] | null>();

/** A Lucide icon's lines by its name, loaded once (its own chunk); null while it loads and for a name Lucide has not. */
function useIconNode(name: string): IconNode[] | null {
  const [paths, setPaths] = useState<IconNode[] | null>(cache.get(name) ?? null);
  useEffect(() => {
    if (!name || cache.has(name)) return setPaths(cache.get(name) ?? null);
    let live = true;
    void import('../../../features/pages/diagram/icons')
      .then((m) => {
        const p = m.iconPaths(name);
        cache.set(name, p);
        if (live) setPaths(p);
      })
      .catch(() => cache.set(name, null));
    return () => {
      live = false;
    };
  }, [name]);
  return paths;
}

interface Fill {
  count: number;
  color: string;
  /** Drawn solid; else only the outline (what was avoided, or extra). */
  solid: boolean;
  dashed?: boolean;
}

const gridCols = (total: number, gw: number) => (total <= 100 ? 10 : gw >= 400 ? 40 : gw >= 230 ? 25 : 20);

/** The icons, a row after another from the top left: each fill's icons, then the rest dim. */
function IconGrid({ total, fills, width, paths, label }: { total: number; fills: Fill[]; width: number; paths: IconNode[] | null; label: string }) {
  const id = useId().replace(/[^\w-]/g, '');
  const cols = gridCols(total, width);
  const cell = Math.max(5, Math.min(total <= 100 ? 30 : 16, Math.floor(width / cols)));
  const rows = Math.ceil(total / cols);
  const w = cell * cols;
  const h = cell * rows;
  const body = paths ? paths.map(([tag, attrs], i) => createElement(tag, { ...attrs, key: i })) : null;
  const sym = (name: string, solid: boolean, dashed?: boolean) => (
    <symbol id={`${id}-${name}`} viewBox="0 0 24 24" overflow="visible">
      <g fill={solid ? 'currentColor' : 'none'} fillOpacity={solid ? 0.85 : 0} stroke="currentColor" strokeWidth={solid ? 1.6 : total > 100 ? 2.4 : 1.8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashed ? '2.5 2.5' : undefined}>
        {body ?? <User />}
      </g>
    </symbol>
  );
  const runs: { color: string; sym: string; n: number }[] = [];
  fills.forEach((f, i) => {
    if (f.count > 0) runs.push({ color: f.color, sym: `${f.solid ? 's' : f.dashed ? 'd' : 'o'}`, n: Math.min(f.count, total) });
    void i;
  });
  const used = runs.reduce((a, r) => a + r.n, 0);
  const cells: { color: string; sym: string }[] = [];
  for (const r of runs) for (let k = 0; k < r.n && cells.length < total; k++) cells.push({ color: r.color, sym: r.sym });
  while (cells.length < total) cells.push({ color: 'var(--fg-3)', sym: 'dim' });
  void used;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="block max-w-full">
      <defs>
        {sym('s', true)}
        {sym('o', false)}
        {sym('d', false, true)}
        {sym('dim', false)}
      </defs>
      {cells.map((c, i) => (
        <use key={i} href={`#${id}-${c.sym}`} x={(i % cols) * cell + cell * 0.08} y={Math.floor(i / cols) * cell + cell * 0.08} width={cell * 0.84} height={cell * 0.84} style={{ color: c.color }} opacity={c.sym === 'dim' ? 0.4 : 1} />
      ))}
    </svg>
  );
}

// ---- the card ---------------------------------------------------------------------------------------------------------

const valueOf = (o: Data, total: number): number | null => {
  const v = num(o.value ?? o.risk ?? o.rate ?? o.percent ?? o.share);
  if (v !== null) return Math.max(0, Math.min(100, v));
  const c = num(o.count);
  return c === null ? null : Math.max(0, Math.min(100, (c / (num(o.of ?? o.out_of) ?? total)) * 100));
};

const inN = (v: number) => {
  const p = perText(v);
  return fill(tr('{0} in {1}'), fmtNum(p.n), fmtNum(p.of));
};

export function IconArray({ data }: { data: Data }) {
  const paths = useIconNode(str(data.icon) || 'user');
  const groupsIn = arr(data.groups ?? data.compare).filter(isObj).slice(0, 3);
  const itemsIn = arr(data.items ?? data.categories).filter(isObj).slice(0, 8);
  const compare = groupsIn.length >= 2;
  const given = num(data.total ?? data.out_of ?? data.of);
  const rawTotal = given === 1000 ? 1000 : given === 100 ? 100 : null;
  const groups = useMemo(() => groupsIn.map((g, i) => ({ name: textOf(g, 'name', 'label', 'group') || `${tr('Group')} ${i + 1}`, value: valueOf(g, rawTotal ?? 100) })), [data.groups, data.compare, rawTotal]);
  const items = useMemo(() => itemsIn.map((g, i) => ({ label: textOf(g, 'label', 'name') || `${tr('Item')} ${i + 1}`, value: valueOf(g, rawTotal ?? 100), tone: g.tone ? toneOf(g.tone) : null })), [data.items, data.categories, rawTotal]);
  // Groups alone, or items alone, whichever came.
  const values = (compare ? groups.map((g) => g.value) : items.map((g) => g.value)).filter((v): v is number => v !== null);
  const dflt = rawTotal ?? defaultTotal(values);
  const [pick, setPick] = useKept<'' | '100' | '1000'>('total', '');
  const total = pick ? (Number(pick) as 100 | 1000) : dflt;
  const canSwitch = values.length > 0 && bothFit(values) && data.toggle !== false && !yes(data.fixed);
  const [ref, width] = useWidth<HTMLDivElement>();
  const outcome = str(data.outcome);
  const good = yes(data.good);
  const bad = good ? 'var(--ok)' : 'var(--err)';
  const hi = seriesColor(0);

  const itemFills = (): Fill[] => {
    const vs = items.map((i) => i.value ?? 0);
    const counts = iconCounts(vs, total);
    return items.map((it, i) => ({ count: counts[i], color: it.tone ? TONE_FILL[it.tone] : seriesColor(i), solid: true }));
  };

  const gap = 16;
  const side = compare && width > 0 ? (groups.length === 2 ? (width - gap) / 2 : groups.length === 3 ? (width - 2 * gap) / 3 : width) : width;
  // Three groups, or one on a narrow card: a grid each on its own line when a third of the width is too little.
  const longNames = groups.some((g) => g.name.length > 24 || outcome.length > 24);
  const stacked = compare && width < 540 && (groups.length === 3 || (groups.length === 2 && longNames));
  const gridW = compare ? Math.max(90, Math.floor(stacked ? Math.min(width, 320) : side)) : Math.min(width, total <= 100 ? 360 : 640);

  const first = groups[0]?.value ?? null;
  const diffs = compare && first !== null ? groups.slice(1).map((g) => (g.value === null ? null : difference(first, g.value))) : [];

  const said = (d: ReturnType<typeof difference>, name: string) => {
    const more = d.higher;
    const harmful = more !== good;
    const out = outcome || tr('be affected');
    return {
      points: fill(more ? tr('{0} more in 100') : tr('{0} fewer in 100'), fmtNum(Math.abs(d.points), { maximumFractionDigits: 2 })),
      relative: d.relative === null ? '—' : `${d.relative > 0 ? '+' : '−'}${fmtNum(Math.abs(d.relative), { maximumFractionDigits: 1 })}%`,
      label: harmful ? tr('Number needed to harm') : tr('Number needed to treat'),
      sentence: fill(more ? tr('For every {0} people who choose “{1}” instead of “{2}”, there is one more person who would {3}.') : tr('For every {0} people who choose “{1}” instead of “{2}”, there is one fewer person who would {3}.'), fmtNum(d.needed ?? 0), name, groups[0]?.name ?? '', out),
      harmful,
    };
  };

  return (
    <Card>
      <Head
        title={data.title}
        sub={data.subtitle ?? data.sub}
        aside={
          canSwitch ? (
            <Seg
              size="sm"
              options={[
                { value: '100', label: tr('Out of 100') },
                { value: '1000', label: tr('Out of 1,000') },
              ]}
              value={String(total) as '100' | '1000'}
              onChange={setPick}
            />
          ) : undefined
        }
      />
      <div ref={ref}>
        {!compare && items.length > 0 && width > 0 && (
          <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
            <IconGrid total={total} fills={itemFills()} width={Math.min(gridW, 360)} paths={paths} label={items.map((i) => `${inN(i.value ?? 0)} ${i.label}`).join(', ')} />
            <ul className="m-0 min-w-0 grow basis-48 list-none space-y-2 p-0">
              {items.map((it, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: itemFills()[i].color }} aria-hidden />
                  <span className="min-w-0 text-[14px] leading-snug">
                    <span className="font-semibold tabular-nums">{it.value === null ? '—' : inN(it.value)}</span> <span translate="no">{it.label}</span>
                  </span>
                </li>
              ))}
              {(() => {
                const used = items.reduce((a, b) => a + (b.value ?? 0), 0);
                return used < 100 - 1e-6 ? (
                  <li className="flex items-start gap-2.5 text-fg-3">
                    <span className="mt-1 h-3 w-3 shrink-0 rounded-full border border-fg-3/60" aria-hidden />
                    <span className="min-w-0 text-[14px] leading-snug" translate="no">
                      {str(data.rest) || tr('Everyone else')}
                    </span>
                  </li>
                ) : null;
              })()}
            </ul>
          </div>
        )}
        {compare && width > 0 && (
          <div className={cx('flex flex-wrap items-start', stacked ? 'gap-y-5' : 'gap-x-4')}>
            {groups.map((g, gi) => {
              const v = g.value;
              const base = first ?? 0;
              const cv = v === null ? 0 : iconCounts([v], total)[0];
              const cb = iconCounts([base], total)[0];
              // A group below the first shows the people spared as dashed outlines after its own; one above, its extra people in the warning colour.
              const fills: Fill[] = [{ count: gi > 0 && cv > cb ? cb : cv, color: hi, solid: true }];
              if (gi > 0 && cv < cb) fills.push({ count: cb - cv, color: 'var(--ok)', solid: false, dashed: true });
              if (gi > 0 && cv > cb) fills.push({ count: cv - cb, color: bad, solid: true });
              return (
                <div key={gi} className="min-w-0" style={{ width: gridW }}>
                  <div className="mb-1.5 min-h-[2.5rem]">
                    <div className="text-[13.5px] leading-tight font-semibold break-words" translate="no">
                      {g.name}
                    </div>
                    <div className="text-[13px] text-fg-2 tabular-nums">
                      {v === null ? '—' : inN(v)}
                      {outcome && <span translate="no"> {outcome}</span>}
                    </div>
                  </div>
                  <IconGrid total={total} fills={fills} width={gridW} paths={paths} label={`${g.name}: ${v === null ? '' : inN(v)} ${outcome}`} />
                </div>
              );
            })}
          </div>
        )}
      </div>
      {compare && first !== null && diffs.some(Boolean) && (
        <div className="mt-3 space-y-3">
          {diffs.map((d, i) => {
            if (!d) return null;
            const name = groups[i + 1].name;
            const alike = d.needed === null;
            const s = alike ? null : said(d, name);
            return (
              <div key={i} className="rounded-xl bg-bg-1 px-3.5 py-3">
                {groups.length > 2 && (
                  <div className="mb-1.5 text-[12.5px] font-semibold text-fg-2" translate="no">
                    {name} {tr('against')} {groups[0].name}
                  </div>
                )}
                {alike || !s ? (
                  <div className="text-[13.5px] text-fg-2">{tr('No difference between the two.')}</div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-2 @sm:grid-cols-3">
                      <div className="min-w-0">
                        <div className="text-[12px] text-fg-3">{tr('Absolute difference')}</div>
                        <div className="text-[17px] leading-tight font-semibold tabular-nums" style={{ color: d.higher !== good ? 'var(--err)' : 'var(--ok)' }}>
                          {s.points}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[12px] text-fg-3">{tr('Relative difference')}</div>
                        <div className="text-[17px] leading-tight font-semibold tabular-nums">{s.relative}</div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[12px] text-fg-3">{s.label}</div>
                        <div className="text-[17px] leading-tight font-semibold tabular-nums">{fmtNum(d.needed)}</div>
                      </div>
                    </div>
                    <div className="mt-2 text-[13px] text-fg-2" translate="no">
                      {s.sentence}
                    </div>
                  </>
                )}
              </div>
            );
          })}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-fg-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: hi }} /> {outcome || tr('Affected')}
            </span>
            {diffs.some((d) => d && d.points < 0) && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-dashed" style={{ borderColor: 'var(--ok)' }} /> {tr('Spared')}
              </span>
            )}
            {diffs.some((d) => d && d.points > 0) && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: bad }} /> {tr('Extra')}
              </span>
            )}
          </div>
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
