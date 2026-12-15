import React, { Suspense } from "react";
import { FindingsExplorer } from "@/components/findings/findings-explorer";

export default function GrIrMismatchPage() {
  return (
    <Suspense fallback={<div className="text-xs text-slate-500">Loading…</div>}>
      <FindingsExplorer
        title="GR/IR Mismatch"
        subtitle="Reconcile invoiced quantities against net goods receipts including movement 102 reversals."
        fixedType="GR_IR_MISMATCH"
        phase2Description="Three-way match (PO vs. GR vs. IR) reconciliation engine is scheduled for Phase 2."
        phase2Capabilities={[
          "Net goods receipt calculation incorporating movement 101 receipts and 102/122 reversals",
          "Over-invoiced quantity detection on partial deliveries across manufacturing plants",
          "Aged open GR/IR clearing account anomaly surveillance",
          "Currency-safe exposure quantification at line-item level",
        ]}
      />
    </Suspense>
  );
}
