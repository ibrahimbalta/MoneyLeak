import csv
import io
from typing import Any

SUPPORTED_CURRENCIES = {
    "EUR", "USD", "GBP", "CHF", "PLN", "CZK", "SEK", "NOK", "DKK",
    "JPY", "CAD", "AUD", "CNY", "TRY", "MXN", "INR", "BRL", "HUF", "RON",
    "ZAR", "AED", "SAR", "SGD", "HKD", "KRW", "NZD", "MYR", "THB",
    "IDR", "PHP", "ILS", "CLP", "COP", "PEN", "BGN", "RSD", "EGP", "MAD",
}


class FieldSpec(dict):
    pass


IMPORT_CATEGORIES: dict[str, dict[str, Any]] = {
    "suppliers": {
        "key": "suppliers",
        "name": "Suppliers",
        "description": "Vendor master records (SAP ECC LFA1/LFB1, S/4HANA BUT000/LFA1).",
        "sap_ecc_tables": ["LFA1", "LFB1"],
        "sap_s4_sources": ["BUT000", "LFA1", "I_Supplier"],
        "business_key": ["supplier_id"],
        "fields": [
            {"name": "supplier_id", "required": True, "type": "string", "description": "Unique SAP vendor / business partner ID (LIFNR)."},
            {"name": "supplier_name", "required": True, "type": "string", "description": "Legal vendor name (NAME1)."},
            {"name": "country", "required": False, "type": "country", "description": "ISO 3166-1 alpha-2 country code (LAND1), e.g., DE, US."},
            {"name": "tax_identifier", "required": False, "type": "string", "description": "VAT / Tax registration number (STCEG/STCD1)."},
            {"name": "currency", "required": True, "type": "currency", "description": "Default transaction currency ISO 4217 (WAERS)."},
            {"name": "payment_terms", "required": False, "type": "string", "description": "Default payment term code (ZTERM), e.g., NT30, 2N10."},
        ],
        "example_rows": [
            {"supplier_id": "V-10001", "supplier_name": "Bavaria Precision Alloys GmbH", "country": "DE", "tax_identifier": "DE289441203", "currency": "EUR", "payment_terms": "2N10"},
            {"supplier_id": "V-10002", "supplier_name": "Midwest Industrial Fasteners Inc.", "country": "US", "tax_identifier": "US-84-2291044", "currency": "USD", "payment_terms": "NT30"},
        ],
    },
    "purchase_orders": {
        "key": "purchase_orders",
        "name": "Purchase Orders",
        "description": "Purchasing document headers (SAP EKKO / I_PurchaseOrderAPI01).",
        "sap_ecc_tables": ["EKKO"],
        "sap_s4_sources": ["EKKO", "I_PurchaseOrderAPI01"],
        "business_key": ["po_number"],
        "fields": [
            {"name": "po_number", "required": True, "type": "string", "description": "Purchasing document number (EBELN)."},
            {"name": "supplier_id", "required": True, "type": "string", "description": "Vendor ID (LIFNR)."},
            {"name": "company_code", "required": True, "type": "string", "description": "SAP Company Code (BUKRS)."},
            {"name": "plant", "required": False, "type": "string", "description": "Primary manufacturing plant (WERKS)."},
            {"name": "currency", "required": True, "type": "currency", "description": "PO currency ISO 4217 (WAERS)."},
            {"name": "document_date", "required": True, "type": "date", "description": "PO document date (BEDAT), YYYY-MM-DD or YYYYMMDD."},
            {"name": "payment_terms", "required": False, "type": "string", "description": "Payment term code (ZTERM)."},
            {"name": "total_net_value", "required": False, "type": "decimal", "description": "Optional header net order value."},
        ],
        "example_rows": [
            {"po_number": "4500010001", "supplier_id": "V-10001", "company_code": "1000", "plant": "1010", "currency": "EUR", "document_date": "2026-01-12", "payment_terms": "2N10", "total_net_value": "48500.00"},
        ],
    },
    "purchase_order_items": {
        "key": "purchase_order_items",
        "name": "Purchase Order Items",
        "description": "Purchasing document line items with quantities and contracted net unit prices (SAP EKPO).",
        "sap_ecc_tables": ["EKPO", "EKKO"],
        "sap_s4_sources": ["EKPO", "I_PurchaseOrderItemAPI01"],
        "business_key": ["po_number", "po_item"],
        "fields": [
            {"name": "po_number", "required": True, "type": "string", "description": "Purchasing document number (EBELN)."},
            {"name": "po_item", "required": True, "type": "string", "description": "Line item number (EBELP), e.g., 00010."},
            {"name": "supplier_id", "required": True, "type": "string", "description": "Vendor ID (LIFNR)."},
            {"name": "company_code", "required": True, "type": "string", "description": "SAP Company Code (BUKRS)."},
            {"name": "plant", "required": False, "type": "string", "description": "Receiving plant (WERKS)."},
            {"name": "material_number", "required": False, "type": "string", "description": "Material / part number (MATNR)."},
            {"name": "quantity", "required": True, "type": "decimal", "description": "Ordered quantity (MENGE)."},
            {"name": "unit_of_measure", "required": True, "type": "string", "description": "Order unit of measure (MEINS), e.g., EA, KG."},
            {"name": "net_unit_price", "required": True, "type": "decimal", "description": "Contracted net unit price (NETPR)."},
            {"name": "currency", "required": True, "type": "currency", "description": "Currency ISO 4217 (WAERS)."},
            {"name": "document_date", "required": True, "type": "date", "description": "PO document date (BEDAT)."},
        ],
        "example_rows": [
            {"po_number": "4500010001", "po_item": "00010", "supplier_id": "V-10001", "company_code": "1000", "plant": "1010", "material_number": "MAT-ALU-7075", "quantity": "250.000", "unit_of_measure": "KG", "net_unit_price": "194.0000", "currency": "EUR", "document_date": "2026-01-12"},
        ],
    },
    "goods_receipts": {
        "key": "goods_receipts",
        "name": "Goods Receipts",
        "description": "Material document goods receipt postings and reversals (SAP MKPF/MSEG/EKBE or S/4HANA MATDOC).",
        "sap_ecc_tables": ["MKPF", "MSEG", "EKBE"],
        "sap_s4_sources": ["MATDOC", "I_MaterialDocumentItem_2"],
        "business_key": ["material_document", "document_year", "document_item"],
        "fields": [
            {"name": "material_document", "required": True, "type": "string", "description": "Material document number (MBLNR)."},
            {"name": "document_year", "required": True, "type": "integer", "description": "Material document year (MJAHR)."},
            {"name": "document_item", "required": True, "type": "string", "description": "Item in material document (ZEILE)."},
            {"name": "po_number", "required": True, "type": "string", "description": "Reference purchase order (EBELN)."},
            {"name": "po_item", "required": True, "type": "string", "description": "Reference PO item (EBELP)."},
            {"name": "quantity", "required": True, "type": "decimal", "description": "Received quantity (MENGE)."},
            {"name": "unit_of_measure", "required": True, "type": "string", "description": "Unit of measure (MEINS)."},
            {"name": "posting_date", "required": True, "type": "date", "description": "Posting date (BUDAT)."},
            {"name": "movement_type", "required": True, "type": "string", "description": "SAP Movement Type (BWART), e.g., 101 GR, 102 Reversal."},
            {"name": "reversal_reference", "required": False, "type": "string", "description": "Original material document reversed (SMBLN), if any."},
        ],
        "example_rows": [
            {"material_document": "5000088101", "document_year": "2026", "document_item": "0001", "po_number": "4500010001", "po_item": "00010", "quantity": "250.000", "unit_of_measure": "KG", "posting_date": "2026-01-20", "movement_type": "101", "reversal_reference": ""},
        ],
    },
    "supplier_invoices": {
        "key": "supplier_invoices",
        "name": "Supplier Invoices",
        "description": "Incoming vendor invoice headers (SAP RBKP / BSIK / I_SupplierInvoiceAPI01).",
        "sap_ecc_tables": ["RBKP", "BSIK", "BKPF"],
        "sap_s4_sources": ["RBKP", "ACDOCA", "I_SupplierInvoiceAPI01"],
        "business_key": ["invoice_id"],
        "fields": [
            {"name": "invoice_id", "required": True, "type": "string", "description": "SAP invoice document number (BELNR)."},
            {"name": "supplier_id", "required": True, "type": "string", "description": "Vendor ID (LIFNR)."},
            {"name": "invoice_reference", "required": True, "type": "string", "description": "External vendor invoice number (XBLNR)."},
            {"name": "invoice_date", "required": True, "type": "date", "description": "Vendor invoice date (BLDAT)."},
            {"name": "company_code", "required": True, "type": "string", "description": "Company code (BUKRS)."},
            {"name": "net_amount", "required": True, "type": "decimal", "description": "Invoice net amount excluding tax."},
            {"name": "tax_amount", "required": False, "type": "decimal", "description": "Tax/VAT amount (WMWST). Defaults to 0.00."},
            {"name": "gross_amount", "required": True, "type": "decimal", "description": "Total gross invoice amount (RMWWR)."},
            {"name": "currency", "required": True, "type": "currency", "description": "Currency ISO 4217 (WAERS)."},
            {"name": "purchase_order_reference", "required": False, "type": "string", "description": "Primary PO reference (EBELN)."},
        ],
        "example_rows": [
            {"invoice_id": "5105600201", "supplier_id": "V-10001", "invoice_reference": "BPA-2026-00412", "invoice_date": "2026-01-22", "company_code": "1000", "net_amount": "48500.00", "tax_amount": "9215.00", "gross_amount": "57715.00", "currency": "EUR", "purchase_order_reference": "4500010001"},
        ],
    },
    "invoice_items": {
        "key": "invoice_items",
        "name": "Invoice Items",
        "description": "Incoming supplier invoice line items (SAP RSEG).",
        "sap_ecc_tables": ["RSEG"],
        "sap_s4_sources": ["RSEG", "I_SuplrInvcItemPurOrdRefAPI01"],
        "business_key": ["invoice_id", "invoice_item"],
        "fields": [
            {"name": "invoice_id", "required": True, "type": "string", "description": "SAP invoice document number (BELNR)."},
            {"name": "invoice_item", "required": True, "type": "string", "description": "Invoice line item number (BUZEI)."},
            {"name": "po_number", "required": False, "type": "string", "description": "Reference PO number (EBELN)."},
            {"name": "po_item", "required": False, "type": "string", "description": "Reference PO item (EBELP)."},
            {"name": "material_number", "required": False, "type": "string", "description": "Material number (MATNR)."},
            {"name": "quantity", "required": True, "type": "decimal", "description": "Invoiced quantity (MENGE)."},
            {"name": "unit_of_measure", "required": True, "type": "string", "description": "Unit of measure (MEINS)."},
            {"name": "unit_price", "required": True, "type": "decimal", "description": "Invoiced net unit price."},
            {"name": "line_amount", "required": True, "type": "decimal", "description": "Line item net amount (WRBTR)."},
            {"name": "currency", "required": True, "type": "currency", "description": "Currency ISO 4217 (WAERS)."},
        ],
        "example_rows": [
            {"invoice_id": "5105600201", "invoice_item": "0001", "po_number": "4500010001", "po_item": "00010", "material_number": "MAT-ALU-7075", "quantity": "250.000", "unit_of_measure": "KG", "unit_price": "194.0000", "line_amount": "48500.00", "currency": "EUR"},
        ],
    },
    "accounting_documents": {
        "key": "accounting_documents",
        "name": "Accounting Documents",
        "description": "General Ledger & AP journal entries (SAP ECC BKPF/BSEG, S/4HANA ACDOCA).",
        "sap_ecc_tables": ["BKPF", "BSEG"],
        "sap_s4_sources": ["ACDOCA", "BKPF", "I_JournalEntryItem"],
        "business_key": ["accounting_document", "fiscal_year", "company_code"],
        "fields": [
            {"name": "accounting_document", "required": True, "type": "string", "description": "Accounting document number (BELNR)."},
            {"name": "fiscal_year", "required": True, "type": "integer", "description": "Fiscal year (GJAHR)."},
            {"name": "company_code", "required": True, "type": "string", "description": "Company code (BUKRS)."},
            {"name": "document_type", "required": True, "type": "string", "description": "Document type (BLART), e.g., KR, RE, KZ, KG."},
            {"name": "posting_date", "required": True, "type": "date", "description": "Posting date (BUDAT)."},
            {"name": "document_date", "required": True, "type": "date", "description": "Document date (BLDAT)."},
            {"name": "supplier_id", "required": False, "type": "string", "description": "Vendor ID (LIFNR), if AP line."},
            {"name": "reference_number", "required": False, "type": "string", "description": "External reference (XBLNR)."},
            {"name": "amount", "required": True, "type": "decimal", "description": "Document currency amount (WRBTR/WSL)."},
            {"name": "currency", "required": True, "type": "currency", "description": "Currency ISO 4217 (WAERS/RWCUR)."},
            {"name": "debit_credit_indicator", "required": False, "type": "string", "description": "S (Debit) or H (Credit) (SHKZG)."},
            {"name": "reversal_document", "required": False, "type": "string", "description": "Reversal document number (STBLG), if reversed."},
        ],
        "example_rows": [
            {"accounting_document": "1900045120", "fiscal_year": "2026", "company_code": "1000", "document_type": "RE", "posting_date": "2026-01-23", "document_date": "2026-01-22", "supplier_id": "V-10001", "reference_number": "BPA-2026-00412", "amount": "57715.00", "currency": "EUR", "debit_credit_indicator": "H", "reversal_document": ""},
        ],
    },
    "payments": {
        "key": "payments",
        "name": "Payments",
        "description": "Cleared vendor payments and payment runs (SAP REGUH/REGUP/BSAK).",
        "sap_ecc_tables": ["REGUH", "REGUP", "BSAK"],
        "sap_s4_sources": ["REGUH", "REGUP", "ACDOCA"],
        "business_key": ["payment_id"],
        "fields": [
            {"name": "payment_id", "required": True, "type": "string", "description": "Payment document number (VBLNR)."},
            {"name": "supplier_id", "required": True, "type": "string", "description": "Vendor ID (LIFNR)."},
            {"name": "accounting_document", "required": True, "type": "string", "description": "Clearing FI accounting document (BELNR)."},
            {"name": "invoice_reference", "required": True, "type": "string", "description": "Paid vendor invoice reference (XBLNR)."},
            {"name": "payment_date", "required": True, "type": "date", "description": "Payment execution / clearing date (LAUFD/AUGDT)."},
            {"name": "amount", "required": True, "type": "decimal", "description": "Paid amount in transaction currency (RWBTR/WRBTR)."},
            {"name": "currency", "required": True, "type": "currency", "description": "Currency ISO 4217 (WAERS)."},
            {"name": "company_code", "required": True, "type": "string", "description": "Company code (BUKRS)."},
        ],
        "example_rows": [
            {"payment_id": "2000091001", "supplier_id": "V-10001", "accounting_document": "1500033201", "invoice_reference": "BPA-2026-00412", "payment_date": "2026-02-01", "amount": "56560.70", "currency": "EUR", "company_code": "1000"},
        ],
    },
    "returns": {
        "key": "returns",
        "name": "Returns",
        "description": "Return-to-vendor deliveries (SAP MSEG/MATDOC movement types 122, 161).",
        "sap_ecc_tables": ["MKPF", "MSEG"],
        "sap_s4_sources": ["MATDOC", "I_MaterialDocumentItem_2"],
        "business_key": ["return_document", "po_number", "po_item"],
        "fields": [
            {"name": "return_document", "required": True, "type": "string", "description": "Return material document number (MBLNR)."},
            {"name": "supplier_id", "required": True, "type": "string", "description": "Vendor ID (LIFNR)."},
            {"name": "po_number", "required": True, "type": "string", "description": "Original PO number (EBELN)."},
            {"name": "po_item", "required": True, "type": "string", "description": "Original PO item (EBELP)."},
            {"name": "quantity", "required": True, "type": "decimal", "description": "Returned quantity (MENGE)."},
            {"name": "posting_date", "required": True, "type": "date", "description": "Return posting date (BUDAT)."},
            {"name": "reason_code", "required": False, "type": "string", "description": "Return reason code (GRUND), e.g., QUALITY_DEFECT."},
        ],
        "example_rows": [
            {"return_document": "5000099401", "supplier_id": "V-10001", "po_number": "4500010001", "po_item": "00010", "quantity": "20.000", "posting_date": "2026-02-04", "reason_code": "QUALITY_DEFECT"},
        ],
    },
    "credit_notes": {
        "key": "credit_notes",
        "name": "Credit Notes",
        "description": "Vendor credit memos and adjustments (SAP RBKP/BKPF doc type KG).",
        "sap_ecc_tables": ["RBKP", "BKPF", "BSIK"],
        "sap_s4_sources": ["RBKP", "ACDOCA"],
        "business_key": ["credit_note_id"],
        "fields": [
            {"name": "credit_note_id", "required": True, "type": "string", "description": "Credit memo document ID (BELNR)."},
            {"name": "supplier_id", "required": True, "type": "string", "description": "Vendor ID (LIFNR)."},
            {"name": "original_invoice_reference", "required": True, "type": "string", "description": "Referenced invoice number (REBZG/XBLNR)."},
            {"name": "amount", "required": True, "type": "decimal", "description": "Credit note amount."},
            {"name": "currency", "required": True, "type": "currency", "description": "Currency ISO 4217 (WAERS)."},
            {"name": "posting_date", "required": True, "type": "date", "description": "Posting date (BUDAT)."},
            {"name": "company_code", "required": False, "type": "string", "description": "Company code (BUKRS)."},
        ],
        "example_rows": [
            {"credit_note_id": "5105699010", "supplier_id": "V-10001", "original_invoice_reference": "BPA-2026-00412", "amount": "3880.00", "currency": "EUR", "posting_date": "2026-02-10", "company_code": "1000"},
        ],
    },
    "payment_terms": {
        "key": "payment_terms",
        "name": "Payment Terms",
        "description": "Cash discount and net due day configurations (SAP T052).",
        "sap_ecc_tables": ["T052"],
        "sap_s4_sources": ["T052", "I_PaymentTerms"],
        "business_key": ["payment_term_code"],
        "fields": [
            {"name": "payment_term_code", "required": True, "type": "string", "description": "SAP payment term key (ZTERM)."},
            {"name": "description", "required": False, "type": "string", "description": "Human-readable term description."},
            {"name": "discount_percentage", "required": True, "type": "decimal", "description": "Early payment cash discount % (ZPRZ1), e.g., 2.00."},
            {"name": "discount_days", "required": True, "type": "integer", "description": "Days eligible for cash discount (ZTAG1)."},
            {"name": "net_due_days", "required": True, "type": "integer", "description": "Net due days without discount (ZTAG3)."},
        ],
        "example_rows": [
            {"payment_term_code": "2N10", "description": "2% 10 Days, Net 30", "discount_percentage": "2.00", "discount_days": "10", "net_due_days": "30"},
            {"payment_term_code": "NT30", "description": "Net 30 Days", "discount_percentage": "0.00", "discount_days": "0", "net_due_days": "30"},
        ],
    },
}


def generate_template_csv(category_key: str) -> str:
    if category_key not in IMPORT_CATEGORIES:
        raise KeyError(f"Unsupported category: {category_key}")
    cat = IMPORT_CATEGORIES[category_key]
    fieldnames = [f["name"] for f in cat["fields"]]
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=fieldnames)
    writer.writeheader()
    for row in cat["example_rows"]:
        writer.writerow({k: row.get(k, "") for k in fieldnames})
    return buf.getvalue()
