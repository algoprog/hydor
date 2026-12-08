// Mark up: the marks of one markup and what can be done to them, as a plain function (the hook of the layer calls it), so that the
// numbering, the limits and the undo are told by a test and not by the screen.
import { cleanMarks, MARKS_MAX, nextMarkId, NOTE_MAX, type Mark } from '@shared/markup';

/** A mark with no id yet. */
export type NewMark = Mark extends infer M ? (M extends { id: string } ? Omit<M, 'id'> : never) : never;

export type Tool = 'pick' | 'box' | 'arrow' | 'draw';

export type MarksAction =
  | { type: 'add'; mark: Mark }
  | { type: 'note'; id: string; note: string }
  | { type: 'remove'; id: string }
  | { type: 'undo' }
  | { type: 'clear' };

/** A mark of any kind, made ready to add: it gets the next free id (a mark is numbered by its place in the list, so ids only tell them apart). */
export function newMark(marks: Mark[], m: NewMark): Mark {
  return { ...m, id: nextMarkId(marks) } as Mark;
}

export function marksReducer(marks: Mark[], a: MarksAction): Mark[] {
  switch (a.type) {
    case 'add':
      return marks.length >= MARKS_MAX ? marks : [...marks, a.mark];
    case 'note':
      return marks.map((m) => (m.id === a.id ? ({ ...m, note: a.note.slice(0, NOTE_MAX) } as Mark) : m));
    case 'remove':
      return marks.filter((m) => m.id !== a.id);
    case 'undo':
      return marks.slice(0, -1);
    case 'clear':
      return [];
  }
}

/** The marks ready to send: cleaned (the same cleaning the server's message does), none with a half-made shape. */
export const readyMarks = (marks: Mark[]): Mark[] => cleanMarks(marks);

/** Whether another mark may be added. */
export const roomFor = (marks: Mark[]) => marks.length < MARKS_MAX;
