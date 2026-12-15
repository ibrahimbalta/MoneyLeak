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
import { ArrowUpDown, Download, Eye, Play, Search } from "lucide-react";
import { API_BASE_URL, apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  FINDING_STATUS_META,
  FINDING_TYPE_LABELS,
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
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningEngine, setRunningEngine] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState("");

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

  const columns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: "finding_code",
        header: "Finding ID",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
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
        header: "Summary & Supplier",
        cell: ({ row }) => (
          <div className="max-w-md">
            <div className="font-medium text-slate-900 line-clamp-1">
              {row.original.title}
            </div>
            <div className="text-[11px] text-slate-500">
              {row.original.supplier_name || row.original.supplier_id} • CC{" "}
              {row.original.company_code}
              {!fixedType && (
                <> • {FINDING_TYPE_LABELS[row.original.finding_type] || row.original.finding_type}</>
              )}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "severity",
        header: "Severity",
        cell: ({ row }) => {
          const meta = SEVERITY_META[row.original.severity] || {
            label: row.original.severity,
            className: "bg-slate-100 text-slate-700 border-slate-200",
          };
          return <Badge className={meta.className}>{meta.label}</Badge>;
        },
      },
      {
        accessorKey: "finding_status",
        header: "Status",
        cell: ({ row }) => {
          const meta = FINDING_STATUS_META[row.original.finding_status] || {
            label: row.original.finding_status,
            className: "bg-slate-100 text-slate-700 border-slate-200",
          };
          return <Badge className={meta.className}>{meta.label}</Badge>;
        },
      },
      {
        accessorKey: "potential_amount",
        header: ({ column }) => (
          <button
            type="button"
            className="inline-flex items-center gap-1 font-semibold"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Potential
            <ArrowUpDown className="h-3 w-3" />
          </button>
        ),
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums text-slate-900">
            {formatMoney(row.original.potential_amount, row.original.currency)}
          </span>
        ),
      },
      {
        accessorKey: "recovered_amount",
        header: "Recovered",
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums text-emerald-700">
            {formatMoney(row.original.recovered_amount, row.original.currency)}
          </span>
        ),
      },
      {
        accessorKey: "detected_at",
        header: "Detected",
        cell: ({ row }) => (
          <span className="text-slate-600">{formatDate(row.original.detected_at)}</span>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <Link href={`/findings/${row.original.id}`}>
            <Button variant="outline" size="sm">
              <Eye className="h-3.5 w-3.5" />
              Evidence
            </Button>
          </Link>
        ),
      },
    ],
    [fixedType]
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
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h1>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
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
                      name: `${title} Targeted Scan`,
                      data_scope: "all",
                      engines: [fixedType],
                    }),
                  });
                  pushToast({
                    title: `${title} scan completed`,
                    description: `Scanned ${res.records_scanned} records, ${res.findings_generated} new finding(s).`,
                    variant: "success",
                  });
                  await loadFindings();
                } catch (err) {
                  pushToast({
                    title: "Scan failed",
                    description: err instanceof ApiError ? err.detail : "Error running engine.",
                    variant: "error",
                  });
                } finally {
                  setRunningEngine(false);
                }
              }}
            >
              <Play className="h-3.5 w-3.5" />
              {runningEngine ? "Scanning…" : `Run ${title} Engine`}
            </Button>
          )}
          {hasPermission("reports:export") && (
            <a
              href={`${API_BASE_URL}/api/v1/findings/export${
                fixedType ? `?finding_type=${fixedType}` : ""
              }`}
              download
            >
              <Button variant="outline" size="sm">
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            </a>
          )}
        </div>
      </div>

      {phase2Capabilities && phase2Description && (
        <Card className="border-emerald-200/80 bg-emerald-50/30">
          <CardContent className="py-3 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-semibold text-emerald-950">
                Phase 2 Detection Engine Active:
              </span>{" "}
              <span className="text-emerald-900">
                Automated rules for {title} are enabled. Click{" "}
                <strong>Run {title} Engine</strong> above or configure thresholds in{" "}
                <Link href="/admin/system" className="underline font-medium">
                  System Settings
                </Link>
                .
              </span>
            </div>
            <Badge className="bg-emerald-100 text-emerald-900 border-emerald-300 shrink-0">
              ENGINE ACTIVE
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
              placeholder="Filter by finding code, title, or supplier…"
              className="h-8 w-full rounded-md border border-slate-300 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="POTENTIAL">Potential</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="VALIDATED">Validated</option>
            <option value="RECOVERY_REQUESTED">Recovery Requested</option>
            <option value="RECOVERED">Recovered</option>
            <option value="REJECTED">Rejected</option>
            <option value="CLOSED">Closed</option>
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="">All Currencies</option>
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
          </select>
        </CardContent>
      </Card>

      {error && <ErrorState message={error} onRetry={loadFindings} />}

      <Card>
        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading findings…</div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No findings match your criteria"
            description="Adjust your filters or load the demo dataset on the Dashboard to inspect sample audit findings."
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
    </div>
  );
}
