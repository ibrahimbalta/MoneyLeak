from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from decimal import Decimal
import hashlib
import re
from typing import Any, Optional
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.findings import DetectionRuleConfig

ALL_ENGINE_TYPES = [
    "DUPLICATE_PAYMENT",
    "PRICE_VARIANCE",
    "GR_IR_MISMATCH",
    "MISSING_CREDIT_NOTE",
    "MISSED_CASH_DISCOUNT",
]

DEFAULT_RULE_SPECS: list[dict[str, Any]] = [
    {
        "rule_code": "DUP-PAY-001",
        "engine_type": "DUPLICATE_PAYMENT",
        "name": "Duplicate Vendor Payments (Exact & Fuzzy Reference)",
        "description": "Detects duplicate payments with identical supplier, currency, and amount using exact or fuzzy invoice reference matching within the configured day window.",
        "is_enabled": True,
        "threshold_amount": Decimal("100.0000"),
        "tolerance_pct": Decimal("0.0000"),
        "lookback_days": 30,
        "params_json": {"max_edit_distance": 2},
    },
    {
        "rule_code": "PRC-VAR-001",
        "engine_type": "PRICE_VARIANCE",
        "name": "PO vs. Invoice Unit Price Variance",
        "description": "Flags supplier invoice line items billed above contracted PO net unit price beyond the allowed percentage tolerance and materiality threshold.",
        "is_enabled": True,
        "threshold_amount": Decimal("100.0000"),
        "tolerance_pct": Decimal("2.0000"),
        "lookback_days": 365,
        "params_json": {},
    },
    {
        "rule_code": "GRIR-001",
        "engine_type": "GR_IR_MISMATCH",
        "name": "GR/IR Quantity Over-Billing (Incl. 102 Reversals)",
        "description": "Compares net invoiced quantities against net goods receipts (101 receipts minus 102/122 reversals) per PO item.",
        "is_enabled": True,
        "threshold_amount": Decimal("100.0000"),
        "tolerance_pct": Decimal("0.0000"),
        "lookback_days": 365,
        "params_json": {},
    },
    {
        "rule_code": "MCN-001",
        "engine_type": "MISSING_CREDIT_NOTE",
        "name": "Uncredited Return-to-Vendor Deliveries",
        "description": "Detects vendor returns older than the configured aging window with no matching credit note.",
        "is_enabled": True,
        "threshold_amount": Decimal("100.0000"),
        "tolerance_pct": Decimal("0.0000"),
        "lookback_days": 30,
        "params_json": {},
    },
    {
        "rule_code": "MCD-001",
        "engine_type": "MISSED_CASH_DISCOUNT",
        "name": "Missed Early-Payment Cash Discounts (T052)",
        "description": "Identifies supplier invoices paid at full gross value after the eligible early-payment discount window defined in T052 payment terms.",
        "is_enabled": True,
        "threshold_amount": Decimal("50.0000"),
        "tolerance_pct": Decimal("0.0000"),
        "lookback_days": 365,
        "params_json": {},
    },
]


@dataclass
class DetectionScope:
    organization_id: uuid.UUID
    data_scope: str = "real"  # "real" | "demo" | "all"
    company_code: Optional[str] = None
    date_from: Optional[date] = None
    date_to: Optional[date] = None
    engines: list[str] = field(default_factory=lambda: list(ALL_ENGINE_TYPES))
    as_of_date: date = field(default_factory=lambda: datetime.now(timezone.utc).date())


@dataclass
class EvidenceCandidate:
    evidence_type: str
    document_number: str
    sap_source_table: str
    description: str
    evidence_payload: dict[str, Any]
    source_file_name: Optional[str] = None
    source_row_number: Optional[int] = None


@dataclass
class FindingCandidate:
    fingerprint: str
    finding_type: str
    severity: str
    title: str
    supplier_id: str
    supplier_name: Optional[str]
    company_code: str
    plant: Optional[str]
    currency: str
    potential_amount: Decimal
    recoverable_amount: Decimal
    confidence_score: Decimal
    detection_rule: str
    source_document_references: list[dict[str, Any]]
    evidence_summary: str
    evidence_records: list[EvidenceCandidate]
    is_demo: bool


def ensure_org_rule_configs(db: Session, organization_id: uuid.UUID) -> dict[str, DetectionRuleConfig]:
    existing = db.execute(
        select(DetectionRuleConfig).where(DetectionRuleConfig.organization_id == organization_id)
    ).scalars().all()
    by_engine = {r.engine_type: r for r in existing}
    created = False
    for spec in DEFAULT_RULE_SPECS:
        if spec["engine_type"] not in by_engine:
            cfg = DetectionRuleConfig(
                organization_id=organization_id,
                rule_code=spec["rule_code"],
                engine_type=spec["engine_type"],
                name=spec["name"],
                description=spec["description"],
                is_enabled=spec["is_enabled"],
                threshold_amount=spec["threshold_amount"],
                tolerance_pct=spec["tolerance_pct"],
                lookback_days=spec["lookback_days"],
                params_json=spec["params_json"],
            )
            db.add(cfg)
            by_engine[spec["engine_type"]] = cfg
            created = True
    if created:
        db.flush()
    return by_engine


def make_fingerprint(*parts: Any) -> str:
    raw = "|".join(str(p or "").strip().upper() for p in parts)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:48]


def normalize_invoice_ref(ref: str) -> str:
    s = re.sub(r"[^A-Z0-9]", "", (ref or "").upper())
    # Normalize common OCR confusions for fuzzy comparison
    return s.replace("O", "0").replace("I", "1").replace("L", "1")


def levenshtein_distance(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    if abs(len(a) - len(b)) > 4:
        return abs(len(a) - len(b))
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        curr = [i]
        for j, cb in enumerate(b, start=1):
            cost = 0 if ca == cb else 1
            curr.append(min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost))
        prev = curr
    return prev[-1]


def classify_severity(amount: Decimal) -> str:
    if amount >= Decimal("25000"):
        return "CRITICAL"
    if amount >= Decimal("5000"):
        return "HIGH"
    if amount >= Decimal("1000"):
        return "MEDIUM"
    return "LOW"
