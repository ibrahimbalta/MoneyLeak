from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal
import html as html_lib
import io
import math
from typing import Any
import uuid

from reportlab.graphics.charts.barcharts import HorizontalBarChart
from reportlab.graphics.shapes import Drawing, String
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

    # Vector Bar Chart of 5-Engine Leakage Exposure inside PDF
    if cat_agg:
        sorted_cats = sorted(cat_agg.items(), key=lambda kv: kv[1]["potential"], reverse=True)
        chart_vals = [float(v["potential"]) for _, v in sorted_cats]
        chart_labels = [type_labels.get(k, k)[:24] for k, _ in sorted_cats]
        max_val = max(chart_vals) if chart_vals else 1.0
        if max_val > 0:
            drawing = Drawing(178 * mm, 52 * mm)
            bc = HorizontalBarChart()
            bc.x = 46 * mm
            bc.y = 6 * mm
            bc.height = 40 * mm
            bc.width = 122 * mm
            bc.data = [chart_vals]
            bc.categoryAxis.categoryNames = chart_labels
            bc.categoryAxis.labels.fontName = "Helvetica"
            bc.categoryAxis.labels.fontSize = 7.5
            bc.valueAxis.valueMin = 0
            bc.valueAxis.valueMax = max_val * 1.15
            bc.valueAxis.labels.fontName = "Helvetica"
            bc.valueAxis.labels.fontSize = 7
            bc.bars[0].fillColor = NAVY
            bc.bars[0].strokeColor = NAVY
            bc.barLabels.nudge = 4
            bc.barLabelFormat = "%.0f"
            bc.barLabels.fontName = "Helvetica-Bold"
            bc.barLabels.fontSize = 7
            bc.barLabels.fillColor = TEXT_DARK
            drawing.add(
                String(
                    0,
                    48 * mm,
                    "Grafik: Tespit Motoru Bazinda Potansiyel Kacak" if is_tr else "Chart: Potential Leakage Exposure by Detection Engine",
                    fontName="Helvetica-Bold",
                    fontSize=8.5,
                    fillColor=NAVY,
                )
            )
            drawing.add(bc)
            story.append(drawing)
            story.append(Spacer(1, 3 * mm))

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


def generate_executive_audit_html(
    db: Session,
    *,
    org: Organization,
    target_currency: str,
    data_scope: str = "all",
    lang: str = "tr",
) -> str:
    """Generate a self-contained, interactive, boardroom-ready HTML5 Executive Audit Dossier with SVG charts."""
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
    top_findings = sorted(all_findings, key=lambda x: x.potential_amount, reverse=True)[:50]

    type_labels = {
        "DUPLICATE_PAYMENT": "Çift Ödemeler" if is_tr else "Duplicate Payments",
        "PRICE_VARIANCE": "Fiyat Sapmaları" if is_tr else "Price Variance",
        "GR_IR_MISMATCH": "GR/IR Uyumsuzluğu" if is_tr else "GR/IR Mismatch",
        "MISSING_CREDIT_NOTE": "Eksik Alacak Dekontları" if is_tr else "Missing Credit Notes",
        "MISSED_CASH_DISCOUNT": "Kaçırılan Erken Ödeme İskontosu" if is_tr else "Missed Cash Discounts",
    }
    sev_labels = {
        "CRITICAL": "Kritik" if is_tr else "Critical",
        "HIGH": "Yüksek" if is_tr else "High",
        "MEDIUM": "Orta" if is_tr else "Medium",
        "LOW": "Düşük" if is_tr else "Low",
    }
    sev_colors = {
        "CRITICAL": "#DC2626",
        "HIGH": "#D97706",
        "MEDIUM": "#0284C7",
        "LOW": "#64748B",
    }
    status_labels = {
        "POTENTIAL": "Potansiyel" if is_tr else "Potential",
        "UNDER_REVIEW": "İncelemede" if is_tr else "Under Review",
        "VALIDATED": "Doğrulandı" if is_tr else "Validated",
        "RECOVERY_REQUESTED": "Tahsilat Talep Edildi" if is_tr else "Recovery Requested",
        "RECOVERED": "Tahsil Edildi" if is_tr else "Recovered",
        "REJECTED": "Reddedildi" if is_tr else "Rejected",
        "CLOSED": "Kapatıldı" if is_tr else "Closed",
    }

    cat_agg: dict[str, dict[str, Any]] = defaultdict(lambda: {"count": 0, "potential": Decimal("0.00"), "currency": summary["target_currency"]})
    sup_agg: dict[str, dict[str, Any]] = defaultdict(lambda: {"name": "", "count": 0, "potential": Decimal("0.00"), "currency": summary["target_currency"]})
    sev_counts: dict[str, int] = defaultdict(int)

    for f in all_findings:
        cat_agg[f.finding_type]["count"] += 1
        cat_agg[f.finding_type]["potential"] += f.potential_amount
        cat_agg[f.finding_type]["currency"] = f.currency
        sup_agg[f.supplier_id]["name"] = f.supplier_name or f.supplier_id
        sup_agg[f.supplier_id]["count"] += 1
        sup_agg[f.supplier_id]["potential"] += f.potential_amount
        sup_agg[f.supplier_id]["currency"] = f.currency
        sev_counts[f.severity] += 1

    sorted_cats = sorted(cat_agg.items(), key=lambda kv: kv[1]["potential"], reverse=True)
    top_suppliers = sorted(sup_agg.items(), key=lambda kv: kv[1]["potential"], reverse=True)[:10]

    # Build SVG 1: 5-Engine Horizontal Bar Chart
    max_cat = max((float(v["potential"]) for _, v in sorted_cats), default=1.0) or 1.0
    cat_bars_svg = []
    for idx, (k, v) in enumerate(sorted_cats):
        y = 14 + idx * 42
        val_f = float(v["potential"])
        pct_w = max(4.0, (val_f / max_cat) * 320.0)
        label = html_lib.escape(type_labels.get(k, k))
        val_txt = html_lib.escape(f"{v['currency']} {v['potential']:,.2f} ({v['count']})")
        cat_bars_svg.append(
            f'<text x="0" y="{y + 14}" fill="#0F172A" font-size="12" font-weight="600">{label}</text>'
            f'<rect x="210" y="{y}" width="320" height="22" rx="4" fill="#F1F5F9" />'
            f'<rect x="210" y="{y}" width="{pct_w:.1f}" height="22" rx="4" fill="#0B192C" />'
            f'<text x="540" y="{y + 15}" fill="#334155" font-size="11.5" font-weight="600">{val_txt}</text>'
        )
    svg_cat_h = max(80, 24 + len(sorted_cats) * 42)
    svg_engines = f'<svg viewBox="0 0 700 {svg_cat_h}" width="100%" xmlns="http://www.w3.org/2000/svg">{"".join(cat_bars_svg)}</svg>'

    # Build SVG 2: Severity Donut Chart
    total_sev = sum(sev_counts.values()) or 1
    circumference = 2 * math.pi * 54
    offset = 0.0
    donut_arcs = []
    donut_legend = []
    for s_key in ("CRITICAL", "HIGH", "MEDIUM", "LOW"):
        cnt = sev_counts.get(s_key, 0)
        if cnt <= 0:
            continue
        seg = (cnt / total_sev) * circumference
        color = sev_colors[s_key]
        donut_arcs.append(
            f'<circle cx="72" cy="72" r="54" fill="none" stroke="{color}" stroke-width="20" '
            f'stroke-dasharray="{seg:.2f} {circumference:.2f}" stroke-dashoffset="-{offset:.2f}" '
            f'transform="rotate(-90 72 72)" />'
        )
        offset += seg
        pct = (cnt / total_sev) * 100
        donut_legend.append(
            f'<div class="legend-row"><span class="dot" style="background:{color}"></span>'
            f'<span class="legend-label">{html_lib.escape(sev_labels[s_key])}</span>'
            f'<span class="legend-val">{cnt:,} ({pct:.1f}%)</span></div>'
        )
    svg_donut = (
        f'<svg viewBox="0 0 144 144" width="144" height="144" xmlns="http://www.w3.org/2000/svg">'
        f'<circle cx="72" cy="72" r="54" fill="none" stroke="#E2E8F0" stroke-width="20" />'
        f'{"".join(donut_arcs)}'
        f'<text x="72" y="68" text-anchor="middle" font-size="18" font-weight="700" fill="#0B192C">{len(all_findings):,}</text>'
        f'<text x="72" y="85" text-anchor="middle" font-size="10" fill="#64748B">{"Bulgu" if is_tr else "Findings"}</text>'
        f'</svg>'
    )

    # Build SVG 3: Top 10 Suppliers Bar Chart
    max_sup = max((float(sv["potential"]) for _, sv in top_suppliers), default=1.0) or 1.0
    sup_bars_svg = []
    for idx, (sid, sv) in enumerate(top_suppliers):
        y = 12 + idx * 34
        val_f = float(sv["potential"])
        pct_w = max(4.0, (val_f / max_sup) * 320.0)
        sname = html_lib.escape((sv["name"] or sid)[:26])
        val_txt = html_lib.escape(f"{sv['currency']} {sv['potential']:,.2f} ({sv['count']})")
        sup_bars_svg.append(
            f'<text x="0" y="{y + 13}" fill="#0F172A" font-size="11.5" font-weight="600">{sname}</text>'
            f'<rect x="210" y="{y}" width="320" height="18" rx="4" fill="#F1F5F9" />'
            f'<rect x="210" y="{y}" width="{pct_w:.1f}" height="18" rx="4" fill="#059669" />'
            f'<text x="540" y="{y + 13}" fill="#334155" font-size="11" font-weight="600">{val_txt}</text>'
        )
    svg_sup_h = max(80, 20 + len(top_suppliers) * 34)
    svg_suppliers = f'<svg viewBox="0 0 700 {svg_sup_h}" width="100%" xmlns="http://www.w3.org/2000/svg">{"".join(sup_bars_svg)}</svg>'

    # Top 50 Findings HTML Table Rows
    finding_rows_html = []
    for f in top_findings:
        sev_col = sev_colors.get(f.severity, "#64748B")
        finding_rows_html.append(
            f'<tr data-type="{html_lib.escape(f.finding_type)}">'
            f'<td class="mono bold">{html_lib.escape(f.finding_code)}</td>'
            f'<td><div class="bold">{html_lib.escape(f.title)}</div>'
            f'<div class="muted">{html_lib.escape(f.supplier_name or f.supplier_id)} • CC {html_lib.escape(f.company_code)}</div></td>'
            f'<td><span class="pill">{html_lib.escape(type_labels.get(f.finding_type, f.finding_type))}</span></td>'
            f'<td><span class="sev-pill" style="color:{sev_col};border-color:{sev_col}33;background:{sev_col}14">{html_lib.escape(sev_labels.get(f.severity, f.severity))}</span></td>'
            f'<td>{html_lib.escape(status_labels.get(f.finding_status, f.finding_status))}</td>'
            f'<td class="right mono bold">{html_lib.escape(f.currency)} {f.potential_amount:,.2f}</td>'
            f'<td class="right mono emerald">{html_lib.escape(f.currency)} {f.recovered_amount:,.2f}</td>'
            f'</tr>'
        )

    c = summary["consolidated"]
    curr = html_lib.escape(summary["target_currency"])
    org_name = html_lib.escape(org.name)
    gen_ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    page_title = f"MoneyLeak Hunter — {'CFO Yönetici Denetim Raporu' if is_tr else 'CFO Executive Audit Report'} ({org_name})"

    engine_filter_opts = "".join(
        f'<option value="{k}">{html_lib.escape(v)}</option>' for k, v in type_labels.items()
    )

    return f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{page_title}</title>
  <style>
    :root {{ --navy:#071324; --emerald:#059669; --slate:#475569; --border:#E2E8F0; --bg:#F8FAFC; }}
    * {{ box-sizing:border-box; }}
    body {{ margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Inter,sans-serif; background:var(--bg); color:#0F172A; line-height:1.45; }}
    .wrap {{ max-width:1160px; margin:0 auto; padding:28px 20px 56px; }}
    .banner {{ background:var(--navy); color:#fff; border-radius:14px; padding:26px 28px; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:16px; }}
    .brand {{ display:flex; align-items:center; gap:12px; }}
    .logo {{ width:40px; height:40px; border-radius:9px; background:#0F2442; border:1px solid rgba(52,211,153,.35); color:#34D399; font-weight:800; display:flex; align-items:center; justify-content:center; font-size:14px; }}
    .banner h1 {{ margin:0; font-size:21px; letter-spacing:-.02em; }}
    .banner p {{ margin:4px 0 0; font-size:12px; color:#94A3B8; }}
    .meta {{ text-align:right; font-size:12px; color:#CBD5E1; }}
    .print-btn {{ margin-top:8px; background:#059669; color:#fff; border:none; border-radius:7px; padding:8px 14px; font-size:12px; font-weight:600; cursor:pointer; }}
    .print-btn:hover {{ background:#047857; }}
    .kpis {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:14px; margin-top:20px; }}
    .kpi {{ background:#fff; border:1px solid var(--border); border-radius:12px; padding:18px 20px; }}
    .kpi.emerald-card {{ border-color:#A7F3D0; background:#ECFDF5; }}
    .kpi-label {{ font-size:11.5px; font-weight:600; color:var(--slate); text-transform:uppercase; letter-spacing:.03em; }}
    .kpi-val {{ font-size:24px; font-weight:800; margin-top:6px; font-variant-numeric:tabular-nums; color:#071324; }}
    .kpi.emerald-card .kpi-val {{ color:#047857; }}
    .grid-2 {{ display:grid; grid-template-columns:2fr 1fr; gap:16px; margin-top:18px; }}
    @media (max-width:860px) {{ .grid-2 {{ grid-template-columns:1fr; }} .meta {{ text-align:left; }} }}
    .card {{ background:#fff; border:1px solid var(--border); border-radius:12px; padding:20px; margin-top:18px; }}
    .grid-2 .card {{ margin-top:0; }}
    .card h2 {{ margin:0 0 14px; font-size:15px; color:var(--navy); }}
    .donut-wrap {{ display:flex; align-items:center; gap:20px; flex-wrap:wrap; }}
    .legend {{ flex:1; min-width:140px; display:flex; flex-direction:column; gap:8px; }}
    .legend-row {{ display:flex; align-items:center; justify-content:space-between; font-size:12px; }}
    .dot {{ width:10px; height:10px; border-radius:50%; margin-right:8px; display:inline-block; }}
    .legend-label {{ flex:1; font-weight:600; color:#334155; }}
    .legend-val {{ font-family:ui-monospace,SFMono-Regular,Menlo,monospace; color:#0F172A; font-weight:600; }}
    .toolbar {{ display:flex; flex-wrap:wrap; gap:10px; margin-bottom:14px; }}
    .toolbar input, .toolbar select {{ height:34px; border:1px solid #CBD5E1; border-radius:7px; padding:0 12px; font-size:12px; background:#fff; }}
    .toolbar input {{ flex:1; min-width:220px; }}
    table {{ width:100%; border-collapse:collapse; font-size:12px; }}
    th {{ text-align:left; background:#F8FAFC; color:#475569; font-weight:700; padding:10px 12px; border-bottom:1px solid var(--border); }}
    td {{ padding:10px 12px; border-bottom:1px solid #F1F5F9; vertical-align:middle; }}
    tr:hover td {{ background:#F8FAFC; }}
    .right {{ text-align:right; }}
    .mono {{ font-family:ui-monospace,SFMono-Regular,Menlo,monospace; }}
    .bold {{ font-weight:700; color:#0F172A; }}
    .muted {{ font-size:11px; color:#64748B; margin-top:2px; }}
    .emerald {{ color:#047857; font-weight:700; }}
    .pill {{ display:inline-block; background:#F1F5F9; color:#334155; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; }}
    .sev-pill {{ display:inline-block; border:1px solid; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; }}
    .footer {{ margin-top:24px; text-align:center; font-size:11px; color:#64748B; }}
    @media print {{ .no-print {{ display:none !important; }} body {{ background:#fff; }} .wrap {{ padding:0; }} }}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="banner">
      <div class="brand">
        <div class="logo">ML</div>
        <div>
          <h1>{"MONEYLEAK HUNTER — CFO YÖNETİCİ DENETİM RAPORU" if is_tr else "MONEYLEAK HUNTER — CFO EXECUTIVE AUDIT REPORT"}</h1>
          <p>{org_name} • {"Kapsam" if is_tr else "Scope"}: {html_lib.escape(data_scope.upper())} • {"Para Birimi" if is_tr else "Currency"}: {curr}</p>
        </div>
      </div>
      <div class="meta">
        <div>{"Oluşturulma" if is_tr else "Generated"}: {gen_ts}</div>
        <div>{"Toplam Bulgu" if is_tr else "Total Findings"}: <strong>{len(all_findings):,}</strong></div>
        <button class="print-btn no-print" onclick="window.print()">{"Yazdır / PDF Olarak Kaydet" if is_tr else "Print / Save as PDF"}</button>
      </div>
    </div>

    <div class="kpis">
      <div class="kpi">
        <div class="kpi-label">{"Potansiyel Kaçak" if is_tr else "Potential Leakage"}</div>
        <div class="kpi-val">{curr} {Decimal(c['potential']):,.2f}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">{"Doğrulanmış Kaçak" if is_tr else "Validated Leakage"}</div>
        <div class="kpi-val">{curr} {Decimal(c['validated']):,.2f}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">{"Geri Kazanılabilir Tutar" if is_tr else "Recoverable Amount"}</div>
        <div class="kpi-val">{curr} {Decimal(c['recoverable']):,.2f}</div>
      </div>
      <div class="kpi emerald-card">
        <div class="kpi-label">{"Tahsil Edilen Tutar" if is_tr else "Recovered Amount"}</div>
        <div class="kpi-val">{curr} {Decimal(c['recovered']):,.2f}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2>{"1. Tespit Motoru Bazında Kaçak Dağılımı" if is_tr else "1. Leakage Exposure by Detection Engine"}</h2>
        {svg_engines}
      </div>
      <div class="card">
        <h2>{"2. Önem Derecesi Dağılımı" if is_tr else "2. Severity Distribution"}</h2>
        <div class="donut-wrap">
          {svg_donut}
          <div class="legend">{"".join(donut_legend)}</div>
        </div>
      </div>
    </div>

    <div class="card">
      <h2>{"3. En Yüksek Riskli İlk 10 Tedarikçi" if is_tr else "3. Top 10 Suppliers by Financial Exposure"}</h2>
      {svg_suppliers}
    </div>

    <div class="card">
      <h2>{"4. En Yüksek Tutarlı İlk 50 Finansal Kaçak Bulgusu" if is_tr else "4. Top 50 Highest-Value Financial Leakage Findings"}</h2>
      <div class="toolbar no-print">
        <input id="q" type="text" placeholder="{"Bulgu kodu, tedarikçi veya başlık ara…" if is_tr else "Search finding code, supplier, or title…"}" oninput="filterRows()" />
        <select id="cat" onchange="filterRows()">
          <option value="">{"Tüm Motorlar" if is_tr else "All Engines"}</option>
          {engine_filter_opts}
        </select>
      </div>
      <div style="overflow-x:auto">
        <table id="findingsTable">
          <thead>
            <tr>
              <th>{"Kod" if is_tr else "Code"}</th>
              <th>{"Özet & Tedarikçi" if is_tr else "Summary & Supplier"}</th>
              <th>{"Motor" if is_tr else "Engine"}</th>
              <th>{"Önem" if is_tr else "Severity"}</th>
              <th>{"Durum" if is_tr else "Status"}</th>
              <th class="right">{"Potansiyel" if is_tr else "Potential"}</th>
              <th class="right">{"Tahsil" if is_tr else "Recovered"}</th>
            </tr>
          </thead>
          <tbody>
            {"".join(finding_rows_html)}
          </tbody>
        </table>
      </div>
    </div>

    <div class="footer">
      MoneyLeak Hunter — {"ERP'nizin kaçırdığı parayı bulun." if is_tr else "Find the money your ERP missed."} • DECIMAL(18,4) • {"Salt Okunur SAP Denetim Mimarisi" if is_tr else "Read-Only SAP Audit Architecture"}
    </div>
  </div>
  <script>
    function filterRows() {{
      var q = (document.getElementById('q').value || '').toLowerCase();
      var cat = document.getElementById('cat').value || '';
      var rows = document.querySelectorAll('#findingsTable tbody tr');
      rows.forEach(function(tr) {{
        var txt = tr.innerText.toLowerCase();
        var t = tr.getAttribute('data-type') || '';
        var ok = (!q || txt.indexOf(q) !== -1) && (!cat || t === cat);
        tr.style.display = ok ? '' : 'none';
      }});
    }}
  </script>
</body>
</html>
"""
