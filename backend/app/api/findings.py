import csv
import io
import uuid
from datetime import date
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.deps import AuthContext, get_client_ip, require_permission
from app.engines.base import ALL_ENGINE_TYPES, DetectionScope
from app.engines.orchestrator import execute_analysis_run
from app.models.findings import AnalysisRun, EvidenceRecord, Finding, RecoveryCase
from app.services.audit_service import log_audit_event

router = APIRouter(prefix="/api/v1", tags=["Findings, Evidence & Recovery"])

VALID_FINDING_STATUSES = {
    "POTENTIAL",
    "UNDER_REVIEW",
    "VALIDATED",
    "RECOVERY_REQUESTED",
    "RECOVERED",
    "REJECTED",
    "CLOSED",
}


class FindingStatusUpdate(BaseModel):
    finding_status: str
    validated_amount: Optional[Decimal] = None
    recoverable_amount: Optional[Decimal] = None
    recovered_amount: Optional[Decimal] = None
    notes: Optional[str] = None


class RecoveryCaseCreate(BaseModel):
    finding_id: uuid.UUID
    target_amount: Decimal = Field(ge=Decimal("0"))
    supplier_contact: Optional[str] = None
    notes: Optional[str] = None


class RecoveryCaseUpdate(BaseModel):
    status: Optional[str] = None
    recovered_amount: Optional[Decimal] = Field(default=None, ge=Decimal("0"))
    supplier_contact: Optional[str] = None
    notes: Optional[str] = None


def _serialize_finding(f: Finding, include_evidence: bool = False) -> dict:
    data = {
        "id": str(f.id),
        "finding_code": f.finding_code,
        "organization_id": str(f.organization_id),
        "finding_type": f.finding_type,
        "severity": f.severity,
        "title": f.title,
        "supplier_id": f.supplier_id,
        "supplier_name": f.supplier_name,
        "company_code": f.company_code,
        "plant": f.plant,
        "currency": f.currency,
        "potential_amount": str(f.potential_amount.quantize(Decimal("0.01"))),
        "validated_amount": str(f.validated_amount.quantize(Decimal("0.01"))),
        "recoverable_amount": str(f.recoverable_amount.quantize(Decimal("0.01"))),
        "recovered_amount": str(f.recovered_amount.quantize(Decimal("0.01"))),
        "confidence_score": str(f.confidence_score.quantize(Decimal("0.1"))),
        "finding_status": f.finding_status,
        "detection_rule": f.detection_rule,
        "source_document_references": f.source_document_references or [],
        "evidence_summary": f.evidence_summary,
        "detected_at": f.detected_at.isoformat() if f.detected_at else None,
        "created_at": f.created_at.isoformat() if f.created_at else None,
        "is_demo": f.is_demo,
    }
    if include_evidence:
        data["evidence_records"] = [
            {
                "id": str(ev.id),
                "evidence_type": ev.evidence_type,
                "document_number": ev.document_number,
                "sap_source_table": ev.sap_source_table,
                "source_record_id": str(ev.source_record_id) if ev.source_record_id else None,
                "source_file_name": ev.source_file_name,
                "source_row_number": ev.source_row_number,
                "description": ev.description,
                "evidence_payload": ev.evidence_payload,
                "is_demo": ev.is_demo,
            }
            for ev in f.evidence_records
        ]
        data["recovery_cases"] = [
            {
                "id": str(rc.id),
                "case_number": rc.case_number,
                "status": rc.status,
                "currency": rc.currency,
                "target_amount": str(rc.target_amount.quantize(Decimal("0.01"))),
                "recovered_amount": str(rc.recovered_amount.quantize(Decimal("0.01"))),
                "supplier_contact": rc.supplier_contact,
                "notes": rc.notes,
                "created_at": rc.created_at.isoformat(),
            }
            for rc in f.recovery_cases
        ]
    return data


@router.get("/findings")
def list_findings(
    finding_type: Optional[str] = Query(None),
    finding_status: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    company_code: Optional[str] = Query(None),
    supplier_id: Optional[str] = Query(None),
    currency: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    data_scope: str = Query("all", pattern="^(all|real|demo)$"),
    ctx: AuthContext = Depends(require_permission("findings:view")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Finding)
        .where(Finding.organization_id == ctx.organization_id)
        .order_by(desc(Finding.potential_amount), desc(Finding.detected_at))
    )
    if data_scope == "real":
        stmt = stmt.where(Finding.is_demo.is_(False))
    elif data_scope == "demo":
        stmt = stmt.where(Finding.is_demo.is_(True))
    if finding_type:
        stmt = stmt.where(Finding.finding_type == finding_type)
    if finding_status:
        stmt = stmt.where(Finding.finding_status == finding_status)
    if severity:
        stmt = stmt.where(Finding.severity == severity)
    if company_code:
        stmt = stmt.where(Finding.company_code == company_code)
    if supplier_id:
        stmt = stmt.where(Finding.supplier_id == supplier_id)
    if currency:
        stmt = stmt.where(Finding.currency == currency.upper())

    rows = db.execute(stmt).scalars().all()
    if search:
        q = search.strip().lower()
        rows = [
            r
            for r in rows
            if q in r.finding_code.lower()
            or q in r.title.lower()
            or q in (r.supplier_name or "").lower()
            or q in r.supplier_id.lower()
        ]
    return {"items": [_serialize_finding(r) for r in rows], "total": len(rows)}


@router.get("/findings/export")
def export_findings_csv(
    request: Request,
    finding_type: Optional[str] = Query(None),
    ctx: AuthContext = Depends(require_permission("reports:export")),
    db: Session = Depends(get_db),
):
    stmt = select(Finding).where(Finding.organization_id == ctx.organization_id).order_by(desc(Finding.potential_amount))
    if finding_type:
        stmt = stmt.where(Finding.finding_type == finding_type)
    rows = db.execute(stmt).scalars().all()

    buf = io.StringIO()
    buf.write("\ufeff")  # UTF-8 BOM so Microsoft Excel renders Turkish/UTF-8 characters cleanly
    writer = csv.writer(buf)
    writer.writerow([
        "finding_code", "finding_type", "title", "severity", "finding_status", "supplier_id",
        "supplier_name", "company_code", "currency", "potential_amount", "validated_amount",
        "recoverable_amount", "recovered_amount", "confidence_score", "detection_rule",
        "source_documents", "is_demo",
    ])
    for f in rows:
        refs_raw = f.source_document_references or []
        if isinstance(refs_raw, str):
            refs_str = refs_raw
        else:
            ref_parts: list[str] = []
            for item in refs_raw:
                if isinstance(item, dict):
                    ref_parts.append(str(item.get("doc") or item.get("document_number") or item.get("ref") or item))
                else:
                    ref_parts.append(str(item))
            refs_str = " | ".join(ref_parts)
        writer.writerow([
            f.finding_code, f.finding_type, f.title, f.severity, f.finding_status, f.supplier_id,
            f.supplier_name or "", f.company_code, f.currency, str(f.potential_amount.quantize(Decimal("0.01"))),
            str(f.validated_amount.quantize(Decimal("0.01"))), str(f.recoverable_amount.quantize(Decimal("0.01"))),
            str(f.recovered_amount.quantize(Decimal("0.01"))), str(f.confidence_score), f.detection_rule,
            refs_str, str(f.is_demo),
        ])

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="DATA_EXPORT_FINDINGS",
        resource_type="finding",
        ip_address=get_client_ip(request),
        metadata={"row_count": len(rows), "finding_type": finding_type},
    )
    db.commit()

    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="moneyleak_findings_export.csv"'},
    )


@router.get("/findings/{finding_id}")
def get_finding_detail(
    finding_id: uuid.UUID,
    ctx: AuthContext = Depends(require_permission("findings:view")),
    db: Session = Depends(get_db),
):
    finding = db.execute(
        select(Finding)
        .options(joinedload(Finding.evidence_records), joinedload(Finding.recovery_cases))
        .where(Finding.id == finding_id, Finding.organization_id == ctx.organization_id)
    ).unique().scalar_one_or_none()
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found.")
    return _serialize_finding(finding, include_evidence=True)


@router.patch("/findings/{finding_id}/status")
def update_finding_status(
    finding_id: uuid.UUID,
    payload: FindingStatusUpdate,
    request: Request,
    ctx: AuthContext = Depends(require_permission("findings:manage")),
    db: Session = Depends(get_db),
):
    if payload.finding_status not in VALID_FINDING_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid finding status.")

    finding = db.execute(
        select(Finding)
        .options(joinedload(Finding.evidence_records), joinedload(Finding.recovery_cases))
        .where(Finding.id == finding_id, Finding.organization_id == ctx.organization_id)
    ).unique().scalar_one_or_none()
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found.")

    prev_status = finding.finding_status
    finding.finding_status = payload.finding_status
    if payload.validated_amount is not None:
        finding.validated_amount = payload.validated_amount
    elif finding.finding_status in ("VALIDATED", "RECOVERY_REQUESTED", "RECOVERED") and finding.validated_amount == Decimal("0"):
        finding.validated_amount = finding.potential_amount
    if payload.recoverable_amount is not None:
        finding.recoverable_amount = payload.recoverable_amount
    elif finding.finding_status in ("VALIDATED", "RECOVERY_REQUESTED") and finding.recoverable_amount == Decimal("0"):
        finding.recoverable_amount = finding.potential_amount
    if payload.recovered_amount is not None:
        finding.recovered_amount = payload.recovered_amount
    elif finding.finding_status == "RECOVERED" and finding.recovered_amount == Decimal("0"):
        finding.recovered_amount = finding.validated_amount or finding.potential_amount

    # Guardrail: Never allow potential finding to be falsely recorded as recovered without status
    if finding.finding_status == "POTENTIAL":
        finding.recovered_amount = Decimal("0.0000")

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="FINDING_STATUS_UPDATED",
        resource_type="finding",
        resource_id=str(finding.id),
        ip_address=get_client_ip(request),
        metadata={"from": prev_status, "to": finding.finding_status, "notes": payload.notes},
    )
    db.commit()
    return _serialize_finding(finding, include_evidence=True)


@router.get("/recovery-cases")
def list_recovery_cases(
    ctx: AuthContext = Depends(require_permission("recovery:view")),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(RecoveryCase)
        .options(joinedload(RecoveryCase.finding))
        .where(RecoveryCase.organization_id == ctx.organization_id)
        .order_by(desc(RecoveryCase.created_at))
    ).unique().scalars().all()
    return {
        "items": [
            {
                "id": str(rc.id),
                "case_number": rc.case_number,
                "finding_id": str(rc.finding_id),
                "finding_code": rc.finding.finding_code if rc.finding else None,
                "finding_title": rc.finding.title if rc.finding else None,
                "supplier_name": rc.finding.supplier_name if rc.finding else None,
                "status": rc.status,
                "currency": rc.currency,
                "target_amount": str(rc.target_amount.quantize(Decimal("0.01"))),
                "recovered_amount": str(rc.recovered_amount.quantize(Decimal("0.01"))),
                "supplier_contact": rc.supplier_contact,
                "notes": rc.notes,
                "is_demo": rc.is_demo,
                "created_at": rc.created_at.isoformat(),
            }
            for rc in rows
        ],
        "total": len(rows),
    }


@router.post("/recovery-cases")
def create_recovery_case(
    payload: RecoveryCaseCreate,
    request: Request,
    ctx: AuthContext = Depends(require_permission("recovery:manage")),
    db: Session = Depends(get_db),
):
    finding = db.execute(
        select(Finding).where(
            Finding.id == payload.finding_id,
            Finding.organization_id == ctx.organization_id,
        )
    ).scalar_one_or_none()
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found.")

    count = len(
        db.execute(select(RecoveryCase.id).where(RecoveryCase.organization_id == ctx.organization_id)).all()
    )
    rc = RecoveryCase(
        organization_id=ctx.organization_id,
        case_number=f"RC-2026-{count + 1:03d}",
        finding_id=finding.id,
        assigned_to_user_id=ctx.user_id,
        status="OPEN",
        currency=finding.currency,
        target_amount=payload.target_amount,
        recovered_amount=Decimal("0.0000"),
        supplier_contact=payload.supplier_contact,
        notes=payload.notes,
        is_demo=finding.is_demo,
    )
    db.add(rc)
    db.flush()
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="RECOVERY_CASE_CREATED",
        resource_type="recovery_case",
        resource_id=str(rc.id),
        ip_address=get_client_ip(request),
        metadata={"case_number": rc.case_number, "finding_code": finding.finding_code},
    )
    db.commit()
    return {"id": str(rc.id), "case_number": rc.case_number, "status": rc.status}


@router.patch("/recovery-cases/{case_id}")
def update_recovery_case(
    case_id: uuid.UUID,
    payload: RecoveryCaseUpdate,
    request: Request,
    ctx: AuthContext = Depends(require_permission("recovery:manage")),
    db: Session = Depends(get_db),
):
    rc = db.execute(
        select(RecoveryCase).where(
            RecoveryCase.id == case_id,
            RecoveryCase.organization_id == ctx.organization_id,
        )
    ).scalar_one_or_none()
    if not rc:
        raise HTTPException(status_code=404, detail="Recovery case not found.")

    if payload.status:
        rc.status = payload.status
    if payload.recovered_amount is not None:
        rc.recovered_amount = payload.recovered_amount
    if payload.supplier_contact is not None:
        rc.supplier_contact = payload.supplier_contact
    if payload.notes is not None:
        rc.notes = payload.notes

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="RECOVERY_CASE_UPDATED",
        resource_type="recovery_case",
        resource_id=str(rc.id),
        ip_address=get_client_ip(request),
        metadata={"status": rc.status},
    )
    db.commit()
    return {"id": str(rc.id), "case_number": rc.case_number, "status": rc.status}


class AnalysisRunCreate(BaseModel):
    name: str = Field(default="On-Demand Financial Leakage Audit", min_length=2, max_length=200)
    data_scope: str = Field(default="real", pattern="^(real|demo|all)$")
    company_code: Optional[str] = None
    date_from: Optional[date] = None
    date_to: Optional[date] = None
    engines: list[str] = Field(default_factory=lambda: list(ALL_ENGINE_TYPES))


@router.get("/analysis-runs")
def list_analysis_runs(
    ctx: AuthContext = Depends(require_permission("findings:view")),
    db: Session = Depends(get_db),
):
    runs = db.execute(
        select(AnalysisRun)
        .where(AnalysisRun.organization_id == ctx.organization_id)
        .order_by(desc(AnalysisRun.created_at))
    ).scalars().all()
    return {
        "items": [
            {
                "id": str(r.id),
                "run_code": r.run_code,
                "name": r.name,
                "status": r.status,
                "records_scanned": r.records_scanned,
                "findings_generated": r.findings_generated,
                "scope_config": r.scope_config or {},
                "started_at": r.started_at.isoformat() if r.started_at else None,
                "completed_at": r.completed_at.isoformat() if r.completed_at else None,
                "is_demo": r.is_demo,
            }
            for r in runs
        ]
    }


@router.post("/analysis-runs")
def trigger_analysis_run(
    payload: AnalysisRunCreate,
    request: Request,
    ctx: AuthContext = Depends(require_permission("findings:manage")),
    db: Session = Depends(get_db),
):
    invalid_engines = [e for e in payload.engines if e not in ALL_ENGINE_TYPES]
    if invalid_engines:
        raise HTTPException(status_code=400, detail=f"Unsupported detection engines: {invalid_engines}")
    if not payload.engines:
        raise HTTPException(status_code=400, detail="Select at least one detection engine.")

    scope = DetectionScope(
        organization_id=ctx.organization_id,
        data_scope=payload.data_scope,
        company_code=payload.company_code or None,
        date_from=payload.date_from,
        date_to=payload.date_to,
        engines=payload.engines,
    )
    run, stats = execute_analysis_run(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        name=payload.name.strip(),
        scope=scope,
    )
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="ANALYSIS_RUN_EXECUTED",
        resource_type="analysis_run",
        resource_id=str(run.id),
        ip_address=get_client_ip(request),
        metadata={
            "run_code": run.run_code,
            "data_scope": payload.data_scope,
            "engines": payload.engines,
            "records_scanned": stats["records_scanned"],
            "new_findings": stats["new_findings"],
        },
    )
    db.commit()
    return {
        "id": str(run.id),
        "run_code": run.run_code,
        "name": run.name,
        "status": run.status,
        "records_scanned": run.records_scanned,
        "findings_generated": run.findings_generated,
        "scope_config": run.scope_config,
        "stats": stats,
        "started_at": run.started_at.isoformat() if run.started_at else None,
        "completed_at": run.completed_at.isoformat() if run.completed_at else None,
        "is_demo": run.is_demo,
    }


@router.get("/analysis-runs/{run_id}")
def get_analysis_run(
    run_id: uuid.UUID,
    ctx: AuthContext = Depends(require_permission("findings:view")),
    db: Session = Depends(get_db),
):
    run = db.execute(
        select(AnalysisRun).where(
            AnalysisRun.id == run_id,
            AnalysisRun.organization_id == ctx.organization_id,
        )
    ).scalar_one_or_none()
    if not run:
        raise HTTPException(status_code=404, detail="Analysis run not found.")
    return {
        "id": str(run.id),
        "run_code": run.run_code,
        "name": run.name,
        "status": run.status,
        "records_scanned": run.records_scanned,
        "findings_generated": run.findings_generated,
        "scope_config": run.scope_config or {},
        "started_at": run.started_at.isoformat() if run.started_at else None,
        "completed_at": run.completed_at.isoformat() if run.completed_at else None,
        "is_demo": run.is_demo,
    }
