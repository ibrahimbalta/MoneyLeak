"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Lock, Database, Sliders, KeyRound, Archive } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/primitives";

export default function SystemSettingsPage() {
  const { hasPermission, pushToast } = useAuth();
  const [rules, setRules] = useState<any[]>([]);
  const [savingRule, setSavingRule] = useState<string | null>(null);

  const [retention, setRetention] = useState({
    raw_import_retention_days: 365,
    finding_retention_days: 2555,
    audit_log_retention_days: 2555,
    auto_purge_enabled: false,
    last_purge_at: null as string | null,
  });
  const [purgePreview, setPurgePreview] = useState<any>(null);

  const [sso, setSso] = useState({
    provider: "ENTRA_ID",
    issuer_url: "",
    client_id: "",
    allowed_email_domains: "",
    default_role_code: "READ_ONLY_VIEWER",
    enforce_sso: false,
    is_enabled: false,
  });

  const canEdit = hasPermission("admin:org");

  const loadAll = useCallback(async () => {
    try {
      const [rulesRes, retRes] = await Promise.all([
        apiFetch<{ items: any[] }>("/api/v1/admin/rules"),
        apiFetch<any>("/api/v1/admin/retention-policy"),
      ]);
      setRules(rulesRes.items);
      setRetention(retRes);
      if (canEdit) {
        const ssoRes = await apiFetch<any>("/api/v1/admin/sso");
        setSso({
          provider: ssoRes.provider,
          issuer_url: ssoRes.issuer_url || "",
          client_id: ssoRes.client_id || "",
          allowed_email_domains: (ssoRes.allowed_email_domains || []).join(", "),
          default_role_code: ssoRes.default_role_code,
          enforce_sso: ssoRes.enforce_sso,
          is_enabled: ssoRes.is_enabled,
        });
      }
    } catch {
      // ignore
    }
  }, [canEdit]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const updateLocalRule = (ruleCode: string, patch: Record<string, any>) => {
    setRules((prev) =>
      prev.map((r) => (r.rule_code === ruleCode ? { ...r, ...patch } : r))
    );
  };

  const saveRule = async (rule: any) => {
    setSavingRule(rule.rule_code);
    try {
      await apiFetch(`/api/v1/admin/rules/${rule.rule_code}`, {
        method: "PUT",
        body: JSON.stringify({
          is_enabled: rule.is_enabled,
          threshold_amount: Number(rule.threshold_amount),
          tolerance_pct: Number(rule.tolerance_pct),
          lookback_days: Number(rule.lookback_days),
        }),
      });
      pushToast({
        title: `Rule ${rule.rule_code} saved`,
        description: "Updated detection threshold recorded in audit log.",
        variant: "success",
      });
      loadAll();
    } catch (err) {
      pushToast({
        title: "Failed to save rule",
        description: err instanceof ApiError ? err.detail : "Error updating rule.",
        variant: "error",
      });
    } finally {
      setSavingRule(null);
    }
  };

  const handleSaveRetention = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await apiFetch<any>("/api/v1/admin/retention-policy", {
        method: "PUT",
        body: JSON.stringify({
          raw_import_retention_days: Number(retention.raw_import_retention_days),
          finding_retention_days: Number(retention.finding_retention_days),
          audit_log_retention_days: Number(retention.audit_log_retention_days),
          auto_purge_enabled: retention.auto_purge_enabled,
        }),
      });
      setRetention(updated);
      pushToast({ title: "Data retention policy updated", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Retention update failed",
        description: err instanceof ApiError ? err.detail : "Error",
        variant: "error",
      });
    }
  };

  const handlePurge = async (dryRun: boolean) => {
    try {
      const res = await apiFetch<any>("/api/v1/admin/retention-policy/purge", {
        method: "POST",
        body: JSON.stringify({ dry_run: dryRun }),
      });
      setPurgePreview(res);
      pushToast({
        title: dryRun ? "Retention dry-run completed" : "Expired source records purged",
        description: `${res.eligible_source_records} source record(s) matched cutoff.`,
        variant: dryRun ? "default" : "success",
      });
    } catch (err) {
      pushToast({
        title: "Purge failed",
        description: err instanceof ApiError ? err.detail : "Error",
        variant: "error",
      });
    }
  };

  const handleSaveSso = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/sso", {
        method: "PUT",
        body: JSON.stringify({
          provider: sso.provider,
          issuer_url: sso.issuer_url || null,
          client_id: sso.client_id || null,
          allowed_email_domains: sso.allowed_email_domains
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          default_role_code: sso.default_role_code,
          enforce_sso: sso.enforce_sso,
          is_enabled: sso.is_enabled,
        }),
      });
      pushToast({ title: "Enterprise SSO configuration saved", variant: "success" });
    } catch (err) {
      pushToast({
        title: "SSO update failed",
        description: err instanceof ApiError ? err.detail : "Error",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">System Settings</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Security posture, detection engine thresholds, GDPR/SOX data retention, and Enterprise SSO configuration.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-600" />
            <CardTitle>Authentication & Sessions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-slate-600">
            <p><strong>Hashing:</strong> Argon2id (64 MiB memory cost)</p>
            <p><strong>Session Storage:</strong> SHA-256 hashed opaque tokens</p>
            <p><strong>Cookie Policy:</strong> HttpOnly, SameSite=Lax</p>
            <p><strong>Expiration:</strong> 12 hours rolling / explicit logout</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <Database className="h-4 w-4 text-[#0B192C]" />
            <CardTitle>Financial Precision</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-slate-600">
            <p><strong>Monetary Storage:</strong> DECIMAL(18, 4)</p>
            <p><strong>Floating-Point Math:</strong> Prohibited</p>
            <p><strong>Multi-Currency:</strong> Strict per-currency isolation + audited FX</p>
            <p><strong>Provenance:</strong> Source file + row number retained</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <CardTitle>SAP Production Safety</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-slate-600">
            <p><strong>Direct SAP DB Connection:</strong> Disabled by design</p>
            <p><strong>SAP Write Operations:</strong> Prohibited</p>
            <p><strong>Formula / Macro Execution:</strong> Blocked</p>
            <p><strong>Upload Cap:</strong> 25 MB per file (.csv / .xlsx)</p>
          </CardContent>
        </Card>
      </div>

      {/* Phase 2 Detection Rule Configuration */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#0B192C]" />
            <div>
              <CardTitle>Detection Engine Rules & Materiality Thresholds</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Organization-scoped thresholds applied during automated financial leakage analysis runs.
              </p>
            </div>
          </div>
          <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
            Active
          </Badge>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Rule</th>
                <th className="px-4 py-2.5 text-left font-semibold">Enabled</th>
                <th className="px-4 py-2.5 text-left font-semibold">Min Amount</th>
                <th className="px-4 py-2.5 text-left font-semibold">Tolerance %</th>
                <th className="px-4 py-2.5 text-left font-semibold">Window (Days)</th>
                <th className="px-4 py-2.5 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((r) => (
                <tr key={r.rule_code}>
                  <td className="px-4 py-3 max-w-md">
                    <div className="font-mono font-semibold text-slate-900">{r.rule_code}</div>
                    <div className="font-medium text-slate-800">{r.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{r.description}</div>
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={r.is_enabled}
                      onChange={(e) =>
                        updateLocalRule(r.rule_code, { is_enabled: e.target.checked })
                      }
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      disabled={!canEdit}
                      value={r.threshold_amount}
                      onChange={(e) =>
                        updateLocalRule(r.rule_code, { threshold_amount: e.target.value })
                      }
                      className="h-8 w-24 rounded border border-slate-300 px-2 tabular-nums"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      disabled={!canEdit}
                      value={r.tolerance_pct}
                      onChange={(e) =>
                        updateLocalRule(r.rule_code, { tolerance_pct: e.target.value })
                      }
                      className="h-8 w-20 rounded border border-slate-300 px-2 tabular-nums"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      min="1"
                      max="3650"
                      disabled={!canEdit}
                      value={r.lookback_days}
                      onChange={(e) =>
                        updateLocalRule(r.rule_code, { lookback_days: e.target.value })
                      }
                      className="h-8 w-20 rounded border border-slate-300 px-2 tabular-nums"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={savingRule === r.rule_code}
                        onClick={() => saveRule(r)}
                      >
                        {savingRule === r.rule_code ? "Saving…" : "Save"}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Phase 4: Data Retention (GDPR / SOX) & Enterprise SSO */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <Archive className="h-4 w-4 text-[#0B192C]" />
            <div>
              <CardTitle>Data Retention & Purge Policy (GDPR / SOX)</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure retention windows and run safe dry-run or live purges on expired raw import rows.
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveRetention} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Raw Imports (Days)</label>
                  <input
                    type="number"
                    min={30}
                    max={3650}
                    disabled={!canEdit}
                    value={retention.raw_import_retention_days}
                    onChange={(e) =>
                      setRetention((p) => ({ ...p, raw_import_retention_days: Number(e.target.value) }))
                    }
                    className="h-8 w-full rounded border border-slate-300 px-2.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Findings (Days)</label>
                  <input
                    type="number"
                    min={90}
                    max={3650}
                    disabled={!canEdit}
                    value={retention.finding_retention_days}
                    onChange={(e) =>
                      setRetention((p) => ({ ...p, finding_retention_days: Number(e.target.value) }))
                    }
                    className="h-8 w-full rounded border border-slate-300 px-2.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Audit Logs (Days)</label>
                  <input
                    type="number"
                    min={365}
                    max={3650}
                    disabled={!canEdit}
                    value={retention.audit_log_retention_days}
                    onChange={(e) =>
                      setRetention((p) => ({ ...p, audit_log_retention_days: Number(e.target.value) }))
                    }
                    className="h-8 w-full rounded border border-slate-300 px-2.5 tabular-nums"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={retention.auto_purge_enabled}
                  onChange={(e) =>
                    setRetention((p) => ({ ...p, auto_purge_enabled: e.target.checked }))
                  }
                />
                Enable scheduled automated retention purge
              </label>
              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button type="submit" size="sm">
                    Save Policy
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => handlePurge(true)}>
                    Dry-Run Purge Preview
                  </Button>
                </div>
              )}
              {purgePreview && (
                <div className="rounded bg-slate-50 border border-slate-200 p-2.5 text-[11px] text-slate-700">
                  Cutoff: <span className="font-mono">{purgePreview.cutoff_date.slice(0, 10)}</span> •{" "}
                  Eligible source records: <strong>{purgePreview.eligible_source_records}</strong>
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#0B192C]" />
            <div>
              <CardTitle>Enterprise SSO (OIDC / SAML 2.0)</CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure Microsoft Entra ID, Okta, or corporate OIDC identity providers.
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveSso} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Identity Provider</label>
                  <select
                    disabled={!canEdit}
                    value={sso.provider}
                    onChange={(e) => setSso((s) => ({ ...s, provider: e.target.value }))}
                    className="h-8 w-full rounded border border-slate-300 bg-white px-2"
                  >
                    <option value="ENTRA_ID">Microsoft Entra ID</option>
                    <option value="OKTA">Okta Workforce</option>
                    <option value="GENERIC_OIDC">Generic OIDC</option>
                    <option value="SAML_2_0">SAML 2.0</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Client / App ID</label>
                  <input
                    disabled={!canEdit}
                    value={sso.client_id}
                    onChange={(e) => setSso((s) => ({ ...s, client_id: e.target.value }))}
                    placeholder="e.g., 8b4e...c91a"
                    className="h-8 w-full rounded border border-slate-300 px-2.5"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">HTTPS Issuer / Metadata URL</label>
                <input
                  disabled={!canEdit}
                  value={sso.issuer_url}
                  onChange={(e) => setSso((s) => ({ ...s, issuer_url: e.target.value }))}
                  placeholder="https://login.microsoftonline.com/<tenant-id>/v2.0"
                  className="h-8 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Allowed Corporate Domains</label>
                <input
                  disabled={!canEdit}
                  value={sso.allowed_email_domains}
                  onChange={(e) => setSso((s) => ({ ...s, allowed_email_domains: e.target.value }))}
                  placeholder="rheinwerk-mfg.com, rheinwerk-na.com"
                  className="h-8 w-full rounded border border-slate-300 px-2.5"
                />
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={sso.is_enabled}
                    onChange={(e) => setSso((s) => ({ ...s, is_enabled: e.target.checked }))}
                  />
                  Enable SSO
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={sso.enforce_sso}
                    onChange={(e) => setSso((s) => ({ ...s, enforce_sso: e.target.checked }))}
                  />
                  Enforce SSO-Only Login
                </label>
              </div>
              {canEdit && (
                <Button type="submit" size="sm">
                  Save SSO Configuration
                </Button>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
