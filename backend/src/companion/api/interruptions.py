import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import AwareDatetime, BaseModel, ConfigDict

from companion.api.session import UserId
from companion.play.interruptions import (
    Answer,
    BadDayError,
    DelayUsedUpError,
    InterruptionService,
    ItemKind,
    NotDueError,
)

router = APIRouter(prefix="/api/play/due", tags=["play"])


class DueItemOut(BaseModel):
    kind: ItemKind
    id: uuid.UUID
    title: str
    due_at: datetime
    repeats: bool
    delay_left: int
    quiet: bool


class DueOut(BaseModel):
    items: list[DueItemOut]


class AnswerIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answer: Answer
    minutes: Literal[5, 10, 15, 30] | None = None
    day: date | None = None


def _interruptions(request: Request) -> InterruptionService:
    service: InterruptionService = request.app.state.interruptions
    return service


Interruptions = Annotated[InterruptionService, Depends(_interruptions)]


@router.get("")
async def read_due(interruptions: Interruptions, user_id: UserId, since: AwareDatetime) -> DueOut:
    return DueOut.model_validate(await interruptions.due(user_id, since), from_attributes=True)


@router.post("/{kind}/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def answer_due(
    kind: ItemKind,
    item_id: uuid.UUID,
    body: AnswerIn,
    interruptions: Interruptions,
    user_id: UserId,
) -> None:
    try:
        await interruptions.answer(
            user_id, kind, item_id, body.answer, minutes=body.minutes or 0, day=body.day
        )
    except NotDueError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "That isn't waiting any more") from exc
    except DelayUsedUpError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "No delay left for that") from exc
    except BadDayError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Pick a later day") from exc
