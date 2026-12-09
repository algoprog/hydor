// Checks for what a running step is classed as (doing.ts): shell commands, chained and with variables in front, and the
// agent's other tools. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs shared/doing-test.ts && node dist/dev/doing-test.js
import assert from 'node:assert/strict';
import { doingOfCommand, doingOfTool, needOfCard, pickMetric, shorten, splitChain, type DoingKind } from './doing.ts';
import type { ToolCategory, ToolInfo } from './types.ts';

let passed = 0;
let total = 0;
const test = (name: string, fn: () => void) => {
  total++;
  try {
    fn();
    passed++;
  } catch (e) {
    console.log(`✗ ${name}\n${(e as Error).stack ?? e}`);
    process.exitCode = 1;
  }
};

// ---- commands: [command, label, kind, detail]
const COMMANDS: [string, string | undefined, DoingKind, string | undefined][] = [
  ['OUTDIR=dist/dev node scripts/build-server.mjs server/x-test.ts && DATA_DIR=/tmp/a node dist/dev/x-test.js', undefined, 'testing', undefined],
  ['git commit -m x && git push', undefined, 'shipping', undefined],
  ['git add -A && git commit -m "fix: the thing; and more"', undefined, 'shipping', undefined],
  ['git status --short', undefined, 'running', 'git status --short'],
  ['git diff HEAD~1 | head -50', 'Show the last change', 'running', 'Show the last change'],
  ['cd /tmp/hydor-ux-status && npm run check', undefined, 'testing', 'npm run check'],
  ['mkdir -p /tmp/h/home /tmp/h/tmp && HOME=/tmp/h/home TMPDIR=/tmp/h/tmp CUDA_VISIBLE_DEVICES= npm run check', 'Run the checks', 'testing', 'Run the checks'],
  ['npm test', undefined, 'testing', 'npm test'],
  // What shared/checks.ts knows as a check is never only "Running".
  ['node --test', undefined, 'testing', 'node --test'],
  ['pnpm test -- --watch=false', undefined, 'testing', undefined],
  ['yarn test:unit', undefined, 'testing', undefined],
  ['node scripts/test.mjs memory guide/', undefined, 'testing', undefined],
  ['TMPDIR=/tmp/ht npm test', undefined, 'testing', undefined],
  ['npx vitest run src/lib', undefined, 'testing', undefined],
  ['python -m pytest tests/ -x -q', undefined, 'testing', undefined],
  ['pytest -k retrieval', undefined, 'testing', undefined],
  ['cargo test --release', undefined, 'testing', undefined],
  ['go test ./...', undefined, 'testing', undefined],
  ['./gradlew test', undefined, 'testing', undefined],
  ['mvn -q test', undefined, 'testing', undefined],
  ['bundle exec rspec spec/models', undefined, 'testing', undefined],
  ['make check', undefined, 'testing', undefined],
  ['tox -e py311', undefined, 'testing', undefined],
  ['nox -s tests', undefined, 'testing', undefined],
  ['ctest --output-on-failure', undefined, 'testing', undefined],
  ['npx tsc --noEmit -p web', undefined, 'checking', undefined],
  ['npm run typecheck', undefined, 'checking', undefined],
  ['npm run lint && npm run build', undefined, 'checking', undefined],
  ['eslint src --fix', undefined, 'checking', undefined],
  ['ruff check . && mypy pkg', undefined, 'checking', undefined],
  ['cargo clippy -- -D warnings', undefined, 'checking', undefined],
  ['tsc -p tsconfig.json', undefined, 'building', undefined],
  ['npm run build:server', undefined, 'building', undefined],
  ['OUTDIR=dist/dev node scripts/build-server.mjs', undefined, 'building', undefined],
  ['vite build --mode production', undefined, 'building', undefined],
  ['make', undefined, 'building', undefined],
  ['cmake --build build -j8', undefined, 'building', undefined],
  ['docker build -t app .', undefined, 'building', undefined],
  ['cargo build && go build ./cmd/x', undefined, 'building', undefined],
  ['npm ci', undefined, 'installing', undefined],
  ['sudo -n apt-get install -y ripgrep', undefined, 'installing', undefined],
  ['pip install -r requirements.txt', undefined, 'installing', undefined],
  ['uv pip install numpy', undefined, 'installing', undefined],
  ['brew install jq', undefined, 'installing', undefined],
  ['npm install && npm run build', undefined, 'building', undefined],
  ['sudo -n systemctl restart web-agent.service', undefined, 'shipping', undefined],
  ['rsync -a dist/web/ /srv/app/web/', undefined, 'shipping', undefined],
  ['npm run build && rsync -a dist/ srv:/app/', undefined, 'shipping', undefined],
  ['gh pr create --fill', undefined, 'shipping', undefined],
  ['npm publish --access public', undefined, 'shipping', undefined],
  ['docker push me/app:1', undefined, 'shipping', undefined],
  ['git tag -a v1 -m v1', undefined, 'shipping', undefined],
  ["job run --name 'Train the ranker' --tag experiments --eta 2h -- python train.py --epochs 3", undefined, 'running', 'Train the ranker'],
  ["job run --name 'Unit tests' -- npm test", undefined, 'testing', 'Unit tests'],
  ['waitfor --pid 4242 --timeout 30m', undefined, 'waiting', 'waitfor --pid 4242 --timeout 30m'],
  ['job wait 12', undefined, 'waiting', undefined],
  ['sleep 30 && curl -s localhost:3000/api/health', undefined, 'waiting', undefined],
  ["bash -lc 'cd app && npm test'", undefined, 'testing', undefined],
  ['grep -rn "TODO" server | head', undefined, 'searching-code', '"TODO"'],
  ['sym --refs liveState', undefined, 'searching-code', '"liveState"'],
  ['sed -n 1,40p server/sessions.ts', undefined, 'reading', 'sessions.ts'],
  ['cat <<EOF > a.txt\nnpm test\nEOF', undefined, 'running', undefined],
  ['python3 - <<"PY"\nprint(1)\nPY', undefined, 'running', undefined],
  ['echo "npm test" > note.txt', undefined, 'running', undefined],
  ['timeout 600 npm test 2>&1 | tail -20', undefined, 'testing', undefined],
  ['node -e "console.log(1)"', undefined, 'running', undefined],
  ['git -C /tmp/x push origin main', undefined, 'shipping', undefined],
  ['cd /tmp/x; ls', undefined, 'running', 'ls'],
];

for (const [cmd, label, kind, detail] of COMMANDS) {
  test(`command: ${cmd.replace(/\n/g, '⏎').slice(0, 70)}`, () => {
    const d = doingOfCommand(cmd, label);
    assert.equal(d.kind, kind, `kind of ${JSON.stringify(cmd)}`);
    if (detail !== undefined) assert.equal(d.detail, detail);
    else assert.ok(!d.detail || d.detail.length <= 80);
  });
}

// ---- tools
let n = 0;
const tool = (name: string, category: ToolCategory, title: string, more: Partial<ToolInfo> = {}): ToolInfo => ({ name, category, title, status: 'running', ...more }) as ToolInfo;
const TOOLS: [string, ToolInfo, DoingKind, string | undefined][] = [
  ['Edit one file', tool('Edit', 'edit', '/a/b/server/sessions.ts', { files: [{ path: '/a/b/server/sessions.ts', op: 'edit' }] as ToolInfo['files'] }), 'editing', 'sessions.ts'],
  ['edit title only', tool('Edit', 'edit', '/a/b/Timeline.tsx'), 'editing', 'Timeline.tsx'],
  ['apply_patch of 3 files', tool('apply_patch', 'edit', '3 files'), 'editing', '3 files'],
  ['multi-file change', tool('apply_patch', 'edit', 'x', { files: [{ path: 'a.ts', op: 'edit' }, { path: 'b.ts', op: 'edit' }] as ToolInfo['files'] }), 'editing', '2 files'],
  ['Read', tool('Read', 'read', '/home/u/p/README.md'), 'reading', 'README.md'],
  ['Grep', tool('Grep', 'search', 'liveState\\('), 'searching-code', '"liveState\\("'],
  ['Glob', tool('Glob', 'search', '**/*.test.ts'), 'searching-code', '"**/*.test.ts"'],
  ['Bash with description', tool('Bash', 'command', 'npm run build', { label: 'Build the web app' }), 'building', 'Build the web app'],
  ['Bash without', tool('Bash', 'command', 'FOO=1 pytest -q'), 'testing', 'FOO=1 pytest -q'.replace('FOO=1 ', '')],
  ['Codex command words', tool('exec_command', 'command', 'x', { input: { command: ['bash', '-lc', 'cargo test'] } }), 'testing', 'cargo test'],
  ['WebSearch', tool('WebSearch', 'web', 'rust async traits 2026'), 'web-search', 'rust async traits 2026'],
  ['web_search by the app', tool('mcp__hydor__web_search', 'mcp', 'hydor · web_search', { input: { query: 'bm25 variants' } }), 'web-search', 'bm25 variants'],
  ['Codex webSearch', tool('web_search', 'web', 'sigir 2026 deadlines'), 'web-search', 'sigir 2026 deadlines'],
  ['WebFetch', tool('WebFetch', 'web', 'https://docs.example.com/api/v2'), 'reading-pages', 'docs.example.com'],
  ['read_page', tool('mcp__hydor__read_page', 'mcp', 'hydor · read_page', { input: { url: 'https://www.nytimes.com/x' } }), 'reading-pages', 'nytimes.com'],
  ['WebFetch arxiv', tool('WebFetch', 'web', 'https://arxiv.org/abs/2401.00001'), 'reading-papers', 'arxiv.org'],
  ['read_page pdf', tool('mcp__hydor__read_page', 'mcp', 'x', { input: { url: 'https://example.org/files/paper.pdf?dl=1' } }), 'reading-papers', 'example.org'],
  ['read_document', tool('mcp__hydor__read_document', 'mcp', 'x', { input: { path: '/home/u/Docs/report.docx' } }), 'reading-pages', 'report.docx'],
  ['read_document pdf', tool('mcp__hydor__read_document', 'mcp', 'x', { input: { path: '/home/u/Docs/paper.pdf' } }), 'reading-papers', 'paper.pdf'],
  ['browser_open', tool('mcp__hydor__browser_open', 'mcp', 'x', { input: { url: 'https://github.com/login' } }), 'browser', 'github.com'],
  ['browser_act', tool('mcp__hydor__browser_act', 'mcp', 'x', { input: { steps: [] } }), 'browser', undefined],
  ['Agent', tool('Agent', 'task', 'Explore the sidebar code', { subagent: { title: 'Explore the sidebar code', state: 'running' } as ToolInfo['subagent'] }), 'delegating', 'Explore the sidebar code'],
  ['Task with description', tool('Task', 'task', 'Subagent', { input: { description: 'Write the docs' } }), 'delegating', 'Write the docs'],
  ['start_child_session', tool('mcp__hydor__start_child_session', 'mcp', 'x', { input: { title: 'Fix the importer' } }), 'delegating', 'Fix the importer'],
  ['Other MCP tool', tool('mcp__hydor__generate_image', 'mcp', 'hydor · generate_image'), 'tool', 'generate image'],
  ['Third-party MCP', tool('mcp__github__list_issues', 'mcp', 'github · list_issues'), 'tool', 'list issues'],
  ['save_doc', tool('mcp__hydor__save_doc', 'mcp', 'hydor · save_doc', { input: { title: 'Quarterly report', blocks: [] } }), 'writing', 'Quarterly report'],
  ['save_slides short name', tool('save_slides', 'mcp', 'x', { input: { title: 'Pitch deck' } }), 'writing', 'Pitch deck'],
  ['third-party save_ is not writing', tool('mcp__notes__save_note', 'mcp', 'notes · save_note'), 'tool', 'save note'],
  ['TodoWrite', tool('TodoWrite', 'todo', 'Updated the plan'), 'thinking', undefined],
  ['BashOutput', tool('BashOutput', 'command', 'Read output of bg_1'), 'waiting', 'Read output of bg_1'],
];
for (const [name, t, kind, detail] of TOOLS) {
  test(`tool: ${name}`, () => {
    const d = doingOfTool({ ...t, id: `t${++n}` } as ToolInfo);
    assert.equal(d.kind, kind);
    assert.equal(d.detail, detail);
  });
}

// ---- helpers
test('splitChain keeps quoted separators together', () => {
  assert.deepEqual(splitChain('git commit -m "a && b; c" && git push 2>&1 | tail'), ['git commit -m "a && b; c"', 'git push 2>&1', 'tail']);
  assert.deepEqual(splitChain('echo $(a && b) ; c'), ['echo $(a && b)', 'c']);
});
test('shorten: first line, about 60 characters', () => {
  assert.equal(shorten('a\nb'), 'a');
  assert.equal(shorten('x'.repeat(100)).length, 60);
  assert.ok(shorten('x'.repeat(100)).endsWith('…'));
});
test('needOfCard tells the cards apart', () => {
  assert.deepEqual(needOfCard({ kind: 'command', title: 'Run command', detail: 'git push origin main' }), { kind: 'approve', detail: 'git push origin main' });
  assert.deepEqual(needOfCard({ kind: 'file', title: 'Edit c.ts', detail: '/a/b/c.ts\n+x' }), { kind: 'approve', detail: 'c.ts' });
  assert.deepEqual(needOfCard({ kind: 'question', title: 'Question', questions: [{ id: 'q', question: 'Squash the 4 commits into one?', options: [] }] }), { kind: 'answer', detail: 'Squash the 4 commits into one?' });
  assert.deepEqual(needOfCard({ kind: 'plan', title: 'Plan' }), { kind: 'plan' });
  assert.deepEqual(needOfCard({ kind: 'command', title: 'Run command', detail: '# Push it\ngit push origin main' }), { kind: 'approve', detail: 'git push origin main' });
  assert.deepEqual(needOfCard({ kind: 'other', title: 'Server details', form: { fields: [] } }), { kind: 'form', detail: 'Server details' });
  assert.deepEqual(needOfCard({ kind: 'tool', title: 'browser_ask_user' }, { name: 'mcp__hydor__browser_ask_user', input: { url: 'https://github.com/login' } }), { kind: 'sign-in', detail: 'github.com' });
});
test('pickMetric: named, then validation-like, then loss, then the first', () => {
  assert.deepEqual(pickMetric({ loss: 0.3, 'ndcg@10': 0.4 }), { name: 'ndcg@10', value: 0.4 });
  assert.deepEqual(pickMetric({ lr: 1e-4, train_loss: 0.3 }), { name: 'train_loss', value: 0.3 });
  assert.deepEqual(pickMetric({ lr: 1e-4, seed: 3 }), { name: 'lr', value: 1e-4 });
  assert.deepEqual(pickMetric({ lr: 1e-4, 'ndcg@10': 0.4 }, 'lr'), { name: 'lr', value: 1e-4 });
  assert.equal(pickMetric({}), undefined);
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exitCode = 1;
