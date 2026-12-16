import csv
import hashlib
import io
import json
import os
import re
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any, Optional

from fastapi import HTTPException, UploadFile, status
from openpyxl import load_workbook
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.adapters.sap_adapters import SAP_FIELD_ALIASES
from app.core.config import get_settings
from app.models.financial import (
    AccountingDocument,
    CreditNote,
    GoodsReceipt,
    InvoiceItem,
    Payment,
    PurchaseOrder,
    PurchaseOrderItem,
    ReturnRecord,
    SupplierInvoice,
)
from app.models.imports import (
    ImportBatch,
    ImportColumnMapping,
    ImportFile,
    NormalizedRecord,
    SourceRecord,
)
from app.models.master_data import PaymentTerm, Supplier
from app.services.import_catalog import IMPORT_CATEGORIES, SUPPORTED_CURRENCIES

ALLOWED_EXTENSIONS = {".csv", ".tsv", ".xlsx", ".parquet", ".json", ".jsonl", ".ndjson"}
ALLOWED_MIMES = {
    "text/csv",
    "application/csv",
    "text/tab-separated-values",
    "text/tsv",
    "text/plain",
    "application/json",
    "application/x-ndjson",
    "application/jsonl",
    "application/vnd.apache.parquet",
    "application/x-parquet",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/octet-stream",
}
MAX_PARQUET_ROWS = int(os.environ.get("MAX_PARQUET_ROWS", "3000"))  # Memory-safe streaming cap for 512MB Render Free tier
DANGEROUS_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t=", "\r=")


def _normalize_header(h: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", h.strip().lower()).strip("_")


def _sanitize_cell_value(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, (datetime, date)):
        return val.strftime("%Y-%m-%d")
    s = str(val).strip()
    return s


def _check_formula_injection(raw_val: str) -> bool:
    """Detect spreadsheet formula injection attempts like =CMD|... or =HYPERLINK(...)."""
    if not raw_val:
        return False
    if raw_val.startswith(("=", "@")):
        return True
    if raw_val.startswith(("+", "-")) and not re.match(r"^[+-]?\d+([.,]\d+)?$", raw_val):
        return True
    return False


def parse_decimal_strict(raw: str) -> Decimal:
    s = raw.strip().replace(" ", "")
    if not s:
        raise ValueError("Empty numeric value")
    # Handle European decimal format e.g. 1.234,56 or 123,45
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        # Single comma with 1-4 digits after -> decimal comma
        parts = s.split(",")
        if len(parts) == 2 and len(parts[1]) <= 4:
            s = s.replace(",", ".")
        else:
            s = s.replace(",", "")
    try:
        d = Decimal(s)
    except InvalidOperation as exc:
        raise ValueError(f"Invalid decimal amount '{raw}'") from exc
    if not d.is_finite():
        raise ValueError(f"Non-finite decimal amount '{raw}'")
    return d


def parse_date_strict(raw: str) -> date:
    s = raw.strip()
    if not s:
        raise ValueError("Empty date value")
    for fmt in ("%Y-%m-%d", "%Y%m%d", "%d.%m.%Y", "%Y/%m/%d", "%m/%d/%Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"Invalid date '{raw}'. Expected YYYY-MM-DD, YYYYMMDD, or DD.MM.YYYY.")


def parse_uploaded_file_rows(file_path: Path, extension: str) -> tuple[list[str], list[dict[str, str]], Optional[str]]:
    """
    Safely parse CSV or XLSX into (headers, rows_as_dicts, sheet_name).
    Never evaluates spreadsheet formulas or executes macros.
    """
    if extension in {".csv", ".tsv"}:
        raw_bytes = file_path.read_bytes()
        if b"\x00" in raw_bytes:
            raise HTTPException(status_code=400, detail="Malformed delimited file: binary null bytes detected.")
        try:
            text = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            try:
                text = raw_bytes.decode("latin-1")
            except UnicodeDecodeError as exc:
                raise HTTPException(status_code=400, detail="Unable to decode file encoding.") from exc

        sample = text[:4096]
        if extension == ".tsv":
            delimiter = "\t"
        elif sample.count("\t") > sample.count(",") and sample.count("\t") > sample.count(";"):
            delimiter = "\t"
        elif sample.count(";") > sample.count(",") and "\n" in sample:
            delimiter = ";"
        else:
            delimiter = ","

        reader = csv.reader(io.StringIO(text), delimiter=delimiter)
        try:
            headers_raw = next(reader)
        except StopIteration as exc:
            raise HTTPException(status_code=400, detail="CSV file is empty.") from exc

        headers = [h.strip() for h in headers_raw if h is not None]
        if not headers or all(h == "" for h in headers):
            raise HTTPException(status_code=400, detail="CSV file contains no valid header columns.")

        rows: list[dict[str, str]] = []
        for raw_row in reader:
            if not any((c or "").strip() for c in raw_row):
                continue
            row_dict = {}
            for idx, h in enumerate(headers):
                val = raw_row[idx] if idx < len(raw_row) else ""
                row_dict[h] = _sanitize_cell_value(val)
            rows.append(row_dict)
        return headers, rows, None

    if extension == ".xlsx":
        try:
            wb = load_workbook(filename=str(file_path), read_only=True, data_only=True)
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Malformed or corrupted XLSX workbook.") from exc
        try:
            ws = wb.active
            if ws is None:
                raise HTTPException(status_code=400, detail="XLSX workbook has no active worksheet.")
            sheet_name = ws.title
            row_iter = ws.iter_rows(values_only=True)
            try:
                headers_raw = next(row_iter)
            except StopIteration as exc:
                raise HTTPException(status_code=400, detail="XLSX worksheet is empty.") from exc
            headers = [_sanitize_cell_value(h) for h in headers_raw]
            headers = [h for h in headers if h != ""]
            if not headers:
                raise HTTPException(status_code=400, detail="XLSX worksheet contains no valid header columns.")
            rows = []
            for raw_row in row_iter:
                if not any(c is not None and str(c).strip() != "" for c in raw_row):
                    continue
                row_dict = {}
                for idx, h in enumerate(headers):
                    val = raw_row[idx] if idx < len(raw_row) else ""
                    row_dict[h] = _sanitize_cell_value(val)
                rows.append(row_dict)
            return headers, rows, sheet_name
        finally:
            wb.close()

    if extension == ".parquet":
        try:
            import pyarrow.parquet as pq
        except ImportError as exc:
            raise HTTPException(status_code=500, detail="Parquet parser (pyarrow) is not installed on the server.") from exc
        try:
            pf = pq.ParquetFile(str(file_path))
            headers = [str(name).strip() for name in pf.schema_arrow.names if str(name).strip()]
            if not headers:
                raise HTTPException(status_code=400, detail="Parquet file contains no valid columns.")
            rows = []
            for batch in pf.iter_batches(batch_size=2000):
                batch_dict = batch.to_pydict()
                n = batch.num_rows
                for i in range(n):
                    row_dict = {h: _sanitize_cell_value(batch_dict[h][i]) for h in headers}
                    rows.append(row_dict)
                    if len(rows) >= MAX_PARQUET_ROWS:
                        break
                if len(rows) >= MAX_PARQUET_ROWS:
                    break
            return headers, rows, "parquet"
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid or corrupted Parquet file: {exc}") from exc

    if extension in {".json", ".jsonl", ".ndjson"}:
        raw_bytes = file_path.read_bytes()
        if b"\x00" in raw_bytes:
            raise HTTPException(status_code=400, detail="Malformed JSON file: binary null bytes detected.")
        try:
            text = raw_bytes.decode("utf-8-sig").strip()
        except UnicodeDecodeError as exc:
            raise HTTPException(status_code=400, detail="Unable to decode JSON file as UTF-8.") from exc
        if not text:
            raise HTTPException(status_code=400, detail="JSON file is empty.")

        records: list[dict[str, Any]] = []
        try:
            if extension in {".jsonl", ".ndjson"}:
                for line in text.splitlines():
                    line_s = line.strip()
                    if not line_s:
                        continue
                    obj = json.loads(line_s)
                    if isinstance(obj, dict):
                        records.append(obj)
            else:
                parsed = json.loads(text)
                if isinstance(parsed, list):
                    records = [r for r in parsed if isinstance(r, dict)]
                elif isinstance(parsed, dict):
                    # Support SAP OData v2 {"d": {"results": [...]}} and v4 {"value": [...]} or {"items": [...]}
                    if isinstance(parsed.get("d"), dict) and isinstance(parsed["d"].get("results"), list):
                        records = [r for r in parsed["d"]["results"] if isinstance(r, dict)]
                    elif isinstance(parsed.get("value"), list):
                        records = [r for r in parsed["value"] if isinstance(r, dict)]
                    elif isinstance(parsed.get("items"), list):
                        records = [r for r in parsed["items"] if isinstance(r, dict)]
                    elif isinstance(parsed.get("records"), list):
                        records = [r for r in parsed["records"] if isinstance(r, dict)]
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Malformed JSON content: {exc}") from exc

        if not records:
            raise HTTPException(status_code=400, detail="JSON file contains no tabular object records.")

        header_set: list[str] = []
        seen_h: set[str] = set()
        for rec in records[:200]:
            for k in rec.keys():
                ks = str(k).strip()
                if ks and ks not in seen_h:
                    seen_h.add(ks)
                    header_set.append(ks)
        rows = [{h: _sanitize_cell_value(rec.get(h)) for h in header_set} for rec in records[:MAX_PARQUET_ROWS]]
        return header_set, rows, "json"

    raise HTTPException(
        status_code=400,
        detail="Unsupported file format. Supported formats: .csv, .tsv, .xlsx, .parquet, .json, .jsonl, .ndjson.",
    )


def suggest_column_mapping(data_category: str, detected_columns: list[str]) -> dict[str, Optional[str]]:
    cat = IMPORT_CATEGORIES[data_category]
    norm_to_orig = {_normalize_header(c): c for c in detected_columns}
    mapping: dict[str, Optional[str]] = {}
    for field in cat["fields"]:
        fname = field["name"]
        aliases = SAP_FIELD_ALIASES.get(fname, [fname])
        matched: Optional[str] = None
        for alias in aliases:
            if alias in norm_to_orig:
                matched = norm_to_orig[alias]
                break
        mapping[fname] = matched
    return mapping


def detect_category_from_headers(detected_columns: list[str]) -> Optional[str]:
    """Auto-detect which of the 11 SAP canonical categories a file belongs to based on its columns."""
    norm_headers = {_normalize_header(c) for c in detected_columns}
    best_cat: Optional[str] = None
    best_score: tuple[int, int, int] = (-1, -1, -1)

    for cat_key, cat in IMPORT_CATEGORIES.items():
        mapping = suggest_column_mapping(cat_key, detected_columns)
        req_fields = [f["name"] for f in cat["fields"] if f["required"]]
        if not all(mapping.get(f) for f in req_fields):
            continue
        exact_matches = sum(1 for f in cat["fields"] if f["name"] in norm_headers)
        total_matched = sum(1 for v in mapping.values() if v)
        # Prefer category with most exact canonical header matches, then most total matched fields
        score = (exact_matches, total_matched, len(req_fields))
        if score > best_score:
            best_score = score
            best_cat = cat_key

    return best_cat


async def handle_file_upload(
    db: Session,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    data_category: str,
    sap_source_system: str,
    file: UploadFile,
    allow_duplicate_file: bool = False,
) -> tuple[ImportBatch, ImportFile, dict[str, Optional[str]]]:
    if data_category not in IMPORT_CATEGORIES:
        raise HTTPException(status_code=400, detail=f"Unsupported data category: {data_category}")

    settings = get_settings()
    orig_name = Path(file.filename or "upload").name
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid file extension '{ext}'. Only .csv and .xlsx files are permitted.",
        )

    mime = (file.content_type or "application/octet-stream").lower()
    if mime not in ALLOWED_MIMES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported MIME type '{mime}'.",
        )

    content = await file.read()
    size_bytes = len(content)
    if size_bytes == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if size_bytes > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    # Validate magic bytes for XLSX (ZIP header PK\x03\x04) and Parquet (PAR1)
    if ext == ".xlsx" and not content.startswith(b"PK\x03\x04"):
        raise HTTPException(status_code=400, detail="File content does not match a valid XLSX archive.")
    if ext == ".parquet" and not content.startswith(b"PAR1"):
        raise HTTPException(status_code=400, detail="File content does not match a valid Apache Parquet file (missing PAR1 header).")

    file_sha256 = hashlib.sha256(content).hexdigest()

    existing_dup = db.execute(
        select(ImportFile)
        .join(ImportBatch, ImportFile.batch_id == ImportBatch.id)
        .where(
            ImportFile.organization_id == organization_id,
            ImportFile.file_sha256 == file_sha256,
            ImportBatch.data_category == data_category,
            ImportBatch.status.in_(["COMPLETED", "COMPLETED_WITH_ERRORS"]),
        )
    ).scalars().first()

    if existing_dup and not allow_duplicate_file:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate file detected: an identical file was already imported for this category. Use safe retry or explicitly confirm re-import.",
        )

    org_dir = settings.upload_path / str(organization_id)
    org_dir.mkdir(parents=True, exist_ok=True)
    stored_filename = f"{uuid.uuid4().hex}{ext}"
    stored_path = org_dir / stored_filename
    stored_path.write_bytes(content)

    try:
        headers, rows, sheet_name = parse_uploaded_file_rows(stored_path, ext)
    except HTTPException:
        stored_path.unlink(missing_ok=True)
        raise

    batch = ImportBatch(
        organization_id=organization_id,
        data_category=data_category,
        sap_source_system=sap_source_system,
        status="UPLOADED",
        created_by_user_id=user_id,
        total_rows=len(rows),
    )
    db.add(batch)
    db.flush()

    imp_file = ImportFile(
        organization_id=organization_id,
        batch_id=batch.id,
        original_filename=orig_name,
        stored_path=str(stored_path),
        file_extension=ext,
        mime_type=mime,
        file_size_bytes=size_bytes,
        file_sha256=file_sha256,
        detected_columns=headers,
        detected_row_count=len(rows),
        sheet_name=sheet_name,
        is_duplicate_file=existing_dup is not None,
    )
    db.add(imp_file)

    suggested = suggest_column_mapping(data_category, headers)
    mapping_obj = ImportColumnMapping(
        organization_id=organization_id,
        batch_id=batch.id,
        data_category=data_category,
        sap_source_system=sap_source_system,
        mapping_json=suggested,
        is_reusable_template=False,
        created_by_user_id=user_id,
    )
    db.add(mapping_obj)
    db.flush()
    return batch, imp_file, suggested


def validate_batch_rows(
    db: Session,
    batch: ImportBatch,
    imp_file: ImportFile,
    mapping: dict[str, Optional[str]],
) -> dict[str, Any]:
    cat = IMPORT_CATEGORIES[batch.data_category]
    headers, rows, _ = parse_uploaded_file_rows(Path(imp_file.stored_path), imp_file.file_extension)
    header_set = set(headers)

    # Check mapping references valid columns & covers required fields
    missing_required_mappings: list[str] = []
    invalid_mapped_columns: list[str] = []
    for f in cat["fields"]:
        fname = f["name"]
        src_col = mapping.get(fname)
        if src_col and src_col not in header_set:
            invalid_mapped_columns.append(f"{fname} -> '{src_col}' (not found in file)")
        if f["required"] and not src_col:
            missing_required_mappings.append(fname)

    errors: list[dict[str, Any]] = []
    if invalid_mapped_columns:
        for msg in invalid_mapped_columns:
            errors.append({"row_number": 0, "field": "mapping", "error": f"Invalid column mapping: {msg}"})
    if missing_required_mappings:
        for fname in missing_required_mappings:
            errors.append({"row_number": 0, "field": fname, "error": f"Required canonical field '{fname}' is not mapped."})

    preview_rows: list[dict[str, Any]] = []
    valid_records: list[dict[str, Any]] = []
    seen_business_keys: set[tuple] = set()
    valid_count = 0
    invalid_count = 0
    duplicate_count = 0

    for idx, raw_row in enumerate(rows, start=2):  # row 1 is header
        row_errors: list[dict[str, Any]] = []
        normalized: dict[str, Any] = {}

        # Formula injection check across all raw cells
        for col_name, cell_val in raw_row.items():
            if _check_formula_injection(cell_val):
                row_errors.append({
                    "row_number": idx,
                    "field": col_name,
                    "error": f"Potential spreadsheet formula injection blocked in column '{col_name}'.",
                })

        for f in cat["fields"]:
            fname = f["name"]
            ftype = f["type"]
            required = f["required"]
            src_col = mapping.get(fname)
            raw_val = raw_row.get(src_col, "").strip() if src_col else ""

            if not raw_val:
                if required:
                    row_errors.append({
                        "row_number": idx,
                        "field": fname,
                        "error": f"Missing required value for '{fname}'.",
                    })
                else:
                    normalized[fname] = None
                continue

            try:
                if ftype == "string":
                    normalized[fname] = raw_val
                elif ftype == "country":
                    code = raw_val.upper()
                    if len(code) != 2 or not code.isalpha():
                        raise ValueError(f"Invalid ISO country code '{raw_val}'. Expected 2-letter code.")
                    normalized[fname] = code
                elif ftype == "currency":
                    curr = raw_val.upper()
                    if curr not in SUPPORTED_CURRENCIES:
                        raise ValueError(f"Unsupported currency '{raw_val}'. Must be a supported ISO 4217 code.")
                    normalized[fname] = curr
                elif ftype == "decimal":
                    d = parse_decimal_strict(raw_val)
                    normalized[fname] = str(d)
                elif ftype == "integer":
                    normalized[fname] = int(raw_val)
                elif ftype == "date":
                    parsed_d = parse_date_strict(raw_val)
                    normalized[fname] = parsed_d.isoformat()
            except ValueError as exc:
                row_errors.append({"row_number": idx, "field": fname, "error": str(exc)})

        # Business key duplicate detection within file
        bkey_fields = cat.get("business_key", [])
        if bkey_fields and not row_errors:
            bkey = tuple(str(normalized.get(k, "")) for k in bkey_fields)
            if bkey in seen_business_keys:
                duplicate_count += 1
                row_errors.append({
                    "row_number": idx,
                    "field": "+".join(bkey_fields),
                    "error": f"Duplicate record key in file: {' / '.join(bkey)}.",
                })
            else:
                seen_business_keys.add(bkey)

        is_valid = len(row_errors) == 0 and not missing_required_mappings and not invalid_mapped_columns
        if is_valid:
            valid_count += 1
            valid_records.append({"row_number": idx, "raw": raw_row, "normalized": normalized})
        else:
            invalid_count += 1
            errors.extend(row_errors)

        if len(preview_rows) < 10:
            preview_rows.append({
                "row_number": idx,
                "raw": raw_row,
                "normalized": normalized,
                "is_valid": is_valid,
                "errors": [e["error"] for e in row_errors],
            })

    batch.total_rows = len(rows)
    batch.valid_rows = valid_count
    batch.invalid_rows = invalid_count
    batch.duplicate_rows = duplicate_count
    batch.validation_errors = errors[:500]  # cap stored payload while preserving total counts
    batch.validation_summary = {
        "total_rows": len(rows),
        "valid_rows": valid_count,
        "invalid_rows": invalid_count,
        "duplicate_rows": duplicate_count,
        "missing_required_mappings": missing_required_mappings,
        "invalid_mapped_columns": invalid_mapped_columns,
        "can_confirm": valid_count > 0 and not missing_required_mappings and not invalid_mapped_columns,
    }
    batch.status = "VALIDATED"
    db.flush()

    return {
        "batch_id": str(batch.id),
        "status": batch.status,
        "summary": batch.validation_summary,
        "preview_rows": preview_rows,
        "errors": errors[:200],
        "valid_records_internal": valid_records,
    }


def _persist_canonical_entity(
    db: Session,
    *,
    organization_id: uuid.UUID,
    data_category: str,
    norm: dict[str, Any],
    source_file_id: uuid.UUID,
    row_number: int,
    existing_map: Optional[dict[str, Any]] = None,
) -> uuid.UUID:
    common = {
        "id": uuid.uuid4(),
        "organization_id": organization_id,
        "source_file_id": source_file_id,
        "source_row_number": row_number,
        "is_demo": False,
    }

    if data_category == "suppliers":
        existing = existing_map.get(norm["supplier_id"]) if existing_map is not None else db.execute(
            select(Supplier).where(
                Supplier.organization_id == organization_id,
                Supplier.supplier_id == norm["supplier_id"],
            )
        ).scalar_one_or_none()
        if existing:
            existing.supplier_name = norm["supplier_name"]
            existing.country = norm.get("country")
            existing.tax_identifier = norm.get("tax_identifier")
            existing.currency = norm["currency"]
            existing.payment_terms = norm.get("payment_terms")
            existing.source_file_id = source_file_id
            existing.source_row_number = row_number
            return existing.id
        obj = Supplier(
            supplier_id=norm["supplier_id"],
            supplier_name=norm["supplier_name"],
            country=norm.get("country"),
            tax_identifier=norm.get("tax_identifier"),
            currency=norm["currency"],
            payment_terms=norm.get("payment_terms"),
            **common,
        )
        if existing_map is not None:
            existing_map[norm["supplier_id"]] = obj
    elif data_category == "purchase_orders":
        obj = PurchaseOrder(
            po_number=norm["po_number"],
            supplier_id=norm["supplier_id"],
            company_code=norm["company_code"],
            plant=norm.get("plant"),
            currency=norm["currency"],
            document_date=date.fromisoformat(norm["document_date"]),
            payment_terms=norm.get("payment_terms"),
            total_net_value=Decimal(norm["total_net_value"]) if norm.get("total_net_value") else None,
            **common,
        )
    elif data_category == "purchase_order_items":
        obj = PurchaseOrderItem(
            po_number=norm["po_number"],
            po_item=norm["po_item"],
            supplier_id=norm["supplier_id"],
            company_code=norm["company_code"],
            plant=norm.get("plant"),
            material_number=norm.get("material_number"),
            quantity=Decimal(norm["quantity"]),
            unit_of_measure=norm["unit_of_measure"],
            net_unit_price=Decimal(norm["net_unit_price"]),
            currency=norm["currency"],
            document_date=date.fromisoformat(norm["document_date"]),
            **common,
        )
    elif data_category == "goods_receipts":
        obj = GoodsReceipt(
            material_document=norm["material_document"],
            document_year=int(norm["document_year"]),
            document_item=norm["document_item"],
            po_number=norm["po_number"],
            po_item=norm["po_item"],
            quantity=Decimal(norm["quantity"]),
            unit_of_measure=norm["unit_of_measure"],
            posting_date=date.fromisoformat(norm["posting_date"]),
            movement_type=norm["movement_type"],
            reversal_reference=norm.get("reversal_reference"),
            **common,
        )
    elif data_category == "supplier_invoices":
        obj = SupplierInvoice(
            invoice_id=norm["invoice_id"],
            supplier_id=norm["supplier_id"],
            invoice_reference=norm["invoice_reference"],
            invoice_date=date.fromisoformat(norm["invoice_date"]),
            company_code=norm["company_code"],
            net_amount=Decimal(norm["net_amount"]),
            tax_amount=Decimal(norm["tax_amount"]) if norm.get("tax_amount") else Decimal("0.0000"),
            gross_amount=Decimal(norm["gross_amount"]),
            currency=norm["currency"],
            purchase_order_reference=norm.get("purchase_order_reference"),
            **common,
        )
    elif data_category == "invoice_items":
        obj = InvoiceItem(
            invoice_id=norm["invoice_id"],
            invoice_item=norm["invoice_item"],
            po_number=norm.get("po_number"),
            po_item=norm.get("po_item"),
            material_number=norm.get("material_number"),
            quantity=Decimal(norm["quantity"]),
            unit_of_measure=norm["unit_of_measure"],
            unit_price=Decimal(norm["unit_price"]),
            line_amount=Decimal(norm["line_amount"]),
            currency=norm["currency"],
            **common,
        )
    elif data_category == "accounting_documents":
        obj = AccountingDocument(
            accounting_document=norm["accounting_document"],
            fiscal_year=int(norm["fiscal_year"]),
            company_code=norm["company_code"],
            document_type=norm["document_type"],
            posting_date=date.fromisoformat(norm["posting_date"]),
            document_date=date.fromisoformat(norm["document_date"]),
            supplier_id=norm.get("supplier_id"),
            reference_number=norm.get("reference_number"),
            amount=Decimal(norm["amount"]),
            currency=norm["currency"],
            debit_credit_indicator=norm.get("debit_credit_indicator") or "S",
            reversal_document=norm.get("reversal_document"),
            **common,
        )
    elif data_category == "payments":
        obj = Payment(
            payment_id=norm["payment_id"],
            supplier_id=norm["supplier_id"],
            accounting_document=norm["accounting_document"],
            invoice_reference=norm["invoice_reference"],
            payment_date=date.fromisoformat(norm["payment_date"]),
            amount=Decimal(norm["amount"]),
            currency=norm["currency"],
            company_code=norm["company_code"],
            **common,
        )
    elif data_category == "returns":
        obj = ReturnRecord(
            return_document=norm["return_document"],
            supplier_id=norm["supplier_id"],
            po_number=norm["po_number"],
            po_item=norm["po_item"],
            quantity=Decimal(norm["quantity"]),
            posting_date=date.fromisoformat(norm["posting_date"]),
            reason_code=norm.get("reason_code"),
            **common,
        )
    elif data_category == "credit_notes":
        obj = CreditNote(
            credit_note_id=norm["credit_note_id"],
            supplier_id=norm["supplier_id"],
            original_invoice_reference=norm["original_invoice_reference"],
            amount=Decimal(norm["amount"]),
            currency=norm["currency"],
            posting_date=date.fromisoformat(norm["posting_date"]),
            company_code=norm.get("company_code"),
            **common,
        )
    elif data_category == "payment_terms":
        existing = existing_map.get(norm["payment_term_code"]) if existing_map is not None else db.execute(
            select(PaymentTerm).where(
                PaymentTerm.organization_id == organization_id,
                PaymentTerm.payment_term_code == norm["payment_term_code"],
            )
        ).scalar_one_or_none()
        if existing:
            existing.description = norm.get("description")
            existing.discount_percentage = Decimal(norm["discount_percentage"])
            existing.discount_days = int(norm["discount_days"])
            existing.net_due_days = int(norm["net_due_days"])
            existing.source_file_id = source_file_id
            existing.source_row_number = row_number
            return existing.id
        obj = PaymentTerm(
            payment_term_code=norm["payment_term_code"],
            description=norm.get("description"),
            discount_percentage=Decimal(norm["discount_percentage"]),
            discount_days=int(norm["discount_days"]),
            net_due_days=int(norm["net_due_days"]),
            **common,
        )
        if existing_map is not None:
            existing_map[norm["payment_term_code"]] = obj
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported category: {data_category}")

    db.add(obj)
    return obj.id


def confirm_and_import_batch(
    db: Session,
    *,
    batch: ImportBatch,
    imp_file: ImportFile,
    mapping: dict[str, Optional[str]],
    user_id: uuid.UUID,
) -> ImportBatch:
    if batch.status in ("COMPLETED", "COMPLETED_WITH_ERRORS"):
        raise HTTPException(status_code=409, detail="This import batch has already been committed.")
    if batch.status == "REJECTED":
        raise HTTPException(status_code=409, detail="Rejected batches cannot be confirmed. Create a retry batch instead.")

    validation = validate_batch_rows(db, batch, imp_file, mapping)
    summary = validation["summary"]
    if not summary["can_confirm"]:
        first_err = validation["errors"][0]["error"] if validation.get("errors") else ""
        raise HTTPException(
            status_code=400,
            detail=f"Batch cannot be confirmed: {first_err or 'ensure required columns are mapped and at least one valid row exists.'}",
        )

    batch.confirmed_by_user_id = user_id
    batch.confirmed_at = datetime.now(timezone.utc)
    batch.status = "IMPORTING"
    db.flush()

    valid_records = validation["valid_records_internal"]
    imported_count = 0

    # Also persist invalid rows in source_records so nothing is silently discarded
    error_by_row: dict[int, list[dict[str, Any]]] = {}
    for err in validation["errors"]:
        rn = err.get("row_number", 0)
        if rn > 0:
            error_by_row.setdefault(rn, []).append(err)

    _, all_rows, _ = parse_uploaded_file_rows(Path(imp_file.stored_path), imp_file.file_extension)
    valid_row_nums = {r["row_number"] for r in valid_records}

    for idx, raw_row in enumerate(all_rows, start=2):
        if idx not in valid_row_nums:
            rhash = hashlib.sha256(json.dumps(raw_row, sort_keys=True).encode("utf-8")).hexdigest()
            db.add(
                SourceRecord(
                    organization_id=batch.organization_id,
                    batch_id=batch.id,
                    import_file_id=imp_file.id,
                    data_category=batch.data_category,
                    row_number=idx,
                    raw_payload=raw_row,
                    record_hash=rhash,
                    validation_status="INVALID",
                    validation_errors=error_by_row.get(idx, []),
                    is_demo=False,
                )
            )

    existing_map: Optional[dict[str, Any]] = None
    if batch.data_category == "suppliers":
        existing_map = {
            s.supplier_id: s
            for s in db.execute(
                select(Supplier).where(Supplier.organization_id == batch.organization_id)
            ).scalars().all()
        }
    elif batch.data_category == "payment_terms":
        existing_map = {
            pt.payment_term_code: pt
            for pt in db.execute(
                select(PaymentTerm).where(PaymentTerm.organization_id == batch.organization_id)
            ).scalars().all()
        }

    normalized_records_to_add: list[NormalizedRecord] = []
    for rec in valid_records:
        rn = rec["row_number"]
        raw_row = rec["raw"]
        norm = rec["normalized"]
        rhash = hashlib.sha256(json.dumps(raw_row, sort_keys=True).encode("utf-8")).hexdigest()

        src_id = uuid.uuid4()
        src_rec = SourceRecord(
            id=src_id,
            organization_id=batch.organization_id,
            batch_id=batch.id,
            import_file_id=imp_file.id,
            data_category=batch.data_category,
            row_number=rn,
            raw_payload=raw_row,
            record_hash=rhash,
            validation_status="VALID",
            validation_errors=None,
            is_demo=False,
        )
        db.add(src_rec)

        canonical_id = _persist_canonical_entity(
            db,
            organization_id=batch.organization_id,
            data_category=batch.data_category,
            norm=norm,
            source_file_id=imp_file.id,
            row_number=rn,
            existing_map=existing_map,
        )

        normalized_records_to_add.append(
            NormalizedRecord(
                id=uuid.uuid4(),
                organization_id=batch.organization_id,
                batch_id=batch.id,
                source_record_id=src_id,
                import_file_id=imp_file.id,
                source_row_number=rn,
                data_category=batch.data_category,
                canonical_entity_id=canonical_id,
                normalized_payload=norm,
                is_demo=False,
            )
        )
        imported_count += 1

    # Single bulk flush for source_records + canonical entities before normalized_records FK insert
    db.flush()
    db.add_all(normalized_records_to_add)

    batch.imported_rows = imported_count
    batch.completed_at = datetime.now(timezone.utc)
    batch.status = "COMPLETED_WITH_ERRORS" if batch.invalid_rows > 0 else "COMPLETED"
    db.flush()
    return batch
