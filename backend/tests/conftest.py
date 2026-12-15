import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.database import Base, get_db
from app.core.permissions import ROLE_AP_ANALYST, ROLE_AUDITOR, ROLE_ORG_ADMIN, ROLE_READ_ONLY
from app.core.security import hash_password, rate_limiter
from app.main import app
from app.models.auth import Organization, OrganizationMembership, User
from app.services.bootstrap_service import seed_roles_and_permissions


@pytest.fixture(scope="function")
def test_env(tmp_path: Path):
    db_file = tmp_path / "test_mlh.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)

    settings = get_settings()
    orig_upload_dir = settings.UPLOAD_STORAGE_DIR
    settings.UPLOAD_STORAGE_DIR = str(upload_dir)
    rate_limiter.reset()

    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _pragma(dbapi_conn, _rec):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

    db = TestingSession()
    role_map = seed_roles_and_permissions(db)

    org_a = Organization(name="Alpha Manufacturing GmbH", slug="alpha-mfg", default_currency="EUR")
    org_b = Organization(name="Beta Automotive Corp", slug="beta-auto", default_currency="USD")
    db.add_all([org_a, org_b])
    db.flush()

    def _mk_user(email: str, name: str, org: Organization, role_code: str, pwd: str = "SecurePass2026!"):
        u = User(email=email, full_name=name, password_hash=hash_password(pwd), is_active=True)
        db.add(u)
        db.flush()
        db.add(OrganizationMembership(organization_id=org.id, user_id=u.id, role_id=role_map[role_code].id))
        db.flush()
        return u

    admin_a = _mk_user("admin@alpha.com", "Admin Alpha", org_a, ROLE_ORG_ADMIN)
    analyst_a = _mk_user("analyst@alpha.com", "Analyst Alpha", org_a, ROLE_AP_ANALYST)
    viewer_a = _mk_user("viewer@alpha.com", "Viewer Alpha", org_a, ROLE_READ_ONLY)
    auditor_a = _mk_user("auditor@alpha.com", "Auditor Alpha", org_a, ROLE_AUDITOR)
    admin_b = _mk_user("admin@beta.com", "Admin Beta", org_b, ROLE_ORG_ADMIN)
    db.commit()

    def _override_get_db():
        s = TestingSession()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = _override_get_db
    client = TestClient(app)

    yield {
        "client": client,
        "db": db,
        "Session": TestingSession,
        "engine": engine,
        "org_a": org_a,
        "org_b": org_b,
        "admin_a": admin_a,
        "analyst_a": analyst_a,
        "viewer_a": viewer_a,
        "auditor_a": auditor_a,
        "admin_b": admin_b,
    }

    app.dependency_overrides.clear()
    settings.UPLOAD_STORAGE_DIR = orig_upload_dir
    db.close()
    engine.dispose()


def login_as(client: TestClient, email: str, password: str = "SecurePass2026!") -> dict:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
