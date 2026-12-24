// Pull requests on GitHub and Gitea, from a session's branch. Accounts and their tokens stay on the
// server (Settings → Source control); the browser only learns who is signed in. A draft is worked out
// from the repository, a model can write the description and a guide to reading the changes, and open
// requests are checked every few minutes so the sidebar shows their state and checks.
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PullRequestInfo, WorktreeInfo } from '../shared/types.ts';
import { CHIP_LIMIT, parseIssueRef, parseIssueUrl, type LinkChip } from '../shared/link-chips.ts';
import { HttpError } from './auth.ts';
import { kvGet, kvSet, type DB } from './db.ts';
import { agentBaseEnv } from './env.ts';
import { git } from './git.ts';
import { helperJson } from './helper.ts';

export type Provider = 'github' | 'gitea';

interface Account {
  id: string;
  provider: Provider;
  /** The web address: https://github.com, or the Gitea server's root. */
  web: string;
  /** API token; none when GitHub goes through the gh CLI's login. */
  token?: string;
  useGh?: boolean;
  login?: string;
}

/** An account as the browser sees it: no token. */
export interface AccountView {
  id: string;
  provider: Provider;
  web: string;
  login?: string;
  useGh?: boolean;
}

const NAME: Record<Provider, string> = { github: 'GitHub', gitea: 'Gitea' };

// ---- accounts ----------------------------------------------------------------------------------

function accounts(db: DB): Account[] {
  try {
    return JSON.parse(kvGet(db, 'scm_accounts') ?? '[]');
  } catch {
    return [];
  }
}

export function accountViews(db: DB): AccountView[] {
  return accounts(db).map(({ id, provider, web, login, useGh }) => ({ id, provider, web, login, useGh }));
}

let ghCache: { at: number; token: string | null } | null = null;

/** The GitHub CLI's token, when it is installed and signed in. */
export function ghToken(): Promise<string | null> {
  if (ghCache && Date.now() - ghCache.at < 60_000) return Promise.resolve(ghCache.token);
  return new Promise((resolve) =>
    execFile('gh', ['auth', 'token'], { env: agentBaseEnv(), timeout: 8000 }, (err, out) => {
      const token = err ? null : String(out).trim() || null;
      ghCache = { at: Date.now(), token };
      resolve(token);
    }),
  );
}

/** Checks the token by asking who it belongs to, then keeps the account (replacing one for the same server). */
export async function saveAccount(db: DB, o: { provider: Provider; web?: string; token?: string; useGh?: boolean }): Promise<AccountView> {
  if (o.provider !== 'github' && o.provider !== 'gitea') throw new HttpError(400, 'Pick GitHub or Gitea');
  let web = (o.web || (o.provider === 'github' ? 'https://github.com' : '')).trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+/.test(web)) throw new HttpError(400, 'Enter the server address, like https://gitea.example.com');
  web = new URL(web).origin + new URL(web).pathname.replace(/\/+$/, '');
  const useGh = o.provider === 'github' && !!o.useGh;
  const token = useGh ? undefined : o.token?.trim();
  if (!useGh && !token) throw new HttpError(400, 'Paste an access token');
  const acc: Account = { id: crypto.randomBytes(4).toString('hex'), provider: o.provider, web, token, useGh };
  const me = await call(acc, 'GET', '/user');
  acc.login = String(me?.login ?? me?.username ?? '');
  const rest = accounts(db).filter((a) => !(a.provider === acc.provider && a.web === acc.web));
  kvSet(db, 'scm_accounts', JSON.stringify([...rest, acc]));
  return { id: acc.id, provider: acc.provider, web: acc.web, login: acc.login, useGh: acc.useGh };
}

export function removeAccount(db: DB, id: string) {
  kvSet(db, 'scm_accounts', JSON.stringify(accounts(db).filter((a) => a.id !== id)));
}

async function call(acc: Account, method: string, p: string, body?: unknown): Promise<any> {
  const token = acc.useGh ? await ghToken() : acc.token;
  if (!token) throw new HttpError(400, acc.useGh ? 'The GitHub CLI is not signed in: run gh auth login' : `No token for ${acc.web}`);
  const host = new URL(acc.web).hostname;
  const base = acc.provider === 'gitea' ? `${acc.web}/api/v1` : host === 'github.com' ? 'https://api.github.com' : `${acc.web}/api/v3`;
  const headers: Record<string, string> =
    acc.provider === 'github'
      ? { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
      : { Authorization: `token ${token}`, Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  headers['User-Agent'] = 'hydor';
  let r: Response;
  try {
    r = await fetch(base + p, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new HttpError(502, `Could not reach ${NAME[acc.provider]} at ${acc.web}: ${(e as Error).message}`);
  }
  const text = await r.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {}
  if (!r.ok) {
    const why = data?.message ?? (data?.errors?.[0]?.message || r.statusText);
    throw new HttpError(r.status === 401 || r.status === 403 || r.status === 422 || r.status === 404 ? 400 : 502, `${NAME[acc.provider]}: ${why} (${r.status})`);
  }
  return data;
}

// ---- where a repository lives ------------------------------------------------------------------

interface Remote {
  name: string;
  url: string;
}

export interface Hosted {
  account: Account;
  owner: string;
  repo: string;
}

/** The remote a branch would go to: its upstream's, else origin, else the only one. */
async function remoteOf(dir: string, branch: string): Promise<Remote | null> {
  const names = (await git(dir, ['remote'])).out.split('\n').filter(Boolean);
  if (!names.length) return null;
  const up = (await git(dir, ['config', '--get', `branch.${branch}.remote`])).out.trim();
  const name = names.includes(up) ? up : names.includes('origin') ? 'origin' : names[0];
  // The URL as written in the config: insteadOf rules (which rewrite where git connects) do not change which server it is.
  const url = (await git(dir, ['config', '--get', `remote.${name}.url`])).out.trim();
  return url ? { name, url } : null;
}

const sshHosts = new Map<string, string>();

/** An ssh host alias ("gitea" in ~/.ssh/config) to the machine it names. */
function sshHostName(alias: string): Promise<string> {
  const hit = sshHosts.get(alias);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) =>
    execFile('ssh', ['-G', alias], { env: agentBaseEnv(), timeout: 5000 }, (err, out) => {
      const host = (!err && /^hostname (\S+)$/m.exec(String(out))?.[1]) || alias;
      sshHosts.set(alias, host);
      resolve(host);
    }),
  );
}

/** Which account's server holds the remote, and the repository's owner and name there. */
async function hostedAt(db: DB, url: string): Promise<Hosted | null> {
  const list = accounts(db);
  const strip = (s: string) => s.replace(/\.git\/?$/, '').replace(/\/+$/, '');
  if (/^https?:\/\//.test(url)) {
    const clean = url.replace(/^(https?:\/\/)[^@/]+@/, '$1');
    for (const a of list) {
      if (!clean.startsWith(a.web + '/')) continue;
      const [owner, repo] = strip(clean.slice(a.web.length + 1)).split('/');
      if (owner && repo) return { account: a, owner, repo };
    }
    return null;
  }
  // ssh://git@host:22/owner/repo.git, or git@host:owner/repo.git
  const m = /^ssh:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+)$/.exec(url) ?? /^(?:[^@/]+@)?([^/:]+):(.+)$/.exec(url);
  if (!m) return null;
  const host = await sshHostName(m[1]);
  const [owner, repo] = strip(m[2]).split('/').slice(-2);
  for (const a of list) {
    const h = new URL(a.web).hostname;
    if ((h === host || h === m[1]) && owner && repo) return { account: a, owner, repo };
  }
  return null;
}

async function defaultBranch(dir: string, remote: string): Promise<string> {
  const head = (await git(dir, ['symbolic-ref', '--short', `refs/remotes/${remote}/HEAD`])).out.trim();
  if (head.startsWith(`${remote}/`)) return head.slice(remote.length + 1);
  for (const b of ['main', 'master', 'trunk', 'develop']) if ((await git(dir, ['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/${b}`])).ok) return b;
  for (const b of ['main', 'master']) if ((await git(dir, ['rev-parse', '--verify', '--quiet', `refs/heads/${b}`])).ok) return b;
  return 'main';
}

/** The base as the remote has it when it does (what a pull request compares with), else the local branch. */
async function baseRef(dir: string, remote: string | undefined, base: string): Promise<string> {
  if (remote && (await git(dir, ['rev-parse', '--verify', '--quiet', `refs/remotes/${remote}/${base}`])).ok) return `${remote}/${base}`;
  return base;
}

// ---- drafting and opening a pull request -------------------------------------------------------

export interface PrDraft {
  dir: string;
  head: string;
  base: string;
  remote: string;
  /** The server, owner and name; missing when no account in Settings covers the remote. */
  host?: { provider: Provider; web: string; owner: string; repo: string; login?: string };
  commits: { sha: string; subject: string }[];
  stat: { files: number; added: number; removed: number };
  /** Changed files not committed: they are not part of a pull request. */
  dirty: number;
  /** The branch is on the remote as it is here. */
  pushed: boolean;
  /** A pull request already open for this branch. */
  existing?: PullRequestInfo;
}

async function topOf(dir: string): Promise<string> {
  const top = await git(dir, ['rev-parse', '--show-toplevel']);
  if (!top.ok) throw new HttpError(400, 'The session’s folder is not in a git repository');
  return top.out.trim();
}

export async function prDraft(db: DB, cwd: string, wt?: WorktreeInfo): Promise<PrDraft> {
  const dir = await topOf(wt && fs.existsSync(wt.path) ? wt.path : cwd);
  const head = (await git(dir, ['rev-parse', '--abbrev-ref', 'HEAD'])).out.trim();
  if (!head || head === 'HEAD') throw new HttpError(400, 'The repository is not on a branch (detached HEAD): check one out first');
  const remote = await remoteOf(dir, head);
  if (!remote) throw new HttpError(400, 'The repository has no remote to push the branch to');
  const base = wt?.base && wt.base !== head ? wt.base : await defaultBranch(dir, remote.name);
  if (head === base) throw new HttpError(400, `The session works on ${base} itself. A pull request needs its own branch: start the session in a worktree, or check out a new branch.`);
  const ref = await baseRef(dir, remote.name, base);
  const [log, short, st, local, onRemote, hosted] = await Promise.all([
    git(dir, ['log', '-50', '--format=%h%x09%s', `${ref}..HEAD`]),
    git(dir, ['diff', '--shortstat', `${ref}...HEAD`]),
    git(dir, ['status', '--porcelain']),
    git(dir, ['rev-parse', 'HEAD']),
    git(dir, ['rev-parse', '--verify', '--quiet', `refs/remotes/${remote.name}/${head}`]),
    hostedAt(db, remote.url),
  ]);
  const num = (re: RegExp) => Number(re.exec(short.out)?.[1] ?? 0);
  const draft: PrDraft = {
    dir,
    head,
    base,
    remote: remote.name,
    host: hosted ? { provider: hosted.account.provider, web: hosted.account.web, owner: hosted.owner, repo: hosted.repo, login: hosted.account.login } : undefined,
    commits: log.out
      .split('\n')
      .filter(Boolean)
      .map((l) => ({ sha: l.split('\t')[0], subject: l.split('\t').slice(1).join('\t') })),
    stat: { files: num(/(\d+) files? changed/), added: num(/(\d+) insertions?/), removed: num(/(\d+) deletions?/) },
    dirty: st.out.split('\n').filter(Boolean).length,
    pushed: onRemote.ok && onRemote.out.trim() === local.out.trim(),
  };
  if (hosted) draft.existing = (await openPrFor(hosted, head).catch(() => null)) ?? undefined;
  return draft;
}

async function openPrFor(h: Hosted, head: string): Promise<PullRequestInfo | null> {
  if (h.account.provider === 'github') {
    const list = await call(h.account, 'GET', `/repos/${h.owner}/${h.repo}/pulls?state=open&head=${encodeURIComponent(`${h.owner}:${head}`)}`);
    return Array.isArray(list) && list[0] ? toInfo(h, list[0]) : null;
  }
  const list = await call(h.account, 'GET', `/repos/${h.owner}/${h.repo}/pulls?state=open&limit=50`);
  const pr = Array.isArray(list) ? list.find((p: any) => p?.head?.ref === head) : null;
  return pr ? toInfo(h, pr) : null;
}

const date = (v: unknown): number | undefined => {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : undefined;
};

export function toInfo(h: Hosted, p: any): PullRequestInfo {
  const merged = !!(p.merged_at || p.merged);
  const wip = h.account.provider === 'gitea' && /^\s*(WIP:|\[WIP\])/i.test(String(p.title ?? ''));
  return {
    provider: h.account.provider,
    url: String(p.html_url ?? p.url),
    number: Number(p.number),
    title: String(p.title ?? ''),
    state: merged ? 'merged' : p.state === 'closed' ? 'closed' : p.draft || wip ? 'draft' : 'open',
    repo: `${h.owner}/${h.repo}`,
    updatedAt: p.updated_at ? Date.parse(p.updated_at) : Date.now(),
    // The host's dates for when it was opened, merged and closed (GitHub and Gitea both give them).
    ...(date(p.created_at) ? { createdAt: date(p.created_at) } : {}),
    ...(merged && date(p.merged_at) ? { mergedAt: date(p.merged_at) } : {}),
    ...(!merged && p.state === 'closed' && date(p.closed_at) ? { closedAt: date(p.closed_at) } : {}),
  };
}

const DESCRIBE = [
  'You write the title and description of a pull request from its commits and diff.',
  'Reply with JSON only, no code fences: {"title":"...","body":"..."}.',
  'title: under 70 characters, imperative mood, no trailing period.',
  'body: Markdown. One or two sentences on what changes and why. Then "## Changes" with short bullets, grouped by area.',
  'Add "## Testing" only for tests the commits or diff show were added or run. Claim nothing the material does not show. Plain words, no filler, no emoji.',
].join(' ');

/** A title and description written by the helper model from the branch's commits and diff (and the task the session was given). */
export async function prDescribe(db: DB, draft: PrDraft, context: { task?: string }, codexModel?: string): Promise<{ title: string; body: string }> {
  const ref = await baseRef(draft.dir, draft.remote, draft.base);
  const [stat, diff] = await Promise.all([git(draft.dir, ['diff', '--stat=120', `${ref}...HEAD`]), git(draft.dir, ['diff', '--no-color', '--no-ext-diff', `${ref}...HEAD`], 30_000)]);
  if (!draft.commits.length) throw new HttpError(400, `There are no commits on ${draft.head} beyond ${draft.base} yet`);
  const prompt = [
    `Branch ${draft.head} into ${draft.base}${draft.host ? ` of ${draft.host.owner}/${draft.host.repo}` : ''}.`,
    context.task ? `The task the coding agent was given:\n${context.task.slice(0, 2000)}` : '',
    `Commits (newest first):\n${draft.commits.map((c) => `- ${c.subject}`).join('\n')}`,
    `Files:\n${stat.out.slice(0, 6000)}`,
    `Diff${diff.out.length > 40_000 ? ' (cut)' : ''}:\n${diff.out.slice(0, 40_000)}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  const r = await helperJson<{ title?: string; body?: string }>(db, { system: DESCRIBE, prompt, strong: true, codexModel, maxTokens: 4000, timeoutMs: 150_000, task: 'writing a pull request description' }, 'a description');
  return { title: String(r.title ?? '').slice(0, 200), body: String(r.body ?? '') };
}

/** Commits the changes (when asked), pushes the branch and opens the pull request. */
export async function createPr(db: DB, cwd: string, wt: WorktreeInfo | undefined, o: { title: string; body: string; draft: boolean; commitAll: boolean }): Promise<PullRequestInfo> {
  const title = o.title.trim();
  if (!title) throw new HttpError(400, 'Give it a title');
  const d = await prDraft(db, cwd, wt);
  if (!d.host) throw new HttpError(400, 'No account for this repository’s server: add one in Settings → Source control');
  const remote = await remoteOf(d.dir, d.head);
  const hosted = remote && (await hostedAt(db, remote.url));
  if (!hosted) throw new HttpError(400, 'No account for this repository’s server');
  if (o.commitAll && d.dirty) {
    const add = await git(d.dir, ['add', '-A'], 60_000);
    const commit = add.ok ? await git(d.dir, ['commit', '-m', title], 60_000) : add;
    if (!commit.ok) throw new HttpError(500, `Could not commit the changes: ${lastLine(commit.err)}`);
  }
  const ahead = await git(d.dir, ['rev-list', '--count', `${await baseRef(d.dir, d.remote, d.base)}..HEAD`]);
  if (Number(ahead.out.trim()) === 0) throw new HttpError(400, `There are no commits on ${d.head} beyond ${d.base} to propose`);
  const push = await git(d.dir, ['push', '--set-upstream', d.remote, d.head], 180_000);
  if (!push.ok) throw new HttpError(500, `Could not push ${d.head}: ${lastLine(push.err)}`);
  const gitea = hosted.account.provider === 'gitea';
  const pr = await call(hosted.account, 'POST', `/repos/${hosted.owner}/${hosted.repo}/pulls`, {
    // Gitea marks a draft by the title.
    title: gitea && o.draft ? `WIP: ${title}` : title,
    body: o.body,
    head: d.head,
    base: d.base,
    ...(gitea ? {} : { draft: o.draft }),
  });
  return toInfo(hosted, pr);
}

/** A pull request someone opened already (on the host, or by the agent), linked by its address. */
export async function prFromUrl(db: DB, url: string): Promise<PullRequestInfo> {
  const m = /^(https?:\/\/.+)\/([^/]+)\/([^/]+)\/(?:pull|pulls)\/(\d+)\/?$/.exec(url.trim());
  if (!m) throw new HttpError(400, 'That is not a pull request address');
  const acc = accounts(db).find((a) => m[1] === a.web);
  if (!acc) throw new HttpError(400, 'No account for that server: add one in Settings → Source control');
  const h = { account: acc, owner: m[2], repo: m[3] };
  return toInfo(h, await call(acc, 'GET', `/repos/${h.owner}/${h.repo}/pulls/${m[4]}`));
}

/** The pull request's state now, and how its checks stand. */
export async function refreshPr(db: DB, pr: PullRequestInfo): Promise<PullRequestInfo> {
  const acc = accounts(db).find((a) => a.provider === pr.provider && pr.url.startsWith(a.web + '/'));
  if (!acc) return pr;
  const [owner, repo] = pr.repo.split('/');
  const h = { account: acc, owner, repo };
  const p = await call(acc, 'GET', `/repos/${owner}/${repo}/pulls/${pr.number}`);
  const next = toInfo(h, p);
  const sha = p?.head?.sha;
  if (sha && next.state !== 'merged' && next.state !== 'closed') next.checks = await checksOf(h, sha).catch(() => pr.checks);
  return next;
}

async function checksOf(h: Hosted, sha: string): Promise<PullRequestInfo['checks']> {
  return checksState(await checkList(h, sha));
}

/** One check of a commit: a status someone set, or a check run (GitHub). */
export interface PrCheck {
  name: string;
  state: 'pending' | 'success' | 'failure';
  url?: string;
  /** What it says of itself ("3 tests failed"). */
  says?: string;
}

const checksState = (checks: PrCheck[]): PullRequestInfo['checks'] =>
  !checks.length ? undefined : checks.some((c) => c.state === 'failure') ? 'failure' : checks.some((c) => c.state === 'pending') ? 'pending' : 'success';

async function checkList(h: Hosted, sha: string): Promise<PrCheck[]> {
  const at = `/repos/${h.owner}/${h.repo}/commits/${sha}`;
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const st = await call(h.account, 'GET', `${at}/status`);
  const out: PrCheck[] = (st?.statuses ?? []).map((s: any) => {
    const state = String(s.state ?? s.status);
    return { name: text(s.context) ?? 'status', state: state === 'failure' || state === 'error' ? 'failure' : state === 'pending' || state === 'warning' ? 'pending' : 'success', url: text(s.target_url), says: text(s.description) };
  });
  if (h.account.provider === 'github') {
    const runs = await call(h.account, 'GET', `${at}/check-runs?per_page=100`).catch(() => null);
    for (const r of runs?.check_runs ?? []) {
      const state = r.status !== 'completed' ? 'pending' : ['success', 'neutral', 'skipped'].includes(r.conclusion) ? 'success' : 'failure';
      const says = text(r.output?.title) ?? (r.conclusion === 'action_required' ? 'needs a maintainer’s approval' : r.conclusion === 'timed_out' ? 'ran out of time' : r.conclusion === 'cancelled' ? 'cancelled' : undefined);
      out.push({ name: text(r.name) ?? 'check', state, url: text(r.html_url) ?? text(r.details_url), says });
    }
  }
  return out;
}

// ---- all that a watch reads --------------------------------------------------------------------

/** A comment on the pull request, on a line of it, or a review. */
export interface PrComment {
  /** Unique on the pull request: its kind and the host's id. */
  id: string;
  at: number;
  by: string;
  /** Written by the account the app reads it with: the person, or an agent of theirs. */
  mine: boolean;
  /** By someone with a say in the repository (who can push to it), or an app its owner put there. */
  trusted: boolean;
  verdict?: 'approved' | 'changes';
  body: string;
  url?: string;
  path?: string;
  line?: number;
}

/** A pull request as a watch sees it (server/prwatch): its state, each check, and what was written since a time. */
export interface PrSnapshot {
  pr: PullRequestInfo;
  sha: string;
  head: string;
  base: string;
  /** Whether it conflicts with its base; null while the host works it out. */
  conflict: boolean | null;
  checks: PrCheck[];
  comments: PrComment[];
}

/** Everything a list has, a page at a time (at most ten). */
async function pages(acc: Account, p: string): Promise<any[]> {
  const size = acc.provider === 'github' ? 100 : 50;
  const out: any[] = [];
  for (let page = 1; page <= 10; page++) {
    const list = await call(acc, 'GET', `${p}${p.includes('?') ? '&' : '?'}${acc.provider === 'github' ? 'per_page' : 'limit'}=${size}&page=${page}`);
    if (!Array.isArray(list)) break;
    out.push(...list);
    if (list.length < size) break;
  }
  return out;
}

const SAY_TTL = 3600_000;
const sayCache = new Map<string, { at: number; yes: boolean }>();

/** Whether someone may push to a Gitea repository, which does not say so with their comments. When it cannot be told, no. */
async function hasSay(h: Hosted, login: string): Promise<boolean> {
  if (login.toLowerCase() === h.owner.toLowerCase()) return true;
  const key = `${h.account.id}:${h.owner}/${h.repo}:${login}`;
  const hit = sayCache.get(key);
  if (hit && Date.now() - hit.at < SAY_TTL) return hit.yes;
  const p = await call(h.account, 'GET', `/repos/${h.owner}/${h.repo}/collaborators/${encodeURIComponent(login)}/permission`).catch(() => null);
  const yes = ['write', 'admin', 'owner'].includes(String(p?.permission));
  sayCache.set(key, { at: Date.now(), yes });
  if (sayCache.size > 500) sayCache.delete(sayCache.keys().next().value!);
  return yes;
}

/** The pull request as it is now, with what was written on it from `since` (the host's time, in ms) on. */
export async function prSnapshot(db: DB, pr: PullRequestInfo, since: number): Promise<PrSnapshot> {
  const acc = accounts(db).find((a) => a.provider === pr.provider && pr.url.startsWith(a.web + '/'));
  if (!acc) throw new HttpError(400, 'No account for that server: add one in Settings → Source control');
  const [owner, repo] = pr.repo.split('/');
  const h: Hosted = { account: acc, owner, repo };
  const at = `/repos/${owner}/${repo}`;
  const p = await call(acc, 'GET', `${at}/pulls/${pr.number}`);
  const info = toInfo(h, p);
  const out: PrSnapshot = { pr: info, sha: String(p?.head?.sha ?? ''), head: String(p?.head?.ref ?? ''), base: String(p?.base?.ref ?? ''), conflict: null, checks: [], comments: [] };
  if (info.state === 'merged' || info.state === 'closed') return out;
  // GitHub says null while it works it out. Gitea says "not mergeable" of a draft too, and meanwhile (the watch asks twice).
  if (typeof p?.mergeable === 'boolean') out.conflict = p.mergeable ? false : acc.provider === 'gitea' && info.state === 'draft' ? null : true;
  if (out.sha) out.checks = await checkList(h, out.sha);
  info.checks = checksState(out.checks);

  const from = since > 0 ? `?since=${encodeURIComponent(new Date(since).toISOString())}` : '';
  const github = acc.provider === 'github';
  const [comments, reviews] = await Promise.all([pages(acc, `${at}/issues/${pr.number}/comments${from}`), pages(acc, `${at}/pulls/${pr.number}/reviews`)]);
  const raw: { c: any; id: string; at: number; verdict?: PrComment['verdict'] }[] = comments.map((c) => ({ c, id: `c${c.id}`, at: date(c.created_at) ?? 0 }));
  const recent = reviews.map((r) => ({ r, at: date(r.submitted_at) ?? 0, state: String(r.state ?? '').toUpperCase() })).filter((r) => r.at >= since && r.state !== 'PENDING' && r.state !== 'REQUEST_REVIEW');
  for (const { r, at, state } of recent) {
    const verdict = state === 'APPROVED' ? 'approved' : state === 'CHANGES_REQUESTED' || state === 'REQUEST_CHANGES' ? 'changes' : undefined;
    // A review with nothing but comments on lines says nothing of its own.
    if (verdict || String(r.body ?? '').trim()) raw.push({ c: r, id: `r${r.id}`, at, verdict });
  }
  // Comments on lines: GitHub lists them all together, Gitea with their review.
  const lines = github ? await pages(acc, `${at}/pulls/${pr.number}/comments${from}`) : (await Promise.all(recent.filter(({ r }) => r.comments_count !== 0).map(({ r }) => call(acc, 'GET', `${at}/pulls/${pr.number}/reviews/${r.id}/comments`)))).flat().filter(Boolean);
  for (const c of lines) raw.push({ c, id: `l${c.id}`, at: date(c.created_at) ?? 0 });
  for (const x of raw) {
    if (x.at < since) continue;
    const by = String(x.c.user?.login ?? 'someone');
    const mine = !!acc.login && by.toLowerCase() === acc.login.toLowerCase();
    const trusted = mine || (github ? x.c.user?.type === 'Bot' || ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(String(x.c.author_association)) : await hasSay(h, by));
    const line = Number(x.c.line ?? x.c.original_line ?? x.c.position ?? 0);
    out.comments.push({ id: x.id, at: x.at, by, mine, trusted, ...(x.verdict ? { verdict: x.verdict } : {}), body: String(x.c.body ?? ''), ...(x.c.html_url ? { url: String(x.c.html_url) } : {}), ...(x.c.path ? { path: String(x.c.path) } : {}), ...(x.c.path && line > 0 ? { line } : {}) });
  }
  return out;
}

/** The pull request a session's branch has open, when an account covers its server. */
export async function prOfBranch(db: DB, cwd: string, wt?: WorktreeInfo): Promise<PullRequestInfo | null> {
  return (await prDraft(db, cwd, wt)).existing ?? null;
}

// ---- chips in messages -------------------------------------------------------------------------

const CHIP_TTL = 3 * 60_000;
const CHIP_MISS_TTL = 60_000;
const chipCache = new Map<string, { at: number; chip: LinkChip | null }>();
const chipFlight = new Map<string, Promise<LinkChip | null>>();

function chipOf(h: Hosted, issue: any, pr?: PullRequestInfo): LinkChip {
  const base = { provider: h.account.provider, repo: `${h.owner}/${h.repo}`, number: Number(issue.number), title: String(issue.title ?? '') };
  if (pr) return { kind: 'pr', ...base, url: pr.url, state: pr.state, checks: pr.checks };
  return { kind: 'issue', ...base, url: String(issue.html_url ?? issue.url), state: issue.state === 'closed' ? 'closed' : 'open' };
}

/** A pull request or issue as the host has it now. `hint` is what the address said it is; a bare reference can be either. */
async function fetchChip(h: Hosted, number: number, hint: 'pull' | 'issue' | 'any'): Promise<LinkChip> {
  const at = `/repos/${h.owner}/${h.repo}`;
  let isPr = hint === 'pull';
  let issue: any = null;
  if (!isPr) {
    issue = await call(h.account, 'GET', `${at}/issues/${number}`);
    isPr = !!issue?.pull_request;
  }
  if (!isPr) return chipOf(h, issue);
  const p = await call(h.account, 'GET', `${at}/pulls/${number}`);
  const info = toInfo(h, p);
  if (info.state === 'open' || info.state === 'draft') {
    const sha = p?.head?.sha;
    if (sha) info.checks = await checksOf(h, sha).catch(() => undefined);
  }
  return chipOf(h, p, info);
}

/** The same, kept for a few minutes (a failure for one): a reply that is read again does not ask the host again. */
function chipFor(h: Hosted, number: number, hint: 'pull' | 'issue' | 'any'): Promise<LinkChip | null> {
  const key = `${h.account.id}:${h.owner}/${h.repo}#${number}`;
  const hit = chipCache.get(key);
  if (hit && Date.now() - hit.at < (hit.chip ? CHIP_TTL : CHIP_MISS_TTL)) return Promise.resolve(hit.chip);
  let run = chipFlight.get(key);
  if (!run) {
    run = fetchChip(h, number, hint)
      .catch(() => null)
      .then((chip) => {
        chipCache.set(key, { at: Date.now(), chip });
        if (chipCache.size > 500) chipCache.delete(chipCache.keys().next().value!);
        return chip;
      })
      .finally(() => chipFlight.delete(key));
    chipFlight.set(key, run);
  }
  return run;
}

/** The repository a folder (or its worktree) is, on an account's server; null when it is no repository or no account covers its remote. */
async function hostedOfDir(db: DB, cwd: string, wt?: WorktreeInfo): Promise<Hosted | null> {
  try {
    const top = await git(wt && fs.existsSync(wt.path) ? wt.path : cwd, ['rev-parse', '--show-toplevel']);
    if (!top.ok) return null;
    const dir = top.out.trim();
    const head = (await git(dir, ['rev-parse', '--abbrev-ref', 'HEAD'])).out.trim();
    const remote = await remoteOf(dir, head && head !== 'HEAD' ? head : 'HEAD');
    return remote ? await hostedAt(db, remote.url) : null;
  } catch {
    return null;
  }
}

/**
 * What the source-control accounts know of pull requests and issues, for chips in messages: `urls` are addresses as
 * written, `refs` are `#123` or `owner/repo#123` read against `session`'s repository. Each answer is keyed as asked and is
 * null when there is no account for the server, the reference does not fit the session's repository, or the host did not
 * answer (the plain text stays then). Fetched here with the accounts' tokens, which never leave the server.
 */
export async function linkChips(db: DB, o: { urls?: string[]; refs?: string[]; session?: { cwd?: string; wt?: WorktreeInfo } }): Promise<Record<string, LinkChip | null>> {
  const out: Record<string, LinkChip | null> = {};
  const jobs: (() => Promise<void>)[] = [];
  const list = accounts(db);
  for (const url of (o.urls ?? []).slice(0, CHIP_LIMIT)) {
    const u = typeof url === 'string' ? parseIssueUrl(url) : null;
    const acc = u && list.find((a) => a.web === u.web);
    if (!u || !acc) {
      out[String(url)] = null;
      continue;
    }
    jobs.push(async () => void (out[url] = await chipFor({ account: acc, owner: u.owner, repo: u.repo }, u.number, u.kind)));
  }
  const refs = (o.refs ?? []).slice(0, CHIP_LIMIT);
  if (refs.length) {
    const here = o.session?.cwd ? await hostedOfDir(db, o.session.cwd, o.session.wt) : null;
    for (const ref of refs) {
      const r = typeof ref === 'string' ? parseIssueRef(ref) : null;
      // `owner/repo#12` is only the session's own repository: written next to its session, as on its host.
      if (!r || !here || (r.repo && r.repo.toLowerCase() !== `${here.owner}/${here.repo}`.toLowerCase())) {
        out[String(ref)] = null;
        continue;
      }
      jobs.push(async () => void (out[ref] = await chipFor(here, r.number, 'any')));
    }
  }
  // A few at a time: a long reply with many links does not open a crowd of connections to the host.
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, jobs.length) }, async () => {
      while (next < jobs.length) await jobs[next++]();
    }),
  );
  return out;
}

// ---- reviewing the changes ---------------------------------------------------------------------

export interface ReviewFile {
  path: string;
  oldPath?: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed';
  added: number;
  removed: number;
  diff: string;
  binary?: boolean;
  /** Not committed yet. */
  uncommitted?: boolean;
  /** Changes when the file's changes do, so a "viewed" mark lapses. */
  hash: string;
}

export interface Review {
  dir: string;
  head: string;
  base: string;
  files: ReviewFile[];
  /** Files with changes not committed yet. */
  uncommitted: number;
  /** A reading guide written for exactly these changes, when there is one. */
  guide?: Guide;
  /** Key of the changes, for the guide. */
  digest: string;
}

export interface Guide {
  summary: string;
  steps: { path: string; note: string }[];
}

const MAX_FILE_DIFF = 300_000;

/** Everything the branch changes since it left its base: commits and uncommitted work, untracked files too. */
export async function reviewChanges(db: DB, cwd: string, wt?: WorktreeInfo): Promise<Review> {
  const dir = await topOf(wt && fs.existsSync(wt.path) ? wt.path : cwd);
  const head = (await git(dir, ['rev-parse', '--abbrev-ref', 'HEAD'])).out.trim();
  const remote = head && head !== 'HEAD' ? await remoteOf(dir, head) : null;
  const base = wt?.base && wt.base !== head ? wt.base : remote ? await defaultBranch(dir, remote.name) : 'main';
  const ref = await baseRef(dir, remote?.name, base);
  const mb = (await git(dir, ['merge-base', ref, 'HEAD'])).out.trim() || 'HEAD';
  const [full, numstat, dirtyNames, untracked] = await Promise.all([
    git(dir, ['diff', '-M', '--no-color', '--no-ext-diff', mb], 60_000),
    git(dir, ['diff', '-M', '--numstat', mb], 60_000),
    git(dir, ['diff', '--name-only', 'HEAD']),
    git(dir, ['ls-files', '--others', '--exclude-standard']),
  ]);
  const counts = new Map<string, [number, number, boolean]>();
  for (const l of numstat.out.split('\n').filter(Boolean)) {
    const [a, r, ...rest] = l.split('\t');
    const p = rest.join('\t').replace(/^(.*)\{(.*) => (.*)\}(.*)$/, '$1$3$4').replace(/^.* => /, '');
    counts.set(p, [Number(a) || 0, Number(r) || 0, a === '-']);
  }
  const dirty = new Set(dirtyNames.out.split('\n').filter(Boolean));
  const files: ReviewFile[] = [];
  for (const chunk of full.out.split(/^(?=diff --git )/m)) {
    const hm = /^diff --git a\/(.+?) b\/(.+)$/m.exec(chunk);
    if (!hm) continue;
    const renamed = /^rename from (.+)$/m.exec(chunk);
    const p = /^rename to (.+)$/m.exec(chunk)?.[1] ?? hm[2];
    const c = counts.get(p) ?? [0, 0, /^Binary files/m.test(chunk)];
    files.push({
      path: p,
      oldPath: renamed ? renamed[1] : undefined,
      status: /^new file mode/m.test(chunk) ? 'added' : /^deleted file mode/m.test(chunk) ? 'deleted' : renamed ? 'renamed' : 'modified',
      added: c[0],
      removed: c[1],
      binary: c[2] || undefined,
      // From the first hunk: the header lines (modes, index, rename) are said by status and oldPath.
      diff: hunks(chunk).slice(0, MAX_FILE_DIFF),
      uncommitted: dirty.has(p) || undefined,
      hash: crypto.createHash('sha1').update(hunks(chunk)).digest('hex').slice(0, 12),
    });
  }
  // New files git does not track yet, shown as added (small text files only).
  for (const p of untracked.out.split('\n').filter(Boolean).slice(0, 60)) {
    let text: string;
    try {
      const abs = path.join(dir, p);
      if (fs.statSync(abs).size > 200_000) continue;
      text = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    if (text.includes('\u0000')) continue;
    const lines = text.split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    const diff = `@@ -0,0 +1,${lines.length} @@\n${lines.map((l) => `+${l}`).join('\n')}\n`;
    files.push({ path: p, status: 'added', added: lines.length, removed: 0, diff, uncommitted: true, hash: crypto.createHash('sha1').update(diff).digest('hex').slice(0, 12) });
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  const digest = crypto
    .createHash('sha1')
    .update(files.map((f) => `${f.path}:${f.hash}`).join('\n'))
    .digest('hex')
    .slice(0, 16);
  let guide: Guide | undefined;
  try {
    guide = JSON.parse(kvGet(db, `review_guide:${digest}`) ?? 'null') ?? undefined;
  } catch {}
  return { dir, head, base, files, uncommitted: files.filter((f) => f.uncommitted).length, guide, digest };
}

const GUIDE = [
  'You help a person review a set of code changes. Reply with JSON only, no code fences:',
  '{"summary":"...","steps":[{"path":"...","note":"..."}]}.',
  'summary: two or three plain sentences on what the changes do as a whole.',
  'steps: every changed file once, in the order that is easiest to read (the core idea first, then what uses it, tests and docs last).',
  'note: one or two sentences on what changed in that file and what to look at closely (risks, edge cases). Use the exact paths given.',
].join(' ');

/** A reading order for the changes with a note per file, written by the helper model and kept for these exact changes. */
export async function writeGuide(db: DB, review: Review, codexModel?: string): Promise<Guide> {
  if (!review.files.length) throw new HttpError(400, 'There are no changes to guide you through');
  const budget = 50_000;
  const per = Math.max(1500, Math.floor(budget / review.files.length));
  const body = review.files.map((f) => `### ${f.path} (${f.status}, +${f.added} −${f.removed})\n${f.binary ? '(binary)' : f.diff.slice(0, per)}`).join('\n\n');
  const g = await helperJson<{ summary?: string; steps?: { path?: string; note?: string }[] }>(
    db,
    { system: GUIDE, prompt: `Branch ${review.head} against ${review.base}.\n\n${body.slice(0, 80_000)}`, strong: true, codexModel, maxTokens: 8000, timeoutMs: 150_000, task: 'writing a reading guide' },
    'a guide',
  );
  const known = new Set(review.files.map((f) => f.path));
  const steps = (g.steps ?? []).filter((s) => s?.path && known.has(s.path)).map((s) => ({ path: String(s.path), note: String(s.note ?? '') }));
  // Files the model left out go at the end, so the guide still covers everything.
  for (const f of review.files) if (!steps.some((s) => s.path === f.path)) steps.push({ path: f.path, note: '' });
  const guide = { summary: String(g.summary ?? ''), steps };
  kvSet(db, `review_guide:${review.digest}`, JSON.stringify(guide));
  return guide;
}

function hunks(chunk: string) {
  const at = chunk.search(/^@@/m);
  return at < 0 ? '' : chunk.slice(at);
}

function lastLine(s: string) {
  return s.trim().split('\n').pop() ?? '';
}
