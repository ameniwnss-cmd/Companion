import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from companion.db.models import SparkEntry, Task, User
from companion.db.session import SessionFactory

QUEST_REWARD = 2
DAILY_CAP = 10


@dataclass(frozen=True, slots=True)
class SparkSummary:
    balance: int
    earned_today: int
    daily_cap: int


def _quest_key(task: Task, today: date) -> str:
    return f"quest:{task.id}:{today.isoformat()}" if task.repeat_days else f"quest:{task.id}"


async def _earned_on(session: AsyncSession, user_id: uuid.UUID, day: date) -> int:
    total = await session.scalar(
        select(func.coalesce(func.sum(SparkEntry.amount), 0)).where(
            SparkEntry.user_id == user_id, SparkEntry.earned_on == day, SparkEntry.amount > 0
        )
    )
    return int(total or 0)


async def balance_of(session: AsyncSession, user_id: uuid.UUID) -> int:
    total = await session.scalar(
        select(func.coalesce(func.sum(SparkEntry.amount), 0)).where(SparkEntry.user_id == user_id)
    )
    return int(total or 0)


async def today_for(session: AsyncSession, user_id: uuid.UUID, now: datetime) -> date:
    timezone = await session.scalar(select(User.timezone).where(User.id == user_id))
    return now.astimezone(ZoneInfo(timezone or "UTC")).date()


def spend(session: AsyncSession, user_id: uuid.UUID, key: str, cost: int, today: date) -> None:
    session.add(SparkEntry(user_id=user_id, key=key, amount=-cost, earned_on=today))


async def reward_quest(session: AsyncSession, task: Task, today: date) -> None:
    await session.execute(select(User.id).where(User.id == task.user_id).with_for_update())
    key = _quest_key(task, today)
    paid = await session.scalar(
        select(SparkEntry.id).where(SparkEntry.user_id == task.user_id, SparkEntry.key == key)
    )
    if paid is not None:
        return
    room = DAILY_CAP - await _earned_on(session, task.user_id, today)
    session.add(
        SparkEntry(
            user_id=task.user_id,
            key=key,
            amount=max(0, min(QUEST_REWARD, room)),
            earned_on=today,
        )
    )
    await session.flush()


class SparksService:
    def __init__(self, sessions: SessionFactory, *, clock: Callable[[], datetime]) -> None:
        self._sessions = sessions
        self._clock = clock

    async def summary(self, user_id: uuid.UUID) -> SparkSummary:
        async with self._sessions() as session:
            today = await today_for(session, user_id, self._clock())
            balance = await balance_of(session, user_id)
            earned = await _earned_on(session, user_id, today)
        return SparkSummary(balance, earned, DAILY_CAP)
