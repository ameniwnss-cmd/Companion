"""sparks earned from quests, and the words a memory came from

Revision ID: 0006
Revises: 0005
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "spark_entries",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("key", sa.String(length=80), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=False),
        sa.Column("earned_on", sa.Date(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "key", name="uq_spark_entries_user_key"),
    )
    op.create_index(op.f("ix_spark_entries_user_id"), "spark_entries", ["user_id"])
    op.add_column("memories", sa.Column("source_quote", sa.String(length=300), nullable=True))


def downgrade() -> None:
    op.drop_column("memories", "source_quote")
    op.drop_index(op.f("ix_spark_entries_user_id"), table_name="spark_entries")
    op.drop_table("spark_entries")
