// The app needs a Claude Code, Codex, Grok Build or Antigravity CLI account that is signed out, and nothing else could do the work: a card
// asks to sign in (again, unless that program was never signed in here) (SignInPrompt, above the toasts on every page; Not now hides it for an hour), and a session it
// stopped says so in its message box (SignInBanner), whatever Not now said; while that box is on screen the card stays away,
// so it never covers it. Both open the same sign-in (LoginDialog). When the
// maker asks for the account to be verified instead (Google's account check: need.verify), both link to its page, with Check
// again. A session that did not start for its account's sign-in offers the same dialog (SignInToStart). A Claude sign-in that is
// about to end by itself, or has, gets a card too, whether anything needs it or not (server/signin-ends.ts); Not now then hides it
// for a day.
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink, KeyRound, LogIn } from 'lucide-react';
import type { AccountAgent, SignInNeed } from '@shared/types';
import { ACCOUNT_AGENT_NAMES, OWN_ACCOUNT } from '@shared/account-agents';
import { endsText } from '@shared/signin-end';
import { del, post } from '../../lib/api';
import { go } from '../../lib/nav';
import { toast, toastError, useApp, useAppSettings, useSessions, useUI, useUsage } from '../../lib/store';
import { RefreshIcon } from '../../components/RefreshIcon';
import { Button, cx } from '../../components/ui';
import { LoginDialog } from '../settings/AccountSettings';
import { CLAUDE_ENDS, isReminder, needId, needQuery, useSignIn } from './signin';
import { useAccounts } from './useAccounts';

/** Signing in again for one need: the dialog to render, what opens it, and what follows a finished sign-in. */
export function useSignInAction(need: SignInNeed) {
  const [open, setOpen] = useState(false);
  const account = useApp((s) => (need.account ? s.boot?.accounts.find((a) => a.id === need.account) : undefined));
  const q = needQuery(need);
  const agent = need.agent;
  const name = need.name;
  // The server reads the account's status and clears the need when it is signed in; sessions it stopped carry on by
  // themselves. (The dialog itself says it is signed in.)
  const onDone = useCallback(() => {
    post<{ signedIn: boolean; needs: SignInNeed[] }>(`/api/accounts/sign-in/${agent}/check${q}`).then(
      (r) => {
        useSignIn.getState().set(r.needs);
        if (!r.signedIn) toastError(new Error(`${name} is not signed in yet`));
      },
      toastError,
    );
  }, [agent, q, name]);
  const onClose = useCallback(() => setOpen(false), []);
  // An added account that is gone (removed meanwhile) has nothing to sign in to: never the program's own sign-in instead.
  const node = need.account && !account ? null : <LoginDialog agent={agent} account={account} again={need.endsAt || need.ended ? need : undefined} open={open} onClose={onClose} onDone={onDone} />;
  return { start: () => setOpen(true), node };
}

const program = (n: SignInNeed) => ACCOUNT_AGENT_NAMES[n.agent];

/** What a maker's account check asks (the Usage page's card says Google's the same way). */
function VerifyText({ need }: { need: SignInNeed }) {
  if (need.agent === 'antigravity') return <>Google asks you to verify this account before Antigravity CLI works again.</>;
  return <>{`${program(need)} asks you to verify this account before it works again.`}</>;
}

/** The maker's page to verify the account on, and Check again (Antigravity CLI's usage reading, which also says whether it works now). */
function VerifyActions({ need }: { need: SignInNeed }) {
  const reading = useUsage((s) => s.reading);
  const read = useUsage((s) => s.readAntigravity);
  // A reading that works clears the prompt and, asked for here, continues the sessions it stopped.
  const again = () =>
    read(true, { continue: true }).then(() => {
      const u = useUsage.getState().antigravity;
      if (u?.verifyUrl) toast('Google still asks you to verify this account');
      else if (u?.error) toastError(new Error(u.error));
    }, toastError);
  return (
    <>
      <a href={need.verify} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-fg px-3 text-[13px] font-medium text-bg hover:opacity-90">
        <ExternalLink size={13} /> Verify your account
      </a>
      {need.agent === 'antigravity' && (
        <Button size="sm" variant="ghost" icon={<RefreshIcon size={14} busy={reading} />} onClick={again} disabled={reading}>
          Check again
        </Button>
      )}
    </>
  );
}

/** A sign-in that ended by itself: sessions carry on with another signed-in account until it is made again (Switch accounts at a limit). */
function Meanwhile({ need }: { need: SignInNeed }) {
  const on = useAppSettings((s) => s.autoSwitch);
  useEffect(() => void useAppSettings.getState().load(), []);
  const others = useAccounts(need.agent).some((a) => a.id !== (need.account ?? OWN_ACCOUNT) && a.u?.ok && !a.u.signedOut);
  return on && others ? <span>Until you sign in again, sessions use your other accounts.</span> : null;
}

/** Why it is asked: a sign-in that ends by itself, background work no other account could do, and the sessions it stopped. */
function Why({ need }: { need: SignInNeed }) {
  const byKey = useSessions((s) => s.byKey);
  const first = need.sessions[0] ? byKey[need.sessions[0]]?.title : undefined;
  const more = need.sessions.length - 1;
  return (
    <>
      {(need.endsAt || need.ended) && (
        <div className="mt-1 text-[12.5px] leading-snug text-fg-2">
          {need.endsAt ? <span className="text-fg">{endsText(need.endsAt)}</span> : null} {(need.endsAt || need.ended === 'limit') && <span>{CLAUDE_ENDS}</span>} {need.ended && isReminder(need) && <Meanwhile need={need} />}
        </div>
      )}
      {need.background && (
        <div className="mt-1 text-[12.5px] leading-snug text-fg-2">
          {need.task ? `Background work needs it (${need.task}), and no other account or Custom model could do it.` : 'Background work needs it (titles, memory and the helper model’s other jobs), and no other account or Custom model could do it.'}
        </div>
      )}
      {need.sessions.length > 0 && (
        <div className="mt-1 flex gap-1 text-[12.5px] leading-snug text-fg-2">
          {first ? (
            <>
              <span translate="no" className="min-w-0 truncate font-medium text-fg">
                {first}
              </span>
              {need.verify ? (
                <span className="shrink-0">{more > 0 ? `and ${more} more continue once you have.` : 'continues once you have.'}</span>
              ) : (
                <span className="shrink-0">{more > 0 ? `and ${more} more continue once you sign in.` : 'continues once you sign in.'}</span>
              )}
            </>
          ) : need.verify ? (
            <span>{need.sessions.length > 1 ? `${need.sessions.length} sessions continue once you have.` : 'A session continues once you have.'}</span>
          ) : (
            <span>{need.sessions.length > 1 ? `${need.sessions.length} sessions continue once you sign in.` : 'A session continues once you sign in.'}</span>
          )}
        </div>
      )}
    </>
  );
}

function Card({ need }: { need: SignInNeed }) {
  const { start, node } = useSignInAction(need);
  const notNow = () => {
    // Gone at once; the server's answer (with hiddenUntil) is what stays.
    const hiddenUntil = Date.now() + 3_600_000;
    const was = useSignIn.getState().needs;
    useSignIn.getState().set(was.map((n) => (needId(n) === needId(need) ? { ...n, hiddenUntil } : n)));
    del<{ needs: SignInNeed[] }>(`/api/accounts/sign-in/${need.agent}${needQuery(need)}`).then(
      (r) => useSignIn.getState().set(r.needs),
      (e) => (useSignIn.getState().set(was), toastError(e)),
    );
  };
  return (
    <div role="alert" className="anim-pop pointer-events-auto w-[min(92vw,360px)] rounded-2xl border border-warn/35 bg-elevated text-fg shadow-lg">
      <div className="rounded-2xl bg-warn/8 px-3.5 py-3 text-[13px]">
        <div className="flex gap-2.5">
          {need.verify ? <AlertTriangle size={15} className="mt-[3px] shrink-0 text-warn" /> : <KeyRound size={15} className="mt-[3px] shrink-0 text-warn" />}
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] leading-snug font-medium">{need.verify ? <VerifyText need={need} /> : need.endsAt ? `Sign in to ${program(need)} again soon` : need.first ? `Sign in to ${program(need)}` : `Sign in to ${program(need)} again`}</div>
            <div className="mt-0.5 flex gap-1 text-[12.5px] leading-snug text-fg-2">
              <span translate="no" className="min-w-0 truncate font-medium text-fg">
                {need.name}
              </span>
              {!need.verify && !need.endsAt && <span className="shrink-0">is signed out.</span>}
            </div>
            {need.email && need.email !== need.name && (
              <div translate="no" className="truncate text-[12.5px] leading-snug text-fg-2">
                {need.email}
              </div>
            )}
            <Why need={need} />
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {need.verify ? (
                <VerifyActions need={need} />
              ) : (
                <Button size="sm" variant="primary" icon={<LogIn size={14} />} onClick={start}>
                  {need.endsAt ? 'Sign in again' : 'Sign in'}
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={notNow}>
                Not now
              </Button>
            </div>
          </div>
        </div>
      </div>
      {node}
    </div>
  );
}

const MAX_CARDS = 2;

/**
 * The cards, newest first, at most two (then a link to the accounts). Mounted in the stack above the toasts, so they never
 * cover one: bottom right on a computer, the width of the screen above the message box on a phone. A dialog or a sheet opens
 * right there on a phone, the sign-in one of them asked for too, and so does the drawer: they stay away while one is open
 * (`signin-cards` in styles.css), and are kept, as the dialog is theirs.
 */
export function SignInPrompt() {
  const needs = useSignIn((s) => s.needs);
  const asking = useSignIn((s) => s.asking);
  const drawer = useUI((s) => s.drawerOpen);
  // Not now hides a card until its hour is up: it comes back by itself then.
  const [now, setNow] = useState(() => Date.now());
  const next = needs.reduce((m, n) => (n.hiddenUntil && n.hiddenUntil > now ? Math.min(m, n.hiddenUntil) : m), Infinity);
  useEffect(() => {
    if (next === Infinity) return;
    const t = setTimeout(() => setNow(Date.now()), Math.min(next - Date.now() + 500, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [next]);
  const shown = needs.filter((n) => (!n.hiddenUntil || n.hiddenUntil <= now) && !asking[needId(n)]).sort((a, b) => b.at - a.at);
  if (!shown.length) return null;
  const rest = shown.length - MAX_CARDS;
  return (
    <div className={cx('signin-cards contents', drawer && 'max-md:hidden')}>
      {shown.slice(0, MAX_CARDS).map((n) => (
        <Card key={needId(n)} need={n} />
      ))}
      {rest > 0 && (
        <button type="button" onClick={() => go('/settings?s=accounts')} className={cx('pointer-events-auto rounded-md px-1 text-[12.5px] font-medium text-accent hover:underline')}>
          {`+${rest} more`}
        </button>
      )}
    </div>
  );
}

/** In a session's message box: the account it runs on is signed out (or is to be verified), and the session continues once that is done. */
export function SignInBanner({ need, className }: { need: SignInNeed; className?: string }) {
  const id = needId(need);
  useEffect(() => useSignIn.getState().ask(id), [id]);
  return need.verify ? <VerifyBanner need={need} className={className} /> : <SignedOutBanner need={need} className={className} />;
}

function VerifyBanner({ need, className }: { need: SignInNeed; className?: string }) {
  return (
    <div className={cx('anim-expand flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border border-warn/30 bg-warn/8 px-4 py-2.5 text-[13.5px]', className)} role="status">
      <AlertTriangle size={15} className="shrink-0 text-warn" />
      <span className="min-w-[min(100%,15rem)] flex-1 leading-snug">
        <span className="block font-medium">
          <VerifyText need={need} />
        </span>
        <span className="block text-[12.5px] text-fg-2">This session continues once you have.</span>
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <VerifyActions need={need} />
      </span>
    </div>
  );
}

function SignedOutBanner({ need, className }: { need: SignInNeed; className?: string }) {
  const { start, node } = useSignInAction(need);
  return (
    <div className={cx('anim-expand flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border border-warn/30 bg-warn/8 px-4 py-2.5 text-[13.5px]', className)} role="status">
      <KeyRound size={15} className="shrink-0 text-warn" />
      <span className="min-w-[min(100%,15rem)] flex-1 leading-snug">
        <span className="block font-medium">
          <span translate="no">{need.name}</span> is signed out
        </span>
        {need.ended === 'limit' && <span className="block text-[12.5px] text-fg-2">{CLAUDE_ENDS}</span>}
        <span className="block text-[12.5px] text-fg-2">{need.first ? 'This session continues once you sign in.' : 'This session continues once you sign in again.'}</span>
      </span>
      <Button size="sm" variant="primary" icon={<LogIn size={14} />} onClick={start}>
        Sign in
      </Button>
      {node}
    </div>
  );
}

/**
 * On the page of a session that did not start because its agent's account is signed out (StartingSession): the sign-in,
 * opened by itself the first time (`ask`), and the start again once it is finished.
 */
export function SignInToStart({ agent, account: id, ask, onAsked, onDone }: { agent: AccountAgent; account?: string; ask: boolean; onAsked: () => void; onDone: () => void }) {
  const account = useApp((s) => (id ? s.boot?.accounts.find((a) => a.id === id) : undefined));
  const [open, setOpen] = useState(false);
  const onClose = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!ask) return;
    onAsked();
    setOpen(true);
  }, [ask, onAsked]);
  // An added account that is gone (removed meanwhile) has nothing to sign in to.
  if (id && !account) return null;
  const line = `${ACCOUNT_AGENT_NAMES[agent]} is not signed in. Sign in, and the session starts.`;
  return (
    <>
      <Button size="sm" variant="primary" icon={<LogIn size={14} />} onClick={() => setOpen(true)}>
        Sign in
      </Button>
      <LoginDialog agent={agent} account={account} note={line} open={open} onClose={onClose} onDone={onDone} />
    </>
  );
}
