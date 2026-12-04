// The image tools of a picture's right-click menu (desktop/browser.cjs: Copy text in image, Translate text in image, Remove
// background, Make larger), in the column beside the page: the picture, what was made of it, and the lines that say what is
// downloaded or sent where. Everything runs on this computer (server/browser/image-tools.ts): the text reader and the two
// picture tools are local models; only Translate sends the words to a model, and the line above its button says which, and
// Read it with <model> is a separate press that sends the picture itself. A private tab never has any of them.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Copy, Download, Eye, Languages, Save } from 'lucide-react';
import type { ImageMade, ImageText, ImageToolsState, ReadLang } from '@shared/images';
import { TRANSLATE_LANGS, isTranslateLang } from '@shared/browser';
import { tr } from '../../i18n/runtime';
import { Button, Throbber } from '../../components/ui';
import { api, del, enc, post } from '../../lib/api';
import { basename } from '../../lib/format';
import { mu } from '../../lib/machine';
import { toast, toastError } from '../../lib/store';
import { Select } from '../settings/kit';
import { translateText, usePrefs } from './browsing';
import { langChoice } from './languages';
import { Panel } from './Panel';
import { keepPicture } from './pictures';
import { useSavePlace } from './SaveButton';

export type ImageToolName = 'text' | 'translate' | 'cutout' | 'upscale';

/** What a press of an image tool in the menu asks for: the picture the desktop app read into a file of this computer. */
export interface ImageJob {
  /** Counts up, so a second press on the same picture starts again. */
  n: number;
  tool: ImageToolName;
  path: string;
  name: string;
  /** The page it came from, and the languages that page and the app are in (for text the reader cannot tell the script of). */
  url: string;
  hints: string[];
}

const BASE = '/api/browser/browsing/image';
const fileUrl = (p: string) => mu(`${BASE}/file?path=${enc(p)}`);

/** The picture and what was made of it go from the temporary folder (the server drops them after ten minutes by itself). */
export const discardJob = (j: ImageJob | null) => {
  if (j) void del(`${BASE}/file?path=${enc(j.path)}`).catch(() => {});
};

const READ_OPTIONS: { value: ReadLang; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'latin', label: 'Latin letters, Chinese, Japanese' },
  { value: 'el', label: 'Greek' },
  { value: 'cyrillic', label: 'Cyrillic' },
  { value: 'ar', label: 'Arabic' },
  { value: 'ko', label: 'Korean' },
];
const LANG_OPTIONS = TRANSLATE_LANGS.map((l) => ({ value: l.code, label: <span translate="no">{langChoice(l)}</span> }));
const SCALES = [
  { value: '2', label: '2×' },
  { value: '4', label: '4×' },
];

const TITLES: Record<ImageToolName, string> = { text: 'Text in image', translate: 'Translate text in image', cutout: 'Remove background', upscale: 'Make larger' };

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** What reading in this language still downloads, in MB (0: all there). */
function textNeed(s: ImageToolsState, lang: ReadLang): number {
  const t = s.text;
  const own = lang === 'auto' ? 'latin' : lang;
  return (t.packages ? 0 : t.packagesMb) + (t.rec[own] && (own !== 'latin' || t.det) ? 0 : t.mb[own]);
}

/** A line of small text under what it is about (the column pads its sides already). */
function Note({ children }: { children: ReactNode }) {
  return <div className="text-[12.5px] leading-relaxed text-fg-3">{children}</div>;
}

/** A picture on a squared ground, so what is see-through shows. */
function Picture({ src, alt, grid }: { src: string; alt: string; grid?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-lg border border-line ${grid ? 'bg-[repeating-conic-gradient(var(--bg-2)_0%_25%,var(--bg)_0%_50%)] [background-size:16px_16px]' : 'bg-bg-2'}`}>
      <img src={src} alt={alt} className="mx-auto block max-h-[40vh] max-w-full object-contain" />
    </div>
  );
}

export function ImageToolsPanel({ job, onClose }: { job: ImageJob; onClose: () => void }) {
  const where = useSavePlace();
  const [state, setState] = useState<ImageToolsState | null>(null);
  const [settingUp, setSettingUp] = useState(false);
  const [consent, setConsent] = useState(false);
  const [lang, setLang] = useState<ReadLang>('auto');
  const [scale, setScale] = useState('2');
  const [asked, setAsked] = useState<'local' | 'model'>('local');
  const [wantTranslation, setWantTranslation] = useState(job.tool === 'translate');
  const [to, setTo] = useState(() => usePrefs.getState().prefs?.translateTo ?? 'en');
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState<ImageText | null>(null);
  const [made, setMade] = useState<ImageMade | null>(null);
  const [error, setError] = useState('');
  const [translation, setTranslation] = useState<{ state: 'busy' } | { state: 'done'; text: string; model: string } | { state: 'error'; error: string } | null>(null);
  const [copied, setCopied] = useState('');
  const ran = useRef('');

  const load = () => api<ImageToolsState>(`${BASE}/state`).then(setState, () => {});
  useEffect(() => void load(), []);
  // The set-up goes on by itself once asked: until it ends (and while something is read or made), its step shows.
  const installing = settingUp || (!!state && !state.ready && state.installing);
  useEffect(() => {
    if (!busy && !installing) return;
    const t = setInterval(() => void load(), 1200);
    return () => clearInterval(t);
  }, [busy, installing]);

  const textual = job.tool === 'text' || job.tool === 'translate';
  const need = state && textual ? textNeed(state, lang) : 0;
  // Read it with <model> needs none of the tools here.
  const gate: 'loading' | 'setup' | 'cannot' | 'download' | 'ready' = !state ? 'loading' : textual && asked === 'model' ? 'ready' : !state.ready ? (state.canSetUp ? 'setup' : 'cannot') : need > 0 && !consent ? 'download' : 'ready';

  // Run when the tools are there (and again for another language or size).
  const key = `${job.n}|${lang}|${scale}|${asked}`;
  useEffect(() => {
    if (gate !== 'ready' || ran.current === key) return;
    ran.current = key;
    let live = true;
    setBusy(true);
    setError('');
    setCopied('');
    const done = () => live && setBusy(false);
    if (textual) {
      setText(null);
      setTranslation(null);
      post<ImageText>(`${BASE}/text`, { path: job.path, lang, hints: job.hints, ...(asked === 'model' ? { via: 'model' } : {}) }).then(
        (r) => {
          if (!live) return;
          setText(r);
          done();
          // Copy text in image copies it: the press was the person's own. A browser that wants a click first leaves the Copy button.
          if (job.tool === 'text' && r.text) void navigator.clipboard?.writeText(r.text).then(() => (toast('Copied the text', 'ok'), setCopied('text')), () => {});
        },
        (e) => (live && setError(msg(e)), done()),
      );
    } else {
      setMade(null);
      post<ImageMade>(`${BASE}/${job.tool}`, { path: job.path, scale: Number(scale) }).then(
        (r) => (live && setMade(r), done()),
        (e) => (live && setError(msg(e)), done()),
      );
    }
    return () => {
      live = false;
    };
  }, [gate, key]);

  // The words go to the model that translates, after the press on Translate.
  const translating = wantTranslation && !!text?.text;
  useEffect(() => {
    if (!translating || !text) return;
    let live = true;
    setTranslation({ state: 'busy' });
    translateText(text.text, to).then(
      (r) => live && setTranslation({ state: 'done', text: r.text, model: r.model }),
      (e) => live && setTranslation({ state: 'error', error: msg(e) }),
    );
    return () => {
      live = false;
    };
  }, [translating, text, to]);

  const copy = (what: string, words: string) =>
    void navigator.clipboard?.writeText(words).then(
      () => (setCopied(what), toast(what === 'translation' ? 'Copied the translation' : 'Copied the text', 'ok')),
      () => toast('Could not copy', 'error'),
    );
  const copyPicture = async () => {
    if (!made) return;
    try {
      const blob = await (await fetch(fileUrl(made.path), { credentials: 'same-origin' })).blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied('picture');
      toast('Copied the picture', 'ok');
    } catch (e) {
      toastError(e);
    }
  };
  const setUp = () => {
    setSettingUp(true);
    post(`/api/images/local/setup`)
      .catch(toastError)
      .then(load)
      .finally(() => setSettingUp(false));
  };
  const code = isTranslateLang(to) ? to : 'en';
  // The picture itself goes to a model that sees pictures: only on this press, and the line under it says so.
  const withModel = state?.vision ? (
    <div className="space-y-1.5">
      <Button size="sm" variant="secondary" icon={<Eye size={14} />} onClick={() => setAsked('model')}>
        {tr(`Read it with ${state.vision.model}`)}
      </Button>
      <Note>{tr(`Read it with ${state.vision.model} sends the picture itself to that model.`)}</Note>
    </div>
  ) : null;
  const step = state?.step && (busy || installing) ? state.step : '';

  return (
    <Panel title={TITLES[job.tool]} onClose={onClose}>
      <div className="space-y-3 p-4">
        <Picture src={fileUrl(job.path)} alt={job.name} />
        <div translate="no" className="truncate text-[12px] text-fg-3">
          {job.name}
        </div>

        {gate === 'setup' && state && (
          <div className="space-y-2 rounded-lg bg-bg-2 p-3 text-[13px] leading-relaxed text-fg-2">
            <div>{installing ? 'Setting up the picture tools…' : tr(`Setting up the picture tools downloads about ${state.setupMb} MB once. They run on this computer, and your pictures stay on it.`)}</div>
            {state.error && !installing && <div className="text-err">{state.error}</div>}
            {step && (
              <div translate="no" className="text-fg-3" role="status">
                {step}
              </div>
            )}
            <Button size="sm" variant="primary" disabled={installing} onClick={setUp} icon={installing ? <Throbber size={14} /> : undefined}>
              Set up
            </Button>
          </div>
        )}
        {gate === 'cannot' && <div className="rounded-lg bg-bg-2 p-3 text-[13px] leading-relaxed text-fg-2">{state?.why ?? 'The picture tools cannot be set up on this computer.'}</div>}
        {textual && (gate === 'setup' || gate === 'cannot') && state && (state.vision ? withModel : <Note>Or add a model that sees pictures in Settings → Models, and it can read the text.</Note>)}
        {gate === 'download' && state && (
          <div className="space-y-2 rounded-lg bg-bg-2 p-3 text-[13px] leading-relaxed text-fg-2">
            <div>{tr(`Reading text downloads about ${need} MB once: ${state.text.model} and what runs it. After that it works with no connection, on this computer.`)}</div>
            <Button size="sm" variant="primary" onClick={() => setConsent(true)}>
              Download and read
            </Button>
          </div>
        )}
        {gate === 'loading' && (
          <div className="flex items-center gap-2 text-[13px] text-fg-3">
            <Throbber size={16} />
          </div>
        )}

        {busy && (
          <div className="flex items-center gap-2 text-[13px] text-fg-3" role="status">
            <Throbber size={16} />
            <span translate="no">{step || (textual ? tr('Reading…') : job.tool === 'cutout' ? tr('Removing the background…') : tr('Making it larger…'))}</span>
          </div>
        )}
        {error && !busy && <div className="text-[13.5px] leading-snug text-err">{error}</div>}

        {textual && text && !busy && (
          <>
            {text.text ? (
              <div translate="no" className="max-h-72 overflow-y-auto rounded-lg bg-bg-2 px-3 py-2 text-[14px] leading-relaxed whitespace-pre-wrap select-text">
                {text.text}
              </div>
            ) : (
              <div className="text-[13px] text-fg-3">No text found in this picture.</div>
            )}
            <div translate="no" className="text-[11.5px] text-fg-3">
              {text.model}
            </div>
            {(text.low || !text.text) && <Note>{text.text ? 'The reading is not sure of this text: check it against the picture.' : 'The text reader found nothing here.'}</Note>}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" disabled={!text.text} icon={copied === 'text' ? <Check size={14} /> : <Copy size={14} />} onClick={() => copy('text', text.text)}>
                Copy
              </Button>
              {!wantTranslation && (
                <Button size="sm" variant="secondary" disabled={!text.text} icon={<Languages size={14} />} onClick={() => setWantTranslation(true)}>
                  Translate
                </Button>
              )}
            </div>
            {(text.low || !text.text) && asked === 'local' && withModel}
          </>
        )}
        {textual && gate === 'ready' && (
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-[13px] text-fg-2">Language of the text</span>
            <Select<ReadLang> label="Language of the text" value={lang} options={READ_OPTIONS} onChange={(v) => (setAsked('local'), setLang(v))} width={220} />
          </div>
        )}

        {wantTranslation && textual && text?.text && !busy && (
          <div className="space-y-2 border-t border-line pt-3">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 text-[13px] text-fg-2">Translate into</span>
              <Select<string> label="Translate into" value={code} options={LANG_OPTIONS} onChange={setTo} width={200} />
            </div>
            {translation?.state === 'busy' && (
              <div className="flex items-center gap-2 text-[13px] text-fg-3" role="status">
                <Throbber size={16} />
                Translating…
              </div>
            )}
            {translation?.state === 'error' && <div className="text-[13.5px] leading-snug text-err">{translation.error}</div>}
            {translation?.state === 'done' && (
              <>
                <div translate="no" className="max-h-72 overflow-y-auto rounded-lg bg-bg-2 px-3 py-2 text-[14px] leading-relaxed whitespace-pre-wrap select-text">
                  {translation.text}
                </div>
                <div translate="no" className="text-[11.5px] text-fg-3">
                  {translation.model}
                </div>
                <Button size="sm" variant="secondary" icon={copied === 'translation' ? <Check size={14} /> : <Copy size={14} />} onClick={() => copy('translation', translation.text)}>
                  Copy translation
                </Button>
              </>
            )}
            <Note>
              {tr(`The words in the picture (not the picture) go to ${state?.helper ?? 'the translation model'} to be translated.`)}
            </Note>
          </div>
        )}

        {!textual && made && !busy && (
          <>
            <Picture src={fileUrl(made.path)} alt={job.tool === 'cutout' ? tr('The picture with its background removed') : tr('The picture made larger')} grid={job.tool === 'cutout'} />
            <div translate="no" className="text-[11.5px] text-fg-3">
              {made.w}×{made.h} · {made.model}
            </div>
            {made.why && <Note>{made.why}</Note>}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" icon={copied === 'picture' ? <Check size={14} /> : <Copy size={14} />} onClick={() => void copyPicture()}>
                Copy
              </Button>
              <Button size="sm" variant="secondary" icon={<Save size={14} />} title={where.name ? tr(`Save the picture to ${where.name}`) : tr('Save the picture to your files, with no project')} onClick={() => void keepPicture({ path: made.path, url: job.url }, where)}>
                Save to a project
              </Button>
              <a href={fileUrl(made.path)} download={basename(made.path)} className="press inline-flex h-8 items-center justify-center gap-1.5 rounded-[10px] bg-bg-2 px-3 text-[13px] font-medium text-fg ring-1 ring-line-2 ring-inset transition duration-150 hover:bg-bg-3">
                <Download size={14} />
                Download
              </a>
            </div>
          </>
        )}
        {job.tool === 'upscale' && gate === 'ready' && (
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-[13px] text-fg-2">How much larger</span>
            <Select<string> label="How much larger" value={scale} options={SCALES} onChange={setScale} width={100} />
          </div>
        )}
        {!textual && gate === 'ready' && <Note>Made on this computer with the picture tools: nothing is sent anywhere.</Note>}
        {textual && gate === 'ready' && !wantTranslation && asked === 'local' && <Note>Read on this computer: the picture goes nowhere.</Note>}
        {textual && text?.via === 'model' && !busy && <Note>{tr(`${text.model} read this: the picture was sent to it.`)}</Note>}
      </div>
    </Panel>
  );
}
