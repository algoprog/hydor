// The Connected apps, keys and tools topic's pictures (docs/guide/14-connections.md): connecting a service step by step, an
// account's page, its tools with Ask first, a held call in the Inbox's Outbox, the vault's keys, the Add a key dialog, the card an
// agent shows to ask for a key, and Settings → MCP servers. The demo has no connected account, no key and no held call: they are
// made once for both themes (accounts.mjs, and the calls here), all with made-up names and values.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { connectAccounts } from '../accounts.mjs';
import { own, Transcript } from '../demo.mjs';

const MIN = 60_000;

export default ({ sleep, main, bottomOf, around, last, button, anyButton, cardWith, withDb }) => {
  const dialog = last('[role="dialog"]');
  let made = null;

  /** Connects the made-up accounts, keys and key request, and holds a call in the Outbox: once, for both themes. */
  const world = async (ctx) => {
    if (made) return made;
    const now = Date.now();
    await connectAccounts(ctx);
    // Two sessions: one whose agent wants to send an email (held in the Outbox) and one that asks for a key.
    const projects = path.join(ctx.home, '.claude/projects');
    const out = {};
    {
      const cwd = path.join(ctx.home, 'code/shop-api');
      const t = new Transcript({ cwd, at: now - 50 * MIN });
      t.user('Tell Anna at Fieldbrook Supplies that the order from the 14th is still missing and ask when it ships. Keep it short and polite.');
      t.tool('mcp__gmail__search_threads', { query: 'from:anna@fieldbrook.example order' }, { say: 'I’ll find the thread about that order first.', text: '1 conversation: “Order 4471: dispatch date” (Anna Hale, 14 Nov)', ms: 1500 });
      t.tool('mcp__gmail__send_email', { to: 'anna@fieldbrook.example', subject: 'Order 4471: where is it?', body: 'Hi Anna,\n\nThe order from the 14th (4471) has not reached us yet. Could you tell me when it ships and send the tracking number?\n\nThanks,\nAlex' }, { say: 'Sending the reply to Anna.', text: 'This call waits for the user’s OK in the Outbox: it was not made.', ms: 800 });
      t.say(['The email to Anna is written and waits in your **Outbox** for your OK. Open the Inbox to change it, send it or drop it.'], { out: 120 });
      t.title('Chase the late order with Fieldbrook').save(projects);
      out.mail = { key: t.key, cwd, at: t.t };
    }
    {
      const cwd = path.join(ctx.home, 'code/shop-api');
      const t = new Transcript({ cwd, at: now - 20 * MIN });
      t.user('Add the forecast for each delivery day to the dispatch page, using the weather service we pay for.');
      t.say(['I need the weather service’s API key to call it. I’ll ask for it on a card; it goes straight into the vault.'], { out: 160 });
      t.tool(own('request_secret'), { name: 'WEATHER_API_KEY', why: 'To read the forecast for the shop’s delivery days from api.weather.example (a free key from its account page).', domains: ['api.weather.example'] }, { text: 'Waiting for the user.', pending: true });
      t.title('Forecasts on the dispatch page').save(projects);
      out.key = { key: t.key, cwd, at: t.t };
    }
    const own_ = ctx.api;
    for (let i = 0; i < 60; i++) {
      const list = await own_('GET', '/api/sessions?limit=300');
      const have = new Set((list.sessions ?? list).map((s) => s.key));
      if (Object.values(out).every((x) => have.has(x.key))) break;
      await sleep(500);
    }
    await withDb(ctx, ({ db }) => {
      const input = { to: 'anna@fieldbrook.example', subject: 'Order 4471: where is it?', body: 'Hi Anna,\n\nThe order from the 14th (4471) has not reached us yet. Could you tell me when it ships and send the tracking number?\n\nThanks,\nAlex' };
      db.prepare(
        `insert or replace into outbox_calls (id, status, key, run_id, app, app_name, tool, description, input, schema, shape, result, note, told, at, decided_at) values (?, 'held', ?, null, 'gmail', 'Gmail', 'send_email', ?, ?, ?, 'email', null, null, 1, ?, null)`,
      ).run(
        'demo-held-mail',
        out.mail.key,
        'Send an email now, as a new message or a reply.',
        JSON.stringify(input),
        JSON.stringify({ properties: { to: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' } }, required: ['to', 'subject', 'body'] }),
        now - 40 * MIN,
      );
      db.prepare(
        `insert or replace into conn_requests (id, key, name, why, domains, state, created_at, commands) values (?, ?, ?, ?, ?, 'pending', ?, 0)`,
      ).run('demo-key-request', out.key.key, 'WEATHER_API_KEY', 'To read the forecast for the shop’s delivery days from api.weather.example (a free key from its account page).', JSON.stringify(['api.weather.example']), now - 15 * MIN);
    });
    made = out;
    return out;
  };

  const section = (title) => `js:[...document.querySelectorAll('main section')].find((s) => s.textContent.trim().startsWith(${JSON.stringify(title)}))`;
  // The top of a service's page: its logo, name and what it does (the page's own title is the first heading).
  const title = `js:[...document.querySelectorAll('main h1')].pop()?.parentElement?.parentElement`;
  const service = (id) => `/apps/connected/${id}`;
  const KEYS = '/apps/connected?tab=keys';
  return [
    {
      // A service's page before it is connected: Slack, with its numbered steps.
      id: 'connections-connect',
      height: 1000,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go(service('slack'), { settle: 1800 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [title, section('Slack lets')], 24) });
      },
    },
    {
      // An account's page: how it is, and what can be done with it.
      id: 'connections-connected',
      height: 1000,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go(service('notion'), { settle: 1800 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [title, section('Account'), section('In every session')], 16) });
      },
    },
    {
      // Gmail's tools, each On, Ask first or Off.
      id: 'connections-tools',
      height: 1300,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go(service('gmail'), { settle: 1800 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [section('What agents may do with it')], 12) });
      },
    },
    {
      // The Inbox with a held call: the email an agent wrote, waiting for Send or Drop.
      id: 'connections-outbox',
      height: 900,
      async take(p, ctx) {
        await world(ctx);
        // The demo answers the Inbox with made-up items (demo.mjs); this picture asks the server, which knows the held call.
        p.routes.unshift({ test: /\/api\/inbox(\?|$)/, handler: async (req) => (req.method === 'GET' ? { json: await ctx.api('GET', '/api/inbox') } : null) });
        await ctx.go('/inbox', { settle: 2200 });
        await p.park();
        await sleep(400);
        const label = `js:[...document.querySelectorAll('main *')].filter((e) => e.textContent.trim().startsWith('Outbox') && e.children.length < 4).pop()`;
        const card = `js:[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Send')?.closest('.rounded-xl, .rounded-2xl')`;
        return p.shot(ctx.file, { clip: await around(p, [label, card], 10) });
      },
    },
    {
      // The vault's keys: names, masked hints, hosts and when each was last used.
      id: 'connections-keys',
      height: 1000,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go(KEYS, { settle: 2000 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [button('Add a key'), `js:[...document.querySelectorAll('main section, main .rounded-2xl')].find((s) => s.textContent.trim().startsWith('GITHUB_TOKEN'))`], 12) });
      },
    },
    {
      // The Add a key dialog, filled in with a made-up key.
      id: 'connections-key-add',
      height: 1000,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go(KEYS, { settle: 2000 });
        await p.click(anyButton('Add a key'), { wait: 900 });
        const field = (placeholder) => `js:document.querySelector('[role="dialog"] [placeholder^="${placeholder}"]')`;
        await p.click(field('WEATHER') ?? 'input');
        await p.type('weather api key');
        await p.click(field('Paste'));
        await p.type('demo-value-not-a-real-key');
        await p.click(field('api.example'));
        await p.type('api.weather.example');
        await p.click(field('What it is for'));
        await p.type('The forecast for delivery days');
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 0) });
      },
    },
    {
      // A session where the agent asks for a key on a card.
      id: 'connections-key-card',
      height: 900,
      async take(p, ctx) {
        const out = await world(ctx);
        await ctx.go(`/s/${encodeURIComponent(out.key.key)}`, { settle: 2800 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [cardWith('The agent asks for a key', '.rounded-2xl, .rounded-xl')], 12) });
      },
    },
    {
      // Settings → MCP servers: the servers set up by hand.
      id: 'connections-mcp',
      height: 1000,
      async take(p, ctx) {
        await world(ctx);
        if (!(await ctx.api('GET', '/api/setup/mcp')).servers.some((x) => x.name === 'memory')) {
          await ctx.api('POST', '/api/setup/mcp', { agents: ['custom'], name: 'memory', transport: 'stdio', command: 'npx', args: ['-y', '@modelcontextprotocol/server-memory'] });
          await ctx.api('POST', '/api/setup/mcp', { agents: ['custom'], name: 'shop-docs', transport: 'http', url: 'https://mcp.example.com/mcp' });
        }
        await ctx.go('/settings?s=mcp', { settle: 2200 });
        await p.park();
        await sleep(400);
        const head = `js:[...document.querySelectorAll('main h1, main h2, main div')].filter((e) => e.children.length === 0 && e.textContent.trim() === 'MCP servers').pop()`;
        const row = `js:[...document.querySelectorAll('main *')].filter((e) => !e.children.length && e.textContent.trim() === 'shop-docs').pop()?.closest('li, div.rounded-2xl, div.rounded-xl')`;
        return p.shot(ctx.file, { clip: await around(p, [head, button('Add server'), row], 20) });
      },
    },
  ];
};
