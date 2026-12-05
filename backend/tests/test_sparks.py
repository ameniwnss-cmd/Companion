from datetime import UTC, datetime, timedelta

import pytest

from companion.actions.service import ActionService
from companion.db.models import Task, User
from companion.db.session import SessionFactory
from companion.llm import ToolCall
from companion.plans.service import (
    InvalidQuestError,
    ItemNotFoundError,
    PlansService,
    QuestDetails,
)
from companion.sparks.service import DAILY_CAP, QUEST_REWARD, SparksService
from companion.users import get_or_create_user

NOW = datetime(2037, 11, 18, 10, 0, tzinfo=UTC)


@pytest.fixture
def clock() -> list[datetime]:
    return [NOW]


@pytest.fixture
def plans(sessions: SessionFactory, clock: list[datetime]) -> PlansService:
    return PlansService(sessions, clock=lambda: clock[0])


@pytest.fixture
def sparks(sessions: SessionFactory, clock: list[datetime]) -> SparksService:
    return SparksService(sessions, clock=lambda: clock[0])


async def test_a_quest_pays_once_however_often_it_is_ticked(
    plans: PlansService, sparks: SparksService, user: User
) -> None:
    task = await plans.add_task(user.id, QuestDetails("stretch"))

    for done in (True, False, True):
        await plans.set_task_done(user.id, task.id, done)

    summary = await sparks.summary(user.id)
    assert (summary.balance, summary.earned_today) == (QUEST_REWARD, QUEST_REWARD)


async def test_a_routine_pays_once_for_each_day(
    plans: PlansService, sparks: SparksService, clock: list[datetime], user: User
) -> None:
    task = await plans.add_task(
        user.id, QuestDetails("apply", repeat_days=["wednesday", "thursday"])
    )
    await plans.set_task_done(user.id, task.id, True)
    clock[0] = NOW + timedelta(days=1)
    await plans.set_task_done(user.id, task.id, True)

    summary = await sparks.summary(user.id)
    assert (summary.balance, summary.earned_today) == (2 * QUEST_REWARD, QUEST_REWARD)


async def test_earning_stops_at_the_daily_cap(
    plans: PlansService, sparks: SparksService, clock: list[datetime], user: User
) -> None:
    tasks = [await plans.add_task(user.id, QuestDetails(f"quest {n}")) for n in range(7)]
    for task in tasks:
        await plans.set_task_done(user.id, task.id, True)

    assert (await sparks.summary(user.id)).balance == DAILY_CAP

    clock[0] = NOW + timedelta(days=1)
    await plans.set_task_done(user.id, tasks[-1].id, False)
    await plans.set_task_done(user.id, tasks[-1].id, True)

    assert (await sparks.summary(user.id)).balance == DAILY_CAP


async def test_deleting_a_quest_keeps_the_sparks(
    plans: PlansService, sparks: SparksService, user: User
) -> None:
    task = await plans.add_task(user.id, QuestDetails("stretch"))
    await plans.set_task_done(user.id, task.id, True)

    await plans.remove(Task, user.id, task.id)

    assert (await sparks.summary(user.id)).balance == QUEST_REWARD


async def test_ticking_off_by_voice_pays_too(
    sessions: SessionFactory,
    plans: PlansService,
    sparks: SparksService,
    clock: list[datetime],
    user: User,
) -> None:
    await plans.add_task(user.id, QuestDetails("apply for jobs"))
    actions = ActionService(sessions, clock=lambda: clock[0])
    proposal = await actions.propose(
        user.id, user.timezone, [ToolCall("complete_tasks", '{"titles": ["apply for jobs"]}')]
    )

    await actions.resolve(user.id, proposal.action_id, confirm=True)  # type: ignore[union-attr]  # a proposal, not a rejection

    assert (await sparks.summary(user.id)).balance == QUEST_REWARD


async def test_sparks_and_quests_belong_to_one_user(
    sessions: SessionFactory, plans: PlansService, sparks: SparksService, user: User
) -> None:
    other = await get_or_create_user(sessions, "mallory@example.com", None)
    task = await plans.add_task(user.id, QuestDetails("stretch"))
    await plans.set_task_done(user.id, task.id, True)

    assert (await sparks.summary(other.id)).balance == 0
    with pytest.raises(ItemNotFoundError):
        await plans.edit_task(other.id, task.id, QuestDetails("mine now"))
    with pytest.raises(ItemNotFoundError):
        await plans.set_task_done(other.id, task.id, True)


async def test_a_quest_can_be_edited_but_not_moved_into_the_past(
    plans: PlansService, clock: list[datetime], user: User
) -> None:
    soon = NOW + timedelta(hours=1)
    task = await plans.add_task(user.id, QuestDetails("essay", due_at=soon))
    clock[0] = NOW + timedelta(days=1)

    renamed = await plans.edit_task(user.id, task.id, QuestDetails("final essay", due_at=soon))
    assert renamed.title == "final essay"
    with pytest.raises(InvalidQuestError):
        await plans.edit_task(user.id, task.id, QuestDetails("essay", due_at=NOW))
    with pytest.raises(InvalidQuestError):
        await plans.add_task(user.id, QuestDetails("late", due_at=NOW))


async def test_turning_a_done_quest_into_a_routine_reopens_it(
    plans: PlansService, user: User
) -> None:
    task = await plans.add_task(user.id, QuestDetails("run"))
    await plans.set_task_done(user.id, task.id, True)

    routine = await plans.edit_task(
        user.id, task.id, QuestDetails("run", repeat_days=["wednesday"])
    )

    assert routine.done is False
