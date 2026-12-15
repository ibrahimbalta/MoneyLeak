import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import GUID, MONEY_TYPE, TenantMixin, TimestampMixin


class AnalysisRun(Base, TimestampMixin, TenantMixin):
    __tablename__ = "analysis_runs"
    __table_args__ = (
        Index("ix_analysis_runs_org_status", "organization_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    run_code: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="COMPLETED", nullable=False)
    triggered_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    records_scanned: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    findings_generated: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    scope_config: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)


class Finding(Base, TimestampMixin, TenantMixin):
    __tablename__ = "findings"
    __table_args__ = (
        Index("ix_findings_org_status", "organization_id", "finding_status"),
        Index("ix_findings_org_type", "organization_id", "finding_type"),
        Index("ix_findings_org_currency", "organization_id", "currency"),
        UniqueConstraint("organization_id", "fingerprint", name="uq_findings_org_fingerprint"),
        CheckConstraint(
            "finding_status IN ('POTENTIAL','UNDER_REVIEW','VALIDATED','RECOVERY_REQUESTED','RECOVERED','REJECTED','CLOSED')",
            name="ck_findings_status",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    finding_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    fingerprint: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    analysis_run_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("analysis_runs.id", ondelete="SET NULL"), nullable=True, index=True
    )
    finding_type: Mapped[str] = mapped_column(String(64), nullable=False)
    # DUPLICATE_PAYMENT | PRICE_VARIANCE | GR_IR_MISMATCH | MISSING_CREDIT_NOTE | MISSED_CASH_DISCOUNT
    severity: Mapped[str] = mapped_column(String(20), default="HIGH", nullable=False)
    # CRITICAL | HIGH | MEDIUM | LOW
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    supplier_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    supplier_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    company_code: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    plant: Mapped[Optional[str]] = mapped_column(String(20), nullable=True, index=True)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)

    potential_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, default=Decimal("0.0000"), nullable=False)
    validated_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, default=Decimal("0.0000"), nullable=False)
    recoverable_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, default=Decimal("0.0000"), nullable=False)
    recovered_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, default=Decimal("0.0000"), nullable=False)

    confidence_score: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("0.00"), nullable=False)
    finding_status: Mapped[str] = mapped_column(String(32), default="POTENTIAL", nullable=False)
    detection_rule: Mapped[str] = mapped_column(String(128), nullable=False)
    source_document_references: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    evidence_summary: Mapped[str] = mapped_column(Text, nullable=False)
    detected_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)

    evidence_records = relationship("EvidenceRecord", back_populates="finding", cascade="all, delete-orphan")
    recovery_cases = relationship("RecoveryCase", back_populates="finding", cascade="all, delete-orphan")


class EvidenceRecord(Base, TimestampMixin, TenantMixin):
    __tablename__ = "evidence_records"
    __table_args__ = (
        Index("ix_evidence_org_finding", "organization_id", "finding_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    finding_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("findings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    evidence_type: Mapped[str] = mapped_column(String(64), nullable=False)
    document_number: Mapped[str] = mapped_column(String(128), nullable=False)
    sap_source_table: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    source_record_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("source_records.id", ondelete="SET NULL"), nullable=True
    )
    source_file_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)

    finding = relationship("Finding", back_populates="evidence_records")


class RecoveryCase(Base, TimestampMixin, TenantMixin):
    __tablename__ = "recovery_cases"
    __table_args__ = (
        Index("ix_recovery_cases_org_status", "organization_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    case_number: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    finding_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("findings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    assigned_to_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(32), default="OPEN", nullable=False)
    # OPEN | SUPPLIER_CONTACTED | CREDIT_PROMISED | RECOVERED | DISPUTED | CLOSED
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    target_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, default=Decimal("0.0000"), nullable=False)
    recovered_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, default=Decimal("0.0000"), nullable=False)
    supplier_contact: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)

    finding = relationship("Finding", back_populates="recovery_cases")


class AuditLog(Base, TimestampMixin, TenantMixin):
    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_logs_org_created", "organization_id", "created_at"),
        Index("ix_audit_logs_org_action", "organization_id", "action"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    ip_address: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)


class DetectionRuleConfig(Base, TimestampMixin, TenantMixin):
    __tablename__ = "detection_rule_configs"
    __table_args__ = (
        UniqueConstraint("organization_id", "rule_code", name="uq_rule_config_org_code"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    rule_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    engine_type: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    threshold_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, default=Decimal("100.0000"), nullable=False)
    tolerance_pct: Mapped[Decimal] = mapped_column(Numeric(7, 4), default=Decimal("2.0000"), nullable=False)
    lookback_days: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    params_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)


class ExchangeRate(Base, TimestampMixin, TenantMixin):
    __tablename__ = "exchange_rates"
    __table_args__ = (
        UniqueConstraint(
            "organization_id", "from_currency", "to_currency", "effective_date",
            name="uq_fx_org_pair_date",
        ),
        Index("ix_fx_org_pair", "organization_id", "from_currency", "to_currency"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    from_currency: Mapped[str] = mapped_column(String(3), nullable=False)
    to_currency: Mapped[str] = mapped_column(String(3), nullable=False)
    rate: Mapped[Decimal] = mapped_column(Numeric(18, 6), nullable=False)
    effective_date: Mapped[date] = mapped_column(Date, nullable=False)
    source: Mapped[str] = mapped_column(String(120), default="ECB Reference Rate", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class DataRetentionPolicy(Base, TimestampMixin, TenantMixin):
    __tablename__ = "data_retention_policies"
    __table_args__ = (
        UniqueConstraint("organization_id", name="uq_retention_policy_org"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    raw_import_retention_days: Mapped[int] = mapped_column(Integer, default=365, nullable=False)
    finding_retention_days: Mapped[int] = mapped_column(Integer, default=2555, nullable=False)  # 7 years (SOX)
    audit_log_retention_days: Mapped[int] = mapped_column(Integer, default=2555, nullable=False)
    auto_purge_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_purge_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class SsoConfiguration(Base, TimestampMixin, TenantMixin):
    __tablename__ = "sso_configurations"
    __table_args__ = (
        UniqueConstraint("organization_id", name="uq_sso_config_org"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    provider: Mapped[str] = mapped_column(String(40), default="ENTRA_ID", nullable=False)
    # ENTRA_ID | OKTA | GENERIC_OIDC | SAML_2_0
    issuer_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    client_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    allowed_email_domains: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    default_role_code: Mapped[str] = mapped_column(String(64), default="READ_ONLY_VIEWER", nullable=False)
    enforce_sso: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class SapIngestionProfile(Base, TimestampMixin, TenantMixin):
    __tablename__ = "sap_ingestion_profiles"
    __table_args__ = (
        UniqueConstraint("organization_id", "name", name="uq_sap_profile_org_name"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    mode: Mapped[str] = mapped_column(String(32), default="DROP_ZONE", nullable=False)
    # DROP_ZONE (local/SFTP mounted read-only folder) | ODATA_READ_ONLY (S/4HANA CDS API config)
    sap_source_system: Mapped[str] = mapped_column(String(40), default="SAP_S4HANA", nullable=False)
    data_category: Mapped[str] = mapped_column(String(64), nullable=False)
    drop_zone_subfolder: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    odata_endpoint_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    auto_run_analysis: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_scan_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_scan_summary: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
