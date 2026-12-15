import io
from openpyxl import Workbook

from app.core.config import get_settings
from tests.conftest import login_as


def _make_xlsx_bytes(headers: list[str], rows: list[list]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.append(headers)
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_valid_csv_import_full_lifecycle(test_env):
    client = test_env["client"]
    headers = login_as(client, "admin@alpha.com")

    csv_data = (
        "LIFNR,NAME1,LAND1,STCEG,WAERS,ZTERM\n"
        "V-9001,Precision Casting AG,DE,DE111222333,EUR,2N10\n"
        "V-9002,Alpine Fasteners Inc,US,US-99-1122,USD,NT30\n"
    ).encode("utf-8")

    # Upload
    up = client.post(
        "/api/v1/imports/upload",
        data={"data_category": "suppliers", "sap_source_system": "SAP_ECC"},
        files={"file": ("lfa1_export.csv", csv_data, "text/csv")},
        headers=headers,
    )
    assert up.status_code == 200, up.text
    batch = up.json()
    batch_id = batch["id"]
    assert batch["suggested_mapping"]["supplier_id"] == "LIFNR"
    assert batch["suggested_mapping"]["supplier_name"] == "NAME1"

    # Save mapping
    mp = client.put(
        f"/api/v1/imports/batches/{batch_id}/mapping",
        json={"mapping": batch["suggested_mapping"], "save_as_template": True, "template_name": "ECC_LFA1"},
        headers=headers,
    )
    assert mp.status_code == 200

    # Validate
    val = client.post(f"/api/v1/imports/batches/{batch_id}/validate", headers=headers)
    assert val.status_code == 200
    assert val.json()["summary"]["valid_rows"] == 2
    assert val.json()["summary"]["invalid_rows"] == 0

    # Confirm
    conf = client.post(f"/api/v1/imports/batches/{batch_id}/confirm", headers=headers)
    assert conf.status_code == 200
    assert conf.json()["status"] == "COMPLETED"
    assert conf.json()["imported_rows"] == 2

    # Duplicate file upload prevention (409)
    dup = client.post(
        "/api/v1/imports/upload",
        data={"data_category": "suppliers", "sap_source_system": "SAP_ECC"},
        files={"file": ("lfa1_export.csv", csv_data, "text/csv")},
        headers=headers,
    )
    assert dup.status_code == 409

    # Safe retry mechanism
    retry = client.post(f"/api/v1/imports/batches/{batch_id}/retry", headers=headers)
    assert retry.status_code == 200
    assert retry.json()["retry_of_batch_id"] == batch_id


def test_valid_xlsx_import_invoices(test_env):
    client = test_env["client"]
    headers = login_as(client, "admin@alpha.com")

    xlsx_bytes = _make_xlsx_bytes(
        [
            "invoice_id", "supplier_id", "invoice_reference", "invoice_date",
            "company_code", "net_amount", "tax_amount", "gross_amount", "currency",
        ],
        [
            ["5105001", "V-9001", "EXT-001", "2026-03-01", "1000", "1000.00", "190.00", "1190.00", "EUR"],
            ["5105002", "V-9002", "EXT-002", "20260305", "2000", "2500.50", "175.04", "2675.54", "USD"],
        ],
    )
    up = client.post(
        "/api/v1/imports/upload",
        data={"data_category": "supplier_invoices", "sap_source_system": "SAP_S4HANA"},
        files={
            "file": (
                "rbkp_2026.xlsx",
                xlsx_bytes,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        headers=headers,
    )
    assert up.status_code == 200, up.text
    batch_id = up.json()["id"]
    val = client.post(f"/api/v1/imports/batches/{batch_id}/validate", headers=headers)
    assert val.status_code == 200
    assert val.json()["summary"]["valid_rows"] == 2
    conf = client.post(f"/api/v1/imports/batches/{batch_id}/confirm", headers=headers)
    assert conf.status_code == 200
    assert conf.json()["imported_rows"] == 2


def test_validation_catches_bad_amounts_currencies_dates_duplicates_and_formulas(test_env):
    client = test_env["client"]
    headers = login_as(client, "admin@alpha.com")

    csv_data = (
        "invoice_id,supplier_id,invoice_reference,invoice_date,company_code,net_amount,tax_amount,gross_amount,currency\n"
        "INV-1,V-1,REF-1,2026-02-10,1000,100.00,19.00,119.00,EUR\n"
        "INV-1,V-1,REF-1,2026-02-10,1000,100.00,19.00,119.00,EUR\n"  # duplicate key
        "INV-2,V-1,REF-2,not-a-date,1000,100.00,19.00,119.00,EUR\n"  # invalid date
        "INV-3,V-1,REF-3,2026-02-10,1000,ABC,19.00,119.00,EUR\n"  # invalid amount
        "INV-4,V-1,REF-4,2026-02-10,1000,100.00,19.00,119.00,ZZZ\n"  # unsupported currency
        ",V-1,REF-5,2026-02-10,1000,100.00,19.00,119.00,EUR\n"  # missing required field
        "INV-6,V-1,=CMD|' /C calc'!A0,2026-02-10,1000,100.00,19.00,119.00,EUR\n"  # formula injection
    ).encode("utf-8")

    up = client.post(
        "/api/v1/imports/upload",
        data={"data_category": "supplier_invoices", "sap_source_system": "SAP_S4HANA"},
        files={"file": ("dirty_invoices.csv", csv_data, "text/csv")},
        headers=headers,
    )
    assert up.status_code == 200
    batch_id = up.json()["id"]

    val = client.post(f"/api/v1/imports/batches/{batch_id}/validate", headers=headers)
    assert val.status_code == 200
    data = val.json()
    assert data["summary"]["total_rows"] == 7
    assert data["summary"]["valid_rows"] == 1
    assert data["summary"]["invalid_rows"] == 6
    assert data["summary"]["duplicate_rows"] == 1

    # Confirming imports only the 1 valid row and marks COMPLETED_WITH_ERRORS
    conf = client.post(f"/api/v1/imports/batches/{batch_id}/confirm", headers=headers)
    assert conf.status_code == 200
    assert conf.json()["status"] == "COMPLETED_WITH_ERRORS"
    assert conf.json()["imported_rows"] == 1


def test_invalid_file_uploads_malformed_and_oversized(test_env):
    client = test_env["client"]
    headers = login_as(client, "admin@alpha.com")

    # Disallowed extension (.exe)
    bad_ext = client.post(
        "/api/v1/imports/upload",
        data={"data_category": "suppliers"},
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
        headers=headers,
    )
    assert bad_ext.status_code == 400

    # Fake XLSX (wrong magic bytes)
    bad_xlsx = client.post(
        "/api/v1/imports/upload",
        data={"data_category": "suppliers"},
        files={
            "file": (
                "corrupted.xlsx",
                b"NOT_A_ZIP_FILE",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        headers=headers,
    )
    assert bad_xlsx.status_code == 400

    # Malformed binary CSV (null bytes)
    bad_csv = client.post(
        "/api/v1/imports/upload",
        data={"data_category": "suppliers"},
        files={"file": ("binary.csv", b"col1,col2\n\x00\x01\x02", "text/csv")},
        headers=headers,
    )
    assert bad_csv.status_code == 400

    # Oversized file
    settings = get_settings()
    orig_mb = settings.MAX_UPLOAD_SIZE_MB
    settings.MAX_UPLOAD_SIZE_MB = 1
    try:
        big_csv = b"a,b\n" + (b"1,2\n" * 300000)  # > 1 MB
        big_res = client.post(
            "/api/v1/imports/upload",
            data={"data_category": "suppliers"},
            files={"file": ("huge.csv", big_csv, "text/csv")},
            headers=headers,
        )
        assert big_res.status_code == 413
    finally:
        settings.MAX_UPLOAD_SIZE_MB = orig_mb
