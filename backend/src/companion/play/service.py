import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from companion.db.models import LevelProgress, User
from companion.db.session import SessionFactory
from companion.sparks.service import balance_of, spend, today_for

LEVEL_COSTS = (0, 4, 6, 8, 10)


class UnknownLevelError(Exception):
    pass


class LevelLockedError(Exception):
    pass


class NotEnoughSparksError(Exception):
    pass


@dataclass(frozen=True, slots=True)
class LevelResult:
    time_ms: int
    stars: int
    score: int
    golden: bool


@dataclass(frozen=True, slots=True)
class LevelState:
    level: int
    cost: int
    unlocked: bool
    best_time_ms: int | None
    best_stars: int
    best_score: int
    golden: bool


@dataclass(frozen=True, slots=True)
class Milestone:
    kind: Literal["unlocked", "cleared"]
    level: int
    at: datetime
    best_time_ms: int | None
    best_stars: int
    golden: bool


def _milestone(kind: Literal["unlocked", "cleared"], row: LevelProgress, at: datetime) -> Milestone:
    return Milestone(kind, row.level, at, row.best_time_ms, row.best_stars, row.golden)


def _check_level(level: int) -> None:
    if not 1 <= level <= len(LEVEL_COSTS):
        raise UnknownLevelError


async def _progress(session: AsyncSession, user_id: uuid.UUID) -> dict[int, LevelProgress]:
    rows = await session.scalars(select(LevelProgress).where(LevelProgress.user_id == user_id))
    return {row.level: row for row in rows}


def _unlocked(level: int, progress: dict[int, LevelProgress]) -> bool:
    return LEVEL_COSTS[level - 1] == 0 or level in progress


def _state(level: int, progress: dict[int, LevelProgress]) -> LevelState:
    row = progress.get(level)
    return LevelState(
        level=level,
        cost=LEVEL_COSTS[level - 1],
        unlocked=_unlocked(level, progress),
        best_time_ms=row.best_time_ms if row else None,
        best_stars=row.best_stars if row else 0,
        best_score=row.best_score if row else 0,
        golden=row.golden if row else False,
    )


def _states(progress: dict[int, LevelProgress]) -> list[LevelState]:
    return [_state(level, progress) for level in range(1, len(LEVEL_COSTS) + 1)]


def _new_progress(user_id: uuid.UUID, level: int) -> LevelProgress:
    return LevelProgress(user_id=user_id, level=level, best_stars=0, best_score=0, golden=False)


class PlayService:
    def __init__(self, sessions: SessionFactory, *, clock: Callable[[], datetime]) -> None:
        self._sessions = sessions
        self._clock = clock

    async def levels(self, user_id: uuid.UUID) -> list[LevelState]:
        async with self._sessions() as session:
            return _states(await _progress(session, user_id))

    async def milestones(self, user_id: uuid.UUID) -> list[Milestone]:
        async with self._sessions() as session:
            rows = (await _progress(session, user_id)).values()
        found = [
            _milestone("unlocked", row, row.created_at)
            for row in rows
            if LEVEL_COSTS[row.level - 1] > 0
        ]
        found += [
            _milestone("cleared", row, row.first_cleared_at)
            for row in rows
            if row.first_cleared_at is not None
        ]
        return sorted(found, key=lambda m: (m.at, m.level, m.kind == "cleared"), reverse=True)

    async def unlock(self, user_id: uuid.UUID, level: int) -> list[LevelState]:
        _check_level(level)
        async with self._sessions() as session, session.begin():
            await session.execute(select(User.id).where(User.id == user_id).with_for_update())
            progress = await _progress(session, user_id)
            if _unlocked(level, progress):
                return _states(progress)
            if not _unlocked(level - 1, progress):
                raise LevelLockedError
            cost = LEVEL_COSTS[level - 1]
            if await balance_of(session, user_id) < cost:
                raise NotEnoughSparksError
            today = await today_for(session, user_id, self._clock())
            spend(session, user_id, f"level:{level}", cost, today)
            progress[level] = _new_progress(user_id, level)
            session.add(progress[level])
            return _states(progress)

    async def finish(self, user_id: uuid.UUID, level: int, result: LevelResult) -> LevelState:
        _check_level(level)
        async with self._sessions() as session, session.begin():
            await session.execute(select(User.id).where(User.id == user_id).with_for_update())
            progress = await _progress(session, user_id)
            if not _unlocked(level, progress):
                raise LevelLockedError
            row = progress.get(level)
            if row is None:
                row = progress[level] = _new_progress(user_id, level)
                session.add(row)
            row.best_time_ms = min(result.time_ms, row.best_time_ms or result.time_ms)
            row.best_stars = max(result.stars, row.best_stars)
            row.best_score = max(result.score, row.best_score)
            row.golden = result.golden or row.golden
            row.first_cleared_at = row.first_cleared_at or self._clock()
            return _state(level, progress)
