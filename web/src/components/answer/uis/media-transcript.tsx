// The transcript (media.tsx's `transcript`): what was said, by speaker and time, with the recording playing from any
// line's moment, chapters, a search with its matches marked, highlighted passages, and copies as text, SRT or VTT.
// The times, shares, matches and files are worked out in transcript-math.ts.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronUp, Copy as CopyIcon, Highlighter, Play, Search, X } from 'lucide-react';
import { videoEmbed } from '@shared/app-media';
import { tr } from '../../../i18n/runtime';
import { mu } from '../../../lib/machine';
import { cx } from '../../ui';
import { arr, Card, fmtDate, fmtNum, Head, isObj, LinkOut, seriesColor, str, textOf, useAui, Video, yes, type Data } from '../kit';
import { asSrt, asText, asVtt, findIn, lineAt, lineFrom, moment, pieces, shares, stamp, type Line, type Span } from './transcript-math';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

interface Said extends Line {
  whole: boolean;
  passages: string[];
  note: string;
}

function lineOfData(v: unknown): Said | null {
  if (typeof v === 'string') {
    // "Maya: Shall we start?"
    const m = /^([^:[\]]{1,30}):\s+([\s\S]+)$/.exec(v);
    return v.trim() ? { start: null, end: null, speaker: m?.[1] ?? '', text: m?.[2] ?? v, whole: false, passages: [], note: '' } : null;
  }
  if (!isObj(v)) return null;
  const text = textOf(v, 'text', 'line', 'said', 'content');
  if (!text) return null;
  const h = v.highlight ?? v.highlighted;
  const passages = (Array.isArray(h) ? h : [h]).filter((x): x is string => typeof x === 'string' && !/^(true|false|yes|no)$/i.test(x));
  return { start: moment(v.time ?? v.start ?? v.at ?? v.timestamp), end: moment(v.end), speaker: str(v.speaker ?? v.who ?? v.name), text, whole: yes(h), passages, note: str(v.note) };
}

const AUDIO = /\.(mp3|m4a|m4b|aac|wav|ogg|oga|opus|flac|weba)$/i;
const VIDEO = /\.(mp4|m4v|mov|webm|mkv|ogv)$/i;

type Source = { kind: 'none' } | { kind: 'embed' } | { kind: 'audio' | 'video'; src: string } | { kind: 'media' } | { kind: 'link' };

/** The recording, as it can be played: in place (YouTube, Vimeo, a file of this computer), in a tab at a moment (a media file on the web), or only opened. */
function useSource(url: string): Source {
  const { offline, cwd } = useAui();
  if (!url) return { kind: 'none' };
  if (!offline && videoEmbed(url)) return { kind: 'embed' };
  const local = !/^[a-z][a-z0-9+.-]*:/i.test(url) || /^file:/i.test(url);
  const path = url.replace(/[?#].*$/, '');
  if (local) {
    const file = url.replace(/^file:\/\//i, '');
    const full = file.startsWith('/') || file.startsWith('~') || !cwd ? file : `${cwd.replace(/\/$/, '')}/${file}`;
    return { kind: VIDEO.test(file) ? 'video' : 'audio', src: mu(`/api/fs/raw?path=${encodeURIComponent(full)}`) };
  }
  if (!/^https?:\/\//i.test(url)) return { kind: 'none' };
  return { kind: AUDIO.test(path) || VIDEO.test(path) ? 'media' : 'link' };
}

function embedAt(url: string, s: number): string {
  const base = (videoEmbed(url) ?? '').replace(/([?&])start=\d+&?/, '$1').replace(/[?&]$/, '');
  const join = base.includes('?') ? '&' : '?';
  return /player\.vimeo\.com/.test(base) ? `${base}${join}autoplay=1#t=${Math.floor(s)}s` : `${base}${join}autoplay=1&start=${Math.floor(s)}`;
}

/** A button that copies what `text` makes, showing a tick once it has. */
function CopyAs({ label, name, text }: { label: string; name: string; text: () => string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    const t = text();
    try {
      await navigator.clipboard.writeText(t);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = t;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <button type="button" onClick={copy} aria-label={name} title={name} className="inline-flex h-7 min-w-14 items-center justify-center gap-1 border-l border-line px-2 text-[12px] font-medium text-fg transition-colors first:border-l-0 hover:bg-bg-2">
      {done ? <Check size={12} strokeWidth={2.5} className="text-ok" /> : <CopyIcon size={12} className="text-fg-3" />}
      {label}
    </button>
  );
}

export function Transcript({ data, done }: { data: Data; done: boolean }) {
  const lines = arr(data.lines ?? data.segments ?? data.entries ?? data.transcript)
    .map(lineOfData)
    .filter((l): l is Said => !!l);
  const url = str(data.url ?? data.src ?? data.recording ?? data.video ?? data.audio).trim();
  const source = useSource(url);
  const given = arr(data.speakers)
    .map((s) => (isObj(s) ? s : { name: str(s) }))
    .map((s) => ({ name: textOf(s, 'name', 'speaker'), role: str(s.role ?? s.title) }))
    .filter((s) => s.name);
  const names = [...new Set([...given.map((s) => s.name), ...lines.map((l) => l.speaker).filter(Boolean)])].filter((n) => lines.some((l) => l.speaker === n));
  const colorOf = (n: string) => (names.length > 8 && names.indexOf(n) >= 8 ? 'var(--fg-3)' : seriesColor(names.indexOf(n)));
  const share = shares(lines);
  const chapters = arr(data.chapters)
    .filter(isObj)
    .map((c) => ({ t: moment(c.time ?? c.start ?? c.at), title: textOf(c, 'title', 'name') }))
    .filter((c): c is { t: number; title: string } => c.t !== null && !!c.title);
  const chapterAt = new Map<number, typeof chapters>();
  for (const c of chapters) {
    const i = lineFrom(lines, c.t);
    if (i >= 0) chapterAt.set(i, [...(chapterAt.get(i) ?? []), c]);
  }

  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const [who, setWho] = useState<string | null>(null);
  const [marksOnly, setMarksOnly] = useState(false);
  const [tall, setTall] = useState(false);
  const [jump, setJump] = useState<{ s: number; n: number } | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const media = useRef<HTMLMediaElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    setJump(null);
    setNow(null);
  }, [url]);

  const q = query.trim();
  const hits = lines.map((l) => (q ? findIn(l.text, q) : []));
  const total = hits.reduce((n, h) => n + h.length, 0);
  const current = total ? ((at % total) + total) % total : 0;
  const matched = lines.map((_, i) => hits[i].length > 0 || (!!q && findIn(lines[i].speaker, q).length > 0));
  const anyMarks = lines.some((l) => l.whole || l.passages.length);
  const shown = lines.map((l, i) => i).filter((i) => (!who || lines[i].speaker === who) && (!marksOnly || lines[i].whole || lines[i].passages.length > 0) && (!q || matched[i]));
  const filtered = shown.length < lines.length;
  /** Brings a line to the top of the list, without moving the page. */
  const scrollTo = (i: number) =>
    requestAnimationFrame(() => {
      const list = box.current;
      const el = list?.querySelector<HTMLElement>(`[data-line="${i}"]`);
      if (list && el) list.scrollTo({ top: list.scrollTop + el.getBoundingClientRect().top - list.getBoundingClientRect().top - 36, behavior: 'smooth' });
    });
  const go = (by: number) => {
    if (!total) return;
    const next = (((current + by) % total) + total) % total;
    setAt(next);
    let n = 0;
    const i = hits.findIndex((h) => (n += h.length) > next);
    if (i >= 0) scrollTo(i);
  };
  const playable = done && !failed && (source.kind === 'embed' || source.kind === 'audio' || source.kind === 'video');
  const play = (s: number) => {
    if (source.kind === 'embed') {
      setJump((j) => ({ s, n: (j?.n ?? 0) + 1 }));
      setNow(s);
    } else if (media.current) {
      media.current.currentTime = s;
      media.current.play().catch(() => {});
      setNow(s);
    }
  };
  const playing = now === null ? -1 : lineAt(lines, now);
  const chapter = (c: { t: number }) => {
    setQuery('');
    setWho(null);
    setMarksOnly(false);
    const i = lineFrom(lines, c.t);
    if (i >= 0) scrollTo(i);
    if (playable) play(c.t);
  };

  const time = (l: Said) => {
    if (l.start === null) return null;
    const label = stamp(l.start);
    if (playable)
      return (
        <button type="button" onClick={() => play(l.start!)} aria-label={fill(tr('Play from {0}'), label)} title={fill(tr('Play from {0}'), label)} className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 font-mono text-[11.5px] text-accent tabular-nums transition-colors hover:bg-accent-soft">
          <Play size={9} fill="currentColor" />
          {label}
        </button>
      );
    if (source.kind === 'media' && done)
      return (
        <a href={`${url.replace(/#.*$/, '')}#t=${Math.floor(l.start)}`} target="_blank" rel="noopener noreferrer" title={tr('Opens in a tab of its own')} className="inline-flex h-6 shrink-0 items-center rounded-md px-1.5 font-mono text-[11.5px] text-accent tabular-nums hover:bg-accent-soft">
          {label}
        </a>
      );
    return <span className="shrink-0 px-1.5 font-mono text-[11.5px] text-fg-3 tabular-nums">{label}</span>;
  };

  let hitNo = 0;
  const words = (l: Said, i: number): ReactNode => {
    const marked: Span[] = l.passages.flatMap((p) => findIn(l.text, p));
    const base = hitNo;
    hitNo += hits[i].length;
    return pieces(l.text, marked, hits[i]).map((p, k) =>
      p.hit !== null ? (
        <mark key={k} className={cx('rounded-sm text-fg', base + p.hit === current ? 'bg-warn/55 ring-1 ring-warn' : 'bg-warn/25')}>
          {p.text}
        </mark>
      ) : p.marked ? (
        <mark key={k} className="rounded-sm bg-accent/22 text-fg [box-decoration-break:clone]">
          {p.text}
        </mark>
      ) : (
        <span key={k}>{p.text}</span>
      ),
    );
  };

  const toggle = (on: boolean) => cx('inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-left text-[12px] transition-colors', on ? 'border-accent/50 bg-accent-soft' : 'border-line hover:bg-bg-2');
  const timed = lines.some((l) => l.start !== null);

  return (
    <Card>
      <Head
        title={data.title}
        sub={data.date ? fmtDate(data.date) : undefined}
        aside={
          done && lines.length > 0 ? (
            <div className="inline-flex overflow-hidden rounded-lg border border-line" role="group" aria-label={tr('Copy')}>
              <CopyAs label={tr('Text')} name={tr('Copy as text')} text={() => asText(lines)} />
              {timed && <CopyAs label="SRT" name={tr('Copy as SRT subtitles')} text={() => asSrt(lines)} />}
              {timed && <CopyAs label="VTT" name={tr('Copy as VTT subtitles')} text={() => asVtt(lines)} />}
            </div>
          ) : undefined
        }
      />
      {done && source.kind === 'embed' && (
        <div className="mx-auto mb-3 max-w-xl">
          {jump ? (
            <div className="aui-video">
              <iframe key={jump.n} src={embedAt(url, jump.s)} title={str(data.title) || tr('Video')} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="absolute inset-0 h-full w-full border-0" />
            </div>
          ) : (
            <Video url={url} title={data.title} />
          )}
        </div>
      )}
      {done && source.kind === 'video' && <video ref={media as React.RefObject<HTMLVideoElement | null>} src={source.src} controls preload="metadata" onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} onError={() => setFailed(true)} className="aui-video-file mb-3" />}
      {done && source.kind === 'audio' && <audio ref={media as React.RefObject<HTMLAudioElement | null>} src={source.src} controls preload="metadata" onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} onError={() => setFailed(true)} className="mb-3 h-10 w-full" />}
      {failed && <div className="mb-3 text-[12.5px] text-err">{tr('This file could not be played.')}</div>}
      {done && (source.kind === 'media' || source.kind === 'link') && (
        <LinkOut url={url} className="mb-3 min-h-6 text-[13px]">
          {tr('Open the recording')}
        </LinkOut>
      )}

      {names.length > 0 && (
        <div className="mb-2.5 flex flex-wrap gap-1.5" role="group" aria-label={tr('Speakers')}>
          {names.map((n) => {
            const s = share.list.find((x) => x.speaker === n);
            const role = given.find((x) => x.name === n)?.role;
            return (
              <button key={n} type="button" aria-pressed={who === n} onClick={() => setWho(who === n ? null : n)} title={share.byTime ? tr('Share of the time. Tap to show only their lines.') : tr('Share of the words. Tap to show only their lines.')} className={toggle(who === n)}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf(n) }} />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-semibold text-fg">{n}</span>
                  {role && <span className="text-fg-3"> · {role}</span>}
                </span>
                {s && done && <span className="shrink-0 text-fg-3 tabular-nums">{fmtNum(s.share * 100, { maximumFractionDigits: 0 })}%</span>}
              </button>
            );
          })}
        </div>
      )}
      {chapters.length > 0 && (
        <div className="mb-2.5 flex flex-wrap gap-1.5" role="group" aria-label={tr('Chapters')}>
          {chapters.map((c, i) => (
            <button key={i} type="button" onClick={() => chapter(c)} className="inline-flex min-h-7 max-w-full items-baseline gap-1.5 rounded-lg bg-bg-2 px-2.5 py-1 text-left text-[12px] transition-colors hover:bg-bg-3">
              <span className="shrink-0 font-mono text-[11px] text-fg-3 tabular-nums">{stamp(c.t)}</span>
              <span className="min-w-0 font-medium">{c.title}</span>
            </button>
          ))}
        </div>
      )}

      {done && lines.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="flex h-9 min-w-0 grow basis-52 items-center gap-1.5 rounded-lg border border-line bg-bg-1 pr-1 pl-2.5 focus-within:border-accent">
            <Search size={14} className="shrink-0 text-fg-3" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setAt(0);
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                go(e.shiftKey ? -1 : 1);
              }}
              placeholder={tr('Search the transcript')}
              aria-label={tr('Search the transcript')}
              className="h-full min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-none placeholder:text-fg-3"
            />
            {q && (
              <>
                <span className="shrink-0 text-[11.5px] text-fg-3 tabular-nums" role="status">
                  {total ? fill(tr('{0} of {1}'), current + 1, total) : tr('No matches')}
                </span>
                <button type="button" onClick={() => go(-1)} disabled={!total} aria-label={tr('Previous match')} title={tr('Previous match')} className="grid h-7 w-6 shrink-0 place-items-center rounded text-fg-2 hover:bg-bg-2 disabled:opacity-40">
                  <ChevronUp size={15} />
                </button>
                <button type="button" onClick={() => go(1)} disabled={!total} aria-label={tr('Next match')} title={tr('Next match')} className="grid h-7 w-6 shrink-0 place-items-center rounded text-fg-2 hover:bg-bg-2 disabled:opacity-40">
                  <ChevronDown size={15} />
                </button>
                <button type="button" onClick={() => setQuery('')} aria-label={tr('Clear')} title={tr('Clear')} className="grid h-7 w-6 shrink-0 place-items-center rounded text-fg-3 hover:bg-bg-2">
                  <X size={14} />
                </button>
              </>
            )}
          </div>
          {anyMarks && (
            <button type="button" aria-pressed={marksOnly} onClick={() => setMarksOnly(!marksOnly)} className={cx(toggle(marksOnly), 'h-9 rounded-lg')}>
              <Highlighter size={13} />
              {tr('Highlights only')}
            </button>
          )}
        </div>
      )}

      {lines.length > 0 && (
        <div ref={box} className={cx('overflow-y-auto rounded-xl border border-line', !tall && 'max-h-[26rem]')}>
          <ol className="m-0 list-none p-0 py-1">
            {shown.map((i, k) => {
              const l = lines[i];
              const same = k > 0 && lines[shown[k - 1]].speaker === l.speaker && !chapterAt.has(i);
              return (
                <li key={i} data-line={i} aria-current={playing === i || undefined} className={cx('px-3', same ? 'pt-0.5 pb-1' : 'pt-2 pb-1', playing === i && 'bg-bg-2')}>
                  {!filtered &&
                    chapterAt.get(i)?.map((c, j) => (
                      <div key={j} className="mb-2 flex items-center gap-2 pt-1 text-[11.5px] font-semibold tracking-wide text-fg-3 uppercase">
                        <span className="min-w-0">{c.title}</span>
                        <span className="h-px min-w-4 flex-1 bg-line" />
                      </div>
                    ))}
                  <div className={cx('border-l-2 pl-2.5', l.whole ? 'rounded-r-md bg-accent-soft py-0.5' : '')} style={{ borderColor: l.speaker ? colorOf(l.speaker) : 'var(--line)' }}>
                    <div className="flex flex-wrap items-center gap-x-1.5">
                      {l.speaker && (!same || filtered) && <span className="text-[12.5px] font-semibold text-fg">{l.speaker}</span>}
                      <span className="-ml-0.5">{time(l)}</span>
                    </div>
                    <p className="m-0 text-[13.5px] leading-relaxed text-fg-2 [overflow-wrap:anywhere]">{words(l, i)}</p>
                    {l.note && (
                      <div className="mt-0.5 mb-0.5 flex items-start gap-1.5 text-[12px] font-medium text-accent">
                        <Highlighter size={12} className="mt-[3px] shrink-0" />
                        <span className="min-w-0">{l.note}</span>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
            {!shown.length && <li className="px-3 py-4 text-center text-[12.5px] text-fg-3">{tr('Nothing matches.')}</li>}
          </ol>
        </div>
      )}
      {done && lines.length > 6 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-fg-3">
          <span className="tabular-nums">{filtered ? fill(tr('{0} of {1} lines'), shown.length, lines.length) : fill(tr('{0} lines'), lines.length)}</span>
          <button type="button" onClick={() => setTall(!tall)} aria-expanded={tall} className="inline-flex min-h-6 items-center gap-1 font-medium hover:text-fg">
            {tall ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {tall ? tr('Make it shorter') : tr('Show it at full height')}
          </button>
        </div>
      )}
    </Card>
  );
}
