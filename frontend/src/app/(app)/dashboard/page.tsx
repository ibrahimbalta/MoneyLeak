"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertOctagon,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  DollarSign,
  FileBarChart2,
  Filter,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  TrendingUp,
  Upload,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import {
  FINDING_STATUS_META,
  FINDING_TYPE_LABELS,
  formatDateTime,
  formatMoney,
  SEVERITY_META,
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
  InfoTooltip,
  Skeleton,
} from "@/components/ui/primitives";

const CATEGORY_COLORS: Record<string, string> = {
  DUPLICATE_PAYMENT: "#0A1220",
  PRICE_VARIANCE: "#2563EB",
  GR_IR_MISMATCH: "#D97706",
  MISSING_CREDIT_NOTE: "#E11D48",
  MISSED_CASH_DISCOUNT: "#059669",
};

export default function DashboardPage() {
  const { hasPermission, pushToast, refreshSession } = useAuth();
  const { locale, t, tFindingType, tStatus, tSeverity } = useI18n();
  const isTr = locale === "tr";

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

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

  const hasActiveFilters = Boolean(
    filters.data_scope !== "all" ||
      filters.currency ||
      filters.company_code ||
      filters.plant ||
      filters.supplier_id ||
      filters.finding_type ||
      filters.finding_status
  );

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
      setError(
        err instanceof ApiError
          ? err.detail
          : isTr
          ? "Yönetici özeti yüklenemedi."
          : "Failed to load executive dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, [filters, isTr]);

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
        title:
          action === "load"
            ? isTr
              ? "Demo verisi yüklendi"
              : "Demo dataset loaded"
            : isTr
            ? "Demo verisi temizlendi"
            : "Demo dataset cleared",
        description:
          action === "load"
            ? isTr
              ? "Örnek SAP şirket kodları, tedarikçiler ve bulgular yüklendi."
              : "Sample SAP company codes, suppliers, and findings seeded."
            : isTr
            ? "Tüm DEMO kayıtları temizlendi. Gerçek verileriniz korundu."
            : "All DEMO DATA records removed. Real imported data remains untouched.",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: isTr ? "İşlem başarısız" : "Demo action failed",
        description: err instanceof ApiError ? err.detail : "Error executing request.",
        variant: "error",
      });
    } finally {
      setDemoBusy(false);
    }
  };

  // Compute Donut Chart & KPI Ratios cleanly
  const pieData = useMemo(() => {
    if (!data?.categories) return [];
    return data.categories
      .map((cat: any) => ({
        key: cat.finding_type,
        name: tFindingType(cat.finding_type),
        value: Number(cat.active_currency_amount || 0),
        count: cat.count,
        color: CATEGORY_COLORS[cat.finding_type] || "#475569",
      }))
      .filter((x: any) => x.value > 0)
      .sort((a: any, b: any) => b.value - a.value);
  }, [data, tFindingType]);

  const totalPieAmount = useMemo(
    () => pieData.reduce((acc: number, item: any) => acc + item.value, 0) || 1,
    [pieData]
  );

  const ratios = useMemo(() => {
    if (!data?.kpis) return { validatedPct: 0, recoveredPct: 0, openPct: 0 };
    const pot = Number(data.kpis.total_potential_leakage || 0);
    const val = Number(data.kpis.validated_leakage || 0);
    const rec = Number(data.kpis.recovered_amount || 0);
    const totF = Number(data.kpis.total_findings || 0);
    const openF = Number(data.kpis.open_findings || 0);
    return {
      validatedPct: pot > 0 ? Math.min(100, Math.round((val / pot) * 100)) : 0,
      recoveredPct: pot > 0 ? Math.min(100, Math.round((rec / pot) * 100)) : 0,
      openPct: totF > 0 ? Math.min(100, Math.round((openF / totF) * 100)) : 0,
    };
  }, [data]);

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
            <Button
              size="sm"
              className="bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              <Activity className="h-3.5 w-3.5" />
              {t("dash.run_analysis_btn")}
            </Button>
          </Link>
          <Link href="/reports">
            <Button variant="outline" size="sm">
              <FileBarChart2 className="h-3.5 w-3.5" />
              {isTr ? "PDF / HTML Rapor" : "PDF / HTML Report"}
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
                {isTr ? "Demo Yükle" : "Load Demo"}
              </Button>
              {data?.has_demo_data && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={demoBusy}
                  onClick={() => handleDemoAction("reset")}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {isTr ? "Demoyu Temizle" : "Clear Demo"}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Active Uploaded Dataset Context Bar */}
      {data?.active_dataset && data.active_dataset.file_count > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#0A1220] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300 shrink-0">
              {isTr ? "Aktif Veri Seti" : "Active Dataset"}
            </span>
            <span className="font-mono font-semibold text-slate-900 truncate max-w-md" translate="no">
              {data.active_dataset.file_count === 1
                ? data.active_dataset.filenames[0]
                : `${data.active_dataset.file_count} ${isTr ? "dosya" : "files"}: ${data.active_dataset.filenames.slice(0, 3).join(", ")}${data.active_dataset.file_count > 3 ? "…" : ""}`}
            </span>
            {data.active_dataset.uploaded_at && (
              <span className="text-slate-400 hidden sm:inline">
                • {formatDateTime(data.active_dataset.uploaded_at)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 text-[11px] shrink-0">
            <Link
              href="/reports"
              className="font-medium text-emerald-700 hover:underline"
            >
              {isTr ? "Raporu Arşivle (PDF/HTML)" : "Archive Report (PDF/HTML)"}
            </Link>
            <span className="text-slate-300">|</span>
            <Link
              href="/imports/history"
              className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              {isTr ? "Yükleme Geçmişi" : "Import History"}
            </Link>
          </div>
        </div>
      )}

      {/* Demo Isolation Notice (Localized) */}
      {data?.has_demo_data && filters.data_scope !== "real" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <DemoBadge />
            <span>
              {isTr ? (
                <>
                  <strong>{data.demo_findings_count} demo bulgusu</strong> ve{" "}
                  <strong>{data.real_findings_count} gerçek SAP bulgusu</strong> görüntüleniyor.
                  Yalnızca gerçek veriler için kapsamı <em>Yalnızca Gerçek Veriler</em> yapabilirsiniz.
                </>
              ) : (
                <>
                  Displaying <strong>{data.demo_findings_count} demo findings</strong> alongside{" "}
                  <strong>{data.real_findings_count} real imported findings</strong>. Switch Data Scope
                  to <em>Real Imported Only</em> for production customer audit figures.
                </>
              )}
            </span>
          </div>
        </div>
      )}

      {/* Clean, Spacious Filter Bar (3 Primary Controls + Collapsible Advanced) */}
      <Card>
        <CardContent className="py-3 px-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mr-1">
                <Filter className="h-3.5 w-3.5 text-slate-500" />
                <span>{isTr ? "Filtreler:" : "Filters:"}</span>
              </div>

              <select
                aria-label="Data Scope"
                value={filters.data_scope}
                onChange={(e) => setFilters((f) => ({ ...f, data_scope: e.target.value }))}
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
              >
                <option value="all">{t("dash.scope_all")}</option>
                <option value="real">{t("dash.scope_real")}</option>
                <option value="demo">{t("dash.scope_demo")}</option>
              </select>

              <select
                aria-label="Currency"
                value={filters.currency}
                onChange={(e) => setFilters((f) => ({ ...f, currency: e.target.value }))}
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
              >
                <option value="">
                  {t("dash.currency")}: {data?.active_currency || "EUR"}
                </option>
                {(data?.available_currencies || ["EUR", "USD", "GBP"]).map((c: string) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Finding Category"
                value={filters.finding_type}
                onChange={(e) => setFilters((f) => ({ ...f, finding_type: e.target.value }))}
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
              >
                <option value="">{t("dash.all_categories")}</option>
                {Object.keys(FINDING_TYPE_LABELS).map((k) => (
                  <option key={k} value={k}>
                    {tFindingType(k)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => setShowAdvancedFilters((v) => !v)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {isTr ? "Detaylı Filtre" : "More Filters"}
                {showAdvancedFilters ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </Button>

              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-slate-600"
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
              )}
            </div>
          </div>

          {showAdvancedFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2.5 border-t border-slate-100">
              <select
                aria-label="Company Code"
                value={filters.company_code}
                onChange={(e) => setFilters((f) => ({ ...f, company_code: e.target.value }))}
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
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
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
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
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
              >
                <option value="">{t("dash.all_suppliers")}</option>
                {(data?.filter_options?.suppliers || []).map((s: any) => (
                  <option key={s.supplier_id} value={s.supplier_id}>
                    {s.supplier_id} — {s.supplier_name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Finding Status"
                value={filters.finding_status}
                onChange={(e) => setFilters((f) => ({ ...f, finding_status: e.target.value }))}
                className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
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
            </div>
          )}
        </CardContent>
      </Card>

      {error && <ErrorState message={error} onRetry={fetchSummary} />}

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* Color-Coded Executive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {/* 1. Potential Leakage */}
            <Card className="border-t-[3px] border-t-[#0A1220] hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1">
                    {t("dash.kpi.potential")}
                    <InfoTooltip
                      align="left"
                      title={isTr ? "Potansiyel Kaçak Nedir?" : "What is Potential Leakage?"}
                      text={
                        isTr
                          ? "5 tespit motorunun SAP kayıtlarında yakaladığı toplam şüpheli tutardır. Henüz denetçi onayı almamış bulguları da içerir; para birimleri asla birbirine karıştırılmaz."
                          : "Total financial anomaly amount flagged by all 5 engines in the active currency. Includes unverified alerts awaiting auditor review."
                      }
                    />
                  </span>
                  <span className="h-7 w-7 rounded-lg bg-slate-100 text-[#0A1220] flex items-center justify-center">
                    <DollarSign className="h-4 w-4" />
                  </span>
                </div>
                <div
                  className="text-xl font-bold text-[#0A1220] mt-2.5 tabular-nums tracking-tight"
                  translate="no"
                >
                  {formatMoney(data.kpis.total_potential_leakage, data.kpis.currency)}
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>{t("dash.currency")}</span>
                  <span className="font-mono font-bold text-slate-700" translate="no">
                    {data.kpis.currency}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* 2. Validated Leakage */}
            <Card className="border-t-[3px] border-t-blue-600 hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-blue-900 inline-flex items-center gap-1">
                    {t("dash.kpi.validated")}
                    <InfoTooltip
                      title={isTr ? "Doğrulanmış Kaçak Nedir?" : "What is Validated Leakage?"}
                      text={
                        isTr
                          ? "Finans veya iç denetim ekibi tarafından kanıtları incelenip 'Doğrula' butonuna basılarak kesinleştirilen gerçek kayıp tutarıdır."
                          : "Confirmed leakage amount verified and approved by an auditor against SAP source evidence."
                      }
                    />
                  </span>
                  <span className="h-7 w-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
                <div
                  className="text-xl font-bold text-blue-950 mt-2.5 tabular-nums tracking-tight"
                  translate="no"
                >
                  {formatMoney(data.kpis.validated_leakage, data.kpis.currency)}
                </div>
                <div className="mt-2 space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-blue-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${ratios.validatedPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>{t("dash.kpi.validated_sub")}</span>
                    <span className="font-semibold text-blue-700">{ratios.validatedPct}%</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 3. Recoverable Amount */}
            <Card className="border-t-[3px] border-t-indigo-600 hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-indigo-900 inline-flex items-center gap-1">
                    {t("dash.kpi.recoverable")}
                    <InfoTooltip
                      title={isTr ? "Geri Kazanılabilir Tutar" : "Recoverable Amount"}
                      text={
                        isTr
                          ? "Tedarikçiden nakit iade veya alacak dekontu (credit note) olarak talep edilebilecek aktif tutardır (kaçırılan geçmiş iskontolar hariç tutulur)."
                          : "Active amount eligible to be reclaimed from suppliers via refund or credit memo."
                      }
                    />
                  </span>
                  <span className="h-7 w-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                </div>
                <div
                  className="text-xl font-bold text-indigo-950 mt-2.5 tabular-nums tracking-tight"
                  translate="no"
                >
                  {formatMoney(data.kpis.recoverable_amount, data.kpis.currency)}
                </div>
                <div className="text-[11px] text-indigo-700/80 mt-2">
                  {t("dash.kpi.recoverable_sub")}
                </div>
              </CardContent>
            </Card>

            {/* 4. Recovered Amount */}
            <Card className="border-t-[3px] border-t-emerald-600 bg-emerald-50/30 hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-emerald-900 inline-flex items-center gap-1">
                    {t("dash.kpi.recovered")}
                    <InfoTooltip
                      title={isTr ? "Tahsil Edilen Tutar" : "Recovered Amount"}
                      text={
                        isTr
                          ? "Geri Kazanım Vakaları üzerinden tedarikçiden fiilen geri alınan nakit veya mahsuplaşılan alacak dekontu toplamıdır."
                          : "Actual cash or credit notes realized and closed via Recovery Cases."
                      }
                    />
                  </span>
                  <span className="h-7 w-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
                <div
                  className="text-xl font-bold text-emerald-800 mt-2.5 tabular-nums tracking-tight"
                  translate="no"
                >
                  {formatMoney(data.kpis.recovered_amount, data.kpis.currency)}
                </div>
                <div className="mt-2 space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-emerald-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${ratios.recoveredPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-emerald-800">
                    <span>{t("dash.kpi.recovered_sub")}</span>
                    <span className="font-bold">{ratios.recoveredPct}%</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 5. Open Findings */}
            <Card className="border-t-[3px] border-t-amber-500 hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-amber-900 inline-flex items-center gap-1">
                    {t("dash.kpi.open")}
                    <InfoTooltip
                      title={isTr ? "Açık Bulgular" : "Open Findings"}
                      text={
                        isTr
                          ? "Henüz kapatılmamış veya reddedilmemiş, inceleme/tahsilat sürecindeki aktif bulgu adedidir."
                          : "Active findings currently under review, validated, or awaiting recovery settlement."
                      }
                    />
                  </span>
                  <span className="h-7 w-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                    <AlertOctagon className="h-4 w-4" />
                  </span>
                </div>
                <div className="text-xl font-bold text-slate-900 mt-2.5 tabular-nums">
                  {data.kpis.open_findings.toLocaleString()}
                </div>
                <div className="mt-2 space-y-1">
                  <div className="h-1.5 w-full rounded-full bg-amber-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all"
                      style={{ width: `${ratios.openPct}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {isTr
                      ? `Toplam ${data.kpis.total_findings.toLocaleString()} bulgudan`
                      : `of ${data.kpis.total_findings.toLocaleString()} total findings`}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 6. Critical Findings */}
            <Card className="border-t-[3px] border-t-red-600 bg-red-50/30 hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-red-900 inline-flex items-center gap-1">
                    {t("dash.kpi.critical")}
                    <InfoTooltip
                      align="right"
                      title={isTr ? "Kritik Bulgular" : "Critical Findings"}
                      text={
                        isTr
                          ? "Yüksek tutarlı ve yüksek güven skorlu, AP/Denetim ekibinin öncelikli olarak incelemesi gereken en acil kaçak kayıtlarıdır."
                          : "High-value, high-confidence leakage alerts requiring immediate AP and audit attention."
                      }
                    />
                  </span>
                  <span className="h-7 w-7 rounded-lg bg-red-100 text-red-600 flex items-center justify-center">
                    <ShieldAlert className="h-4 w-4" />
                  </span>
                </div>
                <div className="text-xl font-bold text-red-700 mt-2.5 tabular-nums">
                  {data.kpis.critical_findings.toLocaleString()}
                </div>
                <div className="text-[11px] font-medium text-red-700 mt-2">
                  {t("dash.kpi.critical_sub")}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Main Dual Visual Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Monthly Leakage vs. Recovery Trend Chart */}
            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>
                    {t("dash.trends_title")} ({data.active_currency})
                  </CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5">{t("dash.trends_sub")}</p>
                </div>
                {data.has_demo_data && <DemoBadge />}
              </CardHeader>
              <CardContent>
                {data.monthly_trends.length === 0 ? (
                  <EmptyState
                    title={
                      isTr
                        ? "Seçili filtreler için trend verisi yok"
                        : "No financial trend data for selected filters"
                    }
                    description={
                      isTr
                        ? "Grafikleri görmek için SAP CSV/XLSX verisi yükleyin veya demo verisini açın."
                        : "Import SAP CSV/XLSX extracts or load the demo dataset to populate executive trend charts."
                    }
                    action={
                      <Link href="/imports">
                        <Button size="sm">{t("dash.import_btn")}</Button>
                      </Link>
                    }
                  />
                ) : (
                  <div className="h-[290px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.monthly_trends}
                        margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis
                          dataKey="month"
                          tick={{ fontSize: 11, fill: "#475569" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "#475569" }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) =>
                            v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                          }
                        />
                        <Tooltip
                          cursor={{ fill: "#F8FAFC" }}
                          contentStyle={{
                            fontSize: "12px",
                            borderRadius: "8px",
                            borderColor: "#CBD5E1",
                          }}
                          formatter={(val: any, name: any) => [
                            formatMoney(Number(val), data.active_currency),
                            name === "potential"
                              ? t("dash.kpi.potential")
                              : t("dash.kpi.recovered"),
                          ]}
                        />
                        <Legend
                          wrapperStyle={{ fontSize: "11px" }}
                          formatter={(value) =>
                            value === "potential"
                              ? t("dash.kpi.potential")
                              : t("dash.kpi.recovered")
                          }
                        />
                        <Bar
                          dataKey="potential"
                          fill="#1E3A5F"
                          radius={[5, 5, 0, 0]}
                          maxBarSize={42}
                        />
                        <Bar
                          dataKey="recovered"
                          fill="#059669"
                          radius={[5, 5, 0, 0]}
                          maxBarSize={42}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Color-Coded Donut Chart + Engine Breakdown */}
            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>{t("dash.categories_title")}</CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t("dash.categories_sub")} ({data.active_currency})
                  </p>
                </div>
                <Link
                  href="/findings"
                  className="text-xs font-semibold text-[#0A1220] hover:underline inline-flex items-center gap-0.5"
                >
                  {t("dash.view_all")}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent>
                {pieData.length === 0 ? (
                  <EmptyState
                    title={isTr ? "Kategori verisi yok" : "No category breakdown"}
                    description={
                      isTr
                        ? "5 tespit motorunu çalıştırdığınızda dağılım burada görünecektir."
                        : "Run the 5 detection engines to populate the category chart."
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    <div className="h-[175px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={48}
                            outerRadius={76}
                            paddingAngle={2}
                          >
                            {pieData.map((entry: any) => (
                              <Cell key={entry.key} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              fontSize: "12px",
                              borderRadius: "8px",
                              borderColor: "#CBD5E1",
                            }}
                            formatter={(val: any) => [
                              formatMoney(Number(val), data.active_currency),
                              t("dash.kpi.potential"),
                            ]}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="space-y-2">
                      {pieData.map((item: any) => {
                        const pct = Math.round((item.value / totalPieAmount) * 100);
                        return (
                          <div
                            key={item.key}
                            className="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-100 last:border-0"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span className="font-medium text-slate-800 truncate">
                                {item.name}
                              </span>
                              <span className="text-[10px] text-slate-400">({item.count})</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0" translate="no">
                              <span className="font-semibold text-slate-900 tabular-nums">
                                {formatMoney(item.value, data.active_currency)}
                              </span>
                              <span className="text-[10px] font-bold text-slate-500 w-8 text-right">
                                {pct}%
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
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
                <Link href="/findings">
                  <Button variant="outline" size="sm">
                    {t("dash.view_all")}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </CardHeader>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-semibold">{t("findings.col.id")}</th>
                      <th className="px-4 py-2.5 text-left font-semibold">{t("findings.col.summary")}</th>
                      <th className="px-4 py-2.5 text-left font-semibold">{t("findings.col.severity")}</th>
                      <th className="px-4 py-2.5 text-left font-semibold">{t("findings.col.status")}</th>
                      <th className="px-4 py-2.5 text-right font-semibold">{t("findings.col.potential")}</th>
                      <th className="px-4 py-2.5 text-right font-semibold"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.top_findings.map((f: any) => {
                      const sevMeta = SEVERITY_META[f.severity] || {
                        className: "bg-slate-100 text-slate-700 border-slate-200",
                      };
                      const stMeta = FINDING_STATUS_META[f.finding_status] || {
                        className: "bg-slate-100 text-slate-700 border-slate-200",
                      };
                      return (
                        <tr key={f.id} className="hover:bg-slate-50/70">
                          <td
                            className="px-4 py-3 font-mono font-semibold text-[#0A1220]"
                            translate="no"
                          >
                            {f.finding_code}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 line-clamp-1">{f.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {f.supplier_name || f.supplier_id} • {tFindingType(f.finding_type)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge className={sevMeta.className}>{tSeverity(f.severity)}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            <Badge className={stMeta.className}>{tStatus(f.finding_status)}</Badge>
                          </td>
                          <td
                            className="px-4 py-3 text-right font-bold tabular-nums text-slate-900"
                            translate="no"
                          >
                            {formatMoney(f.potential_amount, f.currency)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link href={`/findings/${f.id}`}>
                              <Button variant="outline" size="sm">
                                {t("findings.evidence")}
                              </Button>
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Multi-Currency Integrity Breakdown (only if >1 currency exists) */}
          {Object.keys(data.totals_by_currency || {}).length > 1 && (
            <Card>
              <CardHeader className="py-3 flex flex-row items-center justify-between">
                <CardTitle>
                  {isTr
                    ? "Çoklu Para Birimi Risk Özeti (Kur Çevrimsiz)"
                    : "Multi-Currency Exposure Ledger (Unconverted)"}
                </CardTitle>
                <span className="text-[11px] text-slate-500">
                  {isTr
                    ? "Katı para birimi izolasyonu — yukarıdan para birimi seçerek grafikleri filtreleyin"
                    : "Strict currency isolation — select a currency above to inspect monthly charts"}
                </span>
              </CardHeader>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-left font-semibold px-5 py-2.5">{t("dash.currency")}</th>
                      <th className="text-right font-semibold px-5 py-2.5">{t("dash.kpi.potential")}</th>
                      <th className="text-right font-semibold px-5 py-2.5">{t("dash.kpi.validated")}</th>
                      <th className="text-right font-semibold px-5 py-2.5">{t("dash.kpi.recoverable")}</th>
                      <th className="text-right font-semibold px-5 py-2.5">{t("dash.kpi.recovered")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums" translate="no">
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

          {/* Compact 3-Card Operations Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card>
              <CardHeader className="py-3.5 flex flex-row items-center justify-between">
                <CardTitle>{t("dash.latest_import")}</CardTitle>
                <Database className="h-4 w-4 text-slate-400" />
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                {data.latest_import ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{isTr ? "Kategori" : "Category"}</span>
                      <span className="font-semibold text-slate-900">
                        {data.latest_import.data_category}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{isTr ? "Durum" : "Status"}</span>
                      <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
                        {data.latest_import.status}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{isTr ? "Aktarılan Satır" : "Imported Rows"}</span>
                      <span className="font-semibold tabular-nums">
                        {data.latest_import.imported_rows} / {data.latest_import.total_rows}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{isTr ? "Tarih" : "Timestamp"}</span>
                      <span>{formatDateTime(data.latest_import.created_at)}</span>
                    </div>
                  </>
                ) : (
                  <p className="text-slate-500">
                    {isTr ? "Henüz veri yüklemesi yok." : "No imports recorded yet."}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-3.5 flex flex-row items-center justify-between">
                <CardTitle>{t("dash.latest_run")}</CardTitle>
                <Building2 className="h-4 w-4 text-slate-400" />
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                {data.latest_analysis_run ? (
                  <>
                    <div className="font-semibold text-slate-900 truncate">
                      {data.latest_analysis_run.name}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t("runs.col.code")}</span>
                      <span className="font-mono" translate="no">
                        {data.latest_analysis_run.run_code}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t("runs.col.scanned")}</span>
                      <span className="font-semibold tabular-nums">
                        {data.latest_analysis_run.records_scanned.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">
                        {isTr ? "İzlenen Tedarikçi" : "Suppliers Monitored"}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {data.supplier_overview.total_suppliers} ({data.supplier_overview.high_risk_suppliers}{" "}
                        {isTr ? "yüksek risk" : "high-risk"})
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-slate-500">
                    {isTr ? "Henüz analiz çalıştırması yok." : "No analysis runs recorded yet."}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-3.5 flex flex-row items-center justify-between">
                <CardTitle>{t("dash.recent_activity")}</CardTitle>
                <Link href="/admin/audit-logs" className="text-xs text-[#0A1220] font-semibold hover:underline">
                  {t("sidebar.audit_logs")}
                </Link>
              </CardHeader>
              <CardContent>
                {data.recent_activity.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {isTr ? "Henüz hareket kaydı yok." : "No recent activity."}
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {data.recent_activity.slice(0, 5).map((ev: any) => (
                      <li
                        key={ev.id}
                        className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-0"
                      >
                        <span className="font-mono text-[11px] text-slate-800 truncate" translate="no">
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
        </>
      ) : null}
    </div>
  );
}
