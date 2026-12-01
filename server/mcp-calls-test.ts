// A call of the app's own tools through the MCP server (server/mcp.ts readingCalls): its arguments are read by the tool's schema
// before it runs (a list as JSON text, an argument under another name), and a failed call that still does not fit is told
// what the tool takes, in a note that is the agent's alone (misfitNote, shared/tool-notes.ts forPeople and misfitted).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/mcp-calls-test.ts && DATA_DIR=/tmp/hydor-test-mcp-calls node dist/dev/mcp-calls-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Fastify from 'fastify';
import { misfitNote, wrongIn } from './agent/calls.ts';
import { config } from './config.ts';
import { registerFeatures } from './features/registry.ts';
import { mcpRoutes, readingCalls, runToken } from './mcp.ts';
import { forPeople, misfitted, MISFIT } from '../shared/tool-notes.ts';

type Given = Record<string, any>;
type Out = string | { text: string; isError?: boolean; images?: { data: string; mimeType: string }[] };
interface Recorded {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  run: (args: Given) => Promise<Out>;
}

// show_screenshots as the app registers it, cut to what these checks read: a list of at least one, each with a file and a label.
const SHOTS = {
  type: 'object',
  properties: {
    shots: {
      type: 'array',
      minItems: 1,
      maxItems: 120,
      items: {
        type: 'object',
        properties: {
          file: { type: 'string', description: "The picture's path." },
          label: { type: 'string', description: 'The screen it shows.' },
        },
        required: ['file', 'label'],
      },
    },
  },
  required: ['shots'],
};

// present_files as the app registers it (server/documents/index.ts).
const FILES = {
  type: 'object',
  properties: {
    files: {
      type: 'array',
      minItems: 1,
      maxItems: 12,
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          caption: { type: 'string' },
        },
        required: ['path'],
      },
    },
  },
  required: ['files'],
};

/** A tool that records the arguments it runs with and answers with what `answer` returns. */
function tool(name: string, schema: Record<string, unknown>, answer: (args: Given) => Out | Promise<Out>) {
  const seen: Given[] = [];
  const t: Recorded = {
    name,
    description: `The ${name} tool.`,
    inputSchema: schema,
    annotations: { readOnlyHint: true },
    run: async (args) => {
      seen.push(args);
      return answer(args);
    },
  };
  return { t, seen };
}

const results: [string, boolean, string][] = [];
const check = async (name: string, fn: () => Promise<void>) => {
  try {
    await fn();
    results.push([name, true, '']);
  } catch (e) {
    results.push([name, false, (e as Error).stack ?? String(e)]);
  }
};

await check('arguments are fitted before the tool runs: a list written as JSON text under another name', async () => {
  const { t, seen } = tool('present_files', FILES, () => 'Shown.');
  const out = await readingCalls(t as any).run({ paths: '["a"]' });
  assert.equal(out, 'Shown.');
  assert.deepEqual(seen, [{ files: [{ path: 'a' }] }]);
});

await check('arguments given as one JSON text are fitted too', async () => {
  const { t, seen } = tool('present_files', FILES, () => 'Shown.');
  await readingCalls(t as any).run('{"paths":"[\\"a\\",\\"b\\"]"}' as any);
  assert.deepEqual(seen, [{ files: [{ path: 'a' }, { path: 'b' }] }]);
});

await check('arguments that already fit reach the tool as they are', async () => {
  const { t, seen } = tool('present_files', FILES, () => 'Shown.');
  await readingCalls(t as any).run({ files: [{ path: 'a', caption: 'x' }] });
  assert.deepEqual(seen, [{ files: [{ path: 'a', caption: 'x' }] }]);
});

await check('name, description, input schema and annotations stay', async () => {
  const { t } = tool('present_files', FILES, () => 'Shown.');
  const r = readingCalls(t as any);
  assert.equal(r.name, 'present_files');
  assert.equal(r.description, t.description);
  assert.equal(r.inputSchema, t.inputSchema);
  assert.equal(r.annotations, t.annotations);
});

await check('a text result is unchanged, also when the arguments do not fit', async () => {
  const { t } = tool('show_screenshots', SHOTS, () => 'Shown nothing.');
  assert.equal(await readingCalls(t as any).run({ shots: [] }), 'Shown nothing.');
});

await check('a result without isError is unchanged, also when the arguments do not fit', async () => {
  const { t } = tool('show_screenshots', SHOTS, () => ({ text: 'Shown nothing.', images: [{ data: 'AAAA', mimeType: 'image/png' }] }));
  assert.deepEqual(await readingCalls(t as any).run({ shots: [] }), { text: 'Shown nothing.', images: [{ data: 'AAAA', mimeType: 'image/png' }] });
});

await check('an error with arguments that do not fit: the note is added after a blank line, the pictures are kept', async () => {
  const images = [{ data: 'AAAA', mimeType: 'image/png' }];
  const { t } = tool('show_screenshots', SHOTS, () => ({ text: 'Give shots.', isError: true, images }));
  const r = (await readingCalls(t as any).run({ shots: [] })) as { text: string; isError: boolean; images: unknown };
  const note = misfitNote('show_screenshots', SHOTS, wrongIn({ shots: [] }, SHOTS));
  assert.equal(r.text, `Give shots.\n\n${note}`);
  assert.match(note, /^This call did not fit what show_screenshots takes: shots is empty: it needs at least one\. It takes /);
  assert.ok(note.endsWith('Call it again that way.'));
  assert.equal(r.isError, true);
  assert.deepEqual(r.images, images);
  // The conversation shows the answer as it was, and the note is the agent's alone.
  assert.equal(forPeople(r.text), 'Give shots.');
  assert.equal(misfitted(r.text), true);
  assert.ok(r.text.includes(MISFIT));
});

await check('an error with arguments that fit: the text is unchanged', async () => {
  const { t } = tool('show_screenshots', SHOTS, () => ({ text: 'Could not read a.png.', isError: true }));
  const r = await readingCalls(t as any).run({ shots: [{ file: 'a.png', label: 'Home' }] });
  assert.deepEqual(r, { text: 'Could not read a.png.', isError: true });
});

await check('a thrown error with arguments that do not fit: its message ends with the note', async () => {
  const { t } = tool('show_screenshots', SHOTS, () => {
    throw new Error('Nothing shown.');
  });
  await assert.rejects(readingCalls(t as any).run({ shots: [] }), (e: Error) => {
    const note = misfitNote('show_screenshots', SHOTS, wrongIn({ shots: [] }, SHOTS));
    assert.equal(e.message, `Nothing shown.\n\n${note}`);
    assert.equal(forPeople(e.message), 'Nothing shown.');
    assert.equal(misfitted(e.message), true);
    return true;
  });
});

await check('a thrown error with arguments that fit: its message is as it was', async () => {
  const { t } = tool('show_screenshots', SHOTS, () => {
    throw new Error('Nothing shown.');
  });
  await assert.rejects(readingCalls(t as any).run({ shots: [{ file: 'a.png', label: 'Home' }] }), { message: 'Nothing shown.' });
});

await check('a note of a failed call is taken out for people, and what remains is not a misfit once the note is gone', async () => {
  const { t } = tool('show_screenshots', SHOTS, () => ({ text: 'Give shots.', isError: true }));
  const r = (await readingCalls(t as any).run({ shots: [] })) as { text: string };
  assert.equal(forPeople(r.text), 'Give shots.');
  assert.equal(misfitted('Give shots.'), false);
});

// ---- over the wire ------------------------------------------------------------------------------------------

await check('a session’s server: a wrong call is read and answered, and what is always in the prompt is marked for Claude Code alone', async () => {
  const plain = { name: 'recall', description: 'Looks notes up.', inputSchema: { type: 'object', properties: { query: { type: 'string' } } }, run: async () => 'Nothing.' };
  const shown: Given[] = [];
  const shots = { name: 'show_screenshots', description: 'Shows pictures.', inputSchema: SHOTS, always: true, run: async (a: Given) => (a.shots?.length ? (shown.push(a), 'Shown.') : { text: 'Give shots.', isError: true }) };
  registerFeatures([{ id: 'test', tools: () => [plain, shots] }] as any, {} as any);
  const app = Fastify();
  let agent = 'claude';
  const sessions = { liveByRunSoon: async () => ({ key: `${agent}:1`, agent, cwd: '/tmp' }), acpAccountAgentOf: () => null, adapterByRun: () => undefined } as any;
  mcpRoutes(app, null as any, sessions, () => '');
  await app.ready();
  fs.mkdirSync(config.dataDir, { recursive: true }); // where the key its addresses are signed with is kept
  const rpc = async (method: string, params?: unknown) => (await app.inject({ method: 'POST', url: `/mcp/run/${runToken('r1')}`, payload: { jsonrpc: '2.0', id: 1, method, params } })).json().result;
  const marks = async () => Object.fromEntries((await rpc('tools/list')).tools.map((t: any) => [t.name, t._meta?.['anthropic/alwaysLoad']]));
  assert.deepEqual(await marks(), { recall: undefined, show_screenshots: true });
  agent = 'codex';
  assert.deepEqual(await marks(), { recall: undefined, show_screenshots: undefined }, 'no mark for another program');
  // The call the fix came from: an empty list, and a title the tool does not take.
  const r = await rpc('tools/call', { name: 'show_screenshots', arguments: { title: 'Before and after', shots: [] } });
  assert.equal(r.isError, true);
  assert.equal(r.content[0].text, `Give shots.\n\n${MISFIT} show_screenshots takes: shots is empty: it needs at least one. It takes { shots: [{ file: string, label: string }] }. Call it again that way.`);
  // Other names, and the list as text.
  const ok = await rpc('tools/call', { name: 'show_screenshots', arguments: { screenshots: '[{"path":"a.png","title":"Home"}]' } });
  assert.equal(ok.content[0].text, 'Shown.');
  assert.deepEqual(shown, [{ shots: [{ file: 'a.png', label: 'Home' }] }]);
  await app.close();
});

let failed = 0;
for (const [name, ok, err] of results) {
  if (ok) console.log(`ok   ${name}`);
  else {
    failed++;
    console.log(`FAIL ${name}\n${err}`);
  }
}
console.log(`${results.length - failed}/${results.length} passed`);
if (failed) process.exitCode = 1;
