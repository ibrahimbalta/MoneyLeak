"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Play, RefreshCw, Sliders } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DemoBadge,
  EmptyState,
} from "@/components/ui/primitives";

const ENGINE_KEYS = [
  "DUPLICATE_PAYMENT",
  "PRICE_VARIANCE",
  "GR_IR_MISMATCH",
  "MISSING_CREDIT_NOTE",
  "MISSED_CASH_DISCOUNT",
];

export default function AnalysisRunsPage() {
  const { hasPermission, pushToast } = useAuth();
  const { locale, t, tFindingType } = useI18n();
  const [runs, setRuns] = useState<any[]>([]);
  const [companyCodes, setCompanyCodes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);

  const [runName, setRunName] = useState("Finansal Kaçak Denetimi / Leakage Audit");
  const [dataScope, setDataScope] = useState("real");
  const [companyCode, setCompanyCode] = useState("");
  const [selectedEngines, setSelectedEngines] = useState<string[]>(ENGINE_KEYS);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [runsRes, ccRes] = await Promise.all([
        apiFetch<{ items: any[] }>("/api/v1/analysis-runs"),
        apiFetch<{ items: any[] }>("/api/v1/admin/company-codes"),
      ]);
      setRuns(runsRes.items);
      setCompanyCodes(ccRes.items);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleEngine = (key: string) => {
    setSelectedEngines((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleRunAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedEngines.length === 0) return;
    setRunning(true);
    setLastResult(null);
    try {
      const res = await apiFetch("/api/v1/analysis-runs", {
        method: "POST",
        body: JSON.stringify({
          name: runName,
          data_scope: dataScope,
          company_code: companyCode || null,
          engines: selectedEngines,
        }),
      });
      setLastResult(res);
      pushToast({
        title:
          locale === "tr"
            ? `${res.run_code} analizi tamamlandı`
            : `Analysis ${res.run_code} completed`,
        description:
          locale === "tr"
            ? `${res.records_scanned} kayıt tarandı, ${res.findings_generated} yeni bulgu üretildi.`
            : `Scanned ${res.records_scanned} records, generated ${res.findings_generated} new finding(s).`,
        variant: "success",
      });
      await loadData();
    } catch (err) {
      pushToast({
        title: locale === "tr" ? "Analiz başarısız" : "Analysis run failed",
        description: err instanceof ApiError ? err.detail : "Error running detection engines.",
        variant: "error",
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {t("runs.title")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{t("runs.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/admin/system">
            <Button variant="outline" size="sm">
              <Sliders className="h-3.5 w-3.5" />
              {t("runs.configure_rules")}
            </Button>
          </Link>
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
            {t("runs.refresh")}
          </Button>
        </div>
      </div>

      {/* Live Analysis Trigger Panel */}
      {hasPermission("findings:manage") && (
        <Card className="border-slate-300">
          <CardHeader className="bg-slate-50/70">
            <CardTitle>{t("runs.launch_title")}</CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              {locale === "tr"
                ? "Tekil parmak izi (idempotent fingerprinting) tekrarlı çalıştırmalarda aynı bulgunun çoğalmasını engeller ve denetim durumlarını korur."
                : "Idempotent fingerprinting prevents duplicate findings on repeated runs while preserving manual audit statuses."}
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRunAnalysis} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t("runs.run_name")}
                  </label>
                  <input
                    required
                    value={runName}
                    onChange={(e) => setRunName(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-300 px-3"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t("runs.data_scope")}
                  </label>
                  <select
                    aria-label="Analysis Data Scope"
                    value={dataScope}
                    onChange={(e) => setDataScope(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5"
                  >
                    <option value="real">{t("dash.scope_real")}</option>
                    <option value="demo">{t("dash.scope_demo")}</option>
                    <option value="all">{t("dash.scope_all")}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t("runs.company_code")}
                  </label>
                  <select
                    value={companyCode}
                    onChange={(e) => setCompanyCode(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5"
                  >
                    <option value="">{t("runs.all_companies")}</option>
                    {companyCodes.map((cc) => (
                      <option key={cc.id} value={cc.code}>
                        {cc.code} — {cc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="font-medium text-slate-700 mb-2">
                  {t("runs.select_engines")}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {ENGINE_KEYS.map((key) => {
                    const checked = selectedEngines.includes(key);
                    return (
                      <label
                        key={key}
                        className={`flex items-start gap-2 rounded-md border px-3 py-2 cursor-pointer transition-colors ${
                          checked
                            ? "border-[#0B192C] bg-[#0B192C]/5 text-slate-900"
                            : "border-slate-200 bg-white text-slate-500"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEngine(key)}
                          className="mt-0.5"
                        />
                        <span className="text-[11px] font-medium leading-snug">
                          {tFindingType(key)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end">
                <Button type="submit" disabled={running || selectedEngines.length === 0}>
                  <Play className="h-3.5 w-3.5" />
                  {running ? t("runs.running_btn") : t("runs.start_btn")}
                </Button>
              </div>
            </form>

            {lastResult && (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-emerald-950">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    {locale === "tr" ? "Tamamlandı:" : "Completed:"} {lastResult.run_code}
                  </div>
                  <Link href="/findings" className="font-semibold text-emerald-900 underline">
                    {locale === "tr" ? "Bulguları İncele →" : "Inspect Findings →"}
                  </Link>
                </div>
                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div>
                    <span className="text-emerald-800">{t("runs.col.scanned")}: </span>
                    <strong className="tabular-nums">
                      {lastResult.records_scanned.toLocaleString()}
                    </strong>
                  </div>
                  <div>
                    <span className="text-emerald-800">{t("runs.col.generated")}: </span>
                    <strong className="tabular-nums">{lastResult.findings_generated}</strong>
                  </div>
                  <div>
                    <span className="text-emerald-800">
                      {locale === "tr" ? "Mevcut Tekil Bulgu: " : "Deduplicated Existing: "}
                    </span>
                    <strong className="tabular-nums">
                      {lastResult.stats?.deduplicated_existing ?? 0}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Run History Table */}
      <Card>
        <CardHeader>
          <CardTitle>
            {t("runs.history_title")} ({runs.length})
          </CardTitle>
        </CardHeader>
        {loading ? (
          <div className="p-6 text-xs text-slate-500">
            {locale === "tr" ? "Analiz geçmişi yükleniyor…" : "Loading analysis runs…"}
          </div>
        ) : runs.length === 0 ? (
          <EmptyState
            title={
              locale === "tr"
                ? "Henüz analiz çalıştırması yok"
                : "No analysis runs recorded"
            }
            description={
              locale === "tr"
                ? "Yukarıdan ilk finansal kaçak analizinizi başlatın."
                : "Launch your first financial leakage analysis above."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">{t("runs.col.code")}</th>
                  <th className="px-4 py-2.5 text-left font-semibold">{t("runs.col.scope")}</th>
                  <th className="px-4 py-2.5 text-left font-semibold">{t("runs.col.status")}</th>
                  <th className="px-4 py-2.5 text-right font-semibold">{t("runs.col.scanned")}</th>
                  <th className="px-4 py-2.5 text-right font-semibold">{t("runs.col.generated")}</th>
                  <th className="px-4 py-2.5 text-left font-semibold">{t("runs.col.completed")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runs.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900" translate="no">
                      <div className="flex items-center gap-1.5">
                        {r.run_code}
                        {r.is_demo && <DemoBadge />}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{r.name}</div>
                      {r.scope_config?.engines && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {locale === "tr" ? "Motorlar: " : "Engines: "}
                          {r.scope_config.engines
                            .map((e: string) => tFindingType(e))
                            .join(", ")}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
                        {r.status === "COMPLETED"
                          ? locale === "tr"
                            ? "TAMAMLANDI"
                            : "COMPLETED"
                          : r.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {r.records_scanned.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">
                      {r.findings_generated.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDateTime(r.completed_at)}</td>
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
