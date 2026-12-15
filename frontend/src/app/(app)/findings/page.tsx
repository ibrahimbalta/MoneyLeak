import React, { Suspense } from "react";
import { FindingsExplorer } from "@/components/findings/findings-explorer";

export default function FindingsPage() {
  return (
    <Suspense fallback={<div className="text-xs text-slate-500">Loading findings…</div>}>
      <FindingsExplorer
        title="Financial Findings Register"
        subtitle="Audit-traceable financial leakage findings linked to SAP source records and recovery workflows."
      />
    </Suspense>
  );
}
