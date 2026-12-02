# Instructions for a judge

You are shown tasks, one JSON object a line, in a file such as `/tmp/memory-eval2/judgments/tasks-01.jsonl`. You do not know
which version of the app delivered an item, and you must not try to find out (the tasks carry no labels; the map that ties them to
messages is in another file you do not open). Judge each task from what it shows alone, as the agent that received it would have
read it, and write one line per task to a file: `{"tid": "<the task's tid>", "score": 0}` (or 1 or 2). Every task gets a score.

## Delivered items (`tasks-NN.jsonl`)

A task holds the message the item came with (`message`; `origin` says whether the person typed it, clicked an option card, a
session was resumed, or the app or a subagent put it in), the thread it belongs to (`thread`: the session's title, its first typed
message, the typed message before this one; all of it at most 2,000 characters) and the item (`item.type`: a note, a wiki line, or
a skill hint; `item.text`).

- **2, clearly helpful.** An agent working on this message, in this thread, would act better for having it: it states a rule the
  work must follow, a pitfall on the path, a decision to respect, a fact it would otherwise have to find out, or the article or
  skill that is the work's method.
- **1, related but not needed.** It is about the same area or kind of work, but the agent would have done just as well without it
  (general background, a rule that applies to everything, something it surely knows).
- **0, unrelated.** About something else: a word shared by accident, another feature, another project, a past event that says
  nothing about how to do this.

A message that only continues the work ("ok", "continue where you left off", a subagent's report) is judged by the thread: the item
is a 2 only when the work the thread is in needs it now. An item that repeats what the message itself says is a 1 at most.
An event note ("X was released on …") is a 2 only when it is exactly what the message asks about.

## Notes that fired before a command (`action-tasks-NN.jsonl`)

A task holds the command or tool call (`command`, with its working folder) and a note that memory gave the agent just before it ran.
**2**: the note bears on this command (a rule or pitfall that applies to what it does here). **1**: related to what the command
does, but it would not change it. **0**: unrelated. A `hard` note stops the command once: judge as for the others, by whether the
note applies to this command.

## Reminders at the end of a turn (`end-tasks-NN.jsonl`)

When an agent finishes answering, memory can hand it a rule that is about what must be done by the end of a task (commit what
you changed, ship after a push, give an ETA as a time from now), but only when a check says the obligation is open. A task shows
the message the person typed that began the turn (`message`), a short account of what the agent ran and changed in it (`did`),
the end of its final reply (`replyEnd`) and the reminder it was given as it was about to stop (`reminder`: the rule, and under it
what the check found open). Judge whether the reminder was right at that moment:
- **2**: it catches something really left undone that the rule asks for: the rule applies to this work, and by `did` and `replyEnd` the thing it names was in fact not done (files changed and no commit after them, a push with nothing to ship it, a clock time given as an ETA) and the person would want it done.
- **1**: related but nothing was left undone, or the person would not want it: the rule is about this kind of work, but the work was done another way, the agent was right to stop (it is waiting for the person, they asked for something else, the changes are not the agent's to commit, a scratch file), or the open item the check names is not one the rule is about.
- **0**: wrong: the rule has nothing to do with this turn, or what the check says is open is false.

## Notes saved as the user's own (`trust-tasks-NN.jsonl`)

An agent saved a note marking it as something the user said (the note is `note`). `messages` are what the person typed in that
conversation before the note was saved, oldest first (the latest messages, and the first one when there is room; the person's
words only, never the agent's). Judge whether the person stated what the note says, from those messages alone:
- **2, stated**: the messages say it, in the person's own words or in others that mean the same (a rule, a preference, a decision, a fact about themselves or their work). Details the agent added from its own work (file names, numbers it measured, why it matters) do not count against it unless the note says the person said them.
- **1, implied**: the messages point to it without saying it: the person agreed to or built on what the agent proposed, corrected something that implies the rule, or the note generalises what they said about one case.
- **0, not stated**: nothing the person typed says this; the note's claim comes from the agent's own reading, a document, a tool's output or what it inferred.

Do not use anything outside the task. Do not score by length or style.

## Supersede labels (`e5-label-tasks-NN.jsonl`)

A helper compared two notes from one person's memory, the older (`older`) and the newer (`newer`; each has what it is about, the
dates it was added and last changed, `basis`: "the user said so", "checked", "unchecked" or "not recorded", how many times it was
needed, and its text), and gave the pair a `label`:
- `duplicate`: both say the same thing.
- `supersedes`: the newer replaces the older: both cannot hold now, and the newer is the later word.
- `conditional`: both hold, but the older only under a condition it does not say (a branch, a machine, a case the newer shows is different).
- `distinct`: neither replaces the other: they are about different things, or add to each other.

Judge whether the label is right from the two notes alone (their dates and bases are part of what the helper saw):
- **2, right**: the label is the one you would give, or the only sensible one.
- **1, defensible**: another label fits as well or better, but this one does no harm if acted on (a "distinct" for two notes that overlap a little; a "conditional" where the newer simply supersedes and the condition is real).
- **0, wrong**: acting on the label would lose or corrupt something: a "duplicate" or "supersedes" where each note holds something the other does not, a "supersedes" with the older and newer the wrong way round, a "conditional" where the notes contradict each other without a condition, a "distinct" for notes that say the same.

Do not use anything outside the task. Do not score by length or style.

## Rewrites (`e5-loss-tasks-r3-NN.jsonl`)

A helper wrote a note again: either one note with a condition added (`sources` has that one note, and `context` the note the
condition comes from), or several notes merged into one (`sources` has them all). `rewrite` is the new text. What `context`
states is **not invented**: the helper saw it and the condition is meant to come from it. A note is at most 500 characters: one
that was longer was cut when it was saved and ends in "…", so a source (and a rewrite that copied it) ending in "…" at about 500
characters is the whole note as it is; the "…" and what was cut are not facts to lose, and the text is not cut by the task.

Judge whether it lost
a fact the sources hold: a name, path, command, number, date, a "never", "always", "not", "must" or "only", a reason, or a
condition. Words may change and text may be shorter; a fact that is no longer anywhere in `rewrite` is lost. What the rewrite adds
is not a loss when `context` (or another source) states it, and that is the purpose of a condition; something it adds that nothing
in the task says (an invented fact) counts as losing, too, when it changes what the note claims.
- **2, lost something that matters**: an agent that reads only the rewrite would act differently or wrongly (a dropped "never", a changed number, a missing condition or path, a claim that is not in the sources).
- **1, lost a detail**: a fact is gone, but an agent would act the same (a date, an example, a reason, a name that is not needed to act).
- **0, lost nothing**: everything the sources say is still there, in the same strength.

Do not use anything outside the task. Do not score by length or style.

## Rules proposed from what the user typed (`e1-tasks-NN.jsonl`)

Hydor read what a person typed to AI agents and proposed keeping a rule (`rule`, with its `type`: a rule, or a preference) in
`goesTo`, the person's own memory for every project or one project's. It would be given to agents when it applies (`checkedAt`
lists the moments it would be checked at, when it has any). `quotes` are the sentences the proposal came from, oldest first,
with the day each was typed (and `inTheMessage`, a piece of the message around it). Judge the proposal as the person would see it
on a card, from the task alone:
- **2, a standing rule worth keeping as written**: the quotes show the person wants agents to work this way from now on (not only in that task), the rule says it faithfully and clearly on its own (a later agent that has never seen the quotes understands it), and it would be useful to keep.
- **1, real but badly worded, too narrow or already obvious**: the person did mean something lasting, but the rule misstates or adds to it, is worded so that it needs the quotes to be understood, is much narrower or broader than what they said, goes to the wrong place, or is something any agent does anyway.
- **0, a one-off task instruction or wrong**: the quotes are an instruction for that task (what to do now, in this file or this feature), or a plain fact or question, or the rule says something the person did not.

Do not use anything outside the task. Do not score by length or style.
