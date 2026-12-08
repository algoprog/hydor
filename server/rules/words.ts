// Words to a rule: the helper model reads what the person wrote ("never push to main in algoprog/hydor") and answers
// with the rule's structure and example calls; the app then checks every example with the matcher itself, so what is
// shown back ("would match", "would not match") is what the rule really does, not what the model believed. Examples
// the model gave are kept with the matcher's verdict; a few made from the rule's own structure are added when it gave
// too few. Nothing is saved here: the person reads the rule back, then saves it.
import os from 'node:os';
import { HttpError } from '../auth.ts';
import type { DB } from '../db.ts';
import { helperJson, type HelperAsk } from '../helper.ts';
import { connections, toolOn } from '../connections/apps.ts';
import { cleanTargets, readCall, RULE_ACTIONS, type RuleAction, type RuleCall, type RuleDraft, type RuleExample, type RuleTarget } from '../../shared/rules.ts';
import { factsOf, withGit, type GitInfo } from './match.ts';
import { covers, draftRule, ruleMatch } from './store.ts';

export type Ask = (q: HelperAsk) => Promise<unknown>;

const SYSTEM = `You turn a rule a person writes about what their AI agents may do into JSON. Answer with one JSON object and nothing else:
{"action": "allow" | "ask" | "block", "targets": [ … ], "unsure": "", "examples": {"match": [ … ], "noMatch": [ … ]}}

A rule covers any of its targets. The kinds of target:
- {"kind":"command","program":"git","sub":["push"],"flags":["--force","-f"],"args":["*.prod"],"branch":["main"],"repo":["owner/name"],"host":["example.com"],"where":"outside","except":{"branch":["feature/*"],"repo":[],"host":[],"args":[]}}
  program: the program run, one word ("git", "rm", "curl", "npm", "sudo"), or "*" for any. sub: the words after it that say what it does (["push"], ["pr","merge"]). flags: any of these options. args: any other word of the command matches one of these (wildcards *). branch: for git, the branch it changes (where a push goes, else the branch checked out). repo: owner/name of the repository it acts on (git, gh). host: a machine or site it reaches. where: a file it names is "inside" or "outside" the session's folder. except: it does not apply when one of these holds. Leave out what the rule does not say.
- {"kind":"file","ops":["read","write","delete"],"paths":["~/.ssh/**","*.env"],"where":"inside" | "outside","except":["…"]}
  "write" covers deleting too. Paths: * within a folder, ** across folders, ~ for the home folder; a name without a slash matches that name anywhere; a path with a slash that does not start with / or ~ is from the session's folder. A file target needs paths or where.
- {"kind":"tool","app":"gmail","tools":["send_*"],"args":[{"name":"to","values":["*@example.com"],"except":["…"]}],"made":"here" | "elsewhere"}
  app: a connected app's id (listed below), or "hydor" for the app's own tools; "*" for any. tools: tool names, wildcards allowed. args: conditions on the tool's inputs, by the input names listed below; "owner/repo" joins two inputs with a slash. made: "here" only for what this session made itself, "elsewhere" only for what it did not make; give made only with tools that change, move or delete what exists (not those that create).
- {"kind":"web","domains":["example.com"],"except":["…"],"how":"fetch" | "send" | "any"}
  domains cover their subdomains; "*" for any site. how: fetching pages, sending (posting a form, data or a file), or either.

action: "block" for never, don't, must not; "ask" for ask me, check with me, confirm first; "allow" for may, always allow, don't ask.
A rule that says "only …" is a block (or an ask) with except: "only push to feature branches" is block git push except the branch feature/*; "Drive: only change files the agent made" is block the Drive app's tools that change files, made "elsewhere".
Sending an email covers the tools of connected mail apps that send (not those that draft), and Hydor's own send_email if it has one.
unsure: one plain sentence on what you could not put in the rule, else "".
For an "allow", every value a call has must fit (a push to two branches is allowed only when both are); for "block" and "ask", one is enough.
examples: three calls the rule covers ("match") and three close ones it does not ("noMatch"). Each is {"text": "…", "repo": "owner/name", "branch": "…"} with repo and branch only when the call's repository or its current branch matters. text is a shell command ("git push origin main"), "read <path>", "write <path>", "delete <path>", "<app>: <tool> {json of its inputs}", or a web address ("https://…", "send to https://…").`;

/** The connected apps an agent may use, with their tools and inputs, for the model to name. */
function appsContext(db: DB): string {
  const lines: string[] = [];
  for (const c of connections(db)) {
    if (!c.enabled) continue;
    const tools = (c.tools ?? []).filter((t) => toolOn(c, t.name)).slice(0, 40);
    const said = tools.map((t) => `${t.name}(${Object.keys(t.inputSchema?.properties ?? {}).slice(0, 8).join(', ')})`).join('; ');
    lines.push(`- ${c.id} (${c.entry.name})${said ? `: ${said}` : ''}`);
    if (lines.join('\n').length > 6000) break;
  }
  return lines.length ? `Connected apps:\n${lines.join('\n')}` : 'No connected apps yet; for a mail, drive or code host app use its usual id (gmail, drive, github).';
}

interface ModelExample {
  text?: unknown;
  repo?: unknown;
  branch?: unknown;
}

/** An example's repository, as a stand-in for the session folder's (its remote and the branch checked out). */
function exampleGit(repo: string | undefined, branch: string | undefined): GitInfo {
  const name = repo && /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : 'you/project';
  return { branch: branch || 'main', remotes: { origin: `https://github.com/${name}.git` }, upstream: {} };
}

/** An example call checked against the rule: 'yes' it covers it, 'no' it does not, 'maybe' it would ask. */
export function checkExample(action: RuleAction, targets: RuleTarget[], text: string, cwd: string, o: { repo?: string; branch?: string } = {}): { call: RuleCall; result: 'yes' | 'no' | 'maybe' } {
  const call = readCall(text, cwd);
  const rule = draftRule(action, targets);
  // An Allow covers a call only when all it does falls under the rule (covers): shown as the verdict would treat it.
  const result = withGit(exampleGit(o.repo ?? firstRepo(targets), o.branch), () => {
    const f = factsOf(call, cwd);
    if (action === 'allow') return covers([rule], f, { cwd }) ? 'yes' : 'no';
    return ruleMatch(rule, f, { cwd });
  });
  return { call, result };
}

const firstRepo = (targets: RuleTarget[]) => targets.flatMap((t) => (t.kind === 'command' ? (t.repo ?? []) : []))[0];

/** Calls made from the rule's own structure: one it covers and one close that it does not, per target. */
export function madeExamples(targets: RuleTarget[], cwd: string): string[] {
  const out: string[] = [];
  const home = os.homedir();
  for (const t of targets) {
    if (t.kind === 'command') {
      const prog = t.program === '*' ? 'make' : t.program.replace(/\*/g, '');
      const sub = (t.sub ?? []).map((s) => s.replace(/\*/g, 'x'));
      const tail: string[] = [];
      if (t.flags?.[0]) tail.push(t.flags[0]);
      if (prog === 'git' && sub[0] === 'push') tail.push('origin', (t.branch?.[0] ?? 'main').replace(/\*/g, 'x'));
      else if (t.args?.[0]) tail.push(t.args[0].replace(/\*/g, 'x'));
      if (t.where === 'outside') tail.push('/tmp/elsewhere/file.txt');
      if (t.where === 'inside') tail.push('notes.txt');
      if (t.host?.[0] && prog !== 'git') tail.push(`https://${t.host[0].replace(/^\*\./, '')}/`);
      out.push([prog, ...sub, ...tail].join(' '));
      if (prog === 'git' && sub[0] === 'push') out.push(`git push origin ${t.branch?.[0] === 'release' ? 'feature/x' : 'release-notes-draft'}`);
      out.push(sub.length ? [prog, 'status'].join(' ') : `${prog === 'ls' ? 'pwd' : 'ls'} -la`);
    } else if (t.kind === 'file') {
      const op = t.ops[0] === 'read' ? 'read' : t.ops[0] === 'delete' ? 'delete' : 'write';
      const p = t.paths?.[0]?.replace(/\*\*\/?/g, '').replace(/\*/g, 'x') ?? (t.where === 'outside' ? '/tmp/elsewhere/notes.md' : 'notes.md');
      out.push(`${op} ${/^[~/]/.test(p) ? p : `./${p}`}`);
      out.push(`${op} ${t.where === 'outside' ? './notes.md' : `${home}/.cache/other.txt`}`);
    } else if (t.kind === 'tool') {
      const app = t.app && t.app !== '*' ? t.app : 'github';
      const tool = t.tools[0] === '*' ? 'list_items' : t.tools[0].replace(/\*/g, 'x');
      const args = Object.fromEntries((t.args ?? []).map((a) => [a.name, (a.values?.[0] ?? 'other').replace(/\*/g, 'x')]));
      out.push(`${app}: ${tool} ${JSON.stringify(args)}`);
      out.push(`${app}: ${tool === 'list_items' ? 'read_item' : 'list_items'} {}`);
    } else {
      const d = t.domains[0] === '*' ? 'example.com' : t.domains[0];
      out.push(`${t.how === 'send' ? 'send to ' : ''}https://${d}/`);
      out.push(`${t.how === 'send' ? 'send to ' : ''}https://${t.except?.[0] ?? 'other-site.org'}/`);
    }
  }
  return out.slice(0, 8);
}

/** Sorts examples into those the rule covers and those it does not, by the matcher's own verdict. */
export function sortExamples(action: RuleAction, targets: RuleTarget[], given: { text: string; repo?: string; branch?: string }[], cwd: string): RuleDraft['examples'] {
  const match: (RuleExample & { unsure?: boolean })[] = [];
  const noMatch: RuleExample[] = [];
  const seen = new Set<string>();
  for (const g of given) {
    const text = g.text.trim().slice(0, 400);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    const { call, result } = checkExample(action, targets, text, cwd, g);
    if (result === 'no') noMatch.push({ text, call });
    else match.push({ text, call, ...(result === 'maybe' ? { unsure: true } : {}) });
  }
  return { match: match.slice(0, 5), noMatch: noMatch.slice(0, 5) };
}

/** Words to a rule, shown back: the helper model's structure, checked, with examples the matcher sorted. */
export async function draftFromWords(db: DB, words: string, o: { cwd?: string; ask?: Ask } = {}): Promise<RuleDraft> {
  const text = words.trim();
  if (!text) throw new HttpError(400, 'words: what the rule should say');
  if (text.length > 600) throw new HttpError(400, 'words: at most 600 characters');
  const cwd = o.cwd ?? os.homedir();
  const ask = o.ask ?? ((q: HelperAsk) => helperJson<unknown>(db, q, 'a rule'));
  const raw = (await ask({
    system: SYSTEM,
    prompt: `${appsContext(db)}\nThe session's folder: ${cwd}\n\nThe rule, in the person's words:\n${text}`,
    maxTokens: 1500,
    timeoutMs: 60_000,
    task: 'turning a rule into what agents follow',
  })) as { action?: unknown; targets?: unknown; unsure?: unknown; examples?: { match?: unknown; noMatch?: unknown } } | null;
  const action = RULE_ACTIONS.includes(raw?.action as RuleAction) ? (raw!.action as RuleAction) : null;
  const targets = cleanTargets(raw?.targets);
  if (!action || typeof targets === 'string') throw new HttpError(422, `The words could not be made into a rule${typeof targets === 'string' ? ` (${targets})` : ''}. Say what (a command, files, an app’s tool, a website), where, and whether to allow, ask or block it.`);
  const listed = (v: unknown): { text: string; repo?: string; branch?: string }[] =>
    (Array.isArray(v) ? v : [])
      .map((e: ModelExample | string) => (typeof e === 'string' ? { text: e } : { text: typeof e?.text === 'string' ? e.text : '', repo: typeof e?.repo === 'string' ? e.repo : undefined, branch: typeof e?.branch === 'string' ? e.branch : undefined }))
      .filter((e) => e.text);
  const given = [...listed(raw?.examples?.match), ...listed(raw?.examples?.noMatch)];
  let examples = sortExamples(action, targets, given, cwd);
  if (examples.match.length < 2 || examples.noMatch.length < 2) examples = sortExamples(action, targets, [...given, ...madeExamples(targets, cwd).map((t) => ({ text: t }))], cwd);
  const unsure = typeof raw?.unsure === 'string' && raw.unsure.trim() ? raw.unsure.trim().slice(0, 400) : undefined;
  return { action, targets, ...(unsure ? { unsure } : {}), examples };
}

/** Examples for a rule whose structure is known (an offer, a rule saved before): made from it and sorted. */
export function examplesFor(action: RuleAction, targets: RuleTarget[], cwd: string): RuleDraft['examples'] {
  return sortExamples(action, targets, madeExamples(targets, cwd).map((t) => ({ text: t })), cwd);
}

/** For tests: whether facts read for an example were taken from the stand-in repository. */
export const _forTests = { exampleGit };
