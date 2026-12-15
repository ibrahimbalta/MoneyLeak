from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Callable, Optional
import uuid

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.permissions import ROLE_PERMISSION_MAP
from app.core.security import hash_token
from app.models.auth import (
    Organization,
    OrganizationMembership,
    Role,
    RolePermission,
    User,
    UserSession,
)


@dataclass
class AuthContext:
    user: User
    organization: Organization
    membership: OrganizationMembership
    role: Role
    permissions: set[str]
    session: UserSession

    @property
    def organization_id(self) -> uuid.UUID:
        return self.organization.id

    @property
    def user_id(self) -> uuid.UUID:
        return self.user.id


def _extract_raw_token(request: Request) -> Optional[str]:
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    settings = get_settings()
    cookie_token = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if cookie_token:
        return cookie_token
    return None


def get_auth_context(
    request: Request,
    db: Session = Depends(get_db),
) -> AuthContext:
    raw_token = _extract_raw_token(request)
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    token_hash = hash_token(raw_token)
    now = datetime.now(timezone.utc)

    session = db.execute(
        select(UserSession).where(UserSession.token_hash == token_hash)
    ).scalar_one_or_none()

    if not session or session.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or revoked session.",
        )

    expires_at = session.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in again.",
        )

    user = db.get(User, session.user_id)
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is inactive.",
        )

    membership = db.execute(
        select(OrganizationMembership)
        .options(
            joinedload(OrganizationMembership.organization),
            joinedload(OrganizationMembership.role).joinedload(Role.role_permissions).joinedload(RolePermission.permission),
        )
        .where(
            OrganizationMembership.user_id == user.id,
            OrganizationMembership.organization_id == session.organization_id,
            OrganizationMembership.is_active.is_(True),
        )
    ).unique().scalar_one_or_none()

    if not membership or not membership.organization.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active organization membership.",
        )

    db_perms = {rp.permission.code for rp in membership.role.role_permissions if rp.permission}
    if not db_perms:
        db_perms = set(ROLE_PERMISSION_MAP.get(membership.role.code, set()))

    return AuthContext(
        user=user,
        organization=membership.organization,
        membership=membership,
        role=membership.role,
        permissions=db_perms,
        session=session,
    )


def require_permission(permission_code: str) -> Callable[[AuthContext], AuthContext]:
    def _checker(ctx: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if permission_code not in ctx.permissions:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Insufficient permissions: '{permission_code}' required.",
            )
        return ctx

    return _checker


def get_client_ip(request: Request) -> Optional[str]:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None
