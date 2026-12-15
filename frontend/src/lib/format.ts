export function formatMoney(
  amount: string | number | null | undefined,
  currency: string = "EUR"
): string {
  if (amount === null || amount === undefined || amount === "") {
    return `${currency} 0.00`;
  }
  const num = typeof amount === "string" ? Number(amount) : amount;
  if (Number.isNaN(num)) return `${currency} 0.00`;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const FINDING_TYPE_LABELS: Record<string, string> = {
  DUPLICATE_PAYMENT: "Duplicate Payments",
  PRICE_VARIANCE: "Price Variance",
  GR_IR_MISMATCH: "GR/IR Mismatch",
  MISSING_CREDIT_NOTE: "Missing Credit Notes",
  MISSED_CASH_DISCOUNT: "Missed Cash Discounts",
};

export const FINDING_STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  POTENTIAL: {
    label: "Potential",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  UNDER_REVIEW: {
    label: "Under Review",
    className: "bg-blue-50 text-blue-800 border-blue-200",
  },
  VALIDATED: {
    label: "Validated",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  RECOVERY_REQUESTED: {
    label: "Recovery Requested",
    className: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  RECOVERED: {
    label: "Recovered",
    className: "bg-emerald-100 text-emerald-900 border-emerald-300 font-semibold",
  },
  REJECTED: {
    label: "Rejected",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
  CLOSED: {
    label: "Closed",
    className: "bg-slate-100 text-slate-700 border-slate-300",
  },
};

export const SEVERITY_META: Record<string, { label: string; className: string }> = {
  CRITICAL: {
    label: "Critical",
    className: "bg-red-50 text-red-800 border-red-200 font-semibold",
  },
  HIGH: {
    label: "High",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  MEDIUM: {
    label: "Medium",
    className: "bg-sky-50 text-sky-800 border-sky-200",
  },
  LOW: {
    label: "Low",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  },
};
