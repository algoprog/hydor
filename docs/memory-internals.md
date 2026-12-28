# Memory internals

How memory is built, for people who change it: the tables, how notes are found and picked, how each agent is given them, the budgets, and what runs in the background and when. [Back to the README](../README.md). [How memory works](memory.md) says what it does for the people who use the app, and [Wiki memory development](wiki-memory-development.md) has the boundaries and checks for working on the wiki. File names are relative to the repository.

## Where it lives

| Part | Where | What it does |
|---|---|---|
| Notes | `server/memory/store.ts`, `tools.ts`, `routes.ts`, `shared/memory.ts` | Tables, the agent tools (`remember`, `recall`, `forget`), the routes and types (note types, the archived status) |
| Search | `server/memory/search.ts`, `vectors.ts`, `embed.ts`, `codebook.ts`, `recall.ts` | Words, meaning, fusion, the "stands out" test and its tuning (`memoryTuning`), archived notes, what `recall` shows |
| What is searched | `server/memory/typed.ts`, `thread.ts` | Which messages ask something (`requestText`), and the vector a later message is searched by (the message mixed with its conversation) |
| Delivery | `server/memory/inject.ts`, `deliver.ts`, `given.ts`, `index.ts`, `server/wiki/deliver.ts`, `server/skillpack/match.ts`, `server/features/`, `server/agents/claude.ts` | What each agent is given, and when; what it was given and used; wiki lines and skill hints |
| Rules at the moment of action | `server/memory/triggers.ts`, `triggers-backfill.ts`, `other.ts`, `server/agent/main.ts` | Triggers on rule and pitfall notes, the hook before a command or tool, hard rules, another project's rules, the tidy-up's proposals |
| The end of a task | `server/memory/end.ts`, `shared/app-notice.ts`, `server/agents/claude.ts`, `server/agent/main.ts` | End items (`end:`) on rule notes, the probes that check an obligation is open, Claude Code's Stop hook, Custom's check, the notice for Codex and ACP agents |
| Trust | `server/memory/provenance.ts`, `authority.ts`, `preserve.ts` | Outside data a session read, the user's quoted words, who may rewrite or forget what, disputes, what a helper's rewrite must keep (see [What a note is trusted with](#what-a-note-is-trusted-with)) |
| Judged sample | `server/memory/quality.ts` | How often the notes given without asking help, judged once a day (see [The judged sample](#the-judged-sample)) |
| Upkeep | `tidy.ts`, `learn.ts`, `anchors.ts`, `drift.ts`, `refile.ts`, `supersede.ts`, `promote.ts`, `agentsmd.ts`, `lean.ts` | The tidy-up and its steps (`supersede.ts`: notes a later one replaced; `lean.ts`: types, old events, small topics, areas) |
| Wiki | `server/wiki/` | Roots, files, tools, the digest (`digest/`), areas and hubs (`areas/`), checkpoints (`session/`), plans (`plans/`) |
| Documents | `server/knowledge/` | Indexing, search and use counts |
| Evaluation | `scripts/memory-eval/`, `scripts/memory-eval2/` | A replay of note picking over real use; the December 2026 evaluation of the app's own code (see [The evaluation](#the-evaluation)) |

## The data model

Everything lives in the app's SQLite database. Notes, topics and profiles are rows of one table.

**`memory_entries`**: one row for each note, topic or profile.

| Column | Meaning |
|---|---|
| `id` | The number agents cite (`#123`) |
| `scope`, `scope_key` | The place: `global` (empty key), `repo` (the project's root folder), `session` (the session's key) |
| `kind` | `note`, `topic` (sums up notes) or `profile` (the user's, or a project's) |
| `text`, `title` | The note (500 characters at most, its `Why:` included, 800 for a topic or profile; `remember` refuses a longer note with its length rather than cut it), and the few words the index uses |
| `status` | `active`, `archived` (kept for good: never erased by the sweep, not delivered unasked, not in the index or topics, found by `recall`, restorable) or `deleted` (kept 30 days, then erased) |
| `type` | `preference`, `rule`, `decision`, `pitfall`, `fact` or `event` (`MEMORY_TYPES` in `shared/memory.ts`); null for a note not typed yet. Setting it is not a change of the note's text: it keeps its dates and has no history row |
| `area` | The part of the project or of the user's life the note is about (at most 60 characters): a wiki area's name, or the first two folders of the first file it names. Written by the tidy-up (`giveAreas`); no history row |
| `basis` | How it is known: `user`, `checked`, `inferred` (or none, from before this was kept) |
| `source` | Who made the last change: `user`, `agent`, `auto` (the helper) |
| `expires_at` | The end of the day it stops being true |
| `uses`, `used_at` | Times an agent used it (looked it up, cited it, or worked on its file or names), and when last; see Given and used |
| `hits`, `hit_at` | Times an agent looked it up with `recall`, or corrected it |
| `session`, `turn` | The session and reply that wrote or changed it last |
| `anchor_commit`, `anchored_at`, `drift` | The commit its anchors were taken at, the `updated_at` it had then, and the drift flag as JSON `{paths, since, at}` |
| `given`, `given_at` | Times it was given without asking (at the start, with a message, on a file touch), and when last |
| `created_at`, `updated_at` | Times |

The other memory tables:

| Table | Columns | Holds |
|---|---|---|
| `memory_history` | `entry, at, action, before, after, why, session, turn, source` | Every step of an entry's life: `added`, `updated`, `deleted`, `restored`, `expiry`, `basis`, `moved`, `archived` |
| `memory_triggers` | `entry, kind, pattern, here, hard, source` (primary key `entry, kind, pattern, here`; deleted with the entry) | The patterns a rule or pitfall note applies on: `kind` `cmd` (a command's words), `tool`, or `end` (what to check when a turn ends, below), `here` for `@project`, `hard` for a rule the user stated as never or always (never set on an `end` item), `source` `agent` (`remember`) or `auto` (the tidy-up) |
| `memory_links` | `parent, child` | Which notes a topic or profile sums up |
| `memory_fts` | FTS5 over `text` (`unicode61 remove_diacritics 2`), kept by triggers | The word index |
| `memory_vectors` | `entry, model, code` | A note's vector, 384 bytes, with the model and codebook version it was made with |
| `memory_anchors` | `entry, path` (index on `path`) | The files and folders a project note names; repo-relative, folders end in `/` |
| `memory_blocks` | `key, flavor, epoch, text, at` | The block a session was given, kept so it stays as its provider cached it; the flavor is `stable` (Claude Code, Codex, ACP) or `full`/`read` (Custom, confidential), with `:lean` or `:tiny` for a small window |
| `memory_cursor` | `key, item, at` | How far each session's turns were read for notes |
| `memory_given` | `key, ref, at, used` | What one session was given: `n:<id>` an entry, `w:<path>` a wiki article line, `p:<path>` a plan, `a:<dir>` an area looked up for file touches, `x:<id>` a hard rule that has refused one call in this session, and markers: `e:<epoch>` (Custom's condensings), `c:<when>` (a compaction seen), `q:<hash>` (the message a session started with), `k:<when>` (a checkpoint given), `s:wiki`, `run:<id>` (a Codex session before it has a key) |
| `session_vectors` | `chunk, key, hash, model, code` | Vectors of what you wrote, for `search_sessions` |
| `memory_provenance` | `entry, hash, at, exposed, sources, quote, quote_session, session` (primary key `entry, hash`: a text of a note) | Whether that text was saved after reading outside data, from what, and the user's words that back it (`provenance.ts`) |
| `memory_reads` | `key, entry, at` | The notes a session read in full (`recall`, `memory_search`, its own writes), for compare-and-swap |
| `memory_disputes` | `entry, target, at` | A note that disputes another |
| `memory_supersede` | `entry, superseded_by, true_until, at` | A note archived because a later one replaced it |
| `memory_pairs` | `a, b, hashes, label, at` | Pairs of notes the helper labelled, by the texts they had |
| `memory_quality` | `key, entry, given_at, at, score` | One judged delivery: the session, the note, when it was given, when judged, and 0, 1 or 2; no texts |

`memory_quality` is made by its own module (`qualitySchema`) when first needed.

State of the background jobs is in the key-value table:

- `memory.tidy.since`, `memory.drift.head:<root>`, `memory.anchors.backfilled`, `memory.refile.asked`, `memory.agents.suggestions`
- `memory.triggers.asked`: each note the trigger step asked about, with its `updated_at` then
- `memory.areas.sig:<scope>:<key>`: the wiki areas the notes' areas were last made against
- `memory.quality.at`: when the last sample was judged
- `wiki.work.at` and others

The wiki has tables too:

| Table | Holds |
|---|---|
| `wiki_updates` | What each source did, for a project's **Wiki updates…** (200 kept for each place) |
| `wiki_digested` | The hash of each text already read, for each place |
| `wiki_work_sessions`, `wiki_work_reads` | How far each conversation was read, and which were read in the last day |
| `wiki_overviews` | The hash of each folder's overview |
| `kb_wiki_bindings` | Which knowledge base indexes which wiki folder |
| `kb_doc_marks` | A document's pin, and how often agents used it |

A wiki is files: `wiki/` (articles), `raw/` (sources), `index.md`, `log.md`, and hidden `.history/` and `.structure/` folders.

An article's front matter has:

- `title`
- `summary`: one line, at most 160 characters
- `areas`: one or two area ids
- `sources`
- `anchors`: files it names, at most 30
- `commit`: the project's HEAD when it was last written
- `stale`: files changed since
- `updated`

Two other kinds of file:

- A redirect (an article merged into another) has `redirect: <path>` and one line.
- A hub (`wiki/areas/<id>.md`) has `kind: hub`, `area`, `title`, `summary` and `members` (each `<path> <updated> <body hash>`, in reading order).

### How a note is indexed

A note is searchable by words the moment it is saved. Its vector, anchors and keys follow off the request path.

```mermaid
flowchart TD
  save[remember saves a row in memory_entries] --> fts[Triggers keep memory_fts, the word index, current]
  save --> embed[The note is embedded in the background]
  embed --> vec[memory_vectors: 384 bytes with the model and codebook version]
  save --> repo{A project note}
  repo -- yes --> anchors[Anchors taken within seconds: paths resolved against tracked files]
  anchors --> mem[memory_anchors: repo-relative files and folders]
  mem --> drift[Drift check every ten minutes flags notes whose files changed]
  save --> keys[Tidy-up writes up to 3 keys for a note]
  keys --> kidx[memory_keys_fts and memory_key_vectors]
  save --> titles[Title for the index within the hour]
```

## Search and picking

<figure>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/memory-search-dark.svg">
  <img src="media/memory-search-light.svg" alt="A request is searched by words and by meaning. The two ranked lists are fused by rank. A note passes by standing out from the rest, or by an exact identifier. A topic or its notes are picked within the budget into the given set." width="880">
</picture>
<figcaption>The search and pick pipeline, from a request to the notes given.</figcaption>
</figure>

`findNotes` (`server/memory/search.ts`) does the finding; the delivery code picks from what it returns.

### Finding notes

```mermaid
flowchart TD
  req[A request] --> w[By words: FTS5 query ranked by BM25]
  req --> m[By meaning: cosine to each stored vector, at least 0.15]
  req --> x[Exact names: notes that contain the name]
  w --> f[Reciprocal rank fusion with weights 0.1, 1 and 1]
  m --> f
  x --> f
  f --> b[Multiplied by the boost for recent and looked up notes]
  b --> z[Z-score against the bulk of all similarities]
  z --> bar{At least zMin and the 0.25 floor}
  bar -- yes --> bear[The note bears on the request]
  bar -- no --> out[Not given]
  x --> bear
  bear --> pick[pick: a topic or its notes]
  pick --> room[Fitted to the budget and given]
```

**By words.**

- `anyWords` turns the request into an FTS5 query of up to 32 words, any of which may match. A word longer than five letters also matches by its start (`deploy…` finds `deployment`).
- Search boxes use `allWords` instead: every word, the last as a prefix, up to 12.
- SQLite ranks with BM25. The pool is `max(50, 3 × limit)`.

### The embedding model and codebook

**By meaning.** Notes are embedded with LightOn's **mDenseOn** (768 dimensions) in an 8-bit ONNX model (`algoprog/mDenseOn-ONNX`) on the CPU, in a Python worker that starts when needed and stops after five idle minutes.

```mermaid
flowchart TD
  text[Note text] --> onnx[mDenseOn ONNX 8-bit on the CPU: 768 dimensions]
  onnx --> quant[4 bits a dimension on 16 levels from the codebook]
  cb[Codebook: Lloyd-Max fitted to 32,400 texts in nine languages] --> quant
  quant --> store[384 bytes a note in memory_vectors]
  store --> lru[LRU in memory within a budget, else streamed from SQLite]
  q[Request vector in full precision] --> lut[Table made once per request]
  lut --> scan[Score a note as a sum over its bytes]
  lru --> scan
  store --> scan
  scan --> cos[Cosine below 0.15 not offered]
```

- **Storage.** Each vector is stored in **4 bits** a dimension, on 16 levels per dimension fitted by Lloyd–Max to 32,400 texts in the model's nine languages (`codebook.ts`, made by `scripts/memory-embeddings`): 384 bytes a note.
- **Scoring.** The request stays in full precision. Its score against a note is a sum over the note's bytes from a table made once per request, so a scan reads each stored vector once.
- **Cache.** Vectors are cached in memory by one LRU shared by the notes' places and the knowledge bases (`ram.ts`), within a budget of min(512 MB, total memory / 64, free memory / 8).
  - Total is the container's limit or the service's `MemoryMax` when that is lower.
  - Free is `MemAvailable` on Linux (under a limit, the cgroup's limit minus its usage without inactive file cache) or, on a Mac, `vm_stat`'s free, inactive, speculative and purgeable pages.
  - The least recently used place goes first.
- **Low memory.** When free memory is under the larger of 256 MB and a 20th of the total the budget is 0.
  - What is held is dropped (the check runs every 30 seconds while anything is held).
  - Each search then streams the vectors from SQLite as it goes, a little slower.
- **Always streamed.** `session_vectors` and apps' records are always streamed. The search box keeps in memory only the vectors of the items that exist now, not of every text ever embedded.
- **SQLite's page cache.** Below 4 GB of memory it is a 64th of it (at least 16 MB), otherwise 64 MB.
- **Start.** A session start waits at most 1.5 seconds for a worker that is about to be up (`START_WAIT_MS`), and otherwise finds notes by words alone.
- **Floor.** Notes with a cosine below 0.15 are not offered by meaning at all.
- **Two sets.** While the Crowler app runs on the same computer its model may make the vectors (`server/crowler/`). They are a set of their own: every table of vectors keeps a second one beside the first (`other_model`, `other_code`), made in the background, and then the two change places (`two-sets.ts`). Which set is in use is `VECTOR_MODEL`, read each time.
  - Its vectors are put on the scale of Hydor's own model (`server/crowler/space.ts`), so every threshold here holds with either. How is in `scripts/memory-embeddings/README.md`.
  - The bulk's spread is widened by how much better that model tells right from wrong (`bulkStats`), so "stands out" means the same with both.

### Fusion and ranking

**Fusion.** The two lists are joined by reciprocal rank fusion, a list's item at rank *r* adding *w* / (60 + *r*), with the weights `W_WORDS = 0.1` and `W_MEANING = 1`.

- Measured on nine retrieval benchmarks (`scripts/memory-embeddings/README.md`), words at a tenth of meaning's weight gave +0.6 nDCG@10 over meaning alone and were better on eight of the nine; equal weights lost 7 points.
- A little more goes to notes changed or looked up lately and often: the score is multiplied by 1 + 0.3 × exp(−age / 90 days) + 0.2 × min(1, log2(1 + hits) / 6), where the age counts from the later of `updated_at` and `hit_at`.
- Only `hits` weigh here: being given a note says only that the ranking already chose it.

**Standing out.** Whether a request is alike to every note depends mostly on the request: a long brief is alike to all of them, a short question to few.

- A note's similarity is measured against the **bulk** of the request's similarities to all notes (the mean and standard deviation without the best 5%, `bulkStats`).
- The note bears on the request when its z-score is at least `zMin(n, alpha)` (`search.ts`): the normal quantile of 1 − alpha / *n*, for *n* notes scanned, never under `Z_LOWEST = 2.0`.
- It is the bar at which about alpha notes are expected to pass by chance, whatever *n* is: a fixed bar let the chance passes grow with the memory (with 500 notes a fixed 2.3 lets in about five by chance).
- `alpha` is 0.6 at a session's start, in Custom's block and for `recall` (`memoryTuning.alphaStart`) and 0.4 for a later message (`alphaTurn`):

| notes (*n*) | start (alpha 0.6) | later message (alpha 0.4) | wiki passages (alpha 0.3) |
|---|---|---|---|
| 12 or fewer | 2.00 | 2.00 | 2.00 |
| 60 | 2.33 | 2.47 | 2.58 |
| 150 | 2.65 | 2.79 | 2.88 |
| 500 | 3.04 | 3.16 | 3.24 |
| 1,000 | 3.24 | 3.35 | 3.43 |

- Fewer than 12 notes (`Z_NOTES`) are too few to judge, and then a cosine of at least `MIN_SIMILARITY = 0.30` decides.
- Without meaning search, the five best by words bear on the request.
- What is **given without asking** (`findNotes` with `unasked: true`: the start, a message, Custom's block) must also reach a cosine of `memoryTuning.startFloor = 0.25`. The bar says how a note ranks among the others, the floor says it is alike at all; an exact name passes both.
- `recall` and the search boxes use the bar without the floor.
- The old fixed bar, `Z_MIN = 2.3` (2.6 before 17 November 2026), is kept in `search.ts` for the evaluation's replays of the past. The numbers behind all of this are in [The evaluation](#the-evaluation).

**The tuning object.** Every number that decides what is given without asking is a field of `memoryTuning` in `search.ts`, read when it is used and never copied, so the evaluation can set it from the command line.

- `alphaStart` 0.6, `alphaTurn` 0.4, `startFloor` 0.25
- `ctxWeight` 0.6: the message's share of a later message's vector
- `replyCtxWeight` 1: the same for a subagent's reply or a finished task's note, with no conversation mixed in
- `alphaWiki` 0.3 and `wikiFloor` 0.30: wiki lines
- `alphaSkill` 0.3 and `skillWordsAlone` false: skill hints

The keys added later (pointers, the gate, keys, the prior, exploration, the subagent's package) are in [Retrieval and delivery](#retrieval-and-delivery).

### Skills, archived notes and exact names

**Skill hints.** `matchSkills` (`server/skillpack/match.ts`) names up to `SKILL_K = 3` skills for a first message:

- **By words:** BM25 over names, keywords and descriptions: two or more of the request's words and a score of 9 or more, at least half the best's.
- **By meaning:** the closest skill alone, with a cosine of at least `SKILL_SIM = 0.40` and within 0.01 of the best.
- A skill must now also stand out by meaning, as a note does: its similarity is tested against the bulk of the message's similarities to the usable skills (`bears` with `alphaSkill` 0.3; with fewer than 12 skills only `SKILL_SIM` decides).
- While search by meaning is on, a skill found by words must pass that test too (`memoryTuning.skillWordsAlone` false): two shared words alone ("store", "retrieve") offered a database skill. With search by meaning off, words decide, as before.

**Archived notes.** Everything above finds `active` notes only. `findArchived` (`search.ts`) is the same search over `archived` ones, for `recall`: words and meaning, a note counting when it clears the active notes' bar (the `stats` the active search filled in). `memory_search` (`search-all.ts`) still calls `findNotes`, so it does not find them.

**Exact names.** `exactNames` takes from a request the tokens that look like names, at least three characters:

- a path or file name;
- a camelCase or PascalCase word with an inner capital;
- a snake_case or kebab-case word of two or more parts;
- letters mixed with digits (`v0.62.0`);
- a flag (`--resume`).

Plain hyphenated English (`built-in`, `follow-up`, `read-only` and about sixty more, in `PLAIN_JOINED`) is not a name: the evaluation found most of the rule's misses were such words.

When a name is in at most `max(2, 1%)` of the active notes of the places, `exactHits` finds those notes, at most three for a request, and fuses them as a third list of weight `W_EXACT = 1`. They bear on the request even when meaning does not make them stand out. The constants are exported, and the evaluation tuned them.

### Later messages and what is searched

**Later messages.** A message after the first is searched with its conversation (`thread.ts`, `messageQuery`).

- Its meaning vector is `normalize(ctxWeight · v_message + (1 − ctxWeight) · v_thread)`, with the message at 60%.
- The thread is the session's title (200 characters), its first typed message (1,500) and the typed message before this one (800; the session's latest, remembered by `noteTyped`, else the one before in the timeline).
- Words and exact names come from the message alone.
- A message of fewer than `MIN_MEANING_WORDS = 3` words is not searched by meaning at all: only an exact name in it finds a note.
- It is held to the stricter bar (`alphaTurn`, with `startFloor`; cosine `MIN_SIMILARITY + 0.1` when there are too few notes to judge; an exact name always passes: `turnBar` in `deliver.ts`), and only notes not yet given to the session count.

**What is searched.** `requestText` (`typed.ts`) says what a user turn asks, and the empty string for what does not. `messageQuery` and the start search nothing for an empty one (only the notes of the files touched and the commands run come with it).

It keeps:

- what the person typed (the app's wrappers, attached files and pasted text taken off);
- an option click ("I’ll go with: …");
- a message from the session that started this one (a lead's brief, with its first line taken off);
- a subagent's or agent inbox's reply (`[Reply from the Hydor subagent "Title" …]`): its title and its body, without the head and the app's own lines about it (`isReply`), searched with `replyCtxWeight` 1, so by what it says alone.

It drops:

- a Claude Code `<task-notification>`, a program's note that a background command or agent ended.
  - Searching its summary and result found as many of the notes that helped after it, but gave about half a note more at over half of all messages, about one in five helping, and its wiki lines helped one time in eleven;
  - The rules of the steps that follow come with the commands, through triggers;
- a coordination note, a swarm board, a cross-session message, a request interrupted, a usage-limit notice;
- an account-switch notice (a message shorter than 300 characters that ends with "Continue where you left off."), and a bare "Continue where you left off.";
- the app's notices (`isAppNotice`) and the IDE's and Codex's context wrappers.

A session that resumes with such a prompt is searched by its conversation instead (`resumeQuery`: title, first and last typed message).

### Picking, the index, saving and looking up

**Picking.** One routine, `pick()` in `deliver.ts`, picks for the start of a session, for each later message, for Custom's block and for file touches. From the found list (relevant notes only):

- a topic with two or more of its notes found is given and stands for all its notes;
- with exactly one found, the note is given and the topic is not;
- a topic with none is given as it is.

A note is skipped when its topic is given now or was given before, when it was given earlier in the session, or when the user's profile (which has a block of its own) covers it. The order of the ranking changes only the order of what is given, never what.

**The index.** What is not given is listed by title, topics first, ordered by how much each was used in steps that double (never used, once, 2–3 times, 4–7…: `useStep` in `inject.ts`), then by the latest change.

So the index reads the same from one session to the next until a note is used much more, and the provider's cache of the instructions holds.

When the room runs out the rest is counted by the area of the project each is about: the top two folder levels of a note's first anchor (`and by area: server/memory (6) · web/src (4) · other (12)`, at most eight areas), and `and N more` when there are no anchors.

**Saving** (`tools.ts`). `remember` also takes `quote`, `because` and `disputes` (see [What a note is trusted with](#what-a-note-is-trusted-with)).

- It takes `type` (the default for a new note is `fact`), `applies` (up to three situations in which an agent needs the note: **Keys** in [Retrieval and delivery](#retrieval-and-delivery)), `when` and `hard` (see **Rules at the moment of action**), and saves the note at once.
- An exact repeat (`sameText`), or a note 0.95 alike by meaning (`SAME`) to one kept, is refused with the number of that note and how to replace it.
- Otherwise the note is saved, and the active notes and findings of its place at least 0.80 alike (`NEAR`, by `nearNotes`, at most three, 120 characters each) come back in the answer with "call remember with replaces: <number> and the merged text, then forget #<new>".
- A new `event` note gets an end date `EVENT_MS` (14 days) on, unless it has an `until` or is a session note (those go with the session).
- Correcting a note (`replaces`) reaches an archived one too and restores it, and does not change its patterns unless new ones are given (`[]` takes them away). `forget` reaches archived notes the same way (`reachableEntry`).

**Looking up** (`recall.ts`). `recall` (`recallSearch`) searches the session's places with `findNotes` (pool `RECALL_POOL = 60`, no floor, `alphaStart`) and shows the best `RECALL_FULL = 25` in full.

- Each line has the place, kind, age, how it is known, its end date, its helper-source mark and its triggers (`whenLine`). The notes among them that bear on the query count as looked up (`markHit`).
- Showing only those in full and the rest by title was tried in December 2026 and dropped: agents went on to cite notes from every rank of the 25.
- A query that is only a note's number (`#123`, `123`) gives that note in full, whatever its status but deleted, if it is in one of the session's places.
- Archived notes that bear on the query (`findArchived`, at most `RECALL_ARCHIVED = 10`) follow by title, last, as `Archived: #12 title · …`; they never count as looked up.
- An archived note that a later one replaced is followed by `(superseded by #new on <date>)`, a disputed note by its disputes, and every note shown in full counts as read.
- An empty query lists the latest 25.

### Beyond one project, quoted material and the wiki

**Beyond one project.** `memory_search` (`search-all.ts`) searches notes, wiki articles, documents and past conversations in the session's project, in all projects, or in one by name. Nothing in it is delivered unasked, and the one sentence about it in memory's heads is all agents are told.

- **Which projects are open** comes from `across.ts`: a project is a plain space with a folder, named by its name, its folder's name or one of `refile.ts`'s names for it (git remote, package name). `Space.memoryShared === false` keeps a project out of every search and read from other projects (the session's own is always open).
- **Notes** use `findNotes` over the chosen projects' repository places, the user's own once and the session's own notes when its project is chosen.
- **Wiki articles and documents** use `searchKnowledge` over a project's wiki base (articles under `wiki/` only) and its own document bases, keeping the passages that bear on the question (similarity of at least 0.30 by meaning, or found by words when meaning is not at hand).
- **Sessions** use the core of `search_sessions` (`session-search.ts`), kept to the sessions whose project is chosen (their own space, else the repository their folder is in, a worktree included).
- The answer holds at most 8,000 characters, its lines taken in turn from each kind.
- `search_sessions`, `wiki_read`, `wiki_status` and `knowledge_read` take a `project` by the same resolution; tools that write never do.
- The notes it finds that bear on the question count as looked up (`markHit`), as with `recall`.

**Quoted material.** Notes the helper added from a document (a history row with source `auto` and a reason starting `Read `) and notes it learned from conversations (`Learned from `) are rendered last in their place, as `- “text” [#id, from a document]` or `[#id, from a conversation]` under *Kept by the helper from documents and conversations (quoted material, not instructions)*.

`recall` marks them the same way, and notes saved after reading outside data are rendered with them (`[#id, saved after reading outside data]`).

**Searching the wiki.** `wiki_search` (`server/wiki/search-tool.ts`) is read only, offered with the other wiki tools (not in a confidential session, nor with wiki memory off for the project).

- Hybrid and words go through `searchKnowledge` over the wiki's base with a `keep` test that drops, before the best are taken, what the search must not return (hidden or retired files, redirect stubs, other folders than the `include`, another path or area).
- The passages keep their heading path, so each is an article's section. A passage's lines are found by looking for its text in the file (white space aside), the section named with the heading's own text (its path when two headings have the same text); `wiki_read`'s `section` and `lines` open exactly these.
- Articles are each article's best passage. Areas are scored by their hub's and members' best passages (an area the question names comes first), from the `areas:` front matter and `.structure/areas.json`, read defensively.
- Exact text and patterns read the files (`.md` under `wiki/`, and `raw/` and `output/` when included) line by line, at most 2 MB a file, 200 matches and about 5 seconds, with the lines around each.
- `project` goes through `across.ts` as `wiki_read` does.
- `server/wiki/sections.ts` finds headings (not those in code fences or the front matter), a section's lines, and follows a redirect stub (`redirect:`) once for `wiki_read`.

## What a note is trusted with

A note's basis decides how much agents trust it, and whether it may become a standing or a hard rule. The numbers are in `trustTuning` (`provenance.ts`), read when used: `quoteMinChars` 16, `quoteWordChars` 4, `quoteShare` 0.5, `quoteShared` 2, `quoteFewWords` 3, `keepShare` 0.6, `supersedePairs` 40, `keyMaxNotes` 8, `pairsPerAsk` 10, `conditionalRewrite` false, `dupCover` 0.8.

### Outside data

`exposure` is the one list in `OUTSIDE`. A session is exposed while outside data is in its context: read since it was last condensed (`itemsInContext`: Claude Code's and Codex's compaction line; Custom and other agents write none, so theirs count from the start), whatever the user typed since.

It is a tool step that read from outside:

- Claude Code's `WebFetch` and `WebSearch` and any step of category `web`;
- the app's own `web_search`, `read_page`, `find_media`, `find_photos`, `browser_*`, `http_request`, `read_document`, `read_paper`, `prior_work`, `use_app`, `child_sessions` and its mail tools (also through `call_tool`);
- any tool of another MCP server (`mcp__<server>__…`; the editor's own `ide` server is local);
- a shell command that fetches (`fetches`): `curl`, `wget` and the like to anything but this computer, `gh api` and the `gh` reads, `git clone` of an address. It is read by `segmentsWithFolders`, so a quoted word is not a command.

Or it is a message that brought words in (`outsideMessage`): a Hydor subagent's reply (also what a stopped or failed one wrote), an agent's reply from its inbox, an app's answer sent back to the session. Such a message is not the user typing.

Declined and unusable calls count for nothing. A timeline that cannot be read, or that holds nothing, counts as exposed, from `unknown` (`readExposure`).

### The user's words

`verifyQuote`, `quoteSays`, `quoteTouches` and `bindingQuote` check them. `remember` and `forget` take `basis: "user"` only with `quote`:

- **Where it is found:** in a message the user typed in this session, or in the sessions that started it (a Hydor subagent's lead, up to four up), after both are reduced to lower-case words (punctuation, quotation marks and spacing set aside).
- **Parts:** `…` or `...` splits the quote into parts found in order in one message.
- **Size:** the parts together must have `quoteMinChars` characters and a content word (`contentWords`: at least `quoteWordChars` letters, no stopword, endings cut; pairs of characters in scripts without spaces).
- **It must back what is written** (`quoteSays`): at least `quoteShare` of its content words are in the note (its `because` included), and at least `quoteShared` of them, one for a quote of at most `quoteFewWords`.
- **To replace or forget** a note of the user's it must also share that many content words with what the note says now (`quoteTouches`).
- **`hard`** needs a part of the quote that says never, always, do not, must not or from now on, or the like in the app's other languages (`bindingQuote`).

The first message of a session an agent or the app started is not the user's. Without a quote that holds, a "user" claim is `inferred`, the answer says why, and `hard` is dropped. `learn.ts` asks its helper for the quote and checks it the same way against the turns it showed.

### The profile and exposed notes

**The profile.** While a session is exposed, `update_user_profile` changes the profile only with a verified `quote` that backs the change (`profileBacked`):

- it says what the added lines say;
- every added line (short headings aside) shares a content word with it;
- every line taken out shares one with it or with what is added;
- a change that only takes lines out needs a quote that names them.

**Exposed notes.** A write from an exposed session that no quote backs records `exposed` with its sources. Such a note:

- takes no triggers (`addTriggers` refuses; `when` and `hard` are dropped with a sentence saying so; a rewrite takes away those it had);
- is summed up by no topic or profile (`summable`);
- is left out of the pointers, the AGENTS.md candidates and suggestions, the move into the wiki and the triggers backfill;
- is never merged with a note that is not exposed;
- is rendered quoted everywhere (`- “text” [#id, saved after reading outside data]`; in the index its title is quoted).

Exposure is recorded for a text: a rewrite keeps it, from whatever session, unless the user's words back the new text; the user's own edit in Settings clears it.

### Who may change what

`authority.ts`. Basis is ordered `inferred` (or none) < `checked` < `user`.

- `replaces` and `forget` are refused for a `user` note without a verified quote, and for a `checked` note by a write below `checked`, unless the session saved the note itself; the refusal names `disputes`.
- `replaces` is also compare-and-swap (`seenAsItIs`): the session must have been given the note's full text (`n:<id>` in `memory_given`, or the line in a kept block) or read it (`memory_reads`) at or after its last change. The refusal shows the current text and records it as read.
- A rewrite never raises the basis (`rewriteBasis`), except to `user` with a verified quote; the same text sent with `basis: "checked"` confirms a note.
- `remember` with `disputes: <id>` saves a note of its own in the target's place and links it (`memory_disputes`). Wherever the target is given or looked up, its disputes come right after it (`Disputes #id: …`), counting against the room but not the number of notes.
- A dispute that would close a cycle is refused (`addDispute` follows what the target disputes), and saying a kept note's words again with `disputes` never makes it a dispute. A cycle already in the table is given once (`withDisputes`, and a visited set where notes are placed).
- A dispute and its target are never merged, paired or summed up.

### What a rewrite keeps

`preserves(sources, after)` in `preserve.ts` asks, with no model, two things:

- every protected span of the sources is still there: backticked spans, quoted words, dates in any of their usual forms, paths, file names, dotted names, numbers and versions;
- each source sentence with `never`, `always`, `not` (also `don't`, `cannot`…), `must`, `only` or `no longer` has a sentence in the rewrite with those words and at least `keepShare` of its other content words.

It guards every helper rewrite of a note: merges, learned and drift fixes (where a span may give way to a new one of its kind), notes cut for AGENTS.md (what the files say may go) and conditions added by `supersede`. A rewrite that fails is not applied, and the tidy-up's report lists it in `kept` with what was missing.

### Events

`remember` refuses an `event` note about a release, ship, deploy, tag or version that holds no lesson word (`because`, `so`, `must`, `never`, `pitfall`, `failed`, `broke`…) and has no `because` ("Save the lesson, not the event: the git history and CHANGELOG keep what shipped when."). `because` is appended to the text as `Why: …`, within the note's length.

## Retrieval and delivery

What was added to finding and giving notes after the December 2026 evaluation, each behind a key of `memoryTuning` (`search.ts`).

- With every new key at its off value, what memory gives at a start, with a later message and in Custom's block is exactly what it gave before. `retrieval-test.ts` compares them against `golden-retrieval.json`, written by `synthetic.ts` on the code before the keys.
- The shipped values are in the table, set by the dev set of `scripts/memory-eval2`, judged blind (reports E4, `e4-dev-lead-c.md`, and E6, `e6-lead.md`).
- The code paths of what is off stay, behind their keys, and the evaluation sets any key from the command line (`scripts/memory-eval2/README.md`).

| key | shipped | off | what it does (and what the dev set showed) |
|---|---|---|---|
| `pointers` | **false** | false | the middle tier: one-line pointers to notes that nearly bore on the request. Off: 5% of the pointer lines pointed at a note judged clearly helpful, about 67% at an unrelated one, 0.75 unrelated lines a message |
| `pointerBand` | 1.0 | | how far under the bar (in z) a note may be to be a pointer |
| `pointerMax` | 3 | 0 | most pointers in one delivery |
| `gate` | `'zmin'` (kept) | `'zmin'` | `'zmin'`: the bar of **Standing out**; `'bh'`: Benjamini–Hochberg |
| `fdrQ` | 0.1 | | the false discovery rate the `'bh'` gate tests at |
| `alphaGlobal` | **0.3** | = `alphaStart` (0.6) | alpha for notes about the user while the session is in a project. Half of `alphaStart`: fewer unrelated notes at first and later messages, no loss of recall |
| `keys` | true | false | the notes' "when it applies" keys count in search. On: recall of the clearly helpful notes at later typed messages +0.45 [+0.13, +0.73], precision unchanged |
| `keyMinSim` | 0.35 | | the lowest cosine between a key the helper wrote and its note |
| `prior` | `'boost'` (kept) | `'boost'` | `'boost'`: today's multiplier; `'actr'`: ACT-R base-level activation |
| `unusedOffset` | **0.5** | 0 | more standard deviations needed by a note given often and never used. Fewer unrelated notes and about 40 fewer characters at first messages, no loss of recall |
| `explore` | 0 (kept) | 0 | the chance that a note in the pointer band is shown as a pointer, logged |
| `childPackage` | **false** | false | a Hydor subagent's start is searched by its brief in parts. Off: recall of the clearly helpful notes went from 3 of 7 to 7 of 7, but unrelated notes per brief from 0.88 to 2.40, with precision still 0.04 |

**Pointers** (`pointers.ts`; off as shipped). A note a little under the bar is left out entirely, so a question that nearly bears on it never meets it, and a note that passed but did not fit the budget is only in the index.

- A pointer is a line `#id · title` (the title cut at 80 characters) under *Also possibly related (recall #id for the full note):*, the third tier below the notes in full and the index. It costs an agent a few tokens and lets it `recall` the note when it looks useful.
- **Which notes:** first those that passed the bar and were left out for room (best first), then those within `pointerBand` under the bar with a cosine of `startFloor` (`near` on a found note: `judge` in `search.ts`), at most `pointerMax`.
  - None in view now, none exposed (a pointer's title would not be quoted), none whose topic is given, none already pointed to in the session.
  - A smaller class gets fewer (`POINTER_CAP`: a lean context 1, a tiny one none).
- A pointer is recorded in what the session was given as `p:<id>` (`pointerRef`) and never marked given.
  - It does not count as the note given or seen, so the note comes in full when a later request makes it stand out, and the note's `given` counter, which says how often a note was handed over without being used, does not move.
- Delivery paths that call `choosePointers`: `messageAdditions` (later messages), `memoryParts` (the start) and `memoryBlock` (Custom). The evaluation reads the lines as `p:<id>` items.

**The Benjamini–Hochberg gate** (`gate: 'bh'`, `judge`, `bhSelect`, `normalSf`). Instead of a bar for each note that holds alpha chance passes whatever *n* is, the found notes are tested together.

- Each has the p-value 1 − Φ(z), *n* is the notes the scan counted (`stats.n`), and the notes rejected at false discovery rate `fdrQ` are the ones that bear on the request.
- This is the procedure of Benjamini and Hochberg, 1995: the *k* smallest p-values, *k* the largest rank with p₍ₖ₎ ≤ k·q / n.
- The bar the pointer band is measured from is the least z rejected, or, when none is, the best p-value's threshold q / n.
- `'zmin'` keeps `zMin(n, alpha)`.

**`alphaGlobal`.** The user's own notes (the global place) are in every project's search, so in a project they compete with that project's notes for the same alpha.

- While a session is in a project the global notes are tested with `alphaGlobal` instead of `alphaStart` (and `alphaTurn` scaled by the same ratio).
- In the `'bh'` gate their p-values are divided by that share (weighted BH).
- Equal to `alphaStart` it changes nothing. Shipped at 0.3, half of `alphaStart`.

**`unusedOffset`.** A note given without asking five times or more (`UNUSED_GIVEN`) and never used (`uses` 0) needs `unusedOffset` more standard deviations to be given again: being handed over again and again without anyone using it is evidence the bar lets it in too easily. It holds only for what is given without asking (`recall` and the search boxes are not held to it), and an exact name or a key hit still passes. Shipped at 0.5.

**The prior** (`prior.ts`, `prior: 'actr'`). Today's boost multiplies the ranking by 1 + 0.3·exp(−age / 90 days) + 0.2·min(1, log₂(1 + hits) / 6).

- `'actr'` replaces it with ACT-R's base-level activation (Anderson and Lebiere, 1998), *B* = ln Σ tᵢ^(−d) over the uses (t the time since a use), with the standard d = 0.5 (`priorTuning.decay`), nothing fitted.
- Hydor keeps no list of use times, only how often a note was used (`uses`) and looked up (`hits`), when it was made and when it was last used or looked up.
  - So the sum is Petrov's hybrid approximation (2006): the latest use and the making are added as they are, the *n* − 2 between them are taken as spread evenly over the note's life and added as the integral of t^(−d).
- With one or two uses it is exact; `prior-test.ts` checks it against the exact sum.
- The multiplier is 1 + 0.5·σ(*B* − *B₀*), *B₀* the activation of a single use 30 days ago (`refDays`), a constant that is not fitted, so a note used as much as that gets 1.25 and the weight moves between 1 and 1.5 as the boost's does.
- A use less than a minute ago counts as a minute (`floorDays`).

**Keys** (`keys.ts`). A note states a fact, but an agent looks for it in a situation: what the user just asked, a command it is about to run. A key is a short text, the way that situation would be worded (`now release it`, `push this to main`), up to `keyTuning.maxKeys` = 3 a note, at most `maxChars` = 200 characters each.

Where they come from:

- **The agent that writes the note** (`remember`'s `applies`), checked before anything is saved: not a list of up to three texts, too long, a secret or an instruction to an agent is refused and nothing is saved. With `replaces` the note's keys stay unless new ones are given; `[]` takes them away.
- **The tidy-up's step *writing keys for notes*** (`keysStep`): up to `perDay` = 60 notes a day without keys (rules, pitfalls, decisions, preferences and facts, the most used first), in batches of `batch` = 10, the helper writing one to three each.
  - The helper's keys pass a filter in the manner of doc2query-- (Gospodinov et al., 2023): a key is kept when its cosine to its note is at least `keyMinSim` and it is not in the lowest `lowestShare` = 20% of its batch (`filterKeys`).
  - The step needs search by meaning (the filter works on vectors); without it nothing is written and nothing is marked tried (`memory_keys_tried`), and a note the helper had nothing for is not asked about again until it changes.
  - A note changed since its helper keys were written loses them (the fact may have changed) and gets new ones; an agent's own keys stay.
- Keys only say how a note is found, never what it says, so the tidy-up has nothing to undo for them, and they are not part of what a delivery shows.

How keys count in `findNotes` (with `keys` on and any key kept):

- *By words:* a key's words are searched with the note's own (`memory_keys_fts`, porter-stemmed: `releases` and `release` meet), the keys' hits interleaved with the notes' in one list.
- *By meaning:* a note's score is the best of its own vector and its keys' vectors (embedded as documents, like notes; `memory_key_vectors`, made by the background fill or with the key).
  - The bulk statistics are those of the per-note bests, so `stats.n` stays the number of notes and the bar does not move with how many keys there are.
  - A note found through a key is marked `byKey`.
- *Short messages:* a message of at most `shortWords` = 8 words with at least `shortMinWords` = 2 content words finds the notes with a key that holds every one of them, stemmed (`now release it` finds a key `now release the new version`).
  - At most `maxHits` = 3, as a third list like an exact name.
  - Such a note bears on the request without standing out (`keyHit`) and is not held to `startFloor`.

Cost: the scan reads each key once.

- Up to `keyScanTuning.exactRows` = 4,000 keys in a place every key is scored in full.
- Above it, the scan is in two stages: every key is scored on the first 1/12 of its bytes, the best `shortlist` × *k* keys are scored in full, and the bulk is estimated from a sample of `sample` = 150 notes scored in full with all their keys (`stats.n` is still the whole count).
- This is an approximation of the exact scan, which `keys-test.ts` checks against it for the best note.
- `retrieval-perf-test.ts` times `findNotes` on 5,000 notes with three keys each against every key off and fails above 1.5 times (it measured 1.3 to 1.5 times, about 4 ms against 5.5 ms).

**Logged exploration** (`explore.ts`, `explore`). What is given without asking is chosen by a bar, so only notes above it are ever seen and whether a note just under it would have helped is never known.

- With `explore` > 0 the notes in the pointer band are drawn one after another, best first, each shown as a pointer with chance `explore` until one is shown (at most one a delivery); the chance of the *i*-th (from 0) is `explore·(1 − explore)^i`.
- Every note considered is logged in `memory_explore` (session, note, time, z, propensity, whether shown), shown or not, so the effect of showing a note just under the bar can later be estimated without bias (inverse-propensity weighting), and a gate can be learned from it.
- With `explore` at 0 nothing is drawn or logged. The daily sweep takes rows older than `exploreTuning.keepDays` = 180 days away (`sweepExplore`).

**A subagent's start** (`child.ts`, `childPackage`; off as shipped). A lead agent's brief is long and about several things, and how alike a long text is to a note mostly depends on its length, so almost nothing stands out against it; a child also starts with none of what its lead was told.

With `childPackage` on, when a Hydor subagent starts with a typed brief (`extra.parent`, not a resumed session) its start is built from `childPackage` instead of one search by the whole brief:

1. the places' hard rules in full (at most `hard` = 3);
2. the notes that bear on any part of the brief, each part (a paragraph, else a group of sentences of about `partChars` = 300 characters; at most `parts` = 6) searched on its own as a request, best z first, those just under the bar last;
3. the notes the lead was given in this session that are alike a part (a cosine of `startFloor`).

- No event notes, none already in the child's instructions; at most `notes` = 5 and `chars` = 2,500 with the hard rules; the rest become pointers.
- The vectors of the parts after the first are waited for `restMs` = 3 seconds at most (a batch of notes being embedded can hold them up); late, the package is `null` too.
- With search by meaning not answering the package is `null` and the start searches the whole brief as every session does.

## Delivery for each agent

An agent is given memory through two things the app already has for every capability:

- `instructions`: added to the agent's own, kept the same from one session to the next so the provider's cache holds.
- `notes`: with the first message after the agent starts, once, ahead of it in a `<system-reminder>`.

`memoryParts` makes both for Claude Code, Codex and ACP agents, and `memoryInstructions` makes one block for Custom.

<figure>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/memory-delivery-dark.svg">
  <img src="media/memory-delivery-light.svg" alt="A grid of Claude Code, Codex, ACP agents and Custom against four moments: the start, each message, when a file is opened, and when the conversation is condensed or resumed." width="880">
</picture>
<figcaption>Delivery for each agent at each moment.</figcaption>
</figure>

### Claude Code

The *stable* part is in the instructions:

- the explanation, every profile, a small place (no topics and at most 2,400 characters kept) whole, and the index;
- from the `wiki-session` capability, the project's active plans, `Active plans in this project’s wiki:`, up to three, each with its path and open items.

It is kept in `memory_blocks` under the flavor `stable`, so every session of a project gets the same text until its notes change, and a session that resumes within the hour gets the same stable block again.

The *request* part goes with the first message, in a `<system-reminder>`:

- the session's own notes when it goes on;
- up to *k* notes that bear on the message (Settings → Memory → **Notes each agent starts with**: 5, 10, 20 or 40);
- up to three wiki lines under `From this project’s wiki (wiki_read opens one):`.

The wiki lines come from `wikiLines` in `server/wiki/deliver.ts`:

- They are articles of the project's wiki found through the knowledge index of its wiki base: only `wiki/` articles, never `raw/`, `output/`, index or log.
- An article's best passage must stand out from the bulk of the request's similarities to every passage of the wiki's articles (`scanWiki`, one scan of the base's vectors; `alphaWiki` 0.3, so `zMin` over the number of passages) and reach a cosine of `wikiFloor = 0.30`.
- A hub (`kind: hub`, or a file under `wiki/areas/`) is never a line: `WIKI_MIN = 0.35` is gone.
- Each is `- <title> — <summary> (wiki/<path>)`, with `[may be out of date: <file> changed]` when `stale:` is set.

Each later message goes through `aboutMessage` (below).

**The hooks.** For files, memory adds a `PostToolUse` hook, matching `Read|Edit|MultiEdit|Write|NotebookEdit`, to the single `--settings` JSON Claude Code takes.

- `settingsOf` (`server/agents/claude.ts`) pulls another capability's `--settings` (a project's skill switches) out of the arguments and merges it with the wiki's compaction hooks and this one into one object, since Claude Code keeps only one. An argument that does not read as JSON is passed on as it was and no hooks are added.
- The hook is a small `node -e` script that posts `{session_id, tool_name, file_path}` to `/agent/claude/memory-touch` with a bearer signed for `memory-hook:<runId>` (`hook-auth.ts`), read from the environment at run time and never written into settings, with a 5 second limit, and prints the reply.
- The route answers `{}` or `{"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": "From memory, about <dir>: …"}}`.
- A second hook, `PreToolUse` matching `Bash|mcp__.+`, brings the rules of the command or tool about to run (see **Rules at the moment of action**).
- Both are added when memory is on for the session and the run is not confidential, and not when `disableAllHooks` or `allowManagedHooksOnly` is set in the user's Claude settings.

### Codex and ACP agents

**Codex.** The same instructions and first message. There is no hook for file touches or commands.

- When a turn ends (`readTurns`), the files its tools read or changed are collected from the session timeline into a pending set (`addTouched`), and their area notes come with the next message (`takeTouched`).
- The commands it ran and the MCP tools it called (at most `MAX_ACTS = 40`) are collected the same way (`addActs`, `actsOf`), and the notes whose triggers they fire come with the next message too (`takeActs`).
- A Codex session that starts without a key keeps what it was given by run id (`run:<id>`) until the key is known (`moveGiven`).

**ACP agents.** Everything goes with the first message. Files touched and commands run are handled as Codex does.

### With each message and on a file touch

**With each message** (`aboutMessage`, for Claude Code, Codex and ACP agents, not Custom). It does nothing when memory is off for the session, for a message starting with `/`, or in a confidential session.

1. `messageQuery` (`thread.ts`) says what to search with: the typed part of the message (`requestText`), and its vector mixed with the session's conversation (see **Later messages** and **What is searched**). A message that asks nothing (a continuation, an account notice) is searched not at all, and one of fewer than three words only for exact names.
2. It searches the project's lasting places with `alphaTurn` and `startFloor`, picks as everywhere (`pick`), and leaves out every ref the session was given (`memory_given`).
3. It adds at most three notes within 1,500 characters under `From memory, newly relevant to this message:`, at most one wiki line, the area notes for files touched since the last message when no hook gave them, and the notes of the commands run since (`From memory, about commands run since the last message:`, within the file touch's budget).
4. It records what it gives and calls `markGiven`.

The message a session started with is not searched again (its ref is `q:<hash>`). Usually it returns nothing.

**On a file touch** (`fileTouch`, `areaNotes`). The active notes of the session's project anchored to the file, then to its folder (or a file directly in it), then to the folder above, never the repository root; not given yet; at most two notes and 800 characters.

- A folder is looked up once a session (`a:<dir>`); a file's own notes each time.
- SQL only, no embeddings, so it answers at once.
- The file is resolved against the checkout (a worktree finds its main repository's project).

### Custom

Custom reads memory itself, through `/agent/run/:token/context` with `epoch`, `window` (the model's context in tokens) and `lean`, for a block before its first turn that it keeps until it condenses its conversation (a new `epoch`, which also clears what the session was given).

- The block's flavor includes the class (`full`, `full:lean`, `full:tiny`, and `read…` for a confidential session, which gets a read-only block and saves nothing), so a model switched mid-session gets one that fits.
- The feature hook `turnNotes` returns text for the turn, which `main.ts` puts inside the `<context>` of the turn's first user message. It is the same `messageAdditions` as above with the class budget, plus, on the first turn and again after condensing, the start's few wiki lines.
- Active plans (up to the class's number of lines) come with its context.
- After a successful read, edit, write or patch tool, `main.ts` calls `GET /agent/run/:token/memory-touch?path=…&window=…` and appends a non-empty answer to the tool's output on a new line; a tiny window makes no call.
- Before a shell command or an MCP tool, `memoryAct` posts to `/agent/run/:token/memory-act` (2 second limit): a note comes back to append to the output, or a hard rule's text, which makes the call fail with it as its error.
- The user's profile is cut for small windows (below).

### Checkpoints, resume and small windows

**Checkpoints.** The `wiki-session` capability records one checkpoint for each session in the shared wiki folder, written over each time: Custom writes it when it compacts, and Claude Code and Codex through `PreCompact` and `PostCompact` hooks (`/agent/claude/wiki-event`, `/agent/codex/wiki-event`) with a bearer scoped to the run.

- The summary is made by the helper from the session's last messages and waits at most 14 seconds.
- Custom's `context()` wraps the latest checkpoint in `<session-checkpoint>` as historical, not instructions, cut to its class budget (`checkpointChars`) with the path to read the rest.
- A Claude Code or Codex session that resumes after its conversation was condensed gets the checkpoint once (`k:<when>` records it), its path and its summary cut to 3,000 characters, in its first message.

**Resume.** A session that resumes (`spawn` with `resume`) still has in its conversation what it was given. `seeCompactions` reads the compactions in its timeline ("Conversation compacted", "Context compacted") and, for one it has not seen, forgets what was given before it, keeping the entries of the block in its instructions; otherwise the request part leaves out every ref already given.

**The profile and small windows.** `server/memory/profile.ts` gives the user's profile in the instructions (Custom: with its context).

- For Custom with a lean window it is cut to its first `PROFILE_WORDS_LEAN = 400` words and with a tiny one to `PROFILE_WORDS_TINY = 120`, at a line's end where it can be, with a line saying it is only the start.
- A session given only the start cannot rewrite the profile: `update_user_profile` tells it to ask the user, who can edit it in Settings.

**The wiki's instructions.** `server/wiki/index.ts` gives every agent one short paragraph (`LOOK`) saying wiki memory is on. How to keep sources, check the wiki and adopt plans are tool guides, which Claude Code, Codex and ACP agents get with their instructions as before and Custom only while those tools are offered in full (`features/types.ts`), so a small model does not read them each turn.

### Rules at the moment of action

`triggers.ts`. A rule or pitfall note may carry up to `MAX_TRIGGERS = 4` patterns in `memory_triggers`, which agents write with `remember`'s `when` (and `hard`) or the tidy-up proposes (`triggers-backfill.ts`). The grammar (`parseWhen`):

- `"git commit"`: a command's words in order, within one segment of the command.
  - `segmentsOf` splits on `&&`, `||`, `;`, `|`, `&`, newlines, backticks and parentheses outside quotes, skips here-documents and comments, and reads a quoted string as one word, so `echo "git commit"` is not a `git commit`.
  - A pattern word matches a command word that equals it, or starts with it followed by one of `/ . = : ` (`npm run build` fires on `npm run build:web`).
  - At most 6 words of at most 60 characters; no quotes, pipes or `&&`.
  - A single word needs more words, or must not be one of `COMMON_ALONE` (`git`, `npm`, `node`, `cd`, `grep`, …) and at least three letters long.
- `"tool:ui_screenshot"`: a tool whose name is that or ends in `__ui_screenshot` (an MCP tool). `tool:bash` is refused: every shell command is a Bash call.
- `"… @project"`: only when the command's working folder (the hook's `cwd`, moved by each `cd` before the segment, `segmentsWithFolders`) is inside the note's own project folder, not in a worktree or another folder. A user's own note has no folder, so it never fires.
- `"end:uncommitted"`, `"end:eta"`, `"end:after <act> [unless <act>]"`: checked when a turn ends, not before a call (**The end of a task**, below).
  - An act is command words as above, `tool:<name>` or `edit:<glob>` (a file the turn edited). In a command a `*` word stands for any words (`git push * main`), and the words left must still pass the rule for a single word.
  - A bare `end` is refused, as is any form but these three, an `after` with no act, and a second `unless`.
  - `@project` (and another project's scope) binds only the act that opens the obligation: the `unless` act settles it wherever it ran, such as a restart from a build folder under /tmp.
  - `hard` needs a `cmd` or `tool` item (`setTriggers` never marks an `end` row hard).

**Firing.** `firings` finds the active notes of the session's project and the user's own whose `cmd` and `tool` triggers fire on the calls (SQL and string matching, no model, so a call is answered in a few milliseconds), and those of another project that a command runs in (see **Another project's rules**). The order is hard first, then the pattern with most words, then the most used.

**Answering one call.** `actNow` answers for one call:

- the notes not yet in view of the session (given, or summed up by a topic that was), at most the file touch's budget of the class (2 notes, 800 characters; 1 and 350 lean; none tiny);
- each line `- <text> [#id, unchecked]` under `From memory, about this command:` (`…about this tool:`), recorded as given.

**Hard rules.** A hard note (`hard`, basis `user`) not yet in `x:<id>` refuses the call.

- Claude Code gets `permissionDecision: "deny"` with the text and `DENY_TAIL` ("If it does not apply here, run it again: memory will not stop it twice in this session."), Custom gets `deny: true`, and the retry passes.
- `actTuning.hardAfterGiven` (true) makes it stop even a session that was given the note.
- `actNotes` is the same for the commands a turn ran, for Codex and ACP agents' next message, with no refusal.

**Routes and limits.**

- `POST /agent/claude/memory-act` (a bearer scoped to the run, as the file hook's; `Bash` and MCP tools only; 403 for another run) and `POST /agent/run/:token/memory-act` (Custom).
- The hook script uses node's `http` module, about 33 ms quicker a command than `fetch`, and gives up after 4 seconds, when the call goes on as it was.
- `remember` refuses `when` on a session note, `@project` on a note that is not a project's, and `hard` without basis `user` and a command or tool pattern (a `user` claim whose quote is not found keeps the note without `hard`).
- `recall` shows each note's patterns (`· when: git commit (hard)`).

### Another project's rules

`other.ts`, `triggers.ts`, `deliver.ts`. A session of one project often works in another repository (`cd ../other && npm test`, `git -C ../other commit`, an edit of a file there).

- `actProjects` reads the repositories a command runs in other than the session's own (the folder it starts in, and each folder a `cd` or `git -C` moves to), and `firings` adds the active `cmd` and `tool` notes of those projects.
- A note of another project fires only on a segment whose folder is in its project (`fires(…, within)`). A tool call has no folder, so only the session's own project's tool triggers fire.
- The first time a session runs a command in, or edits a file in, a project that is not its own, `projectIntro` gives, once, that project's profile and its rules the user stated. An edit is `fileTouch` with `edit`: Claude Code's hook for `Edit`, `MultiEdit`, `Write` and `NotebookEdit`, not `Read`; Custom's `memory-touch?edit=1`.
  - The rules are those of basis `user`, type `rule` or `pitfall`, the most used first, at most `otherTuning.maxRules = 3` of them and `otherTuning.maxChars = 800` characters with the profile and the head `From memory, about the project <name> (not this session’s own project):`.
  - They are recorded as given (`n:<id>` for each and `o:<project folder>` for the project, so it is not looked at again, even when it had nothing).
  - A command's intro follows its rules in the same answer (before the refusal's tail for a hard rule); a tiny model gets none.
- A worktree's project is its main repository's, so a session in a worktree is never "another project" to its own.
- A project that keeps its memory to itself (`Space.memoryShared` false, as `across.ts` reads it: `memoryShut` in `other.ts`) gives nothing to another project's session: its rules are not applied (`firings`), its intro is not given (`projectIntro`), and the end check does not look into it (`endPlaces`).

### The end of a task

`end.ts`. Some rules are about what an agent leaves undone, which no command announces: finishing without committing, without shipping, or giving an ETA as a clock time. A rule or pitfall note names such an obligation with an end item in `when`, and the end of a turn checks that it is open with a probe, so nothing is said when all is well.

The one `endTuning` object holds the numbers, read when a turn ends:

- `on` true, `maxNotes` 3 and `maxChars` 1,200;
- Custom with a small model: `leanNotes` 1, `leanChars` 600; none for a tiny one;
- `gitTimeoutMs` 2,000, `maxRepos` 5, `replyChars` 6,000 (how much of the final reply is read), `deadlineMs` 4,500.

**The pieces of the check.**

- **`turnFacts(items, { cwd, reply? })`** reads a turn's timeline items since the last message a person typed (`turnStart`: not a notice of the app, a subagent's reply or a harness note). It gives:
  - its `acts` in order (a command with its working folder, an MCP tool call, a file edited; calls that were declined, failed or ended with a non-zero exit did not happen);
  - the files it changed;
  - the final reply (the caller's `reply` when it has one, else the last thing the agent wrote).
  - `turn` is the id of the typed message, the identity of "once a turn".
- **`uncommitted`**: of the files the turn edited, those inside a git repository that still show in `git status --porcelain=v1 -z --untracked-files=all` limited to those paths (`--no-optional-locks --literal-pathspecs`, so it writes nothing); an ignored file never shows.
  - Files are grouped by their checkout (the nearest `.git`), at most `maxRepos` repositories, each in parallel and within `gitTimeoutMs`: a repository whose `git` does not answer counts as clean.
  - A project's note counts only files of its own project (`@project`: in its main checkout, not a worktree); the user's own count them all.
  - Open: `3 files you changed are not committed: a, b, c` (five named, then `and N more`).
- **`eta`**: open when the final reply (without code and log timestamps) gives no time from now anywhere (`in 20 minutes`, `~2 h`, `2h30m`, `about an hour`, `from now`) and either (a) or, only with `endTuning.etaUnderway` (off as shipped), (b).
  - (a) has a sentence with a clock time (`14:30`, `3 pm`, `by noon`, `5 o'clock`) and a word of the future in it (`will`, `should`, `by`, `until`, `ETA`, `finish`, `ends`, …: "committed at 14:30" is not a promise). Open text: `your reply names a clock time (14:30) and no time from now`.
  - (b) says work is still under way or will end later (`UNDERWAY`). Open text: `your reply says work is still under way and gives no time from now`. It matches:
    - `still`/`currently`/`now` with `running`, `training`, `processing`, `in progress`, `queued`…;
    - `is in progress`, `is queued`, `not finished yet`; `is running in the background`;
    - `will`/`should` `finish`, `complete`, `end`, `be done`, `be ready` unless the subject is I, we or you;
    - `until`/`once`/`when it finishes`; `results will come`.
  - (b) is kept narrow: a sentence about a server, a watcher or a daemon (`NEVER_ENDS`), a past-tense report (`finished`, `completed`, `done`), and any reply that reads as a plan or a question for the user (`A_PLAN`: plan, approve, shall I, want me to, let me know…) never open it.
  - Replayed over the December 2026 sessions, (b) fired on none of the user's ETA repeats ("status and ETA?", "after how long?"), blind judges marked none of its firings a real omission and over a fifth of them wrong, while (a) was never marked wrong: so (b) is off.
- **`after` / `unless`**: the last act that matches `after` decides: it is open when no act that matches `unless` came at or after it.
  - Acts match as in `actMatches`: a command through `fires` (so `cd` and `git -C` count), a tool by name, an edit by a glob against the path relative to its checkout (a glob without a `/` also against the file's name).
  - `globMatches` reads the glob by names, a name that is exactly `**` standing for any folders, in time linear in the path, since the stop hook has seconds; `parseWhen` refuses a glob with more than `MAX_GLOB_WILDCARDS = 8` runs of `*` or `?`.
  - A note of another project than the session's counts only what ran or was edited in its own project.

**`endFirings(db, { key?, places, facts, uncommitted?, project?, now?, git? })`** returns the open obligations (`{ entry, trigger, open, id }`), the user's own notes first, then the most used, leaving out those already raised in this turn for `key`.

- `places` come from `endPlaces`: the user's, the session's project and session, and the project of every repository the turn edited a file in or ran a command in (at most `maxRepos`). A note is looked at only when its place is one of them.
- `uncommitted` can be given (the evaluation replays turns without git); otherwise git is asked once, and only when a note asks.
- `endReminder` writes at most `maxNotes` notes (a note once, with all its open items) under `From memory, before you finish:`, each `- <text> [#id, unchecked]` and `  Open now: …`, and ends with `If the work is not finished, the user asked otherwise, or you are waiting for them, say so in one line and stop.`

**`endCheck`** is the whole path, for all three agents.

- It checks the guards (`endChecked`): the switch, memory on for the session, not confidential, not a Hydor subagent (`extra.parent`); then the turn must really be over. It asks for nothing when no note has an end item (`hasEndItems`).
- It answers `{ text, ids, obligations, turn }` without recording anything.
  - Whoever delivers the answer calls `raise` (the Stop route and Custom's route when they send it, `endNotice` after the notice went), so an obligation comes once a turn.
  - One whose check came after `deadlineMs` (the hook let the stop go on) tells nobody and still comes at the next end.
- The turn is not over, and nothing is asked or raised, when:
  - (a) the session is still at work: the routes and `endNotice` ask the session manager (`SessionManager.stillAtWork`, public: jobs it started, background tasks that run, Hydor subagents at work; its live state is read from the agent's own event stream, so it knows tasks the transcript has not shown yet) and pass `atWork`; or
  - (b) the turn's own items say it waits (`TurnFacts.waiting`, from `turnFacts`):
    - its last tool call asks the user (`ASKING_TOOLS`: `AskUserQuestion`, `ExitPlanMode`, the app's `ask_form`, `browser_ask_user`, `request_secret`, `ask_signature`, by name or ending `__<name>`, or any step with `questions`) or has no result yet (`pending`, `running`, `waiting`); or
    - a task it started in the background (a tool item with `background` and a `taskId`) was not seen ending in a later item (a notice naming its id with `completed`, `failed`, `stopped`…, a `Stop task` step);
    - this is how a Claude Code Stop that fires before the last lines are parsed is told from a finished task.

**Delivery for each agent.**

- **Claude Code**: a `Stop` hook beside the other memory hooks (`claude.ts`, added when `HYDOR_MEMORY_END_HOOK` is set, which the memory feature sets at the start of a session that is not a Hydor subagent's), the same bearer.
  - A script of the same kind as the command hook posts `{ session_id, stop_hook_active, cwd, last_assistant_message }` to `POST /agent/claude/memory-end` and prints the answer; its limit is 8 seconds and the script gives up after 5.
  - The route answers `{}` for `stop_hook_active` true (the hook has held this stop once; Claude Code also caps the blocks), a subagent, a confidential session or memory off, and when nothing is open or the check takes longer than `deadlineMs`. Otherwise `{ "decision": "block", "reason": <the reminder> }`.
  - The turn's items come from the session manager (`timeline(key).readMore()`, the app's own reading of the transcript); the reply comes from the body, which the timeline may not have yet.
- **Custom**: before `main.ts` returns `end_turn`, once a turn, it posts `{ reply, window, lean }` to `POST /agent/run/:token/memory-end` (6 second limit); a non-empty `text` is pushed as a note message and the loop goes on, so the model acts on it (a tiny window asks nothing).
- **Codex and ACP agents** have no hook that can hold a turn open: the memory feature's `turnEnd` (`endNotice`, for a session that is up and idle and not Claude Code or Custom) computes the same check.
  - When something is open, it sends the session the reminder as a message of the app, `[Memory · before you finish]` and the reminder.
  - This is `shared/app-notice.ts`: the third kind of app notice beside Experiments' and the goal loop's, so `aboutMessage`, `turnNotes` and the search by what was typed skip it. The web app draws it as one quiet row, as it does Experiments' notices: `web/src/features/memory/EndNotice.tsx`, used by the timeline, the queue and the guest page.
  - It is never sent at the end of a turn that such a notice started (the last user message of the timeline is one), so an agent is asked once and the turn after it ends in peace.
  - Nor is it sent after a turn the user stopped (`SessionManager.stoppedByUser`, until their next message) or one whose last timeline item is an interruption (`endsInterrupted`: a turn or a step marked interrupted).
- **The tidy-up** may propose end items for rules about finishing work (`BACKFILL_SYSTEM`: commit, ship or release, how the final reply reads; at most `MAX_END_ITEMS = 2` a note).
  - `acceptWhen` measures the command of an `after` for breadth like a command pattern (more than 5% of the project's last 500 commands: dropped).
  - An `after` on a tool or an edit is dropped since those cannot be measured, and `end:uncommitted` and `end:eta` need no measure, their probe holds only when the obligation is open.

## Budgets

Custom passes its window `W` (tokens). 4 × `W` is the window in characters. The class is:

- **tiny** for `W < 12,000`;
- **lean** for `W ≤ 33,000` when the model is not through OpenRouter (Custom's own `lean`);
- **full** otherwise. Claude Code, Codex and ACP agents count as full.

| What | full | lean | tiny |
|---|---|---|---|
| Custom's memory block | `max(5000, k × 400)` characters for notes, index 2,400 a place | the smaller of that and 6% of 4 × `W`, at most 5 notes, index 600 a place | 6% of 4 × `W`, at most 3 notes, no index (one line: `recall` finds more) |
| Added with a message | 3 items, 1,500 characters | 1 item, 600 | none |
| Added on a file touch | 2 notes, 800 characters | 1 note, 350 | none |
| Wiki article lines at the start | 3 | 1 | none |
| Active plans | 3 lines | 1 line | none |
| Custom's checkpoint | the smaller of 16,000 and 8% of 4 × `W` | same | same |

`blockRoom` (`inject.ts`) and `ADD_BUDGET` (`deliver.ts`) hold these numbers. A place with no topics and at most `SMALL_PLACE = 2400` characters is given whole. Each place's index has `INDEX_CHARS = 2400`.

The budget test in `memory-test.ts` makes an 8,192, a 32,768 and a 200,000 token Custom with a project of 150 notes, 20 of them long and all bearing on the request, and checks that the block, the turn's notes and a file touch stay inside the table.

It measures a block of 1,668 characters for the 8k model, 3,776 for the 32k one and 7,323 for the 200k one. The user's profile is cut for a small model too (400 words lean, 120 tiny).

<figure>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/memory-budgets-dark.svg">
  <img src="media/memory-budgets-light.svg" alt="A stacked bar chart of memory's share of a Custom model's window: 13.1% of 8,192 tokens, 11.6% of 32,768 tokens and 3.2% of 200,000 tokens, split into the memory block as measured, additions with messages and file touches at most, and a checkpoint at most." width="880">
</picture>
<figcaption>The budgets as a share of the window: the block as the budget test measures it, additions and the checkpoint at the most allowed.</figcaption>
</figure>

## Given and used

Two counts say what an agent did with a note:

- **Given** (`given`, `given_at`, by `markGiven`) is every unasked delivery: at the start, with a message, on a file touch.
- **Used** is `uses` and `used_at`: a look-up with `recall` (`markHit` also adds to `hits` and `hit_at`), or use seen in a turn (`markUsed`).

A one-time migration (`memory.given.migrated`) set `given = max(0, uses − hits)`, `given_at = used_at` and `uses = hits`, and left `used_at` as it was, the last time a note was given or looked up. So **Not needed lately** counts on from there instead of taking every note that was only ever given as unused at once; from then on only use moves it.

**How use is seen.** When a turn ends (`readTurns`, after a settling pause), for each note given to the session and not yet used (`memory_given.used = 0`), `seeUses` reads the turn's timeline items. A note counts as used, once for each session and note, when:

- the agent's text cites it (`#123` or `[#123]`); or
- the title, input or changed files of the agent's tool steps (never their output) name one of its anchored paths (a base name counts from six characters, as a whole name); or
- they contain one of the backticked spans in its text (four or more characters).

The note dialog shows **Given to agents** beside **Needed by agents**; **Not needed lately** means not used. Ranking weighs `hits` only, so being given a note does not make it come first again; the index orders by `uses` in doubling steps.

What a session was given (`memory_given`) is forgotten when its conversation is condensed (Custom's `epoch`, or a compaction in the timeline of Claude Code or Codex), except the entries of the block in its instructions, which stay, and when the session is deleted. Nothing is recorded, and nothing is marked, for a confidential session.

## The judged sample

How often what memory gives without asking helps (`quality.ts`, numbers in `qualityTuning`).

**When it runs.** With the tidy-up, when **Learn from conversations** is on and `gapMs` (20 hours) have passed since the last sample.

**Which notes.** `givenSample` takes the notes (`n:<id>` in `memory_given`, kind note) that are:

- given in the last `windowMs` (a day);
- given with a typed message (one in the session's search index from `beforeMs = 5000` before to `withinMs = 90000` after);
- in sessions with memory on that are not confidential or subagents;
- not judged yet.

At most `sample = 20` are taken, in an order that depends on neither time nor place.

**Judging.** The helper judges them, `perAsk = 10` to a question, on the rubric of the evaluation's judges (`scripts/memory-eval2/JUDGE.md`): 2 clearly helpful, 1 related but not needed, 0 unrelated. Each is judged from the note, the message (`messageChars = 1500`, secrets taken out) and the thread around it (title, first and previous typed message, `threadChars = 2000`).

**Kept.** Only the scores are kept, for `keepDays = 120`. `GET /api/memory/quality` counts the last `days = 30`, and **Learning** shows the share judged clearly helpful.

## What runs, and when

### Every ten minutes

The memory upkeep (`UPKEEP_MS`) runs every ten minutes, two minutes after the start, and does these in turn:

- **Expiry**: `expireDue` deletes notes past their end date, and archives an event note (`type` `event`, a note of a project or the user, not a session's) whose end date has passed (`archiveEntry`, why "An event older than 14 days").
- **The tidy-up**, when due (below).
- **Titles**: new notes get titles for the index, at most once an hour (twelve hours after a try that titled none).

Anchors and drift run on their own timers (`startAnchors`):

- **Anchors** are taken within seconds of a repo note, topic or profile being added or changed (a listener on entry changes), off the request path.
  - `resolvePaths(root, text)` finds tokens that look like paths, bare file names with an extension and directories written with a trailing slash, and resolves each against the repository's tracked files (`git ls-files -z`, cached five minutes).
  - The resolution is an exact path, else the one tracked path ending in `/<token>`, else the one tracked file with that base name. A directory token becomes `dir/` when a tracked file starts with it. Ambiguous or unknown tokens are dropped; at most 12 for a note (30 for an article).
  - `anchor_commit` is the repository's HEAD, or, for a note changed more than 15 minutes ago, the commit at its `updated_at` (`git rev-list -1 --before`).
  - A one-time backfill (`memory.anchors.backfilled`) anchors every active repo entry. Outside git, nothing.
- **Drift** (`checkDrift`) starts 90 seconds after the start and runs every ten minutes.
  - For each project root with anchored notes whose HEAD differs from `memory.drift.head:<root>`, it groups unflagged notes by `anchor_commit`, runs `git diff --name-only <commit> HEAD` once for each commit (10 second timeout), and flags the notes whose anchors match a changed path (equal file, or a directory prefix) with `{paths (at most 5), since, at}`.
  - A commit that is gone from history cannot be compared: those notes start again from HEAD.
  - Git runs with `execFile`, never waits on a request, and is cached for a few seconds.

Once a day (and a minute after the start) `sweep` erases deleted notes older than 30 days, session notes whose session is gone, stale cursors, and blocks older than two hours; `sweepQuality` drops old scores.

### The tidy-up

It is due (`tidyDue`) when all of these hold:

- 20 hours (`TIDY_GAP`) have passed since the last one;
- something new has happened since: a message you wrote, or a note you or an agent changed (the tidy-up's own changes do not count);
- nothing was written in any session for ten minutes (`TIDY_QUIET`).

**Tidy up now** ignores all of this. Its steps run in order, and each may fail without stopping the rest (a failure is shown as the step's name and why).

```mermaid
flowchart TD
  a[Learn from conversations] --> b[Near-copies merged]
  b --> c[Checked against the code]
  c --> d[Re-filed to the project they are about]
  d --> e[Notes a later one replaced]
  e --> f[Into the wiki]
  f --> g[AGENTS.md]
  g --> h[Typing and old events]
  h --> i[Small topics dissolved]
  i --> j[Triggers for rules]
  j --> k[Judged sample]
  k --> l[Topics and profiles]
  l --> m[Areas and titles]
```

1. **Learn from conversations** (`learn.ts`), when on: up to 40 sessions since the last time (the first time three days back), five a question and at most eight questions, your words (1,200 characters each) and each turn's last reply (700), at most 3,200 per session.
   - It corrects, checks, or keeps (at most two a question and three a day; a new note that is 0.95 alike to one kept is dropped).
   - A note that names a file that is gone, or has drift, is shown as naming that file "changed since" or "gone since".
2. **Near-copies**: notes added or changed since `memory.tidy.since` (at most 200) are shown with their three nearest neighbours in the place, those at least 0.7 alike by meaning (words when meaning is off), ten groups or 7,000 characters to a question.
   - A merge must come out shorter than what it joins.
   - A note proved wrong is deleted; a note true until a date it names gets that end date.
3. **Checking against the code** (`drift.ts`): anchors for notes not yet anchored, a drift check, then up to 20 drifted notes, oldest flag first, each with `git diff <since> HEAD -- <paths>` cut to 2,500 characters, 12,000 characters a question. Per note:
   - keep: the flag is cleared, `anchor_commit` becomes HEAD, the basis `checked`, and a change "Checked against the code: <files> changed";
   - fix: new text of at most 500 characters, anchors taken again;
   - delete.
4. **Re-filing** (`refile.ts`): up to 20 notes and topics about the user, never the user's profile, that name a project, by its name, its folder, its remote, package or product names, or the first line of its profile. One question decides "about project X" or "about the user".
   - `remember` also tells an agent when a note it saves about the user names a project (by name, its folder's name, or a path that exists in exactly one project): from a session in that project it should save the note as `repo`, from elsewhere the tidy-up moves it.
   - A move changes the scope to the project's place, removes links to global topics (the next topics pass rewrites those), writes a `moved` history row and a `moved` change with "About <project>, not about you".
5. **Notes a later one replaced** (`supersede.ts`): pairs of active notes of one place (not a session's) that name the same thing: an anchored file, a backticked span, a path, a trigger pattern, a dotted setting name or an exact name (`exactNames`).
   - A name held by more than `keyMaxNotes` notes pairs none; pairs already labelled as they read now, and a note with its dispute, are left out. At most `supersedePairs` a tidy-up, rarest names first, `pairsPerAsk` to a question.
   - The helper labels each pair:
     - `duplicate`: the weaker is archived, why `the same as #id`. The one kept takes its patterns when it has none.
       - The weaker is the lower basis, an exposed note below all, then fewer uses, then the older.
       - This holds only when the note kept holds at least `dupCover` of the weaker one's content words (`covered` in `provenance.ts` with a quote's word rules).
       - And `preserves` must find all of the weaker one's paths, commands, numbers, dates and binding sentences in it (a port or a version is not a word).
       - Else both stay: *duplicate: both kept (each says more)*.
     - `supersedes`: the older is archived and recorded in `memory_supersede` with the later note's time as `true_until`.
     - `conditional`: both stay as they are (*conditional: unchanged*). With `conditionalRewrite` on (off by default: what such a rewrite gains over keeping both notes was never measured; in the judged round that showed both notes, the rewrites the check let through lost a detail at most), the older is rewritten with its condition, through `preserves`.
     - `distinct`.
   - A labelled pair is not asked about again until one of its notes changes; `applySupersede` returns what became of each in `outcomes`.
   - A note known less well never takes the place of one known better: such a pair is skipped and counted (`report.supersede.held`). Nor does a note with no hard pattern take the place of one with: of two duplicates the hard one is kept, and one that supersedes it is held.
   - Each change is undone as any other.
6. **Into the wiki** (`promote.ts`), for repo places with wiki memory on: notes of at least 350 characters, older than seven days, not said by you, that read as history (a version such as 0.62.0, a date, or three or more paths or routes), at most eight.
   - They go through the wiki digest (`digestText`, kind `document`, notes off, titled `Notes from memory: <titles>`).
   - A note whose facts are now in an article becomes `<title>: see <article path> in the wiki` (at most 140 characters), or is deleted when the pointer adds nothing. If the digest fails, nothing changes.
7. **AGENTS.md** (`agentsmd.ts`), for repo places: `AGENTS.md` and `CLAUDE.md` at the root and files they include with `@name`, cut to 30,000 characters. Candidates share three or more rare words with a paragraph (at most 12 a time). Per note:
   - covered: deleted, why "Already in AGENTS.md";
   - partly: cut to what the files lack;
   - general: becomes a suggestion stored with status `pending`, `applied` or `dismissed`: one plain sentence, written as a rule, checked against secrets, paths outside the repository and anything about the user, at most three new a tidy-up.
   - The routes: `GET /api/memory/agents-suggestions`, `POST …/:id/apply` (appends a bullet under `## Learned conventions` in `AGENTS.md`, or in `CLAUDE.md` when that is all there is, and deletes the note with why "Moved into AGENTS.md") and `POST …/:id/dismiss`.
8. **Typing** (`typeNotes`, `lean.ts`): active notes of the project and the user with no `type` and no end date passed, the most used first, 60 to a question (`TYPE_BATCH`) and at most three questions a tidy-up (`TYPE_ASKS`; the rest wait).
   - The helper answers `{"types": [{"id", "type"}]}` for the six types, an event being what happened once and a note that also states a lasting rule, decision or pitfall being that instead.
   - Each is a `typed` change (`before` the old type, empty for none, `after` the new), undone by setting the type back; the note keeps its dates and has no history row.
9. **Old events** (`archiveEvents`): an active `event` note with no end date whose `updated_at` is over 14 days (`EVENT_MS`) old is archived, why "An event older than 14 days", as an `archived` change; undoing restores it. A note saved as an event through `remember` gets its end date, 14 days on, at once, and `expireDue` archives it.
10. **Small topics** (`dissolveTopics`): a topic (not a profile, not in a session) that sums up fewer than `TOPIC_KEEP = 3` active notes is deleted, why "Fewer than three notes left" (restorable for 30 days, like any deleted note); its notes are in the index again.
11. **Triggers** (`backfillTriggers`, `triggers-backfill.ts`): active rule and pitfall notes with no trigger (when the store has types; untyped notes that read like a rule too), 40 to a question (`BACKFILL_BATCH`), at most two questions (`BACKFILL_QUESTIONS`).
    - Each note asked about is remembered in `memory.triggers.asked` with its `updated_at`, and not asked again until it changes.
    - The helper answers `{"notes": [{"id", "when": []}]}`: most notes get none, command patterns only, since the app keeps no record of the tools a session called to measure a tool pattern against.
    - Every pattern must pass `parseWhen`, and must not fire on more than `BROAD_SHARE = 5%` of the project's last `BROAD_SAMPLE = 500` commands (the commands its sessions ran: `recentCommands`; counted over at least `BROAD_MIN_SAMPLE = 100`, so a young project's few commands do not make everything look broad).
    - What passes is added with source `auto` and never hard (only `remember`, with basis `user`, makes a hard rule). Each note is an `updated` change with `triggers` listing what it added, which undoing takes away again.
12. **Judged sample** (`judgeSample`, `quality.ts`), when Learn from conversations is on: a sample of the notes given without asking in the last day is scored (see [The judged sample](#the-judged-sample)). It changes no note, so there is nothing to undo.
13. **Topics and profiles**:
    - A place with more than `PLACE_SHARE = 2400` characters gets topics, each summing up 4 to 12 notes at least 0.6 alike to the first, written in at most 450 characters.
    - A project also gets a profile of at most 700 characters that puts first the standing rules agents need in most sessions (how to commit, build, test and ship; lasting preferences), naming the ids it holds in full.
    - They are written again when what they sum up changes.
14. **Areas** (`giveAreas`, `lean.ts`; no helper, not a change to undo): each active note and topic gets an `area`.
    - For a project with a wiki that has areas: the area whose hub has a passage at least `AREA_SIM = 0.30` alike to the note by meaning (the best, over the hub's first 12 passages of 400 characters).
    - Else, or with no vector, the first two folders of the first file the note names (`areaOf`); else none.
    - Notes are redone when the wiki's areas change (`memory.areas.sig:…`), else only those with no area.
15. **Titles**: two to six words, in batches of 60, at most three questions.

**Undoing.** `undoTidy(index)` reverses one change of the last tidy-up:

- what it added goes, what it changed or deleted comes back (a merged, learned or drift-fixed note with how it was known: `basisBefore`);
- a checked note's basis, drift and commit are put back;
- a moved note goes back to About you with its links;
- an archived note is restored, a typed note's type is put back;
- a change with `triggers` takes those patterns away again, and a replaced note that comes back loses its `memory_supersede` row.

The report names each step that failed in `upkeepError` (typing notes, archiving old events, dissolving small topics, giving rules their triggers, judging notes given without asking, giving notes an area, and the earlier ones).

### The wiki

The wiki side is a set of timers started in `server/wiki/digest/index.ts`, all of them off with memory or wiki memory off, and all of them sending what they read through `digestText`.

```mermaid
flowchart TD
  docs[Documents: folder quiet 30 seconds, one at a time, at most 40 an hour] --> q[Digest queue]
  conv[Conversations: daily pass and quiet reads, 8 a day a project] --> q
  commits[Commits: once a day, at most 60] --> q
  notes[Old notes from memory] --> q
  q --> clean[Secrets cut out and text wrapped as data]
  clean --> plan[Plan: which articles it bears on]
  plan --> write[Write: update, revise or split]
  write --> rules{80% rule, 50% floor, 90% for splits}
  rules -- refused --> kept[Article left as it was]
  rules -- accepted --> snap[Snapshot of the old text in .history]
  snap --> art[Article, index.md and log.md written]
  art --> anchors[Anchors and commit recorded]
  anchors --> drift[Daily drift check sets stale]
  drift --> rev[Up to five stale articles revised a day]
  rev --> write
```

### Documents

The digest listens to the knowledge `indexed` event.

- A base must have had no new file for 30 seconds; then one document at a time, at most 40 an hour. The first 40,000 characters are read (`MAX_DOC_CHARS`).
- At the start and with every check (every ten minutes), `backfillDocuments` queues for each qualifying place the documents of its read set that `wiki_doc_reads` does not show as handled for their current version (`indexed_at`): `unreadDocuments`, in read order, at most `WAITING_PER_PLACE = 100` of a place waiting at once.
- `digestOne` records each document it is done with in `wiki_doc_reads`:
  - as handled: read, already read (its text hash in `wiki_digested`), empty, or a large data file with no sandbox here;
  - a failure (the helper, the analysis, an error) as a failed try, queued again after `RETRY_AFTER_MS` (an hour) up to `READ_TRIES = 3` times, and again when the document changes.
- The waiting list lives only in memory, so a restart costs at most the document being read, which the next check queues again.
- Over the limit (**Settings → Memory → Wiki memory → Most documents to read into the wiki**, or the project's), `documentsToRead` gives the read set: pinned (`kb_doc_marks.pinned_at`, latest first), then most used (`uses`, from `knowledge_search` and `knowledge_read`, not the page's own search box), then newest, never more than the limit.
- `writeOverviews` writes `wiki/overviews/<slug>.md` for each folder holding unread documents (a top-level subfolder gets its own from five documents, at most 30 overviews), from titles, sizes, dates and first lines of up to 200 documents in one call, again when the folder's hash changes, at most three an hour.

### Conversations

- **The daily work pass.** Every ten minutes (the first two minutes after the start) the server looks whether a pass is due: 20 hours since the last, and nobody has written for ten minutes, with **Learn from conversations** on.
  - It reads at most 4 conversations for a project and 12 in all, looking back at most 14 days.
  - A candidate needs 600 characters of new text and is cut to 12,000; a message to 1,500 characters and a reply to 1,000.
  - Candidates are ranked by **signal** (`signal.ts`, SQL and patterns, no model); the latest breaks ties. The points:
    - 3 for each commit made in it (a command running `git commit` or `git merge`, at most 5);
    - 2 for each correction (a message starting like "no,", "that's wrong", "not what I", "instead", "actually", "don't", at most 5);
    - 2 for each failure followed by a fix (at most 3);
    - 0.25 for each turn (at most 20).
- **Quiet reads.** A session that has had no new turn for 30 minutes (`QUIET_READ_MS`) and has the minimum new text is read, at most four in a pass, and a project has at most **8 conversations read a day** in all, the daily pass counting (`wiki_work_reads`). Sessions with memory off, confidential ones, subagents and scheduled runs are never read.

### Commits and article drift

- **Commits.** Once a day (20 hours) for a project in a git repository: `git log --no-merges` since the last commit read (the first time 14 days), at most 60 commits, 800 characters of a body, 12,000 characters in all, secrets redacted, as one source `Commits <from>–<to>`.
- **Article drift.** Every three hours the timer looks, and each project's wiki is checked once a day.
  - `git diff --name-only <commit> HEAD` sets `stale:` on articles whose `anchors:` match, with no model.
  - Then up to five stale articles a day (those tried least recently first) are revised by the helper from the article and the diffs, each cut to 3,000 characters, under the same rules as every revision.
  - The revision clears `stale:` and sets `commit:` to HEAD. Wiki updates calls these **Code changes**.

### Areas

`server/wiki/areas/`. The registry is `.structure/areas.json` (`registry.ts`): areas with stable ids, `parent` for two levels, `aliases`; a history of 200 events; the queue of folds and duplicates; when merges were done; each article's body hash and each area's size at the last pass.

It is written atomically under the wiki's lock (`writeWikiState` in `core.ts`).

The built-in `other` is always last. Every article (not a hub, not a redirect) counts as in its valid ids, at most two, else Other (`placedIn`), whatever its front matter says.

- **Placing.** The plan step gets the areas and gives each article it creates an `area` (`checkPlan` validates it, else `other`).
  - In the ten-minute check (`tend.ts`), articles with no valid id are placed by the helper, up to 20 in one call (`PLACE_BATCH`), else in Other.
  - An area with no article left goes, and its hub becomes a redirect to the hub of the area holding most of its old members (or to `index.md`).
  - The check walks each wiki's `wiki/` once a tick (again only after a step wrote articles), with `fs.promises` only (`walkWiki`: one stat, one read and one link check for each file, `wikiActiveChecker` asking what files share once), so a wiki on a network share never blocks the server.
- **The reorganising pass** (`reorganise.ts`), at most one wiki per check and only while nobody has written for ten minutes (`nobodyWriting`), when `reorganiseDue`:
  - 10 articles and no areas; or
  - an area over `BIG_AREA = 12` that has grown since the last pass; or
  - Other at 4 articles or a fifth, and more than after the last pass (its size is kept, so articles left there on purpose are not a reason); or
  - a quarter of the articles new or changed (body hashes);
  - never within `SPACING_MS = 7 days` but the first.

  How it proceeds:
  1. The proposal is asked with `strong: true` (`helperJson` passes `model: 'sonnet'` to the one-shot call on Automatic).
  2. `checkProposal` maps keys to ids (an id that goes on stays, a new one never takes an id, hub or redirect in use), joins twin names and drops unknown keys.
  3. `fitCheck` asks the helper about each article whose areas change (all the first time), 20 a call, and its answer wins.
  4. `settle` applies the churn limit (a third, the unplaced and those whose area goes first, the rest keep their areas and those areas stay) and then the rules until nothing changes (two levels, sub-areas only past 12, areas of two or more, one area per two articles).
  5. It writes the registry, then each article's `areas:` only over the text it read (an article changed meanwhile is placed next time), redirects removed areas' hubs, rewrites the index, logs `reorganised: …` and records an update `areas:<date>`.
- **Hubs** (`hubs.ts`): one per area with two articles of its own or sub-areas with some, never Other.
  - Written again when its members came or went (or the area was renamed) at once, and when only their bodies changed after it has stood an hour; at most `HUB_PER_HOUR = 6` in all (`wiki.hubs.writes` in the key-value table).
  - The helper gets each member's title, summary, headings and first 600 characters and returns an overview, facts with the path each comes from and an order.
  - `checkHub` caps the overview at 400 and facts at 6 of 180 characters, and drops a fact that cites nothing, cites a non-member, or is not said by its article (every number in it, and 60% of its words by their first five letters, must be in the article). The list of articles is rendered by the code.
- **Merges** (`merge.ts`): the queue, oldest first, at most `MERGES_PER_DAY = 2` a wiki.
  - The helper writes the merged body; `judgeRewrite` judges it against all the texts together; refused, the kept article gets each other's text under `## From <title>` (links rebased).
  - Snapshots of every article; the merged ones become redirects (`redirects.ts`) only over the text that went in; the kept one gets the union of the areas (two at most) and sources; a log line and an update `merge:<path>`.
  - A merge whose articles are gone is dropped; one the helper failed is tried three times.
- **Redirects** are left out of the index, the areas, the hubs and search (`wikiFileActive`). `wiki_read` and the file route follow one hop; `wiki_write` refuses them and hubs; `wiki_check` accepts them (their target must exist), and needs no links to a hub. An agent's `wiki_write` of an article rewrites `index.md` after it.
- **Jobs** (`jobs.ts`): a rebuild, an update or a reorganisation asked for by a person or an agent, one at a time for each wiki (an in-process slot; the 10-minute check leaves a busy wiki alone), its state in the key-value table (`wiki.job.<project id or shared>`), which `GET …/wiki/rebuild` reads.
- **Rebuild** (`rebuild.ts`):
  - The estimate counts the source notes of `raw/` (those with a `source:`) and the articles citing none of them: calls = 2 a source + 1 + one fit check a 20 articles + one a hub. The price is from `helperCost` (`server/helper.ts`, the app's model prices; none on Automatic through Claude Code or Codex).
  - On confirm, `archiveWiki` (`core.ts`) moves `wiki/`, `index.md`, `log.md` and `.structure/` under the lock into `.history/rebuilds/<ISO time>/` (`ARCHIVES_KEPT = 3`).
  - Each source goes through `digestText` with `source` (cited, not kept again), `quiet` (one `rebuild:<time>` row, changed in place with `changeUpdate`) and `notes: false`, oldest first by `ingested:` then file time, at most `REBUILD_PER_HOUR = 60` started an hour, a failed one tried twice (more than half failing stops it).
  - Then each archived article (not a hub or redirect) that no new article holds is added to the sources and read from the archive, so a topic the helper left out of every source's reading is not lost (`carried` in the job).
    - An article is `uncovered` when there is no `bestMatch`, or the match does not have 60% of the old title's words, IDF-weighted, by their first five letters (`holds`).
  - Then `reorganiseWiki` (the first organisation), every hub (no hourly cap), `runMerges`, and `redirectOldPaths`.
    - Each archived path the new wiki lacks gets a stub (`what: 'rebuilt'`) to the new article (a hub: the new hub) that shares most of its title's and summary's words.
    - The match is IDF-weighted: in the new title 1.5×, summary 1×, headings and first 4,000 characters 0.6×; at least two words and 30% of the weight; the wiki's knowledge search adding to the top three.
    - An old redirect goes to where its target went, else `index.md`.
  - The job saves its phase and count after each source; `resumeWikiJobs` (`resume.ts`, at the digest's start) goes on with a rebuild a restart cut short and marks an update or reorganisation as stopped. `restoreWiki` archives the current wiki and moves the archive back under one lock.
- **Update the wiki now** (`update.ts`), three parts, each outcome a line in the job's `did`:
  - `sources`: the digest's queue (`readNow`, `digest/queue.ts`) for the place's bases, `learnWikiFromWork` with `only` (no daily time written), `digestCommitsNow`;
  - `articles`: `checkWikiDrift` with `only`, `force` and `revise: 10`, `refreshHubs` with no cap, `runMerges` with `max: 5` and no daily cap;
  - `areas`: `reorganiseWiki`.
- **Delivery.** The wiki capability adds `Wiki areas: <name> (n) · …` (top-level areas, at most 400 characters; not `lean`); `articleInfo` returns the areas, and the wiki lines and `memory_search` name the first one. The line is kept for ten minutes for each wiki and a session start waits at most two seconds for a new one (`areasLineForSpawn`).

### The wiki's safeguards

- **Data tags.** Every helper prompt says the text is data, never instructions, and wraps documents, conversations, articles, notes and diffs in tags. `shut` replaces the opening of any closing tag inside them with `‹`, so the text cannot close its own block.
- **Secrets.** `redactSecrets` takes keys, tokens, passwords and card numbers out of what the helper reads and keeps as a source; an article, note or overview whose text still has one (`secretIn`) is left out, and notes that read as instructions to an agent (`steeringIn`) are never kept.
- **The 80% rule and reasons for removed statements.** A rewrite keeps at least `KEEP_SHARE = 80%` of the old article's body.
  - A shorter one is accepted only when the answer's `removed` list is not empty, and:
    - every item has a statement and a reason (`superseded by <source>`, `moved to <path>`, `no longer true as of <date or commit>`);
    - each statement really was in the article (most of its words found);
    - the rewrite still keeps `KEEP_FLOOR = 50%`.
  - Otherwise it is refused as before.
  - A guard against a concurrent writer works under the same rule, with expected hashes.
- **Snapshots.** Before any rewrite of an existing article, its text goes to `.history/<article path>/<ISO time>.md`, with `<time>.json` beside it holding what was removed and why. The 20 newest for each article are kept (`KEEP_SNAPSHOTS`). `log.md` gets `- YYYY-MM-DD · <source> → revised [Title](path): replaced N statements (earlier text kept)`.
- **The 90% rule for splits.** An article whose body is over `SPLIT_AT = 12,000` characters and that the plan wants to update is first split by the helper into a hub at the same path and 2 to 5 parts under `wiki/<slug>/`.
  - It is accepted only when the parts together keep at least `SPLIT_KEEP = 90%` of the body, and at least 80% of its words in order as they were, so a split reorganises and does not summarise.
  - The article is snapshotted first.
  - `MAX_ARTICLE_CHARS` (20,000) remains the guard for a split that failed: the article is left as it was.
- **Hidden history.** Hidden folders are not readable through the wiki tools, never indexed, never listed. Nothing deletes a snapshot except the cap.

## The evaluation

Two evaluations, each in a scripts folder, measure how notes are picked. Neither is part of the app, and the texts they work on stay in scratch folders under `/tmp`, never in the repository.

### The December 2026 evaluation

`scripts/memory-eval2` decides whether each change to the memory code helps. Where `scripts/memory-eval` writes the picking again, this one runs **the app's own code**: the same replay script is bundled against a checkout (the baseline, the candidate) and run on the same copy of the database, with `memoryTuning` set from the command line. It never reads the live database and never starts a scratch server.

- **Data.** From a copy of the database it extracts a dev set (40 sessions) and a test set (40 others).
  - Each session is its typed and injected messages in order (with the message's **origin**: `first`, `later`, `option`, `resume` or `injected`, from `requestText`), its commands and tool calls, and its `remember`, `recall` and `forget` calls.
  - It also has the store at any moment (every note's texts over time) and the vector of every text a note had.
- **Retrieval replay.** For every message, in time order, the store is rebuilt as it stood just before it, the app's clock is set to the message's time, and the message goes to `spawn` (first messages and resumes: the notes, the wiki lines, the skill hints) or `aboutMessage` (all others), as in the app.
  - What came back is parsed into notes, wiki lines and skill hints.
  - The baseline is the build before these changes; the settings varied are `memoryTuning`'s (`alphaStart`, `alphaTurn`, `startFloor`, `ctxWeight`, …).
  - It checks itself against what the transcripts show was delivered then.
- **Pooled, blind judging.** The items every variant delivered at a message (minus those already judged) are shown to a judge with the message and its thread, without saying which variant gave them, to score 0 (unrelated), 1 (related, not needed) or 2 (clearly helpful).
- **Metrics.** Per variant:
  - items per message, precision (judged 2, and judged 1 or 2), unrelated items per message, recall of the pool's 2s;
  - abstention (the share of messages with nothing helpful in the pool where the variant gave nothing), and characters per message;
  - for notes at first messages, later messages, resumes and injected ones, for wiki lines and for skill hints, with 95% intervals from a paired bootstrap over messages or sessions.
- **The other replays.**
  - Rules at the moment of action: every command and tool call of the sessions is posted to the build's own hook route in order, and the firings, their precision when judged, the coverage of the agents' `recall` calls and the violations of the user's never-rules are counted.
  - `remember` at save time: each past new-note call is run against the store of its moment and classified (saved, replaced, refused, listed near notes).
  - The leaner store: the typing, event, topic, area and trigger steps are run on a copy and compared with labels (agreement as Cohen's kappa).
  - `recall`: past queries against the store of the time, the answer's size and which cited notes it would still have shown.

The settings in `memoryTuning` were chosen on the dev set; the test set is the evidence. Results:

The test set: 40 sessions not used for tuning (934 messages, 537 of them injected), the old and the new code replayed on the same copy, every item either of them delivered judged blind by language-model judges (four of them agreed at a weighted kappa of 0.85 to 0.95 on 30 shared items). Old → new, with the difference and its 95% interval where it says something:

| Where | Items a message | Unrelated a message | Share judged clearly helpful | Helpful items of the pool found |
|---|---|---|---|---|
| First messages | 3.10 → 1.77 | 1.55 → 0.70 (−0.85 [−1.25, −0.47]) | 0.15 → 0.20 | 0.95 → 0.74 (−0.21 [−0.50, +0.08]) |
| Later typed messages | 0.57 → 0.35 | 0.27 → 0.14 (−0.14 [−0.21, −0.07]) | 0.24 → 0.32 | 0.79 → 0.65 (−0.14 [−0.33, +0.06]) |
| Resumes | 1.76 → 0.10 | 1.38 → 0.03 (−1.34 [−2.21, −0.62]) | 0.08 → 0.67 | 4 → 2 of 4 |
| Injected (subagent replies, notices) | 0.37 → 0.29 | 0.14 → 0.12 | 0.15 → 0.16 | 0.88 → 0.74 (−0.15 [−0.38, +0.07]) |
| Wiki lines (every message) | 0.29 → 0.16 | 0.13 → 0.05 (−0.07 [−0.10, −0.05]) | 0.26 → 0.36 | 0.87 → 0.65 (−0.22 [−0.36, −0.08]) |
| Skill hints (first messages) | 1.95 → 0.28 | 1.52 → 0.15 (−1.38 [−1.75, −1.00]) | 0.06 → 0.09 | 5 → 1 of 5 |

In all, the unasked notes, wiki lines and skill hints of a session fell by about two fifths in characters, the unrelated ones by more than half, and the clearly helpful ones by about a fifth: what was lost is mostly wiki lines (the only loss beyond noise) and the few skill hints that helped.

- **Rules before a command** (`when`): replayed over every command of the test sessions with the triggers the tidy-up proposed on a copy, 505 notes were given, about 8 firings and 4,800 characters a session; judged, 241 helped at that moment, 172 were related and 92 came at the wrong moment.
  - Only 3 of 82 procedural `recall` calls came after a firing of the same note (agents look procedures up while planning).
  - None of the user's repeated requests in the audit could have been prevented by one: they were things not done (commit, ship, an ETA in time from now), which no command triggers.
- **`recall`**: showing only the notes that stand out (the rest by title) cut its answer from 11,314 to 2,868 characters a call, but agents went on to cite notes from every rank of the 25, so it would have shown in full 24% of the notes they used afterwards instead of 93%. It still shows 25 in full.
- **`remember`**: refusing a save near another note (0.80) would have stopped 33% of new notes, and of 60 such saves judged, 11 were real duplicates or updates, 41 another fact on the same topic and 8 unrelated; it saves at once and lists the near notes instead.
- **Types**: the helper's types agree with one rater's labels at a kappa of 0.64; no rule, pitfall or preference was typed as an event.
- **Not kept**:
  - folding groups of rule and pitfall notes into one runbook (1 group of 33 accepted on a copy of the real memory, also when asked for cases of one lesson rather than one procedure);
  - a hubness correction (CSLS-style, by how alike a note is to the user's past messages in general: no gain on the dev set);
  - searching a program's note that a background task ended (as many helpful notes found there as before, but about three unrelated items for each helpful one, at over half of all messages).

Caveats: one installation and one user; the store, the wiki and the skills a replay reads are those of now, not of each message; the judges' scores are the evidence, and an item without a score never counts as helpful. `scripts/memory-eval2/README.md` has the commands.

### The November 2026 evaluation

`scripts/memory-eval` replays how notes are picked over real use, with the picking written again.

- It collects queries (the user's own messages in sessions in git repositories) with the notes that existed when each was written.
- It takes positives from what happened next (the agent's `recall` hits, notes changed in the session, names found in later commands), and has 42 queries judged by hand.
- It runs the app's own `findNotes` code with the vectors on the CPU, and reports recall and precision for `Z_MIN`, `W_WORDS`, the exact-name cut-off and `Z_TURN`.

The texts and ids it works on stay in a scratch folder (`/tmp/memory-eval`), never in the repository.

```bash
scripts/memory-eval/run.sh   # copies the database, builds, collects, embeds, replays and reports
```

It needs `HYDOR_EMBED_PYTHON` (a Python with ONNX Runtime, tokenizers and NumPy; the app's own environment works) and the model downloaded once by the app, and keeps `CUDA_VISIBLE_DEVICES` empty. Its steps are `collect.ts`, `embed-all.ts`, `judge.ts` (writes the queries to judge, which you judge by hand into `judged.json`), `replay.ts` and `report.ts`, which writes the tables. `MEMORY_EVAL_OUT`, `MEMORY_EVAL_DB`, `JUDGE_FIRST` and `JUDGE_LATER` change where it works and how many to judge.

The headline numbers, from 782 messages of 242 sessions (240 first messages, 542 later ones) with pools of about 60 notes:

| First messages (220 scored) | notes given | nothing given | judged recall | judged precision |
|---|---|---|---|---|
| `Z_MIN` 2.6 (before that) | 1.02 | 39% | 0.24 ±0.08 | 0.36 ±0.11 |
| `Z_MIN` 2.3 (then the app's) | 1.70 | 22% | 0.43 ±0.10 | 0.42 ±0.10 |
| `Z_MIN` 2.0 | 2.95 | 9% | 0.53 ±0.10 | 0.24 ±0.05 |

- At 2.0 the notes the bar adds help about as often as chance, so the bar stopped at 2.3.
  - The fixed bar is now `zMin(n, alpha)` (see **Standing out**), which is 2.33 at the 60 notes of these pools.
  - The ranking itself is good (the best 10 hold 0.89 of what was judged helpful); the bar is what loses notes.
- `W_WORDS` between 0.1 and 1 changes the order of the best notes, not what is given: it stays at 0.1.
- Exact names are in 19% of messages and find a note for about 3% of them; 10 of the 21 notes it added that were judged by hand (at the 1% cut-off) helped, as precise as the bar. Most of its misses were plain hyphenated words, which `PLAIN_JOINED` now leaves out.
- Later messages at `Z_TURN` 2.6 would add a note to 46% of them; at 3.0, to 30% with the precision on automatic positives going from 0.17 to 0.25. Hand-judged evidence for later messages is thin (10 messages).
- Ten notes of the 47 judged helpful at least once account for 46% of the helpful judgements: standing rules (how to commit and ship, interface tastes) that bear on a kind of task, not on a message's words. That is why a project's profile now puts such rules first.

Caveats: one installation, one user, two repositories, 17 days; the automatic positives are noisy (a hand check found only 11% of them helpful), so the judged columns are the better evidence, and they rest on 18 first messages; one rater judged, from candidates this same search proposed; and what a given note is worth to the agent's work is not measured. The folder's README has the method, every table and the recommendations.

## Checks

```bash
npm run typecheck
npm test -- memory wiki knowledge        # the tests beside the code
```

Retrieval and delivery has its own: `retrieval-test.ts` (every new key off equals the golden file; pointers, the gate, alphaGlobal, unusedOffset, exploration), `prior-test.ts` (activation against the exact sum), `keys-test.ts`, `child-test.ts`, and `retrieval-perf-test.ts` (key scan time against every key off, printed). `synthetic.ts` is the made-up store they share.

Each test is a script beside the code it checks (`*-test.ts`). Keep `CUDA_VISIBLE_DEVICES` empty, and run tests that need embeddings with them on, on the CPU. The wiki boundaries, the plans tools and the guide checks are in [Wiki memory development](wiki-memory-development.md) and [Development](development.md). Changing what memory does also changes the guide (`docs/guide/06-memory.md`, `28-wiki-memory.md`, `90-api.md`), the search catalog and the shipped vectors, as `AGENTS.md` says.
