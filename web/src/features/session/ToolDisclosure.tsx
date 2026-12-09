import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cx } from '../../components/ui';
import { motionFull } from '../../lib/motion';
import { TOOL_ATTR } from './reveal';
import './tool-disclosure.css';

/** A tool's line stays in place while its result unfolds below. Keep the result mounted through a collapse. */
export function ToolDisclosure({ open, forceOpen = false, onOpenChange, line, children, toolId }: {
  open: boolean;
  forceOpen?: boolean;
  onOpenChange: (open: boolean) => void;
  line: ReactNode;
  children: () => ReactNode;
  /** The step's id, for the page to find it (a chip that points at the step scrolls to it). */
  toolId?: string;
}) {
  const expanded = open || forceOpen;
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const chevron = useRef<SVGSVGElement>(null);
  const [motionTarget, setMotionTarget] = useState<boolean | null>(null);
  const moving = motionTarget === expanded;

  useLayoutEffect(() => {
    if (motionTarget === null) return;
    const animations = moving
      ? [...(panel.current?.getAnimations?.() ?? []), ...(chevron.current?.getAnimations?.() ?? [])]
      : [];
    if (!animations.length) {
      setMotionTarget(null);
      return;
    }
    // A mode change cancels the CSS transitions. A reversal takes over from the current frame.
    let current = true;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (current) setMotionTarget(null);
    });
    return () => {
      current = false;
    };
  }, [motionTarget, moving]);

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    const next = !open;
    const nextExpanded = next || forceOpen;
    if (nextExpanded !== expanded) {
      if (!nextExpanded && panel.current?.contains(document.activeElement)) event.currentTarget.focus({ preventScroll: true });
      if (motionFull()) {
        // Establish the current style even when the tool's group was just opened.
        panel.current?.getBoundingClientRect();
        setMotionTarget(nextExpanded);
      } else setMotionTarget(null);
    }
    onOpenChange(next);
  };

  return (
    <div className="tl-item tool-disclosure" data-moving={moving || undefined} {...{ [TOOL_ATTR]: toolId }}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={expanded}
        aria-controls={id}
        className={cx('group flex min-h-8 w-full items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-bg-2', expanded && 'bg-bg-2')}
      >
        {line}
        <ChevronRight
          ref={chevron}
          size={14}
          aria-hidden
          className={cx('tool-disclosure-chevron shrink-0 text-fg-3', expanded ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100')}
        />
      </button>
      <div ref={panel} id={id} className="tool-disclosure-result" data-open={expanded || undefined} inert={!expanded}>
        {(expanded || moving) && <div>{children()}</div>}
      </div>
    </div>
  );
}
