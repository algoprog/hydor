// The answer UIs for code (code in tabs, commands, API endpoints, errors, test results, JSON, regular expressions, shortcuts, repositories): their views, by name (shared/answer-ui/code.ts has what each takes).
import { Fragment, lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BookMarked, Check, ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsLeft, ChevronsRight, ChevronsUpDown, CircleCheck, CircleMinus, CircleX, Copy as CopyIcon, GitFork, Lock, OctagonX, Pause, Play, RotateCcw, Route, Scale, Search, Send, ShieldCheck, Star, TriangleAlert, WrapText, Wrench } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { langFromPath, highlightLines } from '../../../lib/highlight';
import { tr } from '../../../i18n/runtime';
import { CodeBlock } from '../../Markdown';
import { playgroundDoc, type PlayLang } from '../playground-doc';
import { cx } from '../../ui';
import { arr, Ask, Btn, Card, Chip, compact, Copy, fmtDate, fmtNum, Head, hostOf, isObj, LinkOut, Md, NameLink, num, Section, Seg, str, textOf, TONE, TONE_FILL, useAsk, useAui, useKept, useNow, words, yes, type AnswerUiView, type Data, type Tone } from '../kit';
import { CopyMark } from '../../CopyMark';
import { Changelog } from './code-changelog';
import { GitGraph } from './code-git-graph';
import { Timestamp } from './code-timestamp';
import { Dependencies } from './code-dependencies';
import { PullRequests } from './code-pull-requests';
import { Password } from './code-password';
import { Schema } from './code-schema';

// ---- shared pieces ---------------------------------------------------------------------------------------------------

async function copyText(t: string) {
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
}

/** A small copy button with an icon of its own (a value, a path). */
function MiniCopy({ text, title, icon: Icon = CopyIcon }: { text: string | (() => string); title: string; icon?: LucideIcon }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        void copyText(typeof text === 'function' ? text() : text);
        setOk(true);
        setTimeout(() => setOk(false), 1200);
      }}
      className="inline-grid h-6 w-6 place-items-center rounded text-fg-3 transition-colors hover:bg-bg-3 hover:text-fg"
    >
      <CopyMark done={ok} size={12} icon={Icon} />
    </button>
  );
}

/** A command in a box: its prompt, the command, and a copy button. */
function CommandLine({ cmd, prompt = '$', done, onCopy }: { cmd: string; prompt?: string; done: boolean; onCopy?: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-line bg-code-bg py-1.5 pr-1.5 pl-3 font-mono text-[12.5px] leading-[1.6]">
      <span className="shrink-0 text-fg-3 select-none">{prompt}</span>
      <span className="min-w-0 flex-1 break-words whitespace-pre-wrap text-fg [overflow-wrap:anywhere]">{cmd}</span>
      {done && (
        <span className="shrink-0" onClickCapture={onCopy}>
          <Copy text={cmd} />
        </span>
      )}
    </div>
  );
}

const TONE_TEXT: Record<Tone, string> = {
  good: 'text-ok',
  warn: 'text-warn',
  bad: 'text-err',
  info: 'text-info',
  accent: 'text-accent',
  neutral: 'text-fg-3',
};

// ---- code in tabs ------------------------------------------------------------------------------------------------------

const LANG_WORDS: [RegExp, string][] = [
  [/^(python|py)\b/i, 'python'],
  [/^(typescript|ts|tsx)\b/i, 'typescript'],
  [/^(javascript|js|node(\.?js)?|jsx)\b/i, 'javascript'],
  [/^(go|golang)\b/i, 'go'],
  [/^(bash|shell|sh|zsh|curl|terminal|wget)\b/i, 'bash'],
  [/^(powershell|pwsh)\b/i, 'powershell'],
  [/^c#|^csharp\b/i, 'csharp'],
  [/^c\+\+|^cpp\b/i, 'cpp'],
];

/** The language of a tab named "Python" or "app.py". */
function langOf(label: string): string {
  const l = label.trim();
  for (const [re, lang] of LANG_WORDS) if (re.test(l)) return lang;
  const ext = /\.([\w+-]+)$/.exec(l)?.[1];
  return ext ?? l.toLowerCase();
}

function CodeTabs({ data, done }: { data: Data; done: boolean }) {
  const tabs = arr(data.tabs ?? data.files ?? data.snippets ?? data.items)
    .filter(isObj)
    .map((t, i) => {
      const label = str(t.label ?? t.name ?? t.file ?? t.title);
      const lang = str(t.lang ?? t.language);
      return {
        label: label || lang || String(i + 1),
        lang: lang || langOf(label),
        code: str(t.code ?? t.content ?? t.text),
      };
    });
  if (!tabs.length && str(data.code))
    tabs.push({
      label: str(data.lang) || 'code',
      lang: str(data.lang),
      code: str(data.code),
    });
  const [pick, setPick] = useKept<number>('tab', 0);
  const at = Math.min(Math.max(0, num(pick) ?? 0), Math.max(0, tabs.length - 1));
  const cur = tabs[at];
  return (
    <Card>
      <Head title={data.title} />
      {cur && (
        <div className="code-block">
          <div className="flex items-center gap-1 border-b border-line pr-1.5 pl-1">
            <div role="tablist" className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto py-1">
              {tabs.map((t, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={i === at}
                  onClick={() => setPick(i)}
                  className={cx('shrink-0 rounded-md px-2.5 py-1 font-mono text-[12px] whitespace-nowrap transition-colors', i === at ? 'bg-bg-2 font-medium text-fg' : 'text-fg-3 hover:text-fg')}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {done && <Copy text={cur.code.replace(/\n$/, '')} />}
          </div>
          <CodeBlock bare code={cur.code} lang={cur.lang || null} />
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

// ---- commands -----------------------------------------------------------------------------------------------------------

interface Step {
  cmd: string;
  note: unknown;
  output: string;
}

const stepsOf = (v: unknown): Step[] =>
  arr(v)
    .map((s) => (isObj(s) ? s : { cmd: str(s) }))
    .map((s) => ({
      cmd: str(s.cmd ?? s.command ?? s.code ?? s.run),
      note: s.note ?? s.text ?? s.description,
      output: str(s.output ?? s.out),
    }))
    .filter((s) => s.cmd || str(s.note));

/** The tab for this computer's system, when one is named for it. */
function myOs(labels: string[]): number {
  if (typeof navigator === 'undefined') return 0;
  const ua = `${navigator.platform} ${navigator.userAgent}`;
  const mine = /Mac|iPhone|iPad/i.test(ua) ? /mac|os x|apple|darwin/i : /Win/i.test(ua) ? /win|powershell/i : /Linux|X11|CrOS/i.test(ua) ? /linux|ubuntu|debian|fedora|arch|unix/i : null;
  return Math.max(0, mine ? labels.findIndex((l) => mine.test(l)) : 0);
}

function Commands({ data, done }: { data: Data; done: boolean }) {
  const tabs = arr(data.os ?? data.platforms ?? data.tabs)
    .filter(isObj)
    .map((o, i) => ({
      label: str(o.label ?? o.name ?? o.os) || String(i + 1),
      steps: stepsOf(o.steps ?? o.commands),
    }));
  const [pick, setPick] = useKept<number | null>('os', null);
  const at = tabs.length ? Math.min(Math.max(0, num(pick) ?? myOs(tabs.map((t) => t.label))), tabs.length - 1) : 0;
  const steps = tabs.length ? tabs[at].steps : stepsOf(data.steps ?? data.commands);
  const prompt = tabs.length && /win|powershell/i.test(tabs[at].label) ? '>' : '$';
  const [ticked, setTicked] = useKept<Record<string, boolean>>('done', {});
  const key = (i: number) => `${tabs.length ? at : '-'}:${i}`;
  const cmds = steps.map((s) => s.cmd).filter(Boolean);
  return (
    <Card>
      <Head title={data.title} aside={done && cmds.length > 1 ? <Copy text={cmds.join('\n')} label={tr('Copy all')} /> : undefined} />
      {tabs.length > 1 && <Seg className="mb-3" options={tabs.map((t, i) => ({ value: i, label: t.label }))} value={at} onChange={(i) => setPick(i)} />}
      <ol className="m-0 list-none space-y-3 p-0">
        {steps.map((s, i) => {
          const ok = !!ticked[key(i)];
          return (
            <li key={`${at}:${i}`} className="flex gap-3">
              <button
                type="button"
                disabled={!done}
                onClick={() => setTicked((t) => ({ ...t, [key(i)]: !ok }))}
                aria-label={ok ? tr('Not done yet') : tr('Done')}
                className={cx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold transition-colors', ok ? 'bg-ok text-panel' : 'bg-bg-2 text-fg-2 hover:bg-bg-3')}
              >
                {ok ? <Check size={13} strokeWidth={3} /> : i + 1}
              </button>
              <div className="min-w-0 flex-1">
                {str(s.note) && <Md text={s.note} className="mb-1.5 pt-0.5 text-[13.5px] text-fg-2" />}
                {s.cmd && <CommandLine cmd={s.cmd} prompt={prompt} done={done} onCopy={() => setTicked((t) => ({ ...t, [key(i)]: true }))} />}
                {s.output && <pre className="m-0 mt-1 max-h-48 overflow-auto rounded-lg bg-bg-1 px-3 py-1.5 font-mono text-[12px] leading-[1.5] break-words whitespace-pre-wrap text-fg-3 [overflow-wrap:anywhere]">{s.output}</pre>}
              </div>
            </li>
          );
        })}
      </ol>
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

// ---- an API endpoint ---------------------------------------------------------------------------------------------------------

const METHOD_TONE: Record<string, Tone> = {
  GET: 'info',
  POST: 'good',
  PUT: 'warn',
  PATCH: 'warn',
  DELETE: 'bad',
};
const PLACES = ['path', 'query', 'header', 'body'] as const;
const PLACE_LABEL: Record<(typeof PLACES)[number], () => string> = {
  path: () => tr('Path parameters'),
  query: () => tr('Query parameters'),
  header: () => tr('Headers'),
  body: () => tr('Body'),
};
const statusTone = (n: number | null): Tone => (n === null ? 'neutral' : n < 300 ? 'good' : n < 400 ? 'info' : n < 500 ? 'warn' : 'bad');

/** A path with its parameters ({id}, :id) in the accent. */
function PathText({ path }: { path: string }) {
  return (
    <>
      {path.split(/(\{[^}]+\}|(?<=\/):[A-Za-z_]\w*)/).map((p, i) =>
        i % 2 ? (
          <span key={i} className="text-accent">
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/** A response's body: JSON laid out, anything else as it is. */
function bodyText(v: unknown): { code: string; json: boolean } {
  if (isObj(v) || Array.isArray(v)) return { code: JSON.stringify(v, null, 2), json: true };
  const s = str(v);
  if (/^\s*[[{]/.test(s))
    try {
      return { code: JSON.stringify(JSON.parse(s), null, 2), json: true };
    } catch {}
  return { code: s, json: false };
}

function Api({ data, done }: { data: Data; done: boolean }) {
  const method = (str(data.method) || 'GET').toUpperCase();
  const path = str(data.path ?? data.url ?? data.endpoint ?? data.route);
  const params = arr(data.params ?? data.parameters).filter(isObj);
  const placeOf = (p: Data) => {
    const s = str(p.in ?? p.location).toLowerCase();
    if (/path|url/.test(s)) return 'path';
    if (/head/.test(s)) return 'header';
    if (/body|json|form|payload/.test(s)) return 'body';
    if (/query|search/.test(s)) return 'query';
    return method === 'GET' || method === 'DELETE' ? 'query' : 'body';
  };
  const groups = PLACES.map((k) => ({
    k,
    items: params.filter((p) => placeOf(p) === k),
  })).filter((g) => g.items.length);
  const request = isObj(data.request) ? data.request : str(data.request) ? { code: str(data.request) } : null;
  const responses = arr(data.responses).filter(isObj);
  const [pick, setPick] = useKept<number>('response', 0);
  const at = Math.min(Math.max(0, num(pick) ?? 0), Math.max(0, responses.length - 1));
  const r = responses[at];
  const body = r && (str(r.body) || isObj(r.body) || Array.isArray(r.body)) ? bodyText(r.body) : null;
  return (
    <Card>
      {path && (
        <div className="flex min-w-0 items-start gap-2.5">
          <span className={cx('mt-px shrink-0 rounded-md px-2 py-0.5 font-mono text-[12px] font-bold tracking-wide', TONE[METHOD_TONE[method] ?? 'neutral'])}>{method}</span>
          <span className="min-w-0 flex-1 pt-px font-mono text-[14px] font-medium break-all">
            <PathText path={path} />
          </span>
          {done && <Copy text={path} label={tr('Copy the path')} />}
        </div>
      )}
      {str(data.summary) && <Md text={data.summary} className="mt-2.5 text-[13.5px] text-fg-2" />}
      {str(data.auth) && (
        <div className="mt-2.5 flex items-start gap-1.5 text-[12.5px] text-fg-2">
          <Lock size={13} className="mt-0.5 shrink-0 text-fg-3" />
          <span className="min-w-0">{str(data.auth)}</span>
        </div>
      )}
      {groups.map((g) => (
        <Section key={g.k} title={PLACE_LABEL[g.k]()} className="mt-4">
          <div className="divide-y divide-line/70 rounded-lg border border-line">
            {g.items.map((p, i) => (
              <div key={i} className="px-3 py-2">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-mono text-[13px] font-semibold break-all">{str(p.name)}</span>
                  {str(p.type) && <span className="font-mono text-[12px] text-fg-3">{str(p.type)}</span>}
                  {yes(p.required) && <span className="text-[11.5px] font-medium text-warn">{tr('required')}</span>}
                </div>
                {str(p.description) && <Md text={p.description} className="mt-0.5 text-[13px] text-fg-2" />}
              </div>
            ))}
          </div>
        </Section>
      ))}
      {request && str(request.code) && (
        <Section title={tr('Example request')} className="mt-4">
          <CodeBlock code={str(request.code)} lang={str(request.lang) || 'bash'} className="!my-0" />
        </Section>
      )}
      {responses.length > 0 && (
        <Section title={tr('Responses')} className="mt-4">
          <Seg
            size="sm"
            options={responses.map((x, i) => ({
              value: i,
              label: (
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      background: TONE_FILL[statusTone(num(x.status ?? x.code))],
                    }}
                    aria-hidden
                  />
                  {str(x.status ?? x.code) || '—'}
                </span>
              ),
            }))}
            value={at}
            onChange={setPick}
          />
          {r && (
            <div className="mt-2">
              {str(r.description) && <Md text={r.description} className="text-[13px] text-fg-2" />}
              {body && <CodeBlock code={body.code} lang={body.json ? 'json' : str(r.lang) || null} className="!mb-0" />}
            </div>
          )}
        </Section>
      )}
    </Card>
  );
}

// ---- an error, explained -------------------------------------------------------------------------------------------

const LIKELY: Record<string, { bars: number; label: () => string }> = {
  high: { bars: 3, label: () => tr('Most likely') },
  medium: { bars: 2, label: () => tr('Possible') },
  low: { bars: 1, label: () => tr('Less likely') },
};

function Likelihood({ level }: { level: string }) {
  const l = LIKELY[level];
  if (!l) return null;
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1.5 pt-0.5 text-[11.5px] font-medium', l.bars === 3 ? 'text-fg' : 'text-fg-3')}>
      <span className="inline-flex items-end gap-[2px]" aria-hidden>
        {[0, 1, 2].map((k) => (
          <span key={k} className={cx('w-[3px] rounded-[1px]', k < l.bars ? (l.bars === 3 ? 'bg-accent' : 'bg-fg-3') : 'bg-bg-3')} style={{ height: 5 + k * 3 }} />
        ))}
      </span>
      {l.label()}
    </span>
  );
}

/** The line that names the error ("ModuleNotFoundError: …", "error[E0308]: …"): the last that does, else the first. */
function keyLine(lines: string[]): number {
  for (let i = lines.length - 1; i >= 0; i--) if (/^\s*(?:[\w.$]*(?:Error|Exception|Fault)\b|panic\b|fatal\b|error\b|E\d{3,})/i.test(lines[i])) return i;
  return 0;
}

/** An error's text, its naming line in bold; a long one folded in the middle. */
function ErrorText({ lines, at }: { lines: string[]; at: number }) {
  const [all, setAll] = useState(false);
  const long = lines.length > 14 && !all;
  const shown: (number | null)[] = long ? [0, 1, 2, 3, null, ...lines.map((_, i) => i).slice(-6)] : lines.map((_, i) => i);
  if (long && at > 3 && at < lines.length - 6) shown.splice(5, 0, at);
  return (
    <pre className="m-0 min-w-0 flex-1 font-mono text-[12.5px] leading-[1.6] break-words whitespace-pre-wrap text-fg [overflow-wrap:anywhere]">
      {shown.map((i, k) =>
        i === null ? (
          <button key={`f${k}`} type="button" onClick={() => setAll(true)} className="block text-fg-3 hover:text-fg">
            ⋯ {tr('{0} more lines').replace('{0}', fmtNum(lines.length - shown.length + 1))}
          </button>
        ) : (
          <span key={i} className={cx('block', i === at && lines.length > 1 && 'font-semibold')}>
            {lines[i] || ' '}
          </span>
        ),
      )}
    </pre>
  );
}

function ErrorUi({ data, done }: { data: Data; done: boolean }) {
  const error = str(data.error ?? data.message).replace(/\s+$/, '');
  const lines = error ? error.split('\n') : [];
  const at = keyLine(lines);
  const causes = arr(data.causes ?? data.fixes)
    .map((c) => (isObj(c) ? c : { cause: str(c) }))
    .filter((c) => str(c.cause ?? c.text) || str(c.fix));
  const prevent = arr(data.prevent)
    .map((p) => textOf(p))
    .filter(Boolean);
  const docs = arr(data.docs ?? data.links)
    .map((d) => (isObj(d) ? d : { url: str(d) }))
    .filter((d) => /^https?:/i.test(str(d.url)));
  return (
    <Card>
      {str(data.where) && <div className="mb-1.5 font-mono text-[12px] text-fg-3">{str(data.where)}</div>}
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-err/30 bg-err/[0.07] py-2.5 pr-1.5 pl-3">
          <OctagonX size={16} className="mt-0.5 shrink-0 text-err" />
          <ErrorText lines={lines} at={at} />
          {done && <Copy text={error} label={tr('Copy the error')} />}
        </div>
      )}
      {causes.length > 0 && (
        <Section title={causes.length > 1 ? tr('Likely causes') : tr('The cause')} className="mt-4">
          <ol className="m-0 list-none space-y-2.5 p-0">
            {causes.map((c, i) => (
              <li key={i} className="rounded-xl border border-line p-3">
                <div className="flex items-start gap-2.5">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-bg-2 text-[12px] font-semibold text-fg-2">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                      <Md text={c.cause ?? c.text} className="min-w-0 flex-1 pt-0.5 text-[14px] font-medium text-fg" />
                      <Likelihood level={str(c.likelihood ?? c.likely).toLowerCase()} />
                    </div>
                    {str(c.fix) && (
                      <div className="mt-1.5 flex gap-2 text-[13.5px] text-fg-2">
                        <Wrench size={13} className="mt-[4px] shrink-0 text-fg-3" />
                        <Md text={c.fix} className="min-w-0 flex-1" />
                      </div>
                    )}
                    {str(c.code) && <CodeBlock code={str(c.code)} lang={str(c.lang) || 'bash'} className="!mb-0" />}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </Section>
      )}
      {prevent.length > 0 && (
        <Section title={tr('Next time')} className="mt-4">
          <ul className="m-0 list-none space-y-1.5 p-0">
            {prevent.map((p, i) => (
              <li key={i} className="flex gap-2 text-[13.5px] text-fg-2">
                <ShieldCheck size={14} className="mt-[3px] shrink-0 text-fg-3" />
                <Md text={p} inline />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {(docs.length > 0 || (done && error)) && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-[13px]">
          {docs.map((d, i) => (
            <LinkOut key={i} url={d.url} className="min-h-6">
              {str(d.label) || hostOf(d.url)}
            </LinkOut>
          ))}
          {done && error && (
            <Ask text={tr('I tried these fixes and still get this error: {0}').replace('{0}', lines[at] ?? error)} className="ml-auto">
              {tr('Still failing')}
            </Ask>
          )}
        </div>
      )}
    </Card>
  );
}

// ---- test results --------------------------------------------------------------------------------------------------------

function Tests({ data, done }: { data: Data; done: boolean }) {
  const passed = num(data.passed) ?? 0;
  const failed = num(data.failed) ?? 0;
  const skipped = num(data.skipped) ?? 0;
  const total = passed + failed + skipped;
  const counted = num(data.passed) !== null || num(data.failed) !== null;
  const failures = arr(data.failures).filter(isObj);
  const suites = arr(data.suites).filter((s) => isObj(s) && str(s.name));
  const [open, setOpen] = useState<Record<number, boolean>>({ 0: true });
  const parts: { n: number; tone: Tone; label: string; Icon: LucideIcon }[] = [
    { n: passed, tone: 'good', label: tr('Passed'), Icon: CircleCheck },
    { n: failed, tone: 'bad', label: tr('Failed'), Icon: CircleX },
    { n: skipped, tone: 'neutral', label: tr('Skipped'), Icon: CircleMinus },
  ];
  const sub = [total ? tr('{0} tests').replace('{0}', fmtNum(total)) : '', str(data.duration)].filter(Boolean).join(' · ');
  return (
    <Card>
      <Head title={data.title} sub={sub} aside={total > 0 && done ? <Chip tone={failed ? 'bad' : 'good'}>{failed ? tr('Failing') : tr('All passing')}</Chip> : undefined} />
      {counted && (
        <div className="grid grid-cols-3 gap-2">
          {parts.map((p) => (
            <div key={p.label} className="min-w-0 rounded-xl bg-bg-1 px-3 py-2.5">
              <div className={cx('flex items-center gap-1.5 truncate text-[12px] font-medium', p.n ? TONE_TEXT[p.tone] : 'text-fg-3')}>
                <p.Icon size={14} className="shrink-0" />
                {p.label}
              </div>
              <div className="mt-0.5 text-[22px] leading-tight font-semibold tabular-nums">{fmtNum(p.n)}</div>
            </div>
          ))}
        </div>
      )}
      {total > 0 && (
        <div className="mt-3 flex h-2 gap-[2px] overflow-hidden rounded-full" aria-hidden>
          {parts
            .filter((p) => p.n > 0)
            .map((p) => (
              <span key={p.label} style={{ flex: p.n, background: TONE_FILL[p.tone] }} />
            ))}
        </div>
      )}
      {failures.length > 0 && (
        <Section title={tr('Failures')} className="mt-4">
          <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {failures.map((f, i) => {
              const on = !!open[i];
              return (
                <div key={i}>
                  <button type="button" onClick={() => setOpen((o) => ({ ...o, [i]: !on }))} aria-expanded={on} className="flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-bg-1">
                    <ChevronRight size={14} className={cx('mt-[3px] shrink-0 text-fg-3 transition-transform', on && 'rotate-90')} />
                    <CircleX size={14} className="mt-[3px] shrink-0 text-err" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-medium break-words">{str(f.name ?? f.test ?? f.title)}</span>
                      {str(f.file) && <span className="block font-mono text-[11.5px] break-all text-fg-3">{str(f.file)}</span>}
                    </span>
                  </button>
                  {on && (str(f.message) || str(f.trace)) && (
                    <div className="px-3 pb-3 pl-[46px]">
                      {str(f.message) && <pre className="m-0 font-mono text-[12.5px] leading-[1.55] break-words whitespace-pre-wrap text-err [overflow-wrap:anywhere]">{str(f.message)}</pre>}
                      {str(f.trace) && <pre className="m-0 mt-2 max-h-64 overflow-auto rounded-lg bg-code-bg px-3 py-2 font-mono text-[12px] leading-[1.55] break-words whitespace-pre-wrap text-fg-2 [overflow-wrap:anywhere]">{str(f.trace)}</pre>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Section>
      )}
      {suites.length > 0 && (
        <Section title={tr('By suite')} className="mt-4">
          <div className="space-y-1.5">
            {suites.map((s, i) => {
              const counts: [number, Tone][] = [
                [num(s.passed) ?? 0, 'good'],
                [num(s.failed) ?? 0, 'bad'],
                [num(s.skipped) ?? 0, 'neutral'],
              ];
              const f = counts[1][0];
              return (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-[13px] @sm:grid-cols-[minmax(0,1fr)_minmax(56px,140px)_minmax(72px,auto)] @sm:gap-y-0">
                  {/* A suite's name wraps (a path is long); on a narrow card it takes the first line, the bar and the counts the next. */}
                  <span className="col-span-2 min-w-0 font-mono text-[12.5px] break-all @sm:col-span-1">{str(s.name)}</span>
                  <span className="flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-bg-3" aria-hidden>
                    {counts
                      .filter(([n]) => n > 0)
                      .map(([n, tone]) => (
                        <span key={tone} style={{ flex: n, background: TONE_FILL[tone] }} />
                      ))}
                  </span>
                  <span className="text-right text-[12px] whitespace-nowrap tabular-nums">
                    <span className="text-fg-2">{fmtNum(counts[0][0])} ✓</span>
                    {f > 0 && <span className="ml-2 font-semibold text-err">{fmtNum(f)} ✗</span>}
                  </span>
                </div>
              );
            })}
          </div>
        </Section>
      )}
      {done && failures.length > 0 && (
        <div className="mt-4">
          <Ask text={`${tr('Help me fix these failing tests:')}\n${failures.map((f) => `- ${str(f.name ?? f.test ?? f.title)}${str(f.file) ? ` (${str(f.file)})` : ''}: ${str(f.message).split('\n')[0]}`).join('\n')}`}>{tr('Ask to fix them')}</Ask>
        </div>
      )}
    </Card>
  );
}

// ---- JSON as a tree -----------------------------------------------------------------------------------------------------

const IDENT = /^[A-Za-z_$][\w$]*$/;
const pathTo = (parent: string, key: string | number) => (typeof key === 'number' ? `${parent}[${key}]` : IDENT.test(key) ? (parent ? `${parent}.${key}` : key) : `${parent}[${JSON.stringify(key)}]`);
const valueText = (v: unknown) => (typeof v === 'string' ? v : (JSON.stringify(v, null, 2) ?? String(v)));
const ROWS_MAX = 100;

interface JCtx {
  open: number;
  all: boolean | null;
  flips: Record<string, boolean>;
  flip: (path: string, on: boolean) => void;
  done: boolean;
}

function Scalar({ v }: { v: unknown }) {
  if (v === null || v === undefined) return <span className="text-fg-3">null</span>;
  if (typeof v === 'string') return <span className="text-ok">{JSON.stringify(v)}</span>;
  if (typeof v === 'number') return <span className="text-info">{String(v)}</span>;
  if (typeof v === 'boolean') return <span className="text-warn">{String(v)}</span>;
  return <span>{String(v)}</span>;
}

function JRow({ k, v, path, depth, last, ctx }: { k: string | number | null; v: unknown; path: string; depth: number; last: boolean; ctx: JCtx }) {
  const [more, setMore] = useState(false);
  const list = Array.isArray(v);
  const branch = list || isObj(v);
  const entries: [string | number, unknown][] = list ? (v as unknown[]).map((x, i) => [i, x]) : branch ? Object.entries(v as Data) : [];
  const on = branch && (ctx.flips[path] ?? ctx.all ?? depth < ctx.open);
  const shown = more ? entries : entries.slice(0, ROWS_MAX);
  const [l, r] = list ? ['[', ']'] : ['{', '}'];
  const comma = last ? '' : ',';
  const pad = 4 + depth * 16;
  const size = list ? (entries.length === 1 ? tr('1 item') : tr('{0} items').replace('{0}', fmtNum(entries.length))) : entries.length === 1 ? tr('1 key') : tr('{0} keys').replace('{0}', fmtNum(entries.length));
  const toggle = () => ctx.flip(path, !on);
  return (
    <>
      {/* tabIndex -1: a tap on a row focuses it, which shows its copy buttons (a phone has no hover). */}
      <div tabIndex={-1} className="group/j flex min-w-0 items-start rounded-md outline-none hover:bg-bg-2/70" style={{ paddingLeft: pad }}>
        <span className="flex h-[1.7em] w-4 shrink-0 items-center">
          {branch && entries.length > 0 && (
            <button type="button" onClick={toggle} aria-expanded={on} aria-label={on ? tr('Close') : tr('Open')} className="-m-1 grid h-6 w-6 place-items-center rounded text-fg-3 hover:text-fg">
              <ChevronRight size={12} className={cx('transition-transform', on && 'rotate-90')} />
            </button>
          )}
        </span>
        <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
          {k !== null && (
            <>
              <span className={typeof k === 'number' ? 'text-fg-3' : 'text-accent'}>{typeof k === 'number' ? k : JSON.stringify(k)}</span>
              <span className="text-fg-3">: </span>
            </>
          )}
          {!branch ? (
            <>
              <Scalar v={v} />
              <span className="text-fg-3">{comma}</span>
            </>
          ) : on || !entries.length ? (
            <span className="text-fg-3">{entries.length ? l : `${l}${r}${comma}`}</span>
          ) : (
            <button type="button" onClick={toggle} className="-my-0.5 min-h-6 text-left">
              <span className="text-fg-3">
                {l}…{r}
                {comma}
              </span>
              <span className="ml-2 font-sans text-[11.5px] text-fg-3">{size}</span>
            </button>
          )}
        </span>
        {/* Buttons 24 px tall that leave the row as tall as its text: the margin takes the extra back. */}
        {ctx.done && (
          <span className="invisible -my-0.5 flex shrink-0 gap-0.5 pr-1 group-focus-within/j:visible group-hover/j:visible @max-sm:hidden @max-sm:group-focus-within/j:flex">
            <MiniCopy text={() => valueText(v)} title={tr('Copy the value')} />
            {path && <MiniCopy text={path} title={tr('Copy its path: {0}').replace('{0}', path)} icon={Route} />}
          </span>
        )}
      </div>
      {on && entries.length > 0 && (
        <>
          {shown.map(([ck, cv], i) => (
            <JRow key={String(ck)} k={ck} v={cv} path={pathTo(path, ck)} depth={depth + 1} last={i === entries.length - 1} ctx={ctx} />
          ))}
          {entries.length > shown.length && (
            <button type="button" onClick={() => setMore(true)} className="block min-h-6 py-1 font-sans text-[12px] text-fg-3 hover:text-fg" style={{ paddingLeft: pad + 32 }}>
              ⋯ {tr('Show {0} more').replace('{0}', fmtNum(entries.length - shown.length))}
            </button>
          )}
          <div className="text-fg-3" style={{ paddingLeft: pad + 16 }}>
            {r}
            {comma}
          </div>
        </>
      )}
    </>
  );
}

function JsonTree({ data, done }: { data: Data; done: boolean }) {
  const value = useMemo(() => {
    let v: unknown = 'data' in data ? data.data : done ? Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'title' && k !== 'open')) : undefined;
    if (typeof v === 'string' && /^\s*[[{]/.test(v))
      try {
        v = JSON.parse(v);
      } catch {}
    return v;
  }, [data, done]);
  const [all, setAll] = useState<boolean | null>(null);
  const [flips, setFlips] = useState<Record<string, boolean>>({});
  const ctx: JCtx = {
    open: Math.max(0, num(data.open) ?? 2),
    all,
    flips,
    flip: (p, on) => setFlips((f) => ({ ...f, [p]: on })),
    done,
  };
  const branch = isObj(value) || Array.isArray(value);
  return (
    <Card>
      <Head
        title={data.title}
        className={cx(!str(data.title) && 'mb-2')}
        aside={
          done && value !== undefined ? (
            <span className="flex items-center gap-0.5">
              {branch && (
                <>
                  <button
                    type="button"
                    onClick={() => (setFlips({}), setAll(true))}
                    title={tr('Open all')}
                    aria-label={tr('Open all')}
                    className="inline-grid h-6 w-6 place-items-center rounded-md text-fg-3 transition-colors hover:bg-bg-3 hover:text-fg"
                  >
                    <ChevronsUpDown size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => (setFlips({}), setAll(false))}
                    title={tr('Close all')}
                    aria-label={tr('Close all')}
                    className="inline-grid h-6 w-6 place-items-center rounded-md text-fg-3 transition-colors hover:bg-bg-3 hover:text-fg"
                  >
                    <ChevronsDownUp size={13} />
                  </button>
                </>
              )}
              <Copy text={() => JSON.stringify(value, null, 2) ?? ''} label={tr('Copy as JSON')} />
            </span>
          ) : undefined
        }
      />
      {value !== undefined && (
        <div className="-mx-1 overflow-x-auto rounded-lg bg-code-bg px-1 py-1.5 font-mono text-[12.5px] leading-[1.7]">
          <JRow k={null} v={value} path="" depth={0} last ctx={ctx} />
        </div>
      )}
    </Card>
  );
}

// ---- a regular expression ------------------------------------------------------------------------------------------------

const TEXT_MAX = 4000;
const MATCHES_MAX = 500;
/** A group that repeats inside a repeat ((a+)+): such patterns can take very long on a long line, so lines are kept short. */
const NESTED = /\([^()]*[+*][^()]*\)[+*{]/;

interface Hit {
  at: number;
  end: number;
  groups: [string, string | undefined][];
}

function lineHits(re: RegExp, line: string, budget: { n: number }): Hit[] {
  const out: Hit[] = [];
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while (budget.n < MATCHES_MAX && (m = re.exec(line))) {
    const named = m.groups ? Object.entries(m.groups) : [];
    out.push({
      at: m.index,
      end: m.index + m[0].length,
      groups: named.length ? named : m.slice(1).map((g, i) => [`$${i + 1}`, g]),
    });
    budget.n++;
    if (!m[0].length) re.lastIndex += (line.codePointAt(re.lastIndex) ?? 0) > 0xffff ? 2 : 1;
    if (!re.global) break;
  }
  return out;
}

const MARKS = ['bg-[color-mix(in_srgb,var(--accent)_30%,transparent)]', 'bg-[color-mix(in_srgb,var(--info)_28%,transparent)]'];
const TEXTBOX = 'm-0 block w-full rounded-lg border px-3 py-2 font-mono text-[13px] leading-[1.7] break-words whitespace-pre-wrap';

function RegexUi({ data, done }: { data: Data; done: boolean }) {
  const pattern = str(data.pattern ?? data.regex);
  const flags = [...new Set(str(data.flags).replace(/[^dgimsuvy]/g, ''))].join('');
  const explain = arr(data.explain ?? data.parts)
    .map((p) => (isObj(p) ? p : { part: str(p) }))
    .map((p) => ({
      part: str(p.part ?? p.token),
      meaning: p.meaning ?? p.text ?? p.explain,
    }))
    .filter((p) => p.part || str(p.meaning));
  const compiled = useMemo((): { re: RegExp | null; error: string } => {
    if (!pattern) return { re: null, error: '' };
    try {
      return {
        re: new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`),
        error: '',
      };
    } catch (e) {
      return { re: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [pattern, flags]);
  // Where each explained part sits in the pattern, in order.
  const segments = useMemo(() => {
    const out: { text: string; part: number }[] = [];
    let at = 0;
    explain.forEach((p, i) => {
      const k = p.part ? pattern.indexOf(p.part, at) : -1;
      if (k < 0) return;
      if (k > at) out.push({ text: pattern.slice(at, k), part: -1 });
      out.push({ text: p.part, part: i });
      at = k + p.part.length;
    });
    if (at < pattern.length) out.push({ text: pattern.slice(at), part: -1 });
    return out;
  }, [explain, pattern]);
  const [hover, setHover] = useState<number | null>(null);
  const sample = arr(data.tests ?? data.examples)
    .map((t) => textOf(t))
    .join('\n');
  const [edited, setEdited] = useState<string | null>(null);
  const text = (edited ?? sample).slice(0, TEXT_MAX);
  const typed = useDeferredValue(text);
  const lineMax = NESTED.test(pattern) ? 80 : 1000;
  const result = useMemo(() => {
    const re = compiled.re;
    if (!re) return null;
    const budget = { n: 0 };
    let long = false;
    const lines = typed.split('\n').map((line) => {
      if (line.length > lineMax) {
        long = true;
        return { line, hits: [] as Hit[] };
      }
      return { line, hits: lineHits(re, line, budget) };
    });
    return { lines, count: budget.n, long };
  }, [compiled, typed, lineMax]);
  const hits = result ? result.lines.flatMap((l) => l.hits.map((h) => ({ ...h, text: l.line.slice(h.at, h.end) }))) : [];
  const grouped = hits.filter((h) => h.groups.length > 0);
  let mark = 0;
  return (
    <Card>
      {pattern && (
        <div className="flex min-w-0 items-start gap-2">
          <div className="min-w-0 flex-1 font-mono text-[15px] leading-[1.7] break-all">
            <span className="text-fg-3">/</span>
            {segments.map((s, i) =>
              s.part < 0 ? (
                <span key={i}>{s.text}</span>
              ) : (
                <span key={i} onMouseEnter={() => setHover(s.part)} onMouseLeave={() => setHover(null)} className={cx('rounded-[3px] transition-colors', hover === s.part ? 'bg-accent text-accent-fg' : s.part % 2 ? 'bg-bg-3' : 'bg-bg-2')}>
                  {s.text}
                </span>
              ),
            )}
            <span className="text-fg-3">/</span>
            {flags && <span className="text-accent">{flags}</span>}
          </div>
          {done && <Copy text={pattern} label={tr('Copy the pattern')} />}
        </div>
      )}
      {done && compiled.error && (
        <div className="mt-2 flex items-start gap-2 rounded-lg bg-err/10 px-3 py-2 text-[13px] text-err">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" />
          <span className="min-w-0">
            {tr('This pattern does not work here:')} <span className="font-mono text-[12.5px]">{compiled.error}</span>
          </span>
        </div>
      )}
      {explain.length > 0 && (
        <div className="mt-3 grid gap-x-3 gap-y-1 @md:grid-cols-[auto_minmax(0,1fr)]">
          {explain.map((p, i) => (
            <div key={i} className="contents" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <span className={cx('self-start justify-self-start rounded-md px-1.5 py-0.5 font-mono text-[12.5px] break-all transition-colors @md:max-w-[240px]', hover === i ? 'bg-accent text-accent-fg' : 'bg-bg-2 text-fg')}>{p.part}</span>
              <Md text={p.meaning} className="mb-1.5 pt-0.5 text-[13.5px] text-fg-2 @md:mb-0" />
            </div>
          ))}
        </div>
      )}
      {(sample || done) && result && (
        <Section
          title={tr('Try it')}
          className="mt-4"
          aside={<span className="text-[12px] text-fg-3 tabular-nums">{result.count === 0 ? tr('No match') : result.count === 1 ? tr('1 match') : tr('{0} matches').replace('{0}', fmtNum(result.count))}</span>}
        >
          <div className="relative">
            <div aria-hidden className={cx(TEXTBOX, 'border-line bg-code-bg text-fg')}>
              {result.lines.map((l, li) => {
                let at = 0;
                const parts: ReactNode[] = [];
                for (const h of l.hits) {
                  if (h.end <= h.at) continue;
                  if (h.at > at) parts.push(l.line.slice(at, h.at));
                  parts.push(
                    <mark key={h.at} className={cx('rounded-[3px] text-fg', MARKS[mark++ % 2])}>
                      {l.line.slice(h.at, h.end)}
                    </mark>,
                  );
                  at = h.end;
                }
                parts.push(l.line.slice(at));
                return (
                  <Fragment key={li}>
                    {li > 0 && '\n'}
                    {parts}
                  </Fragment>
                );
              })}
              {'​'}
            </div>
            {done && (
              <textarea
                value={text}
                onChange={(e) => setEdited(e.target.value.slice(0, TEXT_MAX))}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                aria-label={tr('Type some text to test')}
                placeholder={tr('Type some text to test')}
                className={cx(TEXTBOX, 'absolute inset-0 h-full resize-none overflow-hidden border-transparent bg-transparent text-transparent caret-fg outline-none focus:border-accent')}
              />
            )}
          </div>
          {result.long && <div className="mt-1 text-[12px] text-fg-3">{tr('Lines over {0} characters are not tested.').replace('{0}', fmtNum(lineMax))}</div>}
          {grouped.length > 0 && (
            <div className="mt-2.5 space-y-1">
              {grouped.slice(0, 6).map((h, i) => (
                <div key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono text-[12px]">
                  <span className="font-medium text-fg">{h.text}</span>
                  {h.groups.map(([name, g]) => (
                    <span key={name} className="text-fg-3">
                      {name} <span className="text-fg-2">{g ?? '—'}</span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Section>
      )}
    </Card>
  );
}

// ---- keyboard shortcuts ----------------------------------------------------------------------------------------------------

const MAC_KEYS: Record<string, string> = {
  cmd: '⌘',
  command: '⌘',
  meta: '⌘',
  super: '⌘',
  option: '⌥',
  opt: '⌥',
  alt: '⌥',
  shift: '⇧',
  ctrl: '⌃',
  control: '⌃',
  enter: '↩',
  return: '↩',
  backspace: '⌫',
  delete: '⌫',
  esc: 'esc',
  escape: 'esc',
  tab: '⇥',
};
const ARROWS: Record<string, string> = {
  up: '↑',
  down: '↓',
  left: '←',
  right: '→',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
};
const KEY_NAMES: Record<string, string> = {
  '⌘': 'Command',
  '⌥': 'Option',
  '⇧': 'Shift',
  '⌃': 'Control',
  '↩': 'Return',
  '⌫': 'Delete',
  '⇥': 'Tab',
};

/** "Ctrl+K Ctrl+S" as its steps and each step's keys: [["Ctrl", "K"], ["Ctrl", "S"]]; Mac keys as their signs. */
function keySteps(combo: string, mac: boolean): string[][] {
  return combo
    .replace(/\s*\+\s*/g, '+')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((step) =>
      step.split(/\+(?=.)/).map((k) => {
        const low = k.toLowerCase();
        if (ARROWS[low]) return ARROWS[low];
        if (mac && MAC_KEYS[low]) return MAC_KEYS[low];
        return k.length === 1 ? k.toUpperCase() : k;
      }),
    );
}

function Keys({ combo, mac }: { combo: string; mac: boolean }) {
  const steps = keySteps(combo, mac);
  return (
    <span className="flex shrink-0 flex-wrap items-center justify-end gap-1">
      {steps.map((keys, s) => (
        <Fragment key={s}>
          {s > 0 && <span className="px-0.5 text-[11.5px] text-fg-3">{tr('then')}</span>}
          {keys.map((k, i) => (
            <kbd
              key={i}
              title={KEY_NAMES[k]}
              className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-[5px] border border-line-2 bg-bg-1 px-1.5 font-sans text-[11.5px] leading-none font-medium text-fg-2 shadow-[inset_0_-1.5px_0_var(--line-2)]"
            >
              {k}
            </kbd>
          ))}
        </Fragment>
      ))}
    </span>
  );
}

const onMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(`${navigator.platform} ${navigator.userAgent}`);

function Shortcuts({ data }: { data: Data }) {
  const groups = (arr(data.groups).length ? arr(data.groups) : [{ name: '', keys: data.keys ?? data.shortcuts }])
    .filter(isObj)
    .map((g) => ({
      name: str(g.name ?? g.title),
      keys: arr(g.keys ?? g.shortcuts ?? g.items)
        .filter(isObj)
        .map((k) => ({
          keys: str(k.keys ?? k.key ?? k.shortcut),
          mac: str(k.mac),
          action: textOf(k, 'action', 'does', 'description', 'name'),
        }))
        .filter((k) => k.keys || k.action),
    }))
    .filter((g) => g.keys.length);
  const both = groups.some((g) => g.keys.some((k) => k.mac));
  const [os, setOs] = useKept<'mac' | 'win' | null>('os', null);
  const mac = both && (os ?? (onMac() ? 'mac' : 'win')) === 'mac';
  const [q, setQ] = useState('');
  const total = groups.reduce((n, g) => n + g.keys.length, 0);
  const t = q.trim().toLowerCase();
  const shown = t
    ? groups
        .map((g) => ({
          ...g,
          keys: g.keys.filter((k) => `${k.action} ${k.keys} ${k.mac}`.toLowerCase().includes(t)),
        }))
        .filter((g) => g.keys.length)
    : groups;
  return (
    <Card>
      <Head
        title={data.title || data.app}
        sub={data.title ? data.app : undefined}
        aside={
          both ? (
            <Seg
              size="sm"
              options={[
                { value: 'win', label: tr('Windows') },
                { value: 'mac', label: tr('Mac') },
              ]}
              value={mac ? 'mac' : 'win'}
              onChange={(v) => setOs(v)}
            />
          ) : undefined
        }
      />
      {total > 12 && (
        <label className="relative mb-3 block">
          <Search size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Filter')} className="h-8 w-full rounded-lg border border-line bg-bg-1 pr-2 pl-8 text-[13px] outline-none focus:border-accent @md:w-60" />
        </label>
      )}
      <div className="gap-x-8 @2xl:columns-2">
        {shown.map((g, gi) => (
          <Section key={gi} title={g.name || undefined} className="mb-4 break-inside-avoid last:mb-0">
            {g.keys.map((k, i) => (
              <div key={i} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line/60 py-1.5 last:border-b-0">
                {/* A long action keeps a line to itself, with the keys under it, rather than being squeezed beside them. */}
                <span className="min-w-0 grow basis-40 text-[13.5px]">{k.action}</span>
                <span className="ml-auto">
                  <Keys combo={(mac && k.mac) || k.keys} mac={mac} />
                </span>
              </div>
            ))}
          </Section>
        ))}
      </div>
      {t && !shown.length && <div className="py-4 text-center text-[13px] text-fg-3">{tr('No shortcut matches that.')}</div>}
    </Card>
  );
}

// ---- repositories --------------------------------------------------------------------------------------------------------

/** The colours code hosts give languages (a language's own colour). */
const LANG_COLOR: Record<string, string> = {
  typescript: '#3178c6',
  javascript: '#f1e05a',
  python: '#3572a5',
  go: '#00add8',
  rust: '#dea584',
  ruby: '#701516',
  java: '#b07219',
  kotlin: '#a97bff',
  swift: '#f05138',
  c: '#555555',
  'c++': '#f34b7d',
  'c#': '#178600',
  php: '#4f5d95',
  shell: '#89e051',
  html: '#e34c26',
  css: '#663399',
  dart: '#00b4ab',
  elixir: '#6e4a7e',
  haskell: '#5e5086',
  lua: '#000080',
  scala: '#c22d40',
  zig: '#ec915c',
  vue: '#41b883',
  svelte: '#ff3e00',
  'jupyter notebook': '#da5b0b',
  julia: '#a270ba',
  r: '#198ce7',
  nix: '#7e7eff',
  astro: '#ff5a03',
  ocaml: '#ef7a08',
  perl: '#0298c3',
  clojure: '#db5855',
  erlang: '#b83998',
  'objective-c': '#438eff',
  powershell: '#012456',
  dockerfile: '#384d54',
  hcl: '#844fba',
  solidity: '#aa6746',
  elm: '#60b5cc',
  gleam: '#ffaff3',
  nim: '#ffc200',
  fortran: '#4d41b1',
  matlab: '#e16737',
};

function RepoCard({ r, done }: { r: Data; done: boolean }) {
  const url = str(r.url ?? r.html_url);
  const full = str(r.name ?? r.full_name) || url.replace(/^https?:\/\/(www\.)?[^/]+\//i, '');
  const cut = full.lastIndexOf('/');
  const owner = cut > 0 ? full.slice(0, cut) : '';
  const name = cut > 0 ? full.slice(cut + 1) : full;
  const lang = str(r.language);
  const topics = words(r.topics);
  const stars = num(r.stars ?? r.stargazers_count);
  const forks = num(r.forks ?? r.forks_count);
  const meta: ReactNode[] = [];
  if (lang)
    meta.push(
      <span key="l" className="inline-flex items-center gap-1.5">
        <span
          className="h-2.5 w-2.5 rounded-full ring-1 ring-line-2"
          style={{
            background: LANG_COLOR[lang.toLowerCase()] ?? 'var(--fg-3)',
          }}
          aria-hidden
        />
        {lang}
      </span>,
    );
  if (forks !== null)
    meta.push(
      <span key="f" className="inline-flex items-center gap-1 tabular-nums" title={tr('Forks')}>
        <GitFork size={12} />
        {compact(forks)}
      </span>,
    );
  if (str(r.license))
    meta.push(
      <span key="c" className="inline-flex items-center gap-1">
        <Scale size={12} />
        {str(r.license)}
      </span>,
    );
  if (str(r.updated)) meta.push(<span key="u">{tr('Updated {0}').replace('{0}', fmtDate(r.updated))}</span>);
  const title = (
    <>
      {owner && <span className="font-normal opacity-75">{owner}/</span>}
      <span className="font-semibold">{name}</span>
    </>
  );
  return (
    <Card className="flex min-w-0 flex-col">
      <div className="flex min-w-0 items-start gap-2">
        <BookMarked size={15} className="mt-[3px] shrink-0 text-fg-3" />
        <div className="min-w-0 flex-1 text-[15px] leading-snug">
          <NameLink url={url} className="break-words">
            {title}
          </NameLink>
        </div>
        {stars !== null && (
          <span className="inline-flex shrink-0 items-center gap-1 pt-px text-[12.5px] font-medium text-fg-2 tabular-nums" title={tr('Stars')}>
            <Star size={13} className="text-[#e8a317]" fill="currentColor" strokeWidth={0} />
            {compact(stars)}
          </span>
        )}
      </div>
      {str(r.description) && <Md text={r.description} className="mt-1.5 text-[13.5px] text-fg-2" />}
      {topics.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {topics.slice(0, 8).map((t, i) => (
            <Chip key={i} tone="accent">
              {t}
            </Chip>
          ))}
        </div>
      )}
      <div className="mt-auto">
        {meta.length > 0 && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-3 text-[12px] text-fg-3">{meta}</div>}
        {str(r.install) && (
          <div className="mt-3">
            <CommandLine cmd={str(r.install)} done={done} />
          </div>
        )}
      </div>
    </Card>
  );
}

function Repos({ data, done }: { data: Data; done: boolean }) {
  const repos = arr(data.repos ?? data.repositories ?? data.items)
    .map((r) => (isObj(r) ? r : { name: str(r) }))
    .filter((r) => str(r.name ?? r.full_name) || str(r.url));
  return (
    <div>
      {str(data.title) && <h3 className="aui-h3 mb-2.5 px-0.5">{str(data.title)}</h3>}
      <div className="grid gap-3 @2xl:grid-cols-2">
        {repos.map((r, i) => (
          <RepoCard key={i} r={r} done={done} />
        ))}
      </div>
    </div>
  );
}

// ---- logs: reading the lines --------------------------------------------------------------------------------------------

type Level = 'debug' | 'info' | 'warn' | 'error' | 'fatal';
const LEVELS: Level[] = ['debug', 'info', 'warn', 'error', 'fatal'];

interface Entry {
  time: string;
  level: Level | null;
  source: string;
  message: string;
  /** The entry as it was printed (its lines), for copying. */
  raw: string;
}

/** A level from the words logs use for one ("WARNING", "err", "E", pino's 50); null when it is none. */
function levelOf(v: unknown): Level | null {
  if (typeof v === 'number') return v >= 60 ? 'fatal' : v >= 50 ? 'error' : v >= 40 ? 'warn' : v >= 30 ? 'info' : 'debug';
  const s = str(v).trim().toLowerCase();
  if (/^(trace|trc|debug|dbg|verbose|vrb|fine|finer|finest|d|t|v)$/.test(s)) return 'debug';
  if (/^(info|inf|information|informational|notice|i|n)$/.test(s)) return 'info';
  if (/^(warn|warning|wrn|w)$/.test(s)) return 'warn';
  if (/^(error|err|e|severe|crit|critical)$/.test(s)) return 'error';
  if (/^(fatal|ftl|f|panic|emerg|emergency|alert)$/.test(s)) return 'fatal';
  return null;
}

/** A time at the start of a line: ISO (2026-11-07T14:02:11.204Z, 2026-11-07 14:02:11,123), a clock (14:02:11), syslog's (Nov  7 14:02:11), nginx's ([07/Nov/2026:14:02:11 +0000]). */
const TIME_AT_START = /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?|\d{2}:\d{2}:\d{2}(?:[.,]\d+)?|[A-Z][a-z]{2} [ \d]\d \d{2}:\d{2}:\d{2}|\d{2}\/[A-Z][a-z]{2}\/\d{4}:\d{2}:\d{2}:\d{2}(?: [+-]\d{4})?)\]?[\s|–-]*/;
const LEVEL_AT_START = /^[[(<]?(TRACE|DEBUG|DBG|INFO|INF|NOTICE|WARN(?:ING)?|WRN|ERROR|ERR|CRIT(?:ICAL)?|SEVERE|FATAL|FTL|PANIC|EMERG)[\])>]?(?:[:\s|–-]+|$)/i;
/** A level word in capitals a little further in ("app.db - WARNING - …", "[main] ERROR …"). */
const LEVEL_NEAR_START = /^.{0,48}?(?:^|[\s|[\]:-])(TRACE|DEBUG|INFO|NOTICE|WARN(?:ING)?|ERROR|CRIT(?:ICAL)?|FATAL|PANIC)(?=[\s|\]:-]|$)/;
const SOURCE_AT_START = /^\[([\w.\-/:@]{1,40})\]:?\s+/;
/** A line that goes on from the one before: indented, a stack frame, "Caused by…". */
const GOES_ON = /^(\s+\S|at\s|Caused by[: ]|\.\.\. \d+ more)/;

function entryOfJson(o: Data, raw: string): Entry | null {
  const message = str(o.msg ?? o.message ?? o.text);
  if (!message) return null;
  const t = o.time ?? o.ts ?? o.timestamp ?? o['@timestamp'] ?? o.date;
  const time = typeof t === 'number' && Number.isFinite(t) ? new Date(t > 1e12 ? t : t * 1000).toISOString() : str(t);
  return { time, level: levelOf(o.level ?? o.severity ?? o.lvl ?? o.levelname), source: str(o.name ?? o.logger ?? o.module ?? o.component), message, raw };
}

/** Lines as printed, read as entries: each one's time, level and source taken from its start; lines that go on from one joined to it. */
function readLines(text: string): Entry[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  // Lines all indented alike (pasted from somewhere) are taken back to the margin first.
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0].length));
  const out: Entry[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const raw = Number.isFinite(indent) ? line.slice(indent) : line;
    const prev = out[out.length - 1];
    const tail = !!prev && /^Traceback /.test(prev.message) && /^[\w.]+(Error|Exception|Exit|Interrupt|Warning)\b/.test(raw);
    if (prev && (tail || GOES_ON.test(raw)) && !TIME_AT_START.test(raw.trim())) {
      prev.message += `\n${raw}`;
      prev.raw += `\n${raw}`;
      continue;
    }
    if (/^\s*\{/.test(raw))
      try {
        const o = JSON.parse(raw);
        const e = isObj(o) ? entryOfJson(o, raw) : null;
        if (e) {
          out.push(e);
          continue;
        }
      } catch {}
    let rest = raw;
    let time = '';
    const tm = TIME_AT_START.exec(rest);
    if (tm) {
      time = tm[1];
      rest = rest.slice(tm[0].length);
    }
    let level: Level | null = null;
    const lm = LEVEL_AT_START.exec(rest);
    if (lm) {
      level = levelOf(lm[1]);
      rest = rest.slice(lm[0].length);
    } else {
      const kv = /\b(?:level|lvl|severity)=["']?(\w+)/i.exec(rest) ?? /"(?:level|severity)"\s*:\s*"(\w+)"/i.exec(rest) ?? LEVEL_NEAR_START.exec(rest);
      if (kv) level = levelOf(kv[1]);
    }
    let source = '';
    const sm = SOURCE_AT_START.exec(rest);
    if (sm) {
      source = sm[1];
      rest = rest.slice(sm[0].length);
      // "[main] ERROR …": the level after the source.
      const after = LEVEL_AT_START.exec(rest);
      if (after && (!level || level === levelOf(after[1]))) {
        level = levelOf(after[1]);
        rest = rest.slice(after[0].length);
      }
    }
    if (!level && /^([\w.$]*(Error|Exception)\b|Traceback|panic:|Uncaught|Unhandled)/.test(rest)) level = 'error';
    out.push({ time, level, source, message: rest, raw });
  }
  return out;
}

/** The entries of a log as agents give it: lines as printed, or objects of their own. */
function entriesOf(v: unknown): Entry[] {
  if (typeof v === 'string') return readLines(v);
  return arr(v).flatMap((x): Entry[] => {
    if (!isObj(x)) return str(x) ? readLines(str(x)) : [];
    const message = str(x.message ?? x.msg ?? x.text);
    const time = str(x.time ?? x.ts ?? x.timestamp);
    const level = levelOf(x.level ?? x.severity);
    const source = str(x.source ?? x.logger ?? x.name);
    return message || time ? [{ time, level, source, message, raw: [time, level ? level.toUpperCase() : '', source ? `[${source}]` : '', message].filter(Boolean).join(' ') }] : [];
  });
}

// ---- cron: reading an expression, and when it runs ------------------------------------------------------------------------

type CronName = 'second' | 'minute' | 'hour' | 'day' | 'month' | 'weekday' | 'year';

interface CronField {
  name: CronName;
  text: string;
  values: number[];
  /** Written from a star (*, *\/15): with the other day field, the days are those both allow. */
  star: boolean;
  /** Every how many, for "*\/15". */
  step: number | null;
  ok: boolean;
}

const CRON_RANGE: Record<CronName, [number, number]> = { second: [0, 59], minute: [0, 59], hour: [0, 23], day: [1, 31], month: [1, 12], weekday: [0, 7], year: [1970, 2199] };
const CRON_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const CRON_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const CRON_MACROS: Record<string, string> = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };

function cronField(name: CronName, text: string): CronField {
  const [lo, hi] = CRON_RANGE[name];
  const top = name === 'weekday' ? 6 : hi;
  const val = (s: string): number => {
    const t = s.toLowerCase();
    if (name === 'month' && CRON_MONTHS.includes(t)) return CRON_MONTHS.indexOf(t) + 1;
    if (name === 'weekday' && CRON_DAYS.includes(t)) return CRON_DAYS.indexOf(t);
    return /^\d+$/.test(t) ? Number(t) : NaN;
  };
  const set = new Set<number>();
  const parts = text.split(',');
  let ok = text.length > 0;
  let step: number | null = null;
  for (const part of parts) {
    const m = /^(\*|\?|[a-z0-9]+(?:-[a-z0-9]+)?)(?:\/(\d+))?$/i.exec(part);
    if (!m) {
      ok = false;
      continue;
    }
    const by = m[2] ? Number(m[2]) : 1;
    if (m[2] && parts.length === 1) step = by;
    const [a, b] = m[1] === '*' || m[1] === '?' ? [lo, top] : m[1].includes('-') ? m[1].split('-').map(val) : [val(m[1]), m[2] ? top : val(m[1])];
    if (!Number.isFinite(a) || !Number.isFinite(b) || by < 1 || a < lo || b > hi || a > b) {
      ok = false;
      continue;
    }
    for (let v = a; v <= b; v += by) set.add(name === 'weekday' && v === 7 ? 0 : v);
  }
  return { name, text, values: [...set].sort((x, y) => x - y), star: /^[*?]/.test(text), step, ok: ok && set.size > 0 };
}

/** An expression read: its fields (5; 6 with seconds first; 7 with a year), or what is wrong with it ("*" for its count of fields). */
function parseCron(expr: string): { fields: CronField[]; reboot: boolean; bad: string } {
  const t = expr.trim().replace(/\s+/g, ' ');
  if (/^@reboot$/i.test(t)) return { fields: [], reboot: true, bad: '' };
  const parts = (CRON_MACROS[t.toLowerCase()] ?? t).split(' ').filter(Boolean);
  const names: CronName[] | null =
    parts.length === 5 ? ['minute', 'hour', 'day', 'month', 'weekday'] : parts.length === 6 ? ['second', 'minute', 'hour', 'day', 'month', 'weekday'] : parts.length === 7 ? ['second', 'minute', 'hour', 'day', 'month', 'weekday', 'year'] : null;
  if (!names) return { fields: [], reboot: false, bad: t ? '*' : '' };
  const fields = parts.map((p, i) => cronField(names[i], p));
  return { fields, reboot: false, bad: fields.find((f) => !f.ok)?.text ?? '' };
}

/** A time zone's clock (the device's own for ''); null for a zone this browser does not know. */
function zoneClock(tz: string): Intl.DateTimeFormat | null {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  } catch {
    return null;
  }
}

/** The wall clock in a zone at a moment: [year, month, day, hour, minute, second]. */
function wallAt(f: Intl.DateTimeFormat, t: number): number[] {
  const x = Object.fromEntries(f.formatToParts(new Date(t)).map((p) => [p.type, p.value]));
  return [Number(x.year), Number(x.month), Number(x.day), Number(x.hour) % 24, Number(x.minute), Number(x.second)];
}

/** The moment a wall-clock time in a zone is (a second try settles the day the clocks change). */
function momentOf(f: Intl.DateTimeFormat, w: number[]): number {
  const wall = Date.UTC(w[0], w[1] - 1, w[2], w[3], w[4], w[5]);
  const offset = (t: number) => {
    const v = wallAt(f, t);
    return Date.UTC(v[0], v[1] - 1, v[2], v[3], v[4], v[5]) - t;
  };
  return wall - offset(wall - offset(wall));
}

/** The next `count` runs after `from`, worked out on the zone's clock (as cron does), up to eight years ahead. */
function nextRuns(fields: CronField[], f: Intl.DateTimeFormat, from: number, count: number): number[] {
  const by: Partial<Record<CronName, CronField>> = Object.fromEntries(fields.map((x) => [x.name, x]));
  const secs = by.second?.values ?? [0];
  const mins = by.minute?.values ?? [0];
  const hours = by.hour?.values ?? [0];
  const days = new Set(by.day?.values ?? []);
  const wdays = new Set(by.weekday?.values ?? []);
  const months = new Set(by.month?.values ?? []);
  const years = by.year && !by.year.star ? by.year.values : null;
  // As cron reads the two day fields: either may match, unless one is written from a star (then both must).
  const both = (by.day?.star ?? true) || (by.weekday?.star ?? true);
  const now = wallAt(f, from);
  const out: number[] = [];
  for (let k = 0; k < 366 * 8 && out.length < count; k++) {
    const d = new Date(Date.UTC(now[0], now[1] - 1, now[2] + k));
    const [Y, M, D, W] = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCDay()];
    if (years && !years.includes(Y)) {
      if (Y > years[years.length - 1]) break;
      continue;
    }
    if (!months.has(M) || !(both ? days.has(D) && wdays.has(W) : days.has(D) || wdays.has(W))) continue;
    for (const h of hours) {
      if (k === 0 && h < now[3]) continue;
      for (const mi of mins) {
        if (k === 0 && h === now[3] && mi < now[4]) continue;
        for (const s of secs) {
          if (k === 0 && h === now[3] && mi === now[4] && s <= now[5]) continue;
          const at = momentOf(f, [Y, M, D, h, mi, s]);
          if (at <= from || (out.length > 0 && at <= out[out.length - 1])) continue;
          out.push(at);
          if (out.length >= count) return out;
        }
      }
    }
  }
  return out;
}

const appLang = () => LOCALE ?? (typeof navigator !== 'undefined' ? navigator.language : 'en');
const two = (n: number) => String(n).padStart(2, '0');

function clockText(h: number, m: number): string {
  try {
    return new Intl.DateTimeFormat(appLang(), { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h, m)));
  } catch {
    return `${two(h)}:${two(m)}`;
  }
}
function hourText(h: number): string {
  try {
    return new Intl.DateTimeFormat(appLang(), { hour: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h)));
  } catch {
    return two(h);
  }
}
/** A weekday's name (0 Sunday … 6 Saturday; 7 Sunday too). */
function weekdayText(d: number): string {
  try {
    return new Intl.DateTimeFormat(appLang(), { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + (d % 7))));
  } catch {
    return CRON_DAYS[d % 7];
  }
}
function monthText(m: number): string {
  try {
    return new Intl.DateTimeFormat(appLang(), { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, m - 1, 1)));
  } catch {
    return CRON_MONTHS[m - 1];
  }
}
function listText(items: string[]): string {
  try {
    return new Intl.ListFormat(appLang(), { style: 'long', type: 'conjunction' }).format(items);
  } catch {
    return items.join(', ');
  }
}

/** Values as runs: [1, 2, 3, 4, 5] → "1 to 5", [0, 15, 30, 45] → "0, 15, 30 and 45" (each value named by `name`). */
function rangesText(values: number[], name: (v: number) => string): string {
  const groups: string[] = [];
  for (let i = 0; i < values.length; ) {
    let j = i;
    while (j + 1 < values.length && values[j + 1] === values[j] + 1) j++;
    if (j - i >= 2) groups.push(tr('{0} to {1}').replace('{0}', name(values[i])).replace('{1}', name(values[j])));
    else for (let k = i; k <= j; k++) groups.push(name(values[k]));
    i = j + 1;
  }
  return listText(groups);
}

/** Weekdays in the order a week is read: Sunday last when Saturday is there too (a weekend). */
const weekOrder = (values: number[]) => (values.includes(0) && values.includes(6) ? [...values.filter((v) => v), 7] : values);

const FULL: Partial<Record<CronName, number>> = { second: 60, minute: 60, hour: 24, day: 31, month: 12, weekday: 7 };
const isAll = (f: CronField) => (f.name === 'year' ? f.star : f.values.length === FULL[f.name]);

/** What one field means, in words. */
function fieldMeaning(f: CronField): string {
  const every = f.star && f.step ? f.step : null;
  switch (f.name) {
    case 'second':
      return isAll(f) ? tr('every second') : every ? tr('every {0} seconds').replace('{0}', String(every)) : rangesText(f.values, String);
    case 'minute':
      return isAll(f) ? tr('every minute') : every ? tr('every {0} minutes').replace('{0}', String(every)) : rangesText(f.values, (v) => `:${two(v)}`);
    case 'hour':
      return isAll(f) ? tr('every hour') : every ? tr('every {0} hours').replace('{0}', String(every)) : rangesText(f.values, hourText);
    case 'day':
      return isAll(f) ? tr('every day of the month') : every ? tr('every {0} days').replace('{0}', String(every)) : rangesText(f.values, String);
    case 'month':
      return isAll(f) ? tr('every month') : rangesText(f.values, monthText);
    case 'weekday':
      return isAll(f) ? tr('every day of the week') : rangesText(weekOrder(f.values), weekdayText);
    default:
      return isAll(f) ? tr('every year') : rangesText(f.values, String);
  }
}

/** The whole schedule in words: "At 2:30 AM, on Monday to Friday". */
function describeCron(fields: CronField[]): string {
  const by: Partial<Record<CronName, CronField>> = Object.fromEntries(fields.map((x) => [x.name, x]));
  const { second: sec, minute: min, hour, day, month, weekday: wday, year } = by;
  if (!min || !hour || !day || !month || !wday) return '';
  const phrases: string[] = [];
  const secZero = !sec || (sec.values.length === 1 && sec.values[0] === 0);
  if (sec && !secZero) phrases.push(isAll(sec) || (sec.star && sec.step) ? fieldMeaning(sec) : (sec.values.length === 1 ? tr('at second {0}') : tr('at seconds {0}')).replace('{0}', rangesText(sec.values, String)));
  const allMin = isAll(min);
  const allHour = isAll(hour);
  if (!allMin && !allHour && secZero && min.values.length * hour.values.length <= 6) {
    phrases.push(tr('at {0}').replace('{0}', listText(hour.values.flatMap((h) => min.values.map((m) => clockText(h, m))))));
  } else {
    if (allMin && allHour && !secZero) {
      // "Every 30 seconds" says it all.
    } else if (allMin || (min.star && min.step)) phrases.push(fieldMeaning(min));
    else if (allHour && min.values.length === 1) phrases.push(min.values[0] === 0 ? tr('every hour, on the hour') : tr('at {0} minutes past every hour').replace('{0}', String(min.values[0])));
    else phrases.push((min.values.length === 1 ? tr('at minute {0}') : tr('at minutes {0}')).replace('{0}', rangesText(min.values, String)));
    const run = hour.values.every((h, i) => !i || h === hour.values[i - 1] + 1);
    if (!allHour)
      phrases.push(
        hour.star && hour.step
          ? fieldMeaning(hour)
          : run && hour.values.length > 1
            ? tr('between {0} and {1}').replace('{0}', clockText(hour.values[0], 0)).replace('{1}', clockText(hour.values[hour.values.length - 1], 59))
            : (hour.values.length === 1 ? tr('during the {0} hour') : tr('during the {0} hours')).replace('{0}', listText(hour.values.map(hourText))),
      );
  }
  const days = day.star && day.step ? fieldMeaning(day) : (day.values.length === 1 ? tr('on day {0} of the month') : tr('on days {0} of the month')).replace('{0}', rangesText(day.values, String));
  const wdays = tr('on {0}').replace('{0}', rangesText(weekOrder(wday.values), weekdayText));
  if (!isAll(day) && !isAll(wday)) phrases.push(day.star || wday.star ? `${days}, ${wdays}` : tr('{0}, or {1}').replace('{0}', days).replace('{1}', wdays));
  else if (!isAll(wday)) phrases.push(wdays);
  else if (!isAll(day)) phrases.push(days);
  if (!isAll(month)) phrases.push(tr('in {0}').replace('{0}', rangesText(month.values, monthText)));
  if (year && !isAll(year)) phrases.push(tr('in {0}').replace('{0}', rangesText(year.values, String)));
  const s = phrases.join(', ');
  return s.charAt(0).toLocaleUpperCase(appLang()) + s.slice(1);
}

// ---- logs: the view -----------------------------------------------------------------------------------------------------

const LEVEL_LABEL: Record<Level, () => string> = { debug: () => tr('Debug'), info: () => tr('Info'), warn: () => tr('Warnings'), error: () => tr('Errors'), fatal: () => tr('Fatal') };
const LEVEL_TONE: Record<Level, Tone> = { debug: 'neutral', info: 'info', warn: 'warn', error: 'bad', fatal: 'bad' };
const LEVEL_TEXT: Record<Level, string> = { debug: 'text-fg-3', info: 'text-info', warn: 'text-warn', error: 'text-err', fatal: 'text-err' };
const LEVEL_ROW: Record<Level, string> = { debug: 'border-transparent', info: 'border-transparent', warn: 'border-warn bg-warn/[0.07]', error: 'border-err bg-err/[0.07]', fatal: 'border-err bg-err/[0.14]' };
const LOG_MAX = 3000;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function Logs({ data, done }: { data: Data; done: boolean }) {
  const all = useMemo(() => entriesOf(data.lines ?? data.log ?? data.logs ?? data.text ?? data.items), [data.lines, data.log, data.logs, data.text, data.items]);
  const entries = all.slice(0, LOG_MAX);
  const marks = words(data.highlight ?? data.highlights).filter((w) => w.trim().length > 1);
  const [kept, setHidden] = useKept<Level[]>('hide', []);
  const hidden = Array.isArray(kept) ? kept : [];
  const [wrap, setWrap] = useKept<boolean>('wrap', true);
  const [q, setQ] = useState('');
  const query = useDeferredValue(q.trim());
  const counts = Object.fromEntries(LEVELS.map((l) => [l, entries.filter((e) => e.level === l).length])) as Record<Level, number>;
  const levels = LEVELS.filter((l) => counts[l] > 0);
  // ISO times of one day show as their time alone, the day once above them.
  const isoDay = (t: string) => /^(\d{4}-\d{2}-\d{2})[T ]/.exec(t)?.[1] ?? '';
  const days = new Set(entries.map((e) => isoDay(e.time)).filter(Boolean));
  const oneDay = days.size === 1 && entries.every((e) => !e.time || isoDay(e.time)) ? [...days][0] : '';
  const timeShown = (t: string) => (oneDay && isoDay(t) === oneDay ? t.slice(11).replace(/Z$/, '') : t);
  const shown = entries.filter((e) => (!e.level || !hidden.includes(e.level)) && (!query || `${e.source} ${e.message}`.toLowerCase().includes(query.toLowerCase())));
  const anyTime = entries.some((e) => e.time);
  const anyLevel = entries.some((e) => e.level);
  const terms = [...new Set([query, ...marks].filter(Boolean))];
  const re = terms.length ? new RegExp(`(${terms.map(escapeRe).join('|')})`, 'gi') : null;
  const marked = (text: string): ReactNode =>
    re
      ? text.split(re).map((part, k) =>
          k % 2 ? (
            <mark key={k} className={cx('rounded-[3px] px-px text-fg', query && part.toLowerCase() === query.toLowerCase() ? 'bg-warn/35' : 'bg-accent-soft font-semibold')}>
              {part}
            </mark>
          ) : (
            part
          ),
        )
      : text;
  const errors = entries.filter((e) => e.level === 'error' || e.level === 'fatal');
  const sub = [str(data.source ?? data.host ?? data.file), oneDay ? fmtDate(oneDay, 'medium') : ''].filter(Boolean).join(' · ');
  return (
    <Card>
      <Head title={data.title} sub={sub} aside={done && shown.length > 0 ? <Copy text={() => shown.map((e) => e.raw).join('\n')} label={tr('Copy the lines')} /> : undefined} />
      {done && entries.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          {levels.map((l) => {
            const on = !hidden.includes(l);
            return (
              <button
                key={l}
                type="button"
                aria-pressed={on}
                onClick={() => setHidden(hidden.includes(l) ? hidden.filter((x) => x !== l) : [...hidden, l])}
                className={cx('inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium transition-colors', on ? TONE[LEVEL_TONE[l]] : 'bg-bg-2 text-fg-3 line-through opacity-70')}
              >
                {LEVEL_LABEL[l]()}
                <span className="tabular-nums opacity-80">{fmtNum(counts[l])}</span>
              </button>
            );
          })}
          <label className="relative ml-auto min-w-[150px] flex-1 @md:max-w-[220px] @md:flex-none">
            <Search size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search the lines')} aria-label={tr('Search the lines')} className="h-7 w-full rounded-lg border border-line bg-bg-1 pr-2 pl-8 text-[12.5px] outline-none focus:border-accent" />
          </label>
          <button
            type="button"
            aria-pressed={wrap}
            onClick={() => setWrap((w) => !w)}
            title={tr('Wrap long lines')}
            aria-label={tr('Wrap long lines')}
            className={cx('grid h-7 w-7 place-items-center rounded-lg border transition-colors', wrap ? 'border-accent/40 bg-accent-soft text-accent' : 'border-line text-fg-3 hover:text-fg')}
          >
            <WrapText size={14} />
          </button>
        </div>
      )}
      {entries.length > 0 && (
        <div className="max-h-[460px] overflow-auto rounded-lg border border-line bg-code-bg py-1 font-mono text-[12px] leading-[1.6]">
          <div className={cx(!wrap && 'w-max min-w-full')}>
            {shown.map((e, k) => (
              <div key={k} className={cx('flex gap-x-2.5 border-l-2 py-px pr-3 pl-2', wrap && 'flex-wrap @sm:flex-nowrap', e.level ? LEVEL_ROW[e.level] : 'border-transparent')}>
                {anyTime && <span className="shrink-0 whitespace-pre text-fg-3 tabular-nums">{timeShown(e.time) || ' '}</span>}
                {anyLevel && <span className={cx('w-[42px] shrink-0 text-[10.5px] leading-[19px] font-bold', e.level ? LEVEL_TEXT[e.level] : '')}>{e.level ? (e.level === 'warn' ? 'WARN' : e.level.toUpperCase()) : ''}</span>}
                {/* Wrapped on a narrow card the message goes under the time and level, not squeezed beside them. */}
                <span className={cx('min-w-0 flex-1 text-fg', wrap ? 'basis-full break-words whitespace-pre-wrap [overflow-wrap:anywhere] @sm:basis-0' : 'whitespace-pre')}>
                  {e.source && <span className="text-fg-3">[{marked(e.source)}] </span>}
                  {marked(e.message)}
                </span>
              </div>
            ))}
            {!shown.length && <div className="px-3 py-2 font-sans text-[12.5px] text-fg-3">{tr('No line matches.')}</div>}
          </div>
        </div>
      )}
      {(shown.length < entries.length || all.length > entries.length) && (
        <div className="mt-1.5 text-[12px] text-fg-3 tabular-nums">
          {tr('{0} of {1} lines').replace('{0}', fmtNum(shown.length)).replace('{1}', fmtNum(all.length))}
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
      {done && errors.length > 0 && (
        <div className="mt-3">
          <Ask text={`${tr('What went wrong in these logs?')}\n${errors
            .slice(0, 5)
            .map((e) => e.raw.split('\n')[0].slice(0, 300))
            .join('\n')}`}>
            {tr('Ask about the errors')}
          </Ask>
        </div>
      )}
    </Card>
  );
}

// ---- cron: the view ---------------------------------------------------------------------------------------------------------

const CRON_LABEL: Record<CronName, () => string> = { second: () => tr('Second'), minute: () => tr('Minute'), hour: () => tr('Hour'), day: () => tr('Day'), month: () => tr('Month'), weekday: () => tr('Weekday'), year: () => tr('Year') };

/** A zone's name and its offset now ("America/Chicago · GMT-6"). */
function zoneText(tz: string, at: number): string {
  try {
    const off = new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, timeZoneName: 'shortOffset' }).formatToParts(new Date(at)).find((p) => p.type === 'timeZoneName')?.value ?? '';
    return [tz || Intl.DateTimeFormat().resolvedOptions().timeZone, off].filter(Boolean).join(' · ');
  } catch {
    return tz;
  }
}

/** A run's date and time on a zone's clock. */
function runText(t: number, tz: string, seconds: boolean, withYear: boolean): string {
  try {
    return new Intl.DateTimeFormat(appLang(), { timeZone: tz || undefined, weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), hour: 'numeric', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) }).format(new Date(t));
  } catch {
    return new Date(t).toISOString();
  }
}

/** A run on this device's clock: its time, and its weekday when that is not the day it is on the zone's clock. */
function localTime(t: number, tz: string, seconds: boolean): string {
  try {
    const day = (zone?: string) => new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short' }).format(new Date(t));
    const sameDay = day(tz || undefined) === day();
    return new Intl.DateTimeFormat(appLang(), { ...(sameDay ? {} : { weekday: 'short' }), hour: 'numeric', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) }).format(new Date(t));
  } catch {
    return '';
  }
}

/** How far off a moment is: "in 3 hours", "in 2 days". */
function inTime(t: number, now: number): string {
  const s = (t - now) / 1000;
  try {
    const f = new Intl.RelativeTimeFormat(appLang(), { numeric: 'auto' });
    if (s < 90) return f.format(Math.max(1, Math.round(s)), 'second');
    if (s < 90 * 60) return f.format(Math.round(s / 60), 'minute');
    if (s < 36 * 3600) return f.format(Math.round(s / 3600), 'hour');
    return f.format(Math.round(s / 86400), 'day');
  } catch {
    return '';
  }
}

function CronUi({ data, done }: { data: Data; done: boolean }) {
  const given = str(data.expression ?? data.cron ?? data.schedule ?? data.expr).trim();
  const [typed, setTyped] = useState<string | null>(null);
  const expr = typed ?? given;
  const edited = typed !== null && typed.trim() !== given;
  const tz = str(data.tz ?? data.timezone ?? data.zone).trim();
  const zoned = useMemo(() => zoneClock(tz), [tz]);
  const clock = useMemo(() => zoned ?? zoneClock(''), [zoned]);
  const parsed = useMemo(() => parseCron(expr), [expr]);
  const count = Math.min(50, Math.max(1, Math.round(num(data.next ?? data.count) ?? 5)));
  const [extra, setExtra] = useState(0);
  const now = useNow(30_000);
  const runs = useMemo(() => (clock && !parsed.bad && parsed.fields.length ? nextRuns(parsed.fields, clock, now, count + extra) : []), [clock, parsed, now, count, extra]);
  const [hover, setHover] = useState<number | null>(null);
  const explain = arr(data.explain ?? data.fields)
    .map((e) => (isObj(e) ? e : { meaning: str(e) }))
    .map((e) => ({ field: str(e.field ?? e.part ?? e.value), meaning: e.meaning ?? e.text ?? e.description }));
  // The agent's words for each field, while the expression is the agent's: in order when there is one for each, else by the field's text.
  const used = new Set<number>();
  const theirs = (i: number, f: CronField): unknown => {
    if (edited || !explain.length) return null;
    if (explain.length === parsed.fields.length) return explain[i].meaning;
    const k = explain.findIndex((e, j) => !used.has(j) && e.field === f.text);
    if (k < 0) return null;
    used.add(k);
    return explain[k].meaning;
  };
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const elsewhere = !!zoned && !!tz && tz !== deviceZone;
  const seconds = parsed.fields.some((f) => f.name === 'second' && !(f.values.length === 1 && f.values[0] === 0));
  const thisYear = new Date(now).getFullYear();
  const macro = /^@\w+$/.test(expr.trim()) ? expr.trim() : '';
  const command = str(data.command ?? data.cmd ?? data.run);
  const line = `${expr.trim()}${command ? ` ${command}` : ''}`;
  const problem = !expr.trim() ? '' : parsed.bad === '*' ? tr('A cron expression has 5 fields: minute, hour, day, month and weekday (6 with seconds first).') : parsed.bad ? tr('This part is not valid: {0}').replace('{0}', parsed.bad) : '';
  return (
    <Card>
      <Head title={data.title} />
      {expr.trim() && (
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          {parsed.fields.length > 0 && !parsed.bad ? (
            <div className="flex flex-wrap items-end gap-1.5">
              {macro && <span className="mr-1 self-center font-mono text-[15px] font-semibold text-fg-2">{macro} =</span>}
              {parsed.fields.map((f, i) => (
                <div
                  key={i}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
                  onPointerLeave={() => setHover(null)}
                  className={cx('flex min-w-[46px] flex-col items-center rounded-lg px-2 pt-1 pb-0.5 transition-colors', hover === i ? 'bg-accent-soft' : 'bg-bg-1')}
                >
                  <span className="font-mono text-[19px] leading-tight font-semibold text-fg">{f.text}</span>
                  <span className="text-[10.5px] text-fg-3">{CRON_LABEL[f.name]()}</span>
                </div>
              ))}
            </div>
          ) : (
            <span className="font-mono text-[19px] font-semibold text-fg">{expr}</span>
          )}
          {(tz || parsed.fields.length > 0) && <Chip className="mt-1">{zoned || !tz ? zoneText(tz, now) : tz}</Chip>}
        </div>
      )}
      {done && tz && !zoned && <div className="mt-2 text-[12.5px] text-warn">{tr('This time zone is not known here: the times below are on your own clock.')}</div>}
      {parsed.reboot ? (
        <div className="mt-3 text-[15.5px] leading-snug font-semibold">{tr('Each time the computer starts')}</div>
      ) : (
        parsed.fields.length > 0 && !parsed.bad && <div className="mt-3 text-[15.5px] leading-snug font-semibold">{describeCron(parsed.fields)}</div>
      )}
      {done && problem && (
        <div className="mt-2 flex items-start gap-2 rounded-lg bg-err/10 px-3 py-2 text-[13px] text-err">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" />
          <span className="min-w-0">{problem}</span>
        </div>
      )}
      {parsed.fields.length > 0 && !parsed.bad && (
        <div className="mt-3 divide-y divide-line/70 rounded-xl border border-line">
          {parsed.fields.map((f, i) => {
            const said = theirs(i, f);
            return (
              <div
                key={i}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(i)}
                onPointerLeave={() => setHover(null)}
                className={cx('grid grid-cols-[minmax(52px,auto)_minmax(0,1fr)] gap-x-3 px-3 py-1.5 text-[13px] transition-colors @md:grid-cols-[72px_88px_minmax(0,1fr)]', hover === i && 'bg-accent-soft')}
              >
                <span className="font-mono font-semibold text-fg">{f.text}</span>
                <span className="text-fg-3">{CRON_LABEL[f.name]()}</span>
                <span className="col-span-2 min-w-0 text-fg-2 @md:col-span-1">{str(said) ? <Md text={said} inline /> : fieldMeaning(f).replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase(appLang()))}</span>
              </div>
            );
          })}
        </div>
      )}
      {parsed.fields.length > 0 && !parsed.bad && clock && (
        <Section title={tr('Next runs')} className="mt-4" aside={elsewhere ? <span className="text-[11.5px] text-fg-3">{tr('Your time: {0}').replace('{0}', zoneText('', now))}</span> : undefined}>
          {runs.length ? (
            <ol className="m-0 list-none p-0">
              {runs.map((t, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line/60 py-1.5 text-[13.5px] last:border-b-0">
                  <span className="font-medium text-fg tabular-nums">{runText(t, zoned ? tz : '', seconds, new Date(t).getFullYear() !== thisYear)}</span>
                  <span className="text-[12px] text-fg-3 tabular-nums">
                    {inTime(t, now)}
                    {elsewhere && ` · ${tr('{0} your time').replace('{0}', localTime(t, zoned ? tz : '', seconds))}`}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <div className="text-[13px] text-fg-3">{tr('It does not run in the next eight years.')}</div>
          )}
          {done && runs.length >= count + extra && count + extra < 50 && (
            <button type="button" onClick={() => setExtra((x) => Math.min(50 - count, x + 5))} className="mt-1 min-h-6 text-[12.5px] font-medium text-fg-3 transition-colors hover:text-fg">
              {tr('Show 5 more')}
            </button>
          )}
        </Section>
      )}
      {command && expr.trim() && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-code-bg py-1.5 pr-1.5 pl-3 font-mono text-[12.5px] leading-[1.6]">
          <span className="min-w-0 flex-1 break-words whitespace-pre-wrap text-fg [overflow-wrap:anywhere]">{line}</span>
          {done && <Copy text={line} label={tr('Copy the crontab line')} />}
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
      {done && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-3">
          <span className="text-[12.5px] text-fg-3">{tr('Try another expression')}</span>
          <input
            value={expr}
            onChange={(e) => setTyped(e.target.value.slice(0, 120))}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label={tr('Try another expression')}
            placeholder={tr('Try another expression')}
            className="h-8 min-w-[160px] flex-1 rounded-lg border border-line bg-bg-1 px-3 font-mono text-[13px] outline-none focus:border-accent"
          />
          {edited && (
            <button type="button" onClick={() => setTyped(null)} title={tr('Back to the one given')} aria-label={tr('Back to the one given')} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg">
              <RotateCcw size={14} />
            </button>
          )}
        </div>
      )}
    </Card>
  );
}

// ---- playground ---------------------------------------------------------------------------------------------------------

const PLAY_LANGS: Record<string, PlayLang> = { javascript: 'javascript', js: 'javascript', mjs: 'javascript', node: 'javascript', nodejs: 'javascript', python: 'python', py: 'python', python3: 'python', html: 'html', htm: 'html', web: 'html' };
const PLAY_NAMES: Record<PlayLang, string> = { javascript: 'JavaScript', python: 'Python', html: 'HTML' };
/** The frame its code runs in: its code comes with the first run. */
const PlayFrame = lazy(() => import('../play-frame'));

/** Text put in at the cursor as typing would (so undo keeps working), or by hand where the browser will not. */
function typeIn(el: HTMLTextAreaElement, text: string, onChange: (v: string) => void) {
  el.focus();
  if (document.execCommand('insertText', false, text)) return;
  el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
  onChange(el.value);
}

/** A code editor of a plain textarea: line numbers, Tab indents (Esc, then Tab, moves on), Enter keeps the indent, Ctrl or Cmd+Enter runs. */
function PlayEditor({ value, onChange, onRun, readOnly, label }: { value: string; onChange: (v: string) => void; onRun: () => void; readOnly: boolean; label: string }) {
  const free = useRef(false);
  const lines = useMemo(() => value.split('\n'), [value]);
  const wide = useMemo(() => lines.reduce((m, l) => Math.max(m, l.length), 0), [lines]);
  const numbers = useMemo(() => Array.from({ length: lines.length }, (_, i) => i + 1).join('\n'), [lines.length]);
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    const el = e.currentTarget;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      onRun();
      return;
    }
    if (e.key === 'Escape') {
      free.current = true;
      return;
    }
    const plain = !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === 'Tab' && plain && !free.current && !readOnly) {
      e.preventDefault();
      typeIn(el, '  ', onChange);
      return;
    }
    if (e.key === 'Enter' && plain && !readOnly) {
      const before = el.value.slice(0, el.selectionStart);
      const row = before.slice(before.lastIndexOf('\n') + 1);
      const indent = /^[ \t]*/.exec(row)![0] + (/[:{(\[]\s*$/.test(row) ? '  ' : '');
      if (indent) {
        e.preventDefault();
        typeIn(el, `\n${indent}`, onChange);
      }
    }
    if (e.key !== 'Tab' && e.key !== 'Shift') free.current = false;
  };
  return (
    <div className="flex max-h-[420px] overflow-auto rounded-lg border border-line bg-code-bg font-mono text-[12.5px] leading-[20px] focus-within:border-line-2">
      <div aria-hidden className="sticky left-0 z-[1] shrink-0 bg-code-bg py-2.5 pr-2 pl-3 text-right whitespace-pre text-fg-3 select-none">
        {numbers}
      </div>
      <textarea
        translate="no"
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKey}
        onBlur={() => (free.current = false)}
        aria-label={label}
        aria-keyshortcuts="Control+Enter Meta+Enter"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        wrap="off"
        rows={lines.length}
        style={{ height: lines.length * 20 + 20, minWidth: `calc(${wide + 2}ch + 1.5rem)` }}
        className="block min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-2.5 pr-3 pl-1 text-fg outline-none [tab-size:2] whitespace-pre"
      />
    </div>
  );
}

function Playground({ data, done }: { data: Data; done: boolean }) {
  const { offline } = useAui();
  const ask = useAsk();
  const code = Array.isArray(data.code) ? arr(data.code).map(str).join('\n') : str(data.code);
  const given = str(data.language ?? data.lang).trim().toLowerCase();
  const lang: PlayLang | null = PLAY_LANGS[given] ?? (given ? null : /^\s*</.test(code) ? 'html' : 'javascript');
  const [kept, setKept] = useKept<string | null>('code', null);
  const text = typeof kept === 'string' ? kept : code;
  const changed = text !== code;
  const python = lang === 'python';
  const runnable = !!lang && !!text.trim() && !(python && offline);
  const [ran, setRan] = useState<{ id: number; html: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const run = () => {
    if (!done || !lang || !runnable) return;
    const html = playgroundDoc(lang, text, {
      packages: words(data.packages),
      words: {
        loading: tr('Loading Python…'),
        packages: tr('Loading packages…'),
        running: tr('Running…'),
        none: tr('(no output)'),
        failed: tr('Python could not be loaded. It comes from the web, and this device may be offline.'),
        package: tr('The package {0} could not be loaded.'),
        cut: tr('(the rest of the output is not shown)'),
        stopped: tr('Stopped: it was still running after {0} seconds (a loop that never ends?)'),
      },
    });
    setRan((r) => ({ id: (r?.id ?? 0) + 1, html }));
  };
  // Run as soon as it is whole when asked to (a page runs unless told not to); once.
  const never = data.autorun === false || (typeof data.autorun === 'string' && /^(false|no|n)$/i.test(data.autorun.trim()));
  const auto = done && runnable && (lang === 'html' ? !never : yes(data.autorun));
  const started = useRef(false);
  useEffect(() => {
    if (auto && !started.current) {
      started.current = true;
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it is whole
  }, [auto]);
  const tasks = arr(data.tasks ?? data.try).map((t) => textOf(t)).filter(Boolean);
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform);
  const fence = text.includes('```') ? '````' : '```';
  return (
    <Card>
      <Head title={data.title} aside={(lang || given) && <Chip>{lang ? PLAY_NAMES[lang] : given}</Chip>} />
      <PlayEditor value={text} onChange={(v) => setKept(v === code ? null : v)} onRun={run} readOnly={!done} label={str(data.title) || tr('Code')} />
      {done && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {runnable && (
            <Btn primary icon={<Play size={13} />} onClick={run}>
              {tr('Run')}
            </Btn>
          )}
          {changed && (
            <Btn icon={<RotateCcw size={13} />} onClick={() => setKept(null)}>
              {tr('Reset')}
            </Btn>
          )}
          <Btn
            icon={<CopyMark done={copied} />}
            onClick={() => {
              void copyText(text);
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            }}
          >
            {copied ? tr('Copied') : tr('Copy')}
          </Btn>
          <Btn icon={<Send size={13} />} onClick={() => ask(`${tr('Here is my code:')}\n${fence}${lang ?? given}\n${text.replace(/\n+$/, '')}\n${fence}`, { send: true })}>
            {tr('Send my code')}
          </Btn>
          {runnable && <span className="ml-auto hidden text-[11.5px] text-fg-3 @lg:inline">{tr('{0}+Enter runs it').replace('{0}', mac ? '⌘' : 'Ctrl')}</span>}
        </div>
      )}
      {lang && text.trim() && (
        <Section title={tr('Output')} className="mt-3">
          <div className="overflow-hidden rounded-lg border border-line">
            {ran ? (
              <Suspense fallback={<div style={{ height: 56 }} />}>
                <PlayFrame key={ran.id} html={ran.html} title={tr('Output')} />
              </Suspense>
            ) : (
              <div className="px-3.5 py-3 text-[13px] text-fg-3">{python && offline ? tr('Python has to load from the web, so it is not available in this session.') : tr('Press Run to see the result here.')}</div>
            )}
          </div>
        </Section>
      )}
      {tasks.length > 0 && (
        <Section title={tr('Try this')} className="mt-3">
          <ol className="m-0 list-decimal space-y-1 pl-5 text-[13.5px] text-fg-2 marker:text-fg-3">
            {tasks.map((t, i) => (
              <li key={i}>
                <Md text={t} inline />
              </li>
            ))}
          </ol>
        </Section>
      )}
    </Card>
  );
}

// ---- code walkthrough and a program's run, step by step ---------------------------------------------------------------

/** "Step {0} of {1}": the words with their numbers in (replacing by function: a `$` in a title is not a pattern). */
const fill = (t: string, ...v: unknown[]) => t.replace(/\{(\d+)\}/g, (_, i) => String(v[Number(i)] ?? ''));

/** The lines of a piece of code as written: a trailing newline does not make a line of its own. */
function codeLines(code: unknown): string[] {
  const t = (Array.isArray(code) ? code.map((l) => str(l)).join('\n') : str(code)).replace(/\r\n?/g, '\n').replace(/\n$/, '');
  return t ? t.split('\n') : [];
}

/** "13-16", "13–16", "L13-L16", "9", "4-5, 12", 9, [9, 12], ["4-5", 12], { from, to } as ranges of line numbers. */
function parseRanges(v: unknown): [number, number][] {
  const out: [number, number][] = [];
  const add = (a: number, b: number) => {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return;
    a = Math.round(a);
    b = Math.round(b);
    out.push(a <= b ? [a, Math.min(b, a + 100_000)] : [b, Math.min(a, b + 100_000)]);
  };
  if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number' && v[1] > v[0]) {
    add(v[0], v[1]);
    return out;
  }
  for (const p of Array.isArray(v) ? v : [v]) {
    if (typeof p === 'number') add(p, p);
    else if (isObj(p)) {
      const a = num(p.from ?? p.start ?? p.line);
      if (a !== null) add(a, num(p.to ?? p.end) ?? a);
    } else
      for (const m of str(p).matchAll(/(\d+)(?:\s*(?:[-–—−~]|\.{2,3}|…|to\b|through\b|thru\b)\s*[Ll]?\s*(\d+))?/gi)) add(Number(m[1]), m[2] ? Number(m[2]) : Number(m[1]));
  }
  return out;
}

const rangeText = (rs: [number, number][]) => rs.map(([a, b]) => (a === b ? String(a) : `${a}–${b}`)).join(', ');

/** Keys: ← and → move between steps, unless the focus is in a field (a slider or a text box takes them itself). */
function stepKeys(go: (by: number) => void) {
  return (e: KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const el = e.target as HTMLElement;
    if (el.closest('input, textarea, select') || el.isContentEditable) return;
    e.preventDefault();
    go(e.key === 'ArrowRight' ? 1 : -1);
  };
}

/** The highlighted lines of some code, once they are ready: each with the line it was made from, so a line that did not change keeps its colours while more code arrives. */
function useHighlighted(lines: string[], lang: string, done: boolean): (n: number) => string | undefined {
  const [got, setGot] = useState<{ src: string[]; html: string[] } | null>(null);
  const code = lines.join('\n');
  useEffect(() => {
    if (!code || !lang) return;
    let live = true;
    const t = setTimeout(
      () => {
        highlightLines(code, lang)
          .then((html) => live && html && setGot({ src: code.split('\n'), html }))
          .catch(() => {});
      },
      done ? 0 : 200,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [code, lang, done]);
  return (n) => (got && got.src[n] === lines[n] ? got.html[n] : undefined);
}

/** One line's code, plain or highlighted (its own `shiki` element, so the dark theme's colours apply to its tokens only). */
function CodeText({ text, html }: { text: string; html?: string }) {
  return html !== undefined ? <span className="shiki block min-h-5" dangerouslySetInnerHTML={{ __html: html }} /> : <span className="shiki block min-h-5">{text}</span>;
}

/** Scrolls a code pane (only the pane, never the page) so lines `from` to `to` show, when they do not already; the first time without moving smoothly. */
function useReveal(pane: RefObject<HTMLElement | null>, from: number | null, to: number | null, dep: unknown) {
  const first = useRef(true);
  useEffect(() => {
    const el = pane.current;
    const was = first.current;
    first.current = false;
    if (!el || from === null) return;
    const a = el.querySelector<HTMLElement>(`[data-n="${from}"]`);
    const b = el.querySelector<HTMLElement>(`[data-n="${to ?? from}"]`) ?? a;
    if (!a || !b) return;
    const top = a.offsetTop;
    const bottom = Math.min(b.offsetTop + b.offsetHeight, top + el.clientHeight - 16);
    if (top >= el.scrollTop + 8 && bottom <= el.scrollTop + el.clientHeight - 8) return;
    const calm = was || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    el.scrollTo({ top: Math.max(0, top - Math.round(el.clientHeight / 4)), behavior: calm ? 'auto' : 'smooth' });
  }, [dep]); // eslint-disable-line react-hooks/exhaustive-deps
}

const CODE_FRAME = 'relative max-h-[480px] min-w-0 overflow-auto rounded-lg border border-line bg-code-bg py-2 font-mono text-[12.5px] leading-5 text-fg';

function Gutter({ n, digits }: { n: number; digits: number }) {
  return (
    <span aria-hidden className="shrink-0 pr-3 text-right text-fg-3 select-none" style={{ width: `${digits + 3.5}ch` }}>
      {n}
    </span>
  );
}

function Walkthrough({ data, done }: { data: Data; done: boolean }) {
  const file = str(data.file ?? data.filename ?? data.path ?? data.name);
  const lang = str(data.lang ?? data.language) || (file ? (langFromPath(file) ?? '') : '');
  const lines = useMemo(() => codeLines(data.code ?? data.source ?? data.content ?? data.text), [data.code, data.source, data.content, data.text]);
  const first = Math.round(num(data.firstLine ?? data.first_line ?? data.startLine ?? data.start_line ?? data.start) ?? 1);
  const steps = arr(data.steps ?? data.items ?? data.sections)
    .filter(isObj)
    .map((s) => {
      const ranges = parseRanges(s.lines ?? s.line ?? s.range ?? s.at);
      return { title: str(s.title ?? s.name ?? s.heading ?? s.label), ranges, range: rangeText(ranges), text: s.text ?? s.body ?? s.description ?? s.explanation ?? s.note ?? s.md };
    });
  const n = steps.length;
  const [pick, setPick] = useKept<number>('step', num(data.step) ?? 1);
  const at = Math.min(Math.max(0, Math.round(num(pick) ?? 1) - 1), Math.max(0, n - 1));
  const cur = steps[at];
  const html = useHighlighted(lines, lang, done);
  const pane = useRef<HTMLDivElement>(null);
  // The first step covering each line.
  const owner = useMemo(() => {
    const m = new Map<number, number>();
    steps.forEach((s, i) => {
      for (const [a, b] of s.ranges) for (let l = Math.max(a, first); l <= Math.min(b, first + lines.length - 1); l++) if (!m.has(l)) m.set(l, i);
    });
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(steps.map((s) => s.ranges)), first, lines.length]);
  const startOf = steps.map((s) => (s.ranges.length ? Math.min(...s.ranges.map((r) => r[0])) : null));
  const covered = (l: number) => !!cur && cur.ranges.some(([a, b]) => l >= a && l <= b);
  const lit = cur?.ranges.length ? cur.ranges : null;
  const from = lit ? Math.max(first, Math.min(...lit.map((r) => r[0]))) : null;
  useReveal(pane, from, lit ? Math.min(first + lines.length - 1, Math.max(...lit.map((r) => r[1]))) : null, at);
  const go = (by: number) => setPick(Math.min(n, Math.max(1, at + 1 + by)));
  const digits = String(first + Math.max(0, lines.length - 1)).length;
  const oneLine = !!cur && cur.ranges.length === 1 && cur.ranges[0][0] === cur.ranges[0][1];
  const askText = !cur
    ? ''
    : cur.range
      ? file
        ? fill(oneLine ? tr('About step {0}, “{1}” (line {2}) of {3}: ') : tr('About step {0}, “{1}” (lines {2}) of {3}: '), at + 1, cur.title, cur.range, file)
        : fill(oneLine ? tr('About step {0}, “{1}” (line {2}): ') : tr('About step {0}, “{1}” (lines {2}): '), at + 1, cur.title, cur.range)
      : fill(tr('About step {0}, “{1}”: '), at + 1, cur.title);
  return (
    <Card>
      <div tabIndex={-1} onKeyDown={stepKeys(go)} className="outline-none">
        <Head title={data.title} aside={(file || lang) && <Chip className="max-w-[12rem] font-mono">{file || lang}</Chip>} />
        {n > 0 && (
          <>
            <div className="mb-2 flex items-center gap-2">
              <span className="text-[13px] text-fg-3 tabular-nums" aria-live="polite">
                {fill(tr('Step {0} of {1}'), at + 1, n)}
              </span>
              <div className="ml-auto flex gap-1.5">
                <Btn icon={<ChevronLeft size={16} />} title={tr('Previous step')} disabled={at <= 0} onClick={() => go(-1)} />
                <Btn icon={<ChevronRight size={16} />} title={tr('Next step')} disabled={at >= n - 1} onClick={() => go(1)} />
              </div>
            </div>
            {n > 20 ? (
              <div aria-hidden className="mb-3 h-1 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-accent transition-[width] duration-150" style={{ width: `${((at + 1) / n) * 100}%` }} />
              </div>
            ) : (
              <div aria-hidden className="mb-3 grid gap-1" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
                {steps.map((_, i) => (
                  <i key={i} className="h-1 rounded-full transition-colors duration-150" style={{ background: i === at ? 'var(--accent)' : i < at ? 'color-mix(in srgb, var(--accent) 45%, transparent)' : 'var(--line)' }} />
                ))}
              </div>
            )}
          </>
        )}
        <div className="grid gap-3 @2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @2xl:items-start">
          <div ref={pane} className={CODE_FRAME}>
            <div className="w-max min-w-full">
              {lines.map((text, i) => {
                const l = first + i;
                const o = owner.get(l);
                const on = covered(l);
                const row = cx(
                  'flex w-full items-start pr-4 text-left whitespace-pre transition-[opacity,background-color] duration-150',
                  lit && !on && 'opacity-[.45]',
                  on && 'bg-[var(--accent-soft)] shadow-[inset_3px_0_0_var(--accent)]',
                );
                const inner = (
                  <>
                    <Gutter n={l} digits={digits} />
                    <CodeText text={text} html={html(i)} />
                  </>
                );
                return o === undefined ? (
                  <div key={i} data-n={l} className={row}>
                    {inner}
                  </div>
                ) : (
                  <button
                    key={i}
                    type="button"
                    data-n={l}
                    tabIndex={startOf[o] === l ? 0 : -1}
                    title={fill(tr('Go to step {0}'), o + 1)}
                    aria-current={on ? 'step' : undefined}
                    onClick={() => setPick(o + 1)}
                    className={cx(row, 'cursor-pointer hover:opacity-100 focus-visible:opacity-100')}
                  >
                    {inner}
                  </button>
                );
              })}
            </div>
          </div>
          {n > 0 && (
            <div className="min-w-0 overflow-hidden rounded-lg border border-line">
              <ol className="m-0 list-none divide-y divide-line p-0">
                {steps.map((s, i) => (
                  <li key={i}>
                    <button type="button" aria-current={i === at ? 'step' : undefined} aria-expanded={i === at} onClick={() => setPick(i + 1)} className="flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-bg-2">
                      <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[12px] font-semibold tabular-nums transition-colors duration-150', i === at ? 'border-accent bg-accent text-accent-fg' : 'border-line text-fg-3')}>{i + 1}</span>
                      <span className={cx('min-w-0 flex-1 text-[13.5px] leading-snug', i === at ? 'font-semibold text-fg' : 'font-medium text-fg-2')}>{s.title || fill(tr('Step {0}'), i + 1)}</span>
                      {s.range && <span className="shrink-0 font-mono text-[12px] text-fg-3">{s.range}</span>}
                    </button>
                    {i === at && str(s.text).trim() && <Md text={s.text} className="px-3 pb-3 pl-[46px] text-[13px] text-fg-2" />}
                  </li>
                ))}
              </ol>
              <div className="border-t border-line p-3">
                <Ask text={askText} className="w-full">
                  {tr('Ask about this step')}
                </Ask>
              </div>
            </div>
          )}
        </div>
      </div>
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

// ---- a program's run, step by step ------------------------------------------------------------------------------------

type Frame = { name: string; vars: [string, unknown][]; returns?: unknown; hasReturns: boolean };

function readFrames(v: unknown): Frame[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.filter(isObj).map((f) => {
    const vars = f.vars ?? f.variables ?? f.locals ?? f.env ?? f.values;
    const ret = f.returns ?? f.return ?? f.ret;
    return {
      name: str(f.name ?? f.fn ?? f.function ?? f.title) || tr('Global'),
      vars: Array.isArray(vars) ? vars.filter(isObj).map((x) => [str(x.name ?? x.key), x.value] as [string, unknown]) : isObj(vars) ? Object.entries(vars) : [],
      returns: ret,
      hasReturns: ret !== undefined,
    };
  });
}

const isSimple = (v: unknown) => v === null || ['number', 'boolean', 'string'].includes(typeof v);
const isShown = (v: unknown): v is { show: unknown } => isObj(v) && 'show' in v && (typeof v.show === 'string' || typeof v.show === 'number');
const same = (a: unknown, b: unknown) => {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return a === b;
  }
};

/** Short JSON text for what is too big to draw (cut with …). */
function brief(v: unknown, max = 64): string {
  let s: string;
  try {
    s = JSON.stringify(v) ?? String(v);
  } catch {
    s = String(v);
  }
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function Simple({ v }: { v: unknown }) {
  if (v === null || v === undefined) return <span className="text-fg-3">null</span>;
  if (typeof v === 'string') return <span className="break-all text-ok">{JSON.stringify(v)}</span>;
  return <span className="text-fg">{String(v)}</span>;
}

/** A value of a variable: simple ones as text, a short list as a row of cells, an object as a small list, `{ show }` as its text. */
function Val({ v, deep }: { v: unknown; deep?: boolean }) {
  if (isShown(v)) return <span className="break-words text-fg-2">{String(v.show)}</span>;
  if (isSimple(v) || v === undefined) return <Simple v={v} />;
  if (Array.isArray(v) && !deep && v.length > 0 && v.length <= 12 && v.every(isSimple))
    return (
      <span className="inline-flex max-w-full flex-wrap gap-1 align-middle">
        {v.map((x, i) => (
          <span key={i} className="grid h-6 min-w-7 place-items-center rounded-md border border-line bg-panel px-1.5 leading-none">
            <Simple v={x} />
          </span>
        ))}
      </span>
    );
  if (isObj(v) && !deep && Object.keys(v).length > 0) {
    const e = Object.entries(v);
    return (
      <span className="grid min-w-0 gap-0.5 border-l border-line pl-2">
        {e.slice(0, 12).map(([k, x]) => (
          <span key={k} className="flex min-w-0 items-baseline gap-1.5">
            <span className="shrink-0 text-fg-2">{k}</span>
            <span className="text-fg-3">:</span>
            <span className="min-w-0 break-words">
              <Val v={x} deep />
            </span>
          </span>
        ))}
        {e.length > 12 && <span className="text-fg-3">…</span>}
      </span>
    );
  }
  return <span className="break-all text-fg-2">{brief(v)}</span>;
}

/** The room a stack of frames needs, in pixels (an estimate: the most any step needs is kept free, so the controls below do not move). */
function framesHeight(f: Frame[]): number {
  return f.reduce((h, fr) => h + 8 + 34 + fr.vars.reduce((r, [, v]) => r + 28 + (isObj(v) && !isShown(v) ? Math.min(12, Object.keys(v).length) * 20 : 0), 0), 24);
}

function Trace({ data, done }: { data: Data; done: boolean }) {
  const lang = str(data.lang ?? data.language);
  const lines = useMemo(() => codeLines(data.code ?? data.source ?? data.program ?? data.text), [data.code, data.source, data.program, data.text]);
  const html = useHighlighted(lines, lang, done);
  const raw = arr(data.steps ?? data.trace ?? data.states).filter(isObj);
  const predict = isObj(data.predict) && str(data.predict.answer ?? data.predict.expected) ? data.predict : null;
  // What each step shows: its own frames, or the step before's; the output so far.
  const steps = useMemo(() => {
    let frames: Frame[] = [];
    let out = '';
    return raw.map((s) => {
      frames = readFrames(s.frames ?? s.stack) ?? frames;
      out += str(s.out ?? s.output ?? s.stdout);
      return { line: num(s.line ?? s.lineno ?? s.ln), note: s.note ?? s.text ?? s.explain ?? s.description, frames, out };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.steps, data.trace, data.states]);
  const n = steps.length;
  const [pick, setPick] = useKept<number>('step', num(data.step) ?? 1);
  const at = Math.min(Math.max(0, Math.round(num(pick) ?? 1) - 1), Math.max(0, n - 1));
  const cur = steps[at];
  const before = at > 0 ? steps[at - 1] : null;
  const [playing, setPlaying] = useState(false);
  const stop = () => setPlaying(false);
  const go = (by: number) => {
    stop();
    setPick(Math.min(n, Math.max(1, at + 1 + by)));
  };
  useEffect(() => {
    if (!playing) return;
    if (at >= n - 1) return setPlaying(false);
    const t = setTimeout(() => setPick(at + 2), 800);
    return () => clearTimeout(t);
  }, [playing, at, n, setPick]);
  const play = () => {
    if (playing) return stop();
    if (at >= n - 1) setPick(1);
    setPlaying(true);
  };
  const pane = useRef<HTMLDivElement>(null);
  useReveal(pane, cur?.line ?? null, cur?.line ?? null, at);
  const reserve = Math.min(340, Math.max(96, ...steps.map((s) => framesHeight(s.frames))));
  const outRows = Math.min(8, Math.max(1, (steps[n - 1]?.out.replace(/\n$/, '').split('\n').length ?? 1)));
  const digits = String(lines.length).length;
  const text = cur?.line ? (lines[cur.line - 1] ?? '').trim() : '';
  const askText = cur ? (text ? fill(tr('About step {0} of the run (line {1}: {2}): '), at + 1, cur.line, text) : fill(tr('About step {0} of the run (line {1}): '), at + 1, cur.line ?? '')) : '';
  // Predicting the output
  const [guess, setGuess] = useState('');
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const norm = (s: string) =>
    s
      .replace(/\r/g, '')
      .replace(/[ \t]+/g, ' ')
      .split('\n')
      .map((l) => l.trim())
      .join('\n')
      .trim();
  const check = () => guess.trim() && setVerdict(predict ? norm(guess) === norm(str(predict.answer ?? predict.expected)) : null);
  const frames = cur?.frames ?? [];
  return (
    <Card>
      <div tabIndex={-1} onKeyDown={stepKeys(go)} className="outline-none">
        <Head title={data.title} aside={lang && <Chip className="font-mono">{lang}</Chip>} />
        <div className="grid gap-3 @2xl:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
          <div ref={pane} className={CODE_FRAME}>
            <div className="w-max min-w-full">
              {lines.map((t, i) => {
                const l = i + 1;
                const on = cur?.line === l;
                return (
                  <div key={i} data-n={l} aria-current={on ? 'step' : undefined} className={cx('flex w-full items-start pr-4 whitespace-pre', on && 'bg-[var(--accent-soft)] shadow-[inset_3px_0_0_var(--accent)]')}>
                    <span aria-hidden className={cx('ml-2 w-3 shrink-0 pt-[5px] text-[10px] leading-[10px] select-none', on ? 'text-accent' : 'text-transparent')}>
                      ▶
                    </span>
                    <Gutter n={l} digits={digits} />
                    <CodeText text={t} html={html(i)} />
                  </div>
                );
              })}
            </div>
          </div>
          <div className="grid min-w-0 content-start gap-3">
            <div className="rounded-lg border border-line p-3">
              <Section title={tr('Frames')}>
                <div className="max-h-[340px] overflow-auto font-mono text-[12.5px]" style={{ minHeight: reserve }}>
                  {frames.length === 0 && <div className="py-1 font-sans text-[13px] text-fg-3">{tr('Nothing yet')}</div>}
                  <div className="grid gap-2">
                    {frames
                      .map((f, fi) => ({ f, fi }))
                      .reverse()
                      .map(({ f, fi }) => {
                        const was = before?.frames[fi];
                        const opened = !!before && was?.name !== f.name;
                        return (
                          <div key={`${fi}:${f.name}`} className="rounded-lg border border-line bg-bg-2 p-1.5 pb-2">
                            <div key={opened ? `new${at}` : 'old'} className={cx('flex items-baseline justify-between gap-2 rounded-md border-l-2 px-1.5 pb-1 font-semibold', opened ? 'aui-flash border-[var(--accent)]' : 'border-transparent')}>
                              <span className={cx('min-w-0 break-all', opened && 'text-accent')}>{f.name}</span>
                              {f.hasReturns && (
                                <span className="min-w-0 text-right font-normal">
                                  <span className="mr-1.5 font-sans text-[12px] text-fg-3">{tr('returns')}</span>
                                  <Val v={f.returns} deep />
                                </span>
                              )}
                            </div>
                            {f.vars.length === 0 && <div className="px-2 py-1 font-sans text-[12px] text-fg-3">{tr('No variables')}</div>}
                            {f.vars.map(([name, v]) => {
                              const changed = !!before && !(was?.name === f.name && was.vars.some(([k, x]) => k === name && same(x, v)));
                              return (
                                <div key={changed ? `${name}@${at}` : name} className={cx('flex min-h-7 items-start gap-2 rounded-r-md border-l-2 px-1.5 py-0.5 leading-6', changed ? 'aui-flash border-[var(--accent)]' : 'border-transparent')}>
                                  <span className="max-w-[50%] shrink-0 break-all text-fg-2">{name}</span>
                                  {/* A reference drawn as an arrow (items → nums) needs no equals sign before it. */}
                                  {!(isShown(v) && /^\s*(→|->)/.test(String(v.show))) && <span className="shrink-0 text-fg-3">=</span>}
                                  <span className="min-w-0 flex-1 break-words">
                                    <Val v={v} />
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                  </div>
                </div>
              </Section>
            </div>
            <div className="rounded-lg border border-line p-3">
              <Section title={tr('Output')}>
                {cur?.out ? (
                  <pre className="m-0 max-h-[168px] overflow-auto font-mono text-[12.5px] leading-[20px] break-words whitespace-pre-wrap text-fg" style={{ minHeight: outRows * 20 }}>
                    {cur.out}
                  </pre>
                ) : (
                  <div className="text-[13px] text-fg-3 italic" style={{ minHeight: outRows * 20 }}>
                    {tr('Nothing printed yet')}
                  </div>
                )}
              </Section>
            </div>
          </div>
        </div>
        {n > 0 && (
          <div className="mt-3 divide-y divide-line rounded-lg border border-line">
            <div className="flex min-h-[3.75rem] items-start gap-2.5 px-3.5 py-2.5">
              <span className="shrink-0 rounded-full border border-line px-2 font-mono text-[12px] leading-5 text-fg-3">{fill(tr('Line {0}'), cur.line ?? '–')}</span>
              {str(cur.note).trim() ? <Md text={cur.note} className="min-w-0 flex-1 text-[13.5px] text-fg" /> : <span className="flex-1" />}
            </div>
            {predict && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 px-3.5 py-2.5">
                <b className="text-[13px] font-semibold">{tr('Predict first:')}</b>
                <Md text={str(predict.question) || tr('What will it print?')} inline className="text-[13px] text-fg-2" />
                <input
                  value={guess}
                  onChange={(e) => {
                    setGuess(e.target.value);
                    setVerdict(null);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && check()}
                  aria-label={tr('Your prediction')}
                  inputMode="text"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="h-9 w-28 min-w-0 rounded-lg border border-line bg-code-bg px-2.5 font-mono text-[16px] text-fg outline-none placeholder:text-fg-3 focus:border-line-2"
                />
                <Btn onClick={check} disabled={!guess.trim()} className="h-9">
                  {tr('Check')}
                </Btn>
                <span role="status" className={cx('min-h-5 basis-full text-[13px] leading-5', verdict ? 'text-ok' : 'text-warn')}>
                  {verdict === null ? '' : verdict ? tr('Right. Step through to see why.') : tr('Not quite. Step through and watch how it gets there.')}
                </span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5">
              <div className="flex gap-1">
                <Btn icon={<ChevronsLeft size={16} />} title={tr('First step')} disabled={at <= 0} onClick={() => (stop(), setPick(1))} />
                <Btn icon={<ChevronLeft size={16} />} title={tr('Previous step')} disabled={at <= 0} onClick={() => go(-1)} />
                <Btn primary icon={playing ? <Pause size={15} /> : <Play size={15} />} title={playing ? tr('Pause') : tr('Play')} onClick={play} />
                <Btn icon={<ChevronRight size={16} />} title={tr('Next step')} disabled={at >= n - 1} onClick={() => go(1)} />
                <Btn icon={<ChevronsRight size={16} />} title={tr('Last step')} disabled={at >= n - 1} onClick={() => (stop(), setPick(n))} />
              </div>
              <input
                type="range"
                min={1}
                max={n}
                value={at + 1}
                onChange={(e) => (stop(), setPick(Number(e.target.value)))}
                aria-label={tr('Step')}
                className="h-8 min-w-28 flex-[1_1_9rem] accent-[var(--accent)]"
              />
              <span className="text-[13px] text-fg-3 tabular-nums" aria-live="polite">
                {fill(tr('Step {0} of {1}'), at + 1, n)}
              </span>
            </div>
            <div className="px-3.5 py-2.5">
              <Ask text={askText}>{tr('Ask about this step')}</Ask>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

export const CODE_UIS: Record<string, AnswerUiView> = {
  code: CodeTabs,
  commands: Commands,
  api: Api,
  error: ErrorUi,
  tests: Tests,
  json: JsonTree,
  regex: RegexUi,
  shortcuts: Shortcuts,
  repo: Repos,
  logs: Logs,
  cron: CronUi,
  playground: Playground,
  walkthrough: Walkthrough,
  trace: Trace,
  password: Password,
  changelog: Changelog,
  schema: Schema,
  'git-graph': GitGraph,
  timestamp: Timestamp,
  dependencies: Dependencies,
  'pull-requests': PullRequests,
};
