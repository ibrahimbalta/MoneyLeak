"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { formatDateTime, formatMoney } from "@/lib/format";
import {
  Badge,
  Card,
  DemoBadge,
  EmptyState,
  ErrorState,
} from "@/components/ui/primitives";

export default function RecoveryCasesPage() {
  const { hasPermission, pushToast } = useAuth();
  const { locale, t } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCases = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: any[] }>("/api/v1/recovery-cases");
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Failed to load recovery cases.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  const updateStatus = async (id: string, status: string) => {
    try {
      await apiFetch(`/api/v1/recovery-cases/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      pushToast({ title: "Recovery case updated", variant: "success" });
      loadCases();
    } catch (err) {
      pushToast({
        title: "Update failed",
        description: err instanceof ApiError ? err.detail : "Error updating case.",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">
          {t("sidebar.recovery_cases")}
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {locale === "tr"
            ? "Denetim bulgularına bağlı tedarikçi itirazlarını, alacak dekontu taahhütlerini ve doğrulanmış nakit geri kazanımlarını takip edin."
            : "Track supplier outreach, credit memo commitments, and verified cash recoveries linked to audit findings."}
        </p>
      </div>

      {error && <ErrorState message={error} onRetry={loadCases} />}

      <Card>
        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading recovery cases…</div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No recovery cases open"
            description="Open a recovery case from any validated finding's Evidence Details page."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Case #</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Finding & Supplier</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Target</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Recovered</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((rc) => (
                  <tr key={rc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-[#0B192C]">
                      <div className="flex items-center gap-1.5">
                        {rc.case_number}
                        {rc.is_demo && <DemoBadge />}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/findings/${rc.finding_id}`}
                        className="font-medium text-slate-900 hover:underline"
                      >
                        {rc.finding_code} — {rc.finding_title}
                      </Link>
                      <div className="text-[11px] text-slate-500">{rc.supplier_name}</div>
                    </td>
                    <td className="px-4 py-3">
                      {hasPermission("recovery:manage") ? (
                        <select
                          value={rc.status}
                          onChange={(e) => updateStatus(rc.id, e.target.value)}
                          className="h-7 rounded border border-slate-300 bg-white px-2 text-xs"
                        >
                          <option value="OPEN">{locale === "tr" ? "Açık" : "Open"}</option>
                          <option value="SUPPLIER_CONTACTED">{locale === "tr" ? "Tedarikçiyle İletişime Geçildi" : "Supplier Contacted"}</option>
                          <option value="CREDIT_PROMISED">{locale === "tr" ? "Alacak Dekontu Sözü Alındı" : "Credit Promised"}</option>
                          <option value="RECOVERED">{locale === "tr" ? "Tahsil Edildi" : "Recovered"}</option>
                          <option value="DISPUTED">{locale === "tr" ? "İtirazlı" : "Disputed"}</option>
                          <option value="CLOSED">{locale === "tr" ? "Kapatıldı" : "Closed"}</option>
                        </select>
                      ) : (
                        <Badge className="bg-slate-100 text-slate-700 border-slate-200">
                          {rc.status}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">
                      {formatMoney(rc.target_amount, rc.currency)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-emerald-700">
                      {formatMoney(rc.recovered_amount, rc.currency)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDateTime(rc.created_at)}</td>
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
