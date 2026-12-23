---
title: How Hydor remembers: one memory for every agent
description: How Hydor finds the few notes worth giving an agent, hands them over at the right moment and keeps them true, with what we measured by replaying real sessions.
date: 2026-10-31
tags: Memory, Under the hood
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Small glowing cards float on dark water, each joined by a thread of light to one bright point at the centre, where ripples spread outward.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Tell an agent that the staging server is switched off at weekends, and it remembers all afternoon. Open a new session tomorrow and it asks again. Switch from Claude Code to Codex and you explain it a third time. You have become the memory that carries facts from one agent to the next.

The obvious fix is a file of notes that every agent reads at the start. It works until the file grows. After a few months a project has hundreds of notes, almost none of them about the task at hand, and every session pays to read them all.

So saving a note is the easy part. What matters comes after: finding the one note among hundreds that bears on a request, handing it over before the mistake and not after it, and noticing when it is no longer true. This post follows the staging note through all three.

You can operate every figure. Where a figure searches, it uses 88 notes we made up for an example web shop, scored by the same model and the same code that run in the app.

## One memory, every agent

In [Hydor](/), Claude Code, Codex, Custom (Hydor's own agent, for any model) and agents that speak ACP, such as Gemini CLI, share one set of notes. Claude Code's and Codex's own memories are switched off in these sessions, so there is a single place to read, correct or undo what your agents know.

Each note belongs to you, to a project or to one session. That decides who receives it.

<!-- figure: shared -->

Notes are the smallest of three layers:

- **Notes** hold one fact each, in a sentence or two, such as the command that runs the tests. Agents are given the ones that matter without asking.
- **Wiki articles** are longer and linked, such as how the search code fits together. Agents are given a line about an article that fits, and open it if they need it.
- **Documents** are your original files. Agents search and cite them, but only when they ask.

A small model of your choice, the **helper model**, keeps the layers filled. It reads new documents, finished conversations and commit messages, and writes down what is worth keeping. The rest of this post is mostly about notes, because they are the layer that has to speak without being asked.

<details class="more">
<summary>How a note is stored</summary>

A note is a row in SQLite: who it applies to (you, a project or a session), its text of up to 500 characters, where it came from, when it expires, and how often agents were given it and used it. A project is the folder a session works in, or the root of its Git repository if it has one.

Another project's notes turn up only when an agent searches for them, with one exception. When a session runs a command in another project's folder (`cd ../other && npm test`), it gets the rules for what it runs there. The first time it runs a command or edits a file there, it is given that project's profile and up to 3 rules you stated about it, within 800 characters. A project that keeps its memory to itself gives nothing.

You pick the helper model in **Settings → Agents → Models → Helper model**.

</details>

## The right moment

A good note at the wrong moment is noise. "Never commit a `.env` file" does nothing for an agent that is reading the code, and everything for one about to run `git commit`. So an agent starts with little, and memory speaks up again only when something new bears on the work. Step through a session to see what is added, and when.

<!-- figure: session -->

Most messages add nothing at all. When one does, the limit is three notes and 1,500 characters. A file or a command can bring in two notes and 800 characters. Whatever isn't given stays in an index of short titles, so an agent knows what it can look up.

Everything arrives framed as background: it may be out of date, and what you say now comes first.

<details class="more">
<summary>How notes reach each agent, and what the prompt cache has to do with it</summary>

Much of the delivery is shaped by the provider's prompt cache. Claude Code and Codex get the explanation, the profiles and the index in their instructions, which stay the same for every session of a project until its notes change, so the provider can reuse what it kept. The notes that bear on your first message come ahead of it in a `<system-reminder>`, with up to three wiki lines and three skills that fit.

The index is ordered by how much each note was used, in steps that double, then by latest change. It therefore reads the same from one session to the next, and the cache holds. What does not fit is counted by area.

For files, Claude Code has a `PostToolUse` hook, while Codex and ACP agents get the notes with your next message. Custom reads memory itself, as a block it keeps until it condenses its conversation.

</details>

## Finding the note

Someone asks: "Can the client look at the new checkout this Saturday?" The note they need says the staging server is off at weekends. The two share no word worth searching for, so a keyword search doesn't return it at all. An embedding model places Saturday close to weekends, and ranks the note second of 88.

Meaning has a weakness of its own. Names carry little of it: one file path or version number looks much like the next. So Hydor runs up to three searches at once, by meaning, by words and by exact name, and merges the rankings.

<!-- figure: find -->

A keyword score and a cosine are not on the same scale, so Hydor merges ranks instead of scores. With **reciprocal rank fusion**, a note at rank r of a list earns w ÷ (60 + r) points from it.

How much should words count? On nine retrieval benchmarks, meaning alone scored 53.26 nDCG@10 and words alone 30.20. Weighting them equally gave 46.18, worse than meaning alone, because chance word matches pushed good notes down. At a tenth of the weight, words helped: 53.87, better than meaning alone on eight of the nine sets. Drag the weight in the figure and you can watch the noise come in.

**Later messages are short on meaning.** "Now do the same for refunds" says little by itself, so a message after the first is searched together with its conversation: 60% the message, 40% the session's title, its first message and the one before.

**Some notes apply in words they don't contain.** A rule about releases should turn up when you type "now ship it". A note can carry up to three such phrases, its **keys**, written by the agent that saved it or by the daily tidy-up. They help a search find the note, and agents never see them.

<details class="more">
<summary>Words, names, recency and keys in detail</summary>

**Words.** Hydor sends up to 32 words to SQLite's [FTS5](https://www.sqlite.org/fts5.html) and ranks the results with BM25. Any word can match, and rare words weigh most. Longer words also match by prefix, so `deploy` finds `deployment`. Without search by meaning, Hydor uses words alone.

**Exact names.** A request that names a file, a function, a version or a flag (`server/queue/worker.ts`, `v0.62.0`, `--resume`) also searches for those names. The notes that hold them, at most three, are fused as a third list of weight 1.

**Recency and use.** A note changed or looked up lately and often gets a little more: its score is multiplied by 1 + 0.3 × e^(−age / 90 days) + 0.2 × min(1, log₂(1 + look-ups) ÷ 6). Being given does not count as use.

**What is searched.** Only a message that asks something: what you typed, an option you clicked, a lead agent's brief to its subagent, and a subagent's reply, since the lead acts on it next. The meaning vector of a later message is normalize(0.6 · message + 0.4 · thread). Words and exact names come from the message alone, and a message of fewer than three words is searched by exact names only. A session you resume is searched by its conversation.

**Keys.** Each key has at most 200 characters. Agents supply them through `remember`'s `applies` field. The daily tidy-up adds 1 to 3 to as many as 60 notes without them, starting with the most used, and editing a note regenerates the helper's keys. By words, a key is searched with its note, stemmed. By meaning, a note scores the best of its own vector and its keys'. A short message (up to 8 words, at least 2 of them content words) also finds a note whose key holds every one of them, at most 3, as an exact name does.

The helper's keys are filtered as in [doc2query--](https://arxiv.org/abs/2301.03266) (Gospodinov, MacAvaney and Macdonald, ECIR 2023): a key is kept only when its cosine to its note is at least 0.35 and it is not in the lowest fifth of its batch. On 5,000 notes with 3 keys each, a search took 1.3 to 1.5 times as long as without keys, which is a few milliseconds.

</details>

## Knowing when to say nothing

A search always returns something. Ask an 88-note project "What should I cook tonight?" and one of the notes still comes first. Ranking is half the job. The other half is deciding where to stop.

A fixed cutoff doesn't work, because the scale moves with the request. In the example project, a similarity of 0.30 lets in 2 notes for one short request and 52 for a long brief. A real project behaves the same way: across the first messages of 40 sessions, its 88 notes had a mean similarity of 0.20 to a short question and 0.44 to a long brief.

So Hydor asks how far a note stands out from the others for this request. It takes the mean and the standard deviation of all the scores, leaving out the top 5% so that good matches don't raise the bar against themselves. A note must then sit enough standard deviations above that mean.

<!-- figure: stand-out -->

### The bar rises with the number of notes

How many deviations are enough? Among many unrelated notes, a few score high by luck. At a fixed bar of 2.3, about one in a hundred passes that way: less than one note out of 60, about five out of 500. A memory that works in its first month would drown its agents in its second year.

Hydor fixes the number of lucky notes instead, and lets the bar follow. To let about α notes through by chance out of n, the bar is z ≥ Φ⁻¹(1 − α / n), and never under 2.0. At the start of a session α is 0.6. For later messages it is 0.4, because an interruption in the middle of the work has to be worth more.

<!-- figure: chance -->

Standing out is not enough when every note is beside the point, since the best of a bad lot still stands out. A note given without asking must also reach a cosine of 0.25. The dinner question shows the limit of both tests: three notes that have nothing to do with food pass at 0.29 to 0.32. An agent can ignore them, but they still take up its attention.

How strict to be is a trade. We replayed 782 messages from 242 sessions, with pools of about 60 notes and 42 messages judged by hand:

| Bar | Notes for a first message | Helpful notes found | Given notes that helped |
|---|---|---|---|
| 2.6 | 1.0 | 24% | 36% |
| 2.3 | 1.7 | 43% | 42% |
| 2.0 | 2.95 | 53% | 24% |

Below 2.3, the extra notes helped about as often as chance. That is where the 0.6 comes from: with 60 notes it puts the bar at 2.33.

<details class="more">
<summary>Small memories, your own notes, and notes nobody uses</summary>

**The bar by size.** At the start of a session it is 2.33 for 60 notes, 2.65 for 150, 3.04 for 500 and 3.24 for 1,000. For a later message it is 2.47 for 60 notes and 3.16 for 500. An exact name passes both the bar and the floor.

**Fewer than 12 notes.** There is no bulk to judge by, so a cosine of at least 0.30 decides.

**Your own notes inside a project.** They are in every project's search, so they compete with the project's notes for the same few chance passes. They are held to α 0.3, half the start's, and a later message's α is halved the same way.

**Notes never used.** A note given without asking five times or more and never used needs half a standard deviation more to be given again. An exact name or a key still passes.

**Wiki lines and skills.** Wiki lines use the same test over the wiki's passages (α 0.3, a cosine of 0.30). A skill hint must stand out by meaning too: two shared words alone would offer a database skill for "store" and "retrieve".

</details>

## A rule, just before the mistake

Some notes matter in one second of a session. A rule can therefore name the command it is for, as words in order: `git commit`, or `npm run deploy`. Just before a matching command runs, the agent gets the rule.

A rule that you stated as never or always can be **hard**. It refuses the first matching command in a session and gives its own text as the reason. A second try goes through, because the agent, or you, may know better. Try some commands:

<!-- figure: rules -->

No model is involved. Hydor splits the command as a shell would and compares words, so the answer takes milliseconds.

### And before the agent stops

Other rules are about what an agent leaves undone, and no command announces that. Finishing without a commit. Pushing to main without restarting the service. Promising a result "by 14:30" when you asked for a time from now. Hydor checks these as a turn ends, against what the agent actually did.

<!-- figure: finish -->

When all is well, nothing is said. Otherwise the rule comes back once, with what is still open, and the agent either finishes the job or says in one line why it stops there.

<details class="more">
<summary>Patterns, limits and how each agent is told</summary>

**Before a command.** A rule or pitfall note can have up to four patterns: a command's words in order, `tool:` and a tool's name, and optionally `@project` for the project's own folder. A pattern word matches a command word that is equal to it, or starts with it followed by one of `/ . = :`, so `npm run build` fires on `npm run build:web`. A quoted string is one word, so `echo "git commit"` fires nothing. At most two notes and 800 characters come before a call, each once in a session, and the hook gives up after four seconds. Codex and ACP agents get the note with the next message, after the command ran.

**Before stopping.** These rules carry an end item in `when`: `end:uncommitted`, `end:eta` or `end:after <act> [unless <act>]`, where an act is command words, `tool:<name>` or `edit:<glob>`, as in `end:after git push * main unless systemctl restart`. The tidy-up can propose them. A rule with only an end item cannot be hard.

**What is checked.** `git status --porcelain`, limited to the files the agent edited that turn and run with `--no-optional-locks`, so it writes nothing. A git that does not answer counts as clean. The final reply is searched for a clock time in a sentence about the future ("will", "by", "until", "ETA"…) with no time from now; code and log timestamps are set aside, so "committed at 14:30" is not a promise. For `after`, Hydor looks for a last act with no `unless` act at or after it. The whole check must answer within 4.5 seconds, or the reminder waits for the next end.

**How it is told.** At most 3 notes and 1,200 characters, once a turn, ending "If the work is not finished, the user asked otherwise, or you are waiting for them, say so in one line and stop." Claude Code is held back from stopping once, through a `Stop` hook. Custom is told and goes on. Codex and ACP agents get a message right after the turn, shown as one quiet row, **Memory · Before you finish**.

**When it stays quiet.** While the session's own work runs or it waits for you, after a turn you stopped, in a Hydor subagent, in a confidential session, or with memory off.

</details>

## What gets in

Agents save a note when you ask, or when they learn something a later session couldn't find out by itself: a decision and its reason, or a pitfall. You can write notes too, and the helper adds some from finished conversations.

The same agents read web pages, emails and other people's files. A memory that every agent trusts is a good place to plant an instruction, so every note passes a series of checks before it is saved. Send some through:

<!-- figure: gate -->

Two of the checks do most of the work.

**"The user said so" needs a quote.** An agent that claims you stated something must quote words you typed in that conversation, and the quote must say what the note says. Without one, the note is saved as the agent's own conclusion, and other agents are told it is unchecked. Only quoted words that say never, always, do not, must not or from now on can make a rule hard.

**Outside text leaves a mark.** Once an agent has read something from outside, any note your own words don't back is saved as quoted material. Agents see it in quotes. It can't be tied to a command, can't be hard, and is never merged with a note you stand behind. A web page can end up in a note, but it can't write a rule.

<details class="more">
<summary>All the rules for a note</summary>

- **One fact per note**, a sentence that stands on its own and names what it is about, so a later request in other words still finds it. With its "Why:", at most 500 characters. A longer one is refused with its length, and nothing is cut silently.
- **A type**: preference, rule, decision, pitfall, fact or event. An event happened once (a release, a merge, a fix that landed), and git and the changelog already hold it. One with no lesson in it is refused: "Save the lesson, not the event". Others end after 14 days and are archived. A note saved with no type is a fact.
- **How it is known**: you said so, it was checked (a test, a command, a file), or it is an agent's own conclusion. Agents are told which are not checked, and the tidy-up checks those first.
- **End dates.** A note true only until a date, such as a trip, gets one, and agents stop getting it after.
- **Corrections replace**, so there is one note and not two that disagree. An agent can rewrite only a note it has seen as it reads now. It cannot rewrite or forget a note you stated without your words, nor a checked note unless it checked too. When it disagrees, it saves a note that **disputes** the other: both are kept, and the dispute comes right after the disputed note wherever it is given or found.
- **Repeats.** A save that only repeats a note is refused with its number. One that merely reads like another (0.80 alike) is saved, with up to three such notes listed.
- **Never secrets.** Text that looks like a password, a key, a token or a card number is refused, and so is text that reads like instructions to an agent.

**The quote check** reduces both texts to lower-case words, and "…" splits a quote into parts found in order (at least 16 characters and a content word together). At least half of the quote's content words must be in the note, and at least two of them (one for a quote of up to three words). A Hydor subagent may quote what you typed to its lead, up to four sessions up.

**Outside text** can come from a web page or search, an email, a document handed over, a connected app, a command like `curl` that fetches data, a Hydor subagent's reply or an app's answer, since the conversation was last condensed. Marked notes stay out of topic summaries, the profile and suggestions for `AGENTS.md`, and come last when they are given. While a session is exposed, only your quoted words can change your profile. Editing a note yourself in Settings clears its mark.

</details>

## Keeping it true

A note is right on the day it is written. Then someone decides to leave staging on all week, and the note that used to save you a wasted Saturday starts to cost you one. Wrong notes are worse than missing ones, because agents act on them.

Drag through four months of the example project to see what happens to six of its notes.

<!-- figure: life -->

**Notes are tied to the code.** A project note that names files remembers the commit it was written against. Every ten minutes, Hydor checks whether the project has new commits, and flags the notes whose files changed. Until one is checked, agents that receive it are told it may be out of date.

**A tidy-up runs about once a day**, when you have been quiet for ten minutes. The helper reads each flagged note beside the diff of its files, then keeps, fixes or deletes it. It merges near-copies, moves notes filed in the wrong place, and archives events after two weeks. When two notes name the same thing, it decides whether the later one replaces the earlier.

**A rewrite may not lose anything that matters.** Models like to smooth a sentence and drop the "never". So every rewrite is compared with the original, without a model: each path, name, number and date must survive, and so must each sentence that says never, always, must or only. A rewrite that fails is thrown away.

Every change is in the note's history and can be undone. Archived notes are kept for good: agents aren't given them, but a search still finds them.

<details class="more">
<summary>The tidy-up, step by step</summary>

**Merging and moving.** Near-copies are notes at least 0.7 alike. Notes mistakenly filed as yours move to the project they belong to. The tidy-up shows the helper up to 20 flagged notes with their diffs.

**Replaced notes.** It finds pairs of notes that name the same thing (a file, a path, a setting, an exact name…), at most 40 a day, and the helper labels each. Duplicate: the weaker is archived, but only when the note kept holds at least four fifths of its content words and all its paths, commands, numbers, dates and binding sentences. Supersedes: the older is archived, with the date it stopped being true. Conditional and distinct: both stay. A note known less well never takes the place of one known better.

**Triggers.** For rules and pitfalls without any, it looks for command words that fit. Most get none. A pattern must not fire on more than 5% of the project's last 500 commands. Only you can make a rule hard.

**What a rewrite must keep.** Every path, file name, backticked span, quoted word, date, number and version must still be there. Every sentence with never, always, not, must, only or no longer needs a match with at least 60% of its other content words. The report lists what a refused rewrite would have lost.

**Summaries.** A place with more than 2,400 characters of notes gets **topics**, and a project a **profile** with its standing rules first. Long notes that read as history (a version, a date, several paths) are written into the wiki once they are a week old, and replaced by a one-line pointer. A convention the project's `AGENTS.md` does not yet say can become a **suggestion** for it, at most three a tidy-up, and nothing is written to your project until you press **Add**.

**Learning from conversations**, on by default, reads what you wrote and each agent's last reply in each turn, never tool output. It corrects notes the conversation shows are wrong, and keeps at most three things a day that no agent saved.

**The judged sample.** The helper also judges up to 20 notes given without asking in the last day, each with the message it came with: 2 clearly helpful, 1 related, 0 unrelated. Only the marks are kept, and **Learning** in Settings shows the share judged clearly helpful in the last 30 days.

</details>

### Articles are held to the same standard

Wiki memory is a folder of ordinary Markdown files: `wiki/` for the articles, `raw/` for their sources, an `index.md` and a `log.md`. Once a day, with no model, Hydor marks as stale any article whose files changed, and the helper revises up to five.

A revision can replace what a newer source contradicts, but it must list each statement it drops, with a reason. One that leaves out more than a fifth of the article without giving reasons is refused, and one that keeps less than half always is. The [wiki memory docs](/docs/wiki-memory) have the rest.

<details class="more">
<summary>Splitting, areas and redirects</summary>

An article over 12,000 characters is split into a hub and parts that keep at least 90% of the text. From ten articles on, they are grouped into **areas**, each with a **hub** of key facts, so an agent can read one hub instead of the whole index. An article merged into another stays as a redirect.

</details>

## Meaning, on your own computer

Search by meaning needs a model, and Hydor runs it on your computer, on the CPU: LightOn's [mDenseOn](https://huggingface.co/lightonai/mDenseOn), with 307 million parameters, 768 dimensions and nine languages. No note is sent anywhere to be searched.

Each note becomes 768 numbers. Stored as usual, they take 3,072 bytes, far more than the note's own text. Hydor keeps 4 bits for each number, one of 16 levels fitted to its dimension, and a note's vector fits in 384 bytes.

<!-- figure: bits -->

Rounding this hard costs almost nothing. On ten retrieval sets, nDCG@10 changed by −0.05 points on average against full precision, and by −0.27 on the worst of them.

<details class="more">
<summary>The model, the levels and the scoring</summary>

Hydor runs [an 8-bit ONNX build](https://huggingface.co/algoprog/mDenseOn-ONNX) of the model in a small Python worker that stops after five idle minutes. The download is about 340 MB, its Python environment takes about 150 MB more, and it holds 0.55 GB of memory once loaded. It scored within 0.2 nDCG@10 points of full precision on SciFact and NFCorpus.

The 16 levels per dimension were fitted with Lloyd–Max (one-dimensional k-means) on 32,400 texts in the model's nine languages. The request stays in full precision. Hydor builds a lookup table once per request, then scores each vector in one pass by summing the entries for its bytes. Dividing each score by the stored vector's length took the mean loss from −0.24 to −0.05 at no cost at search time. The worst set was SciDocs.

When free memory runs low, each search streams the vectors from the database. A session start waits at most 1.5 seconds for the worker, else it uses words alone.

</details>

### Small models get less

Custom can run models with small context windows, where a generous memory would crowd out the work. There, memory gets a share of the window, not a fixed size.

<!-- figure: window -->

<details class="more">
<summary>The three classes</summary>

A window under 12,000 tokens is **tiny**. Up to about 33,000 it is **lean**, when the model is not through OpenRouter. The rest are **full**, as are Claude Code, Codex and ACP agents, which manage their own context.

A tiny window gets a block of at most 6% of it, with at most three notes, no index, and nothing added with messages or file touches. A lean one gets at most 6%, five notes, a short index and one note with a message. At the end of a turn, a lean one gets 1 note within 600 characters and a tiny one none. A test with a project of 150 notes measured the block at 1,668 characters for an 8k model, 3,776 for a 32k one and 7,323 for a 200k one.

</details>

## What the other sessions are doing

Memory holds what was learned. It can't tell an agent that another session is halfway through a refactor in the same folder, or already training the model you were about to ask for.

So with your first message, an agent also hears about the sessions whose work may touch its own: their task, the step they are on, their jobs and their uncommitted files. It is told to leave their changes alone, and to message them first if the work would clash. Hundreds of sessions may exist, so each recent one is scored and five at most are mentioned. Change a session below to see when it is worth a mention.

<!-- figure: sessions -->

There is a last safeguard. When an agent changes a file that another session at work has changed and not committed, it is told so, once per file, and the edit is never blocked.

<details class="more">
<summary>How sessions are chosen, and what the score adds up</summary>

Of the 400 newest sessions, Hydor considers those at work, running jobs or active in the last 3 hours. It skips the session's own Hydor subagents and its lead, but includes other subagents of the same lead. Later messages mention only what is new. Confidential sessions and other people's are never named. An agent can ask for more with the `sessions_at_work` tool: another query, every project, up to 48 hours back, or one session in detail.

- **Place.** The same working tree (the nearest folder with `.git`) scores 3. The same repository in another worktree, or the same project, scores 1.5.
- **Files.** Uncommitted files score 4 plus 0.5 a file up to five if this session changed them too, otherwise 1.5 plus 0.1 a file up to ten.
- **Activity.** 2 for a session at work, 1.5 for one waiting for you, otherwise e<sup>−age / 1 h</sup>. Running jobs add 1.5.
- **Task.** Up to 4, from the cosine between the message and the session and the BM25 match of the message's words against the session's title and requests. A cosine of 0.6 or more adds 1.

Only sessions scoring 4 or more are mentioned, so sharing a folder alone isn't enough. The vectors are the ones the search box already keeps, from the same model on your computer. On a copy of one installation's sessions, picking 2 of 13 candidates took 0.7 seconds.

The indexer gets the files each session changed from the transcripts it already reads. `git status --porcelain` shows which are uncommitted, and Hydor caches the result for 10 seconds. Claude Code hears of a clash just before the edit, through a `PreToolUse` hook, Custom with the edit tool's answer, and Codex and ACP agents with their next call to Hydor or your next message.

</details>

## Does it help?

Each part of the design had to help on sessions it wasn't tuned on. We rebuilt the notes as they stood just before each message of real sessions, set the clock to that moment, and ran the message through two builds of Hydor. Language models then judged every item either build gave, without knowing which one gave it: unrelated, related, or clearly helpful. We tuned on 40 sessions and tested on 40 others, with 934 messages.

The first comparison is with a simple baseline: a fixed bar, with each message searched on its own words. The second adds keys and the two adjustments for your own notes and for notes nobody uses.

<!-- figure: results -->

**Hydor says less, and more of it is right.** Against the baseline, it gives less than half as many unrelated items in a session, and about two fifths fewer characters.

**Silence has a price.** It also gives about a fifth fewer clearly helpful items. For notes, that drop is within the noise of the test. For wiki lines it is not.

**Keys buy most of it back.** At later messages, the share of helpful notes found rises from 70% to 92%, for 32 more characters a message and an increase in unrelated notes that stays within the noise.

<details class="more">
<summary>The tables, with intervals</summary>

The baseline fixes the bar at 2.3 at the start and 3.0 later. It searches each message on its own words, including every subagent reply and notice. It uses a fixed cosine of 0.35 for wiki lines, offers skill hints on two shared words and gives no rules before commands. Of the 934 test messages, 537 came from the system, including notices and subagent replies. Four judges agreed at a weighted kappa of 0.85 to 0.95. In each cell, the baseline comes first, then Hydor without keys.

| Where | Items a message | Unrelated a message | Judged clearly helpful | Helpful items of the pool found |
|---|---|---|---|---|
| First messages | 3.10 → 1.77 | 1.55 → 0.70 | 15% → 20% | 95% → 74% |
| Later typed messages | 0.57 → 0.35 | 0.27 → 0.14 | 24% → 32% | 79% → 65% |
| Resumes | 1.76 → 0.10 | 1.38 → 0.03 | 8% → 67% | 4 → 2 of 4 |
| Wiki lines | 0.29 → 0.16 | 0.13 → 0.05 | 26% → 36% | 87% → 65% |
| Skill hints (first messages) | 1.95 → 0.28 | 1.52 → 0.15 | 6% → 9% | 5 → 1 of 5 |

The drop in unrelated items is beyond noise in every row (first messages: −0.85, interval −1.25 to −0.47). For helpful items, the drop at first messages is within noise (−0.21, interval −0.50 to +0.08). Only wiki lines show a loss beyond noise.

Keys and the two adjustments, without → with, on the same 40 test sessions, with 95% intervals from a paired bootstrap over messages (10,000 resamples):

| Where | Items a message | Unrelated a message | Judged clearly helpful | Helpful items of the pool found | Characters a message |
|---|---|---|---|---|---|
| Later typed messages (329) | 0.35 → 0.46 | 0.14 → 0.17 (+0.03 [−0.00, +0.07]) | 30% → 30% | 70% → 92% (+0.22 [+0.04, +0.39]) | 139 → 172 (+32 [+11, +54]) |
| First messages (40) | 1.77 → 2.23 | 0.75 → 0.97 (+0.22 [+0.00, +0.45]) | 24% → 22% | 74% → 87% (+0.13 [−0.11, +0.41]) | 664 → 814 (+150 [+8, +304]) |

For resumes, injected messages, wiki lines and skill hints, the only change beyond noise is a few more characters on injected messages (+17 [+5, +30]). The design without keys is the one on the right in the first table, judged again. The same items scored a few points apart (first messages: 20% against 24% clearly helpful, 0.70 against 0.75 unrelated), about the judges' noise. On the dev set, keys alone raised recall at later typed messages by +0.45 [+0.13, +0.73], with precision unchanged.

</details>

### Rules, replayed

We also replayed every command of the test sessions against the triggers the tidy-up had proposed. They gave 505 notes. Judged one by one, 241 helped at that moment, 172 were related, and 92 came at the wrong time.

One result changed the design. We looked at every request the person had to repeat, and a rule before a command could have prevented none of them. They were all things left undone: a commit, a deploy, an ETA given as a time from now. That is why there are rules for the end of a turn.

Replayed over 114 sessions, the commit and ship rules came back 25 times. Seven of those caught something really left undone, 12 were related and 6 were wrong. All 4 wrong commit reminders came from the replay itself, which has to guess what was committed, while the app reads the real `git status`.

<details class="more">
<summary>End of turn, quotes and replaced notes, measured</summary>

**Rules before a command.** About 8 firings and 4,800 characters a session. Only 3 of 82 procedural `recall` calls came after a firing of the same note.

**Rules at the end of a turn.** The turns of the 40 dev sessions, the 40 test sessions and 34 more in which the person had to repeat a request, skipping a turn while the session's own work runs or it waits. Judged blind.

| Rule | Reminders | Caught something really left undone | Related | Wrong |
|---|---|---|---|---|
| Commit (`end:uncommitted`, proposed by the tidy-up on a copy) | 13 | 4 | 5 | 4 |
| Ship after a push to main (`end:after git push * main unless systemctl restart`, with `@project`) | 12 | 3 | 7 | 2 |
| An ETA as a time from now (its clock-time part) | 4 | 2 | 2 | 0 |
| A second ETA check, for a reply that says work is still under way and gives no time | 30 | 0 | 23 | 7 |

The ship and ETA rules are the two the person keeps in their profile, written as notes for the replay. The second ETA check caught none of the times the person had to ask for an ETA, so it is off. Skipping turns while the session's own work ran took away about two fifths of the reminders, all but one of them not needed.

**Your words.** Agents attributed 128 notes to the user. In a blind review of 60, the user had stated 36, implied 14 and said nothing of the kind in 10. Given the best quote an agent could find, the check accepted 30 of the 36 explicit statements, 7 of the 14 implications and 6 of the 10 unsupported claims. It separates outside material from your words, but often misses an agent that reads too much into them. Outside data was present for three quarters of all saves (632 of 823). Counting subagent replies only when the subagent had itself read outside data would clear just 8 of the 55 cases flagged solely because of subagents, so the rule includes all subagent replies.

**Replaced notes.** On a copy of the memory (604 notes), four tidy-ups asked about 160 pairs: 132 distinct, 18 conditional, 7 supersedes and 3 duplicate. Judges marked 79 of 80 sampled labels right or defensible (the one wrong: a duplicate). Of the 9 rewrites applied, none lost something that matters and 1 lost a detail. Of the 3 the preservation check held back, 1 had lost something that matters. Rewriting a note to add the other's condition is off: what it gains over keeping both was never measured.

**Types.** The helper's classifications agreed with one rater's labels at a kappa of 0.64. It classified no rule, pitfall or preference as an event.

</details>

### Tried and dropped

Plenty of good ideas did not survive the replay.

- **Blocking a save near another note.** It would have stopped a third of all new notes, and of 60 such saves judged, only 11 were real duplicates or updates. So the save goes through, and the near notes are listed.
- **A shorter answer to `recall`.** Showing only the notes that stand out cut it to a quarter of its length, but agents went on to cite notes from every rank. It would have shown 24% of the notes they used, against 93%.
- **Pointers to near misses.** A line for each note just under the bar pointed at a clearly helpful note 5% of the time, and at an unrelated one about 67%.
- **A Benjamini–Hochberg gate** in place of the bar lost clearly helpful notes at later messages and stayed silent far more often at first ones, with no gain in precision.
- **An ACT-R prior** from cognitive science, in place of the simple boost for recent notes, predicted which notes would be used no better than the boost did. Both were close to chance.

<details class="more">
<summary>The numbers, and five more</summary>

- **`recall`.** Its answer went from 11,314 to 2,868 characters a call with the shorter form. It shows 25 notes in full.
- **Blocking a save.** At 0.80 alike, it would have stopped 33% of new notes.
- **ACT-R** (d = 0.5): over 291 session starts, AUC 0.528 [0.518, 0.539] against 0.526 [0.514, 0.539] for use within 14 days.
- **Folding incident notes into runbooks:** 1 of 33 groups was accepted on a copy of the real memory.
- **A hubness correction** (CSLS-style) gave no gain on the dev set.
- **Searching a task's end.** A program's note that a background task ended found as many helpful notes as the baseline did there, but about three unrelated items for each helpful one. The steps that follow come with the commands, through triggers.
- **A subagent's start searched by its brief in parts** found 7 of 7 clearly helpful notes instead of 3 of 7, but 2.40 unrelated notes per brief instead of 0.88, at a precision of 0.04.
- **Rules offered from what you type**, replayed over a month of typed messages, caught 2 of 35 of the person's repeats before they happened.

</details>

These results cover one person on one installation. The replay rebuilds the notes at each message, but uses the wiki and the skills as they were when we ran it. Usage counts are estimates, and an item without a judge's score never counts as helpful.

## What you see, and what stays with you

Memory is yours to read and correct. **Settings → Capabilities → Memory** shows your profile, every note with its history, and what the last tidy-up changed. A project's **Memory** tab holds its notes, wiki articles and documents in one list.

- **Undo.** After a reply, the chip **Memory · 1 added** opens what an agent saved, with **Undo this change**. **What changed** does the same for the tidy-up. Deleted notes stay 30 days, archived ones for good.
- **Why a note is there.** Its dialog says who wrote it, how it is known, when it applies, and how often agents were given it and used it. A note that disputes another is shown right after it.
- **Off switches.** The **Memory** switch turns it off for all sessions, and a session's menu for one. **Learn from conversations**, **Tidy up automatically** and **Search by meaning** each have a switch, and wiki memory is on or off for each project.
- **Confidential sessions** save nothing, are never read by learning, and do not use wiki memory.

Notes live in the app's database and wikis in plain files, both on your computer. Only the helper model you pick reads anything else: notes, your words and agents' last replies, documents and commit messages, with secrets cut out first. Pick a model that runs on your own computer, and nothing leaves it. [What leaves your computer](/docs/privacy) lists every connection.

The docs go further: [How memory works](/docs/how-memory-works), [Memory internals](/docs/memory-internals), and the guide's pages on [Memory](/docs/memory) and [Wiki memory](/docs/wiki-memory). Or ask an agent what it remembers about a project.
