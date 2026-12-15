import uuid
from celery import Celery

from app.core.config import get_settings

settings = get_settings()

celery_app = Celery(
    "moneyleak_hunter",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
)


@celery_app.task(name="app.workers.run_financial_leakage_analysis")
def run_financial_leakage_analysis(
    organization_id: str,
    user_id: str | None,
    name: str,
    data_scope: str = "real",
    company_code: str | None = None,
    engines: list[str] | None = None,
) -> dict:
    """Asynchronous Celery worker task for Phase 2 detection engines."""
    from app.core.database import SessionLocal
    from app.engines.base import ALL_ENGINE_TYPES, DetectionScope
    from app.engines.orchestrator import execute_analysis_run

    db = SessionLocal()
    try:
        scope = DetectionScope(
            organization_id=uuid.UUID(organization_id),
            data_scope=data_scope,
            company_code=company_code,
            engines=engines or list(ALL_ENGINE_TYPES),
        )
        run, stats = execute_analysis_run(
            db,
            organization_id=uuid.UUID(organization_id),
            user_id=uuid.UUID(user_id) if user_id else None,
            name=name,
            scope=scope,
        )
        db.commit()
        return {"run_id": str(run.id), "run_code": run.run_code, **stats}
    finally:
        db.close()
