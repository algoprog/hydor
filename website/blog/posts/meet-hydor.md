---
title: Claude Code has a question. You’re out to lunch.
description: Hydor keeps Claude Code and Codex running on your computer and puts the decisions that need you on your phone.
date: 2026-10-30
tags: Product, Introduction
cover: /img/blog/meet-hydor/cover.webp
coverAlt: A clear water sculpture of the Hydor Ω above a dark pool.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

At 12:04 you ask Claude Code to fix a bug in your shop’s checkout and head out for lunch.

At 12:05 it asks a question.

> Can I run the full test suite?

At 1:02 you get back and click yes.

That’s a long lunch for a computer.

We built Hydor so you can walk away from your desk and keep a say in what your AI agents do. It’s a free app for Mac, Windows and Linux. You can run Claude Code on your Claude plan, Codex on your ChatGPT plan, or both with a [shared memory](/blog/how-hydor-remembers) for the project.

Say you’ve given Claude Code permission to edit files but asked it to check with you before running commands. With your computer awake and [notifications set up on your phone](/docs/remote-access), the question lands while you’re in line for a sandwich.

<!-- figure: phone -->

You open the session to see what changed. Did the agent fix the checkout, or did it just delete the test that caught the bug? You can read the exact lines it edited. If the fix looks right, approve the test run. If it looks suspicious, send a message from the same screen.

## What happens when you close the tab?

Go ahead and close it as soon as you approve the test run. The tests are running back at your desk. Lose reception on the way home and the tests keep going.

The important detail is which program keeps the agent alive. Hydor starts a small, separate program for each [live session](/docs/how-it-works#how-a-session-runs). This runner keeps the agent’s input and output open. Claude Code sends it a stream of JSON events. Codex speaks through `codex app-server`. Your browser gets a live view over a WebSocket.

That leaves an interesting problem when you get reception again. The agent’s transcript can tell you what it changed, but a command that’s running or a question waiting for your approval may be missing from the file. Hydor fills those gaps from the live stream. Even if the Hydor server restarts, it can reconnect to the runner and replay the events it missed.

By the time you sit down again, you could have a fix ready to review.

For a first run, pick a job you’d usually save for after lunch. Start it just before you go.
