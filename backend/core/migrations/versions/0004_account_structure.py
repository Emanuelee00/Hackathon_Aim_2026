"""Account structure: the team links each association account to its structure

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-02
"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Accounts that already exist stay unlinked: they are still found by their name.
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("structure", sa.String(40), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_column("structure")
