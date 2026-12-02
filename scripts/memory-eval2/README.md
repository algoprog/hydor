# Memory evaluation v2

Decides whether each planned change to Hydor's agent memory helps (`research/memory-audit/plan.md`, workstream D). It
builds on `scripts/memory-eval` (which replays note picking with the picking written again) but runs **the app's own code**:
the same replay script is bundled against a checkout (the baseline V0, the candidate) and run on the same copy of the database,
with the memory code's tuning (`memoryTuning`, workstream A0) set from the command line. Everything it reads or writes
lives under `/tmp/memory-eval2` (`MEMORY_EVAL2_OUT`); no text of the user's sessions or notes goes into the repository. It
reads a copy of the database, never the live one, and never starts a scratch server (the replays call the memory feature's
own functions; one-shot helper calls only where a step needs the helper).

CPU only: `CUDA_VISIBLE_DEVICES` empty, embeddings by the app's own Python (`HYDOR_EMBED_PYTHON=~/.web-agent/memory/venv/bin/python`).
Use `nice -n 19`, and `job run` for anything over ten minutes. The wrappers set these.

## The data side (no new app code)

```bash
scripts/memory-eval2/make-base.sh        # copy.db (sqlite3 .backup of the live database) and base.db (without the transcript text index)
OUTDIR=dist/dev node scripts/build-server.mjs scripts/memory-eval2/{extract,extract-calls,embed-notes}.ts   # in a worktree with node_modules linked
export CUDA_VISIBLE_DEVICES= DATA_DIR=/tmp/memory-eval2/data HYDOR_EMBED_PYTHON=$HOME/.web-agent/memory/venv/bin/python; mkdir -p $DATA_DIR
node dist/dev/extract.js         # sets.json, sessions.jsonl, notes.json
node dist/dev/extract-calls.js   # calls-all.jsonl: every remember, forget and recall call of every top-level session
node dist/dev/embed-notes.js     # vec-docs.json: a vector for every text any note had
```

| file | holds |
|---|---|
| `sets.json` | the dev set (the 40 sessions of `delivery-sample.json`) and the test set (40 others, seed 20261202) |
| `sessions.jsonl` | per session: its typed and injected messages in order, each with **origin**, the app's view of it, the thread, its time and what Hydor delivered at it then (parsed from the transcript's reminders); the commands and tool calls in order with their working folders; its `remember`, `recall` (with the notes cited after) and `forget` calls |
| `notes.json` | every note, topic, finding and profile with its texts over time, deletion time, links: the store at any moment |
| `calls-all.jsonl` | the memory tool calls of all 352 top-level sessions since 31 October (the save-time and `recall` replays use these) |
| `vec-docs.json` | the embedding of every text a note had (as a document), by hash |

Message **origins**: `first` (the first message typed), `later` (a later typed message), `option` (a click on an option card,
"I’ll go with: …": typed text, grouped with `later` in the tables), `resume` (a "Continue where you left off", or a usage-limit
notice ending with it, under 300 characters), `injected` (put in by the app or another session: subagent replies and task
notifications, cross-session and swarm messages, notices; with a `sub` kind). `cleanUser` (`server/suggest/texts.ts`) decides
what was typed. `via` says how the app calls memory for the message: `spawn` (the first message, a resume, and any message
where the transcript shows a start-style block) or `aboutMessage` (all others).

The test set: 40 top-level Claude Code sessions created 2026-11-04 to 2026-12-01 with two or more typed messages and not begun
by a lead agent's brief, 25 in /home/chris/web-agent, 10 in /home/chris/search-agent, 5 elsewhere, none in dev (161
qualified). A third set, `extra`, holds the 34 other sessions the audit's repeat cases happened in: only their commands are
used (violations), never retrieval.

| set | sessions | messages | first | later | option | resume | injected | commands and tool calls | remember / recall |
|---|---|---|---|---|---|---|---|---|---|
| dev | 40 | 237 | 40 | 40 | 7 | 7 | 143 (118 subagent, 23 cross-session, 2 local) | 4,248 | 36 / 59 |
| test | 40 | 934 | 40 | 295 | 33 | 29 | 537 (530 subagent, 4 swarm, 2 usage-limit, 1 local) | 9,944 | 156 / 123 |

Checks of the extraction: the notes parsed from the transcripts' reminders match 256 of the 257 note ids the audit judged
(`message_no` of a judgment is the message position + 1, which is how the audit's judgments are matched to messages here).

## The retrieval replay (V0, the candidate, its variants)

```bash
git worktree add --detach /tmp/hydor-v0 1a76835e5          # the baseline, built there; node_modules is linked by the script
scripts/memory-eval2/run-replay.sh /tmp/hydor-v0 V0         # ~5 minutes: 1,171 messages of dev and test
scripts/memory-eval2/run-replay.sh <candidate checkout> V2  # same script, bundled against the candidate
scripts/memory-eval2/run-variants.sh <candidate checkout> main      # V1 (ctxWeight 1), V2, V3 (hubWeight 0.5)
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

**How close the replay is to what happened** (V0 against the notes the transcripts show were delivered): dev start blocks, 209
notes delivered then, 210 replayed, 156 the same; dev later messages, 47 then, 52 replayed, 36 the same; test start blocks 130 of 252
(the code changed during the month: the bar was 2.6 until 17 November), test later messages 173 of 254. `recall` replayed with the
same query against the store of that moment: the same 25 entries in 92% of cases, the top five in 85%.

Known gaps, the same for every variant: the wiki is the wiki **now** (its index and files; not as of each message); skills are those
of the library and `~/.claude/skills` now; the session's title is its final one; use counters are approximations (above); the
model's availability then (a start sometimes found notes by words only) is not replayed; file-touch notes are out of scope
(6 such blocks in 411 sessions).

## Pooled, blind judging

```bash
node dist/dev/pool.js --variants V0,V1,V2,V3 --sets test --count     # how many tasks, by kind, without writing any
node dist/dev/pool.js --variants V0,V1,V2,V3 --sets test --shards 4  # judgments/tasks-NN.jsonl, shuffled, no variant labels
node dist/dev/pool.js --variants V0,V1,V2,V3 --sets dev --out tasks-dev --shards 4
node dist/dev/import-judgments.js --audit                            # the audit's 317 dev judgments, matched to messages and items
node dist/dev/import-judgments.js judgments/out-01.jsonl --by judge-1   # a judge's lines {"tid", "score"}
```

A task is the union over the variants of the items delivered at a message, minus those already judged: the typed message (or what
the app put in, with its origin), the thread (title, first typed message, previous typed message, at most 2,000 characters) and the
item. `tid` is a hash of the message and the item, so the same item at the same message is judged once. `judgments/task-map.jsonl`
ties each tid to its message, item and the variants that delivered it; judges never get it. Judges follow `JUDGE.md` (0, 1 or 2 as in the
audit; also 0 or 1 for folds and 0, 1, 2 for firings). Do not judge items yourself (the person who runs the evaluation hands the
files to a judge).

**Tasks V0 alone makes** (after the audit's judgments are imported): test **908** (562 notes, 268 wiki lines, 78 skill hints; by
message: 282 at first messages, 284 at later ones, 69 at resumes, 273 at injected ones); dev 517 pooled, 210 already judged by the
audit, **307** to judge. Each added variant adds only the items V0 did not deliver.

## Metrics

```bash
node dist/dev/metrics.js --variants V0,V1,V2,V3 --sets test [--by message|session] [--boot 10000] [--name report]
node dist/dev/metrics.js --selftest        # V0 against a copy of itself and a thinned copy, on synthetic judgments (pipeline test)
```

Tables, per variant against the first named: notes at first messages, at later typed messages (option clicks included), at resumes,
at injected messages, then wiki lines (every message) and skill hints (first messages). Rows: items per message; precision (the share
judged 2, and judged 1 or 2, over judged items); unrelated (0) per message; recall of the pool's 2s (the pool is the items any named
variant delivered at those messages and a judge marked 2); abstention (of the messages whose pool has no 2, the share where the
variant gave nothing); characters per message. Differences carry 95% intervals from a paired bootstrap (10,000 resamples of messages,
or of sessions with `--by session`). An item without a judgment never counts as a 2 and is left out of precision: each table says how
many there are and flags a gap. The self-test gives exactly 0 [0, 0] for V0 against V0 and a clear loss for a thinned copy.

## Action-time rules (workstream C, waits for it)

```bash
node dist/dev/store-steps.js --label S1                                # first the leaner store: its output has the triggers
REPLAY_SCRIPT=actions scripts/memory-eval2/run-replay.sh <candidate> C1 --db /tmp/memory-eval2/store-after.db --sets dev,test,extra
node dist/dev/actions-report.js --label C1 --tasks --sets test        # firing notes as judge tasks
node dist/dev/actions-report.js --label C1 --sets test                # firings and characters per session, judged precision, coverage, violations
```

`actions.ts` posts every command and tool call to the build's own hook route (`POST /agent/claude/memory-act`, the plan's payload,
with a hook bearer signed for the run), in order per session, with what each session had been given already seeded in
`memory_given`; it records `additionalContext` and hard denials. `actions-report.ts` makes the report: firings and characters
added per session; precision of the judged firings; coverage of the agents' procedural `recall` calls (a firing of a note the agent then
cited or ran came before); violations of never-rules (`npm run build` in the live checkout, `pkill -f`, the forbidden tags) and of
the audit's repeat cases (a firing of an involved note before the user's correction, and in the turn before it). **Stub:** the
route and `memory_triggers` do not exist in the base build, so `actions.js` stops with "STUB: no route …" (exit 2). When C lands, if
its route is registered elsewhere or its payload differs, change `payloadFor` and the registrar list at the top of `actions.ts`. The
machinery is tested with the base build's file-touch route (`--route /agent/claude/memory-touch --touch`).

## Save-time consolidation (workstream B)

```bash
node dist/dev/saves.js --part vectors [--near 0.75,0.8,0.85]     # needs no new code: prompt rate and duplicate catch rate from vectors
REPLAY_SCRIPT=saves scripts/memory-eval2/run-replay.sh <build> V0-saves --part tool   # the build's own remember tool on each call
```

Part `vectors` replays each of the 593 historical new-note calls against the notes of that moment and reports the share the
consolidation would have stopped at NEAR 0.75, 0.80 and 0.85, and how many later members of the audit's 27 duplicate groups
(`store.md` §4) have an earlier member among the 3 nearest when they are made. Part `tool` runs the build's `remember` on each call in a
savepoint that is rolled back and classifies the answer (saved, updated, already, prompted, error). Run it on V0 now and on the candidate when B lands.

## The leaner store (workstreams B and C, waits for them)

`store-steps.js --label S1 [--steps types,events,fold,topics,areas,backfill]` copies base.db to `store-after.db`, calls each step
function directly with the helper (names tried are in `STEPS` at the top; a step it cannot find is reported as waiting, the rest run),
and reports active notes before and after, the folds, and the type agreement with `store-notes.jsonl` as Cohen's kappa. `--tasks`
writes the folds as judge tasks (0 or 1: every actionable fact kept?), `--report` reads the judgments. Then `recall.js` shows
what the agents' look-ups would still find:

```bash
REPLAY_SCRIPT=recall scripts/memory-eval2/run-replay.sh <build> V0-recall --mode time   # historical queries, store of each moment: answer size, cited notes in full
REPLAY_SCRIPT=recall scripts/memory-eval2/run-replay.sh <build> S1-recall --mode now --db /tmp/memory-eval2/store-after.db   # the tidied store: folded notes count through their fold
node dist/dev/recall.js --report V0-recall,V2-recall                  # paired comparison (calls resampled by session; build recall.ts first)
```

## The candidate (`/tmp/hydor-mem-int`, commit 4bf46937f), as run on 2 December

The scripts are written against the candidate's real interfaces: `memoryTuning`, the thread query (`messageQuery` through
`aboutMessage` and `spawn`; the stand-in `Deps` gives the session's title and typed messages so far), `refreshHubness` (called before
each message when `hubWeight` > 0; its reference set is the latest 1,000 chunks of the user's messages **now**, which includes
messages later than the one replayed), `recallSearch` through the `recall` tool, `typeNotes`, `archiveEvents`, `dissolveTopics`,
`giveAreas`, `foldNotes` and `backfillTriggers` through `store-steps.ts`, and `/agent/claude/memory-act` through `actions.ts`.
`optional.ts` is written by `run-replay.sh` for each checkout, so the same files bundle against the base build too.

- Retrieval on dev: V1, V2, V3 and the 12 grid settings (`runs/V1` … `runs/g-*`, all with 237 messages and no errors). Test has
  not been run: it waits for the settings chosen on dev.
- Judge tasks for dev: `judgments/dev-all-01..04.jsonl`, 410 tasks (the union over V0–V3 and the grids, minus the 223 items the audit
  judged). Test tasks are made with `pool.js --variants V0,<chosen> --sets test` once the settings are chosen.
- Store (`store-steps.js --label S2`, then `--label S3 --steps fold --fold-groups 40 --from …`): the output database is
  `/tmp/memory-eval2/store-after.db`. Typing ran through every note (563 typed; kappa 0.64 against the audit's labels over 548 notes, 72% agree),
  4 event notes archived, 5 topics dissolved, areas for 577 notes, 128 notes given 161 trigger patterns by the backfill (12 rounds at most,
  to exhaust the candidates). Folding looked at all 33 candidate groups: the helper said "not one procedure" for 30, and 3 folds were
  refused (two over 800 characters by 3 and 33, one missing 30 facts). No fold was made, so there are no fold judge tasks.
- Actions (`actions.js --label C1 --sets dev,test,extra`): 25,116 commands and tool calls in 114 sessions, 860 firings, no hard denial
  (triggers from the backfill are `auto`, and only `user` basis notes can be hard). `action-tasks-01.jsonl` holds the 505 firing notes of the test sessions to judge.
- Save-time and `recall`: `runs/C-saves`, `runs/C-recall`, `runs/C-now-before`, `runs/C-now-after`.

## Where each script stands

| step | state |
|---|---|
| data, replay, V0, pooling, judgment import, metrics, self-test | done and run |
| V1 to V3 and the grids on dev | run; judging pending |
| the same on test | not run (waits for the settings) |
| `recall`, `saves` (vectors and tool), `store-steps`, `actions` on the candidate | run; the numbers that need judges (firings, folds) wait for them |
