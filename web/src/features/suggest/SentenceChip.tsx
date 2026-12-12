// Whole sentences (a preview): the chip over a corrected sentence, in the look of a typo's chip (the amber bar, the app's surface): the
// corrected sentence with what changed in bold, the Tab key that puts every change in, and × that leaves the sentence as typed (Esc does too).
// It is the package's Layer, so it sits above the first changed word (or below it), inside the screen, and never takes the focus.
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Layer } from 'grayling/react';
import { Kbd } from '../../components/ui';
import { attributes, classes, labels } from './look';
import { pieces, type Showing } from './sentence';

/** Whether the screen has no hover (a phone or a tablet): there is no Tab key to show, and the chip is the button. */
function useTouch(): boolean {
  const [touch, setTouch] = useState(() => typeof matchMedia === 'function' && matchMedia('(hover:none)').matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const q = matchMedia('(hover:none)');
    const on = () => setTouch(q.matches);
    on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return touch;
}

export function SentenceChip({ showing, anchor, within, onAccept, onDismiss }: { showing: Showing; anchor: () => DOMRect | null; within: () => Element | null; onAccept: () => void; onDismiss: () => void }) {
  const touch = useTouch();
  const { text, changed } = showing.chip;
  return (
    <Layer anchor={anchor} within={within} classes={classes} attributes={attributes}>
      <div className={`${classes.chipBox} max-w-[min(36rem,calc(100vw-1.5rem))]`} data-sentence-chip="">
        <span aria-hidden="true" className={classes.chipBar} />
        <button type="button" tabIndex={-1} aria-label={labels.replace(text)} className={`${classes.chipPart} min-w-0 py-1.5 text-left leading-[1.45]`} onClick={onAccept}>
          <span translate="no" className="min-w-0 whitespace-pre-wrap break-words">
            {pieces(text, changed).map((p, i) =>
              p.changed ? (
                <span key={i} className={classes.chipStrong}>
                  {p.text}
                </span>
              ) : (
                <span key={i}>{p.text}</span>
              ),
            )}
          </span>
          {!touch && (
            <span className="shrink-0 self-start">
              <Kbd>{labels.tab()}</Kbd>
            </span>
          )}
        </button>
        <button type="button" tabIndex={-1} aria-label={labels.keep()} className={classes.chipClose} onClick={onDismiss}>
          <X size={13} aria-hidden="true" />
        </button>
      </div>
    </Layer>
  );
}
