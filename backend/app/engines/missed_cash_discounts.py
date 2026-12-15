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
from app.models.financial import Payment, SupplierInvoice
from app.models.findings import DetectionRuleConfig
from app.models.master_data import PaymentTerm, Supplier


def run_missed_cash_discount_engine(
    db: Session,
    scope: DetectionScope,
    rule_cfg: DetectionRuleConfig,
) -> tuple[int, list[FindingCandidate]]:
    """
    Identifies supplier invoices eligible for T052 early-payment cash discounts
    that were paid after the discount cutoff at full undiscounted gross value.
    """
    pay_stmt = select(Payment).where(Payment.organization_id == scope.organization_id)
    inv_stmt = select(SupplierInvoice).where(
        SupplierInvoice.organization_id == scope.organization_id,
        SupplierInvoice.is_reversed.is_(False),
    )
    sup_stmt = select(Supplier).where(Supplier.organization_id == scope.organization_id)
    pt_stmt = select(PaymentTerm).where(PaymentTerm.organization_id == scope.organization_id)

    if scope.data_scope == "real":
        pay_stmt = pay_stmt.where(Payment.is_demo.is_(False))
        inv_stmt = inv_stmt.where(SupplierInvoice.is_demo.is_(False))
    elif scope.data_scope == "demo":
        pay_stmt = pay_stmt.where(Payment.is_demo.is_(True))
        inv_stmt = inv_stmt.where(SupplierInvoice.is_demo.is_(True))

    if scope.company_code:
        pay_stmt = pay_stmt.where(Payment.company_code == scope.company_code)
        inv_stmt = inv_stmt.where(SupplierInvoice.company_code == scope.company_code)

    payments = db.execute(pay_stmt).scalars().all()
    invoices = db.execute(inv_stmt).scalars().all()
    suppliers = {s.supplier_id: s for s in db.execute(sup_stmt).scalars().all()}
    terms = {t.payment_term_code: t for t in db.execute(pt_stmt).scalars().all()}

    inv_map = {(inv.supplier_id, inv.invoice_reference): inv for inv in invoices}
    records_scanned = len(payments) + len(invoices)
    threshold = rule_cfg.threshold_amount
    findings: list[FindingCandidate] = []

    for pay in payments:
        inv = inv_map.get((pay.supplier_id, pay.invoice_reference))
        if not inv or inv.currency != pay.currency:
            continue
        sup = suppliers.get(pay.supplier_id)
        if not sup or not sup.payment_terms:
            continue
        term = terms.get(sup.payment_terms)
        if not term or term.discount_percentage <= Decimal("0") or term.discount_days <= 0:
            continue

        days_to_pay = (pay.payment_date - inv.invoice_date).days
        if days_to_pay <= term.discount_days:
            continue

        # Confirm full gross amount was paid (i.e. discount was NOT taken)
        expected_discounted = (
            inv.gross_amount * (Decimal("1") - term.discount_percentage / Decimal("100"))
        ).quantize(Decimal("0.01"))
        if pay.amount <= expected_discounted + Decimal("1.00"):
            continue

        missed_discount = (inv.gross_amount * (term.discount_percentage / Decimal("100"))).quantize(Decimal("0.01"))
        if missed_discount < threshold:
            continue

        fp = make_fingerprint("MCD", scope.data_scope, pay.payment_id, inv.invoice_id)
        findings.append(
            FindingCandidate(
                fingerprint=fp,
                finding_type="MISSED_CASH_DISCOUNT",
                severity=classify_severity(missed_discount),
                title=(
                    f"Missed {term.discount_percentage:.1f}% cash discount ({term.payment_term_code}) "
                    f"on invoice {inv.invoice_reference} (paid in {days_to_pay}d)"
                ),
                supplier_id=pay.supplier_id,
                supplier_name=sup.supplier_name,
                company_code=pay.company_code,
                plant=None,
                currency=pay.currency,
                potential_amount=missed_discount,
                recoverable_amount=Decimal("0.00"),  # Process leakage, typically non-recoverable retroactively
                confidence_score=Decimal("93.00"),
                detection_rule=f"MCD-001: Payment Date > {term.discount_days}d Cutoff on Term {term.payment_term_code}",
                source_document_references=[
                    {"doc": inv.invoice_id, "table": "RBKP"},
                    {"doc": pay.payment_id, "table": "REGUP"},
                ],
                evidence_summary=(
                    f"Invoice {inv.invoice_reference} (dated {inv.invoice_date.isoformat()}, gross "
                    f"{inv.currency} {inv.gross_amount:,.2f}) was eligible for a {term.discount_percentage:.2f}% "
                    f"discount if paid within {term.discount_days} days ({term.payment_term_code}). "
                    f"Payment {pay.payment_id} executed on {pay.payment_date.isoformat()} ({days_to_pay} days) "
                    f"at full amount {pay.currency} {pay.amount:,.2f}, forgoing {pay.currency} {missed_discount:,.2f}."
                ),
                evidence_records=[
                    EvidenceCandidate(
                        evidence_type="PAYMENT_DOCUMENT",
                        document_number=pay.payment_id,
                        sap_source_table="REGUP",
                        source_row_number=pay.source_row_number,
                        description=f"Late undiscounted payment {pay.payment_id} ({days_to_pay} days after invoice).",
                        evidence_payload={
                            "payment_id": pay.payment_id,
                            "invoice_reference": pay.invoice_reference,
                            "invoice_date": inv.invoice_date.isoformat(),
                            "payment_date": pay.payment_date.isoformat(),
                            "days_to_pay": days_to_pay,
                            "payment_term": term.payment_term_code,
                            "discount_days": term.discount_days,
                            "discount_percentage": str(term.discount_percentage),
                            "missed_discount": str(missed_discount),
                            "currency": pay.currency,
                        },
                    )
                ],
                is_demo=(pay.is_demo or inv.is_demo),
            )
        )

    return records_scanned, findings
