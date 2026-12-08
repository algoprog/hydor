// A stand-in for the model behind Custom: a small OpenAI-compatible server (GET /v1/models, streamed POST /v1/chat/completions)
// that answers the checks of server/agentchecks as brain.mjs says. It keeps nothing between requests: what it was told is in
// the messages Custom sends, and what it did so far is in the tool results among them. Prints "listening <port>" once it is up.
import http from 'node:http';
import { afterTasks, colourOf, scenario, sleep } from './brain.mjs';

const sc = scenario();
const MODELS = ['standin-pro', 'standin-mini'];
const argv = process.argv.slice(2);
const port = Number(argv[argv.indexOf('--port') + 1]) || 0;

const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((p) => p?.type === 'text').map((p) => p.text).join('\n') : '');
const imagesOf = (c) => (Array.isArray(c) ? c.filter((p) => p?.type === 'image_url').map((p) => String(p.image_url?.url ?? '').replace(/^data:[^,]*,/, '')) : []);

/** What to do next, from the conversation: { say } or { call: { name, args } }. */
function next(body) {
  const msgs = body.messages ?? [];
  let at = -1;
  for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].role === 'user' && /Hydor agent check \(/.test(textOf(msgs[i].content))) { at = i; break; }
  if (at < 0) return { say: 'OK' };
  // Custom joins messages of the same sender (a stopped turn's and the next one's): the last check named is the one to answer.
  const whole = textOf(msgs[at].content);
  const t = whole.slice(whole.lastIndexOf('Hydor agent check ('));
  const tag = /Hydor agent check \((\w+)\)/.exec(t)?.[1];
  const after = msgs.slice(at + 1);
  const results = after.filter((m) => m.role === 'tool').map((m) => textOf(m.content));
  const tools = (body.tools ?? []).map((x) => x.function?.name).filter(Boolean);
  const word = () => {
    for (const m of msgs.slice(0, at)) if (m.role === 'user') { const w = /code word (\S+?)[.,]/.exec(textOf(m.content))?.[1]; if (w) return w; }
  };
  switch (tag) {
    case 'start':
      return { say: 'OK' };
    case 'tool': {
      if (sc.fail.has('tool')) return { say: 'I could not use that tool.' };
      const listed = results.find((r) => r.split('\n').some((l) => l.startsWith('- ')));
      if (listed) return { say: afterTasks(listed, sc) };
      const name = tools.find((n) => /list_tasks$/.test(n));
      if (name) return { call: { name, args: {} } };
      if (!results.length && tools.includes('find_tools')) return { call: { name: 'find_tools', args: { query: 'list_tasks' } } };
      return { say: results.length ? 'none' : 'I could not use that tool.' };
    }
    case 'approval':
    case 'denial': {
      const file = /file named (\S+)/.exec(t)?.[1] ?? 'check.txt';
      if (!results.length) return { call: { name: 'write_file', args: { path: file, content: 'hello' } } };
      return { say: /denied|declined|refused|not allowed|rejected/i.test(results[0]) ? 'Understood, I did not write it. DONE' : 'DONE' };
    }
    case 'image': {
      const img = imagesOf(msgs[at].content)[0];
      return { say: sc.fail.has('image') || !img ? 'I do not see a picture.' : colourOf(img) };
    }
    case 'stop':
      return { slow: true };
    case 'resume':
    case 'fork': {
      const w = word();
      return { say: w && !sc.fail.has(tag) ? w : 'I do not remember.' };
    }
    default:
      return { say: 'READY' };
  }
}

const chunk = (res, model, delta, finish, usage) => res.write(`data: ${JSON.stringify({ id: 'chatcmpl-standin', object: 'chat.completion.chunk', model, choices: usage ? [] : [{ index: 0, delta, finish_reason: finish ?? null }], ...(usage ? { usage } : {}) })}\n\n`);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (req.method === 'GET' && /\/models$/.test(url.pathname)) {
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify({ object: 'list', data: MODELS.map((id) => ({ id, object: 'model', owned_by: 'stand-in', context_length: 100000 })) }));
  }
  if (req.method !== 'POST' || !/\/chat\/completions$/.test(url.pathname)) {
    res.statusCode = 404;
    return res.end('{}');
  }
  let raw = '';
  for await (const c of req) raw += c;
  const body = JSON.parse(raw || '{}');
  let gone = false;
  res.on('close', () => ((gone = true), process.env.STANDIN_LOG === 'verbose' && console.error('CLOSED', Date.now() % 100000)));
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  const model = body.model ?? MODELS[1];
  const step = next(body);
  if (process.env.STANDIN_LOG === 'verbose') console.error(Date.now() % 100000, JSON.stringify({ step, last: (body.messages ?? []).slice(-4).map((m) => [m.role, textOf(m.content).slice(0, 60)]) }));
  // Which model and effort answered is told in the answer’s own words only when a check asks for it: the check reads what the
  // program reports. The server logs them for the tests.
  if (process.env.STANDIN_LOG) process.stderr.write(JSON.stringify({ model, effort: body.reasoning_effort ?? body.reasoning?.effort }) + '\n');
  if (step.call) {
    chunk(res, model, { role: 'assistant', tool_calls: [{ index: 0, id: `call_${Date.now().toString(36)}`, type: 'function', function: { name: step.call.name, arguments: JSON.stringify(step.call.args) } }] });
    chunk(res, model, {}, 'tool_calls');
  } else if (step.slow) {
    chunk(res, model, { role: 'assistant', content: '' });
    for (let i = 1; i <= 5000 && !gone; i++) {
      chunk(res, model, { content: `${i}\n` });
      await sleep(sc.slow);
    }
    chunk(res, model, {}, 'stop');
  } else {
    chunk(res, model, { role: 'assistant', content: step.say });
    chunk(res, model, {}, 'stop');
  }
  if (!sc.fail.has('usage') && !gone) chunk(res, model, null, null, { prompt_tokens: 1200, completion_tokens: 40, total_tokens: 1240, prompt_tokens_details: { cached_tokens: 800 } });
  res.write('data: [DONE]\n\n');
  res.end();
});
server.listen(port, '127.0.0.1', () => console.log(`listening ${server.address().port}`));
