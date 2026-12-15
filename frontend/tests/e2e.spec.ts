import { test, expect } from "@playwright/test";

test.describe("MoneyLeak Hunter Phase 1 E2E", () => {
  test("Landing Page, Login, Dashboard filters, Navigation, SAP CSV Import, Phase 2 Runs & Phase 3 Reports", async ({ page }) => {
    // 0. Commercial Landing Page
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Find the money your ERP missed." })).toBeVisible();
    await expect(page.getByText("Five automated leakage detection engines built for manufacturing AP.")).toBeVisible();

    // 1. Login
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Find the money your ERP missed." })).toBeVisible();
    await page.fill("#email", "cfo@rheinwerk-mfg.com");
    await page.fill("#password", "MoneyLeak2026!");
    await page.click('button[type="submit"]');

    await page.waitForURL("**/dashboard", { timeout: 15000 });
    await expect(page.getByText("Executive Financial Leakage Overview")).toBeVisible();
    await expect(page.getByText("DEMO DATA").first()).toBeVisible();

    // 2. Dashboard Filters (switch currency to USD and verify database-driven KPI updates)
    await page.selectOption('select[aria-label="Currency"]', "USD");
    await expect(page.getByText("Currency: USD")).toBeVisible();
    await page.selectOption('select[aria-label="Currency"]', "EUR");
    await expect(page.getByText("Currency: EUR")).toBeVisible();

    // 3. Navigation across Findings & Evidence Detail
    await page.click('a[href="/findings"]');
    await page.waitForURL("**/findings");
    await expect(page.getByText("Financial Findings Register")).toBeVisible();
    await page.getByText("MLH-2026-001", { exact: true }).click();
    await page.waitForURL("**/findings/**");
    await expect(page.getByText("Source Document Evidence & Provenance")).toBeVisible();
    await expect(page.getByText("Download Claim Pack (PDF)")).toBeVisible();

    // 4. SAP Data Import Center — Full CSV Upload, Mapping, Validation Preview, Confirm & History
    await page.click('a[href="/imports"]');
    await page.waitForURL("**/imports");
    await expect(page.getByRole("heading", { name: "SAP Data Import Center" })).toBeVisible();

    // Step 1 -> Step 2 (Suppliers selected by default)
    await page.click("text=Continue to File Upload");

    const uniqueSuffix = Date.now().toString().slice(-6);
    const csvContent = [
      "LIFNR,NAME1,LAND1,STCEG,WAERS,ZTERM",
      `V-E2E-${uniqueSuffix}1,E2E Valid Supplier GmbH,DE,DE123456789,EUR,2N10`,
      `V-E2E-${uniqueSuffix}2,E2E Bad Currency Supplier,DE,DE987654321,INVALID_CURR,NT30`,
    ].join("\n");

    await page.setInputFiles('input[type="file"]', {
      name: `e2e_suppliers_${uniqueSuffix}.csv`,
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent, "utf-8"),
    });

    await page.click("text=Upload & Inspect Columns");
    await expect(page.getByText("Step 3 — Map Uploaded Columns")).toBeVisible({ timeout: 10000 });

    // Step 3 -> Step 4 (Preview & Validate)
    await page.click("text=Preview Sample & Validate All Rows");
    await expect(page.getByText("Sample Normalized Rows Preview")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("Detailed Validation Errors")).toBeVisible();

    // Explicit confirmation checkbox & Confirm
    await page.locator('input[type="checkbox"]').check();
    await page.click("text=Confirm & Import Valid Records");
    await expect(page.getByText("Import Summary — COMPLETED_WITH_ERRORS")).toBeVisible({ timeout: 10000 });

    // 5. Verify Import History shows the new batch
    await page.click("text=View Import History");
    await page.waitForURL("**/imports/history");
    await expect(page.getByText(`e2e_suppliers_${uniqueSuffix}.csv`, { exact: true })).toBeVisible();

    // 6. Phase 2: Trigger an on-demand Analysis Run & verify Rule Settings
    await page.click('a[href="/analysis-runs"]');
    await page.waitForURL("**/analysis-runs");
    await expect(page.getByRole("heading", { name: "Analysis Runs & Detection Engines" })).toBeVisible();
    await page.selectOption('select[aria-label="Analysis Data Scope"]', "demo");
    await page.click("text=Run Financial Leakage Analysis");
    await expect(page.getByText("Completed: RUN-")).toBeVisible({ timeout: 15000 });

    await page.click('a[href="/admin/system"]');
    await page.waitForURL("**/admin/system");
    await expect(page.getByText("Detection Engine Rules & Materiality Thresholds")).toBeVisible();
    await expect(page.getByText("PRC-VAR-001")).toBeVisible();
    await expect(page.getByText("Data Retention & Purge Policy (GDPR / SOX)")).toBeVisible();
    await expect(page.getByText("Enterprise SSO (OIDC / SAML 2.0)")).toBeVisible();

    // 7. Phase 3 & 4: Executive Reports & SIEM Audit Export
    await page.click('a[href="/reports"]');
    await page.waitForURL("**/reports");
    await expect(page.getByText("FX-Consolidated Board Exposure (EUR)")).toBeVisible();
    await expect(page.getByText("Download CFO Audit PDF (EUR)")).toBeVisible();

    await page.click('a[href="/admin/audit-logs"]');
    await page.waitForURL("**/admin/audit-logs");
    await expect(page.getByText("Export SIEM JSON")).toBeVisible();
  });
});
