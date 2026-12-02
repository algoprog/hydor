// The answer UIs agents really wrote: every ```ui block in Claude Code's conversations (once each, those that read as
// JSON), as a cards file for check.mjs --file. They are your own conversations: keep the file out of the repository.
//
//   node scripts/answer-ui-phone/real-cards.mjs [folder…] > /tmp/cards.json
//
// Reads ~/.claude/projects unless given the folders (a projects/ folder of Claude Code's, or several).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const dirs = process.argv.slice(2).length ? process.argv.slice(2) : [path.join(os.homedir(), '.claude/projects')];
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.jsonl')) files.push(p);
  }
};
for (const d of dirs) if (fs.existsSync(d)) walk(d);

const BLOCK = /```ui ([a-z0-9-]+)[ \t]*\n([\s\S]*?)\n```/g;
const seen = new Map();
for (const f of files) {
  const lines = readline.createInterface({ input: fs.createReadStream(f), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line.includes('```ui ')) continue;
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      continue;
    }
    if (m.type !== 'assistant') continue;
    const content = typeof m.message?.content === 'string' ? [{ type: 'text', text: m.message.content }] : (m.message?.content ?? []);
    for (const c of content) {
      if (c.type !== 'text') continue;
      for (const [, name, body] of c.text.matchAll(BLOCK)) {
        const code = body.trim();
        if (seen.has(code)) continue;
        try {
          JSON.parse(code);
        } catch {
          continue;
        }
        seen.set(code, { name, code, at: m.timestamp ?? '' });
      }
    }
  }
}
const cards = [...seen.values()].sort((a, b) => a.at.localeCompare(b.at));
const count = {};
for (const c of cards) c.key = `${c.name}:${(count[c.name] = (count[c.name] ?? 0) + 1)}`;
process.stdout.write(JSON.stringify(cards));
console.error(`${cards.length} cards of ${Object.keys(count).length} UIs from ${files.length} conversations`);
