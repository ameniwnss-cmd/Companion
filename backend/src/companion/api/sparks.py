from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from companion.api.session import UserId
from companion.sparks.service import SparksService

router = APIRouter(prefix="/api/sparks", tags=["sparks"])


class SparksOut(BaseModel):
    balance: int
    earned_today: int
    daily_cap: int


def _sparks(request: Request) -> SparksService:
    service: SparksService = request.app.state.sparks
    return service


Sparks = Annotated[SparksService, Depends(_sparks)]


@router.get("")
async def read_sparks(sparks: Sparks, user_id: UserId) -> SparksOut:
    return SparksOut.model_validate(await sparks.summary(user_id), from_attributes=True)
