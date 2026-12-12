// Settings → Capabilities → Word suggestions: the grey rest of the word after the caret while you type (and the next
// word, dimmer), from a small model learning from what you write and a larger language model, both run by the Grayling
// engine on this computer (which other programs share, so its settings are shared). At the top the switch and how it is
// doing (set-up, the language model and why it is not running, which model is in use, when it last learned, learning under
// way); then every option, in groups.
import { useEffect, useState, type ReactNode } from 'react';
import { useSearch } from 'wouter';
import { SUGGEST_LIMITS, usageCounts, usagePeriodShown, usagePeriodsOf, type SuggestCounts, type SuggestSettings as Settings, type SuggestStatus, type UsagePeriod } from '@shared/suggest';
import { Button, Segmented, Switch, Throbber, useConfirm } from '../../components/ui';
import { DownloadBar } from '../../components/DownloadBar';
import { ago } from '../../lib/format';
import { LOCALE } from '../../i18n/locale';
import { toastError, useUI } from '../../lib/store';
import { Group, Notice, Row, Select, Stack, Stepper } from '../settings/kit';
import { hasCounts, summarise } from 'grayling/web';
import { forgetKept, forgetPersonal, pauseTraining, resetUsage, resumeTraining, retrainNow, setSuggest, stopTraining, useSuggest, useSuggestOpen } from './store';
import { discardUsage, flushUsage } from './usage';
import { chooseUsagePeriod, useUsagePeriod } from './period';

const automatic = (n: number) => (n === 0 ? 'Automatic' : String(n));

/** The three answers to "how sure before showing", and the share of right suggestions each aims at. */
const SURE = [
  { id: 'more', value: 0.2, label: 'More' },
  { id: 'balanced', value: 0.4, label: 'Balanced' },
  { id: 'surer', value: 0.5, label: 'Surer' },
] as const;
const nearestSure = (p: number) => SURE.reduce((a, b) => (Math.abs(b.value - p) < Math.abs(a.value - p) ? b : a)).id;

/** A memory size in GB with one decimal, written as the app's language writes numbers. */
const gb = (mb: number) => (mb / 1024).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** A whole number as the app's language writes it. */
const int = (n: number) => n.toLocaleString(LOCALE);

const day = (ts: number) => new Date(ts).toLocaleDateString(LOCALE, { dateStyle: 'medium' });

const when = (ts: number) => new Date(ts).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

/** What the language model is doing, in words: running, or not and why. */
function llmLine(s: SuggestStatus, wanted: Settings['llm']): { tone: 'ok' | 'info' | 'warn' | 'err'; text: ReactNode } {
  const l = s.llm;
  if (l.state === 'ready') return { tone: 'ok', text: 'The language model is running, so guesses are better.' };
  if (l.state === 'starting') return { tone: 'info', text: 'The language model is loading…' };
  if (l.state === 'memory') {
    // Whole sentences with only numbers in them, so each is translated as one.
    return {
      tone: 'warn',
      text: l.totalMb
        ? `The language model is not running: this computer has ${gb(l.totalMb)} GB of memory, and it needs a computer with at least ${gb(l.needMb ?? 8192)} GB. The small model alone is making the suggestions.`
        : l.freeMb
          ? `The language model is not running: this computer has too little free memory. ${gb(l.freeMb)} GB is free; it needs about ${gb(l.needMb ?? 2500)} GB. The small model alone is making the suggestions.`
          : 'The language model is not running: this computer has too little free memory. The small model alone is making the suggestions.',
    };
  }
  if (l.state === 'failed') {
    return { tone: 'err', text: l.detail ? `The language model could not start: ${l.detail}. The small model alone is making the suggestions.` : 'The language model could not start. The small model alone is making the suggestions.' };
  }
  return { tone: 'info', text: wanted === 'off' ? 'The language model is turned off here. The small model alone is making the suggestions.' : 'The language model is not running (it starts when you next type).' };
}

/** Where a run learns, in words (the card's name is the computer's own). */
/** Why whole sentences cannot be switched on now: the language model is getting ready, or it does not run here. */
function sentencesLine(s: SuggestStatus): string {
  const starting = s.correct?.state === 'starting' || s.llm.state === 'starting' || s.state === 'setting-up' || s.state === 'starting';
  return starting ? 'The language model is getting ready.' : 'Needs the larger language model, which is not running on this computer.';
}

function deviceLine(d: NonNullable<SuggestStatus['training']['device']>): string {
  if (d.kind === 'cpu') return 'On the processor';
  return d.name ? `On the graphics card: ${d.name}` : 'On the graphics card';
}

/** The learning line's buttons: Pause and Stop while a run goes, Resume and Stop while it is paused. */
function RunControls({ paused }: { paused: boolean }) {
  const [busy, setBusy] = useState(false);
  const [confirm, confirmNode] = useConfirm();
  const go = (f: () => Promise<void>) => {
    setBusy(true);
    f()
      .catch(toastError)
      .finally(() => setBusy(false));
  };
  return (
    <span className="mt-2 flex flex-wrap gap-2">
      {confirmNode}
      {paused ? (
        <Button size="sm" disabled={busy} onClick={() => go(resumeTraining)}>
          Resume
        </Button>
      ) : (
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => go(pauseTraining)}>
          Pause
        </Button>
      )}
      <Button
        size="sm"
        variant="secondary"
        disabled={busy}
        onClick={async () => {
          const ok = await confirm({ title: 'Stop learning?', body: 'What this run learned so far is dropped; the model you have now stays, and the next run starts at its usual time.', confirm: 'Stop', danger: true });
          if (ok) go(stopTraining);
        }}
      >
        Stop
      </Button>
    </span>
  );
}

/** How it is doing: set-up and loading, the language model, the small model in use, and learning. */
function Status({ settings, status }: { settings: Settings; status: SuggestStatus }) {
  if (!settings.enabled && status.state === 'off') return null;
  const t = status.training;
  const llm = status.state === 'ready' || status.state === 'starting' ? llmLine(status, settings.llm) : null;
  return (
    <div className="space-y-2.5">
      {status.state === 'waiting' && <Notice>Not set up yet: it sets itself up the first time you type in a message box or a document, and downloads about 1.2 GB then.</Notice>}
      {status.state === 'setting-up' && (
        <Notice icon={<Throbber size={15} />}>
          <span translate="no">{status.detail || 'Setting up…'}</span>
          <span className="block text-[12px] text-fg-3">The first time it installs what it needs and downloads about 1.2 GB; it works once that is done.</span>
        </Notice>
      )}
      {status.state === 'starting' && <Notice icon={<Throbber size={15} />}>Loading the models…</Notice>}
      {status.state === 'failed' && (
        <Notice tone="err">
          Word suggestions could not start.
          {status.detail && (
            <span translate="no" className="block text-[12px] break-words">
              {status.detail}
            </span>
          )}
        </Notice>
      )}
      {status.state === 'ready' && <Notice tone="ok">Ready: suggestions show as you type.</Notice>}
      {llm && <Notice tone={llm.tone}>{llm.text}</Notice>}
      {(status.state === 'ready' || status.state === 'starting') && (
        <Notice>
          {status.model.kind === 'personal' ? (
            <>
              <span>The small model is the one made on this computer from what you write.</span>
              <span className="block">It suggests in the languages you write in; in other languages the one that came with the app does.</span>
              {status.model.trainedAt ? <span className="block">{`Last learned ${ago(status.model.trainedAt)}.`}</span> : null}
              {status.model.tokens ? <span className="block">{`${status.model.tokens.toLocaleString(LOCALE)} tokens of yours.`}</span> : null}
            </>
          ) : (
            <>The small model is the one that came with the app; it has not learned from your writing yet.</>
          )}
        </Notice>
      )}
      {t.state === 'running' && (
        <Notice icon={<Throbber size={15} />}>
          {t.progress && t.progress.total ? `Learning from your writing: ${Math.round((100 * t.progress.done) / t.progress.total)}%` : 'Learning from your writing…'}
          {t.progress && t.progress.total > 0 && <DownloadBar share={t.progress.done / t.progress.total} label="Learning" className="mt-2 w-64 max-w-full" />}
          {/* Before train.py starts: PyTorch's CUDA build is downloaded the first time on a card, its processor build the first time on the processor. */}
          {!t.progress && t.device?.kind === 'cuda' && <span className="block text-[12px] text-fg-3">Getting PyTorch for the graphics card (about 2.5 GB, the first time)…</span>}
          {!t.progress && t.device && t.device.kind !== 'cuda' && <span className="block text-[12px] text-fg-3">Getting PyTorch for learning (about 200 MB, the first time)…</span>}
          {t.device && t.progress && <span className="block text-[12px] text-fg-3">{deviceLine(t.device)}</span>}
          <RunControls paused={false} />
        </Notice>
      )}
      {t.state === 'paused' && (
        <Notice>
          {t.progress && t.progress.total ? `Paused at ${Math.round((100 * t.progress.done) / t.progress.total)}%` : 'Paused'}
          {t.progress && t.progress.total > 0 && <DownloadBar share={t.progress.done / t.progress.total} label="Learning" className="mt-2 w-64 max-w-full" />}
          <span className="block text-[12px] text-fg-3">It goes on from here when you press Resume, and does not start by itself until then.</span>
          <RunControls paused />
        </Notice>
      )}
      {t.state === 'waiting' && settings.personalise && <Notice>{t.next ? `It learns from your writing next at ${when(t.next)}, when the computer is quiet.` : 'It learns from your writing when the computer is quiet.'}</Notice>}
      {t.state === 'failed' && (
        <Notice tone="warn">
          The last time it learned from your writing did not finish.
          {t.detail && (
            <span translate="no" className="block text-[12px] break-words">
              {t.detail}
            </span>
          )}
        </Notice>
      )}
      {t.state === 'idle' && settings.personalise && t.lastAt && status.model.kind !== 'personal' && <Notice>{`It last learned from your writing ${ago(t.lastAt)}.`}</Notice>}
    </div>
  );
}

/** Whether how sure it must be is fitted to the person's writing, or how far that is. */
function Fitted({ t }: { t: SuggestStatus['thresholds'] }) {
  return (
    <span className="block text-[12px] text-fg-3">
      {t.fitted ? `How sure it must be is fitted to your writing (${int(t.judged)} answers judged).` : `Learning from your writing (${int(t.judged)} of ${int(t.needed)})`}
    </span>
  );
}

/** What a set of counts says, in two whole sentences (only numbers in them, so each is translated as one). */
function Numbers({ counts }: { counts: SuggestCounts }) {
  const n = summarise(counts);
  return (
    <>
      <span className="block">{`Keystrokes saved: ${int(n.saved)} (${int(n.savedShare)}% of your typing)`}</span>
      <span className="block">{`Suggestions right: ${int(n.right)} of ${int(n.judged)} (${int(n.rightShare)}%), taken with Tab: ${int(n.taken)}`}</span>
      {counts.fixShown > 0 && <span className="block">{`Typos put right: ${int(counts.fixTaken)} of ${int(counts.fixShown)}`}</span>}
    </>
  );
}

/** The periods' names on the switch. */
const PERIOD_LABELS: Record<UsagePeriod, string> = { today: 'Today', week: '7 days', month: '30 days', year: '12 months', all: 'All time' };

/** How it is helping: the keystrokes saved and the suggestions that were right, always in view; the same numbers for a period you pick (today, 7 days, 30 days, 12 months, all time) behind a button. */
function Helping({ status, off }: { status: SuggestStatus; off: boolean }) {
  const u = status.usage;
  const [open, setOpen] = useState(false);
  const [confirm, confirmNode] = useConfirm();
  const [busy, setBusy] = useState(false);
  // The search box points at "Reset the numbers", which is in the folded part: open it.
  const find = new URLSearchParams(useSearch()).get('find');
  useEffect(() => {
    if (find && /reset the numbers/i.test(find)) setOpen(true);
  }, [find]);
  const counted = !!u && hasCounts(u.total);
  const total = u ? summarise(u.total) : null;
  // The period shown is the one this browser chose last, or Today when the engine has no counts for it (an older engine sends no 30 days or 12 months).
  const chosen = useUsagePeriod();
  const period = usagePeriodShown(chosen, u);
  const counts = usageCounts(u, period);
  return (
    <Group title="How it's helping">
      {confirmNode}
      {counted && total ? (
        <Row
          label={`Keystrokes saved: ${int(total.saved)} (${int(total.savedShare)}% of your typing)`}
          hint={
            <>
              <span className="block">{`Suggestions right: ${int(total.right)} of ${int(total.judged)} (${int(total.rightShare)}%), taken with Tab: ${int(total.taken)}`}</span>
              {u && u.total.fixShown > 0 && <span className="block">{`Typos put right: ${int(u.total.fixTaken)} of ${int(u.total.fixShown)}`}</span>}
            </>
          }
          control={
            <Button size="sm" variant="secondary" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              {open ? 'Hide the details' : 'Show the details'}
            </Button>
          }
        />
      ) : (
        <Row label={off ? 'Nothing has been counted yet. Turn word suggestions on, and the numbers show here as you type.' : 'Nothing has been counted yet. The numbers show here as you type.'} />
      )}
      {open && u && (
        <>
          {counted && (
            <Row
              label="Time period"
              hint={period === 'all' ? `Since ${day(u.since)}` : undefined}
              control={<Segmented<UsagePeriod> size="sm" label="Time period" value={period} onChange={chooseUsagePeriod} options={usagePeriodsOf(u).map((p) => ({ value: p, label: PERIOD_LABELS[p] }))} />}
            >
              <div className="text-[12.5px] leading-snug text-fg-3">{counts && hasCounts(counts) ? <Numbers counts={counts} /> : 'Nothing counted.'}</div>
            </Row>
          )}
          <Row
            label="Reset the numbers"
            hint="Starts counting again from nothing, and learns again how sure a suggestion must be"
            control={
              <Button
                size="sm"
                variant="danger"
                disabled={busy || !counted}
                onClick={async () => {
                  const ok = await confirm({ title: 'Reset the numbers?', body: 'The keystrokes saved and the suggestions that were right go back to zero, and counting starts again now. What was learned about how sure to be starts again too.', confirm: 'Reset', danger: true });
                  if (!ok) return;
                  setBusy(true);
                  discardUsage();
                  resetUsage()
                    .catch(toastError)
                    .finally(() => setBusy(false));
                }}
              >
                Reset
              </Button>
            }
          />
        </>
      )}
    </Group>
  );
}

export function SuggestSettings() {
  useSuggestOpen();
  // What this tab counted but has not sent yet is in the numbers when the page opens.
  useEffect(() => void flushUsage(), []);
  const settings = useSuggest((s) => s.settings);
  const status = useSuggest((s) => s.status);
  const here = useUI((s) => s.wordSuggestions);
  // "Forget the words I kept" shows once there is one, and when the search box points at it.
  const find = new URLSearchParams(useSearch()).get('find');
  const [confirm, confirmNode] = useConfirm();
  const [busy, setBusy] = useState<'train' | 'forget' | 'kept' | null>(null);
  if (!settings || !status) return <Throbber className="text-fg-3" />;
  const set = (c: Parameters<typeof setSuggest>[0]) => void setSuggest(c);
  const off = !settings.enabled;
  const learning = !settings.personalise;
  const running = status.training.state === 'running';
  const paused = status.training.state === 'paused';
  // Whole sentences need the language model running (an engine that says nothing of it has none): it can be switched on only then, and off always.
  const sentencesReady = !off && status.correct?.state === 'ready';
  const num = (key: 'typedWords' | 'contextWords' | 'threads' | 'userWeight' | 'trainThreads', label: string, step = 1, format?: (n: number) => string) => (
    <Stepper label={label} value={settings[key]} min={SUGGEST_LIMITS[key][0]} max={SUGGEST_LIMITS[key][1]} step={step} format={format} onChange={(n) => set({ [key]: n })} />
  );
  const source = (key: keyof Settings['sources'], label: string, hint: string) => (
    <Row label={label} hint={hint} disabled={learning} control={<Switch on={settings.sources[key]} label={label} disabled={learning} onChange={(v) => set({ sources: { [key]: v } })} />} />
  );
  const where = (key: keyof Settings['where'], label: string, hint: string) => (
    <Row label={label} hint={hint} control={<Switch on={settings.where[key]} label={label} onChange={(v) => set({ where: { [key]: v } })} />} />
  );
  return (
    // A part of its own for the translations: "More" here means more suggestions (suggest::More), not "Other".
    <div data-i18n="suggest">
    <Stack>
      {confirmNode}
      <Group title="Suggestions">
        <Row
          label="Word suggestions"
          hint="Shows the rest of the word you are typing in grey, and the next word dimmer: Tab takes it. It runs on this computer, so nothing you type leaves it; the first time it is used, it downloads about 1.2 GB."
          control={<Switch on={settings.enabled} label="Word suggestions" onChange={(enabled) => set({ enabled })} />}
        >
          <Status settings={settings} status={status} />
        </Row>
        <Row label="Show in this browser" hint="Turn the grey words off here only; your other devices keep theirs" disabled={off} control={<Switch on={here} label="Show in this browser" disabled={off} onChange={(v) => useUI.getState().set({ wordSuggestions: v })} />} />
        <Row
          label="Language model"
          hint="A larger model that guesses better. Automatic uses it when this computer has enough free memory"
          control={
            <Segmented<Settings['llm']>
              size="sm"
              value={settings.llm}
              onChange={(llm) => set({ llm })}
              options={[
                { value: 'auto', label: 'Automatic' },
                { value: 'on', label: 'On' },
                { value: 'off', label: 'Off' },
              ]}
            />
          }
        >
          <span className="block text-[12px] text-fg-3">The language model's settings, and those for threads and learning below, are shared with the other programs on this computer that use Grayling.</span>
        </Row>
        <Row
          label="Language model size"
          hint="8-bit guesses a little better; 4-bit takes less memory"
          control={
            <Segmented<Settings['quant']>
              size="sm"
              value={settings.quant}
              onChange={(quant) => set({ quant })}
              options={[
                { value: 'q8', label: '8-bit' },
                { value: 'q4', label: '4-bit' },
              ]}
            />
          }
        />
        <Row
          label="How sure before showing"
          hint="More shows more guesses, some of them wrong; Surer shows fewer, and more of them are right"
          control={<Segmented size="sm" value={nearestSure(settings.precision)} onChange={(id) => set({ precision: SURE.find((x) => x.id === id)!.value })} options={SURE.map((x) => ({ value: x.id, label: x.label }))} />}
        >
          {!off && status.thresholds && <Fitted t={status.thresholds} />}
        </Row>
        <Row label="Show the next word" hint="Also shows the word after it, dimmer; press Tab again to take it" control={<Switch on={settings.nextWord} label="Show the next word" onChange={(nextWord) => set({ nextWord })} />} />
        <Row label="Suggest inside a text" hint="Also suggests when there is more text after the cursor; the word shows just above it" control={<Switch on={settings.midText} label="Suggest inside a text" onChange={(midText) => set({ midText })} />} />
        <Row label="Correct typos" hint="Marks a word typed wrong and shows the right one: Tab puts it in, Esc keeps it as it is" control={<Switch on={settings.fixTypos} label="Correct typos" onChange={(fixTypos) => set({ fixTypos })} />} />
        <Row
          label="Fix whole sentences (preview)"
          hint="When you finish a sentence, each mistake gets a dotted line and a label shows the corrected sentence: Tab puts every change in at once, Esc leaves it as typed. It runs on this computer"
          disabled={!settings.fixSentences && !sentencesReady}
          control={<Switch on={settings.fixSentences} label="Fix whole sentences (preview)" disabled={!settings.fixSentences && !sentencesReady} onChange={(fixSentences) => set({ fixSentences })} />}
        >
          {!off && !sentencesReady && <span className="block text-[12px] text-fg-3">{sentencesLine(status)}</span>}
        </Row>
        {(status.kept > 0 || /forget the words/i.test(find ?? '')) && (
          <Row
            label="Forget the words I kept"
            hint={`Words you kept as typed: ${int(status.kept)}. They can be marked as typos again`}
            disabled={off || !status.kept}
            control={
              <Button
                size="sm"
                variant="secondary"
                disabled={off || !status.kept || busy === 'kept'}
                onClick={() => {
                  setBusy('kept');
                  forgetKept()
                    .catch(toastError)
                    .finally(() => setBusy(null));
                }}
              >
                Forget
              </Button>
            }
          />
        )}
      </Group>
      <Helping status={status} off={off} />
      <Group title="Where">
        {where('chat', 'In message boxes', 'When you write to an agent, on the start page or in a conversation')}
        {where('docs', 'In documents', 'While you write in Docs')}
        {where('notes', 'In notes', 'In memory notes and your profile')}
        {where('other', 'In other text boxes', 'In follow-ups, the Ask panels and other small boxes')}
      </Group>
      <Group title="What it reads">
        <Row label="Words of what you typed" hint="How much of your text before the cursor it reads; more is slower" control={num('typedWords', 'Words of what you typed', 10)} />
        <Row label="Words of the reply or document" hint="How much of the agent's last reply, or of the document above the paragraph, it reads; 0 reads none" control={num('contextWords', 'Words of the reply or document', 10)} />
        <Row label="Choose by language" hint="Picks the better of the two models for the language you are writing in" control={<Switch on={settings.switchByLanguage} label="Choose by language" onChange={(switchByLanguage) => set({ switchByLanguage })} />} />
        <Row label="Learn from the conversation" hint="Picks up the words used earlier in the conversation as you type" control={<Switch on={settings.sessionCache} label="Learn from the conversation" onChange={(sessionCache) => set({ sessionCache })} />} />
        <Row label="Threads" hint="How many processor threads suggestions use; Automatic picks from the computer's cores" control={num('threads', 'Threads', 1, automatic)} />
      </Group>
      <Group title="Learning">
        <Row
          label="Learn from what I write"
          hint="Trains the small model on this computer from your writing, so it suggests your words. Every run starts from the one that came with the app and learns from all your writing, its newest part, so it never drifts. It never leaves this computer"
          control={<Switch on={settings.personalise} label="Learn from what I write" onChange={(personalise) => set({ personalise })} />}
        />
        <Row
          label="When it learns"
          hint="Learning runs at the lowest priority, when you have not typed for a while"
          disabled={learning}
          control={
            <Select<Settings['schedule']>
              label="When it learns"
              value={settings.schedule}
              disabled={learning}
              onChange={(schedule) => set({ schedule })}
              options={[
                { value: 'nightly', label: 'Every night' },
                { value: 'weekly', label: 'Every week' },
                { value: 'manual', label: 'Only when I ask' },
              ]}
            />
          }
        />
        {source('messages', 'From my messages', 'What you wrote to agents')}
        {source('replies', "From agents' replies", 'What agents wrote back')}
        {source('notes', 'From my notes', 'The memory notes you wrote')}
        {source('docs', 'From my documents', 'The pages and documents you wrote')}
        <Row label="Weight of my own words" hint="How much more your own typing counts than text from agents; 1 counts them alike" disabled={learning} control={num('userWeight', 'Weight of my own words')} />
        <Row label="Threads for learning" hint="How many processor threads learning uses; Automatic picks from the computer's cores" disabled={learning} control={num('trainThreads', 'Threads for learning', 1, automatic)} />
        <Row
          label="Learn on the graphics card"
          hint="Many times faster on an NVIDIA graphics card with 4 GB free, or a Mac with Apple silicon"
          info="The first time on an NVIDIA card it downloads PyTorch for it (about 2.5 GB). A card that is busy or has less than 4 GB free is left alone, and so is one that fails: learning then goes on the processor, and the card is tried again a day later."
          disabled={learning}
          control={<Switch on={settings.trainGpu} label="Learn on the graphics card" disabled={learning} onChange={(trainGpu) => set({ trainGpu })} />}
        >
          {settings.trainGpu && !learning && status.training.noGpu && (
            <>
              <span className="block text-[12px] text-fg-3">Why not the graphics card:</span>
              <span translate="no" className="block text-[12px] break-words text-fg-3">
                {status.training.noGpu}
              </span>
            </>
          )}
        </Row>
        <Row
          label="Retrain now"
          hint="Learns from all your writing again now, starting from the small model that came with the app; it can take hours on a computer without a graphics card"
          disabled={learning || off}
          control={
            <Button
              size="sm"
              disabled={learning || off || running || busy === 'train'}
              onClick={() => {
                setBusy('train');
                retrainNow()
                  .catch(toastError)
                  .finally(() => setBusy(null));
              }}
            >
              {running ? 'Learning…' : 'Retrain now'}
            </Button>
          }
        />
        <Row
          label="Forget what it learned"
          hint="Deletes the model made from your writing and goes back to the one that came with the app"
          control={
            <Button
              size="sm"
              variant="danger"
              disabled={busy === 'forget' || (status.model.kind !== 'personal' && !running && !paused)}
              onClick={async () => {
                const ok = await confirm({ title: 'Forget what it learned?', body: 'This deletes the small model that was made on this computer from your writing. Suggestions go back to the one that came with the app, and it learns again at its next time.', confirm: 'Forget', danger: true });
                if (!ok) return;
                setBusy('forget');
                forgetPersonal()
                  .catch(toastError)
                  .finally(() => setBusy(null));
              }}
            >
              Forget what it learned
            </Button>
          }
        />
      </Group>
    </Stack>
    </div>
  );
}

