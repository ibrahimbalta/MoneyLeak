from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal
import io
from typing import Any
import uuid

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import desc, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.auth import Organization
from app.models.findings import ExchangeRate, Finding

NAVY = colors.HexColor("#0B192C")
EMERALD = colors.HexColor("#047857")
SLATE_LIGHT = colors.HexColor("#F1F5F9")
SLATE_BORDER = colors.HexColor("#CBD5E1")
TEXT_DARK = colors.HexColor("#0F172A")
TEXT_MUTED = colors.HexColor("#475569")

DEFAULT_FX_RATES = [
    ("USD", "EUR", Decimal("0.920000"), "ECB Reference Rate (Baseline)"),
    ("GBP", "EUR", Decimal("1.175000"), "ECB Reference Rate (Baseline)"),
    ("EUR", "USD", Decimal("1.087000"), "ECB Reference Rate (Baseline)"),
    ("GBP", "USD", Decimal("1.277000"), "ECB Reference Rate (Baseline)"),
    ("EUR", "GBP", Decimal("0.851000"), "ECB Reference Rate (Baseline)"),
    ("USD", "GBP", Decimal("0.783000"), "ECB Reference Rate (Baseline)"),
]


def ensure_default_fx_rates(db: Session, organization_id: uuid.UUID) -> list[ExchangeRate]:
    existing = db.execute(
        select(ExchangeRate).where(ExchangeRate.organization_id == organization_id)
    ).scalars().all()
    if not existing:
        today = date.today()
        try:
            for src, dst, rate, source_label in DEFAULT_FX_RATES:
                db.add(
                    ExchangeRate(
                        organization_id=organization_id,
                        from_currency=src,
                        to_currency=dst,
                        rate=rate,
                        effective_date=today,
                        source=source_label,
                        is_active=True,
                    )
                )
            db.flush()
        except IntegrityError:
            db.rollback()
        existing = db.execute(
            select(ExchangeRate).where(ExchangeRate.organization_id == organization_id)
        ).scalars().all()
    return existing


def get_latest_fx_map(db: Session, organization_id: uuid.UUID, target_currency: str) -> dict[str, ExchangeRate]:
    target = target_currency.upper()
    rates = db.execute(
        select(ExchangeRate)
        .where(
            ExchangeRate.organization_id == organization_id,
            ExchangeRate.to_currency == target,
            ExchangeRate.is_active.is_(True),
        )
        .order_by(desc(ExchangeRate.effective_date), desc(ExchangeRate.created_at))
    ).scalars().all()
    latest: dict[str, ExchangeRate] = {}
    for r in rates:
        if r.from_currency not in latest:
            latest[r.from_currency] = r
    return latest


def compute_consolidated_summary(
    db: Session,
    *,
    organization_id: uuid.UUID,
    target_currency: str,
    data_scope: str = "all",
) -> dict[str, Any]:
    ensure_default_fx_rates(db, organization_id)
    target = target_currency.upper()
    fx_map = get_latest_fx_map(db, organization_id, target)

    stmt = select(Finding).where(Finding.organization_id == organization_id)
    if data_scope == "real":
        stmt = stmt.where(Finding.is_demo.is_(False))
    elif data_scope == "demo":
        stmt = stmt.where(Finding.is_demo.is_(True))
    findings = db.execute(stmt).scalars().all()

    by_currency: dict[str, dict[str, Decimal]] = defaultdict(
        lambda: {
            "potential": Decimal("0.00"),
            "validated": Decimal("0.00"),
            "recoverable": Decimal("0.00"),
            "recovered": Decimal("0.00"),
        }
    )
    for f in findings:
        b = by_currency[f.currency]
        b["potential"] += f.potential_amount
        b["validated"] += f.validated_amount
        b["recoverable"] += f.recoverable_amount
        b["recovered"] += f.recovered_amount

    consolidated = {
        "potential": Decimal("0.00"),
        "validated": Decimal("0.00"),
        "recoverable": Decimal("0.00"),
        "recovered": Decimal("0.00"),
    }
    rates_applied: list[dict[str, Any]] = []
    missing_rates: list[str] = []

    for curr, totals in sorted(by_currency.items()):
        if curr == target:
            rate_val = Decimal("1.000000")
            rates_applied.append({
                "from_currency": curr,
                "to_currency": target,
                "rate": "1.000000",
                "effective_date": date.today().isoformat(),
                "source": "Base Currency",
            })
        else:
            fx = fx_map.get(curr)
            if not fx:
                missing_rates.append(f"{curr}->{target}")
                continue
            rate_val = fx.rate
            rates_applied.append({
                "from_currency": curr,
                "to_currency": target,
                "rate": str(fx.rate),
                "effective_date": fx.effective_date.isoformat(),
                "source": fx.source,
            })

        for k in consolidated:
            consolidated[k] += (totals[k] * rate_val).quantize(Decimal("0.01"))

    return {
        "target_currency": target,
        "data_scope": data_scope,
        "total_findings": len(findings),
        "has_demo_data": any(f.is_demo for f in findings),
        "consolidated": {k: str(v.quantize(Decimal("0.01"))) for k, v in consolidated.items()},
        "by_currency": {
            c: {k: str(v.quantize(Decimal("0.01"))) for k, v in vals.items()}
            for c, vals in sorted(by_currency.items())
        },
        "rates_applied": rates_applied,
        "missing_rates": missing_rates,
    }


def _pdf_safe(text: str) -> str:
    """Ensure clean rendering with ReportLab built-in Helvetica (avoids missing-glyph boxes for Turkish letters)."""
    trans = str.maketrans("çÇğĞıİöÖşŞüÜ", "cCgGiIoOsSuU")
    return (text or "").translate(trans)


def generate_executive_audit_pdf(
    db: Session,
    *,
    org: Organization,
    target_currency: str,
    data_scope: str = "all",
    lang: str = "en",
) -> bytes:
    is_tr = lang.lower() == "tr"
    summary = compute_consolidated_summary(
        db,
        organization_id=org.id,
        target_currency=target_currency,
        data_scope=data_scope,
    )

    all_stmt = select(Finding).where(Finding.organization_id == org.id)
    if data_scope == "real":
        all_stmt = all_stmt.where(Finding.is_demo.is_(False))
    elif data_scope == "demo":
        all_stmt = all_stmt.where(Finding.is_demo.is_(True))
    all_findings = db.execute(all_stmt).scalars().all()
    top_findings = sorted(all_findings, key=lambda x: x.potential_amount, reverse=True)[:20]

    cat_agg: dict[str, dict[str, Any]] = defaultdict(lambda: {"count": 0, "potential": Decimal("0.00"), "currency": summary["target_currency"]})
    sup_agg: dict[str, dict[str, Any]] = defaultdict(lambda: {"name": "", "count": 0, "potential": Decimal("0.00"), "currency": summary["target_currency"]})
    for f in all_findings:
        cat_agg[f.finding_type]["count"] += 1
        cat_agg[f.finding_type]["potential"] += f.potential_amount
        cat_agg[f.finding_type]["currency"] = f.currency
        sup_key = f.supplier_id
        sup_agg[sup_key]["name"] = f.supplier_name or f.supplier_id
        sup_agg[sup_key]["count"] += 1
        sup_agg[sup_key]["potential"] += f.potential_amount
        sup_agg[sup_key]["currency"] = f.currency
    top_suppliers = sorted(sup_agg.items(), key=lambda kv: kv[1]["potential"], reverse=True)[:10]

    type_labels = {
        "DUPLICATE_PAYMENT": "Cift Odemeler" if is_tr else "Duplicate Payments",
        "PRICE_VARIANCE": "Fiyat Sapmalari" if is_tr else "Price Variance",
        "GR_IR_MISMATCH": "GR/IR Uyumsuzlugu" if is_tr else "GR/IR Mismatch",
        "MISSING_CREDIT_NOTE": "Eksik Alacak Dekontlari" if is_tr else "Missing Credit Notes",
        "MISSED_CASH_DISCOUNT": "Kacirilan Iskontolar" if is_tr else "Missed Cash Discounts",
    }

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("MLHTitle", parent=styles["Heading1"], fontSize=15, textColor=colors.white, leading=19)
    sub_style = ParagraphStyle("MLHSub", parent=styles["Normal"], fontSize=8.5, textColor=colors.HexColor("#CBD5E1"))
    h2_style = ParagraphStyle("MLHH2", parent=styles["Heading2"], fontSize=10.5, textColor=NAVY, spaceBefore=10, spaceAfter=5)
    body_style = ParagraphStyle("MLHBody", parent=styles["Normal"], fontSize=8.5, textColor=TEXT_DARK, leading=12)

    story: list[Any] = []

    banner_title = "MONEYLEAK HUNTER - CFO YONETICI DENETIM RAPORU" if is_tr else "MONEYLEAK HUNTER - CFO EXECUTIVE AUDIT REPORT"
    banner_meta = (
        f"<b>{_pdf_safe(org.name)}</b><br/>Tarih: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}<br/>Kapsam: {data_scope.upper()} | Para Birimi: {summary['target_currency']} | Bulgu: {len(all_findings)}"
        if is_tr
        else f"<b>{_pdf_safe(org.name)}</b><br/>Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}<br/>Scope: {data_scope.upper()} | Currency: {summary['target_currency']} | Findings: {len(all_findings)}"
    )

    banner = Table(
        [[Paragraph(banner_title, title_style), Paragraph(banner_meta, sub_style)]],
        colWidths=[110 * mm, 68 * mm],
    )
    banner.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), NAVY),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ("TOPPADDING", (0, 0), (-1, -1), 10),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
        ])
    )
    story.append(banner)
    story.append(Spacer(1, 5 * mm))

    if summary["has_demo_data"]:
        notice_txt = (
            "<b>BILGI:</b> Bu rapor DEMO VERI kayitlarini da icermektedir. Yalnizca gercek SAP verileri icin REAL kapsamini secin."
            if is_tr
            else "<b>NOTICE:</b> This report includes clearly tagged DEMO DATA baseline records. Filter to REAL scope for production-only customer figures."
        )
        story.append(Paragraph(notice_txt, body_style))
        story.append(Spacer(1, 3 * mm))

    sec1_title = (
        f"1. Konsolide Yonetici Finansal Kacak Ozeti ({summary['target_currency']})"
        if is_tr
        else f"1. FX-Consolidated Executive Exposure ({summary['target_currency']})"
    )
    story.append(Paragraph(sec1_title, h2_style))
    c = summary["consolidated"]
    kpi_headers = (
        ["Potansiyel Kacak", "Dogrulanmis Kacak", "Geri Kazanilabilir", "Tahsil Edilen"]
        if is_tr
        else ["Potential Leakage", "Validated Leakage", "Recoverable Amount", "Recovered Amount"]
    )
    kpi_tbl = Table(
        [
            kpi_headers,
            [
                f"{summary['target_currency']} {Decimal(c['potential']):,.2f}",
                f"{summary['target_currency']} {Decimal(c['validated']):,.2f}",
                f"{summary['target_currency']} {Decimal(c['recoverable']):,.2f}",
                f"{summary['target_currency']} {Decimal(c['recovered']):,.2f}",
            ],
        ],
        colWidths=[44.5 * mm] * 4,
    )
    kpi_tbl.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), SLATE_LIGHT),
            ("TEXTCOLOR", (0, 0), (-1, 0), TEXT_MUTED),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 8),
            ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 1), (-1, 1), 10.5),
            ("TEXTCOLOR", (3, 1), (3, 1), EMERALD),
            ("GRID", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ])
    )
    story.append(kpi_tbl)
    story.append(Spacer(1, 4 * mm))

    sec2_title = "2. Tespit Motoru Bazinda Kacak Dagilimi" if is_tr else "2. Leakage Breakdown by Detection Engine"
    story.append(Paragraph(sec2_title, h2_style))
    cat_rows = [["Tespit Motoru" if is_tr else "Detection Engine", "Bulgu Adedi" if is_tr else "Findings Count", "Toplam Potansiyel" if is_tr else "Total Potential Exposure"]]
    for k, vals in sorted(cat_agg.items(), key=lambda kv: kv[1]["potential"], reverse=True):
        cat_rows.append([
            type_labels.get(k, k),
            str(vals["count"]),
            f"{vals['currency']} {vals['potential']:,.2f}",
        ])
    cat_tbl = Table(cat_rows, colWidths=[92 * mm, 36 * mm, 50 * mm])
    cat_tbl.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), NAVY),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("ALIGN", (1, 1), (2, -1), "RIGHT"),
            ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SLATE_LIGHT]),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    story.append(cat_tbl)
    story.append(Spacer(1, 4 * mm))

    sec3_title = "3. En Yuksek Riskli Ilk 10 Tedarikci" if is_tr else "3. Top 10 Suppliers by Leakage Exposure"
    story.append(Paragraph(sec3_title, h2_style))
    sup_rows = [["Tedarikci ID" if is_tr else "Supplier ID", "Tedarikci Adi" if is_tr else "Supplier Name", "Bulgu" if is_tr else "Findings", "Potansiyel Tutar" if is_tr else "Potential Exposure"]]
    for sid, sv in top_suppliers:
        sup_rows.append([
            _pdf_safe(sid)[:20],
            _pdf_safe(sv["name"])[:38],
            str(sv["count"]),
            f"{sv['currency']} {sv['potential']:,.2f}",
        ])
    sup_tbl = Table(sup_rows, colWidths=[34 * mm, 76 * mm, 24 * mm, 44 * mm])
    sup_tbl.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), NAVY),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 7.5),
            ("ALIGN", (2, 1), (3, -1), "RIGHT"),
            ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SLATE_LIGHT]),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    story.append(sup_tbl)
    story.append(Spacer(1, 4 * mm))

    sec4_title = (
        "4. En Buyuk 20 Finansal Kacak Bulgusu (Orijinal Islem Para Birimi)"
        if is_tr
        else "4. Top 20 Financial Leakage Findings (Original Transaction Currency)"
    )
    story.append(Paragraph(sec4_title, h2_style))
    f_rows = [
        ["Kod", "Kategori", "Tedarikci", "Durum", "Potansiyel", "Tahsil"]
        if is_tr
        else ["Code", "Type", "Supplier", "Status", "Potential", "Recovered"]
    ]
    for f in top_findings:
        f_rows.append([
            f.finding_code,
            type_labels.get(f.finding_type, f.finding_type.replace("_", " "))[:22],
            _pdf_safe((f.supplier_name or f.supplier_id))[:26],
            f.finding_status,
            f"{f.currency} {f.potential_amount:,.2f}",
            f"{f.currency} {f.recovered_amount:,.2f}",
        ])
    f_tbl = Table(f_rows, colWidths=[26 * mm, 34 * mm, 44 * mm, 26 * mm, 24 * mm, 24 * mm])
    f_tbl.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), NAVY),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 7.2),
            ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
            ("ALIGN", (4, 1), (5, -1), "RIGHT"),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SLATE_LIGHT]),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    story.append(f_tbl)

    doc.build(story)
    return buf.getvalue()


def generate_claim_pack_pdf(org: Organization, finding: Finding) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("CPTitle", parent=styles["Heading1"], fontSize=14, textColor=colors.white, leading=18)
    h2_style = ParagraphStyle("CPH2", parent=styles["Heading2"], fontSize=10.5, textColor=NAVY, spaceBefore=10, spaceAfter=5)
    body_style = ParagraphStyle("CPBody", parent=styles["Normal"], fontSize=8.5, textColor=TEXT_DARK, leading=12)

    story: list[Any] = []
    banner = Table(
        [[Paragraph(f"SUPPLIER RECOVERY CLAIM DOSSIER — {finding.finding_code}", title_style)]],
        colWidths=[178 * mm],
    )
    banner.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), NAVY),
            ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ("TOPPADDING", (0, 0), (-1, -1), 9),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
        ])
    )
    story.append(banner)
    story.append(Spacer(1, 5 * mm))

    meta_tbl = Table(
        [
            ["Organization", org.name, "Company Code", finding.company_code],
            ["Supplier", f"{finding.supplier_name or ''} ({finding.supplier_id})", "Status", finding.finding_status],
            ["Category", finding.finding_type.replace("_", " "), "Currency", finding.currency],
            ["Potential Exposure", f"{finding.currency} {finding.potential_amount:,.2f}", "Recoverable", f"{finding.currency} {finding.recoverable_amount:,.2f}"],
        ],
        colWidths=[32 * mm, 66 * mm, 30 * mm, 50 * mm],
    )
    meta_tbl.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (0, -1), SLATE_LIGHT),
            ("BACKGROUND", (2, 0), (2, -1), SLATE_LIGHT),
            ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
            ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ])
    )
    story.append(meta_tbl)
    story.append(Spacer(1, 5 * mm))

    story.append(Paragraph("Audit Finding Summary & Detection Rule", h2_style))
    story.append(Paragraph(f"<b>Title:</b> {finding.title}", body_style))
    story.append(Spacer(1, 2 * mm))
    story.append(Paragraph(f"<b>Rule:</b> {finding.detection_rule} (Confidence: {finding.confidence_score}%)", body_style))
    story.append(Spacer(1, 2 * mm))
    story.append(Paragraph(finding.evidence_summary, body_style))
    story.append(Spacer(1, 5 * mm))

    story.append(Paragraph("Supporting SAP Source Document Evidence", h2_style))
    ev_rows = [["Document #", "SAP Table", "Type", "Source Row", "Description"]]
    for ev in finding.evidence_records:
        ev_rows.append([
            ev.document_number,
            ev.sap_source_table or "—",
            ev.evidence_type,
            str(ev.source_row_number or "—"),
            ev.description[:90],
        ])
    ev_tbl = Table(ev_rows, colWidths=[30 * mm, 24 * mm, 30 * mm, 18 * mm, 76 * mm])
    ev_tbl.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), NAVY),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 7.5),
            ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    story.append(ev_tbl)

    doc.build(story)
    return buf.getvalue()
