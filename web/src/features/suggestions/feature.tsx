// Suggestions in the Inbox: the cards are drawn by the Inbox page (SuggestionCards); this adds their Settings section.
import { Lightbulb } from 'lucide-react';
import type { WebFeature } from '../registry';
import { SuggestionsSettingsBody } from './SuggestionsSettings';

export const suggestionsFeature: WebFeature = {
  id: 'suggestions',
  settings: [{ id: 'inbox', label: 'Inbox', icon: Lightbulb, sub: 'Suggestions in the Inbox: what to pick up, what changed and what you said you would do, each with a message ready to send', Body: SuggestionsSettingsBody }],
};
