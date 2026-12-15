import csv
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import io
import json
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, desc, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.adapters.sap_adapters import get_sap_adapters_summary
from app.core.database import get_db
from app.core.deps import AuthContext, get_client_ip, require_permission
from app.core.security import hash_password
from app.engines.base import ensure_org_rule_configs
from app.models.auth import (
    Organization,
    OrganizationMembership,
    Permission,
    Role,
    RolePermission,
    User,
)
from app.models.findings import (
    AuditLog,
    DataRetentionPolicy,
    DetectionRuleConfig,
    SapIngestionProfile,
    SsoConfiguration,
)
from app.models.imports import ImportBatch, SourceRecord
from app.services.dropzone_service import resolve_tenant_dropzone_dir, scan_dropzone_profile
from app.services.import_catalog import IMPORT_CATEGORIES
from app.models.master_data import CompanyCode, Plant
from app.services.audit_service import log_audit_event

router = APIRouter(prefix="/api/v1/admin", tags=["Administration"])


class OrgUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    industry: Optional[str] = None
    sap_system_type: Optional[str] = None
    default_currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    country: Optional[str] = Field(default=None, min_length=2, max_length=2)


class CompanyCodeCreate(BaseModel):
    code: str = Field(min_length=1, max_length=20)
    name: str = Field(min_length=2, max_length=200)
    country: str = Field(min_length=2, max_length=2)
    currency: str = Field(min_length=3, max_length=3)
    sap_system: str = "SAP_S4HANA"


class UserCreateRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=200)
    title: Optional[str] = None
    password: str = Field(min_length=10, max_length=200)
    role_code: str


class RoleUpdateRequest(BaseModel):
    role_code: str


@router.get("/organization")
def get_organization(ctx: AuthContext = Depends(require_permission("dashboard:view"))):
    o = ctx.organization
    return {
        "id": str(o.id),
        "name": o.name,
        "slug": o.slug,
        "industry": o.industry,
        "sap_system_type": o.sap_system_type,
        "default_currency": o.default_currency,
        "country": o.country,
        "demo_mode_enabled": o.demo_mode_enabled,
        "created_at": o.created_at.isoformat(),
    }


@router.patch("/organization")
def update_organization(
    payload: OrgUpdateRequest,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    org = db.get(Organization, ctx.organization_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")
    if payload.name:
        org.name = payload.name
    if payload.industry:
        org.industry = payload.industry
    if payload.sap_system_type:
        org.sap_system_type = payload.sap_system_type
    if payload.default_currency:
        org.default_currency = payload.default_currency.upper()
    if payload.country:
        org.country = payload.country.upper()

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="ORGANIZATION_UPDATED",
        resource_type="organization",
        resource_id=str(org.id),
        ip_address=get_client_ip(request),
    )
    db.commit()
    return {"id": str(org.id), "name": org.name, "default_currency": org.default_currency}


@router.get("/company-codes")
def list_company_codes(
    ctx: AuthContext = Depends(require_permission("dashboard:view")),
    db: Session = Depends(get_db),
):
    codes = db.execute(
        select(CompanyCode)
        .options(joinedload(CompanyCode.plants))
        .where(CompanyCode.organization_id == ctx.organization_id)
        .order_by(CompanyCode.code)
    ).unique().scalars().all()
    return {
        "items": [
            {
                "id": str(c.id),
                "code": c.code,
                "name": c.name,
                "country": c.country,
                "currency": c.currency,
                "sap_system": c.sap_system,
                "is_active": c.is_active,
                "is_demo": c.is_demo,
                "plants": [
                    {"id": str(p.id), "code": p.code, "name": p.name, "city": p.city, "country": p.country}
                    for p in c.plants
                ],
            }
            for c in codes
        ]
    }


@router.post("/company-codes")
def create_company_code(
    payload: CompanyCodeCreate,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    existing = db.execute(
        select(CompanyCode).where(
            CompanyCode.organization_id == ctx.organization_id,
            CompanyCode.code == payload.code.strip(),
        )
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="Company code already exists.")

    cc = CompanyCode(
        organization_id=ctx.organization_id,
        code=payload.code.strip(),
        name=payload.name.strip(),
        country=payload.country.upper(),
        currency=payload.currency.upper(),
        sap_system=payload.sap_system,
        is_demo=False,
    )
    db.add(cc)
    db.flush()
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="COMPANY_CODE_CREATED",
        resource_type="company_code",
        resource_id=str(cc.id),
        ip_address=get_client_ip(request),
        metadata={"code": cc.code},
    )
    db.commit()
    return {"id": str(cc.id), "code": cc.code, "name": cc.name}


@router.get("/users")
def list_users(
    ctx: AuthContext = Depends(require_permission("admin:users")),
    db: Session = Depends(get_db),
):
    memberships = db.execute(
        select(OrganizationMembership)
        .options(joinedload(OrganizationMembership.user), joinedload(OrganizationMembership.role))
        .where(OrganizationMembership.organization_id == ctx.organization_id)
        .order_by(OrganizationMembership.created_at)
    ).unique().scalars().all()
    return {
        "items": [
            {
                "membership_id": str(m.id),
                "user_id": str(m.user.id),
                "email": m.user.email,
                "full_name": m.user.full_name,
                "title": m.user.title,
                "role_code": m.role.code,
                "role_name": m.role.name,
                "is_active": m.is_active and m.user.is_active,
                "last_login_at": m.user.last_login_at.isoformat() if m.user.last_login_at else None,
            }
            for m in memberships
        ]
    }


@router.post("/users")
def create_user(
    payload: UserCreateRequest,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:users")),
    db: Session = Depends(get_db),
):
    role = db.execute(select(Role).where(Role.code == payload.role_code)).scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=400, detail="Invalid role code.")

    user = db.execute(select(User).where(User.email == payload.email.lower())).scalar_one_or_none()
    if not user:
        user = User(
            email=payload.email.lower(),
            full_name=payload.full_name.strip(),
            title=payload.title,
            password_hash=hash_password(payload.password),
            is_active=True,
        )
        db.add(user)
        db.flush()

    existing_mem = db.execute(
        select(OrganizationMembership).where(
            OrganizationMembership.organization_id == ctx.organization_id,
            OrganizationMembership.user_id == user.id,
        )
    ).scalar_one_or_none()
    if existing_mem:
        raise HTTPException(status_code=409, detail="User is already a member of this organization.")

    mem = OrganizationMembership(
        organization_id=ctx.organization_id,
        user_id=user.id,
        role_id=role.id,
        is_active=True,
    )
    db.add(mem)
    db.flush()
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="USER_CREATED",
        resource_type="user",
        resource_id=str(user.id),
        ip_address=get_client_ip(request),
        metadata={"email": user.email, "role": role.code},
    )
    db.commit()
    return {"user_id": str(user.id), "email": user.email, "role_code": role.code}


@router.patch("/users/{membership_id}/role")
def update_user_role(
    membership_id: uuid.UUID,
    payload: RoleUpdateRequest,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:users")),
    db: Session = Depends(get_db),
):
    mem = db.execute(
        select(OrganizationMembership).where(
            OrganizationMembership.id == membership_id,
            OrganizationMembership.organization_id == ctx.organization_id,
        )
    ).scalar_one_or_none()
    if not mem:
        raise HTTPException(status_code=404, detail="Membership not found.")

    role = db.execute(select(Role).where(Role.code == payload.role_code)).scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=400, detail="Invalid role code.")

    mem.role_id = role.id
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="USER_ROLE_UPDATED",
        resource_type="organization_membership",
        resource_id=str(mem.id),
        ip_address=get_client_ip(request),
        metadata={"new_role": role.code},
    )
    db.commit()
    return {"membership_id": str(mem.id), "role_code": role.code}


@router.get("/roles")
def list_roles(
    ctx: AuthContext = Depends(require_permission("dashboard:view")),
    db: Session = Depends(get_db),
):
    roles = db.execute(
        select(Role)
        .options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
        .order_by(Role.name)
    ).unique().scalars().all()
    return {
        "items": [
            {
                "id": str(r.id),
                "code": r.code,
                "name": r.name,
                "description": r.description,
                "permissions": sorted([rp.permission.code for rp in r.role_permissions if rp.permission]),
            }
            for r in roles
        ]
    }


@router.get("/audit-logs")
def list_audit_logs(
    action: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    ctx: AuthContext = Depends(require_permission("admin:audit_logs")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(AuditLog)
        .where(AuditLog.organization_id == ctx.organization_id)
        .order_by(desc(AuditLog.created_at))
        .limit(limit)
    )
    if action:
        stmt = stmt.where(AuditLog.action == action)
    logs = db.execute(stmt).scalars().all()
    user_ids = {l.user_id for l in logs if l.user_id}
    users_by_id = {}
    if user_ids:
        for u in db.execute(select(User).where(User.id.in_(user_ids))).scalars().all():
            users_by_id[u.id] = {"email": u.email, "full_name": u.full_name}

    return {
        "items": [
            {
                "id": str(l.id),
                "action": l.action,
                "resource_type": l.resource_type,
                "resource_id": l.resource_id,
                "user": users_by_id.get(l.user_id) if l.user_id else None,
                "ip_address": l.ip_address,
                "metadata": l.metadata_json,
                "created_at": l.created_at.isoformat(),
            }
            for l in logs
        ],
        "total": len(logs),
    }


@router.get("/sap-adapters")
def get_sap_adapters(ctx: AuthContext = Depends(require_permission("dashboard:view"))):
    return get_sap_adapters_summary()


class RuleConfigUpdateRequest(BaseModel):
    is_enabled: Optional[bool] = None
    threshold_amount: Optional[Decimal] = Field(default=None, ge=Decimal("0"))
    tolerance_pct: Optional[Decimal] = Field(default=None, ge=Decimal("0"), le=Decimal("100"))
    lookback_days: Optional[int] = Field(default=None, ge=1, le=3650)


@router.get("/rules")
def list_detection_rules(
    ctx: AuthContext = Depends(require_permission("findings:view")),
    db: Session = Depends(get_db),
):
    configs = ensure_org_rule_configs(db, ctx.organization_id)
    db.commit()
    ordered = sorted(configs.values(), key=lambda r: r.rule_code)
    return {
        "items": [
            {
                "id": str(r.id),
                "rule_code": r.rule_code,
                "engine_type": r.engine_type,
                "name": r.name,
                "description": r.description,
                "is_enabled": r.is_enabled,
                "threshold_amount": str(r.threshold_amount.quantize(Decimal("0.01"))),
                "tolerance_pct": str(r.tolerance_pct.quantize(Decimal("0.01"))),
                "lookback_days": r.lookback_days,
                "params_json": r.params_json or {},
            }
            for r in ordered
        ]
    }


@router.put("/rules/{rule_code}")
def update_detection_rule(
    rule_code: str,
    payload: RuleConfigUpdateRequest,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    ensure_org_rule_configs(db, ctx.organization_id)
    rule = db.execute(
        select(DetectionRuleConfig).where(
            DetectionRuleConfig.organization_id == ctx.organization_id,
            DetectionRuleConfig.rule_code == rule_code,
        )
    ).scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Detection rule not found.")

    if payload.is_enabled is not None:
        rule.is_enabled = payload.is_enabled
    if payload.threshold_amount is not None:
        rule.threshold_amount = payload.threshold_amount
    if payload.tolerance_pct is not None:
        rule.tolerance_pct = payload.tolerance_pct
    if payload.lookback_days is not None:
        rule.lookback_days = payload.lookback_days

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="DETECTION_RULE_UPDATED",
        resource_type="detection_rule_config",
        resource_id=str(rule.id),
        ip_address=get_client_ip(request),
        metadata={
            "rule_code": rule.rule_code,
            "is_enabled": rule.is_enabled,
            "threshold_amount": str(rule.threshold_amount),
            "tolerance_pct": str(rule.tolerance_pct),
            "lookback_days": rule.lookback_days,
        },
    )
    db.commit()
    return {
        "rule_code": rule.rule_code,
        "is_enabled": rule.is_enabled,
        "threshold_amount": str(rule.threshold_amount.quantize(Decimal("0.01"))),
        "tolerance_pct": str(rule.tolerance_pct.quantize(Decimal("0.01"))),
        "lookback_days": rule.lookback_days,
    }


@router.get("/audit-logs/export")
def export_audit_logs(
    request: Request,
    export_format: str = Query("csv", alias="format", pattern="^(csv|json)$"),
    action: Optional[str] = Query(None),
    ctx: AuthContext = Depends(require_permission("admin:audit_logs")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(AuditLog)
        .where(AuditLog.organization_id == ctx.organization_id)
        .order_by(desc(AuditLog.created_at))
        .limit(5000)
    )
    if action:
        stmt = stmt.where(AuditLog.action == action)
    logs = db.execute(stmt).scalars().all()

    user_ids = {l.user_id for l in logs if l.user_id}
    users_by_id = {}
    if user_ids:
        for u in db.execute(select(User).where(User.id.in_(user_ids))).scalars().all():
            users_by_id[u.id] = u.email

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="AUDIT_LOGS_EXPORTED",
        resource_type="audit_log",
        ip_address=get_client_ip(request),
        metadata={"format": export_format, "count": len(logs)},
    )
    db.commit()

    if export_format == "json":
        payload = [
            {
                "id": str(l.id),
                "timestamp": l.created_at.isoformat(),
                "organization_id": str(l.organization_id),
                "actor_email": users_by_id.get(l.user_id) if l.user_id else "system",
                "action": l.action,
                "resource_type": l.resource_type,
                "resource_id": l.resource_id,
                "ip_address": l.ip_address,
                "metadata": l.metadata_json,
            }
            for l in logs
        ]
        return Response(
            content=json.dumps({"exported_at": datetime.now(timezone.utc).isoformat(), "events": payload}, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": 'attachment; filename="moneyleak_siem_audit_logs.json"'},
        )

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["timestamp", "actor_email", "action", "resource_type", "resource_id", "ip_address", "metadata"])
    for l in logs:
        writer.writerow([
            l.created_at.isoformat(),
            users_by_id.get(l.user_id) if l.user_id else "system",
            l.action,
            l.resource_type,
            l.resource_id or "",
            l.ip_address or "",
            json.dumps(l.metadata_json),
        ])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="moneyleak_audit_logs.csv"'},
    )


def _get_or_create_retention_policy(db: Session, organization_id: uuid.UUID) -> DataRetentionPolicy:
    pol = db.execute(
        select(DataRetentionPolicy).where(DataRetentionPolicy.organization_id == organization_id)
    ).scalar_one_or_none()
    if not pol:
        try:
            pol = DataRetentionPolicy(organization_id=organization_id)
            db.add(pol)
            db.flush()
        except IntegrityError:
            db.rollback()
            pol = db.execute(
                select(DataRetentionPolicy).where(DataRetentionPolicy.organization_id == organization_id)
            ).scalar_one()
    return pol


class RetentionPolicyUpdate(BaseModel):
    raw_import_retention_days: int = Field(ge=30, le=3650)
    finding_retention_days: int = Field(ge=90, le=3650)
    audit_log_retention_days: int = Field(ge=365, le=3650)
    auto_purge_enabled: bool = False


class RetentionPurgeRequest(BaseModel):
    dry_run: bool = True


@router.get("/retention-policy")
def get_retention_policy(
    ctx: AuthContext = Depends(require_permission("dashboard:view")),
    db: Session = Depends(get_db),
):
    pol = _get_or_create_retention_policy(db, ctx.organization_id)
    db.commit()
    return {
        "raw_import_retention_days": pol.raw_import_retention_days,
        "finding_retention_days": pol.finding_retention_days,
        "audit_log_retention_days": pol.audit_log_retention_days,
        "auto_purge_enabled": pol.auto_purge_enabled,
        "last_purge_at": pol.last_purge_at.isoformat() if pol.last_purge_at else None,
    }


@router.put("/retention-policy")
def update_retention_policy(
    payload: RetentionPolicyUpdate,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    pol = _get_or_create_retention_policy(db, ctx.organization_id)
    pol.raw_import_retention_days = payload.raw_import_retention_days
    pol.finding_retention_days = payload.finding_retention_days
    pol.audit_log_retention_days = payload.audit_log_retention_days
    pol.auto_purge_enabled = payload.auto_purge_enabled
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="RETENTION_POLICY_UPDATED",
        resource_type="data_retention_policy",
        resource_id=str(pol.id),
        ip_address=get_client_ip(request),
        metadata=payload.model_dump(),
    )
    db.commit()
    return {
        "raw_import_retention_days": pol.raw_import_retention_days,
        "finding_retention_days": pol.finding_retention_days,
        "audit_log_retention_days": pol.audit_log_retention_days,
        "auto_purge_enabled": pol.auto_purge_enabled,
        "last_purge_at": pol.last_purge_at.isoformat() if pol.last_purge_at else None,
    }


@router.post("/retention-policy/purge")
def execute_retention_purge(
    payload: RetentionPurgeRequest,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    pol = _get_or_create_retention_policy(db, ctx.organization_id)
    now = datetime.now(timezone.utc)
    raw_cutoff = now - timedelta(days=pol.raw_import_retention_days)

    expired_source_count = (
        db.execute(
            select(func.count(SourceRecord.id)).where(
                SourceRecord.organization_id == ctx.organization_id,
                SourceRecord.created_at < raw_cutoff,
            )
        ).scalar()
        or 0
    )
    expired_batch_count = (
        db.execute(
            select(func.count(ImportBatch.id)).where(
                ImportBatch.organization_id == ctx.organization_id,
                ImportBatch.created_at < raw_cutoff,
            )
        ).scalar()
        or 0
    )

    if not payload.dry_run:
        db.execute(
            delete(SourceRecord).where(
                SourceRecord.organization_id == ctx.organization_id,
                SourceRecord.created_at < raw_cutoff,
            )
        )
        pol.last_purge_at = now
        log_audit_event(
            db,
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            action="DATA_RETENTION_PURGE_EXECUTED",
            resource_type="data_retention_policy",
            resource_id=str(pol.id),
            ip_address=get_client_ip(request),
            metadata={"purged_source_records": expired_source_count, "cutoff": raw_cutoff.isoformat()},
        )
        db.commit()

    return {
        "dry_run": payload.dry_run,
        "cutoff_date": raw_cutoff.isoformat(),
        "eligible_source_records": expired_source_count,
        "eligible_import_batches": expired_batch_count,
        "last_purge_at": pol.last_purge_at.isoformat() if pol.last_purge_at else None,
    }


def _get_or_create_sso_config(db: Session, organization_id: uuid.UUID) -> SsoConfiguration:
    cfg = db.execute(
        select(SsoConfiguration).where(SsoConfiguration.organization_id == organization_id)
    ).scalar_one_or_none()
    if not cfg:
        try:
            cfg = SsoConfiguration(organization_id=organization_id)
            db.add(cfg)
            db.flush()
        except IntegrityError:
            db.rollback()
            cfg = db.execute(
                select(SsoConfiguration).where(SsoConfiguration.organization_id == organization_id)
            ).scalar_one()
    return cfg


class SsoConfigUpdate(BaseModel):
    provider: str = Field(pattern="^(ENTRA_ID|OKTA|GENERIC_OIDC|SAML_2_0)$")
    issuer_url: Optional[str] = Field(default=None, max_length=512)
    client_id: Optional[str] = Field(default=None, max_length=255)
    allowed_email_domains: list[str] = Field(default_factory=list)
    default_role_code: str = "READ_ONLY_VIEWER"
    enforce_sso: bool = False
    is_enabled: bool = False


@router.get("/sso")
def get_sso_config(
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    cfg = _get_or_create_sso_config(db, ctx.organization_id)
    db.commit()
    return {
        "provider": cfg.provider,
        "issuer_url": cfg.issuer_url or "",
        "client_id": cfg.client_id or "",
        "allowed_email_domains": cfg.allowed_email_domains or [],
        "default_role_code": cfg.default_role_code,
        "enforce_sso": cfg.enforce_sso,
        "is_enabled": cfg.is_enabled,
    }


@router.put("/sso")
def update_sso_config(
    payload: SsoConfigUpdate,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    if payload.issuer_url and not payload.issuer_url.startswith("https://"):
        raise HTTPException(status_code=400, detail="SSO Issuer URL must use HTTPS.")
    if payload.is_enabled and (not payload.issuer_url or not payload.client_id):
        raise HTTPException(status_code=400, detail="Issuer URL and Client ID are required when enabling SSO.")

    cfg = _get_or_create_sso_config(db, ctx.organization_id)
    cfg.provider = payload.provider
    cfg.issuer_url = payload.issuer_url
    cfg.client_id = payload.client_id
    cfg.allowed_email_domains = [d.strip().lower() for d in payload.allowed_email_domains if d.strip()]
    cfg.default_role_code = payload.default_role_code
    cfg.enforce_sso = payload.enforce_sso
    cfg.is_enabled = payload.is_enabled

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="SSO_CONFIG_UPDATED",
        resource_type="sso_configuration",
        resource_id=str(cfg.id),
        ip_address=get_client_ip(request),
        metadata={"provider": cfg.provider, "is_enabled": cfg.is_enabled, "enforce_sso": cfg.enforce_sso},
    )
    db.commit()
    return {
        "provider": cfg.provider,
        "issuer_url": cfg.issuer_url or "",
        "client_id": cfg.client_id or "",
        "allowed_email_domains": cfg.allowed_email_domains,
        "default_role_code": cfg.default_role_code,
        "enforce_sso": cfg.enforce_sso,
        "is_enabled": cfg.is_enabled,
    }


class SapIngestionProfileCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    mode: str = Field(default="DROP_ZONE", pattern="^(DROP_ZONE|ODATA_READ_ONLY)$")
    sap_source_system: str = Field(default="SAP_S4HANA", pattern="^(SAP_S4HANA|SAP_ECC)$")
    data_category: str
    drop_zone_subfolder: Optional[str] = Field(default="incoming", max_length=64)
    odata_endpoint_url: Optional[str] = Field(default=None, max_length=512)
    auto_run_analysis: bool = True


@router.get("/sap-ingestion-profiles")
def list_sap_ingestion_profiles(
    ctx: AuthContext = Depends(require_permission("imports:view")),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(SapIngestionProfile)
        .where(SapIngestionProfile.organization_id == ctx.organization_id)
        .order_by(desc(SapIngestionProfile.created_at))
    ).scalars().all()
    return {
        "items": [
            {
                "id": str(r.id),
                "name": r.name,
                "mode": r.mode,
                "sap_source_system": r.sap_source_system,
                "data_category": r.data_category,
                "drop_zone_subfolder": r.drop_zone_subfolder,
                "odata_endpoint_url": r.odata_endpoint_url,
                "auto_run_analysis": r.auto_run_analysis,
                "is_enabled": r.is_enabled,
                "last_scan_at": r.last_scan_at.isoformat() if r.last_scan_at else None,
                "last_scan_summary": r.last_scan_summary,
            }
            for r in rows
        ]
    }


@router.post("/sap-ingestion-profiles")
def create_sap_ingestion_profile(
    payload: SapIngestionProfileCreate,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    if payload.data_category not in IMPORT_CATEGORIES:
        raise HTTPException(status_code=400, detail=f"Unsupported data category: {payload.data_category}")
    if payload.mode == "DROP_ZONE":
        resolve_tenant_dropzone_dir(ctx.organization_id, payload.drop_zone_subfolder or "")
    elif payload.mode == "ODATA_READ_ONLY":
        if not payload.odata_endpoint_url or not payload.odata_endpoint_url.startswith("https://"):
            raise HTTPException(status_code=400, detail="Read-only OData endpoint URL must use HTTPS.")

    prof = SapIngestionProfile(
        organization_id=ctx.organization_id,
        name=payload.name.strip(),
        mode=payload.mode,
        sap_source_system=payload.sap_source_system,
        data_category=payload.data_category,
        drop_zone_subfolder=payload.drop_zone_subfolder if payload.mode == "DROP_ZONE" else None,
        odata_endpoint_url=payload.odata_endpoint_url if payload.mode == "ODATA_READ_ONLY" else None,
        auto_run_analysis=payload.auto_run_analysis,
        is_enabled=True,
    )
    db.add(prof)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An ingestion profile with this name already exists.") from exc

    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="SAP_INGESTION_PROFILE_CREATED",
        resource_type="sap_ingestion_profile",
        resource_id=str(prof.id),
        ip_address=get_client_ip(request),
        metadata={"name": prof.name, "mode": prof.mode, "data_category": prof.data_category},
    )
    db.commit()
    return {"id": str(prof.id), "name": prof.name, "mode": prof.mode}


@router.post("/sap-ingestion-profiles/{profile_id}/scan")
def trigger_dropzone_scan(
    profile_id: uuid.UUID,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    prof = db.execute(
        select(SapIngestionProfile).where(
            SapIngestionProfile.id == profile_id,
            SapIngestionProfile.organization_id == ctx.organization_id,
        )
    ).scalar_one_or_none()
    if not prof:
        raise HTTPException(status_code=404, detail="SAP ingestion profile not found.")

    summary = scan_dropzone_profile(db, profile=prof, user_id=ctx.user_id)
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="SAP_DROPZONE_SCAN_EXECUTED",
        resource_type="sap_ingestion_profile",
        resource_id=str(prof.id),
        ip_address=get_client_ip(request),
        metadata={
            "files_imported": summary["files_imported"],
            "total_rows_imported": summary["total_rows_imported"],
            "triggered_analysis_run": summary["triggered_analysis_run"],
        },
    )
    db.commit()
    return summary


@router.delete("/sap-ingestion-profiles/{profile_id}")
def delete_sap_ingestion_profile(
    profile_id: uuid.UUID,
    request: Request,
    ctx: AuthContext = Depends(require_permission("admin:org")),
    db: Session = Depends(get_db),
):
    prof = db.execute(
        select(SapIngestionProfile).where(
            SapIngestionProfile.id == profile_id,
            SapIngestionProfile.organization_id == ctx.organization_id,
        )
    ).scalar_one_or_none()
    if not prof:
        raise HTTPException(status_code=404, detail="SAP ingestion profile not found.")
    db.delete(prof)
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="SAP_INGESTION_PROFILE_DELETED",
        resource_type="sap_ingestion_profile",
        resource_id=str(profile_id),
        ip_address=get_client_ip(request),
    )
    db.commit()
    return {"status": "deleted"}
