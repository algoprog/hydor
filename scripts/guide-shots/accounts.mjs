// Made-up connected accounts and keys, for the pictures of the Apps page and of Connected apps: the demo has none. Every name
// and value is invented (no real key or secret is ever in a picture).
import { createRequire } from 'node:module';
import path from 'node:path';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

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

/** The accounts: four that work and one whose sign-in ran out. */
const ACCOUNTS = [
  { id: 'notion', status: 'ok', prefs: { 'notion-create-pages': true }, ago: 9 * DAY, tested: 2 * HOUR, askDefault: 1 },
  { id: 'gmail', status: 'ok', prefs: { send_email: 'ask', delete_thread: 'ask', create_draft: true }, ago: 6 * DAY, tested: 3 * HOUR, askDefault: 1 },
  { id: 'github', status: 'ok', prefs: {}, ago: 14 * DAY, tested: 5 * HOUR, hint: '…0f3a9', askDefault: 0 },
  { id: 'filesystem', status: 'ok', prefs: {}, ago: 20 * DAY, tested: 26 * HOUR, askDefault: 1, fields: { ALLOWED_DIRECTORIES: '/home/alex/code/shop-api' } },
  { id: 'linear', status: 'signin', prefs: {}, ago: 30 * DAY, askDefault: 1 },
];

/** The keys of the vault: made-up values, so only their last characters show. */
const KEYS = [
  { name: 'GITHUB_TOKEN', value: 'github_pat_11EXAMPLE0000000000000000_demo0f3a9', domains: ['api.github.com'], commands: true, note: 'Pushes the shop’s branches', used: 3 * HOUR, ago: 40 * DAY },
  { name: 'MAPS_API_KEY', value: 'maps_live_0000000000000000000000demo41c7', domains: ['maps.example'], note: 'Map tiles for the store locator', query: 'api_key', used: 26 * HOUR, ago: 12 * DAY },
  { name: 'VOLTARO_PASSWORD', value: 'demo-password-not-real-2b9e', domains: ['app.voltaro.example'], note: 'The Voltaro sign-in, for the monthly bills', used: 9 * DAY, ago: 21 * DAY },
  { name: 'SHOP_DB_PASSWORD', value: 'demo-database-password-8d12', domains: [], commands: true, note: 'Reads the shop’s test database', used: null, ago: 2 * DAY },
];

/** Adds what is not there yet. Returns what takes it out again, for a picture that should leave the demo as it was. */
export async function connectAccounts(ctx) {
  const Database = createRequire(import.meta.url)('better-sqlite3');
  const withDb = (f) => {
    const db = new Database(path.join(ctx.home, '.hydor', 'hydor.db'));
    db.pragma('busy_timeout = 5000');
    try {
      return f(db);
    } finally {
      db.close();
    }
  };
  const now = Date.now();
  const has = await ctx.api('GET', '/api/connections');
  const catalog = (await ctx.api('GET', '/api/connections/catalog')).apps;
  const accounts = ACCOUNTS.filter((a) => !has.connections.some((c) => c.id === a.id));
  const keys = KEYS.filter((k) => !has.secrets.some((s) => s.name === k.name));
  for (const { used, ago, ...k } of keys) await ctx.api('POST', '/api/connections/secrets', k);
  withDb((db) => {
    const put = db.prepare(
      `insert or replace into conn_apps (id, app, enabled, status, error, fields, cred, hint, tools, tool_prefs, tested_at, created_at, updated_at, ask_default) values (?, ?, ?, ?, ?, ?, null, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const a of accounts) {
      const entry = catalog.find((c) => c.id === a.id);
      const tools = TOOLS[a.id]?.map(([name, description, annotations]) => ({ name, description, ...(annotations ? { annotations } : {}) }));
      put.run(a.id, JSON.stringify(entry), 1, a.status, null, JSON.stringify(a.fields ?? {}), a.hint ?? null, tools ? JSON.stringify(tools) : null, JSON.stringify(a.prefs), a.tested ? now - a.tested : null, now - a.ago, now - a.ago, a.askDefault);
    }
    const at = db.prepare('update conn_secrets set used_at = ?, created_at = ?, updated_at = ? where name = ?');
    for (const k of keys) at.run(k.used === null ? null : now - k.used, now - k.ago, now - k.ago, k.name);
  });
  return () =>
    withDb((db) => {
      for (const a of accounts) db.prepare('delete from conn_apps where id = ?').run(a.id);
      for (const k of keys) db.prepare('delete from conn_secrets where name = ?').run(k.name);
    });
}
