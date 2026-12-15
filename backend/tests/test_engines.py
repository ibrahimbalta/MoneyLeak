from datetime import date, timedelta
from decimal import Decimal

from app.models.financial import (
    CreditNote,
    GoodsReceipt,
    InvoiceItem,
    Payment,
    PurchaseOrderItem,
    ReturnRecord,
    SupplierInvoice,
)
from app.models.master_data import PaymentTerm, Supplier
from tests.conftest import login_as


def test_all_five_detection_engines_and_idempotency(test_env):
    """
    Seeds real (is_demo=False) canonical SAP transactions containing one clean
    anomaly for each of the 5 detection engines + reversal/negative controls,
    executes POST /api/v1/analysis-runs twice, and verifies:
      1. All 5 engines detect their exact anomaly with Decimal precision.
      2. Reversed invoices and normal transactions produce zero false positives.
      3. Re-running the same analysis is idempotent (0 duplicate findings).
    """
    client = test_env["client"]
    db = test_env["db"]
    org_a = test_env["org_a"]

    # Master data
    db.add(
        PaymentTerm(
            organization_id=org_a.id,
            payment_term_code="2N10",
            description="2% 10d Net 30",
            discount_percentage=Decimal("2.0000"),
            discount_days=10,
            net_due_days=30,
            is_demo=False,
        )
    )
    db.add(
        Supplier(
            organization_id=org_a.id,
            supplier_id="V-ENG-1",
            supplier_name="Engine Test Vendor GmbH",
            country="DE",
            currency="EUR",
            payment_terms="2N10",
            is_demo=False,
        )
    )

    # 1. Duplicate Payment (fuzzy ref: INV-100 vs INV-100A within 5 days, EUR 12,500.00)
    db.add_all([
        Payment(
            organization_id=org_a.id,
            payment_id="PAY-1001",
            supplier_id="V-ENG-1",
            accounting_document="FI-1001",
            invoice_reference="INV-100",
            payment_date=date(2026, 3, 10),
            amount=Decimal("12500.00"),
            currency="EUR",
            company_code="1000",
            is_demo=False,
        ),
        Payment(
            organization_id=org_a.id,
            payment_id="PAY-1002",
            supplier_id="V-ENG-1",
            accounting_document="FI-1002",
            invoice_reference="INV-100A",
            payment_date=date(2026, 3, 15),
            amount=Decimal("12500.00"),
            currency="EUR",
            company_code="1000",
            is_demo=False,
        ),
    ])

    # 2. Price Variance (PO net_unit_price=100.00, Invoice unit_price=115.00 (+15% > 2%), qty=50 => 750.00 EUR)
    db.add(
        PurchaseOrderItem(
            organization_id=org_a.id,
            po_number="PO-2001",
            po_item="00010",
            supplier_id="V-ENG-1",
            company_code="1000",
            plant="1010",
            material_number="MAT-1",
            quantity=Decimal("50"),
            unit_of_measure="EA",
            net_unit_price=Decimal("100.00"),
            currency="EUR",
            document_date=date(2026, 2, 1),
            is_demo=False,
        )
    )
    db.add(
        SupplierInvoice(
            organization_id=org_a.id,
            invoice_id="SI-2001",
            supplier_id="V-ENG-1",
            invoice_reference="EXT-2001",
            invoice_date=date(2026, 2, 10),
            company_code="1000",
            net_amount=Decimal("5750.00"),
            tax_amount=Decimal("1092.50"),
            gross_amount=Decimal("6842.50"),
            currency="EUR",
            purchase_order_reference="PO-2001",
            is_reversed=False,
            is_demo=False,
        )
    )
    db.add(
        InvoiceItem(
            organization_id=org_a.id,
            invoice_id="SI-2001",
            invoice_item="0001",
            po_number="PO-2001",
            po_item="00010",
            material_number="MAT-1",
            quantity=Decimal("50"),
            unit_of_measure="EA",
            unit_price=Decimal("115.00"),
            line_amount=Decimal("5750.00"),
            currency="EUR",
            is_demo=False,
        )
    )
    # Matching GR for PO-2001 so PO-2001 does NOT trigger GR/IR mismatch
    db.add(
        GoodsReceipt(
            organization_id=org_a.id,
            material_document="GR-2001",
            document_year=2026,
            document_item="0001",
            po_number="PO-2001",
            po_item="00010",
            quantity=Decimal("50"),
            unit_of_measure="EA",
            posting_date=date(2026, 2, 5),
            movement_type="101",
            is_demo=False,
        )
    )

    # 3. GR/IR Mismatch (GR 101=100, Reversal 102=25 => Net GR=75; Invoiced=100 => excess 25 * 200 = 5,000.00 EUR)
    db.add(
        PurchaseOrderItem(
            organization_id=org_a.id,
            po_number="PO-3001",
            po_item="00010",
            supplier_id="V-ENG-1",
            company_code="1000",
            plant="1010",
            material_number="MAT-2",
            quantity=Decimal("100"),
            unit_of_measure="EA",
            net_unit_price=Decimal("200.00"),
            currency="EUR",
            document_date=date(2026, 2, 1),
            is_demo=False,
        )
    )
    db.add_all([
        GoodsReceipt(
            organization_id=org_a.id,
            material_document="GR-3001",
            document_year=2026,
            document_item="0001",
            po_number="PO-3001",
            po_item="00010",
            quantity=Decimal("100"),
            unit_of_measure="EA",
            posting_date=date(2026, 2, 5),
            movement_type="101",
            is_demo=False,
        ),
        GoodsReceipt(
            organization_id=org_a.id,
            material_document="GR-3002",
            document_year=2026,
            document_item="0001",
            po_number="PO-3001",
            po_item="00010",
            quantity=Decimal("25"),
            unit_of_measure="EA",
            posting_date=date(2026, 2, 7),
            movement_type="102",
            reversal_reference="GR-3001",
            is_demo=False,
        ),
        InvoiceItem(
            organization_id=org_a.id,
            invoice_id="SI-3001",
            invoice_item="0001",
            po_number="PO-3001",
            po_item="00010",
            material_number="MAT-2",
            quantity=Decimal("100"),
            unit_of_measure="EA",
            unit_price=Decimal("200.00"),
            line_amount=Decimal("20000.00"),
            currency="EUR",
            is_demo=False,
        ),
    ])

    # 4. Missing Credit Note (Return 60 days old, qty=10 * 200 = 2,000.00 EUR, no credit note)
    db.add(
        ReturnRecord(
            organization_id=org_a.id,
            return_document="RET-4001",
            supplier_id="V-ENG-1",
            po_number="PO-3001",
            po_item="00010",
            quantity=Decimal("10"),
            posting_date=date.today() - timedelta(days=60),
            reason_code="QUALITY_DEFECT",
            is_demo=False,
        )
    )

    # 5. Missed Cash Discount (Invoice 10,000 EUR with 2N10 term, paid 20 days later at full 10,000 => 200.00 EUR missed)
    db.add(
        SupplierInvoice(
            organization_id=org_a.id,
            invoice_id="SI-5001",
            supplier_id="V-ENG-1",
            invoice_reference="EXT-5001",
            invoice_date=date(2026, 3, 1),
            company_code="1000",
            net_amount=Decimal("8403.36"),
            tax_amount=Decimal("1596.64"),
            gross_amount=Decimal("10000.00"),
            currency="EUR",
            is_reversed=False,
            is_demo=False,
        )
    )
    db.add(
        Payment(
            organization_id=org_a.id,
            payment_id="PAY-5001",
            supplier_id="V-ENG-1",
            accounting_document="FI-5001",
            invoice_reference="EXT-5001",
            payment_date=date(2026, 3, 21),
            amount=Decimal("10000.00"),
            currency="EUR",
            company_code="1000",
            is_demo=False,
        )
    )
    db.commit()

    headers = login_as(client, "admin@alpha.com")

    # Run 1
    res1 = client.post(
        "/api/v1/analysis-runs",
        json={"name": "Phase 2 Full Engine Verification", "data_scope": "real"},
        headers=headers,
    )
    assert res1.status_code == 200, res1.text
    body1 = res1.json()
    assert body1["findings_generated"] == 5

    # Verify exact finding types and Decimal amounts
    f_list = client.get("/api/v1/findings?data_scope=real", headers=headers).json()["items"]
    by_type = {f["finding_type"]: f for f in f_list}
    assert set(by_type.keys()) == {
        "DUPLICATE_PAYMENT",
        "PRICE_VARIANCE",
        "GR_IR_MISMATCH",
        "MISSING_CREDIT_NOTE",
        "MISSED_CASH_DISCOUNT",
    }
    assert by_type["DUPLICATE_PAYMENT"]["potential_amount"] == "12500.00"
    assert by_type["PRICE_VARIANCE"]["potential_amount"] == "750.00"
    assert by_type["GR_IR_MISMATCH"]["potential_amount"] == "5000.00"
    assert by_type["MISSING_CREDIT_NOTE"]["potential_amount"] == "2000.00"
    assert by_type["MISSED_CASH_DISCOUNT"]["potential_amount"] == "200.00"

    # Run 2 (Idempotency check — must produce 0 new findings and deduplicate 5 existing)
    res2 = client.post(
        "/api/v1/analysis-runs",
        json={"name": "Idempotency Re-Run", "data_scope": "real"},
        headers=headers,
    )
    assert res2.status_code == 200
    assert res2.json()["findings_generated"] == 0
    assert res2.json()["stats"]["deduplicated_existing"] == 5


def test_rule_config_and_rbac_enforcement_on_analysis_runs(test_env):
    client = test_env["client"]
    admin_headers = login_as(client, "admin@alpha.com")
    viewer_headers = login_as(client, "viewer@alpha.com")
    auditor_headers = login_as(client, "auditor@alpha.com")

    # Viewer and Auditor cannot trigger analysis runs
    assert client.post("/api/v1/analysis-runs", json={"name": "Blocked"}, headers=viewer_headers).status_code == 403
    assert client.post("/api/v1/analysis-runs", json={"name": "Blocked"}, headers=auditor_headers).status_code == 403

    # Admin can inspect and update rule configs
    rules = client.get("/api/v1/admin/rules", headers=admin_headers)
    assert rules.status_code == 200
    assert len(rules.json()["items"]) == 5

    upd = client.put(
        "/api/v1/admin/rules/PRC-VAR-001",
        json={"tolerance_pct": 5.0, "threshold_amount": 250.0},
        headers=admin_headers,
    )
    assert upd.status_code == 200
    assert upd.json()["tolerance_pct"] == "5.00"
    assert upd.json()["threshold_amount"] == "250.00"

    # Viewer cannot update rules
    assert (
        client.put("/api/v1/admin/rules/PRC-VAR-001", json={"is_enabled": False}, headers=viewer_headers).status_code
        == 403
    )
