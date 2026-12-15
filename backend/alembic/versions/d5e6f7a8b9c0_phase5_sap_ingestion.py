"""phase5_sap_ingestion

Revision ID: d5e6f7a8b9c0
Revises: c4d5e6f7a8b9
Create Date: 2026-12-15 23:34:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import app.models.base

revision: str = "d5e6f7a8b9c0"
down_revision: Union[str, None] = "c4d5e6f7a8b9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "sap_ingestion_profiles",
        sa.Column("id", app.models.base.GUID(length=36), nullable=False),
        sa.Column("organization_id", app.models.base.GUID(length=36), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("mode", sa.String(length=32), nullable=False, server_default="DROP_ZONE"),
        sa.Column("sap_source_system", sa.String(length=40), nullable=False, server_default="SAP_S4HANA"),
        sa.Column("data_category", sa.String(length=64), nullable=False),
        sa.Column("drop_zone_subfolder", sa.String(length=120), nullable=True),
        sa.Column("odata_endpoint_url", sa.String(length=512), nullable=True),
        sa.Column("auto_run_analysis", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("is_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("last_scan_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_scan_summary", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organization_id", "name", name="uq_sap_profile_org_name"),
    )
    op.create_index("ix_sap_ingestion_profiles_organization_id", "sap_ingestion_profiles", ["organization_id"])


def downgrade() -> None:
    op.drop_index("ix_sap_ingestion_profiles_organization_id", table_name="sap_ingestion_profiles")
    op.drop_table("sap_ingestion_profiles")
