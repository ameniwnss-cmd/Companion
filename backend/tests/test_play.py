from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from companion.config import Settings
from companion.db.models import User
from companion.db.session import SessionFactory
from companion.llm.fake import FakeLLM
from companion.main import create_app
from companion.plans.service import PlansService, QuestDetails
from companion.play.service import (
    LevelLockedError,
    LevelResult,
    NotEnoughSparksError,
    PlayService,
    UnknownLevelError,
)
from companion.sparks.service import DAILY_CAP, SparksService
from companion.users import get_or_create_user
from tests.conftest import sign_in

NOW = datetime(2037, 11, 18, 10, 0, tzinfo=UTC)
CLEARED = LevelResult(time_ms=40_000, stars=2, score=900, golden=False)


@pytest.fixture
def play(sessions: SessionFactory) -> PlayService:
    return PlayService(sessions, clock=lambda: NOW)


@pytest.fixture
def sparks(sessions: SessionFactory) -> SparksService:
    return SparksService(sessions, clock=lambda: NOW)


async def earn(sessions: SessionFactory, user: User, quests: int) -> None:
    plans = PlansService(sessions, clock=lambda: NOW)
    for number in range(quests):
        task = await plans.add_task(user.id, QuestDetails(f"quest {number}"))
        await plans.set_task_done(user.id, task.id, True)


async def test_only_the_first_level_starts_open(play: PlayService, user: User) -> None:
    levels = await play.levels(user.id)

    assert [(s.level, s.cost, s.unlocked) for s in levels] == [
        (1, 0, True),
        (2, 4, False),
        (3, 6, False),
        (4, 8, False),
        (5, 10, False),
    ]


async def test_unlocking_spends_sparks_once(
    sessions: SessionFactory, play: PlayService, sparks: SparksService, user: User
) -> None:
    await earn(sessions, user, 3)

    await play.unlock(user.id, 2)
    levels = await play.unlock(user.id, 2)

    assert levels[1].unlocked
    summary = await sparks.summary(user.id)
    assert (summary.balance, summary.earned_today) == (2, 6)


async def test_spending_does_not_make_room_under_the_daily_cap(
    sessions: SessionFactory, play: PlayService, sparks: SparksService, user: User
) -> None:
    await earn(sessions, user, 5)
    await play.unlock(user.id, 2)

    await earn(sessions, user, 1)

    summary = await sparks.summary(user.id)
    assert (summary.balance, summary.earned_today) == (DAILY_CAP - 4, DAILY_CAP)


async def test_a_level_cannot_be_unlocked_without_enough_sparks(
    sessions: SessionFactory, play: PlayService, sparks: SparksService, user: User
) -> None:
    await earn(sessions, user, 1)

    with pytest.raises(NotEnoughSparksError):
        await play.unlock(user.id, 2)

    assert (await sparks.summary(user.id)).balance == 2


async def test_levels_are_unlocked_in_order(
    sessions: SessionFactory, play: PlayService, user: User
) -> None:
    await earn(sessions, user, 5)

    with pytest.raises(LevelLockedError):
        await play.unlock(user.id, 3)
    for level in (0, 6):
        with pytest.raises(UnknownLevelError):
            await play.unlock(user.id, level)


async def test_finishing_keeps_the_best_of_each_run_and_unlocks_nothing(
    play: PlayService, user: User
) -> None:
    await play.finish(user.id, 1, CLEARED)
    best = await play.finish(user.id, 1, LevelResult(50_000, 3, 500, True))

    assert (best.best_time_ms, best.best_stars, best.best_score, best.golden) == (
        40_000,
        3,
        900,
        True,
    )
    assert not (await play.levels(user.id))[1].unlocked


async def test_a_locked_level_cannot_be_finished(play: PlayService, user: User) -> None:
    with pytest.raises(LevelLockedError):
        await play.finish(user.id, 2, CLEARED)


async def test_progress_belongs_to_one_user(
    sessions: SessionFactory, play: PlayService, user: User
) -> None:
    other = await get_or_create_user(sessions, "mallory@example.com", None)
    await earn(sessions, user, 2)
    await play.unlock(user.id, 2)
    await play.finish(user.id, 1, CLEARED)

    theirs = await play.levels(other.id)

    assert (theirs[0].best_time_ms, theirs[1].unlocked) == (None, False)
    with pytest.raises(NotEnoughSparksError):
        await play.unlock(other.id, 2)


async def test_milestones_list_what_was_unlocked_and_first_cleared(
    sessions: SessionFactory, play: PlayService, user: User
) -> None:
    other = await get_or_create_user(sessions, "mallory@example.com", None)
    await earn(sessions, user, 2)
    await play.finish(user.id, 1, CLEARED)
    await play.unlock(user.id, 2)
    await PlayService(sessions, clock=lambda: NOW + timedelta(days=1)).finish(user.id, 1, CLEARED)

    found = await play.milestones(user.id)

    assert {(m.kind, m.level) for m in found} == {("cleared", 1), ("unlocked", 2)}
    assert next(m.at for m in found if m.kind == "cleared") == NOW
    assert await play.milestones(other.id) == []


@pytest.fixture
def client(settings: Settings, sessions: SessionFactory) -> Iterator[TestClient]:
    with TestClient(create_app(settings, llm=FakeLLM())) as client:
        yield client


def test_the_levels_need_a_session(client: TestClient) -> None:
    assert client.get("/api/play/levels").status_code == 401
    assert client.post("/api/play/levels/2/unlock").status_code == 401
    assert client.get("/api/play/milestones").status_code == 401


def test_the_levels_api(client: TestClient) -> None:
    sign_in(client)
    run = {"time_ms": 40_000, "stars": 2, "score": 900}

    assert len(client.get("/api/play/levels").json()) == 5
    assert client.post("/api/play/levels/1/finish", json=run).json()["best_time_ms"] == 40_000
    assert client.post("/api/play/levels/2/finish", json=run).status_code == 409
    assert client.post("/api/play/levels/9/finish", json=run).status_code == 404
    assert client.post("/api/play/levels/2/unlock").json() == {"detail": "Not enough Sparks yet"}
    assert client.post("/api/play/levels/3/unlock").status_code == 409
    assert client.post("/api/play/levels/9/unlock").status_code == 404
    assert client.post("/api/play/levels/1/finish", json={**run, "stars": 4}).status_code == 422
    assert client.get("/api/play/milestones").json()[0]["kind"] == "cleared"
