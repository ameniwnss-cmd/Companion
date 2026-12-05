# 0009. The conversation is voice-only; boards also take taps and typing

- Status: Accepted

## Context

The product started with no text input at all. That keeps the conversation natural, but fixing a
misheard title or moving a due date by voice is slow, and the only way to change a task was to
delete it and say it again.

## Decision

- Talking to the companion stays voice-only. There is no chat box.
- Boards (the quest log and the diary) also accept taps and forms: quests and routines can be
  added and edited by hand, and memories edited inline.
- Hand-made changes go straight to the API without a confirmation card. The card exists because
  speech and models can be wrong ([ADR 0004](0004-pending-actions.md)); a form shows exactly what
  will be saved. The rule that the model never writes to the database is unchanged.
- The same limits are checked twice: in the form for quick feedback and in the API, which is the
  authority.

## Consequences

- Two ways to create a quest, which must stay consistent.
- Reminders and weekly plans are still created by voice only.
