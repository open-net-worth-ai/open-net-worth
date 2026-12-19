"""account_arrangements — the owner's order of accounts, its sort, and institution grouping.

Additive: one row per book (``db.account_arrangement_store``). Downgrade drops it; accounts go
back to the order they were created in.

Revision ID: 202612191200_account_arrangements
Revises: 202611181500_merge_paper_trading_and_mcp_oauth
Create Date: 2026-12-19
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "202612191200_account_arrangements"
down_revision = "202611181500_merge_paper_trading_and_mcp_oauth"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "account_arrangements",
        sa.Column("book_id", sa.Text, sa.ForeignKey("books.id"), primary_key=True),
        sa.Column("payload", sa.JSON, nullable=False),
    )


def downgrade() -> None:
    op.drop_table("account_arrangements")
