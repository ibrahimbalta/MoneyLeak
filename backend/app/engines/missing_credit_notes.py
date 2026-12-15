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
from app.models.financial import CreditNote, PurchaseOrderItem, ReturnRecord
from app.models.findings import DetectionRuleConfig
from app.models.master_data import Supplier


def run_missing_credit_note_engine(
    db: Session,
    scope: DetectionScope,
    rule_cfg: DetectionRuleConfig,
) -> tuple[int, list[FindingCandidate]]:
    """
    Detects return-to-vendor deliveries (movement 122/161) aged past `lookback_days`
    with no matching vendor credit note.
    """
    ret_stmt = select(ReturnRecord).where(ReturnRecord.organization_id == scope.organization_id)
    cn_stmt = select(CreditNote).where(CreditNote.organization_id == scope.organization_id)
    po_stmt = select(PurchaseOrderItem).where(PurchaseOrderItem.organization_id == scope.organization_id)

    if scope.data_scope == "real":
        ret_stmt = ret_stmt.where(ReturnRecord.is_demo.is_(False))
        cn_stmt = cn_stmt.where(CreditNote.is_demo.is_(False))
        po_stmt = po_stmt.where(PurchaseOrderItem.is_demo.is_(False))
    elif scope.data_scope == "demo":
        ret_stmt = ret_stmt.where(ReturnRecord.is_demo.is_(True))
        cn_stmt = cn_stmt.where(CreditNote.is_demo.is_(True))
        po_stmt = po_stmt.where(PurchaseOrderItem.is_demo.is_(True))

    if scope.company_code:
        po_stmt = po_stmt.where(PurchaseOrderItem.company_code == scope.company_code)

    returns = db.execute(ret_stmt).scalars().all()
    credit_notes = db.execute(cn_stmt).scalars().all()
    po_items = db.execute(po_stmt).scalars().all()
    suppliers = {
        s.supplier_id: s.supplier_name
        for s in db.execute(select(Supplier).where(Supplier.organization_id == scope.organization_id)).scalars().all()
    }

    records_scanned = len(returns) + len(credit_notes)
    po_map = {(p.po_number, p.po_item): p for p in po_items}

    cn_by_supplier: dict[str, list[CreditNote]] = defaultdict(list)
    for cn in credit_notes:
        cn_by_supplier[cn.supplier_id].append(cn)

    min_age_days = rule_cfg.lookback_days
    threshold = rule_cfg.threshold_amount
    findings: list[FindingCandidate] = []

    for ret in returns:
        po_item = po_map.get((ret.po_number, ret.po_item))
        if scope.company_code and not po_item:
            continue
        age_days = (scope.as_of_date - ret.posting_date).days
        if age_days < min_age_days:
            continue

        expected_amt = (
            (abs(ret.quantity) * po_item.net_unit_price).quantize(Decimal("0.01"))
            if po_item
            else Decimal("0.00")
        )
        curr = po_item.currency if po_item else "EUR"
        cc = po_item.company_code if po_item else (scope.company_code or "1000")
        plant = po_item.plant if po_item else None

        if expected_amt < threshold:
            continue

        # Check whether a credit note from this supplier posted on/after return date covers this amount
        matched_cn = None
        for cn in cn_by_supplier.get(ret.supplier_id, []):
            if cn.currency != curr:
                continue
            if cn.posting_date >= ret.posting_date and abs(cn.amount - expected_amt) <= Decimal("1.00"):
                matched_cn = cn
                break
        if matched_cn:
            continue

        sup_name = suppliers.get(ret.supplier_id)
        fp = make_fingerprint("MCN", scope.data_scope, ret.return_document, ret.po_number, ret.po_item)

        findings.append(
            FindingCandidate(
                fingerprint=fp,
                finding_type="MISSING_CREDIT_NOTE",
                severity=classify_severity(expected_amt),
                title=(
                    f"Uncredited vendor return {ret.return_document} ({age_days} days old) "
                    f"for {sup_name or ret.supplier_id}"
                ),
                supplier_id=ret.supplier_id,
                supplier_name=sup_name,
                company_code=cc,
                plant=plant,
                currency=curr,
                potential_amount=expected_amt,
                recoverable_amount=expected_amt,
                confidence_score=Decimal("90.50"),
                detection_rule=f"MCN-001: Return Delivery > {min_age_days} Days Without Credit Note",
                source_document_references=[
                    {"doc": ret.return_document, "table": "MATDOC/MSEG"},
                    {"doc": ret.po_number, "item": ret.po_item, "table": "EKPO"},
                ],
                evidence_summary=(
                    f"Return document {ret.return_document} posted on {ret.posting_date.isoformat()} "
                    f"({age_days} days ago) returned {ret.quantity:.2f} units against PO "
                    f"{ret.po_number}/{ret.po_item} (reason: {ret.reason_code or 'N/A'}). "
                    f"No matching supplier credit note of {curr} {expected_amt:,.2f} was found."
                ),
                evidence_records=[
                    EvidenceCandidate(
                        evidence_type="RETURN_DOCUMENT",
                        document_number=ret.return_document,
                        sap_source_table="MATDOC",
                        source_row_number=ret.source_row_number,
                        description=f"Return-to-vendor document {ret.return_document} ({ret.quantity} units).",
                        evidence_payload={
                            "return_document": ret.return_document,
                            "po_number": ret.po_number,
                            "po_item": ret.po_item,
                            "quantity": str(ret.quantity),
                            "posting_date": ret.posting_date.isoformat(),
                            "reason_code": ret.reason_code,
                            "expected_credit_amount": str(expected_amt),
                            "currency": curr,
                        },
                    )
                ],
                is_demo=ret.is_demo,
            )
        )

    return records_scanned, findings
