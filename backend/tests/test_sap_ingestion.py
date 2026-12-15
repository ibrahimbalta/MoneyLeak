from app.services.dropzone_service import resolve_tenant_dropzone_dir
from tests.conftest import login_as


def test_dropzone_profile_security_and_automated_scan_with_analysis(test_env):
    client = test_env["client"]
    org_a = test_env["org_a"]
    admin_headers = login_as(client, "admin@alpha.com")
    viewer_headers = login_as(client, "viewer@alpha.com")

    # Path traversal in subfolder must be rejected (400)
    bad_path = client.post(
        "/api/v1/admin/sap-ingestion-profiles",
        json={
            "name": "Evil Path",
            "mode": "DROP_ZONE",
            "data_category": "payments",
            "drop_zone_subfolder": "../../etc",
        },
        headers=admin_headers,
    )
    assert bad_path.status_code == 400

    # Non-HTTPS OData URL must be rejected (400)
    bad_odata = client.post(
        "/api/v1/admin/sap-ingestion-profiles",
        json={
            "name": "Insecure OData",
            "mode": "ODATA_READ_ONLY",
            "data_category": "payments",
            "odata_endpoint_url": "http://sap.local/odata",
        },
        headers=admin_headers,
    )
    assert bad_odata.status_code == 400

    # Viewer cannot create profiles (403)
    assert (
        client.post(
            "/api/v1/admin/sap-ingestion-profiles",
            json={"name": "Blocked", "mode": "DROP_ZONE", "data_category": "payments", "drop_zone_subfolder": "test"},
            headers=viewer_headers,
        ).status_code
        == 403
    )

    # Create valid Drop-Zone profile with auto_run_analysis=True
    created = client.post(
        "/api/v1/admin/sap-ingestion-profiles",
        json={
            "name": "Nightly Payments Drop-Zone",
            "mode": "DROP_ZONE",
            "sap_source_system": "SAP_S4HANA",
            "data_category": "payments",
            "drop_zone_subfolder": "nightly_pay",
            "auto_run_analysis": True,
        },
        headers=admin_headers,
    )
    assert created.status_code == 200, created.text
    prof_id = created.json()["id"]

    # Place a CSV containing a duplicate payment into the tenant drop-zone folder
    drop_dir = resolve_tenant_dropzone_dir(org_a.id, "nightly_pay")
    csv_file = drop_dir / "regup_2026_03.csv"
    csv_file.write_text(
        "payment_id,supplier_id,accounting_document,invoice_reference,payment_date,amount,currency,company_code\n"
        "DZ-PAY-1,V-DZ-1,FI-901,INV-DZ-55,2026-03-01,8400.00,EUR,1000\n"
        "DZ-PAY-2,V-DZ-1,FI-902,INV-DZ-55A,2026-03-04,8400.00,EUR,1000\n",
        encoding="utf-8",
    )

    # Scan 1: imports 2 rows and automatically triggers Phase 2 analysis run
    scan1 = client.post(f"/api/v1/admin/sap-ingestion-profiles/{prof_id}/scan", headers=admin_headers)
    assert scan1.status_code == 200, scan1.text
    s1 = scan1.json()
    assert s1["files_found"] == 1
    assert s1["files_imported"] == 1
    assert s1["total_rows_imported"] == 2
    assert s1["triggered_analysis_run"] is not None

    # Verify the duplicate payment was automatically detected!
    findings = client.get("/api/v1/findings?data_scope=real", headers=admin_headers).json()["items"]
    assert any(f["finding_type"] == "DUPLICATE_PAYMENT" and f["potential_amount"] == "8400.00" for f in findings)

    # Scan 2: identical file skipped via SHA-256 deduplication
    scan2 = client.post(f"/api/v1/admin/sap-ingestion-profiles/{prof_id}/scan", headers=admin_headers)
    assert scan2.status_code == 200
    assert scan2.json()["files_skipped_duplicate"] == 1
    assert scan2.json()["files_imported"] == 0
