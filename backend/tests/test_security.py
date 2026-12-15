from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.models.auth import UserSession
from tests.conftest import login_as


def test_unauthenticated_api_requests_rejected(test_env):
    client = test_env["client"]
    for path in (
        "/api/v1/auth/me",
        "/api/v1/dashboard/summary",
        "/api/v1/findings",
        "/api/v1/findings/export",
        "/api/v1/imports/batches",
        "/api/v1/admin/users",
        "/api/v1/admin/audit-logs",
    ):
        res = client.get(path)
        assert res.status_code == 401, f"Expected 401 for {path}, got {res.status_code}"


def test_role_escalation_and_unauthorized_exports_blocked(test_env):
    client = test_env["client"]
    viewer_headers = login_as(client, "viewer@alpha.com")
    analyst_headers = login_as(client, "analyst@alpha.com")

    # Read-only viewer cannot export financial findings
    exp_res = client.get("/api/v1/findings/export", headers=viewer_headers)
    assert exp_res.status_code == 403

    # Read-only viewer cannot upload files
    up_res = client.post(
        "/api/v1/imports/upload",
        data={"data_category": "suppliers"},
        files={"file": ("v.csv", b"supplier_id,supplier_name,currency\nV1,Test,EUR\n", "text/csv")},
        headers=viewer_headers,
    )
    assert up_res.status_code == 403

    # AP Analyst cannot access User Management or create an Org Admin (role escalation blocked)
    esc_res = client.post(
        "/api/v1/admin/users",
        json={
            "email": "hacker@alpha.com",
            "full_name": "Escalated User",
            "password": "StrongPassword2026!",
            "role_code": "ORG_ADMIN",
        },
        headers=analyst_headers,
    )
    assert esc_res.status_code == 403

    # AP Analyst cannot view Audit Logs
    audit_res = client.get("/api/v1/admin/audit-logs", headers=analyst_headers)
    assert audit_res.status_code == 403

    # Auditor CAN view Audit Logs and export findings, but CANNOT upload files or manage users
    auditor_headers = login_as(client, "auditor@alpha.com")
    assert client.get("/api/v1/admin/audit-logs", headers=auditor_headers).status_code == 200
    assert client.get("/api/v1/findings/export", headers=auditor_headers).status_code == 200
    assert client.get("/api/v1/admin/users", headers=auditor_headers).status_code == 403


def test_session_expiration_and_logout_revocation(test_env):
    client = test_env["client"]
    db = test_env["db"]

    headers = login_as(client, "admin@alpha.com")
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200

    # Force session expiration in DB
    sess = db.execute(select(UserSession)).scalars().first()
    assert sess is not None
    sess.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
    db.commit()

    expired_res = client.get("/api/v1/auth/me", headers=headers)
    assert expired_res.status_code == 401

    # Fresh login + explicit logout revokes session
    headers2 = login_as(client, "admin@alpha.com")
    assert client.post("/api/v1/auth/logout", headers=headers2).status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers2).status_code == 401


def test_security_headers_present(test_env):
    client = test_env["client"]
    res = client.get("/health")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
