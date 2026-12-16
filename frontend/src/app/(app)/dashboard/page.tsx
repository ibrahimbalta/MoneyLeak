"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Database,
  DollarSign,
  Filter,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  Upload,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import {
  FINDING_TYPE_LABELS,
  formatDateTime,
  formatMoney,
} from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DemoBadge,
  EmptyState,
  ErrorState,
  Skeleton,
} from "@/components/ui/primitives";

export default function DashboardPage() {
  const { hasPermission, pushToast, refreshSession } = useAuth();
  const { locale, t, tFindingType, tStatus } = useI18n();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);

  const [filters, setFilters] = useState({
    data_scope: "all",
    currency: "",
    company_code: "",
    plant: "",
    supplier_id: "",
    finding_type: "",
    finding_status: "",
    date_from: "",
    date_to: "",
  });

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v) qs.set(k, v);
      });
      const res = await apiFetch(`/api/v1/dashboard/summary?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Failed to load executive dashboard.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const handleDemoAction = async (action: "load" | "reset") => {
    setDemoBusy(true);
    try {
      await apiFetch(`/api/v1/dashboard/demo/${action}`, { method: "POST" });
      await refreshSession();
      await fetchSummary();
      pushToast({
        title: action === "load" ? "Demo dataset loaded" : "Demo dataset cleared",
        description:
          action === "load"
            ? "3 company codes, 30 suppliers, 100 POs, 400 invoices, and 12 documented demo findings seeded."
            : "All DEMO DATA records removed. Real imported data remains untouched.",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Demo action failed",
        description: err instanceof ApiError ? err.detail : "Error executing request.",
        variant: "error",
      });
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              {t("dash.title")}
            </h1>
            {data?.has_demo_data && <DemoBadge />}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{t("dash.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/imports">
            <Button variant="primary" size="sm">
              <Upload className="h-3.5 w-3.5" />
              {t("dash.import_btn")}
            </Button>
          </Link>
          <Link href="/analysis-runs">
            <Button variant="outline" size="sm">
              <TrendingUp className="h-3.5 w-3.5" />
              {t("dash.run_analysis_btn")}
            </Button>
          </Link>
          {hasPermission("demo:manage") && (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={demoBusy}
                onClick={() => handleDemoAction("load")}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${demoBusy ? "animate-spin" : ""}`} />
                {t("dash.demo_reset")}
              </Button>
              {data?.has_demo_data && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={demoBusy}
                  onClick={() => handleDemoAction("reset")}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {locale === "tr" ? "Demoyu Temizle" : "Clear Demo"}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Demo Isolation Notice */}
      {data?.has_demo_data && filters.data_scope !== "real" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <DemoBadge />
            <span>
              Displaying <strong>{data.demo_findings_count} demo findings</strong> alongside{" "}
              <strong>{data.real_findings_count} real imported findings</strong>. Switch Data Scope to{" "}
              <em>Real Imported Only</em> for production customer audit figures.
            </span>
          </div>
        </div>
      )}

      {/* Filter Panel */}
      <Card>
        <CardContent className="py-3.5 px-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-3">
            <Filter className="h-3.5 w-3.5 text-slate-500" />
            {t("dash.filters_title")}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            <select
              aria-label="Data Scope"
              value={filters.data_scope}
              onChange={(e) => setFilters((f) => ({ ...f, data_scope: e.target.value }))}
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800"
            >
              <option value="all">{t("dash.scope_all")}</option>
              <option value="real">{t("dash.scope_real")}</option>
              <option value="demo">{t("dash.scope_demo")}</option>
            </select>

            <select
              aria-label="Currency"
              value={filters.currency}
              onChange={(e) => setFilters((f) => ({ ...f, currency: e.target.value }))}
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800"
            >
              <option value="">{t("dash.currency")} ({data?.active_currency || "EUR"})</option>
              {(data?.available_currencies || ["EUR", "USD", "GBP"]).map((c: string) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Company Code"
              value={filters.company_code}
              onChange={(e) => setFilters((f) => ({ ...f, company_code: e.target.value }))}
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800"
            >
              <option value="">{t("dash.all_company_codes")}</option>
              {(data?.filter_options?.company_codes || []).map((cc: any) => (
                <option key={cc.code} value={cc.code}>
                  {cc.code} — {cc.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Plant"
              value={filters.plant}
              onChange={(e) => setFilters((f) => ({ ...f, plant: e.target.value }))}
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800"
            >
              <option value="">{t("dash.all_plants")}</option>
              {(data?.filter_options?.plants || []).map((p: any) => (
                <option key={p.code} value={p.code}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Supplier"
              value={filters.supplier_id}
              onChange={(e) => setFilters((f) => ({ ...f, supplier_id: e.target.value }))}
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800"
            >
              <option value="">{t("dash.all_suppliers")}</option>
              {(data?.filter_options?.suppliers || []).map((s: any) => (
                <option key={s.supplier_id} value={s.supplier_id}>
                  {s.supplier_id} — {s.supplier_name}
                </option>
              ))}
            </select>

            <select
              aria-label="Finding Category"
              value={filters.finding_type}
              onChange={(e) => setFilters((f) => ({ ...f, finding_type: e.target.value }))}
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800"
            >
              <option value="">{t("dash.all_categories")}</option>
              {Object.keys(FINDING_TYPE_LABELS).map((k) => (
                <option key={k} value={k}>
                  {tFindingType(k)}
                </option>
              ))}
            </select>

            <select
              aria-label="Finding Status"
              value={filters.finding_status}
              onChange={(e) => setFilters((f) => ({ ...f, finding_status: e.target.value }))}
              className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800"
            >
              <option value="">{t("dash.all_statuses")}</option>
              <option value="POTENTIAL">{tStatus("POTENTIAL")}</option>
              <option value="UNDER_REVIEW">{tStatus("UNDER_REVIEW")}</option>
              <option value="VALIDATED">{tStatus("VALIDATED")}</option>
              <option value="RECOVERY_REQUESTED">{tStatus("RECOVERY_REQUESTED")}</option>
              <option value="RECOVERED">{tStatus("RECOVERED")}</option>
              <option value="REJECTED">{tStatus("REJECTED")}</option>
              <option value="CLOSED">{tStatus("CLOSED")}</option>
            </select>

            <Button
              variant="secondary"
              size="sm"
              className="h-8"
              onClick={() =>
                setFilters({
                  data_scope: "all",
                  currency: "",
                  company_code: "",
                  plant: "",
                  supplier_id: "",
                  finding_type: "",
                  finding_status: "",
                  date_from: "",
                  date_to: "",
                })
              }
            >
              {t("dash.reset_filters")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <ErrorState message={error} onRetry={fetchSummary} />}

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{t("dash.kpi.potential")}</span>
                  <DollarSign className="h-4 w-4 text-amber-600" />
                </div>
                <div className="text-xl font-bold text-slate-900 mt-2 tabular-nums" translate="no">
                  {formatMoney(data.kpis.total_potential_leakage, data.kpis.currency)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1" translate="no">
                  {t("dash.currency")}: {data.kpis.currency}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{t("dash.kpi.validated")}</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="text-xl font-bold text-slate-900 mt-2 tabular-nums" translate="no">
                  {formatMoney(data.kpis.validated_leakage, data.kpis.currency)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {t("dash.kpi.validated_sub")}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{t("dash.kpi.recoverable")}</span>
                  <TrendingUp className="h-4 w-4 text-indigo-600" />
                </div>
                <div className="text-xl font-bold text-slate-900 mt-2 tabular-nums" translate="no">
                  {formatMoney(data.kpis.recoverable_amount, data.kpis.currency)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {t("dash.kpi.recoverable_sub")}
                </div>
              </CardContent>
            </Card>

            <Card className="border-emerald-200/80 bg-emerald-50/20">
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-emerald-800 font-medium">
                  <span>{t("dash.kpi.recovered")}</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="text-xl font-bold text-emerald-800 mt-2 tabular-nums" translate="no">
                  {formatMoney(data.kpis.recovered_amount, data.kpis.currency)}
                </div>
                <div className="text-[11px] text-emerald-700 mt-1">
                  {t("dash.kpi.recovered_sub")}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{t("dash.kpi.open")}</span>
                  <AlertOctagon className="h-4 w-4 text-amber-600" />
                </div>
                <div className="text-xl font-bold text-slate-900 mt-2 tabular-nums">
                  {data.kpis.open_findings.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {locale === "tr"
                    ? `Toplam ${data.kpis.total_findings.toLocaleString()} bulgudan`
                    : `of ${data.kpis.total_findings.toLocaleString()} total findings`}
                </div>
              </CardContent>
            </Card>

            <Card className="border-red-200/80 bg-red-50/20">
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs text-red-800 font-medium">
                  <span>{t("dash.kpi.critical")}</span>
                  <ShieldAlert className="h-4 w-4 text-red-600" />
                </div>
                <div className="text-xl font-bold text-red-700 mt-2 tabular-nums">
                  {data.kpis.critical_findings.toLocaleString()}
                </div>
                <div className="text-[11px] text-red-700 mt-1">
                  {t("dash.kpi.critical_sub")}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Multi-Currency Integrity Breakdown */}
          {Object.keys(data.totals_by_currency || {}).length > 1 && (
            <Card>
              <CardHeader className="py-3 flex flex-row items-center justify-between">
                <CardTitle>Multi-Currency Exposure Ledger (Unconverted)</CardTitle>
                <span className="text-[11px] text-slate-500">
                  Strict currency isolation — select a currency above to inspect monthly charts
                </span>
              </CardHeader>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-left font-semibold px-5 py-2.5">Currency</th>
                      <th className="text-right font-semibold px-5 py-2.5">Potential Leakage</th>
                      <th className="text-right font-semibold px-5 py-2.5">Validated</th>
                      <th className="text-right font-semibold px-5 py-2.5">Recoverable</th>
                      <th className="text-right font-semibold px-5 py-2.5">Recovered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {Object.entries(data.totals_by_currency).map(([curr, vals]: [string, any]) => (
                      <tr key={curr} className="hover:bg-slate-50/70">
                        <td className="px-5 py-2.5 font-semibold text-slate-900">{curr}</td>
                        <td className="px-5 py-2.5 text-right">{formatMoney(vals.potential_amount, curr)}</td>
                        <td className="px-5 py-2.5 text-right">{formatMoney(vals.validated_amount, curr)}</td>
                        <td className="px-5 py-2.5 text-right">{formatMoney(vals.recoverable_amount, curr)}</td>
                        <td className="px-5 py-2.5 text-right font-semibold text-emerald-700">
                          {formatMoney(vals.recovered_amount, curr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Charts & Category Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>{t("dash.trends_title")} ({data.active_currency})</CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t("dash.trends_sub")}
                  </p>
                </div>
                {data.has_demo_data && <DemoBadge />}
              </CardHeader>
              <CardContent>
                {data.monthly_trends.length === 0 ? (
                  <EmptyState
                    title="No financial trend data for selected filters"
                    description="Import SAP CSV/XLSX extracts or load the demo dataset to populate executive trend charts."
                    action={
                      <Link href="/imports">
                        <Button size="sm">Go to SAP Data Import Center</Button>
                      </Link>
                    }
                  />
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.monthly_trends}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="potential" name="Potential Exposure" fill="#0B192C" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="recovered" name="Recovered" fill="#059669" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Financial Finding Categories</CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Distribution by leakage typology ({data.active_currency})
                  </p>
                </div>
                <Link
                  href="/findings"
                  className="text-xs font-medium text-[#0B192C] hover:underline inline-flex items-center gap-1"
                >
                  View All <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent>
                {data.categories.length === 0 ? (
                  <EmptyState
                    title="No findings recorded"
                    description="Findings will appear here once analysis runs execute or demo data is loaded."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.categories.map((cat: any) => (
                      <div
                        key={cat.finding_type}
                        className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                      >
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            {FINDING_TYPE_LABELS[cat.finding_type] || cat.finding_type}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {cat.count} finding{cat.count === 1 ? "" : "s"}
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="text-xs font-bold text-slate-900">
                            {formatMoney(cat.active_currency_amount, data.active_currency)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Operational Summary Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Card>
              <CardHeader className="py-3.5 flex flex-row items-center justify-between">
                <CardTitle>Latest SAP Import</CardTitle>
                <Database className="h-4 w-4 text-slate-400" />
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                {data.latest_import ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Category</span>
                      <span className="font-semibold text-slate-900 capitalize">
                        {data.latest_import.data_category.replace(/_/g, " ")}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Status</span>
                      <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
                        {data.latest_import.status}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Imported Rows</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {data.latest_import.imported_rows} / {data.latest_import.total_rows}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Timestamp</span>
                      <span>{formatDateTime(data.latest_import.created_at)}</span>
                    </div>
                  </>
                ) : (
                  <p className="text-slate-500">No imports recorded yet.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-3.5 flex flex-row items-center justify-between">
                <CardTitle>Latest Analysis Run</CardTitle>
                <Building2 className="h-4 w-4 text-slate-400" />
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                {data.latest_analysis_run ? (
                  <>
                    <div className="font-semibold text-slate-900">
                      {data.latest_analysis_run.name}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Run Code</span>
                      <span className="font-mono">{data.latest_analysis_run.run_code}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Records Scanned</span>
                      <span className="font-semibold tabular-nums">
                        {data.latest_analysis_run.records_scanned.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Suppliers Monitored</span>
                      <span className="font-semibold tabular-nums">
                        {data.supplier_overview.total_suppliers} ({data.supplier_overview.high_risk_suppliers} high-risk)
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-slate-500">No analysis runs recorded yet.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-3.5 flex flex-row items-center justify-between">
                <CardTitle>Recent Audit Activity</CardTitle>
                <Link href="/admin/audit-logs" className="text-xs text-[#0B192C] hover:underline">
                  Audit Log
                </Link>
              </CardHeader>
              <CardContent>
                {data.recent_activity.length === 0 ? (
                  <p className="text-xs text-slate-500">No recent activity.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {data.recent_activity.slice(0, 5).map((ev: any) => (
                      <li key={ev.id} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-0">
                        <span className="font-mono text-[11px] text-slate-800 truncate">
                          {ev.action}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatDateTime(ev.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
          {/* Top 5 Highest-Value Financial Leakage Findings */}
          {data.top_findings && data.top_findings.length > 0 && (
            <Card>
              <CardHeader className="py-3.5 flex flex-row items-center justify-between">
                <div>
                  <CardTitle>{t("dash.top_findings_title")}</CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5">{t("dash.top_findings_sub")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Link href="/reports">
                    <Button variant="outline" size="sm">
                      {locale === "tr" ? "PDF / HTML Rapor" : "PDF / HTML Report"}
                    </Button>
                  </Link>
                  <Link href="/findings">
                    <Button variant="ghost" size="sm">
                      {t("dash.view_all")}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </CardHeader>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2 text-left font-semibold">{t("findings.col.id")}</th>
                      <th className="px-4 py-2 text-left font-semibold">{t("findings.col.summary")}</th>
                      <th className="px-4 py-2 text-left font-semibold">{t("findings.col.status")}</th>
                      <th className="px-4 py-2 text-right font-semibold">{t("findings.col.potential")}</th>
                      <th className="px-4 py-2 text-right font-semibold"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.top_findings.map((f: any) => (
                      <tr key={f.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono font-semibold text-[#0B192C]" translate="no">
                          {f.finding_code}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-slate-900 line-clamp-1">{f.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {f.supplier_name || f.supplier_id} • {tFindingType(f.finding_type)}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge className="bg-amber-50 text-amber-800 border-amber-200">
                            {tStatus(f.finding_status)}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900" translate="no">
                          {formatMoney(f.potential_amount, f.currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Link href={`/findings/${f.id}`}>
                            <Button variant="outline" size="sm">
                              {t("findings.evidence")}
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      ) : null}
    </div>
  );
}
