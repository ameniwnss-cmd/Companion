from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, Field

from companion.api.session import UserId
from companion.play.service import (
    LevelLockedError,
    LevelResult,
    LevelState,
    NotEnoughSparksError,
    PlayService,
    UnknownLevelError,
)

router = APIRouter(prefix="/api/play", tags=["play"])


class LevelOut(BaseModel):
    level: int
    cost: int
    unlocked: bool
    best_time_ms: int | None
    best_stars: int
    best_score: int
    golden: bool


class LevelResultIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    time_ms: int = Field(ge=1_000, le=3_600_000)
    stars: int = Field(ge=1, le=3)
    score: int = Field(ge=0, le=1_000_000)
    golden: bool = False


class MilestoneOut(BaseModel):
    kind: Literal["unlocked", "cleared"]
    level: int
    at: datetime
    best_time_ms: int | None
    best_stars: int
    golden: bool


def _play(request: Request) -> PlayService:
    service: PlayService = request.app.state.play
    return service


Play = Annotated[PlayService, Depends(_play)]


def _levels(states: list[LevelState]) -> list[LevelOut]:
    return [LevelOut.model_validate(state, from_attributes=True) for state in states]


@router.get("/levels")
async def read_levels(play: Play, user_id: UserId) -> list[LevelOut]:
    return _levels(await play.levels(user_id))


@router.post("/levels/{level}/unlock")
async def unlock_level(level: int, play: Play, user_id: UserId) -> list[LevelOut]:
    try:
        return _levels(await play.unlock(user_id, level))
    except UnknownLevelError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such level") from exc
    except LevelLockedError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "Unlock the level before it first") from exc
    except NotEnoughSparksError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "Not enough Sparks yet") from exc


@router.post("/levels/{level}/finish")
async def finish_level(level: int, body: LevelResultIn, play: Play, user_id: UserId) -> LevelOut:
    try:
        state = await play.finish(user_id, level, LevelResult(**body.model_dump()))
    except UnknownLevelError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such level") from exc
    except LevelLockedError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "That level is locked") from exc
    return LevelOut.model_validate(state, from_attributes=True)


@router.get("/milestones")
async def read_milestones(play: Play, user_id: UserId) -> list[MilestoneOut]:
    return [
        MilestoneOut.model_validate(m, from_attributes=True) for m in await play.milestones(user_id)
    ]
