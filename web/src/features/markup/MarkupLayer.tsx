// Mark up: the layer and its bar together, for the places that show a page and have room for both (a web app's pane, Preview, the Browser
// page's floating layer). The layer fills the box it is put in (which must be positioned); the bar sits over its top, or, with `barHost`,
// in a place of the page's own (Preview keeps it under its toolbar, where a scaled-down page would shrink it).
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../../components/ui';
import { MarkupBar } from './MarkupBar';
import { MarkupSheet } from './MarkupSheet';
import type { MarkupSurface, MarkupTarget } from './surface';
import { useMarkup } from './useMarkup';

export function MarkupLayer({ surface, targets, onClose, barHost, barClass }: { surface: MarkupSurface; targets: MarkupTarget[]; onClose: () => void; barHost?: HTMLElement | null; barClass?: string }) {
  const md = useMarkup(surface);
  // Esc leaves, unless it is closing a note being typed.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement | null)?.closest?.('input,textarea')) return;
      onClose();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  const bar = <MarkupBar md={md} targets={targets} onClose={onClose} onSent={onClose} className={cx(!barHost && 'absolute top-2 right-2 left-2 z-20 mx-auto max-w-[680px]', barClass)} />;
  return (
    <>
      <MarkupSheet md={md} />
      {barHost ? createPortal(bar, barHost) : bar}
    </>
  );
}
