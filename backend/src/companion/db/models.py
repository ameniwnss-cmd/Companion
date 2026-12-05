import uuid
from datetime import date, datetime, time
from enum import StrEnum
from typing import Annotated, Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import Date, DateTime, Enum, ForeignKey, Index, String, Time, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from companion.embeddings import EMBEDDING_DIMENSIONS

UuidPk = Annotated[uuid.UUID, mapped_column(primary_key=True, default=uuid.uuid4)]
OwnerId = Annotated[
    uuid.UUID, mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
]
Timestamp = Annotated[datetime, mapped_column(DateTime(timezone=True))]
CreatedAt = Annotated[datetime, mapped_column(DateTime(timezone=True), server_default=func.now())]
UpdatedAt = Annotated[
    datetime,
    mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now()),
]
Title = Annotated[str, mapped_column(String(200))]
Json = Annotated[Any, mapped_column(JSONB)]


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[UuidPk]
    email: Mapped[str] = mapped_column(String(320), unique=True)
    timezone: Mapped[str] = mapped_column(String(64), default="UTC")
    name: Mapped[str | None] = mapped_column(String(80))
    password_hash: Mapped[str | None] = mapped_column(String(255))
    quiet_from: Mapped[time | None] = mapped_column(Time)
    quiet_until: Mapped[time | None] = mapped_column(Time)
    created_at: Mapped[CreatedAt]


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    __table_args__ = (UniqueConstraint("token_hash", name="uq_auth_sessions_token_hash"),)

    id: Mapped[UuidPk]
    user_id: Mapped[OwnerId]
    token_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[Timestamp]
    created_at: Mapped[CreatedAt]


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[UuidPk]
    user_id: Mapped[OwnerId]
    title: Mapped[Title]
    due_at: Mapped[Timestamp | None]
    repeat_days: Mapped[list[str] | None] = mapped_column(JSONB)
    time_of_day: Mapped[time | None] = mapped_column(Time)
    done: Mapped[bool] = mapped_column(default=False)
    done_on: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[CreatedAt]


class Reminder(Base):
    __tablename__ = "reminders"

    id: Mapped[UuidPk]
    user_id: Mapped[OwnerId]
    title: Mapped[Title]
    remind_at: Mapped[Timestamp] = mapped_column(index=True)
    repeat_days: Mapped[list[str] | None] = mapped_column(JSONB)
    delivered_at: Mapped[Timestamp | None]
    created_at: Mapped[CreatedAt]


class WeeklyPlan(Base):
    __tablename__ = "weekly_plans"

    id: Mapped[UuidPk]
    user_id: Mapped[OwnerId]
    name: Mapped[Title]
    sessions: Mapped[Json]
    created_at: Mapped[CreatedAt]


class SparkEntry(Base):
    __tablename__ = "spark_entries"
    __table_args__ = (UniqueConstraint("user_id", "key", name="uq_spark_entries_user_key"),)

    id: Mapped[UuidPk]
    user_id: Mapped[OwnerId]
    key: Mapped[str] = mapped_column(String(80))
    amount: Mapped[int]
    earned_on: Mapped[date]
    created_at: Mapped[CreatedAt]


class LevelProgress(Base):
    __tablename__ = "level_progress"
    __table_args__ = (UniqueConstraint("user_id", "level", name="uq_level_progress_user_level"),)

    id: Mapped[UuidPk]
    user_id: Mapped[OwnerId]
    level: Mapped[int]
    best_time_ms: Mapped[int | None]
    best_stars: Mapped[int]
    best_score: Mapped[int]
    golden: Mapped[bool]
    first_cleared_at: Mapped[Timestamp | None]
    created_at: Mapped[CreatedAt]


class Interruption(Base):
    __tablename__ = "interruptions"
    __table_args__ = (
        UniqueConstraint("user_id", "item_id", "due_at", name="uq_interruptions_occurrence"),
    )

    id: Mapped[UuidPk]
    user_id: Mapped[OwnerId]
    item_id: Mapped[uuid.UUID]
    due_at: Mapped[Timestamp]
    delayed_minutes: Mapped[int] = mapped_column(default=0)
    wake_at: Mapped[Timestamp | None]
    settled: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[CreatedAt]


class ActionKind(StrEnum):
    TASK = "task"
    REMINDER = "reminder"
    WEEKLY_PLAN = "weekly_plan"
    COMPLETE_TASK = "complete_task"
    CANCEL_REMINDER = "cancel_reminder"
    MOVE_REMINDER = "move_reminder"


class ActionStatus(StrEnum):
    PENDING = "pending"
    CONFIRMED = "confirmed"
    CANCELLED = "cancelled"
    EXPIRED = "expired"
    UNDONE = "undone"


def _string_enum(enum: type[StrEnum]) -> Enum:
    return Enum(enum, native_enum=False, length=20, values_callable=lambda e: [m.value for m in e])


class PendingAction(Base):
    __tablename__ = "pending_actions"

    id: Mapped[UuidPk]
    user_id: Mapped[OwnerId]
    batch_id: Mapped[uuid.UUID] = mapped_column(index=True)
    kind: Mapped[ActionKind] = mapped_column(_string_enum(ActionKind))
    payload: Mapped[Json]
    record_id: Mapped[uuid.UUID | None]
    status: Mapped[ActionStatus] = mapped_column(
        _string_enum(ActionStatus), default=ActionStatus.PENDING
    )
    expires_at: Mapped[Timestamp]
    resolved_at: Mapped[Timestamp | None]
    created_at: Mapped[CreatedAt]


class MemoryKind(StrEnum):
    PREFERENCE = "preference"
    GOAL = "goal"
    COMMITMENT = "commitment"
    HABIT = "habit"
    RECENT_CONTEXT = "recent_context"


class Memory(Base):
    __tablename__ = "memories"
    __table_args__ = (
        Index(
            "ix_memories_embedding",
            "embedding",
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )

    id: Mapped[UuidPk]
    user_id: Mapped[OwnerId]
    kind: Mapped[MemoryKind] = mapped_column(_string_enum(MemoryKind))
    content: Mapped[str] = mapped_column(String(300))
    source_quote: Mapped[str | None] = mapped_column(String(300))
    embedding: Mapped[list[float]] = mapped_column(Vector(EMBEDDING_DIMENSIONS))
    expires_at: Mapped[Timestamp | None]
    created_at: Mapped[CreatedAt]
    updated_at: Mapped[UpdatedAt]
