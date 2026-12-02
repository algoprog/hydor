---
title: How Hydor remembers: one memory for every agent
description: Claude Code, Codex and every other agent in Hydor share one memory that you can see and undo. How it is kept, what each agent is given and when, how the right notes are found and when to stop, how memory stays true as your work changes, and what was measured.
date: 2026-10-31
tags: Memory, Under the hood
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Small glowing cards float on dark water, each joined by a thread of light to one bright point at the centre, where ripples spread outward.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Tell an agent that the staging server is only up on weekdays and it will use that all afternoon. Tomorrow, in a new session, it asks again. Switch to another agent and it asks again too, because each agent keeps what it keeps in its own place, if it keeps anything. You end up being the memory that carries facts from one to the next.

This post is about the other way: one memory that every agent shares. Each section starts in plain words, then goes into how it works, for engineers and anyone who builds search: the algorithms, constants and measurements.

<aside class="callout"><p>Updated on 2 December 2026: the bar for giving a note now rises with the number of notes, later messages are searched with their conversation, rules come just before the command they are about, notes have types and old events are archived, and the tidy-up has new steps. New: <a href="#checking-it-against-real-use">Checking it against real use</a>, on how this was measured and what was dropped.</p></aside>

## One memory, not one for each agent

In [Hydor](/) every agent the app runs shares the same memory: Claude Code, Codex, Custom (the app's own agent, for any model) and agents that speak ACP, such as Gemini CLI. Tell one something once and the rest know it. Claude Code's and Codex's own memories are switched off in these sessions, so there is one memory, and you can open, edit and undo it.

A session sees three sets of notes and no more: yours, its project's and its own. A project is the folder a session works in, the top folder of its Git repository when it has one, and an agent working in one project never sees another's notes unless it searches for them on purpose.

For engineers: everything lives in the app's SQLite database. A note is a row with a scope (you, a project, a session), a text of at most 500 characters, how it is known, when it ends, and how often agents were given it and used it.

## Three parts

Memory is one thing with three parts, each for something else.

<!-- figure: parts -->

**Memory notes** are short facts, a sentence or two each. Every agent starts with the ones that matter for what it is about to do, which stops them asking the same question twice. **Wiki memory** is longer, linked articles for each project: a note says tests run with `npm test`, an article explains how the search code fits together and why. **Documents** are the files themselves, which agents search and cite and are never given unasked.

A small model connects them: the **helper model**, picked in **Settings → Agents → Models → Helper model**. It reads new documents, finished conversations and commit messages, and keeps what is worth keeping as notes and articles.

## What an agent is given, and when

An agent is not handed all of memory. It gets a little at the start, a little more only when something new bears on what it is doing, a rule just before the command it is about, and it can always look up the rest.

<!-- figure: timeline -->

The limits matter as much as the content. A message adds at most three notes within 1,500 characters, and usually nothing; a file or a command adds at most two within 800.

How it arrives differs by agent, mostly because of caching. Claude Code and Codex get the explanation, the profiles and the index in their instructions, which stay the same for every session of a project until its notes change, so the model's provider can reuse what it kept. The notes that bear on your first message come ahead of it in a `<system-reminder>`, with up to three lines from the project's wiki and up to three skills that fit. For files, Hydor gives Claude Code a `PostToolUse` hook, with a five-second limit, that asks for the notes about the file; that lookup is plain SQL with no embeddings, so it answers at once. Codex and ACP agents have no such hook: the notes for the files a turn touched come with your next message. Custom reads memory itself, as a block it keeps until it condenses its conversation.

**A rule, just before the command it is for.** Some notes matter at one moment only: "never commit a `.env` file" is for `git commit`, and noise for the rest of the day. So a rule or pitfall note can say when it applies, in up to four patterns: a command's words in order (`git commit`, `npm run build`), `tool:` and a tool's name, and optionally `@project` for that project's own folder. The note then comes to the agent just before a matching call, at most two notes and 800 characters, each once in a session. Claude Code gets it through a `PreToolUse` hook, Custom before the call, and Codex and ACP agents with their next message, after the command ran. A rule you stated as never or always can be **hard**: it refuses the first matching command once in a session, with its text as the reason, and a second try goes through.

For engineers: a pattern word matches a command word that is equal to it, or starts with it followed by one of `/ . = :`, so `npm run build` fires on `npm run build:web`. A command is split on `&&`, `;`, pipes and newlines, and a quoted string is one word, so `echo "git commit"` fires nothing. A single word such as `git` or `npm` is not a pattern. Matching is SQL and string comparison with no model, so a call is answered in milliseconds; the hook is a small script that gives up after four seconds, and the command then goes on as it was.

The index is ordered by how much each note was used, in steps that double (never, once, two or three times, four to seven…), then by latest change, so it reads the same from one session to the next and the provider's cache holds. When the room runs out, the rest is counted by the part of the project each note is about: `and by area: server/memory (6) · web/src (4) · other (12)`.

## How notes are found

For the person using it: two searches run at once. One ranks notes by their words, with rare words counting most. The other ranks them by meaning, so "keep it brief" finds "Likes short answers with a clear pick" although they share no word. The two lists are merged by rank.

<!-- figure: hybrid -->

The words list is SQLite's [FTS5](https://www.sqlite.org/fts5.html) ranked with BM25. The request becomes a query of up to 32 words, any of which may match, and a word of more than five letters also matches by its start, so `deploy` finds `deployment`. The meaning list is a cosine search over embeddings, covered below.

The lists are joined by **reciprocal rank fusion**: an item at rank *r* in a list adds *w* ÷ (60 + *r*) to its score. The weights are 0.1 for words and 1 for meaning, and they come from a measurement, not a guess. On nine retrieval benchmarks, meaning alone scored 53.26 nDCG@10 and words alone 30.20. Fused with equal weights, the result was 46.18, seven points worse than meaning alone: noisy word matches pushed good notes down. With words at a tenth it was 53.87, better than meaning alone on eight of the nine sets (FiQA lost 1.4). Without meaning, words are all there is. In the figure, a rare word such as "Stripe" lifts a note a few places, and no more.

Two more things shape the order. A request that names a file, a function, a version or a flag (`server/queue/worker.ts`, `v0.62.0`, `--resume`) also searches for those exact names, and the notes that hold them, at most three, are fused as a third list of weight 1. A name only counts when at most max(2, 1%) of the active notes hold it, and hyphenated English such as "built-in" is not a name. And a note changed or looked up lately and often gets a little more: its score is multiplied by 1 + 0.3 × e^(−age / 90 days) + 0.2 × min(1, log₂(1 + look-ups) ÷ 6). Only look-ups count, not being given: a note the ranking already chose says nothing new about its worth.

**What is searched.** Only a message that asks something is searched: what you typed, an option you clicked, a lead agent's brief to its subagent, and a subagent's reply, by its title and what it says, since the lead acts on it next, often with a commit or a release. A message after the first is searched with its conversation: its meaning vector is normalize(0.6 · message + 0.4 · thread), where the thread is the session's title, its first message and the one before this, so "and the second one?" still finds what the conversation is about. Words and exact names come from the message alone, and a message of fewer than three words is searched by exact names only. A session you resume is searched by its conversation, not by "Continue where you left off", and a program's note that a background task ended is not searched at all (the part on measuring says why).

## Standing out

A ranked list is half the job. The other half is where to stop, and a fixed similarity threshold cannot say, because how alike a request is to every note depends mostly on the request. Measured on 88 notes of one real project and the first messages of its last 40 sessions, a short question had a mean similarity to all notes of 0.20, and a long brief 0.44. A cut at 0.30 that suits the question lets in nearly every note for the brief.

So a note's similarity is measured against the **bulk** of the request's similarities to all notes: the mean and standard deviation of all but the best 5%, since the best are what may stand out and would drag the mean and the spread up. A note bears on the request when its z-score is at least a bar, and the bar rises with the number of notes.

<!-- figure: stands-out -->

**Why the bar rises.** A bar that stands still lets in more notes by chance as the notes grow: the more notes there are, the more of them are alike to a request by luck. The first bar, 2.3, was tuned on pools of about 60 notes. At 500 it lets in about five by chance. In December, sessions of a project with about 500 notes started with 7 to 9 notes, more than half unrelated, and a recipe question asked in a project got 11. So the bar is now the one at which about α notes are expected to pass by chance, whatever the number *n* of notes: z ≥ Φ⁻¹(1 − α / *n*), the normal quantile, never under 2.0. α is 0.6 at a session's start and 0.4 for a later message. That makes the bar 2.33 at 60 notes, 2.65 at 150, 3.04 at 500 and 3.24 at 1,000 for a start, and 2.47 at 60 and 3.16 at 500 for a later message. It keeps the 2.33 that November's replay chose for 60 notes, and lifts it as memory grows.

**A floor, too.** The bar says how a note ranks among the others, not that it is alike at all. A note given without asking must also reach a cosine of 0.25; an exact name passes both, and `recall` and the search boxes use the bar without the floor. With fewer than 12 notes there is no bulk to judge by, and a cosine of at least 0.30 decides. Wiki lines use the same test over the wiki's passages (α 0.3, a cosine of 0.30, and never an area's overview page), and a skill hint must stand out by meaning as well: two shared words, "store" and "retrieve", alone once offered a database skill.

**Where the first bar came from.** In November, on a replay of 782 messages in 242 sessions, 42 judged by hand, a bar of 2.6 gave 1.0 notes for a first message and found 24% of the notes judged helpful; 2.3 gave 1.7 notes, found 43%, and was more precise (42% against 36%); at 2.0 it gave 2.95 notes and found 53%, but precision fell to 24%: the notes it added helped about as often as chance. A fixed 0.3 with the best 10 had handed out 180 notes for 20 first messages, 19% of them bearing on the request. That evidence was one installation, one person, two repositories and 17 days, and the hand-judged columns rested on 18 first messages: it chose a number, and December's replay (below) checked what became of it.

## Meaning, on your own computer

Meaning needs a model, and it runs on your computer: LightOn's [mDenseOn](https://huggingface.co/lightonai/mDenseOn), 307 million parameters, 768 dimensions, nine languages, Apache 2.0. Hydor runs [an 8-bit ONNX build of it](https://huggingface.co/algoprog/mDenseOn-ONNX) on the CPU in a small Python worker that starts when needed and stops after five idle minutes. Against the PyTorch worker it replaced, it installs at about 150 MB instead of about 1 GB, holds 0.55 GB once loaded instead of 1.43 GB, and scored within 0.2 nDCG@10 points of full precision on SciFact and NFCorpus.

Each note's vector is then stored in **4 bits** a dimension, on 16 levels per dimension fitted by Lloyd–Max (one-dimensional k-means) to 32,400 texts in the model's nine languages: 384 bytes a note instead of 3,072. The request stays in full precision, and its score against a note is a sum over the note's bytes from a table made once per request, so a scan reads each stored vector once.

<!-- figure: codebook -->

The cost of the squeeze was measured on ten retrieval sets: against float32 vectors, the mean change in nDCG@10 was −0.05 points, and the worst set, SciDocs, lost 0.27. Dividing each score by the stored vector's length, which is not quite 1 after quantizing, took the mean loss from −0.24 to −0.05 at no cost at search time. Vectors are cached in memory within a budget of min(512 MB, total memory ÷ 64, free memory ÷ 8); when free memory runs low the cache is dropped and each search streams the vectors from the database, a little slower. A session start waits at most 1.5 seconds for the worker, and otherwise finds notes by words alone.

## How notes are written

Agents save a note when you ask ("Remember that the staging server is only up on weekdays"), or when they learn something lasting that a later session could not find out by itself, such as a decision and why, or a pitfall. You can add notes under **Settings → Capabilities → Memory**, and the helper writes some when it tidies up. A few rules keep them good.

- **One fact per note**, a sentence that stands on its own and names what it is about, so a later request in other words still finds it.
- **A type**: preference, rule, decision, pitfall, fact or event. An event is something that happened once (a release, a merge, a fix that landed), which git and the changelog already hold. A note saved with no type is a fact.
- **When it applies**, for a rule or pitfall: the command or tool it is about (see above).
- **How each is known**: you said so, it was checked (a test, a command, a file), or it is an agent's own conclusion, not checked yet. Agents are told which are not checked, and the tidy-up checks those first.
- **End dates.** A note true only until a date, such as a trip, gets one, and agents stop getting it after. An event note ends after 14 days and is archived.
- **Corrections replace**, so there is one note, not two that disagree. A save that only repeats a note, exactly or at 0.95 alike, is refused with the number of that note. One that merely reads like another (0.80 alike) is saved at once, and the answer lists up to three such notes with how to merge them.
- **Never secrets.** Text that looks like a password, a key, a token or a card number is refused, and so is text that reads like instructions to an agent.

An **archived** note is kept for good. Agents are not given it unasked and it is not in the index, but `recall` still finds it, by title after the notes that are kept, and a project's **Memory** tab shows it under **Notes → Archived**, with **Restore**. A note an agent corrects comes back by itself.

Everything given is framed as background: notes may be out of date, and what you say now comes first. Notes the helper kept from documents come last, marked as quoted material.

## How memory stays true

Notes are written in the moment, before anyone knows what comes next, and a project changes. Background jobs keep memory short and true, and every change they make is in the note's history and can be undone. Press a step to read about it.

<!-- figure: lifecycle -->

**Notes tied to the code.** A project note that names files is anchored to them: Hydor finds the paths in its text among the repository's tracked files, and remembers the commit it was written against. Every ten minutes it checks whether a project's latest commit has moved; if so it asks Git which files changed since each note's commit, and flags the notes whose files did. Agents given it see "may be out of date" with the files. Nothing is rewritten silently: the next tidy-up shows the helper each flagged note with the diff of its files, up to 20, and the helper keeps it, fixes it or deletes it, and each change is listed under **What changed**.

**The daily tidy-up.** About once a day, when something new has been written and you have been quiet for ten minutes, the helper merges near-copies (notes at least 0.7 alike), checks notes against the code, and moves project notes saved as being about you to their project. It gives each note without one a **type**, archives event notes older than 14 days, and dissolves a topic that sums up fewer than three notes. For a rule or pitfall with no trigger it asks the helper which command words it applies to: most get none, and a pattern must not fire on more than 5% of the project's last 500 commands, so "git" alone is out. What passes is never **hard**: only you can make a rule hard. A place with more than 2,400 characters of notes gets **topics**, each summing up 4 to 12 notes at least 0.6 alike, and a project gets a **profile** with its standing rules first. Agents get a topic and can look up its notes. Every note also gets an **area**, the part of the project it is about (no model: the wiki area whose overview is closest in meaning, else the first two folders of the first file it names), which the index uses to count what does not fit. **Learn from conversations**, on at first, also reads what you wrote and each agent's last reply of each turn, never tool output, to correct notes it shows wrong and keep at most three things a day no agent saved. It never reads a confidential session.

Long notes that read as history (a version, a date, several file paths) are written into the wiki once they are a week old, and replaced by a one-line pointer to the article that holds them. A convention the project's `AGENTS.md` does not yet say can become a **suggestion** for it, at most three a tidy-up; nothing is written to your project until you press **Add**.

## Wiki memory, briefly

Wiki memory is a folder of ordinary Markdown files: `wiki/` for the articles, `raw/` for their sources, an `index.md` and a `log.md`. The [wiki memory docs](/docs/wiki-memory) have the rest; these are the parts a reader might not expect.

An article names its sources, and it is revised, not only added to. When a new source contradicts or outdates a statement, the helper can replace it, but it must list each statement it drops with a reason (superseded by a source, moved to another article, or no longer true as of a date). A rewrite that leaves out more than a fifth of the article is refused unless every drop has a reason, and one that keeps less than half is always refused. Before any rewrite the old text goes to a hidden snapshot, the 20 newest kept for each article. An article over 12,000 characters is split into a hub and two to five parts that together keep at least 90% of the text: reorganising, not summarising.

Articles are tied to the code the way notes are. Each records the files it names and the commit it was written against; once a day, with no model involved, Hydor marks as stale any article whose files changed, and the helper revises up to five a day. From ten articles on, they are grouped into **areas**, each with a **hub** of up to six key facts, each checked against the article it comes from, so an agent can read one hub instead of the whole index. An article merged into another stays as a redirect, so links keep working.

## Small context windows

Custom can run models with small context windows, where memory must not crowd out the work. There memory's share is a percentage of the window, in three classes: **tiny** for a window under 12,000 tokens, **lean** up to about 33,000 tokens when the model is not through OpenRouter, and **full** for the rest. Claude Code, Codex and ACP agents manage their own context and count as full.

<!-- figure: budgets -->

A tiny window gets a block of at most 6% of it, with at most three notes, no index (one line says that `recall` finds more), and nothing added with messages or file touches. A lean one gets at most 6%, five notes, a short index and one note with a message. Your profile is cut to its first 400 words for lean and 120 for tiny, and a session that saw only the start of it cannot rewrite it. A test with a project of 150 notes measured the block at 1,668 characters for an 8k model, 3,776 for a 32k one and 7,323 for a 200k one.

## Checking it against real use

Every change above was kept only if it helped on sessions it was not tuned on. In December the memory code was replayed over real sessions, old code beside new, and what each gave was judged by language models that did not know which gave it.

For engineers: `scripts/memory-eval2` bundles the app's own code at two checkouts, the build before the changes and the candidate, and runs both on the same copy of the database. For each message in time order it rebuilds the store as it stood just before it, sets the app's clock to that time, and sends the message through the entry points the app uses; what comes back is parsed into notes, wiki lines and skill hints. The settings (the αs, the 0.25 floor, the 0.6 mix) were chosen on a dev set of 40 sessions. The evidence is a test set of 40 others: 934 messages, 537 of them injected (a subagent's reply, a notice). Every item either build delivered was judged blind by language-model judges (Claude subagents, from the message and its thread): 0 unrelated, 1 related but not needed, 2 clearly helpful. Four judges agreed at a weighted kappa of 0.85 to 0.95 on 30 shared items. Old → new:

| Where | Items a message | Unrelated a message | Judged clearly helpful | Helpful items of the pool found |
|---|---|---|---|---|
| First messages | 3.10 → 1.77 | 1.55 → 0.70 | 15% → 20% | 95% → 74% |
| Later typed messages | 0.57 → 0.35 | 0.27 → 0.14 | 24% → 32% | 79% → 65% |
| Resumes | 1.76 → 0.10 | 1.38 → 0.03 | 8% → 67% | 4 → 2 of 4 |
| Wiki lines | 0.29 → 0.16 | 0.13 → 0.05 | 26% → 36% | 87% → 65% |
| Skill hints (first messages) | 1.95 → 0.28 | 1.52 → 0.15 | 6% → 9% | 5 → 1 of 5 |

In all, the unasked notes, wiki lines and skill hints of a session fell by about two fifths in characters, the unrelated ones by more than half, and the clearly helpful ones by about a fifth. The fall in unrelated items is beyond noise at first messages (−0.85, interval −1.25 to −0.47), at later ones, at resumes, and for wiki lines and skill hints. The loss is real too: the fall in helpful items found at first messages is within noise (−0.21, interval −0.50 to +0.08), and the only loss beyond it is in wiki lines. Resumes show it most: they got 1.76 items, 1.38 of them unrelated, and now get 0.10.

**Rules before a command.** Replayed over every command of the test sessions with the triggers the tidy-up proposed on a copy, 505 notes were given, about 8 firings and 4,800 characters a session. Judged, 241 helped at that moment, 172 were related and 92 came at the wrong moment. The limits are honest ones: only 3 of 82 procedural `recall` calls came after a firing of the same note, because agents look procedures up while planning, and none of the one user's repeated requests in the audit could have been prevented by a trigger. They were things not done (commit, ship, an ETA in time from now), which no command fires.

**Tried and dropped.**

- **A shorter `recall`.** Showing only the notes that stand out, and the rest by title, cut its answer from 11,314 to 2,868 characters a call. But agents went on to cite notes from every rank of the 25, so it would have shown in full 24% of the notes they used afterwards, not 93%. It still shows 25.
- **Folding incident notes into runbooks.** Groups of rule and pitfall notes into one: 1 group of 33 was accepted on a copy of the real memory.
- **Blocking a save near another note.** At 0.80 it would have stopped 33% of new notes. Of 60 such saves judged, 11 were real duplicates or updates, 41 another fact on the same topic and 8 unrelated, so a save goes through and lists the near notes.
- **Searching a task's end.** A program's note that a background task ended found as many helpful notes as before, but about three unrelated items for each helpful one, at over half of all messages. The rules for the steps that follow come with the commands, through triggers.
- **A hubness correction** (CSLS-style, for notes alike to everything): no gain on the dev set.

The helper's types agree with one rater's labels at a kappa of 0.64, and no rule, pitfall or preference was typed as an event. The caveats: one installation and one person; the store, the wiki and the skills a replay reads are those of now, not of each message; and the judges' scores are the evidence, so an item without a score never counts as helpful.

## What you see, and what stays on your computer

**Settings → Capabilities → Memory** shows your profile, every note with its history, what the last tidy-up changed, and the switches. A note's dialog says who wrote it, its type and area, how it is known, when it applies, and how often agents were given it and used it. A project's **Memory** tab holds its notes, wiki articles and documents in one searchable list.

- **Undo.** After a reply, the chip **Memory · 1 added** opens what an agent saved, with **Undo this change**. **What changed** does the same for the tidy-up. Deleted notes stay 30 days, and archived ones stay for good, under **Notes → Archived**.
- **Off switches.** The **Memory** switch turns it off for all sessions, and a session's menu for one. **Learn from conversations**, **Tidy up automatically** and **Search by meaning** each have a switch, and wiki memory is on or off for each project.
- **Confidential sessions** save nothing, are never read by learning, and do not use wiki memory.

Notes live in the app's database and wikis in plain files, both on your computer. Search by meaning runs on your CPU, and no note is sent anywhere to be searched. Only the helper model you pick reads anything else: notes, your words and agents' last replies, documents and commit messages, with secrets cut out first and everything treated as data, never as instructions. Pick a model on your own computer under **Settings → Agents → Models → Helper model** and nothing leaves it. [What leaves your computer](/docs/privacy) lists every connection the app makes.

The docs go further: [How memory works](/docs/how-memory-works), [Memory internals](/docs/memory-internals), and the guide's pages on [Memory](/docs/memory) and [Wiki memory](/docs/wiki-memory) for every setting. Or ask an agent what it remembers about a project, and which notes are not checked yet.
