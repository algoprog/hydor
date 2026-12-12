// Chips for what a message links: a pull request or issue (its state's icon and colour, its title and number, and its
// checks), and another session of the app (its title, and whether it is at work). They sit in running text, small and
// inline; with nothing known of the link they draw what the message had, a plain link or the text as written.
import { memo, type ReactNode } from 'react';
import { CircleCheck, CircleDot, MessageSquare } from 'lucide-react';
import { chipParts, type LinkChip } from '@shared/link-chips';
import { CHECKS, STATE } from '../features/session/PullRequest';
import { activityOf, isWorking } from '../lib/activity';
import { useChip } from '../lib/chips';
import { goApp } from '../lib/nav';
import { machineBase } from '../lib/machine';
import { useSessions } from '../lib/store';
import { tr } from '../i18n/runtime';
import { cx } from './ui';

const CHIP = 'link-chip mx-px inline-flex max-w-[min(100%,30em)] items-baseline gap-1 rounded-md border border-line bg-bg-2/60 px-1.5 align-baseline text-[0.9em] leading-[1.45] no-underline transition-colors hover:border-line-2 hover:bg-bg-3 hover:text-fg';

/** The icon and colour of a chip's state, as the sidebar shows a session's pull request. */
function stateOf(c: LinkChip) {
  if (c.kind === 'pr') return STATE[c.state];
  return c.state === 'closed' ? { icon: CircleCheck, label: 'Closed', cls: 'text-codex' } : { icon: CircleDot, label: 'Open', cls: 'text-ok' };
}

const stateWord = (c: LinkChip) => tr(stateOf(c).label);

/** What a chip's tooltip says: its kind and state, its repository and number, its title and how its checks stand. */
function chipTip(c: LinkChip) {
  const kind = c.kind === 'pr' ? tr('Pull request') : tr('Issue report');
  return `${kind} · ${stateWord(c)} · ${c.repo}#${c.number}\n${c.title}${c.checks ? `\n${tr(CHECKS[c.checks].label)}` : ''}`;
}

/** The chip of a pull request or issue: it opens its page on its host. */
function PrChipView({ c }: { c: LinkChip }) {
  const st = stateOf(c);
  const Icon = st.icon;
  return (
    <a href={c.url} target="_blank" rel="noopener noreferrer" title={chipTip(c)} className={CHIP} data-chip={c.kind}>
      <Icon size={12} className={cx('shrink-0 translate-y-[2px] self-center', st.cls)} aria-label={stateWord(c)} />
      <span translate="no" className="min-w-0 truncate text-fg-2">
        {c.title}
      </span>
      <span translate="no" className="shrink-0 tabular-nums text-fg-3">
        #{c.number}
      </span>
      {c.checks && <span className={cx('h-1.5 w-1.5 shrink-0 translate-y-[-1px] self-center rounded-full', CHECKS[c.checks].cls)} role="img" aria-label={tr(CHECKS[c.checks].label)} />}
    </a>
  );
}

/**
 * A link to a pull request or issue, or a `#123` read against a session's repository. With only its address (or its
 * number) as words it becomes the chip; with `words` of the author's it keeps them, with the state's icon in front.
 * `fallback` is what the message had, shown while nothing is known and when the host did not answer.
 */
export function PrLink({ url, issueRef, session, words, offline, fallback }: { url?: string; issueRef?: string; session?: string; words?: ReactNode; offline?: boolean; fallback: ReactNode }) {
  const c = useChip({ url, ref: issueRef, session }, !offline);
  if (!c) return <>{fallback}</>;
  if (words === undefined) return <PrChipView c={c} />;
  const st = stateOf(c);
  const Icon = st.icon;
  return (
    <a href={c.url} target="_blank" rel="noopener noreferrer" title={chipTip(c)}>
      <Icon size={13} className={cx('mr-0.5 inline-block shrink-0 align-[-2px]', st.cls)} aria-label={stateWord(c)} />
      {words}
    </a>
  );
}

/** The chip of another session of the app: its title and a dot while it is at work; it opens it here. */
export const SessionChip = memo(function SessionChip({ sessionKey, fallback }: { sessionKey: string; fallback: ReactNode }) {
  const s = useSessions((x) => x.byKey[sessionKey]);
  if (!s) return <>{fallback}</>;
  const working = isWorking(activityOf(s));
  const path = `/s/${encodeURIComponent(sessionKey)}`;
  return (
    <a
      href={machineBase + path}
      title={`${tr('Session')} · ${working ? tr('At work') : tr('Idle')}\n${s.title}`}
      data-chip="session"
      className={CHIP}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        goApp(path);
      }}
    >
      <MessageSquare size={12} className="shrink-0 translate-y-[2px] self-center text-fg-3" aria-hidden />
      <span translate="no" className="min-w-0 truncate text-fg-2">
        {s.title || tr('Untitled session')}
      </span>
      {working && <span className="breathe h-1.5 w-1.5 shrink-0 translate-y-[-1px] self-center rounded-full bg-busy" role="img" aria-label={tr('At work')} />}
    </a>
  );
});

/**
 * Plain text (your own message, which is not Markdown) with the pull requests, issues and sessions it names as chips.
 * Text with none of them is returned as it is.
 */
export const ChipText = memo(function ChipText({ text, session, offline }: { text: string; session?: string; offline?: boolean }) {
  const parts = chipParts(text, location.origin + machineBase);
  if (parts.every((p) => !('url' in p || 'session' in p || 'ref' in p))) return <>{text}</>;
  return (
    <>
      {parts.map((p, i) =>
        'url' in p ? (
          <PrLink key={i} url={p.url} offline={offline} fallback={p.text} />
        ) : 'ref' in p ? (
          <PrLink key={i} issueRef={p.ref} session={session} offline={offline} fallback={p.text} />
        ) : 'session' in p ? (
          <SessionChip key={i} sessionKey={p.session} fallback={p.text} />
        ) : (
          p.text
        ),
      )}
    </>
  );
});
