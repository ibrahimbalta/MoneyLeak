"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { formatMoney } from "@/lib/format";
import {
  Badge,
  Card,
  CardContent,
  DemoBadge,
  EmptyState,
  ErrorState,
} from "@/components/ui/primitives";

export default function SuppliersPage() {
  const { locale, t } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [currency, setCurrency] = useState("");

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (currency) qs.set("currency", currency);
      const res = await apiFetch<{ items: any[] }>(`/api/v1/suppliers?${qs.toString()}`);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Failed to load suppliers.");
    } finally {
      setLoading(false);
    }
  }, [search, currency]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">
          {t("sidebar.suppliers")}
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {locale === "tr"
            ? "Kaçak riski, açık bulgular ve tahsilat geçmişiyle zenginleştirilmiş SAP tedarikçi ana veri dizini."
            : "Vendor master directory enriched with leakage exposure, open findings, and recovery history."}
        </p>
      </div>

      <Card>
        <CardContent className="py-3 px-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                locale === "tr"
                  ? "Tedarikçi adı veya SAP LIFNR ara…"
                  : "Search by vendor name or SAP LIFNR…"
              }
              className="h-8 w-full rounded-md border border-slate-300 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="">{t("findings.all_currencies")}</option>
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
          </select>
        </CardContent>
      </Card>

      {error && <ErrorState message={error} onRetry={loadSuppliers} />}

      <Card>
        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading suppliers…</div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No suppliers found"
            description="Import a Suppliers (LFA1/BUT000) CSV/XLSX extract or load the demo dataset."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Supplier ID</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Vendor Name</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Country</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Terms</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Risk Tier</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Open Findings</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Potential Leakage</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Recovered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-[#0B192C]">
                      <Link href={`/suppliers/${s.supplier_id}`} className="hover:underline">
                        {s.supplier_id}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/suppliers/${s.supplier_id}`}
                          className="font-medium text-slate-900 hover:underline"
                        >
                          {s.supplier_name}
                        </Link>
                        {s.is_demo && <DemoBadge />}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {s.category || "General Manufacturing"} • VAT: {s.tax_identifier || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">{s.country || "—"}</td>
                    <td className="px-4 py-3 font-mono">{s.payment_terms || "—"}</td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          s.risk_tier === "HIGH"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }
                      >
                        {s.risk_tier}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.open_findings}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {formatMoney(s.potential_leakage, s.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700 tabular-nums">
                      {formatMoney(s.recovered_amount, s.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
