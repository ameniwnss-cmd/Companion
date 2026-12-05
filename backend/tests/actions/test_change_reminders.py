import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from sqlalchemy import select

from companion.actions.service import (
    NO_SUCH_REMINDER,
    UNDONE,
    ActionNotFoundError,
    ActionService,
    Proposal,
    Rejection,
    UserActions,
)
from companion.actions.tools import CHANGE_REMINDERS
from companion.actions.when import parse_new_time, parse_when, same_clock
from companion.config import Settings
from companion.conversation.personality import Personality
from companion.conversation.service import Conversation
from companion.db.models import Reminder, User
from companion.db.session import SessionFactory
from companion.llm import LLMReply, ToolCall
from companion.llm.fake import FakeLLM
from companion.users import get_or_create_user

PARIS = "Europe/Paris"
NOW = datetime(2037, 11, 18, 19, 0, tzinfo=UTC)
EARLY = NOW + timedelta(minutes=7)
LATE = NOW + timedelta(minutes=34)


@pytest.fixture
def service(sessions: SessionFactory) -> ActionService:
    return ActionService(sessions, clock=lambda: NOW)


async def add(sessions: SessionFactory, user: User, at: datetime) -> uuid.UUID:
    row = Reminder(id=uuid.uuid4(), user_id=user.id, title="work on art", remind_at=at)
    async with sessions() as session, session.begin():
        session.add(row)
    return row.id


async def times(sessions: SessionFactory) -> list[datetime]:
    async with sessions() as session:
        rows = await session.scalars(select(Reminder).order_by(Reminder.remind_at))
        return [row.remind_at for row in rows]


def change(**changes: list[dict[str, Any]]) -> ToolCall:
    return ToolCall(CHANGE_REMINDERS, json.dumps(changes))


async def proposal(service: ActionService, user: User, call: ToolCall) -> Proposal:
    outcome = await service.propose(user.id, PARIS, [call])
    assert isinstance(outcome, Proposal), outcome
    return outcome


async def test_only_the_named_time_is_removed_after_a_yes_and_undo_brings_it_back(
    service: ActionService, sessions: SessionFactory, user: User
) -> None:
    await add(sessions, user, EARLY)
    await add(sessions, user, LATE)
    call = change(cancel=[{"title": "Work on art", "at": "today at 8:34 PM"}])

    asked = await proposal(service, user, call)

    assert asked.question == (
        "Okay, removing the reminder to work on art, today at 8:34 PM. Should I go ahead?"
    )
    assert await times(sessions) == [EARLY, LATE]
    await service.resolve(user.id, asked.action_id, confirm=True)
    assert await times(sessions) == [EARLY]
    assert (await service.undo(user.id, asked.action_id)).message == UNDONE
    assert await times(sessions) == [EARLY, LATE]


async def test_moving_changes_the_reminder_instead_of_adding_one(
    service: ActionService, sessions: SessionFactory, user: User
) -> None:
    await add(sessions, user, LATE)
    asked = await proposal(service, user, change(move=[{"title": "work on art", "to": "8:07"}]))

    await service.resolve(user.id, asked.action_id, confirm=True)

    assert await times(sessions) == [EARLY]
    await service.undo(user.id, asked.action_id)
    assert await times(sessions) == [LATE]


async def test_it_asks_which_one_rather_than_guessing(
    service: ActionService, sessions: SessionFactory, user: User
) -> None:
    await add(sessions, user, EARLY)
    await add(sessions, user, LATE)

    outcome = await service.propose(user.id, PARIS, [change(cancel=[{"title": "work on art"}])])

    assert isinstance(outcome, Rejection)
    assert outcome.message == (
        "There's more than one reminder to work on art: today at 8:07 PM or today at "
        "8:34 PM. Which one?"
    )


@pytest.mark.parametrize(
    "said",
    [
        "We have two of those. I want to keep just the one in 8.34 p.m.",
        "Keep only the second one",
        "Drop the 8.07 pm one",
        "Remove the first one",
    ],
)
async def test_the_users_own_words_settle_it_when_the_model_names_no_time(
    service: ActionService, sessions: SessionFactory, user: User, said: str
) -> None:
    await add(sessions, user, EARLY)
    await add(sessions, user, LATE)

    asked = await service.propose(user.id, PARIS, [change(cancel=[{"title": "work on art"}])], said)
    assert isinstance(asked, Proposal)
    await service.resolve(user.id, asked.action_id, confirm=True)

    assert await times(sessions) == [LATE]


@pytest.mark.parametrize(
    ("said", "left"),
    [
        ("The one in 8.34 p.m.", [EARLY]),
        ("The second one", [EARLY]),
        ("Keep the 8 34 one", [LATE]),
        ("Both of them", []),
    ],
)
async def test_the_answer_to_which_one_is_matched_by_code(
    service: ActionService,
    sessions: SessionFactory,
    user: User,
    said: str,
    left: list[datetime],
) -> None:
    await add(sessions, user, EARLY)
    await add(sessions, user, LATE)
    llm = FakeLLM(
        responder=lambda messages, json_mode: (
            '{"mode": "normal"}'
            if json_mode
            else LLMReply(text="", tool_calls=(change(cancel=[{"title": "work on art"}]),))
        )
    )
    conversation = Conversation(
        llm,
        Personality.load(Settings(_env_file=None).personality_path),
        UserActions(service, user.id, PARIS),
    )

    await conversation.respond("Delete my art reminder")
    asked_the_model = len(llm.calls)
    turn = await conversation.respond(said)

    assert len(llm.calls) == asked_the_model
    assert turn.proposal is not None
    await service.resolve(user.id, turn.proposal.action_id, confirm=True)
    assert await times(sessions) == left


@pytest.mark.parametrize("said", ["9.28 p.m.", "at 9.28pm"])
def test_a_time_written_with_a_dot_is_understood(said: str) -> None:
    moment = parse_when(said, NOW)

    assert moment is not None
    assert (moment.hour, moment.minute) == (21, 28)


async def test_another_users_reminder_cannot_be_found_or_removed(
    service: ActionService, sessions: SessionFactory, user: User
) -> None:
    other = await get_or_create_user(sessions, "mallory@example.com", PARIS)
    await add(sessions, user, LATE)
    call = change(cancel=[{"title": "work on art"}])

    assert await service.propose(other.id, PARIS, [call]) == Rejection(
        NO_SUCH_REMINDER.format(title="work on art")
    )
    mine = await proposal(service, user, call)
    with pytest.raises(ActionNotFoundError):
        await service.resolve(other.id, mine.action_id, confirm=True)
    assert await times(sessions) == [LATE]
    assert await service.upcoming_reminders(other.id, PARIS) == []
    assert await service.upcoming_reminders(user.id, PARIS) == ["work on art, today at 8:34 PM"]


@pytest.mark.parametrize(
    ("said", "expected"),
    [("9:07", (18, 21, 7)), ("at 9", (18, 21, 0)), ("tomorrow at 8am", (19, 8, 0))],
)
def test_a_bare_new_time_keeps_to_the_same_half_of_the_day(
    said: str, expected: tuple[int, int, int]
) -> None:
    now = datetime(2037, 11, 18, 20, 55, tzinfo=UTC)

    moved = parse_new_time(said, now.replace(hour=21, minute=34), now)

    assert moved is not None
    assert (moved.day, moved.hour, moved.minute) == expected


@pytest.mark.parametrize(
    ("said", "matches"),
    [("9:34pm", True), ("today at 9:34 PM", True), ("9:34", True), ("9:34 am", False)],
)
def test_a_reminder_is_picked_out_by_its_time(said: str, matches: bool) -> None:
    assert same_clock(said, NOW.replace(hour=21, minute=34)) is matches
