import uuid
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from typing import Any, Protocol
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ValidationError
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from companion.actions.choosing import ReminderChoice, picked, wants_to_keep
from companion.actions.describe import describe, reminder_time, spoken_list
from companion.actions.matching import is_done, matching, normalised
from companion.actions.repeat import in_week_order, next_occurrence
from companion.actions.tools import (
    KINDS,
    CompleteTaskArgs,
    CreateReminderArgs,
    CreateTaskArgs,
    CreateWeeklyPlanArgs,
    ItemArgs,
    MoveReminderArgs,
    ReminderRefArgs,
    UnknownToolError,
    Weekday,
    requested_items,
)
from companion.actions.when import parse_new_time, parse_when
from companion.db.models import (
    ActionKind,
    ActionStatus,
    PendingAction,
    Reminder,
    Task,
    User,
    WeeklyPlan,
)
from companion.db.session import SessionFactory
from companion.llm import ToolCall
from companion.sparks.service import reward_quest

PENDING_LIFETIME = timedelta(minutes=10)
UNDO_WINDOW = timedelta(minutes=10)
MAX_BATCH_ITEMS = 10
MAX_OPEN_TASKS = 30
MAX_LISTED_REMINDERS = 20

UNKNOWN_TOOL = "I can't do that one yet."
UNCLEAR_DETAILS = "I didn't quite catch the details. Can you say that again?"
UNCLEAR_REMINDER_TIME = "When should I remind you? Try something like 'tomorrow at 6 pm'."
UNCLEAR_DUE_DATE = "When is it due? Try something like 'Friday'."
UNCLEAR_TIME_OF_DAY = "What time of day should it be? Try something like '9am'."
TIME_IN_THE_PAST = "That time has already passed. When should it be?"
SKIPPED_SOME = "I didn't catch the details of the rest, so tell me those again after."
CANCELLED = "Okay, I scrapped it."
EXPIRED = "That one timed out, so I didn't save it. Want to try again?"
ALREADY_HANDLED = "That one's already been taken care of."
NOTHING_TO_UNDO = "There's nothing recent to undo."
UNDONE = "Done, I took it back."
NO_SUCH_TASK = "I can't find {title} on your quest list."
WHICH_TASK = "{title} could be {options}. Which one did you finish?"
ALREADY_DONE = "{title} is already ticked off."
ALREADY_LISTED = "{titles} {verb} already on your list."
NO_SUCH_REMINDER = "I can't find a reminder to {title}."
WHICH_REMINDER = "There's more than one reminder to {title}: {options}. Which one?"
WHICH_TO_KEEP = "There's more than one reminder to {title}: {options}. Which one do I keep?"
NOTHING_TO_REMOVE = "Okay, I'm leaving them as they are."
SAVED = {
    ActionKind.REMINDER: "Saved. I'll remind you.",
    ActionKind.TASK: "Saved to your tasks.",
    ActionKind.WEEKLY_PLAN: "Plan saved. Now you actually have to show up.",
    ActionKind.COMPLETE_TASK: "Ticked off. Look at you go.",
    ActionKind.CANCEL_REMINDER: "Removed. I won't remind you about that one.",
    ActionKind.MOVE_REMINDER: "Moved. I'll remind you then.",
}
SPOKEN_VERBS = {
    ActionKind.COMPLETE_TASK: "ticking off ",
    ActionKind.CANCEL_REMINDER: "removing the reminder to ",
    ActionKind.MOVE_REMINDER: "moving the reminder to ",
}
REMINDER_CHANGES = (ActionKind.CANCEL_REMINDER, ActionKind.MOVE_REMINDER)

Record = Task | Reminder | WeeklyPlan
RECORD_TYPES: dict[ActionKind, type[Record]] = {
    ActionKind.TASK: Task,
    ActionKind.REMINDER: Reminder,
    ActionKind.WEEKLY_PLAN: WeeklyPlan,
}


@dataclass(frozen=True, slots=True)
class ProposedItem:
    kind: ActionKind
    summary: str


@dataclass(frozen=True, slots=True)
class Proposal:
    action_id: uuid.UUID
    items: tuple[ProposedItem, ...]
    skipped: int = 0
    notes: tuple[str, ...] = ()

    @property
    def question(self) -> str:
        ticking = [item.kind is ActionKind.COMPLETE_TASK for item in self.items]
        if all(ticking):
            summaries = spoken_list([item.summary for item in self.items])
            question = f"Nice work. Should I tick off {summaries}?"
        elif len(self.items) == 1 and self.items[0].kind in REMINDER_CHANGES:
            question = f"Okay, {_spoken(self.items[0])}. Should I go ahead?"
        elif len(self.items) == 1:
            question = f"Got it, {self.items[0].summary}. Should I save it?"
        else:
            summaries = spoken_list([_spoken(item) for item in self.items])
            changes = any(item.kind in SPOKEN_VERBS for item in self.items)
            ending = "Should I go ahead?" if changes else "Should I save them?"
            question = f"Got it, {len(self.items)} things: {summaries}. {ending}"
        return " ".join([question, *self.notes, *([SKIPPED_SOME] if self.skipped else [])])


def _spoken(item: ProposedItem) -> str:
    return f"{SPOKEN_VERBS.get(item.kind, '')}{item.summary}"


@dataclass(frozen=True, slots=True)
class Rejection:
    message: str
    choice: ReminderChoice | None = None


@dataclass(frozen=True, slots=True)
class _Unmatched:
    message: str
    choice: ReminderChoice | None = None


@dataclass(frozen=True, slots=True)
class Resolution:
    action_id: uuid.UUID
    status: ActionStatus
    message: str


class ActionNotFoundError(LookupError):
    pass


class ActionGateway(Protocol):
    async def propose(self, calls: Sequence[ToolCall], said: str = "") -> Proposal | Rejection: ...

    async def choose(self, choice: ReminderChoice, said: str) -> Proposal | Rejection | None: ...

    async def pending(self) -> uuid.UUID | None: ...

    async def resolve(self, action_id: uuid.UUID, *, confirm: bool) -> Resolution: ...

    async def last_saved(self) -> uuid.UUID | None: ...

    async def undo(self, action_id: uuid.UUID) -> Resolution: ...

    async def open_tasks(self) -> list[str]: ...

    async def upcoming_reminders(self) -> list[str]: ...


def utc_now() -> datetime:
    return datetime.now(UTC)


class ActionService:
    def __init__(
        self,
        sessions: SessionFactory,
        *,
        clock: Callable[[], datetime] = utc_now,
        lifetime: timedelta = PENDING_LIFETIME,
    ) -> None:
        self._sessions = sessions
        self._clock = clock
        self._lifetime = lifetime

    async def propose(
        self, user_id: uuid.UUID, timezone: str, calls: Sequence[ToolCall], said: str = ""
    ) -> Proposal | Rejection:
        now = self._clock().astimezone(ZoneInfo(timezone))
        requested = [item for call in calls for item in _requested(call)]
        tasks: list[Task] = []
        reminders: list[Reminder] = []
        if any(isinstance(item, CompleteTaskArgs | CreateTaskArgs) for item in requested):
            tasks = await self._tasks(user_id)
        if any(isinstance(item, CreateReminderArgs | ReminderRefArgs) for item in requested):
            reminders = await self._waiting_reminders(user_id)
        accepted: list[tuple[ActionKind, dict[str, Any]]] = []
        problems: list[Rejection | _Unmatched] = []
        duplicates: list[str] = []
        for item in requested:
            if isinstance(item, Rejection):
                problems.append(item)
                continue
            payloads = _payloads(item, now, tasks, reminders, said)
            if isinstance(payloads, Rejection | _Unmatched):
                problems.append(payloads)
                continue
            kind = KINDS[type(item)]
            for payload in payloads:
                if (existing := _already_saved(kind, payload, tasks, reminders)) is not None:
                    if existing not in duplicates:
                        duplicates.append(existing)
                elif (kind, payload) not in accepted:
                    accepted.append((kind, payload))
        accepted = accepted[:MAX_BATCH_ITEMS]
        if duplicates:
            problems.insert(0, _Unmatched(_already_listed(duplicates)))
        if not accepted:
            if not problems:
                return Rejection(UNCLEAR_DETAILS)
            return Rejection(problems[0].message, problems[0].choice)
        return await self._store(
            user_id,
            accepted,
            now,
            skipped=sum(isinstance(problem, Rejection) for problem in problems),
            notes=tuple(p.message for p in problems if isinstance(p, _Unmatched)),
        )

    async def choose(
        self, user_id: uuid.UUID, timezone: str, choice: ReminderChoice, said: str
    ) -> Proposal | Rejection | None:
        now = self._clock().astimezone(ZoneInfo(timezone))
        waiting = await self._waiting_reminders(user_id)
        offered = [row for row in waiting if row.id in choice.reminder_ids]
        chosen = picked(said, _local_times(offered, now))
        if not chosen:
            return None
        keep = choice.to is None and wants_to_keep(said, asked_which_to_keep=choice.keep)
        targets = [row for index, row in enumerate(offered) if (index in chosen) != keep]
        if not targets:
            return Rejection(NOTHING_TO_REMOVE)
        if choice.to is None:
            changes = [(ActionKind.CANCEL_REMINDER, _removal(row, now)) for row in targets]
            return await self._store(user_id, changes, now)
        moved = [_moved(_removal(row, now), choice.to, now) for row in targets]
        accepted = [(ActionKind.MOVE_REMINDER, m) for m in moved if not isinstance(m, Rejection)]
        if not accepted:
            return next(m for m in moved if isinstance(m, Rejection))
        return await self._store(user_id, accepted, now)

    async def _store(
        self,
        user_id: uuid.UUID,
        accepted: list[tuple[ActionKind, dict[str, Any]]],
        now: datetime,
        *,
        skipped: int = 0,
        notes: tuple[str, ...] = (),
    ) -> Proposal:
        batch_id = uuid.uuid4()
        async with self._sessions() as session, session.begin():
            await session.execute(
                update(PendingAction)
                .where(
                    PendingAction.user_id == user_id, PendingAction.status == ActionStatus.PENDING
                )
                .values(status=ActionStatus.CANCELLED, resolved_at=now)
            )
            session.add_all(
                PendingAction(
                    id=uuid.uuid4(),
                    user_id=user_id,
                    batch_id=batch_id,
                    kind=kind,
                    payload=payload,
                    status=ActionStatus.PENDING,
                    expires_at=now + self._lifetime,
                )
                for kind, payload in accepted
            )
        items = tuple(
            ProposedItem(kind, describe(kind, payload, now)) for kind, payload in accepted
        )
        return Proposal(action_id=batch_id, items=items, skipped=skipped, notes=notes)

    async def open_tasks(self, user_id: uuid.UUID, timezone: str) -> list[str]:
        today = self._clock().astimezone(ZoneInfo(timezone)).date()
        tasks = await self._tasks(user_id)
        return [task.title for task in tasks if not is_done(task, today)][:MAX_OPEN_TASKS]

    async def upcoming_reminders(self, user_id: uuid.UUID, timezone: str) -> list[str]:
        now = self._clock().astimezone(ZoneInfo(timezone))
        reminders = await self._waiting_reminders(user_id)
        return [
            f"{row.title}, {reminder_time(row.remind_at, row.repeat_days, now)}"
            for row in reminders[:MAX_LISTED_REMINDERS]
        ]

    async def _waiting_reminders(self, user_id: uuid.UUID) -> list[Reminder]:
        async with self._sessions() as session:
            return list(
                await session.scalars(
                    select(Reminder)
                    .where(Reminder.user_id == user_id, Reminder.delivered_at.is_(None))
                    .order_by(Reminder.remind_at, Reminder.id)
                )
            )

    async def _tasks(self, user_id: uuid.UUID) -> list[Task]:
        async with self._sessions() as session:
            return list(
                await session.scalars(
                    select(Task).where(Task.user_id == user_id).order_by(Task.created_at, Task.id)
                )
            )

    async def pending(self, user_id: uuid.UUID) -> uuid.UUID | None:
        async with self._sessions() as session:
            batch_id: uuid.UUID | None = await session.scalar(
                select(PendingAction.batch_id)
                .where(
                    PendingAction.user_id == user_id,
                    PendingAction.status == ActionStatus.PENDING,
                    PendingAction.expires_at > self._clock(),
                )
                .order_by(PendingAction.created_at.desc())
                .limit(1)
            )
        return batch_id

    async def resolve(
        self, user_id: uuid.UUID, action_id: uuid.UUID, *, confirm: bool
    ) -> Resolution:
        now = self._clock()
        async with self._sessions() as session, session.begin():
            batch = await _batch(session, user_id, action_id)
            waiting = [action for action in batch if action.status is ActionStatus.PENDING]
            if not waiting:
                return Resolution(action_id, batch[0].status, ALREADY_HANDLED)

            if not confirm:
                status, message = ActionStatus.CANCELLED, CANCELLED
            elif any(action.expires_at <= now for action in waiting):
                status, message = ActionStatus.EXPIRED, EXPIRED
            else:
                status = ActionStatus.CONFIRMED
                message = _saved_message([action.kind for action in waiting])
                today: date | None = None
                for action in waiting:
                    if action.kind is ActionKind.COMPLETE_TASK:
                        today = today or await user_today(session, user_id, now)
                        await _tick_off(session, action, today)
                        continue
                    if action.kind in REMINDER_CHANGES:
                        await _change_reminder(session, action)
                        continue
                    record = _record(action)
                    session.add(record)
                    action.record_id = record.id
            for action in waiting:
                action.status, action.resolved_at = status, now
        return Resolution(action_id, status, message)

    async def last_saved(self, user_id: uuid.UUID) -> uuid.UUID | None:
        async with self._sessions() as session:
            batch_id: uuid.UUID | None = await session.scalar(
                select(PendingAction.batch_id)
                .where(
                    PendingAction.user_id == user_id,
                    PendingAction.status == ActionStatus.CONFIRMED,
                    PendingAction.resolved_at > self._clock() - UNDO_WINDOW,
                )
                .order_by(PendingAction.resolved_at.desc())
                .limit(1)
            )
        return batch_id

    async def undo(self, user_id: uuid.UUID, action_id: uuid.UUID) -> Resolution:
        now = self._clock()
        async with self._sessions() as session, session.begin():
            batch = await _batch(session, user_id, action_id)
            saved = [
                action
                for action in batch
                if action.status is ActionStatus.CONFIRMED
                and action.resolved_at is not None
                and action.resolved_at > now - UNDO_WINDOW
            ]
            if not saved:
                return Resolution(action_id, batch[0].status, NOTHING_TO_UNDO)
            for action in saved:
                if action.kind is ActionKind.COMPLETE_TASK:
                    await _untick(session, action)
                elif action.kind in REMINDER_CHANGES:
                    await _restore_reminder(session, action)
                else:
                    record_type = RECORD_TYPES[action.kind]
                    await session.execute(
                        delete(record_type).where(
                            record_type.id == action.record_id, record_type.user_id == user_id
                        )
                    )
                action.status, action.resolved_at = ActionStatus.UNDONE, now
        return Resolution(action_id, ActionStatus.UNDONE, UNDONE)


@dataclass(frozen=True, slots=True)
class UserActions:
    service: ActionService
    user_id: uuid.UUID
    timezone: str

    async def propose(self, calls: Sequence[ToolCall], said: str = "") -> Proposal | Rejection:
        return await self.service.propose(self.user_id, self.timezone, calls, said)

    async def choose(self, choice: ReminderChoice, said: str) -> Proposal | Rejection | None:
        return await self.service.choose(self.user_id, self.timezone, choice, said)

    async def pending(self) -> uuid.UUID | None:
        return await self.service.pending(self.user_id)

    async def resolve(self, action_id: uuid.UUID, *, confirm: bool) -> Resolution:
        return await self.service.resolve(self.user_id, action_id, confirm=confirm)

    async def last_saved(self) -> uuid.UUID | None:
        return await self.service.last_saved(self.user_id)

    async def undo(self, action_id: uuid.UUID) -> Resolution:
        return await self.service.undo(self.user_id, action_id)

    async def open_tasks(self) -> list[str]:
        return await self.service.open_tasks(self.user_id, self.timezone)

    async def upcoming_reminders(self) -> list[str]:
        return await self.service.upcoming_reminders(self.user_id, self.timezone)


async def user_today(session: AsyncSession, user_id: uuid.UUID, now: datetime) -> date:
    timezone = await session.scalar(select(User.timezone).where(User.id == user_id))
    return now.astimezone(ZoneInfo(timezone or "UTC")).date()


def _saved_message(kinds: list[ActionKind]) -> str:
    if len(kinds) == 1:
        return SAVED[kinds[0]]
    if all(kind is ActionKind.COMPLETE_TASK for kind in kinds):
        return f"Ticked off all {len(kinds)}."
    if any(kind in REMINDER_CHANGES for kind in kinds):
        return f"Done, all {len(kinds)}."
    return f"Saved all {len(kinds)}."


async def _owned_task(
    session: AsyncSession, user_id: uuid.UUID, task_id: uuid.UUID | None
) -> Task | None:
    if task_id is None:
        return None
    return await session.scalar(
        select(Task).where(Task.id == task_id, Task.user_id == user_id).with_for_update()
    )


async def _tick_off(session: AsyncSession, action: PendingAction, today: date) -> None:
    task = await _owned_task(session, action.user_id, uuid.UUID(action.payload["task_id"]))
    if task is None:
        return
    previous_done_on = task.done_on.isoformat() if task.done_on else None
    action.payload = {
        **action.payload,
        "previous": {"done": task.done, "done_on": previous_done_on},
    }
    if task.repeat_days:
        task.done_on = today
    else:
        task.done = True
    action.record_id = task.id
    await reward_quest(session, task, today)


async def _untick(session: AsyncSession, action: PendingAction) -> None:
    previous = action.payload.get("previous")
    task = await _owned_task(session, action.user_id, action.record_id)
    if task is None or previous is None:
        return
    task.done = previous["done"]
    task.done_on = date.fromisoformat(previous["done_on"]) if previous["done_on"] else None


async def _owned_reminder(session: AsyncSession, action: PendingAction) -> Reminder | None:
    reminder_id = uuid.UUID(action.payload["reminder_id"])
    return await session.scalar(
        select(Reminder)
        .where(Reminder.id == reminder_id, Reminder.user_id == action.user_id)
        .with_for_update()
    )


async def _change_reminder(session: AsyncSession, action: PendingAction) -> None:
    reminder = await _owned_reminder(session, action)
    if reminder is None:
        return
    delivered = reminder.delivered_at.isoformat() if reminder.delivered_at else None
    action.payload = {
        **action.payload,
        "previous": {
            "title": reminder.title,
            "remind_at": reminder.remind_at.isoformat(),
            "repeat_days": reminder.repeat_days,
            "delivered_at": delivered,
        },
    }
    action.record_id = reminder.id
    if action.kind is ActionKind.CANCEL_REMINDER:
        await session.delete(reminder)
        return
    reminder.remind_at = datetime.fromisoformat(action.payload["remind_at"])
    reminder.delivered_at = None


async def _restore_reminder(session: AsyncSession, action: PendingAction) -> None:
    previous = action.payload.get("previous")
    if previous is None:
        return
    reminder = await _owned_reminder(session, action)
    if reminder is None:
        if action.kind is not ActionKind.CANCEL_REMINDER:
            return
        reminder = Reminder(id=action.record_id, user_id=action.user_id)
        session.add(reminder)
    delivered = previous["delivered_at"]
    reminder.title = previous["title"]
    reminder.remind_at = datetime.fromisoformat(previous["remind_at"])
    reminder.repeat_days = previous["repeat_days"]
    reminder.delivered_at = datetime.fromisoformat(delivered) if delivered else None


async def _batch(
    session: AsyncSession, user_id: uuid.UUID, batch_id: uuid.UUID
) -> list[PendingAction]:
    batch = list(
        await session.scalars(
            select(PendingAction)
            .where(PendingAction.batch_id == batch_id, PendingAction.user_id == user_id)
            .order_by(PendingAction.created_at, PendingAction.id)
            .with_for_update()
        )
    )
    if not batch:
        raise ActionNotFoundError(batch_id)
    return batch


def _requested(call: ToolCall) -> list[ItemArgs | Rejection]:
    try:
        requested: list[ItemArgs | Rejection] = [*requested_items(call)]
    except UnknownToolError:
        return [Rejection(UNKNOWN_TOOL)]
    except ValidationError:
        return [Rejection(UNCLEAR_DETAILS)]
    return requested or [Rejection(UNCLEAR_DETAILS)]


def _already_saved(
    kind: ActionKind, payload: dict[str, Any], tasks: list[Task], reminders: list[Reminder]
) -> str | None:
    title = normalised(payload.get("title", ""))
    saved: list[Task] | list[Reminder] = []
    if kind is ActionKind.TASK:
        saved = [
            task
            for task in tasks
            if normalised(task.title) == title and (task.repeat_days or not task.done)
        ]
    elif kind is ActionKind.REMINDER:
        remind_at = datetime.fromisoformat(payload["remind_at"])
        saved = [
            reminder
            for reminder in reminders
            if normalised(reminder.title) == title and reminder.remind_at == remind_at
        ]
    return saved[0].title if saved else None


def _already_listed(titles: list[str]) -> str:
    verb = "is" if len(titles) == 1 else "are"
    return ALREADY_LISTED.format(titles=spoken_list(titles), verb=verb)


def _completion(title: str, tasks: list[Task], today: date) -> dict[str, Any] | _Unmatched:
    found = matching(title, [task for task in tasks if not is_done(task, today)])
    if len(found) == 1:
        [task] = found
        return {"task_id": str(task.id), "title": task.title, "repeating": bool(task.repeat_days)}
    if found:
        options = spoken_list([task.title for task in found[:3]], last="or")
        return _Unmatched(WHICH_TASK.format(title=title, options=options))
    finished = matching(title, [task for task in tasks if is_done(task, today)])
    if finished:
        return _Unmatched(ALREADY_DONE.format(title=finished[0].title))
    return _Unmatched(NO_SUCH_TASK.format(title=title))


def _local_times(reminders: list[Reminder], now: datetime) -> list[datetime]:
    return [row.remind_at.astimezone(now.tzinfo) for row in reminders]


def _which(found: list[Reminder], now: datetime, to: str | None, keep: bool) -> _Unmatched:
    times = [reminder_time(row.remind_at, row.repeat_days, now) for row in found[:3]]
    question = WHICH_TO_KEEP if keep else WHICH_REMINDER
    return _Unmatched(
        question.format(title=found[0].title, options=spoken_list(times, last="or")),
        ReminderChoice(tuple(row.id for row in found), to, keep),
    )


def _referenced(
    ref: ReminderRefArgs, reminders: list[Reminder], now: datetime, said: str, to: str | None
) -> list[Reminder] | _Unmatched:
    wanted = normalised(ref.title)
    titled = [row for row in reminders if normalised(row.title) == wanted] or [
        row for row in reminders if wanted and f" {wanted} " in f" {normalised(row.title)} "
    ]
    unknown = _Unmatched(NO_SUCH_REMINDER.format(title=ref.title))
    if not titled:
        return unknown
    if to is None and len(titled) > 1 and wants_to_keep(said):
        kept = picked(said, _local_times(titled, now))
        if not kept:
            return _which(titled, now, to, keep=True)
        others = [row for index, row in enumerate(titled) if index not in kept]
        return others or _Unmatched(NOTHING_TO_REMOVE)
    found = titled
    if ref.at is not None:
        found = [titled[index] for index in picked(ref.at, _local_times(titled, now))]
    if not found:
        return unknown
    if len({row.remind_at for row in found}) == 1:
        return found[:1]
    chosen = picked(said, _local_times(found, now))
    return [found[index] for index in chosen] if chosen else _which(found, now, to, keep=False)


def _removal(reminder: Reminder, now: datetime) -> dict[str, Any]:
    return {
        "reminder_id": str(reminder.id),
        "title": reminder.title,
        "remind_at": reminder.remind_at.astimezone(now.tzinfo).isoformat(),
        "repeat_days": reminder.repeat_days,
    }


def _moved(payload: dict[str, Any], to: str, now: datetime) -> dict[str, Any] | Rejection:
    old = datetime.fromisoformat(payload["remind_at"])
    moment = parse_new_time(to, old, now)
    if moment is None:
        return Rejection(UNCLEAR_REMINDER_TIME)
    if payload["repeat_days"]:
        days = [Weekday(day) for day in payload["repeat_days"]]
        moment = next_occurrence(days, moment.time(), now)
    elif moment <= now:
        return Rejection(TIME_IN_THE_PAST)
    return {**payload, "from": payload["remind_at"], "remind_at": moment.isoformat()}


def _payloads(
    args: BaseModel, now: datetime, tasks: list[Task], reminders: list[Reminder], said: str
) -> list[dict[str, Any]] | Rejection | _Unmatched:
    if not isinstance(args, ReminderRefArgs):
        payload = _payload(args, now, tasks)
        return payload if isinstance(payload, Rejection | _Unmatched) else [payload]
    to = args.to if isinstance(args, MoveReminderArgs) else None
    found = _referenced(args, reminders, now, said, to)
    if isinstance(found, _Unmatched):
        return found
    if to is None:
        return [_removal(row, now) for row in found]
    moved = _moved(_removal(found[0], now), to, now)
    return moved if isinstance(moved, Rejection) else [moved]


def _future_time(phrase: str, now: datetime, unclear: str) -> datetime | Rejection:
    moment = parse_when(phrase, now)
    if moment is None:
        return Rejection(unclear)
    if moment <= now:
        return Rejection(TIME_IN_THE_PAST)
    return moment


def _time_of_day(phrase: str, now: datetime) -> time | Rejection:
    moment = parse_when(phrase, now)
    return Rejection(UNCLEAR_TIME_OF_DAY) if moment is None else moment.time()


def _days(repeat: list[Weekday]) -> list[str]:
    return [day.value for day in in_week_order(repeat)]


def _payload(
    args: BaseModel, now: datetime, tasks: list[Task]
) -> dict[str, Any] | Rejection | _Unmatched:
    match args:
        case CreateReminderArgs(repeat=list() as repeat):
            at = _time_of_day(args.when, now)
            if isinstance(at, Rejection):
                return at
            first = next_occurrence(repeat, at, now)
            return {
                "title": args.title,
                "remind_at": first.isoformat(),
                "repeat_days": _days(repeat),
            }
        case CreateReminderArgs():
            remind_at = _future_time(args.when, now, UNCLEAR_REMINDER_TIME)
            if isinstance(remind_at, Rejection):
                return remind_at
            return {"title": args.title, "remind_at": remind_at.isoformat()}
        case CreateTaskArgs(repeat=list() as repeat):
            payload: dict[str, Any] = {
                "title": args.title,
                "due_at": None,
                "repeat_days": _days(repeat),
                "time_of_day": None,
            }
            if args.at is not None:
                at = _time_of_day(args.at, now)
                if isinstance(at, Rejection):
                    return at
                payload["time_of_day"] = at.isoformat(timespec="minutes")
            return payload
        case CreateTaskArgs():
            if args.due is None:
                return {"title": args.title, "due_at": None}
            due_at = _future_time(args.due, now, UNCLEAR_DUE_DATE)
            if isinstance(due_at, Rejection):
                return due_at
            return {"title": args.title, "due_at": due_at.isoformat()}
        case CreateWeeklyPlanArgs():
            week_order = list(Weekday)
            days = sorted(args.days, key=lambda d: week_order.index(d.day))
            return {"name": args.name, "sessions": [d.model_dump(mode="json") for d in days]}
        case CompleteTaskArgs():
            return _completion(args.title, tasks, now.date())
    raise TypeError(f"unsupported arguments: {type(args).__name__}")


def _record(action: PendingAction) -> Record:
    payload = action.payload
    match action.kind:
        case ActionKind.REMINDER:
            return Reminder(
                id=uuid.uuid4(),
                user_id=action.user_id,
                title=payload["title"],
                remind_at=datetime.fromisoformat(payload["remind_at"]),
                repeat_days=payload.get("repeat_days"),
            )
        case ActionKind.TASK:
            due_at = payload["due_at"]
            at = payload.get("time_of_day")
            return Task(
                id=uuid.uuid4(),
                user_id=action.user_id,
                title=payload["title"],
                due_at=datetime.fromisoformat(due_at) if due_at else None,
                repeat_days=payload.get("repeat_days"),
                time_of_day=time.fromisoformat(at) if at else None,
            )
        case ActionKind.WEEKLY_PLAN:
            return WeeklyPlan(
                id=uuid.uuid4(),
                user_id=action.user_id,
                name=payload["name"],
                sessions=payload["sessions"],
            )
        case ActionKind.COMPLETE_TASK | ActionKind.CANCEL_REMINDER | ActionKind.MOVE_REMINDER:
            raise ValueError("this action changes an existing record")
