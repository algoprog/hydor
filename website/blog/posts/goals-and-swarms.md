---
title: An AI agent’s 70-second minute
description: The tests pass. The upload is ten seconds too slow. Watch what happens when Hydor sends a coding agent back for another try.
date: 2026-11-21
tags: Goals, Swarms, Research
cover: /img/blog/goals-and-swarms/cover.webp
coverAlt: Glowing blue fish circle a ring of light in dark water.
og: /img/blog/goals-and-swarms/og.jpg
order: 4
---

“Done. Everything works.”

To be fair to the coding agent, it’s just cut the time it takes to upload a 2 GB file in half. Even the progress bar works. If you’d asked for a faster upload, you’d be delighted.

You asked for a minute.

In this demo, you set a [goal](/docs/goals) in Hydor before your agent touched the code. One command runs the tests. A second uploads the file and prints the elapsed time in seconds. Hydor runs both after each round.

The first upload took 140 seconds. The next two took 95 and 70. The interesting decision is what to do with that 70. Throw it away and the next attempt starts from 95. Accept it as a pass and you ship something too slow.

Hydor keeps the faster code and leaves the check open.

<!-- figure: goal -->

## The shortcut

On the third try the agent skips a slow test. You marked `tests/` as off limits, so touching it costs the agent the whole round. Back to 70 seconds.

There’s a catch to automatic rollback. In this example the agent has a Git worktree to itself. Hydor saves a snapshot before restoring the files. If another session edited the same tree during the round, undoing the round could wipe out someone else’s work. Hydor leaves the files alone and tells the agent what went wrong.

If the bottleneck is hard to pin down, you can put a [swarm of agents](/docs/research#set-a-swarm-on-a-hard-problem) on it. One can trace the upload and flag a chunk that went out twice. Another can look for a timeout at that exact moment in the server logs. They share a worktree, so Hydor waits for the whole team to finish before timing the next upload. Otherwise you might benchmark half a fix.

In the demo, the agent goes it alone. On the fourth try it streams the file. **52 seconds.** Hydor times it again. An independent AI reviewer checks the whole change. Then Hydor waits.

You wanted to approve the error messages yourself.

Imagine losing your connection at 99%. Can you tell from the message whether you have to start over? If you can’t, you get to say **“Not yet.”**
