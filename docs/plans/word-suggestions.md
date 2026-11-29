# Word suggestions: grey text after the caret

*The spec the first build of word suggestions follows (23 November 2026); change it as the build teaches better.*

## What it is

While someone types in Hydor, the rest of the word they are typing appears after the caret in grey, and the word
after it dimmer still. **Tab** takes the word (pressed again, the next one), **→** at the end of the text takes both,
**Esc** hides them until the next word. Everything runs on the person's own computer: a small model of our own (49M
parameters, 200 languages, kept learning from what this person writes) mixed with Qwen3.5-0.8B-Base (8-bit, through
llama.cpp) when the computer has the memory for it. Nothing typed leaves the machine.

It works **inside a text** too, not only at its end: with text after the caret on its line, the word shows on a small chip over the
caret (the text itself never moves), and it is chosen to fit what follows. And a **word typed wrong** is marked, with the right word on
a chip of another look over it: Tab (or a tap) puts it in, Esc (or its ×) keeps the word as typed, for good.

It is on from the start, and sets itself up the first time someone types in a message box or a document (it
downloads about 1.3 GB then; a server no one types on downloads nothing): **Settings → Capabilities → Word
suggestions**, where every part of it can be set, and where it is turned off.

Where the numbers come from: the experiments behind it (FLORES-200 in 193 spaced languages and a test set of real
chat messages, judged by decoding each suggestion as the app would and counting the keystrokes it saves at a given
share of right suggestions) found that the small model, pretrained on public text in 200 languages and personalised
on the person's own writing with the public text replayed beside it, adds to Qwen3.5: through a per-language switch,
9.0% → 10.5% of keystrokes saved over 193 languages at 40% precision; on chat, personalised and mixed through a
learned gate, 30.5% → 31.5%. Documents are best served by Qwen3.5 alone. Version 2 of the small model (24 November 2026)
added a last pretraining stage on typed text (WildChat messages, Enron and Sinabis email, a third of 1 billion tokens): on
its own it saves more on email (17.0% → 23.4%), chat (13.2% → 16.1%) and messages (23.0% → 24.0%); mixed through the
switch on FLORES it saves 10.3% (0.2 points below version 1, at the edge of the noise), and personalised on chat 31.3%.

## The parts and where the code goes

| Part | Where | What |
|---|---|---|
| Engine (Python) | `server/suggest/py/hydor_suggest/` | the small model, mixing, language guess, session cache, constrained decoding, the llama-server client, the worker, personalisation |
| Server (Node) | `server/suggest/*.ts` | settings, setup (Python, llama.cpp, models), the llama-server and worker processes, routes, the texts for personalisation and its schedule |
| Shared types | `shared/suggest.ts` | the API's bodies and answers, the settings and their defaults |
| Web | `web/src/features/suggest/` | the grey text in message boxes and Docs, keys, the Settings section |
| Model release | Hugging Face `algoprog/hydor-suggest-49m` (pinned revision) | the files below |

### Folders on the computer

- `<DATA_DIR>/suggest/venv/`: the Python for the engine (ONNX Runtime, tokenizers, numpy, safetensors; about 150 MB), made with
  uv when it is there, else `python3 -m venv` + pip, as `server/memory/embed.ts` does; the package string kept in
  `venv/.packages` (a different string rebuilds it). PyTorch's CPU build is added to the same environment the first time learning
  on the processor runs (in the background, the learning line says so; the marker then adds `torch`); an environment an older
  version made (PyTorch, no ONNX Runtime) is kept, with ONNX Runtime added. `venv-gpu` (PyTorch's CUDA build) is for learning on a card only.
  Never the memory venv (its check deletes torch).
- `<DATA_DIR>/suggest/llama/<tag>/`: llama.cpp's prebuilt `llama-server` for this platform (pinned release, per-asset
  SHA-256, as `server/voice/whisper.ts` pins whisper.cpp).
- The model files (the release, the GGUF): the user cache as `modelDir()` in embed.ts does
  (`~/.cache/hydor/suggest/…`, `~/Library/Caches/hydor/suggest/…`, `%LOCALAPPDATA%\hydor\cache\suggest\…`;
  `<DATA_DIR>/suggest/models/…` in Docker), downloaded with `downloadFiles` (resumable, SHA-256, `.complete` mark).
- `<DATA_DIR>/suggest/personal/`: the personalised model, its meta, the training state; private (0700 folder, 0600
  files). The texts handed to training are written to `<DATA_DIR>/suggest/personal/train/texts.jsonl` and deleted
  when training ends.

Environment overrides (for development and tests; documented in docs/configuration.md):
`HYDOR_SUGGEST=off` (never set up), `HYDOR_SUGGEST_PYTHON` (a Python that has the packages: used as it is),
`HYDOR_SUGGEST_MODEL_DIR` (a folder holding the release files: no download), `HYDOR_SUGGEST_GGUF` (a GGUF file),
`HYDOR_SUGGEST_LLAMA_SERVER` (a llama-server binary).

## The model release (one folder, one Hugging Face repo)

- `config.json`: `{"format": "hydor-suggest/1", "slm": {SLMConfig fields: arch, vocab, d, n_layers, ffn, heads,
  kv_heads, kernel, window, sandwich, qk_norm, rotary, rope_theta, max_len, norm_eps, emb_rank}, "specials": ["<unk>",
  "<bos>", "<eos>", "<agent>", "<user>", "<doc>"], "llm_vocab": <rows of Qwen3.5's output>, "max_ctx_tokens": 256,
  "llm": {"repo": "Qwen/Qwen3.5-0.8B-Base", "gguf_repo": "ggml-org/Qwen3.5-0.8B-Base-GGUF"}}`. The small model's ids
  are the specials (0–5), then every Qwen3.5 id shifted by 6.
- `model.safetensors`: the small model's weights, float32, the research model's state_dict names.
- `tokenizer.json`: Qwen3.5's tokenizer (Apache-2.0, its notice in the card); both models read the same ids.
- `gate.json`: the learned gate (research format: features, w, b, mu, sd), fitted on FLORES-200 dev with this model.
- `switch.json`: per language, `llm` or `mix`, chosen on FLORES-200 dev; `default`.
- `lid.json` + `lid.bin`: the language guess: per language (FLORES codes, as `switch.json`), log-probabilities of the
  tokens it uses most (from the pretraining text), and a floor; naive Bayes over the context's token ids.
- `calibration.json`: for each plan (`mix`, `llm`, `slm`), the confidence threshold θ that gives 30%, 40% and 50% of
  shown suggestions right in the research's real decoding (FLORES-200). The app's pin of the release
  (`SMALL_MODEL.calibration` in `server/suggest/pins.ts`) adds the thresholds for 20% (Settings' More), 25%, 55% and 60%
  (the most an agent can set), measured the same way on the same events (the small model alone never reaches 60%: its
  60% is the lowest threshold where it is surest, about 56% right); the release's own points come first, so a release that lists them needs none.
- `replay/`: public pretraining text (FineWeb-2 and the OpenAssistant / Aya chats only), already tokenised
  (`replay.u32` little-endian token ids, `index.json` with the sequences' offsets, kinds and languages): personalising
  replays it 1:1 beside the person's text, or the other languages are forgotten.
- `README.md` (the card: what it is, data and licences, results, how Hydor uses it), `LICENSE`.

## The engine (Python)

Ported from `research/word-suggest` (not in the repository): `ws/slm.py` (model, incremental state), `ws/vocab.py`
(specials, prefixes, mapping to Qwen's ids), `ws/mix.py` (gate features, gate, switch), `ws/cache.py` (session cache),
`ws/tokbytes.py` (token bytes, word ends, allowed sets), `scripts/real_chances.py` (constrained decoding and its
confidence) and `ws/train.py` + `scripts/train_slm.py` (personalising with replay). The port must give the research
code's numbers for the same inputs (its tests compare them).

### The small model on ONNX Runtime

Suggesting imports no torch. `hydor_suggest/ort_slm.py` runs the model's body as an ONNX graph, one chunk of new tokens at a
time (`slm.onnx`, 313 KB, made from `graph.py` by `export_onnx.py`; it ships with the app, since it holds no weights). Its inputs are
the new tokens' embedding rows, the position and the state (each convolution layer's last values, each attention layer's keys and
values); its outputs the last token's hidden state taken to the embedding's width and the new state (the inputs are never
changed). The embedding table (248k rows) and the output layer stay in NumPy: the table is the biggest part of the model, and the
output layer is the table times that vector, split over the threads. The weights are named initializers with no data in the file;
the session is made with each one replaced from a `model.safetensors` (`SessionOptions.add_initializer`), the release's or the
person's (the same names as `model.py`'s state_dict), so one graph serves both. A graph in the release folder or the personal one
(`slm.onnx`) is used before the bundled one when its architecture matches. `model.py` stays for learning (`train.py`).
If ONNX Runtime cannot be loaded, the worker ends with why ("ONNX Runtime could not be loaded on this computer (…)"), which the status
shows. Dynamic int8 quantisation of the body's matrix products was tried and not used: it halves the body's time but disagrees with
PyTorch on the top token 4 times in 10 (60% agreement), against 100% for float32.

### The worker: JSON lines on stdin and stdout

Started as `python -I <dist>/server/suggest/py/worker.py`; prints `{"status": "loading"}` and, once loaded,
`{"ready": true, "rss": <MB>}`. Every request has an `id`; every answer carries it back.

- `{"id", "op": "load", "model_dir", "personal_dir": str|null, "llm_url": str|null, "threads": int,
  "options": {"k": 1000}, "calibration"?: {plan: {precision: θ}}}` (the pin's thresholds; none for a folder of one's own) → `{"id", "ok": true, "model": "base"|"personal", "languages": {…user token counts…}}`.
  Sent first and again after training or when the LLM starts or stops (a `null` llm_url: the small model alone).
- `{"id", "op": "suggest", "surface": "chat"|"doc"|"text", "text", "reply"?, "prev"?, "doc"?, "session"?,
  "precision": 0.2, "next": true, "cache": true, "switch": true}` → `{"id", "word", "next", "conf", "conf_next",
  "theta", "show", "show_next", "plan", "lang", "model", "ms": {"total", "llm", "slm"}}` (`model`: `"base"` or
  `"personal"`, the small model that answered; absent when Qwen3.5 alone did).
  With `"after"` (and `"apart"`) the word is for inside a text; with `"fix": true` the answer may have `"fix": {"back", "typed", "word",
  "conf", "open"?}`; with `"want": "fix"` only that is worked out (`word` and `next` are empty).
- `{"id", "op": "session", "session", "texts": [str]}`: the session's earlier text for its cache (Node sends it once
  per session and when it grows); the worker keeps the last 20 sessions' caches.
- `{"id", "op": "cancel", "target": <id>}`: drop a suggest that is waiting or stop it between decoding steps (its
  answer is then `{"id", "cancelled": true}`).
- `{"id", "op": "stats"}` → `{"id", "rss", "requests", "p50_ms", "p90_ms"}`.
- An error: `{"id", "error": "…"}`. The worker reads one request at a time but reads stdin on a thread, so a cancel
  arrives while a suggestion is being decoded.

### What `suggest` does

1. **Split the text**: `R` = the word being typed with the whitespace before it (the research's `lead + word[:k]`:
   at a word boundary right after a space, `R` = that space); the context = everything before `R`, its last
   `typed words` (100) words. Chat: `agent_ctx` = the last 100 words of `reply`, `user_ctx` = "" (the typed text is the
   target's earlier part), as in the research's chat examples; `prev` (the person's previous message) goes in the
   session cache only. Doc: `doc_ctx` = the last 100 words of `doc` (the text before the caret's paragraph) and the
   paragraph's text before the word as the target's earlier part. Text: no context but the typed text.
2. **Token ids**: the LLM reads `build_prefix(plain)` tokenised, then the target's earlier part tokenised on its own
   (as the research did); the small model reads `prefix_from_ids(surface, agent, user, doc)` then the same target
   ids shifted. Both kept from one request to the next: the small model's state is extended when the new context
   only adds tokens (else run again: it is about 300 tokens at most).
3. **The plan** (the distribution suggestions are decoded from):
   - `doc` → `llm` (Qwen3.5 alone; `slm` when the LLM is not running).
   - `chat` and `text` → `slm` when the LLM is not running; else the language guess on the context (posterior ≥ 0.9
     over at least 8 tokens, else no language) decides the small model and the plan together. The personal model is
     used where the guess is a language it was trained on with at least 2,000 of the person's own tokens
     (`PERSONAL_LANG_TOKENS`, from `meta.json`'s `languages`), and where no language was guessed: the plan is `mix`
     (personalisation is what helps there, and the switch would turn it off: it gives English, Greek and every major
     language to the LLM). Every other language keeps the published model (personalising costs the languages the person
     does not write in: in the simulation of 96 nights the loss on public text rose to 6.26 even after one run): with `switch` on the
     switch's choice (`llm`, Qwen3.5 alone, or `mix` with the published model), else `mix`. A document keeps `llm`
     (or `slm` without the LLM, then with the personal model when there is one).
   - Both small models are loaded when there is a personal one (`Slot` in `engine.py`: the model, its own incremental
     state and its gate; one ONNX graph, two weight sets); the answer says which one was used (`model`). A personal
     model that cannot be loaded leaves the published one alone (`personal_error` in the load answer).
   - `mix` = per step `λ·P_llm + (1 − λ)·P_slm` (λ is the LLM's weight, as in the research's gate), λ from the gate (the personal gate when personalisation made one,
     else the release's).
4. **The LLM's distribution**: llama-server's `/completion` with the prompt as token ids, `n_predict: 1`,
   `n_probs: k` (1000), `temperature: 0`, `cache_prompt: true`: the top k ids with their log-probabilities (about
   27 ms a step at 4 threads, Backspace included: the server keeps snapshots of the recurrent state). The rest of the
   mass, `r = 1 − Σ top-k`, is spread over the other ids in proportion to the small model's probabilities (plan
   `mix`; plan `llm`: a step whose allowed set has no id in the top k ends the suggestion with confidence 0). The gate's
   LLM features (entropy, top probability) come from the same sparse distribution.
5. **Decoding** (the research's, unchanged): greedy inside the allowed set of the typed bytes `R`, then unconstrained,
   until the word ends (the next arg max begins with whitespace or is end-of-text, or the token carries the whitespace)
   or 8 tokens; the confidence `conf` = the product of the renormalised step probabilities inside the allowed sets ×
   the mass of the word-ending tokens at the end. `word` = what it decoded past `R`'s typed letters. With `next` on and
   the word ended, the following word is decoded the same way with nothing typed: `next` (with its leading space) and
   `conf_next`. Session cache (with `cache` on, chat): `P = (1 − μ)·P_plan + μ·P_cache` as the research's E9.
6. **Showing**: `theta` = calibration.json's θ for the plan at the asked precision, with the pin's points added (between the
   listed precisions: linear); `show = conf ≥ theta`; `show_next = show and conf_next ≥ theta`.

A suggestion takes about 100–150 ms with the LLM at 4 threads; with the small model alone, median 20 ms and 90th percentile 53 ms at 4 threads
(32 and 80 ms at 1; PyTorch took 59 and 150 ms), a worker of about 610 MB (PyTorch: 905 MB) that is ready to answer in about 2 s. With a personal model both small models stay loaded (a second set of weights, 250 MB): the worker is then about 830 MB, as against about 575 MB with one.

### Inside a text (`infill.py`)

The request carries `after` (the text after the caret) when something stands there on the caret's line. Both models read left to right
and were not trained to fill a gap (Qwen3.5-0.8B-Base has the fill-in-the-middle tokens but answers them with line breaks), so the word
is chosen in two steps: the likely words are listed from the left as decoding does (`nbest`: best first, 6 rows at most, about 5 words
with their chances), then each is weighed by the chance that the text after the caret follows it (its first token, read from the row
already computed for the word's end, so this costs nothing). The word typed is not always the last one before the text (people put in
phrases), so the two are mixed: `P(w) = 0.6 P(w | left) + 0.4 P(w | left, right)`. On 2,629 places inside chat messages (the person's own
and OpenAssistant's) with 1 to 6 words taken out, half of them one word, the first guess was right 46.9% of the time from the left alone
and 49.8% so (the last word before the text 47.7% and 55.7%, the words before that 46.1% and 44.2%); a second token of the text would
add 1.4 points for five more rows. A suggestion inside a text must be as sure as
precision 0.4 asks (or the setting, when it is higher): it interrupts more than grey at the end does. No next word, no session cache, and it is
not judged for the fitted thresholds.

### Words typed wrong (`chars.py`, `fixes.py`)

A noisy channel: the right word is the one the models find likely there and that a slip of the fingers turns into what was typed. The
tokens themselves are the words, so there is no word list and no rule of any language; only the commonest English misspellings
(`misspellings.json`, 1,547 of them, from the same corrections) are listed, because the models have read them so often that they find
them likely.

1. **Which word** (`word_at`, `worth`): the one at the caret (with its letters after the caret), else the one just before it (only spaces or
   closing punctuation between). Never: code (a token with a digit, `_`, `/`, `.`, `@`, `#`… inside, text between backticks), ALL CAPS,
   camelCase, one letter or more than 24, scripts written without spaces, and a word that also stands in the reply or what the agents wrote
   in the session, or twice more in what the person wrote (a name, a term: `known`). A word that only lacks an accent is right in a text
   without accents.
2. **The typed word's chance**: its tokens' product and the chance of what follows it (the first token of the text after it when it is known,
   else what ends a word), by the small model. Above `e^-8` nothing within reach could beat it: done (two or three rows of the small model; the
   contexts of the last few words are kept, so the text is not read again).
3. **Candidates** (`candidates`): the tokens that could be the word by their letters (`CharTable.words`: a 64-bit mask of letters and the
   length, about a millisecond over 222,000 tokens), each with its weighted edit distance (`advance`, over all of them at once) and its
   chance; when none is good, words of several tokens, best first, at most 8 more rows. The slips' costs are minus the log of how often people
   make them (22,720 corrections committed on GitHub). The right word is among the first four for 4 typos in 5.
4. **Scoring**: the best two by both models (about 6 rows of Qwen3.5, only for the 2% of right words, and nearly all wrong ones, that get this
   far), then a logistic regression (`typo.json`, one for both models and one for the small model alone; the log odds of the channel, the
   tokens of both words, the length, the lead over the next candidate, a capital) gives the chance that the word is wrong and the candidate
   right. Shown from 0.35 (0.55 with the small model alone; at least 0.5 for a word with a capital inside a sentence).
5. **A word still being typed** (`check_open`, at least 4 letters) is checked too when no word beginning with exactly those letters is likely
   (`beginning_mass`): the candidate is then the whole word, and Tab puts all of it in.
6. **Someone who types fast** finishes words while a request is out, so the word before the one being typed is looked at too, once, and what was
   found is remembered for the last 256 words (`Engine._looked`): it is told again with each answer until there is something newer to tell.

On words the fit never saw (7,703 of them): of 1,558 corrections people committed on GitHub, 60% get the right word and 5.5% a wrong one (92% of
the fixes shown are right); of 692 synthetic slips in 20 languages, 64% and 9% (English 85% right, French 80%, German 75%, Greek 57%, Finnish
46%, Swahili 17%). Of 5,453 right words (the same texts, OpenAssistant messages, Enron email, the person's own messages) 11 were marked, 9 of
them typos people had left in. With the small model alone: 47% and 4% of the GitHub corrections, 10 of 5,453 right words marked. For a word
still being typed: a third of the typos get the right word by its last letter, a quarter before it. A request took 88 ms at the median with
the checks (86 without them), 119 at the 90th percentile (113); the small model alone 12 (12) and 30 (18).

The scripts are in `scripts/word-suggest/scripts/` (`typos.py`, `inside.py`).

The answer's `fix` says where the word begins, how it stands in the text, and the right word; Node leaves out words the person kept
(`kv` `suggest.kept`).

### Personalising (`server/suggest/py/train.py`)

`train.py --texts <jsonl> --base <release dir> --init <release dir> --out <new personal dir>
--replay <release dir>/replay --lr 5e-4 --batch-tokens 4096 --w-user 4 --replay-ratio 0.5 --epochs 1 --holdout 0 --max-tokens 4000000 --threads N
--device auto --resume`. Each line of the texts file: `{"kind": "user"|"agent"|"doc", "text", "ts", "session"?,
"reply"?}` (a user message carries the agent reply it answered, for its chat format). The research recipe: chat
sequences in the small model's own format, user-typed tokens weighted `--w-user`, the rest 1; public text replayed at
half a token per token of the person's (`--replay-ratio 0.5`); AdamW, bf16 autocast on CPU, one pass. The person's own
text is bounded to its newest `--max-tokens` (4 million: after tokenising, newest first by time, the record that
crosses the bound kept; replies only from that stretch of time and at most a quarter as many tokens); `--holdout`
defaults to 5% of the messages when starting from the release, but the server passes 0 (every message is learned from,
so no dev loss: `dev_nll` is in the output only when something was held out). It prints `{"progress": {"done",
"total"}, "loss"}` lines and ends with `{"done": true, "tokens", "seconds", "languages": {lang: the person's tokens}}`; it saves a resume state every 10 minutes and writes
`model.safetensors`, `config.json` and `meta.json` into `--out` only at the end (Node then swaps the folder in).
On a CPU it learns about 1,000 tokens a second at 8 threads: a run on a long history takes hours (it runs when the
computer is idle, at the lowest priority, and resumes after a stop), and every run is like that, because every run starts
from the published model and reads all the person's writing (up to the bound). Incremental runs (from the personal model,
on what was new) were tried and drifted: in a simulation of 96 nights (`scripts/word-suggest/scripts/nights_sim.py`) each
short run started a fresh AdamW at 5e-4 with a warm-up of one to three steps, and the held-out public loss went from 4.46
to 7.75, other languages' FLORES accuracy from 0.22 to 0.10, and the keystrokes saved on the person's chat fell below
Qwen3.5 alone (29.7% against 30.5%); one run from the published model on everything was best (31.4%).

## The server (Node)

- **A Feature** (`server/features/`): routes and a `start` that schedules setup and training. Nothing starts while
  the setting is off, nor while it is on but never used (status `waiting`): the first warm-up (a message box got the
  focus) or request, or turning it on by hand, starts the setup (status `setting-up` with a `detail` line such as
  "Downloading the language model: 320 of 834 MB"), and from then on a start of the server carries on a setup a stop
  cut short and the schedule of learning runs. A setup that fails is tried again after ten minutes, then twenty,
  forty, at most a day. Turning it off stops both processes.
- **The LLM** (`llama-server`): started only when the LLM setting allows it: `on`, or `auto` with at least 8 GB of
  memory in the computer and 2.5 GB available now (`server/models/machine.ts`); otherwise the small model alone, and
  the status says why. Flags: `-m <gguf> -t <threads> -np 1 -c 2048 --host 127.0.0.1 --port <free> --no-webui`.
  Its cache of earlier prompts is off (`LLAMA_ARG_CACHE_RAM=0`, in the environment so that an older llama-server goes on): by default it keeps up
  to 8 GB of them, and it grew from 0.9 to 9.3 GB after 40 boxes typed in; without it 1.2 to 1.4 GB, and a step costs the same 26 ms.
  Stopped after 30 minutes without a request, like the worker; restarted (once a minute at most) if it dies.
- **The worker**: as embed.ts's (lazy start, 3-minute load timeout, idle stop, three crashes in ten minutes = failed).
  Only the newest suggestion of each client (the browser tab's id) is kept: a new one cancels the one before.
- **Personalising**: with `personalise` on and the schedule due (`nightly`: when 20 h have passed and the person has
  not typed for 10 minutes, as memory's tidy-up; `weekly`; `manual`: only "Retrain now"), Node writes the texts
  (below) and runs `train.py` at `nice 19` (Windows: below-normal priority), then `load`s the new personal model.
  Every run starts from the published model (never the personal one) and reads all the texts, not only the new ones;
  it is skipped ("Nothing new to learn from") when nothing was written since the last run's cut-off (`state.json`'s
  `since`). The new model takes the old one's place only when whole. A run is paused
  (`POST /api/suggest/train/pause`: SIGTERM, train.py saves its resume state; the pause is kept in `kv`, so it holds the
  schedule across restarts), resumed (`POST /api/suggest/train`) or stopped (`DELETE /api/suggest/train`: the work folder goes
  and the schedule counts it as an attempt). With `trainGpu` on, each run picks its device first (`server/suggest/gpu.ts`):
  an NVIDIA card with at least 4 GB free and under 50% use (the most free, among those `CUDA_VISIBLE_DEVICES` and
  `HYDOR_SUGGEST_GPUS` leave, that no other program holds 1 GB or more on; when a model server is on each, the most free whose
  server is under 20% busy in three looks a second apart with 6 GB free, the run taking all but 2 GB of it), run
  with `--device cuda` (and `--micro-tokens <batch>`, the batch in one piece, when the card has 6 GB free; a card with less
  keeps train.py's pieces of 1,024, which peak under 4 GB) from a second private environment (`venv-gpu`, PyTorch's CUDA build for the
  newest CUDA the driver supports), or `mps` on a Mac with Apple silicon. A card that cannot be set up or fails in a run
  makes that run (resumed) go on the processor, and holds the card back for a day.
- **The texts**: the person's own typed words from sessions (`chunk_text` kind `user`, through `ownWords`, sessions
  with memory on and not confidential, not subagents', minus the injected text `research/word-suggest/data/extract.py`
  filters out: cross-session and child messages, scheduled-run text, wrapper tags), each with the agent reply it
  answered; agents' replies; memory notes the person wrote; pages and documents the person wrote (`page_versions.by`).
  Each source has its switch in Settings.

## Settings (`shared/suggest.ts`)

Kept on the server (`kv`, key `suggest.settings`): on/off; the language model (`auto` / `on` / `off`) and its size
(8-bit / 4-bit); how sure (`precision`: 0.2 more suggestions, the default; 0.4 balanced; 0.5 surer ones; up to 0.6); the next word; where (message boxes,
documents, notes, other text boxes); words read (typed: 100; the reply or the document: 100); per-language switch;
session cache; threads; personalise (on/off, schedule, sources, the weight of the person's own words, training
threads). Kept by each browser (`shared/device.ts`): show word suggestions in this browser. Every option has its row in
`server/tui/settings-table.ts` and its words in `shared/find-catalog.ts`.

## API

- `GET /api/suggest` → `{settings, status}`. `PUT /api/suggest` (a part of the settings) → the same.
- `POST /api/suggest` (`SuggestRequest`) → `SuggestResponse`; 204 when off or not ready.
- `POST /api/suggest/kept` `{ word }`: a word kept as typed (lower case, at most 500, the oldest go), never a fix again; `DELETE
  /api/suggest/kept` forgets them. `status.kept` is how many.
- `POST /api/suggest/warm`: start what is set up (a message box got the focus).
- `POST /api/suggest/train`: personalise now; `DELETE /api/suggest/personal`: forget the personal model.
- `POST /api/suggest/usage` `{shown, taken, typedThrough, wrong, saved, typedChars, midShown, midTaken, midThrough, midWrong, midSaved, fixShown, fixTaken, fixKept}` (whole numbers, 0 to 5,000 each, no
  other field): adds to the counts kept in `kv` (`suggest.usage`: totals since `since`, and one bucket per local day, the
  last 31); `DELETE /api/suggest/usage` starts them again. `status.usage` = `{since, total, today, week}` (week: the last
  7 days). Counts only, never any text.
- The thresholds are fitted to the person's writing (`server/suggest/fit.ts`): the page judges every guess, shown or not,
  against the word then typed and sends `judged` in the same batch (per plan, 40 bins of confidence, `right` and `total`).
  They are kept in `kv` (`suggest.judged`) under the model kind, the release revision and `SCORE_VERSION`, halved when a
  plan passes 3,000. A plan with 400 or more gets the lowest bin edge above which at least 60 guesses were judged and
  were right as often as the precision set, within a third to 1.5 times the release's threshold; the worker takes it as
  `theta` in each request.

## What it counts (`shared/suggest.ts` SuggestCounts)

- A **suggestion** is one grey word shown at the caret (the `word` part; the next word becoming the grey word, after a
  Tab or after the word was typed through, is a new one; → also counts the next word, dimmer, as shown when it takes it).
- **Taken**: inserted with Tab or → (→ with a next word: two). **Typed through**: the person typed the whole grey word
  (its last letter, or the space after it) without Tab. **Right** = taken + typed through. **Wrong**: something else
  typed while it showed (a letter that differs, Backspace). Hidden with Esc, a blur, a caret move or sending: neither.
- **Keystrokes saved**: for each Tab or →, the characters it inserted minus 1. **Characters typed**: the growth of the
  text before the caret in boxes where suggestions are on, only for growth of 1 to 4 characters at once (more is a paste
  or dictation), never what Tab or → inserted, and not an input method's text. **Share saved** = saved / (typed + saved).
- The controller counts (`suggester.ts`, with the pure rules in `logic.ts`); `usage.ts` batches them for the tab and
  sends them every 15 s while there is something to send and when the page is hidden (`keepalive`).

## The web client

- **Message boxes** (the session's and the start page's composer, and with "other text boxes" on: follow-ups, the
  queue's and an earlier prompt's editors, the Ask panels): a mirror of the textarea behind it shows the grey text at
  the caret (same font, wrapping and scroll), `translate="no"`, `aria-hidden`. A request after each input (30 ms
  debounce, the one before aborted) when the caret is at the end of a word or after a space and no IME composition is
  under way; typing the letters the grey word shows uses it without asking again; a different letter, Backspace or a
  caret move clears it.
- **Keys**: Tab takes the word (and the next one becomes the grey word); → at the end of the text takes the word and
  the next; Esc hides until the next word. An open `@`/`/` menu keeps Tab and Esc; Shift+Tab keeps the permission
  mode; with nothing shown, Tab does what it did.
- **Docs**: the same grey text at the caret in a paragraph, through the editor's existing overlay; while a word
  suggestion shows, the AI "Suggest as I type" one waits.
- **Inside a text**: when something stands after the caret on its line, a request goes only after typing there (never for a caret
  move), and the word shows on a chip over the caret (`Chip.tsx`, a fixed layer in the page's body): the letters typed, the rest in
  grey, a Tab key. Tab takes it, typing its letters uses it up, Esc hides it; → moves the caret as ever. The first character after
  the caret must not be a letter of the same word, unless the caret was put right before that word and the new one is being typed
  (`apart`).
- **Words typed wrong**: asked for with every request, and alone (`want: 'fix'`) when punctuation ends a word or the caret comes to
  rest on one (half a second, once per word). Each is a **mark** in the box (a tint and a line under the word; in Docs a CSS highlight)
  until it is fixed, kept, or no longer stands there; a mark is kept by its words, not by its place, so it survives typing
  elsewhere. The **chip** (the right word, its changed letters strong, Tab, ×) shows over the mark at the caret, else over the last one just typed
  (until six more words). Tab is the chip's while the caret is in the word or right after it (nothing but spaces and punctuation
  typed since), or while no grey shows; else it is the grey's, and the chip's Tab key goes dim.
- **Context**: chat: the agent's last reply (`useTimeline`, the streaming overlay); Docs: the text before the caret's
  paragraph.
- **Settings → Capabilities → Word suggestions**: the switch and the status (set-up progress, the LLM's state and why,
  the model: base or personalised, when it last learned, Retrain now, Forget my personal model), then every option.
  **How it's helping** (the keystrokes saved, the suggestions right; today, this week and the total folded; Reset the numbers).
