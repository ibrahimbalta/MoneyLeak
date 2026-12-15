# SAP S/4HANA Source Mapping Reference

MoneyLeak Hunter supports **SAP S/4HANA** (On-Premise 1909–2023+ and Cloud) through the same canonical financial model and Source Adapter layer (`backend/app/adapters/sap_adapters.py`).

## Primary SAP S/4HANA Sources (Tables & CDS Views)

| Canonical Entity | S/4HANA Tables / Views | Recommended CDS Views / APIs (Reference) | Notes |
|---|---|---|---|
| **Accounting Documents** | `ACDOCA`, `BKPF` | `I_JournalEntryItem`, `I_JournalEntry` | Filter by leading ledger `RLDNR = '0L'` to avoid duplicating parallel ledger entries (IFRS/Local GAAP). |
| **Suppliers** | `BUT000`, `LFA1`, `LFB1` | `I_Supplier`, `I_BusinessPartner` | Customer-Vendor Integration (CVI) maps `LIFNR` to Business Partner `PARTNER`. |
| **Purchase Orders & Items** | `EKKO`, `EKPO` | `I_PurchaseOrderAPI01`, `I_PurchaseOrderItemAPI01` | Core MM purchasing tables remain structurally aligned with ECC with extended field lengths (e.g., 40-char `MATNR`). |
| **Goods Receipts & Returns** | `MATDOC` | `I_MaterialDocumentItem_2` | `MATDOC` replaces `MKPF`/`MSEG` in S/4HANA. Compatibility views may still be used in legacy SE16N exports. |
| **Supplier Invoices & Items** | `RBKP`, `RSEG`, `ACDOCA` | `I_SupplierInvoiceAPI01`, `I_SuplrInvcItemPurOrdRefAPI01` | Direct FI invoices (KR) appear in `ACDOCA`/`BKPF`; MM-IV invoices (RE) appear in `RBKP`/`RSEG` and `ACDOCA`. |
| **Payments** | `REGUH`, `REGUP`, `ACDOCA` | `I_JournalEntryItem` (Clearing docs) | Export clearing document (`AUGBL`) and payment run date (`LAUFD`). |
| **Payment Terms** | `T052` | `I_PaymentTerms` | Export `ZTERM`, `ZPRZ1`, `ZTAG1`, `ZTAG3`. |

## S/4HANA Implementation Caveats

- **Multi-Ledger `ACDOCA` Deduplication**: Exporting `ACDOCA` without filtering `RLDNR` (Ledger) will duplicate monetary lines across leading and non-leading ledgers. Always restrict extracts to the leading ledger.
- **Currency Columns**: `ACDOCA` exposes Transaction Currency (`RWCUR`/`WSL`), Company Code Currency (`RHCUR`/`HSL`), and Global Currency (`RKCUR`/`KSL`). Map Transaction Currency (`RWCUR`/`WSL`) consistently to prevent unintended FX distortion.
- **Phase 1 Policy**: No live RFC, OData, or HANA database connection is implemented in Phase 1. All data enters via validated CSV/XLSX extracts.
