---
title: Meet Hydor: a home for your AI agents
description: Use Claude Code and Codex on your existing plans. Share project notes between agents and follow their work from your phone.
date: 2026-10-30
tags: Product, Introduction
cover: /img/blog/meet-hydor/cover.webp
coverAlt: A clear water sculpture of the Hydor Ω above a dark pool.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

Claude Code is open in one terminal, Codex in another, and the conversation where you explained the project is in a browser tab. Switching agents takes a second. Then you have to explain the project all over again.

Hydor gives them one home. Run Claude Code on your Claude plan, Codex on your ChatGPT plan, or another model with your own key. They share a memory, ask for approval in the same place and stay within reach on your phone. Hydor is free and open source. It runs on a Mac, a Windows PC, a Linux machine or a server you rent.

Hydor takes its name from ὕδωρ, the ancient Greek word for water. Water takes the shape of whatever holds it, including the Ω in our logo.

## One home for many agents

An agent can read and write files, run commands, search the web and report back to you. Hydor runs several kinds side by side.

- **Claude Code and Codex**, the official programs, on the plans you already pay for. Sign in with a Claude plan (Pro, Max or Team) or a ChatGPT plan (Plus, Pro, Business or Enterprise), and Hydor runs them on it.
- **Other agents** such as Gemini CLI, and any that speak the Agent Client Protocol, a shared way for apps to talk to coding agents: OpenCode, Qwen Code, Goose, Kimi CLI and Auggie.
- **Custom**, Hydor’s own agent, which gives any model the same tools: through OpenRouter, through Ollama, or through vLLM on your own graphics card.

Each conversation is a session. Choose an agent and a model to start, then hand the conversation to another agent whenever you like.

<!-- figure: home -->

## A request, start to finish

“The checkout tests have been failing since yesterday’s change. Find out why and fix them.”

Before the agent starts, Hydor supplies the project notes that explain how to run the tests. You can follow the agent into `total.ts` and see the exact lines it changed. In this session, it needs your permission to run the full suite. The card offers **Allow**, **Always allow** and **Deny**. You can add a note as it works or go back to any message and try again, files and all.

The fix fits in one sentence. Apply the discount before tax and round the total once. A chart shows both tests passing. Hydor keeps the session, the diff and what the agent learned together in your project. If you’ve left your desk, you get a notification on your phone.

<!-- figure: request -->

![A session fixing failing checkout tests: its steps in plain words, an edited file with its changes counted, and a card asking to run the test suite with Allow, Always allow and Deny.](/img/app-session.webp "A real session in Hydor: the steps, an edited file, and the card that asks before a command runs.")

## One memory for every agent

Tell one agent you’re vegetarian. Tell it your shop uses Stripe. The first fact matters when you plan a trip. The second belongs with the shop. Hydor keeps a personal profile and separate notes for each project, shared across agents. It searches by words and by meaning to pick the notes that fit each request.

You can see, edit or undo every note. The search by meaning runs on your own computer, and the notes stay there. Your guidelines work the same way: written once, followed by every agent.

[How Hydor remembers](/blog/how-hydor-remembers) goes into the details: how notes are written, how they are found, and what an agent is given. The [memory guide](/docs/memory) covers the settings.

## Help with anything, not just code

If you write code, you have a terminal beside the agent, your files, Git and a diff for every change. You do not need to write code to use Hydor. Start a session as a Researcher, Writer, Tutor, Planner or Analyst and ask in plain words. The agent searches and reads the web, cites the pages it used and hands you a spreadsheet or a document when that is what you need.

Here’s what that looks like in practice.

- **Answers as cards.** When a card is clearer than a paragraph, you get one: charts, maps, tables, quizzes and small tools, 232 kinds. Pin the ones you want to keep to a **board**, and an agent can keep each one current on a schedule. [Dynamic UIs](/blog/dynamic-uis) shows them at work.
- **Apps.** For jobs you do often, such as planning a trip, comparing products or making a quiz, an app asks a few questions and opens the answer in its own view, with maps, charts and pictures. Hydor comes with 45 ready-made apps. Describe a job of your own and an agent will sketch an app for it. You can change the sketch before the agent builds anything.
- **Documents you keep.** Pages, slides, documents, spreadsheets and LaTeX, edited right in the app and exported to PDF, Word, PowerPoint or Excel. Pictures, video, music and voice-overs made with AI are kept in the project too.
- **Deep research.** Rounds of searching and reading that end in a report with its sources.
- **A browser you can watch.** Agents can work in a browser while you look on, and you can take over to sign in or to pay. In the desktop apps, Hydor has a browser of its own, with tabs and an ad blocker.

<!-- figure: tour -->

Every tab above is a real screenshot of the app in its dark theme. The [guide](/docs/) has a page for each part of it.

## Work that runs by itself

An agent does not have to wait for you to open the app.

A **scheduled task** can run once, at regular intervals or when something changes. A watcher can check a page, feed, value, folder, command output or inbox without spending any model tokens. Only a change wakes the agent. A webhook can trigger a task too. If your computer was off, Hydor runs the task at the next opportunity. [The tasks guide](/docs/tasks) covers the options.

A **goal** keeps an agent working across several rounds. Agree on the checks first. A command must pass, a number must reach a target, a reviewer must confirm a claim, or you must approve the result. Hydor runs the checks after each round. You set the time, cost and round limits (30 rounds by default). See [the goals guide](/docs/goals) for setup and [Goals and swarms](/blog/goals-and-swarms) for how a team of agents can work towards the same goal.

For researchers, **Experiments** are training and evaluation runs. They wait for a free GPU, then run on their own. Hydor keeps the code, settings, log and metrics for each run. You get live charts, sweeps over settings and a results table with significance tests that you can export as LaTeX for your paper. Agents can start and watch runs for you. See [Experiments](/docs/experiments).

## On your phone

Hydor works in any browser, including the one on your phone. Add it to the home screen and it opens like an app, with notifications. For a private connection through Tailscale, go to **Settings → App → Use on your phone** and scan the QR code. The [remote access](/docs/remote-access) guide covers other ways to connect, including a tunnel of your own.

Close the tab and your sessions keep running. You get a notification when one finishes, fails or needs you. Where the browser supports it, you can tap **Approve** or **Deny** right on the notification. One inbox collects requests across sessions, tasks and computers. You can switch machines, speak to an agent, hear its answers or message it through Telegram, Discord or Slack.

<!-- figure: phone -->

## Words as you type

As you type a message, document or note, the rest of the word appears in grey. Sometimes the next word follows in a lighter shade. Press <kbd>Tab</kbd> to accept a word. The model follows the language you’re writing in.

A small model on your computer learns how you write and suggests words locally. It sends no keystrokes to a server. Suggestions are on by default and take one switch to turn off. [Word suggestions that never leave your computer](/blog/on-device-word-suggestions) explains how the model works.

## Yours: your computer, your plans, your data

Hydor is not a service you sign up for. It is an app that runs where you choose, with the AI you choose.

- **It runs where you are.** Your sessions, files, memory and keys are kept on the computer that runs Hydor, not in a Hydor cloud.
- **It uses what you pay for.** Hydor itself is free. The AI it uses is yours: a plan you already pay for, API keys, models you pay for as you go, or free models on your own computer.
- **Keys stay out of sight.** Passwords and keys live in an encrypted vault. Agents use them by name, only on the sites you allow.
- **No telemetry.** No analytics, no crash reports, no account with us and no install ID. Your conversations go only to the model you chose. The few other connections Hydor makes, such as update checks, price and model lists, one-time downloads and the searches your agents ask for, are listed host by host in [What leaves your computer](/docs/privacy), with how to turn each off. For work that must not leave the machine, a confidential session runs on a model on your computer and sends nothing out.
- **Open source.** Hydor is under the GNU AGPL 3.0: you can read every line and change what you like, and whoever shares a changed version, or runs one for others, shares their changes too. The code is on [GitHub](https://github.com/algoprog/hydor).

<!-- figure: plans -->

Hydor is an independent project, not affiliated with or endorsed by Anthropic or OpenAI. It runs their official command-line tools, signed in with your own account.

## Getting started

Download the app for [Mac, Windows or Linux](/#download). It comes with what it needs and keeps itself up to date. On Windows, install [Git for Windows](https://git-scm.com/download/win) too, since agents run their commands in it. The [install guide](/docs/install) also covers the Docker image and Linux server installer. A short tour helps you set up your plans or models.

You can bring your history from ChatGPT or Claude along with your plan. Request a data export, then add the file under **Settings → Capabilities → Memory → Bring in…**. Hydor suggests notes from your custom instructions, saved memories and messages. It skips replies and attachments. You choose what to keep. See [how imports work](/docs/memory#bring-in-from-other-assistants) and [how Hydor compares](/compare/chatgpt-and-claude) with the two apps.

The two-minute tour shows how the pieces fit together.

<!-- figure: film -->

Everything the app does is listed in [Features](/docs/features), and [how it works](/docs/how-it-works) says how it is built. Questions and bug reports go to [GitHub](https://github.com/algoprog/hydor/issues).
