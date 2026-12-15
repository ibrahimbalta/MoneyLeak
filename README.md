# MoneyLeak Hunter — Phase 1

**Find the money your ERP missed.**

MoneyLeak Hunter is an independent enterprise financial leakage detection and recovery intelligence platform built for manufacturing organizations running **SAP ECC** and **SAP S/4HANA**.

Phase 1 delivers the commercial-grade foundation: multi-tenant database architecture, enterprise authentication and RBAC, full 11-category SAP CSV/XLSX Data Import Center, canonical financial data model, executive dashboard, findings & evidence provenance ledger, audit logging, and a resettable enterprise demo dataset.

---

## Key Capabilities (Phase 1)

- **Zero Direct SAP Production Coupling**: Never connects to live SAP databases or modifies SAP transactions. All Phase 1 ingestion uses validated CSV and Excel (`.xlsx`) exports.
- **Multi-Tenant Isolation**: Organization-level isolation enforced on the backend (`organization_id` across all tenant entities, UUID primary keys, composite constraints, and automated cross-tenant tests).
- **Enterprise Auth & RBAC**: Argon2id password hashing, SHA-256 hashed opaque session tokens in `HttpOnly` cookies, session expiration, forgot/reset password flow, and 5 enterprise roles (`Organization Admin`, `Finance Manager`, `AP Analyst`, `Auditor`, `Read-only Viewer`).
- **SAP Data Import Center**: 11 canonical data categories with downloadable CSV templates, MIME/extension/size/formula-injection validation, auto-suggested ECC & S/4HANA column mapping, sample preview, row-level error diagnostics, explicit user confirmation, import history, duplicate prevention, and safe retry.
- **Financial Precision**: Fixed-precision `DECIMAL(18, 4)` for all monetary fields (zero floating-point math) and strict per-currency aggregation.
- **Resettable Demo Environment**: 3 company codes, 5 plants, 30 suppliers, 100 POs, 300 PO items, 500 goods receipts, 400 supplier invoices, 350 payments, returns, credit notes, and 12 documented findings clearly labeled `DEMO DATA`.

---

## Quick Start (Docker Compose — PostgreSQL + Redis + Celery)

```bash
cp .env.example .env
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend API & OpenAPI Docs: `http://localhost:8000/docs`

---

## Local Development Setup (Without Docker)

### 1. Backend (FastAPI + Alembic + SQLAlchemy)

```bash
cd backend
python -m venv .venv
# Windows:
.\.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js App Router + TypeScript + Tailwind CSS)

```bash
cd frontend
npm install --legacy-peer-deps
npm run dev
```

Open `http://localhost:3000/login` and sign in with an evaluation account:

| Role | Email | Password |
|---|---|---|
| Organization Admin (CFO) | `cfo@rheinwerk-mfg.com` | `MoneyLeak2026!` |
| Finance Manager | `finance@rheinwerk-mfg.com` | `MoneyLeak2026!` |
| AP Analyst | `ap.analyst@rheinwerk-mfg.com` | `MoneyLeak2026!` |
| Auditor | `auditor@rheinwerk-mfg.com` | `MoneyLeak2026!` |
| Read-only Viewer | `viewer@rheinwerk-mfg.com` | `MoneyLeak2026!` |

---

## Running Tests

```bash
# Backend unit, database, import, and security tests
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend Playwright E2E tests (with backend on :8000 and frontend on :3000)
cd frontend
npx playwright test
```

---

## Documentation Index

- [ARCHITECTURE.md](ARCHITECTURE.md) — System architecture, tenant isolation, and import lifecycle
- [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) — Multi-tenant & canonical financial entity reference
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — REST API contracts and RBAC permissions
- [DATA_IMPORT_GUIDE.md](DATA_IMPORT_GUIDE.md) — 11 SAP data categories, formats, and validation rules
- [SAP_ECC_MAPPING.md](SAP_ECC_MAPPING.md) — SAP ECC 6.0 source tables and field mappings
- [SAP_S4HANA_MAPPING.md](SAP_S4HANA_MAPPING.md) — SAP S/4HANA ACDOCA & CDS view mappings
- [SECURITY.md](SECURITY.md) — Threat model, authentication, upload security, and compliance controls
- [PHASE_1_LIMITATIONS.md](PHASE_1_LIMITATIONS.md) — Explicit Phase 1 scope boundaries and Phase 2+ roadmap
- [QA_REPORT.md](QA_REPORT.md) — Executed test results and verification summary
