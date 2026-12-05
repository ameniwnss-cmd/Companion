import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import time
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from companion.accounts.service import (
    Account,
    EmailTakenError,
    TooManyAttemptsError,
    WeakPasswordError,
    WrongPasswordError,
)
from companion.api.session import (
    SESSION_COOKIE,
    Accounts,
    CurrentAccount,
    UserId,
    set_session_cookie,
)
from companion.users import (
    DEFAULT_TIMEZONE,
    QuietHours,
    quiet_hours,
    set_quiet_hours,
    valid_timezone,
)

router = APIRouter(prefix="/api", tags=["accounts"])

Email = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=320, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"),
]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Password = Annotated[str, Field(min_length=1, max_length=128)]


class _Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Registration(_Body):
    email: Email
    password: Password
    name: Name
    timezone: str | None = None


class Credentials(_Body):
    email: Email
    password: Password
    timezone: str | None = None


class Details(_Body):
    email: Email
    name: Name
    password: Password | None = None


class PasswordChange(_Body):
    current: Password
    new: Password


class Confirmation(_Body):
    password: Password


class QuietHoursBody(_Body):
    start: time | None = None
    end: time | None = None

    @model_validator(mode="after")
    def both_or_neither(self) -> "QuietHoursBody":
        if (self.start is None) != (self.end is None):
            raise ValueError("quiet hours need a start and an end")
        if self.start is not None and self.start == self.end:
            raise ValueError("quiet hours cannot start and end at the same time")
        return self


class AccountOut(BaseModel):
    id: uuid.UUID
    email: str
    name: str

    @classmethod
    def of(cls, account: Account) -> "AccountOut":
        return cls(id=account.id, email=account.email, name=account.name)


@contextmanager
def _explained() -> Iterator[None]:
    try:
        yield
    except EmailTakenError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "That email already has an account.") from exc
    except WrongPasswordError as exc:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Wrong email or password.") from exc
    except TooManyAttemptsError as exc:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "Too many attempts. Try again in a few minutes."
        ) from exc
    except WeakPasswordError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
async def register(
    body: Registration, accounts: Accounts, request: Request, response: Response
) -> AccountOut:
    timezone = valid_timezone(body.timezone) or DEFAULT_TIMEZONE
    with _explained():
        signed = await accounts.register(body.email, body.password, body.name, timezone)
    set_session_cookie(response, request.app.state.settings, signed.token)
    return AccountOut.of(signed.account)


@router.post("/auth/login")
async def log_in(
    body: Credentials, accounts: Accounts, request: Request, response: Response
) -> AccountOut:
    with _explained():
        signed = await accounts.log_in(body.email, body.password, valid_timezone(body.timezone))
    set_session_cookie(response, request.app.state.settings, signed.token)
    return AccountOut.of(signed.account)


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
async def log_out(accounts: Accounts, request: Request, response: Response) -> None:
    if token := request.cookies.get(SESSION_COOKIE):
        await accounts.log_out(token)
    response.delete_cookie(SESSION_COOKIE)


@router.get("/auth/me")
async def me(account: CurrentAccount) -> AccountOut:
    return AccountOut.of(account)


@router.put("/account")
async def update_details(body: Details, accounts: Accounts, account: CurrentAccount) -> AccountOut:
    with _explained():
        updated = await accounts.update_details(account.id, body.name, body.email, body.password)
    return AccountOut.of(updated)


@router.put("/account/password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    body: PasswordChange,
    accounts: Accounts,
    account: CurrentAccount,
    request: Request,
    response: Response,
) -> None:
    with _explained():
        token = await accounts.change_password(account.id, body.current, body.new)
    set_session_cookie(response, request.app.state.settings, token)


@router.get("/account/quiet-hours")
async def read_quiet_hours(request: Request, user_id: UserId) -> QuietHoursBody:
    hours = await quiet_hours(request.app.state.sessions, user_id)
    return QuietHoursBody(start=hours.start, end=hours.end)


@router.put("/account/quiet-hours")
async def update_quiet_hours(
    body: QuietHoursBody, request: Request, user_id: UserId
) -> QuietHoursBody:
    await set_quiet_hours(request.app.state.sessions, user_id, QuietHours(body.start, body.end))
    return body


@router.post("/account/delete", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(
    body: Confirmation, accounts: Accounts, account: CurrentAccount, response: Response
) -> None:
    with _explained():
        await accounts.delete_account(account.id, body.password)
    response.delete_cookie(SESSION_COOKIE)
