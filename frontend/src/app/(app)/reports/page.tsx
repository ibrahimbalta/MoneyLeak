"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, FileText, Globe, Plus } from "lucide-react";
import { apiDownload, apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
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
  const { locale, t } = useI18n();
  const [targetCurrency, setTargetCurrency] = useState("EUR");
  const [dataScope, setDataScope] = useState("all");
  const [consolidated, setConsolidated] = useState<any>(null);
  const [fxRates, setFxRates] = useState<any[]>([]);
  const [downloading, setDownloading] = useState<string | null>(null);

  const handleDownload = async (key: string, path: string, filename: string) => {
    setDownloading(key);
    try {
      await apiDownload(path, filename);
      pushToast({
        title: locale === "tr" ? "Rapor indirildi" : "Report downloaded",
        description: filename,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: locale === "tr" ? "İndirme başarısız" : "Download failed",
        description: err instanceof ApiError ? err.detail : "Error downloading report.",
        variant: "error",
      });
    } finally {
      setDownloading(null);
    }
  };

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
            {t("reports.title")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{t("reports.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Board Currency"
            value={targetCurrency}
            onChange={(e) => setTargetCurrency(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="EUR">{t("reports.consolidate_in")}: EUR</option>
            <option value="USD">{t("reports.consolidate_in")}: USD</option>
            <option value="GBP">{t("reports.consolidate_in")}: GBP</option>
          </select>
          <select
            aria-label="Report Data Scope"
            value={dataScope}
            onChange={(e) => setDataScope(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="all">{t("dash.scope_all")}</option>
            <option value="real">{t("dash.scope_real")}</option>
            <option value="demo">{t("dash.scope_demo")}</option>
          </select>
        </div>
      </div>

      {/* Downloadable Executive Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="border-slate-300">
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#0B192C]" />
              <CardTitle>{t("reports.pdf_title")}</CardTitle>
            </div>
            <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
              {locale === "tr" ? "Grafikli PDF" : "Charts PDF"}
            </Badge>
          </CardHeader>
          <CardContent className="text-xs space-y-3">
            <p className="text-slate-600 leading-relaxed">{t("reports.pdf_desc")}</p>
            {hasPermission("reports:export") ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  disabled={downloading === "pdf_tr"}
                  onClick={() =>
                    handleDownload(
                      "pdf_tr",
                      `/api/v1/reports/executive-audit.pdf?target_currency=${targetCurrency}&data_scope=${dataScope}&lang=tr`,
                      `moneyleak_cfo_denetim_raporu_${targetCurrency}_TR.pdf`
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloading === "pdf_tr" ? "…" : `${t("reports.download_pdf_tr")} (${targetCurrency})`}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={downloading === "pdf_en"}
                  onClick={() =>
                    handleDownload(
                      "pdf_en",
                      `/api/v1/reports/executive-audit.pdf?target_currency=${targetCurrency}&data_scope=${dataScope}&lang=en`,
                      `moneyleak_cfo_audit_report_${targetCurrency}_EN.pdf`
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloading === "pdf_en" ? "…" : `${t("reports.download_pdf_en")} (${targetCurrency})`}
                </Button>
              </div>
            ) : (
              <span className="text-amber-700 font-medium">
                Requires reports:export permission
              </span>
            )}
          </CardContent>
        </Card>

        <Card className="border-emerald-300 bg-emerald-50/20">
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-emerald-700" />
              <CardTitle>
                {locale === "tr"
                  ? "İnteraktif Grafikli Rapor (HTML)"
                  : "Interactive Graphical Report (HTML)"}
              </CardTitle>
            </div>
            <Badge className="bg-[#0B192C] text-emerald-300 border-[#0B192C]">
              {locale === "tr" ? "SVG Grafikler" : "Interactive SVG"}
            </Badge>
          </CardHeader>
          <CardContent className="text-xs space-y-3">
            <p className="text-slate-600 leading-relaxed">
              {locale === "tr"
                ? "Çevrimdışı her tarayıcıda açılabilen, 3 vektörel SVG grafik (5 motor, önem dağılımı, ilk 10 tedarikçi), canlı arama/filtre ve PDF yazdırma özellikli yönetim kurulu dosyası."
                : "Self-contained offline HTML5 boardroom dossier with 3 vector SVG charts (5 engines, severity donut, top 10 suppliers), live search/filter, and Print-to-PDF."}
            </p>
            {hasPermission("reports:export") ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  className="bg-emerald-700 hover:bg-emerald-800 text-white"
                  disabled={downloading === "html_tr"}
                  onClick={() =>
                    handleDownload(
                      "html_tr",
                      `/api/v1/reports/executive-audit.html?target_currency=${targetCurrency}&data_scope=${dataScope}&lang=tr`,
                      `moneyleak_grafikli_rapor_${targetCurrency}_TR.html`
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloading === "html_tr"
                    ? "…"
                    : locale === "tr"
                    ? `Türkçe HTML İndir (${targetCurrency})`
                    : `Turkish HTML (${targetCurrency})`}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={downloading === "html_en"}
                  onClick={() =>
                    handleDownload(
                      "html_en",
                      `/api/v1/reports/executive-audit.html?target_currency=${targetCurrency}&data_scope=${dataScope}&lang=en`,
                      `moneyleak_interactive_report_${targetCurrency}_EN.html`
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloading === "html_en"
                    ? "…"
                    : locale === "tr"
                    ? `İngilizce HTML İndir (${targetCurrency})`
                    : `English HTML (${targetCurrency})`}
                </Button>
              </div>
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
              <CardTitle>{t("reports.csv_title")}</CardTitle>
            </div>
            <Badge className="bg-slate-100 text-slate-700 border-slate-200">
              {locale === "tr" ? "Excel UTF-8" : "Audit Logged"}
            </Badge>
          </CardHeader>
          <CardContent className="text-xs space-y-3">
            <p className="text-slate-600 leading-relaxed">{t("reports.csv_desc")}</p>
            {hasPermission("reports:export") ? (
              <Button
                variant="outline"
                size="sm"
                disabled={downloading === "csv"}
                onClick={() =>
                  handleDownload(
                    "csv",
                    "/api/v1/findings/export",
                    "moneyleak_bulgular_excel.csv"
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                {downloading === "csv" ? "…" : t("reports.download_csv")}
              </Button>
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
