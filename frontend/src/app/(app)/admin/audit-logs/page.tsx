"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { API_BASE_URL, apiFetch, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { Badge, Button, Card, EmptyState, ErrorState } from "@/components/ui/primitives";

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ items: any[] }>("/api/v1/admin/audit-logs")
      .then((res) => setLogs(res.items))
      .catch((err) => setError(err instanceof ApiError ? err.detail : "Access denied."));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Audit Logs</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Immutable security and compliance trail for authentication, imports, analysis runs, rule updates, and exports.
          </p>
        </div>
        {!error && (
          <div className="flex items-center gap-2">
            <a href={`${API_BASE_URL}/api/v1/admin/audit-logs/export?format=csv`} download>
              <Button variant="outline" size="sm">
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            </a>
            <a href={`${API_BASE_URL}/api/v1/admin/audit-logs/export?format=json`} download>
              <Button variant="outline" size="sm">
                <Download className="h-3.5 w-3.5" />
                Export SIEM JSON
              </Button>
            </a>
          </div>
        )}
      </div>

      {error ? (
        <ErrorState title="Audit Logs Restricted" message={error} />
      ) : (
        <Card>
          {logs.length === 0 ? (
            <EmptyState title="No audit events yet" description="System actions will be logged here automatically." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Timestamp</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Action</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Actor</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Resource</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Metadata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                        {formatDateTime(l.created_at)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge className="bg-slate-100 text-slate-800 border-slate-200 font-mono text-[10px]">
                          {l.action}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {l.user ? l.user.email : "System"}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                        {l.resource_type}
                        {l.resource_id ? `:${l.resource_id.slice(0, 8)}` : ""}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[10px] text-slate-500 max-w-md truncate">
                        {JSON.stringify(l.metadata)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
