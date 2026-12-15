from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import PERMISSIONS_CATALOG, ROLE_DEFINITIONS, ROLE_ORG_ADMIN, ROLE_FINANCE_MANAGER, ROLE_AP_ANALYST, ROLE_AUDITOR, ROLE_READ_ONLY
from app.core.security import hash_password
from app.models.auth import (
    Organization,
    OrganizationMembership,
    Permission,
    Role,
    RolePermission,
    User,
)


def seed_roles_and_permissions(db: Session) -> dict[str, Role]:
    perm_map: dict[str, Permission] = {}
    for p_def in PERMISSIONS_CATALOG:
        perm = db.execute(select(Permission).where(Permission.code == p_def["code"])).scalar_one_or_none()
        if not perm:
            perm = Permission(
                code=p_def["code"],
                name=p_def["name"],
                category=p_def["category"],
                description=p_def["name"],
            )
            db.add(perm)
            db.flush()
        perm_map[perm.code] = perm

    role_map: dict[str, Role] = {}
    for r_def in ROLE_DEFINITIONS:
        role = db.execute(select(Role).where(Role.code == r_def["code"])).scalar_one_or_none()
        if not role:
            role = Role(
                code=r_def["code"],
                name=r_def["name"],
                description=r_def["description"],
                is_system=True,
            )
            db.add(role)
            db.flush()
        existing_perm_ids = {
            rp.permission_id
            for rp in db.execute(select(RolePermission).where(RolePermission.role_id == role.id)).scalars().all()
        }
        for p_code in r_def["permissions"]:
            perm = perm_map[p_code]
            if perm.id not in existing_perm_ids:
                db.add(RolePermission(role_id=role.id, permission_id=perm.id))
        role_map[role.code] = role

    db.flush()
    return role_map


def seed_default_workspace(db: Session) -> Organization:
    role_map = seed_roles_and_permissions(db)

    org = db.execute(select(Organization).where(Organization.slug == "rheinmetall-precision-mfg")).scalar_one_or_none()
    if not org:
        org = Organization(
            name="RheinWerk Precision Manufacturing GmbH",
            slug="rheinmetall-precision-mfg",
            industry="Industrial Manufacturing",
            sap_system_type="SAP_S4HANA",
            default_currency="EUR",
            country="DE",
            demo_mode_enabled=True,
        )
        db.add(org)
        db.flush()

    default_users = [
        ("cfo@rheinwerk-mfg.com", "Dr. Helena Lindner", "Chief Financial Officer", ROLE_ORG_ADMIN, "MoneyLeak2026!"),
        ("finance@rheinwerk-mfg.com", "Markus Weber", "Finance Director", ROLE_FINANCE_MANAGER, "MoneyLeak2026!"),
        ("ap.analyst@rheinwerk-mfg.com", "claire.dubois@rheinwerk-mfg.com", "AP Manager", ROLE_AP_ANALYST, "MoneyLeak2026!"),
        ("auditor@rheinwerk-mfg.com", "Thomas Kowalski", "Internal Audit Manager", ROLE_AUDITOR, "MoneyLeak2026!"),
        ("viewer@rheinwerk-mfg.com", "Sofia Conti", "VP Operations (Viewer)", ROLE_READ_ONLY, "MoneyLeak2026!"),
    ]

    for email, full_name, title, role_code, pwd in default_users:
        if full_name == "claire.dubois@rheinwerk-mfg.com":
            full_name = "Claire Dubois"
        user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        if not user:
            user = User(
                email=email,
                full_name=full_name,
                title=title,
                password_hash=hash_password(pwd),
                is_active=True,
            )
            db.add(user)
            db.flush()
        membership = db.execute(
            select(OrganizationMembership).where(
                OrganizationMembership.organization_id == org.id,
                OrganizationMembership.user_id == user.id,
            )
        ).scalar_one_or_none()
        if not membership:
            db.add(
                OrganizationMembership(
                    organization_id=org.id,
                    user_id=user.id,
                    role_id=role_map[role_code].id,
                    is_active=True,
                )
            )

    db.commit()
    return org
