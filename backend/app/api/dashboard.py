from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import AuthContext, get_client_ip, require_permission
from app.models.findings import AnalysisRun, AuditLog, Finding
from app.models.imports import ImportBatch, ImportFile
from app.models.master_data import CompanyCode, Plant, Supplier
from app.services.audit_service import log_audit_event
from app.services.demo_service import clear_demo_data, seed_demo_dataset

router = APIRouter(prefix="/api/v1/dashboard", tags=["Executive Dashboard"])


@router.get("/summary")
def get_dashboard_summary(
    company_code: Optional[str] = Query(None),
    plant: Optional[str] = Query(None),
    supplier_id: Optional[str] = Query(None),
    currency: Optional[str] = Query(None),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    finding_type: Optional[str] = Query(None),
    finding_status: Optional[str] = Query(None),
    data_scope: str = Query("all", pattern="^(all|real|demo)$"),
    ctx: AuthContext = Depends(require_permission("dashboard:view")),
    db: Session = Depends(get_db),
):
    org_id = ctx.organization_id

    stmt = select(Finding).where(Finding.organization_id == org_id)
    if data_scope == "real":
        stmt = stmt.where(Finding.is_demo.is_(False))
    elif data_scope == "demo":
        stmt = stmt.where(Finding.is_demo.is_(True))
    if company_code:
        stmt = stmt.where(Finding.company_code == company_code)
    if plant:
        stmt = stmt.where(Finding.plant == plant)
    if supplier_id:
        stmt = stmt.where(Finding.supplier_id == supplier_id)
    if currency:
        stmt = stmt.where(Finding.currency == currency.upper())
    if finding_type:
        stmt = stmt.where(Finding.finding_type == finding_type)
    if finding_status:
        stmt = stmt.where(Finding.finding_status == finding_status)
    if date_from:
        stmt = stmt.where(Finding.detected_at >= datetime.combine(date_from, datetime.min.time(), tzinfo=timezone.utc))
    if date_to:
        stmt = stmt.where(Finding.detected_at <= datetime.combine(date_to, datetime.max.time(), tzinfo=timezone.utc))

    findings = db.execute(stmt).scalars().all()

    # Strictly aggregate per currency — never sum different currencies without FX conversion
    totals_by_currency: dict[str, dict[str, Decimal]] = defaultdict(
        lambda: {
            "potential_amount": Decimal("0.00"),
            "validated_amount": Decimal("0.00"),
            "recoverable_amount": Decimal("0.00"),
            "recovered_amount": Decimal("0.00"),
        }
    )
    open_count = 0
    critical_count = 0
    demo_findings_count = 0
    real_findings_count = 0

    category_breakdown: dict[str, dict] = defaultdict(lambda: {"count": 0, "by_currency": defaultdict(lambda: Decimal("0.00"))})
    monthly_trends: dict[str, dict] = defaultdict(lambda: {"potential": Decimal("0.00"), "recovered": Decimal("0.00"), "count": 0})

    finding_currencies = {f.currency for f in findings}
    if currency:
        active_currency = currency.upper()
    elif not finding_currencies or ctx.organization.default_currency in finding_currencies:
        active_currency = ctx.organization.default_currency
    else:
        curr_counts: dict[str, int] = defaultdict(int)
        for f in findings:
            curr_counts[f.currency] += 1
        active_currency = max(curr_counts, key=lambda c: curr_counts[c])

    for f in findings:
        if f.is_demo:
            demo_findings_count += 1
        else:
            real_findings_count += 1

        c_bucket = totals_by_currency[f.currency]
        c_bucket["potential_amount"] += f.potential_amount
        c_bucket["validated_amount"] += f.validated_amount
        c_bucket["recoverable_amount"] += f.recoverable_amount
        c_bucket["recovered_amount"] += f.recovered_amount

        if f.finding_status not in ("RECOVERED", "REJECTED", "CLOSED"):
            open_count += 1
        if f.severity == "CRITICAL" and f.finding_status not in ("REJECTED", "CLOSED"):
            critical_count += 1

        category_breakdown[f.finding_type]["count"] += 1
        category_breakdown[f.finding_type]["by_currency"][f.currency] += f.potential_amount

        # Monthly trends only aggregate within active_currency to preserve currency integrity
        if f.currency == active_currency:
            dt = f.detected_at or f.created_at
            mkey = dt.strftime("%Y-%m") if dt else "2026-01"
            monthly_trends[mkey]["potential"] += f.potential_amount
            monthly_trends[mkey]["recovered"] += f.recovered_amount
            monthly_trends[mkey]["count"] += 1

    # Latest import & latest analysis run
    imp_stmt = select(ImportBatch).where(ImportBatch.organization_id == org_id).order_by(desc(ImportBatch.created_at))
    if data_scope == "real":
        imp_stmt = imp_stmt.where(ImportBatch.is_demo.is_(False))
    elif data_scope == "demo":
        imp_stmt = imp_stmt.where(ImportBatch.is_demo.is_(True))
    latest_import = db.execute(imp_stmt).scalars().first()

    run_stmt = select(AnalysisRun).where(AnalysisRun.organization_id == org_id).order_by(desc(AnalysisRun.created_at))
    if data_scope == "real":
        run_stmt = run_stmt.where(AnalysisRun.is_demo.is_(False))
    elif data_scope == "demo":
        run_stmt = run_stmt.where(AnalysisRun.is_demo.is_(True))
    latest_run = db.execute(run_stmt).scalars().first()

    # Supplier overview counts
    sup_stmt = select(func.count(Supplier.id)).where(Supplier.organization_id == org_id)
    if data_scope == "real":
        sup_stmt = sup_stmt.where(Supplier.is_demo.is_(False))
    elif data_scope == "demo":
        sup_stmt = sup_stmt.where(Supplier.is_demo.is_(True))
    total_suppliers = db.execute(sup_stmt).scalar() or 0

    high_risk_suppliers = (
        db.execute(
            select(func.count(Supplier.id)).where(
                Supplier.organization_id == org_id,
                Supplier.risk_tier == "HIGH",
            )
        ).scalar()
        or 0
    )

    # Filter options from DB
    company_codes = [
        {"code": c.code, "name": c.name, "currency": c.currency, "is_demo": c.is_demo}
        for c in db.execute(
            select(CompanyCode).where(CompanyCode.organization_id == org_id).order_by(CompanyCode.code)
        ).scalars().all()
    ]
    plants = [
        {"code": p.code, "name": p.name, "is_demo": p.is_demo}
        for p in db.execute(
            select(Plant).where(Plant.organization_id == org_id).order_by(Plant.code)
        ).scalars().all()
    ]
    suppliers_opt = [
        {"supplier_id": s.supplier_id, "supplier_name": s.supplier_name, "currency": s.currency}
        for s in db.execute(
            select(Supplier).where(Supplier.organization_id == org_id).order_by(Supplier.supplier_name)
        ).scalars().all()
    ]

    recent_audit = db.execute(
        select(AuditLog)
        .where(AuditLog.organization_id == org_id)
        .order_by(desc(AuditLog.created_at))
        .limit(8)
    ).scalars().all()

    primary_totals = totals_by_currency.get(
        active_currency,
        {
            "potential_amount": Decimal("0.00"),
            "validated_amount": Decimal("0.00"),
            "recoverable_amount": Decimal("0.00"),
            "recovered_amount": Decimal("0.00"),
        },
    )

    # Available currencies across org findings (independent of active currency filter so user can switch freely)
    avail_curr_rows = db.execute(
        select(Finding.currency).where(Finding.organization_id == org_id).distinct()
    ).scalars().all()
    available_currencies = sorted(set(avail_curr_rows) | {ctx.organization.default_currency})

    # Active uploaded files for clear dataset provenance on Dashboard & Findings
    active_files = db.execute(
        select(ImportFile)
        .join(ImportBatch, ImportFile.batch_id == ImportBatch.id)
        .where(
            ImportFile.organization_id == org_id,
            ImportBatch.is_demo.is_(False),
            ImportBatch.status.in_(["COMPLETED", "COMPLETED_WITH_ERRORS"]),
        )
        .order_by(desc(ImportFile.created_at))
        .limit(20)
    ).scalars().all()
    seen_names: list[str] = []
    for f_obj in active_files:
        if f_obj.original_filename not in seen_names:
            seen_names.append(f_obj.original_filename)

    return {
        "active_currency": active_currency,
        "available_currencies": available_currencies,
        "has_demo_data": demo_findings_count > 0,
        "demo_findings_count": demo_findings_count,
        "real_findings_count": real_findings_count,
        "active_dataset": {
            "file_count": len(seen_names),
            "filenames": seen_names[:10],
            "uploaded_at": active_files[0].created_at.isoformat() if active_files else None,
            "is_demo_only": len(seen_names) == 0 and demo_findings_count > 0,
        },
        "kpis": {
            "currency": active_currency,
            "total_potential_leakage": str(primary_totals["potential_amount"].quantize(Decimal("0.01"))),
            "validated_leakage": str(primary_totals["validated_amount"].quantize(Decimal("0.01"))),
            "recoverable_amount": str(primary_totals["recoverable_amount"].quantize(Decimal("0.01"))),
            "recovered_amount": str(primary_totals["recovered_amount"].quantize(Decimal("0.01"))),
            "open_findings": open_count,
            "critical_findings": critical_count,
            "total_findings": len(findings),
        },
        "totals_by_currency": {
            curr: {k: str(v.quantize(Decimal("0.01"))) for k, v in vals.items()}
            for curr, vals in totals_by_currency.items()
        },
        "latest_import": (
            {
                "id": str(latest_import.id),
                "data_category": latest_import.data_category,
                "status": latest_import.status,
                "imported_rows": latest_import.imported_rows,
                "total_rows": latest_import.total_rows,
                "created_at": latest_import.created_at.isoformat(),
                "is_demo": latest_import.is_demo,
            }
            if latest_import
            else None
        ),
        "latest_analysis_run": (
            {
                "id": str(latest_run.id),
                "run_code": latest_run.run_code,
                "name": latest_run.name,
                "status": latest_run.status,
                "records_scanned": latest_run.records_scanned,
                "findings_generated": latest_run.findings_generated,
                "completed_at": latest_run.completed_at.isoformat() if latest_run.completed_at else None,
                "is_demo": latest_run.is_demo,
            }
            if latest_run
            else None
        ),
        "supplier_overview": {
            "total_suppliers": total_suppliers,
            "high_risk_suppliers": high_risk_suppliers,
        },
        "categories": [
            {
                "finding_type": ftype,
                "count": info["count"],
                "active_currency_amount": str(info["by_currency"].get(active_currency, Decimal("0.00")).quantize(Decimal("0.01"))),
                "by_currency": {c: str(v.quantize(Decimal("0.01"))) for c, v in info["by_currency"].items()},
            }
            for ftype, info in sorted(category_breakdown.items())
        ],
        "monthly_trends": [
            {
                "month": m,
                "potential": float(vals["potential"].quantize(Decimal("0.01"))),
                "recovered": float(vals["recovered"].quantize(Decimal("0.01"))),
                "count": vals["count"],
            }
            for m, vals in sorted(monthly_trends.items())
        ],
        "recent_activity": [
            {
                "id": str(a.id),
                "action": a.action,
                "resource_type": a.resource_type,
                "resource_id": a.resource_id,
                "created_at": a.created_at.isoformat(),
                "metadata": a.metadata_json,
            }
            for a in recent_audit
        ],
        "top_findings": [
            {
                "id": str(f.id),
                "finding_code": f.finding_code,
                "finding_type": f.finding_type,
                "severity": f.severity,
                "title": f.title,
                "supplier_id": f.supplier_id,
                "supplier_name": f.supplier_name,
                "company_code": f.company_code,
                "currency": f.currency,
                "potential_amount": str(f.potential_amount.quantize(Decimal("0.01"))),
                "finding_status": f.finding_status,
                "is_demo": f.is_demo,
            }
            for f in sorted(
                [x for x in findings if x.currency == active_currency],
                key=lambda x: x.potential_amount,
                reverse=True,
            )[:5]
        ],
        "filter_options": {
            "company_codes": company_codes,
            "plants": plants,
            "suppliers": suppliers_opt,
        },
    }


@router.post("/demo/load")
def load_demo_data(
    request: Request,
    ctx: AuthContext = Depends(require_permission("demo:manage")),
    db: Session = Depends(get_db),
):
    counts = seed_demo_dataset(db, ctx.organization_id, ctx.user_id)
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="DEMO_DATASET_LOADED",
        resource_type="organization",
        resource_id=str(ctx.organization_id),
        ip_address=get_client_ip(request),
        metadata=counts,
    )
    db.commit()
    return {"status": "loaded", "counts": counts}


@router.post("/demo/reset")
def reset_demo_data(
    request: Request,
    ctx: AuthContext = Depends(require_permission("demo:manage")),
    db: Session = Depends(get_db),
):
    clear_demo_data(db, ctx.organization_id)
    ctx.organization.demo_mode_enabled = False
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="DEMO_DATASET_CLEARED",
        resource_type="organization",
        resource_id=str(ctx.organization_id),
        ip_address=get_client_ip(request),
    )
    db.commit()
    return {"status": "cleared"}
