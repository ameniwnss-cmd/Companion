import asyncio
import contextlib
import json
import logging
from collections.abc import Callable
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select

from companion.actions.repeat import next_occurrence
from companion.actions.service import utc_now
from companion.actions.tools import Weekday
from companion.db.models import Interruption, Reminder, User
from companion.db.session import SessionFactory
from companion.realtime.hub import ConnectionHub
from companion.users import QuietHours

logger = logging.getLogger(__name__)

BATCH_SIZE = 50


def reminder_event(reminder: Reminder, *, quiet: bool = False) -> str:
    return json.dumps(
        {
            "type": "reminder_due",
            "id": str(reminder.id),
            "title": reminder.title,
            "text": f"Hey, reminder: {reminder.title}.",
            "quiet": quiet,
        }
    )


class ReminderDispatcher:
    def __init__(
        self,
        sessions: SessionFactory,
        hub: ConnectionHub,
        *,
        clock: Callable[[], datetime] = utc_now,
    ) -> None:
        self._sessions = sessions
        self._hub = hub
        self._clock = clock

    async def dispatch_due(self) -> int:
        online = self._hub.connected_users() - self._hub.playing_users()
        if not online:
            return 0
        now = self._clock()
        delivered = 0
        delayed = select(Interruption.item_id).where(
            Interruption.settled.is_(False), Interruption.wake_at > now
        )
        async with self._sessions() as session, session.begin():
            due = await session.execute(
                select(Reminder, User)
                .join(User, User.id == Reminder.user_id)
                .where(
                    Reminder.remind_at <= now,
                    Reminder.delivered_at.is_(None),
                    Reminder.user_id.in_(online),
                    Reminder.id.not_in(delayed),
                )
                .order_by(Reminder.remind_at)
                .limit(BATCH_SIZE)
                .with_for_update(of=Reminder, skip_locked=True)
            )
            for reminder, user in due.tuples():
                zone = ZoneInfo(user.timezone)
                quiet = QuietHours(user.quiet_from, user.quiet_until).silences(
                    reminder.remind_at.astimezone(zone), now.astimezone(zone)
                )
                event = reminder_event(reminder, quiet=quiet)
                if not await self._hub.send(reminder.user_id, event):
                    continue
                delivered += 1
                close_reminder(reminder, now, user.timezone)
        return delivered

    async def run(self, stop: asyncio.Event, interval_seconds: float) -> None:
        while not stop.is_set():
            try:
                await self.dispatch_due()
            except Exception:
                logger.exception("Reminder dispatch failed; retrying on the next tick")
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(stop.wait(), timeout=interval_seconds)


def close_reminder(reminder: Reminder, now: datetime, timezone: str) -> None:
    if not reminder.repeat_days:
        reminder.delivered_at = now
        return
    zone = ZoneInfo(timezone)
    days = [Weekday(day) for day in reminder.repeat_days]
    at = reminder.remind_at.astimezone(zone).time()
    reminder.remind_at = next_occurrence(days, at, now.astimezone(zone))
