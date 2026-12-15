"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import {
  FINDING_STATUS_META,
  formatDate,
  formatMoney,
} from "@/lib/format";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DemoBadge,
  ErrorState,
} from "@/components/ui/primitives";

export default function SupplierDetailPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch(`/api/v1/suppliers/${params.id}`)
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.detail : "Supplier not found."));
  }, [params.id]);

  if (error) return <ErrorState message={error} />;
  if (!data) return <div className="text-xs text-slate-500">Loading supplier profile…</div>;

  const { supplier } = data;

  return (
    <div className="space-y-5">
      <Link
        href="/suppliers"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Suppliers
      </Link>

      <Card>
        <CardContent className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-[#0B192C]">
              {supplier.supplier_id}
            </span>
            <Badge className="bg-slate-100 text-slate-700 border-slate-200">
              {supplier.currency}
            </Badge>
            {supplier.is_demo && <DemoBadge />}
          </div>
          <h1 className="text-lg font-bold text-slate-900 mt-1.5">{supplier.supplier_name}</h1>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4 pt-4 border-t border-slate-100 text-xs">
            <div>
              <span className="text-slate-500 block">Country</span>
              <span className="font-semibold text-slate-900">{supplier.country || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Tax / VAT ID</span>
              <span className="font-mono font-semibold text-slate-900">
                {supplier.tax_identifier || "—"}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Payment Terms</span>
              <span className="font-mono font-semibold text-slate-900">
                {supplier.payment_terms || "—"}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Risk Tier</span>
              <span className="font-semibold text-slate-900">{supplier.risk_tier}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Associated Financial Findings ({data.findings.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {data.findings.length === 0 ? (
            <p className="text-xs text-slate-500">No leakage findings recorded for this supplier.</p>
          ) : (
            <div className="space-y-2">
              {data.findings.map((f: any) => (
                <Link
                  key={f.id}
                  href={`/findings/${f.id}`}
                  className="flex items-center justify-between rounded-md border border-slate-200 p-3 hover:bg-slate-50 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      <span className="font-mono mr-2">{f.finding_code}</span>
                      {f.title}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Badge
                      className={
                        FINDING_STATUS_META[f.finding_status]?.className ||
                        "bg-slate-100 text-slate-700"
                      }
                    >
                      {f.finding_status}
                    </Badge>
                    <span className="font-bold tabular-nums">
                      {formatMoney(f.potential_amount, f.currency)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle>Recent Supplier Invoices ({data.recent_invoices.length})</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2 text-left font-semibold">Invoice Ref</th>
                  <th className="px-4 py-2 text-left font-semibold">Date</th>
                  <th className="px-4 py-2 text-right font-semibold">Gross Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_invoices.map((inv: any) => (
                  <tr key={inv.invoice_id}>
                    <td className="px-4 py-2 font-mono">{inv.invoice_reference}</td>
                    <td className="px-4 py-2">{formatDate(inv.invoice_date)}</td>
                    <td className="px-4 py-2 text-right tabular-nums font-medium">
                      {formatMoney(inv.gross_amount, inv.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Cleared Payments ({data.recent_payments.length})</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2 text-left font-semibold">Payment ID</th>
                  <th className="px-4 py-2 text-left font-semibold">Date</th>
                  <th className="px-4 py-2 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_payments.map((p: any) => (
                  <tr key={p.payment_id}>
                    <td className="px-4 py-2 font-mono">{p.payment_id}</td>
                    <td className="px-4 py-2">{formatDate(p.payment_date)}</td>
                    <td className="px-4 py-2 text-right tabular-nums font-medium">
                      {formatMoney(p.amount, p.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
