from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Moment = Literal["stomped", "hurt", "fell", "checkpoint", "golden", "combo", "fever"]
Screen = Literal["playing", "paused", "over", "complete"]

MOMENTS: dict[Moment, str] = {
    "stomped": "landed on a monster",
    "hurt": "got hurt",
    "fell": "fell into a gap",
    "checkpoint": "reached a checkpoint",
    "golden": "caught the golden firefly",
    "combo": "chained a combo",
    "fever": "reached a fever combo",
}
SCREENS: dict[Screen, str] = {
    "playing": "the level is running",
    "paused": "the game is paused",
    "over": "they just lost the level",
    "complete": "they just finished the level",
}
GAME_GUIDE = (
    "The user is talking to you while playing Firefly Grove, a small platform game. "
    "Keep it to one or two short sentences. Mention only what is listed here about the game, "
    "and never invent anything that happened in it."
)


class GameContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["game_context"]
    level: int = Field(ge=1, le=5)
    screen: Screen
    hearts: int = Field(ge=0, le=5)
    orbs: int = Field(ge=0, le=500)
    total_orbs: int = Field(ge=0, le=500)
    seconds: int = Field(ge=0, le=36_000)
    recent: list[Moment] = Field(default_factory=list, max_length=10)


def describe(game: GameContext) -> str:
    now = (
        f"Right now: level {game.level} of 5, {SCREENS[game.screen]}, "
        f"{game.hearts} of 5 hearts left, {game.orbs} of {game.total_orbs} orbs collected, "
        f"{game.seconds} seconds in."
    )
    lines = [GAME_GUIDE, now]
    if game.recent:
        happened = ", then ".join(MOMENTS[moment] for moment in game.recent)
        lines.append(f"Just happened, oldest first: they {happened}.")
    return "\n".join(lines)
