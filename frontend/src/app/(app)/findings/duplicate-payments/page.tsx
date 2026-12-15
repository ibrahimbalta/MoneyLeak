import React, { Suspense } from "react";
import { FindingsExplorer } from "@/components/findings/findings-explorer";

export default function DuplicatePaymentsPage() {
  return (
    <Suspense fallback={<div className="text-xs text-slate-500">Loading…</div>}>
      <FindingsExplorer
        title="Duplicate Payments"
        subtitle="Identify duplicate vendor disbursements across MM-IV (RE), FI (KR), and clearing payment runs."
        fixedType="DUPLICATE_PAYMENT"
        phase2Description="Phase 1 provides the findings ledger, evidence provenance, and demo baseline. Automated fuzzy-matching detection rules execute in Phase 2."
        phase2Capabilities={[
          "Exact & fuzzy vendor invoice reference matching (prefix/suffix, OCR digit swaps, O/0 & I/1 normalization)",
          "Cross-module MM (RBKP) vs. direct FI (BKPF/ACDOCA) duplicate settlement detection",
          "Duplicate vendor master / alternate payee bank account clustering",
          "Automatic exclusion of reversed documents (STBLG / STJAH) and credit memo offsets",
        ]}
      />
    </Suspense>
  );
}
