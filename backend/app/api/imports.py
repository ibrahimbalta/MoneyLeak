import hashlib
import tempfile
import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy import desc, select
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import AuthContext, get_client_ip, require_permission
from app.models.imports import ImportBatch, ImportColumnMapping, ImportFile, SourceRecord
from app.services.audit_service import log_audit_event
from app.services.demo_service import clear_organization_audit_data
from app.services.import_catalog import IMPORT_CATEGORIES, SUPPORTED_CURRENCIES, generate_template_csv
from app.services.import_service import (
    confirm_and_import_batch,
    detect_category_from_headers,
    handle_file_upload,
    parse_uploaded_file_rows,
    validate_batch_rows,
)
from app.services.xes_import_service import import_xes_event_log

router = APIRouter(prefix="/api/v1/imports", tags=["SAP Data Import Center"])


class MappingUpdateRequest(BaseModel):
    mapping: dict[str, Optional[str]]
    save_as_template: bool = False
    template_name: Optional[str] = None


class RejectBatchRequest(BaseModel):
    reason: Optional[str] = None


def _serialize_batch(batch: ImportBatch) -> dict:
    imp_file = batch.files[0] if batch.files else None
    mapping_obj = batch.column_mappings[-1] if batch.column_mappings else None
    return {
        "id": str(batch.id),
        "data_category": batch.data_category,
        "category_name": IMPORT_CATEGORIES.get(batch.data_category, {}).get("name", batch.data_category),
        "sap_source_system": batch.sap_source_system,
        "status": batch.status,
        "total_rows": batch.total_rows,
        "valid_rows": batch.valid_rows,
        "invalid_rows": batch.invalid_rows,
        "imported_rows": batch.imported_rows,
        "duplicate_rows": batch.duplicate_rows,
        "validation_summary": batch.validation_summary,
        "validation_errors": batch.validation_errors or [],
        "notes": batch.notes,
        "is_demo": batch.is_demo,
        "retry_of_batch_id": str(batch.retry_of_batch_id) if batch.retry_of_batch_id else None,
        "created_at": batch.created_at.isoformat() if batch.created_at else None,
        "confirmed_at": batch.confirmed_at.isoformat() if batch.confirmed_at else None,
        "completed_at": batch.completed_at.isoformat() if batch.completed_at else None,
        "file": (
            {
                "id": str(imp_file.id),
                "original_filename": imp_file.original_filename,
                "file_extension": imp_file.file_extension,
                "mime_type": imp_file.mime_type,
                "file_size_bytes": imp_file.file_size_bytes,
                "file_sha256": imp_file.file_sha256,
                "detected_columns": imp_file.detected_columns or [],
                "detected_row_count": imp_file.detected_row_count,
                "sheet_name": imp_file.sheet_name,
                "is_duplicate_file": imp_file.is_duplicate_file,
            }
            if imp_file
            else None
        ),
        "mapping": mapping_obj.mapping_json if mapping_obj else {},
    }


@router.get("/categories")
def list_categories(ctx: AuthContext = Depends(require_permission("imports:view"))):
    return {
        "categories": list(IMPORT_CATEGORIES.values()),
        "supported_currencies": sorted(SUPPORTED_CURRENCIES),
        "supported_formats": [".csv", ".tsv", ".xlsx", ".parquet", ".json", ".jsonl", ".ndjson", ".xes", ".xes.gz"],
    }


@router.get("/categories/{category_key}/template")
def download_template(
    category_key: str,
    ctx: AuthContext = Depends(require_permission("imports:view")),
):
    if category_key not in IMPORT_CATEGORIES:
        raise HTTPException(status_code=404, detail="Data category not found.")
    csv_content = generate_template_csv(category_key)
    return Response(
        content=csv_content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="moneyleak_{category_key}_template.csv"'},
    )


@router.post("/upload")
async def upload_import_file(
    request: Request,
    data_category: str = Form(...),
    sap_source_system: str = Form("SAP_S4HANA"),
    allow_duplicate_file: bool = Form(False),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require_permission("imports:upload")),
    db: Session = Depends(get_db),
):
    batch, imp_file, suggested = await handle_file_upload(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        data_category=data_category,
        sap_source_system=sap_source_system,
        file=file,
        allow_duplicate_file=allow_duplicate_file,
    )
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="IMPORT_FILE_UPLOAD",
        resource_type="import_batch",
        resource_id=str(batch.id),
        ip_address=get_client_ip(request),
        metadata={
            "data_category": data_category,
            "filename": imp_file.original_filename,
            "rows": imp_file.detected_row_count,
            "sha256": imp_file.file_sha256[:16],
        },
    )
    db.commit()
    db.refresh(batch)
    batch = db.execute(
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.id == batch.id)
    ).unique().scalar_one()
    res = _serialize_batch(batch)
    res["suggested_mapping"] = suggested
    return res


@router.post("/clear-workspace")
def clear_workspace_data(
    request: Request,
    include_demo: bool = Query(True),
    ctx: AuthContext = Depends(require_permission("imports:confirm")),
    db: Session = Depends(get_db),
):
    """Wipe previously uploaded SAP datasets, findings, and analysis runs for this organization."""
    deleted = clear_organization_audit_data(
        db,
        organization_id=ctx.organization_id,
        include_demo=include_demo,
    )
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="IMPORT_WORKSPACE_CLEARED",
        resource_type="organization",
        resource_id=str(ctx.organization_id),
        ip_address=get_client_ip(request),
        metadata={"include_demo": include_demo, "deleted_records": deleted},
    )
    db.commit()
    return {"status": "cleared", "deleted_records": deleted}


@router.post("/smart-import")
async def smart_auto_import_file(
    request: Request,
    sap_source_system: str = Form("SAP_S4HANA"),
    allow_duplicate_file: bool = Form(True),
    clear_before_import: bool = Form(False),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require_permission("imports:confirm")),
    db: Session = Depends(get_db),
):
    """Auto-detect SAP data category from file headers, auto-map columns, validate, and import in one step."""
    orig_name = Path(file.filename or "upload").name
    ext = Path(orig_name).suffix.lower()
    if ext not in {".csv", ".tsv", ".xlsx", ".parquet", ".json", ".jsonl", ".ndjson"}:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file extension '{ext}'. Supported formats: .csv, .tsv, .xlsx, .parquet, .json, .jsonl, .ndjson.",
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    # Inspect headers safely to auto-detect canonical category
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
        tmp.write(raw_bytes)
        tmp_path = Path(tmp.name)
    try:
        headers, _, _ = parse_uploaded_file_rows(tmp_path, ext)
    finally:
        tmp_path.unlink(missing_ok=True)

    detected_category = detect_category_from_headers(headers)
    if not detected_category:
        upper_headers = {str(h).upper() for h in headers}
        non_p2p_markers = {"SALESORDERID", "EMPLOYEEID", "PRODCATEGORYID", "ADDRESSID", "SHORT_DESCR"}
        if upper_headers & non_p2p_markers:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"'{orig_name}' is not a SAP Procure-to-Pay (MM/FI-AP) table (detected Sales/HR/Product columns: {headers[:6]}). "
                    "MoneyLeak Hunter audits Purchasing & Accounts Payable data (Suppliers, Purchase Orders, Goods Receipts, Invoices, Payments, Returns, Credit Notes)."
                ),
            )
        raise HTTPException(
            status_code=400,
            detail=(
                f"Could not automatically detect SAP category for '{orig_name}' from columns {headers[:8]}. "
                "Please use the 5-Step Manual Wizard to map custom columns."
            ),
        )

    # Clear previous workspace data ONLY after confirming this file is a valid SAP Procure-to-Pay file
    if clear_before_import:
        clear_organization_audit_data(db, organization_id=ctx.organization_id, include_demo=True)

    await file.seek(0)
    batch, imp_file, suggested = await handle_file_upload(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        data_category=detected_category,
        sap_source_system=sap_source_system,
        file=file,
        allow_duplicate_file=allow_duplicate_file,
    )

    batch = confirm_and_import_batch(
        db,
        batch=batch,
        imp_file=imp_file,
        mapping=suggested,
        user_id=ctx.user_id,
    )

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="IMPORT_SMART_AUTO_CONFIRMED",
        resource_type="import_batch",
        resource_id=str(batch.id),
        ip_address=get_client_ip(request),
        metadata={
            "data_category": detected_category,
            "filename": imp_file.original_filename,
            "total_rows": batch.total_rows,
            "imported_rows": batch.imported_rows,
            "invalid_rows": batch.invalid_rows,
        },
    )
    db.commit()
    batch = db.execute(
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.id == batch.id)
    ).unique().scalar_one()
    res = _serialize_batch(batch)
    res["auto_detected_category"] = detected_category
    return res


@router.post("/import-xes")
async def import_sap_xes_file(
    request: Request,
    sap_source_system: str = Form("SAP_S4HANA"),
    max_po_items: int = Form(2500),
    clear_before_import: bool = Form(False),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require_permission("imports:confirm")),
    db: Session = Depends(get_db),
):
    """Stream-import an IEEE 1849 SAP Process Mining .xes or .xes.gz file directly into all 9 canonical SAP tables."""
    orig_name = Path(file.filename or "upload.xes").name
    lower_name = orig_name.lower()
    if not (lower_name.endswith(".xes") or lower_name.endswith(".xes.gz")):
        raise HTTPException(
            status_code=400,
            detail="Only .xes and .xes.gz SAP process event logs are supported on this endpoint.",
        )

    settings = get_settings()
    org_dir = settings.upload_path / str(ctx.organization_id)
    org_dir.mkdir(parents=True, exist_ok=True)
    ext = ".xes.gz" if lower_name.endswith(".xes.gz") else ".xes"
    stored_path = org_dir / f"{uuid.uuid4().hex}{ext}"

    hasher = hashlib.sha256()
    total_bytes = 0
    try:
        with open(stored_path, "wb") as out_f:
            while True:
                chunk = await file.read(1024 * 256)
                if not chunk:
                    break
                out_f.write(chunk)
                hasher.update(chunk)
                total_bytes += len(chunk)
    except Exception as exc:
        stored_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=f"Failed reading XES upload: {exc}") from exc

    if total_bytes == 0:
        stored_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="Uploaded XES file is empty.")

    try:
        if clear_before_import:
            clear_organization_audit_data(db, organization_id=ctx.organization_id, include_demo=True)
        batch, counts = import_xes_event_log(
            db,
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            file_path=stored_path,
            original_filename=orig_name,
            file_size_bytes=total_bytes,
            file_sha256=hasher.hexdigest(),
            sap_source_system=sap_source_system,
            max_po_items=max(100, min(max_po_items, 10000)),
        )
    except Exception as exc:
        stored_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=f"Invalid or corrupted XES XML stream: {exc}") from exc

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="IMPORT_XES_COMPLETED",
        resource_type="import_batch",
        resource_id=str(batch.id),
        ip_address=get_client_ip(request),
        metadata={"filename": orig_name, "counts": counts, "total_rows": batch.imported_rows},
    )
    db.commit()
    batch = db.execute(
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.id == batch.id)
    ).unique().scalar_one()
    res = _serialize_batch(batch)
    res["category_name"] = "SAP XES Event Log (9 Tables)"
    res["xes_breakdown"] = counts
    return res


@router.get("/batches")
def list_batches(
    data_category: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    include_demo: bool = Query(True),
    ctx: AuthContext = Depends(require_permission("imports:view")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.organization_id == ctx.organization_id)
        .order_by(desc(ImportBatch.created_at))
    )
    if data_category:
        stmt = stmt.where(ImportBatch.data_category == data_category)
    if status_filter:
        stmt = stmt.where(ImportBatch.status == status_filter)
    if not include_demo:
        stmt = stmt.where(ImportBatch.is_demo.is_(False))
    batches = db.execute(stmt).unique().scalars().all()
    return {"items": [_serialize_batch(b) for b in batches], "total": len(batches)}


@router.get("/batches/{batch_id}")
def get_batch(
    batch_id: uuid.UUID,
    ctx: AuthContext = Depends(require_permission("imports:view")),
    db: Session = Depends(get_db),
):
    batch = db.execute(
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.id == batch_id, ImportBatch.organization_id == ctx.organization_id)
    ).unique().scalar_one_or_none()
    if not batch:
        raise HTTPException(status_code=404, detail="Import batch not found.")
    return _serialize_batch(batch)


@router.put("/batches/{batch_id}/mapping")
def update_mapping(
    batch_id: uuid.UUID,
    payload: MappingUpdateRequest,
    request: Request,
    ctx: AuthContext = Depends(require_permission("imports:upload")),
    db: Session = Depends(get_db),
):
    batch = db.execute(
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.id == batch_id, ImportBatch.organization_id == ctx.organization_id)
    ).unique().scalar_one_or_none()
    if not batch:
        raise HTTPException(status_code=404, detail="Import batch not found.")
    if batch.status in ("COMPLETED", "COMPLETED_WITH_ERRORS"):
        raise HTTPException(status_code=409, detail="Cannot modify mapping on a completed batch.")

    if batch.column_mappings:
        batch.column_mappings[-1].mapping_json = payload.mapping
    else:
        db.add(
            ImportColumnMapping(
                organization_id=ctx.organization_id,
                batch_id=batch.id,
                data_category=batch.data_category,
                sap_source_system=batch.sap_source_system,
                mapping_json=payload.mapping,
                is_reusable_template=False,
                created_by_user_id=ctx.user_id,
            )
        )

    if payload.save_as_template and payload.template_name:
        db.add(
            ImportColumnMapping(
                organization_id=ctx.organization_id,
                batch_id=None,
                template_name=payload.template_name.strip(),
                data_category=batch.data_category,
                sap_source_system=batch.sap_source_system,
                mapping_json=payload.mapping,
                is_reusable_template=True,
                created_by_user_id=ctx.user_id,
            )
        )

    batch.status = "MAPPED"
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="IMPORT_MAPPING_UPDATED",
        resource_type="import_batch",
        resource_id=str(batch.id),
        ip_address=get_client_ip(request),
        metadata={"data_category": batch.data_category, "saved_template": payload.template_name},
    )
    db.commit()
    return _serialize_batch(batch)


@router.post("/batches/{batch_id}/validate")
def validate_batch(
    batch_id: uuid.UUID,
    ctx: AuthContext = Depends(require_permission("imports:upload")),
    db: Session = Depends(get_db),
):
    batch = db.execute(
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.id == batch_id, ImportBatch.organization_id == ctx.organization_id)
    ).unique().scalar_one_or_none()
    if not batch or not batch.files:
        raise HTTPException(status_code=404, detail="Import batch or file not found.")

    mapping = batch.column_mappings[-1].mapping_json if batch.column_mappings else {}
    result = validate_batch_rows(db, batch, batch.files[0], mapping)
    db.commit()
    result.pop("valid_records_internal", None)
    return result


@router.post("/batches/{batch_id}/confirm")
def confirm_batch(
    batch_id: uuid.UUID,
    request: Request,
    ctx: AuthContext = Depends(require_permission("imports:confirm")),
    db: Session = Depends(get_db),
):
    batch = db.execute(
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.id == batch_id, ImportBatch.organization_id == ctx.organization_id)
    ).unique().scalar_one_or_none()
    if not batch or not batch.files:
        raise HTTPException(status_code=404, detail="Import batch not found.")

    mapping = batch.column_mappings[-1].mapping_json if batch.column_mappings else {}
    confirm_and_import_batch(
        db,
        batch=batch,
        imp_file=batch.files[0],
        mapping=mapping,
        user_id=ctx.user_id,
    )
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="IMPORT_CONFIRMED",
        resource_type="import_batch",
        resource_id=str(batch.id),
        ip_address=get_client_ip(request),
        metadata={
            "data_category": batch.data_category,
            "imported_rows": batch.imported_rows,
            "invalid_rows": batch.invalid_rows,
        },
    )
    db.commit()
    return _serialize_batch(batch)


@router.post("/batches/{batch_id}/reject")
def reject_batch(
    batch_id: uuid.UUID,
    payload: RejectBatchRequest,
    request: Request,
    ctx: AuthContext = Depends(require_permission("imports:upload")),
    db: Session = Depends(get_db),
):
    batch = db.execute(
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.id == batch_id, ImportBatch.organization_id == ctx.organization_id)
    ).unique().scalar_one_or_none()
    if not batch:
        raise HTTPException(status_code=404, detail="Import batch not found.")
    if batch.status in ("COMPLETED", "COMPLETED_WITH_ERRORS"):
        raise HTTPException(status_code=409, detail="Completed batches cannot be rejected.")

    batch.status = "REJECTED"
    batch.notes = payload.reason or "Rejected by user prior to import confirmation."
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="IMPORT_REJECTED",
        resource_type="import_batch",
        resource_id=str(batch.id),
        ip_address=get_client_ip(request),
        metadata={"reason": batch.notes},
    )
    db.commit()
    return _serialize_batch(batch)


@router.post("/batches/{batch_id}/retry")
def retry_batch(
    batch_id: uuid.UUID,
    request: Request,
    ctx: AuthContext = Depends(require_permission("imports:upload")),
    db: Session = Depends(get_db),
):
    orig = db.execute(
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.id == batch_id, ImportBatch.organization_id == ctx.organization_id)
    ).unique().scalar_one_or_none()
    if not orig or not orig.files:
        raise HTTPException(status_code=404, detail="Original import batch not found.")

    orig_file = orig.files[0]
    new_batch = ImportBatch(
        organization_id=ctx.organization_id,
        data_category=orig.data_category,
        sap_source_system=orig.sap_source_system,
        status="UPLOADED",
        created_by_user_id=ctx.user_id,
        total_rows=orig.total_rows,
        retry_of_batch_id=orig.id,
        notes=f"Safe retry of batch {orig.id}",
    )
    db.add(new_batch)
    db.flush()

    db.add(
        ImportFile(
            organization_id=ctx.organization_id,
            batch_id=new_batch.id,
            original_filename=orig_file.original_filename,
            stored_path=orig_file.stored_path,
            file_extension=orig_file.file_extension,
            mime_type=orig_file.mime_type,
            file_size_bytes=orig_file.file_size_bytes,
            file_sha256=orig_file.file_sha256,
            detected_columns=orig_file.detected_columns,
            detected_row_count=orig_file.detected_row_count,
            sheet_name=orig_file.sheet_name,
            is_duplicate_file=True,
        )
    )
    if orig.column_mappings:
        db.add(
            ImportColumnMapping(
                organization_id=ctx.organization_id,
                batch_id=new_batch.id,
                data_category=orig.data_category,
                sap_source_system=orig.sap_source_system,
                mapping_json=orig.column_mappings[-1].mapping_json,
                is_reusable_template=False,
                created_by_user_id=ctx.user_id,
            )
        )
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="IMPORT_RETRY_CREATED",
        resource_type="import_batch",
        resource_id=str(new_batch.id),
        ip_address=get_client_ip(request),
        metadata={"retry_of_batch_id": str(orig.id)},
    )
    db.commit()
    new_batch = db.execute(
        select(ImportBatch)
        .options(joinedload(ImportBatch.files), joinedload(ImportBatch.column_mappings))
        .where(ImportBatch.id == new_batch.id)
    ).unique().scalar_one()
    return _serialize_batch(new_batch)


@router.get("/mappings")
def list_mapping_templates(
    data_category: Optional[str] = Query(None),
    ctx: AuthContext = Depends(require_permission("imports:view")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(ImportColumnMapping)
        .where(
            ImportColumnMapping.organization_id == ctx.organization_id,
            ImportColumnMapping.is_reusable_template.is_(True),
        )
        .order_by(desc(ImportColumnMapping.created_at))
    )
    if data_category:
        stmt = stmt.where(ImportColumnMapping.data_category == data_category)
    rows = db.execute(stmt).scalars().all()
    return {
        "items": [
            {
                "id": str(r.id),
                "template_name": r.template_name,
                "data_category": r.data_category,
                "sap_source_system": r.sap_source_system,
                "mapping_json": r.mapping_json,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }
