import React, { Suspense } from "react";
import { FindingsExplorer } from "@/components/findings/findings-explorer";

export default function MissedCashDiscountsPage() {
  return (
    <Suspense fallback={<div className="text-xs text-slate-500">Loading…</div>}>
      <FindingsExplorer
        title="Missed Cash Discounts"
        subtitle="Identify forgone early-payment discounts against SAP T052 payment terms."
        fixedType="MISSED_CASH_DISCOUNT"
        phase2Description="Automated T052 payment term & clearing date optimization engine is scheduled for Phase 2."
        phase2Capabilities={[
          "Comparison of baseline date (ZFBDT) and payment run date (LAUFD) against T052 discount windows",
          "Quantification of annualized return on cash for missed 2/10 and 3/14 terms",
          "Detection of invoices paid early without capturing eligible cash discount",
          "Bottleneck attribution across AP approval workflow stages",
        ]}
      />
    </Suspense>
  );
}
