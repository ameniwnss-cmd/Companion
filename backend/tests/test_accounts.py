from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from starlette.websockets import WebSocketDisconnect

from companion.accounts.service import (
    LOCK_WINDOW,
    MAX_FAILURES,
    SESSION_LIFETIME,
    AccountsService,
    TooManyAttemptsError,
    WrongPasswordError,
    password_problem,
)
from companion.api.session import SESSION_COOKIE
from companion.api.ws import SIGNED_OUT
from companion.config import Settings
from companion.db.models import AuthSession, Task, User
from companion.db.session import SessionFactory
from companion.embeddings import FakeEmbedder
from companion.llm.fake import FakeLLM
from companion.main import create_app
from companion.users import get_or_create_user

PASSWORD = "orbit-lamp-42"  # noqa: S105  # a made-up test password
ADA = {"email": "Ada@Example.com ", "password": PASSWORD, "name": "Ada"}
BOB = {"email": "bob@example.com", "password": PASSWORD, "name": "Bob"}
ORIGIN = "http://localhost:4200"
NOW = datetime(2037, 11, 18, 10, 0, tzinfo=UTC)


@pytest.fixture
def client(settings: Settings, sessions: SessionFactory) -> Iterator[TestClient]:
    app = create_app(settings, llm=FakeLLM(), embedder=FakeEmbedder())
    with TestClient(app) as client:
        yield client


def register(client: TestClient, who: dict[str, str] = ADA) -> None:
    assert client.post("/api/auth/register", json=who).status_code == 201


def test_signing_up_signs_you_in_with_a_cookie_scripts_cannot_read(client: TestClient) -> None:
    response = client.post("/api/auth/register", json=ADA)

    assert response.status_code == 201
    assert response.json()["email"] == "ada@example.com"
    assert "password" not in response.text
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "samesite=lax" in cookie
    assert client.get("/api/auth/me").json()["name"] == "Ada"


async def test_neither_the_password_nor_the_session_token_is_stored(
    client: TestClient, sessions: SessionFactory
) -> None:
    register(client)
    token = client.cookies[SESSION_COOKIE]

    async with sessions() as session:
        user = await session.scalar(select(User))
        stored = await session.scalar(select(AuthSession))

    assert user is not None
    assert stored is not None
    assert user.password_hash is not None
    assert user.password_hash.startswith("$argon2id$")
    assert PASSWORD not in user.password_hash
    assert stored.token_hash != token


def test_an_email_can_only_be_used_once(client: TestClient) -> None:
    register(client)

    assert client.post("/api/auth/register", json=ADA).status_code == 409


@pytest.mark.parametrize(
    "changes",
    [
        {"email": "not-an-email"},
        {"name": "  "},
        {"password": "short1"},
        {"password": "lettersonly"},
        {"password": "1234567890"},
        {"password": "x1" * 65},
        {"admin": "true"},
    ],
)
def test_bad_sign_ups_are_rejected(client: TestClient, changes: dict[str, str]) -> None:
    assert client.post("/api/auth/register", json={**ADA, **changes}).status_code == 422


def test_the_password_cannot_be_the_email() -> None:
    assert password_problem("Ada1@example.com", "ada1@example.com") is not None


def test_signing_out_and_back_in(client: TestClient) -> None:
    register(client)
    token = client.cookies[SESSION_COOKIE]

    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set(SESSION_COOKIE, token)
    assert client.get("/api/auth/me").status_code == 401

    wrong = client.post("/api/auth/login", json={"email": ADA["email"], "password": "nope1234"})
    unknown = client.post("/api/auth/login", json={"email": BOB["email"], "password": PASSWORD})
    assert (wrong.status_code, wrong.json()) == (unknown.status_code, unknown.json())

    right = client.post("/api/auth/login", json={"email": ADA["email"], "password": PASSWORD})
    assert right.status_code == 200


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/auth/me"),
        ("GET", "/api/tasks"),
        ("POST", "/api/tasks"),
        ("GET", "/api/reminders"),
        ("GET", "/api/weekly-plans"),
        ("GET", "/api/memories"),
        ("DELETE", "/api/memories"),
        ("GET", "/api/sparks"),
        ("PUT", "/api/account"),
        ("POST", "/api/account/delete"),
    ],
)
def test_everything_private_needs_a_session(client: TestClient, method: str, path: str) -> None:
    assert client.request(method, path).status_code == 401
    client.cookies.set(SESSION_COOKIE, "forged")
    assert client.request(method, path).status_code == 401


def test_the_voice_socket_needs_a_session(client: TestClient) -> None:
    with pytest.raises(WebSocketDisconnect) as closed, client.websocket_connect("/api/ws"):
        pass

    assert closed.value.code == SIGNED_OUT


def test_the_voice_socket_closes_once_you_sign_out(client: TestClient) -> None:
    register(client)

    with client.websocket_connect("/api/ws", headers={"origin": ORIGIN}) as ws:
        client.post("/api/auth/logout")
        ws.send_text('{"type": "user_message", "text": "hello"}')
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_text()

    assert closed.value.code == SIGNED_OUT


def test_other_sites_cannot_use_your_session(client: TestClient) -> None:
    register(client)
    foreign = {"origin": "http://evil.example"}

    assert client.post("/api/auth/logout", headers=foreign).status_code == 403
    with (
        pytest.raises(WebSocketDisconnect),
        client.websocket_connect("/api/ws", headers=foreign),
    ):
        pass
    assert client.get("/api/auth/me").status_code == 200
    assert client.post("/api/auth/logout", headers={"origin": ORIGIN}).status_code == 204


def test_one_user_cannot_reach_anothers_data(client: TestClient) -> None:
    register(client)
    task = client.post("/api/tasks", json={"title": "secret"}).json()
    client.patch(f"/api/tasks/{task['id']}", json={"done": True})
    client.cookies.clear()
    register(client, BOB)

    assert client.get("/api/tasks").json() == []
    assert client.get("/api/sparks").json()["balance"] == 0
    assert client.patch(f"/api/tasks/{task['id']}", json={"done": False}).status_code == 404
    assert client.put(f"/api/tasks/{task['id']}", json={"title": "x"}).status_code == 404
    assert client.delete(f"/api/tasks/{task['id']}").status_code == 404


def test_changing_details_needs_the_password_only_for_a_new_email(client: TestClient) -> None:
    register(client)
    renamed = {"name": "Countess", "email": "ada@example.com"}
    moved = {"name": "Countess", "email": "countess@example.com"}

    assert client.put("/api/account", json=renamed).json()["name"] == "Countess"
    assert client.put("/api/account", json=moved).status_code == 403
    changed = client.put("/api/account", json={**moved, "password": PASSWORD})
    assert changed.json()["email"] == "countess@example.com"


def test_changing_the_password_signs_other_devices_out(client: TestClient) -> None:
    register(client)
    elsewhere = client.cookies[SESSION_COOKIE]

    wrong = client.put("/api/account/password", json={"current": "nope1234", "new": "fresh-pass-9"})
    assert wrong.status_code == 403
    changed = client.put("/api/account/password", json={"current": PASSWORD, "new": "fresh-pass-9"})
    assert changed.status_code == 204
    assert client.get("/api/auth/me").status_code == 200

    client.cookies.clear()
    client.cookies.set(SESSION_COOKIE, elsewhere)
    assert client.get("/api/auth/me").status_code == 401


async def test_deleting_the_account_removes_its_data(
    client: TestClient, sessions: SessionFactory
) -> None:
    register(client)
    client.post("/api/tasks", json={"title": "stretch"})

    assert client.post("/api/account/delete", json={"password": "nope1234"}).status_code == 403
    assert client.post("/api/account/delete", json={"password": PASSWORD}).status_code == 204

    assert client.get("/api/auth/me").status_code == 401
    async with sessions() as session:
        assert list(await session.scalars(select(User))) == []
        assert list(await session.scalars(select(Task))) == []


async def test_repeated_wrong_passwords_lock_the_email_for_a_while(
    sessions: SessionFactory,
) -> None:
    clock = [NOW]
    accounts = AccountsService(sessions, clock=lambda: clock[0])
    await accounts.register("ada@example.com", PASSWORD, "Ada", "UTC")

    for _ in range(MAX_FAILURES):
        with pytest.raises(WrongPasswordError):
            await accounts.log_in("ada@example.com", "nope1234", None)
    with pytest.raises(TooManyAttemptsError):
        await accounts.log_in("ada@example.com", PASSWORD, None)

    clock[0] = NOW + LOCK_WINDOW + timedelta(seconds=1)
    assert (await accounts.log_in("ada@example.com", PASSWORD, None)).token


async def test_sessions_expire(sessions: SessionFactory) -> None:
    clock = [NOW]
    accounts = AccountsService(sessions, clock=lambda: clock[0])
    signed = await accounts.register("ada@example.com", PASSWORD, "Ada", "UTC")

    clock[0] = NOW + SESSION_LIFETIME + timedelta(seconds=1)

    assert await accounts.account_for(signed.token) is None


async def test_data_from_before_accounts_can_be_claimed_once(sessions: SessionFactory) -> None:
    dev = await get_or_create_user(sessions, "dev@companion.local", None)
    accounts = AccountsService(sessions)

    assert await accounts.claim("dev@companion.local", "ada@example.com", PASSWORD, "Ada")
    assert not await accounts.claim("dev@companion.local", "eve@example.com", PASSWORD, "Eve")
    assert (await accounts.log_in("ada@example.com", PASSWORD, None)).account.id == dev.id
