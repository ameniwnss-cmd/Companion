# 0010. Sparks are earned from finished quests, with limits in code

- Status: Accepted

## Context

Finishing real tasks should feel rewarding, and the reward will later unlock game levels. A
reward that can be farmed by ticking one box repeatedly is worthless.

## Decision

- Finishing a quest pays 2 Sparks, whether it is ticked by hand or by a confirmed voice request.
- A quest pays once, and a routine once per day it is done. Unticking, undoing or deleting does
  not take Sparks back, and ticking again earns nothing.
- At most 10 Sparks are earned per day in the user's timezone. A quest finished past the cap is
  recorded as paid with nothing, so it cannot be cashed in later.
- Every award is a row with a unique key per user, and the balance is their sum. The user's row
  is locked while awarding, so two requests cannot both pass the cap.

## Consequences

- A tick made by mistake still pays. The daily cap bounds what that can be worth.
- The ledger gives spending (level unlocks) somewhere to go without a new balance column.
