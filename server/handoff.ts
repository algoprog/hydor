// Moving a conversation to another agent (Claude Code, Codex, Antigravity CLI, Grok Build, Custom, or any
// other ACP agent): a new native transcript in the same Hydor session, whose first message carries a
// budgeted selection of the conversation so far plus all retained artifacts and state from the prior
// session (git branch/worktree/PR, files changed/presented/attached, saved Hydor pages, generated media,
// agent-private plans/artifacts, show_html pages, subagents, screenshots, active runs/jobs, and a clean
// full Markdown record of the conversation so nothing is lost even if messages are omitted or the old
// session is later deleted).
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Agent, FileChange, HandoffInfo, PullRequestInfo, SessionSummary, TimelineItem, ToolItem, WorktreeInfo } from '../shared/types.ts';
import { acpSessionOf } from './agents/acp.ts';
import { config } from './config.ts';
import { git } from './git.ts';

/** Characters of history carried over (about 15K tokens). */
export const HANDOFF_BUDGET = 60_000;

/** Where retained handoff bundles live (full conversation Markdown + copied agent artifacts). */
export const handoffsDir = (dataDir = config.dataDir) => path.join(dataDir, 'handoffs');

const fromName = (from: Pick<SessionSummary, 'agent' | 'acpName'>): string =>
  from.agent === 'claude' ? 'Claude Code' : from.agent === 'codex' ? 'Codex' : from.acpName || 'an ACP agent';
const BLOCK = /^<conversation-handoff((?:\s+[a-z]+="[^"]*")*)>\n([\s\S]*?)\n<\/conversation-handoff>\n*/;

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/\n/g, ' ');
const unattr = (s: string) => s.replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/** The app's own tool's name without its server's prefix across Claude Code, Codex, Custom, Antigravity CLI and Grok Build. */
export function bareTool(name: string): string {
  return (
    /^(?:Run )?(?:mcp__(?:hydor|naget-agent|agent-console)__|mcp_hydor_|hydor__|hydor:\s*|naget-agent:\s*)(\w+)$/.exec(name.trim())?.[1] ??
    name.trim()
  );
}

export interface HandoffGitState {
  repo?: string;
  branch?: string;
  detached?: boolean;
  head?: string;
  worktree?: WorktreeInfo;
  aheadCommits?: string[];
  dirtyFiles?: string[];
  branches?: string[];
  pr?: PullRequestInfo;
}

export interface HandoffPageRef {
  id: string;
  title: string;
  kind?: string;
  version: number;
  projectFile?: string;
}

export interface HandoffMediaRef {
  id: string;
  kind: string;
  title: string;
  file: string;
}

export interface HandoffSubagentRef {
  key: string;
  title: string;
  agent: string;
  model?: string;
  status: string;
  branch?: string;
  worktree?: string;
  reply?: string;
}

export interface HandoffShotRef {
  label: string;
  phase: string;
  viewport: string;
  theme?: string;
  section?: string;
}

export interface HandoffArtifactRef {
  label: string;
  path: string;
  originalPath?: string;
}

export interface HandoffExtras {
  bundleDir?: string;
  conversationFile?: string;
  git?: HandoffGitState;
  pages?: HandoffPageRef[];
  media?: HandoffMediaRef[];
  presentedFiles?: { path: string; caption?: string }[];
  exportedFiles?: string[];
  attachedFiles?: string[];
  artifacts?: HandoffArtifactRef[];
  subagents?: HandoffSubagentRef[];
  shots?: HandoffShotRef[];
  sites?: { name: string; path: string; visibility: string }[];
  appRuns?: { id: string; appName: string; status: string }[];
  experiments?: { id: string; name?: string; status: string }[];
  jobs?: { id: string; name: string; state: string }[];
  sessionNotes?: string[];
  priorContext?: string;
  compacted?: { summary: string; items: TimelineItem[]; truncated?: boolean };
  canReadSession?: boolean;
}

export interface TimelineExtract {
  changed: Map<string, 'create' | 'edit' | 'delete'>;
  presented: { path: string; caption?: string }[];
  exported: string[];
  pageIds: string[];
  htmlPages: { title: string; html: string }[];
  attachedFiles: string[];
  externalFiles: string[];
}

interface Msg {
  role: 'user' | 'assistant';
  text: string;
  ts?: number;
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const keep = Math.floor((max - 60) / 2);
  return `${text.slice(0, keep)}\n\n[… ${(text.length - 2 * keep).toLocaleString('en-US')} characters left out …]\n\n${text.slice(-keep)}`;
}

const render = (m: Msg) => `### ${m.role === 'user' ? 'User' : 'Assistant'}${m.ts ? ` · ${new Date(m.ts).toISOString().slice(0, 16).replace('T', ' ')}` : ''}\n${m.text.trim()}\n`;

const SAVE_PAGE_TOOLS = new Set([
  'save_page',
  'save_doc',
  'save_slides',
  'save_sheet',
  'save_latex',
  'save_notebook',
  'save_diagram',
  'save_board',
  'page_action',
]);

function resolveRefPath(raw: string, cwd?: string, home = os.homedir()): string {
  const p = raw.trim();
  if (p === '~' || p.startsWith('~/')) return path.join(home, p.slice(1));
  if (cwd && !path.isAbsolute(p)) return path.resolve(cwd, p);
  return p;
}

const withinDir = (p: string, dir: string) => {
  const a = path.resolve(p);
  const b = path.resolve(dir);
  return a === b || a.startsWith(b + path.sep);
};

/** Files that must never be copied into a handoff bundle (keys, credentials, env files). */
function isSensitiveFile(p: string): boolean {
  const name = path.basename(p);
  if (/^\.env(\..+)?$/.test(name) && !/\.(example|sample|template|dist|defaults?)$/.test(name)) return true;
  if (/^(id_(rsa|dsa|ecdsa|ed25519)(_sk)?|.+\.(pem|key|p12|pfx|jks|keystore|kdbx)|\.netrc|\.npmrc|\.pypirc|\.git-credentials|\.pgpass|\.vault-token|credentials(\.json)?|\.htpasswd)$/.test(name)) return true;
  const home = os.homedir();
  const rel = withinDir(p, home) ? path.relative(home, p) : '';
  return /^(\.ssh|\.aws|\.gnupg|\.azure|\.kube|\.docker|\.password-store|\.config[\\/](gcloud|gh)|\.claude[\\/]\.credentials\.json|\.codex[\\/]auth\.json)([\\/]|$)/.test(rel);
}

/** Pulls produced files, handed-over files, saved page IDs, show_html pages and attached files from a timeline. */
export function extractFromTimeline(items: TimelineItem[], cwd?: string, home = os.homedir()): TimelineExtract {
  const changed = new Map<string, 'create' | 'edit' | 'delete'>();
  const presentedMap = new Map<string, { path: string; caption?: string }>();
  const exported = new Set<string>();
  const pageIds = new Set<string>();
  const htmlPages: { title: string; html: string }[] = [];
  const attachedFiles = new Set<string>();
  const externalFiles = new Set<string>();
  const absCwd = cwd ? path.resolve(cwd) : '';

  const noteExternal = (p: string) => {
    if (!absCwd || !path.isAbsolute(p)) return;
    if (!withinDir(p, absCwd)) externalFiles.add(p);
  };

  for (const it of items) {
    if (it.kind === 'user') {
      for (const m of it.text.matchAll(/(?:^|\n)Attached files:\n((?:- [^\n]*(?:\n|$))+)/g)) {
        for (const line of m[1].split('\n')) {
          const f = line.startsWith('- ') ? line.slice(2).trim() : '';
          if (f && path.isAbsolute(f)) attachedFiles.add(f);
        }
      }
      continue;
    }
    if (it.kind !== 'tool' || it.tool.status === 'error' || it.tool.status === 'declined') continue;
    const t = it.tool;
    for (const f of (t.files ?? []) as FileChange[]) {
      const abs = resolveRefPath(f.path, cwd, home);
      const prev = changed.get(abs);
      if (f.op === 'delete') changed.set(abs, 'delete');
      else if (f.op === 'create' && !prev) changed.set(abs, 'create');
      else if (!prev || prev === 'delete') changed.set(abs, f.op === 'create' ? 'create' : 'edit');
      if (f.op !== 'delete') noteExternal(abs);
    }

    const name = bareTool(t.name);
    const input = (t.input && typeof t.input === 'object' ? t.input : {}) as Record<string, unknown>;
    const output = typeof t.output === 'string' ? t.output : '';

    if (name === 'present_files') {
      const list = Array.isArray(input.files) ? input.files : [];
      for (const f of list) {
        const raw = typeof f === 'string' ? f : (f as { path?: unknown })?.path;
        if (typeof raw !== 'string' || !raw.trim()) continue;
        const abs = resolveRefPath(raw, cwd, home);
        const caption = typeof f === 'object' && f && typeof (f as { caption?: unknown }).caption === 'string' ? (f as { caption: string }).caption.trim() : undefined;
        presentedMap.set(abs, { path: abs, ...(caption ? { caption } : {}) });
        noteExternal(abs);
      }
    } else if (name === 'export_page') {
      const m = /^Wrote\s+(.+?)\s+\(\d+\s*KB\)/m.exec(output);
      if (m?.[1]) {
        const abs = resolveRefPath(m[1], cwd, home);
        exported.add(abs);
        noteExternal(abs);
      }
    } else if (SAVE_PAGE_TOOLS.has(name)) {
      if (typeof input.id === 'string' && input.id.trim()) pageIds.add(input.id.trim());
      for (const m of output.matchAll(/\(page\s+([a-f0-9]{6,20})\b/gi)) pageIds.add(m[1]);
    } else if (name === 'show_html') {
      const html = typeof input.html === 'string' ? input.html : '';
      if (html.trim()) {
        const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim() : `Page ${htmlPages.length + 1}`;
        htmlPages.push({ title, html });
      }
    }
  }

  return {
    changed,
    presented: [...presentedMap.values()],
    exported: [...exported],
    pageIds: [...pageIds],
    htmlPages,
    attachedFiles: [...attachedFiles],
    externalFiles: [...externalFiles],
  };
}

/** Collects live git state for the session folder (branch, worktree, commits, uncommitted files, PR). */
export async function collectGitState(cwd: string, worktree?: WorktreeInfo, pr?: PullRequestInfo): Promise<HandoffGitState | undefined> {
  if (!cwd || !fs.existsSync(cwd)) return pr || worktree ? { ...(worktree ? { worktree } : {}), ...(pr ? { pr } : {}) } : undefined;
  const top = await git(cwd, ['rev-parse', '--show-toplevel'], 5000);
  if (!top.ok) return pr || worktree ? { ...(worktree ? { worktree } : {}), ...(pr ? { pr } : {}) } : undefined;
  const repo = top.out.trim();
  const [br, headRes, statusRes, branchesRes] = await Promise.all([
    git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD'], 5000),
    git(cwd, ['rev-parse', '--short', 'HEAD'], 5000),
    git(cwd, ['status', '--porcelain'], 5000),
    git(cwd, ['branch', '--format=%(refname:short)'], 5000),
  ]);
  const rawBranch = br.ok ? br.out.trim() : '';
  const detached = rawBranch === 'HEAD';
  const branch = rawBranch && !detached ? rawBranch : undefined;
  const head = headRes.ok ? headRes.out.trim() : undefined;
  const dirtyFiles = statusRes.ok ? statusRes.out.split('\n').filter(Boolean).slice(0, 60) : [];
  const branches = branchesRes.ok ? branchesRes.out.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 30) : [];

  let aheadCommits: string[] = [];
  if (worktree?.base) {
    const log = await git(cwd, ['log', `${worktree.base}..HEAD`, '--oneline', '-n', '15'], 5000);
    if (log.ok) aheadCommits = log.out.split('\n').filter(Boolean);
  } else {
    const up = await git(cwd, ['log', '@{u}..HEAD', '--oneline', '-n', '10'], 5000);
    if (up.ok && up.out.trim()) {
      aheadCommits = up.out.split('\n').filter(Boolean);
    } else if (head) {
      const recent = await git(cwd, ['log', '-n', '5', '--oneline'], 5000);
      if (recent.ok) aheadCommits = recent.out.split('\n').filter(Boolean);
    }
  }

  return {
    repo,
    ...(branch ? { branch } : {}),
    ...(detached ? { detached: true } : {}),
    ...(head ? { head } : {}),
    ...(worktree ? { worktree } : {}),
    ...(aheadCommits.length ? { aheadCommits } : {}),
    ...(dirtyFiles.length ? { dirtyFiles } : {}),
    ...(branches.length ? { branches } : {}),
    ...(pr ? { pr } : {}),
  };
}

/** Finds Antigravity CLI brain artifacts (~/.gemini/antigravity-cli/brain/<acpSession>/) for sessions in the chain. */
export function collectAntigravityArtifacts(
  chain: { agent: Agent; acpAgent?: string; transcript: string | null }[],
  brainRoot = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain'),
): { label: string; path: string }[] {
  const out: { label: string; path: string }[] = [];
  const seen = new Set<string>();
  for (const s of chain) {
    if (s.agent !== 'acp' || s.acpAgent !== 'antigravity' || !s.transcript) continue;
    const acpSession = acpSessionOf(s.transcript);
    if (!acpSession || !/^[a-zA-Z0-9._-]+$/.test(acpSession)) continue;
    const dir = path.join(brainRoot, acpSession);
    if (!fs.existsSync(dir)) continue;
    const walk = (d: string, relBase: string, depth: number) => {
      if (depth > 2) return;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(d, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (e.name.startsWith('.') || e.isSymbolicLink()) continue;
        if (e.name.endsWith('.metadata.json') || e.name.endsWith('.resolved')) continue;
        const full = path.join(d, e.name);
        const rel = relBase ? `${relBase}/${e.name}` : e.name;
        if (e.isDirectory()) {
          walk(full, rel, depth + 1);
        } else if (e.isFile() && !seen.has(full)) {
          seen.add(full);
          out.push({ label: rel, path: full });
        }
      }
    };
    walk(dir, '', 0);
  }
  return out;
}

const slugName = (s: string, fallback: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || fallback;

/** Clean Markdown export of the full prior conversation, retained in the handoff bundle. */
function buildConversationMarkdown(
  from: SessionSummary,
  items: TimelineItem[],
  o: { cwd: string; model?: string; git?: HandoffGitState; priorContext?: string },
): string {
  const lines: string[] = [`# ${from.title || 'Conversation'}`, ''];
  lines.push(`- **Started in:** ${fromName(from)}${o.model ? ` (${o.model})` : ''}`);
  lines.push(`- **Folder:** ${o.cwd}`);
  if (o.git?.worktree) lines.push(`- **Worktree:** ${o.git.worktree.path} (branch \`${o.git.worktree.branch}\`, base \`${o.git.worktree.base}\`)`);
  else if (o.git?.branch) lines.push(`- **Git branch:** \`${o.git.branch}\``);
  if (o.git?.pr) lines.push(`- **Pull request:** #${o.git.pr.number} ${o.git.pr.title} (${o.git.pr.state}) — ${o.git.pr.url}`);
  lines.push('');

  if (o.priorContext) {
    lines.push('## Earlier carried-over context', '', o.priorContext.trim(), '');
  }

  for (const it of items) {
    if (it.kind === 'user' && (!it.meta || it.meta === 'queued') && it.text.trim()) {
      const ts = it.ts ? ` · ${new Date(it.ts).toISOString().slice(0, 16).replace('T', ' ')}` : '';
      lines.push(`## User${ts}`, '', it.text.trim(), '');
    } else if (it.kind === 'assistant' && it.text.trim()) {
      const ts = it.ts ? ` · ${new Date(it.ts).toISOString().slice(0, 16).replace('T', ' ')}` : '';
      lines.push(`## Assistant${ts}`, '', it.text.trim(), '');
    } else if (it.kind === 'tool' && it.tool.status !== 'error' && it.tool.status !== 'declined') {
      const files = (it.tool.files ?? []) as FileChange[];
      const name = bareTool(it.tool.name);
      if (files.length) {
        lines.push(`> *Tool (${it.tool.name}):* ${files.map((f) => `${f.op} ${f.path}`).join(', ')}`, '');
      } else if (name === 'present_files' || SAVE_PAGE_TOOLS.has(name) || name === 'export_page' || name === 'show_html') {
        const outLine = typeof it.tool.output === 'string' ? it.tool.output.split('\n')[0]?.slice(0, 240) : '';
        lines.push(`> *Tool (${name}):* ${outLine || it.tool.title}`, '');
      }
    }
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n');
}

const MAX_ARTIFACT_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ARTIFACT_TOTAL_BYTES = 25 * 1024 * 1024;
const MAX_ARTIFACT_FILES = 60;

export interface PreparedBundle {
  bundleId: string;
  bundleDir: string;
  conversationFile: string;
  artifacts: HandoffArtifactRef[];
  extract: TimelineExtract;
}

/**
 * Materializes a retained handoff bundle on disk (full conversation Markdown + copies of agent-private
 * artifacts, external plans, and show_html pages) so the new agent can always read them cleanly without
 * depending on the previous agent's private dirs or the old session staying undeleted.
 */
export function prepareHandoffBundle(o: {
  from: SessionSummary;
  items: TimelineItem[];
  cwd: string;
  chain: { agent: Agent; acpAgent?: string; transcript: string | null }[];
  git?: HandoffGitState;
  model?: string;
  priorContext?: string;
  brainRoot?: string;
  dataDir?: string;
}): PreparedBundle {
  const bundleId = crypto.randomUUID();
  const bundleDir = path.join(handoffsDir(o.dataDir), bundleId);
  fs.mkdirSync(bundleDir, { recursive: true, mode: 0o700 });

  const extract = extractFromTimeline(o.items, o.cwd);
  const conversationFile = path.join(bundleDir, 'conversation.md');
  const md = buildConversationMarkdown(o.from, o.items, { cwd: o.cwd, model: o.model, git: o.git, priorContext: o.priorContext });
  fs.writeFileSync(conversationFile, md, { mode: 0o600 });

  const artifacts: HandoffArtifactRef[] = [];
  let copiedBytes = 0;
  let copiedCount = 0;
  const copiedSources = new Set<string>();

  const copyArtifact = (src: string, subDir: string, relOrName: string, label: string) => {
    if (copiedCount >= MAX_ARTIFACT_FILES) return;
    const abs = path.resolve(src);
    if (copiedSources.has(abs) || isSensitiveFile(abs)) return;
    let st: fs.Stats;
    try {
      st = fs.lstatSync(abs);
    } catch {
      return;
    }
    if (!st.isFile() || st.size > MAX_ARTIFACT_FILE_BYTES || copiedBytes + st.size > MAX_ARTIFACT_TOTAL_BYTES) return;
    const safeRel = relOrName
      .split(/[\\/]+/)
      .filter((seg) => seg && seg !== '.' && seg !== '..')
      .join(path.sep) || path.basename(abs);
    let dest = path.join(bundleDir, 'artifacts', subDir, safeRel);
    if (fs.existsSync(dest)) {
      const ext = path.extname(dest);
      const base = dest.slice(0, dest.length - ext.length);
      dest = `${base}-${copiedCount + 1}${ext}`;
    }
    try {
      fs.mkdirSync(path.dirname(dest), { recursive: true, mode: 0o700 });
      fs.copyFileSync(abs, dest);
      fs.chmodSync(dest, 0o600);
      copiedSources.add(abs);
      copiedBytes += st.size;
      copiedCount++;
      artifacts.push({ label, path: dest, originalPath: abs });
    } catch {}
  };

  // 1. Antigravity CLI brain artifacts (plans, walkthroughs, tasks, scratch files).
  for (const a of collectAntigravityArtifacts(o.chain, o.brainRoot)) {
    copyArtifact(a.path, 'antigravity', a.label, a.label);
  }

  // 2. External files created/edited/presented outside cwd (e.g. ~/.claude/plans/*.md or /tmp artifacts).
  for (const extPath of extract.externalFiles) {
    // Skip files inside config.dataDir/uploads (those are already kept in uploads and listed as attached files).
    if (withinDir(extPath, path.join(o.dataDir ?? config.dataDir, 'uploads'))) continue;
    copyArtifact(extPath, 'external', path.basename(extPath), path.basename(extPath));
  }

  // 3. Inline show_html pages (not persisted in SQLite pages unless saved): keep up to 20 HTML files.
  const htmlPages = extract.htmlPages.slice(-20);
  if (htmlPages.length) {
    const htmlDir = path.join(bundleDir, 'html');
    fs.mkdirSync(htmlDir, { recursive: true, mode: 0o700 });
    htmlPages.forEach((p, idx) => {
      const bytes = Buffer.byteLength(p.html);
      if (copiedCount >= MAX_ARTIFACT_FILES || copiedBytes + bytes > MAX_ARTIFACT_TOTAL_BYTES) return;
      const dest = path.join(htmlDir, `${idx + 1}-${slugName(p.title, 'page')}.html`);
      try {
        fs.writeFileSync(dest, p.html, { mode: 0o600 });
        copiedBytes += bytes;
        copiedCount++;
        artifacts.push({ label: `HTML page: ${p.title}`, path: dest });
      } catch {}
    });
  }

  return { bundleId, bundleDir, conversationFile, artifacts, extract };
}

/** Removes a retained handoff bundle when the session that owns it is deleted. */
export function removeHandoffBundle(bundleId: string, dataDir = config.dataDir) {
  if (!/^[a-f0-9-]{8,64}$/i.test(bundleId)) return;
  try {
    fs.rmSync(path.join(handoffsDir(dataDir), bundleId), { recursive: true, force: true });
  } catch {}
}

/** The context block that opens the new session's first message. */
export function buildHandoff(from: SessionSummary, items: TimelineItem[], transcript: string | null, model?: string, extras?: HandoffExtras): string {
  const msgs: Msg[] = [];
  const changed = new Map<string, 'create' | 'edit' | 'delete'>();
  const compacted = extras?.compacted;
  for (const it of compacted?.items ?? items) {
    if (it.kind === 'user' && (!it.meta || it.meta === 'queued') && it.text.trim()) msgs.push({ role: 'user', text: it.text, ts: it.ts });
    else if (it.kind === 'assistant' && it.text.trim()) msgs.push({ role: 'assistant', text: it.text, ts: it.ts });
  }
  for (const it of items) {
    if (it.kind === 'tool' && it.tool.status !== 'error' && it.tool.status !== 'declined') {
      for (const f of (it.tool.files ?? []) as FileChange[]) {
        const prev = changed.get(f.path);
        if (f.op === 'delete') changed.set(f.path, 'delete');
        else if (f.op === 'create' && !prev) changed.set(f.path, 'create');
        else if (!prev || prev === 'delete') changed.set(f.path, f.op === 'create' ? 'create' : 'edit');
      }
    }
  }

  // The first request always; then from the newest back, whole messages while they fit.
  const first = msgs.findIndex((m) => m.role === 'user');
  const picked = new Set<number>();
  let used = 0;

  let priorBlock = '';
  if (compacted) {
    priorBlock = `[Previous agent’s compacted context]\n${clip(compacted.summary.trim(), Math.floor(HANDOFF_BUDGET / 2))}${compacted.truncated ? '\n[Summary shortened. See the full conversation record.]' : ''}\n`;
    used += priorBlock.length;
  } else if (extras?.priorContext?.trim()) {
    priorBlock = `[Earlier carried-over context]\n${clip(extras.priorContext.trim(), Math.floor(HANDOFF_BUDGET / 3))}\n`;
    used += priorBlock.length;
  }

  if (first >= 0) {
    msgs[first] = { ...msgs[first], text: clip(msgs[first].text, HANDOFF_BUDGET / 4) };
    used += render(msgs[first]).length;
    picked.add(first);
  }
  for (let i = msgs.length - 1; i >= 0; i--) {
    if (picked.has(i)) continue;
    const m = { ...msgs[i], text: clip(msgs[i].text, HANDOFF_BUDGET / 2) };
    const n = render(m).length;
    if (used + n > HANDOFF_BUDGET) break;
    msgs[i] = m;
    used += n;
    picked.add(i);
  }
  const order = [...picked].sort((a, b) => a - b);
  const omitted = msgs.length - order.length;

  const parts: string[] = [];
  if (priorBlock) parts.push(priorBlock);
  order.forEach((i, k) => {
    if (k > 0 && i !== order[k - 1] + 1) parts.push(`[… ${i - order[k - 1] - 1} messages left out …]\n`);
    parts.push(render(msgs[i]));
  });

  const recordHint = extras?.conversationFile
    ? `The full conversation record is saved at ${extras.conversationFile} (Markdown) if you need anything left out${extras.canReadSession ? `, and read_session with key "${from.key}" reads this session’s full conversation` : ''}.`
    : transcript
      ? `The whole conversation is in ${transcript} (JSON lines) if you need them.`
      : extras?.canReadSession
        ? `Use read_session with key "${from.key}" if you need the rest.`
        : '';

  const intro = [
    `The previous agent for this conversation was ${fromName(from)}${model ? ` (${model})` : ''}. It continues in the same folder. ${compacted ? 'The agent’s summary comes first, followed by messages since the compaction.' : 'Earlier messages are shown in chronological order.'}`,
    omitted ? `${omitted} messages were left out to keep this short.${recordHint ? ` ${recordHint}` : ''}` : extras?.conversationFile ? recordHint : '',
  ]
    .filter(Boolean)
    .join(' ');

  const sections: string[] = [];

  // Git & repository state
  const g = extras?.git;
  if (g) {
    const gl: string[] = [];
    if (g.worktree) {
      gl.push(`- Worktree: ${g.worktree.path} (branch \`${g.worktree.branch}\`, base \`${g.worktree.base}\`, main repo: ${g.worktree.repo})`);
    } else if (g.repo) {
      gl.push(`- Repository: ${g.repo}`);
    }
    if (g.branch) gl.push(`- Current branch: \`${g.branch}\`${g.head ? ` (HEAD ${g.head})` : ''}`);
    else if (g.detached && g.head) gl.push(`- Detached HEAD at ${g.head}`);
    if (g.aheadCommits?.length) {
      const label = g.worktree?.base ? `Commits on this branch since \`${g.worktree.base}\`` : 'Recent commits on this branch';
      gl.push(`- ${label} (${g.aheadCommits.length}):`, ...g.aheadCommits.map((c) => `  - ${c}`));
    }
    if (g.dirtyFiles?.length) {
      gl.push(`- Uncommitted changes (${g.dirtyFiles.length}):`, ...g.dirtyFiles.slice(0, 40).map((f) => `  - ${f}`));
      if (g.dirtyFiles.length > 40) gl.push(`  - … and ${g.dirtyFiles.length - 40} more`);
    }
    if (g.branches && g.branches.length > 1) {
      gl.push(`- Local branches: ${g.branches.slice(0, 20).join(', ')}${g.branches.length > 20 ? `, and ${g.branches.length - 20} more` : ''}`);
    }
    if (g.pr) {
      gl.push(`- Pull request: #${g.pr.number} "${g.pr.title}" (${g.pr.state}) — ${g.pr.url}`);
    }
    if (gl.length) sections.push(`Git state:\n${gl.join('\n')}`);
  }

  // Files changed in tool calls
  const fileEntries = [...changed.entries()];
  if (fileEntries.length) {
    const shown = fileEntries.slice(0, 60).map(([p, op]) => (op === 'edit' ? p : `${p} (${op})`));
    sections.push(`Files changed in that session: ${shown.join(', ')}${fileEntries.length > 60 ? `, and ${fileEntries.length - 60} more` : ''}`);
  }

  // Presented & exported files
  const presented = extras?.presentedFiles ?? [];
  const exported = (extras?.exportedFiles ?? []).filter((p) => !presented.some((x) => x.path === p));
  if (presented.length || exported.length) {
    const pl = [
      ...presented.slice(0, 40).map((f) => `- ${f.path}${f.caption ? ` — ${f.caption}` : ''}`),
      ...exported.slice(0, 20).map((p) => `- ${p} (exported)`),
    ];
    sections.push(`Files handed over or exported in that session:\n${pl.join('\n')}`);
  }

  // Saved Hydor pages / docs / decks / sheets / notebooks / diagrams / boards
  if (extras?.pages?.length) {
    const pl = extras.pages.slice(0, 30).map((p) => {
      const kind = p.kind && p.kind !== 'page' ? ` · ${p.kind}` : '';
      const file = p.projectFile ? ` · file: ${p.projectFile}` : '';
      return `- ${p.id} · "${p.title}"${kind} · version ${p.version}${file}`;
    });
    sections.push(`Saved Hydor pages/documents in that session (use get_page with the id to read, and the matching save_* tool to update):\n${pl.join('\n')}`);
  }

  // Generated media
  if (extras?.media?.length) {
    const ml = extras.media.slice(0, 30).map((m) => `- ${m.file} (${m.kind}${m.title ? `: ${m.title}` : ''})`);
    sections.push(`Generated media from that session:\n${ml.join('\n')}`);
  }

  // Retained artifacts (Antigravity brain plans/walkthroughs, external plans, show_html snapshots)
  if (extras?.artifacts?.length) {
    const al = extras.artifacts.slice(0, 40).map((a) => `- ${a.label}: ${a.path}${a.originalPath ? ` (copied from ${a.originalPath})` : ''}`);
    sections.push(`Retained artifacts & plans from that session (readable directly):\n${al.join('\n')}`);
  }

  // Carried-over attached files from earlier turns
  const existingAttached = (extras?.attachedFiles ?? []).filter((p) => {
    try {
      return fs.statSync(p).isFile();
    } catch {
      return false;
    }
  });
  if (existingAttached.length) {
    sections.push(`Attached files from earlier messages:\n${existingAttached.slice(0, 40).map((f) => `- ${f}`).join('\n')}`);
  }

  // Hydor subagents carried over
  if (extras?.subagents?.length) {
    const sl = extras.subagents.slice(0, 20).map((s) => {
      const bits = [s.agent, s.model, s.status, s.branch ? `branch ${s.branch}` : ''].filter(Boolean).join(' · ');
      return `- ${s.key} · "${s.title}" (${bits})${s.worktree ? `\n  worktree: ${s.worktree}` : ''}${s.reply ? `\n  latest reply: ${s.reply}` : ''}`;
    });
    sections.push(`Hydor subagents carried over to this session (use child_sessions / message_child to read or continue them):\n${sl.join('\n')}`);
  }

  // Carried-over screenshots (so after shots match before shots)
  const beforeShots = (extras?.shots ?? []).filter((s) => s.phase === 'before');
  if (beforeShots.length) {
    const sh = beforeShots.slice(0, 20).map((s) => `- "${s.label}" (${s.viewport}${s.theme ? `, ${s.theme}` : ''}${s.section ? `, group: ${s.section}` : ''})`);
    sections.push(`Before screenshots carried over (use matching labels with ui_screenshot phase "after" to pair):\n${sh.join('\n')}`);
  }

  // Published sites
  if (extras?.sites?.length) {
    const sl = extras.sites.slice(0, 10).map((s) => `- "${s.name}" (${s.visibility}) — ${s.path}`);
    sections.push(`Published sites from that session:\n${sl.join('\n')}`);
  }

  // Carried-over app runs / experiments / background jobs
  if (extras?.appRuns?.length) {
    const rl = extras.appRuns.slice(0, 15).map((r) => `- ${r.id} · ${r.appName} (${r.status})`);
    sections.push(`App runs carried over (use use_app with run id to refine or check):\n${rl.join('\n')}`);
  }
  if (extras?.experiments?.length) {
    const el = extras.experiments.slice(0, 15).map((e) => `- ${e.id}${e.name ? ` · ${e.name}` : ''} (${e.status})`);
    sections.push(`Experiment runs started in that session (use experiment_get / experiment_list):\n${el.join('\n')}`);
  }
  if (extras?.jobs?.length) {
    const jl = extras.jobs.slice(0, 15).map((j) => `- ${j.id} · ${j.name} (${j.state})`);
    sections.push(`Active background jobs carried over (use job list):\n${jl.join('\n')}`);
  }

  // Session-scoped memory notes carried over
  if (extras?.sessionNotes?.length) {
    const nl = extras.sessionNotes.slice(0, 20).map((n) => `- ${n}`);
    sections.push(`Session notes carried over:\n${nl.join('\n')}`);
  }

  const tail = sections.length ? `\n${sections.join('\n\n')}\n` : '';
  const nameAttr = from.agent === 'acp' && from.acpName ? ` name="${attr(from.acpName)}"` : '';
  const transcriptAttr = extras?.conversationFile ?? transcript;
  const bundleAttr = extras?.bundleDir ? ` bundle="${attr(extras.bundleDir)}"` : '';
  const head = `<conversation-handoff from="${from.agent}"${nameAttr} session="${attr(from.key)}" title="${attr(from.title)}" messages="${order.length}" omitted="${omitted}"${transcriptAttr ? ` transcript="${attr(transcriptAttr)}"` : ''}${bundleAttr}>`;
  const body = `${intro}\n\n${parts.join('\n')}${tail}`.replace(/<\/conversation-handoff>/g, '&lt;/conversation-handoff>');
  return `${head}\n${body}\n</conversation-handoff>\n\n`;
}

/** Splits a first message into the carried-over context and the request that follows it. */
export function splitHandoff(text: string): { handoff: HandoffInfo; request: string } | null {
  if (!text.startsWith('<conversation-handoff')) return null;
  const m = BLOCK.exec(text);
  if (!m) return null;
  const a: Record<string, string> = {};
  for (const [, k, v] of m[1].matchAll(/([a-z]+)="([^"]*)"/g)) a[k] = unattr(v);
  return {
    handoff: {
      agent: a.from === 'codex' ? 'codex' : a.from === 'acp' ? 'acp' : 'claude',
      ...(a.name ? { acpName: a.name } : {}),
      key: a.session || undefined,
      title: a.title || undefined,
      messages: Number(a.messages) || 0,
      omitted: Number(a.omitted) || 0,
      context: m[2],
    },
    request: text.slice(m[0].length),
  };
}
