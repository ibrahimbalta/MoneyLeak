"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, FileText, Globe, Plus } from "lucide-react";
import { API_BASE_URL, apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DemoBadge,
} from "@/components/ui/primitives";

export default function ReportsPage() {
  const { hasPermission, pushToast } = useAuth();
  const [targetCurrency, setTargetCurrency] = useState("EUR");
  const [dataScope, setDataScope] = useState("all");
  const [consolidated, setConsolidated] = useState<any>(null);
  const [fxRates, setFxRates] = useState<any[]>([]);

  const [fxForm, setFxForm] = useState({
    from_currency: "USD",
    to_currency: "EUR",
    rate: "0.920000",
    effective_date: new Date().toISOString().slice(0, 10),
    source: "Corporate Treasury",
  });
  const [savingFx, setSavingFx] = useState(false);

  const loadReporting = useCallback(async () => {
    try {
      const [cons, rates] = await Promise.all([
        apiFetch(
          `/api/v1/reports/consolidated-summary?target_currency=${targetCurrency}&data_scope=${dataScope}`
        ),
        apiFetch<{ items: any[] }>("/api/v1/reports/fx-rates"),
      ]);
      setConsolidated(cons);
      setFxRates(rates.items);
    } catch {
      // ignore
    }
  }, [targetCurrency, dataScope]);

  useEffect(() => {
    loadReporting();
  }, [loadReporting]);

  const handleAddFxRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFx(true);
    try {
      await apiFetch("/api/v1/reports/fx-rates", {
        method: "POST",
        body: JSON.stringify({
          ...fxForm,
          rate: Number(fxForm.rate),
        }),
      });
      pushToast({
        title: "Audited FX rate saved",
        description: `${fxForm.from_currency} → ${fxForm.to_currency} @ ${fxForm.rate}`,
        variant: "success",
      });
      await loadReporting();
    } catch (err) {
      pushToast({
        title: "Failed to save FX rate",
        description: err instanceof ApiError ? err.detail : "Error saving rate.",
        variant: "error",
      });
    } finally {
      setSavingFx(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Executive & Audit Reports
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            FX-consolidated CFO board reporting, downloadable PDF audit packs, and audited CSV ledgers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Board Currency"
            value={targetCurrency}
            onChange={(e) => setTargetCurrency(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="EUR">Consolidate in EUR</option>
            <option value="USD">Consolidate in USD</option>
            <option value="GBP">Consolidate in GBP</option>
          </select>
          <select
            aria-label="Report Data Scope"
            value={dataScope}
            onChange={(e) => setDataScope(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="all">Scope: All Data</option>
            <option value="real">Real Imported Only</option>
            <option value="demo">Demo Data Only</option>
          </select>
        </div>
      </div>

      {/* Downloadable Executive Reports */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-slate-300">
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#0B192C]" />
              <CardTitle>CFO Executive Audit Summary (PDF)</CardTitle>
            </div>
            <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
              Board-Ready
            </Badge>
          </CardHeader>
          <CardContent className="text-xs space-y-3">
            <p className="text-slate-600 leading-relaxed">
              Generates an institutional PDF audit report containing FX-consolidated exposure in{" "}
              <strong>{targetCurrency}</strong>, the exact audited exchange rates applied, and top findings in original transaction currencies.
            </p>
            {hasPermission("reports:export") ? (
              <a
                href={`${API_BASE_URL}/api/v1/reports/executive-audit.pdf?target_currency=${targetCurrency}&data_scope=${dataScope}`}
                download
              >
                <Button size="sm">
                  <Download className="h-3.5 w-3.5" />
                  Download CFO Audit PDF ({targetCurrency})
                </Button>
              </a>
            ) : (
              <span className="text-amber-700 font-medium">
                Requires reports:export permission
              </span>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Download className="h-4 w-4 text-slate-600" />
              <CardTitle>Financial Findings Ledger (CSV)</CardTitle>
            </div>
            <Badge className="bg-slate-100 text-slate-700 border-slate-200">Audit Logged</Badge>
          </CardHeader>
          <CardContent className="text-xs space-y-3">
            <p className="text-slate-600 leading-relaxed">
              Exports every organization-scoped finding with original transaction currency amounts, detection rule codes, statuses, and demo flags for external audit workpapers.
            </p>
            {hasPermission("reports:export") ? (
              <a href={`${API_BASE_URL}/api/v1/findings/export`} download>
                <Button variant="outline" size="sm">
                  <Download className="h-3.5 w-3.5" />
                  Download Findings CSV
                </Button>
              </a>
            ) : (
              <span className="text-amber-700 font-medium">
                Requires reports:export permission
              </span>
            )}
          </CardContent>
        </Card>
      </div>

      {/* FX Consolidated Exposure Panel */}
      {consolidated && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#0B192C]" />
              <div>
                <CardTitle>
                  FX-Consolidated Board Exposure ({consolidated.target_currency})
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Converted strictly using the organization&apos;s audited exchange rate ledger below.
                </p>
              </div>
            </div>
            {consolidated.has_demo_data && <DemoBadge />}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-md border border-slate-200 p-3.5">
                <div className="text-xs text-slate-500">Consolidated Potential</div>
                <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                  {formatMoney(consolidated.consolidated.potential, consolidated.target_currency)}
                </div>
              </div>
              <div className="rounded-md border border-slate-200 p-3.5">
                <div className="text-xs text-slate-500">Consolidated Validated</div>
                <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                  {formatMoney(consolidated.consolidated.validated, consolidated.target_currency)}
                </div>
              </div>
              <div className="rounded-md border border-slate-200 p-3.5">
                <div className="text-xs text-slate-500">Consolidated Recoverable</div>
                <div className="text-lg font-bold text-indigo-700 mt-1 tabular-nums">
                  {formatMoney(consolidated.consolidated.recoverable, consolidated.target_currency)}
                </div>
              </div>
              <div className="rounded-md border border-emerald-200 bg-emerald-50/30 p-3.5">
                <div className="text-xs text-emerald-800">Consolidated Recovered</div>
                <div className="text-lg font-bold text-emerald-700 mt-1 tabular-nums">
                  {formatMoney(consolidated.consolidated.recovered, consolidated.target_currency)}
                </div>
              </div>
            </div>

            {consolidated.rates_applied.length > 0 && (
              <div className="text-xs">
                <div className="font-semibold text-slate-700 mb-2">Audited FX Rates Applied</div>
                <div className="flex flex-wrap gap-2">
                  {consolidated.rates_applied.map((r: any, idx: number) => (
                    <Badge
                      key={idx}
                      className="bg-slate-50 text-slate-700 border-slate-200 font-mono"
                    >
                      1 {r.from_currency} = {r.rate} {r.to_currency} ({r.source})
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Audited FX Rate Table Management */}
      <Card>
        <CardHeader>
          <CardTitle>Organization Audited Exchange Rate Ledger</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {hasPermission("admin:org") && (
            <form
              onSubmit={handleAddFxRate}
              className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs pb-4 border-b border-slate-100"
            >
              <input
                required
                maxLength={3}
                value={fxForm.from_currency}
                onChange={(e) =>
                  setFxForm((f) => ({ ...f, from_currency: e.target.value.toUpperCase() }))
                }
                placeholder="From (USD)"
                className="h-8 rounded border border-slate-300 px-2.5"
              />
              <input
                required
                maxLength={3}
                value={fxForm.to_currency}
                onChange={(e) =>
                  setFxForm((f) => ({ ...f, to_currency: e.target.value.toUpperCase() }))
                }
                placeholder="To (EUR)"
                className="h-8 rounded border border-slate-300 px-2.5"
              />
              <input
                required
                type="number"
                step="0.000001"
                value={fxForm.rate}
                onChange={(e) => setFxForm((f) => ({ ...f, rate: e.target.value }))}
                placeholder="Rate"
                className="h-8 rounded border border-slate-300 px-2.5 tabular-nums"
              />
              <input
                required
                type="date"
                value={fxForm.effective_date}
                onChange={(e) => setFxForm((f) => ({ ...f, effective_date: e.target.value }))}
                className="h-8 rounded border border-slate-300 px-2"
              />
              <input
                required
                value={fxForm.source}
                onChange={(e) => setFxForm((f) => ({ ...f, source: e.target.value }))}
                placeholder="Rate Source"
                className="h-8 rounded border border-slate-300 px-2.5"
              />
              <Button type="submit" size="sm" disabled={savingFx}>
                <Plus className="h-3.5 w-3.5" />
                Save Rate
              </Button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Pair</th>
                  <th className="px-3 py-2 text-right font-semibold">Rate</th>
                  <th className="px-3 py-2 text-left font-semibold">Effective Date</th>
                  <th className="px-3 py-2 text-left font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fxRates.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                      {r.from_currency} → {r.to_currency}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{r.rate}</td>
                    <td className="px-3 py-2 text-slate-600">{r.effective_date}</td>
                    <td className="px-3 py-2 text-slate-600">{r.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
