from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import AuthContext, get_auth_context, get_client_ip
from app.core.security import (
    generate_opaque_token,
    hash_password,
    hash_token,
    rate_limiter,
    session_expiry,
    verify_password,
)
from app.models.auth import (
    OrganizationMembership,
    PasswordResetToken,
    Role,
    RolePermission,
    User,
    UserSession,
)
from app.services.audit_service import log_audit_event

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=10, max_length=200)


def _serialize_auth_user(ctx: AuthContext) -> dict:
    return {
        "user": {
            "id": str(ctx.user.id),
            "email": ctx.user.email,
            "full_name": ctx.user.full_name,
            "title": ctx.user.title,
        },
        "organization": {
            "id": str(ctx.organization.id),
            "name": ctx.organization.name,
            "slug": ctx.organization.slug,
            "industry": ctx.organization.industry,
            "sap_system_type": ctx.organization.sap_system_type,
            "default_currency": ctx.organization.default_currency,
            "country": ctx.organization.country,
            "demo_mode_enabled": ctx.organization.demo_mode_enabled,
        },
        "role": {
            "code": ctx.role.code,
            "name": ctx.role.name,
        },
        "permissions": sorted(ctx.permissions),
    }


@router.post("/login")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    settings = get_settings()
    ip = get_client_ip(request) or "unknown"
    allowed, retry_after = rate_limiter.check(
        f"login:{ip}:{payload.email.lower()}",
        limit=settings.RATE_LIMIT_LOGIN_PER_MINUTE,
        window_seconds=60,
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many login attempts. Retry after {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )

    user = db.execute(select(User).where(User.email == payload.email.lower())).scalar_one_or_none()
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    membership = db.execute(
        select(OrganizationMembership)
        .options(
            joinedload(OrganizationMembership.organization),
            joinedload(OrganizationMembership.role).joinedload(Role.role_permissions).joinedload(RolePermission.permission),
        )
        .where(
            OrganizationMembership.user_id == user.id,
            OrganizationMembership.is_active.is_(True),
        )
    ).unique().scalars().first()

    if not membership or not membership.organization.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account has no active organization membership.",
        )

    raw_token = generate_opaque_token(32)
    sess = UserSession(
        user_id=user.id,
        organization_id=membership.organization_id,
        token_hash=hash_token(raw_token),
        expires_at=session_expiry(),
        ip_address=ip,
        user_agent=(request.headers.get("user-agent") or "")[:500],
    )
    user.last_login_at = datetime.now(timezone.utc)
    db.add(sess)
    log_audit_event(
        db,
        organization_id=membership.organization_id,
        user_id=user.id,
        action="AUTH_LOGIN",
        resource_type="user_session",
        resource_id=str(sess.id),
        ip_address=ip,
        metadata={"email": user.email, "role": membership.role.code},
    )
    db.commit()

    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        secure=settings.SESSION_COOKIE_SECURE,
        samesite="none" if settings.SESSION_COOKIE_SECURE else "lax",
        max_age=settings.SESSION_EXPIRE_HOURS * 3600,
        path="/",
    )

    perms = {rp.permission.code for rp in membership.role.role_permissions if rp.permission}
    ctx = AuthContext(
        user=user,
        organization=membership.organization,
        membership=membership,
        role=membership.role,
        permissions=perms,
        session=sess,
    )
    data = _serialize_auth_user(ctx)
    data["access_token"] = raw_token
    data["expires_at"] = sess.expires_at.isoformat()
    return data


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    ctx: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    ctx.session.revoked_at = datetime.now(timezone.utc)
    log_audit_event(
        db,
        organization_id=ctx.organization_id,
        user_id=ctx.user_id,
        action="AUTH_LOGOUT",
        resource_type="user_session",
        resource_id=str(ctx.session.id),
        ip_address=get_client_ip(request),
    )
    db.commit()
    response.delete_cookie(
        key=settings.SESSION_COOKIE_NAME,
        path="/",
        secure=settings.SESSION_COOKIE_SECURE,
        samesite="none" if settings.SESSION_COOKIE_SECURE else "lax",
    )
    return {"status": "logged_out"}


@router.get("/me")
def me(ctx: AuthContext = Depends(get_auth_context)):
    return _serialize_auth_user(ctx)


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
):
    settings = get_settings()
    user = db.execute(select(User).where(User.email == payload.email.lower())).scalar_one_or_none()
    dev_token: Optional[str] = None
    if user and user.is_active:
        raw_reset = generate_opaque_token(32)
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hash_token(raw_reset),
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
            )
        )
        db.commit()
        if settings.APP_ENV == "development":
            dev_token = raw_reset

    # Always return generic message to prevent email enumeration
    res = {
        "message": "If an account exists for that email address, password reset instructions have been issued."
    }
    if dev_token:
        res["dev_reset_token"] = dev_token
    return res


@router.post("/reset-password")
def reset_password(
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    token_hash = hash_token(payload.token)
    rec = db.execute(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    ).scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if not rec or rec.used_at is not None:
        raise HTTPException(status_code=400, detail="Invalid or already used password reset token.")
    exp = rec.expires_at if rec.expires_at.tzinfo else rec.expires_at.replace(tzinfo=timezone.utc)
    if exp <= now:
        raise HTTPException(status_code=400, detail="Password reset token has expired.")

    user = db.get(User, rec.user_id)
    if not user:
        raise HTTPException(status_code=400, detail="Associated user not found.")

    user.password_hash = hash_password(payload.new_password)
    rec.used_at = now

    # Revoke all existing sessions for security
    active_sessions = db.execute(
        select(UserSession).where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
    ).scalars().all()
    for s in active_sessions:
        s.revoked_at = now

    db.commit()
    return {"message": "Password has been reset successfully. Please sign in with your new password."}
