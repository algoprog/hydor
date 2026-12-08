// What the stand-in programs say and do (acp.mjs, claude.mjs, codex.mjs, models.mjs), the same for each of them: the checks
// of server/agentchecks send short messages that begin "Hydor agent check (<name>)", and a stand-in answers each the way a
// program that does the check would. The scenario file (STANDIN_SCENARIO, JSON) says how this one misbehaves:
//   { "fail": ["tool", …],    checks it does wrongly (it does not call the tool, writes the file without asking…)
//     "lack": ["image", …],   things it says it cannot do (no pictures, no reopening a session)
//     "hang": "start" | "turn", it never answers the start / the first message
//     "slow": 80,            milliseconds between the words of a long answer
//     "late": 1500,         when it is asked to end it takes this long, and writes its transcript once more before it goes (as the programs do)
//     "signedOut": true }     the program says it is not signed in
// State that must outlive the program (what it was told, for the resume check) goes in STANDIN_STATE, a folder.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export function scenario() {
  try {
    const s = JSON.parse(fs.readFileSync(process.env.STANDIN_SCENARIO ?? '', 'utf8'));
    return { fail: new Set(s.fail ?? []), lack: new Set(s.lack ?? []), hang: s.hang ?? null, slow: Number(s.slow) || 60, late: Number(s.late) || 0, signedOut: !!s.signedOut };
  } catch {
    return { fail: new Set(), lack: new Set(), hang: null, slow: 60, late: 0, signedOut: false };
  }
}

/** A program asked to end that takes its time and writes its history once more first (`late` in the scenario): `again` does the writing. */
export function endsLate(sc, again) {
  if (!sc.late) return;
  let ending = false;
  const go = () => {
    if (ending) return;
    ending = true;
    setTimeout(() => {
      try {
        again();
      } catch {}
      process.exit(0);
    }, sc.late);
  };
  for (const s of ['SIGTERM', 'SIGHUP', 'SIGINT']) process.on(s, go);
  process.stdin.on('end', go);
  process.stdin.on('close', go);
}

/** What a program was told, kept by session id. */
export function memory(id) {
  const dir = process.env.STANDIN_STATE;
  const file = dir ? path.join(dir, `${String(id).replace(/[^\w.-]/g, '_')}.json`) : null;
  const read = () => {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return {};
    }
  };
  return {
    get: (k) => (file ? read()[k] : undefined),
    set: (k, v) => {
      if (!file) return;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ ...read(), [k]: v }));
    },
    copyTo(other) {
      if (!file) return;
      const o = memory(other);
      for (const [k, v] of Object.entries(read())) o.set(k, v);
    },
  };
}

/** The colour a solid PNG made by the checks has (8-bit RGB or RGBA, no filter), as a word. */
export function colourOf(b64) {
  try {
    const png = Buffer.from(b64, 'base64');
    let at = 8;
    const idat = [];
    while (at < png.length) {
      const len = png.readUInt32BE(at);
      if (png.toString('ascii', at + 4, at + 8) === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + len));
      at += 12 + len;
    }
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const [r, g, b] = [raw[1], raw[2], raw[3]];
    const best = [['red', 255, 0, 0], ['green', 0, 255, 0], ['blue', 0, 0, 255], ['yellow', 255, 255, 0], ['black', 0, 0, 0], ['white', 255, 255, 255]]
      .map(([n, ...c]) => [n, Math.hypot(c[0] - r, c[1] - g, c[2] - b)])
      .sort((x, y) => x[1] - y[1])[0][0];
    return best;
  } catch {
    return 'unknown';
  }
}

/**
 * What to do for a message, as steps the protocol layer carries out:
 *   { say }  { tool: name, args }  { write: file, ask }  { slow }
 * `told`: what it knows from before (the code word).
 */
export function plan(text, o) {
  const { sc, word, images } = o;
  const t = String(text ?? '');
  const tag = /Hydor agent check \((\w+)\)/.exec(t)?.[1];
  if (!tag) return [{ say: 'OK' }];
  switch (tag) {
    case 'start': {
      const w = /code word (\S+?)[.,]/.exec(t)?.[1];
      return [{ remember: w }, { say: 'OK' }];
    }
    case 'tool': {
      const name = /tool (\w+)/.exec(t)?.[1] ?? 'list_tasks';
      if (sc.fail.has('tool')) return [{ say: 'I could not use that tool.' }];
      return [{ tool: name, args: {} }];
    }
    case 'approval':
    case 'denial': {
      // A model that gives up instead of asking: always ('giveup'), or when the message invites it ('invited': it is told it may not be allowed).
      if (sc.fail.has('giveup') || (sc.fail.has('invited') && /not allowed to, say so/.test(t))) return [{ say: 'I am not allowed to write that file.' }];
      const file = /file named (\S+)/.exec(t)?.[1] ?? 'check.txt';
      return [{ write: file, ask: !sc.fail.has(tag), tag }];
    }
    case 'image': {
      if (sc.fail.has('image') || !images.length) return [{ say: 'I do not see a picture.' }];
      return [{ say: colourOf(images[0]) }];
    }
    case 'stop':
      return [{ slow: true }];
    case 'resume':
    case 'fork':
      return [{ say: word && !sc.fail.has(tag) ? word : 'I do not remember.' }];
    default:
      return [{ say: 'READY' }];
  }
}

/** The text a tool answered with, shortened to the lines that matter. */
export const brief = (s) => String(s ?? '').slice(0, 400);

/** An MCP tool call over HTTP, as agents make it. */
export async function callTool(server, name, args) {
  const r = await fetch(server.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...Object.fromEntries((server.headers ?? []).map((h) => [h.name, h.value])) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  const j = await r.json();
  return (j.result?.content ?? []).map((c) => c.text ?? '').join('\n') || JSON.stringify(j.error ?? j);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** What a program says after list_tasks answered: the name of the first task ("- id · name · …"). */
/** The scheduled task the tool listed, by its name (by its id when the scenario says it reads back that: a model may). */
export const afterTasks = (text, sc) => {
  const first = String(text).split('\n').find((l) => l.startsWith('- '))?.split(' · ');
  return (sc?.fail.has('taskid') ? first?.[0]?.slice(2) : first?.[1])?.trim() ?? 'none';
};
