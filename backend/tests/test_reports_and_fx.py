from sqlalchemy import select

from app.models.findings import Finding
from app.services.demo_service import seed_demo_dataset
from tests.conftest import login_as


def test_fx_consolidation_and_custom_rate_upsert(test_env):
    client = test_env["client"]
    db = test_env["db"]
    org_a = test_env["org_a"]
    admin_a = test_env["admin_a"]

    seed_demo_dataset(db, org_a.id, admin_a.id)
    headers = login_as(client, "admin@alpha.com")

    # Baseline FX rates auto-seeded and consolidated in EUR
    cons = client.get("/api/v1/reports/consolidated-summary?target_currency=EUR", headers=headers)
    assert cons.status_code == 200, cons.text
    body = cons.json()
    assert body["target_currency"] == "EUR"
    assert body["missing_rates"] == []
    assert len(body["rates_applied"]) == 3  # EUR, GBP, USD
    assert float(body["consolidated"]["potential"]) > 0

    # Upsert custom corporate treasury FX rate
    up = client.post(
        "/api/v1/reports/fx-rates",
        json={
            "from_currency": "USD",
            "to_currency": "EUR",
            "rate": "0.950000",
            "effective_date": "2026-12-15",
            "source": "Treasury Audited Spot",
        },
        headers=headers,
    )
    assert up.status_code == 200
    assert up.json()["rate"] == "0.950000"


def test_cfo_pdf_and_claim_pack_pdf_generation_and_rbac(test_env):
    client = test_env["client"]
    db = test_env["db"]
    org_a = test_env["org_a"]
    admin_a = test_env["admin_a"]

    seed_demo_dataset(db, org_a.id, admin_a.id)
    finding = db.execute(select(Finding).where(Finding.organization_id == org_a.id)).scalars().first()
    assert finding is not None

    admin_headers = login_as(client, "admin@alpha.com")
    viewer_headers = login_as(client, "viewer@alpha.com")

    # Executive Audit PDF
    pdf_res = client.get("/api/v1/reports/executive-audit.pdf?target_currency=EUR", headers=admin_headers)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF")

    # Supplier Claim Pack PDF
    cp_res = client.get(f"/api/v1/reports/findings/{finding.id}/claim-pack.pdf", headers=admin_headers)
    assert cp_res.status_code == 200
    assert cp_res.headers["content-type"] == "application/pdf"
    assert cp_res.content.startswith(b"%PDF")

    # Viewer cannot download PDF exports or modify FX rates
    assert client.get("/api/v1/reports/executive-audit.pdf", headers=viewer_headers).status_code == 403
    assert client.get(f"/api/v1/reports/findings/{finding.id}/claim-pack.pdf", headers=viewer_headers).status_code == 403
    assert (
        client.post(
            "/api/v1/reports/fx-rates",
            json={"from_currency": "USD", "to_currency": "EUR", "rate": "0.91", "effective_date": "2026-12-15"},
            headers=viewer_headers,
        ).status_code
        == 403
    )
