import uuid
from datetime import datetime, time
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from companion.actions.repeat import in_week_order
from companion.actions.tools import Weekday
from companion.api.session import UserId
from companion.db.models import Reminder, Task, WeeklyPlan
from companion.plans.service import (
    InvalidQuestError,
    ItemNotFoundError,
    Owned,
    PlansService,
    QuestDetails,
)

router = APIRouter(prefix="/api", tags=["plans"])


class TaskOut(BaseModel):
    id: uuid.UUID
    title: str
    due_at: datetime | None
    repeat_days: list[str] | None
    time_of_day: time | None
    done: bool
    created_at: datetime


class TaskUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    done: bool


class TaskIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=200)
    due_at: AwareDatetime | None = None
    repeat_days: list[Weekday] | None = Field(default=None, min_length=1, max_length=7)
    time_of_day: time | None = None

    @model_validator(mode="after")
    def one_kind_of_schedule(self) -> "TaskIn":
        if self.repeat_days and self.due_at:
            raise ValueError("a repeating quest has no due date")
        if not self.repeat_days and self.time_of_day:
            raise ValueError("only a repeating quest has a time of day")
        return self

    def details(self) -> QuestDetails:
        days = self.repeat_days
        return QuestDetails(
            title=self.title,
            due_at=self.due_at,
            repeat_days=[day.value for day in in_week_order(days)] if days else None,
            time_of_day=self.time_of_day,
        )


class ReminderOut(BaseModel):
    id: uuid.UUID
    title: str
    remind_at: datetime
    repeat_days: list[str] | None
    delivered: bool


class WeeklyPlanOut(BaseModel):
    id: uuid.UUID
    name: str
    sessions: list[dict[str, Any]]
    created_at: datetime


def _plans(request: Request) -> PlansService:
    service: PlansService = request.app.state.plans
    return service


Plans = Annotated[PlansService, Depends(_plans)]


async def _remove(
    plans: PlansService, model: Owned, user_id: uuid.UUID, item_id: uuid.UUID
) -> None:
    try:
        await plans.remove(model, user_id, item_id)
    except ItemNotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found") from exc


@router.get("/tasks")
async def list_tasks(plans: Plans, user_id: UserId) -> list[TaskOut]:
    return [TaskOut.model_validate(t, from_attributes=True) for t in await plans.tasks(user_id)]


@router.post("/tasks", status_code=status.HTTP_201_CREATED)
async def add_task(quest: TaskIn, plans: Plans, user_id: UserId) -> TaskOut:
    try:
        task = await plans.add_task(user_id, quest.details())
    except InvalidQuestError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    return TaskOut.model_validate(task, from_attributes=True)


@router.put("/tasks/{task_id}")
async def edit_task(task_id: uuid.UUID, quest: TaskIn, plans: Plans, user_id: UserId) -> TaskOut:
    try:
        task = await plans.edit_task(user_id, task_id, quest.details())
    except ItemNotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found") from exc
    except InvalidQuestError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    return TaskOut.model_validate(task, from_attributes=True)


@router.patch("/tasks/{task_id}")
async def update_task(
    task_id: uuid.UUID, changes: TaskUpdate, plans: Plans, user_id: UserId
) -> TaskOut:
    try:
        task = await plans.set_task_done(user_id, task_id, changes.done)
    except ItemNotFoundError as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found") from exc
    return TaskOut.model_validate(task, from_attributes=True)


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_task(task_id: uuid.UUID, plans: Plans, user_id: UserId) -> None:
    await _remove(plans, Task, user_id, task_id)


@router.get("/reminders")
async def list_reminders(plans: Plans, user_id: UserId) -> list[ReminderOut]:
    return [
        ReminderOut.model_validate(r, from_attributes=True) for r in await plans.reminders(user_id)
    ]


@router.delete("/reminders/{reminder_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_reminder(reminder_id: uuid.UUID, plans: Plans, user_id: UserId) -> None:
    await _remove(plans, Reminder, user_id, reminder_id)


@router.get("/weekly-plans")
async def list_weekly_plans(plans: Plans, user_id: UserId) -> list[WeeklyPlanOut]:
    return [
        WeeklyPlanOut.model_validate(p, from_attributes=True)
        for p in await plans.weekly_plans(user_id)
    ]


@router.delete("/weekly-plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_weekly_plan(plan_id: uuid.UUID, plans: Plans, user_id: UserId) -> None:
    await _remove(plans, WeeklyPlan, user_id, plan_id)
