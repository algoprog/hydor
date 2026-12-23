// Above the message box of a session whose model Anthropic paused for its account (a 403, with usage left): until when,
// when the session goes on by itself, and the other agents it can continue in now. It is no usage limit, and no other
// account takes the session for it (server/sessions.ts afterModelPaused), so it never offers one.
import { ArrowRightLeft, CirclePause, Clock3 } from 'lucide-react';
import type { SessionSummary } from '@shared/types';
import { del, enc, post } from '../../lib/api';
import { untilText } from '../../lib/format';
import { toastError } from '../../lib/store';
import { modelLabel, type ProgramTarget } from '../../components/AgentPickers';
import { Button, cx } from '../../components/ui';
import { LOCALE } from '../../i18n/locale';
import { useTicking } from '../usage/LimitReset';
import { useOtherAgents } from './handoff-targets';

/** Whether the pause still holds: it said no end, or that is still to come. */
export const pauseHolds = (p: SessionSummary['modelPaused'], now = Date.now()): p is NonNullable<SessionSummary['modelPaused']> => !!p && (p.until === undefined || p.until > now);

/** "Opus 5.6" for claude-opus-5-6, as people know it. */
export function modelName(id: string): string {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?![\d])/.exec(id);
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : modelLabel(undefined, id);
}

/** "22:54", with the day when it is not today. */
function clock(at: number): string {
  const d = new Date(at);
  const today = d.toDateString() === new Date().toDateString();
  return d.toLocaleString(LOCALE, { hour: '2-digit', minute: '2-digit', ...(today ? {} : { day: 'numeric', month: 'short' }) });
}

export function ModelPausedNotice({ s, onContinue, className }: { s: SessionSummary; onContinue: (t: ProgramTarget) => void; className?: string }) {
  const others = useOtherAgents(s).slice(0, 3);
  useTicking(true);
  const p = s.modelPaused;
  if (!pauseHolds(p)) return null;
  const model = p.model ? modelName(p.model) : 'this model';
  return (
    <div className={cx('anim-expand flex gap-3 rounded-2xl border border-warn/30 bg-warn/8 px-4 py-2.5 text-[13.5px]', className)} role="status">
      <CirclePause size={15} className="mt-[3px] shrink-0 text-warn" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-[min(100%,15rem)] flex-1 leading-snug">
            <div className="font-medium">{`Anthropic paused ${model} for this account`}</div>
            <div className="text-[12.5px] text-fg-2">
              {p.until ? `Until ${clock(p.until)}, ${untilText(p.until)}. This is not a usage limit.` : 'It did not say until when. This is not a usage limit.'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!s.resumeAt && p.until && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Clock3 size={14} />}
                onClick={() => post(`/api/sessions/${enc(s.key)}/resume-at`, { at: p.until! + 60_000 }).catch(toastError)}
                title="Sends “Continue where you left off.” a minute after the pause ends"
              >
                Resume when it ends
              </Button>
            )}
            {others.map((t) => (
              <Button key={`${t.agent}:${t.acp ?? ''}`} size="sm" variant="secondary" icon={<ArrowRightLeft size={14} />} onClick={() => onContinue(t)}>
                {`Continue in ${t.name}`}
              </Button>
            ))}
          </div>
        </div>
        {s.resumeAt && (
          <div className="mt-2 flex items-center gap-1.5 border-t border-warn/20 pt-2 text-[12.5px] text-fg-2">
            <Clock3 size={13} className="shrink-0 text-busy" />
            <span className="min-w-0 flex-1">
              This session continues by itself <span className="font-medium text-fg">{untilText(s.resumeAt)}</span>.
            </span>
            <button onClick={() => del(`/api/sessions/${enc(s.key)}/resume-at`).catch(toastError)} className="-my-1 shrink-0 rounded-md px-2 py-1 text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg">
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
