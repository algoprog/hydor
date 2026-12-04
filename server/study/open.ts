// Where a card's page opens: in the Browser of the desktop app on this computer (the browser feature sets it, server/browser/
// browsing.ts), the words the card came from marked for a moment. Nothing is saved as a highlight.
import { HttpError } from '../auth.ts';

export interface CardWords {
  quote: string;
  prefix: string;
  suffix: string;
}
type Opener = (url: string, words: CardWords) => Promise<boolean>;

let opener: Opener | null = null;
export const setCardOpener = (f: Opener | null) => {
  opener = f;
};

/** Opens a page in your Browser and marks the words; whether they were found. */
export async function openCard(url: string, words: CardWords): Promise<boolean> {
  if (!opener) throw new HttpError(409, 'The page opens in the Browser of the desktop app, which is not running here');
  return opener(url, words);
}
