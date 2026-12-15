# MoneyLeak Hunter — REST API Documentation (Phase 1)

Base URL: `http://localhost:8000` (interactive OpenAPI docs at `/docs`).
Authentication: `HttpOnly` session cookie (`mlh_session`) or `Authorization: Bearer <token>`.

## 1. Authentication (`/api/v1/auth`)

| Method | Path | Permission | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/login` | Public (Rate-limited) | Verify credentials (Argon2id), create hashed session, set `HttpOnly` cookie, log `AUTH_LOGIN`. |
| `POST` | `/api/v1/auth/logout` | Authenticated | Revoke session, clear cookie, log `AUTH_LOGOUT`. |
| `GET` | `/api/v1/auth/me` | Authenticated | Return current user, organization, role, and resolved permissions. |
| `POST` | `/api/v1/auth/forgot-password` | Public | Issue single-use hashed password reset token (generic response prevents enumeration). |
| `POST` | `/api/v1/auth/reset-password` | Public | Reset password and revoke all active sessions for the user. |

## 2. SAP Data Import Center (`/api/v1/imports`)

| Method | Path | Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/imports/categories` | `imports:view` | List all 11 supported SAP data categories, field specs, and example rows. |
| `GET` | `/api/v1/imports/categories/{key}/template` | `imports:view` | Download ready-to-use CSV template for a category. |
| `POST` | `/api/v1/imports/upload` | `imports:upload` | Upload `.csv`/`.xlsx` (multipart), validate security/hash, inspect columns, suggest mapping. |
| `GET` | `/api/v1/imports/batches` | `imports:view` | List tenant import history with status and row counts. |
| `GET` | `/api/v1/imports/batches/{id}` | `imports:view` | Inspect single import batch metadata and validation errors. |
| `PUT` | `/api/v1/imports/batches/{id}/mapping` | `imports:upload` | Save column mapping and optionally persist as reusable organization template. |
| `POST` | `/api/v1/imports/batches/{id}/validate` | `imports:upload` | Run full canonical validation and return sample preview + row-level errors. |
| `POST` | `/api/v1/imports/batches/{id}/confirm` | `imports:confirm` | Explicitly confirm and atomically persist source, normalized, and canonical records. |
| `POST` | `/api/v1/imports/batches/{id}/reject` | `imports:upload` | Reject batch prior to import. |
| `POST` | `/api/v1/imports/batches/{id}/retry` | `imports:upload` | Create a safe retry batch referencing original file and mapping. |
| `GET` | `/api/v1/imports/mappings` | `imports:view` | List saved reusable mapping templates. |

## 3. Executive Dashboard & Demo Controls (`/api/v1/dashboard`)

| Method | Path | Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/dashboard/summary` | `dashboard:view` | Database-driven KPIs, per-currency totals, monthly trends, categories, and filter options. |
| `POST` | `/api/v1/dashboard/demo/load` | `demo:manage` | Reset and deterministically seed the full manufacturing demo dataset (`is_demo=True`). |
| `POST` | `/api/v1/dashboard/demo/reset` | `demo:manage` | Remove all `is_demo=True` records without touching real customer imports. |

## 4. Findings, Evidence, Recovery & Suppliers (`/api/v1`)

| Method | Path | Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/findings` | `findings:view` | List findings with multi-dimensional filtering. |
| `GET` | `/api/v1/findings/export` | `reports:export` | Export tenant findings as CSV (audit-logged). |
| `GET` | `/api/v1/findings/{id}` | `findings:view` | Finding details with `evidence_records` and linked `recovery_cases`. |
| `PATCH` | `/api/v1/findings/{id}/status` | `findings:manage` | Transition finding status and amounts (audit-logged). |
| `GET` / `POST` / `PATCH` | `/api/v1/recovery-cases` | `recovery:view` / `recovery:manage` | Manage supplier recovery workflow cases. |
| `GET` | `/api/v1/analysis-runs` | `findings:view` | List historical analysis runs. |
| `GET` | `/api/v1/suppliers` & `/{code}` | `suppliers:view` | Supplier directory and detailed vendor profile with POs, invoices, payments, and findings. |

## 5. Administration (`/api/v1/admin`)

| Method | Path | Permission | Description |
|---|---|---|---|
| `GET` / `PATCH` | `/api/v1/admin/organization` | `dashboard:view` / `admin:org` | View or update tenant organization profile. |
| `GET` / `POST` | `/api/v1/admin/company-codes` | `dashboard:view` / `admin:org` | List or register SAP company codes and plants. |
| `GET` / `POST` / `PATCH` | `/api/v1/admin/users` | `admin:users` | Provision organization users and update RBAC role assignments. |
| `GET` | `/api/v1/admin/roles` | `dashboard:view` | Inspect RBAC roles and permission catalog. |
| `GET` | `/api/v1/admin/audit-logs` | `admin:audit_logs` | Query organization-scoped immutable audit logs. |
| `GET` | `/api/v1/admin/sap-adapters` | `dashboard:view` | Inspect SAP ECC & S/4HANA Source Adapter definitions. |
