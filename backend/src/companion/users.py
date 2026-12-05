import uuid
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select, update

from companion.db.models import User
from companion.db.session import SessionFactory

DEFAULT_TIMEZONE = "UTC"
QUIET_GRACE = timedelta(minutes=5)


def valid_timezone(name: str | None) -> str | None:
    if not name:
        return None
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return None
    return name


async def update_timezone(sessions: SessionFactory, user_id: uuid.UUID, timezone: str) -> None:
    async with sessions() as session, session.begin():
        await session.execute(update(User).where(User.id == user_id).values(timezone=timezone))


async def get_or_create_user(sessions: SessionFactory, email: str, timezone: str | None) -> User:
    async with sessions() as session, session.begin():
        user = await session.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(email=email, timezone=timezone or DEFAULT_TIMEZONE)
            session.add(user)
        elif timezone and user.timezone != timezone:
            user.timezone = timezone
    return user


@dataclass(frozen=True, slots=True)
class QuietHours:
    start: time | None = None
    end: time | None = None

    def covers(self, moment: time) -> bool:
        if self.start is None or self.end is None:
            return False
        if self.start < self.end:
            return self.start <= moment < self.end
        return moment >= self.start or moment < self.end

    def silences(self, set_for: datetime, now: datetime) -> bool:
        just_due = now - set_for <= QUIET_GRACE
        return self.covers(now.time()) or (just_due and self.covers(set_for.time()))


async def quiet_hours(sessions: SessionFactory, user_id: uuid.UUID) -> QuietHours:
    async with sessions() as session:
        user = (await session.scalars(select(User).where(User.id == user_id))).one()
        return QuietHours(user.quiet_from, user.quiet_until)


async def set_quiet_hours(sessions: SessionFactory, user_id: uuid.UUID, hours: QuietHours) -> None:
    async with sessions() as session, session.begin():
        await session.execute(
            update(User)
            .where(User.id == user_id)
            .values(quiet_from=hours.start, quiet_until=hours.end)
        )
