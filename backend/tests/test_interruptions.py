import uuid
from collections.abc import Iterator
from datetime import UTC, date, datetime, time, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from companion.config import Settings
from companion.db.models import Reminder, Task, User
from companion.db.session import SessionFactory
from companion.llm.fake import FakeLLM
from companion.main import create_app
from companion.play.interruptions import (
    Answer,
    BadDayError,
    DelayUsedUpError,
    InterruptionService,
    ItemKind,
    NotDueError,
)
from companion.realtime.hub import ConnectionHub
from companion.realtime.reminders import ReminderDispatcher
from companion.sparks.service import SparksService
from companion.users import QuietHours, get_or_create_user, set_quiet_hours
from tests.conftest import sign_in

NOW = datetime(2037, 11, 18, 10, 0, tzinfo=UTC)
STARTED = NOW - timedelta(minutes=10)
TOMORROW = date(2037, 11, 19)


class Clock:
    def __init__(self) -> None:
        self.now = NOW

    def __call__(self) -> datetime:
        return self.now

    def advance(self, minutes: int) -> None:
        self.now += timedelta(minutes=minutes)


@pytest.fixture
def clock() -> Clock:
    return Clock()


@pytest.fixture
def interruptions(sessions: SessionFactory, clock: Clock) -> InterruptionService:
    return InterruptionService(sessions, clock=clock)


async def add[T: (Task, Reminder)](sessions: SessionFactory, row: T) -> T:
    async with sessions() as session, session.begin():
        session.add(row)
    return row


def task(user: User, due_at: datetime | None = NOW, title: str = "call mum") -> Task:
    return Task(user_id=user.id, title=title, due_at=due_at)


def reminder(user: User, remind_at: datetime = NOW, days: list[str] | None = None) -> Reminder:
    return Reminder(user_id=user.id, title="stretch", remind_at=remind_at, repeat_days=days)


async def titles(interruptions: InterruptionService, user: User) -> list[str]:
    return [item.title for item in (await interruptions.due(user.id, STARTED)).items]


async def reload[T: (Task, Reminder)](sessions: SessionFactory, row: T) -> T:
    async with sessions() as session:
        return (await session.scalars(select(type(row)).where(type(row).id == row.id))).one()


async def test_only_timed_things_that_came_due_while_playing_interrupt(
    sessions: SessionFactory, interruptions: InterruptionService, user: User
) -> None:
    await add(sessions, task(user, title="due now"))
    await add(sessions, task(user, None, "untimed"))
    await add(sessions, task(user, NOW + timedelta(hours=1), "later"))
    await add(sessions, task(user, STARTED - timedelta(hours=2), "long overdue"))
    await add(sessions, reminder(user, NOW - timedelta(hours=1)))

    assert await titles(interruptions, user) == ["stretch", "due now"]


async def test_a_routine_interrupts_at_its_time_of_day_in_the_users_timezone(
    sessions: SessionFactory, interruptions: InterruptionService, user: User
) -> None:
    for title, day, at in (
        ("today", "wednesday", time(11, 0)),
        ("other day", "monday", time(11, 0)),
        ("not yet", "wednesday", time(12, 0)),
    ):
        await add(sessions, Task(user_id=user.id, title=title, repeat_days=[day], time_of_day=at))

    assert await titles(interruptions, user) == ["today"]


async def test_delays_add_up_to_thirty_minutes_and_no_more(
    sessions: SessionFactory, interruptions: InterruptionService, clock: Clock, user: User
) -> None:
    row = await add(sessions, task(user))

    async def delay(minutes: int) -> None:
        await interruptions.answer(user.id, ItemKind.TASK, row.id, Answer.DELAY, minutes=minutes)

    await delay(15)
    assert await titles(interruptions, user) == []
    clock.advance(15)
    assert (await interruptions.due(user.id, clock.now)).items[0].delay_left == 15

    with pytest.raises(DelayUsedUpError):
        await delay(30)
    await delay(15)
    clock.advance(15)

    assert (await interruptions.due(user.id, clock.now)).items[0].delay_left == 0
    with pytest.raises(DelayUsedUpError):
        await delay(5)


async def test_starting_settles_it(
    sessions: SessionFactory, interruptions: InterruptionService, user: User
) -> None:
    row = await add(sessions, task(user))

    await interruptions.answer(user.id, ItemKind.TASK, row.id, Answer.START)

    assert await titles(interruptions, user) == []
    assert not (await reload(sessions, row)).done
    with pytest.raises(NotDueError):
        await interruptions.answer(user.id, ItemKind.TASK, row.id, Answer.DONE)


async def test_already_done_ticks_the_quest_and_pays_sparks(
    sessions: SessionFactory, interruptions: InterruptionService, clock: Clock, user: User
) -> None:
    row = await add(sessions, task(user))

    await interruptions.answer(user.id, ItemKind.TASK, row.id, Answer.DONE)

    assert (await reload(sessions, row)).done
    assert (await SparksService(sessions, clock=clock).summary(user.id)).balance == 2


async def test_rescheduling_moves_it_to_the_same_time_on_a_later_day(
    sessions: SessionFactory, interruptions: InterruptionService, user: User
) -> None:
    quest = await add(sessions, task(user))
    nudge = await add(sessions, reminder(user))

    for kind, item_id in ((ItemKind.TASK, quest.id), (ItemKind.REMINDER, nudge.id)):
        for bad in (None, NOW.date(), date(2040, 1, 1)):
            with pytest.raises(BadDayError):
                await interruptions.answer(user.id, kind, item_id, Answer.RESCHEDULE, day=bad)
        await interruptions.answer(user.id, kind, item_id, Answer.RESCHEDULE, day=TOMORROW)

    assert (await reload(sessions, quest)).due_at == NOW + timedelta(days=1)
    assert (await reload(sessions, nudge)).remind_at == NOW + timedelta(days=1)
    assert await titles(interruptions, user) == []


@pytest.mark.parametrize("answer", [Answer.START, Answer.RESCHEDULE])
async def test_a_repeating_reminder_moves_to_its_next_day(
    sessions: SessionFactory, interruptions: InterruptionService, user: User, answer: Answer
) -> None:
    row = await add(sessions, reminder(user, days=["wednesday"]))

    await interruptions.answer(user.id, ItemKind.REMINDER, row.id, answer, day=TOMORROW)

    saved = await reload(sessions, row)
    assert (saved.remind_at, saved.delivered_at) == (NOW + timedelta(days=7), None)


async def test_reminders_wait_while_playing_and_while_delayed(
    sessions: SessionFactory, interruptions: InterruptionService, clock: Clock, user: User
) -> None:
    row = await add(sessions, reminder(user))
    received: list[str] = []

    async def receive(message: str) -> None:
        received.append(message)

    hub = ConnectionHub()
    disconnect = hub.connect(user.id, receive)
    dispatcher = ReminderDispatcher(sessions, hub, clock=clock)
    hub.set_playing(receive, True)
    assert await dispatcher.dispatch_due() == 0

    await interruptions.answer(user.id, ItemKind.REMINDER, row.id, Answer.DELAY, minutes=5)
    hub.set_playing(receive, False)
    assert await dispatcher.dispatch_due() == 0

    clock.advance(5)
    assert await dispatcher.dispatch_due() == 1
    assert len(received) == 1
    disconnect()


@pytest.mark.parametrize(
    ("hours", "moment", "covered"),
    [
        (QuietHours(), time(3), False),
        (QuietHours(time(9), time(17)), time(12), True),
        (QuietHours(time(9), time(17)), time(17), False),
        (QuietHours(time(22), time(7)), time(23), True),
        (QuietHours(time(22), time(7)), time(6, 59), True),
        (QuietHours(time(22), time(7)), time(12), False),
    ],
)
def test_quiet_hours_may_cross_midnight(hours: QuietHours, moment: time, covered: bool) -> None:
    assert hours.covers(moment) is covered


async def test_quiet_hours_mark_reminders_and_due_items(
    sessions: SessionFactory, interruptions: InterruptionService, clock: Clock, user: User
) -> None:
    await set_quiet_hours(sessions, user.id, QuietHours(time(10), time(12)))
    await add(sessions, reminder(user))
    received: list[str] = []

    async def receive(message: str) -> None:
        received.append(message)

    hub = ConnectionHub()
    hub.connect(user.id, receive)

    assert (await interruptions.due(user.id, STARTED)).items[0].quiet
    await ReminderDispatcher(sessions, hub, clock=clock).dispatch_due()
    assert '"quiet": true' in received[0]


@pytest.mark.parametrize(("minutes_late", "quiet"), [(2, True), (10, False)])
async def test_something_set_for_quiet_hours_stays_silent_when_noticed_just_after(
    sessions: SessionFactory,
    interruptions: InterruptionService,
    clock: Clock,
    user: User,
    minutes_late: int,
    quiet: bool,
) -> None:
    await set_quiet_hours(sessions, user.id, QuietHours(time(10, 50), time(11, 1)))
    row = await add(sessions, reminder(user))
    clock.advance(minutes_late)
    received: list[str] = []

    async def receive(message: str) -> None:
        received.append(message)

    hub = ConnectionHub()
    hub.connect(user.id, receive)

    assert (await interruptions.announcement(user.id, ItemKind.REMINDER, row.id))[1] is quiet
    await ReminderDispatcher(sessions, hub, clock=clock).dispatch_due()
    assert f'"quiet": {str(quiet).lower()}' in received[0]


async def test_another_user_cannot_see_or_answer(
    sessions: SessionFactory, interruptions: InterruptionService, user: User
) -> None:
    other = await get_or_create_user(sessions, "mallory@example.com", None)
    row = await add(sessions, task(user))

    assert await titles(interruptions, other) == []
    with pytest.raises(NotDueError):
        await interruptions.answer(other.id, ItemKind.TASK, row.id, Answer.DONE)
    with pytest.raises(NotDueError):
        await interruptions.announcement(other.id, ItemKind.TASK, row.id)
    assert not (await reload(sessions, row)).done


@pytest.fixture
def client(settings: Settings, sessions: SessionFactory) -> Iterator[TestClient]:
    with TestClient(create_app(settings, llm=FakeLLM())) as client:
        yield client


def due_reminder(client: TestClient) -> Reminder:
    async def make() -> Reminder:
        sessions = client.app.state.sessions  # type: ignore[attr-defined]  # the app under test
        user = await get_or_create_user(sessions, "dev@companion.local", None)
        return await add(sessions, reminder(user, datetime.now(UTC) - timedelta(minutes=1)))

    assert client.portal is not None
    return client.portal.call(make)


def test_the_routes_need_a_session(client: TestClient) -> None:
    since = {"since": STARTED.isoformat()}

    assert client.get("/api/play/due", params=since).status_code == 401
    answer = {"answer": "done"}
    assert client.post(f"/api/play/due/task/{uuid.uuid4()}", json=answer).status_code == 401
    assert client.get("/api/account/quiet-hours").status_code == 401
    assert client.put("/api/account/quiet-hours", json={}).status_code == 401


def test_the_due_api(client: TestClient) -> None:
    sign_in(client)
    row = due_reminder(client)
    since = {"since": datetime.now(UTC).isoformat()}
    url = f"/api/play/due/reminder/{row.id}"

    listed = client.get("/api/play/due", params=since).json()
    first = listed["items"][0]
    assert (first["quiet"], first["delay_left"]) == (False, 30)
    assert client.get("/api/play/due", params={"since": "2037-01-01T00:00"}).status_code == 422
    assert client.post(url, json={"answer": "delay", "minutes": 7}).status_code == 422
    assert client.post(url, json={"answer": "delay"}).status_code == 409
    assert client.post(url, json={"answer": "reschedule"}).status_code == 422
    assert client.post(url, json={"answer": "done"}).status_code == 204
    assert client.post(url, json={"answer": "done"}).status_code == 404


def test_the_quiet_hours_api(client: TestClient) -> None:
    sign_in(client)
    url = "/api/account/quiet-hours"

    assert client.get(url).json() == {"start": None, "end": None}
    assert client.put(url, json={"start": "22:00"}).status_code == 422
    assert client.put(url, json={"start": "22:00", "end": "22:00"}).status_code == 422
    assert client.put(url, json={"start": "22:00", "end": "07:00"}).status_code == 200
    assert client.get(url).json() == {"start": "22:00:00", "end": "07:00:00"}


def test_the_companion_says_what_is_due_when_asked(client: TestClient) -> None:
    sign_in(client)
    with client.websocket_connect("/api/ws") as ws:
        ws.send_json({"type": "play_state", "playing": True})
        row = due_reminder(client)
        ws.send_json({"type": "announce_due", "kind": "reminder", "id": str(uuid.uuid4())})
        ws.send_json({"type": "announce_due", "kind": "reminder", "id": str(row.id)})

        assert ws.receive_json()["text"] == "Quick pause. It's time for: stretch."
