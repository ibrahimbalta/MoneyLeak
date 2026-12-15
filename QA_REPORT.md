# MoneyLeak Hunter — Phase 1 QA & Verification Report

**Date:** 2026-12-15  
**Scope:** Phase 1 Foundation, Multi-Tenant Database, Auth & RBAC, SAP Data Import Center, Executive Dashboard, Findings & Evidence Provenance, Demo Dataset, and Frontend E2E.

---

## 1. Automated Backend Tests (Pytest)

Command executed:
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

**Result:** **12 passed, 0 failed** (execution time: 65.81s)

| Suite | Test Case | Status |
|---|---|---|
| Database & Tenancy | `test_alembic_migrations_run_cleanly` | PASSED |
| Database & Tenancy | `test_database_constraints_and_decimal_precision` | PASSED |
| Database & Tenancy | `test_demo_dataset_counts_and_isolation_reset` | PASSED |
| Database & Tenancy | `test_cross_tenant_isolation_api` | PASSED |
| SAP Data Import Center | `test_valid_csv_import_full_lifecycle` | PASSED |
| SAP Data Import Center | `test_valid_xlsx_import_invoices` | PASSED |
| SAP Data Import Center | `test_validation_catches_bad_amounts_currencies_dates_duplicates_and_formulas` | PASSED |
| SAP Data Import Center | `test_invalid_file_uploads_malformed_and_oversized` | PASSED |
| Security & RBAC | `test_unauthenticated_api_requests_rejected` | PASSED |
| Security & RBAC | `test_role_escalation_and_unauthorized_exports_blocked` | PASSED |
| Security & RBAC | `test_session_expiration_and_logout_revocation` | PASSED |
| Security & RBAC | `test_security_headers_present` | PASSED |

---

## 2. Frontend Production Build Verification

Command executed:
```powershell
cd frontend
npm run build
```

**Result:** **PASSED** — TypeScript type-checking and Next.js 15 App Router production build compiled cleanly across all **28 routes**.

---

## 3. Live Full-Stack E2E Tests (Playwright Chromium)

Executed against live FastAPI backend (`http://127.0.0.1:8000`) and live Next.js server (`http://localhost:3000`):
```powershell
cd frontend
npx playwright test --reporter=list
```

**Result:** **1 passed, 0 failed** (4.2s test duration / 6.5s total)

Verified end-to-end user journey:
1. Corporate login (`cfo@rheinwerk-mfg.com`) & redirect to `/dashboard`.
2. Verification of database-driven KPIs and visible `DEMO DATA` indicators.
3. Dashboard currency filter switching (`USD` → `EUR`) with live database re-querying.
4. Navigation to Financial Findings Register (`/findings`) and Evidence Details page (`/findings/[id]`) with SAP source document provenance.
5. Full SAP Data Import Center workflow (`/imports`): category selection → CSV file upload (with 1 valid row + 1 invalid currency row) → auto-suggested SAP `LIFNR`/`NAME1`/`WAERS` column mapping → sample preview & detailed validation error table → explicit confirmation checkbox → commit (`COMPLETED_WITH_ERRORS`) → verification in Import History (`/imports/history`).

---

## 4. Defects Discovered & Fixed During QA

1. **Token Extraction Precedence (`backend/app/core/deps.py`)**: During RBAC role-escalation testing, `TestClient` retained cookies from a previous login while sending a different `Authorization: Bearer` header. Updated `_extract_raw_token` to prioritize `Authorization: Bearer` before falling back to the `mlh_session` cookie. Re-verified with Pytest (`12/12 PASSED`).
2. **Dashboard Currency Dropdown Filtering (`backend/app/api/dashboard.py`)**: During Playwright E2E testing, filtering by `USD` caused `available_currencies` to be computed from the filtered subset, hiding `EUR` and `GBP` from the selector. Updated the endpoint to compute `available_currencies` across all organization findings independent of the active currency filter. Re-verified with Playwright E2E (`PASSED`).

---

## 5. Known Environment Notes

- Docker and PostgreSQL are not installed on the local verification workstation; therefore local live execution and Alembic migration tests ran against SQLite (`DATABASE_URL=sqlite:///./moneyleak_hunter.db`) using portable SQLAlchemy 2.0 types (`GUID`, `NUMERIC(18, 4)`, `JSON`). Full PostgreSQL 16 + Redis 7 + Celery worker deployment is configured in `docker-compose.yml`.
- `npm audit` flagged a known advisory on `next@15.1.6`; upgrading to the latest patched Next.js 15.x release is recommended before public internet deployment.


---

## 6. Phase 2 Automated Detection Engines Verification

**Date:** 2026-12-15

### Backend Pytest (Phase 1 + Phase 2)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
**Result:** **14 passed, 0 failed** (70.40s)

Additional Phase 2 test suites verified:
- `tests/test_engines.py::test_all_five_detection_engines_and_idempotency` — **PASSED**: Verified all 5 engines (`DUPLICATE_PAYMENT`, `PRICE_VARIANCE`, `GR_IR_MISMATCH`, `MISSING_CREDIT_NOTE`, `MISSED_CASH_DISCOUNT`) with exact fixed-precision Decimal outputs (`12500.00`, `750.00`, `5000.00`, `2000.00`, `200.00`), reversal exclusion, and idempotent fingerprint deduplication (`0` duplicates on re-run).
- `tests/test_engines.py::test_rule_config_and_rbac_enforcement_on_analysis_runs` — **PASSED**: Verified `403` for Viewer/Auditor triggering runs or editing rules, and Admin `GET/PUT /api/v1/admin/rules`.

### Live Full-Stack E2E (Playwright Chromium — Phase 1 + Phase 2)
```powershell
cd frontend
npx playwright test --reporter=list
```
**Result:** **1 passed, 0 failed** (7.0s test / 9.5s total) — Verified login, dashboard currency filtering, findings & evidence detail, full CSV import workflow, live Phase 2 Analysis Run execution on `/analysis-runs`, and Detection Engine Rule Thresholds on `/admin/system`.


---

## 7. Phase 3 CFO Reporting, FX Consolidation & Enterprise Landing Page Verification

**Date:** 2026-12-15

### Backend Pytest (Phase 1 + Phase 2 + Phase 3)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
**Result:** **16 passed, 0 failed** (110.73s)
- `tests/test_reports_and_fx.py::test_fx_consolidation_and_custom_rate_upsert` — **PASSED**
- `tests/test_reports_and_fx.py::test_cfo_pdf_and_claim_pack_pdf_generation_and_rbac` — **PASSED** (verified `%PDF` output for Executive Audit PDF & Supplier Claim Pack PDF + `403` RBAC enforcement for Viewer).

### Frontend Upgrade & Live E2E (Next.js 15.5.9 + Playwright Chromium)
- Upgraded Next.js to `15.5.9` and rebuilt all 28 routes cleanly (including the new `/` enterprise landing page).
- Caught & fixed a concurrent first-load `IntegrityError` race condition in `ensure_default_fx_rates`.
- `npx playwright test --reporter=list`: **1 passed, 0 failed** (6.8s) — Verified `/` Landing Page, Login, Dashboard currency filters, Findings & Claim Pack PDF button, full SAP CSV Import workflow, Phase 2 Analysis Runs & Rule Thresholds, and Phase 3 `/reports` FX-Consolidated Board Exposure & CFO Audit PDF download.


---

## 8. Phase 4 Enterprise Governance, GDPR/SOX Retention, SSO & SIEM Export Verification

**Date:** 2026-12-15

### Backend Pytest (Phase 1–4)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
**Result:** **18 passed, 0 failed** (81.30s)
- `tests/test_governance_sso.py::test_retention_policy_purge_and_rbac` — **PASSED** (retention policy updates, dry-run & live purge execution, `403` RBAC blocking for Viewer).
- `tests/test_governance_sso.py::test_sso_configuration_https_validation_and_siem_audit_export` — **PASSED** (HTTPS issuer validation, Entra ID SSO config persistence, Auditor CSV/JSON SIEM exports, `403` for Viewer).

### Live Full-Stack E2E (Playwright Chromium — Phase 1–4)
```powershell
cd frontend
npx playwright test --reporter=list
```
**Result:** **1 passed, 0 failed** (7.7s test / 11.3s total) — Verified `/` Landing Page, Login, Dashboard, Findings & Claim Pack PDF, SAP CSV Import, Phase 2 Analysis Runs & Rule Thresholds, Phase 3 FX Consolidation & CFO Audit PDF, and Phase 4 Retention Policy, Enterprise SSO, and SIEM JSON Audit Log export UI.


---

## 9. Phase 5 Automated Read-Only SAP Drop-Zone Ingestion & CI/CD Verification

**Date:** 2026-12-15

### Backend Pytest (Phase 1–5 Complete)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
**Result:** **19 passed, 0 failed** (87.67s)
- `tests/test_sap_ingestion.py::test_dropzone_profile_security_and_automated_scan_with_analysis` — **PASSED**: Verified path-traversal rejection (`400`), HTTPS OData enforcement (`400`), RBAC (`403` for Viewer), automated CSV ingestion from tenant Drop-Zone folder, automatic Phase 2 duplicate payment detection (`8400.00 EUR`), and SHA-256 duplicate file skip on re-scan.

### Frontend Build & Live E2E (Playwright Chromium — Phase 1–5)
- Next.js `15.5.9` production build: **PASSED** (28/28 routes).
- `npx playwright test --reporter=list`: **1 passed, 0 failed** (6.7s test / 8.3s total).
- GitHub Actions CI pipeline added at `.github/workflows/ci.yml`.
