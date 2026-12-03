// The answer UI for how to say words and names: a respelling with the stressed syllable marked, IPA, each hard sound
// compared to a familiar one, similar words that sound different, common mistakes, and listening at normal and slow
// speed (shared/answer-ui/learn.ts has what it takes).
import { useMemo, useState } from 'react';
import { Snail, Volume2, X } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, Head, isObj, Md, num, Section, speak, SpeakBtn, str, words as list, type Data } from '../kit';

interface Word {
  word: string;
  respelling: string;
  ipa: string;
  language: string;
  meaning: string;
  syllables: string[];
  stress: number | null;
  sounds: { spelling: string; say: string; like: string }[];
  pairs: { word: string; respelling: string; note: string }[];
  mistakes: string[];
  tip: string;
  lang: string;
  say: string;
}

function readWords(data: Data): Word[] {
  return arr(data.words ?? data.names ?? data.items)
    .map((w) => (isObj(w) ? w : { word: w }))
    .map((w) => ({
      word: str(w.word ?? w.name ?? w.term).trim(),
      respelling: str(w.respelling ?? w.respell ?? w.phonetic ?? w.sounds_like).trim(),
      ipa: str(w.ipa).trim().replace(/^\/|\/$|^\[|\]$/g, ''),
      language: str(w.language ?? w.origin),
      meaning: str(w.meaning ?? w.means),
      syllables: list(w.syllables),
      stress: num(w.stress),
      sounds: arr(w.sounds)
        .filter(isObj)
        .map((s) => ({ spelling: str(s.spelling ?? s.letters ?? s.sound), say: str(s.say ?? s.as ?? s.how), like: str(s.like ?? s.as_in ?? s.compare) }))
        .filter((s) => s.spelling),
      pairs: arr(w.pairs ?? w.minimal_pairs ?? w.similar)
        .map((p) => (isObj(p) ? p : { word: p }))
        .map((p) => ({ word: str(p.word).trim(), respelling: str(p.respelling ?? p.phonetic), note: str(p.note ?? p.text) }))
        .filter((p) => p.word),
      mistakes: list(w.mistakes ?? w.common_mistakes),
      tip: str(w.tip ?? w.note),
      lang: str(w.lang ?? w.language_code),
      say: str(w.say ?? w.speak),
    }))
    .filter((w) => w.word);
}

/** The respelling's syllables, and which one is stressed: the capitals, or the one `stress` names (from 1). */
function syllablesOf(w: Word): { parts: string[]; stressed: number | null } {
  const parts = w.respelling ? w.respelling.split(/[-·•–\s]+/).filter(Boolean) : [];
  let stressed: number | null = w.stress !== null && w.stress >= 1 && w.stress <= Math.max(parts.length, w.syllables.length) ? w.stress - 1 : null;
  if (stressed === null && parts.length > 1) {
    const caps = parts.findIndex((p) => p.length > 1 && p === p.toUpperCase() && /[A-Z]/.test(p));
    if (caps >= 0 && parts.filter((p) => p === p.toUpperCase() && /[A-Z]/.test(p)).length === 1) stressed = caps;
  }
  return { parts, stressed };
}

const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Says words at a given speed in a language (the device's own voices, as kit's speak does, but a rate of its own). */
function speakAt(text: string, language: string | undefined, rate: number) {
  if (rate === 1) return speak(text, language);
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate;
    if (language) {
      u.lang = language;
      const v = synth.getVoices().find((x) => x.lang.toLowerCase().startsWith(language.toLowerCase()));
      if (v) u.voice = v;
    }
    synth.speak(u);
  } catch {}
}

function Syllables({ w }: { w: Word }) {
  const { parts, stressed } = syllablesOf(w);
  const written = w.syllables.length === parts.length ? w.syllables : [];
  if (!parts.length) return null;
  return (
    <div className="flex flex-wrap items-end gap-x-1 gap-y-2" role="group" aria-label={w.respelling}>
      {parts.map((p, i) => (
        <span key={i} className="flex items-end gap-1">
          {i > 0 && (
            <span className="pb-1 text-fg-3" aria-hidden>
              ·
            </span>
          )}
          <span className={cx('flex min-w-[2.25rem] flex-col items-center rounded-lg border px-2 py-1 text-center', stressed === i ? 'border-accent bg-accent-soft' : 'border-line bg-bg-1')}>
            {written[i] && <span className="text-[11.5px] text-fg-3">{written[i]}</span>}
            <span className={cx('text-[17px] leading-tight tracking-wide', stressed === i ? 'font-bold text-accent' : 'font-medium')}>{stressed === i ? p.toUpperCase() : p.toLowerCase()}</span>
            {stressed === i && <span className="text-[10.5px] font-semibold tracking-wide text-accent uppercase">{tr('stress')}</span>}
          </span>
        </span>
      ))}
    </div>
  );
}

function WordCard({ w, language, done, nested }: { w: Word; language: string; done: boolean; nested: boolean }) {
  const [playing, setPlaying] = useState<'normal' | 'slow' | null>(null);
  const lang = w.lang || language || undefined;
  const text = w.say || w.word;
  const play = (rate: number, which: 'normal' | 'slow') => {
    setPlaying(which);
    speakAt(text, lang, rate);
    setTimeout(() => setPlaying(null), which === 'slow' ? 2200 : 1200);
  };
  const hear = done && canSpeak();
  return (
    <div className={cx('min-w-0', nested && 'rounded-xl border border-line bg-bg-1/60 p-3.5')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h4 className="m-0 min-w-0 grow basis-40 text-[26px] leading-tight font-semibold tracking-tight">
          <span translate="no">{w.word}</span>
          {w.language && <Chip className="ml-2 align-middle">{w.language}</Chip>}
        </h4>
        {hear && (
          <div className="flex shrink-0 items-center gap-1.5">
            <Btn primary onClick={() => play(1, 'normal')} icon={<Volume2 size={14} />}>
              {playing === 'normal' ? tr('Playing…') : tr('Listen')}
            </Btn>
            <Btn onClick={() => play(0.5, 'slow')} icon={<Snail size={14} />}>
              {playing === 'slow' ? tr('Playing…') : tr('Slow')}
            </Btn>
          </div>
        )}
      </div>
      {w.meaning && <div className="mt-0.5 text-[13.5px] text-fg-2">{w.meaning}</div>}
      <div className="mt-3 space-y-2.5">
        <Syllables w={w} />
        {w.ipa && (
          <div className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
            <span className="text-[11.5px] font-medium text-fg-3">{tr('IPA')}</span>
            <span className="text-fg-2" translate="no">
              /{w.ipa}/
            </span>
          </div>
        )}
      </div>
      {w.sounds.length > 0 && (
        <Section title={tr('The tricky sounds')} className="mt-4">
          <ul className="m-0 list-none space-y-1.5 p-0">
            {w.sounds.map((s, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-[13.5px]">
                <span className="shrink-0 rounded-md bg-bg-2 px-2 py-0.5 font-mono text-[13px] font-semibold" translate="no">
                  {s.spelling}
                </span>
                <span className="min-w-0 grow basis-48">
                  {s.say}
                  {s.like && <span className="text-fg-3">{s.say ? ': ' : ''}{s.like}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {w.pairs.length > 0 && (
        <Section title={tr('Easy to mix up with')} className="mt-4">
          <ul className="m-0 list-none space-y-1 p-0">
            {w.pairs.map((p, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13.5px]">
                <span className="font-semibold" translate="no">
                  {p.word}
                </span>
                {p.respelling && <span className="text-fg-2">{p.respelling}</span>}
                {done && <SpeakBtn text={p.word} lang={lang} />}
                {p.note && <span className="min-w-0 grow basis-40 text-fg-3">{p.note}</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {w.mistakes.length > 0 && (
        <Section title={tr('Common mistakes')} className="mt-4">
          <ul className="m-0 list-none space-y-1 p-0">
            {w.mistakes.map((m, i) => (
              <li key={i} className="flex items-start gap-2 text-[13.5px]">
                <X size={14} className="mt-0.5 shrink-0 text-err" aria-hidden />
                <span className="min-w-0">{m}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {w.tip && <Md text={w.tip} className="mt-3 border-l-2 border-accent pl-3 text-[13.5px] text-fg-2" />}
    </div>
  );
}

export function Pronunciation({ data, done }: { data: Data; done: boolean }) {
  const words = useMemo(() => readWords(data), [data]);
  const language = str(data.lang ?? data.language_code);
  return (
    <Card>
      <Head title={data.title} sub={data.subtitle ?? data.intro} />
      {words.length === 0 ? (
        <div className="py-6 text-center text-[13px] text-fg-3">{tr('The words are still being written.')}</div>
      ) : (
        <div className="space-y-3">
          {words.map((w, i) => (
            <WordCard key={i} w={w} language={language} done={done} nested={words.length > 1} />
          ))}
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}
