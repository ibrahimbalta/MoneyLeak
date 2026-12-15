from tests.conftest import login_as


def test_retention_policy_purge_and_rbac(test_env):
    client = test_env["client"]
    admin_headers = login_as(client, "admin@alpha.com")
    viewer_headers = login_as(client, "viewer@alpha.com")

    pol = client.get("/api/v1/admin/retention-policy", headers=admin_headers)
    assert pol.status_code == 200
    assert pol.json()["raw_import_retention_days"] == 365

    upd = client.put(
        "/api/v1/admin/retention-policy",
        json={
            "raw_import_retention_days": 180,
            "finding_retention_days": 2555,
            "audit_log_retention_days": 2555,
            "auto_purge_enabled": True,
        },
        headers=admin_headers,
    )
    assert upd.status_code == 200
    assert upd.json()["raw_import_retention_days"] == 180

    # Dry-run & live purge
    dry = client.post("/api/v1/admin/retention-policy/purge", json={"dry_run": True}, headers=admin_headers)
    assert dry.status_code == 200
    assert dry.json()["dry_run"] is True

    live = client.post("/api/v1/admin/retention-policy/purge", json={"dry_run": False}, headers=admin_headers)
    assert live.status_code == 200
    assert live.json()["last_purge_at"] is not None

    # Viewer cannot modify policy or execute purge
    assert (
        client.put(
            "/api/v1/admin/retention-policy",
            json={
                "raw_import_retention_days": 90,
                "finding_retention_days": 365,
                "audit_log_retention_days": 365,
                "auto_purge_enabled": False,
            },
            headers=viewer_headers,
        ).status_code
        == 403
    )
    assert client.post("/api/v1/admin/retention-policy/purge", json={"dry_run": False}, headers=viewer_headers).status_code == 403


def test_sso_configuration_https_validation_and_siem_audit_export(test_env):
    client = test_env["client"]
    admin_headers = login_as(client, "admin@alpha.com")
    auditor_headers = login_as(client, "auditor@alpha.com")
    viewer_headers = login_as(client, "viewer@alpha.com")

    # Non-HTTPS issuer must be rejected
    bad_sso = client.put(
        "/api/v1/admin/sso",
        json={
            "provider": "ENTRA_ID",
            "issuer_url": "http://insecure.example.com",
            "client_id": "abc",
            "allowed_email_domains": ["alpha.com"],
            "is_enabled": True,
        },
        headers=admin_headers,
    )
    assert bad_sso.status_code == 400

    # Valid HTTPS Entra ID configuration succeeds
    ok_sso = client.put(
        "/api/v1/admin/sso",
        json={
            "provider": "ENTRA_ID",
            "issuer_url": "https://login.microsoftonline.com/tenant-123/v2.0",
            "client_id": "client-xyz",
            "allowed_email_domains": ["alpha.com"],
            "is_enabled": True,
            "enforce_sso": False,
        },
        headers=admin_headers,
    )
    assert ok_sso.status_code == 200
    assert ok_sso.json()["is_enabled"] is True

    # Auditor can export SIEM JSON & CSV audit logs; Viewer is blocked (403)
    csv_exp = client.get("/api/v1/admin/audit-logs/export?format=csv", headers=auditor_headers)
    assert csv_exp.status_code == 200
    assert "timestamp,actor_email,action" in csv_exp.text

    json_exp = client.get("/api/v1/admin/audit-logs/export?format=json", headers=auditor_headers)
    assert json_exp.status_code == 200
    assert "events" in json_exp.json()

    assert client.get("/api/v1/admin/audit-logs/export?format=json", headers=viewer_headers).status_code == 403
