import uuid
from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response, status

from companion.accounts.service import SESSION_LIFETIME, Account, AccountsService
from companion.config import Environment, Settings

SESSION_COOKIE = "companion_session"


def accounts_service(request: Request) -> AccountsService:
    service: AccountsService = request.app.state.accounts
    return service


Accounts = Annotated[AccountsService, Depends(accounts_service)]


async def current_account(request: Request, accounts: Accounts) -> Account:
    account = await accounts.account_for(request.cookies.get(SESSION_COOKIE))
    if account is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign in first")
    return account


CurrentAccount = Annotated[Account, Depends(current_account)]


def current_user_id(account: CurrentAccount) -> uuid.UUID:
    return account.id


UserId = Annotated[uuid.UUID, Depends(current_user_id)]


def set_session_cookie(response: Response, settings: Settings, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=int(SESSION_LIFETIME.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=settings.environment is Environment.PRODUCTION,
    )
