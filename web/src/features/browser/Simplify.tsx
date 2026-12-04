// Simpler words and the reading aids, as the page shows them: the popover of levels (from the address bar's chip, or the
// right-click menu's Simpler words), and the rows in reader view's Aa panel (the level, Easy to read, the ruler,
// Explain hard words). The server rewrites the words (with the helper model) and reports the progress in the tab's
// `translation`, which says `kind: 'simplify'`.
import { Feather, GraduationCap } from 'lucide-react';
import { type BrowserTab, type ReaderPrefs } from '@shared/browser';
import { SIMPLIFY_LEVELS, type SimplifyLevel } from '@shared/reading';
import { Button, cx, Popover, Segmented, Switch, Throbber } from '../../components/ui';
import { setTerms, showOwnWords, simplifyTab } from './browsing';
import { pressQuiz } from './Quiz';

export const LEVEL_LABEL: Record<SimplifyLevel, string> = { plain: 'Plain', simple: 'Simple', 'very-simple': 'Very simple' };

/** Whether a tab's words are made simpler, or on their way to be. */
export const isSimplified = (tab: BrowserTab | undefined) => tab?.translation?.kind === 'simplify' && tab.translation.state !== 'failed';

const choose = (tab: BrowserTab, v: 'off' | SimplifyLevel) => void (v === 'off' ? showOwnWords(tab.id) : simplifyTab(tab.id, v));

/** What the model is doing with the tab's words, in a sentence (null when Simpler words is off). */
function Status({ tab }: { tab: BrowserTab }) {
  const t = tab.translation;
  if (t?.kind !== 'simplify') return null;
  const busy = t.state === 'translating';
  const words = busy ? `Rewriting… ${t.done} of ${t.total} parts` : t.state === 'failed' ? t.error || 'The page could not be rewritten' : t.model ? `Rewritten with ${t.model}` : 'Rewritten';
  return (
    <div className={cx('flex items-start gap-2 text-[12.5px] leading-snug', t.state === 'failed' ? 'text-err' : 'text-fg-3')} role="status">
      {busy && <Throbber size={14} className="mt-px shrink-0" />}
      <span className="tnum min-w-0 break-words">{words}</span>
    </div>
  );
}

/** The levels, what goes where, and Show original. */
export function SimplifyPopover({ anchor, open, onClose, tab }: { anchor: React.RefObject<HTMLElement | null>; open: boolean; onClose: () => void; tab: BrowserTab }) {
  const t = tab.translation?.kind === 'simplify' ? tab.translation : undefined;
  return (
    <Popover anchor={anchor} open={open} onClose={onClose} align="end" width={340} title="Simpler words">
      <div className="space-y-3 p-2.5" data-i18n="simplify">
        <div className="flex items-start gap-2.5">
          <Feather size={16} className="mt-0.5 shrink-0 text-fg-3" />
          <div className="min-w-0">
            <div className="text-[14px] font-medium">Simpler words</div>
            <div className="text-[12.5px] leading-snug text-fg-3">The words change where they stand, in the page’s own language.</div>
          </div>
        </div>
        <Segmented<'off' | SimplifyLevel> size="sm" value={t?.level ?? 'off'} onChange={(v) => choose(tab, v)} options={[{ value: 'off', label: 'Off' }, ...SIMPLIFY_LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))]} />
        {t && (
          <Button size="sm" variant="secondary" className="w-full" onClick={() => void showOwnWords(tab.id)}>
            {t.state === 'failed' ? 'Close' : 'Show original'}
          </Button>
        )}
        <Status tab={tab} />
        <div className="space-y-1 border-t border-line pt-2.5 text-[12px] leading-snug text-fg-3">
          <div>A simpler text may leave out detail: check what matters.</div>
          <div>{t?.model ? (tab.reader ? `The article’s text goes to ${t.model}, in pieces.` : `The page’s text goes to ${t.model}, in pieces.`) : 'A level sends the text, in pieces, to the helper model (Settings → Models).'}</div>
        </div>
      </div>
    </Popover>
  );
}

/** Reader view's Aa panel: the level, then how the text reads. */
export function ReaderAids({ tab, prefs, save }: { tab: BrowserTab; prefs: ReaderPrefs; save: (p: Partial<ReaderPrefs>) => void }) {
  const t = tab.translation?.kind === 'simplify' ? tab.translation : undefined;
  const job = tab.reading?.kind === 'terms' ? tab.reading : undefined;
  const terms = tab.terms;
  return (
    <div className="space-y-3.5" data-i18n="simplify">
      <div className="space-y-1.5 border-t border-line pt-3">
        <div className="text-[13px] text-fg-2">Simpler words</div>
        <Segmented<'off' | SimplifyLevel> size="sm" value={t?.level ?? 'off'} onChange={(v) => choose(tab, v)} options={[{ value: 'off', label: 'Off' }, ...SIMPLIFY_LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))]} />
        <Status tab={tab} />
      </div>
      <div className="space-y-2.5 border-t border-line pt-3">
        <div className="text-[12px] font-medium text-fg-3">Text</div>
        <label className="flex items-center gap-2.5 text-[13px] text-fg-2">
          <span className="min-w-0 flex-1">Easy to read</span>
          <Switch on={prefs.easy} label="Easy to read" onChange={(easy) => save({ easy })} />
        </label>
        <div className="flex items-center gap-2.5 text-[13px] text-fg-2">
          <span className="min-w-0 flex-1">Reading ruler</span>
          <Segmented<ReaderPrefs['ruler']>
            size="sm"
            value={prefs.ruler}
            onChange={(ruler) => save({ ruler })}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'band', label: 'Band' },
            ]}
          />
        </div>
        <label className="flex items-center gap-2.5 text-[13px] text-fg-2">
          <span className="min-w-0 flex-1">Explain hard words</span>
          <Switch on={!!terms} label="Explain hard words" onChange={(on) => void setTerms(tab.id, on)} />
        </label>
        {terms && job && (
          <div className={cx('flex items-start gap-2 text-[12.5px] leading-snug', job.state === 'failed' ? 'text-err' : 'text-fg-3')} role="status">
            {job.state === 'working' && <Throbber size={14} className="mt-px shrink-0" />}
            <span className="tnum min-w-0 break-words">{job.state === 'working' ? 'Looking for hard words…' : job.state === 'failed' ? job.error : terms.count ? `Words explained: ${terms.count}. Click one, or press Enter on it.` : 'No hard words found'}</span>
          </div>
        )}
        <div className="text-[12px] leading-snug text-fg-3">{job?.model ? `The article’s text went to ${job.model} to find the hard words.` : 'Simpler words and Explain hard words send the article’s text to the helper model.'}</div>
      </div>
      <div className="space-y-1.5 border-t border-line pt-3">
        <Button size="sm" variant="secondary" icon={<GraduationCap size={14} />} onClick={() => pressQuiz(tab)}>
          Quiz me
        </Button>
        <div className="text-[12px] leading-snug text-fg-3">Cards and a short quiz from the article, to keep on the Study page. They send the article’s text to the helper model.</div>
      </div>
    </div>
  );
}
