import React, { Suspense } from "react";
import { FindingsExplorer } from "@/components/findings/findings-explorer";

export default function PriceVariancePage() {
  return (
    <Suspense fallback={<div className="text-xs text-slate-500">Loading…</div>}>
      <FindingsExplorer
        title="Price Variance"
        subtitle="Detect supplier invoices billed above contracted purchase order unit prices or framework caps."
        fixedType="PRICE_VARIANCE"
        phase2Description="Automated PO-to-Invoice unit price variance detection across EKPO and RSEG is scheduled for Phase 2."
        phase2Capabilities={[
          "Line-item unit price comparison (RSEG vs. EKPO) with unit-of-measure conversion checks",
          "Uncontracted freight, alloy, and energy surcharge drift detection",
          "Retroactive PO price-change audit (identifying POs edited after invoice receipt)",
          "Configurable materiality thresholds per company code and commodity group",
        ]}
      />
    </Suspense>
  );
}
