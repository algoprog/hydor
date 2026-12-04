// The AI chats kept on this computer, as the Browser page and the search box show them.

export type AiChatSite = 'chatgpt' | 'claude' | 'gemini' | 'chatgpt-export' | 'claude-export';

const NAMES: Record<string, string> = { chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini' };

/** The site's name for people; a chat brought in from an export says so. */
export const chatSiteName = (site: string) => {
  const base = site.replace(/-export$/, '');
  const name = NAMES[base] ?? base;
  return site.endsWith('-export') ? `${name} (export)` : name;
};

export interface AiChat {
  id: number;
  site: AiChatSite;
  url: string;
  title: string;
  startedAt: number;
  updatedAt: number;
  messages: number;
  /** In a list: the first thing you asked, or the words a search found. */
  line: string;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  text: string;
  at?: number;
}

export interface AiChatList {
  chats: AiChat[];
  /** How many chats are kept in all. */
  total: number;
  /** Pass as `before` for the next ones (a list without words). */
  next?: number;
}

export interface AiChatFull {
  chat: AiChat;
  messages: AiChatMessage[];
  /** Projects a note from it can go to, besides your own notes. */
  projects: { key: string; name: string }[];
}

/** The most a note made with Remember this may be. */
export const REMEMBER_MAX = 500;
