"""when each game level was first finished

Revision ID: 0010
Revises: 0009
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "level_progress", sa.Column("first_cleared_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.execute(
        "UPDATE level_progress SET first_cleared_at = created_at WHERE best_time_ms IS NOT NULL"
    )


def downgrade() -> None:
    op.drop_column("level_progress", "first_cleared_at")
