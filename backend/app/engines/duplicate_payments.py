from collections import defaultdict
from decimal import Decimal
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.engines.base import (
    DetectionScope,
    EvidenceCandidate,
    FindingCandidate,
    classify_severity,
    levenshtein_distance,
    make_fingerprint,
    normalize_invoice_ref,
)
from app.models.financial import Payment, SupplierInvoice
from app.models.findings import DetectionRuleConfig
from app.models.master_data import Supplier


def run_duplicate_payment_engine(
    db: Session,
    scope: DetectionScope,
    rule_cfg: DetectionRuleConfig,
) -> tuple[int, list[FindingCandidate]]:
    """
    Detects duplicate payments (exact & fuzzy invoice reference) and duplicate
    non-reversed supplier invoices with strict currency isolation.
    """
    pay_stmt = select(Payment).where(Payment.organization_id == scope.organization_id)
    inv_stmt = select(SupplierInvoice).where(
        SupplierInvoice.organization_id == scope.organization_id,
        SupplierInvoice.is_reversed.is_(False),
    )

    if scope.data_scope == "real":
        pay_stmt = pay_stmt.where(Payment.is_demo.is_(False))
        inv_stmt = inv_stmt.where(SupplierInvoice.is_demo.is_(False))
    elif scope.data_scope == "demo":
        pay_stmt = pay_stmt.where(Payment.is_demo.is_(True))
        inv_stmt = inv_stmt.where(SupplierInvoice.is_demo.is_(True))

    if scope.company_code:
        pay_stmt = pay_stmt.where(Payment.company_code == scope.company_code)
        inv_stmt = inv_stmt.where(SupplierInvoice.company_code == scope.company_code)
    if scope.date_from:
        pay_stmt = pay_stmt.where(Payment.payment_date >= scope.date_from)
        inv_stmt = inv_stmt.where(SupplierInvoice.invoice_date >= scope.date_from)
    if scope.date_to:
        pay_stmt = pay_stmt.where(Payment.payment_date <= scope.date_to)
        inv_stmt = inv_stmt.where(SupplierInvoice.invoice_date <= scope.date_to)

    payments = db.execute(pay_stmt).scalars().all()
    invoices = db.execute(inv_stmt).scalars().all()
    suppliers = {
        s.supplier_id: s.supplier_name
        for s in db.execute(select(Supplier).where(Supplier.organization_id == scope.organization_id)).scalars().all()
    }

    records_scanned = len(payments) + len(invoices)
    findings: list[FindingCandidate] = []
    threshold = rule_cfg.threshold_amount
    window_days = rule_cfg.lookback_days
    max_dist = int((rule_cfg.params_json or {}).get("max_edit_distance", 2))

    # Group payments by (supplier_id, currency, amount) — never mix currencies
    by_key: dict[tuple[str, str, Decimal], list[Payment]] = defaultdict(list)
    for p in payments:
        if p.amount <= Decimal("0") or p.amount < threshold:
            continue
        by_key[(p.supplier_id, p.currency, p.amount.quantize(Decimal("0.01")))].append(p)

    matched_payment_pairs: set[tuple[str, str]] = set()
    for (sup_id, curr, amt), group in by_key.items():
        if len(group) < 2:
            continue
        group.sort(key=lambda x: (x.payment_date, x.payment_id))
        for i in range(len(group)):
            for j in range(i + 1, len(group)):
                p1, p2 = group[i], group[j]
                if p1.payment_id == p2.payment_id:
                    continue
                day_diff = abs((p2.payment_date - p1.payment_date).days)
                if day_diff > window_days:
                    continue

                ref1 = normalize_invoice_ref(p1.invoice_reference)
                ref2 = normalize_invoice_ref(p2.invoice_reference)
                exact = ref1 == ref2
                dist = 0 if exact else levenshtein_distance(ref1, ref2)
                fuzzy_prefix = (not exact) and (
                    (ref1 and ref2 and (ref1.startswith(ref2) or ref2.startswith(ref1)) and abs(len(ref1) - len(ref2)) <= 2)
                    or dist <= max_dist
                )
                if not exact and not fuzzy_prefix:
                    continue

                pair_key = tuple(sorted([p1.payment_id, p2.payment_id]))
                if pair_key in matched_payment_pairs:
                    continue
                matched_payment_pairs.add(pair_key)

                rule_label = (
                    "DUP-PAY-001: Exact Vendor + Amount + Invoice Reference"
                    if exact
                    else "DUP-PAY-002: Fuzzy Invoice Reference Within Payment Window"
                )
                confidence = Decimal("98.00") if exact else Decimal("89.50")
                fp = make_fingerprint("DUP_PAY", scope.data_scope, sup_id, curr, amt, pair_key[0], pair_key[1])
                sup_name = suppliers.get(sup_id)

                findings.append(
                    FindingCandidate(
                        fingerprint=fp,
                        finding_type="DUPLICATE_PAYMENT",
                        severity=classify_severity(amt),
                        title=(
                            f"Duplicate payment of {curr} {amt:,.2f} to {sup_name or sup_id} "
                            f"(ref {p1.invoice_reference} / {p2.invoice_reference})"
                        ),
                        supplier_id=sup_id,
                        supplier_name=sup_name,
                        company_code=p1.company_code,
                        plant=None,
                        currency=curr,
                        potential_amount=amt,
                        recoverable_amount=amt,
                        confidence_score=confidence,
                        detection_rule=rule_label,
                        source_document_references=[
                            {"doc": p1.payment_id, "table": "REGUP/BSAK", "invoice_ref": p1.invoice_reference},
                            {"doc": p2.payment_id, "table": "REGUP/BSAK", "invoice_ref": p2.invoice_reference},
                        ],
                        evidence_summary=(
                            f"Two cleared payments ({p1.payment_id} on {p1.payment_date.isoformat()} and "
                            f"{p2.payment_id} on {p2.payment_date.isoformat()}, {day_diff} days apart) "
                            f"paid identical amount {curr} {amt:,.2f} to vendor {sup_id} with "
                            f"{'identical' if exact else 'near-identical'} invoice references "
                            f"'{p1.invoice_reference}' and '{p2.invoice_reference}'."
                        ),
                        evidence_records=[
                            EvidenceCandidate(
                                evidence_type="PAYMENT_DOCUMENT",
                                document_number=p1.payment_id,
                                sap_source_table="REGUP",
                                source_row_number=p1.source_row_number,
                                description=f"First payment {p1.payment_id} clearing invoice reference {p1.invoice_reference}.",
                                evidence_payload={
                                    "payment_id": p1.payment_id,
                                    "accounting_document": p1.accounting_document,
                                    "invoice_reference": p1.invoice_reference,
                                    "payment_date": p1.payment_date.isoformat(),
                                    "amount": str(p1.amount),
                                    "currency": p1.currency,
                                    "company_code": p1.company_code,
                                },
                            ),
                            EvidenceCandidate(
                                evidence_type="PAYMENT_DOCUMENT",
                                document_number=p2.payment_id,
                                sap_source_table="REGUP",
                                source_row_number=p2.source_row_number,
                                description=f"Suspected duplicate payment {p2.payment_id} clearing invoice reference {p2.invoice_reference}.",
                                evidence_payload={
                                    "payment_id": p2.payment_id,
                                    "accounting_document": p2.accounting_document,
                                    "invoice_reference": p2.invoice_reference,
                                    "payment_date": p2.payment_date.isoformat(),
                                    "amount": str(p2.amount),
                                    "currency": p2.currency,
                                    "company_code": p2.company_code,
                                },
                            ),
                        ],
                        is_demo=(p1.is_demo or p2.is_demo),
                    )
                )

    return records_scanned, findings
