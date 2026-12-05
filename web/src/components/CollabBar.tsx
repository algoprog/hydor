// Compact presence bar for editor headers: shows live-sync status dot (and, for a page that keeps itself, whether
// every change is kept), up to 4 colored peer initial avatars with +N overflow, role tooltips, and click-to-jump.
import type { CollabPeer } from '@shared/collab';
import type { LivePeer, LiveStatus } from '../lib/live-channel';
import { cx } from './ui';

/** A peer as the collab socket gives it (text editors) or as a structured editor's live channel does. */
type BarPeer = CollabPeer | LivePeer;

export interface CollabBarProps {
  peers: BarPeer[];
  self?: CollabPeer | null;
  connected?: boolean;
  /** A live page's state: its dot says whether every change is kept. */
  status?: LiveStatus;
  onJumpToPeer?: (peer: BarPeer) => void;
  className?: string;
}

const roleOf = (p: BarPeer): CollabPeer['role'] => ('role' in p ? p.role : p.canEdit ? 'edit' : 'view');
const isSelf = (p: BarPeer, self?: CollabPeer | null) => ('self' in p && p.self === true) || (!!self && p.peerId === self.peerId);

function dotLabel(connected: boolean, status?: LiveStatus): string {
  // A structured editor's channel (status given) keeps changes made offline and sends them when it is back: said as the
  // editors' own status line says it.
  if (!connected || status === 'offline') return status ? 'Offline — changes are kept here' : 'Reconnecting…';
  if (status === 'saving') return 'Saving…';
  if (status === 'saved') return 'Saved';
  if (status === 'readonly') return 'Read-only';
  return 'Live sync connected';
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

export function CollabBar({ peers, self, connected = true, status, onJumpToPeer, className }: CollabBarProps) {
  const remotePeers = peers.filter((p) => !isSelf(p, self));
  const visible = remotePeers.slice(0, 4);
  const overflow = remotePeers.length - visible.length;
  const label = dotLabel(connected, status);

  return (
    <div className={cx('inline-flex items-center gap-2 select-none', className)}>
      <span
        title={label}
        aria-label={label}
        role="status"
        className={cx(
          'inline-block h-2 w-2 shrink-0 rounded-full transition-colors',
          !connected || status === 'offline' ? 'bg-fg-3/50 animate-pulse' : status === 'saving' ? 'bg-accent animate-pulse' : status === 'readonly' ? 'bg-fg-3' : 'bg-ok',
        )}
      />

      {visible.length > 0 && (
        <div className="flex items-center -space-x-1.5">
          {visible.map((peer) => {
            const label = `${peer.name} · ${roleLabel(roleOf(peer))}`;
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
                  <span className="text-fg-3"> · {roleLabel(roleOf(peer))}</span>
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
