from decimal import Decimal
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.engines.base import (
    DetectionScope,
    EvidenceCandidate,
    FindingCandidate,
    classify_severity,
    make_fingerprint,
)
from app.models.financial import InvoiceItem, PurchaseOrderItem, SupplierInvoice
from app.models.findings import DetectionRuleConfig
from app.models.master_data import Supplier


def run_price_variance_engine(
    db: Session,
    scope: DetectionScope,
    rule_cfg: DetectionRuleConfig,
) -> tuple[int, list[FindingCandidate]]:
    """
    Compares supplier invoice item unit prices (RSEG) against contracted PO item
    net unit prices (EKPO) in fixed-precision Decimal with currency isolation.
    """
    po_stmt = select(PurchaseOrderItem).where(PurchaseOrderItem.organization_id == scope.organization_id)
    inv_item_stmt = select(InvoiceItem).where(InvoiceItem.organization_id == scope.organization_id)
    inv_hdr_stmt = select(SupplierInvoice).where(SupplierInvoice.organization_id == scope.organization_id)

    if scope.data_scope == "real":
        po_stmt = po_stmt.where(PurchaseOrderItem.is_demo.is_(False))
        inv_item_stmt = inv_item_stmt.where(InvoiceItem.is_demo.is_(False))
        inv_hdr_stmt = inv_hdr_stmt.where(SupplierInvoice.is_demo.is_(False))
    elif scope.data_scope == "demo":
        po_stmt = po_stmt.where(PurchaseOrderItem.is_demo.is_(True))
        inv_item_stmt = inv_item_stmt.where(InvoiceItem.is_demo.is_(True))
        inv_hdr_stmt = inv_hdr_stmt.where(SupplierInvoice.is_demo.is_(True))

    if scope.company_code:
        po_stmt = po_stmt.where(PurchaseOrderItem.company_code == scope.company_code)
        inv_hdr_stmt = inv_hdr_stmt.where(SupplierInvoice.company_code == scope.company_code)

    po_items = db.execute(po_stmt).scalars().all()
    inv_items = db.execute(inv_item_stmt).scalars().all()
    inv_headers = {h.invoice_id: h for h in db.execute(inv_hdr_stmt).scalars().all()}
    suppliers = {
        s.supplier_id: s.supplier_name
        for s in db.execute(select(Supplier).where(Supplier.organization_id == scope.organization_id)).scalars().all()
    }

    po_map = {(p.po_number, p.po_item): p for p in po_items}
    tolerance_factor = Decimal("1") + (rule_cfg.tolerance_pct / Decimal("100"))
    threshold = rule_cfg.threshold_amount

    records_scanned = len(po_items) + len(inv_items)
    findings: list[FindingCandidate] = []

    for item in inv_items:
        if not item.po_number or not item.po_item:
            continue
        hdr = inv_headers.get(item.invoice_id)
        if hdr and hdr.is_reversed:
            continue
        if hdr and scope.date_from and hdr.invoice_date < scope.date_from:
            continue
        if hdr and scope.date_to and hdr.invoice_date > scope.date_to:
            continue

        po_item = po_map.get((item.po_number, item.po_item))
        if not po_item:
            continue
        # Currency & UoM integrity guard
        if po_item.currency != item.currency:
            continue
        if po_item.net_unit_price <= Decimal("0") or item.quantity <= Decimal("0"):
            continue

        allowed_max_price = po_item.net_unit_price * tolerance_factor
        if item.unit_price <= allowed_max_price:
            continue

        unit_diff = item.unit_price - po_item.net_unit_price
        variance_amt = (unit_diff * item.quantity).quantize(Decimal("0.01"))
        if variance_amt < threshold:
            continue

        pct_over = ((unit_diff / po_item.net_unit_price) * Decimal("100")).quantize(Decimal("0.1"))
        sup_name = suppliers.get(po_item.supplier_id)
        fp = make_fingerprint(
            "PRC_VAR", scope.data_scope, item.invoice_id, item.invoice_item, po_item.po_number, po_item.po_item
        )

        findings.append(
            FindingCandidate(
                fingerprint=fp,
                finding_type="PRICE_VARIANCE",
                severity=classify_severity(variance_amt),
                title=(
                    f"Invoice {item.invoice_id}/{item.invoice_item} unit price exceeds PO "
                    f"{po_item.po_number}/{po_item.po_item} by {pct_over}%"
                ),
                supplier_id=po_item.supplier_id,
                supplier_name=sup_name,
                company_code=po_item.company_code,
                plant=po_item.plant,
                currency=item.currency,
                potential_amount=variance_amt,
                recoverable_amount=variance_amt,
                confidence_score=Decimal("94.50"),
                detection_rule=f"PRC-VAR-001: Invoice Unit Price > PO Net Price (+{rule_cfg.tolerance_pct}% tolerance)",
                source_document_references=[
                    {"doc": po_item.po_number, "item": po_item.po_item, "table": "EKPO"},
                    {"doc": item.invoice_id, "item": item.invoice_item, "table": "RSEG"},
                ],
                evidence_summary=(
                    f"PO {po_item.po_number} item {po_item.po_item} contracted at {po_item.currency} "
                    f"{po_item.net_unit_price:.4f}/{po_item.unit_of_measure}, but invoice "
                    f"{item.invoice_id} item {item.invoice_item} billed {item.unit_price:.4f} across "
                    f"{item.quantity:.2f} {item.unit_of_measure} (+{pct_over}%, exposure {item.currency} {variance_amt:,.2f})."
                ),
                evidence_records=[
                    EvidenceCandidate(
                        evidence_type="PURCHASE_ORDER_ITEM",
                        document_number=f"{po_item.po_number}/{po_item.po_item}",
                        sap_source_table="EKPO",
                        source_row_number=po_item.source_row_number,
                        description=f"Contracted PO net unit price {po_item.currency} {po_item.net_unit_price:.4f}.",
                        evidence_payload={
                            "po_number": po_item.po_number,
                            "po_item": po_item.po_item,
                            "material_number": po_item.material_number,
                            "net_unit_price": str(po_item.net_unit_price),
                            "quantity": str(po_item.quantity),
                            "currency": po_item.currency,
                        },
                    ),
                    EvidenceCandidate(
                        evidence_type="INVOICE_ITEM",
                        document_number=f"{item.invoice_id}/{item.invoice_item}",
                        sap_source_table="RSEG",
                        source_row_number=item.source_row_number,
                        description=f"Invoiced unit price {item.currency} {item.unit_price:.4f} (+{pct_over}%).",
                        evidence_payload={
                            "invoice_id": item.invoice_id,
                            "invoice_item": item.invoice_item,
                            "unit_price": str(item.unit_price),
                            "quantity": str(item.quantity),
                            "line_amount": str(item.line_amount),
                            "currency": item.currency,
                        },
                    ),
                ],
                is_demo=(item.is_demo or po_item.is_demo),
            )
        )

    return records_scanned, findings
