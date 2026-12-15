# SAP ECC 6.0 Source Mapping Reference

MoneyLeak Hunter's canonical financial data model does **not** depend directly on SAP ECC table names. Instead, the Source Adapter layer (`backend/app/adapters/sap_adapters.py`) maps exported CSV/XLSX extracts from SAP ECC tables to canonical entities.

## Primary SAP ECC Source Tables

| Canonical Entity | Primary SAP ECC Tables | Key Field Mappings (SAP → Canonical) |
|---|---|---|
| **Suppliers** | `LFA1`, `LFB1` | `LIFNR` → `supplier_id`, `NAME1` → `supplier_name`, `LAND1` → `country`, `STCEG`/`STCD1` → `tax_identifier`, `WAERS` → `currency`, `ZTERM` → `payment_terms` |
| **Purchase Orders** | `EKKO` | `EBELN` → `po_number`, `LIFNR` → `supplier_id`, `BUKRS` → `company_code`, `WAERS` → `currency`, `BEDAT` → `document_date`, `ZTERM` → `payment_terms` |
| **Purchase Order Items** | `EKPO` (+ `EKKO`) | `EBELN` → `po_number`, `EBELP` → `po_item`, `WERKS` → `plant`, `MATNR` → `material_number`, `MENGE` → `quantity`, `MEINS` → `unit_of_measure`, `NETPR` → `net_unit_price` |
| **Goods Receipts** | `MKPF`, `MSEG`, `EKBE` | `MBLNR` → `material_document`, `MJAHR` → `document_year`, `ZEILE` → `document_item`, `EBELN` → `po_number`, `EBELP` → `po_item`, `MENGE` → `quantity`, `BUDAT` → `posting_date`, `BWART` → `movement_type`, `SMBLN` → `reversal_reference` |
| **Supplier Invoices** | `RBKP`, `BSIK`, `BKPF` | `BELNR` → `invoice_id`, `LIFNR` → `supplier_id`, `XBLNR` → `invoice_reference`, `BLDAT` → `invoice_date`, `BUKRS` → `company_code`, `RMWWR` → `gross_amount`, `WMWST` → `tax_amount`, `WAERS` → `currency` |
| **Invoice Items** | `RSEG` | `BELNR` → `invoice_id`, `BUZEI` → `invoice_item`, `EBELN` → `po_number`, `EBELP` → `po_item`, `MATNR` → `material_number`, `MENGE` → `quantity`, `WRBTR` → `line_amount` |
| **Accounting Documents** | `BKPF`, `BSEG` | `BELNR` → `accounting_document`, `GJAHR` → `fiscal_year`, `BUKRS` → `company_code`, `BLART` → `document_type`, `BUDAT` → `posting_date`, `BLDAT` → `document_date`, `WRBTR` → `amount`, `SHKZG` → `debit_credit_indicator`, `STBLG` → `reversal_document` |
| **Payments** | `REGUH`, `REGUP`, `BSAK` | `VBLNR` → `payment_id`, `LIFNR` → `supplier_id`, `BELNR` → `accounting_document`, `XBLNR` → `invoice_reference`, `LAUFD`/`AUGDT` → `payment_date`, `RWBTR`/`WRBTR` → `amount`, `BUKRS` → `company_code` |
| **Returns** | `MKPF`, `MSEG` (BWART 122/161) | `MBLNR` → `return_document`, `LIFNR` → `supplier_id`, `EBELN` → `po_number`, `EBELP` → `po_item`, `MENGE` → `quantity`, `BUDAT` → `posting_date`, `GRUND` → `reason_code` |
| **Credit Notes** | `RBKP`, `BKPF` (BLART KG / Credit Indicator) | `BELNR` → `credit_note_id`, `LIFNR` → `supplier_id`, `REBZG`/`XBLNR` → `original_invoice_reference`, `RMWWR`/`WRBTR` → `amount`, `BUDAT` → `posting_date` |
| **Payment Terms** | `T052` | `ZTERM` → `payment_term_code`, `ZPRZ1` → `discount_percentage`, `ZTAG1` → `discount_days`, `ZTAG3` → `net_due_days` |

## Important ECC Landscape Caveats

- **Custom Z-Tables & Append Structures**: Many manufacturing ECC installations extend `LFA1`, `EKPO`, or `RBKP` with custom `ZZ*` fields or store rebate agreements in custom `Z*` tables. Use reusable Organization Mapping Templates in the Import Center to bind custom columns cleanly.
- **Reversals & Credit Memos**: Always export reversal reference fields (`STBLG`, `SMBLN`) and movement types (`102` GR reversal, `122` return to vendor) so future Phase 2 engines never flag reversed items as false-positive leakage.
- **Data Archiving (`SARA`)**: Historical fiscal years archived out of `BSEG`/`MSEG` must be extracted from archive read views if included in audit scope.
- **Zero Live SAP Connection**: Phase 1 strictly prohibits connecting to SAP ECC production databases.
