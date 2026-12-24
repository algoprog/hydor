import { lazy, Suspense, useState } from 'react';
import { ClipboardList, ExternalLink, MessageCircleQuestion, ShieldAlert } from 'lucide-react';
import type { StepKind } from '@shared/app-manifest';
import { formDefaults } from '@shared/forms';
import type { Agent, ApprovalRequest } from '@shared/types';
import { api, enc } from '../../lib/api';
import { duration, money } from '../../lib/format';
import { goApp } from '../../lib/nav';
import { toastError } from '../../lib/store';
import { CodeBlock, Markdown } from '../../components/Markdown';
import { DiffView } from '../../components/DiffView';
import { Button, cx } from '../../components/ui';
import { AppIcon } from '../apps/AppIcon';
import { AppForm, formErrors, type FormFiles } from '../apps/Form';
import { AppKeys, emptyKeys, keysMissing, type KeyInput } from '../apps/AppKeys';
import { ICON, KIND_COLOR } from '../apps/stepKinds';
import { Elapsed } from './items';
import { allAnswered, answerOf, QuestionForm, type Picks } from './QuestionForm';
import { tr } from '../../i18n/runtime';
import { MemoryBuildCard } from './MemoryBuildCard';
import { WorktreeSetupCard } from './WorktreeSetup';
import { ChooseCard } from '../webapps/ChooseCard';
import { KindsCard } from '../webapps/KindsCard';
import { ApprovalFacts } from './ApprovalFacts';
import { RuleMark, RuleOfferBox } from '../rules/parts';
import { useQuietWork } from '../webapps/simple/quiet';
import { plainAsk, showsRawWork } from '../webapps/simple/plainAsk';
import { PlainAskView } from '../webapps/simple/PlainAskView';

function FileDetail({ detail }: { detail: string }) {
  // "path\n@@ … diff" blocks, possibly several, possibly led by a reason line.
  const blocks: { path: string; diff: string }[] = [];
  let lead = '';
  for (const line of detail.split('\n')) {
    if (line.startsWith('/') && !line.startsWith('//')) blocks.push({ path: line, diff: '' });
    else if (blocks.length) blocks[blocks.length - 1].diff += line + '\n';
    else lead += line + '\n';
  }
  return (
    <div className="space-y-2">
      {lead.trim() && <div className="text-[12.5px] text-fg-2">{lead.trim()}</div>}
      {blocks.map((b, i) => (
        <div key={i} className="overflow-hidden rounded-lg border border-line">
          <div className="truncate border-b border-line bg-bg-1 px-2.5 py-1 font-mono text-[11.5px] text-fg-2">{b.path}</div>
          <div className="max-h-[320px] overflow-auto">
            <DiffView diff={b.diff} />
          </div>
        </div>
      ))}
    </div>
  );
}

// A card about a signature (a pad to draw one an agent asked for, or where it would place one): the signatures feature's, loaded when one shows.
const SignatureApproval = lazy(() => import('../signatures/Cards').then((m) => ({ default: m.SignatureApproval })));

/** `base`: the machine the session is on, when it is not the one the page shows (the inbox lists them all). */
export function ApprovalCard(props: { a: ApprovalRequest; sessionKey: string; agent: Agent; id?: string; base?: string; onDone?: () => void }) {
  // Whether to build the project's memory first, and the build while the agent's first message waits for it.
  if (props.a.setup) return <WorktreeSetupCard a={props.a} sessionKey={props.sessionKey} id={props.id} base={props.base} onDone={props.onDone} />;
  if (props.a.memory) return <MemoryBuildCard a={props.a} sessionKey={props.sessionKey} id={props.id} base={props.base} onDone={props.onDone} />;
  if (props.a.kinds) return <KindsCard a={props.a} sessionKey={props.sessionKey} id={props.id} base={props.base} onDone={props.onDone} />;
  if (props.a.choose) return <ChooseCard a={props.a} sessionKey={props.sessionKey} id={props.id} base={props.base} onDone={props.onDone} />;
  if (props.a.signature)
    return (
      <Suspense fallback={null}>
        <SignatureApproval a={props.a} sessionKey={props.sessionKey} id={props.id} base={props.base} onDone={props.onDone} />
      </Suspense>
    );
  return <Card {...props} />;
}

/** At most this many of an app's steps show on the card that asks to run it. */
const STEPS_SHOWN = 6;

/** What an app does, as the card that asks to run it shows: its steps in order, each with its kind's icon, a few of them. */
function AppSteps({ steps, own }: { steps: { title: string; kind: string }[]; own: boolean }) {
  const shown = steps.slice(0, STEPS_SHOWN);
  const more = steps.length - shown.length;
  return (
    <div>
      <div className="mb-1 text-[11.5px] font-medium text-fg-3">What it does</div>
      <ol className="space-y-1">
        {shown.map((s, i) => {
          const Icon = ICON[s.kind as StepKind];
          return (
            <li key={i} className="flex items-center gap-2 text-[12.5px]">
              {Icon ? <Icon size={13} className="shrink-0" style={{ color: KIND_COLOR[s.kind as StepKind] }} /> : <span className="w-[13px] shrink-0" />}
              <span className="min-w-0 truncate" translate={own ? 'no' : undefined}>
                {s.title}
              </span>
            </li>
          );
        })}
      </ol>
      {more > 0 && <div className="mt-1 pl-[21px] text-[12px] text-fg-3">{tr(`and ${more} more`)}</div>}
    </div>
  );
}

function Card({ a, sessionKey, agent, id, base, onDone }: { a: ApprovalRequest; sessionKey: string; agent: Agent; id?: string; base?: string; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [denyOpen, setDenyOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [picks, setPicks] = useState<Picks>({});
  // A form an MCP server asks for: its fields, as a template's form shows them.
  const fields = a.form?.fields ?? [];
  const [values, setValues] = useState<Record<string, string>>(() => formDefaults(fields));
  const [files, setFiles] = useState<FormFiles>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const link = a.form?.url;
  // One of your apps an agent runs, asking for what the request left out: the card is the app's.
  const app = a.app;
  // Keys it needs that the vault lacks: saved there first, so they never go through the conversation.
  const keyStates = app?.secrets ?? [];
  const [keys, setKeys] = useState<KeyInput>(emptyKeys);
  const [keyErrors, setKeyErrors] = useState<Record<string, string>>({});

  const respond = async (decision: string) => {
    const run = decision === 'accept' || decision === 'always';
    if (run && (fields.length || keyStates.length)) {
      const wrong = formErrors(fields, values, files);
      setErrors(wrong);
      const lacking = keysMissing(keyStates, keys);
      setKeyErrors(Object.fromEntries(lacking.map((k) => [k.name, tr('Needed to run it')])));
      if (Object.keys(wrong).length || lacking.length) return;
    }
    // The page the server asks the user to open, opened by their own tap (a pop-up blocker allows it).
    if (run && link) window.open(link, '_blank', 'noopener,noreferrer');
    setBusy(true);
    try {
      const answers: Record<string, string> = {};
      if (a.kind === 'question') {
        for (const q of a.questions ?? []) answers[q.id] = answerOf(q, picks[q.id], agent === 'claude' ? ', ' : '\n');
      }
      if (app && run && keyStates.length) await api(`/api/apps/${enc(app.id)}/secrets`, { method: 'POST', base, body: { values: keys.values } });
      let form = fields.length && run ? values : undefined;
      // Files picked on the card are saved ahead of the answer, which gives where each went.
      const picked = Object.keys(files).filter((id) => fields.some((f) => f.id === id && f.type === 'file'));
      if (form && picked.length) {
        const up = await api<{ files: { path: string }[] }>('/api/uploads', { method: 'POST', base, body: { files: picked.map((id) => ({ name: files[id].name, data: files[id].data })) } });
        form = { ...form, ...Object.fromEntries(picked.map((id, i) => [id, up.files[i]?.path ?? ''])) };
      }
      await api(`/api/sessions/${enc(sessionKey)}/approvals/${enc(a.id)}`, {
        method: 'POST',
        base,
        body: {
          decision,
          message: !a.form && (decision === 'deny' || decision === 'decline') ? msg : undefined,
          answers,
          form,
        },
      });
      onDone?.();
    } catch (e) {
      toastError(e);
      setBusy(false);
    }
  };

  // A web app's conversation with Technical details off: a command or a change is asked about in one plain sentence.
  const quiet = useQuietWork(sessionKey);
  const plain = quiet && showsRawWork(a) ? plainAsk(a) : null;
  const [shown, setShown] = useState(false);
  const question = a.kind === 'question';
  const answeredAll = !question || allAnswered(a.questions ?? [], picks);
  // Declining a question or a form needs no word to the agent first.
  const plainDecline = question || !!a.form || !!app?.approve;

  // The command, change or input itself: shown on the card, or behind the plain card's button.
  const raw = (
    <>
      {/* In a box of its own, whose space to the buttons the block's missing margins do not take away. */}
      {a.detail && a.kind === 'command' && (
        <div>
          <CodeBlock code={a.detail} lang="bash" maxHeight={260} className={cx('!my-0', a.wrap && '[&_code]:!whitespace-pre-wrap', a.wrap && '[&_pre]:!whitespace-pre-wrap', a.wrap && '[&_pre]:break-words')} />
        </div>
      )}
      {a.detail && a.kind === 'file' && <FileDetail detail={a.detail} />}
      {a.detail && a.kind === 'plan' && (
        <div className="max-h-[420px] overflow-auto rounded-lg border border-line px-3 py-2">
          <Markdown text={a.detail} />
        </div>
      )}
      {/* The app's own cards (a change an agent asks to make, its form) say what they do in plain words. */}
      {a.detail && a.prose && <Markdown text={a.detail} className="!text-[13.5px] !leading-relaxed" />}
      {a.facts && a.facts.length > 0 && <ApprovalFacts facts={a.facts} raw={a.raw} />}
      {a.detail && a.form && !a.prose && <div className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{a.detail}</div>}
      {a.detail && !a.form && !a.prose && (a.kind === 'tool' || a.kind === 'permissions' || a.kind === 'other') && (
        <pre className="term-out max-h-64 overflow-auto rounded-lg border border-line px-3 py-2">{a.detail}</pre>
      )}
    </>
  );

  return (
    <div id={id} className="anim-pop my-2 overflow-hidden rounded-xl border border-warn/45 bg-panel shadow-[0_0_0_3px_color-mix(in_srgb,var(--warn)_10%,transparent)]">
      <div className="flex items-center gap-2 border-b border-line bg-warn/8 px-3 py-2">
        {app ? (
          <AppIcon icon={app.icon} color={app.color} size={22} />
        ) : question ? (
          <MessageCircleQuestion size={15} className="shrink-0 text-warn" />
        ) : a.form ? (
          <ClipboardList size={15} className="shrink-0 text-warn" />
        ) : (
          <ShieldAlert size={15} className="shrink-0 text-warn" />
        )}
        <div className="min-w-0 flex-1 truncate text-[13px] font-medium" translate={app && !app.id.startsWith('tpl:') ? 'no' : undefined}>
          {plain ? 'The agent asks first' : a.title}
        </div>
        <span className="shrink-0 text-[11px] text-fg-3">
          waiting <Elapsed since={a.createdAt} />
        </span>
      </div>
      <div className="space-y-3 px-3 py-3">
        {a.rule && <RuleMark rule={a.rule} />}
        {app?.approve && <p className="text-[13px] leading-snug font-medium">An agent wants to run this app for you.</p>}
        {app?.approve && app.about && (
          <p className="text-[13px] leading-snug text-fg-2" translate={app.id.startsWith('tpl:') ? undefined : 'no'}>
            {app.about}
          </p>
        )}
        {app?.approve && app.steps && app.steps.length > 0 && <AppSteps steps={app.steps} own={!app.id.startsWith('tpl:')} />}
        {app && (fields.length > 0 || keyStates.length > 0 || !app.approve) && (
          <p className="text-[13px] leading-snug text-fg-2">
            {fields.some((f) => f.required && !f.default)
              ? 'It needs a few details before it runs. Leave the optional ones empty if you don’t mind.'
              : keyStates.length
                ? 'It needs a key before it runs: it goes to your vault, not into the conversation.'
                : 'Add any details you like, or run it as it is.'}
          </p>
        )}
        {/* What the request said already, as the app's questions name it. */}
        {app && app.given.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
            <span className="text-fg-3">From your message:</span>
            {app.given.map((g) => (
              <span key={g.label} className="inline-flex max-w-full min-w-0 items-baseline gap-1 rounded-full bg-bg-2 px-2.5 py-0.5">
                <span className="shrink-0 text-fg-3" translate={app.id.startsWith('tpl:') ? undefined : 'no'}>
                  {g.label}
                </span>
                <span className="min-w-0 truncate" translate="no">
                  {g.value}
                </span>
              </span>
            ))}
          </div>
        )}
        {app?.approve && app.lastRun && (
          <div className="text-[12px] text-fg-3">
            {tr(`Last run: ${[duration(app.lastRun.ms), app.lastRun.usd != null ? money(app.lastRun.usd) : ''].filter(Boolean).join(' · ')}`)}
          </div>
        )}
        {app?.approve && app.link && (
          <button type="button" onClick={() => goApp(app.link!)} className="flex items-center gap-1 text-[12.5px] text-accent hover:underline">
            About this app
          </button>
        )}
        {plain ? (
          <PlainAskView ask={plain} open={shown} onToggle={() => setShown((x) => !x)}>
            <p translate="no" className="text-[12.5px] text-fg-3">{a.title}</p>
            {raw}
          </PlainAskView>
        ) : (
          raw
        )}
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-1.5 text-[13px] text-accent hover:underline">
            <ExternalLink size={13} className="shrink-0" />
            <span className="truncate">{link}</span>
          </a>
        )}
        {fields.length > 0 && (
          <AppForm
            fields={fields}
            values={values}
            files={files}
            onChange={(id, v) => {
              setValues((x) => ({ ...x, [id]: v }));
              setErrors((x) => (x[id] ? { ...x, [id]: '' } : x));
            }}
            onFile={(id, f) => {
              setFiles((x) => {
                const next = { ...x };
                if (f) next[id] = f;
                else delete next[id];
                return next;
              });
              setErrors((x) => (x[id] ? { ...x, [id]: '' } : x));
            }}
            errors={errors}
            disabled={busy}
          />
        )}
        {keyStates.length > 0 && <AppKeys keys={keyStates} input={keys} onChange={setKeys} errors={keyErrors} disabled={busy} own={!!app && !app.id.startsWith('tpl:')} className="border-t border-line pt-2.5" />}
        {question && <QuestionForm questions={a.questions ?? []} value={picks} onChange={setPicks} disabled={busy} onSubmit={() => answeredAll && !busy && respond('answer')} />}
        {denyOpen && (
          <textarea
            autoFocus
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            rows={2}
            placeholder="Optional: tell the agent what to do instead"
            className="w-full resize-none rounded-lg border border-line bg-bg-1 px-2.5 py-1.5 text-[13px] outline-none focus:border-accent/60"
          />
        )}
        <div className="flex flex-wrap items-center gap-2">
          {a.options.filter((o) => !plain || shown || !plain.standing(o)).map((o) => {
            const deny = o.id === 'deny' || o.id === 'decline';
            if (deny && !denyOpen && !plainDecline) {
              return (
                <Button key={o.id} size="sm" variant="ghost" disabled={busy} onClick={() => setDenyOpen(true)}>
                  {plain ? plain.label(o) : o.label}…
                </Button>
              );
            }
            return (
              <Button
                key={o.id}
                size="sm"
                variant={o.style === 'primary' ? 'primary' : deny ? (plainDecline ? 'ghost' : 'danger') : 'secondary'}
                disabled={busy || (o.id === 'answer' && !answeredAll)}
                onClick={() => respond(o.id)}
              >
                {app && o.id === 'accept' ? 'Run it' : app && o.id === 'always' ? 'Always run it' : app && o.id === 'decline' ? (app.approve ? 'Don’t run' : 'Not now') : plain ? plain.label(o) : o.label}
              </Button>
            );
          })}
        </div>
        {/* The same kind of step allowed again and again: an offer to let it go ahead from now on. */}
        {a.offer && !a.rule && <RuleOfferBox offer={a.offer} sessionKey={sessionKey} busy={busy} onAllow={() => respond(a.options.find((o) => o.style === 'primary')?.id ?? 'accept')} />}
      </div>
    </div>
  );
}
