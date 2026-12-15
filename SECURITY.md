# MoneyLeak Hunter — Security Architecture & Controls (Phase 1)

## 1. Multi-Tenant Isolation

- Every tenant-owned database table carries a non-null indexed `organization_id` foreign key.
- Every protected API route resolves `(user, organization_id, role, permissions)` strictly on the backend from the authenticated session token (`app/core/deps.py`).
- Cross-tenant resource lookups filter by `organization_id == ctx.organization_id` and return `404 Not Found` to prevent tenant resource enumeration.
- Automated cross-tenant isolation tests verify that Tenant B cannot list, inspect, or mutate Tenant A's findings or imports.

## 2. Authentication, Sessions & Password Security

- **Password Hashing**: Argon2id via `argon2-cffi` (`time_cost=2`, `memory_cost=65536` [64 MiB], `parallelism=2`).
- **Session Management**: Cryptographically random 256-bit opaque tokens stored as salted SHA-256 hashes in `user_sessions`. Delivered via `HttpOnly`, `SameSite=Lax` cookies (`mlh_session`) with explicit 12-hour expiration and server-side revocation on logout and password reset.
- **Role-Based Access Control (RBAC)**: Server-side `require_permission(...)` dependencies enforce 16 granular permissions across 5 roles (`ORG_ADMIN`, `FINANCE_MANAGER`, `AP_ANALYST`, `AUDITOR`, `READ_ONLY_VIEWER`).

## 3. Secure File Upload & Ingestion Controls

- Strict extension allowlist (`.csv`, `.xlsx`) and MIME type verification.
- Magic-byte verification for `.xlsx` (ZIP PK header) and null-byte rejection for `.csv`.
- Configurable maximum upload size (`MAX_UPLOAD_SIZE_MB=25`, returns `413 Request Entity Too Large`).
- Zero formula/macro execution: `openpyxl` runs with `read_only=True, data_only=True`.
- Formula injection payloads (`=CMD|...`, `@SUM(...)`, etc.) are detected and rejected during row validation.
- Uploaded files are stored outside the web root with randomized UUID filenames.

## 4. API & Application Hardening

- **Rate Limiting**: Sliding-window rate limiting on login attempts (`RATE_LIMIT_LOGIN_PER_MINUTE`) and API requests (`RATE_LIMIT_API_PER_MINUTE`).
- **Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Cache-Control: no-store`.
- **SQL Injection & XSS Protection**: SQLAlchemy 2.0 parameterized ORM queries exclusively; React automatic output escaping; strict Pydantic v2 input validation.
- **Audit Logging**: Login, logout, file upload, mapping updates, import confirmation/rejection, user creation, role updates, finding status transitions, recovery case changes, and CSV exports are recorded in `audit_logs` with sensitive fields (`password`, `token`, `secret`) automatically redacted.

## 5. SAP Production Safety

- MoneyLeak Hunter never connects to a live SAP production database.
- MoneyLeak Hunter never executes write or modification operations against SAP.
