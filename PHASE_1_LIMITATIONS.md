# MoneyLeak Hunter — Phase 1 Scope & Limitations

In accordance with commercial engineering transparency, the following capabilities are **explicitly outside Phase 1** and marked as planned in the UI:

1. **Automated Financial Leakage Detection Engines (Planned for Phase 2)**
   - Phase 1 builds the canonical financial model, `analysis_runs`, `findings`, `evidence_records`, `recovery_cases`, and Celery/Redis worker architecture.
   - Automated algorithmic execution of Duplicate Payment fuzzy-matching, Price Variance, GR/IR 3-way match, Missing Credit Note aging, and Missed Cash Discount engines is scheduled for Phase 2.
   - Findings displayed in the default evaluation workspace are clearly labeled `DEMO DATA` and can be cleared or reset at any time.

2. **Live SAP Connectors (Planned for Phase 3)**
   - Phase 1 supports CSV and Excel (`.xlsx`) file imports only.
   - Read-only SAP OData/CDS View API connectors and SFTP drop-zone watchers are planned for future phases. Direct SAP production database connections and SAP writes are permanently prohibited by product design.

3. **Multi-Currency FX Consolidation (Planned for Phase 2)**
   - Phase 1 strictly prevents aggregating different currencies without an explicit exchange rate. Executive KPIs and charts display one currency at a time alongside an unconverted Multi-Currency Exposure Ledger.
   - Audited FX rate table imports for consolidated board reporting are planned for Phase 2.

4. **Enterprise SSO & Automated PDF Dossiers (Planned for Phase 2)**
   - Phase 1 implements secure local Argon2id authentication and CSV findings export.
   - SAML 2.0 / OIDC SSO (Entra ID / Okta) and Board-ready PDF audit packs are planned for Phase 2.

5. **Local Non-Docker Development Database**
   - `docker-compose.yml` configures PostgreSQL 16, Redis 7, and Celery workers for production-like environments.
   - On workstations without Docker/PostgreSQL installed locally, the backend supports SQLite via `DATABASE_URL` while preserving identical SQLAlchemy 2.0 models, Alembic migrations, foreign keys, and `NUMERIC(18, 4)` decimal types.
