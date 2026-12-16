"""
SAP ECC and SAP S/4HANA Source Adapter Definitions.

The canonical MoneyLeak Hunter financial data model is intentionally independent
of SAP table names. These adapter definitions document and power auto-mapping
heuristics for CSV/XLSX extracts exported from SAP ECC and SAP S/4HANA systems.
"""

from typing import Any

SAP_ECC_ADAPTER: dict[str, Any] = {
    "system_type": "SAP_ECC",
    "display_name": "SAP ECC 6.0 (EHP 0–8)",
    "integration_mode": "FILE_IMPORT_ONLY_PHASE_1",
    "live_connection_supported": False,
    "tables": {
        "BKPF": {"description": "Accounting Document Header", "canonical": "accounting_documents"},
        "BSEG": {"description": "Accounting Document Segment", "canonical": "accounting_documents"},
        "BSIK": {"description": "Accounting: Secondary Index for Vendors (Open Items)", "canonical": "supplier_invoices"},
        "BSAK": {"description": "Accounting: Secondary Index for Vendors (Cleared Items)", "canonical": "payments"},
        "EKKO": {"description": "Purchasing Document Header", "canonical": "purchase_orders"},
        "EKPO": {"description": "Purchasing Document Item", "canonical": "purchase_order_items"},
        "EKBE": {"description": "History per Purchasing Document", "canonical": "goods_receipts"},
        "RBKP": {"description": "Document Header: Invoice Receipt (MM-IV)", "canonical": "supplier_invoices"},
        "RSEG": {"description": "Document Item: Incoming Invoice", "canonical": "invoice_items"},
        "MKPF": {"description": "Header: Material Document", "canonical": "goods_receipts"},
        "MSEG": {"description": "Document Segment: Material", "canonical": "goods_receipts"},
        "LFA1": {"description": "Vendor Master (General Section)", "canonical": "suppliers"},
        "LFB1": {"description": "Vendor Master (Company Code)", "canonical": "suppliers"},
        "REGUH": {"description": "Settlement Data from Payment Program (Header)", "canonical": "payments"},
        "REGUP": {"description": "Processed Items from Payment Program", "canonical": "payments"},
        "T052": {"description": "Terms of Payment", "canonical": "payment_terms"},
    },
    "caveats": [
        "Customer-specific Z-tables and custom append fields may alter column layouts.",
        "Classic vs. New GL ledger configurations affect BSEG/FAGLFLEXA reconciliation.",
        "Document archiving (SARA) may move historical periods out of primary tables.",
        "Reversal documents (STBLG / STJAH) and credit memos (SHKZG='S' or BLART='KG') must be preserved.",
    ],
}

SAP_S4HANA_ADAPTER: dict[str, Any] = {
    "system_type": "SAP_S4HANA",
    "display_name": "SAP S/4HANA (1909 – 2023+ / Cloud)",
    "integration_mode": "FILE_IMPORT_ONLY_PHASE_1",
    "live_connection_supported": False,
    "tables": {
        "ACDOCA": {"description": "Universal Journal Entry Line Items", "canonical": "accounting_documents"},
        "BKPF": {"description": "Accounting Document Header", "canonical": "accounting_documents"},
        "EKKO": {"description": "Purchasing Document Header", "canonical": "purchase_orders"},
        "EKPO": {"description": "Purchasing Document Item", "canonical": "purchase_order_items"},
        "MATDOC": {"description": "Material Documents (replaces MKPF/MSEG)", "canonical": "goods_receipts"},
        "RBKP": {"description": "Document Header: Invoice Receipt", "canonical": "supplier_invoices"},
        "RSEG": {"description": "Document Item: Incoming Invoice", "canonical": "invoice_items"},
        "BUT000 / LFA1": {"description": "Business Partner / Vendor Master", "canonical": "suppliers"},
        "REGUH / REGUP": {"description": "Payment Run Header & Items", "canonical": "payments"},
        "T052": {"description": "Terms of Payment", "canonical": "payment_terms"},
    },
    "cds_views": [
        "I_JournalEntryItem",
        "I_PurchaseOrderAPI01",
        "I_PurchaseOrderItemAPI01",
        "I_MaterialDocumentItem_2",
        "I_SupplierInvoiceAPI01",
        "I_Supplier",
        "I_PaymentTerms",
    ],
    "caveats": [
        "Business Partner (BP / CVI) unification may map multiple vendor roles to one BP number.",
        "ACDOCA contains multiple ledgers (RLDNR); always filter to the leading ledger (typically 0L).",
        "MATDOC replaces MKPF/MSEG in S/4HANA; compatibility views may still be exported in some landscapes.",
        "Custom CDS extensions and company-code-specific document types vary by customer implementation.",
    ],
}

# Field alias map (lowercase normalized header -> canonical field name)
SAP_FIELD_ALIASES: dict[str, list[str]] = {
    "supplier_id": ["supplier_id", "lifnr", "vendor", "vendor_id", "vendor_number", "supplier", "supplier_code", "business_partner"],
    "supplier_name": ["supplier_name", "name1", "vendor_name", "name", "supplier_desc"],
    "country": ["country", "land1", "country_key", "country_code", "supplier_country", "vendor_country"],
    "tax_identifier": ["tax_identifier", "stcd1", "stceg", "vat_id", "tax_id", "vat_number"],
    "currency": ["currency", "waers", "waerk", "curr", "currency_code", "doc_currency"],
    "payment_terms": ["payment_terms", "zterm", "pay_terms", "payment_term_code"],
    "po_number": ["po_number", "ebeln", "purchase_order", "purchasing_document", "po_no"],
    "po_item": ["po_item", "ebelp", "item", "po_line", "line_item"],
    "company_code": ["company_code", "bukrs", "comp_code", "cocd", "department_id", "dept_id", "entity_code"],
    "plant": ["plant", "werks", "plant_code"],
    "material_number": ["material_number", "matnr", "material", "sku", "part_number"],
    "quantity": ["quantity", "menge", "qty", "order_qty", "gr_qty"],
    "unit_of_measure": ["unit_of_measure", "meins", "uom", "unit", "order_unit"],
    "net_unit_price": ["net_unit_price", "netpr", "unit_price", "net_price", "price"],
    "document_date": ["document_date", "bedat", "bldat", "doc_date", "po_date"],
    "material_document": ["material_document", "mblnr", "mat_doc", "gr_document", "gr_number"],
    "document_year": ["document_year", "mjahr", "gjahr", "fiscal_year", "year"],
    "document_item": ["document_item", "zeile", "buzei", "doc_item"],
    "posting_date": ["posting_date", "budat", "post_date"],
    "movement_type": ["movement_type", "bwart", "mvt_type", "mvt"],
    "reversal_reference": ["reversal_reference", "smbln", "stblg", "reversal_doc", "rev_ref"],
    "invoice_id": ["invoice_id", "belnr", "invoice_number", "inv_id", "document_number"],
    "invoice_reference": ["invoice_reference", "xblnr", "ref_doc_no", "vendor_invoice_no", "invoice_ref", "reference", "invoice_id"],
    "invoice_date": ["invoice_date", "bldat", "inv_date"],
    "net_amount": ["net_amount", "netwr", "net_amt", "amount_net", "invoice_amount"],
    "tax_amount": ["tax_amount", "wmwst", "mwsts", "tax_amt", "vat_amount"],
    "gross_amount": ["gross_amount", "rmwwr", "wrbtr", "total_amount", "gross_amt", "invoice_amount"],
    "purchase_order_reference": ["purchase_order_reference", "ebeln", "po_ref", "po_number"],
    "invoice_item": ["invoice_item", "buzei", "inv_item", "item_no"],
    "unit_price": ["unit_price", "netpr", "inv_unit_price", "price"],
    "line_amount": ["line_amount", "wrbtr", "netwr", "item_amount"],
    "accounting_document": ["accounting_document", "belnr", "doc_no", "fi_doc", "journal_entry"],
    "fiscal_year": ["fiscal_year", "gjahr", "year"],
    "document_type": ["document_type", "blart", "doc_type"],
    "reference_number": ["reference_number", "xblnr", "reference", "ref_no"],
    "amount": ["amount", "wrbtr", "dmbtr", "rwbtr", "payment_amount", "credit_amount"],
    "debit_credit_indicator": ["debit_credit_indicator", "shkzg", "dr_cr", "dc_ind"],
    "reversal_document": ["reversal_document", "stblg", "rev_doc"],
    "payment_id": ["payment_id", "vblnr", "pay_doc", "payment_number", "payment_ref"],
    "payment_date": ["payment_date", "laufd", "zfbdt", "augdt", "pay_date"],
    "return_document": ["return_document", "mblnr", "return_doc", "rma_number"],
    "reason_code": ["reason_code", "grund", "return_reason"],
    "credit_note_id": ["credit_note_id", "belnr", "credit_memo_id", "cn_id"],
    "original_invoice_reference": ["original_invoice_reference", "rebzg", "xblnr", "orig_inv_ref", "invoice_reference"],
    "payment_term_code": ["payment_term_code", "zterm", "term_code"],
    "discount_percentage": ["discount_percentage", "zprz1", "cash_discount_pct", "discount_pct"],
    "discount_days": ["discount_days", "ztag1", "cash_discount_days"],
    "net_due_days": ["net_due_days", "ztag3", "ztag2", "net_days", "due_days"],
    "total_net_value": ["total_net_value", "rlwrt", "total_value", "net_value"],
    "description": ["description", "text1", "term_desc"],
}


def get_sap_adapters_summary() -> dict[str, Any]:
    return {
        "ecc": SAP_ECC_ADAPTER,
        "s4hana": SAP_S4HANA_ADAPTER,
    }
