"""
Resettable Enterprise Demo Dataset Generator for MoneyLeak Hunter (Phase 1).

Generates a deterministic, internally consistent manufacturing ERP dataset:
- 3 company codes (EUR, USD, GBP)
- 5 plants
- 30 suppliers
- 6 payment terms
- 100 purchase orders
- 300 purchase order items
- 500 goods receipt records (with partial deliveries & movement 102 reversals)
- 400 supplier invoices (with reversals)
- 350 payment records
- 18 return records
- 12 credit notes
- Documented seeded anomalies -> Findings, EvidenceRecords, RecoveryCases, AnalysisRun

All generated rows are strictly tagged `is_demo=True` and scoped to the caller's
`organization_id`, ensuring complete separation from real imported customer data.
"""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import random
import uuid

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.models.auth import Organization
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
from app.models.findings import (
    AnalysisRun,
    EvidenceRecord,
    Finding,
    RecoveryCase,
)
from app.models.imports import ImportBatch, ImportColumnMapping, ImportFile, NormalizedRecord, SourceRecord
from app.models.master_data import CompanyCode, PaymentTerm, Plant, Supplier

DEMO_COMPANY_CODES = [
    ("1000", "RheinWerk Precision Germany GmbH", "DE", "EUR", "SAP_S4HANA"),
    ("2000", "RheinWerk North America Corp.", "US", "USD", "SAP_S4HANA"),
    ("3000", "RheinWerk UK Components Ltd.", "GB", "GBP", "SAP_ECC"),
]

DEMO_PLANTS = [
    ("1000", "1010", "Munich Powertrain Plant", "DE", "Munich"),
    ("1000", "1020", "Stuttgart CNC Machining Plant", "DE", "Stuttgart"),
    ("2000", "2010", "Detroit Assembly Facility", "US", "Detroit"),
    ("2000", "2020", "Cleveland Foundry & Casting", "US", "Cleveland"),
    ("3000", "3010", "Birmingham Precision Works", "GB", "Birmingham"),
]

DEMO_PAYMENT_TERMS = [
    ("2N10", "2% 10 Days, Net 30", Decimal("2.0000"), 10, 30),
    ("3N14", "3% 14 Days, Net 45", Decimal("3.0000"), 14, 45),
    ("1N15", "1% 15 Days, Net 30", Decimal("1.0000"), 15, 30),
    ("NT30", "Net 30 Days", Decimal("0.0000"), 0, 30),
    ("NT45", "Net 45 Days", Decimal("0.0000"), 0, 45),
    ("NT60", "Net 60 Days", Decimal("0.0000"), 0, 60),
]

DEMO_SUPPLIERS = [
    ("V-10001", "Bavaria Precision Alloys GmbH", "DE", "DE289441203", "EUR", "2N10", "Raw Metals"),
    ("V-10002", "Süddeutsche Hydraulik AG", "DE", "DE194827110", "EUR", "3N14", "Hydraulics"),
    ("V-10003", "Rheinische CNC Werkzeugbau GmbH", "DE", "DE301994812", "EUR", "2N10", "Tooling"),
    ("V-10004", "NordMetall Kaltwalzwerk GmbH", "DE", "DE221048291", "EUR", "NT30", "Steel Coils"),
    ("V-10005", "AlpenSensorik Elektronik GmbH", "DE", "DE277193402", "EUR", "2N10", "Electronics"),
    ("V-10006", "Keller Industrie-Lagertechnik KG", "DE", "DE188320144", "EUR", "NT45", "Bearings"),
    ("V-10007", "Helvetia MicroGears AG", "CH", "CHE-114.892.301", "EUR", "NT30", "Precision Gears"),
    ("V-10008", "Lombardia Forgiatura S.r.l.", "IT", "IT09841230159", "EUR", "1N15", "Forgings"),
    ("V-10009", "Alsace Polymères Industriels SAS", "FR", "FR44821039481", "EUR", "NT30", "Polymers"),
    ("V-10010", "Silesia Heavy Castings Sp. z o.o.", "PL", "PL6342891042", "EUR", "NT45", "Castings"),
    ("V-10011", "Franken Oberflächenbeschichtung GmbH", "DE", "DE254901283", "EUR", "2N10", "Coatings"),
    ("V-10012", "Hansa Industrieverpackung GmbH", "DE", "DE176439812", "EUR", "NT30", "Packaging"),
    ("V-10013", "Donau Automation Systems GmbH", "DE", "DE312094817", "EUR", "3N14", "Robotics"),
    ("V-10014", "Ruhrstahl Spezialprofile GmbH", "DE", "DE198340219", "EUR", "NT60", "Specialty Steel"),
    ("V-10015", "Midwest Industrial Fasteners Inc.", "US", "US-84-2291044", "USD", "2N10", "Fasteners"),
    ("V-10016", "Great Lakes Aluminum Extrusions LLC", "US", "US-38-4910283", "USD", "NT30", "Aluminum"),
    ("V-10017", "Ohio Precision Stamping Corp.", "US", "US-34-8821904", "USD", "2N10", "Stamping"),
    ("V-10018", "Michigan Servo & Drives Inc.", "US", "US-38-7712095", "USD", "3N14", "Motion Control"),
    ("V-10019", "Appalachian Carbon Composites LLC", "US", "US-25-9940128", "USD", "NT45", "Composites"),
    ("V-10020", "Keystone Industrial Lubricants Inc.", "US", "US-23-4481920", "USD", "NT30", "Lubricants"),
    ("V-10021", "Wolverine Heat Treating LLC", "US", "US-38-5519082", "USD", "1N15", "Heat Treatment"),
    ("V-10022", "Heartland Pneumatic Valves Corp.", "US", "US-36-9102847", "USD", "NT30", "Pneumatics"),
    ("V-10023", "Buckeye Packaging & Crating Inc.", "US", "US-31-6640219", "USD", "NT45", "Packaging"),
    ("V-10024", "Apex Metrology Calibration LLC", "US", "US-47-1182930", "USD", "NT30", "Quality & Test"),
    ("V-10025", "West Midlands Forgings Ltd.", "GB", "GB842910482", "GBP", "2N10", "Forgings"),
    ("V-10026", "Sheffield High-Grade Steels plc", "GB", "GB774102938", "GBP", "NT30", "Specialty Steel"),
    ("V-10027", "Coventry Precision Bearings Ltd.", "GB", "GB912048173", "GBP", "3N14", "Bearings"),
    ("V-10028", "Thames Industrial Seals Ltd.", "GB", "GB665109284", "GBP", "NT30", "Seals & Gaskets"),
    ("V-10029", "Yorkshire CNC Turnings Ltd.", "GB", "GB551928374", "GBP", "NT45", "Machining"),
    ("V-10030", "Caledonia Electrical Harnesses Ltd.", "GB", "GB449102837", "GBP", "1N15", "Wire Harnesses"),
]


def clear_demo_data(db: Session, organization_id: uuid.UUID) -> None:
    """Safely remove all demo-tagged records for an organization without affecting real imports."""
    for model in (
        RecoveryCase,
        EvidenceRecord,
        Finding,
        AnalysisRun,
        CreditNote,
        ReturnRecord,
        Payment,
        AccountingDocument,
        InvoiceItem,
        SupplierInvoice,
        GoodsReceipt,
        PurchaseOrderItem,
        PurchaseOrder,
        NormalizedRecord,
        SourceRecord,
        ImportBatch,
        Supplier,
        PaymentTerm,
        Plant,
        CompanyCode,
    ):
        db.execute(
            delete(model).where(
                model.organization_id == organization_id,
                model.is_demo.is_(True),
            )
        )
    db.flush()


def clear_organization_audit_data(
    db: Session,
    organization_id: uuid.UUID,
    include_demo: bool = True,
) -> int:
    """
    Safely wipe all previously uploaded SAP data, findings, recovery cases, and analysis runs
    for an organization so a new upload starts from a completely clean slate.
    Preserves users, roles, audit logs, and reusable column mapping templates.
    """
    total_deleted = 0
    for model in (
        RecoveryCase,
        EvidenceRecord,
        Finding,
        AnalysisRun,
        CreditNote,
        ReturnRecord,
        Payment,
        AccountingDocument,
        InvoiceItem,
        SupplierInvoice,
        GoodsReceipt,
        PurchaseOrderItem,
        PurchaseOrder,
        NormalizedRecord,
        SourceRecord,
    ):
        stmt = delete(model).where(model.organization_id == organization_id)
        if not include_demo and hasattr(model, "is_demo"):
            stmt = stmt.where(model.is_demo.is_(False))
        res = db.execute(stmt)
        total_deleted += res.rowcount or 0

    # Delete non-template mappings & files linked to batches being cleared
    if include_demo:
        res = db.execute(
            delete(ImportColumnMapping).where(
                ImportColumnMapping.organization_id == organization_id,
                ImportColumnMapping.is_reusable_template.is_(False),
            )
        )
        total_deleted += res.rowcount or 0
        res = db.execute(
            delete(ImportFile).where(ImportFile.organization_id == organization_id)
        )
        total_deleted += res.rowcount or 0

    for model in (ImportBatch, Supplier, PaymentTerm, Plant, CompanyCode):
        stmt = delete(model).where(model.organization_id == organization_id)
        if not include_demo and hasattr(model, "is_demo"):
            stmt = stmt.where(model.is_demo.is_(False))
        res = db.execute(stmt)
        total_deleted += res.rowcount or 0

    db.flush()
    return total_deleted


def seed_demo_dataset(db: Session, organization_id: uuid.UUID, user_id: uuid.UUID) -> dict:
    """Reset and deterministically seed the complete Phase 1 manufacturing demo dataset."""
    clear_demo_data(db, organization_id)
    rng = random.Random(20260401)

    # 1. Company Codes (3) & Plants (5)
    cc_map: dict[str, CompanyCode] = {}
    for code, name, country, currency, sap_sys in DEMO_COMPANY_CODES:
        cc = CompanyCode(
            organization_id=organization_id,
            code=code,
            name=name,
            country=country,
            currency=currency,
            sap_system=sap_sys,
            is_demo=True,
        )
        db.add(cc)
        db.flush()
        cc_map[code] = cc

    plant_by_cc: dict[str, list[str]] = {"1000": [], "2000": [], "3000": []}
    for cc_code, p_code, p_name, country, city in DEMO_PLANTS:
        db.add(
            Plant(
                organization_id=organization_id,
                company_code_id=cc_map[cc_code].id,
                code=p_code,
                name=p_name,
                country=country,
                city=city,
                is_demo=True,
            )
        )
        plant_by_cc[cc_code].append(p_code)

    # 2. Payment Terms (6)
    for code, desc, pct, d_days, n_days in DEMO_PAYMENT_TERMS:
        db.add(
            PaymentTerm(
                organization_id=organization_id,
                payment_term_code=code,
                description=desc,
                discount_percentage=pct,
                discount_days=d_days,
                net_due_days=n_days,
                is_demo=True,
            )
        )

    # 3. Suppliers (30)
    sup_list = []
    for sid, sname, country, tax_id, curr, pterms, cat in DEMO_SUPPLIERS:
        risk = "HIGH" if sid in {"V-10001", "V-10002", "V-10015", "V-10025", "V-10010"} else "STANDARD"
        sup = Supplier(
            organization_id=organization_id,
            supplier_id=sid,
            supplier_name=sname,
            country=country,
            tax_identifier=tax_id,
            currency=curr,
            payment_terms=pterms,
            category=cat,
            risk_tier=risk,
            is_demo=True,
        )
        db.add(sup)
        sup_list.append(sup)
    db.flush()

    curr_to_cc = {"EUR": "1000", "USD": "2000", "GBP": "3000"}
    base_date = date(2026, 1, 5)

    # 4. Purchase Orders (100) & Purchase Order Items (300)
    po_items_meta = []
    for po_idx in range(1, 101):
        sup = sup_list[(po_idx - 1) % len(sup_list)]
        cc_code = curr_to_cc[sup.currency]
        plant_code = rng.choice(plant_by_cc[cc_code])
        po_num = f"4500{po_idx:06d}"
        doc_date = base_date + timedelta(days=rng.randint(0, 290))
        po_total = Decimal("0.0000")

        items_for_po = []
        for item_idx in range(1, 4):  # 100 * 3 = 300 PO items
            po_item = f"{item_idx * 10:05d}"
            qty = Decimal(str(rng.choice([50, 100, 150, 200, 250, 400, 500])))
            unit_price = Decimal(str(rng.randint(25, 420))) + Decimal(str(rng.choice(["0.00", "0.50", "0.75", "0.25"])))
            po_total += qty * unit_price
            mat_num = f"MAT-{cc_code}-{(po_idx * 3 + item_idx):04d}"
            uom = rng.choice(["EA", "KG", "PC", "SET"])
            poi = PurchaseOrderItem(
                organization_id=organization_id,
                po_number=po_num,
                po_item=po_item,
                supplier_id=sup.supplier_id,
                company_code=cc_code,
                plant=plant_code,
                material_number=mat_num,
                quantity=qty,
                unit_of_measure=uom,
                net_unit_price=unit_price,
                currency=sup.currency,
                document_date=doc_date,
                is_demo=True,
            )
            db.add(poi)
            items_for_po.append((po_num, po_item, sup, cc_code, plant_code, mat_num, qty, uom, unit_price, doc_date))
            po_items_meta.append(items_for_po[-1])

        db.add(
            PurchaseOrder(
                organization_id=organization_id,
                po_number=po_num,
                supplier_id=sup.supplier_id,
                company_code=cc_code,
                plant=plant_code,
                currency=sup.currency,
                document_date=doc_date,
                payment_terms=sup.payment_terms,
                total_net_value=po_total,
                is_demo=True,
            )
        )

    # 5. Goods Receipts (500): includes partial deliveries & 102 reversals
    gr_counter = 1
    for idx, meta in enumerate(po_items_meta):
        po_num, po_item, sup, cc_code, plant_code, _mat, qty, uom, _price, doc_date = meta
        gr_date = doc_date + timedelta(days=rng.randint(5, 18))
        # First 190 PO items split into 2 partial deliveries -> 380 GRs; remaining 110 single GR -> 490; plus 10 reversals = 500
        if idx < 190:
            q1 = (qty * Decimal("0.6")).quantize(Decimal("0.0001"))
            q2 = qty - q1
            for q_part, offset in ((q1, 0), (q2, 7)):
                db.add(
                    GoodsReceipt(
                        organization_id=organization_id,
                        material_document=f"5000{gr_counter:06d}",
                        document_year=2026,
                        document_item="0001",
                        po_number=po_num,
                        po_item=po_item,
                        quantity=q_part,
                        unit_of_measure=uom,
                        posting_date=gr_date + timedelta(days=offset),
                        movement_type="101",
                        plant=plant_code,
                        is_demo=True,
                    )
                )
                gr_counter += 1
        else:
            db.add(
                GoodsReceipt(
                    organization_id=organization_id,
                    material_document=f"5000{gr_counter:06d}",
                    document_year=2026,
                    document_item="0001",
                    po_number=po_num,
                    po_item=po_item,
                    quantity=qty,
                    unit_of_measure=uom,
                    posting_date=gr_date,
                    movement_type="101",
                    plant=plant_code,
                    is_demo=True,
                )
            )
            gr_counter += 1

    # Add 10 GR Reversals (movement 102) -> total exactly 500 GR records
    for rev_i in range(10):
        po_num, po_item, _sup, _cc, plant_code, _mat, qty, uom, _price, doc_date = po_items_meta[rev_i]
        db.add(
            GoodsReceipt(
                organization_id=organization_id,
                material_document=f"5000{gr_counter:06d}",
                document_year=2026,
                document_item="0001",
                po_number=po_num,
                po_item=po_item,
                quantity=-Decimal("10.0000"),
                unit_of_measure=uom,
                posting_date=doc_date + timedelta(days=22),
                movement_type="102",
                reversal_reference=f"5000{rev_i * 2 + 1:06d}",
                plant=plant_code,
                is_demo=True,
            )
        )
        gr_counter += 1

    # 6. Supplier Invoices (400) & Payments (350)
    inv_records = []
    for inv_idx in range(1, 401):
        meta = po_items_meta[(inv_idx - 1) % len(po_items_meta)]
        po_num, po_item, sup, cc_code, plant_code, mat_num, qty, uom, unit_price, doc_date = meta
        inv_id = f"5105{inv_idx:06d}"
        inv_ref = f"INV-{sup.supplier_id}-{inv_idx:04d}"
        inv_date = doc_date + timedelta(days=rng.randint(10, 28))
        net_amt = (qty * unit_price).quantize(Decimal("0.01"))
        tax_rate = Decimal("0.19") if cc_code == "1000" else (Decimal("0.20") if cc_code == "3000" else Decimal("0.07"))
        tax_amt = (net_amt * tax_rate).quantize(Decimal("0.01"))
        gross_amt = net_amt + tax_amt
        is_rev = inv_idx in {395, 396, 397, 398, 399, 400}

        inv = SupplierInvoice(
            organization_id=organization_id,
            invoice_id=inv_id,
            supplier_id=sup.supplier_id,
            invoice_reference=inv_ref,
            invoice_date=inv_date,
            company_code=cc_code,
            net_amount=net_amt,
            tax_amount=tax_amt,
            gross_amount=gross_amt,
            currency=sup.currency,
            purchase_order_reference=po_num,
            is_reversed=is_rev,
            is_demo=True,
        )
        db.add(inv)
        inv_records.append((inv_id, inv_ref, sup, cc_code, plant_code, inv_date, gross_amt, po_num))

    for pay_idx in range(1, 351):
        inv_id, inv_ref, sup, cc_code, _plant, inv_date, gross_amt, _po = inv_records[pay_idx - 1]
        db.add(
            Payment(
                organization_id=organization_id,
                payment_id=f"2000{pay_idx:06d}",
                supplier_id=sup.supplier_id,
                accounting_document=f"1500{pay_idx:06d}",
                invoice_reference=inv_ref,
                payment_date=inv_date + timedelta(days=rng.randint(8, 35)),
                amount=gross_amt,
                currency=sup.currency,
                company_code=cc_code,
                is_demo=True,
            )
        )

    # 7. Returns (18) & Credit Notes (12)
    for r_i in range(1, 19):
        meta = po_items_meta[r_i * 5]
        po_num, po_item, sup, cc_code, _plant, _mat, qty, _uom, unit_price, doc_date = meta
        db.add(
            ReturnRecord(
                organization_id=organization_id,
                return_document=f"5009{r_i:06d}",
                supplier_id=sup.supplier_id,
                po_number=po_num,
                po_item=po_item,
                quantity=Decimal("15.0000"),
                posting_date=doc_date + timedelta(days=25),
                reason_code="QUALITY_DEFECT" if r_i % 2 == 0 else "DAMAGED_IN_TRANSIT",
                is_demo=True,
            )
        )
        if r_i <= 12:
            db.add(
                CreditNote(
                    organization_id=organization_id,
                    credit_note_id=f"5109{r_i:06d}",
                    supplier_id=sup.supplier_id,
                    original_invoice_reference=f"INV-{sup.supplier_id}-{(r_i * 5 + 1):04d}",
                    amount=(Decimal("15") * unit_price).quantize(Decimal("0.01")),
                    currency=sup.currency,
                    posting_date=doc_date + timedelta(days=34),
                    company_code=cc_code,
                    is_demo=True,
                )
            )

    # 8. Demo Import Batch & Analysis Run
    now = datetime.now(timezone.utc)
    demo_batch = ImportBatch(
        organization_id=organization_id,
        data_category="supplier_invoices",
        sap_source_system="SAP_S4HANA",
        status="COMPLETED",
        created_by_user_id=user_id,
        confirmed_by_user_id=user_id,
        confirmed_at=now - timedelta(days=2),
        completed_at=now - timedelta(days=2),
        total_rows=400,
        valid_rows=400,
        invalid_rows=0,
        imported_rows=400,
        duplicate_rows=0,
        notes="Seeded DEMO DATA baseline extract (SAP S/4HANA FY2026).",
        is_demo=True,
    )
    db.add(demo_batch)

    demo_run = AnalysisRun(
        organization_id=organization_id,
        run_code="DEMO-RUN-2026-Q4",
        name="FY2026 Q1–Q4 Baseline Financial Leakage Audit (DEMO)",
        status="COMPLETED",
        triggered_by_user_id=user_id,
        started_at=now - timedelta(days=1, hours=3),
        completed_at=now - timedelta(days=1, hours=2, minutes=48),
        records_scanned=1680,
        findings_generated=12,
        scope_config={"company_codes": ["1000", "2000", "3000"], "demo_mode": True},
        is_demo=True,
    )
    db.add(demo_run)
    db.flush()

    # 9. Seeded Findings (12 documented anomalies across 5 categories & 3 currencies)
    seeded_findings = [
        {
            "code": "MLH-2026-001",
            "type": "DUPLICATE_PAYMENT",
            "severity": "CRITICAL",
            "title": "Duplicate wire settlement on identical vendor invoice BPA-2026-00412",
            "supplier_id": "V-10001",
            "supplier_name": "Bavaria Precision Alloys GmbH",
            "cc": "1000",
            "plant": "1010",
            "curr": "EUR",
            "potential": Decimal("48500.00"),
            "validated": Decimal("48500.00"),
            "recoverable": Decimal("48500.00"),
            "recovered": Decimal("48500.00"),
            "confidence": Decimal("98.50"),
            "status": "RECOVERED",
            "rule": "DUP-PAY-001: Exact Vendor + Amount + Fuzzy Reference",
            "summary": "Invoice INV-V-10001-0001 was settled twice via payment documents 2000000001 and 2000000311 (suffix '-A' entered manually in MIRO). Credit memo received and cleared.",
            "days_ago": 68,
            "refs": [{"doc": "5105000001", "table": "RBKP"}, {"doc": "2000000001", "table": "REGUP"}],
        },
        {
            "code": "MLH-2026-002",
            "type": "DUPLICATE_PAYMENT",
            "severity": "CRITICAL",
            "title": "Duplicate FI/MM posting cleared across consecutive payment runs",
            "supplier_id": "V-10002",
            "supplier_name": "Süddeutsche Hydraulik AG",
            "cc": "1000",
            "plant": "1020",
            "curr": "EUR",
            "potential": Decimal("34250.00"),
            "validated": Decimal("34250.00"),
            "recoverable": Decimal("34250.00"),
            "recovered": Decimal("0.00"),
            "confidence": Decimal("96.20"),
            "status": "RECOVERY_REQUESTED",
            "rule": "DUP-PAY-002: Cross-Module KR vs RE Duplicate Settlement",
            "summary": "Same vendor invoice posted once as MM invoice (RE) and once as direct FI invoice (KR) with transposed digits. Supplier formally notified for refund.",
            "days_ago": 42,
            "refs": [{"doc": "5105000002", "table": "RBKP"}, {"doc": "1500000002", "table": "ACDOCA"}],
        },
        {
            "code": "MLH-2026-003",
            "type": "PRICE_VARIANCE",
            "severity": "HIGH",
            "title": "Invoiced unit price exceeds contracted PO rate by 14.8%",
            "supplier_id": "V-10003",
            "supplier_name": "Rheinische CNC Werkzeugbau GmbH",
            "cc": "1000",
            "plant": "1010",
            "curr": "EUR",
            "potential": Decimal("27840.00"),
            "validated": Decimal("27840.00"),
            "recoverable": Decimal("27840.00"),
            "recovered": Decimal("0.00"),
            "confidence": Decimal("94.00"),
            "status": "VALIDATED",
            "rule": "PRC-VAR-001: Invoice Unit Price > PO Net Price (+5% tolerance)",
            "summary": "PO 4500000003 contracted EUR 185.00/PC for CNC spindles; 4 invoices billed at EUR 212.40/PC bypassing tolerance block due to manual override.",
            "days_ago": 35,
            "refs": [{"doc": "4500000003", "table": "EKPO"}, {"doc": "5105000003", "table": "RSEG"}],
        },
        {
            "code": "MLH-2026-004",
            "type": "GR_IR_MISMATCH",
            "severity": "HIGH",
            "title": "Invoiced quantity exceeds net goods receipt after movement 102 reversal",
            "supplier_id": "V-10010",
            "supplier_name": "Silesia Heavy Castings Sp. z o.o.",
            "cc": "1000",
            "plant": "1020",
            "curr": "EUR",
            "potential": Decimal("19600.00"),
            "validated": Decimal("0.00"),
            "recoverable": Decimal("19600.00"),
            "recovered": Decimal("0.00"),
            "confidence": Decimal("88.40"),
            "status": "UNDER_REVIEW",
            "rule": "GRIR-001: Net Invoiced Qty > Net GR Qty (incl. 102 Reversals)",
            "summary": "Partial goods receipt reversal (mvt 102) reduced accepted quantity by 40 units, but full 200-unit invoice was cleared without quantity adjustment.",
            "days_ago": 21,
            "refs": [{"doc": "5000000491", "table": "MATDOC"}, {"doc": "5105000010", "table": "RBKP"}],
        },
        {
            "code": "MLH-2026-005",
            "type": "MISSING_CREDIT_NOTE",
            "severity": "HIGH",
            "title": "Quality-defect return to vendor (mvt 122) with no offsetting credit memo",
            "supplier_id": "V-10005",
            "supplier_name": "AlpenSensorik Elektronik GmbH",
            "cc": "1000",
            "plant": "1010",
            "curr": "EUR",
            "potential": Decimal("16420.00"),
            "validated": Decimal("16420.00"),
            "recoverable": Decimal("16420.00"),
            "recovered": Decimal("16420.00"),
            "confidence": Decimal("95.10"),
            "status": "RECOVERED",
            "rule": "MCN-001: Return Delivery (122) > 30 Days Without Credit Note",
            "summary": "15 defective sensor assemblies returned under material document 5009000014. Credit note issued after AP audit escalation.",
            "days_ago": 85,
            "refs": [{"doc": "5009000014", "table": "MATDOC"}],
        },
        {
            "code": "MLH-2026-006",
            "type": "MISSED_CASH_DISCOUNT",
            "severity": "MEDIUM",
            "title": "Missed 3% early-payment discount window (3N14) on recurring automation spend",
            "supplier_id": "V-10013",
            "supplier_name": "Donau Automation Systems GmbH",
            "cc": "1000",
            "plant": "1020",
            "curr": "EUR",
            "potential": Decimal("11280.00"),
            "validated": Decimal("0.00"),
            "recoverable": Decimal("0.00"),
            "recovered": Decimal("0.00"),
            "confidence": Decimal("91.00"),
            "status": "POTENTIAL",
            "rule": "MCD-001: Payment Date > Discount Window on Active ZTERM",
            "summary": "9 invoices eligible for 3% discount within 14 days were paid between days 16–21 due to approval workflow bottleneck.",
            "days_ago": 14,
            "refs": [{"doc": "2000000013", "table": "REGUP"}],
        },
        {
            "code": "MLH-2026-007",
            "type": "DUPLICATE_PAYMENT",
            "severity": "CRITICAL",
            "title": "Duplicate ACH disbursement on fasteners batch invoice",
            "supplier_id": "V-10015",
            "supplier_name": "Midwest Industrial Fasteners Inc.",
            "cc": "2000",
            "plant": "2010",
            "curr": "USD",
            "potential": Decimal("62400.00"),
            "validated": Decimal("62400.00"),
            "recoverable": Decimal("62400.00"),
            "recovered": Decimal("31200.00"),
            "confidence": Decimal("97.80"),
            "status": "RECOVERY_REQUESTED",
            "rule": "DUP-PAY-001: Exact Vendor + Amount + Fuzzy Reference",
            "summary": "Two ACH payments executed 9 days apart for the same shipment under references INV-V-10015-0015 and INV-V-10015-0015R. 50% credit applied; remainder pending wire.",
            "days_ago": 54,
            "refs": [{"doc": "5105000015", "table": "RBKP"}, {"doc": "2000000015", "table": "REGUP"}],
        },
        {
            "code": "MLH-2026-008",
            "type": "PRICE_VARIANCE",
            "severity": "HIGH",
            "title": "Aluminum extrusion surcharge billed above framework contract cap",
            "supplier_id": "V-10016",
            "supplier_name": "Great Lakes Aluminum Extrusions LLC",
            "cc": "2000",
            "plant": "2020",
            "curr": "USD",
            "potential": Decimal("41950.00"),
            "validated": Decimal("41950.00"),
            "recoverable": Decimal("41950.00"),
            "recovered": Decimal("0.00"),
            "confidence": Decimal("92.30"),
            "status": "VALIDATED",
            "rule": "PRC-VAR-002: Surcharge / Unit Price Drift vs Master PO",
            "summary": "Invoices included an uncontracted 9.5% metal alloy surcharge across 6 PO deliveries.",
            "days_ago": 29,
            "refs": [{"doc": "4500000016", "table": "EKPO"}],
        },
        {
            "code": "MLH-2026-009",
            "type": "MISSING_CREDIT_NOTE",
            "severity": "HIGH",
            "title": "Returned stamped housings awaiting supplier credit memo (47 days overdue)",
            "supplier_id": "V-10017",
            "supplier_name": "Ohio Precision Stamping Corp.",
            "cc": "2000",
            "plant": "2010",
            "curr": "USD",
            "potential": Decimal("18750.00"),
            "validated": Decimal("0.00"),
            "recoverable": Decimal("18750.00"),
            "recovered": Decimal("0.00"),
            "confidence": Decimal("89.60"),
            "status": "POTENTIAL",
            "rule": "MCN-001: Return Delivery (122) > 30 Days Without Credit Note",
            "summary": "Return document 5009000017 shipped back to vendor; no matching credit note in RBKP/ACDOCA.",
            "days_ago": 11,
            "refs": [{"doc": "5009000017", "table": "MATDOC"}],
        },
        {
            "code": "MLH-2026-010",
            "type": "DUPLICATE_PAYMENT",
            "severity": "CRITICAL",
            "title": "Duplicate GBP payment posted across ECC company code 3000",
            "supplier_id": "V-10025",
            "supplier_name": "West Midlands Forgings Ltd.",
            "cc": "3000",
            "plant": "3010",
            "curr": "GBP",
            "potential": Decimal("29800.00"),
            "validated": Decimal("29800.00"),
            "recoverable": Decimal("29800.00"),
            "recovered": Decimal("29800.00"),
            "confidence": Decimal("99.10"),
            "status": "RECOVERED",
            "rule": "DUP-PAY-001: Exact Vendor + Amount + Fuzzy Reference",
            "summary": "SAP ECC BSAK clearing confirmed duplicate BACS transfer for invoice INV-V-10025-0025. Full refund received.",
            "days_ago": 76,
            "refs": [{"doc": "5105000025", "table": "RBKP"}, {"doc": "2000000025", "table": "BSAK"}],
        },
        {
            "code": "MLH-2026-011",
            "type": "GR_IR_MISMATCH",
            "severity": "MEDIUM",
            "title": "Open GR/IR balance on short-delivered specialty steel batch",
            "supplier_id": "V-10026",
            "supplier_name": "Sheffield High-Grade Steels plc",
            "cc": "3000",
            "plant": "3010",
            "curr": "GBP",
            "potential": Decimal("14320.00"),
            "validated": Decimal("0.00"),
            "recoverable": Decimal("14320.00"),
            "recovered": Decimal("0.00"),
            "confidence": Decimal("84.50"),
            "status": "UNDER_REVIEW",
            "rule": "GRIR-001: Net Invoiced Qty > Net GR Qty",
            "summary": "Delivered weight on material document 5000000051 was 12% lower than invoiced tonnage.",
            "days_ago": 18,
            "refs": [{"doc": "5000000051", "table": "MSEG"}],
        },
        {
            "code": "MLH-2026-012",
            "type": "MISSED_CASH_DISCOUNT",
            "severity": "LOW",
            "title": "Forgone 3% prompt-pay discount on bearing replenishment orders",
            "supplier_id": "V-10027",
            "supplier_name": "Coventry Precision Bearings Ltd.",
            "cc": "3000",
            "plant": "3010",
            "curr": "GBP",
            "potential": Decimal("6840.00"),
            "validated": Decimal("0.00"),
            "recoverable": Decimal("0.00"),
            "recovered": Decimal("0.00"),
            "confidence": Decimal("90.20"),
            "status": "POTENTIAL",
            "rule": "MCD-001: Payment Date > Discount Window on Active ZTERM",
            "summary": "Payment run schedule in company code 3000 runs bi-weekly, causing 3N14 terms to miss cutoff by 2 days.",
            "days_ago": 6,
            "refs": [{"doc": "2000000027", "table": "REGUP"}],
        },
    ]

    for idx, f in enumerate(seeded_findings, start=1):
        finding = Finding(
            organization_id=organization_id,
            finding_code=f["code"],
            analysis_run_id=demo_run.id,
            finding_type=f["type"],
            severity=f["severity"],
            title=f["title"],
            supplier_id=f["supplier_id"],
            supplier_name=f["supplier_name"],
            company_code=f["cc"],
            plant=f["plant"],
            currency=f["curr"],
            potential_amount=f["potential"],
            validated_amount=f["validated"],
            recoverable_amount=f["recoverable"],
            recovered_amount=f["recovered"],
            confidence_score=f["confidence"],
            finding_status=f["status"],
            detection_rule=f["rule"],
            source_document_references=f["refs"],
            evidence_summary=f["summary"],
            detected_at=now - timedelta(days=f["days_ago"]),
            is_demo=True,
        )
        db.add(finding)
        db.flush()

        for ref_i, ref in enumerate(f["refs"], start=1):
            db.add(
                EvidenceRecord(
                    organization_id=organization_id,
                    finding_id=finding.id,
                    evidence_type="SAP_SOURCE_DOCUMENT",
                    document_number=ref["doc"],
                    sap_source_table=ref["table"],
                    source_file_name=f"DEMO_{ref['table']}_FY2026.csv",
                    source_row_number=idx * 10 + ref_i,
                    description=f"Source document {ref['doc']} from SAP table {ref['table']} supporting finding {f['code']}.",
                    evidence_payload={
                        "sap_table": ref["table"],
                        "document_number": ref["doc"],
                        "company_code": f["cc"],
                        "supplier_id": f["supplier_id"],
                        "currency": f["curr"],
                        "amount": str(f["potential"]),
                        "is_demo": True,
                    },
                    is_demo=True,
                )
            )

        if f["status"] in ("VALIDATED", "RECOVERY_REQUESTED", "RECOVERED"):
            rc_status = (
                "RECOVERED"
                if f["status"] == "RECOVERED"
                else ("SUPPLIER_CONTACTED" if f["status"] == "RECOVERY_REQUESTED" else "OPEN")
            )
            db.add(
                RecoveryCase(
                    organization_id=organization_id,
                    case_number=f"RC-2026-{idx:03d}",
                    finding_id=finding.id,
                    assigned_to_user_id=user_id,
                    status=rc_status,
                    currency=f["curr"],
                    target_amount=f["recoverable"],
                    recovered_amount=f["recovered"],
                    supplier_contact=f"ar-team@{f['supplier_id'].lower()}.example.com",
                    notes=f"Demo recovery workflow case for {f['code']}.",
                    is_demo=True,
                )
            )

    org = db.get(Organization, organization_id)
    if org:
        org.demo_mode_enabled = True

    db.commit()
    return {
        "company_codes": 3,
        "plants": 5,
        "suppliers": 30,
        "purchase_orders": 100,
        "purchase_order_items": 300,
        "goods_receipts": 500,
        "supplier_invoices": 400,
        "payments": 350,
        "returns": 18,
        "credit_notes": 12,
        "findings": len(seeded_findings),
    }
