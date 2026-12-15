# Pilot SAP CSV Sample Data Pack

Upload these files in order via **SAP Data Center → Data Imports** (or via a **Drop-Zone** profile), then launch a **Real Imported Data** scan in **Analysis Runs** to see all 5 automated detection engines detect real seeded anomalies:

1. `01_suppliers.csv` → Category: **Suppliers**
2. `02_payment_terms.csv` → Category: **Payment Terms**
3. `03_purchase_order_items.csv` → Category: **Purchase Order Items**
4. `04_goods_receipts.csv` → Category: **Goods Receipts** (includes movement `102` reversal)
5. `05_supplier_invoices.csv` → Category: **Supplier Invoices**
6. `06_invoice_items.csv` → Category: **Invoice Items** (includes `+15%` price variance & over-invoiced GR/IR)
7. `07_payments.csv` → Category: **Payments** (includes duplicate fuzzy payment + missed 2% cash discount)
8. `08_returns.csv` → Category: **Returns** (includes uncredited aged vendor return)
