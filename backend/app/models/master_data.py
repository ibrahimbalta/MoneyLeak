import uuid
from decimal import Decimal
from typing import Optional

from sqlalchemy import Boolean, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import GUID, PCT_TYPE, TenantMixin, TimestampMixin


class CompanyCode(Base, TimestampMixin, TenantMixin):
    __tablename__ = "company_codes"
    __table_args__ = (
        UniqueConstraint("organization_id", "code", name="uq_company_code_org_code"),
        Index("ix_company_codes_org_code", "organization_id", "code"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(20), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    country: Mapped[str] = mapped_column(String(2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    sap_system: Mapped[str] = mapped_column(String(40), default="SAP_S4HANA", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)

    plants = relationship("Plant", back_populates="company_code", cascade="all, delete-orphan")


class Plant(Base, TimestampMixin, TenantMixin):
    __tablename__ = "plants"
    __table_args__ = (
        UniqueConstraint("organization_id", "code", name="uq_plant_org_code"),
        Index("ix_plants_org_code", "organization_id", "code"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    company_code_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("company_codes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    code: Mapped[str] = mapped_column(String(20), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    country: Mapped[str] = mapped_column(String(2), nullable=False)
    city: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)

    company_code = relationship("CompanyCode", back_populates="plants")


class Supplier(Base, TimestampMixin, TenantMixin):
    __tablename__ = "suppliers"
    __table_args__ = (
        UniqueConstraint("organization_id", "supplier_id", name="uq_supplier_org_supplier_id"),
        Index("ix_suppliers_org_supplier_id", "organization_id", "supplier_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    supplier_id: Mapped[str] = mapped_column(String(64), nullable=False)
    supplier_name: Mapped[str] = mapped_column(String(255), nullable=False)
    country: Mapped[Optional[str]] = mapped_column(String(2), nullable=True)
    tax_identifier: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    currency: Mapped[str] = mapped_column(String(3), default="EUR", nullable=False)
    payment_terms: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    risk_tier: Mapped[str] = mapped_column(String(20), default="STANDARD", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class PaymentTerm(Base, TimestampMixin, TenantMixin):
    __tablename__ = "payment_terms"
    __table_args__ = (
        UniqueConstraint("organization_id", "payment_term_code", name="uq_payment_term_org_code"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    payment_term_code: Mapped[str] = mapped_column(String(32), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    discount_percentage: Mapped[Decimal] = mapped_column(PCT_TYPE, default=Decimal("0.0000"), nullable=False)
    discount_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    net_due_days: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
