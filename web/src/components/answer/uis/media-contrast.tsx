// The contrast checker (media.tsx's `contrast`): pairs of text and background colours against WCAG 2.x, a preview in
// the pair, and the nearest text colour that passes, lighter or darker. The colour maths is in contrast-math.ts.
import { useId, useState } from 'react';
import { ArrowUpDown, Check, RotateCcw, Search, X } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, Copy, fmtNum, Head, isObj, Md, Seg, str, textOf, useKept, type Data } from '../kit';
import { contrast, LEVELS, nearestPassing, over, parseColor, shownRatio, toHex, type LevelId, type Rgb, type Space } from './contrast-math';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

interface Pair {
  name: string;
  text: string;
  background: string;
  sample: string;
}

function pairOf(v: unknown): Pair | null {
  if (!isObj(v)) return null;
  const text = str(v.text ?? v.foreground ?? v.fg ?? v.color ?? v.colour);
  const background = str(v.background ?? v.bg ?? v.on);
  return parseColor(text) && parseColor(background) ? { name: textOf(v, 'name', 'label', 'use'), text, background, sample: str(v.sample ?? v.preview) } : null;
}

const WHITE: Rgb = [255, 255, 255];
/** The two colours as they show: a see-through background over white, a see-through text over that. */
function colorsOf(text: string, background: string): { ink: Rgb; paper: Rgb; seeThrough: boolean } {
  const b = parseColor(background)!;
  const t = parseColor(text)!;
  const paper = over(b.rgb, b.alpha, WHITE);
  return { ink: over(t.rgb, t.alpha, paper), paper, seeThrough: t.alpha < 1 || b.alpha < 1 };
}

const ratioText = (r: number) => `${fmtNum(shownRatio(r), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}:1`;

/** The grade of a ratio for body text. */
function Grade({ ratio }: { ratio: number }) {
  const [label, tone] = ratio >= 7 ? ['AAA', 'good' as const] : ratio >= 4.5 ? ['AA', 'good' as const] : ratio >= 3 ? [tr('Large only'), 'warn' as const] : [tr('Fails'), 'bad' as const];
  return <Chip tone={tone}>{label}</Chip>;
}

function Mark({ pass }: { pass: boolean }) {
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold', pass ? 'bg-ok/12 text-ok' : 'bg-err/12 text-err')}>
      {pass ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
      {pass ? tr('Pass') : tr('Fail')}
    </span>
  );
}

const levelName = (id: LevelId) =>
  id === 'aa' ? tr('AA, normal text') : id === 'aa-large' ? tr('AA, large text') : id === 'aaa' ? tr('AAA, normal text') : id === 'aaa-large' ? tr('AAA, large text') : tr('Interface parts and graphics');

/** A colour to pick or type. What is typed is taken once it reads as a colour. */
function Field({ label, value, onChange, disabled }: { label: string; value: string; onChange: (hex: string) => void; disabled: boolean }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const c = parseColor(value)!;
  const bad = draft !== null && !parseColor(draft);
  return (
    <div className="min-w-0 grow basis-36">
      <label htmlFor={id} className="mb-1 block text-[11.5px] font-semibold tracking-wide text-fg-3 uppercase">
        {label}
      </label>
      <div className={cx('flex h-10 items-center gap-2 rounded-lg border bg-bg-1 pr-2 pl-1', bad ? 'border-err' : 'border-line focus-within:border-accent')}>
        <input type="color" disabled={disabled} value={toHex(c.rgb).toLowerCase()} onChange={(e) => (setDraft(null), onChange(e.target.value.toUpperCase()))} aria-label={fill(tr('Pick the {0} colour'), label.toLowerCase())} className="h-8 w-8 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" />
        <input
          id={id}
          disabled={disabled}
          value={draft ?? value}
          onChange={(e) => {
            const t = e.target.value;
            setDraft(t);
            // Half a hex code is not a colour yet: "#abc" is taken only when the box is left.
            if (parseColor(t) && !/^#?[0-9a-f]{3,5}$/i.test(t.trim())) onChange(t.trim());
          }}
          onBlur={() => {
            if (draft !== null && parseColor(draft)) onChange(draft.trim());
            setDraft(null);
          }}
          spellCheck={false}
          autoComplete="off"
          className="h-full w-full min-w-0 border-0 bg-transparent font-mono text-[13px] outline-none"
        />
      </div>
    </div>
  );
}

export function Contrast({ data, done }: { data: Data; done: boolean }) {
  const listed = arr(data.pairs ?? data.checks ?? data.combinations);
  const pairs = (listed.length ? listed : [data]).map(pairOf).filter((p): p is Pair => !!p);
  const [edits, setEdits] = useKept<Record<string, { text: string; background: string }>>('colors', {});
  const [sel, setSel] = useState(0);
  const [goal, setGoal] = useState<'aa' | 'aaa' | 'large'>('aa');
  const [space, setSpace] = useState<Space>('oklch');
  const now = (i: number) => ({ ...pairs[i], ...(edits[i] ?? {}) });
  const i = Math.min(sel, pairs.length - 1);
  if (i < 0)
    return (
      <Card>
        <Head title={data.title} />
      </Card>
    );
  const p = now(i);
  const { ink, paper, seeThrough } = colorsOf(p.text, p.background);
  const ratio = contrast(ink, paper);
  const inkHex = toHex(ink);
  const paperHex = toHex(paper);
  const need = goal === 'aaa' ? 7 : goal === 'aa' ? 4.5 : 3;
  const passes = ratio >= need;
  const fixes = passes ? [] : (['lighter', 'darker'] as const).map((way) => ({ way, rgb: nearestPassing(ink, paper, need, way, space) }));
  const set = (text: string, background: string) => done && setEdits((e) => ({ ...e, [i]: { text, background } }));
  const edited = !!edits[i];
  const sample = p.sample || tr('The quick brown fox jumps over the lazy dog.');
  const css = `color: ${p.text};\nbackground-color: ${p.background};`;

  return (
    <Card>
      <Head title={data.title} />
      {pairs.length > 1 && (
        <ul className="m-0 mb-3.5 grid list-none gap-1.5 p-0 @lg:grid-cols-2">
          {pairs.map((_, k) => {
            const q = now(k);
            const c = colorsOf(q.text, q.background);
            const r = contrast(c.ink, c.paper);
            return (
              <li key={k} className="min-w-0">
                <button type="button" aria-pressed={k === i} onClick={() => setSel(k)} className={cx('flex h-full w-full items-center gap-2.5 rounded-xl border p-2 text-left transition-colors', k === i ? 'border-accent/60 bg-accent-soft' : 'border-line hover:bg-bg-1')}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line text-[14px] font-semibold" style={{ background: toHex(c.paper), color: toHex(c.ink) }} aria-hidden>
                    Aa
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] leading-snug font-medium">{q.name || fill(tr('{0} on {1}'), q.text, q.background)}</span>
                    <span className="block text-[12px] text-fg-3 tabular-nums">{ratioText(r)}</span>
                  </span>
                  <Grade ratio={r} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <Field key={`t${i}`} label={tr('Text colour')} value={p.text} onChange={(v) => set(v, p.background)} disabled={!done} />
        <Btn className="h-10" icon={<ArrowUpDown size={15} className="rotate-90" />} title={tr('Swap the colours')} disabled={!done} onClick={() => set(p.background, p.text)} />
        <Field key={`b${i}`} label={tr('Background')} value={p.background} onChange={(v) => set(p.text, v)} disabled={!done} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="text-[30px] leading-none font-semibold tracking-tight tabular-nums" role="status">
            {ratioText(ratio)}
          </span>
          <Grade ratio={ratio} />
        </div>
        <div className="flex items-center gap-1">
          {edited && done && (
            <Btn icon={<RotateCcw size={13} />} onClick={() => setEdits((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== String(i))))}>
              {tr('Reset')}
            </Btn>
          )}
          {done && <Copy text={css} label={tr('Copy the CSS')} />}
        </div>
      </div>
      {seeThrough && <div className="mt-1 text-[12px] text-fg-3">{tr('A see-through colour is measured as it shows over what is behind it.')}</div>}

      {/* The pair as it reads: large text, body, small print, and the parts of an interface. */}
      <div className="mt-3 rounded-xl border border-line p-4" style={{ background: paperHex, color: inkHex }} aria-label={tr('Preview')}>
        <div className="text-[22px] leading-tight font-semibold">{p.name || tr('Large text')}</div>
        <p className="m-0 mt-1.5 text-[14.5px] leading-relaxed" style={{ color: inkHex }}>
          {sample}
        </p>
        <p className="m-0 mt-1 text-[12px]" style={{ color: inkHex }}>
          {tr('Small print: 1234567890')}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2.5" aria-hidden>
          <span className="rounded-lg border-2 px-3 py-1 text-[13px] font-semibold" style={{ borderColor: inkHex }}>
            {tr('Button')}
          </span>
          <span className="rounded-lg px-3 py-1.5 text-[13px] font-semibold" style={{ background: inkHex, color: paperHex }}>
            {tr('Button')}
          </span>
          <span className="flex h-8 min-w-0 grow basis-32 items-center gap-1.5 rounded-lg border px-2 text-[13px]" style={{ borderColor: inkHex }}>
            <Search size={14} />
            {tr('Search')}
          </span>
        </div>
      </div>

      <ul className="m-0 mt-3 list-none divide-y divide-line/70 p-0">
        {LEVELS.map((l) => (
          <li key={l.id} className="flex items-center gap-2 py-1.5 text-[13px]">
            <span className="min-w-0 flex-1">{levelName(l.id)}</span>
            <span className="shrink-0 text-[12px] text-fg-3 tabular-nums">{`${fmtNum(l.need)}:1`}</span>
            <Mark pass={ratio >= l.need} />
          </li>
        ))}
      </ul>
      <div className="mt-1 text-[11.5px] text-fg-3">{tr('Large text is 24 px or more, or 18.7 px bold.')}</div>

      <div className="mt-3.5 rounded-xl border border-line bg-bg-1 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="aui-h4">{tr('Nearest passing text colour')}</h4>
          <div className="flex flex-wrap items-center gap-1.5">
            <Seg
              size="sm"
              value={goal}
              onChange={setGoal}
              options={[
                { value: 'large', label: '3:1' },
                { value: 'aa', label: 'AA 4.5' },
                { value: 'aaa', label: 'AAA 7' },
              ]}
            />
            <Seg
              size="sm"
              value={space}
              onChange={setSpace}
              options={[
                { value: 'oklch', label: 'OKLCH' },
                { value: 'hsl', label: 'HSL' },
              ]}
            />
          </div>
        </div>
        {passes ? (
          <div className="mt-2 flex items-center gap-1.5 text-[13px] text-fg-2">
            <Check size={14} className="shrink-0 text-ok" />
            {fill(tr('This pair already reaches {0}.'), `${fmtNum(need)}:1`)}
          </div>
        ) : (
          <div className="mt-2 grid gap-2 @md:grid-cols-2">
            {fixes.map((f) => {
              const title = f.way === 'lighter' ? tr('Lighter text') : tr('Darker text');
              if (!f.rgb)
                return (
                  <div key={f.way} className="flex items-center gap-2.5 rounded-lg border border-dashed border-line px-2.5 py-2 text-[12.5px] text-fg-3">
                    <X size={14} className="shrink-0" />
                    {f.way === 'lighter' ? tr('No lighter text passes on this background.') : tr('No darker text passes on this background.')}
                  </div>
                );
              const hex = toHex(f.rgb);
              return (
                <div key={f.way} className="flex min-w-0 items-center gap-2.5 rounded-lg border border-line bg-panel p-2">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line text-[14px] font-semibold" style={{ background: paperHex, color: hex }} aria-hidden>
                    Aa
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] text-fg-3">{title}</div>
                    <div className="flex flex-wrap gap-x-2 text-[12.5px] tabular-nums">
                      <span className="font-mono font-medium">{hex}</span>
                      <span className="text-fg-3">{ratioText(contrast(f.rgb, paper))}</span>
                    </div>
                  </div>
                  {done && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Copy text={hex} label={fill(tr('Copy {0}'), hex)} />
                      <Btn onClick={() => set(hex, p.background)}>{tr('Use')}</Btn>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
