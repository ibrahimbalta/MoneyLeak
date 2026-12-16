from contextlib import asynccontextmanager
import uuid

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select

from app.api import admin, auth, dashboard, findings, imports, reports, suppliers
from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import rate_limiter
from app.models.auth import Organization
from app.models.findings import Finding
from app.services.bootstrap_service import seed_default_workspace
from app.services.demo_service import seed_demo_dataset

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Ensure baseline roles, permissions, and default dev organization exist
    db = SessionLocal()
    try:
        org = seed_default_workspace(db)
        # Seed demo dataset once on fresh DB so CFO dashboard has immediate, clearly-labeled DEMO DATA
        has_any_finding = db.execute(
            select(Finding.id).where(Finding.organization_id == org.id).limit(1)
        ).first()
        if not has_any_finding and org.demo_mode_enabled:
            from app.models.auth import User
            admin_user = db.execute(select(User).where(User.email == "cfo@rheinwerk-mfg.com")).scalar_one_or_none()
            if admin_user:
                seed_demo_dataset(db, org.id, admin_user.id)
    finally:
        db.close()
    yield


app = FastAPI(
    title="MoneyLeak Hunter API",
    description="Enterprise Financial Leakage Detection & Recovery Intelligence Platform for SAP ECC & S/4HANA",
    version="2.0.0-enterprise",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-CSRF-Token"],
    expose_headers=["Content-Disposition", "X-Request-ID"],
)


@app.middleware("http")
async def security_headers_and_rate_limit(request: Request, call_next):
    request_id = str(uuid.uuid4())
    # General API rate limiting (per IP)
    if request.url.path.startswith("/api/") and request.url.path != "/api/v1/auth/login":
        ip = request.client.host if request.client else "unknown"
        allowed, retry_after = rate_limiter.check(
            f"api:{ip}",
            limit=settings.RATE_LIMIT_API_PER_MINUTE,
            window_seconds=60,
        )
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": f"Rate limit exceeded. Retry after {retry_after}s."},
                headers={"Retry-After": str(retry_after), "X-Request-ID": request_id},
            )

    response: Response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    response.headers["Cache-Control"] = "no-store"
    if settings.APP_ENV == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains; preload"
    return response


app.include_router(auth.router)
app.include_router(imports.router)
app.include_router(dashboard.router)
app.include_router(findings.router)
app.include_router(suppliers.router)
app.include_router(reports.router)
app.include_router(admin.router)


@app.get("/health", tags=["System"])
def health_check():
    return {
        "status": "healthy",
        "product": settings.APP_NAME,
        "tagline": settings.APP_TAGLINE,
        "version": "2.0.0-enterprise",
        "security_headers": True,
    }
