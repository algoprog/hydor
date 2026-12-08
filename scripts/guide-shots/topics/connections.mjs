// The Connected apps, keys and tools topic's pictures (docs/guide/14-connections.md): a service's dialog in the marketplace, the
// Connected tab, an account's tools with Ask first, a held call in the Inbox's Outbox, the vault's Keys tab, the Add a key dialog,
// the card an agent shows to ask for a key, and Settings → MCP servers. The demo has no connected account, no key and no held call:
// they are made here once for both themes, all with made-up names and values (no real key or secret is ever in a picture).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { own, Transcript } from '../demo.mjs';

const MIN = 60_000;
const HOUR = 3_600_000;

/** The tools each connected account lists after its test (as MCP servers describe them). */
const TOOLS = {
  notion: [
    ['notion-search', 'Search pages, databases and people in the workspace.', { readOnlyHint: true }],
    ['notion-fetch', 'Read a page or a database with its content.', { readOnlyHint: true }],
    ['notion-create-pages', 'Create one or more pages, with their content.'],
    ['notion-update-page', 'Change a page’s properties or content.'],
    ['notion-create-comment', 'Add a comment to a page for others to see.'],
    ['notion-move-pages', 'Move pages to another parent.'],
  ],
  gmail: [
    ['search_threads', 'Find conversations by sender, subject, words or date.', { readOnlyHint: true }],
    ['get_thread', 'Read a conversation with its messages.', { readOnlyHint: true }],
    ['list_labels', 'List your labels.', { readOnlyHint: true }],
    ['create_draft', 'Save an email as a draft, to send yourself.'],
    ['send_email', 'Send an email now, as a new message or a reply.'],
    ['delete_thread', 'Move a whole conversation to the bin.', { destructiveHint: true }],
  ],
  github: [
    ['search_repositories', 'Find repositories.', { readOnlyHint: true }],
    ['get_file_contents', 'Read a file or a folder of a repository.', { readOnlyHint: true }],
    ['list_pull_requests', 'List a repository’s pull requests.', { readOnlyHint: true }],
    ['create_issue', 'Open an issue in a repository.'],
    ['create_pull_request', 'Open a pull request.'],
    ['merge_pull_request', 'Merge a pull request.'],
  ],
  filesystem: [
    ['read_text_file', 'Read a file inside the folders you chose.', { readOnlyHint: true }],
    ['list_directory', 'List a folder.', { readOnlyHint: true }],
    ['write_file', 'Write a file inside the folders you chose.'],
    ['move_file', 'Move or rename a file.'],
  ],
};

export default ({ sleep, main, bottomOf, around, last, button, anyButton, cardWith, withDb }) => {
  const dialog = last('[role="dialog"]');
  let made = null;

  /** Connects the made-up accounts, keys and key request, and holds a call in the Outbox: once, for both themes. */
  const world = async (ctx) => {
    if (made) return made;
    const now = Date.now();
    const catalog = (await ctx.api('GET', '/api/connections/catalog')).apps;
    // The keys of the vault: made-up values, so only their last characters show.
    const keys = [
      { name: 'GITHUB_TOKEN', value: 'github_pat_11EXAMPLE0000000000000000_demo0f3a9', domains: ['api.github.com'], commands: true, note: 'Pushes the shop’s branches' },
      { name: 'MAPS_API_KEY', value: 'maps_live_0000000000000000000000demo41c7', domains: ['maps.example'], note: 'Map tiles for the store locator', query: 'api_key' },
      { name: 'VOLTARO_PASSWORD', value: 'demo-password-not-real-2b9e', domains: ['app.voltaro.example'], note: 'The Voltaro sign-in, for the monthly bills' },
      { name: 'SHOP_DB_PASSWORD', value: 'demo-database-password-8d12', domains: [], commands: true, note: 'Reads the shop’s test database' },
    ];
    for (const k of keys) await ctx.api('POST', '/api/connections/secrets', k);
    const accounts = [
      { id: 'notion', status: 'ok', prefs: { 'notion-create-pages': true }, ago: 9 * 24 * HOUR, tested: 2 * HOUR, askDefault: 1 },
      { id: 'gmail', status: 'ok', prefs: { send_email: 'ask', delete_thread: 'ask', create_draft: true }, ago: 6 * 24 * HOUR, tested: 3 * HOUR, askDefault: 1 },
      { id: 'github', status: 'ok', prefs: {}, ago: 14 * 24 * HOUR, tested: 5 * HOUR, hint: '…0f3a9', askDefault: 0 },
      { id: 'filesystem', status: 'ok', prefs: {}, ago: 20 * 24 * HOUR, tested: 26 * HOUR, askDefault: 1, fields: { ALLOWED_DIRECTORIES: '/home/alex/code/shop-api' } },
      { id: 'linear', status: 'signin', prefs: {}, ago: 30 * 24 * HOUR, askDefault: 1 },
    ];
    await withDb(ctx, ({ db }) => {
      const put = db.prepare(
        `insert or replace into conn_apps (id, app, enabled, status, error, fields, cred, hint, tools, tool_prefs, tested_at, created_at, updated_at, ask_default) values (?, ?, ?, ?, ?, ?, null, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const a of accounts) {
        const entry = catalog.find((c) => c.id === a.id);
        const tools = TOOLS[a.id]?.map(([name, description, annotations]) => ({ name, description, ...(annotations ? { annotations } : {}) }));
        put.run(a.id, JSON.stringify(entry), 1, a.status, null, JSON.stringify(a.fields ?? {}), a.hint ?? null, tools ? JSON.stringify(tools) : null, JSON.stringify(a.prefs), a.tested ? now - a.tested : null, now - a.ago, now - a.ago, a.askDefault);
      }
      const used = db.prepare('update conn_secrets set used_at = ?, created_at = ?, updated_at = ? where name = ?');
      used.run(now - 3 * HOUR, now - 40 * 24 * HOUR, now - 40 * 24 * HOUR, 'GITHUB_TOKEN');
      used.run(now - 26 * HOUR, now - 12 * 24 * HOUR, now - 12 * 24 * HOUR, 'MAPS_API_KEY');
      used.run(now - 9 * 24 * HOUR, now - 21 * 24 * HOUR, now - 21 * 24 * HOUR, 'VOLTARO_PASSWORD');
      used.run(null, now - 2 * 24 * HOUR, now - 2 * 24 * HOUR, 'SHOP_DB_PASSWORD');
    });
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

  const rowButton = (account, label) => `js:(() => { let r = [...document.querySelectorAll('main *')].find((e) => !e.children.length && e.textContent.trim() === ${JSON.stringify(account)}); while (r && ![...r.querySelectorAll('button')].some((b) => b.textContent.trim() === ${JSON.stringify(label)})) r = r.parentElement; return r && [...r.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)}); })()`;
  const section = (title) => `js:[...document.querySelectorAll('main section')].find((s) => s.textContent.trim().startsWith(${JSON.stringify(title)}))`;
  const tab = (name) => `/apps/connected?tab=${name}`;
  return [
    {
      // The Marketplace: a service's dialog, here one that takes a key.
      id: 'connections-connect',
      height: 900,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go(tab('market'), { settle: 1800 });
        await p.click('main input[type="search"], main input[placeholder^="Search"]');
        await p.type('firecrawl');
        await sleep(800);
        await p.click(`js:[...document.querySelectorAll('main button, main [role="button"]')].filter((b) => b.textContent.includes('Firecrawl')).sort((a, b) => a.textContent.length - b.textContent.length)[0]`, { wait: 1200 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 0) });
      },
    },
    {
      // The Connected tab: each account and how it is doing.
      id: 'connections-connected',
      height: 1100,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go(tab('connected'), { settle: 2000 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [section('Connected accounts')], 12) });
      },
    },
    {
      // Gmail's tools, each On, Ask first or Off.
      id: 'connections-tools',
      height: 1700,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go(tab('connected'), { settle: 2000 });
        await p.click(rowButton('Gmail', 'Tools'), { wait: 800 });
        await p.park();
        await sleep(400);
        const row = `js:(() => { let r = [...document.querySelectorAll('main *')].find((e) => !e.children.length && e.textContent.trim() === 'Gmail'); while (r && !r.textContent.includes('agents use it freely')) r = r.parentElement; return r; })()`;
        return p.shot(ctx.file, { clip: await around(p, [row], 12) });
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
      // The vault's Keys tab: names, masked hints, hosts and when each was last used.
      id: 'connections-keys',
      height: 1000,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go(tab('keys'), { settle: 2000 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [section('Keys')], 12) });
      },
    },
    {
      // The Add a key dialog, filled in with a made-up key.
      id: 'connections-key-add',
      height: 1000,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go(tab('keys'), { settle: 2000 });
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
