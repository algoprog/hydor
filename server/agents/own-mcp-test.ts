// The user's own MCP servers, which an added Claude Code account's folder does not have (accounts.ts ownMcpServers), join
// the ones the app gives a session: in the same --mcp-config file, the app's own first on a name clash, and none of them in a
// session that is to have no MCP servers of the user's (an assistant's strictMcp). Build and run with scratch folders:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/own-mcp-test.ts
//   DATA_DIR=/tmp/hydor-test-own-mcp node dist/dev/own-mcp-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { claudeSpec, mcpRunFiles, removeMcpRunFiles } from './claude.ts';
import { config } from '../config.ts';

if (!config.dataDir.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const own = { files: { type: 'stdio', command: 'files-mcp', args: [], env: {} }, shared: { type: 'stdio', command: 'users-own', args: [], env: {} } };
const given = (over: Record<string, unknown> = {}) => ({
  instructions: [],
  notes: [],
  mcpServers: { shared: { type: 'http' as const, url: 'https://app.example/mcp' } },
  env: {},
  args: [],
  skillRoots: [],
  disallowedTools: [],
  allowedTools: [],
  strictMcp: false,
  codexConfig: {},
  builtinTools: null,
  ...over,
});
const base = { cwd: '/', sessionId: '00000000-0000-0000-0000-0000000000bb' };
const servers = (o: Parameters<typeof claudeSpec>[0], runId: string) => {
  const spec = claudeSpec({ ...o, runId }, {});
  const at = spec.args.indexOf('--mcp-config');
  const out = at < 0 ? null : JSON.parse(fs.readFileSync(spec.args[at + 1], 'utf8')).mcpServers;
  removeMcpRunFiles(runId);
  return { spec, out };
};

{
  // The user's servers are in the file with the app's page server.
  const { out } = servers({ ...base, ownMcp: own, pageServer: 'http://127.0.0.1:8790/mcp/run/r1.sig' }, 'own-mcp-1');
  assert.equal(Object.keys(out).length, 3, 'theirs (two) and the app\'s page server');
  assert.deepEqual(out.files, own.files);
  assert.deepEqual(out.shared, own.shared);
}
{
  // The app's own win on a name clash.
  const { out } = servers({ ...base, ownMcp: own, add: given() as any }, 'own-mcp-2');
  assert.equal(out.shared.url, 'https://app.example/mcp', 'the app\'s server, not the user\'s of that name');
  assert.equal(out.shared.command, undefined);
  assert.deepEqual(out.files, own.files, 'the other of theirs stays');
}
{
  // An assistant with no MCP servers of the user's: none of theirs, and the flag that says so.
  const { out, spec } = servers({ ...base, ownMcp: own, add: given({ strictMcp: true }) as any }, 'own-mcp-3');
  assert.deepEqual(Object.keys(out), ['shared'], 'only the app\'s');
  assert.ok(spec.args.includes('--strict-mcp-config'));
  const alone = servers({ ...base, ownMcp: own, add: given({ strictMcp: true, mcpServers: {} }) as any }, 'own-mcp-4');
  assert.equal(alone.out, null, 'none at all: no file');
}
{
  // Nothing of theirs (the program's own account, which reads its own settings): the file is the app's alone.
  const { out } = servers({ ...base, add: given() as any }, 'own-mcp-5');
  assert.deepEqual(Object.keys(out), ['shared']);
  assert.equal(servers({ ...base }, 'own-mcp-6').out, null);
  // Their servers alone are a file too, in one place with a run's own name.
  const only = servers({ ...base, ownMcp: own }, 'own-mcp-7');
  assert.deepEqual(Object.keys(only.out).sort(), ['files', 'shared']);
  assert.ok(!only.spec.args.includes('--strict-mcp-config'));
  assert.ok(!fs.existsSync(mcpRunFiles('own-mcp-7').config), 'and the file is removed with the run');
}
console.log('own-mcp-test: all passed');
