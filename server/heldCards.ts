// Cards that a capability shows in a session's conversation and answers itself, with no agent waiting for them: a spending
// checkpoint (server/budget). They are listed with the session's own approval cards (the conversation, the notifications'
// buttons), and an answer to one goes to the capability that holds it, by the card's id. The key of a card may be one that is
// no session's ("budget:daily"): the chat apps' buttons answer it the same way as any card.
import type { ApprovalRequest } from '../shared/types.ts';
import type { ApprovalAnswer } from './agents/live.ts';

export interface CardProvider {
  /** The cards held for a session. */
  cards(key: string): ApprovalRequest[];
  /** An answer to one of its cards: true when the card was its own (answered, or gone already). */
  answer(key: string, id: string, a: ApprovalAnswer): Promise<boolean>;
}

const providers = new Set<CardProvider>();

/** Registers a provider; the function it returns removes it. */
export function registerCardProvider(p: CardProvider): () => void {
  providers.add(p);
  return () => void providers.delete(p);
}

/** Every held card of a session. */
export const heldCards = (key: string): ApprovalRequest[] => [...providers].flatMap((p) => p.cards(key));

/** Gives an answer to the provider whose card it is; false when none holds it. */
export async function answerHeld(key: string, id: string, a: ApprovalAnswer): Promise<boolean> {
  for (const p of providers) if (await p.answer(key, id, a)) return true;
  return false;
}
