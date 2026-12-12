---
title: The little “o” that makes Tab worth pressing
description: “Docu” could go either way. Hydor uses the words around it to suggest the rest of the word, right on your computer.
date: 2026-11-23
tags: Word suggestions, Research
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: A glass Tab key filled with glowing turquoise water.
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Backspace. O. Space.

If you spend the morning writing in English and the afternoon in Spanish, you might know that little sequence by heart. You were halfway through typing “documento” when you took a shortcut and ended up with “document” and a space.

It’s a lot of fuss over one vowel.

In [Hydor](/), an app for working with AI agents, the rest of a word can appear in grey as you type a message. Watch what happens after “docu” in the Spanish example. By then the model has seen most of the sentence, starting with “Buenos días”. Up pops “mento”, right down to that last o.

<!-- figure: typing -->

One tap on <kbd>Tab</kbd> and you’re on to the next word. Say you’d like to add “por favor”. The moment you type the comma, the space that came with the suggestion quietly disappears. You get “documento, por favor” without a single visit to Backspace.

## The other half of autocomplete is keeping quiet

Consider another perfectly ordinary fragment, “Thank you for your”. Help? Patience? Time? You can probably think of a dozen endings. An autocomplete system has to decide whether any one of them is worth interrupting you for.

[Grayling](https://github.com/algoprog/grayling), the engine behind Hydor’s suggestions, makes two decisions. It picks a completion that fits the letters you’ve typed. Then it checks whether the model is confident enough to show it.

In the [small model’s examples](https://huggingface.co/algoprog/grayling-49m), “mento” scores **0.77**. After “Thank you for your”, the guess “help.” scores **0.06**. At the default setting for this model alone, the cutoff is **0.24**. The second time, you get a blinking cursor.

The small model has 48.8 million parameters. On machines with room for a second model, Grayling can also use Qwen3.5-0.8B. They share a tokenizer, so both can assign probabilities to exactly the same pieces of a word. When Grayling mixes them, a learned gate decides how much weight to give each model at each step.

That all happens on your computer. You can rewrite the request or scrap it entirely. When you press **Send**, your message goes to the model you chose.

Try asking for the same small favour in two languages. See how far you get into each sentence before your little finger goes looking for Tab.
