# 0012. A small game, with its simulation apart from Angular

- Status: Accepted

## Context

Sparks need something to be spent on. A game has to run at a steady 60 frames a second, which a
change-detection cycle per frame would put at risk, and its movement has to be testable.

## Decision

- The game is plain TypeScript: a fixed-step simulation (`World`) that takes input and reports
  events, and separate drawing code for a canvas. Angular only hosts it.
- The loop runs on `requestAnimationFrame` outside change detection. Signals change only when the
  heads-up display or the screen does.
- Level 1 is open. Levels 2 to 5 cost 4, 6, 8 and 10 Sparks and are bought in order. Finishing a
  level does not open the next one: only finished quests do.
- Prices and balances are checked by the backend. A purchase is a negative row in the Sparks
  ledger with a unique key per level, so it cannot be charged twice.
- Results (time, stars, score) are reported by the browser and only range-checked.
- The companion says nothing about the game until the user holds T. The browser then sends a
  typed, range-checked snapshot just ahead of the recording, and the backend writes the sentence
  the model reads. It is used for that turn only, and left out during a crisis.

## Consequences

- Movement and collisions are tested without a browser canvas.
- A determined player can send a made-up result. It affects only their own records, and no
  Sparks are earned by playing.
