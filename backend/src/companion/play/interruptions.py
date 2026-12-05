import uuid
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from enum import StrEnum
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from companion.actions.repeat import weekday_of
from companion.actions.service import utc_now
from companion.db.models import Interruption, Reminder, Task, User
from companion.db.session import SessionFactory
from companion.plans.service import tick
from companion.realtime.reminders import close_reminder
from companion.users import QuietHours

DELAY_BUDGET = 30
LOOKBACK = timedelta(hours=24)
FURTHEST_DAY = timedelta(days=365)


class ItemKind(StrEnum):
    TASK = "task"
    REMINDER = "reminder"


class Answer(StrEnum):
    START = "start"
    DELAY = "delay"
    DONE = "done"
    RESCHEDULE = "reschedule"


class NotDueError(LookupError):
    pass


class DelayUsedUpError(ValueError):
    pass


class BadDayError(ValueError):
    pass


@dataclass(frozen=True, slots=True)
class DueItem:
    kind: ItemKind
    id: uuid.UUID
    title: str
    due_at: datetime
    repeats: bool
    delay_left: int
    quiet: bool


@dataclass(frozen=True, slots=True)
class Due:
    items: list[DueItem]


@dataclass(frozen=True, slots=True)
class _Pending:
    item: DueItem
    source: Task | Reminder
    record: Interruption | None


def _task_time(task: Task, now: datetime) -> datetime | None:
    if not task.repeat_days:
        return None if task.done else task.due_at
    today = now.date()
    if task.time_of_day is None or task.done_on == today:
        return None
    if weekday_of(now).value not in task.repeat_days:
        return None
    return datetime.combine(today, task.time_of_day, tzinfo=now.tzinfo)


async def _pending(
    session: AsyncSession, user: User, now: datetime, since: datetime
) -> Sequence[_Pending]:
    user_id = user.id
    hours = QuietHours(user.quiet_from, user.quiet_until)
    oldest = now - LOOKBACK
    records = await session.scalars(
        select(Interruption).where(Interruption.user_id == user_id, Interruption.due_at >= oldest)
    )
    answered = {(record.item_id, record.due_at): record for record in records}
    tasks = await session.scalars(select(Task).where(Task.user_id == user_id))
    reminders = await session.scalars(
        select(Reminder).where(
            Reminder.user_id == user_id,
            Reminder.delivered_at.is_(None),
            Reminder.remind_at <= now,
        )
    )
    candidates: list[tuple[ItemKind, Task | Reminder, datetime | None, datetime]] = [
        (ItemKind.TASK, task, _task_time(task, now), max(since, oldest)) for task in tasks
    ]
    candidates += [(ItemKind.REMINDER, row, row.remind_at, oldest) for row in reminders]

    found = []
    for kind, source, due_at, earliest in candidates:
        if due_at is None or not oldest <= due_at <= now:
            continue
        record = answered.get((source.id, due_at))
        if record is None:
            if due_at < earliest:
                continue
        elif record.settled or (record.wake_at is not None and record.wake_at > now):
            continue
        set_for = (record.wake_at if record else None) or due_at
        item = DueItem(
            kind=kind,
            id=source.id,
            title=source.title,
            due_at=due_at,
            repeats=bool(source.repeat_days),
            delay_left=DELAY_BUDGET - (record.delayed_minutes if record else 0),
            quiet=hours.silences(set_for.astimezone(now.tzinfo), now),
        )
        found.append(_Pending(item, source, record))
    return sorted(found, key=lambda pending: pending.item.due_at)


async def _find(
    session: AsyncSession, user: User, now: datetime, kind: ItemKind, item_id: uuid.UUID
) -> _Pending:
    for entry in await _pending(session, user, now, now - LOOKBACK):
        if entry.item.kind is kind and entry.item.id == item_id:
            return entry
    raise NotDueError(item_id)


async def _user_and_now(
    session: AsyncSession, user_id: uuid.UUID, now: datetime, *, lock: bool = False
) -> tuple[User, datetime]:
    query = select(User).where(User.id == user_id)
    user = (await session.scalars(query.with_for_update() if lock else query)).one()
    return user, now.astimezone(ZoneInfo(user.timezone))


def _reschedule(source: Task | Reminder, due_at: datetime, day: date | None, now: datetime) -> None:
    today = now.date()
    if day is None or not today < day <= today + FURTHEST_DAY:
        raise BadDayError(day)
    if source.repeat_days:
        if isinstance(source, Reminder):
            close_reminder(source, now, str(now.tzinfo))
        return
    moved = datetime.combine(day, due_at.astimezone(now.tzinfo).time(), tzinfo=now.tzinfo)
    if isinstance(source, Task):
        source.due_at = moved
    else:
        source.remind_at = moved


class InterruptionService:
    def __init__(
        self, sessions: SessionFactory, *, clock: Callable[[], datetime] = utc_now
    ) -> None:
        self._sessions = sessions
        self._clock = clock

    async def due(self, user_id: uuid.UUID, since: datetime) -> Due:
        async with self._sessions() as session:
            user, now = await _user_and_now(session, user_id, self._clock())
            pending = await _pending(session, user, now, since)
            return Due([entry.item for entry in pending])

    async def answer(
        self,
        user_id: uuid.UUID,
        kind: ItemKind,
        item_id: uuid.UUID,
        answer: Answer,
        *,
        minutes: int = 0,
        day: date | None = None,
    ) -> None:
        async with self._sessions() as session, session.begin():
            user, now = await _user_and_now(session, user_id, self._clock(), lock=True)
            entry = await _find(session, user, now, kind, item_id)
            record = entry.record
            if record is None:
                record = Interruption(
                    user_id=user_id, item_id=item_id, due_at=entry.item.due_at, delayed_minutes=0
                )
                session.add(record)
            if answer is Answer.DELAY:
                if not 0 < minutes <= entry.item.delay_left:
                    raise DelayUsedUpError(minutes)
                record.delayed_minutes += minutes
                record.wake_at = now + timedelta(minutes=minutes)
                return
            record.settled = True
            source = entry.source
            if answer is Answer.RESCHEDULE:
                _reschedule(source, entry.item.due_at, day, now)
                return
            if isinstance(source, Reminder):
                close_reminder(source, now, user.timezone)
            elif answer is Answer.DONE:
                await tick(session, source, True, now.date())

    async def announcement(
        self, user_id: uuid.UUID, kind: ItemKind, item_id: uuid.UUID
    ) -> tuple[str, bool]:
        async with self._sessions() as session:
            user, now = await _user_and_now(session, user_id, self._clock())
            entry = await _find(session, user, now, kind, item_id)
            return f"Quick pause. It's time for: {entry.item.title}.", entry.item.quiet
