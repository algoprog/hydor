// CodeMirror 6 real-time collaboration extension:
// streams local document transactions as OT changes, applies remote changes without polluting undo history,
// broadcasts cursor/selection presence, and renders remote peer carets, selections, and name pills.
import { Annotation, type Extension, StateEffect, StateField, Transaction } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, WidgetType } from '@codemirror/view';
import { diffToTextChanges, type CollabPeer, type TextChanges } from '@shared/collab';
import type { CollabClient } from './collab';

export const remoteCollabAnnotation = Annotation.define<boolean>();

interface PeerPayload {
  peers: CollabPeer[];
  selfId: string | null;
}

const setRemotePeersEffect = StateEffect.define<PeerPayload>();

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `color-mix(in srgb, ${hex} ${Math.round(alpha * 100)}%, transparent)`;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

class CollabCaretWidget extends WidgetType {
  constructor(
    readonly name: string,
    readonly color: string,
  ) {
    super();
  }

  eq(other: CollabCaretWidget): boolean {
    return other.name === this.name && other.color === this.color;
  }

  toDOM(): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'cm-collab-caret';
    wrap.style.borderLeftColor = this.color;
    wrap.setAttribute('aria-hidden', 'true');

    const label = document.createElement('span');
    label.className = 'cm-collab-label';
    label.setAttribute('translate', 'no');
    label.style.backgroundColor = this.color;
    label.textContent = this.name;

    wrap.appendChild(label);
    return wrap;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

interface RemotePeerState {
  peers: CollabPeer[];
  selfId: string | null;
  cursors: Map<string, { from: number; to: number }>;
  decos: DecorationSet;
}

function buildPeerDecorations(
  docLength: number,
  peers: CollabPeer[],
  selfId: string | null,
  cursors: Map<string, { from: number; to: number }>,
): DecorationSet {
  const ranges: ReturnType<Decoration['range']>[] = [];
  for (const peer of peers) {
    if (selfId && peer.peerId === selfId) continue;
    const pos = cursors.get(peer.peerId);
    if (!pos) continue;

    const from = Math.max(0, Math.min(pos.from, docLength));
    const to = Math.max(0, Math.min(pos.to, docLength));
    const lo = Math.min(from, to);
    const hi = Math.max(from, to);

    if (lo < hi) {
      ranges.push(
        Decoration.mark({
          class: 'cm-collab-selection',
          attributes: { style: `background-color: ${hexToRgba(peer.color, 0.22)};` },
        }).range(lo, hi),
      );
    }

    ranges.push(
      Decoration.widget({
        widget: new CollabCaretWidget(peer.name, peer.color),
        side: 1,
      }).range(to),
    );
  }
  return Decoration.set(ranges, true);
}

const remotePeerField = StateField.define<RemotePeerState>({
  create: () => ({
    peers: [],
    selfId: null,
    cursors: new Map(),
    decos: Decoration.none,
  }),

  update(state, tr) {
    let peers = state.peers;
    let selfId = state.selfId;
    let cursors = state.cursors;
    let changed = false;

    if (tr.docChanged) {
      const next = new Map<string, { from: number; to: number }>();
      for (const [id, cur] of cursors) {
        next.set(id, {
          from: tr.changes.mapPos(Math.min(cur.from, tr.startState.doc.length), 1),
          to: tr.changes.mapPos(Math.min(cur.to, tr.startState.doc.length), 1),
        });
      }
      cursors = next;
      changed = true;
    }

    for (const eff of tr.effects) {
      if (eff.is(setRemotePeersEffect)) {
        peers = eff.value.peers;
        selfId = eff.value.selfId;
        const next = new Map<string, { from: number; to: number }>();
        for (const p of peers) {
          if (p.cursor && typeof p.cursor.from === 'number' && typeof p.cursor.to === 'number') {
            next.set(p.peerId, { from: p.cursor.from, to: p.cursor.to });
          }
        }
        cursors = next;
        changed = true;
      }
    }

    if (!changed) return state;
    return {
      peers,
      selfId,
      cursors,
      decos: buildPeerDecorations(tr.state.doc.length, peers, selfId, cursors),
    };
  },

  provide: (f) => EditorView.decorations.from(f, (s) => s.decos),
});

const collabTheme = EditorView.baseTheme({
  '.cm-collab-selection': {
    borderRadius: '2px',
  },
  '.cm-collab-caret': {
    position: 'relative',
    display: 'inline-block',
    width: '0',
    height: '1.15em',
    borderLeftWidth: '2px',
    borderLeftStyle: 'solid',
    verticalAlign: 'text-bottom',
    marginLeft: '-1px',
    marginRight: '-1px',
    pointerEvents: 'none',
    userSelect: 'none',
    zIndex: '2',
  },
  '.cm-collab-label': {
    position: 'absolute',
    left: '-1px',
    top: '-1.35em',
    padding: '1px 5px',
    borderRadius: '4px 4px 4px 0',
    color: '#ffffff',
    fontFamily: 'var(--font-sans)',
    fontSize: '10.5px',
    fontWeight: '600',
    lineHeight: '1.25',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
    userSelect: 'none',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.35)',
  },
});

function applyServerText(view: EditorView, text: string) {
  const cur = view.state.doc.toString();
  const changes = diffToTextChanges(cur, text);
  if (changes.length === 0) return;
  view.dispatch({
    changes,
    annotations: [remoteCollabAnnotation.of(true), Transaction.addToHistory.of(false)],
  });
}

/**
 * Returns a CodeMirror 6 extension connecting an `EditorView` to a `CollabClient`
 * for real-time OT editing, remote selection/caret rendering, and presence updates.
 */
export function collabExtension(client: CollabClient): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      private unsubs: (() => void)[] = [];
      private disposed = false;

      constructor(readonly view: EditorView) {
        const pushPeers = (peers: CollabPeer[], self: CollabPeer | null) => {
          if (this.disposed) return;
          queueMicrotask(() => {
            if (this.disposed) return;
            this.view.dispatch({
              effects: setRemotePeersEffect.of({ peers, selfId: self?.peerId ?? null }),
            });
          });
        };

        this.unsubs.push(
          client.onRemoteUpdate((changes) => {
            if (this.disposed) return;
            const len = this.view.state.doc.length;
            this.view.dispatch({
              changes: changes.map((c) => ({
                from: Math.max(0, Math.min(c.from, len)),
                to: Math.max(0, Math.min(c.to, len)),
                insert: c.insert,
              })),
              annotations: [remoteCollabAnnotation.of(true), Transaction.addToHistory.of(false)],
            });
          }),
          client.onResync((msg) => {
            if (this.disposed || typeof msg.text !== 'string') return;
            applyServerText(this.view, msg.text);
          }),
          client.onInit((msg) => {
            if (this.disposed || typeof msg.text !== 'string') return;
            applyServerText(this.view, msg.text);
          }),
          client.onPeers(pushPeers),
        );

        if (client.peers.length > 0) {
          pushPeers(client.peers, client.self);
        }
      }

      destroy() {
        this.disposed = true;
        for (const u of this.unsubs) u();
        this.unsubs = [];
      }
    },
  );

  const listener = EditorView.updateListener.of((update) => {
    if (update.docChanged) {
      for (const tr of update.transactions) {
        if (!tr.docChanged || tr.annotation(remoteCollabAnnotation)) continue;
        const changes: TextChanges = [];
        tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
          changes.push({ from: fromA, to: toA, insert: inserted.toString() });
        });
        if (changes.length > 0) client.sendChanges(changes);
      }
    }

    if (update.selectionSet || update.docChanged) {
      const sel = update.state.selection.main;
      client.sendPresence({ from: sel.from, to: sel.to });
    }
  });

  return [remotePeerField, collabTheme, plugin, listener];
}
