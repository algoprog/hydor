// A key pasted into a message box does not go into the text: a mark stands there with its name, and a row above the text
// offers to keep it in the vault (the agent then uses it by that name) or to paste it as it is. Until then the value is
// only in this page's memory, never in a draft or on the server, and the message waits. Ctrl/Cmd+Shift+V pastes as usual.
import { useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type RefObject } from 'react';
import { KeyRound, X } from 'lucide-react';
import { create } from 'zustand';
import { SECRET_NAME, secretName } from '@shared/connections';
import { keyMark, keysIn, keysWaiting } from '@shared/pasted-keys';
import { enc, patch, post } from '../../lib/api';
import { toast, toastError, useIsAdmin } from '../../lib/store';
import { Button, cx, inputCls } from '../../components/ui';
import { tr } from '../../i18n/runtime';

interface Waiting {
  id: string;
  /** The name in its mark now, and as it is being typed. */
  name: string;
  typed: string;
  value: string;
  /** What was pasted, with its NAME= when it had one. */
  raw: string;
  domains: string[];
  commands: boolean;
  /** The vault has another key by this name. */
  taken?: boolean;
}

/** By the box they were pasted in, so a session's are there again when you come back to it. */
const useWaiting = create<{ byBox: Record<string, Waiting[]> }>(() => ({ byBox: {} }));
const NONE: Waiting[] = [];
const change = (box: string, f: (l: Waiting[]) => Waiting[]) =>
  useWaiting.setState((s) => {
    const next = f(s.byBox[box] ?? NONE);
    const byBox = { ...s.byBox };
    if (next.length) byBox[box] = next;
    else delete byBox[box];
    return { byBox };
  });

const hint = (v: string) => (v.startsWith('-----BEGIN') ? v.slice(0, v.indexOf('-----', 5) + 5) : v.length >= 24 ? `${v.slice(0, 4)}…${v.slice(-4)}` : `…${v.slice(-2)}`);

type Box = HTMLTextAreaElement | HTMLInputElement;

export interface PastedKeys {
  /** Takes a paste with keys in it; false when the box should paste as usual. */
  onPaste(e: ClipboardEvent<Box>): boolean;
  onKeyDown(e: KeyboardEvent<Box>): void;
  /** Keys in the text the person has not decided on. */
  waiting: boolean;
  /** Whether the message must wait for them; says so when it does. */
  hold(): boolean;
  panel: React.ReactNode;
}

/** `box`: which box this is; `off`: where the vault is of no use (a confidential session, a locked box). */
export function usePastedKeys({ box, text, setText, field, off, className }: { box: string; text: string; setText: (f: (cur: string) => string) => void; field: RefObject<Box | null>; off?: boolean; className?: string }): PastedKeys {
  const admin = useIsAdmin();
  const plain = useRef(0);
  const all = useWaiting((s) => s.byBox[box] ?? NONE);
  const names = useMemo(() => keysWaiting(text), [text]);
  // A mark deleted from the text takes its key with it.
  const mine = all.filter((k) => names.includes(k.name));
  const [busy, setBusy] = useState(false);
  const [nudge, setNudge] = useState(0);

  const swap = (from: string, to: string) => setText((cur) => cur.split(from).join(to));
  const drop = (k: Waiting, instead: string) => {
    swap(keyMark(k.name, false), instead);
    change(box, (l) => l.filter((x) => x.id !== k.id));
    field.current?.focus();
  };
  const update = (k: Waiting, p: Partial<Waiting>) => change(box, (l) => l.map((x) => (x.id === k.id ? { ...x, ...p } : x)));
  const free = (name: string, but?: string) => {
    let n = name;
    for (let i = 2; (useWaiting.getState().byBox[box] ?? NONE).some((x) => x.id !== but && x.name === n); i++) n = `${name}_${i}`;
    return n;
  };
  /** Its name as typed goes into its mark; false when it is no name for a key. */
  const rename = (k: Waiting, typed = k.typed): string | null => {
    const name = secretName(typed);
    if (!SECRET_NAME.test(name)) return null;
    const to = free(name, k.id);
    if (to !== k.name) swap(keyMark(k.name, false), keyMark(to, false));
    update(k, { name: to, typed: to, ...(to !== k.name ? { taken: false } : {}) });
    return to;
  };
  const save = async (k: Waiting, o: { replace?: boolean; as?: string } = {}): Promise<boolean> => {
    const name = rename(k, o.as);
    if (!name) {
      toast('Name it with capitals, digits and underscores, like GITHUB_TOKEN', 'error');
      return false;
    }
    try {
      if (o.replace) await patch(`/api/connections/secrets/${enc(name)}`, { value: k.value });
      else await post('/api/connections/secrets', { name, value: k.value, domains: k.domains, commands: k.commands });
    } catch (e) {
      if ((e as { status?: number }).status !== 409) toastError(e);
      else update(k, { name, typed: name, taken: true });
      return false;
    }
    drop({ ...k, name }, keyMark(name, true));
    return true;
  };
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    await f();
    setBusy(false);
  };

  return {
    waiting: names.length > 0,
    hold() {
      if (!names.length) return false;
      if (mine.length) setNudge((n) => n + 1);
      else toast(tr(`${names[0]} was not kept when the page closed. Paste it again, or take it out of the message.`), 'error');
      return true;
    },
    onKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'v') plain.current = Date.now();
    },
    onPaste(e) {
      if (off || !admin || Date.now() - plain.current < 1000 || e.clipboardData.files.length) return false;
      const pasted = e.clipboardData.getData('text/plain');
      const found = keysIn(pasted);
      if (!found.length) return false;
      e.preventDefault();
      let out = '';
      let at = 0;
      const added: Waiting[] = [];
      for (const f of found) {
        // The same key twice in one paste is one key.
        const twin = added.find((x) => x.value === f.value);
        const k = twin ?? { id: crypto.randomUUID(), name: '', typed: '', value: f.value, raw: pasted.slice(f.start, f.end), domains: f.domains, commands: true };
        if (!twin) {
          let name = free(f.name);
          for (let i = 2; added.some((x) => x.name === name); i++) name = free(`${f.name}_${i}`);
          k.name = k.typed = name;
          added.push(k);
        }
        out += pasted.slice(at, f.start) + keyMark(k.name, false);
        at = f.end;
      }
      out += pasted.slice(at);
      change(box, (l) => [...l.filter((x) => names.includes(x.name)), ...added]);
      const el = e.currentTarget;
      el.focus();
      // As a paste of its own, so the browser's undo takes it back.
      if (!document.execCommand('insertText', false, out)) {
        const [from, to] = [el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length];
        setText((cur) => cur.slice(0, from) + out + cur.slice(to));
      }
      return true;
    },
    panel: mine.length > 0 && (
      <div key={nudge} role="group" aria-label={tr('Keys in what you pasted')} data-i18n="pasted-keys" className={cx('space-y-2.5 rounded-xl border border-warn/40 bg-warn/8 px-3 py-2.5 text-[12.5px]', nudge > 0 && 'anim-pop', className)}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 flex-1 basis-56 leading-snug">
            <span className="font-medium text-fg">{mine.length === 1 ? 'There is a key in what you pasted.' : tr(`There are ${mine.length} keys in what you pasted.`)}</span>{' '}
            <span className="text-fg-2">{mine.length === 1 ? 'In the vault, it stays out of the conversation and the agent uses it by its name.' : 'In the vault, they stay out of the conversation and the agent uses them by their names.'}</span>
          </span>
          {mine.length > 1 && (
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void run(async () => { for (const k of mine) await save(k); })}>
              Save all
            </Button>
          )}
        </div>
        {mine.map((k) => (
          <div key={k.id} className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <KeyRound size={14} className="shrink-0 text-warn" />
            <input
              value={k.typed}
              onChange={(e) => update(k, { typed: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') })}
              onBlur={() => rename(k)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                void run(() => save(k));
              }}
              aria-label="Its name in the vault"
              autoComplete="off"
              spellCheck={false}
              translate="no"
              className={cx(inputCls, 'h-8 w-auto min-w-0 flex-1 basis-44 font-mono text-[16px] sm:text-[12.5px]')}
            />
            <span translate="no" className="shrink-0 font-mono text-[11.5px] text-fg-3">
              {hint(k.value)}
            </span>
            {k.taken ? (
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-warn">The vault has another key by this name.</span>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => save(k, { replace: true }))}>
                  Replace it
                </Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(() => save(k, { as: `${k.name}_2` }))}>
                  Keep both
                </Button>
              </span>
            ) : (
              <Button size="sm" variant={mine.length > 1 ? 'secondary' : 'primary'} disabled={busy} onClick={() => void run(() => save(k))}>
                Save in the vault
              </Button>
            )}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => drop(k, k.raw)}>
              Paste as it is
            </Button>
            <button type="button" aria-label="Take it out" title="Take it out" onClick={() => drop(k, '')} className="shrink-0 rounded-md p-1.5 text-fg-3 hover:bg-bg-2 hover:text-fg">
              <X size={13} />
            </button>
            <label className="flex basis-full items-center gap-2 pl-[22px] text-[12px] leading-snug text-fg-3">
              <input type="checkbox" checked={k.commands} onChange={(e) => update(k, { commands: e.target.checked })} className="accent-[var(--accent)]" />
              <span>
                Commands on this computer may use it
                {k.domains.length > 0 && <span>{tr(`, and requests to ${k.domains.join(', ')}`)}</span>}
              </span>
            </label>
          </div>
        ))}
      </div>
    ),
  };
}
