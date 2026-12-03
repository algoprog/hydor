// The answer UI for layers: a stack of layers, or a pyramid, each with a name, a short line and details on tap, and
// what passes between neighbours (shared/answer-ui/learn.ts has what it takes).
import { useMemo, type CSSProperties } from 'react';
import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Card, Chip, Head, isObj, Md, num, str, TONE_FILL, toneOf, useKept, words, yes, type Data, type Tone } from '../kit';
import { iconByName } from './learn-icons';

interface Layer {
  name: string;
  text: string;
  details: string;
  examples: string[];
  facts: { label: string; value: string }[];
  value: number | null;
  valueLabel: string;
  icon: string;
  highlight: boolean;
  tone: Tone | null;
}

interface Flow {
  /** Between which two drawn neighbours (the upper one's index), and whether it points down. */
  above: number;
  down: boolean;
  label: string;
}

function readLayers(data: Data): Layer[] {
  const list = arr(data.layers ?? data.levels ?? data.tiers ?? data.items)
    .map((l) => (isObj(l) ? l : { name: l }))
    .map((l) => ({
      name: str(l.name ?? l.title ?? l.label).trim(),
      text: str(l.text ?? l.line ?? l.description ?? l.summary),
      details: str(l.details ?? l.detail ?? l.more),
      examples: words(l.examples ?? l.example),
      facts: arr(l.facts).flatMap((f) => (isObj(f) && str(f.label) && str(f.value) ? [{ label: str(f.label), value: str(f.value) }] : [])),
      value: num(l.value ?? l.size ?? l.share),
      valueLabel: str(l.value_label ?? l.valueLabel),
      icon: str(l.icon),
      highlight: yes(l.highlight ?? l.highlighted ?? l.focus),
      tone: l.tone ? toneOf(l.tone) : null,
    }))
    .filter((l) => l.name);
  // They are drawn top first: a list given from the bottom is turned round.
  return /^bottom/i.test(str(data.order)) ? list.reverse() : list;
}

function readFlows(data: Data, layers: Layer[]): Flow[] {
  const find = (v: unknown): number => {
    const named = layers.findIndex((l) => l.name.toLowerCase() === str(v).trim().toLowerCase());
    if (named >= 0) return named;
    const n = num(v);
    if (n === null || !Number.isInteger(n) || n < 1 || n > layers.length) return -1;
    // Numbers count in the order the layers were listed.
    return /^bottom/i.test(str(data.order)) ? layers.length - n : n - 1;
  };
  return arr(data.flows ?? data.between ?? data.passes).flatMap((f): Flow[] => {
    if (!isObj(f)) return [];
    const a = find(f.from ?? f.above);
    const b = find(f.to ?? f.below);
    const label = str(f.label ?? f.text).trim();
    return a >= 0 && b >= 0 && Math.abs(a - b) === 1 && label ? [{ above: Math.min(a, b), down: b > a, label }] : [];
  });
}

/** A layer's colour: a tint that deepens towards the bottom, or its own tone. */
function tint(l: Layer, i: number, n: number, highlight: boolean): string {
  const base = l.tone && l.tone !== 'neutral' ? TONE_FILL[l.tone] : 'var(--accent)';
  const depth = n > 1 ? i / (n - 1) : 0.5;
  const share = (highlight ? 34 : 9) + depth * (highlight ? 22 : 17);
  return `color-mix(in oklab, ${base} ${Math.round(share)}%, var(--panel))`;
}

export function Layers({ data, done }: { data: Data; done: boolean }) {
  const layers = useMemo(() => readLayers(data), [data]);
  const flows = useMemo(() => readFlows(data, layers), [data, layers]);
  const [open, setOpen] = useKept<number | null>('open', null);
  const n = layers.length;
  const pyramid = /pyramid|triangle/i.test(str(data.shape ?? data.kind ?? data.style));
  const values = layers.map((l) => l.value).filter((v): v is number => v !== null && v > 0);
  const sized = !pyramid && values.length > 0 && values.length === n;
  const max = Math.max(...values, 0);
  // Widths as shares of the row: a pyramid grows from a narrow top to the full base; a stack follows its values, or is full.
  const TOP = 0.34;
  const edges = (i: number): [number, number] => (pyramid ? [TOP + ((1 - TOP) * i) / n, TOP + ((1 - TOP) * (i + 1)) / n] : sized ? [Math.max(0.5, (layers[i].value as number) / max), Math.max(0.5, (layers[i].value as number) / max)] : [1, 1]);
  return (
    <Card>
      <Head title={data.title} sub={data.subtitle ?? data.intro} />
      {n === 0 ? (
        <div className="py-6 text-center text-[13px] text-fg-3">{tr('The layers are still being written.')}</div>
      ) : (
        <ol className="m-0 list-none p-0">
          {layers.map((l, i) => {
            const [wTop, wBottom] = edges(i);
            const expanded = open === i;
            const Icon = iconByName(l.icon);
            const flow = flows.find((f) => f.above === i);
            const hasMore = !!(l.details || l.examples.length || l.facts.length);
            const style: CSSProperties = {
              background: tint(l, i, n, l.highlight),
              ...(pyramid ? { clipPath: `polygon(${((1 - wTop) / 2) * 100}% 0, ${(1 - (1 - wTop) / 2) * 100}% 0, ${(1 - (1 - wBottom) / 2) * 100}% 100%, ${((1 - wBottom) / 2) * 100}% 100%)`, paddingLeft: `${((1 - wTop) / 2) * 100}%`, paddingRight: `${((1 - wTop) / 2) * 100}%` } : {}),
            };
            return (
              <li key={i} className="min-w-0">
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setOpen(expanded ? null : i)}
                    aria-expanded={expanded}
                    aria-current={l.highlight ? 'true' : undefined}
                    style={{ ...style, width: pyramid ? '100%' : `${Math.round(wTop * 100)}%` }}
                    className={cx(
                      'relative block min-h-12 text-left transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
                      pyramid ? 'px-0 py-2' : cx('rounded-xl px-3.5 py-2.5', l.highlight ? 'ring-2 ring-accent' : 'ring-1 ring-line'),
                    )}
                  >
                    <span className={cx('flex min-w-0 items-start gap-2', pyramid && 'justify-center text-center')}>
                      {Icon && <Icon size={16} className="mt-0.5 shrink-0 text-fg-2" aria-hidden />}
                      <span className="min-w-0 flex-1">
                        <span className={cx('flex flex-wrap items-baseline gap-x-2', pyramid && 'justify-center')}>
                          <span className="text-[14px] font-semibold">{l.name}</span>
                          {l.highlight && <Chip tone="accent">{tr('Focus')}</Chip>}
                          {l.valueLabel && <span className="text-[12.5px] font-medium text-fg-2 tabular-nums">{l.valueLabel}</span>}
                        </span>
                        {l.text && <span className="block text-[12.5px] leading-snug text-fg-2">{l.text}</span>}
                      </span>
                      {hasMore && !pyramid && <ChevronDown size={15} className={cx('mt-0.5 shrink-0 text-fg-3 transition-transform', expanded && 'rotate-180')} aria-hidden />}
                    </span>
                  </button>
                </div>
                {expanded && hasMore && (
                  <div className="mx-auto my-1.5 w-full max-w-full rounded-xl border border-line bg-bg-1 p-3">
                    {l.details && <Md text={l.details} className="text-[13.5px] text-fg-2" />}
                    {l.facts.length > 0 && (
                      <dl className={cx('m-0 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]', l.details && 'mt-2')}>
                        {l.facts.map((f, k) => (
                          <div key={k} className="min-w-0">
                            <dt className="text-[11.5px] font-medium text-fg-3">{f.label}</dt>
                            <dd className="m-0 font-semibold">{f.value}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {l.examples.length > 0 && (
                      <div className={cx('flex flex-wrap items-center gap-1.5', (l.details || l.facts.length > 0) && 'mt-2')}>
                        <span className="text-[12px] text-fg-3">{tr('Examples')}:</span>
                        {l.examples.map((e, k) => (
                          <Chip key={k}>{e}</Chip>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {i < n - 1 &&
                  (flow ? (
                    <div className="flex min-h-7 items-center justify-center gap-1.5 px-2 py-0.5 text-center text-[12px] text-fg-2">
                      {flow.down ? <ArrowDown size={13} className="shrink-0 text-accent" aria-hidden /> : <ArrowUp size={13} className="shrink-0 text-accent" aria-hidden />}
                      <span className="min-w-0">{flow.label}</span>
                    </div>
                  ) : (
                    <div className="h-1" aria-hidden />
                  ))}
              </li>
            );
          })}
        </ol>
      )}
      {done && n > 0 && open === null && layers.some((l) => l.details || l.examples.length > 0 || l.facts.length > 0) && <div className="mt-2 text-[12px] text-fg-3">{tr('Tap a layer for more.')}</div>}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
