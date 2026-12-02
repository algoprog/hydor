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
- what came back is parsed into items (`n:<id>`, `p:<id>` for a pointer line `#id · title`, `w:<path>`, `s:<name>`; pointers are listed and counted but not judged as notes) and written with its characters to
  `runs/<label>/deliveries.jsonl`, the settings and timings to `meta.json`.

The tuning goes to `memoryTuning` in `server/memory/search.ts`; the baseline has none, so it takes no `--tuning`, and an unknown key
fails the run. Retrieval and delivery added keys to it: `pointers`, `pointerBand`, `pointerMax`, `gate` and `fdrQ`, `alphaGlobal`, `unusedOffset`, `prior` (`boost` or `actr`), `keys` and `keyMinSim`, `explore` and `childPackage`: a candidate that has them is replayed with e.g. `--tuning '{"pointers":false,"keys":false,"childPackage":false}'` for what it delivered before them (docs/memory-internals.md, “Retrieval and delivery”).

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

## What it found (December 2026)

The numbers, and what they changed in the memory code, are in `docs/memory-internals.md`.
