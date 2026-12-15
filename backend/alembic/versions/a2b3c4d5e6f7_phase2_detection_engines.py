"""phase2_detection_engines

Revision ID: a2b3c4d5e6f7
Revises: 5e80f63a0e9e
Create Date: 2026-12-15 23:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import app.models.base

revision: str = "a2b3c4d5e6f7"
down_revision: Union[str, None] = "5e80f63a0e9e"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "detection_rule_configs",
        sa.Column("id", app.models.base.GUID(length=36), nullable=False),
        sa.Column("organization_id", app.models.base.GUID(length=36), nullable=False),
        sa.Column("rule_code", sa.String(length=64), nullable=False),
        sa.Column("engine_type", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("threshold_amount", sa.Numeric(precision=18, scale=4), nullable=False, server_default="100.0000"),
        sa.Column("tolerance_pct", sa.Numeric(precision=7, scale=4), nullable=False, server_default="2.0000"),
        sa.Column("lookback_days", sa.Integer(), nullable=False, server_default="30"),
        sa.Column("params_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("organization_id", "rule_code", name="uq_rule_config_org_code"),
    )
    op.create_index("ix_detection_rule_configs_organization_id", "detection_rule_configs", ["organization_id"])
    op.create_index("ix_detection_rule_configs_rule_code", "detection_rule_configs", ["rule_code"])

    with op.batch_alter_table("findings", schema=None) as batch_op:
        batch_op.add_column(sa.Column("fingerprint", sa.String(length=64), nullable=True))
        batch_op.create_index("ix_findings_fingerprint", ["fingerprint"])
        batch_op.create_unique_constraint("uq_findings_org_fingerprint", ["organization_id", "fingerprint"])


def downgrade() -> None:
    with op.batch_alter_table("findings", schema=None) as batch_op:
        batch_op.drop_constraint("uq_findings_org_fingerprint", type_="unique")
        batch_op.drop_index("ix_findings_fingerprint")
        batch_op.drop_column("fingerprint")

    op.drop_index("ix_detection_rule_configs_rule_code", table_name="detection_rule_configs")
    op.drop_index("ix_detection_rule_configs_organization_id", table_name="detection_rule_configs")
    op.drop_table("detection_rule_configs")
