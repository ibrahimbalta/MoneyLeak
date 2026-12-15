import uuid
from datetime import datetime
from typing import Any, Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import GUID, TenantMixin, TimestampMixin


class ImportBatch(Base, TimestampMixin, TenantMixin):
    __tablename__ = "import_batches"
    __table_args__ = (
        Index("ix_import_batches_org_status", "organization_id", "status"),
        Index("ix_import_batches_org_cat", "organization_id", "data_category"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    data_category: Mapped[str] = mapped_column(String(64), nullable=False)
    sap_source_system: Mapped[str] = mapped_column(String(40), default="SAP_S4HANA", nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="UPLOADED", nullable=False)
    # Status lifecycle: UPLOADED -> MAPPED -> VALIDATED -> CONFIRMED -> IMPORTING -> COMPLETED | COMPLETED_WITH_ERRORS | REJECTED | FAILED
    created_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    confirmed_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    total_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    valid_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    invalid_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    imported_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    duplicate_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    validation_summary: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    validation_errors: Mapped[Optional[list[dict[str, Any]]]] = mapped_column(JSON, nullable=True)
    retry_of_batch_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)

    files = relationship("ImportFile", back_populates="batch", cascade="all, delete-orphan")
    column_mappings = relationship("ImportColumnMapping", back_populates="batch", cascade="all, delete-orphan")


class ImportFile(Base, TimestampMixin, TenantMixin):
    __tablename__ = "import_files"
    __table_args__ = (
        Index("ix_import_files_org_hash", "organization_id", "file_sha256"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    batch_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("import_batches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_path: Mapped[str] = mapped_column(String(512), nullable=False)
    file_extension: Mapped[str] = mapped_column(String(16), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(128), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    file_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    detected_columns: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    detected_row_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sheet_name: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    is_duplicate_file: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    batch = relationship("ImportBatch", back_populates="files")


class ImportColumnMapping(Base, TimestampMixin, TenantMixin):
    __tablename__ = "import_column_mappings"
    __table_args__ = (
        Index("ix_import_col_map_org_cat", "organization_id", "data_category"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    batch_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("import_batches.id", ondelete="CASCADE"), nullable=True, index=True
    )
    template_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    data_category: Mapped[str] = mapped_column(String(64), nullable=False)
    sap_source_system: Mapped[str] = mapped_column(String(40), default="SAP_S4HANA", nullable=False)
    mapping_json: Mapped[dict[str, Optional[str]]] = mapped_column(JSON, nullable=False)
    is_reusable_template: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    batch = relationship("ImportBatch", back_populates="column_mappings")


class SourceRecord(Base, TimestampMixin, TenantMixin):
    __tablename__ = "source_records"
    __table_args__ = (
        Index("ix_source_records_batch_row", "batch_id", "row_number"),
        Index("ix_source_records_org_cat", "organization_id", "data_category"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    batch_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("import_batches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    import_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("import_files.id", ondelete="SET NULL"), nullable=True, index=True
    )
    data_category: Mapped[str] = mapped_column(String(64), nullable=False)
    row_number: Mapped[int] = mapped_column(Integer, nullable=False)
    raw_payload: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    record_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    validation_status: Mapped[str] = mapped_column(String(24), default="VALID", nullable=False)
    validation_errors: Mapped[Optional[list[dict[str, Any]]]] = mapped_column(JSON, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)


class NormalizedRecord(Base, TimestampMixin, TenantMixin):
    __tablename__ = "normalized_records"
    __table_args__ = (
        Index("ix_normalized_records_org_cat", "organization_id", "data_category"),
        Index("ix_normalized_records_source", "source_record_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    batch_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("import_batches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_record_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("source_records.id", ondelete="CASCADE"), nullable=False
    )
    import_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        GUID(), ForeignKey("import_files.id", ondelete="SET NULL"), nullable=True
    )
    source_row_number: Mapped[int] = mapped_column(Integer, nullable=False)
    data_category: Mapped[str] = mapped_column(String(64), nullable=False)
    canonical_entity_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    normalized_payload: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
