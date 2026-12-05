# 0004. Actions are proposed, then confirmed by the user

- Status: Accepted

## Context

The companion creates tasks, reminders and workout plans, and ticks off finished tasks, through
LLM tool calls. Speech
recognition mishears, models misread intent, and in the spike a small model sometimes emitted
the same tool call twice. Saving straight from a tool call would leave wrong data behind.

## Decision

The model never writes to the database. A tool call creates a **pending action**: validated with
Pydantic, deduplicated, and stored with status `pending`. The companion reads it back ("Reminder
to call your mom tomorrow at 6 pm, want me to save it?") and the UI shows a confirmation card.
Only an explicit yes, spoken or tapped, executes it. No, a timeout, or a new request cancels it.

One request can hold several items ("add milk, eggs and call the bank at 5"). Tasks and reminders
share one tool that takes lists, because the hosted model makes a single tool call per reply and
would otherwise drop everything after the first item. The valid, distinct items become one
**batch** of pending actions that is read back and confirmed with a single yes. Items with
unclear details are left out and the companion asks for them again. Models sometimes repeat
items from an earlier, already saved request, so code drops any task that matches an open task
by normalised title, and any reminder that matches a waiting reminder by title and time, and the
companion says they are already on the list.

A confirmed batch can be **undone** for ten minutes, by voice ("undo that") or a button. Undo
deletes exactly the records that batch created, which each pending action remembers. This keeps
hands-free use quick without letting the model save anything on its own.

Ticking off a finished task ("I finished applying for jobs, tick it off") goes through the same
flow. The system prompt lists the user's open task titles, and the `complete_tasks` tool takes
titles, never ids. Code matches each title against the user's own open tasks: an exact match
after normalising case and punctuation first, then a unique whole-word partial match. When
nothing matches, several tasks match, or the task is already done, the companion says so instead
of guessing; tasks with identical titles count as one. Confirming marks a one-off task done, or a
repeating task done for today in the user's timezone. A tick-off changes an existing row instead
of creating one, so it stores the task's previous state, and undo restores that state rather than
deleting anything.

Removing or moving a reminder (`change_reminders`) follows it too. The system prompt lists the
upcoming reminders, and code matches the model's title and time against the user's own rows. When
two reminders share a title and no time picks one, the companion asks which. The user's own words
("the second one", "keep the 9.28 one") settle this in code, without relying on the model. Nothing changes until
the yes, and undo restores the removed or moved reminder.

Spoken answers are matched by code, not by the model. The first meaningful word decides
("Yes, do it", "Yeah, David" from a mishearing, "no thanks"), and words that change the request
("yes but at 7", "ok and also...") turn it into a new request instead.

Times are passed through as the user said them ("next Tuesday morning") and converted to dates by
deterministic code, because language models are unreliable at date arithmetic.

## Consequences

- Every write is traceable to a user confirmation, which also makes the flow easy to test end to
  end.
- One extra conversational turn per action, which is acceptable for a voice assistant and matches
  how a person would double-check.
- The pending-action lifecycle (create, confirm, cancel, expire) needs its own state machine and
  tests.
