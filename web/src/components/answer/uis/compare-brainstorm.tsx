// The answer UI "brainstorm": ideas as sticky notes grouped in clusters by colour; the user stars ideas, sorts by stars,
// filters a cluster and sends the starred ones to be developed (shared/answer-ui/compare.ts has what it takes).
import { useMemo, useState } from 'react';
import { ArrowUpDown, Rows3, Send, Star } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, Head, isObj, Md, NameLink, Seg, SentNote, seriesColor, str, textOf, useAsk, useKept, words, type AnswerUiView, type Composed, type Data } from '../kit';
import { plainLine } from './work-bits';

interface Idea {
  title: string;
  note: string;
  tags: string[];
  cluster: number;
  url: unknown;
}

const mix = (color: string, pct: number, base = 'var(--panel)') => `color-mix(in srgb, ${color} ${pct}%, ${base})`;
const colorOf = (c: number) => (c < 0 ? 'var(--fg-3)' : seriesColor(c));

/** The clusters (their names, in order) and the ideas, from clusters that hold their ideas or from ideas that name theirs. */
function read(data: Data): { clusters: string[]; ideas: Idea[] } {
  const clusters: string[] = [];
  const at = (name: string) => {
    const n = name.trim();
    if (!n) return -1;
    const i = clusters.findIndex((c) => c.toLowerCase() === n.toLowerCase());
    if (i >= 0) return i;
    clusters.push(n);
    return clusters.length - 1;
  };
  const ideas: Idea[] = [];
  const add = (x: unknown, cluster: number) => {
    const o = isObj(x) ? x : { title: str(x) };
    const title = textOf(o, 'title', 'name', 'idea', 'text');
    if (!title) return;
    ideas.push({ title, note: str(o.note ?? o.description ?? o.detail), tags: words(o.tags), cluster: cluster >= 0 ? cluster : at(textOf(o, 'cluster', 'theme', 'group', 'category')), url: o.url });
  };
  for (const c of arr(data.clusters ?? data.themes ?? data.groups)) {
    const i = at(isObj(c) ? textOf(c, 'name', 'title', 'label', 'theme') : str(c));
    if (isObj(c)) for (const x of arr(c.ideas ?? c.items ?? c.notes)) add(x, i);
  }
  for (const x of arr(data.ideas ?? data.items ?? data.notes)) add(x, -1);
  return { clusters, ideas };
}

function Note({ idea, starred, hue, onStar, done }: { idea: Idea; starred: boolean; hue: string; onStar: () => void; done: boolean }) {
  return (
    <li className="flex min-w-0 flex-col rounded-lg border p-3 shadow-sm" style={{ background: mix(hue, 14), borderColor: mix(hue, 45, 'var(--line)') }}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 text-[13.5px] leading-snug font-semibold break-words [overflow-wrap:anywhere]" translate="no">
          <NameLink url={idea.url}>{idea.title}</NameLink>
        </div>
        <button
          type="button"
          aria-pressed={starred}
          aria-label={starred ? tr('Remove the star from {0}').replace('{0}', idea.title) : tr('Star {0}').replace('{0}', idea.title)}
          title={starred ? tr('Starred') : tr('Star this idea')}
          disabled={!done}
          onClick={onStar}
          className="-mt-1 -mr-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-md transition-colors hover:bg-bg/60 disabled:opacity-50"
        >
          <Star size={16} className={starred ? 'fill-warn text-warn' : 'text-fg-3'} />
        </button>
      </div>
      {idea.note && <Md text={idea.note} className="mt-1 text-[12.5px] break-words text-fg-2" />}
      {idea.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {idea.tags.map((t, k) => (
            <Chip key={k} className="rounded-xl! whitespace-normal! [overflow-wrap:anywhere]">
              {t}
            </Chip>
          ))}
        </div>
      )}
    </li>
  );
}

function Brainstorm({ data, done }: { data: Data; done: boolean }) {
  const { clusters, ideas } = useMemo(() => read(data), [data]);
  const [kept, setStars] = useKept<number[]>('stars', []);
  const [sort, setSort] = useKept<'theme' | 'stars'>('sort', 'theme');
  const [sent, setSent] = useKept<Composed | boolean>('sent', false);
  const [only, setOnly] = useState<number | null>(null);
  const ask = useAsk();
  const stars = new Set((Array.isArray(kept) ? kept : []).filter((x) => typeof x === 'number' && x < ideas.length));
  const toggle = (i: number) => {
    setSent(false);
    setStars((s) => {
      const a = new Set(Array.isArray(s) ? s : []);
      if (a.has(i)) a.delete(i);
      else a.add(i);
      return [...a].sort((x, y) => x - y);
    });
  };
  const hasNone = ideas.some((x) => x.cluster < 0);
  const groups = [...clusters.map((name, c) => ({ c, name })), ...(hasNone ? [{ c: -1, name: clusters.length ? tr('Other') : '' }] : [])];
  const shown = (c: number) => ideas.map((x, i) => i).filter((i) => ideas[i].cluster === c && (only === null || only === c));
  const flat = ideas.map((_, i) => i).filter((i) => only === null || ideas[i].cluster === only);
  const ordered = [...flat].sort((a, b) => Number(stars.has(b)) - Number(stars.has(a)) || a - b);
  const develop = () => {
    const picked = [...stars].sort((a, b) => a - b).map((i) => `- ${plainLine(ideas[i].title)}${ideas[i].note ? `: ${plainLine(ideas[i].note)}` : ''}`);
    const how = ask(`${tr('Develop these ideas:')}\n${picked.join('\n')}`, { send: true });
    if (how) setSent(how);
  };
  const grid = 'm-0 grid list-none grid-cols-1 gap-2.5 p-0 @md:grid-cols-2 @3xl:grid-cols-3';
  const note = (i: number) => <Note key={i} idea={ideas[i]} starred={stars.has(i)} hue={colorOf(ideas[i].cluster)} onStar={() => toggle(i)} done={done} />;
  return (
    <Card>
      <Head title={data.title ?? data.topic} sub={data.subtitle ?? (data.title && data.topic ? data.topic : undefined)} />
      {(clusters.length > 1 || ideas.length > 3) && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Seg
            size="sm"
            value={sort}
            onChange={setSort}
            options={[
              { value: 'theme', label: <span className="inline-flex items-center gap-1"><Rows3 size={12} />{tr('By theme')}</span> },
              { value: 'stars', label: <span className="inline-flex items-center gap-1"><ArrowUpDown size={12} />{tr('Starred first')}</span> },
            ]}
          />
          {clusters.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={tr('Theme')}>
              <button type="button" aria-pressed={only === null} onClick={() => setOnly(null)} className={cx('min-h-6 rounded-full border px-2.5 text-[12px] font-medium transition-colors', only === null ? 'border-accent bg-accent-soft' : 'border-line hover:bg-bg-2')}>
                {tr('All')}
              </button>
              {clusters.map((name, c) => (
                <button key={c} type="button" aria-pressed={only === c} onClick={() => setOnly(only === c ? null : c)} className={cx('inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors', only === c ? 'border-accent bg-accent-soft' : 'border-line hover:bg-bg-2')}>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorOf(c) }} />
                  <span translate="no">{name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {sort === 'stars' ? (
        <ul className={grid}>{ordered.map(note)}</ul>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => {
            const list = shown(g.c);
            if (!list.length) return null;
            return (
              <section key={g.c}>
                {g.name && (
                  <h4 className="aui-h4 mb-2 flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf(g.c) }} />
                    <span translate="no">{g.name}</span>
                    <span className="text-[11.5px] font-normal text-fg-3 tabular-nums">{list.length}</span>
                  </h4>
                )}
                <ul className={grid}>{list.map(note)}</ul>
              </section>
            );
          })}
        </div>
      )}
      {done && ideas.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <span className="text-[12.5px] text-fg-3">{stars.size ? tr('{0} starred').replace('{0}', String(stars.size)) : tr('Star the ideas you want to keep.')}</span>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {stars.size > 0 && <SentNote how={sent} />}
            <Btn primary disabled={!stars.size} icon={<Send size={14} />} onClick={develop}>
              {tr('Develop these')}
            </Btn>
          </div>
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

export const COMPARE_BRAINSTORM_UIS: Record<string, AnswerUiView> = {
  brainstorm: Brainstorm,
};
