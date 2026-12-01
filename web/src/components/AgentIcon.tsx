import { useId } from 'react';
import type { Agent } from '@shared/types';
import { CurrentOmega, MARK_BOX } from './Logo';
import { cx } from './ui';

/** Custom, the app's own agent: the app's mark without its tile, the Ω in the sea's colours; a stream runs through it while it works. */
function CustomMark({ size, className, working }: { size: number; className?: string; working?: boolean }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox={MARK_BOX} className={cx('shrink-0 text-fg-2', className)} aria-label="Custom" role="img">
      <CurrentOmega id={id} running={working} />
    </svg>
  );
}

/** Grok Build, xAI's agent: a ring with a slash through it, drawn like the other marks. */
function GrokMark({ size, className, spinning }: { size: number; className?: string; spinning?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cx('shrink-0 text-info', spinning && 'spin-gentle', className)} aria-label="Grok Build" role="img">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17.6 5.6A8.2 8.2 0 1 0 20.2 12" />
        <path d="M8.6 15.4 20.4 3.6" />
      </g>
    </svg>
  );
}

/** Antigravity CLI, Google's agent: a four-pointed star with curved sides (the Gemini plans people look for), drawn here, not Google's logo. */
function AntigravityMark({ size, className, spinning }: { size: number; className?: string; spinning?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cx('shrink-0 text-info', spinning && 'spin-gentle', className)} aria-label="Antigravity CLI" role="img">
      <path
        d="M12 2.6C12.6 8.3 15.7 11.4 21.4 12 15.7 12.6 12.6 15.7 12 21.4 11.4 15.7 8.3 12.6 2.6 12 8.3 11.4 11.4 8.3 12 2.6Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Small agent marks: a starburst for Claude Code, a knot for Codex, a ring and slash for Grok Build ('grok' for its
 * accounts; its ACP agent by name), a four-pointed star for Antigravity CLI ('antigravity' for its sign-in, its ACP agent
 * by name), a letter on a tile for other ACP agents; `spinning` turns it slowly while it works.
 */
export function AgentIcon({ agent, size = 16, className, spinning, name }: { agent: Agent | 'grok' | 'antigravity'; size?: number; className?: string; spinning?: boolean; name?: string }) {
  if (agent === 'grok' || (agent === 'acp' && name && /^grok\b/i.test(name.trim()))) return <GrokMark size={size} className={className} spinning={spinning} />;
  if (agent === 'antigravity' || (agent === 'acp' && name && /^antigravity\b/i.test(name.trim()))) return <AntigravityMark size={size} className={className} spinning={spinning} />;
  // Custom was once called Console.
  if (agent === 'acp' && (name === 'Custom' || name === 'Console')) return <CustomMark size={size} className={className} working={spinning} />;
  if (agent === 'acp') {
    // Another agent (Gemini CLI, OpenCode…): its first letter on a rounded tile.
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className={cx('shrink-0 text-info', spinning && 'spin-gentle', className)} aria-label={name ?? 'Agent'} role="img">
        <rect x="3" y="3" width="18" height="18" rx="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
        <text x="12" y="16.2" textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor" fontFamily="ui-sans-serif, system-ui, sans-serif">
          {(name?.trim()[0] ?? 'A').toUpperCase()}
        </text>
      </svg>
    );
  }
  if (agent === 'claude') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className={cx('shrink-0 text-claude', spinning && 'spin-gentle', className)} aria-label="Claude Code" role="img">
        <g stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
          <path d="M12 3.2v5.1M12 15.7v5.1M3.2 12h5.1M15.7 12h5.1M5.8 5.8l3.6 3.6M14.6 14.6l3.6 3.6M18.2 5.8l-3.6 3.6M9.4 14.6l-3.6 3.6" />
        </g>
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cx('shrink-0 text-codex', spinning && 'spin-gentle', className)} aria-label="Codex" role="img">
      <path
        d="M12 2.8 19.8 7.3v9.4L12 21.2 4.2 16.7V7.3Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="m9 10 2.4 2L9 14M13 14.2h2.6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** An agent's name; an ACP session's comes with it (`acpName`). */
export const agentName = (a: Agent, acpName?: string) => (a === 'claude' ? 'Claude Code' : a === 'codex' ? 'Codex' : (acpName ?? 'Agent'));
