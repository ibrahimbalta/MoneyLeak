from typing import Dict, List

ROLE_ORG_ADMIN = "ORG_ADMIN"
ROLE_FINANCE_MANAGER = "FINANCE_MANAGER"
ROLE_AP_ANALYST = "AP_ANALYST"
ROLE_AUDITOR = "AUDITOR"
ROLE_READ_ONLY = "READ_ONLY_VIEWER"

PERMISSIONS_CATALOG: List[dict] = [
    {"code": "dashboard:view", "name": "View Dashboard", "category": "Dashboard"},
    {"code": "findings:view", "name": "View Findings", "category": "Findings"},
    {"code": "findings:manage", "name": "Update Finding Status", "category": "Findings"},
    {"code": "recovery:view", "name": "View Recovery Cases", "category": "Recovery"},
    {"code": "recovery:manage", "name": "Manage Recovery Cases", "category": "Recovery"},
    {"code": "suppliers:view", "name": "View Suppliers", "category": "Suppliers"},
    {"code": "imports:view", "name": "View Data Imports", "category": "Imports"},
    {"code": "imports:upload", "name": "Upload & Map Data Files", "category": "Imports"},
    {"code": "imports:confirm", "name": "Confirm & Commit Imports", "category": "Imports"},
    {"code": "reports:view", "name": "View Reports", "category": "Reports"},
    {"code": "reports:export", "name": "Export Financial Data", "category": "Reports"},
    {"code": "demo:manage", "name": "Load & Reset Demo Data", "category": "Administration"},
    {"code": "admin:org", "name": "Manage Organization Settings", "category": "Administration"},
    {"code": "admin:users", "name": "Manage Users & Memberships", "category": "Administration"},
    {"code": "admin:roles", "name": "View & Manage Roles", "category": "Administration"},
    {"code": "admin:audit_logs", "name": "View Audit Logs", "category": "Administration"},
]

ROLE_DEFINITIONS: List[dict] = [
    {
        "code": ROLE_ORG_ADMIN,
        "name": "Organization Admin",
        "description": "Full administrative, data import, findings, recovery, and user management access within the organization.",
        "permissions": [p["code"] for p in PERMISSIONS_CATALOG],
    },
    {
        "code": ROLE_FINANCE_MANAGER,
        "name": "Finance Manager",
        "description": "Manages findings validation, recovery cases, data imports, exports, and executive dashboards.",
        "permissions": [
            "dashboard:view",
            "findings:view",
            "findings:manage",
            "recovery:view",
            "recovery:manage",
            "suppliers:view",
            "imports:view",
            "imports:upload",
            "imports:confirm",
            "reports:view",
            "reports:export",
            "demo:manage",
            "admin:audit_logs",
        ],
    },
    {
        "code": ROLE_AP_ANALYST,
        "name": "AP Analyst",
        "description": "Uploads and validates SAP extracts, reviews findings, and supports recovery cases.",
        "permissions": [
            "dashboard:view",
            "findings:view",
            "findings:manage",
            "recovery:view",
            "recovery:manage",
            "suppliers:view",
            "imports:view",
            "imports:upload",
            "imports:confirm",
            "reports:view",
        ],
    },
    {
        "code": ROLE_AUDITOR,
        "name": "Auditor",
        "description": "Read-only access to financial findings, evidence records, imports, reports, and full audit logs.",
        "permissions": [
            "dashboard:view",
            "findings:view",
            "recovery:view",
            "suppliers:view",
            "imports:view",
            "reports:view",
            "reports:export",
            "admin:audit_logs",
        ],
    },
    {
        "code": ROLE_READ_ONLY,
        "name": "Read-only Viewer",
        "description": "Executive read-only visibility into dashboards, findings, suppliers, and import history.",
        "permissions": [
            "dashboard:view",
            "findings:view",
            "recovery:view",
            "suppliers:view",
            "imports:view",
            "reports:view",
        ],
    },
]

ROLE_PERMISSION_MAP: Dict[str, set[str]] = {
    r["code"]: set(r["permissions"]) for r in ROLE_DEFINITIONS
}
