// The changelog (code.tsx's `changelog`): release notes by version, each change tagged new, improved, fixed, breaking or
// security, filtered by tag and searched.
import { useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Card, Chip, fmtDate, Head, hostOf, isObj, Md, NameLink, str, useKept, webLink, type Data, type Tone } from '../kit';

type Kind = 'breaking' | 'security' | 'new' | 'improved' | 'fixed' | 'other';
const KINDS: Record<Kind, { tone: Tone; label: () => string }> = {
  breaking: { tone: 'bad', label: () => tr('Breaking') },
  security: { tone: 'warn', label: () => tr('Security') },
  new: { tone: 'good', label: () => tr('New') },
  improved: { tone: 'info', label: () => tr('Improved') },
  fixed: { tone: 'accent', label: () => tr('Fixed') },
  other: { tone: 'neutral', label: () => tr('Changed') },
};
const ORDER = Object.keys(KINDS) as Kind[];

function kindOf(v: unknown): Kind {
  const s = str(v).toLowerCase();
  if (/break|remov|deprecat/.test(s)) return 'breaking';
  if (/secur|cve|vuln/.test(s)) return 'security';
  if (/^(new|add|feat)/.test(s)) return 'new';
  if (/^(improv|enhanc|perf|better|polish)/.test(s)) return 'improved';
  if (/^(fix|bug|patch)/.test(s)) return 'fixed';
  return 'other';
}

interface Change {
  kind: Kind;
  text: string;
  area: string;
  ref: string;
  url: string;
}

function versionsOf(data: Data) {
  return arr(data.versions ?? data.releases ?? data.entries)
    .map((x) => (isObj(x) ? x : { version: x }))
    .map((v) => ({
      version: str(v.version ?? v.name ?? v.tag),
      date: str(v.date),
      title: str(v.title),
      summary: str(v.summary ?? v.description ?? v.note),
      url: webLink(v.url),
      changes: arr(v.changes ?? v.items)
        .map((c) => (isObj(c) ? c : { text: c }))
        .map((c): Change => ({ kind: kindOf(c.type ?? c.kind ?? c.tag), text: str(c.text ?? c.description ?? c.title), area: str(c.area ?? c.scope), ref: str(c.ref ?? c.issue ?? c.pr), url: webLink(c.url ?? c.link) }))
        .filter((c) => c.text),
    }))
    .filter((v) => v.version || v.title || v.changes.length);
}

/** How many versions are open at first; the older ones are a line each. */
const OPEN = 3;

export function Changelog({ data, done }: { data: Data; done: boolean }) {
  const versions = versionsOf(data);
  const [only, setOnly] = useState<Kind | ''>('');
  const [q, setQ] = useState('');
  const [foldsRaw, setFolds] = useKept<Record<number, boolean>>('open', {});
  const folds: Record<number, boolean> = isObj(foldsRaw) ? foldsRaw : {};
  const counts = new Map<Kind, number>();
  for (const v of versions) for (const c of v.changes) counts.set(c.kind, (counts.get(c.kind) ?? 0) + 1);
  const total = versions.reduce((n, v) => n + v.changes.length, 0);
  const tags = ORDER.filter((k) => counts.has(k));
  const needle = q.trim().toLowerCase();
  const filtering = !!needle || !!only;
  const shown = versions
    .map((v, i) => {
      // A version found by its own words shows all its changes (of the tag asked for).
      const self = !!needle && [v.version, v.title, v.summary].join(' ').toLowerCase().includes(needle);
      const changes = v.changes.filter((c) => (!only || c.kind === only) && (!needle || self || [c.text, c.area, c.ref].join(' ').toLowerCase().includes(needle)));
      return { v, i, changes: [...changes].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)), keep: !filtering || changes.length > 0 || (self && !only) };
    })
    .filter((x) => x.keep);
  const found = shown.reduce((n, x) => n + x.changes.length, 0);
  const tagBtn = (on: boolean) => cx('inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors', on ? 'border-accent bg-accent-soft text-accent' : 'border-line text-fg-2 hover:bg-bg-2');
  return (
    <Card>
      <Head title={data.title} url={data.url} sub={data.note} />
      {done && total > 3 && (
        <div className="mb-3.5 flex flex-col gap-2 border-b border-line pb-3.5 @lg:flex-row @lg:items-center @lg:justify-between">
          {tags.length > 1 ? (
            <div className="flex flex-wrap gap-1.5">
              <button type="button" aria-pressed={!only} onClick={() => setOnly('')} className={tagBtn(!only)}>
                {tr('All')}
              </button>
              {tags.map((k) => (
                <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly((o) => (o === k ? '' : k))} className={tagBtn(only === k)}>
                  {KINDS[k].label()}
                  <span className="tabular-nums opacity-60">{counts.get(k)}</span>
                </button>
              ))}
            </div>
          ) : (
            <span />
          )}
          <div className="relative min-w-0 shrink-0 @lg:w-48">
            <Search size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search changes')} aria-label={tr('Search changes')} className="h-8 w-full rounded-lg border border-line bg-bg-1 pr-7 pl-8 text-[13px] outline-none focus:border-accent" />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label={tr('Clear')} className="absolute top-1/2 right-1.5 grid h-5 w-5 -translate-y-1/2 place-items-center rounded text-fg-3 hover:text-fg">
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}
      {filtering && (
        <div className="mb-2 text-[12px] text-fg-3" role="status">
          {found === 1 ? tr('1 change') : tr('{0} changes').replace('{0}', String(found))}
        </div>
      )}
      <ol className="m-0 list-none p-0">
        {shown.map(({ v, i, changes }, at) => {
          const open = filtering || !done || (folds[i] ?? i < OPEN);
          const foldable = !filtering && done && versions.length > 1 && (v.changes.length > 0 || !!v.summary);
          return (
            <li key={i} className="relative min-w-0 pb-4 pl-5 last:pb-0">
              <span aria-hidden className={cx('absolute top-[7px] left-0 h-[9px] w-[9px] rounded-full border-2', i === 0 ? 'border-accent bg-accent' : 'border-line-2 bg-panel')} />
              {at < shown.length - 1 && <span aria-hidden className="absolute top-[20px] bottom-0 left-[4px] w-px bg-line" />}
              <div className="flex min-w-0 items-start gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  {v.version && (
                    <NameLink url={v.url} className="font-mono text-[14.5px] font-semibold">
                      {v.version}
                    </NameLink>
                  )}
                  {i === 0 && versions.length > 1 && <Chip tone="accent">{tr('Latest')}</Chip>}
                  {v.date && <span className="text-[12px] whitespace-nowrap text-fg-3">{fmtDate(v.date)}</span>}
                  {v.title && <span className="min-w-0 text-[13.5px] font-medium">{v.version ? v.title : <NameLink url={v.url}>{v.title}</NameLink>}</span>}
                </div>
                {foldable && (
                  <button type="button" aria-expanded={open} onClick={() => setFolds((p) => ({ ...(isObj(p) ? p : {}), [i]: !open }))} className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[12px] text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg" aria-label={open ? tr('Fold this version') : tr('Open this version')}>
                    {!open && v.changes.length > 0 && <span className="tabular-nums">{v.changes.length}</span>}
                    <ChevronRight size={14} className={cx('transition-transform', open && 'rotate-90')} />
                  </button>
                )}
              </div>
              {open && (
                <>
                  {v.summary && <Md text={v.summary} className="mt-1 text-[13.5px] text-fg-2" />}
                  {changes.length > 0 && (
                    <ul className="m-0 mt-2 list-none space-y-2 p-0">
                      {changes.map((c, k) => (
                        <li key={k} className="flex min-w-0 flex-col items-start gap-1 @md:flex-row @md:gap-2.5">
                          <span className="shrink-0 @md:w-[5.25rem]">
                            <Chip tone={KINDS[c.kind].tone}>{KINDS[c.kind].label()}</Chip>
                          </span>
                          <div className="min-w-0 text-[13.5px] leading-snug @md:pt-px">
                            {c.area && <span className="mr-1.5 font-semibold">{c.area}:</span>}
                            <Md text={c.text} inline />
                            {(c.ref || c.url) && (
                              <span className="ml-2 text-[12px] whitespace-nowrap text-fg-3">
                                <NameLink url={c.url}>{c.ref || hostOf(c.url)}</NameLink>
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ol>
      {filtering && !shown.length && <div className="py-3 text-center text-[13px] text-fg-3">{tr('No change matches')}</div>}
    </Card>
  );
}
