// The numbers of a reply that came from a run's or a score's record (shared/run-numbers.ts), shown as such: a number that
// is a value the session read gets a dotted underline and, on hover or tap, a card saying whose it is, linked to that
// run's page; a decimal or percentage that none of the records has, beside a metric they do, a small muted mark.
// Not in code, links, maths or answer cards (those are not text nodes of a paragraph or a table cell).
import { createContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Components } from 'react-markdown';
import { runValues, isRecordTool, valueWords, type RunValue } from '@shared/run-numbers';
import { MISS, remarkRunNumbers, type NumbersFor } from './run-numbers-remark';
import type { TimelineItem } from '@shared/types';
import { trWith } from '../i18n/runtime';
import { goApp } from '../lib/nav';
import { machineBase } from '../lib/machine';
import { cx, Popover, useMediaQuery } from './ui';

/** The values the session's steps read, each with where it was read (the step's `seq`); null when it read none. */
export const RunNumbersCtx = createContext<RunValue[] | null>(null);

/** The record tools' results among a conversation's items, read once each and made again only when one changes. */
export function useRunValues(items: TimelineItem[]): RunValue[] | null {
  const cache = useRef(new WeakMap<object, RunValue[]>());
  const last = useRef<{ sig: string; values: RunValue[] | null }>({ sig: '', values: null });
  // Only the steps that read records: a conversation with none costs this one pass over its items.
  const steps = useMemo(() => {
    const out: { tool: Extract<TimelineItem, { kind: 'tool' }>['tool']; at: number; id: string }[] = [];
    for (const it of items) if (it.kind === 'tool' && isRecordTool(it.tool.name)) out.push({ tool: it.tool, at: it.seq, id: it.id });
    return out;
  }, [items]);
  const sig = steps.map((s) => `${s.id}:${s.at}:${s.tool.status}:${s.tool.output?.length ?? 0}`).join('|');
  return useMemo(() => {
    if (sig === last.current.sig) return last.current.values;
    const values: RunValue[] = [];
    for (const s of steps) {
      let v = cache.current.get(s.tool);
      if (!v) cache.current.set(s.tool, (v = runValues([{ tool: s.tool, at: 0 }])));
      for (const x of v) values.push(x.at === s.at ? x : { ...x, at: s.at });
    }
    last.current = { sig, values: values.length ? values : null };
    return last.current.values;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
}

/** Whether a turn's steps include one that read a run's or a score's record. */
export const usedRecords = (items: TimelineItem[]) => items.some((i) => i.kind === 'tool' && isRecordTool(i.tool.name));


/** What draws the marked spans. */
export function runNumberComponents(values: RunValue[]): Components {
  return {
    span({ node, children, ...props }: any) {
      const rn = props['data-rn'];
      if (typeof rn !== 'string') return <span {...props}>{children}</span>;
      if (rn === MISS) return <Unfound>{children}</Unfound>;
      const found = rn
        .slice(2)
        .split(',')
        .map((i) => values[Number(i)])
        .filter(Boolean);
      return found.length ? <FromRun values={found}>{children}</FromRun> : <>{children}</>;
    },
  };
}

/** A card that shows on hover (a computer) or on tap, as a source chip's does. */
function useCard() {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const hover = useMediaQuery('(hover: hover) and (pointer: fine)');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const later = (v: boolean, ms: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(v), ms);
  };
  return {
    ref,
    open,
    close: () => setOpen(false),
    anchor: {
      onClick: () => setOpen((o) => !o),
      onMouseEnter: () => hover && later(true, 160),
      onMouseLeave: () => hover && later(false, 220),
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setOpen((o) => !o);
        } else if (e.key === 'Escape') setOpen(false);
      },
    },
    card: { onMouseEnter: () => hover && later(true, 0), onMouseLeave: () => hover && later(false, 220) },
  };
}

/** A number that is a value read from a run's or a score's record. */
function FromRun({ values, children }: { values: RunValue[]; children?: ReactNode }) {
  const c = useCard();
  return (
    <>
      <span ref={c.ref} role="button" tabIndex={0} {...c.anchor} aria-label={trWith('From the records: {0}', valueWords(values[0], trWith))} className="cursor-pointer underline decoration-fg-3/70 decoration-dotted underline-offset-[3px] hover:decoration-fg-2">
        {children}
      </span>
      <Popover anchor={c.ref} open={c.open} onClose={c.close} width={300} prefer="above">
        <div {...c.card} className="space-y-0.5">
          {values.map((v, i) => (
            <a
              key={i}
              href={`${machineBase}${v.href}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                c.close();
                goApp(v.href);
              }}
              className="group/n block rounded-lg px-2.5 py-1.5 transition-colors hover:bg-bg-2"
            >
              <span translate="no" className="block text-[13px] leading-snug text-fg group-hover/n:text-accent">
                {valueWords(v, trWith)}
              </span>
              <span translate="no" className="block text-[11.5px] text-fg-3">
                {v.text}
              </span>
            </a>
          ))}
        </div>
      </Popover>
    </>
  );
}

/** A decimal or percentage that none of the records the session read has. */
function Unfound({ children }: { children?: ReactNode }) {
  const c = useCard();
  return (
    <>
      <span ref={c.ref} role="button" tabIndex={0} {...c.anchor} aria-label="Not found in the runs this session read" className="cursor-help">
        {children}
        <sup className={cx('ml-px text-[10px] leading-none font-normal text-fg-3/80 select-none', c.open && 'text-fg-2')}>?</sup>
      </span>
      <Popover anchor={c.ref} open={c.open} onClose={c.close} width={240} prefer="above">
        <div {...c.card} className="px-2.5 py-1.5 text-[12.5px] leading-snug text-fg-2">
          Not found in the runs this session read
        </div>
      </Popover>
    </>
  );
}

/** The plugins and components for a reply's numbers, made once for the same values. */
export type { NumbersFor };

export function useNumbers(n: NumbersFor | undefined, streaming: boolean | undefined) {
  return useMemo(() => (n && n.values.length && !streaming ? { remark: [remarkRunNumbers, n] as any, components: runNumberComponents(n.values) } : null), [n, streaming]);
}
