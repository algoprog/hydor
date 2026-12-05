// Compact presence bar for editor headers: shows live-sync status dot,
// up to 4 colored peer initial avatars with +N overflow, role tooltips, and click-to-jump.
import type { CollabPeer } from '@shared/collab';
import { cx } from './ui';

export interface CollabBarProps {
  peers: CollabPeer[];
  self?: CollabPeer | null;
  connected?: boolean;
  onJumpToPeer?: (peer: CollabPeer) => void;
  className?: string;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function roleLabel(role: CollabPeer['role']): string {
  if (role === 'edit') return 'editing';
  if (role === 'comment') return 'commenting';
  return 'viewing';
}

export function CollabBar({ peers, self, connected = true, onJumpToPeer, className }: CollabBarProps) {
  const remotePeers = self ? peers.filter((p) => p.peerId !== self.peerId) : peers;
  const visible = remotePeers.slice(0, 4);
  const overflow = remotePeers.length - visible.length;

  return (
    <div className={cx('inline-flex items-center gap-2 select-none', className)}>
      <span
        title={connected ? 'Live sync connected' : 'Reconnecting…'}
        aria-label={connected ? 'Live sync connected' : 'Reconnecting'}
        className={cx(
          'inline-block h-2 w-2 shrink-0 rounded-full transition-colors',
          connected ? 'bg-ok' : 'bg-fg-3/50 animate-pulse',
        )}
      />

      {visible.length > 0 && (
        <div className="flex items-center -space-x-1.5">
          {visible.map((peer) => {
            const label = `${peer.name} · ${roleLabel(peer.role)}`;
            const initials = initialsOf(peer.name);
            const commonClass = cx(
              'group relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold text-white ring-2 ring-bg transition-transform',
              onJumpToPeer && 'cursor-pointer hover:z-10 hover:scale-105 press',
            );
            const content = (
              <>
                <span translate="no">{initials}</span>
                <span
                  role="tooltip"
                  className="pointer-events-none absolute top-full left-1/2 z-30 mt-1.5 hidden -translate-x-1/2 rounded-md border border-line bg-elevated px-2 py-0.5 text-[11px] font-normal whitespace-nowrap text-fg shadow-[var(--shadow)] group-hover:block"
                >
                  <span translate="no">{peer.name}</span>
                  <span className="text-fg-3"> · {roleLabel(peer.role)}</span>
                </span>
              </>
            );

            return onJumpToPeer ? (
              <button
                key={peer.peerId}
                type="button"
                aria-label={label}
                title={label}
                onClick={() => onJumpToPeer(peer)}
                style={{ backgroundColor: peer.color }}
                className={commonClass}
              >
                {content}
              </button>
            ) : (
              <span
                key={peer.peerId}
                aria-label={label}
                title={label}
                style={{ backgroundColor: peer.color }}
                className={commonClass}
              >
                {content}
              </span>
            );
          })}

          {overflow > 0 && (
            <span
              title={`${overflow} more ${overflow === 1 ? 'person' : 'people'}`}
              className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-line bg-bg-2 px-1.5 text-[10.5px] font-medium text-fg-2 ring-2 ring-bg"
              translate="no"
            >
              +{overflow}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
