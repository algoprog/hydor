// A page was highlighted, saved or set aside: it counts as read at once (watch.ts). The routes that do those say so here; the
// reader that watches the tab in front listens.
export type ReadSignal = 'highlight' | 'saved' | 'later';

let sink: ((url: string, why: ReadSignal) => void) | null = null;

export const onReadSignal = (fn: ((url: string, why: ReadSignal) => void) | null) => {
  sink = fn;
};

export const readSignal = (url: string, why: ReadSignal) => {
  try {
    sink?.(url, why);
  } catch {
    // Reading is never a reason for a highlight or a save to fail.
  }
};
