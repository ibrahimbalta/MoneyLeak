# MoneyLeak Hunter — System Architecture (Phase 1)

**Tagline:** *Find the money your ERP missed.*

## 1. Architectural Principles

1. **Financial Data Integrity First**: Every monetary value is stored as fixed-precision `DECIMAL(18, 4)` (never binary floating-point). Different currencies are never aggregated without explicit exchange-rate conversion. Original ERP source values and normalized canonical values are stored separately with row-level provenance.
2. **Zero Direct SAP Production Coupling**: MoneyLeak Hunter never connects to a live SAP production database and never modifies SAP transactions. Phase 1 ingests exported CSV and Excel (`.xlsx`) extracts via a strict, multi-step validation pipeline.
3. **Strict Multi-Tenant Isolation**: Every tenant-owned table includes `organization_id`. Tenant scoping is enforced on the backend via authenticated session context (`get_current_membership`) and database foreign keys/indexes — never relying on frontend filtering.
4. **Canonical Model Independence**: The canonical financial data model is decoupled from SAP ECC (`BKPF`, `BSEG`, `EKKO`, `EKPO`, `RBKP`, `LFA1`, etc.) and SAP S/4HANA (`ACDOCA`, CDS views) table layouts via a dedicated Source Adapter layer.
5. **Extensible Detection Foundation**: Analysis runs, findings, evidence records, and recovery cases are first-class entities ready for Phase 2 automated detection engines (Duplicate Payments, Price Variance, GR/IR Mismatch, Missing Credit Notes, Missed Cash Discounts) powered by Celery + Redis workers.

---

## 2. High-Level System Architecture

```
+-------------------------------------------------------------------+
|                   Next.js 15 App Router Frontend                  |
|   TypeScript • Tailwind CSS • shadcn/ui • Recharts • TanStack     |
+---------------------------------+---------------------------------+
                                  | HTTPS / REST JSON + HttpOnly Cookie
+---------------------------------v---------------------------------+
|                      FastAPI Application Layer                    |
|  Auth (Argon2id + Sessions) • RBAC • Rate Limiter • Audit Logger  |
|  SAP Import Pipeline • Source Adapters • Dashboard & Findings API |
+----------------+--------------------------------+-----------------+
                 | SQLAlchemy 2.0 + Alembic       | Celery Task Queue (Phase 2 ready)
+----------------v----------------+      +--------v-----------------+
|     PostgreSQL 16 Database      |      |     Redis 7 Broker       |
| Multi-tenant Canonical & Audit  |      |   + Celery Workers       |
+---------------------------------+      +--------------------------+
```

---

## 3. Repository Structure

```
MONEYLeak HUNTER/
├── backend/
│   ├── alembic/                 # Database migrations
│   ├── app/
│   │   ├── adapters/            # SAP ECC & S/4HANA source adapter metadata & mapping presets
│   │   ├── api/                 # Versioned REST API routers (/api/v1/...)
│   │   ├── core/                # Config, database, security (Argon2id, sessions, RBAC, rate limit)
│   │   ├── models/              # SQLAlchemy 2.0 ORM models (multi-tenant + canonical + audit)
│   │   ├── schemas/             # Pydantic v2 request/response DTOs
│   │   ├── services/            # Import engine, validators, demo seeder, audit logger, dashboard
│   │   ├── workers/             # Celery app & placeholder tasks for Phase 2 async jobs
│   │   └── main.py              # FastAPI app factory, middleware, security headers
│   ├── tests/                   # Pytest unit, integration, import, and security test suites
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/                 # Next.js App Router pages (auth, main app, admin)
│   │   ├── components/          # Reusable UI primitives, layout shell, import wizard, charts
│   │   ├── lib/                 # API client, auth context, formatting utilities, types
│   │   └── styles/              # Enterprise design tokens & custom scrollbar styles
│   ├── tests/                   # Playwright E2E tests
│   ├── Dockerfile
│   └── package.json
├── docs / *.md                  # Architecture, Schema, API, Import, SAP Mappings, Security, QA
├── docker-compose.yml
└── .env.example
```

---

## 4. Multi-Tenant Isolation Strategy

- **Identity & Membership**: A user authenticates once and receives an opaque cryptographically random session token stored as a SHA-256 hash in `user_sessions` and delivered via an `HttpOnly`, `SameSite=Lax` cookie (`mlh_session`) or `Authorization: Bearer` header.
- **Organization Context**: Every protected API endpoint resolves `(user, membership, organization_id, role_permissions)` server-side. Cross-tenant resource access checks `resource.organization_id == membership.organization_id` and returns `404 Not Found` (preventing tenant resource enumeration) or `403 Forbidden`.
- **Database Constraints**: Composite uniqueness constraints (e.g., `(organization_id, supplier_code)`, `(organization_id, code)` on `company_codes`, `(organization_id, file_sha256, data_category)` for duplicate-import detection) prevent cross-tenant collisions.

---

## 5. Data Import Lifecycle (11-Step Pipeline)

1. **Select Category**: Choose one of 11 SAP financial data categories and inspect/download its CSV template.
2. **Upload File**: Validate extension (`.csv`/`.xlsx`), MIME type, size limit, formula-injection safety, and SHA-256 duplicate check. Store raw file safely outside web root.
3. **Inspect File**: Parse headers, row count, encoding, and detect column types without executing any spreadsheet formulas or macros (`openpyxl` with `data_only=True, read_only=True`).
4. **Map Columns**: Auto-match headers against canonical fields and SAP ECC/S4HANA aliases; user reviews/overrides mapping and may save reusable mapping templates.
5. **Preview Sample Rows**: Inspect first 10 mapped rows side-by-side with original source headers.
6. **Validate Records**: Run strict canonical schema validation (required fields, decimal amounts, ISO currencies, ISO/SAP dates, duplicate keys) on every row.
7. **Review Counts**: Display total rows, valid rows, invalid rows, and duplicate warnings.
8. **Inspect Detailed Errors**: Row-by-row, field-level error diagnostics — invalid rows are never silently discarded.
9. **Explicit Confirmation**: User explicitly confirms import (or rejects the batch).
10. **Persist Canonical & Source Records**: Valid rows are atomically written into `source_records` (original raw JSON), `normalized_records` (canonical normalized JSON with source file/row pointer), and the target canonical entity table.
11. **Import Summary & History**: Batch transitions to `COMPLETED` (or `COMPLETED_WITH_ERRORS`), logged in `audit_logs`, with full history and safe retry capability.
