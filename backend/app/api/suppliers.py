from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import AuthContext, require_permission
from app.models.financial import Payment, PurchaseOrder, SupplierInvoice
from app.models.findings import Finding
from app.models.master_data import Supplier

router = APIRouter(prefix="/api/v1/suppliers", tags=["Suppliers"])


@router.get("")
def list_suppliers(
    search: Optional[str] = Query(None),
    currency: Optional[str] = Query(None),
    risk_tier: Optional[str] = Query(None),
    ctx: AuthContext = Depends(require_permission("suppliers:view")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Supplier)
        .where(Supplier.organization_id == ctx.organization_id)
        .order_by(Supplier.supplier_name)
    )
    if currency:
        stmt = stmt.where(Supplier.currency == currency.upper())
    if risk_tier:
        stmt = stmt.where(Supplier.risk_tier == risk_tier.upper())

    suppliers = db.execute(stmt).scalars().all()
    findings = db.execute(
        select(Finding).where(Finding.organization_id == ctx.organization_id)
    ).scalars().all()

    f_by_sup: dict[str, dict] = {}
    for f in findings:
        b = f_by_sup.setdefault(
            f.supplier_id,
            {"open_findings": 0, "potential_amount": Decimal("0.00"), "recovered_amount": Decimal("0.00")},
        )
        if f.finding_status not in ("RECOVERED", "REJECTED", "CLOSED"):
            b["open_findings"] += 1
        b["potential_amount"] += f.potential_amount
        b["recovered_amount"] += f.recovered_amount

    items = []
    for s in suppliers:
        if search:
            q = search.strip().lower()
            if q not in s.supplier_name.lower() and q not in s.supplier_id.lower():
                continue
        agg = f_by_sup.get(
            s.supplier_id,
            {"open_findings": 0, "potential_amount": Decimal("0.00"), "recovered_amount": Decimal("0.00")},
        )
        items.append({
            "id": str(s.id),
            "supplier_id": s.supplier_id,
            "supplier_name": s.supplier_name,
            "country": s.country,
            "tax_identifier": s.tax_identifier,
            "currency": s.currency,
            "payment_terms": s.payment_terms,
            "category": s.category,
            "risk_tier": s.risk_tier,
            "open_findings": agg["open_findings"],
            "potential_leakage": str(agg["potential_amount"].quantize(Decimal("0.01"))),
            "recovered_amount": str(agg["recovered_amount"].quantize(Decimal("0.01"))),
            "is_demo": s.is_demo,
        })
    return {"items": items, "total": len(items)}


@router.get("/{supplier_code}")
def get_supplier_detail(
    supplier_code: str,
    ctx: AuthContext = Depends(require_permission("suppliers:view")),
    db: Session = Depends(get_db),
):
    sup = db.execute(
        select(Supplier).where(
            Supplier.organization_id == ctx.organization_id,
            Supplier.supplier_id == supplier_code,
        )
    ).scalar_one_or_none()
    if not sup:
        raise HTTPException(status_code=404, detail="Supplier not found.")

    findings = db.execute(
        select(Finding)
        .where(Finding.organization_id == ctx.organization_id, Finding.supplier_id == sup.supplier_id)
        .order_by(desc(Finding.created_at))
    ).scalars().all()

    pos = db.execute(
        select(PurchaseOrder)
        .where(PurchaseOrder.organization_id == ctx.organization_id, PurchaseOrder.supplier_id == sup.supplier_id)
        .order_by(desc(PurchaseOrder.document_date))
        .limit(20)
    ).scalars().all()

    invoices = db.execute(
        select(SupplierInvoice)
        .where(SupplierInvoice.organization_id == ctx.organization_id, SupplierInvoice.supplier_id == sup.supplier_id)
        .order_by(desc(SupplierInvoice.invoice_date))
        .limit(20)
    ).scalars().all()

    payments = db.execute(
        select(Payment)
        .where(Payment.organization_id == ctx.organization_id, Payment.supplier_id == sup.supplier_id)
        .order_by(desc(Payment.payment_date))
        .limit(20)
    ).scalars().all()

    return {
        "supplier": {
            "id": str(sup.id),
            "supplier_id": sup.supplier_id,
            "supplier_name": sup.supplier_name,
            "country": sup.country,
            "tax_identifier": sup.tax_identifier,
            "currency": sup.currency,
            "payment_terms": sup.payment_terms,
            "category": sup.category,
            "risk_tier": sup.risk_tier,
            "is_demo": sup.is_demo,
        },
        "findings": [
            {
                "id": str(f.id),
                "finding_code": f.finding_code,
                "finding_type": f.finding_type,
                "severity": f.severity,
                "title": f.title,
                "currency": f.currency,
                "potential_amount": str(f.potential_amount.quantize(Decimal("0.01"))),
                "recovered_amount": str(f.recovered_amount.quantize(Decimal("0.01"))),
                "finding_status": f.finding_status,
                "is_demo": f.is_demo,
            }
            for f in findings
        ],
        "recent_purchase_orders": [
            {
                "po_number": p.po_number,
                "company_code": p.company_code,
                "plant": p.plant,
                "currency": p.currency,
                "document_date": p.document_date.isoformat(),
                "total_net_value": str(p.total_net_value.quantize(Decimal("0.01"))) if p.total_net_value else None,
            }
            for p in pos
        ],
        "recent_invoices": [
            {
                "invoice_id": inv.invoice_id,
                "invoice_reference": inv.invoice_reference,
                "invoice_date": inv.invoice_date.isoformat(),
                "gross_amount": str(inv.gross_amount.quantize(Decimal("0.01"))),
                "currency": inv.currency,
                "is_reversed": inv.is_reversed,
            }
            for inv in invoices
        ],
        "recent_payments": [
            {
                "payment_id": pay.payment_id,
                "invoice_reference": pay.invoice_reference,
                "payment_date": pay.payment_date.isoformat(),
                "amount": str(pay.amount.quantize(Decimal("0.01"))),
                "currency": pay.currency,
            }
            for pay in payments
        ],
    }
