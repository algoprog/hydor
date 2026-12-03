// The drafts view: several separate texts, each for somewhere, to copy one by one and tick off.
import { useState } from 'react';
import { Briefcase, Check, ChevronDown, ChevronUp, FileText, GitBranch, Globe, Hash, Mail, MessageCircle, MessagesSquare, Newspaper, Play } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, fmtNum, Head, isObj, Md, Meter, NameLink, num, str, textOf, useKept, webLink, type AnswerUiView, type Data } from '../kit';
import { CopyWords } from './writing-copy';
import { chars, plainText } from './writing-text';

/** The platform a link belongs to, by its address or by the word given. */
function platformOf(url: string, named: string): { label: string; icon: LucideIcon } {
  let host = '';
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch {}
  const t = `${named} ${host}`.toLowerCase();
  const rules: [RegExp, string, LucideIcon][] = [
    [/github/, 'GitHub', GitBranch],
    [/gitlab/, 'GitLab', GitBranch],
    [/bitbucket/, 'Bitbucket', GitBranch],
    [/reddit/, 'Reddit', MessagesSquare],
    [/ycombinator|hacker ?news|\bhn\b/, 'Hacker News', Newspaper],
    [/\bx\.com|twitter|\bx\b/, 'X', MessageCircle],
    [/bsky|bluesky/, 'Bluesky', MessageCircle],
    [/mastodon|fosstodon/, 'Mastodon', MessageCircle],
    [/threads\.net|threads/, 'Threads', MessageCircle],
    [/linkedin/, 'LinkedIn', Briefcase],
    [/discord/, 'Discord', Hash],
    [/slack/, 'Slack', Hash],
    [/stackoverflow|stackexchange/, 'Stack Overflow', MessagesSquare],
    [/discourse|forum|community/, 'Forum', MessagesSquare],
    [/youtube|youtu\.be/, 'YouTube', Play],
    [/medium|substack|dev\.to|hashnode|blog/, 'Blog', FileText],
    [/mail|email|mailto/, 'Email', Mail],
  ];
  for (const [re, label, icon] of rules) if (re.test(t)) return { label: named.trim() || label, icon };
  return { label: named.trim() || host, icon: Globe };
}

/** One line break is a line break (Markdown would join the lines), as GitHub and forums show a comment. */
const hardBreaks = (s: string) => s.replace(/([^\n])\n(?=[^\n])/g, '$1  \n');

interface Draft {
  title: string;
  text: string;
  url: string;
  where: string;
  platform: string;
  limit: number | null;
  note: string;
}

function readDrafts(data: Data): Draft[] {
  const limit = num(data.limit);
  return arr(data.items ?? data.drafts ?? data.texts ?? data.replies)
    .map((x) => (isObj(x) ? x : { text: str(x) }))
    .map((x) => ({
      title: textOf(x, 'title', 'name', 'label'),
      text: textOf(x, 'text', 'body', 'content', 'draft', 'reply'),
      url: webLink(x.url ?? x.link ?? x.href),
      where: str(x.where ?? x.to ?? x.destination),
      platform: str(x.platform),
      limit: num(x.limit) ?? limit,
      note: str(x.note),
    }))
    .filter((d) => d.text);
}

const LONG = 700;

function DraftCard({ d, i, ticked, onTick, done }: { d: Draft; i: number; ticked: boolean; onTick: () => void; done: boolean }) {
  const [full, setFull] = useState(false);
  const plain = plainText(d.text);
  const n = chars(plain);
  const over = d.limit !== null && n > d.limit;
  const p = platformOf(d.url, d.platform);
  const Icon = p.icon;
  const long = d.text.length > LONG;
  return (
    <li className={cx('min-w-0 rounded-xl border px-3.5 py-3 transition-colors', ticked ? 'border-line/60 bg-bg-1' : 'border-line')}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
        <span className={cx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md text-[12px] font-semibold', ticked ? 'bg-ok/15 text-ok' : 'bg-bg-2 text-fg-3')}>{ticked ? <Check size={13} strokeWidth={3} /> : i + 1}</span>
        <div className={cx('min-w-0 grow basis-44', ticked && 'opacity-60')}>
          {d.title && (
            <div className={cx('text-[14.5px] leading-snug font-semibold break-words', ticked && 'line-through')} translate="no">
              {d.title}
            </div>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-fg-3">
            {(p.label || d.url || d.where) && (
              <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
                <Icon size={14} className="shrink-0" />
                {d.url ? (
                  <NameLink url={d.url} className="min-w-0 break-words">
                    {d.where || p.label || d.url}
                  </NameLink>
                ) : (
                  <span className="min-w-0 break-words" translate="no">
                    {d.where || p.label}
                  </span>
                )}
              </span>
            )}
            {d.where && d.url && p.label && p.label !== d.where && <Chip>{p.label}</Chip>}
            <span className={cx('tabular-nums', over && 'font-semibold text-err')}>{d.limit !== null ? `${fmtNum(n)}/${fmtNum(d.limit)}` : tr('{0} characters').replace('{0}', fmtNum(n))}</span>
            {over && <span className="font-medium text-err">{tr('over the limit')}</span>}
          </div>
        </div>
        {done && (
          <label className="ml-auto inline-flex min-h-6 shrink-0 cursor-pointer items-center gap-1.5 text-[12.5px]">
            <input type="checkbox" checked={ticked} onChange={onTick} className="h-4 w-4 accent-[var(--accent)]" />
            <span className={ticked ? 'font-medium text-ok' : 'text-fg-2'}>{tr('Done')}</span>
          </label>
        )}
      </div>
      <div className={cx('relative mt-2.5 rounded-lg border border-line bg-bg-1 px-3 py-2.5', ticked && 'opacity-60')}>
        <div className={cx(long && !full && 'max-h-52 overflow-hidden')}>
          <Md text={hardBreaks(d.text)} className="text-[13.5px] break-words" />
        </div>
        {long && !full && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 rounded-b-lg bg-gradient-to-t from-[var(--bg-1)] to-transparent" />}
      </div>
      {long && (
        <button type="button" onClick={() => setFull((f) => !f)} className="mt-1 inline-flex min-h-6 items-center gap-1 text-[12.5px] font-medium text-fg-3 transition-colors hover:text-fg">
          {full ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {full ? tr('Show less') : tr('Show all')}
        </button>
      )}
      {d.note && <Md text={d.note} className="mt-1.5 text-[12.5px] text-fg-3" />}
      {done && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <CopyWords text={plain} label={tr('Copy')} primary />
          <CopyWords text={d.text} label={tr('Copy as Markdown')} />
        </div>
      )}
    </li>
  );
}

export function Drafts({ data, done }: { data: Data; done: boolean }) {
  const items = readDrafts(data);
  const [ticked, setTicked] = useKept<number[]>('done', []);
  if (!items.length) return <Card>{str(data.title) ? <Head title={data.title} /> : null}</Card>;
  const toggle = (i: number) => setTicked((t) => (t.includes(i) ? t.filter((x) => x !== i) : [...t, i]));
  const count = items.filter((_, i) => ticked.includes(i)).length;
  const all = () => items.map((d) => (d.title ? `${d.title}\n\n${plainText(d.text)}` : plainText(d.text))).join('\n\n---\n\n');
  return (
    <Card>
      <Head
        kicker={data.kind}
        title={data.title}
        aside={
          done ? (
            <div className="flex flex-wrap items-center gap-2">
              {count > 0 && (
                <Btn className="h-7 px-2.5 text-[12px]" onClick={() => setTicked([])}>
                  {tr('Clear ticks')}
                </Btn>
              )}
              <CopyWords text={all} label={tr('Copy all')} />
            </div>
          ) : undefined
        }
      />
      {items.length > 1 && (
        <div className="mb-3 flex items-center gap-3 text-[12.5px] text-fg-3">
          <Meter value={count} max={items.length} tone="good" className="max-w-48 grow" thin />
          <span className="tabular-nums">{tr('{0} of {1} done').replace('{0}', fmtNum(count)).replace('{1}', fmtNum(items.length))}</span>
        </div>
      )}
      <ol className="m-0 list-none space-y-2.5 p-0">
        {items.map((d, i) => (
          <DraftCard key={i} d={d} i={i} ticked={ticked.includes(i)} onTick={() => toggle(i)} done={done} />
        ))}
      </ol>
    </Card>
  );
}

export const DRAFTS_UIS: Record<string, AnswerUiView> = {
  drafts: Drafts,
};
