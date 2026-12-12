---
title: Word suggestions that never leave your computer
description: A 49-million-parameter model on your computer learns how you write and suggests words in about 200 languages.
date: 2026-11-23
tags: Word suggestions, Research
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: A glass keyboard key marked Tab, half full of glowing turquoise water, sends ripples across a black surface, with a trail of small lights leading away from it like letters about to be typed.
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Type “Please let me know if you have any ques” in Hydor. The ending **tions.** appears in grey. Press <kbd>Tab</kbd> and they’re yours. Sometimes the next word is there too, a little fainter. You have until the next keystroke to decide whether the suggestion is useful. The model has even less time to make it.

[Grayling](https://github.com/algoprog/grayling), the open Rust engine behind Hydor’s suggestions, runs [`grayling-49m`](https://huggingface.co/algoprog/grayling-49m) on your own processor. The model has 48.8 million parameters, works in about 200 languages and learns how you write. No text leaves your computer to make a suggestion.

Programs on the same computer share one running engine (AGPL-3.0-only). Grayling also has a [desktop app](https://github.com/algoprog/grayling/releases) for macOS, Windows and Linux and packages for npm (`grayling`), PyPI (`grayling`) and crates.io. The measurements below are for **version 2** of the model, described in its [published card](https://huggingface.co/algoprog/grayling-49m).

## What you see

While you type in a message box, in a document or in a note, Hydor shows the rest of the word in grey after the cursor, and the next word dimmer still. Four keys cover it:

- <kbd>Tab</kbd> takes the grey word, and puts a space after it, as a phone keyboard does. Press it again to take the next one.
- <kbd>→</kbd>, with the cursor at the end of the text, takes both words at once.
- <kbd>Esc</kbd> hides them until the next word.
- Keep typing and they go away by themselves. Type the letters they show and they stay, shorter.

Three more things happen without a key:

- A **word typed wrong** gets a dotted line, and the right word appears on a small label. <kbd>Tab</kbd> puts it in.
- A word **inside a text**, with more text after the cursor, shows on a small label over the cursor, so the text does not move.
- The space <kbd>Tab</kbd> adds is taken back if the next thing you type is a comma, a full stop or another punctuation mark.

<!-- figure: typing -->

Suggestions work in message boxes, in **Docs** paragraphs and in the smaller boxes too: follow-ups, the Ask panels, memory notes and your profile. They are on by default. You can turn them off in **Settings → Capabilities → Word suggestions**. The first time you type in a message box or a document, Hydor sets up suggestions with a one-off download of about 1.2 GB. When nothing grey is showing, every key does what it always did. The [guide](/docs/documents-voice#word-suggestions-as-you-type) has the rest.

![The message box with the start of a word in white, its rest in grey and the next word dimmer.](/img/app-suggest.webp "The message box in the app: the rest of the word is grey, the next word dimmer.")

## Why it runs on your computer

Three reasons.

**Suggestions are private.** To finish a word, a model needs to read what you are writing. That may be exactly what you do not want to send to a server. Hydor makes its guesses on your computer and keeps the model that learns from you in the app's data folder, shared with no one. Suggestions need just one download and no graphics card.

**It keeps up with you.** A suggestion that arrives after your next key is worse than none. The first suggestion of a new word is the slow one. With each letter after that, the engine reuses what it worked out for the word.

In a key-by-key typing test with the small model alone, the median wait was 19 ms and 90% of suggestions arrived in under 55 ms. With Qwen3.5-0.8B beside it, those times were 41 ms and 244 ms. That was on an AMD Ryzen Threadripper PRO 9955WX with 4 threads, while the computer was busy with other work.

**It works in the language you write.** The model was trained on text in about 200 languages, not on English with a few others added.

<div class="stats">
<div class="stat"><b data-count-to="48.8" data-suffix="M">48.8M</b><span>parameters in the small model</span></div>
<div class="stat"><b data-count-to="202">202</b><span>languages in its training text</span></div>
<div class="stat"><b data-count-to="19" data-suffix=" ms">19 ms</b><span>median time for a suggestion while typing, small model alone, on a CPU</span></div>
<div class="stat"><b>0</b><span>words you type are sent anywhere for suggestions</span></div>
</div>

**Under the hood.** The weights are 195 MB (float32). The small model runs in Grayling's Rust engine, on the processor: no Python, no PyTorch and nothing to install (PyTorch is needed only to train). The times above were measured typing texts key by key. The first suggestion of a new word costs the most, the keys after it much less, and the p90 of 55 ms (small model alone) and 244 ms (with Qwen3.5-0.8B) is where those first suggestions show.

## Two models, one guess

A parameter is one learned number, and 49 million of them is tiny next to a chat model. On its own the small model saves less typing than a larger one, so when the computer has the memory (at least 8 GB, with 2.5 GB free at that moment), Hydor runs a second model beside it, [Qwen3.5-0.8B-Base](https://huggingface.co/Qwen/Qwen3.5-0.8B-Base), and mixes the two guesses. Without that memory the small model works alone, a little less well. **Language model** in the settings has **Automatic**, **On** and **Off**, and **Language model size** picks 8 bits (about 830 MB, guesses a little better) or 4 bits (about 560 MB).

<!-- figure: pipeline -->

**Under the hood.** The small model is a hybrid of short convolutions and attention. Qwen3.5-0.8B-Base is a base model: it only continues text. Grayling's engine starts it as a local [llama.cpp](https://github.com/ggml-org/llama.cpp) `llama-server` on the 8-bit file (`Q8_0`) or the 4-bit one (`Q4_0`), with one slot and a context of 2,048 tokens, and asks it for its top guesses. The small model uses Qwen3.5's tokenizer unchanged, and that is what makes mixing possible: both models score the same word pieces. The mixing is done word piece by word piece:

```text
p = (1 − λ) · p(Qwen3.5) + λ · p(small model)
```

λ is how much to trust the small model at that step. It comes from a tiny learned gate (`gate.json`), not from a constant. Four more pieces decide what gets shown.

- **The language guess.** For each language the engine knows the 20,000 most common tokens and how likely each is. From the first 16 tokens it guesses the language correctly 88.7% of the time. It trusts a guess when its posterior probability reaches 0.9. That happens for 87.5% of the texts, and 95.3% of those guesses are right. Most mistakes are between close varieties (Arabic dialects, Bosnian and Croatian, Malay and Indonesian, Xhosa and Zulu). They rarely matter. For 99.3% of whole sentences the guessed language leads to the same decision about mixing as the true one.
- **The per-language switch.** For each of the 204 FLORES-200 language variants, `switch.json` says whether to mix with Qwen3.5 (104 of them) or to use Qwen3.5 alone, whichever was more accurate on the dev half of FLORES-200. English, Spanish, German and French are among those where Qwen3.5 alone wins, until the model has learned your own writing ([below](#learning-how-you-write)).
- **Keeping to the letters you typed.** When you are in the middle of a word, only continuations that fit the letters already typed are kept, and the word is finished from them.
- **The word list.** Once you type two letters, the engine also weighs the 20 commonest words in your language that start with them. The 23 MB list covers 183 languages and comes from counts in the public pretraining text. Hydor downloads it once alongside the small model. A candidate word scores `ln P(word) + 0.25 · ln f(word)`. P is the probability the models give the whole word, and f is its share of the total frequency of the listed words. Only P has to clear the bar, so the list changes which word you see without changing how often you see one. On the held-out texts the list saves 3 to 6 more keys in 100.

## Knowing when to stay quiet

A wrong suggestion is worse than none: it gets in your way. So every guess comes with a confidence, and Hydor shows it only when the confidence is high enough. **How sure before showing** sets the bar, and the three choices are targets for how often a shown suggestion is right: **More** (the default) aims at 20%, **Balanced** at 40% and **Surer** at 50%.

**Under the hood.** A confidence of 0.8 means little until you know how often guesses with that score are right. The card's `calibration.json` gives the thresholds for getting 30%, 40% or 50% of shown suggestions right on FLORES-200, separately for the mix, Qwen3.5 alone and the small model alone. Hydor measures the 20% threshold the same way. The same bar gives different results on other kinds of text.

On one person's chat, the 30% bar gave 41% correct suggestions but covered only 46% of the opportunities to suggest a word. At the 20% bar, 29% were right and coverage rose to 71%. That is why **More** uses the lower bar.

We measure **typing saved** as the share of keystrokes you avoid. If a suggestion completes 6 letters, pressing <kbd>Tab</kbd> costs one keystroke. You save 5.

<!-- figure: keystrokes -->

A model that guesses at every key always saves more typing, but most of its guesses are wrong and get in your way. A fair comparison sets each model's bar so the same share of its suggestions is right, then counts the keys saved. The test covered 193 languages that use spaces. For each language it took 20 sentences from FLORES-200 devtest and used the first 16 words of each. The model had seen none of those sentences. Each system came close to its target.

<!-- figure: threshold -->

At **Balanced** the mixed setup saves 10.3% of the keys against 9.0% for Qwen3.5 alone, 1.3 points more (95% interval +1.2 to +1.5). Averaged per language instead of per sentence, it is 10.4% against 9.1%, and for the median language 8.9% against 6.7%. The small model alone saves 5.7%: its job is to add to the larger one, not to replace it.

## About 200 languages

A language model struggles most with languages it rarely saw in training. That’s where we wanted the small model to help.

**Under the hood.** It learned from public text only: a corpus of 49.4 billion tokens in 202 languages, mostly [FineWeb-2](https://huggingface.co/datasets/HuggingFaceFW/fineweb-2) and [FineWeb-Edu](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu), with a little Wikipedia and MADLAD-400 for languages that have little web text, and some conversations. Any document holding a FLORES-200 sentence was removed first, so the test sentences are new to it. The first three stages of training used about 2 billion tokens, then 7.5 billion, then 10 billion.

The third stage gives 70% of its text to the 141 languages where Qwen3.5-0.8B is weakest, 27% to the other languages and 3% to chats. For some languages the model reads the same text up to 10 times. A single pass through the whole corpus gave the smaller languages a tenth of their share. That model did better on average but worse exactly where Qwen3.5 needs help.

The fourth stage in version 2 uses 1 billion tokens, about a third from people's messages to an assistant and from email. On email the small model alone saves 23.4% of keystrokes against 17.0% for version 1. It saves more on chat too. A control run on web text alone gained nothing on either.

<!-- figure: languages -->

Those four are among the biggest gains the card lists, and with only 20 sentences per language they are noisy. The top-guess measure is steadier. *acc@1* is how often the model's top guess for the next token is the real one, measured over 204 languages with 40 sentences each. Over all 204 languages the mix reaches 23.0% against 21.3% for Qwen3.5 alone; over the 57 languages where Qwen3.5 is weakest (under 10%), 8.6% against 6.6%. There the small model alone, at 8.0%, already beats Qwen3.5. It beats it in 75 languages in all, and mixing is better in 84 and worse in 10 (by more than half a point).

The flip side is in English. On messages typed to an assistant and on email, mixing in the small model adds nothing: at **Balanced**, 38.0% against 38.3% for Qwen3.5 alone on messages, and 33.0% against 33.1% on email. That is what the switch is for.

## Learning how you write

By default the small model learns the names and terms you use and the way you write. It reads the sources you leave on: your messages to agents, agents' replies, the memory notes you wrote and your documents. You can have it learn every night, every week or only when you press **Retrain now**.

Training runs in the background at the lowest priority when you have not typed for ten minutes and there is memory to spare. No text leaves your computer to train the suggestion model. The model stays in the app's data folder, shared with no one.

<!-- figure: learning -->

On a computer without a graphics card a run can take hours. Training runs many times faster on a Mac with Apple silicon or an NVIDIA card with at least 4 GB free. Hydor prefers a card no other program is using. If every card runs a model server (vLLM, Ollama), Hydor can share one whose server is idle and leaves an extra 2 GB free. When the servers are busy, it trains on the processor.

**Pause** keeps what the model has learned so far, so you can **Resume** even after a restart. **Stop** discards the run and keeps your current model. **Forget what it learned** deletes the model made from your writing and restores the one that came with the app.

**Under the hood.** The risk in learning from one person's text is forgetting. Letting each night's short run build on the last made the model worse over several weeks, first at other languages and eventually at your own writing. Hydor takes two precautions. First, **every run starts again from the model that came with the app** and learns from all the sources you chose, up to roughly the last three million words.

Second, **public text is replayed beside yours**. Each run draws different passages from the 20 million tokens of public text that ship with the model, so it remembers the other languages. What you typed counts more than the rest (**Weight of my own words**, 4 by default, from 1 to 16).

The personalised copy is then used only for the languages you write in (the card says once it has learned at least 2,000 tokens of a language); the one that came with the app serves every other language, so learning never costs a language you do not use. That takes about 250 MB more memory while suggestions run.

What does it add? The card measured it on one person's chat messages to AI agents, mostly coding agents. The model learned from the messages written before 28 October 2026, then was tested on 673 messages from the person's last two weeks, which it had never seen:

<!-- figure: personal -->

Before it has learned, mixing in the small model would cost 2.1 points on this chat (28.4% against 30.5%), which is why Hydor uses Qwen3.5 alone for English then. After personalising, the mix saves 0.8 points more than Qwen3.5 alone (31.3% against 30.5%; 95% interval +0.1 to +1.4). On a computer without the memory for Qwen3.5, the small model alone gains 5.7 points, about a third more. This is one person's messages, mostly to coding agents: take it as a guide, not a promise. Yours may differ.

## Open, and easy to try

The model, `grayling-49m`, is on [Hugging Face](https://huggingface.co/algoprog/grayling-49m) under the AGPL-3.0-only, like Hydor itself. Its tokenizer is Qwen3.5's, under the Apache-2.0. The model runs in [Grayling](https://github.com/algoprog/grayling), and any program on your computer can use [the engine](https://github.com/algoprog/grayling/tree/main/crates/grayling), written in Rust. The same repository has the training recipe and test scripts in [`training`](https://github.com/algoprog/grayling/tree/main/training). For suggestions in the text boxes of any program, download Grayling's desktop app for macOS, Windows or Linux from the [releases](https://github.com/algoprog/grayling/releases).

It is not a `transformers` model, so `AutoModel` will not load it. Grayling's Python package does, with no PyTorch and nothing to compile:

```bash
pip install grayling huggingface_hub
```

```python
from huggingface_hub import snapshot_download
from grayling import Engine

path = snapshot_download("algoprog/grayling-49m")  # ~337 MB, once
engine = Engine.load(path, words=path + "/words.bin")  # words= is optional: the word list

texts = ["Buenos días, quería preguntarte si podrías enviarme el docu",
         "Thank you for your "]
for text in texts:
    r = engine.suggest({"surface": "text", "text": text, "precision": 0.3})
    print(repr(text))
    print(f"   word={r['word']!r}  confidence={r['conf']:.2f}  needed={r['theta']:.2f}  show={r['show']}")
```

The snapshot holds the word list too, `words.bin` (23 MB; about 337 MB in all). Leave out `words=` and the engine works without it. On the card, the first prints `word='mento'` with confidence 0.77 against a needed 0.24 (`show=True`); the second prints `word='help.'` with 0.06 (`show=False`): the model is only 6% sure, so it stays quiet. `precision` is the share of shown suggestions meant to be right: **More** is `0.2`, **Balanced** `0.4` and **Surer** `0.5`. The card's table starts at `0.3` (a lower one gets its bar), and Hydor adds the bar for `0.2`, measured the same way.

## Beside phone keyboards

Phone keyboards have done this for years. How does a suggestion from Grayling compare? The test used the same 279 texts, typed key by key into each program. Of these, 60 were English messages people typed to an assistant (OpenAssistant oasst2). FLORES-200 devtest supplied 59 English sentences and 160 sentences in eight other languages. The test kept Grayling's space after <kbd>Tab</kbd> and each keyboard's automatic space. Grayling used its default bar (**More**, 20% right). The table shows the share of keys saved by the first suggestion:

| | English messages | English sentences | 8 other languages |
|---|---|---|---|
| Grayling, both models | 43.4% | 45.3% | 35.0% |
| Grayling, small model alone | 34.2% | 31.0% | 20.2% |
| Gboard (Android) | 35.0% | 28.3% | 26.9% |
| iPhone keyboard (QuickType) | 34.1% | 34.8% | 30.6% |

With both models, Grayling's single grey word saves more than the first suggestion of either keyboard in all three groups: against Gboard by 8.4, 16.9 and 8.1 points, against the iPhone keyboard by 9.3, 10.5 and 4.4, and every 95% paired interval is above zero. The messages flatter Grayling: the small model read most of the OpenAssistant conversations while it was trained, while the FLORES-200 sentences were kept out of its training.

Be fair about the rest. The keyboards show a strip of three words, and a tap on any of the three counts as help. Counted that way, Gboard saves 43.6%, 37.9% and 36.6%, and the iPhone keyboard 46.5%, 47.4% and 39.1%. Gboard's strip is level with Grayling on English messages and a little ahead (1.6 points) in the other languages, and behind on English sentences. The iPhone's strip is 2 to 4 points ahead in all three. The small model alone trails both keyboards in the other languages.

**Under the hood.** The method, and the numbers of every program tried (macOS, Windows, Edge, other Android keyboards and Linux programs), are in the repository's [`evals/report.md`](https://github.com/algoprog/grayling/blob/main/evals/report.md), with what each could and could not measure.

## What it cannot do

Small is small. A model this size makes plain mistakes: wrong agreement, rare words, names. Alone it saves 5.7% of keystrokes where Qwen3.5 saves 9.0% (at 40% right, on FLORES), and its value is in the mix and in what it learns from you.

The tests covered FLORES-200 sentences (translated news, travel and wiki text), two public collections of messages and email, and one person's chat. That is a narrow sample of the chats and documents people write. The bar comes from FLORES, so elsewhere it gives a different share of right suggestions. The model saw most of the OpenAssistant conversations in pretraining, so its numbers on those messages flatter it.

The phone comparison used one set of 279 texts on one computer, with the keyboards running in emulators and simulators. It cannot tell you how the keyboards feel in your hand. The report says what each could and could not measure.

For about a third of the languages there is little public text, and accuracy is low even with this model (8.6% in the weakest 57). Some languages cannot be guessed reliably, and for a few there is no profile at all.

And web text carries the web's biases. Version 2 also learned from real people's messages and email, and nothing is filtered beyond what the sources do, so offensive or private text may appear in a suggestion. A suggestion is one word, shown to the person typing, who decides whether to take it. Turn it off any time in **Settings → Capabilities → Word suggestions**.
