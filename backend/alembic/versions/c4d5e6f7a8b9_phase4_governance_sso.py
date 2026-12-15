"""phase4_governance_sso

Revision ID: c4d5e6f7a8b9
Revises: b3c4d5e6f7a8
Create Date: 2026-12-15 23:29:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import app.models.base

revision: str = "c4d5e6f7a8b9"
down_revision: Union[str, None] = "b3c4d5e6f7a8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "data_retention_policies",
        sa.Column("id", app.models.base.GUID(length=36), nullable=False),
        sa.Column("organization_id", app.models.base.GUID(length=36), nullable=False),
        sa.Column("raw_import_retention_days", sa.Integer(), nullable=False, server_default="365"),
        sa.Column("finding_retention_days", sa.Integer(), nullable=False, server_default="2555"),
        sa.Column("audit_log_retention_days", sa.Integer(), nullable=False, server_default="2555"),
        sa.Column("auto_purge_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("last_purge_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organization_id", name="uq_retention_policy_org"),
    )
    op.create_index("ix_data_retention_policies_organization_id", "data_retention_policies", ["organization_id"])

    op.create_table(
        "sso_configurations",
        sa.Column("id", app.models.base.GUID(length=36), nullable=False),
        sa.Column("organization_id", app.models.base.GUID(length=36), nullable=False),
        sa.Column("provider", sa.String(length=40), nullable=False, server_default="ENTRA_ID"),
        sa.Column("issuer_url", sa.String(length=512), nullable=True),
        sa.Column("client_id", sa.String(length=255), nullable=True),
        sa.Column("allowed_email_domains", sa.JSON(), nullable=False),
        sa.Column("default_role_code", sa.String(length=64), nullable=False, server_default="READ_ONLY_VIEWER"),
        sa.Column("enforce_sso", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organization_id", name="uq_sso_config_org"),
    )
    op.create_index("ix_sso_configurations_organization_id", "sso_configurations", ["organization_id"])


def downgrade() -> None:
    op.drop_index("ix_sso_configurations_organization_id", table_name="sso_configurations")
    op.drop_table("sso_configurations")
    op.drop_index("ix_data_retention_policies_organization_id", table_name="data_retention_policies")
    op.drop_table("data_retention_policies")
