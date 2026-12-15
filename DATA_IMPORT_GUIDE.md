# MoneyLeak Hunter — SAP Data Import Guide (Phase 1)

## 1. Supported File Formats & Safety Rules

- **Allowed Extensions**: `.csv` (UTF-8 / Latin-1, comma or semicolon delimited) and `.xlsx` (Office Open XML).
- **Maximum File Size**: `25 MB` per upload (configurable via `MAX_UPLOAD_SIZE_MB`).
- **Formula & Macro Protection**: Workbooks are opened in `read_only=True, data_only=True` mode so spreadsheet formulas and VBA macros are never executed. Cells starting with formula injection payloads (`=CMD|...`, `@SUM(...)`, etc.) are flagged as validation errors and blocked from canonical import.
- **Duplicate Import Prevention**: Every uploaded file is SHA-256 hashed. Re-uploading an identical file for the same category returns `409 Conflict` unless the user explicitly checks *Allow intentional re-import* or uses **Safe Retry** from Import History.
- **Zero Silent Data Loss**: Invalid rows are persisted in `source_records` with `validation_status='INVALID'` and full field-level error diagnostics.

## 2. The 11 Supported Data Categories

1. **Suppliers** (`suppliers`) — Key: `supplier_id`
2. **Purchase Orders** (`purchase_orders`) — Key: `po_number`
3. **Purchase Order Items** (`purchase_order_items`) — Key: `po_number + po_item`
4. **Goods Receipts** (`goods_receipts`) — Key: `material_document + document_year + document_item`
5. **Supplier Invoices** (`supplier_invoices`) — Key: `invoice_id`
6. **Invoice Items** (`invoice_items`) — Key: `invoice_id + invoice_item`
7. **Accounting Documents** (`accounting_documents`) — Key: `accounting_document + fiscal_year + company_code`
8. **Payments** (`payments`) — Key: `payment_id`
9. **Returns** (`returns`) — Key: `return_document + po_number + po_item`
10. **Credit Notes** (`credit_notes`) — Key: `credit_note_id`
11. **Payment Terms** (`payment_terms`) — Key: `payment_term_code`

Downloadable CSV templates with example rows are available directly in the UI under **SAP Data Center → Data Imports** or via `GET /api/v1/imports/categories/{key}/template`.

## 3. Accepted Data Formats

- **Dates**: `YYYY-MM-DD` (ISO 8601), `YYYYMMDD` (native SAP export), `DD.MM.YYYY` (European SAP GUI), `YYYY/MM/DD`, `MM/DD/YYYY`.
- **Monetary Amounts & Quantities**: Fixed-precision decimal strings (`12500.50`, `12,500.50`, or `12.500,50`). Non-numeric strings, `NaN`, and `Infinity` are rejected.
- **Currencies**: ISO 4217 3-letter codes (`EUR`, `USD`, `GBP`, `CHF`, `PLN`, `CZK`, `SEK`, `NOK`, `DKK`, `JPY`, `CAD`, `AUD`, `CNY`, `TRY`, `MXN`, `INR`, `BRL`, `HUF`, `RON`).
- **Countries**: ISO 3166-1 alpha-2 codes (`DE`, `US`, `GB`, `FR`, `IT`, `CH`, `PL`, etc.).
