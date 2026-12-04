// The Study page's calls (server/study/routes.ts) and what the Browser's quiz panel needs of them.
import { create } from 'zustand';
import type { NewCard, QuizResult, StudyCard, StudyDeck, StudyQueue, StudySettings, StudySettingsView } from '@shared/study';
import { api, del, enc, patch, post, put } from '../../lib/api';

export type { StudyCard, StudyDeck, StudyQueue, StudySettings };

export const studyDecks = (site?: string) => api<{ decks: StudyDeck[]; last: string | null }>(`/api/study/decks${site ? `?site=${enc(site)}` : ''}`);
export const newDeck = (title: string, project?: string | null) => post<{ deck: StudyDeck }>('/api/study/decks', { title, project: project ?? null }).then((r) => r.deck);
export const editDeck = (id: string, p: { title?: string; project?: string | null }) => patch<{ deck: StudyDeck }>(`/api/study/decks/${enc(id)}`, p).then((r) => r.deck);
export const dropDeck = (id: string) => del<{ removed: boolean }>(`/api/study/decks/${enc(id)}`);
export const deckCards = (id: string, q = '', offset = 0) => api<{ cards: StudyCard[]; total: number }>(`/api/study/decks/${enc(id)}/cards?q=${enc(q)}&offset=${offset}&limit=100`);
export const addCardsTo = (deck: string, cards: NewCard[]) => post<{ added: number; skipped: number; deck: StudyDeck }>(`/api/study/decks/${enc(deck)}/cards`, { cards });
export const editCardWords = (id: string, p: { front?: string; back?: string }) => patch<{ card: StudyCard }>(`/api/study/cards/${enc(id)}`, p).then((r) => r.card);
export const dropCard = (id: string) => del<{ removed: boolean }>(`/api/study/cards/${enc(id)}`);
export const studyQueue = (deck?: string) => api<StudyQueue>(`/api/study/queue${deck ? `?deck=${enc(deck)}` : ''}`);
export const gradeCard = (id: string, grade: 1 | 2 | 3 | 4) => post<{ card: StudyCard }>(`/api/study/cards/${enc(id)}/review`, { grade }).then((r) => r.card);
export const openCardPage = (id: string) => post<{ opened: boolean; marked: boolean }>(`/api/study/cards/${enc(id)}/open`);
export const cardsFromHighlights = (ids: string[]) => post<{ result: QuizResult }>('/api/study/from-highlights', { ids }).then((r) => r.result);
export const studySettings = () => api<StudySettingsView>('/api/study/settings');
export const saveStudySettings = (p: Partial<StudySettings>) => put<StudySettings>('/api/study/settings', p);

/** How many cards wait now, for the places that point at the Study page (the column, the search box). */
export const useStudyDue = create<{ due: number | null; at: number }>(() => ({ due: null, at: 0 }));
export async function loadStudyDue() {
  const q = await studyQueue().catch(() => null);
  if (q) useStudyDue.setState({ due: q.due + q.fresh, at: Date.now() });
}
