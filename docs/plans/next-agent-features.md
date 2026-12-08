# Next agent features: suggestions, control and comfort

*A plan (8 December 2026). Thirteen features in three waves, built on branches of their own by Hydor subagents and merged
by the lead. Each is finished on its branch with its tests, the guide in all eight languages, `docs/features.md`, the
search box and the UI's translations (AGENTS.md). Pushing main, which ships and releases, stays the user's call.*

Already in Hydor and left out: bringing in Claude Code's and Codex's own memory (**Settings → Memory → Bring in**, also
offered by the welcome tour).

## Principles

1. **Nothing acts by itself.** Suggestions, debates, checkpoints and the issue fixer only prepare things. Anything that
   sends, merges, spends past a limit or changes a repository waits for a press, as approvals already do.
2. **Cheap by default.** Whatever can be worked out in code is, before a model is called. Model calls use the helper
   model or the Quick tier unless the person picks otherwise. Each feature's cost is shown beside its switch.
3. **Honest about limits.** A rule the program cannot enforce, a checkpoint a plan cannot measure, or a check a program
   fails is shown as such, never silently skipped.
4. **Confidential sessions stay out.** No feature reads or sends anything from a confidential session.
5. **Every program.** Each feature works for Claude Code, Codex, Custom and the ACP agents where it can, and says plainly
   where it cannot.

## Wave 1

### 1. Suggestions in the Inbox (proactive agent)

**What you see.** A few cards a day in the Inbox, under **Suggestions**, each in one of four kinds:
- **Pick up**: unfinished work (a session that ended on an open question, a failing check, a to-do left undone, a branch
  with commits and no pull request).
- **Heads-up**: something that changed for work in progress (a run in Experiments failed or finished, a job ended, a pull
  request got a review, a scheduled task failed twice, a usage limit resets).
- **Related**: something new that bears on current work (a new paper, a release of a library a project uses, a page),
  found with the app's own search, with the link and one line on why it matters.
- **Reminder**: what the person said they would do ("remind me Friday", "I'll check this after the deadline").

Each card has **Do it** (starts a session in the right project and folder with a prepared message the person can edit
first), **Open** (the session, run or page it is about), **Snooze** (until tomorrow, next week) and **Not useful** (with
an optional reason). Cards that were not acted on fade after a week.

**How it works.** A pass runs each weekday morning at a time the person sets (default 08:00 local), and again when they
come back after more than a day away. Code first builds a digest without a model: recent sessions (titles, last lines,
statuses, open questions, to-dos), runs, jobs, scheduled task results, pull requests, memory notes about plans and dates.
One call to the helper model (or the Quick tier) turns the digest into at most five suggestions, with the person's earlier
feedback given as examples of what they find useful and what they do not. A **Related** suggestion may run up to three
searches. Each pass has a cost cap (default $0.25) and the cost is shown. Confidential sessions, private tabs and anything
already suggested are left out.

**Better than usual.** Uses the whole of Hydor's context (sessions, runs, jobs, memory, the wiki), not chat history alone;
works out most of the pass in code, so it is cheap; learns from **Not useful** and from which cards get acted on (the
acted-on rate per kind is shown in Settings); every card carries a ready action instead of only a note.

**Settings.** Off until the person turns it on, offered once in the Inbox. **Settings → Inbox → Suggestions**: on/off,
time, kinds, model, cost cap, **Run now**, and the acted-on rate per kind. A `GET/PUT /api/suggestions/...` API.

**Where.** `server/index.ts` `/api/inbox` (add the suggestion items), `web/src/features/inbox/InboxPage.tsx`, the
scheduler (`server/scheduler.ts`), helper calls (`server/helper.ts`), the usage cost code (`server/budget/spend.ts`).

**Done when.** A test builds a digest from a scratch database with fake sessions and runs and checks the items; the model
call is stubbed in tests; cards' actions work; feedback is stored and fed into the next pass; nothing from a confidential
session appears; guide (`15-inbox.md`) in eight languages. Size M.

### 2. Debate and merge in the arena

**What you see.** On the arena's compare page, beside **Keep this one**: **Debate** (one to three rounds) and **Merge**.
In a debate each model reads the others' answers, says where it disagrees and why, and revises its own answer. The
columns show each round, with what changed since the round before marked. Above the columns a strip lists **Agreed** and
**Still disputed** points. **Merge** has one model (pick which, default the one the person rated highest in the arena)
write a single answer from the best of each, marking which model each part came from and listing what is still disputed.
The merged answer can be kept like any other, and it counts in the arena's ratings as its own entry ("Merged").
The start page's **Options → Arena** gets a third choice, **Debate**, which runs the rounds and the merge by itself.

**For code.** In a repository with **New worktree** on, a debate round is a review: each model reviews the others' diffs
(file and line comments), then may change its own. Merge applies the best ideas on the winner's worktree.

**Where.** `server/arena/index.ts`, `shared/arena.ts`, the compare page under `web/src/features/arena/`, guide
`08-research.md` (**Compare models in the arena**).

**Done when.** Tests cover a two-model and a three-model debate with stubbed sessions, the agreed/disputed strip, the
merge entry in the ratings, and code review rounds; guide in eight languages. Size M.

### 3. Spending checkpoints and budgets

**What you see.**
- A session's **Spending cap** gets **Ask me at** checkpoints (default 50% and 80% of the cap, or amounts). At a
  checkpoint the turn pauses with a card: "Spent $3.00 of $5.00 on *title*" with **Keep going**, **Raise the cap**,
  **Switch to a cheaper model** (the next tier down) and **Stop**. Answered from the Inbox, a notification or chat apps.
- **Settings → Usage → Budgets**: a daily and a monthly budget across all sessions, each with checkpoints, and what
  happens at the limit: **Stop new turns**, **Ask** or **Move to a cheaper model** (Quick tier or one picked).
- On a plan (Claude, ChatGPT, Grok, Google), where dollars are not what is paid, a checkpoint can be a share of the
  plan's usage window instead: "This session has used 30% of your 5-hour window".

**Better than usual.** Checkpoints ask instead of stopping; the cheaper-model choice keeps work going; plans are measured
in what they actually limit.

**Where.** `server/budget/`, `shared/budget.ts`, the usage windows the app already reads (`server/agents/usage*`,
Usage page), the session Options menu, guide `02-sessions.md` and `18-usage.md`, `settings-table.ts`.

**Done when.** Tests: checkpoints fire once each, a cap raised mid-turn, daily and monthly budgets roll over at local
midnight and month start, the cheaper-model move, plan-window checkpoints; guide in eight languages; settings rows and
search entries. Size M.

### 4. Quick ask from anywhere (desktop)

**What you see.** A shortcut that works in any app (default ⇧⌘Space on a Mac, Ctrl+Shift+Space elsewhere, changeable in
**Settings → General**, and the app says when a shortcut is taken and offers a free one) opens a small floating window
over whatever is in front: a message box, the agent and project picks (last used by default), and chips for what can come
along: **Clipboard** (its text or picture), **Screenshot** (the screen or a window, picked), **Selected file** (from the
Finder or Explorer selection, where the system allows). Enter starts a session in the background and the window closes; a
notification says when it is done, and clicking it opens the session. **Ask** (Alt+Enter) gives a quick answer from the
helper model right in the window instead, with **Open as a session**. Esc closes it. It works while the main window is
closed (the app stays in the tray).

**Where.** `desktop/main.cjs` (global shortcuts, windows, tray), a small page in the web app for the window (`/quick`),
the session start API, guide `21-app.md`.

**Done when.** The window opens, starts sessions with attachments, quick answers work, the shortcut setting and the
taken-shortcut message work; tests for the web page's logic; guide in eight languages. Size M.

## Wave 2

### 5. Rules: what agents may do, by target

**What you see.** **Settings → Capabilities → Rules**, and a Rules tab on an agent's page, a project's page and a
session's Options. A rule says what, where and what happens: **Allow**, **Ask** or **Block**. People write it in words
("never push to main in algoprog/hydor", "ask before sending any email", "Drive: only change files the agent made"); the
helper model turns it into a structured rule, shown back in plain words with examples it would match and not match,
before it is saved. Kinds of target:
- **Commands**: a program and its arguments (`git push` to a remote, branch or with `--force`; `rm` outside the folder;
  `curl` to a host), parsed with the shell parser the app already has, never by a regular expression on the text.
- **Files**: paths to read, write or delete, inside or outside the session folder.
- **Connected apps' tools**: a tool and conditions on its arguments (Gmail `send` versus `draft`, Drive write only to
  files created in this session, GitHub write only to named repositories).
- **Web**: domains an agent may fetch from or post to.

Layers: everyone, an agent, a project, a session. The strictest wins: Block over Ask over Allow. A **Test a rule** box
takes a command or a tool call and shows the verdict and the rule behind it. Each verdict that blocked or asked shows in
the session as a quiet line naming the rule. After the person allows the same kind of call three times, the card offers to
make it a rule.

**How it is enforced, per program.** Claude Code: a PreToolUse hook for every tool, as the memory hooks already do
(`server/agents/claude.ts`). Codex: its hooks where its version has them, else its approval policy with Hydor deciding
each request. Custom: `server/agent/permissions.ts`. ACP agents: their permission requests (only the calls they ask
about). Hydor's own MCP tools and connected apps: `server/mcpbridge.ts` and the Outbox. A rule a program cannot enforce in
the session's mode is shown on the rule and on the session as **Not enforced here**, with why.

**Better than usual.** Rules in words, shown back with examples before they count; one rule for every program; honest
**Not enforced here**; the offer to turn repeated approvals into rules.

**Done when.** Tests for the matcher (commands with pipes, `&&`, quoting, subshells, `sudo`, `env`; paths with `..` and
symlinks; tool arguments), the layering, each program's enforcement path, the words-to-rule step (stubbed model), and a
rule that cannot be enforced; guide (a new section in `02-sessions.md` or a topic of its own) in eight languages; API in
`90-api.md`. Size L.

### 6. The session's plan, kept by Hydor

**What you see.** Each session can have a **Plan**: steps with a state (to do, working, done, needs you, failed), notes,
and the plan's earlier versions. It shows above the conversation, folded to one line ("Plan · 3 of 7 done") and opens to
the steps. The person can add, edit, reorder and remove steps; the agent sees the change at its next turn.

**How it works.** Hydor keeps it in its database, so it survives a compaction, a restart, a move to another account and a
fork (which copies it). Claude Code's to-do list and Codex's plan updates are mirrored into it by themselves, so it works
without the agent doing anything new; agents also get `plan_get`, `plan_set`, `plan_step` and `plan_note` tools. After a
compaction and on resume, the plan goes back to the agent in a short note. A scheduled task's next run gets the last run's
plan and notes, so it picks up where it left off. A goal's rounds show as its plan's steps.

**Better than usual.** Works with no extra effort from the agent (mirroring), the person can edit it, and it carries over
between a task's runs.

**Where.** The to-do card (`web/src/features/session/items.tsx`, `TodoCard`), `server/agents/codex.ts` and `claude.ts`
for the mirroring, the compaction notes, the scheduler, `server/goals/`.

**Done when.** Tests: mirroring from Claude Code's TodoWrite and Codex's plan events, survival across compaction and
restart, fork copying, the next-run handover, edits from the person reaching the agent; guide in eight languages. Size M.

### 7. Mark up a page for the agent

**What you see.** In the desktop app's Browser page, and in a web app's or a preview's pane, **Mark up** in the toolbar
lays a layer over the page: click parts of the page to pick them (each gets a number and an outline), draw boxes, arrows
and freehand, and type a note beside each mark. **Send** gives the agent a screenshot with the marks, and for each picked
part: its selector, its text, a short piece of its HTML, its size and place, and the page's address. It goes to the
session beside the page, or a new one. In a web app being built in Hydor, the agent also gets the source file and line
the part comes from when the dev server's source maps tell it.

**Where.** `desktop/pick-preload.cjs` and `tweaks-live.cjs` (the picker the site tweaks already use),
`desktop/browser.cjs`, `web/src/features/browser/`, the web app preview (`web/src/features/webapps/`), guide `07-web.md`.

**Done when.** Picking, drawing, notes and Send work in the Browser page and a web app's preview; the agent receives the
picture and the parts; tests for the message built from marks; guide in eight languages. Size M.

### 8. Data files as tables

**What you see.** Parquet, Arrow/Feather, JSONL/NDJSON, CSV and TSV files open in the file viewer as a table: sortable,
filterable by column, with the schema, the row count, and per column its type, empty values, distinct values and a small
histogram. Large files load a page at a time. Nested values show as folded JSON. **Ask about this data** starts a session
with the file attached. Hugging Face dataset files open the same way.

**Where.** The file viewer (`web/src/features/files/`), a server route that reads a page of rows (Parquet with a pure
JavaScript reader such as hyparquet, read in row groups; JSONL by lines), guide `19-files-git.md`.

**Done when.** Tests with small Parquet, JSONL and CSV files, paging, sorting and filtering; the viewer stays fast on a
1 GB file; guide in eight languages. Size S–M.

## Wave 3

### 9. Better session titles

A session that began with a vague message (a bare link, "hi", "continue", a pasted error with no words, fewer than four
words) is named again once after the agent's first reply, from the request and that reply. A title the person or the agent
set is never replaced. **Settings → General → Title rules**: rules in words added to the title prompt (a date in front, a
ticket number, a language), and a project can have its own. Where: `server/titles.ts`. Size S.

### 10. Mute a session or a project

A session's menu and a project's menu get **Notifications**: **All**, **Only when it needs me** (approvals, questions,
failures) and **None**, each for an hour, until tomorrow or until changed. Muted sessions show no unread dot and do not
count in the badge; what needs the person still shows in the Inbox. Scheduled tasks can start their sessions on **Only
when it needs me**. Where: push, desktop notices, the sidebar's unread state, chat apps. Size S.

### 11. Agent checks

`npm run bench:agents` and **Settings → Agents → Check agents** run each installed agent program (Claude Code, Codex,
Gemini CLI, OpenCode, Grok Build, Antigravity, Qwen Code, Goose, Kimi, Auggie, Custom) through the same short checks in a
scratch Hydor: it starts and answers, uses one of Hydor's tools, asks for approval and respects a denial, reads a picture,
stops mid-turn, resumes after a restart, forks, reports usage, switches model and effort. The result is a table compared
with what Hydor's code says each program supports, with every difference marked. It uses each program's cheapest model and
shows the cost first. A weekly scheduled task can run it after programs update and put differences in the Inbox. Size M.

### 12. Issue fixer

A scheduled task template **Fix new issues** (a webhook from GitHub, Gitea or GitLab when an issue opens or is labelled,
or a watcher) and a bundled skill **issue-fixer**: read the issue; reproduce it first (a failing test, or the steps the
project's guide or `AGENTS.md` gives for checking that feature); fix it in a worktree; run the project's checks; open a
draft pull request that links the issue and says how it was reproduced and checked; comment on the issue. It never merges,
asks in the Inbox when the issue is unclear instead of guessing, and has a daily cap. For Hydor itself, `scripts/verify-env`
starts an isolated scratch Hydor (its own `HOME`, `DATA_DIR`, `CLAUDE_CONFIG_DIR`, `CODEX_HOME` and ports) for the
reproduction, with a README of how to drive the main features. Size M.

### 13. Cloud sandboxes

A session can run on a disposable cloud machine instead of this computer: **Runs on → In the cloud**. Hydor starts a box
with a provider the person has a key for, installs Hydor there, connects it as a machine (the existing machine link), runs
the session, brings the changes back as a branch or a patch, and removes the box when the session has been idle for a set
time (default 30 minutes). The cost per hour is shown before it starts and counts toward budgets. Providers come as small
adapters behind one interface. The first three, the user's choice (8 December 2026):
- **Hetzner Cloud**: a plain machine made from the API with an SSH key Hydor makes for it, joined over SSH as the
  existing machine link does; cheap for CPU work.
- **Modal**: a sandbox with a GPU when the person picks one, its Hydor reached through a Modal tunnel; billed by the second.
- **E2B**: an agent sandbox that starts in about a second and lives up to 24 hours, its Hydor reached through E2B's port
  address.
Keys come from the vault (asked for with the keys card when first used). Without a key nothing is offered. Tests use a fake
provider; a live check runs only when a key is there.

## For every feature

- Work on the branch of your worktree; commit there; never push, never touch the live app or `web-agent.service`.
- Follow AGENTS.md: tests beside the code, `npm run check` passing, the guide topic and its seven translations (translate
  only the changed lines: keep the old translation and splice in the new lines; never `i18n:translate -- guide --force`
  over a whole topic), `docs/features.md`, `shared/find-catalog.ts` and `npm run find:vectors` for anything searchable,
  `npm run guide:settings` and `server/tui/settings-table.ts` for settings, new UI strings extracted and translated, API
  routes in `docs/guide/90-api.md`, agent tool descriptions saying what the app does.
- Tests run with a scratch `HOME`, `TMPDIR`, `DATA_DIR`, `CLAUDE_CONFIG_DIR` and `CODEX_HOME` under `/tmp`, and
  `CUDA_VISIBLE_DEVICES=` empty.
- User-visible text follows the guide's style: plain words, second person, on-screen labels in bold, no italics.
- No commit trailer naming Claude; no competitor named anywhere in the repository.
