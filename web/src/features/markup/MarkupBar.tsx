// Mark up: the bar over the page: the tools, undo and clear, a box for words about the whole page, Send, and the way out. Send goes to the
// session beside the page when there is one, and a menu offers another: a new session.
import { useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, MousePointerClick, Pencil, Send, Square, Trash2, Undo2, X } from 'lucide-react';
import { tr } from '../../i18n/runtime';
import { Button, cx, IconButton, inputCls, MenuItem, Popover, Segmented, Throbber } from '../../components/ui';
import type { Tool } from './state';
import type { MarkupTarget } from './surface';
import type { Markup } from './useMarkup';

const TOOLS: { value: Tool; label: string; title: string; icon: React.ReactNode }[] = [
  { value: 'pick', label: 'Pick', title: 'Pick a part of the page', icon: <MousePointerClick size={14} /> },
  { value: 'box', label: 'Box', title: 'Draw a box', icon: <Square size={14} /> },
  { value: 'arrow', label: 'Arrow', title: 'Draw an arrow', icon: <ArrowUpRight size={14} /> },
  { value: 'draw', label: 'Draw', title: 'Draw freely', icon: <Pencil size={14} /> },
];

/** `targets`: where Send can go, the first being what the button does; `onSent`: after a send went through (the layer is closed). */
export function MarkupBar({ md, targets, onClose, onSent, className }: { md: Markup; targets: MarkupTarget[]; onClose: () => void; onSent?: (target: MarkupTarget) => void; className?: string }) {
  const more = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false);
  const go = async (t: MarkupTarget) => {
    setMenu(false);
    if (await md.send(t.send)) onSent?.(t);
  };
  const first = targets[0];
  const hint = md.tool === 'pick' ? tr('Click a part of the page to pick it. ↑ ↓ widen and narrow it.') : md.tool === 'box' ? tr('Drag to draw a box.') : md.tool === 'arrow' ? tr('Drag from where the arrow starts to what it points at.') : tr('Draw freely with the pointer.');
  return (
    <div data-i18n="markup" className={cx('flex flex-col gap-1.5 rounded-2xl border border-line-2 bg-bg-1/95 p-2 shadow-xl backdrop-blur', className)} onPointerDown={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Segmented<Tool> size="sm" value={md.tool} onChange={md.setTool} options={TOOLS.map((t) => ({ value: t.value, title: tr(t.title), label: <span className="flex items-center gap-1.5">{t.icon}<span className="max-sm:hidden">{t.label}</span></span> }))} />
        <IconButton label="Undo the last mark" size="sm" disabled={!md.marks.length} onClick={md.undo}>
          <Undo2 size={14} />
        </IconButton>
        <IconButton label="Clear all marks" size="sm" disabled={!md.marks.length} onClick={md.clear}>
          <Trash2 size={14} />
        </IconButton>
        <span className="min-w-0 flex-1 truncate text-[12px] text-fg-3 max-md:hidden">{hint}</span>
        <IconButton label="Leave Mark up" size="sm" onClick={onClose} className="ml-auto">
          <X size={15} />
        </IconButton>
      </div>
      <div className="flex items-center gap-1.5">
        <input
          value={md.say}
          maxLength={2000}
          onChange={(e) => md.setSay(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && first && !md.sending) void go(first);
          }}
          placeholder={tr('Say what to change (optional)')}
          aria-label={tr('Say what to change (optional)')}
          className={cx(inputCls, 'h-8 min-w-0 flex-1 text-[13px]')}
        />
        <div className="flex shrink-0 items-center">
          <Button size="sm" variant="primary" icon={md.sending ? <Throbber size={13} /> : <Send size={13} />} disabled={md.sending || !first} onClick={() => first && void go(first)} className={cx(targets.length > 1 && 'rounded-r-none')}>
            {first?.label}
          </Button>
          {targets.length > 1 && (
            <>
              <button
                ref={more}
                type="button"
                aria-label={tr('Send somewhere else')}
                title={tr('Send somewhere else')}
                disabled={md.sending}
                onClick={() => setMenu((o) => !o)}
                className="inline-flex h-8 w-7 items-center justify-center rounded-r-lg border-l border-white/25 bg-accent text-accent-fg disabled:opacity-50"
              >
                <ChevronDown size={14} />
              </button>
              <Popover anchor={more} open={menu} onClose={() => setMenu(false)} align="end" width={230}>
                {targets.slice(1).map((t) => (
                  <MenuItem key={t.id} icon={<Send size={14} />} onClick={() => void go(t)}>
                    {t.label}
                  </MenuItem>
                ))}
              </Popover>
            </>
          )}
        </div>
      </div>
      {md.error && <div className="px-1 text-[12.5px] text-err">{md.error}</div>}
    </div>
  );
}
