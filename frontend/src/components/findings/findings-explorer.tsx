"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowUpDown, CheckCircle2, Download, Eye, FileBarChart2, Play, Search } from "lucide-react";
import { apiDownload, apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import {
  FINDING_STATUS_META,
  formatDate,
  formatMoney,
  SEVERITY_META,
} from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  DemoBadge,
  EmptyState,
  ErrorState,
} from "@/components/ui/primitives";
import { ExecutiveNarrativeReport } from "@/components/findings/executive-narrative-report";

interface FindingsExplorerProps {
  title: string;
  subtitle: string;
  fixedType?: string;
  phase2Description?: string;
  phase2Capabilities?: string[];
}

export function FindingsExplorer({
  title,
  subtitle,
  fixedType,
  phase2Description,
  phase2Capabilities,
}: FindingsExplorerProps) {
  const searchParams = useSearchParams();
  const { hasPermission, pushToast } = useAuth();
  const { locale, t, tFindingType, tStatus, tSeverity } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningEngine, setRunningEngine] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const [showBrief, setShowBrief] = useState(false);
  const [activeDataset, setActiveDataset] = useState<{
    file_count: number;
    filenames: string[];
    uploaded_at: string | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState("");

  const displayTitle = fixedType ? tFindingType(fixedType) : t("findings.title");
  const displaySubtitle = fixedType ? subtitle : t("findings.subtitle");

  const loadFindings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (fixedType) qs.set("finding_type", fixedType);
      if (statusFilter) qs.set("finding_status", statusFilter);
      if (severityFilter) qs.set("severity", severityFilter);
      if (currencyFilter) qs.set("currency", currencyFilter);
      if (search.trim()) qs.set("search", search.trim());
      const res = await apiFetch<{ items: any[] }>(`/api/v1/findings?${qs.toString()}`);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Failed to load findings.");
    } finally {
      setLoading(false);
    }
  }, [fixedType, statusFilter, severityFilter, currencyFilter, search]);

  useEffect(() => {
    loadFindings();
  }, [loadFindings]);

  useEffect(() => {
    apiFetch<any>("/api/v1/dashboard/summary?data_scope=all")
      .then((d) => {
        if (d?.active_dataset) setActiveDataset(d.active_dataset);
      })
      .catch(() => {});
  }, []);

  const handleQuickValidate = useCallback(
    async (findingId: string, findingCode: string) => {
      setValidatingId(findingId);
      try {
        const updated = await apiFetch(`/api/v1/findings/${findingId}/status`, {
          method: "PATCH",
          body: JSON.stringify({ finding_status: "VALIDATED" }),
        });
        setItems((prev) =>
          prev.map((item) => (item.id === findingId ? { ...item, ...updated } : item))
        );
        pushToast({
          title: locale === "tr" ? `${findingCode} doğrulandı` : `${findingCode} validated`,
          description:
            locale === "tr"
              ? "Bulgu doğrulanmış kaçak tutarına eklendi."
              : "Finding confirmed and added to Validated Leakage.",
          variant: "success",
        });
      } catch (err) {
        pushToast({
          title: locale === "tr" ? "Güncelleme başarısız" : "Update failed",
          description: err instanceof ApiError ? err.detail : "Error updating finding.",
          variant: "error",
        });
      } finally {
        setValidatingId(null);
      }
    },
    [locale, pushToast]
  );

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const qs = fixedType ? `?finding_type=${fixedType}` : "";
      await apiDownload(
        `/api/v1/findings/export${qs}`,
        `moneyleak_findings_${fixedType || "all"}.csv`
      );
      pushToast({
        title: locale === "tr" ? "Excel CSV indirildi" : "Excel CSV downloaded",
        description:
          locale === "tr"
            ? "UTF-8 Excel uyumlu bulgu listesi indirildi."
            : "UTF-8 Excel-ready findings register downloaded.",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: locale === "tr" ? "Dışa aktarma hatası" : "Export failed",
        description: err instanceof ApiError ? err.detail : "Unable to download CSV.",
        variant: "error",
      });
    } finally {
      setExporting(false);
    }
  };

  // Currency-safe live KPI strip for currently filtered findings
  const kpiSummary = useMemo(() => {
    const currencies = Array.from(new Set(items.map((i) => i.currency)));
    const singleCurrency = currencies.length === 1 ? currencies[0] : null;
    const potential = singleCurrency
      ? items.reduce((acc, i) => acc + Number(i.potential_amount || 0), 0)
      : null;
    const validated = singleCurrency
      ? items.reduce((acc, i) => acc + Number(i.validated_amount || 0), 0)
      : null;
    const recovered = singleCurrency
      ? items.reduce((acc, i) => acc + Number(i.recovered_amount || 0), 0)
      : null;
    return { count: items.length, singleCurrency, currencies, potential, validated, recovered };
  }, [items]);

  const columns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: "finding_code",
        header: t("findings.col.id"),
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5" translate="no">
            <Link
              href={`/findings/${row.original.id}`}
              className="font-mono font-semibold text-[#0B192C] hover:underline"
            >
              {row.original.finding_code}
            </Link>
            {row.original.is_demo && <DemoBadge />}
          </div>
        ),
      },
      {
        accessorKey: "title",
        header: t("findings.col.summary"),
        cell: ({ row }) => (
          <div className="max-w-md">
            <div className="font-medium text-slate-900 line-clamp-1">
              {row.original.title}
            </div>
            <div className="text-[11px] text-slate-500">
              {row.original.supplier_name || row.original.supplier_id} • CC{" "}
              {row.original.company_code}
              {!fixedType && <> • {tFindingType(row.original.finding_type)}</>}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "severity",
        header: t("findings.col.severity"),
        cell: ({ row }) => {
          const meta = SEVERITY_META[row.original.severity] || {
            label: row.original.severity,
            className: "bg-slate-100 text-slate-700 border-slate-200",
          };
          return <Badge className={meta.className}>{tSeverity(row.original.severity)}</Badge>;
        },
      },
      {
        accessorKey: "finding_status",
        header: t("findings.col.status"),
        cell: ({ row }) => {
          const meta = FINDING_STATUS_META[row.original.finding_status] || {
            label: row.original.finding_status,
            className: "bg-slate-100 text-slate-700 border-slate-200",
          };
          return <Badge className={meta.className}>{tStatus(row.original.finding_status)}</Badge>;
        },
      },
      {
        accessorKey: "potential_amount",
        sortingFn: (a, b) =>
          Number(a.original.potential_amount || 0) - Number(b.original.potential_amount || 0),
        header: ({ column }) => (
          <button
            type="button"
            className="inline-flex items-center gap-1 font-semibold"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            {t("findings.col.potential")}
            <ArrowUpDown className="h-3 w-3" />
          </button>
        ),
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums text-slate-900" translate="no">
            {formatMoney(row.original.potential_amount, row.original.currency)}
          </span>
        ),
      },
      {
        accessorKey: "recovered_amount",
        header: t("findings.col.recovered"),
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums text-emerald-700" translate="no">
            {formatMoney(row.original.recovered_amount, row.original.currency)}
          </span>
        ),
      },
      {
        accessorKey: "detected_at",
        header: t("findings.col.detected"),
        cell: ({ row }) => (
          <span className="text-slate-600">{formatDate(row.original.detected_at)}</span>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            {row.original.finding_status === "POTENTIAL" && hasPermission("findings:manage") && (
              <Button
                variant="outline"
                size="sm"
                className="text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                disabled={validatingId === row.original.id}
                onClick={() =>
                  handleQuickValidate(row.original.id, row.original.finding_code)
                }
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t("findings.quick_validate")}
              </Button>
            )}
            <Link href={`/findings/${row.original.id}`}>
              <Button variant="outline" size="sm">
                <Eye className="h-3.5 w-3.5" />
                {t("findings.evidence")}
              </Button>
            </Link>
          </div>
        ),
      },
    ],
    [fixedType, hasPermission, handleQuickValidate, t, tFindingType, tSeverity, tStatus, validatingId]
  );

  const table = useReactTable({
    data: items,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">{displayTitle}</h1>
          <p className="text-xs text-slate-500 mt-0.5">{displaySubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {items.length > 0 && (
            <Button
              size="sm"
              className="bg-[#0A1220] hover:bg-[#162338] text-white shadow-xs"
              onClick={() => setShowBrief(true)}
            >
              <FileBarChart2 className="h-3.5 w-3.5 text-emerald-400" />
              {locale === "tr" ? "Analiz Raporu (Özet)" : "Executive Analysis Brief"}
            </Button>
          )}
          {fixedType && hasPermission("findings:manage") && (
            <Button
              size="sm"
              disabled={runningEngine}
              onClick={async () => {
                setRunningEngine(true);
                try {
                  const res = await apiFetch("/api/v1/analysis-runs", {
                    method: "POST",
                    body: JSON.stringify({
                      name: `${displayTitle} Targeted Scan`,
                      data_scope: "all",
                      engines: [fixedType],
                    }),
                  });
                  pushToast({
                    title: `${displayTitle} — ${locale === "tr" ? "tarama tamamlandı" : "scan completed"}`,
                    description: `${res.records_scanned} ${locale === "tr" ? "kayıt tarandı" : "records scanned"}, ${res.findings_generated} ${locale === "tr" ? "yeni bulgu" : "new finding(s)"}.`,
                    variant: "success",
                  });
                  await loadFindings();
                } catch (err) {
                  pushToast({
                    title: locale === "tr" ? "Tarama başarısız" : "Scan failed",
                    description: err instanceof ApiError ? err.detail : "Error running engine.",
                    variant: "error",
                  });
                } finally {
                  setRunningEngine(false);
                }
              }}
            >
              <Play className="h-3.5 w-3.5" />
              {runningEngine
                ? locale === "tr"
                  ? "Taranıyor…"
                  : "Scanning…"
                : `${t("findings.run_engine")}`}
            </Button>
          )}
          {hasPermission("reports:export") && (
            <Button
              variant="outline"
              size="sm"
              disabled={exporting}
              onClick={handleExportCsv}
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? "…" : t("findings.export_csv")}
            </Button>
          )}
        </div>
      </div>

      {/* Active Uploaded Dataset Context Bar */}
      {activeDataset && activeDataset.file_count > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center rounded-md bg-[#0A1220] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300 shrink-0">
              {locale === "tr" ? "Aktif Veri Seti" : "Active Dataset"}
            </span>
            <span className="font-mono font-semibold text-slate-900 truncate max-w-md" translate="no">
              {activeDataset.file_count === 1
                ? activeDataset.filenames[0]
                : `${activeDataset.file_count} ${locale === "tr" ? "dosya" : "files"}: ${activeDataset.filenames.slice(0, 3).join(", ")}${activeDataset.file_count > 3 ? "…" : ""}`}
            </span>
            {activeDataset.uploaded_at && (
              <span className="text-slate-400 hidden sm:inline">
                • {formatDate(activeDataset.uploaded_at)}
              </span>
            )}
          </div>
          <Link
            href="/imports"
            className="text-[11px] font-medium text-emerald-700 hover:underline shrink-0"
          >
            {locale === "tr" ? "Yeni Dosya Yükle →" : "Upload New Dataset →"}
          </Link>
        </div>
      )}

      {/* Live Summary KPI Strip */}
      {!loading && items.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                {t("findings.summary_count")}
              </div>
              <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                {kpiSummary.count.toLocaleString()}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                {t("findings.summary_potential")}
              </div>
              <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums" translate="no">
                {kpiSummary.singleCurrency && kpiSummary.potential !== null
                  ? formatMoney(kpiSummary.potential, kpiSummary.singleCurrency)
                  : locale === "tr"
                  ? "Para birimi seçin"
                  : "Select currency"}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                {t("findings.summary_validated")}
              </div>
              <div className="text-lg font-bold text-emerald-700 mt-0.5 tabular-nums" translate="no">
                {kpiSummary.singleCurrency && kpiSummary.validated !== null
                  ? formatMoney(kpiSummary.validated, kpiSummary.singleCurrency)
                  : "—"}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                {t("findings.summary_recovered")}
              </div>
              <div className="text-lg font-bold text-emerald-800 mt-0.5 tabular-nums" translate="no">
                {kpiSummary.singleCurrency && kpiSummary.recovered !== null
                  ? formatMoney(kpiSummary.recovered, kpiSummary.singleCurrency)
                  : "—"}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {phase2Capabilities && phase2Description && (
        <Card className="border-emerald-200/80 bg-emerald-50/30">
          <CardContent className="py-3 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-semibold text-emerald-950">
                {locale === "tr" ? "Tespit Motoru Aktif:" : "Detection Engine Active:"}
              </span>{" "}
              <span className="text-emerald-900">
                {locale === "tr"
                  ? `${displayTitle} kuralları aktif. Yukarıdaki "${t("findings.run_engine")}" butonuyla tarama yapabilir veya `
                  : `Automated rules for ${displayTitle} are enabled. Click "${t("findings.run_engine")}" above or configure thresholds in `}
                <Link href="/admin/system" className="underline font-medium">
                  {t("sidebar.system")}
                </Link>
                {locale === "tr" ? " ekranından eşikleri düzenleyebilirsiniz." : "."}
              </span>
            </div>
            <Badge className="bg-emerald-100 text-emerald-900 border-emerald-300 shrink-0">
              {locale === "tr" ? "MOTOR AKTİF" : "ENGINE ACTIVE"}
            </Badge>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="py-3 px-4 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("findings.search_placeholder")}
              className="h-8 w-full rounded-md border border-slate-300 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="">{t("findings.all_statuses")}</option>
            <option value="POTENTIAL">{tStatus("POTENTIAL")}</option>
            <option value="UNDER_REVIEW">{tStatus("UNDER_REVIEW")}</option>
            <option value="VALIDATED">{tStatus("VALIDATED")}</option>
            <option value="RECOVERY_REQUESTED">{tStatus("RECOVERY_REQUESTED")}</option>
            <option value="RECOVERED">{tStatus("RECOVERED")}</option>
            <option value="REJECTED">{tStatus("REJECTED")}</option>
            <option value="CLOSED">{tStatus("CLOSED")}</option>
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="">{t("findings.all_severities")}</option>
            <option value="CRITICAL">{tSeverity("CRITICAL")}</option>
            <option value="HIGH">{tSeverity("HIGH")}</option>
            <option value="MEDIUM">{tSeverity("MEDIUM")}</option>
            <option value="LOW">{tSeverity("LOW")}</option>
          </select>
          <select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="">{t("findings.all_currencies")}</option>
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
          </select>
        </CardContent>
      </Card>

      {error && <ErrorState message={error} onRetry={loadFindings} />}

      <Card>
        {loading ? (
          <div className="p-6 text-xs text-slate-500">
            {locale === "tr" ? "Bulgular yükleniyor…" : "Loading findings…"}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title={
              locale === "tr"
                ? "Kriterlere uygun bulgu bulunamadı"
                : "No findings match your criteria"
            }
            description={
              locale === "tr"
                ? "Filtrelerinizi değiştirin veya SAP verisi yükleyip analiz çalıştırın."
                : "Adjust your filters or import SAP data and run an analysis."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((header) => (
                      <th key={header.id} className="px-4 py-2.5 text-left font-semibold">
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3 align-middle">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ExecutiveNarrativeReport
        open={showBrief}
        onClose={() => setShowBrief(false)}
        items={items}
        scopeLabel={
          activeDataset && activeDataset.file_count > 0
            ? `${displayTitle} • ${activeDataset.filenames[0]}${activeDataset.file_count > 1 ? ` (+${activeDataset.file_count - 1})` : ""}`
            : displayTitle
        }
      />
    </div>
  );
}
