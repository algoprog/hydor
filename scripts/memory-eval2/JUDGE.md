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

## Folds (`fold-tasks-NN.jsonl`)

A task holds a note that replaces several (`fold`) and the notes it replaces (`sources`). **1**: the fold keeps every actionable
fact of its sources: each distinct case, command, path, number and reason. **0**: at least one is lost or changed, or the fold says
something the sources do not.

Do not use anything outside the task. Do not score by length or style.
