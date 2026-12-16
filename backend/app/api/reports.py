from datetime import date
from decimal import Decimal
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.deps import AuthContext, get_client_ip, require_permission
from app.models.findings import ExchangeRate, Finding
from app.services.audit_service import log_audit_event
from app.services.reporting_service import (
    compute_consolidated_summary,
    ensure_default_fx_rates,
    generate_claim_pack_pdf,
    generate_executive_audit_html,
    generate_executive_audit_pdf,
)

router = APIRouter(prefix="/api/v1/reports", tags=["Executive Reporting & FX Consolidation"])


class FxRateUpsertRequest(BaseModel):
    from_currency: str = Field(min_length=3, max_length=3)
    to_currency: str = Field(min_length=3, max_length=3)
    rate: Decimal = Field(gt=Decimal("0"))
    effective_date: date
    source: str = Field(default="Corporate Treasury", min_length=2, max_length=120)


@router.get("/fx-rates")
def list_fx_rates(
    ctx: AuthContext = Depends(require_permission("reports:view")),
    db: Session = Depends(get_db),
):
    ensure_default_fx_rates(db, ctx.organization_id)
    db.commit()
    rows = db.execute(
        select(ExchangeRate)
        .where(ExchangeRate.organization_id == ctx.organization_id)
        .order_by(desc(ExchangeRate.effective_date), ExchangeRate.from_currency, ExchangeRate.to_currency)
    ).scalars().all()
    return {
        "items": [
            {
                "id": str(r.id),
                "from_currency": r.from_currency,
                "to_currency": r.to_currency,
                "rate": str(r.rate),
                "effective_date": r.effective_date.isoformat(),
                "source": r.source,
                "is_active": r.is_active,
            }
            for r in rows
        ]
    }


@router.post("/fx-rates")
def upsert_fx_rate(
    payload: FxRateUpsertRequest,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    src = payload.from_currency.upper()
    dst = payload.to_currency.upper()
    if src == dst:
        raise HTTPException(status_code=400, detail="Source and target currencies must differ.")

    existing = db.execute(
        select(ExchangeRate).where(
            ExchangeRate.organization_id == ctx.organization_id,
            ExchangeRate.from_currency == src,
            ExchangeRate.to_currency == dst,
            ExchangeRate.effective_date == payload.effective_date,
        )
    ).scalar_one_or_none()

    if existing:
        existing.rate = payload.rate
        existing.source = payload.source
        existing.is_active = True
        rec = existing
    else:
        rec = ExchangeRate(
            organization_id=ctx.organization_id,
            from_currency=src,
            to_currency=dst,
            rate=payload.rate,
            effective_date=payload.effective_date,
            source=payload.source,
            is_active=True,
        )
        db.add(rec)
        db.flush()

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="FX_RATE_UPSERTED",
        resource_type="exchange_rate",
        resource_id=str(rec.id),
        ip_address=get_client_ip(request),
        metadata={"pair": f"{src}->{dst}", "rate": str(rec.rate), "effective_date": rec.effective_date.isoformat()},
    )
    db.commit()
    return {"id": str(rec.id), "from_currency": src, "to_currency": dst, "rate": str(rec.rate)}


@router.get("/consolidated-summary")
def get_consolidated_summary(
    target_currency: str = Query("EUR", min_length=3, max_length=3),
    data_scope: str = Query("all", pattern="^(all|real|demo)$"),
    ctx: AuthContext = Depends(require_permission("reports:view")),
    db: Session = Depends(get_db),
):
    summary = compute_consolidated_summary(
        db,
        organization_id=ctx.organization_id,
        target_currency=target_currency,
        data_scope=data_scope,
    )
    db.commit()
    return summary


@router.get("/executive-audit.pdf")
def download_executive_audit_pdf(
    request: Request,
    target_currency: str = Query("EUR", min_length=3, max_length=3),
    data_scope: str = Query("all", pattern="^(all|real|demo)$"),
    lang: str = Query("en", pattern="^(en|tr)$"),
    ctx: AuthContext = Depends(require_permission("reports:export")),
    db: Session = Depends(get_db),
):
    pdf_bytes = generate_executive_audit_pdf(
        db,
        org=ctx.organization,
        target_currency=target_currency,
        data_scope=data_scope,
        lang=lang,
    )
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="REPORT_EXPORT_EXECUTIVE_PDF",
        resource_type="report",
        ip_address=get_client_ip(request),
        metadata={"target_currency": target_currency.upper(), "data_scope": data_scope, "lang": lang},
    )
    db.commit()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="moneyleak_executive_audit_{target_currency.upper()}_{lang}.pdf"'
        },
    )


@router.get("/executive-audit.html")
def download_executive_audit_html(
    request: Request,
    target_currency: str = Query("EUR", min_length=3, max_length=3),
    data_scope: str = Query("all", pattern="^(all|real|demo)$"),
    lang: str = Query("tr", pattern="^(en|tr)$"),
    ctx: AuthContext = Depends(require_permission("reports:export")),
    db: Session = Depends(get_db),
):
    html_content = generate_executive_audit_html(
        db,
        org=ctx.organization,
        target_currency=target_currency,
        data_scope=data_scope,
        lang=lang,
    )
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="REPORT_EXPORT_EXECUTIVE_HTML",
        resource_type="report",
        ip_address=get_client_ip(request),
        metadata={"target_currency": target_currency.upper(), "data_scope": data_scope, "lang": lang},
    )
    db.commit()
    return Response(
        content=html_content,
        media_type="text/html; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="moneyleak_executive_audit_{target_currency.upper()}_{lang}.html"'
        },
    )


@router.get("/findings/{finding_id}/claim-pack.pdf")
def download_claim_pack_pdf(
    finding_id: uuid.UUID,
    request: Request,
    ctx: AuthContext = Depends(require_permission("reports:export")),
    db: Session = Depends(get_db),
):
    finding = db.execute(
        select(Finding)
        .options(joinedload(Finding.evidence_records))
        .where(Finding.id == finding_id, Finding.organization_id == ctx.organization_id)
    ).unique().scalar_one_or_none()
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found.")

    pdf_bytes = generate_claim_pack_pdf(ctx.organization, finding)
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="REPORT_EXPORT_CLAIM_PACK",
        resource_type="finding",
        resource_id=str(finding.id),
        ip_address=get_client_ip(request),
        metadata={"finding_code": finding.finding_code},
    )
    db.commit()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="moneyleak_claim_pack_{finding.finding_code}.pdf"'
        },
    )
