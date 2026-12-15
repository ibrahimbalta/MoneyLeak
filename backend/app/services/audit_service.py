import uuid
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.findings import AuditLog

REDACTED_KEYS = {"password", "password_hash", "token", "secret", "authorization", "cookie", "session_token"}


def _sanitize_metadata(data: Optional[dict[str, Any]]) -> dict[str, Any]:
    if not data:
        return {}
    clean: dict[str, Any] = {}
    for k, v in data.items():
        if k.lower() in REDACTED_KEYS:
            clean[k] = "[REDACTED]"
        elif isinstance(v, dict):
            clean[k] = _sanitize_metadata(v)
        else:
            clean[k] = v
    return clean


def log_audit_event(
    db: Session,
    *,
    organization_id: uuid.UUID,
    user_id: Optional[uuid.UUID],
    action: str,
    resource_type: str,
    resource_id: Optional[str] = None,
    ip_address: Optional[str] = None,
    metadata: Optional[dict[str, Any]] = None,
) -> AuditLog:
    entry = AuditLog(
        organization_id=organization_id,
        user_id=user_id,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        ip_address=ip_address,
        metadata_json=_sanitize_metadata(metadata),
    )
    db.add(entry)
    return entry
