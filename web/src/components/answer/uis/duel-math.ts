// The questions "This or that" asks (compare-duel.tsx): a binary insertion sort driven by the user's answers. Each option
// in turn is set against the middle of the ones already ranked, so n options take at most the sum of ceil(log2(k+1))
// picks (49 for 16), far fewer than every pair. Pure and replayable: the state is rebuilt from the answers, so undoing is
// taking the last one off.

export interface Duel {
  /** The options ranked so far, best first. */
  ranked: number[];
  /** The next question: the option being placed and the ranked one it is set against; null when all are ranked. */
  next: { item: number; against: number } | null;
  /** How many questions were answered. */
  asked: number;
  /** The most questions that can still come. */
  left: number;
}

const steps = (positions: number) => (positions <= 1 ? 0 : Math.ceil(Math.log2(positions)));

/** The most picks n options need. */
export const maxPicks = (n: number): number => {
  let t = 0;
  for (let k = 1; k < n; k++) t += steps(k + 1);
  return t;
};

/** The state after the answers (true: the option being placed was preferred to the one it was set against). */
export function replay(n: number, answers: boolean[]): Duel {
  const ranked: number[] = n > 0 ? [0] : [];
  let used = 0;
  for (let k = 1; k < n; k++) {
    let lo = 0;
    let hi = ranked.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (used >= answers.length) {
        let left = steps(hi - lo + 1) - 1;
        for (let j = k + 1; j < n; j++) left += steps(j + 1);
        return { ranked, next: { item: k, against: ranked[mid] }, asked: used, left: left + 1 };
      }
      if (answers[used++]) hi = mid;
      else lo = mid + 1;
    }
    ranked.splice(lo, 0, k);
  }
  return { ranked, next: null, asked: used, left: 0 };
}

/** Whether the pair is shown the other way round (the placed option on the right): it varies, so neither side is always the new one. */
export const flipped = (item: number, against: number): boolean => (item * 7 + against * 3) % 2 === 1;

/** The ranking as words, best first. */
export const rankingText = (ranked: number[], names: string[]): string => ranked.map((i, r) => `${r + 1}. ${names[i]}`).join('\n');
