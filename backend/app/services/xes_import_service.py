from datetime import date, datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
import gzip
import hashlib
from pathlib import Path
from typing import Any
import uuid
import xml.etree.ElementTree as ET

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.financial import (
    GoodsReceipt,
    InvoiceItem,
    Payment,
    PurchaseOrder,
    PurchaseOrderItem,
    ReturnRecord,
    SupplierInvoice,
)
from app.models.imports import ImportBatch, ImportFile
from app.models.master_data import PaymentTerm, Supplier


def _iso_date(ts: str) -> date:
    s = (ts or "").strip()
    if len(s) >= 10:
        try:
            dt = datetime.strptime(s[:10], "%Y-%m-%d").date()
            if 2000 <= dt.year <= 2030:
                return dt
        except ValueError:
            pass
    return date(2018, 6, 1)


def _safe_dec(val: str) -> Decimal:
    try:
        d = Decimal(str(val).strip())
        if d.is_finite():
            return d
    except Exception:
        pass
    return Decimal("0")


def import_xes_event_log(
    db: Session,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    file_path: Path,
    original_filename: str,
    file_size_bytes: int,
    file_sha256: str,
    sap_source_system: str = "SAP_S4HANA",
    max_po_items: int = 2500,
) -> tuple[ImportBatch, dict[str, int]]:
    """
    Stream-parse an IEEE 1849 XES SAP Purchase-to-Pay event log (.xes or .xes.gz)
    directly into MoneyLeak Hunter's canonical financial tables with flat memory usage.
    """
    is_gz = original_filename.lower().endswith(".gz") or file_path.suffix.lower() == ".gz"

    batch = ImportBatch(
        id=uuid.uuid4(),
        organization_id=organization_id,
        data_category="sap_xes_event_log",
        sap_source_system=sap_source_system,
        status="IMPORTING",
        created_by_user_id=user_id,
        confirmed_by_user_id=user_id,
        confirmed_at=datetime.now(timezone.utc),
        is_demo=False,
    )
    db.add(batch)

    imp_file = ImportFile(
        id=uuid.uuid4(),
        organization_id=organization_id,
        batch_id=batch.id,
        original_filename=original_filename,
        stored_path=str(file_path),
        file_extension=".xes.gz" if is_gz else ".xes",
        mime_type="application/gzip" if is_gz else "application/xml",
        file_size_bytes=file_size_bytes,
        file_sha256=file_sha256,
        detected_columns=["Purchasing Document", "Item", "Vendor", "Company", "concept:name", "Cumulative net worth (EUR)"],
        detected_row_count=0,
        is_duplicate_file=False,
    )
    db.add(imp_file)
    db.flush()

    existing_suppliers = {
        s.supplier_id: s
        for s in db.execute(select(Supplier).where(Supplier.organization_id == organization_id)).scalars().all()
    }
    existing_terms = {
        pt.payment_term_code: pt
        for pt in db.execute(select(PaymentTerm).where(PaymentTerm.organization_id == organization_id)).scalars().all()
    }

    # Ensure standard T052 terms exist
    default_terms = [
        ("2N10", "2% 10 Days, Net 30", Decimal("2.00"), 10, 30),
        ("3N14", "3% 14 Days, Net 45", Decimal("3.00"), 14, 45),
        ("NT30", "Net 30 Days", Decimal("0.00"), 0, 30),
    ]
    terms_added = 0
    for code, desc_txt, disc_pct, disc_days, net_days in default_terms:
        if code not in existing_terms:
            pt = PaymentTerm(
                id=uuid.uuid4(),
                organization_id=organization_id,
                payment_term_code=code,
                description=desc_txt,
                discount_percentage=disc_pct,
                discount_days=disc_days,
                net_due_days=net_days,
                source_file_id=imp_file.id,
                source_row_number=1,
                is_demo=False,
            )
            db.add(pt)
            existing_terms[code] = pt
            terms_added += 1

    new_suppliers: list[Supplier] = []
    po_headers: dict[str, PurchaseOrder] = {}
    po_items: list[PurchaseOrderItem] = []
    goods_receipts: list[GoodsReceipt] = []
    supplier_invoices: list[SupplierInvoice] = []
    invoice_items: list[InvoiceItem] = []
    payments: list[Payment] = []
    returns: list[ReturnRecord] = []

    seen_po_items: set[tuple[str, str]] = set()
    gr_seq = 5000000001
    inv_seq = 5100000001
    pay_seq = 2000000001
    ret_seq = 5900000001

    accepted_items = 0
    row_cursor = 1

    opener = gzip.open if is_gz else open
    with opener(file_path, "rb") as stream:
        for _event, elem in ET.iterparse(stream, events=("end",)):
            if elem.tag != "trace":
                continue

            t_attrs: dict[str, str] = {}
            events_list: list[dict[str, str]] = []
            for child in elem:
                if child.tag == "event":
                    ev: dict[str, str] = {}
                    for e_ch in child:
                        k = e_ch.attrib.get("key")
                        if k:
                            ev[k] = e_ch.attrib.get("value", "")
                    events_list.append(ev)
                else:
                    k = child.attrib.get("key")
                    if k:
                        t_attrs[k] = child.attrib.get("value", "")

            elem.clear()

            po_num = (t_attrs.get("Purchasing Document") or "").strip()
            po_item = (t_attrs.get("Item") or "").strip().zfill(5)
            vendor_id = (t_attrs.get("Vendor") or "").strip()
            vendor_name = (t_attrs.get("Name") or vendor_id).strip()
            company_code = (t_attrs.get("Company") or "companyID_0000").strip()
            plant = (t_attrs.get("Source") or "PLANT_01").strip()[:20]
            material = (t_attrs.get("Sub spend area text") or t_attrs.get("Spend area text") or "GENERAL").strip()[:40]

            if not po_num or not vendor_id or vendor_id == "UNKNOWN":
                continue
            if (po_num, po_item) in seen_po_items:
                continue

            create_evs = [e for e in events_list if e.get("concept:name") == "Create Purchase Order Item"]
            gr_evs = [e for e in events_list if e.get("concept:name") == "Record Goods Receipt"]
            cancel_gr_evs = [e for e in events_list if e.get("concept:name") == "Cancel Goods Receipt"]
            inv_evs = [e for e in events_list if e.get("concept:name") == "Record Invoice Receipt"]
            cancel_inv_evs = [e for e in events_list if e.get("concept:name") == "Cancel Invoice Receipt"]
            clear_evs = [e for e in events_list if e.get("concept:name") == "Clear Invoice"]

            if not create_evs or not inv_evs:
                continue

            po_val = _safe_dec(create_evs[0].get("Cumulative net worth (EUR)", "0"))
            if po_val <= Decimal("1.00"):
                continue

            seen_po_items.add((po_num, po_item))
            accepted_items += 1
            row_cursor += 1
            po_date = _iso_date(create_evs[0].get("time:timestamp", ""))

            if vendor_id not in existing_suppliers:
                idx_s = len(existing_suppliers)
                term_code = "2N10" if (idx_s % 3 == 0) else ("3N14" if idx_s % 3 == 1 else "NT30")
                sup = Supplier(
                    id=uuid.uuid4(),
                    organization_id=organization_id,
                    supplier_id=vendor_id,
                    supplier_name=vendor_name,
                    country="NL",
                    tax_identifier=f"NL{800000000 + idx_s}B01",
                    currency="EUR",
                    payment_terms=term_code,
                    source_file_id=imp_file.id,
                    source_row_number=row_cursor,
                    is_demo=False,
                )
                existing_suppliers[vendor_id] = sup
                new_suppliers.append(sup)

            sup_term = existing_suppliers[vendor_id].payment_terms or "NT30"
            if po_num not in po_headers:
                po_headers[po_num] = PurchaseOrder(
                    id=uuid.uuid4(),
                    organization_id=organization_id,
                    po_number=po_num,
                    supplier_id=vendor_id,
                    company_code=company_code,
                    plant=plant,
                    currency="EUR",
                    document_date=po_date,
                    payment_terms=sup_term,
                    total_net_value=Decimal("0.0000"),
                    source_file_id=imp_file.id,
                    source_row_number=row_cursor,
                    is_demo=False,
                )
            po_headers[po_num].total_net_value = (po_headers[po_num].total_net_value or Decimal("0")) + po_val

            base_qty = Decimal(str(max(1, min(len(gr_evs), 10)))) if gr_evs else Decimal("1")
            unit_price = (po_val / base_qty).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)

            po_items.append(
                PurchaseOrderItem(
                    id=uuid.uuid4(),
                    organization_id=organization_id,
                    po_number=po_num,
                    po_item=po_item,
                    supplier_id=vendor_id,
                    company_code=company_code,
                    plant=plant,
                    material_number=material,
                    quantity=base_qty,
                    unit_of_measure="EA",
                    net_unit_price=unit_price,
                    currency="EUR",
                    document_date=po_date,
                    source_file_id=imp_file.id,
                    source_row_number=row_cursor,
                    is_demo=False,
                )
            )

            last_gr_doc = ""
            for g_idx, g in enumerate(gr_evs[:10], start=1):
                g_date = _iso_date(g.get("time:timestamp", ""))
                mblnr = str(gr_seq)
                gr_seq += 1
                last_gr_doc = mblnr
                goods_receipts.append(
                    GoodsReceipt(
                        id=uuid.uuid4(),
                        organization_id=organization_id,
                        material_document=mblnr,
                        document_year=g_date.year,
                        document_item=str(g_idx).zfill(4),
                        po_number=po_num,
                        po_item=po_item,
                        quantity=Decimal("1.000"),
                        unit_of_measure="EA",
                        posting_date=g_date,
                        movement_type="101",
                        reversal_reference=None,
                        source_file_id=imp_file.id,
                        source_row_number=row_cursor,
                        is_demo=False,
                    )
                )

            for cg_idx, cg in enumerate(cancel_gr_evs[:5], start=1):
                cg_date = _iso_date(cg.get("time:timestamp", ""))
                mblnr = str(gr_seq)
                gr_seq += 1
                goods_receipts.append(
                    GoodsReceipt(
                        id=uuid.uuid4(),
                        organization_id=organization_id,
                        material_document=mblnr,
                        document_year=cg_date.year,
                        document_item=str(cg_idx).zfill(4),
                        po_number=po_num,
                        po_item=po_item,
                        quantity=Decimal("1.000"),
                        unit_of_measure="EA",
                        posting_date=cg_date,
                        movement_type="102",
                        reversal_reference=last_gr_doc or None,
                        source_file_id=imp_file.id,
                        source_row_number=row_cursor,
                        is_demo=False,
                    )
                )
                if not cancel_inv_evs:
                    returns.append(
                        ReturnRecord(
                            id=uuid.uuid4(),
                            organization_id=organization_id,
                            return_document=str(ret_seq),
                            supplier_id=vendor_id,
                            po_number=po_num,
                            po_item=po_item,
                            quantity=Decimal("1.000"),
                            posting_date=cg_date,
                            reason_code="SAP_GR_CANCEL_102",
                            source_file_id=imp_file.id,
                            source_row_number=row_cursor,
                            is_demo=False,
                        )
                    )
                    ret_seq += 1

            inv_refs_for_trace: list[tuple[str, Decimal]] = []
            for i_idx, inv_ev in enumerate(inv_evs[:3], start=1):
                i_date = _iso_date(inv_ev.get("time:timestamp", ""))
                inv_val = _safe_dec(inv_ev.get("Cumulative net worth (EUR)", str(po_val)))
                if inv_val <= Decimal("0.01"):
                    inv_val = po_val
                if len(inv_evs[:3]) > 1:
                    line_amt = (inv_val / Decimal(str(len(inv_evs[:3])))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                    inv_qty = (base_qty / Decimal(str(len(inv_evs[:3])))).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
                    if inv_qty <= Decimal("0"):
                        inv_qty = Decimal("1.000")
                else:
                    line_amt = inv_val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                    inv_qty = base_qty

                inv_unit_price = (line_amt / inv_qty).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
                inv_id = str(inv_seq)
                inv_seq += 1
                inv_ref = f"XES-{po_num}-{po_item}-{i_idx}"
                inv_refs_for_trace.append((inv_ref, line_amt))

                supplier_invoices.append(
                    SupplierInvoice(
                        id=uuid.uuid4(),
                        organization_id=organization_id,
                        invoice_id=inv_id,
                        supplier_id=vendor_id,
                        invoice_reference=inv_ref,
                        invoice_date=i_date,
                        company_code=company_code,
                        net_amount=line_amt,
                        tax_amount=Decimal("0.0000"),
                        gross_amount=line_amt,
                        currency="EUR",
                        purchase_order_reference=po_num,
                        source_file_id=imp_file.id,
                        source_row_number=row_cursor,
                        is_demo=False,
                    )
                )
                invoice_items.append(
                    InvoiceItem(
                        id=uuid.uuid4(),
                        organization_id=organization_id,
                        invoice_id=inv_id,
                        invoice_item="0001",
                        po_number=po_num,
                        po_item=po_item,
                        material_number=material,
                        quantity=inv_qty,
                        unit_of_measure="EA",
                        unit_price=inv_unit_price,
                        line_amount=line_amt,
                        currency="EUR",
                        source_file_id=imp_file.id,
                        source_row_number=row_cursor,
                        is_demo=False,
                    )
                )

            for c_idx, c_ev in enumerate(clear_evs[:4]):
                c_date = _iso_date(c_ev.get("time:timestamp", ""))
                ref_idx = min(c_idx, len(inv_refs_for_trace) - 1)
                inv_ref, default_amt = inv_refs_for_trace[ref_idx]
                c_val = _safe_dec(c_ev.get("Cumulative net worth (EUR)", str(default_amt)))
                pay_amt = default_amt if (len(inv_refs_for_trace) > 1 or c_val <= Decimal("0.01")) else c_val
                payments.append(
                    Payment(
                        id=uuid.uuid4(),
                        organization_id=organization_id,
                        payment_id=str(pay_seq),
                        supplier_id=vendor_id,
                        accounting_document=f"FI{pay_seq}",
                        invoice_reference=inv_ref,
                        payment_date=c_date,
                        amount=pay_amt,
                        currency="EUR",
                        company_code=company_code,
                        source_file_id=imp_file.id,
                        source_row_number=row_cursor,
                        is_demo=False,
                    )
                )
                pay_seq += 1

            if accepted_items >= max_po_items:
                break

    # Bulk insert all canonical records in minimal DB round-trips
    db.add_all(new_suppliers)
    db.add_all(list(po_headers.values()))
    db.add_all(po_items)
    db.add_all(goods_receipts)
    db.add_all(supplier_invoices)
    db.add_all(invoice_items)
    db.add_all(payments)
    db.add_all(returns)

    counts = {
        "suppliers": len(new_suppliers),
        "payment_terms": terms_added,
        "purchase_orders": len(po_headers),
        "purchase_order_items": len(po_items),
        "goods_receipts": len(goods_receipts),
        "supplier_invoices": len(supplier_invoices),
        "invoice_items": len(invoice_items),
        "payments": len(payments),
        "returns": len(returns),
    }
    total_imported = sum(counts.values())

    imp_file.detected_row_count = total_imported
    batch.total_rows = total_imported
    batch.valid_rows = total_imported
    batch.invalid_rows = 0
    batch.imported_rows = total_imported
    batch.status = "COMPLETED"
    batch.completed_at = datetime.now(timezone.utc)
    batch.validation_summary = {"xes_breakdown": counts}
    db.flush()

    return batch, counts
