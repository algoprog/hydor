---
title: How Hydor remembers: one memory for every agent
description: Claude Code, Codex and every other agent in Hydor share one memory that you can see and undo. How it is kept, what each agent is given and when, how the right notes are found, how your words and outside text are told apart, how memory stays true, how each agent hears what your other sessions are doing, and what was measured.
date: 2026-10-31
tags: Memory, Under the hood
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Small glowing cards float on dark water, each joined by a thread of light to one bright point at the centre, where ripples spread outward.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Tell an agent that the staging server is only up on weekdays and it will use that all afternoon. Tomorrow, in a new session, it asks again. Switch to another agent and it asks again too, because each agent keeps what it keeps in its own place. You end up being the memory that carries facts from one to the next.

This post is about the other way: one memory that every agent shares. Each section starts in plain words, then goes into how it works, for engineers and anyone who builds search.

## One memory, not one for each agent

In [Hydor](/) every agent the app runs shares the same memory: Claude Code, Codex, Custom (the app's own agent, for any model) and agents that speak ACP, such as Gemini CLI. Tell one something once and the rest know it. Claude Code's and Codex's own memories are switched off in these sessions, so there is one memory, and you can open, edit and undo it.

A session sees three sets of notes and no more: yours, its project's and its own. A project is the folder a session works in, the top folder of its Git repository when it has one. An agent in one project never sees another's notes unless it searches for them on purpose, except that a session working in another project's folder gets that project's rules for what it runs there (see *Another project's rules*).

For engineers: everything lives in the app's SQLite database. A note is a row with a scope (you, a project, a session), a text of at most 500 characters, how it is known, when it ends, and how often agents were given it and used it.

## Three parts

Memory is one thing with three parts, each for something else.

<!-- figure: parts -->

**Memory notes** are short facts, a sentence or two each. Every agent starts with the ones that matter for what it is about to do, which stops them asking the same question twice. **Wiki memory** is longer, linked articles for each project: a note says tests run with `npm test`, an article explains how the search code fits together. **Documents** are the files themselves, which agents search and cite and are never given unasked.

A small model connects them: the **helper model**, picked in **Settings → Agents → Models → Helper model**. It reads new documents, finished conversations and commit messages, and keeps what is worth keeping as notes and articles.

## What an agent is given, and when

An agent is not handed all of memory. It gets a little at the start, a little more only when something new bears on what it is doing, a rule just before the command it is about, a rule it left undone as its turn ends, and it can look up the rest.

<!-- figure: timeline -->

The limits matter as much as the content: a message adds at most three notes within 1,500 characters, and usually nothing; a file or a command, at most two within 800.

How it arrives differs by agent, mostly because of caching. Claude Code and Codex get the explanation, the profiles and the index in their instructions, which stay the same for every session of a project until its notes change, so the provider can reuse what it kept. The notes that bear on your first message come ahead of it in a `<system-reminder>`, with up to three wiki lines and three skills that fit. For files, Claude Code has a `PostToolUse` hook; Codex and ACP agents get the notes with your next message. Custom reads memory itself, as a block it keeps until it condenses its conversation.

The index is ordered by how much each note was used, in steps that double, then by latest change, so it reads the same from one session to the next and the provider's cache holds. What does not fit is counted by area.

**A rule, just before the command it is for.** Some notes matter at one moment only: "never commit a `.env` file" is for `git commit`. So a rule or pitfall note can say when it applies, in up to four patterns: a command's words in order (`git commit`, `npm run build`), `tool:` and a tool's name, and optionally `@project` for that project's own folder. The note comes just before a matching call (for Codex and ACP agents, with the next message, after it ran), at most two notes and 800 characters, once in a session. A rule you stated as never or always can be **hard**: it refuses the first matching command once in a session, with its text as the reason, and a second try goes through.

For engineers: a pattern word matches a command word that is equal to it, or starts with it followed by one of `/ . = :`, so `npm run build` fires on `npm run build:web`. A quoted string is one word, so `echo "git commit"` fires nothing. Matching is SQL and string comparison, so a call is answered in milliseconds, and the hook gives up after four seconds.

**A rule, before the agent stops.** Some rules are about what an agent leaves undone, which no command announces: finishing without committing, pushing to main without shipping, or giving an ETA as a clock time ("done by 14:30") instead of a time from now. Such a rule says so with an end item in `when`: `end:uncommitted`, `end:eta` or `end:after <act> [unless <act>]` (an act is command words, `tool:<name>` or `edit:<glob>`), as in `end:after git push * main unless systemctl restart`. The tidy-up can propose them; a rule with only an end item cannot be hard.

When a turn ends, Hydor checks from what the agent did that the obligation is really open, and says nothing when all is well. It looks for files the turn edited that `git status` still shows; a final reply with a clock time in a sentence about the future ("will", "by", "until", "ETA"…) and no time from now; and the last `after` act with no `unless` act at or after it. If one is open, the note comes back with what is open ("3 files you changed are not committed: a, b, c"): at most 3 notes and 1,200 characters, once a turn, ending "If the work is not finished, the user asked otherwise, or you are waiting for them, say so in one line and stop."

Claude Code is held back from stopping once, through a `Stop` hook; Custom is told and goes on; Codex and ACP agents get a message right after the turn, shown as one quiet row, **Memory · Before you finish**. Nothing is asked while the session's own work runs or it waits for you, after a turn you stopped, in a Hydor subagent, in a confidential session, or with memory off.

For engineers: `git status --porcelain` is limited to the turn's files and run with `--no-optional-locks`, so it writes nothing, and a git that does not answer counts as clean. Code and log timestamps are set aside ("committed at 14:30" is not a promise). The whole check must answer within 4.5 seconds, or the reminder waits for the next end.

**Another project's rules.** A session that runs a command in another project's folder (`cd ../other && npm test`) gets that project's rules for it too. The first time it runs a command or edits a file there, it is given that project's profile and up to 3 rules you stated about it, within 800 characters. A project that keeps its memory to itself gives nothing.

## How notes are found

For the person using it: two searches run at once. One ranks notes by their words, with rare words counting most. The other ranks them by meaning, so "keep it brief" finds "Likes short answers with a clear pick" although they share no word. The two lists are merged by rank.

<!-- figure: hybrid -->

The words list is SQLite's [FTS5](https://www.sqlite.org/fts5.html) ranked with BM25. The request becomes a query of up to 32 words, any of which may match, and a longer word also matches by its start, so `deploy` finds `deployment`. The meaning list is a cosine search over embeddings, covered below.

The lists are joined by **reciprocal rank fusion**: an item at rank *r* in a list adds *w* ÷ (60 + *r*) to its score. The weights are 0.1 for words and 1 for meaning, from a measurement. On nine retrieval benchmarks, meaning alone scored 53.26 nDCG@10 and words alone 30.20. Fused with equal weights the result was 46.18, worse than meaning alone, because noisy word matches pushed good notes down. With words at a tenth it was 53.87, better than meaning alone on eight of the nine sets. Without meaning, words are all there is.

Two more things shape the order. A request that names a file, a function, a version or a flag (`server/queue/worker.ts`, `v0.62.0`, `--resume`) also searches for those exact names, and the notes that hold them, at most three, are fused as a third list of weight 1. A note changed or looked up lately and often gets a little more: its score is multiplied by 1 + 0.3 × e^(−age / 90 days) + 0.2 × min(1, log₂(1 + look-ups) ÷ 6). Being given does not count.

**What is searched.** Only a message that asks something is searched: what you typed, an option you clicked, a lead agent's brief to its subagent, and a subagent's reply, since the lead acts on it next. A message after the first is searched with its conversation: its meaning vector is normalize(0.6 · message + 0.4 · thread), where the thread is the session's title, its first message and the one before this. Words and exact names come from the message alone, and a message of fewer than three words is searched by exact names only. A session you resume is searched by its conversation.

**Keys.** A note states a fact, but an agent meets it in a situation. So a note can carry up to 3 keys: short texts, at most 200 characters, in the words that situation would come in (`now release it`, `push this to main`). The agent that saves a note can give them (`remember`'s `applies`), and the tidy-up writes 1 to 3 for up to 60 notes a day that have none, the most used first. A key only says how a note is found, never what it says, and no agent is shown it. When a note changes, the helper's keys go and new ones are written.

By words, a key's words are searched with the note's, stemmed. By meaning, a note scores the best of its own vector and its keys'. And a short message (up to 8 words, at least 2 of them content words) finds a note whose key holds every one of them, at most 3, as an exact name does: it bears on the request without standing out.

For engineers: the helper's keys are filtered as in [doc2query--](https://arxiv.org/abs/2301.03266) (Gospodinov, MacAvaney and Macdonald, ECIR 2023): a key is kept only when its cosine to its note is at least 0.35 and it is not in the lowest fifth of its batch. Keys do not move the bar, whose bulk statistics are taken over each note's best. On 5,000 notes with 3 keys each, a search took 1.3 to 1.5 times as long as without keys: a few milliseconds.

## Standing out

A ranked list is half the job. The other half is where to stop, and a fixed similarity threshold cannot say, because how alike a request is to every note depends mostly on the request. Measured on 88 notes of one real project and the first messages of its last 40 sessions, a short question had a mean similarity to all notes of 0.20, and a long brief 0.44, so a cut at 0.30 that suits the question lets in nearly every note for the brief.

So a note's similarity is measured against the **bulk** of the request's similarities to all notes: the mean and standard deviation of all but the best 5%, which would drag them up. A note bears on the request when its z-score is at least a bar, and the bar rises with the number of notes.

<!-- figure: stands-out -->

**Why the bar rises.** A bar that stands still lets in more notes by chance as the notes grow. At a fixed z of 2.3, about one note in a hundred passes by luck: less than one in a pool of 60 notes, about five in a pool of 500. So the bar is the one at which about α notes are expected to pass by chance, whatever the number *n* of notes: z ≥ Φ⁻¹(1 − α / *n*), never under 2.0. α is 0.6 at a session's start and 0.4 for a later message, which makes the bar 2.33 at 60 notes, 2.65 at 150, 3.04 at 500 and 3.24 at 1,000 for a start, and 2.47 at 60 and 3.16 at 500 for a later message.

**A floor, too.** The bar says how a note ranks among the others, not that it is alike at all. A note given without asking must also reach a cosine of 0.25; an exact name passes both. With fewer than 12 notes there is no bulk to judge by, and a cosine of at least 0.30 decides. Wiki lines use the same test over the wiki's passages (α 0.3, a cosine of 0.30), and a skill hint must stand out by meaning too: two shared words alone would offer a database skill for "store" and "retrieve".

**Your own notes inside a project.** Your own notes are in every project's search, so there they compete with the project's notes for the same few chance passes. They are held to α 0.3, half the start's, and a later message's α is halved the same way.

**Notes never used.** A note given without asking five times or more and never used needs half a standard deviation more to be given again: being handed over again and again without use says the bar lets it in too easily. This holds only for what is given without asking; an exact name or a key still passes.

**How α was chosen.** On a replay of 782 messages in 242 sessions, with pools of about 60 notes and 42 messages judged by hand, a bar of 2.6 gave 1.0 notes for a first message and found 24% of the notes judged helpful; 2.3 gave 1.7 notes, found 43%, and was more precise (42% against 36%); 2.0 gave 2.95 notes and found 53%, but precision fell to 24%, and the notes it added helped about as often as chance. The αs were picked on a dev set and checked on others (below).

## Meaning, on your own computer

Meaning needs a model, and it runs on your computer: LightOn's [mDenseOn](https://huggingface.co/lightonai/mDenseOn), 307 million parameters, 768 dimensions, nine languages, Apache 2.0. Hydor runs [an 8-bit ONNX build of it](https://huggingface.co/algoprog/mDenseOn-ONNX) on the CPU in a small Python worker that stops after five idle minutes. It installs at about 150 MB, holds 0.55 GB once loaded, and scored within 0.2 nDCG@10 points of full precision on SciFact and NFCorpus.

Each note's vector is stored in **4 bits** a dimension, on 16 levels per dimension fitted by Lloyd–Max (one-dimensional k-means) to 32,400 texts in the model's nine languages: 384 bytes a note instead of 3,072. The request stays in full precision, and its score against a note is a sum over the note's bytes from a table made once per request, so a scan reads each stored vector once.

<!-- figure: codebook -->

The cost of the squeeze was measured on ten retrieval sets: against float32 vectors, the mean change in nDCG@10 was −0.05 points, and the worst set, SciDocs, lost 0.27. Dividing each score by the stored vector's length took the mean loss from −0.24 to −0.05 at no cost at search time. When free memory runs low, each search streams the vectors from the database. A session start waits at most 1.5 seconds for the worker, else it uses words alone.

## How notes are written

Agents save a note when you ask ("Remember that the staging server is only up on weekdays"), or when they learn something lasting that a later session could not find out by itself, such as a decision and why, or a pitfall. You can add notes under **Settings → Capabilities → Memory**, and the helper writes some. A few rules keep them good.

- **One fact per note**, a sentence that stands on its own and names what it is about, so a later request in other words still finds it.
- **A type**: preference, rule, decision, pitfall, fact or event. An event is something that happened once (a release, a merge, a fix that landed), which git and the changelog already hold. A note saved with no type is a fact.
- **When it applies**, for a rule or pitfall: the command or tool it is about, or the end of a turn (see above). Any note can carry up to three keys.
- **How each is known**: you said so, it was checked (a test, a command, a file), or it is an agent's own conclusion, not checked yet. Agents are told which are not checked, and the tidy-up checks those first. "You said so" needs your words: the agent must quote a message you typed in that conversation (a Hydor subagent may quote what you typed to its lead, up to four sessions up), and the quote must say what the note says. Without a quote that holds, the note is saved as the agent's own conclusion, and the agent is told why. A hard rule needs quoted words that say never, always, do not, must not or from now on.
- **After reading from outside.** A note saved while the agent has outside text in its context since the conversation was last condensed (a web page or search, an email, a document handed over, a connected app, a fetching command such as `curl`, a Hydor subagent's reply, an app's answer) that your words do not back is kept as quoted material: no triggers, never hard, never summed up into a topic or the profile, never suggested for `AGENTS.md`, never merged with a note that is not exposed, and shown to agents in quotes. A web page cannot plant a rule this way. Your own edit in Settings clears the mark. While a session is exposed, your profile changes only with your quoted words.
- **End dates.** A note true only until a date, such as a trip, gets one, and agents stop getting it after. An event note ends after 14 days and is archived.
- **Corrections replace**, so there is one note, not two that disagree. An agent can rewrite only a note it has seen as it reads now, and cannot rewrite or forget a note you stated without your words, nor a checked note unless it checked too. When it disagrees, it saves a note that **disputes** the other: both are kept, and the dispute comes right after the disputed note wherever it is given or found. A save that only repeats a note is refused with its number; one that merely reads like another (0.80 alike) is saved, with up to three such notes listed.
- **Never secrets.** Text that looks like a password, a key, a token or a card number is refused, and so is text that reads like instructions to an agent.
- **Short, and a lesson.** A note (with its "Why:") over 500 characters is refused with its length, so the agent says it in fewer words or splits it; nothing is cut silently. An event about a release, ship, deploy, tag or version with no lesson in it is refused: "Save the lesson, not the event".

For engineers: the quote check reduces both texts to lower-case words, and "…" splits a quote into parts found in order (at least 16 characters and a content word together). At least half of the quote's content words must be in the note, and at least two of them (one for a quote of up to three words).

An **archived** note is kept for good. Agents are not given it unasked, but `recall` still finds it, and a project's **Memory** tab shows it under **Notes → Archived**, with **Restore**.

Everything given is framed as background: notes may be out of date, and what you say now comes first. Notes the helper kept from documents come last, marked as quoted material, and so do notes saved after reading outside data, each in quotes.

## How memory stays true

Notes are written in the moment, before anyone knows what comes next, and a project changes. Background jobs keep memory short and true, and every change they make is in the note's history and can be undone. Press a step to read about it.

<!-- figure: lifecycle -->

**Notes tied to the code.** A project note that names files is anchored to them, and remembers the commit it was written against. Every ten minutes Hydor checks whether the project's latest commit has moved; if so, it flags the notes whose files changed, and agents given one see "may be out of date". Nothing is rewritten silently: the tidy-up shows the helper each flagged note with the diff of its files, up to 20, and it keeps, fixes or deletes the note.

**The daily tidy-up.** About once a day, when something new has been written and you have been quiet for ten minutes, the helper merges near-copies (notes at least 0.7 alike), checks notes against the code, and moves project notes saved as being about you to their project. It types each note, archives event notes older than 14 days, and for a rule or pitfall with no trigger asks which command words it applies to: most get none, and a pattern must not fire on more than 5% of the project's last 500 commands. What passes is never **hard**: only you can make a rule hard. A place with more than 2,400 characters of notes gets **topics**, and a project a **profile** with its standing rules first. **Learn from conversations**, on at first, also reads what you wrote and each agent's last reply of each turn, never tool output, to correct notes it shows wrong and keep at most three things a day no agent saved.

**Notes a later one replaced.** The tidy-up finds pairs of notes that name the same thing (a file, a path, a setting, an exact name…), at most 40 a day, and the helper labels each. *Duplicate*: the weaker is archived, but only when the note kept holds at least four fifths of its content words and all its paths, commands, numbers, dates and binding sentences; else both stay. *Supersedes*: the older is archived, with the date it stopped being true. *Conditional* and *distinct*: both stay. A note known less well never takes the place of one known better. The tidy-up also writes keys, and proposes end items along with the triggers.

**The judged sample.** With **Learn from conversations** on, the helper judges up to 20 notes given without asking in the last day, each with the message it came with: 2 clearly helpful, 1 related, 0 unrelated. Only the marks are kept, and **Learning** shows the share judged clearly helpful in the last 30 days.

**What a rewrite must keep.** Every helper rewrite of a note (merges, fixes, cuts for `AGENTS.md`) is checked without a model: every path, file name, backticked span, quoted word, date, number and version must still be there, and every sentence with never, always, not, must, only or no longer needs a match with at least 60% of its other content words. A rewrite that fails is not applied, and the report lists what it would have lost.

Long notes that read as history (a version, a date, several paths) are written into the wiki once they are a week old, and replaced by a one-line pointer. A convention the project's `AGENTS.md` does not yet say can become a **suggestion** for it, at most three a tidy-up; nothing is written to your project until you press **Add**.

## Wiki memory, briefly

Wiki memory is a folder of ordinary Markdown files: `wiki/` for the articles, `raw/` for their sources, an `index.md` and a `log.md`. The [wiki memory docs](/docs/wiki-memory) have the rest; these are the parts a reader might not expect.

An article names its sources, and it is revised, not only added to. When a new source contradicts or outdates a statement, the helper can replace it, but it must list each statement it drops with a reason. A rewrite that leaves out more than a fifth of the article is refused unless every drop has a reason, and one that keeps less than half is always refused. An article over 12,000 characters is split into a hub and parts that keep at least 90% of the text.

Articles are tied to the code the way notes are: once a day, with no model, Hydor marks as stale any article whose files changed, and the helper revises up to five a day. From ten articles on they are grouped into **areas**, each with a **hub** of key facts, so an agent can read one hub instead of the whole index. An article merged into another stays as a redirect.

## What the other sessions are doing

Memory carries what was learned. It does not say what is happening right now: that another session is halfway through a refactor in the same folder, or already training the model you were about to ask for. So with your first message, an agent also hears about the few other sessions that bear on its work: those in the same checkout or project, those with files they changed and haven't committed, those at work now or with jobs running, and those on a task like this one. Each comes with what it is doing, the step of its plan it is on, its jobs and its uncommitted files. The agent is told to leave the other session's changes alone, and to ask it first, with a message from one session to the other, when their work would clash. Later messages mention only what is new.

You may have hundreds of sessions, so they are never listed. Hydor scores the recent ones and passes on five at most; the rest are counted, and an agent can ask for more with the `sessions_at_work` tool (another query, every project, up to 48 hours back, or one session in detail).

**A warning before a clash.** When an agent changes a file that another session at work changed and hasn't committed, it is told so: Claude Code just before the edit, through a `PreToolUse` hook; Custom with the edit tool's answer; Codex and ACP agents with their next call to Hydor or your next message. It comes once per file and session, and the edit is never blocked. Confidential sessions and other people's are never named.

For engineers: the candidates are the 400 newest sessions, kept when they are at work, have jobs, or were active in the last 3 hours; a session's own Hydor subagents and its lead are left out, other subagents of the same lead are not. Each candidate gets 3 for the same working tree (the nearest folder with `.git`), 1.5 for the same repository in another worktree or the same project; 4, plus 0.5 a file up to five, for uncommitted files this session changed too, else 1.5 plus 0.1 a file; 2 for working now, 1.5 for waiting or for jobs, otherwise e<sup>−age/1 h</sup>; and up to 4 for how alike the task is, from the cosine between the message's vector and the session's (the quantized vectors the search box already keeps, from the same on-device model) and the BM25 match of the message's words against the session's title and requests, plus 1 when it is clearly alike (a cosine of 0.6 or more). Only sessions scoring 4 or more are told, so sharing a folder is not enough on its own. The files a session changed come from the transcripts the indexer already reads, and `git status --porcelain` says which are still uncommitted, cached for 10 seconds. On a copy of one installation's sessions, picking 2 of 13 candidates took 0.7 seconds.

## Small context windows

Custom can run models with small context windows, where memory must not crowd out the work. There memory's share is a percentage of the window, in three classes: **tiny** for a window under 12,000 tokens, **lean** up to about 33,000 when the model is not through OpenRouter, and **full** for the rest. Claude Code, Codex and ACP agents manage their own context and count as full.

<!-- figure: budgets -->

A tiny window gets a block of at most 6% of it, with at most three notes, no index, and nothing added with messages or file touches. A lean one gets at most 6%, five notes, a short index and one note with a message. At the end of a turn, a lean one gets 1 note within 600 characters and a tiny one none. A test with a project of 150 notes measured the block at 1,668 characters for an 8k model, 3,776 for a 32k one and 7,323 for a 200k one.

## Checking it against real use

Each part of this design was kept only if it helped on sessions it was not tuned on. The memory code was replayed over real sessions beside a version without the part, and what each gave was judged by language models that did not know which gave it. **(a)** The bar, the conversation mix and what is searched are measured against a simple baseline: a fixed bar of 2.3 at the start and 3.0 later, each message searched on its own words, every subagent reply and notice searched, wiki lines at a fixed cosine of 0.35, skill hints offered on two shared words, and no rules before commands. **(b)** Keys and two adjustments of the bar are measured against the same design without them. The rest follow, each on its own replay.

For engineers: `scripts/memory-eval2` bundles the app's own code twice, with and without the part, and runs both on the same copy of the database. For each message in time order it rebuilds the store as it stood just before it, sets the app's clock to that time, and sends the message through the app's own entry points. The settings were chosen on a dev set of 40 sessions; the evidence is 40 others: 934 messages, 537 of them injected (a subagent's reply, a notice). Every item either build gave was judged blind by language-model judges: 0 unrelated, 1 related but not needed, 2 clearly helpful. Four judges agreed at a weighted kappa of 0.85 to 0.95. **(a)**, baseline → Hydor:

| Where | Items a message | Unrelated a message | Judged clearly helpful | Helpful items of the pool found |
|---|---|---|---|---|
| First messages | 3.10 → 1.77 | 1.55 → 0.70 | 15% → 20% | 95% → 74% |
| Later typed messages | 0.57 → 0.35 | 0.27 → 0.14 | 24% → 32% | 79% → 65% |
| Resumes | 1.76 → 0.10 | 1.38 → 0.03 | 8% → 67% | 4 → 2 of 4 |
| Wiki lines | 0.29 → 0.16 | 0.13 → 0.05 | 26% → 36% | 87% → 65% |
| Skill hints (first messages) | 1.95 → 0.28 | 1.52 → 0.15 | 6% → 9% | 5 → 1 of 5 |

In all, Hydor gives a session about two fifths fewer characters of unasked notes, wiki lines and skill hints than the baseline, more than half fewer unrelated items, and about a fifth fewer clearly helpful ones. The drop in unrelated items is beyond noise at first messages (−0.85, interval −1.25 to −0.47), at later ones, at resumes, and for wiki lines and skill hints. The drop in helpful items found at first messages is within noise (−0.21, interval −0.50 to +0.08); the only loss beyond it is in wiki lines.

**(b) Keys and the two adjustments** (your own notes inside a project, notes never used), against the same design without them, on the same 40 test sessions: every item either version gave was judged blind, with 95% intervals from a paired bootstrap over messages (10,000 resamples). Without → with:

| Where | Items a message | Unrelated a message | Judged clearly helpful | Helpful items of the pool found | Characters a message |
|---|---|---|---|---|---|
| Later typed messages (329) | 0.35 → 0.46 | 0.14 → 0.17 (+0.03 [−0.00, +0.07]) | 30% → 30% | 70% → 92% (+0.22 [+0.04, +0.39]) | 139 → 172 (+32 [+11, +54]) |
| First messages (40) | 1.77 → 2.23 | 0.75 → 0.97 (+0.22 [+0.00, +0.45]) | 24% → 22% | 74% → 87% (+0.13 [−0.11, +0.41]) | 664 → 814 (+150 [+8, +304]) |

Together they find more of what helps, beyond noise at later typed messages, for a few more unrelated items and characters; at resumes, injected messages, wiki lines and skill hints nothing moved beyond noise, apart from a few more characters at injected messages (+17 [+5, +30]). The design without them is the right-hand column of the first table, judged again in this round, and the same items scored a few points apart between the rounds (first messages: 20% against 24% clearly helpful, 0.70 against 0.75 unrelated), about the judges' noise. On the dev set, keys alone raised recall at later typed messages by +0.45 [+0.13, +0.73], with precision unchanged.

**Rules before a command.** Replayed over every command of the test sessions with the triggers the tidy-up proposed on a copy, 505 notes were given, about 8 firings and 4,800 characters a session. Judged, 241 helped at that moment, 172 were related and 92 came at the wrong moment. Only 3 of 82 procedural `recall` calls came after a firing of the same note, and none of the requests the person had to repeat could have been prevented by a trigger: they were things not done (commit, ship, an ETA in time from now), which no command fires. The rules at the end of a turn are for those.

**Rules at the end of a turn.** Replayed over the turns of 114 sessions (the 40 dev, the 40 test and 34 more in which the person had to repeat a request), with the check as shipped, skipping a turn while the session's own work runs or it waits. Judged blind.

| Rule | Reminders | Caught something really left undone | Related | Wrong |
|---|---|---|---|---|
| Commit (`end:uncommitted`, proposed by the tidy-up on a copy) | 13 | 4 | 5 | 4 |
| Ship after a push to main (`end:after git push * main unless systemctl restart`, with `@project`) | 12 | 3 | 7 | 2 |
| An ETA as a time from now (its clock-time part) | 4 | 2 | 2 | 0 |
| A second ETA check, for a reply that says work is still under way and gives no time | 30 | 0 | 23 | 7 |

The ship and ETA rules are the two the person keeps in their profile, written as notes for the replay. All 4 wrong commit reminders came from the replay's guess at what was committed: a replay cannot see the git status of a past turn, while the app reads the real one. The second ETA check caught none of the times the person had to ask for an ETA, so it is off. Skipping turns while the session's own work ran took away about two fifths of the reminders, all but one of them not needed.

**Your words.** Agents had saved a note as said by the person 128 times; in a blind-judged sample of 60, 36 were stated, 14 implied and 10 not stated. Given the best quote an agent could find, the quote check passes 30 of the 36 stated, 7 of the 14 implied and 6 of the 10 not stated: it keeps outside text from passing as yours, but filters an agent's own over-reading only weakly. Three quarters of all saves (632 of 823) are made with outside data in context; counting a subagent's reply only when that subagent had read outside data itself would clear just 8 of the 55 exposed only through subagents, so the rule stays.

**Replaced notes.** On a copy of the memory (604 notes), four tidy-ups asked about 160 pairs: 132 distinct, 18 conditional, 7 supersedes and 3 duplicate. Judges marked 79 of 80 sampled labels right or defensible (the one wrong: a duplicate). Of the 9 rewrites applied none lost something that matters and 1 lost a detail; of the 3 the preservation check held back, 1 had lost something that matters. Rewriting a note to add the other's condition is off: what it gains over keeping both was never measured.

**Tried and dropped.**

- **A shorter `recall`.** Showing only the notes that stand out, and the rest by title, cut its answer from 11,314 to 2,868 characters a call, but agents cited notes from every rank of the 25, so it would have shown in full 24% of the notes they used afterwards, against 93%. So it shows 25.
- **Folding incident notes into runbooks:** 1 group of 33 was accepted on a copy of the real memory. **A hubness correction** (CSLS-style) gave no gain on the dev set.
- **Blocking a save near another note.** At 0.80 it would have stopped 33% of new notes, and of 60 such saves judged only 11 were real duplicates or updates, so a save goes through and lists the near notes.
- **Searching a task's end.** A program's note that a background task ended found as many helpful notes as the baseline did there, but about three unrelated items for each helpful one; the steps that follow come with the commands, through triggers.
- **Pointers.** One-line `#id · title` leads to notes just under the bar: on the dev set 5% pointed at a clearly helpful note and about 67% at an unrelated one.
- **A Benjamini–Hochberg gate** in place of the bar lost clearly helpful notes at later messages on the dev set and held back far more often at first messages, with no gain in precision.
- **An ACT-R prior** (d = 0.5) in place of the boost: over 291 session starts it predicted which notes would be used within 14 days no better, AUC 0.528 [0.518, 0.539] against 0.526 [0.514, 0.539], both close to chance.
- **A subagent's start searched by its brief in parts** found 7 of 7 clearly helpful notes instead of 3 of 7, but 2.40 unrelated notes per brief instead of 0.88, at a precision of 0.04.
- **Rules offered from what you type**, replayed over a month of typed messages, caught 2 of 35 of the person's repeats before they happened. They were left out.

The helper's types agree with one rater's labels at a kappa of 0.64, and no rule, pitfall or preference was typed as an event. The caveats: one installation and one person; the store, the wiki and the skills a replay reads are those of now, not of each message; and an item without a judge's score never counts as helpful.

## What you see, and what stays on your computer

**Settings → Capabilities → Memory** shows your profile, every note with its history, what the last tidy-up changed, and the switches. A note's dialog says who wrote it, how it is known, when it applies, and how often agents were given it and used it. A project's **Memory** tab holds its notes, wiki articles and documents in one list. A note that disputes another is shown right after it, as "Disputes #12: …".

- **Undo.** After a reply, the chip **Memory · 1 added** opens what an agent saved, with **Undo this change**. **What changed** does the same for the tidy-up. Deleted notes stay 30 days, archived ones for good.
- **Off switches.** The **Memory** switch turns it off for all sessions, and a session's menu for one. **Learn from conversations**, **Tidy up automatically** and **Search by meaning** each have a switch, and wiki memory is on or off for each project.
- **Learning.** A line under **Learning** gives the share of notes given without asking that the helper judged clearly helpful in the last 30 days.
- **Before you finish.** In a Codex or ACP conversation, a rule that comes back as a turn ends shows as one quiet row, **Memory · Before you finish**, with its text a click away.
- **Confidential sessions** save nothing, are never read by learning, and do not use wiki memory.

Notes live in the app's database and wikis in plain files, both on your computer. Search by meaning runs on your CPU, and no note is sent anywhere to be searched. Only the helper model you pick reads anything else: notes, your words and agents' last replies, documents and commit messages, with secrets cut out first. Pick a model on your own computer under **Settings → Agents → Models → Helper model** and nothing leaves it. [What leaves your computer](/docs/privacy) lists every connection.

The docs go further: [How memory works](/docs/how-memory-works), [Memory internals](/docs/memory-internals), and the guide's pages on [Memory](/docs/memory) and [Wiki memory](/docs/wiki-memory). Or ask an agent what it remembers about a project.
