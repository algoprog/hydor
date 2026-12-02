# Memory evaluation v2

Decides whether a change to Hydor's agent memory helps. It
builds on `scripts/memory-eval` (which replays note picking with the picking written again) but runs **the app's own code**:
the same replay script is bundled against a checkout (the baseline V0, the candidate) and run on the same copy of the database,
with the memory code's tuning (`memoryTuning` in `server/memory/search.ts`) set from the command line. Everything it reads or writes
lives under `/tmp/memory-eval2` (`MEMORY_EVAL2_OUT`); no text of the user's sessions or notes goes into the repository. It
reads a copy of the database, never the live one, and never starts a scratch server (the replays call the memory feature's
own functions; one-shot helper calls only where a step needs the helper).

CPU only: `CUDA_VISIBLE_DEVICES` empty, embeddings by the app's own Python (`HYDOR_EMBED_PYTHON`, a Python with ONNX Runtime, tokenizers and NumPy: the app's own, in its data folder's `memory/venv/bin/python`, will do).
Use `nice -n 19`, and `job run` for anything over ten minutes. The wrappers set these.

## The data side (no new app code)

```bash
scripts/memory-eval2/make-base.sh        # copy.db (sqlite3 .backup of the live database) and base.db (without the transcript text index)
OUTDIR=dist/dev node scripts/build-server.mjs scripts/memory-eval2/{extract,extract-calls,embed-notes}.ts   # in a worktree with node_modules linked
export CUDA_VISIBLE_DEVICES= DATA_DIR=/tmp/memory-eval2/data HYDOR_EMBED_PYTHON=<that Python>; mkdir -p $DATA_DIR
node dist/dev/extract.js         # sets.json, sessions.jsonl, notes.json
node dist/dev/extract-calls.js   # calls-all.jsonl: every remember, forget and recall call of every top-level session
node dist/dev/embed-notes.js     # vec-docs.json: a vector for every text any note had
```

| file | holds |
|---|---|
| `sets.json` | the dev set (the sessions of the audit's `delivery-sample.json`), the test set (others, drawn with a fixed seed) and the project folders |
| `sessions.jsonl` | per session: its typed and injected messages in order, each with **origin**, the app's view of it, the thread, its time and what Hydor delivered at it then (parsed from the transcript's reminders); the commands and tool calls in order with their working folders; its `remember`, `recall` (with the notes cited after) and `forget` calls |
| `notes.json` | every note, topic, finding and profile with its texts over time, deletion time, links: the store at any moment |
| `calls-all.jsonl` | the memory tool calls of every top-level session since memory began (the save-time and `recall` replays use these) |
| `vec-docs.json` | the embedding of every text a note had (as a document), by hash |

Message **origins**: `first` (the first message typed), `later` (a later typed message), `option` (a click on an option card,
"I’ll go with: …": typed text, grouped with `later` in the tables), `resume` (a "Continue where you left off", or a usage-limit
notice ending with it, under 300 characters), `injected` (put in by the app or another session: subagent replies and task
notifications, cross-session and swarm messages, notices; with a `sub` kind). `cleanUser` (`server/suggest/texts.ts`) decides
what was typed. `via` says how the app calls memory for the message: `spawn` (the first message, a resume, and any message
where the transcript shows a start-style block) or `aboutMessage` (all others).

The dev set is the audit's sample (`MEMORY_EVAL2_AUDIT` is the folder with the audit's `data/` files and `store.md`; they are not part
of the repository). The test set is 40 other top-level Claude Code sessions made between two dates (in `extract.ts`) with two or more
typed messages and not begun by a lead agent's brief: 25 in the first project, 10 in the second, 5 elsewhere, none in dev, drawn with a
fixed seed. The projects are the folders of `MEMORY_EVAL2_PROJECTS` (comma-separated), else the two repo places with the most notes; the
files call them "project 1", "project 2" and "other". A third set, `extra`, holds the other sessions the audit's repeat cases happened
in: only their commands are used (violations), never retrieval. `extract.js` prints the sizes and the messages by origin.

Check of the extraction: the notes parsed from the transcripts' reminders can be compared with the note ids the audit judged
(`message_no` of a judgment is the message position + 1, which is how the audit's judgments are matched to messages here).

## The retrieval replay (V0, the candidate, its variants)

```bash
git worktree add --detach /tmp/hydor-v0 <base commit>      # the baseline, built there; node_modules is linked by the script
scripts/memory-eval2/run-replay.sh /tmp/hydor-v0 V0         # a few minutes for the dev and test messages
scripts/memory-eval2/run-replay.sh <candidate checkout> V2  # same script, bundled against the candidate
scripts/memory-eval2/run-variants.sh <candidate checkout> main      # V1 (ctxWeight 1) and V2 (the candidate's defaults)
scripts/memory-eval2/run-variants.sh <candidate checkout> grids     # dev-only grids of alphaStart, startFloor, ctxWeight, alphaTurn
```

`run-replay.sh <checkout> <label> [--sets dev,test] [--tuning '{"ctxWeight":1}'] [--only <session labels>]` copies this folder's
scripts into the checkout, bundles `replay.ts`, and runs it. For every message of the sessions, in time order across sessions:

- the store is rebuilt as it stood just before the message (`world.ts` `Store`: notes made, reworded and deleted until then, their
  vectors, their topics' links; use counters spread evenly over each note's life, `MEMORY_EVAL2_COUNTS=zero` for none), and the
  app's clock (`Date.now`) reads the message's time;
- a `spawn` message goes to `memory.spawn()` (the notes that bear on it, the wiki lines) and, for a first message, to `matchSkills`
  with the agent's own and the library's skills (the hints); every other message goes to `memory.aboutMessage()`, with a stand-in
  for the app's `Deps` that gives the session's title and typed messages so far (`fakeDeps`);
- what came back is parsed into items (`n:<id>`, `w:<path>`, `s:<name>`) and written with its characters to
  `runs/<label>/deliveries.jsonl`, the settings and timings to `meta.json`.

The tuning goes to `memoryTuning` in `server/memory/search.ts`; the baseline has none, so it takes no `--tuning`, and an unknown key
fails the run.

**How close the replay is to what happened.** Compare V0 with the notes the transcripts show were delivered (`hist` in `sessions.jsonl`) and a replayed `recall` with the entries the transcript shows it returned: they agree closely where the code has not changed since, and less for older messages. A replay that disagrees with history on recent messages has a bug (an early version missed the app's in-memory vector blocks, which the replay's store must drop whenever it changes a note: `world.ts`).

Known gaps, the same for every variant: the wiki is the wiki **now** (its index and files; not as of each message); skills are those
of the library and `~/.claude/skills` now; the session's title is its final one; use counters are approximations (above); the
model's availability then (a start sometimes found notes by words only) is not replayed; file-touch notes are out of scope
(rare).

## Pooled, blind judging

```bash
node dist/dev/pool.js --variants V0,V1,V2 --sets test --count     # how many tasks, by kind, without writing any
node dist/dev/pool.js --variants V0,V1,V2 --sets test --shards 4  # judgments/tasks-NN.jsonl, shuffled, no variant labels
node dist/dev/pool.js --variants V0,V1,V2 --sets dev --out tasks-dev --shards 4
node dist/dev/pool.js --variants V0,V1 --sets test --budget 800 --out tasks-test --shards 4   # only a sample of messages (proportional by kind, seeded) when the pool is over the budget; the sample goes to judgments/tasks-test-sample.json
node dist/dev/metrics.js --variants V0,V1 --sets test --messages judgments/tasks-test-sample.json  # the metrics over the same sample
node dist/dev/import-judgments.js --audit                            # the audit's dev judgments, matched to messages and items
node dist/dev/import-judgments.js judgments/out-01.jsonl --by judge-1   # a judge's lines {"tid", "score"}
```

A task is the union over the variants of the items delivered at a message, minus those already judged: the typed message (or what
the app put in, with its origin), the thread (title, first typed message, previous typed message, at most 2,000 characters) and the
item. `tid` is a hash of the message and the item, so the same item at the same message is judged once. `judgments/task-map.jsonl`
ties each tid to its message, item and the variants that delivered it; judges never get it. Judges follow `JUDGE.md` (0, 1 or 2 as in the
audit; also 0, 1, 2 for firings). Do not judge items yourself (the person who runs the evaluation hands the
files to a judge).

`pool.js --count` says how many tasks a set of variants makes, by kind of item and of message, before anything is written. Each added variant adds only the items the others did not deliver.

## Metrics

```bash
node dist/dev/metrics.js --variants V0,V1,V2 --sets test [--by message|session] [--boot 10000] [--name report]
node dist/dev/metrics.js --selftest        # V0 against a copy of itself and a thinned copy, on synthetic judgments (pipeline test)
```

Tables, per variant against the first named: notes at first messages, at later typed messages (option clicks included), at resumes,
at injected messages, then wiki lines (every message) and skill hints (first messages). Rows: items per message; precision (the share
judged 2, and judged 1 or 2, over judged items); unrelated (0) per message; recall of the pool's 2s (the pool is the items any named
variant delivered at those messages and a judge marked 2); abstention (of the messages whose pool has no 2, the share where the
variant gave nothing); characters per message. Differences carry 95% intervals from a paired bootstrap (10,000 resamples of messages,
or of sessions with `--by session`). An item without a judgment never counts as a 2 and is left out of precision: each table says how
many there are and flags a gap. The self-test gives exactly 0 [0, 0] for V0 against V0 and a clear loss for a thinned copy.

## Action-time rules

```bash
node dist/dev/store-steps.js --label S1                                # first the leaner store: its output has the triggers
REPLAY_SCRIPT=actions scripts/memory-eval2/run-replay.sh <candidate> C1 --db /tmp/memory-eval2/store-after.db --sets dev,test,extra
node dist/dev/actions-report.js --label C1 --tasks --sets test        # firing notes as judge tasks
node dist/dev/actions-report.js --label C1 --sets test                # firings and characters per session, judged precision, coverage, violations
```

`actions.ts` posts every command and tool call to the build's own hook route (`POST /agent/claude/memory-act`, with a hook bearer signed
for the run), in order per session, with what each session had been given already seeded in `memory_given`; it records
`additionalContext` and hard denials. `actions-report.ts` makes the report: firings and characters added per session; precision of the
judged firings; coverage of the agents' procedural `recall` calls (a firing of a note the agent then cited or ran came before);
violations of never-rules (`npm run build` in the live checkout, `pkill -f`, and the release tags in `MEMORY_EVAL2_FORBIDDEN_TAGS`, a
regular expression) and of the audit's repeat cases (a firing of an involved note before the user's correction, and in the turn before it).
The live checkout is the first project's folder, or `MEMORY_EVAL2_LIVE_CHECKOUT`. On a build without the route `actions.js` stops with
"STUB: no route …" (exit 2); its machinery can be tested with the file-touch route (`--route /agent/claude/memory-touch --touch`).

## Save-time consolidation

```bash
node dist/dev/saves.js --part vectors [--near 0.75,0.8,0.85]     # needs no new code: prompt rate and duplicate catch rate from vectors
REPLAY_SCRIPT=saves scripts/memory-eval2/run-replay.sh <build> V0-saves --part tool   # the build's own remember tool on each call
```

Part `vectors` replays each historical new-note call against the notes of that moment and reports the share the
consolidation would have stopped at NEAR 0.75, 0.80 and 0.85, and how many later members of the audit's duplicate groups
(`store.md` §4) have an earlier member among the 3 nearest when they are made. Part `tool` runs the build's `remember` on each call in a
savepoint that is rolled back and classifies the answer (saved, updated, already, prompted, error). Run it on the baseline and on the candidate.

## The leaner store

`store-steps.js --label S1 [--steps types,events,topics,areas,backfill]` copies the database to `store-after.db`, calls each tidy-up step
function directly with the helper (`typeNotes`, `archiveEvents`, `dissolveTopics`, `giveAreas`, then the trigger backfill; a step the build
does not have is reported as waiting, the rest run), and reports active notes before and after and the type agreement with the audit's
`store-notes.jsonl` as Cohen's kappa. The helper calls spend a little. Then `recall.js` shows what the agents' look-ups would still find:

```bash
REPLAY_SCRIPT=recall scripts/memory-eval2/run-replay.sh <build> V0-recall --mode time   # historical queries, store of each moment: answer size, cited notes in full
REPLAY_SCRIPT=recall scripts/memory-eval2/run-replay.sh <build> S1-recall --mode now --db /tmp/memory-eval2/store-after.db   # the tidied store
node dist/dev/recall.js --report V0-recall,V2-recall                  # paired comparison (calls resampled by session; build recall.ts first)
```

## Against a candidate build

The scripts use the candidate's own interfaces: `memoryTuning`, the thread query through `aboutMessage` and `spawn` (the stand-in `Deps`
gives the session's title and the typed messages so far), `recallSearch` through the `recall` tool, the tidy-up steps in `lean.ts`
and `triggers-backfill.ts`, and `/agent/claude/memory-act`. `optional.ts` is written by `run-replay.sh` for each checkout, so the same
files bundle against the base build too. Order of work: V0 and the candidate's variants on dev; judge; choose the settings; run test once
with them; then the `recall`, save-time, store and action-time replays, which need no choice of settings.

## The end of a task (E2)

```bash
node dist/dev/turns.js                                  # OUT/turns.jsonl: every turn of the sessions (typed message to the next), its commands, MCP tool calls, edited files, stops and final reply
REPLAY_SCRIPT=store-steps scripts/memory-eval2/run-replay.sh <build with end.ts> E2-store --steps backfill --out /tmp/memory-eval2/store-e2.db
REPLAY_SCRIPT=end-replay scripts/memory-eval2/run-replay.sh <build> E2-end --db /tmp/memory-eval2/store-e2.db --stops final   # the end of each turn; --stops all: every stop inside it too
scripts/memory-eval2/add-standins.sh                     # a copy of the store with two hand-written end notes (ETA; ship after a push, `"here": true` = `@project`): E2-probes
REPLAY_SCRIPT=end-replay scripts/memory-eval2/run-replay.sh <build> E2-end-guard --db /tmp/memory-eval2/store-e2.db --stops final --guard   # the same, skipping a stop where the session is at work or waits for the user
node dist/dev/end-report.js --tasks --shards 2           # OUT/judgments/end-tasks-NN.jsonl (blind) and end-task-map.jsonl
node dist/dev/end-report.js                              # OUT/report/e2-end.md: firings per turn and session, characters, judged precision, the audit's omissions
```

`end-replay.ts` calls the build's own `endFirings` and `endReminder` on each turn's facts. `git status` is approximated from the
turn (header of the file: a file edited in a repository counts as uncommitted unless a `git commit` there came after its last
edit); `end-replay.js --selftest` checks the approximation on synthetic turns. Two readings of the store are recorded: `now`
(every note it has) and `then` (only notes that existed at that turn's time). Judges follow the section "Reminders at the end of
a turn" of `JUDGE.md`.

`--guard` approximates the app's own skip of the end check (`atWork`, a last call that asks the user) from the transcript, per stop
(`wait` in `turns.ts`): a background task or a Hydor subagent started in the turn and not seen ending before the stop, or a question
tool as the last call before it. It is in the turn only (a task started in an earlier turn is not seen) and a notice that comes after
the real end cannot be told from one before it, so it skips a little too much. The rows of `firings.jsonl` and `stops.jsonl` carry
`wait` (also without `--guard`, to count firings by it) and `at`, the stop's place among all of the turn's stops: with `--stops final`
`stop` is always 0, and the judge tasks and their ids go by `at`. The report also counts #22's firings where the approximation of
`uncommitted` disagrees with the transcript (a later commit in the turn, a commit or a clean tree in the reply), apart from the probe's.

## Windows for outside data (E3b)

`REPLAY_SCRIPT=e3b-window scripts/memory-eval2/run-replay.sh <build with provenance.ts' itemsInContext> E3b` reads every transcript with the
app's own Claude timeline parser and, for each `remember` call, cuts three windows from the items before it (since the user last typed;
since the last condensing; the last 3 typed messages or the condensing if nearer) and asks the build's `outsideStep` / `outsideMessage`
whether outside data is in it; it also counts the basis-user calls for which a sentence of what the user typed is accepted by `quoteSays`.
No helper calls. Output: `OUT/report/e3b-window.{md,json}`.

`windows.ts` holds what the E3b scripts share (the transcripts through the timeline parser, the windows, the quote search).
`e3b-checks.ts` (`REPLAY_SCRIPT=e3b-checks run-replay.sh <build> E3c`) makes two reports from it, no helper calls:
`OUT/report/e3b-quote-check.{md,json}` crosses the judged mark of E3's 60 basis-user notes (2 stated, 1 implied, 0 not stated) with
what e3b's sentence search finds (a quote the binding accepts in the last 3 typed messages, only further back, none), all and by
exposure under (b); `OUT/report/e3b-subagents.{md,json}` counts the exposed calls under (b) whose only outside sources are a subagent's
reply or `child_sessions` output, follows each subagent into its own transcript (the key is in the reply's header or the listing) and
asks, with the build's own rules, (i) whether it had outside data when it replied and (ii) whether the lead had when it started it, and
how many calls stop being exposed if a reply counts only when (i) or (ii) holds (also with nested subagent replies not counting); it
also counts the calls exposed only by curl, with the hosts (hosts only). A note's type is read from `OUT/note-types.json` (id to type,
dumped once from the app's database read-only, since the copy predates the typing) or the call's own `type`.

## Capture (E1)

`extract-typed.js` writes `OUT/typed.jsonl`: every message a person typed in every top-level session since memory began, in time
order. `capture-replay.ts` runs them through the build's `observeTyped` (WS-D) with the store as it stood before each, the clock
at its time, and the app's own embedding and helper (counted); what the capture wrote (every table the build adds) goes to
`runs/<label>/tables.json`. `--tuning '{"perDay":1000,"asksPerDay":1000}'` lifts the day limits (E1-nolimit: the helper's answers differ between runs, so the union of both runs' rules is judged: `e1-report.js --label E1 --extra E1-nolimit`; once marked, the report gives each path's precision against 0.8). `--dry` tests the plumbing without the capture, `--autosave standing,recurrent,profile` and `--tuning` set
`captureTuning` (the profile path compares what is typed with the sentences of the profiles in the store, which the replay's world holds as profile entries).

```bash
node dist/dev/extract-typed.js     # OUT/typed.jsonl (compaction summaries, which Claude Code writes and the app never sends, are left out)
REPLAY_SCRIPT=capture-replay scripts/memory-eval2/run-replay.sh <build with the profile path> E1      # live helper, every autoSave path off: everything is proposed
MEMORY_EVAL2_AUDIT=<audit folder> node dist/dev/e1-report.js     # OUT/e1-capture.md, judgments/e1-tasks-NN.jsonl (blind), e1-task-map.jsonl
```

`e1-report.js` counts the rules proposed per path (`standing`, `recurrent`, `profile`) and per week, and for each of the audit's repeat
cases (`repeat-cases.jsonl`) finds the sentence in `memory_directives` (same session, within two minutes, the case's words) and says
whether a rule for its cluster was proposed before the message, by it, or after, or whether a kept note already existed, or the
sentence was not read as one that tells agents how to work. The tasks are every proposed rule with its dated quotes and where it would
go (JUDGE.md "Rules proposed from what the user typed").

## Trust (E3) and the prior (E7)

`e3-trust.js` takes the `remember` calls with basis user (`calls-all.jsonl`), counts those made in a turn where the agent had read
outside data (the plan's list, from the transcripts' tool calls), and writes 60 stratified judge tasks (the note and the typed
messages before it, at most 3,000 characters: stated, implied, not stated; `JUDGE.md`). `e7-prior.js` rebuilds the use events
from the transcripts (the app's own test of a use, `seeUses`; recall listings; replaces), takes snapshots at the sessions'
starts, and reports the AUC of "used within 14 days" for today's boost, ACT-R activation and the use counts, pooled and within a
start, with a bootstrap over sessions. Its ACT-R formula is written in the script (`actrActivation`) to match the plan.

## Retrieval additions (E0, E4, E6)

The candidate's retrieval changes sit behind `memoryTuning` keys (`pointers`, `pointerBand`, `pointerMax`, `gate` 'zmin'|'bh', `fdrQ`,
`alphaGlobal`, `keys`, `keyMinSim`, `prior` 'boost'|'actr', `unusedOffset`, `explore`, `childPackage`). The candidate's defaults have the
good ones on, so a run that should leave them off says so: `e4-variants.json` (run by `run-e4.sh`) has `C0` (every one off) and the variants, each a change
from `C0`.

```bash
# E0: every new flag off reproduces V0 exactly (V0 is the baseline checkout's run: run-replay.sh <baseline> V0)
scripts/memory-eval2/run-e4.sh <candidate> --sets dev,test --only C0 --prefix E0-
REPLAY_SCRIPT=e0-compare scripts/memory-eval2/run-replay.sh <candidate> E0-CMP --a V0 --b E0-C0     # exit 1 when anything differs
# keys: the tidy-up's keys step, once, on a copy of the store (types the notes first: the step keys only typed rules, pitfalls,
# decisions, preferences and facts), counted helper calls; writes OUT/keys.json (each key with its vector and the text it was written for)
REPLAY_SCRIPT=keys-step scripts/memory-eval2/run-replay.sh <candidate> KEYS
# E4: the variants on dev (a run is skipped when its deliveries exist), then pooled blind judging as above
scripts/memory-eval2/run-e4.sh <candidate> --sets dev [--only C0,ptr,keys]
node dist/dev/pool.js --variants V0,E4-C0,E4-ptr,E4-bh10 --sets dev --out tasks-e4 --shards 4
node dist/dev/metrics.js --variants V0,E4-C0,E4-ptr,E4-bh10 --sets dev
# E6: the briefs of Hydor subagents (sessions with a parent) and their leads' given notes; V0 and the package are two runs of the same briefs
node dist/dev/extract-children.js --n 60                  # OUT/children.jsonl, children-summary.json
scripts/memory-eval2/run-replay.sh <baseline> V0-child --sets child
scripts/memory-eval2/run-replay.sh <candidate> E6-pkg --sets child --tuning '{"childPackage":true,"pointers":false,"keys":false}'
scripts/memory-eval2/run-replay.sh <candidate> E6-off --sets child --tuning '{"childPackage":false,"pointers":false,"keys":false}'
```

- **Keys in the replay.** `world.ts` attaches each key of `keys.json` to its note when the replay's tuning has `keys` on (the notes and
  their keys come as the notes were made; a note reworded since the key was written loses it). Without `keys.json` there are no keys.
- **Pointers** (`p:<id>`, a `#id · title` line under "Also possibly related") are items of their own type. They are judged by the full text
  of the note they point to, under the note's own `n:<id>` task, so a judgment is shared with a full delivery of that note, and
  `metrics.js` reports them in a table of their own ("Pointers"), never mixed into the notes'.
- **The replay turns the candidate's capture off** (`memory.learn.enabled` = 0): a retrieval replay measures delivery, and the capture
  would read each typed message and may ask the helper.
- **Subagents.** `extract-children.js` samples briefs (at most two a lead) and, for each, the notes the lead had been given before the
  child began (read from the reminders in the lead's transcript); the replay writes them as the lead's given list and starts the child with
  `extra.parent`, as the app does. V0 ignores both. Judges see up to 6,000 characters of a brief.
- **Not simulated**: the counters of a past moment. Hits, uses and `given` (how often a note was given, which `unusedOffset` reads with
  `uses`) are the copy's final values spread evenly over each note's life from its creation, so a note counts as "given five times and
  never used" only roughly when the app did.

## Supersession and preservation (E5)

```bash
REPLAY_SCRIPT=e5-supersede scripts/memory-eval2/run-replay.sh <candidate> E5 --rounds 4 --merge-rounds 2   # the supersede step in rounds, then the merge step, on a copy
node dist/dev/e5-report.js --label E5 --pairs 80 --rewrites 40 --shards 2    # judgments/e5-label-tasks-NN.jsonl, e5-loss-tasks-NN.jsonl, e5-task-map.jsonl, OUT/e5-supersede.md
```

`e5-supersede.js` asks the helper what the tidy-up's steps ask (counted: calls, characters, seconds) and keeps every pair with its label
and what the step did, and every rewrite with its sources and whether the preservation check applied it, kept it back (with what it said
was missing) or the length limit stopped it. `e5-report.js` draws the judge tasks: pairs the helper called duplicate, supersedes or
conditional first, the rest of the sample from "distinct"; rewrites the check kept back first, then applied and over-length ones as
controls. A judge marks pairs (JUDGE.md "Supersede labels") and rewrites (JUDGE.md "Rewrites"); the map says which is which.

## What it found (December 2026)

The numbers, and what they changed in the memory code, are in `docs/memory-internals.md`.
