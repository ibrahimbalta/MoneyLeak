"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, RotateCw, Upload } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDateTime } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  DemoBadge,
  EmptyState,
  ErrorState,
} from "@/components/ui/primitives";

export default function ImportHistoryPage() {
  const { hasPermission, pushToast } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: any[] }>("/api/v1/imports/batches");
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Failed to load import history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleRetry = async (batchId: string) => {
    try {
      const res = await apiFetch(`/api/v1/imports/batches/${batchId}/retry`, {
        method: "POST",
      });
      pushToast({
        title: "Safe retry batch created",
        description: `New batch ${res.id.slice(0, 8)} ready for review.`,
        variant: "success",
      });
      loadHistory();
    } catch (err) {
      pushToast({
        title: "Retry failed",
        description: err instanceof ApiError ? err.detail : "Unable to create retry batch.",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Import History</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete audit trail of SAP CSV/XLSX upload batches, validation outcomes, and safe retry lineage.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadHistory}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Link href="/imports">
            <Button size="sm">
              <Upload className="h-3.5 w-3.5" />
              New Import
            </Button>
          </Link>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadHistory} />}

      <Card>
        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading import batches…</div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No import batches yet"
            description="Upload your first SAP CSV or XLSX extract in the SAP Data Import Center."
            action={
              <Link href="/imports">
                <Button size="sm">Start Import</Button>
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">File / Category</th>
                  <th className="px-4 py-2.5 text-left font-semibold">SAP Source</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Total</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Valid / Imported</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Invalid</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Created</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {b.file?.original_filename || "Seeded Baseline Extract"}
                        </span>
                        {b.is_demo && <DemoBadge />}
                      </div>
                      <div className="text-[11px] text-slate-500">{b.category_name}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                      {b.sap_source_system}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          b.status === "COMPLETED"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : b.status === "COMPLETED_WITH_ERRORS"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : b.status === "REJECTED" || b.status === "FAILED"
                            ? "bg-red-50 text-red-800 border-red-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }
                      >
                        {b.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{b.total_rows}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-emerald-700">
                      {b.imported_rows}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-red-700">
                      {b.invalid_rows}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDateTime(b.created_at)}</td>
                    <td className="px-4 py-3 text-right">
                      {b.file && hasPermission("imports:upload") && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRetry(b.id)}
                        >
                          <RotateCw className="h-3 w-3" />
                          Safe Retry
                        </Button>
                      )}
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
