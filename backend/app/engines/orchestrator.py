from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Callable, Optional
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.engines.base import (
    ALL_ENGINE_TYPES,
    DetectionScope,
    FindingCandidate,
    ensure_org_rule_configs,
)
from app.engines.duplicate_payments import run_duplicate_payment_engine
from app.engines.gr_ir_mismatch import run_gr_ir_mismatch_engine
from app.engines.missed_cash_discounts import run_missed_cash_discount_engine
from app.engines.missing_credit_notes import run_missing_credit_note_engine
from app.engines.price_variance import run_price_variance_engine
from app.models.findings import AnalysisRun, DetectionRuleConfig, EvidenceRecord, Finding

ENGINE_REGISTRY: dict[str, Callable[[Session, DetectionScope, DetectionRuleConfig], tuple[int, list[FindingCandidate]]]] = {
    "DUPLICATE_PAYMENT": run_duplicate_payment_engine,
    "PRICE_VARIANCE": run_price_variance_engine,
    "GR_IR_MISMATCH": run_gr_ir_mismatch_engine,
    "MISSING_CREDIT_NOTE": run_missing_credit_note_engine,
    "MISSED_CASH_DISCOUNT": run_missed_cash_discount_engine,
}


def execute_analysis_run(
    db: Session,
    *,
    organization_id: uuid.UUID,
    user_id: Optional[uuid.UUID],
    name: str,
    scope: DetectionScope,
) -> tuple[AnalysisRun, dict[str, Any]]:
    """
    Orchestrates selected financial leakage detection engines for a tenant.
    Idempotently upserts findings by (organization_id, fingerprint) so re-runs
    never create duplicates or overwrite manual audit statuses.
    """
    rule_configs = ensure_org_rule_configs(db, organization_id)
    now = datetime.now(timezone.utc)

    run_count = (
        db.execute(
            select(func.count(AnalysisRun.id)).where(AnalysisRun.organization_id == organization_id)
        ).scalar()
        or 0
    )
    run = AnalysisRun(
        organization_id=organization_id,
        run_code=f"RUN-{now.strftime('%Y%m%d')}-{run_count + 1:03d}",
        name=name,
        status="RUNNING",
        triggered_by_user_id=user_id,
        started_at=now,
        records_scanned=0,
        findings_generated=0,
        scope_config={
            "data_scope": scope.data_scope,
            "company_code": scope.company_code,
            "date_from": scope.date_from.isoformat() if scope.date_from else None,
            "date_to": scope.date_to.isoformat() if scope.date_to else None,
            "engines": scope.engines,
        },
        is_demo=(scope.data_scope == "demo"),
    )
    db.add(run)
    db.flush()

    total_scanned = 0
    new_findings_count = 0
    existing_dedup_count = 0
    per_engine_stats: dict[str, dict[str, int]] = {}

    existing_finding_count = (
        db.execute(
            select(func.count(Finding.id)).where(Finding.organization_id == organization_id)
        ).scalar()
        or 0
    )
    existing_fingerprints: set[str] = set(
        db.execute(
            select(Finding.fingerprint).where(
                Finding.organization_id == organization_id,
                Finding.fingerprint.is_not(None),
            )
        ).scalars().all()
    )
    seq_num = max(existing_finding_count, len(existing_fingerprints))
    evidence_to_add: list[EvidenceRecord] = []

    for engine_type in scope.engines:
        if engine_type not in ENGINE_REGISTRY:
            continue
        cfg = rule_configs.get(engine_type)
        if not cfg or not cfg.is_enabled:
            per_engine_stats[engine_type] = {"scanned": 0, "new": 0, "existing": 0, "skipped_disabled": 1}
            continue

        scanned, candidates = ENGINE_REGISTRY[engine_type](db, scope, cfg)
        total_scanned += scanned
        eng_new = 0
        eng_existing = 0

        for cand in candidates:
            if cand.fingerprint in existing_fingerprints:
                eng_existing += 1
                existing_dedup_count += 1
                continue

            existing_fingerprints.add(cand.fingerprint)
            seq_num += 1
            finding_id = uuid.uuid4()
            finding = Finding(
                id=finding_id,
                organization_id=organization_id,
                finding_code=f"MLH-{now.year}-{seq_num:04d}",
                fingerprint=cand.fingerprint,
                analysis_run_id=run.id,
                finding_type=cand.finding_type,
                severity=cand.severity,
                title=cand.title,
                supplier_id=cand.supplier_id,
                supplier_name=cand.supplier_name,
                company_code=cand.company_code,
                plant=cand.plant,
                currency=cand.currency,
                potential_amount=cand.potential_amount,
                validated_amount=Decimal("0.0000"),
                recoverable_amount=cand.recoverable_amount,
                recovered_amount=Decimal("0.0000"),
                confidence_score=cand.confidence_score,
                finding_status="POTENTIAL",
                detection_rule=cand.detection_rule,
                source_document_references=cand.source_document_references,
                evidence_summary=cand.evidence_summary,
                detected_at=now,
                is_demo=cand.is_demo,
            )
            db.add(finding)

            for ev in cand.evidence_records:
                evidence_to_add.append(
                    EvidenceRecord(
                        id=uuid.uuid4(),
                        organization_id=organization_id,
                        finding_id=finding_id,
                        evidence_type=ev.evidence_type,
                        document_number=ev.document_number,
                        sap_source_table=ev.sap_source_table,
                        source_file_name=ev.source_file_name or "SAP_IMPORT_CANONICAL",
                        source_row_number=ev.source_row_number,
                        description=ev.description,
                        evidence_payload=ev.evidence_payload,
                        is_demo=cand.is_demo,
                    )
                )

            eng_new += 1
            new_findings_count += 1

        per_engine_stats[engine_type] = {
            "scanned": scanned,
            "new": eng_new,
            "existing": eng_existing,
        }

    db.flush()
    db.add_all(evidence_to_add)

    run.records_scanned = total_scanned
    run.findings_generated = new_findings_count
    run.status = "COMPLETED"
    run.completed_at = datetime.now(timezone.utc)
    run.scope_config = {
        **(run.scope_config or {}),
        "per_engine_stats": per_engine_stats,
        "deduplicated_existing": existing_dedup_count,
    }
    db.flush()

    return run, {
        "records_scanned": total_scanned,
        "new_findings": new_findings_count,
        "deduplicated_existing": existing_dedup_count,
        "per_engine_stats": per_engine_stats,
    }
