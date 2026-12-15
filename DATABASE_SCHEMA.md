# MoneyLeak Hunter — Database Schema (Phase 1)

All tables use **UUID primary keys**, `created_at` / `updated_at` UTC timestamps, and explicit foreign keys. Every organization-owned table includes an indexed `organization_id` foreign key (`ON DELETE CASCADE`) for strict tenant isolation.

Monetary columns use **`NUMERIC(18, 4)`** (fixed-precision decimal) — floating-point types are never used for financial values.

## 1. Identity, Tenancy & RBAC

| Table | Purpose | Key Constraints / Indexes |
|---|---|---|
| `organizations` | Tenant root entity (SAP landscape type, default currency, demo flag) | `UNIQUE(slug)` |
| `users` | Global user identities with Argon2id `password_hash` | `UNIQUE(email)` |
| `roles` | System RBAC roles (`ORG_ADMIN`, `FINANCE_MANAGER`, `AP_ANALYST`, `AUDITOR`, `READ_ONLY_VIEWER`) | `UNIQUE(code)` |
| `permissions` | Granular backend permission codes | `UNIQUE(code)` |
| `role_permissions` | Role-to-permission join table | `UNIQUE(role_id, permission_id)` |
| `organization_memberships` | Binds user to organization and role | `UNIQUE(organization_id, user_id)` |
| `user_sessions` | SHA-256 hashed opaque session tokens, expiration & revocation | `UNIQUE(token_hash)`, `INDEX(expires_at)` |
| `password_reset_tokens` | Single-use hashed reset tokens | `UNIQUE(token_hash)` |

## 2. Master Data & Organizational Structure

| Table | Purpose | Key Constraints |
|---|---|---|
| `company_codes` | SAP `BUKRS` legal entities | `UNIQUE(organization_id, code)` |
| `plants` | SAP `WERKS` manufacturing plants linked to `company_codes` | `UNIQUE(organization_id, code)` |
| `suppliers` | Canonical vendor master (`supplier_id`, `supplier_name`, `country`, `tax_identifier`, `currency`, `payment_terms`) | `UNIQUE(organization_id, supplier_id)` |
| `payment_terms` | Canonical `T052` terms (`discount_percentage`, `discount_days`, `net_due_days`) | `UNIQUE(organization_id, payment_term_code)` |

## 3. SAP Data Import & Provenance Layer

| Table | Purpose |
|---|---|
| `import_batches` | Tracks batch status (`UPLOADED` → `MAPPED` → `VALIDATED` → `CONFIRMED` → `COMPLETED`/`COMPLETED_WITH_ERRORS`/`REJECTED`), row counts, validation errors, and `retry_of_batch_id`. |
| `import_files` | Stores file metadata, SHA-256 hash (for duplicate import prevention), detected columns, MIME type, size, and storage path. |
| `import_column_mappings` | Per-batch mappings and reusable organization mapping templates. |
| `source_records` | Immutable raw JSON payload of every uploaded row (both `VALID` and `INVALID` — invalid rows are never silently discarded). |
| `normalized_records` | Canonical normalized JSON linked to `source_record_id`, `import_file_id`, `source_row_number`, and `canonical_entity_id`. |

## 4. Canonical Financial Transaction Model

All tables retain `organization_id`, `source_file_id`, `source_row_number`, and `is_demo`:

- `purchase_orders` (`po_number`, `supplier_id`, `company_code`, `plant`, `currency`, `document_date`, `total_net_value`)
- `purchase_order_items` (`po_number`, `po_item`, `supplier_id`, `company_code`, `plant`, `material_number`, `quantity`, `unit_of_measure`, `net_unit_price`, `currency`, `document_date`)
- `goods_receipts` (`material_document`, `document_year`, `document_item`, `po_number`, `po_item`, `quantity`, `unit_of_measure`, `posting_date`, `movement_type`, `reversal_reference`)
- `supplier_invoices` (`invoice_id`, `supplier_id`, `invoice_reference`, `invoice_date`, `company_code`, `net_amount`, `tax_amount`, `gross_amount`, `currency`, `purchase_order_reference`, `is_reversed`)
- `invoice_items` (`invoice_id`, `invoice_item`, `po_number`, `po_item`, `material_number`, `quantity`, `unit_of_measure`, `unit_price`, `line_amount`, `currency`)
- `accounting_documents` (`accounting_document`, `fiscal_year`, `company_code`, `document_type`, `posting_date`, `document_date`, `supplier_id`, `reference_number`, `amount`, `currency`, `debit_credit_indicator`, `reversal_document`)
- `payments` (`payment_id`, `supplier_id`, `accounting_document`, `invoice_reference`, `payment_date`, `amount`, `currency`, `company_code`)
- `returns` (`return_document`, `supplier_id`, `po_number`, `po_item`, `quantity`, `posting_date`, `reason_code`)
- `credit_notes` (`credit_note_id`, `supplier_id`, `original_invoice_reference`, `amount`, `currency`, `posting_date`, `company_code`)

## 5. Findings, Evidence, Recovery & Audit Trail

- `analysis_runs`: Execution metadata for Phase 2 detection jobs and demo baseline runs.
- `findings`: Check-constrained statuses (`POTENTIAL`, `UNDER_REVIEW`, `VALIDATED`, `RECOVERY_REQUESTED`, `RECOVERED`, `REJECTED`, `CLOSED`), separate `potential_amount`, `validated_amount`, `recoverable_amount`, `recovered_amount`, `confidence_score`, `detection_rule`, and `source_document_references`.
- `evidence_records`: Links each finding to exact SAP document numbers, tables, source files, and row numbers.
- `recovery_cases`: Supplier recovery tracking linked to `findings`.
- `audit_logs`: Immutable record of security & operational actions with redacted secret protection.
