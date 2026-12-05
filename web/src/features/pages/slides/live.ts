// Live editing of a deck with others (web/src/lib/live-channel.ts), the parts that need no screen: what the others' changes
// do to this editor's undo history and to what is picked, and how each person's place in the deck is told and read. The
// editor (SlidesEditor.tsx) calls these when a remote change arrives, and the canvas and the slide list draw what they give.
import type { Deck, El, Slide } from '@shared/slides';
import type { LivePeer, LivePath, RemoteInfo } from '../../../lib/live-channel';
import { findEl, moveSlide, moveSlides, pathTo, type History } from './ops';

/** Where this browser is in the deck, as told to the others (`LiveChannel.select`): the slide by its id, the parts picked, the caret in a text part's words. */
export interface DeckSelection {
  slide: string;
  els: string[];
  /** The caret while typing in a part: its paragraph, and how many characters of the paragraph's words come before it. */
  text?: { el: string; para: number; offset: number };
}

/** What `select` is told; null when no slide is open. */
export function selectionOf(deck: Deck | null, cur: number, els: string[], text?: { el: string; para: number; offset: number } | null): DeckSelection | null {
  const s = deck?.slides[Math.min(cur, (deck?.slides.length ?? 1) - 1)];
  if (!s) return null;
  return { slide: s.id, els: els.filter((id) => !!findEl(s.els, id)), ...(text && findEl(s.els, text.el) ? { text } : {}) };
}

/** Someone else's selection as it came (any JSON): the parts of it that are well formed, else null. */
export function readSelection(v: unknown): DeckSelection | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.slide !== 'string') return null;
  const els = Array.isArray(o.els) ? o.els.filter((x): x is string => typeof x === 'string').slice(0, 200) : [];
  const t = o.text as Record<string, unknown> | undefined;
  const text = t && typeof t.el === 'string' && Number.isFinite(t.offset) && Number.isFinite(t.para ?? 0) ? { el: t.el, para: Math.max(0, Math.floor(Number(t.para ?? 0))), offset: Math.max(0, Math.floor(Number(t.offset))) } : undefined;
  return { slide: o.slide, els, ...(text ? { text } : {}) };
}

/** A person as the editor draws them: where they are, in their colour. */
export interface Presence {
  peerId: string;
  name: string;
  color: string;
  canEdit: boolean;
  at: DeckSelection;
}

/** The others (not this browser) who have a place in the deck. */
export function presences(peers: LivePeer[]): Presence[] {
  const out: Presence[] = [];
  for (const p of peers) {
    if (p.self) continue;
    const at = readSelection(p.selection);
    if (at) out.push({ peerId: p.peerId, name: p.name, color: p.color, canEdit: p.canEdit, at });
  }
  return out;
}

/** A name's initials, for a small badge. */
export function initials(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '?') + (w.length > 1 ? (w[w.length - 1][0] ?? '') : '')).toUpperCase();
}

/** The path of a part of a slide in the deck, groups included: what `RemoteInfo.touched` and `mapOffset` take. */
export function elPath(deck: Deck, slideId: string, elId: string): LivePath | null {
  const s = deck.slides.find((x) => x.id === slideId);
  if (!s) return null;
  const groups = pathTo(s.els, elId);
  if (!groups) return null;
  const path: LivePath = ['slides', { id: slideId }];
  for (const g of groups) path.push('els', { id: g.id });
  path.push('els', { id: elId });
  return path;
}

/** The runs of a paragraph of a text part, as a path (counted in characters of their words). */
export const runsPath = (el: LivePath, para: number): LivePath => [...el, 'paras', para, 'runs'];

/** Where a caret in a text part is after a change: its paragraph moves with paragraphs put in or taken out before it (`mapPath`), then its offset (`mapOffset` on the path it was at). null: its paragraph is gone. */
export function mapCaret(info: Pick<RemoteInfo, 'mapPath' | 'mapOffset'>, el: LivePath, para: number, offset: number): { para: number; offset: number } | null {
  const was = runsPath(el, para);
  const to = info.mapPath(was);
  const i = to ? to[to.length - 2] : undefined;
  if (typeof i !== 'number') return null;
  return { para: i, offset: info.mapOffset(was, offset) };
}

/** Where the slide on view is after a change that may have added, moved or removed slides: the same slide, else the nearest one that is left. */
export function followIndex(prev: Deck, next: Deck, cur: number): number {
  const n = next.slides.length;
  if (!n) return 0;
  const from = Math.max(0, Math.min(cur, prev.slides.length - 1));
  const at = new Map(next.slides.map((s, i) => [s.id, i]));
  // Outwards from where it was: the slide itself, then its neighbours (the one after first: a removed slide's place is taken by the next).
  for (let d = 0; d < prev.slides.length; d++) {
    for (const i of d ? [from + d, from - d] : [from]) {
      const id = prev.slides[i]?.id;
      if (id !== undefined && at.has(id)) return at.get(id)!;
    }
  }
  return Math.min(from, n - 1);
}

/**
 * The undo history after others' changes: each snapshot has them too, so Undo takes back only what was done here (and the
 * redo stack likewise). `apply` is `RemoteInfo`'s patch function: it works on older decks (by ids and paths) as on the one
 * shown. A snapshot it cannot apply to is left as it is.
 */
export function patchHistory(h: History, apply: (d: Deck) => Deck): History {
  const one = (d: Deck) => {
    try {
      return apply(d);
    } catch {
      return d;
    }
  };
  return { past: h.past.map(one), future: h.future.map(one), last: h.last };
}

/** The ids of an editor's picks, those that are still in the deck: parts on the slide, slides picked together, the groups entered. */
export interface Picks {
  sel: string[];
  scope: string[];
  picks: string[];
}

export function keepPicks(deck: Deck, slideAt: number, p: Picks): Picks {
  const s: Slide | undefined = deck.slides[Math.min(slideAt, deck.slides.length - 1)];
  const sel = s ? p.sel.filter((id) => !!findEl(s.els, id)) : [];
  // The groups entered, as far as each is still a group on its parent's level.
  const scope: string[] = [];
  let els: El[] = s?.els ?? [];
  for (const id of p.scope) {
    const g = els.find((e) => e.id === id);
    if (!g || g.type !== 'group') break;
    scope.push(id);
    els = g.els;
  }
  const picks = p.picks.filter((id) => deck.slides.some((x) => x.id === id));
  const same = sel.length === p.sel.length && scope.length === p.scope.length && picks.length === p.picks.length;
  return same ? p : { sel, scope, picks };
}

/** A slide dragged in the list, moved to where another is, by their ids: the deck may have changed since the drag began (a slide that is gone: nothing moves). */
export function moveSlideById(d: Deck, id: string, over: string): Deck {
  const f = d.slides.findIndex((x) => x.id === id);
  const t = d.slides.findIndex((x) => x.id === over);
  return f < 0 || t < 0 ? d : moveSlide(d, f, t);
}

/** Slides picked together, moved to where another is, by their ids (those gone are left out; nothing moves when the target is gone). */
export function moveSlidesById(d: Deck, ids: string[], over: string): Deck {
  return d.slides.some((x) => x.id === over) ? moveSlides(d, ids.filter((id) => d.slides.some((x) => x.id === id)), over) : d;
}

/**
 * A slide's speaker notes set to `v`. Live, an emptied notes stays '' (a string the others type into as text, merged character
 * by character): taken out of the model they would be set whole again by the next keystroke, and two people's first
 * keystrokes would race (the later one wins, the other's character is lost).
 */
export function setNotes(d: Deck, at: number, v: string, live: boolean): Deck {
  const s = d.slides[at];
  const want = live ? v : v || undefined;
  if (!s || s.notes === want) return d;
  const { notes: _n, ...rest } = s;
  const next: Slide = want === undefined ? rest : { ...rest, notes: want };
  return { ...d, slides: d.slides.map((x, i) => (i === at ? next : x)) };
}

/** Live: the notes of slide `at` as a string before anyone types in them (a key that is not there is set whole by a first keystroke, which races another's). */
export const ensureNotes = (d: Deck, at: number): Deck => (d.slides[at] && d.slides[at].notes === undefined ? setNotes(d, at, '', true) : d);
