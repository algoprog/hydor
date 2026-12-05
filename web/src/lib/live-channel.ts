// What a structured editor (a document, a spreadsheet, slides, a diagram) gets to be edited live with others: the
// contract between the editors and the live-model client (web/src/lib/live-model.ts, which implements it over
// /ws/collab and shared/collab-model.ts). An editor reports each change of its model, applies the changes others make
// as they come (without opening again: the caret, the selection, the scroll and the undo history stay), and shows
// where the others are. The page saves by itself while people edit (one version for a stretch of editing).

/** A path into a model: object keys, array indexes, and `{ id }` for the item of an array of items that have ids. */
export type LivePath = (string | number | { id: string })[];

/** Someone in the room: the people who have the page open, this browser included (`self`). */
export interface LivePeer {
  peerId: string;
  name: string;
  /** Their colour (#rrggbb), for their caret, their selection and their name's tag. */
  color: string;
  self: boolean;
  /** Editing, or only watching (a view-only link, an older version, an account with view). */
  canEdit: boolean;
  /** Where they are in it, as their editor said (each editor's own JSON: a block and an offset, a cell range, a slide and its picked parts, picked items); null while they have nothing picked. */
  selection: unknown;
}

/** How the page stands: every change kept, being kept, not connected (changes wait, and go when it is back), or not to be changed here. */
export type LiveStatus = 'saved' | 'saving' | 'offline' | 'readonly';

/** What comes with another's change, for the editor to keep its own caret and selection where they were. */
export interface RemoteInfo {
  /** Who made it (null: the app, an agent's save, or the page as it was when this editor joined). */
  peer: LivePeer | null;
  /**
   * Where an offset in a text of the model before this change is after it: `path` names the text (a string, or the runs
   * of a paragraph, counted in characters of their words), `offset` a place in it. An offset in a text the change did not
   * touch comes back as it was; one in a text that was removed comes back as -1.
   */
  mapOffset(path: LivePath, offset: number): number;
  /**
   * Where the part at `path` is after this change: an index in a list without ids (a text box's paragraphs, a table's
   * rows and cells) moves with what was put in or taken out before it (a paragraph split above the caret's: its index is
   * one more); null when it was taken out. `mapOffset` follows the same way, so a caret is (mapPath, mapOffset).
   */
  mapPath(path: LivePath): LivePath | null;
  /** Whether the change touched (or removed) the part at `path` or anything inside it. */
  touched(path: LivePath): boolean;
}

export interface LiveChannel<M> {
  /** Joined, with the room's model in this editor. */
  connected: boolean;
  /** Everyone with the page open, this browser first. */
  peers: LivePeer[];
  status: LiveStatus;
  /** This browser may change it (false: a view-only link, an account with view: the editor is read-only and still follows the others). */
  canEdit: boolean;
  /**
   * This browser may comment on it: whoever may edit, and a comment link or an account with comment (canEdit false). Then
   * the editor stays read-only for everything else and lets people add, answer, resolve and delete comments (and the
   * comment marks on words) as usual, reporting each change through `changed`: only those changes are sent (the room
   * takes nothing else from them), and a person on a shared link writes under their own name only.
   */
  canComment: boolean;
  /** Called by the editor after every change of its model, the whole model as it now is (cheap: it is compared with what was sent, a moment later). */
  changed(model: M): void;
  /** Where this browser is in it, the editor's own JSON (sent a few times a second at most); null when nothing is picked. */
  select(selection: unknown): void;
  /** Keeps the page now (Save, Ctrl+S): resolves when it is kept, false when it could not be. */
  saveNow(): Promise<boolean>;
  /**
   * The editor's handler of others' changes: `apply` makes the change on a model (the one shown, and each one in the undo
   * history, so undo never takes back what others did); `info` maps the editor's own carets. Returns the unsubscribe.
   * Changes made in this editor and not yet sent are never lost: they are made again over the others'.
   */
  subscribe(onRemote: (apply: (model: M) => M, info: RemoteInfo) => void): () => void;
}
