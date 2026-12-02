// The password generator (code.tsx's `password`): passwords made here, in the browser, from the options the card gives and
// the user changes (password-gen.ts). The card's data never holds one, and none is kept: they are new each time it is drawn.
import { useMemo, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { Btn, Card, Chip, Copy, fmtNum, Head, isObj, Md, Meter, num, Seg, str, useKept, yes, type Data, type Tone } from '../kit';
import { crackSeconds, GUESSES, makePassword, strengthOf, SYMBOLS, type PasswordOptions, type Strength } from './password-gen';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

const STRENGTH: Record<Strength, { tone: Tone; label: () => string }> = {
  weak: { tone: 'bad', label: () => tr('Weak') },
  fair: { tone: 'warn', label: () => tr('Fair') },
  strong: { tone: 'good', label: () => tr('Strong') },
  very: { tone: 'good', label: () => tr('Very strong') },
};

/** How long that many seconds is, in words. */
function timeText(s: number): string {
  if (s < 1) return tr('less than a second');
  const unit = (n: number, one: string, many: string) => (Math.round(n) <= 1 ? one : fill(many, fmtNum(Math.round(n))));
  if (s < 60) return unit(s, tr('1 second'), tr('{0} seconds'));
  if (s < 3600) return unit(s / 60, tr('1 minute'), tr('{0} minutes'));
  if (s < 86400) return unit(s / 3600, tr('1 hour'), tr('{0} hours'));
  const years = s / 31_557_600;
  if (years < 1) return unit(s / 86400, tr('1 day'), tr('{0} days'));
  if (years < 10_000) return unit(years, tr('1 year'), tr('{0} years'));
  if (years < 1.4e10) return fill(tr('{0} years'), fmtNum(years, { notation: 'compact', compactDisplay: 'long', maximumFractionDigits: 0 }));
  return tr('longer than the universe has existed');
}

/** What the card asks for, within what makes sense. */
function optionsOf(data: Data) {
  const style: PasswordOptions['style'] = /pronounce|say|syllable|memorable/i.test(str(data.style ?? data.mode)) ? 'pronounceable' : 'random';
  const minLength = Math.max(4, Math.min(128, Math.round(num(data.minLength ?? data.min) ?? (style === 'random' ? 6 : 8))));
  const maxLength = Math.max(minLength, Math.min(128, Math.round(num(data.maxLength ?? data.max) ?? 64)));
  const sym = data.symbols;
  const own = typeof sym === 'string' && !/^(true|false|yes|no)$/i.test(sym.trim()) ? sym : '';
  const on = (v: unknown) => v === undefined || v === null || yes(v);
  return {
    minLength,
    maxLength,
    count: Math.max(1, Math.min(8, Math.round(num(data.count) ?? 1))),
    options: {
      style,
      length: Math.max(minLength, Math.min(maxLength, Math.round(num(data.length) ?? (style === 'random' ? 20 : 19)))),
      lower: on(data.lower),
      upper: on(data.upper),
      digits: on(data.digits),
      symbols: own ? true : on(sym),
      symbolSet: own || SYMBOLS,
      forbid: Array.isArray(data.forbid) ? data.forbid.map(str).join('') : str(data.forbid),
      avoidAmbiguous: yes(data.avoidAmbiguous),
    } satisfies PasswordOptions,
  };
}

/** The password with its digits and symbols in colours of their own, so they are read right. */
function Shown({ text }: { text: string }) {
  return (
    <>
      {[...text].map((c, i) => (
        <span key={i} className={/[0-9]/.test(c) ? 'text-info' : /[A-Za-z]/.test(c) ? undefined : 'text-warn'}>
          {c}
        </span>
      ))}
    </>
  );
}

export function Password({ data, done }: { data: Data; done: boolean }) {
  const asked = optionsOf(data);
  const [keptRaw, setKept] = useKept<Partial<PasswordOptions>>('options', {});
  const kept: Partial<PasswordOptions> = isObj(keptRaw) ? keptRaw : {};
  const o: PasswordOptions = { ...asked.options, ...kept, forbid: asked.options.forbid, symbolSet: asked.options.symbolSet };
  o.length = Math.max(asked.minLength, Math.min(asked.maxLength, Math.round(num(o.length) ?? asked.options.length)));
  const change = (p: Partial<PasswordOptions>) => setKept((was) => ({ ...(isObj(was) ? was : {}), ...p }));
  const [nonce, setNonce] = useState(0);
  const sig = JSON.stringify([o, asked.count]);
  // Made anew when the options change or when asked; never from anything in the card's data, never stored.
  const made = useMemo(
    () => (done ? Array.from({ length: asked.count }, () => makePassword(o)).filter((x) => x !== null) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sig, nonce, done],
  );
  const bits = made.length ? Math.min(...made.map((m) => m.bits)) : 0;
  const strength = STRENGTH[strengthOf(bits)];
  const sets: { key: 'lower' | 'upper' | 'digits' | 'symbols'; label: string; title: string }[] = [
    { key: 'lower', label: 'a–z', title: tr('Small letters') },
    { key: 'upper', label: 'A–Z', title: tr('Capital letters') },
    { key: 'digits', label: '0–9', title: tr('Digits') },
    { key: 'symbols', label: '!@#', title: tr('Symbols') },
  ];
  const toggle = (on: boolean) => cx('rounded-full border px-2.5 py-1 text-[12.5px] font-medium transition-colors disabled:cursor-default disabled:opacity-60', on ? 'border-accent bg-accent-soft text-accent' : 'border-line text-fg-3 hover:bg-bg-2');
  const refused = [...new Set(o.forbid)].filter((c) => c.trim());

  return (
    <Card>
      <Head title={data.title} sub={data.for ? fill(tr('For {0}'), str(data.for)) : undefined} />
      {str(data.note) && <Md text={data.note} className="mb-3 text-[13px] text-fg-2" />}
      <div className="space-y-1.5">
        {made.map((m, i) => (
          <div key={i} className="flex min-w-0 items-center gap-2 rounded-xl border border-line-2 bg-bg-1 py-2 pr-2 pl-3.5">
            <code className={cx('min-w-0 flex-1 font-mono leading-snug font-medium break-all select-all', asked.count > 1 || m.password.length > 32 ? 'text-[15px]' : 'text-[16px] @md:text-[19px]')}>
              <Shown text={m.password} />
            </code>
            <Copy text={m.password} label={tr('Copy this password')} />
          </div>
        ))}
        {!made.length && <div className="rounded-xl border border-dashed border-line-2 px-3.5 py-3 text-[13px] text-fg-3">{done ? tr('No characters are left to use: turn on a set.') : tr('Passwords are made once the card is here.')}</div>}
      </div>
      {made.length > 0 && (
        <div className="mt-2.5">
          <Meter value={Math.min(bits, 100)} max={100} tone={strength.tone} thin />
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-fg-2">
            <Chip tone={strength.tone}>{strength.label()}</Chip>
            <span className="tabular-nums">{fill(tr('about {0} bits'), fmtNum(Math.floor(bits)))}</span>
            <span className="text-fg-3">{fill(tr('Time to crack: {0}'), timeText(crackSeconds(bits)))}</span>
          </div>
        </div>
      )}
      <div className="mt-3.5 space-y-3 border-t border-line pt-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Seg
            options={[
              { value: 'random', label: tr('Random') },
              { value: 'pronounceable', label: tr('Pronounceable') },
            ]}
            value={o.style}
            onChange={(v) => change({ style: v as PasswordOptions['style'] })}
          />
          <Btn primary icon={<RefreshCw size={13} />} disabled={!done} onClick={() => setNonce((n) => n + 1)}>
            {asked.count > 1 ? tr('New passwords') : tr('New password')}
          </Btn>
        </div>
        <label className="flex min-w-0 items-center gap-3 text-[13px]">
          <span className="shrink-0 text-fg-3">{tr('Length')}</span>
          <input type="range" min={asked.minLength} max={asked.maxLength} step={1} value={o.length} disabled={!done} onChange={(e) => change({ length: Number(e.target.value) })} aria-label={tr('Length')} className="h-4 min-w-0 flex-1 cursor-pointer accent-[var(--accent)] disabled:cursor-default" />
          <span className="w-8 shrink-0 text-right font-semibold tabular-nums">{o.length}</span>
        </label>
        <div className="flex flex-wrap gap-1.5">
          {sets.map((s) => (
            <button key={s.key} type="button" aria-pressed={o[s.key]} title={s.title} aria-label={s.title} disabled={!done} onClick={() => change({ [s.key]: !o[s.key] })} className={cx(toggle(o[s.key]), 'font-mono')}>
              {s.label}
            </button>
          ))}
          <button type="button" aria-pressed={o.avoidAmbiguous} disabled={!done} onClick={() => change({ avoidAmbiguous: !o.avoidAmbiguous })} className={toggle(o.avoidAmbiguous)}>
            {tr('No look-alikes')}
          </button>
        </div>
        {refused.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-1 text-[12px] text-fg-3">
            <span className="mr-1">{tr('Never used:')}</span>
            {refused.slice(0, 40).map((c) => (
              <code key={c} className="rounded bg-bg-2 px-1.5 font-mono text-fg-2">
                {c}
              </code>
            ))}
          </div>
        )}
      </div>
      <div className="mt-3 flex gap-2 text-[12px] leading-snug text-fg-3">
        <ShieldCheck size={14} className="mt-px shrink-0 text-ok" />
        <span>{fill(tr('Made in your browser with its secure random numbers, and not saved or sent. The time assumes {0} guesses a second.'), fmtNum(GUESSES, { notation: 'compact', compactDisplay: 'long' }))}</span>
      </div>
    </Card>
  );
}
