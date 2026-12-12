---
title: What if Reviewer 2 worked for you?
description: Before you put that number in the abstract, give an independent AI agent a chance to make it disappear.
date: 2026-11-26
tags: Research, Experiments, Evaluations
cover: /img/blog/research-with-agents/cover.webp
coverAlt: Rows of turquoise lights ripple across dark water behind a glowing square.
og: /img/blog/research-with-agents/og.jpg
order: 1
---

You want the last train from Paris to Lyon. The search engine gives you the last train from Lyon to Paris. Every word you typed is right there on the page.

Suppose you’re training that search engine. It needs examples of wrong answers to learn from. An easy source is the answers to other questions in the same training batch. The timetable for a ferry to Crete will do.

A keyword search with BM25 can turn up a much better mistake. That train going the wrong way is a **hard negative**. To tell it apart from the right answer, the model has to learn something about “from” and “to”.

In this fictional experiment, the second approach wins by 0.019 on nDCG@10, a measure of how good the top ten results are. You’ve got the abstract open in another tab.

Before you paste in that number, take a look at the button beneath the [two runs in Hydor](/docs/experiments#compare-runs). It says **Try to break it**.

Hydor gives a copy of your code to an AI agent that played no part in either run. The agent runs its own experiments to see what else could explain the gain. Which check would you try first?

<!-- figure: break -->

Across five fresh random seeds, the average gain is +0.018. A second way of calculating the score agrees with the first. Then someone asks how many learning rates you tried for the baseline.

Just the default. Give the baseline the same chance to find a good learning rate and the gap shrinks to **+0.006**.

So do you put the smaller number in the abstract?

## The experiment you haven’t run

Leave a blank. Those five fresh seeds tested the original comparison. The +0.018 tells you about the average gain against a baseline stuck at its default learning rate. It tells you little about how often the new method beats the tuned baseline.

Here’s the run worth queuing tonight. Give both methods the same tuning budget. Pick a learning rate for each on development data. Freeze those choices. Train both methods on the same set of fresh seeds and look at the difference within each pair. Does the gain show up consistently, or does one lucky run carry the average?

That’s where a [sealed evaluation](/docs/experiments#evaluations-keeping-score-the-same-way) earns its keep. Hydor runs the scoring command itself and refuses to issue a score if a protected file changes. The agents can use the development score to guide their work. Only you can run the final test on the held-out data.

Try it on two of your own runs in Hydor. Start with the claim you’d least like Reviewer 2 to question.
