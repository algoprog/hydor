// The Let agents work the app for you topic's pictures (docs/guide/22-ask-agents.md): the card an agent shows before it
// changes anything (the demo's Browser settings session, waiting on it) and a form an agent asks you to fill in. Their ids are
// ask-agents-<part>.

const FORM = (now) => ({
  id: 'demo-project-form',
  kind: 'other',
  title: 'Make the project “Garden shed”',
  detail: 'I made these from what you said. Change anything before you save.',
  prose: true,
  form: {
    fields: [
      { id: 'name', label: 'Name', type: 'text', required: true, default: 'Garden shed' },
      { id: 'description', label: 'Description', type: 'text', default: 'Plans, materials and the build, this spring' },
      { id: 'guidelines', label: 'Agent Guidelines', type: 'long', help: 'What every agent in the project follows', default: 'We live in a cold climate. Prices in EUR.' },
    ],
  },
  options: [
    { id: 'accept', label: 'Save', style: 'primary' },
    { id: 'deny', label: 'Not now', style: 'default' },
  ],
  createdAt: now - 20_000,
});

export default ({ around, sessionPart, waitingCard }) => [
  // The change card: what changes, field by field, the call in small print, and the three answers.
  sessionPart('ask-agents-card', 'settings', {
    prepare: async (p) => {
      await p.click(`js:[...document.querySelectorAll('button')].filter((b) => b.textContent.trim().startsWith('Read 2'))[0]`, { wait: 300 }).catch(() => {});
    },
    clip: (p) => around(p, [waitingCard], 14),
  }),
  // A form in the conversation, on a card for a change.
  sessionPart('ask-agents-form', 'settings', {
    setup: (ctx) => ({
      [ctx.sessions.settings.key]: {
        live: { status: 'waiting', startedAt: Date.now() - 60_000, turnStartedAt: Date.now() - 50_000, pendingApprovals: 1, model: 'opus', effort: 'high', mode: 'default', contextTokens: 41_200, contextWindow: 200_000 },
        overlay: { items: [], patches: {}, approvals: [FORM(Date.now())] },
      },
    }),
    clip: (p) => around(p, [waitingCard], 14),
  }),
];
