# 0013. When the companion may interrupt the game

- Status: Accepted

## Context

The game exists to reward finished quests, so it must not become a way to forget them. It also
must not nag: an interruption at a bad moment, or one that cannot be put off, would make people
close the app.

## Decision

- **What interrupts:** only things with a set time. A due reminder, a quest whose due date comes,
  or a routine reaching its time of day. Untimed quests never interrupt, and neither does a quest
  that was already overdue when the game was opened.
- **When:** at the next safe moment (a checkpoint, a fall, the end of a run, or while the game is
  already paused). Without one, the game pauses after 2 minutes.
- **Answers:** start it (the run stays paused), delay it, already done, or move it to another day.
- **Delay budget:** 30 minutes in total for each occurrence. When it is used up, the game pauses as
  soon as the item returns, and delaying is no longer offered. The game is never locked.
- **Quiet hours:** a setting on the account page. Reminders are shown but not spoken and make no
  sound. Something set for a quiet time also stays silent when it is noticed up to 5 minutes
  later, because the game may wait for a safe moment. Timed things still interrupt a game.
- **Voice:** while a game is open the reminder loop holds that user's reminders, so nothing is
  spoken in the middle of a jump. The companion says the item when the card appears.
- **In code:** the backend decides what is due, counts the delay, and rejects an answer that
  breaks a limit. The language model has no part in it.

## Consequences

- The answers are stored in an `interruptions` table, so reloading does not reset the delay.
- The game asks the backend what is due every 15 seconds, so a card can be that much late.
- A delayed reminder is delivered normally if the game has been closed by then. Delayed quests and
  routines return only inside a game.
- A paused run lives in the open page. Leaving the level still loses it, after a confirmation.
