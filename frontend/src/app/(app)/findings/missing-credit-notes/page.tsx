import React, { Suspense } from "react";
import { FindingsExplorer } from "@/components/findings/findings-explorer";

export default function MissingCreditNotesPage() {
  return (
    <Suspense fallback={<div className="text-xs text-slate-500">Loading…</div>}>
      <FindingsExplorer
        title="Missing Credit Notes"
        subtitle="Track return-to-vendor deliveries (movement 122/161) lacking offsetting supplier credit memos."
        fixedType="MISSING_CREDIT_NOTE"
        phase2Description="Automated Return-to-Vendor vs. Credit Memo aging engine is scheduled for Phase 2."
        phase2Capabilities={[
          "Automated matching of return material documents (122/161) to vendor credit notes (KG)",
          "Aging alerts for uncredited quality-defect and transit-damage returns",
          "Volume rebate and annual supplier bonus accrual leakage checks",
          "Direct recovery case generation with supporting return shipping evidence",
        ]}
      />
    </Suspense>
  );
}
