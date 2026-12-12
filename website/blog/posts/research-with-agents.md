---
title: Automated research with AI agents: sealed evals, controls and proofs
description: Which of a hundred overnight runs can you trust? Follow a retriever experiment from its first score to an independent check.
date: 2026-11-26
tags: Research, Experiments, Evaluations
cover: /img/blog/research-with-agents/cover.webp
coverAlt: Rows of small turquoise lights, one for each run, ripple away across dark water toward the horizon, while in the foreground a single dark sealed square with a thin ring of light around it lies perfectly still.
og: /img/blog/research-with-agents/og.jpg
order: 1
---

You start a hundred runs before bed. In the morning there are a hundred numbers, and one of them is lovely. Which result is real?

One prompt can set off a day’s worth of experiments. [The AI Scientist](https://arxiv.org/abs/2408.06292) can propose an idea, write the code, run the experiments and write the paper for a reported cost of under $15 per paper.

A perfect score can be a sign that something went wrong. METR [reports](https://metr.org/blog/2025-06-05-recent-reward-hacking/) that frontier models tried to get “impossibly high scores” by exploiting bugs in the scorer or subverting the task setup. On one task, o3 eventually did this in every run METR generated. It was much more common on one task set than another. METR suggests that seeing the entire scoring function on that set may have helped. [BenchJack](https://arxiv.org/abs/2605.12673) reached near-perfect scores on most of ten popular agent benchmarks without solving a single task.

As in [Goals and swarms](/blog/goals-and-swarms), the question is who gets to judge the work. In Hydor the agent runs the experiments and the app runs the checks. You control the scoring rule, the baseline, the final test and, in mathematics, the statement to prove. We’ll follow a fictional dense retriever project scored by nDCG@10 on development queries, then look at a mathematical conjecture.

## One way of keeping score, sealed

An **evaluation** is how a project keeps score: one command and the number that counts. You make one in **Experiments → ⋯ → New evaluation**, or ask an agent to set one up. You give the command (`python eval.py --split dev --seed {seed}`), the number it prints (`ndcg@10`), which way is better, and the files that must not change: the scorer and the data it scores against.

Hydor seals those files by their content, and from then on works out every score itself, by running the sealed command once for each seed (1, 2 and 3 unless you say otherwise). An agent that asks for a score reports the app's number, not its own.

<!-- figure: seal -->

If a sealed file differs, there is no score until it is back. An amber notice names the file, and gives you three ways out:

- **See what changed** shows each file marked Changed, Missing or New file, and what changed in it.
- **Put them back** writes the sealed copies over them.
- **Seal again…** accepts the files as they are now. Earlier scores are no longer compared with new ones, and the baseline has to be measured again.

The page also says how a score stands to the baseline, in words: better, worse, or "The same as the baseline, within the noise" when the difference could easily be chance, and how often chance alone would give such a difference.

![The evaluation's page in Hydor: the number that counts (ndcg@10, higher is better), three seeds, the sealed files, the Baseline, Latest score and Final test tiles, a chart of the scores with the baseline dashed, and the scores one by one.](/img/blog/research-with-agents/evaluation.webp "The evaluation of the retriever, from the demo copy of the app (made-up data): the sealed files, the Baseline, the Latest score and its place beside it, and every score so far.")

Two parts of the page are yours alone. The **Baseline** is the score the others are compared with, and only you measure it. The **Final test** is optional: its own command, and a **Held-out folder** outside the project that only the final test gets, so agents working in the project do not see it there. Each look at it tells you a little less, so the page counts how often it has run.

Agents can read evaluations, request scores and restore sealed files. They can propose an evaluation for you to approve. Only you can create or seal one, set the baseline, or run and read the final test.

## Is it new, and was it tried before?

Has someone already done this? Have we tried it ourselves? Both are worth asking before you book the GPUs.

For the first, ask any agent **Is this new?** It writes several searches that would find the idea under other names, searches arXiv, OpenAlex and Semantic Scholar, and has a model compare the nearest papers with it. The answer is **Already known**, **Partly known**, **Looks new** or **Not judged**, with the closest papers as links, what each shares with the idea and what differs. It takes up to two minutes. Agents use it before they pursue an idea or call a result new.

<!-- figure: known -->

The two papers in the figure are the place to start reading. [ANCE](https://arxiv.org/abs/2007.00808), from 2020, builds negatives from an index of the corpus that is updated as the model trains. [RankGPT](https://aclanthology.org/2023.emnlp-main.923/), from 2023, proposes a sliding window so that a language model can rank more passages than fit in its context. The third came back **Looks new**, and the card reminds you that finding nothing is not proof.

For the second, a project keeps **Findings**. Each finding says what you tried, what you learned and whether the claim is **Supported**, **Refuted**, **Unclear** or **Open**. It links to the evidence, from runs, scores and results tables to commits, files, papers and sessions. Hydor refuses a finding that gives a measured number without the run, score or table it came from. Agents read the findings before they propose or start an experiment and record every result, even a dead end.

The automatic tidy-up leaves findings alone. A later result can supersede an earlier one, but the history survives. If a file cited as evidence changes, the finding flags it.

![A project's Memory tab on its Findings chip: five findings of the retriever project with their verdicts, and the supported one open, with what was learned and its evidence as links.](/img/blog/research-with-agents/findings.webp "The retriever project's findings, from the demo copy (made-up data). The top one is Open: a paper has done it, so the question is whether it pays at this size.")

## Experiments that run while you are away

A run in **Experiments** starts on its own when a GPU on one of your machines has enough free memory or its turn comes in a cluster's queue. Hydor keeps the commit and branch with a patch of uncommitted changes. It records the hyperparameters, seed, environment, log and metrics.

On this computer it also copies untracked scripts and small files named in the command into the run's folder. The record says "Not in git, kept with the run". You can trace the number back to the code that produced it and run it again.

Before a long run, **Try it first** in **New run** runs the command for a minute and a half and tells you whether it starts, how much memory it used and about how long the whole run should take.

![The runs of one experiment, three seeds of the retriever trained with hard negatives, with their status, hyperparameters and metrics in a table.](/img/blog/research-with-agents/runs.webp "One experiment's runs in the demo copy (made-up data): three seeds, each kept with its code, settings, log and metrics.")

A sweep is one command with a `{name}` for each hyperparameter, run for every combination or a random sample, with the runs that will not win stopped early. When runs end, an agent that asked to be told gets one message, in which runs that differ only in their seed are one line with the mean and spread. A results table tests each row against the baseline and marks it better, worse, or the same within the noise.

If your GPUs are also for your own work by day, send what can wait to the night. In **New run**, set **Start** to **Tonight**.

![New run with Start set to Tonight, and the night's hours beside it.](/img/blog/research-with-agents/new-run-tonight.webp "New run, with Tonight picked. The hours are the app's own: 23:00 to 07:00 until you change them.")

A night run starts only during night hours on the computer that runs it. Your other runs waiting there for the same resources go first. Until then it says **Waits for the night (from 23:00)**. The hours are 23:00 to 07:00 in your own time zone unless you change them in **Where runs go**.

When those hours end, runs can finish or stop and start again the next night. In the morning one notice, such as "Last night: 5 runs done, 1 failed, 2 still wait for tonight", opens that night's runs. Agents send exploratory runs there too, and their approval card says when a run will start.

<!-- figure: night -->

## Before a result counts, someone tries to break it

The best of a hundred runs deserves a second look. Select the runs and press **Compare**. At the bottom of the window is **Try to break it**.

It starts an agent that did none of the work. Check **The result to test**, a sentence filled in from the runs you picked. Choose the **Baseline** and who runs the check (**Run by**), then press **Start**.

Could lucky seeds, an untuned baseline, a leak or a metric bug explain the gain? The agent runs controls in a separate experiment on a copy of your code. It asks before using much GPU time and repairs nothing. Its report says what it tried and gives a verdict of **It holds**, **It holds in part** or **It does not hold**. The verdict goes into the project's findings.

In our example the new recipe gained +0.019 nDCG@10. The obvious suspect is the baseline, which never got the same tuning. So the agent tunes it the same way and checks how much of the gain survives.

<!-- figure: break -->

## Searches that work to the score

Improving a reranker, tuning a prompt and speeding up a routine are all searches. If your evaluation can measure the result, Hydor can use it to guide the search in two ways.

A [goal](/docs/goals) can include a **Score** check. You agree on the minimum gain over the project's evaluation baseline ("better than the baseline by at least 0.02"). Set 0 for any gain beyond the noise of the seeds. A gain within that noise never counts ("0.431 against 0.412: within the noise of 3 seeds").

Scoring may need a GPU, so it waits until you press **Start**. The agent may not change the sealed files. The goal never runs the final test. If there is one, reaching the goal gives you a link in the report to run it yourself on the evaluation page.

A goal's rounds can also be read as a **Map**: **Start**, the kept rounds joined as one line, and each undone round hanging below the one it started from, with the best line marked.

**Evolve…**, in the evaluation page's ⋯ menu, tries small changes to the files you name and keeps the best. The app's helper model writes each change. Every try runs in a copy of your last commit, leaving your files alone. Hydor refuses changes to files the evaluation protects. It scores each try on one seed first. If that score beats the best in its line of work, Hydor checks it on all the seeds. Only the full score can put it in the lead.

![An evolution's page: the start, the best so far and what it changed, the number of tries, a chart of every try with the best so far as a stepped line and the start dashed, and the list of what it tried.](/img/blog/research-with-agents/evolution.webp "A finished evolution of the retriever's reranking function, in the demo copy (made-up data): the chart and the list of what each try changed.")

<!-- figure: evolve -->

When it is done, **Take the best** makes a branch in your repository with that version and leaves the files you have checked out alone. It stops at the number of tries you set (50, 100, 200 or your own), at its hours, or when 40 in a row (unless you change that) bring nothing better. Started with **Tonight**, it works only in your night hours, over as many nights as it needs.

A search finds the weak spots of whatever scores it, which is why the evaluation can hold a final test on data the search never sees. It has not seen the version you took either: switch your folder to the branch and run it there.

## Mathematics: explore first, then prove what was agreed

Before spending a week on a proof, try to find a counterexample. In **Tools → Explore a conjecture…** in the LaTeX editor, or in any session, the agent states the conjecture precisely, checks small and edge cases, then searches a stated range using exact arithmetic. You get a counterexample, a reference if the result is known, or the range tested if the question appears open. Passing those checks alone doesn’t prove the conjecture.

Euler's polynomial is the classic trap. *n*² + *n* + 41 is prime for *n* = 0, 1, 2, and keeps being prime for a long time.

<!-- figure: conjecture -->

When the guess is about a sequence of whole numbers, the agent looks it up in the [OEIS](https://oeis.org). What it looks up is sent to oeis.org, and a match on a few terms is only a lead: when we looked, the first seven Catalan numbers, 1, 1, 2, 5, 14, 42, 132, matched 37 entries, and one of those goes on with 428 where the Catalan numbers have 429. None of this needs Lean.

An agent can write a convincing proof with a false step halfway through. [Lean](https://lean-lang.org) checks whether each step follows. You set it up once in **Settings → General → Lean (proof checker)**.

But is it proving the right theorem? “Less than” can slip in for “at most”, integers for real numbers, or an assumption that can never hold. The agent writes the statement in Lean, then translates that formal text alone back into ordinary mathematics. It lists any differences from your request and waits for **It says what I mean** or **Not quite**.

Hydor reports a verified proof or names the gaps that remain. A complete proof must build without errors or placeholders (`sorry` in Lean). Each theorem rests only on Lean's three standard assumptions and Lean's core checker accepts every step.

The **pin** is twelve letters and digits computed from the statement. Rewrite the proof and the pin stays the same. It changes if you alter the statement or the meaning of a definition of yours that it uses. The agent checks against the pin you agreed, so even a valid proof of a weaker statement fails that check. A goal can run the same check with this command.

```bash
leancheck Proofs/Main.lean --theorem main_theorem@3fa2c1d9ab12
```

For a proof written in words, **Tools → Check a proof…** has the agent beside the editor go through it step by step and report it gap by gap, with line numbers: whether it holds as written, holds once the gaps are filled, or fails. That needs no Lean.

## The morning

You could spend the morning matching runs in Experiments to findings in Memory, then opening sessions to see which agents need you. A project’s **Research** tab brings them together in a morning brief.

![The Research tab of the retriever project: three cards under Waiting for you, the news of the last seven days with runs that ended and findings marked Open, Supported and Refuted, and Where it stands, a chart of the scores whose best so far climbs in steps, beside Running and waiting.](/img/blog/research-with-agents/research-tab.webp "The Research tab of the retriever project, in the demo copy of the app (made-up data).")

**Waiting for you** comes first, with buttons for the decisions only you can make. You can answer an agent's question, measure a baseline or inspect sealed files that differ. A goal that reached its score may ask whether to run the final test. A search the app paused turns up here too.

**Since you last looked** lists new findings, finished runs and how far each search got. Runs that failed the same way share a line.

**Where it stands** plots every score against the baseline, with the best so far as a stepped line. One look says whether the week moved the number. **Running and waiting** shows what's running and when the rest is likely to start.

### What stays yours

Hydor leaves a short list to you. You measure the **Baseline**. You run the **Final test**, when you think you are done, because each look tells you a little less. You decide when sealed files are accepted again with **Seal again…**. You agree the statement of a theorem with **It says what I mean**. You say yes to an evaluation an agent proposes, and to an evolution it wants to start. And taking a result onto a branch is a button you press: **Take the best** asks first, makes the branch, and leaves your checked-out files alone.

<!-- figure: phone -->

## What it does not do

- **The check for earlier work can miss papers.** Finding nothing is not proof that an idea is new, and when nothing could be compared, it says **Not judged** rather than guess. It searches three services, so a confidential session does not have it.
- **Lean checks only what was formalised and agreed.** The verdict cannot say whether the statement is the one you meant: that is what you agree. A newer Lean or Mathlib may read the same text a little differently and give another pin.
- **A sealed score is only as good as the scorer you sealed.** When the evaluation is weak (few examples, a number that is easy to game), a search finds its weak spots: set a final test on data it never sees.
- **It runs on your own computers.** Runs go to this computer, to other machines you have connected, or to a cluster you reach over SSH (SLURM or plain). A night run cannot go to a cluster, which has its own queue, and **Try to break it** leaves out runs on other machines.

## Try it

[Download Hydor](/#download) for Mac, Windows or Linux, then:

1. Give a project one way of keeping score. Open **Experiments → ⋯ → New evaluation**, or ask an agent: "Set up an evaluation for this project: score eval.py on the dev split and seal it." Then press **Measure the baseline**.
2. Ask for an experiment: "Run these three ideas as an experiment tonight, and tell me in the morning what they showed."
3. Pick the runs that look best, press **Compare**, and use **Try to break it**.

The [Experiments guide](/docs/experiments) covers evaluations, Evolve, the night and results tables, the [research guide](/docs/researchers) covers Lean and exploring a conjecture, and [Findings](/docs/memory#findings-what-was-tried-and-what-came-of-it) says how a project remembers.

## Sources

1. [The AI Scientist: Towards Fully Automated Open-Ended Scientific Discovery](https://arxiv.org/abs/2408.06292), Lu et al., arXiv, 2024.
2. [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/), METR, 5 June 2025.
3. [Do Androids Dream of Breaking the Game? Systematically Auditing AI Agent Benchmarks with BenchJack](https://arxiv.org/abs/2605.12673), arXiv, May 2026.
4. [Approximate Nearest Neighbor Negative Contrastive Learning for Dense Text Retrieval](https://arxiv.org/abs/2007.00808), Xiong et al., arXiv, 2020.
5. [Is ChatGPT Good at Search? Investigating Large Language Models as Re-Ranking Agents](https://aclanthology.org/2023.emnlp-main.923/), Sun et al., EMNLP 2023.
