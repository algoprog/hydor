// Change this site…, in the column beside the page (from the padlock): a box for what should change and Pick what to hide. A press sends a
// map of the page's structure and the words to the helper model; what it writes (or the part picked) is tried on this tab at once, listed in
// words with its code, and kept or undone. Change the words and Write it again open the same column on a tweak you have, with its rules
// beside the new ones. A second call is made, inside the same press, only when nothing of the first matched anything on the page. Closing
// the column or leaving the tab takes a trial off; the words stay in the box.
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Crosshair, EyeOff, Paintbrush, Wand2, X } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import { TWEAK_CALLS, TWEAK_WORDS_MAX, type StoredRule, type Tweak, type TweakDraft, type TweakTrial, type TweakWritten } from '@shared/tweaks';
import { toast } from '../../lib/store';
import { Button, cx, IconButton, inputCls, Throbber } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { desktopBrowser, usePrefs } from './browsing';
import { Note, Panel } from './Panel';
import { hostOf } from './store';
import { canChange, codeOf, draftPicked, getTweak, keepTweak, listTweaks, mapOfPage, partsOf, retryTweak, rewriteTweak, tryOnTab, typed, undoOnTab, useTweakUI, without, writeTweak, type Picked, type TweakList } from './tweaks';

/** The keys the picker takes, also when they are typed here. */
const PICK_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape']);

/** A line that opens to show code (the rules, or what is sent). */
function Fold({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="flex items-center gap-1 text-[12.5px] text-fg-3 hover:text-fg" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <span>{label}</span>
      </button>
      {open && children}
    </div>
  );
}

const Code = ({ text }: { text: string }) => (
  <pre translate="no" className="mt-1.5 max-h-72 overflow-auto rounded-lg bg-bg-2 p-2.5 font-mono text-[11.5px] leading-relaxed break-all whitespace-pre-wrap text-fg-2">
    {text}
  </pre>
);

/** What a list of rules does, in words: the parts it hides and the ones it restyles. */
export function RuleWords({ rules }: { rules: StoredRule[] }) {
  const { hidden, styled } = partsOf(rules);
  const list = (items: string[]) => (
    <ul className="mt-1 ml-[22px] list-disc space-y-0.5 pl-3.5 text-fg-2">
      {items.map((x, i) => (
        <li key={i} translate="no" className="break-words">
          {x}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-2 text-[13px] leading-snug">
      {hidden.length > 0 && (
        <div>
          <div className="flex items-center gap-2 font-medium">
            <EyeOff size={14} className="shrink-0 text-fg-3" />
            {hidden.length === 1 ? <span>Hides 1 part:</span> : <span>Hides {hidden.length} parts:</span>}
          </div>
          {list(hidden)}
        </div>
      )}
      {styled.length > 0 && (
        <div>
          <div className="flex items-center gap-2 font-medium">
            <Paintbrush size={14} className="shrink-0 text-fg-3" />
            <span>Restyles:</span>
          </div>
          {list(styled)}
        </div>
      )}
    </div>
  );
}

interface Result {
  draft: TweakDraft;
  trial: TweakTrial;
  /** How many of the model's rules were left out for not being allowed. */
  dropped: number;
}

function Change({ tab, mode, id, onClose }: { tab: BrowserTab; mode: 'new' | 'words' | 'rewrite'; id?: string; onClose: () => void }) {
  const site = hostOf(tab.url);
  const key = `${tab.id} ${site} ${id ?? ''}`;
  const [words, setWordsState] = useState(() => typed.get(key) ?? '');
  const setWords = (v: string) => (setWordsState(v), typed.set(key, v));
  const [old, setOld] = useState<Tweak | null>(null);
  const [writer, setWriter] = useState<TweakList['writer']>();
  const [sent, setSent] = useState<{ text: string; kb: number } | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [picking, setPicking] = useState(false);
  /** What is being done now, in a sentence (null: waiting for you). */
  const [busy, setBusy] = useState<ReactNode>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [said, setSaid] = useState<{ tone: 'plain' | 'error'; text: ReactNode } | null>(null);
  const siteTweaks = usePrefs((s) => s.prefs?.siteTweaks);
  const alive = useRef(true);
  const trying = useRef(false);
  const pickingNow = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);

  const takeOff = () => {
    if (!trying.current) return;
    trying.current = false;
    undoOnTab(tab.id);
  };
  // The column closed, or another tab or site is in front: the trial comes off and the picking ends.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (pickingNow.current) void desktopBrowser()?.tweakPickStop?.(tab.id);
      takeOff();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    listTweaks(site.replace(/:\d+$/, ''), tab.id).then(
      (r) => alive.current && setWriter(r.writer),
      () => {},
    );
    if (id)
      getTweak(id).then(
        (t) => {
          if (!alive.current) return;
          setOld(t);
          if (mode === 'words' && !typed.has(key)) setWordsState(t.words);
        },
        () => alive.current && setSaid({ tone: 'error', text: 'That tweak is gone' }),
      );
    if (mode !== 'rewrite') box.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The map as it would be sent now: taken here, in the app, for the size the button's line names. Nothing leaves until a press.
  useEffect(() => {
    if (busy || picking || result) return;
    const t = window.setTimeout(() => {
      void mapOfPage(tab.id, id, picked ?? undefined).then((m) => alive.current && setSent(m && { text: m.text, kb: m.kb }));
    }, 300);
    return () => window.clearTimeout(t);
  }, [tab.id, tab.url, tab.loading, id, picked, !!result]); // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (e: unknown) => {
    if (!alive.current) return;
    takeOff();
    setBusy(null);
    setSaid({ tone: 'error', text: <span translate="no">{e instanceof Error ? e.message : String(e)}</span> });
  };

  const again = async (w: TweakWritten, why: ReactNode) => {
    takeOff();
    setBusy(why);
    const next = await retryTweak(tab.id, w.press);
    if (alive.current) await settle(next);
  };
  const asking = () => (
    <span>
      Nothing matched: asking <span translate="no">{writer?.again ?? ''}</span> once more…
    </span>
  );

  /** What the writer answered: tried on the tab, and asked once more when nothing of it matched. */
  async function settle(w: TweakWritten): Promise<void> {
    if (!w.draft) {
      if (!w.cannot && w.dropped && w.calls < TWEAK_CALLS) return again(w, asking());
      setBusy(null);
      setSaid(w.cannot ? { tone: 'plain', text: <span translate="no">{w.cannot}</span> } : { tone: 'plain', text: w.dropped ? 'What the model wrote is not allowed in a tweak. Say it another way, or pick what to hide.' : 'The model found nothing on this page to change. Say it another way, or pick what to hide.' });
      return;
    }
    setBusy('Trying it on this page…');
    trying.current = true;
    const trial = await tryOnTab(tab.id, w.draft);
    if (!alive.current) return undoOnTab(tab.id);
    if (!trial) return fail(new Error(tr('The change could not be tried on this page.')));
    if (trial.counts.every((n) => n === 0) && w.calls < TWEAK_CALLS) return again(w, asking());
    setBusy(null);
    setResult({ draft: w.draft, trial, dropped: w.dropped });
  }

  const start = () => {
    takeOff();
    setResult(null);
    setSaid(null);
    setBusy('Reading the page’s structure…');
  };
  const writing = () => (
    <span>
      Writing the change with <span translate="no">{writer?.model ?? ''}</span>…
    </span>
  );
  const make = async () => {
    if (!words.trim() || busy || picking || (mode !== 'new' && !old)) return;
    start();
    try {
      const m = await mapOfPage(tab.id, id, picked ?? undefined);
      if (!m) throw new Error(tr('This page could not be read.'));
      if (!alive.current) return;
      setSent({ text: m.text, kb: m.kb });
      setBusy(writing());
      const w = await writeTweak({ tab: tab.id, url: tab.url, words: words.trim(), map: m.map, ...(picked ? { picked } : {}), ...(old ? { replace: old.id } : {}) });
      if (alive.current) await settle(w);
    } catch (e) {
      fail(e);
    }
  };
  const rewrite = async () => {
    if (!old || busy || picking) return;
    start();
    try {
      const m = await mapOfPage(tab.id, old.id);
      if (!m) throw new Error(tr('This page could not be read.'));
      if (!alive.current) return;
      setSent({ text: m.text, kb: m.kb });
      setBusy(writing());
      const w = await rewriteTweak(old.id, { tab: tab.id, url: tab.url, map: m.map });
      if (alive.current) await settle(w);
    } catch (e) {
      fail(e);
    }
  };

  const pick = async () => {
    const bridge = desktopBrowser();
    if (!bridge?.tweakPick || busy || picking) return;
    takeOff();
    setResult(null);
    setSaid(null);
    setPicking(true);
    pickingNow.current = true;
    try {
      const got = await bridge.tweakPick(tab.id, { hint: tr('Click what to hide · ↑ ↓ wider or narrower · Enter uses it · Esc leaves') });
      pickingNow.current = false;
      if (!alive.current) return;
      setPicking(false);
      if (!got) return;
      // With words, the part goes to the model with them, on Make the change; without, it is hidden at once and no model is asked.
      if (words.trim()) return setPicked(got);
      setBusy('Trying it on this page…');
      const draft = await draftPicked({ tab: tab.id, url: tab.url, rules: [{ kind: 'hide', selectors: [got.selector], what: got.what }], ...(old ? { replace: old.id } : {}) });
      trying.current = true;
      const trial = await tryOnTab(tab.id, draft);
      if (!alive.current) return undoOnTab(tab.id);
      if (!trial) throw new Error(tr('The change could not be tried on this page.'));
      setBusy(null);
      setResult({ draft, trial, dropped: 0 });
    } catch (e) {
      pickingNow.current = false;
      setPicking(false);
      fail(e);
    }
  };

  const undo = () => {
    takeOff();
    setResult(null);
    window.setTimeout(() => box.current?.focus(), 0);
  };
  const keep = async () => {
    if (!result) return;
    setBusy('Keeping it…');
    try {
      await keepTweak(tab.id, without(result.draft, result.trial.refused));
    } catch (e) {
      setBusy(null);
      setSaid({ tone: 'error', text: <span translate="no">{e instanceof Error ? e.message : String(e)}</span> });
      return;
    }
    // The kept tweak has reached the tab by now; the trial's own sheets come off after it, so nothing flashes back.
    window.setTimeout(takeOff, 250);
    typed.delete(key);
    toast('Kept: it runs on this site from now on', 'ok');
    window.setTimeout(onClose, 300);
  };

  const onKeys = (e: ReactKeyboardEvent) => {
    if (!picking || !PICK_KEYS.has(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    void desktopBrowser()?.tweakPickKey?.(tab.id, e.key);
  };
  const pickKey = (k: string) => void desktopBrowser()?.tweakPickKey?.(tab.id, k);

  const refused = result ? result.draft.rules.filter((_, i) => result.trial.refused.includes(i)) : [];
  const keepable = result ? without(result.draft, result.trial.refused) : null;
  const nothing = !!result && !!keepable?.rules.length && result.trial.counts.every((n) => n === 0);
  const whole = refused.length ? [...partsOf(refused).hidden, ...partsOf(refused).styled].join(', ') : '';
  const sends = mode === 'rewrite' || !!words.trim();

  return (
    <div className="space-y-3 px-4 py-3" onKeyDown={onKeys}>
      {siteTweaks === false && <div className="rounded-lg bg-warn/10 px-3 py-2 text-[12.5px] leading-snug text-fg-2">Run site tweaks is off (Browser settings): what you keep waits until it is on.</div>}

      {old && (
        <div className="space-y-2 rounded-xl border border-line p-3">
          <div className="flex items-baseline gap-2">
            <span className="text-[12px] font-semibold text-fg-3">{result ? 'Before' : 'As it is now'}</span>
            <span translate="no" className="min-w-0 flex-1 truncate text-[12px] text-fg-3">
              {old.name}
            </span>
          </div>
          <RuleWords rules={old.rules} />
          <Fold label="Show the code">
            <Code text={codeOf(old.rules)} />
          </Fold>
        </div>
      )}

      {mode !== 'rewrite' && (
        <textarea
          ref={box}
          value={words}
          onChange={(e) => setWords(e.target.value.slice(0, TWEAK_WORDS_MAX))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !picking) {
              e.preventDefault();
              void make();
            }
          }}
          rows={3}
          disabled={!!busy}
          aria-label={tr(`What should change on ${site}?`)}
          placeholder={tr(`What should change on ${site}?`)}
          className={cx(inputCls, '!h-auto min-h-[76px] resize-y py-2 leading-snug')}
        />
      )}

      {picked && !picking && (
        <div className="flex items-center gap-2 rounded-lg bg-bg-2 py-1 pr-1 pl-2.5 text-[12.5px] text-fg-2">
          <Crosshair size={13} className="shrink-0 text-fg-3" />
          <span className="shrink-0">About the part picked:</span>
          <span translate="no" className="min-w-0 flex-1 truncate font-mono text-[11.5px]">
            {picked.what}
          </span>
          <IconButton label="Forget the part picked" size="sm" onClick={() => setPicked(null)}>
            <X size={13} />
          </IconButton>
        </div>
      )}

      {picking ? (
        <div className="space-y-2.5 rounded-xl border border-accent/50 bg-accent-soft p-3 text-[13px] leading-snug" role="status">
          <div>Click what to hide on the page. ↑ and ↓ widen or narrow what is picked, Enter uses it and Esc leaves.</div>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => pickKey('ArrowUp')}>
              Wider
            </Button>
            <Button size="sm" variant="secondary" onClick={() => pickKey('ArrowDown')}>
              Narrower
            </Button>
            <Button size="sm" onClick={() => pickKey('Enter')}>
              Use it
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void desktopBrowser()?.tweakPickStop?.(tab.id)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        !result && (
          <div className="flex flex-wrap items-center gap-2">
            {mode !== 'rewrite' && (
              <Button size="sm" variant="secondary" icon={<Crosshair size={14} />} disabled={!!busy} onClick={() => void pick()}>
                Pick what to hide
              </Button>
            )}
            <span className="flex-1" />
            {mode === 'rewrite' ? (
              <Button size="sm" icon={<Wand2 size={14} />} disabled={!!busy || !old} onClick={() => void rewrite()}>
                Write it again
              </Button>
            ) : (
              <Button size="sm" icon={<Wand2 size={14} />} disabled={!!busy || !words.trim() || (mode !== 'new' && !old)} onClick={() => void make()}>
                Make the change
              </Button>
            )}
          </div>
        )
      )}

      {!picking && !result && sends && (
        <div className="space-y-1 text-[12px] leading-snug text-fg-3">
          {sent && writer ? (
            writer.local ? (
              <div>
                Sends a map of this page (about {sent.kb} KB, no page text) to <span translate="no">{writer.model}</span>, on this computer.
              </div>
            ) : (
              <div>
                Sends a map of this page (about {sent.kb} KB, no page text) to <span translate="no">{writer.model}</span>.
              </div>
            )
          ) : (
            <div>Sends a map of this page (no page text) to the helper model.</div>
          )}
          {writer && writer.again !== writer.model && (
            <div>
              If nothing matches, <span translate="no">{writer.again}</span> is asked once more.
            </div>
          )}
          {sent && (
            <Fold label="Show what is sent">
              <div className="mt-1.5">{mode === 'rewrite' ? 'The map below, with what was first asked and the rules as they are.' : 'The map below, with your words.'}</div>
              <Code text={sent.text} />
            </Fold>
          )}
        </div>
      )}

      {busy && (
        <div className="flex items-start gap-2 text-[13px] leading-snug text-fg-2" role="status">
          <Throbber size={15} className="mt-px shrink-0" />
          <span className="min-w-0">{busy}</span>
        </div>
      )}

      {said && !busy && (
        <div className={cx('text-[13px] leading-snug', said.tone === 'error' ? 'text-err' : 'text-fg-2')} role={said.tone === 'error' ? 'alert' : 'status'}>
          {said.text}
        </div>
      )}

      {result && keepable && (
        <div className="space-y-3 rounded-xl border border-line p-3">
          {old && <div className="text-[12px] font-semibold text-fg-3">After</div>}
          {keepable.rules.length > 0 && <RuleWords rules={keepable.rules} />}
          {refused.length > 0 && (
            <div className="text-[12.5px] leading-snug text-warn" role="alert">
              Not applied, since it would hide more than 60% of the page: <span translate="no">{whole}</span>
            </div>
          )}
          {nothing && <div className="text-[12.5px] leading-snug text-fg-3">Nothing on this page matched it. It may be meant for another page of the site.</div>}
          {result.dropped > 0 && <div className="text-[12.5px] leading-snug text-fg-3">Some of what was written is not allowed in a tweak and was left out.</div>}
          {keepable.rules.length > 0 && (
            <Fold label="Show the code">
              <Code text={codeOf(keepable.rules)} />
            </Fold>
          )}
          <div className="flex items-center justify-end gap-2">
            <Button size="sm" variant="secondary" disabled={!!busy} onClick={undo}>
              Undo
            </Button>
            {keepable.rules.length > 0 && (
              <Button size="sm" disabled={!!busy} onClick={() => void keep()}>
                Keep
              </Button>
            )}
          </div>
          {keepable.rules.length > 0 && <div className="text-[12px] leading-snug text-fg-3">It is on this tab only until you keep it.</div>}
        </div>
      )}
    </div>
  );
}

/** The column. `tab`: the one in front; what was asked for another tab (a tweak to change) is not shown on it. */
export function TweakPanel({ tab, onClose }: { tab: BrowserTab | undefined; onClose: () => void }) {
  const ui = useTweakUI();
  const mine = !!tab && ui.tab === tab.id;
  return (
    <Panel title="Change this site" onClose={onClose}>
      {canChange(tab) ? <Change key={`${tab.id} ${hostOf(tab.url)} ${mine ? ui.at : 0}`} tab={tab} mode={mine ? ui.mode : 'new'} id={mine ? ui.id : undefined} onClose={onClose} /> : <Note>Open a web page in one of your own tabs to change it.</Note>}
    </Panel>
  );
}
