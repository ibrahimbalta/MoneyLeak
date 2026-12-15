from decimal import Decimal
import subprocess
import sys
from pathlib import Path

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models.findings import Finding
from app.models.master_data import CompanyCode, Supplier
from app.services.demo_service import clear_demo_data, seed_demo_dataset
from tests.conftest import login_as


def test_alembic_migrations_run_cleanly(tmp_path: Path):
    """Verify Alembic upgrade head runs cleanly against a fresh SQLite database."""
    db_path = tmp_path / "alembic_check.db"
    backend_dir = Path(__file__).resolve().parents[1]
    env = dict(**__import__("os").environ)
    env["DATABASE_URL"] = f"sqlite:///{db_path}"
    proc = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=str(backend_dir),
        env=env,
        capture_output=True,
        text=True,
    )
    assert proc.returncode == 0, proc.stderr


def test_database_constraints_and_decimal_precision(test_env):
    db = test_env["db"]
    org_a = test_env["org_a"]

    # Unique constraint on (organization_id, code) for company_codes
    db.add(CompanyCode(organization_id=org_a.id, code="1000", name="DE Entity", country="DE", currency="EUR"))
    db.commit()

    db.add(CompanyCode(organization_id=org_a.id, code="1000", name="Duplicate DE", country="DE", currency="EUR"))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()

    # Check constraint on finding_status
    bad_finding = Finding(
        organization_id=org_a.id,
        finding_code="BAD-1",
        finding_type="DUPLICATE_PAYMENT",
        severity="HIGH",
        title="Invalid status test",
        supplier_id="V-1",
        company_code="1000",
        currency="EUR",
        potential_amount=Decimal("1234.5678"),
        finding_status="NOT_A_REAL_STATUS",
        detection_rule="TEST",
        evidence_summary="Test",
    )
    db.add(bad_finding)
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_demo_dataset_counts_and_isolation_reset(test_env):
    db = test_env["db"]
    org_a = test_env["org_a"]
    admin_a = test_env["admin_a"]

    # Add a real supplier first
    real_sup = Supplier(
        organization_id=org_a.id,
        supplier_id="REAL-001",
        supplier_name="Real Customer Vendor GmbH",
        currency="EUR",
        is_demo=False,
    )
    db.add(real_sup)
    db.commit()

    counts = seed_demo_dataset(db, org_a.id, admin_a.id)
    assert counts["company_codes"] == 3
    assert counts["plants"] == 5
    assert counts["suppliers"] == 30
    assert counts["purchase_orders"] == 100
    assert counts["purchase_order_items"] == 300
    assert counts["goods_receipts"] == 500
    assert counts["supplier_invoices"] == 400
    assert counts["payments"] == 350
    assert counts["findings"] == 12

    # Clearing demo data must NOT delete real customer records
    clear_demo_data(db, org_a.id)
    db.commit()
    remaining_real = db.execute(
        select(Supplier).where(Supplier.organization_id == org_a.id, Supplier.supplier_id == "REAL-001")
    ).scalar_one_or_none()
    assert remaining_real is not None


def test_cross_tenant_isolation_api(test_env):
    client = test_env["client"]
    db = test_env["db"]
    org_a = test_env["org_a"]
    admin_a = test_env["admin_a"]

    seed_demo_dataset(db, org_a.id, admin_a.id)
    finding_a = db.execute(select(Finding).where(Finding.organization_id == org_a.id)).scalars().first()
    assert finding_a is not None

    headers_b = login_as(client, "admin@beta.com")

    # Tenant B must see 0 findings from Tenant A
    res_list = client.get("/api/v1/findings", headers=headers_b)
    assert res_list.status_code == 200
    assert res_list.json()["total"] == 0

    # Tenant B directly requesting Tenant A's finding ID must receive 404
    res_detail = client.get(f"/api/v1/findings/{finding_a.id}", headers=headers_b)
    assert res_detail.status_code == 404

    # Tenant B attempting to mutate Tenant A's finding must receive 404
    res_patch = client.patch(
        f"/api/v1/findings/{finding_a.id}/status",
        json={"finding_status": "RECOVERED"},
        headers=headers_b,
    )
    assert res_patch.status_code == 404
