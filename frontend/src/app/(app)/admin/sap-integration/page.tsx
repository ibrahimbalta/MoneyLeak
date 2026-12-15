"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FolderSync, Plus, Play, ShieldAlert, Trash2 } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDateTime } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/primitives";

export default function SapIntegrationPage() {
  const { hasPermission, pushToast } = useAuth();
  const [adapters, setAdapters] = useState<any>(null);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [scanningId, setScanningId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    mode: "DROP_ZONE",
    sap_source_system: "SAP_S4HANA",
    data_category: "supplier_invoices",
    drop_zone_subfolder: "nightly_invoices",
    odata_endpoint_url: "",
    auto_run_analysis: true,
  });

  const canEdit = hasPermission("admin:org");

  const loadData = useCallback(async () => {
    try {
      const [ad, profs] = await Promise.all([
        apiFetch("/api/v1/admin/sap-adapters"),
        apiFetch<{ items: any[] }>("/api/v1/admin/sap-ingestion-profiles"),
      ]);
      setAdapters(ad);
      setProfiles(profs.items);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/sap-ingestion-profiles", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          odata_endpoint_url: form.mode === "ODATA_READ_ONLY" ? form.odata_endpoint_url : null,
          drop_zone_subfolder: form.mode === "DROP_ZONE" ? form.drop_zone_subfolder : null,
        }),
      });
      setForm((f) => ({ ...f, name: "" }));
      pushToast({ title: "SAP ingestion profile created", variant: "success" });
      loadData();
    } catch (err) {
      pushToast({
        title: "Failed to create profile",
        description: err instanceof ApiError ? err.detail : "Error",
        variant: "error",
      });
    }
  };

  const handleScan = async (id: string) => {
    setScanningId(id);
    try {
      const summary = await apiFetch<any>(`/api/v1/admin/sap-ingestion-profiles/${id}/scan`, {
        method: "POST",
      });
      pushToast({
        title: "Drop-Zone scan completed",
        description: `Found ${summary.files_found} file(s), imported ${summary.total_rows_imported} row(s).`,
        variant: "success",
      });
      loadData();
    } catch (err) {
      pushToast({
        title: "Scan failed",
        description: err instanceof ApiError ? err.detail : "Error",
        variant: "error",
      });
    } finally {
      setScanningId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/v1/admin/sap-ingestion-profiles/${id}`, { method: "DELETE" });
      pushToast({ title: "Profile removed", variant: "default" });
      loadData();
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">
          SAP Integration Settings (ECC & S/4HANA)
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Read-only Source Adapters, automated SFTP/Drop-Zone ingestion profiles, and S/4HANA OData standby configuration.
        </p>
      </div>

      <div className="rounded-lg border border-slate-300 bg-white p-4 flex items-start gap-3 text-xs">
        <ShieldAlert className="h-5 w-5 text-[#0B192C] shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-slate-900">
            Zero SAP Production Write Policy (Read-Only By Design)
          </p>
          <p className="text-slate-600 mt-0.5">
            MoneyLeak Hunter never connects directly to your SAP production database and never executes write operations against SAP. Automated ingestion operates strictly via encrypted Drop-Zone extracts or read-only HTTPS OData/CDS views.
          </p>
        </div>
      </div>

      {/* Phase 5: Automated Read-Only Ingestion Profiles */}
      <Card className="border-slate-300">
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderSync className="h-4 w-4 text-[#0B192C]" />
            <div>
              <CardTitle>Automated Read-Only SAP Ingestion Profiles</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure tenant-isolated SFTP Drop-Zone folders or read-only S/4HANA OData endpoints with optional auto-analysis.
              </p>
            </div>
          </div>
          <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
            Drop-Zone Active
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {canEdit && (
            <form
              onSubmit={handleCreateProfile}
              className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs pb-4 border-b border-slate-100"
            >
              <input
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Profile Name (e.g., Nightly RBKP)"
                className="h-8 rounded border border-slate-300 px-2.5"
              />
              <select
                value={form.mode}
                onChange={(e) => setForm((f) => ({ ...f, mode: e.target.value }))}
                className="h-8 rounded border border-slate-300 bg-white px-2"
              >
                <option value="DROP_ZONE">SFTP / Drop-Zone</option>
                <option value="ODATA_READ_ONLY">S/4HANA OData (Read-Only)</option>
              </select>
              <select
                value={form.data_category}
                onChange={(e) => setForm((f) => ({ ...f, data_category: e.target.value }))}
                className="h-8 rounded border border-slate-300 bg-white px-2"
              >
                <option value="suppliers">Suppliers</option>
                <option value="purchase_orders">Purchase Orders</option>
                <option value="purchase_order_items">PO Items</option>
                <option value="goods_receipts">Goods Receipts</option>
                <option value="supplier_invoices">Supplier Invoices</option>
                <option value="invoice_items">Invoice Items</option>
                <option value="payments">Payments</option>
                <option value="returns">Returns</option>
                <option value="credit_notes">Credit Notes</option>
              </select>
              {form.mode === "DROP_ZONE" ? (
                <input
                  required
                  value={form.drop_zone_subfolder}
                  onChange={(e) => setForm((f) => ({ ...f, drop_zone_subfolder: e.target.value }))}
                  placeholder="Subfolder (e.g., nightly_rbkp)"
                  className="h-8 rounded border border-slate-300 px-2.5 sm:col-span-2"
                />
              ) : (
                <input
                  required
                  value={form.odata_endpoint_url}
                  onChange={(e) => setForm((f) => ({ ...f, odata_endpoint_url: e.target.value }))}
                  placeholder="https://sap-s4.corp/sap/opu/odata/..."
                  className="h-8 rounded border border-slate-300 px-2.5 sm:col-span-2"
                />
              )}
              <Button type="submit" size="sm">
                <Plus className="h-3.5 w-3.5" />
                Add Profile
              </Button>
            </form>
          )}

          {profiles.length === 0 ? (
            <p className="text-xs text-slate-500">
              No automated ingestion profiles configured yet. Create a Drop-Zone profile above to enable one-click or scheduled folder ingestion.
            </p>
          ) : (
            <div className="space-y-2.5">
              {profiles.map((p) => (
                <div
                  key={p.id}
                  className="rounded-md border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{p.name}</span>
                      <Badge className="bg-slate-100 text-slate-700 border-slate-200 font-mono text-[10px]">
                        {p.mode}
                      </Badge>
                      <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200 font-mono text-[10px]">
                        {p.data_category}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {p.mode === "DROP_ZONE"
                        ? `Subfolder: dropzone/<tenant>/${p.drop_zone_subfolder}`
                        : `OData URL: ${p.odata_endpoint_url}`}
                      {p.last_scan_at && ` • Last scan: ${formatDateTime(p.last_scan_at)}`}
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-2">
                      {p.mode === "DROP_ZONE" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={scanningId === p.id}
                          onClick={() => handleScan(p.id)}
                        >
                          <Play className="h-3 w-3" />
                          {scanningId === p.id ? "Scanning…" : "Scan Drop-Zone"}
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(p.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {adapters && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[adapters.ecc, adapters.s4hana].map((ad: any) => (
            <Card key={ad.system_type}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>{ad.display_name}</CardTitle>
                <Badge className="bg-slate-100 text-slate-700 border-slate-200">
                  Source Adapter Active
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">SAP Source</th>
                        <th className="px-3 py-2 text-left font-semibold">Description</th>
                        <th className="px-3 py-2 text-left font-semibold">Canonical Entity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {Object.entries(ad.tables).map(([tbl, info]: [string, any]) => (
                        <tr key={tbl}>
                          <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                            {tbl}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600">{info.description}</td>
                          <td className="px-3 py-1.5 font-mono text-[11px] text-emerald-800">
                            {info.canonical}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {ad.cds_views && (
                  <div>
                    <div className="font-semibold text-slate-800 mb-1.5">
                      Supported S/4HANA CDS Views (Reference)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ad.cds_views.map((v: string) => (
                        <Badge
                          key={v}
                          className="bg-slate-50 text-slate-700 border-slate-200 font-mono text-[10px]"
                        >
                          {v}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
