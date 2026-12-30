// What people want to get done, over both kinds of app: the agent apps and the services that help with the same thing
// sit under one topic, so there is one list to look through. A ready-made app has its topic by its id, one of the
// person's own by its category, a service by its kind; a category of the person's own that is no topic keeps its name.
import type { AppRecipe } from '@shared/apps';
import type { CatalogApp, ConnectionCategory } from '@shared/connections';

export interface Topic {
  id: string;
  label: string;
  /** The ready-made apps in it, the most useful to most people first. */
  apps: string[];
  /** The kinds of service in it. */
  services: ConnectionCategory[];
  /** Services in it whose own kind belongs elsewhere (a local server is of no use as a kind). */
  also?: string[];
  /** Services shown first, before the rest of their kind. */
  first?: string[];
}

export const TOPICS: Topic[] = [
  {
    id: 'work',
    label: 'Work & documents',
    apps: ['document-qa', 'meeting-actions', 'explain-contract', 'cover-letter', 'weekly-report'],
    services: ['docs', 'files', 'tasks'],
    also: ['filesystem'],
    first: ['notion', 'google-drive', 'todoist', 'linear', 'dropbox', 'atlassian'],
  },
  { id: 'mail', label: 'Mail, chat & calendar', apps: [], services: ['communication', 'calendar'], first: ['gmail', 'google-calendar', 'slack', 'email', 'calendly'] },
  { id: 'travel', label: 'Travel & going out', apps: ['trip-planner', 'weather-outlook', 'place-explorer', 'whats-on', 'best-time-to-visit'], services: ['life'], first: ['kiwi', 'trivago', 'alltrails'] },
  { id: 'home', label: 'Food, shopping & savings', apps: ['fridge-recipes', 'meal-planner', 'compare-products', 'gift-ideas', 'savings-plan'], services: [] },
  {
    id: 'fun',
    label: 'Learning & fun',
    apps: ['what-to-watch', 'quiz', 'book-finder', 'news-digest', 'topic-timeline', 'game-finder', 'explore', 'lesson-plan', 'team-tracker', 'match-preview'],
    services: [],
  },
  {
    id: 'research',
    label: 'Research & the web',
    apps: [
      'deep-research', 'paper-radar', 'reading-list', 'literature-matrix', 'citation-alerts', 'living-related-work', 'new-model-watch', 'gap-finder', 'research-sprint',
      'sweep-planner', 'lab-notebook', 'annotation-workbench', 'reproduce-paper', 'deadline-radar', 'figure-doctor', 'reviewer-simulator', 'rebuttal-workbench',
    ],
    services: ['search'],
    first: ['exa', 'firecrawl', 'perplexity', 'playwright'],
  },
  { id: 'data', label: 'Data & charts', apps: ['chart-my-data'], services: ['data', 'analytics'], first: ['airtable', 'supabase', 'postgres', 'posthog'] },
  { id: 'design', label: 'Design, sound & media', apps: ['paper-to-talk', 'podcast-studio'], services: ['design'], first: ['figma', 'canva', 'miro'] },
  { id: 'business', label: 'Sales & payments', apps: [], services: ['sales', 'finance', 'commerce'], first: ['stripe', 'hubspot', 'paypal', 'wordpress-com'] },
  { id: 'code', label: 'Code & hosting', apps: ['small-web-app'], services: ['dev', 'cloud'], also: ['git'], first: ['github', 'gitlab', 'sentry', 'vercel', 'cloudflare'] },
  { id: 'ai', label: 'AI & automation', apps: [], services: ['ai'], also: ['memory', 'time'], first: ['zapier', 'hugging-face'] },
];

/** The categories apps have had, and the topic each is now: for a person's own app, and for the address of an old link. */
const OF_CATEGORY: Record<string, string> = {
  Research: 'research',
  Lab: 'research',
  Work: 'work',
  Writing: 'work',
  Planning: 'travel',
  Weather: 'travel',
  Transport: 'travel',
  Shopping: 'home',
  Food: 'home',
  Learning: 'fun',
  Sports: 'fun',
  Fun: 'fun',
  Build: 'code',
};

const BY_ID = new Map(TOPICS.map((t) => [t.id, t]));
const BY_APP = new Map(TOPICS.flatMap((t) => t.apps.map((id, i) => [id, { id: t.id, at: i }] as const)));
const BY_SERVICE = new Map(TOPICS.flatMap((t) => (t.also ?? []).map((id) => [id, t.id] as const)));
const BY_KIND = new Map(TOPICS.flatMap((t) => t.services.map((c) => [c, t.id] as const)));

export const topicOf = (id: string) => BY_ID.get(id);
export const topicOfCategory = (category: string): string | undefined => OF_CATEGORY[category];

/** Where an app sits: a topic's id, or, for a category of the person's own, `kind:<its name>`. */
export function placeOfApp(a: AppRecipe & { id: string }): string | null {
  if ('installed' in a) {
    const at = BY_APP.get(a.id);
    if (at) return at.id;
  }
  if (!a.category) return null;
  return OF_CATEGORY[a.category] ?? `kind:${a.category}`;
}

export const placeOfService = (a: Pick<CatalogApp, 'id' | 'category'>): string => BY_SERVICE.get(a.id) ?? BY_KIND.get(a.category) ?? 'ai';

/** A topic's ready-made apps in their order; one that has just been added comes last. */
export const inTopicOrder = <T extends { id: string }>(apps: T[]): T[] => [...apps].sort((a, b) => (BY_APP.get(a.id)?.at ?? 99) - (BY_APP.get(b.id)?.at ?? 99));

/** Services in the order a page shows them: the ones most people look for, then the featured ones, then by name. */
export function serviceOrder<T extends Pick<CatalogApp, 'id' | 'name' | 'category' | 'featured'>>(services: T[]): T[] {
  const rank = (a: T) => {
    const i = topicOf(placeOfService(a))?.first?.indexOf(a.id) ?? -1;
    return i >= 0 ? i : a.featured ? 50 : 60;
  };
  return [...services].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** The services a newcomer is shown first: the accounts most people have. */
export const POPULAR = ['gmail', 'google-calendar', 'slack', 'notion', 'google-drive', 'github'];
