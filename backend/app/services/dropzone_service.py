from datetime import datetime, timezone
import hashlib
from pathlib import Path
import re
import uuid
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.engines.base import ALL_ENGINE_TYPES, DetectionScope
from app.engines.orchestrator import execute_analysis_run
from app.models.findings import SapIngestionProfile
from app.models.imports import ImportBatch, ImportColumnMapping, ImportFile
from app.services.import_service import (
    ALLOWED_EXTENSIONS,
    confirm_and_import_batch,
    parse_uploaded_file_rows,
    suggest_column_mapping,
)

SAFE_SUBFOLDER_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


def resolve_tenant_dropzone_dir(organization_id: uuid.UUID, subfolder: str) -> Path:
    if not SAFE_SUBFOLDER_RE.match(subfolder or ""):
        raise HTTPException(
            status_code=400,
            detail="Drop-zone subfolder must contain only letters, digits, hyphens, or underscores (no path traversal).",
        )
    settings = get_settings()
    base = (settings.upload_path / "dropzone" / str(organization_id) / subfolder).resolve()
    root = (settings.upload_path / "dropzone" / str(organization_id)).resolve()
    if root not in base.parents:
        raise HTTPException(status_code=400, detail="Invalid drop-zone path.")
    base.mkdir(parents=True, exist_ok=True)
    return base


def scan_dropzone_profile(
    db: Session,
    *,
    profile: SapIngestionProfile,
    user_id: uuid.UUID,
) -> dict[str, Any]:
    if profile.mode != "DROP_ZONE":
        raise HTTPException(
            status_code=400,
            detail="Live OData polling requires external SAP BTP/OData credentials and is configured in read-only standby mode.",
        )

    drop_dir = resolve_tenant_dropzone_dir(profile.organization_id, profile.drop_zone_subfolder or "default")
    settings = get_settings()

    files_found = 0
    files_imported = 0
    files_skipped_duplicate = 0
    files_failed = 0
    total_rows_imported = 0
    errors: list[str] = []

    for candidate in sorted(drop_dir.iterdir()):
        if not candidate.is_file():
            continue
        ext = candidate.suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            continue
        files_found += 1

        content = candidate.read_bytes()
        if len(content) == 0 or len(content) > settings.max_upload_bytes:
            files_failed += 1
            errors.append(f"{candidate.name}: file empty or exceeds max size.")
            continue
        if ext == ".xlsx" and not content.startswith(b"PK\x03\x04"):
            files_failed += 1
            errors.append(f"{candidate.name}: invalid XLSX signature.")
            continue

        sha = hashlib.sha256(content).hexdigest()
        existing = db.execute(
            select(ImportFile)
            .join(ImportBatch, ImportFile.batch_id == ImportBatch.id)
            .where(
                ImportFile.organization_id == profile.organization_id,
                ImportFile.file_sha256 == sha,
                ImportBatch.data_category == profile.data_category,
                ImportBatch.status.in_(["COMPLETED", "COMPLETED_WITH_ERRORS"]),
            )
        ).scalars().first()
        if existing:
            files_skipped_duplicate += 1
            continue

        try:
            headers, rows, sheet_name = parse_uploaded_file_rows(candidate, ext)
            org_dir = settings.upload_path / str(profile.organization_id)
            org_dir.mkdir(parents=True, exist_ok=True)
            stored_path = org_dir / f"{uuid.uuid4().hex}{ext}"
            stored_path.write_bytes(content)

            batch = ImportBatch(
                organization_id=profile.organization_id,
                data_category=profile.data_category,
                sap_source_system=profile.sap_source_system,
                status="UPLOADED",
                created_by_user_id=user_id,
                total_rows=len(rows),
                notes=f"Auto-ingested via Drop-Zone profile '{profile.name}'",
            )
            db.add(batch)
            db.flush()

            imp_file = ImportFile(
                organization_id=profile.organization_id,
                batch_id=batch.id,
                original_filename=candidate.name,
                stored_path=str(stored_path),
                file_extension=ext,
                mime_type="text/csv" if ext == ".csv" else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                file_size_bytes=len(content),
                file_sha256=sha,
                detected_columns=headers,
                detected_row_count=len(rows),
                sheet_name=sheet_name,
                is_duplicate_file=False,
            )
            db.add(imp_file)

            mapping = suggest_column_mapping(profile.data_category, headers)
            db.add(
                ImportColumnMapping(
                    organization_id=profile.organization_id,
                    batch_id=batch.id,
                    data_category=profile.data_category,
                    sap_source_system=profile.sap_source_system,
                    mapping_json=mapping,
                    is_reusable_template=False,
                    created_by_user_id=user_id,
                )
            )
            db.flush()

            confirm_and_import_batch(
                db,
                batch=batch,
                imp_file=imp_file,
                mapping=mapping,
                user_id=user_id,
            )
            files_imported += 1
            total_rows_imported += batch.imported_rows
        except HTTPException as exc:
            files_failed += 1
            errors.append(f"{candidate.name}: {exc.detail}")
        except Exception as exc:
            files_failed += 1
            errors.append(f"{candidate.name}: {str(exc)}")

    analysis_run_code = None
    if profile.auto_run_analysis and total_rows_imported > 0:
        run, _stats = execute_analysis_run(
            db,
            organization_id=profile.organization_id,
            user_id=user_id,
            name=f"Auto-Scan after Drop-Zone ({profile.name})",
            scope=DetectionScope(
                organization_id=profile.organization_id,
                data_scope="real",
                engines=list(ALL_ENGINE_TYPES),
            ),
        )
        analysis_run_code = run.run_code

    summary = {
        "drop_zone_dir": str(drop_dir),
        "files_found": files_found,
        "files_imported": files_imported,
        "files_skipped_duplicate": files_skipped_duplicate,
        "files_failed": files_failed,
        "total_rows_imported": total_rows_imported,
        "triggered_analysis_run": analysis_run_code,
        "errors": errors[:20],
    }
    profile.last_scan_at = datetime.now(timezone.utc)
    profile.last_scan_summary = summary
    db.flush()
    return summary
