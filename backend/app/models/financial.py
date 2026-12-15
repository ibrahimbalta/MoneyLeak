import uuid
from datetime import date
from decimal import Decimal
from typing import Optional

from sqlalchemy import Boolean, Date, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import GUID, MONEY_TYPE, QTY_TYPE, TenantMixin, TimestampMixin


class PurchaseOrder(Base, TimestampMixin, TenantMixin):
    __tablename__ = "purchase_orders"
    __table_args__ = (
        Index("ix_po_org_number", "organization_id", "po_number"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    po_number: Mapped[str] = mapped_column(String(64), nullable=False)
    supplier_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    company_code: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    plant: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    document_date: Mapped[date] = mapped_column(Date, nullable=False)
    payment_terms: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    total_net_value: Mapped[Optional[Decimal]] = mapped_column(MONEY_TYPE, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class PurchaseOrderItem(Base, TimestampMixin, TenantMixin):
    __tablename__ = "purchase_order_items"
    __table_args__ = (
        Index("ix_po_items_org_po_item", "organization_id", "po_number", "po_item"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    po_number: Mapped[str] = mapped_column(String(64), nullable=False)
    po_item: Mapped[str] = mapped_column(String(16), nullable=False)
    supplier_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    company_code: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    plant: Mapped[Optional[str]] = mapped_column(String(20), nullable=True, index=True)
    material_number: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    quantity: Mapped[Decimal] = mapped_column(QTY_TYPE, nullable=False)
    unit_of_measure: Mapped[str] = mapped_column(String(16), nullable=False)
    net_unit_price: Mapped[Decimal] = mapped_column(MONEY_TYPE, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    document_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class GoodsReceipt(Base, TimestampMixin, TenantMixin):
    __tablename__ = "goods_receipts"
    __table_args__ = (
        Index("ix_gr_org_doc", "organization_id", "material_document", "document_year", "document_item"),
        Index("ix_gr_org_po", "organization_id", "po_number", "po_item"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    material_document: Mapped[str] = mapped_column(String(64), nullable=False)
    document_year: Mapped[int] = mapped_column(Integer, nullable=False)
    document_item: Mapped[str] = mapped_column(String(16), nullable=False)
    po_number: Mapped[str] = mapped_column(String(64), nullable=False)
    po_item: Mapped[str] = mapped_column(String(16), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(QTY_TYPE, nullable=False)
    unit_of_measure: Mapped[str] = mapped_column(String(16), nullable=False)
    posting_date: Mapped[date] = mapped_column(Date, nullable=False)
    movement_type: Mapped[str] = mapped_column(String(16), nullable=False)
    reversal_reference: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    plant: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class SupplierInvoice(Base, TimestampMixin, TenantMixin):
    __tablename__ = "supplier_invoices"
    __table_args__ = (
        Index("ix_inv_org_id", "organization_id", "invoice_id"),
        Index("ix_inv_org_supplier_ref", "organization_id", "supplier_id", "invoice_reference"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    invoice_id: Mapped[str] = mapped_column(String(64), nullable=False)
    supplier_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    invoice_reference: Mapped[str] = mapped_column(String(128), nullable=False)
    invoice_date: Mapped[date] = mapped_column(Date, nullable=False)
    company_code: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    net_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, nullable=False)
    tax_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, default=Decimal("0.0000"), nullable=False)
    gross_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    purchase_order_reference: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    is_reversed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class InvoiceItem(Base, TimestampMixin, TenantMixin):
    __tablename__ = "invoice_items"
    __table_args__ = (
        Index("ix_inv_items_org_inv", "organization_id", "invoice_id", "invoice_item"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    invoice_id: Mapped[str] = mapped_column(String(64), nullable=False)
    invoice_item: Mapped[str] = mapped_column(String(16), nullable=False)
    po_number: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    po_item: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    material_number: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    quantity: Mapped[Decimal] = mapped_column(QTY_TYPE, nullable=False)
    unit_of_measure: Mapped[str] = mapped_column(String(16), nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(MONEY_TYPE, nullable=False)
    line_amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class AccountingDocument(Base, TimestampMixin, TenantMixin):
    __tablename__ = "accounting_documents"
    __table_args__ = (
        Index("ix_accdoc_org_doc", "organization_id", "accounting_document", "fiscal_year", "company_code"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    accounting_document: Mapped[str] = mapped_column(String(64), nullable=False)
    fiscal_year: Mapped[int] = mapped_column(Integer, nullable=False)
    company_code: Mapped[str] = mapped_column(String(20), nullable=False)
    document_type: Mapped[str] = mapped_column(String(16), nullable=False)
    posting_date: Mapped[date] = mapped_column(Date, nullable=False)
    document_date: Mapped[date] = mapped_column(Date, nullable=False)
    supplier_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    reference_number: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    debit_credit_indicator: Mapped[str] = mapped_column(String(4), default="S", nullable=False)
    reversal_document: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class Payment(Base, TimestampMixin, TenantMixin):
    __tablename__ = "payments"
    __table_args__ = (
        Index("ix_payments_org_id", "organization_id", "payment_id"),
        Index("ix_payments_org_supplier", "organization_id", "supplier_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    payment_id: Mapped[str] = mapped_column(String(64), nullable=False)
    supplier_id: Mapped[str] = mapped_column(String(64), nullable=False)
    accounting_document: Mapped[str] = mapped_column(String(64), nullable=False)
    invoice_reference: Mapped[str] = mapped_column(String(128), nullable=False)
    payment_date: Mapped[date] = mapped_column(Date, nullable=False)
    amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    company_code: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class ReturnRecord(Base, TimestampMixin, TenantMixin):
    __tablename__ = "returns"
    __table_args__ = (
        Index("ix_returns_org_doc", "organization_id", "return_document"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    return_document: Mapped[str] = mapped_column(String(64), nullable=False)
    supplier_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    po_number: Mapped[str] = mapped_column(String(64), nullable=False)
    po_item: Mapped[str] = mapped_column(String(16), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(QTY_TYPE, nullable=False)
    posting_date: Mapped[date] = mapped_column(Date, nullable=False)
    reason_code: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)


class CreditNote(Base, TimestampMixin, TenantMixin):
    __tablename__ = "credit_notes"
    __table_args__ = (
        Index("ix_credit_notes_org_id", "organization_id", "credit_note_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    credit_note_id: Mapped[str] = mapped_column(String(64), nullable=False)
    supplier_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    original_invoice_reference: Mapped[str] = mapped_column(String(128), nullable=False)
    amount: Mapped[Decimal] = mapped_column(MONEY_TYPE, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    posting_date: Mapped[date] = mapped_column(Date, nullable=False)
    company_code: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    source_file_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID(), nullable=True)
    source_row_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
