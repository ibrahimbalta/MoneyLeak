from collections import defaultdict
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
from app.models.financial import GoodsReceipt, InvoiceItem, PurchaseOrderItem, SupplierInvoice
from app.models.findings import DetectionRuleConfig
from app.models.master_data import Supplier


def run_gr_ir_mismatch_engine(
    db: Session,
    scope: DetectionScope,
    rule_cfg: DetectionRuleConfig,
) -> tuple[int, list[FindingCandidate]]:
    """
    Reconciles net Goods Receipt quantities (movement 101 minus 102/122 reversals)
    against net Invoiced quantities (RSEG, excluding reversed invoices) per PO item.
    """
    po_stmt = select(PurchaseOrderItem).where(PurchaseOrderItem.organization_id == scope.organization_id)
    gr_stmt = select(GoodsReceipt).where(GoodsReceipt.organization_id == scope.organization_id)
    inv_item_stmt = select(InvoiceItem).where(InvoiceItem.organization_id == scope.organization_id)
    inv_hdr_stmt = select(SupplierInvoice).where(SupplierInvoice.organization_id == scope.organization_id)

    if scope.data_scope == "real":
        po_stmt = po_stmt.where(PurchaseOrderItem.is_demo.is_(False))
        gr_stmt = gr_stmt.where(GoodsReceipt.is_demo.is_(False))
        inv_item_stmt = inv_item_stmt.where(InvoiceItem.is_demo.is_(False))
        inv_hdr_stmt = inv_hdr_stmt.where(SupplierInvoice.is_demo.is_(False))
    elif scope.data_scope == "demo":
        po_stmt = po_stmt.where(PurchaseOrderItem.is_demo.is_(True))
        gr_stmt = gr_stmt.where(GoodsReceipt.is_demo.is_(True))
        inv_item_stmt = inv_item_stmt.where(InvoiceItem.is_demo.is_(True))
        inv_hdr_stmt = inv_hdr_stmt.where(SupplierInvoice.is_demo.is_(True))

    if scope.company_code:
        po_stmt = po_stmt.where(PurchaseOrderItem.company_code == scope.company_code)

    po_items = db.execute(po_stmt).scalars().all()
    grs = db.execute(gr_stmt).scalars().all()
    inv_items = db.execute(inv_item_stmt).scalars().all()
    inv_headers = {h.invoice_id: h for h in db.execute(inv_hdr_stmt).scalars().all()}
    suppliers = {
        s.supplier_id: s.supplier_name
        for s in db.execute(select(Supplier).where(Supplier.organization_id == scope.organization_id)).scalars().all()
    }

    records_scanned = len(po_items) + len(grs) + len(inv_items)
    po_map = {(p.po_number, p.po_item): p for p in po_items}

    net_gr: dict[tuple[str, str], Decimal] = defaultdict(lambda: Decimal("0"))
    gr_docs: dict[tuple[str, str], list[GoodsReceipt]] = defaultdict(list)
    for g in grs:
        key = (g.po_number, g.po_item)
        qty_abs = abs(g.quantity)
        if g.movement_type in ("102", "122", "161"):
            net_gr[key] -= qty_abs
        else:
            net_gr[key] += qty_abs
        gr_docs[key].append(g)

    net_inv: dict[tuple[str, str], Decimal] = defaultdict(lambda: Decimal("0"))
    inv_docs: dict[tuple[str, str], list[InvoiceItem]] = defaultdict(list)
    for it in inv_items:
        if not it.po_number or not it.po_item:
            continue
        hdr = inv_headers.get(it.invoice_id)
        if hdr and hdr.is_reversed:
            continue
        key = (it.po_number, it.po_item)
        net_inv[key] += it.quantity
        inv_docs[key].append(it)

    threshold = rule_cfg.threshold_amount
    findings: list[FindingCandidate] = []

    for key, inv_qty in net_inv.items():
        po_item = po_map.get(key)
        if not po_item:
            continue
        gr_qty = net_gr.get(key, Decimal("0"))
        if inv_qty <= gr_qty:
            continue

        excess_qty = inv_qty - gr_qty
        exposure = (excess_qty * po_item.net_unit_price).quantize(Decimal("0.01"))
        if exposure < threshold:
            continue

        sup_name = suppliers.get(po_item.supplier_id)
        fp = make_fingerprint("GRIR", scope.data_scope, po_item.po_number, po_item.po_item)
        sample_gr = gr_docs[key][:2]
        sample_inv = inv_docs[key][:2]

        evidence: list[EvidenceCandidate] = [
            EvidenceCandidate(
                evidence_type="GOODS_RECEIPT",
                document_number=f"{g.material_document}/{g.document_item}",
                sap_source_table="MATDOC/MSEG",
                source_row_number=g.source_row_number,
                description=f"Movement {g.movement_type} qty {g.quantity} {g.unit_of_measure} posted {g.posting_date.isoformat()}.",
                evidence_payload={
                    "material_document": g.material_document,
                    "movement_type": g.movement_type,
                    "quantity": str(g.quantity),
                    "reversal_reference": g.reversal_reference,
                },
            )
            for g in sample_gr
        ]
        evidence.extend(
            EvidenceCandidate(
                evidence_type="INVOICE_ITEM",
                document_number=f"{it.invoice_id}/{it.invoice_item}",
                sap_source_table="RSEG",
                source_row_number=it.source_row_number,
                description=f"Invoiced qty {it.quantity} {it.unit_of_measure} at {it.currency} {it.unit_price}.",
                evidence_payload={
                    "invoice_id": it.invoice_id,
                    "quantity": str(it.quantity),
                    "unit_price": str(it.unit_price),
                    "line_amount": str(it.line_amount),
                },
            )
            for it in sample_inv
        )

        findings.append(
            FindingCandidate(
                fingerprint=fp,
                finding_type="GR_IR_MISMATCH",
                severity=classify_severity(exposure),
                title=(
                    f"Over-invoiced PO {po_item.po_number}/{po_item.po_item}: "
                    f"invoiced {inv_qty:.2f} vs net GR {gr_qty:.2f} {po_item.unit_of_measure}"
                ),
                supplier_id=po_item.supplier_id,
                supplier_name=sup_name,
                company_code=po_item.company_code,
                plant=po_item.plant,
                currency=po_item.currency,
                potential_amount=exposure,
                recoverable_amount=exposure,
                confidence_score=Decimal("91.00"),
                detection_rule="GRIR-001: Net Invoiced Qty > Net GR Qty (Incl. 102/122 Reversals)",
                source_document_references=[
                    {"doc": po_item.po_number, "item": po_item.po_item, "table": "EKPO"},
                    *[{"doc": g.material_document, "table": "MATDOC"} for g in sample_gr],
                    *[{"doc": it.invoice_id, "table": "RSEG"} for it in sample_inv],
                ],
                evidence_summary=(
                    f"PO {po_item.po_number}/{po_item.po_item} has net goods receipt of {gr_qty:.2f} "
                    f"{po_item.unit_of_measure} (after reversals), but supplier invoiced {inv_qty:.2f} "
                    f"{po_item.unit_of_measure}. Excess quantity of {excess_qty:.2f} at PO unit price "
                    f"{po_item.currency} {po_item.net_unit_price:.4f} yields {po_item.currency} {exposure:,.2f} exposure."
                ),
                evidence_records=evidence,
                is_demo=po_item.is_demo,
            )
        )

    return records_scanned, findings
