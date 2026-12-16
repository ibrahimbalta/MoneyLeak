"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Briefcase, Download, FileText, ShieldCheck } from "lucide-react";
import { apiDownload, apiFetch, ApiError } from "@/lib/api";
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
  ErrorState,
} from "@/components/ui/primitives";

const STATUSES = [
  "POTENTIAL",
  "UNDER_REVIEW",
  "VALIDATED",
  "RECOVERY_REQUESTED",
  "RECOVERED",
  "REJECTED",
  "CLOSED",
];

export default function FindingDetailPage() {
  const params = useParams<{ id: string }>();
  const { hasPermission, pushToast } = useAuth();
  const { locale, t, tFindingType, tStatus, tSeverity } = useI18n();
  const [finding, setFinding] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newStatus, setNewStatus] = useState("UNDER_REVIEW");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/v1/findings/${params.id}`);
      setFinding(res);
      setNewStatus(res.finding_status);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Finding not found.");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiFetch(`/api/v1/findings/${params.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ finding_status: newStatus, notes: notes || null }),
      });
      setFinding(updated);
      setNotes("");
      pushToast({
        title: "Finding status updated",
        description: `Transitioned to ${newStatus} and recorded in audit log.`,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: "Update failed",
        description: err instanceof ApiError ? err.detail : "Unable to update status.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenRecoveryCase = async () => {
    if (!finding) return;
    try {
      const res = await apiFetch("/api/v1/recovery-cases", {
        method: "POST",
        body: JSON.stringify({
          finding_id: finding.id,
          target_amount: finding.recoverable_amount || finding.potential_amount,
          notes: `Recovery case opened from finding ${finding.finding_code}.`,
        }),
      });
      pushToast({
        title: "Recovery case created",
        description: `Case ${res.case_number} is now open.`,
        variant: "success",
      });
      loadDetail();
    } catch (err) {
      pushToast({
        title: "Failed to open recovery case",
        description: err instanceof ApiError ? err.detail : "Error creating case.",
        variant: "error",
      });
    }
  };

  if (loading) return <div className="text-xs text-slate-500">Loading finding evidence…</div>;
  if (error || !finding) return <ErrorState message={error || "Finding not found."} />;

  const statusMeta = FINDING_STATUS_META[finding.finding_status] || {
    label: finding.finding_status,
    className: "bg-slate-100 text-slate-700 border-slate-200",
  };
  const sevMeta = SEVERITY_META[finding.severity] || {
    label: finding.severity,
    className: "bg-slate-100 text-slate-700 border-slate-200",
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/findings"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {locale === "tr" ? "Finansal Bulgulara Dön" : "Back to Financial Findings"}
        </Link>
        <div className="flex items-center gap-2">
          {hasPermission("reports:export") && (
            <Button
              variant="outline"
              size="sm"
              disabled={downloadingPdf}
              onClick={async () => {
                setDownloadingPdf(true);
                try {
                  await apiDownload(
                    `/api/v1/reports/findings/${finding.id}/claim-pack.pdf`,
                    `moneyleak_claim_pack_${finding.finding_code}.pdf`
                  );
                  pushToast({
                    title: locale === "tr" ? "Talep Dosyası (PDF) indirildi" : "Claim Pack PDF downloaded",
                    variant: "success",
                  });
                } catch (err) {
                  pushToast({
                    title: locale === "tr" ? "İndirme hatası" : "Download failed",
                    description: err instanceof ApiError ? err.detail : "Error downloading PDF.",
                    variant: "error",
                  });
                } finally {
                  setDownloadingPdf(false);
                }
              }}
            >
              <Download className="h-3.5 w-3.5" />
              {downloadingPdf
                ? "…"
                : locale === "tr"
                ? "Tedarikçi Talep Dosyası (PDF)"
                : "Download Claim Pack (PDF)"}
            </Button>
          )}
          {hasPermission("recovery:manage") && (
            <Button size="sm" onClick={handleOpenRecoveryCase}>
              <Briefcase className="h-3.5 w-3.5" />
              {locale === "tr" ? "Geri Kazanım Vakası Aç" : "Open Recovery Case"}
            </Button>
          )}
        </div>
      </div>

      {/* Summary Banner */}
      <Card>
        <CardContent className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-[#0B192C]" translate="no">
              {finding.finding_code}
            </span>
            <Badge className={sevMeta.className}>{tSeverity(finding.severity)}</Badge>
            <Badge className={statusMeta.className}>{tStatus(finding.finding_status)}</Badge>
            <Badge className="bg-slate-100 text-slate-700 border-slate-200">
              {tFindingType(finding.finding_type)}
            </Badge>
            {finding.is_demo && <DemoBadge />}
          </div>
          <h1 className="text-lg font-bold text-slate-900 mt-2">{finding.title}</h1>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            {finding.evidence_summary}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-4 border-t border-slate-100">
            <div>
              <div className="text-[11px] text-slate-500">{t("dash.kpi.potential")}</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums" translate="no">
                {formatMoney(finding.potential_amount, finding.currency)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">{t("dash.kpi.validated")}</div>
              <div className="text-lg font-bold text-slate-900 tabular-nums" translate="no">
                {formatMoney(finding.validated_amount, finding.currency)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">{t("dash.kpi.recoverable")}</div>
              <div className="text-lg font-bold text-indigo-700 tabular-nums" translate="no">
                {formatMoney(finding.recoverable_amount, finding.currency)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">{t("dash.kpi.recovered")}</div>
              <div className="text-lg font-bold text-emerald-700 tabular-nums" translate="no">
                {formatMoney(finding.recovered_amount, finding.currency)}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Evidence Records */}
        <Card className="lg:col-span-8">
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-slate-500" />
              <CardTitle>Source Document Evidence & Provenance</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-xs text-slate-600 flex flex-wrap gap-4 pb-3 border-b border-slate-100">
              <span>
                <strong>Supplier:</strong>{" "}
                <Link
                  href={`/suppliers/${finding.supplier_id}`}
                  className="text-[#0B192C] font-medium hover:underline"
                >
                  {finding.supplier_name} ({finding.supplier_id})
                </Link>
              </span>
              <span>
                <strong>Company Code:</strong> {finding.company_code}
              </span>
              {finding.plant && (
                <span>
                  <strong>Plant:</strong> {finding.plant}
                </span>
              )}
              <span>
                <strong>Rule:</strong> <span className="font-mono">{finding.detection_rule}</span>
              </span>
              <span>
                <strong>Confidence:</strong> {finding.confidence_score}%
              </span>
            </div>

            {finding.evidence_records?.map((ev: any) => (
              <div
                key={ev.id}
                className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-slate-900">
                    Document <span className="font-mono">{ev.document_number}</span>
                    {ev.sap_source_table && (
                      <Badge className="ml-2 bg-white text-slate-700 border-slate-200 font-mono text-[10px]">
                        SAP {ev.sap_source_table}
                      </Badge>
                    )}
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">
                    {ev.source_file_name} : Row {ev.source_row_number}
                  </span>
                </div>
                <p className="text-slate-600">{ev.description}</p>
                <pre className="mt-2 rounded bg-white border border-slate-200 p-2 font-mono text-[11px] text-slate-700 overflow-x-auto">
                  {JSON.stringify(ev.evidence_payload, null, 2)}
                </pre>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Workflow Status Update */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-slate-500" />
              <CardTitle>Audit Workflow & Status</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleStatusUpdate} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Finding Status
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  disabled={!hasPermission("findings:manage")}
                  className="w-full h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Audit Note (Logged)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={!hasPermission("findings:manage")}
                  placeholder="Document verification rationale or supplier response…"
                  className="w-full rounded-md border border-slate-300 p-2 text-xs"
                />
              </div>
              <Button
                type="submit"
                disabled={!hasPermission("findings:manage") || saving}
                className="w-full"
              >
                {saving ? "Saving…" : "Update Audit Status"}
              </Button>
            </form>

            {finding.recovery_cases?.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <div className="text-xs font-semibold text-slate-800">
                  Linked Recovery Cases
                </div>
                {finding.recovery_cases.map((rc: any) => (
                  <div
                    key={rc.id}
                    className="rounded border border-slate-200 p-2.5 text-xs flex items-center justify-between"
                  >
                    <div>
                      <div className="font-mono font-semibold text-slate-900">
                        {rc.case_number}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatDateTime(rc.created_at)}
                      </div>
                    </div>
                    <Badge className="bg-slate-100 text-slate-800 border-slate-200">
                      {rc.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
