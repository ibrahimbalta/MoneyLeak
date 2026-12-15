"use client";

import React, { useEffect, useState } from "react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";

export default function OrganizationSettingsPage() {
  const { hasPermission, pushToast, refreshSession } = useAuth();
  const [form, setForm] = useState({
    name: "",
    industry: "",
    sap_system_type: "SAP_S4HANA",
    default_currency: "EUR",
    country: "DE",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<any>("/api/v1/admin/organization")
      .then((o) =>
        setForm({
          name: o.name,
          industry: o.industry,
          sap_system_type: o.sap_system_type,
          default_currency: o.default_currency,
          country: o.country,
        })
      )
      .catch(() => {});
  }, []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/v1/admin/organization", {
        method: "PATCH",
        body: JSON.stringify(form),
      });
      await refreshSession();
      pushToast({ title: "Organization settings saved", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Save failed",
        description: err instanceof ApiError ? err.detail : "Unable to update settings.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const canEdit = hasPermission("admin:org");

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Organization Settings</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Tenant profile, primary SAP ERP architecture, and default reporting currency.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tenant Configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Organization Legal Name</label>
              <input
                disabled={!canEdit}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full h-9 rounded-md border border-slate-300 px-3"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Industry Sector</label>
                <input
                  disabled={!canEdit}
                  value={form.industry}
                  onChange={(e) => setForm((f) => ({ ...f, industry: e.target.value }))}
                  className="w-full h-9 rounded-md border border-slate-300 px-3"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Primary SAP Landscape</label>
                <select
                  disabled={!canEdit}
                  value={form.sap_system_type}
                  onChange={(e) => setForm((f) => ({ ...f, sap_system_type: e.target.value }))}
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-3"
                >
                  <option value="SAP_S4HANA">SAP S/4HANA</option>
                  <option value="SAP_ECC">SAP ECC 6.0</option>
                  <option value="HYBRID">Hybrid (ECC + S/4HANA)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Default Currency (ISO 4217)</label>
                <select
                  disabled={!canEdit}
                  value={form.default_currency}
                  onChange={(e) => setForm((f) => ({ ...f, default_currency: e.target.value }))}
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-3"
                >
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                  <option value="GBP">GBP</option>
                  <option value="CHF">CHF</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Headquarters Country (ISO-2)</label>
                <input
                  disabled={!canEdit}
                  maxLength={2}
                  value={form.country}
                  onChange={(e) => setForm((f) => ({ ...f, country: e.target.value.toUpperCase() }))}
                  className="w-full h-9 rounded-md border border-slate-300 px-3"
                />
              </div>
            </div>
            {canEdit && (
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save Organization Settings"}
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
