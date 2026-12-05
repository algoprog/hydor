// Where the others are in a document they have open with you (live editing): each one's caret as a thin bar in their
// colour with their name in a small flag over it, and the words they have picked tinted in it, as Google Docs shows
// collaborators. Placed as the editor places its own caret (the engine's domOf and a range's boxes, in the page's own
// coordinates, as AgentCaret does) and again whenever the words move: every change of the model, the page's layout, its
// size and zoom. Those who are only watching have no caret.
import { useLayoutEffect, useMemo, useState, type RefObject } from 'react';
import type { Doc } from '@shared/docs';
import type { LivePeer } from '../../../lib/live-channel';
import { parseSelection, placeIn } from './coedit';
import type { DocEngine } from './engine';
import * as ops from './ops';

interface Spot {
  id: string;
  name: string;
  color: string;
  /** The caret: its bar, and whether it is a whole block's edge (a picture picked) rather than a place in words. */
  x: number;
  y: number;
  h: number;
  block: boolean;
  /** The words picked, one box a line. */
  boxes: { x: number; y: number; w: number; h: number }[];
}

/** White or near black for words on a colour, whichever reads better. */
export function ink(color: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return '#fff';
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.62 ? '#111' : '#fff';
}

/** A colour for a tint: the peer's with a share of opacity (their colour is #rrggbb, else it is left as it is). */
const tint = (color: string, a: number) => (/^#[0-9a-f]{6}$/i.test(color) ? `${color}${Math.round(a * 255).toString(16).padStart(2, '0')}` : color);

function caretBox(engine: DocEngine, doc: Doc, p: ops.Pos): { left: number; top: number; height: number } | null {
  const at = engine.domOf(p);
  if (at) {
    const range = document.createRange();
    try {
      range.setStart(at.node, at.offset);
    } catch {
      return null;
    }
    range.collapse(true);
    const rects = range.getClientRects();
    const b = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();
    if (b.height > 0) return { left: b.left, top: b.top, height: b.height };
  }
  // An empty block (or a place the browser gives no box for): its start.
  const el = engine.elementOf(p.b);
  if (!el || !doc.blocks.some((b) => b.id === p.b)) return null;
  const b = el.getBoundingClientRect();
  const line = parseFloat(getComputedStyle(el).lineHeight) || 20;
  return { left: b.left, top: b.top, height: Math.min(b.height || line, line * 1.2) };
}

function spotOf(engine: DocEngine, peer: LivePeer, host: HTMLElement): Spot | null {
  const s = parseSelection(peer.selection);
  if (!s) return null;
  const doc = engine.doc;
  const hb = host.getBoundingClientRect();
  if (s.picked) {
    const el = engine.elementOf(s.a.b);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { id: peer.peerId, name: peer.name, color: peer.color, x: b.left - 8 - hb.left, y: b.top - hb.top, h: b.height, block: true, boxes: [] };
  }
  // Their places as they are in this document (a block that went: no caret until their editor says where they are).
  const a = placeIn(doc, s.a);
  const f = placeIn(doc, s.f);
  if (!a || !f) return null;
  const c = caretBox(engine, doc, f);
  if (!c) return null;
  const boxes: Spot['boxes'] = [];
  if (!ops.samePos(a, f)) {
    const [from, to] = ops.ordered(doc, a, f);
    const x = engine.domOf(from);
    const y = engine.domOf(to);
    if (x && y) {
      const range = document.createRange();
      try {
        range.setStart(x.node, x.offset);
        range.setEnd(y.node, y.offset);
        const seen = new Set<string>();
        for (const r of Array.from(range.getClientRects())) {
          // The boxes of whole blocks the range passes through, and slivers, are not lines of words.
          if (r.width < 1 || r.height < 4) continue;
          const k = `${Math.round(r.left)}:${Math.round(r.top)}:${Math.round(r.width)}`;
          if (seen.has(k)) continue;
          seen.add(k);
          boxes.push({ x: r.left - hb.left, y: r.top - hb.top, w: r.width, h: r.height });
        }
      } catch {
        // a range the page cannot make (a place in a cell that went): the caret alone
      }
    }
  }
  return { id: peer.peerId, name: peer.name, color: peer.color, x: c.left - hb.left, y: c.top - hb.top, h: c.height, block: false, boxes };
}

export function PeerCarets({ engine, peers, host, doc, tick }: { engine: DocEngine; peers: LivePeer[]; host: RefObject<HTMLDivElement | null>; doc: Doc; tick: string }) {
  const [spots, setSpots] = useState<Spot[]>([]);
  // Only those who edit, and are somewhere in it; re-placed when any of them moves.
  const who = useMemo(() => peers.filter((p) => !p.self && p.canEdit && p.selection), [peers]);
  const key = JSON.stringify(who.map((p) => [p.peerId, p.name, p.color, p.selection]));
  useLayoutEffect(() => {
    const h = host.current;
    if (!h || !who.length) return setSpots((s) => (s.length ? [] : s));
    const list: Spot[] = [];
    for (const p of who) {
      const s = spotOf(engine, p, h);
      if (s) list.push(s);
    }
    setSpots(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, doc, tick, engine]);
  if (!spots.length) return null;
  return (
    <>
      {spots.map((s) => (
        <div key={s.id} className="pointer-events-none absolute inset-0 z-10" aria-hidden>
          {s.boxes.map((b, i) => (
            <span key={i} className="absolute rounded-[2px]" style={{ left: b.x, top: b.y, width: b.w, height: b.h, background: tint(s.color, 0.25) }} />
          ))}
          <div className="absolute" style={{ left: s.x - 1, top: s.y, height: s.h }}>
            <div className="h-full rounded-full" style={{ width: s.block ? 3 : 2, background: s.color }} />
            <div className="absolute bottom-full left-0 mb-px rounded-[3px] px-1 text-[10px] leading-[14px] font-semibold whitespace-nowrap" style={{ background: s.color, color: ink(s.color) }} translate="no">
              {s.name}
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
