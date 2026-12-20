"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { API_BASE_URL, apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  InfoTooltip,
} from "@/components/ui/primitives";

const STEPS = [
  { id: 1, label: "1. Category & Template" },
  { id: 2, label: "2. Upload CSV / XLSX" },
  { id: 3, label: "3. Map Columns" },
  { id: 4, label: "4. Preview & Validate" },
  { id: 5, label: "5. Confirm & Summary" },
];

export default function DataImportsPage() {
  const { hasPermission, pushToast } = useAuth();
  const { locale, t } = useI18n();
  const isTr = locale === "tr";
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("suppliers");
  const [sapSystem, setSapSystem] = useState<string>("SAP_S4HANA");
  const [step, setStep] = useState<number>(1);

  const [file, setFile] = useState<File | null>(null);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [batch, setBatch] = useState<any>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [saveTemplate, setSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");

  const [validation, setValidation] = useState<any>(null);
  const [validating, setValidating] = useState(false);
  const [explicitConfirmed, setExplicitConfirmed] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Smart Multi-File Auto-Import state
  const [smartFiles, setSmartFiles] = useState<File[]>([]);
  const [smartRunning, setSmartRunning] = useState(false);
  const [clearBeforeImport, setClearBeforeImport] = useState(true);
  const [clearingWorkspace, setClearingWorkspace] = useState(false);
  const [smartResults, setSmartResults] = useState<
    Array<{
      filename: string;
      status: "pending" | "uploading" | "done" | "error";
      category?: string;
      imported?: number;
      total?: number;
      invalid?: number;
      error?: string;
    }>
  >([]);

  const handleClearWorkspace = async () => {
    if (clearingWorkspace) return;
    const confirmed = window.confirm(
      isTr
        ? "Daha önce yüklenen tüm SAP verileri, bulgular ve analiz kayıtları temizlenecek. Emin misiniz?"
        : "All previously uploaded SAP data, findings, and analysis runs in this workspace will be cleared. Continue?"
    );
    if (!confirmed) return;
    setClearingWorkspace(true);
    try {
      const res = await apiFetch<{ deleted_records: number }>(
        "/api/v1/imports/clear-workspace?include_demo=true",
        { method: "POST" }
      );
      setSmartResults([]);
      pushToast({
        title: isTr ? "Çalışma alanı temizlendi" : "Workspace cleared",
        description: isTr
          ? `${res.deleted_records.toLocaleString("tr-TR")} eski kayıt temizlendi. Yeni dosyalarınız temiz sayfaya yüklenecek.`
          : `${res.deleted_records.toLocaleString()} previous records removed. Ready for a fresh dataset.`,
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: isTr ? "Temizleme başarısız" : "Clear failed",
        description: err instanceof ApiError ? err.detail : "Unable to clear workspace.",
        variant: "error",
      });
    } finally {
      setClearingWorkspace(false);
    }
  };

  const handleSmartFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const sorted = Array.from(fileList).sort((a, b) => a.name.localeCompare(b.name));
    setSmartFiles(sorted);
    setSmartResults(
      sorted.map((f) => ({
        filename: f.name,
        status: "pending",
      }))
    );
  };

  const handleRunSmartImport = async () => {
    if (smartFiles.length === 0 || smartRunning) return;
    setSmartRunning(true);
    setErrorMsg(null);
    let successCount = 0;
    let clearedForThisBatch = false;

    for (let i = 0; i < smartFiles.length; i++) {
      const f = smartFiles[i];
      setSmartResults((prev) =>
        prev.map((item, idx) => (idx === i ? { ...item, status: "uploading", error: undefined } : item))
      );
      try {
        const lowerName = f.name.toLowerCase();
        const isXes = lowerName.endsWith(".xes") || lowerName.endsWith(".xes.gz");
        const form = new FormData();
        form.append("sap_source_system", sapSystem);
        if (!isXes) {
          form.append("allow_duplicate_file", "true");
        }
        // Clear old data atomically on the first valid file of this upload batch only
        if (clearBeforeImport && !clearedForThisBatch) {
          form.append("clear_before_import", "true");
        }
        form.append("file", f);

        const endpoint = isXes ? "/api/v1/imports/import-xes" : "/api/v1/imports/smart-import";
        const res = await apiFetch<any>(endpoint, {
          method: "POST",
          body: form,
        });
        successCount++;
        if (clearBeforeImport) {
          clearedForThisBatch = true;
        }
        setSmartResults((prev) =>
          prev.map((item, idx) =>
            idx === i
              ? {
                  ...item,
                  status: "done",
                  category: res.category_name || res.data_category,
                  imported: res.imported_rows,
                  total: res.total_rows,
                  invalid: res.invalid_rows,
                }
              : item
          )
        );
      } catch (err) {
        const msg = err instanceof ApiError ? err.detail : "Import failed.";
        setSmartResults((prev) =>
          prev.map((item, idx) => (idx === i ? { ...item, status: "error", error: msg } : item))
        );
      }
    }

    setSmartRunning(false);
    pushToast({
      title: isTr ? "Akıllı Yükleme tamamlandı" : "Smart Auto-Import finished",
      description: isTr
        ? `${smartFiles.length} dosyadan ${successCount} tanesi algılanıp aktarıldı.`
        : `${successCount} of ${smartFiles.length} file(s) automatically detected and imported.`,
      variant: successCount === smartFiles.length ? "success" : "warning",
    });
  };

  useEffect(() => {
    apiFetch<{ categories: any[] }>("/api/v1/imports/categories")
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  const currentCat = categories.find((c) => c.key === selectedCategory);

  const handleUpload = async () => {
    if (!file) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("data_category", selectedCategory);
      form.append("sap_source_system", sapSystem);
      form.append("allow_duplicate_file", String(allowDuplicate));
      form.append("file", file);

      const res = await apiFetch("/api/v1/imports/upload", {
        method: "POST",
        body: form,
      });
      setBatch(res);
      setMapping(res.mapping || res.suggested_mapping || {});
      setStep(3);
      pushToast({
        title: "File inspected",
        description: `${res.file.original_filename} (${res.total_rows} rows, ${res.file.detected_columns.length} columns detected).`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.detail : "File upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSaveMappingAndValidate = async () => {
    if (!batch) return;
    setErrorMsg(null);
    setValidating(true);
    try {
      await apiFetch(`/api/v1/imports/batches/${batch.id}/mapping`, {
        method: "PUT",
        body: JSON.stringify({
          mapping,
          save_as_template: saveTemplate,
          template_name: saveTemplate ? templateName : null,
        }),
      });
      const val = await apiFetch(`/api/v1/imports/batches/${batch.id}/validate`, {
        method: "POST",
      });
      setValidation(val);
      setExplicitConfirmed(false);
      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.detail : "Validation failed.");
    } finally {
      setValidating(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!batch || !explicitConfirmed) return;
    setErrorMsg(null);
    setCommitting(true);
    try {
      const res = await apiFetch(`/api/v1/imports/batches/${batch.id}/confirm`, {
        method: "POST",
      });
      setBatch(res);
      setStep(5);
      pushToast({
        title: "Import completed",
        description: `${res.imported_rows} canonical records persisted with source provenance.`,
        variant: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.detail : "Import confirmation failed.");
    } finally {
      setCommitting(false);
    }
  };

  const handleRejectBatch = async () => {
    if (!batch) return;
    try {
      const res = await apiFetch(`/api/v1/imports/batches/${batch.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason: "Rejected by user after validation review." }),
      });
      setBatch(res);
      pushToast({
        title: "Import batch rejected",
        description: "No canonical records were written.",
        variant: "warning",
      });
      setStep(1);
      setFile(null);
      setValidation(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.detail : "Failed to reject batch.");
    }
  };

  const resetWizard = () => {
    setStep(1);
    setFile(null);
    setBatch(null);
    setValidation(null);
    setExplicitConfirmed(false);
    setErrorMsg(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {t("imports.title")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{t("imports.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasPermission("imports:confirm") && (
            <Button
              variant="outline"
              size="sm"
              className="border-rose-200 text-rose-700 hover:bg-rose-50"
              disabled={clearingWorkspace || smartRunning}
              onClick={handleClearWorkspace}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {clearingWorkspace
                ? isTr
                  ? "Temizleniyor…"
                  : "Clearing…"
                : isTr
                ? "Eski Verileri Temizle"
                : "Clear Previous Data"}
            </Button>
          )}
          <Link href="/imports/history">
            <Button variant="outline" size="sm">
              <History className="h-3.5 w-3.5" />
              {t("imports.history")}
            </Button>
          </Link>
          <Link href="/imports/mapping">
            <Button variant="outline" size="sm">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {t("imports.mappings")}
            </Button>
          </Link>
        </div>
      </div>

      {/* Smart Multi-File Auto-Import Card */}
      <Card className="border-emerald-200 bg-gradient-to-br from-white to-emerald-50/30">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B192C] text-emerald-400">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  {t("imports.smart_title")}
                  <InfoTooltip
                    align="left"
                    title={isTr ? "Akıllı Otomatik Yükleme Nedir?" : "What is Smart Auto-Import?"}
                    text={
                      isTr
                        ? "SAP dosyalarınızı (.csv, .xlsx, .tsv, .parquet, .json, .xes, .xes.gz) tek tek veya topluca bırakın. Sistem kolon isimlerinden hangi SAP tablosu olduğunu otomatik algılar ve elle eşleştirme gerektirmeden aktarır."
                        : "Drop one or multiple SAP files (.csv, .xlsx, .tsv, .parquet, .json, .xes, .xes.gz). The system auto-detects each SAP table from headers and imports without manual column mapping."
                    }
                  />
                </CardTitle>
                <p className="text-xs text-slate-500">{t("imports.smart_sub")}</p>
              </div>
            </div>
            {smartResults.some((r) => r.status === "done") && !smartRunning && (
              <Link href="/analysis-runs">
                <Button size="sm" className="bg-emerald-700 hover:bg-emerald-800 text-white">
                  {t("imports.smart_run_analysis")}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <label className="flex-1 flex items-center justify-center gap-2.5 rounded-lg border-2 border-dashed border-slate-300 bg-white px-4 py-3 text-xs text-slate-600 hover:border-[#0B192C] hover:bg-slate-50 cursor-pointer transition-colors">
              <Upload className="h-4 w-4 text-slate-500" />
              <span className="font-medium text-slate-800">
                {smartFiles.length > 0
                  ? `${smartFiles.length} ${t("imports.smart_selected")}`
                  : t("imports.smart_drop")}
              </span>
              <input
                type="file"
                multiple
                accept=".csv,.tsv,.xlsx,.parquet,.json,.jsonl,.ndjson,.xes,.gz"
                className="hidden"
                disabled={smartRunning || !hasPermission("imports:confirm")}
                onChange={(e) => handleSmartFilesSelected(e.target.files)}
              />
            </label>
            <Button
              onClick={handleRunSmartImport}
              disabled={smartFiles.length === 0 || smartRunning || !hasPermission("imports:confirm")}
              className="bg-[#0B192C] hover:bg-[#132946] text-white shrink-0"
            >
              {smartRunning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t("imports.smart_running")}
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  {t("imports.smart_btn")}
                </>
              )}
            </Button>
          </div>

          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white/90 px-3 py-2 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={clearBeforeImport}
              onChange={(e) => setClearBeforeImport(e.target.checked)}
              disabled={smartRunning}
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B192C] focus:ring-[#0B192C]"
            />
            <span className="font-medium text-slate-800 inline-flex items-center gap-1.5">
              {isTr
                ? "Yeni yükleme öncesi eski verileri temizle (Sadece yeni yüklenen dosyaların verilerini gör)"
                : "Clear previous data before uploading (Show only this upload's dataset)"}
              <InfoTooltip
                align="left"
                title={isTr ? "Temiz Sayfa Yüklemesi" : "Clean-Slate Upload"}
                text={
                  isTr
                    ? "İşaretliyse yeni geçerli dosyanız yüklendiğinde önceki veri seti ve eski bulgular otomatik temizlenir; farklı şirket veya dönem verileri asla karışmaz. Üstüne eklemek için işareti kaldırabilirsiniz."
                    : "When checked, previous datasets and old findings are cleared automatically before importing your new valid file so datasets never mix. Uncheck to append additional files."
                }
              />
            </span>
          </label>

          {smartResults.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">{t("imports.col.file")}</th>
                    <th className="px-3 py-2 text-left font-medium">{t("imports.col.category")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("imports.col.rows")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("imports.col.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {smartResults.map((r) => (
                    <tr key={r.filename}>
                      <td className="px-3 py-2 font-mono text-slate-800">{r.filename}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {r.category ? (
                          <Badge className="bg-slate-100 text-slate-700 border-slate-200">{r.category}</Badge>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-700">
                        {r.total !== undefined ? `${r.imported ?? 0} / ${r.total}` : "—"}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {r.status === "pending" && (
                          <Badge className="bg-slate-100 text-slate-600 border-slate-200">Pending</Badge>
                        )}
                        {r.status === "uploading" && (
                          <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Importing...
                          </span>
                        )}
                        {r.status === "done" && (
                          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            Imported
                          </Badge>
                        )}
                        {r.status === "error" && (
                          <span className="text-red-700 font-medium" title={r.error}>
                            {r.error}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {STEPS.map((s) => {
          const active = step === s.id;
          const done = step > s.id;
          return (
            <div
              key={s.id}
              className={`rounded-md border px-3 py-2 text-xs font-medium flex items-center gap-2 ${
                active
                  ? "border-[#0B192C] bg-[#0B192C] text-white"
                  : done
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-white text-slate-500"
              }`}
            >
              {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{s.label}</span>
            </div>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* STEP 1: Select Data Category & Inspect Template */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                {isTr
                  ? "Adım 1 — SAP Veri Kategorisi Seçin (11 Tablo)"
                  : "Step 1 — Select SAP Data Category (11 Supported)"}
                <InfoTooltip
                  align="left"
                  title={isTr ? "Manuel Sihirbaz Ne Zaman Kullanılır?" : "When to use the Manual Wizard?"}
                  text={
                    isTr
                      ? "Üstteki Akıllı Yükleme çoğu SAP dosyasını otomatik tanır. Bu 5 adımlı manuel alanı yalnızca boş CSV şablonu indirmek veya özel kolon isimli bir dosyayı elle eşleştirmek için kullanırsınız."
                      : "Smart Auto-Import above recognizes standard SAP files automatically. Use this 5-step wizard to download blank CSV templates or manually map non-standard custom columns."
                  }
                />
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 space-y-1 max-h-[520px] overflow-y-auto">
              {categories.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`w-full text-left rounded-md px-3 py-2.5 border transition-colors ${
                    selectedCategory === cat.key
                      ? "border-[#0B192C] bg-slate-900/5"
                      : "border-transparent hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">{cat.name}</span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {cat.sap_ecc_tables.slice(0, 2).join(", ")}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                    {cat.description}
                  </p>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-1.5">
                  {currentCat?.name || (isTr ? "Kategori Şeması" : "Category Specification")}
                  <InfoTooltip
                    align="left"
                    title={isTr ? "Kolon ve Şablon Rehberi" : "Column & Template Guide"}
                    text={
                      isTr
                        ? "Seçili SAP tablosu için sistemin beklediği kolonları gösterir. 'Zorunlu' alanlar dosyada mutlaka bulunmalıdır. Sağdaki butonla örnek CSV şablonunu indirebilirsiniz."
                        : "Shows expected columns for this SAP table. 'Required' fields must exist in your file. Click the button on the right to download a ready-to-fill CSV template."
                    }
                  />
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">{currentCat?.description}</p>
              </div>
              {currentCat && (
                <a
                  href={`${API_BASE_URL}/api/v1/imports/categories/${currentCat.key}/template`}
                  download
                >
                  <Button variant="outline" size="sm">
                    <Download className="h-3.5 w-3.5" />
                    {isTr ? "CSV Şablonu İndir" : "Download CSV Template"}
                  </Button>
                </a>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {currentCat && (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <Badge className="bg-slate-100 text-slate-700 border-slate-200">
                      SAP ECC: {currentCat.sap_ecc_tables.join(", ")}
                    </Badge>
                    <Badge className="bg-slate-100 text-slate-700 border-slate-200">
                      SAP S/4HANA: {currentCat.sap_s4_sources.join(", ")}
                    </Badge>
                    <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
                      {isTr
                        ? "Formatlar: .CSV, .XLSX, .TSV, .PARQUET, .JSON"
                        : "Formats: .CSV, .XLSX, .TSV, .PARQUET, .JSON"}
                    </Badge>
                    <InfoTooltip
                      align="right"
                      title={isTr ? "SAP Tablo Kodları Nedir?" : "What are SAP Table Codes?"}
                      text={
                        isTr
                          ? "SAP ECC ve S/4HANA tarafında bu verilerin çekileceği resmi teknik tablo/CDS adlarıdır (IT veya SAP danışmanınız SE16N / SQVI üzerinden bu tabloları dışa aktarabilir)."
                          : "Official technical SAP ECC table and S/4HANA CDS names your SAP/IT team can export via SE16N, SQVI, or OData."
                      }
                    />
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold">
                            {isTr ? "Standart Alan" : "Canonical Field"}
                          </th>
                          <th className="text-left px-3 py-2 font-semibold">
                            {isTr ? "Durum" : "Req."}
                          </th>
                          <th className="text-left px-3 py-2 font-semibold">
                            {isTr ? "Tip" : "Type"}
                          </th>
                          <th className="text-left px-3 py-2 font-semibold">
                            {isTr ? "Açıklama" : "Description"}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {currentCat.fields.map((f: any) => (
                          <tr key={f.name}>
                            <td className="px-3 py-1.5 font-mono text-[11px] font-semibold text-slate-900">
                              {f.name}
                            </td>
                            <td className="px-3 py-1.5">
                              {f.required ? (
                                <Badge className="bg-red-50 text-red-700 border-red-200 text-[10px]">
                                  {isTr ? "Zorunlu" : "Required"}
                                </Badge>
                              ) : (
                                <span className="text-slate-400 text-[11px]">
                                  {isTr ? "İsteğe Bağlı" : "Optional"}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[11px] text-slate-600">
                              {f.type}
                            </td>
                            <td className="px-3 py-1.5 text-slate-600">{f.description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      disabled={!hasPermission("imports:upload")}
                      onClick={() => setStep(2)}
                    >
                      {isTr ? "Dosya Yüklemeye Devam Et →" : "Continue to File Upload →"}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* STEP 2: Upload CSV / XLSX */}
      {step === 2 && (
        <Card>
          <CardHeader>
            <CardTitle>
              Step 2 — Upload SAP Extract ({currentCat?.name})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Source SAP Landscape
                </label>
                <select
                  value={sapSystem}
                  onChange={(e) => setSapSystem(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-300 px-3 text-xs bg-white"
                >
                  <option value="SAP_S4HANA">SAP S/4HANA (ACDOCA / CDS Views)</option>
                  <option value="SAP_ECC">SAP ECC 6.0 (BKPF / BSEG / EKKO / RBKP)</option>
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pb-2">
                  <input
                    type="checkbox"
                    checked={allowDuplicate}
                    onChange={(e) => setAllowDuplicate(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Allow intentional re-import if file SHA-256 was previously uploaded
                </label>
              </div>
            </div>

            <div className="rounded-lg border-2 border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
              <Upload className="h-8 w-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 mt-2">
                Select a CSV or XLSX file exported from SAP
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Spreadsheet formulas, macros, and embedded scripts are never executed. MIME, extension, and size are strictly verified.
              </p>
              <input
                type="file"
                accept=".csv,.tsv,.xlsx,.parquet,.json,.jsonl,.ndjson"
                aria-label="Upload SAP CSV or XLSX file"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="mt-4 text-xs"
              />
              {file && (
                <div className="mt-3 text-xs font-medium text-emerald-800">
                  Selected: {file.name} ({(file.size / 1024).toFixed(1)} KB)
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(1)}>
                ← Back
              </Button>
              <Button onClick={handleUpload} disabled={!file || uploading}>
                {uploading ? "Inspecting File…" : "Upload & Inspect Columns →"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 3: Column Mapping */}
      {step === 3 && batch && currentCat && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>
                Step 3 — Map Uploaded Columns ({batch.file.original_filename})
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Detected {batch.file.detected_columns.length} columns across {batch.total_rows} rows. Auto-mapped using SAP ECC & S/4HANA field aliases.
              </p>
            </div>
            <Badge className="bg-slate-100 text-slate-700 border-slate-200 font-mono">
              SHA256: {batch.file.file_sha256.slice(0, 12)}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Canonical Field</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Required</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Uploaded Source Column</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {currentCat.fields.map((f: any) => (
                    <tr key={f.name}>
                      <td className="px-4 py-2 font-mono font-semibold text-slate-900">
                        {f.name}
                        <div className="font-sans font-normal text-[11px] text-slate-500">
                          {f.description}
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        {f.required ? (
                          <Badge className="bg-red-50 text-red-700 border-red-200">Required</Badge>
                        ) : (
                          <span className="text-slate-400">Optional</span>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        <select
                          aria-label={`Map ${f.name}`}
                          value={mapping[f.name] || ""}
                          onChange={(e) =>
                            setMapping((m) => ({
                              ...m,
                              [f.name]: e.target.value || null,
                            }))
                          }
                          className="w-full max-w-xs h-8 rounded-md border border-slate-300 px-2 text-xs bg-white"
                        >
                          <option value="">— Unmapped —</option>
                          {batch.file.detected_columns.map((col: string) => (
                            <option key={col} value={col}>
                              {col}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center gap-4 rounded-md bg-slate-50 border border-slate-200 px-4 py-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveTemplate}
                  onChange={(e) => setSaveTemplate(e.target.checked)}
                />
                Save as reusable organization mapping template
              </label>
              {saveTemplate && (
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="e.g., S4HANA_Company1000_Suppliers"
                  className="h-8 rounded border border-slate-300 px-2.5 text-xs w-64 bg-white"
                />
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button variant="outline" onClick={handleRejectBatch}>
                Cancel & Reject Batch
              </Button>
              <Button onClick={handleSaveMappingAndValidate} disabled={validating}>
                {validating ? "Validating Records…" : "Preview Sample & Validate All Rows →"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 4: Preview, Validation Counts, Errors & Explicit Confirmation */}
      {step === 4 && validation && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-slate-500">Total Rows</div>
                <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {validation.summary.total_rows}
                </div>
              </CardContent>
            </Card>
            <Card className="border-emerald-200 bg-emerald-50/30">
              <CardContent className="p-4">
                <div className="text-xs text-emerald-800 font-medium">Valid Rows</div>
                <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                  {validation.summary.valid_rows}
                </div>
              </CardContent>
            </Card>
            <Card className={validation.summary.invalid_rows > 0 ? "border-red-200 bg-red-50/30" : ""}>
              <CardContent className="p-4">
                <div className="text-xs text-red-800 font-medium">Invalid Rows</div>
                <div className="text-2xl font-bold text-red-700 mt-1 tabular-nums">
                  {validation.summary.invalid_rows}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-amber-800 font-medium">Duplicates Detected</div>
                <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
                  {validation.summary.duplicate_rows}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sample Preview Table */}
          <Card>
            <CardHeader>
              <CardTitle>Sample Normalized Rows Preview (First 10 Rows)</CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Row #</th>
                    <th className="px-3 py-2 text-left font-semibold">Status</th>
                    <th className="px-3 py-2 text-left font-semibold">Normalized Preview</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {validation.preview_rows.map((r: any) => (
                    <tr key={r.row_number}>
                      <td className="px-3 py-2 font-mono">{r.row_number}</td>
                      <td className="px-3 py-2">
                        {r.is_valid ? (
                          <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
                            VALID
                          </Badge>
                        ) : (
                          <Badge className="bg-red-50 text-red-800 border-red-200">
                            INVALID
                          </Badge>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                        {JSON.stringify(r.normalized)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Detailed Validation Errors */}
          {validation.errors.length > 0 && (
            <Card className="border-red-200">
              <CardHeader className="bg-red-50/50">
                <CardTitle className="text-red-900">
                  Detailed Validation Errors ({validation.errors.length} shown)
                </CardTitle>
                <p className="text-xs text-red-700 mt-0.5">
                  Invalid rows are logged as INVALID in source_records and are never silently discarded.
                </p>
              </CardHeader>
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2 text-left font-semibold">Row #</th>
                      <th className="px-4 py-2 text-left font-semibold">Field</th>
                      <th className="px-4 py-2 text-left font-semibold">Error Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {validation.errors.map((e: any, i: number) => (
                      <tr key={i}>
                        <td className="px-4 py-1.5 font-mono">{e.row_number || "Mapping"}</td>
                        <td className="px-4 py-1.5 font-mono font-semibold text-slate-800">{e.field}</td>
                        <td className="px-4 py-1.5 text-red-700">{e.error}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Explicit Confirmation Gate */}
          <Card className="border-slate-300">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-[#0B192C] shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 space-y-2">
                  <p className="font-semibold text-slate-900">
                    Explicit Import Confirmation Required
                  </p>
                  <p>
                    Confirming will persist <strong>{validation.summary.valid_rows} valid records</strong> into the canonical financial data model while preserving all raw source rows and row-level provenance.
                  </p>
                  <label className="flex items-center gap-2 font-medium text-slate-900 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={explicitConfirmed}
                      onChange={(e) => setExplicitConfirmed(e.target.checked)}
                    />
                    I have reviewed the validation summary and confirm importing valid records into this organization.
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <Button variant="outline" onClick={() => setStep(3)}>
                    ← Adjust Mapping
                  </Button>
                  <Button variant="danger" onClick={handleRejectBatch}>
                    <XCircle className="h-3.5 w-3.5" />
                    Reject Batch
                  </Button>
                </div>
                <Button
                  disabled={
                    !explicitConfirmed ||
                    !validation.summary.can_confirm ||
                    !hasPermission("imports:confirm") ||
                    committing
                  }
                  onClick={handleConfirmImport}
                >
                  {committing ? "Importing Records…" : "Confirm & Import Valid Records"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* STEP 5: Import Summary */}
      {step === 5 && batch && (
        <Card className="border-emerald-200">
          <CardHeader className="bg-emerald-50/50">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <CardTitle className="text-emerald-950">Import Summary — {batch.status}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-md border border-slate-200 p-3">
                <div className="text-slate-500">Category</div>
                <div className="font-semibold text-slate-900 mt-1">{batch.category_name}</div>
              </div>
              <div className="rounded-md border border-slate-200 p-3">
                <div className="text-slate-500">Imported Canonical Rows</div>
                <div className="text-lg font-bold text-emerald-700 mt-0.5 tabular-nums">
                  {batch.imported_rows}
                </div>
              </div>
              <div className="rounded-md border border-slate-200 p-3">
                <div className="text-slate-500">Invalid Rows Retained in Audit</div>
                <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                  {batch.invalid_rows}
                </div>
              </div>
              <div className="rounded-md border border-slate-200 p-3">
                <div className="text-slate-500">Batch ID</div>
                <div className="font-mono text-[11px] text-slate-800 mt-1 truncate">{batch.id}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <Button onClick={resetWizard}>Start Another Import</Button>
              <Link href="/imports/history">
                <Button variant="outline">View Import History</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
