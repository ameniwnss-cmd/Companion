import asyncio
import hashlib
import secrets
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from companion.actions.service import utc_now
from companion.db.models import AuthSession, User
from companion.db.session import SessionFactory

SESSION_LIFETIME = timedelta(days=14)
MAX_FAILURES = 5
LOCK_WINDOW = timedelta(minutes=15)

_hasher = PasswordHasher()
_UNUSABLE_HASH = _hasher.hash(secrets.token_urlsafe(32))


class AccountError(Exception):
    pass


class EmailTakenError(AccountError):
    pass


class WrongPasswordError(AccountError):
    pass


class TooManyAttemptsError(AccountError):
    pass


class WeakPasswordError(AccountError):
    pass


@dataclass(frozen=True, slots=True)
class Account:
    id: uuid.UUID
    email: str
    name: str
    timezone: str


@dataclass(frozen=True, slots=True)
class SignedIn:
    account: Account
    token: str


def normalise_email(email: str) -> str:
    return email.strip().lower()


def password_problem(password: str, email: str) -> str | None:
    if not 8 <= len(password) <= 128:
        return "Use between 8 and 128 characters."
    if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        return "Use at least one letter and one number."
    if password.lower() == normalise_email(email):
        return "Your password can't be your email."
    return None


def _account(user: User) -> Account:
    return Account(user.id, user.email, user.name or "", user.timezone)


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def _hash(password: str, email: str) -> str:
    if problem := password_problem(password, email):
        raise WeakPasswordError(problem)
    return await asyncio.to_thread(_hasher.hash, password)


async def _matches(stored: str | None, password: str) -> bool:
    try:
        await asyncio.to_thread(_hasher.verify, stored or _UNUSABLE_HASH, password)
    except VerificationError:
        return False
    return stored is not None


class AccountsService:
    def __init__(
        self, sessions: SessionFactory, *, clock: Callable[[], datetime] = utc_now
    ) -> None:
        self._sessions = sessions
        self._clock = clock
        self._failures: dict[str, list[datetime]] = {}

    async def register(self, email: str, password: str, name: str, timezone: str) -> SignedIn:
        email = normalise_email(email)
        password_hash = await _hash(password, email)
        try:
            async with self._sessions() as session, session.begin():
                user = User(email=email, name=name, timezone=timezone, password_hash=password_hash)
                session.add(user)
                await session.flush()
                token = await self._open_session(session, user.id)
        except IntegrityError as exc:
            raise EmailTakenError from exc
        return SignedIn(_account(user), token)

    async def log_in(self, email: str, password: str, timezone: str | None) -> SignedIn:
        email = normalise_email(email)
        async with self._sessions() as session, session.begin():
            user = await session.scalar(select(User).where(User.email == email))
            await self._check(email, user.password_hash if user else None, password)
            assert user is not None  # noqa: S101  # _check rejects a missing user
            if timezone:
                user.timezone = timezone
            token = await self._open_session(session, user.id)
        return SignedIn(_account(user), token)

    async def open_session(self, user_id: uuid.UUID) -> str:
        async with self._sessions() as session, session.begin():
            return await self._open_session(session, user_id)

    async def account_for(self, token: str | None) -> Account | None:
        if not token:
            return None
        async with self._sessions() as session:
            user = await session.scalar(
                select(User)
                .join(AuthSession, AuthSession.user_id == User.id)
                .where(
                    AuthSession.token_hash == _digest(token),
                    AuthSession.expires_at > self._clock(),
                )
            )
        return _account(user) if user else None

    async def log_out(self, token: str) -> None:
        async with self._sessions() as session, session.begin():
            await session.execute(
                delete(AuthSession).where(AuthSession.token_hash == _digest(token))
            )

    async def update_details(
        self, user_id: uuid.UUID, name: str, email: str, password: str | None
    ) -> Account:
        email = normalise_email(email)
        try:
            async with self._sessions() as session, session.begin():
                user = await session.get_one(User, user_id)
                if email != user.email:
                    await self._check(user.email, user.password_hash, password or "")
                    user.email = email
                user.name = name
        except IntegrityError as exc:
            raise EmailTakenError from exc
        return _account(user)

    async def change_password(self, user_id: uuid.UUID, current: str, new: str) -> str:
        async with self._sessions() as session, session.begin():
            user = await session.get_one(User, user_id)
            await self._check(user.email, user.password_hash, current)
            user.password_hash = await _hash(new, user.email)
            await session.execute(delete(AuthSession).where(AuthSession.user_id == user_id))
            return await self._open_session(session, user_id)

    async def delete_account(self, user_id: uuid.UUID, password: str) -> None:
        async with self._sessions() as session, session.begin():
            user = await session.get_one(User, user_id)
            await self._check(user.email, user.password_hash, password)
            await session.execute(delete(User).where(User.id == user_id))

    async def claim(self, old_email: str, email: str, password: str, name: str) -> bool:
        email = normalise_email(email)
        password_hash = await _hash(password, email)
        try:
            async with self._sessions() as session, session.begin():
                user = await session.scalar(
                    select(User).where(User.email == old_email, User.password_hash.is_(None))
                )
                if user is None:
                    return False
                user.email, user.name, user.password_hash = email, name, password_hash
        except IntegrityError as exc:
            raise EmailTakenError from exc
        return True

    async def _check(self, email: str, stored: str | None, password: str) -> None:
        now = self._clock()
        recent = [at for at in self._failures.get(email, []) if at > now - LOCK_WINDOW]
        if len(recent) >= MAX_FAILURES:
            raise TooManyAttemptsError
        if not await _matches(stored, password):
            self._failures[email] = [*recent, now]
            raise WrongPasswordError
        self._failures.pop(email, None)

    async def _open_session(self, session: AsyncSession, user_id: uuid.UUID) -> str:
        now = self._clock()
        await session.execute(delete(AuthSession).where(AuthSession.expires_at <= now))
        token = secrets.token_urlsafe(32)
        session.add(
            AuthSession(
                user_id=user_id, token_hash=_digest(token), expires_at=now + SESSION_LIFETIME
            )
        )
        return token
