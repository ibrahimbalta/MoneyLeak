"""phase3_exchange_rates

Revision ID: b3c4d5e6f7a8
Revises: a2b3c4d5e6f7
Create Date: 2026-12-15 23:19:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import app.models.base

revision: str = "b3c4d5e6f7a8"
down_revision: Union[str, None] = "a2b3c4d5e6f7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "exchange_rates",
        sa.Column("id", app.models.base.GUID(length=36), nullable=False),
        sa.Column("organization_id", app.models.base.GUID(length=36), nullable=False),
        sa.Column("from_currency", sa.String(length=3), nullable=False),
        sa.Column("to_currency", sa.String(length=3), nullable=False),
        sa.Column("rate", sa.Numeric(precision=18, scale=6), nullable=False),
        sa.Column("effective_date", sa.Date(), nullable=False),
        sa.Column("source", sa.String(length=120), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "organization_id", "from_currency", "to_currency", "effective_date",
            name="uq_fx_org_pair_date",
        ),
    )
    op.create_index("ix_exchange_rates_organization_id", "exchange_rates", ["organization_id"])
    op.create_index("ix_fx_org_pair", "exchange_rates", ["organization_id", "from_currency", "to_currency"])


def downgrade() -> None:
    op.drop_index("ix_fx_org_pair", table_name="exchange_rates")
    op.drop_index("ix_exchange_rates_organization_id", table_name="exchange_rates")
    op.drop_table("exchange_rates")
