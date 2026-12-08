// Mark up: where Send goes. The marked-up picture and the message go to the session beside the page as one more message of it, or start a
// new session with them (in the project of the web app or the folder of the dev server when there is one). Nothing is sent before Send.
import type { Agent } from '@shared/types';
import { enc, post } from '../../lib/api';
import { tr } from '../../i18n/runtime';
import type { AskRun } from '../guide/ask';
import type { MarkupSend } from './surface';

const image = (m: MarkupSend) => ({ mediaType: 'image/png', data: m.png, name: m.fileName });
const sendId = () => `send-${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`.slice(0, 40);

/** One more message in a session: the words and the picture. */
export async function sendToSession(key: string, m: MarkupSend): Promise<void> {
  await post(`/api/sessions/${enc(key)}/message`, { text: m.text, images: [image(m)], sendId: sendId() });
}

/** A new session with the words and the picture, started with the agent and model the start page last had: its key. */
export async function startWithMarkup(run: AskRun, m: MarkupSend, where: { cwd?: string; space?: { id: string; assistant?: string } } = {}): Promise<string> {
  const r = await post<{ key: string }>('/api/sessions', {
    agent: run.agent as Agent,
    acpAgent: run.agent === 'acp' ? run.acp : undefined,
    prompt: m.text,
    model: run.model ?? undefined,
    account: run.account,
    images: [image(m)],
    ...(where.cwd ? { cwd: where.cwd } : {}),
    ...(where.space ? { extra: { space: where.space.id, ...(where.space.assistant ? { assistant: where.space.assistant } : {}) } } : {}),
  });
  return r.key;
}

/** The words of the buttons. */
export const WORDS = {
  here: () => tr('Send to this session'),
  fresh: () => tr('Send to a new session'),
  ask: () => tr('Send to the agent'),
};
