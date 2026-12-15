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


def generate_executive_audit_pdf(
    db: Session,
    *,
    org: Organization,
    target_currency: str,
    data_scope: str = "all",
) -> bytes:
    summary = compute_consolidated_summary(
        db,
        organization_id=org.id,
        target_currency=target_currency,
        data_scope=data_scope,
    )

    stmt = (
        select(Finding)
        .where(Finding.organization_id == org.id)
        .order_by(desc(Finding.potential_amount))
        .limit(20)
    )
    if data_scope == "real":
        stmt = stmt.where(Finding.is_demo.is_(False))
    elif data_scope == "demo":
        stmt = stmt.where(Finding.is_demo.is_(True))
    top_findings = db.execute(stmt).scalars().all()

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
    title_style = ParagraphStyle("MLHTitle", parent=styles["Heading1"], fontSize=16, textColor=colors.white, leading=20)
    sub_style = ParagraphStyle("MLHSub", parent=styles["Normal"], fontSize=8.5, textColor=colors.HexColor("#CBD5E1"))
    h2_style = ParagraphStyle("MLHH2", parent=styles["Heading2"], fontSize=11, textColor=NAVY, spaceBefore=10, spaceAfter=6)
    body_style = ParagraphStyle("MLHBody", parent=styles["Normal"], fontSize=8.5, textColor=TEXT_DARK, leading=12)

    story: list[Any] = []

    # Navy Header Banner
    banner = Table(
        [
            [
                Paragraph("MONEYLEAK HUNTER — CFO EXECUTIVE AUDIT REPORT", title_style),
                Paragraph(
                    f"<b>{org.name}</b><br/>Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}<br/>Scope: {data_scope.upper()} | Currency: {summary['target_currency']}",
                    sub_style,
                ),
            ]
        ],
        colWidths=[112 * mm, 66 * mm],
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
    story.append(Spacer(1, 6 * mm))

    if summary["has_demo_data"]:
        story.append(
            Paragraph(
                "<b>NOTICE:</b> This report includes clearly tagged DEMO DATA baseline records. Filter to REAL scope for production-only customer figures.",
                body_style,
            )
        )
        story.append(Spacer(1, 4 * mm))

    # Consolidated KPIs
    story.append(Paragraph(f"1. FX-Consolidated Executive Exposure ({summary['target_currency']})", h2_style))
    c = summary["consolidated"]
    kpi_tbl = Table(
        [
            ["Potential Leakage", "Validated Leakage", "Recoverable Amount", "Recovered Amount"],
            [
                f"{summary['target_currency']} {c['potential']}",
                f"{summary['target_currency']} {c['validated']}",
                f"{summary['target_currency']} {c['recoverable']}",
                f"{summary['target_currency']} {c['recovered']}",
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
            ("FONTSIZE", (0, 1), (-1, 1), 11),
            ("TEXTCOLOR", (3, 1), (3, 1), EMERALD),
            ("GRID", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ])
    )
    story.append(kpi_tbl)
    story.append(Spacer(1, 5 * mm))

    # Audited FX Rates Applied
    story.append(Paragraph("2. Audited FX Rates Applied", h2_style))
    fx_rows = [["From", "To", "Rate", "Effective Date", "Source"]]
    for r in summary["rates_applied"]:
        fx_rows.append([r["from_currency"], r["to_currency"], r["rate"], r["effective_date"], r["source"]])
    fx_tbl = Table(fx_rows, colWidths=[22 * mm, 22 * mm, 30 * mm, 32 * mm, 72 * mm])
    fx_tbl.setStyle(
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
    story.append(fx_tbl)
    story.append(Spacer(1, 5 * mm))

    # Top Findings Table
    story.append(Paragraph("3. Top Financial Leakage Findings (Original Transaction Currency)", h2_style))
    f_rows = [["Code", "Type", "Supplier", "Status", "Potential", "Recovered"]]
    for f in top_findings:
        f_rows.append([
            f.finding_code,
            f.finding_type.replace("_", " "),
            (f.supplier_name or f.supplier_id)[:28],
            f.finding_status,
            f"{f.currency} {f.potential_amount:,.2f}",
            f"{f.currency} {f.recovered_amount:,.2f}",
        ])
    f_tbl = Table(f_rows, colWidths=[26 * mm, 33 * mm, 46 * mm, 25 * mm, 24 * mm, 24 * mm])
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
