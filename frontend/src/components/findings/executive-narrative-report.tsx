"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  FileBarChart2,
  FileText,
  Printer,
  ShieldAlert,
  TrendingDown,
  X,
} from "lucide-react";
import { apiDownload, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { formatMoney } from "@/lib/format";
import { Badge, Button } from "@/components/ui/primitives";

interface ExecutiveNarrativeReportProps {
  open: boolean;
  onClose: () => void;
  items: any[];
  scopeLabel?: string;
}

const CATEGORY_ORDER = [
  "GR_IR_MISMATCH",
  "DUPLICATE_PAYMENT",
  "PRICE_VARIANCE",
  "MISSING_CREDIT_NOTE",
  "MISSED_CASH_DISCOUNT",
] as const;

const CATEGORY_STYLES: Record<
  string,
  { bar: string; badge: string; border: string }
> = {
  GR_IR_MISMATCH: {
    bar: "bg-indigo-600",
    badge: "bg-indigo-50 text-indigo-800 border-indigo-200",
    border: "border-l-indigo-600",
  },
  DUPLICATE_PAYMENT: {
    bar: "bg-rose-600",
    badge: "bg-rose-50 text-rose-800 border-rose-200",
    border: "border-l-rose-600",
  },
  PRICE_VARIANCE: {
    bar: "bg-amber-600",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    border: "border-l-amber-600",
  },
  MISSING_CREDIT_NOTE: {
    bar: "bg-violet-600",
    badge: "bg-violet-50 text-violet-800 border-violet-200",
    border: "border-l-violet-600",
  },
  MISSED_CASH_DISCOUNT: {
    bar: "bg-emerald-600",
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
    border: "border-l-emerald-600",
  },
};

export function ExecutiveNarrativeReport({
  open,
  onClose,
  items,
  scopeLabel,
}: ExecutiveNarrativeReportProps) {
  const { locale, tFindingType } = useI18n();
  const { pushToast, hasPermission } = useAuth();
  const isTr = locale === "tr";

  const currencies = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const c = item.currency || "EUR";
      counts.set(c, (counts.get(c) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([c]) => c);
  }, [items]);

  const [selectedCurrency, setSelectedCurrency] = useState<string>("");
  const activeCurrency =
    selectedCurrency && currencies.includes(selectedCurrency)
      ? selectedCurrency
      : currencies[0] || "EUR";

  const [downloadingHtml, setDownloadingHtml] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const report = useMemo(() => {
    const scoped = items.filter((i) => (i.currency || "EUR") === activeCurrency);
    const totalCount = scoped.length;
    const totalPotential = scoped.reduce(
      (sum, i) => sum + Number(i.potential_amount || 0),
      0
    );
    const totalValidated = scoped.reduce(
      (sum, i) => sum + Number(i.validated_amount || 0),
      0
    );
    const totalRecovered = scoped.reduce(
      (sum, i) => sum + Number(i.recovered_amount || 0),
      0
    );
    const criticalCount = scoped.filter((i) => i.severity === "CRITICAL").length;
    const highCount = scoped.filter((i) => i.severity === "HIGH").length;
    const highConfidenceCount = scoped.filter(
      (i) => Number(i.confidence_score || 0) >= 0.9
    ).length;
    const highConfidenceAmount = scoped
      .filter((i) => Number(i.confidence_score || 0) >= 0.9)
      .reduce((sum, i) => sum + Number(i.potential_amount || 0), 0);

    // Group by category
    const catMap = new Map<string, any[]>();
    for (const item of scoped) {
      const k = item.finding_type || "OTHER";
      if (!catMap.has(k)) catMap.set(k, []);
      catMap.get(k)!.push(item);
    }

    const categories = Array.from(catMap.entries())
      .map(([type, list]) => {
        const sorted = [...list].sort(
          (a, b) => Number(b.potential_amount || 0) - Number(a.potential_amount || 0)
        );
        const amount = sorted.reduce(
          (sum, i) => sum + Number(i.potential_amount || 0),
          0
        );
        const share = totalPotential > 0 ? (amount / totalPotential) * 100 : 0;
        const exactDupCount = sorted.filter(
          (i) => i.detection_rule === "DUP-PAY-001"
        ).length;
        const fuzzyDupCount = sorted.filter(
          (i) => i.detection_rule === "DUP-PAY-002"
        ).length;
        const avgConfidence =
          sorted.reduce((sum, i) => sum + Number(i.confidence_score || 0), 0) /
          Math.max(1, sorted.length);
        return {
          type,
          count: sorted.length,
          amount,
          share,
          topItems: sorted.slice(0, 3),
          exactDupCount,
          fuzzyDupCount,
          avgConfidence,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    // Group by supplier
    const supMap = new Map<
      string,
      {
        key: string;
        supplierId: string;
        name: string;
        count: number;
        amount: number;
        categories: Map<string, number>;
      }
    >();
    for (const item of scoped) {
      const key = item.supplier_id || item.supplier_name || "UNKNOWN";
      if (!supMap.has(key)) {
        supMap.set(key, {
          key,
          supplierId: item.supplier_id || "",
          name: item.supplier_name || item.supplier_id || "Unknown Supplier",
          count: 0,
          amount: 0,
          categories: new Map(),
        });
      }
      const entry = supMap.get(key)!;
      entry.count += 1;
      entry.amount += Number(item.potential_amount || 0);
      entry.categories.set(
        item.finding_type,
        (entry.categories.get(item.finding_type) || 0) + 1
      );
    }

    const topSuppliers = Array.from(supMap.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map((s) => {
        const dominantType =
          Array.from(s.categories.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
          "";
        return {
          ...s,
          dominantType,
          share: totalPotential > 0 ? (s.amount / totalPotential) * 100 : 0,
        };
      });

    return {
      totalCount,
      totalPotential,
      totalValidated,
      totalRecovered,
      criticalCount,
      highCount,
      highConfidenceCount,
      highConfidenceAmount,
      categories,
      topSuppliers,
    };
  }, [items, activeCurrency]);

  if (!open) return null;

  const getCategoryNarrative = (cat: (typeof report.categories)[number]) => {
    const shareStr = `%${cat.share.toFixed(1)}`;
    const shareEn = `${cat.share.toFixed(1)}%`;
    switch (cat.type) {
      case "GR_IR_MISMATCH":
        return isTr
          ? `Toplam potansiyel kaçağın ${shareStr}’ini oluşturan bu kategoride ${cat.count.toLocaleString("tr-TR")} adet 3 yönlü eşleştirme (PO–Mal Girişi–Fatura) uyumsuzluğu tespit edildi. Genellikle depoya giren miktardan fazla faturalanan veya hiç mal girişi (MIGO) yapılmadan kesilen faturalardan kaynaklanır.`
          : `Accounting for ${shareEn} of total exposure, ${cat.count.toLocaleString()} three-way match (PO–GR–Invoice) discrepancies were flagged. These typically represent over-invoiced quantities or invoices posted without corresponding SAP goods receipts (MIGO).`;
      case "DUPLICATE_PAYMENT":
        if (cat.exactDupCount > 0 && cat.fuzzyDupCount > 0) {
          return isTr
            ? `Toplam ${cat.count.toLocaleString("tr-TR")} mükerrer ödeme şüphesi bulundu: ${cat.exactDupCount} adedi aynı fatura referansı ve tutarıyla %98 güven skorlu kesin çift ödeme (DUP-PAY-001), ${cat.fuzzyDupCount} adedi ise aynı tedarikçiye 14 gün içinde aynı tutarda yapılan benzer ödemedir (DUP-PAY-002). Benzer ödemelerde düzenli taksit veya hak ediş olasılığı bulunduğundan öncelikle kesin eşleşmelerden başlanması önerilir.`
            : `${cat.count.toLocaleString()} duplicate payment alerts detected: ${cat.exactDupCount} exact duplicates (98% confidence, DUP-PAY-001) sharing identical invoice references and amounts, plus ${cat.fuzzyDupCount} fuzzy matches (DUP-PAY-002) paid to the same vendor within 14 days. Because fuzzy matches may include recurring installments, auditors should prioritize exact matches first.`;
        }
        if (cat.exactDupCount > 0) {
          return isTr
            ? `Aynı tedarikçiye, aynı fatura referansı ve birebir aynı tutarla birden fazla kez ödenmiş ${cat.exactDupCount} adet yüksek kesinlikli (%98 güven skorlu) çift ödeme tespit edildi. Doğrudan geri kazanım talebi oluşturulabilecek en hızlı nakit kurtarma kalemidir.`
            : `${cat.exactDupCount} high-confidence (98%) exact duplicate payments were detected with matching vendor, invoice reference, and amount. These represent the fastest path to direct cash recovery.`;
        }
        return isTr
          ? `Aynı tedarikçiye 14 gün içinde birebir aynı tutarda yapılmış ${cat.count.toLocaleString("tr-TR")} adet mükerrer ödeme şüphesi tespit edildi. Taksitli veya periyodik ödemeleri elemek için Kanıt ekranından SAP ödeme belgelerinin karşılaştırılması önerilir.`
          : `${cat.count.toLocaleString()} potential duplicate payments of identical amounts to the same vendor within 14 days were flagged. Review SAP payment references in Evidence to rule out legitimate recurring installments.`;
      case "PRICE_VARIANCE":
        return isTr
          ? `Fatura birim fiyatının satınalma siparişinde (PO / EKPO) onaylanan birim fiyatı aştığı ${cat.count.toLocaleString("tr-TR")} kalem tespit edildi. Tedarikçi sözleşme fiyatlarının üzerinde faturalama yapılması nedeniyle doğrudan fiyat farkı iadesi (credit note) talep edilebilir.`
          : `${cat.count.toLocaleString()} invoice line items exceeded the approved Purchase Order (EKPO) unit price. These price overcharges can be reclaimed directly via supplier price-adjustment credit notes.`;
      case "MISSING_CREDIT_NOTE":
        return isTr
          ? `Tedarikçiye iade edilen mallara (SAP hareket tipi 122/161) karşılık gelen alacak dekontunun (credit note) sisteme işlenmediği ${cat.count.toLocaleString("tr-TR")} kayıt bulundu. Tedarikçiden mahsuplaşma veya iade dekontu talep edilmelidir.`
          : `${cat.count.toLocaleString()} vendor goods returns (SAP movement 122/161) have no corresponding credit memo posted. Request missing credit notes or offset against open payables.`;
      case "MISSED_CASH_DISCOUNT":
        return isTr
          ? `Erken ödeme iskontosu (ör. %2 10 gün) tanımlı olduğu halde vade penceresi kaçırılarak tam tutardan ödenmiş ${cat.count.toLocaleString("tr-TR")} fatura tespit edildi. Gelecek dönem AP ödeme planlaması (F110) optimize edilerek nakit tasarrufu sağlanabilir.`
          : `${cat.count.toLocaleString()} invoices missed available early-payment cash discounts (e.g., 2% 10 Net 30). Optimizing SAP automatic payment runs (F110) will immediately capture these savings going forward.`;
      default:
        return isTr
          ? `Bu kategoride ${cat.count.toLocaleString("tr-TR")} adet finansal anomali tespit edildi.`
          : `${cat.count.toLocaleString()} financial anomalies detected in this category.`;
    }
  };

  const handleDownloadHtml = async () => {
    setDownloadingHtml(true);
    try {
      await apiDownload(
        `/api/v1/reports/executive-audit.html?currency=${activeCurrency}&lang=${locale}`,
        `moneyleak_executive_report_${activeCurrency}_${locale}.html`
      );
      pushToast({
        title: isTr ? "Grafikli HTML Rapor indirildi" : "Interactive HTML Report downloaded",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: isTr ? "Rapor indirilemedi" : "Download failed",
        description: err instanceof ApiError ? err.detail : "Error downloading HTML report.",
        variant: "error",
      });
    } finally {
      setDownloadingHtml(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await apiDownload(
        `/api/v1/reports/executive-audit.pdf?currency=${activeCurrency}&lang=${locale}`,
        `moneyleak_executive_report_${activeCurrency}_${locale}.pdf`
      );
      pushToast({
        title: isTr ? "Grafikli CFO PDF Raporu indirildi" : "Executive CFO PDF downloaded",
        variant: "success",
      });
    } catch (err) {
      pushToast({
        title: isTr ? "PDF indirilemedi" : "PDF download failed",
        description: err instanceof ApiError ? err.detail : "Error downloading PDF report.",
        variant: "error",
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const todayLabel = new Date().toLocaleDateString(isTr ? "tr-TR" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={isTr ? "Yönetici Analiz Raporu" : "Executive Analysis Brief"}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Sticky Executive Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#0A1220] px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300">
              <FileBarChart2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold tracking-tight">
                  {isTr
                    ? "Yönetici Finansal Kaçak Analiz Raporu"
                    : "Executive Financial Leakage Analysis Brief"}
                </h2>
                <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-200">
                  {todayLabel}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {scopeLabel
                  ? `${scopeLabel} • `
                  : ""}
                {isTr
                  ? "Canlı filtrelenmiş SAP denetim bulgularından otomatik üretilen anlatımlı özet"
                  : "Deterministic executive narrative generated live from your filtered SAP findings"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasPermission("reports:export") && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="bg-white/10 border-white/20 text-white hover:bg-white/20 hover:text-white"
                  disabled={downloadingHtml}
                  onClick={handleDownloadHtml}
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloadingHtml ? "…" : isTr ? "HTML Rapor" : "HTML"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="bg-white/10 border-white/20 text-white hover:bg-white/20 hover:text-white"
                  disabled={downloadingPdf}
                  onClick={handleDownloadPdf}
                >
                  <FileText className="h-3.5 w-3.5" />
                  {downloadingPdf ? "…" : "PDF"}
                </Button>
              </>
            )}
            <Button
              size="sm"
              variant="outline"
              className="bg-white/10 border-white/20 text-white hover:bg-white/20 hover:text-white print:hidden"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" />
              {isTr ? "Yazdır" : "Print"}
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="ml-1 rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition"
              aria-label={isTr ? "Kapat" : "Close"}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Currency Switcher (strict currency isolation) */}
        {currencies.length > 1 && (
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-2 text-xs">
            <span className="text-slate-600 font-medium">
              {isTr
                ? "Para Birimi İzolasyonu (Farklı para birimleri asla toplanmaz):"
                : "Strict Currency Isolation (Currencies are never summed without FX):"}
            </span>
            <div className="flex items-center gap-1.5">
              {currencies.map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setSelectedCurrency(cur)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    cur === activeCurrency
                      ? "bg-[#0A1220] text-white"
                      : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Scrollable Report Body */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-6 text-slate-800">
          {/* 1. EXECUTIVE SUMMARY BANNER */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <TrendingDown className="h-4 w-4 text-rose-600" />
                {isTr ? "1. Genel Denetim Özeti" : "1. Executive Audit Overview"}
              </h3>
              <Badge className="bg-slate-900 text-white border-slate-900">
                {activeCurrency}
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[11px] text-slate-500">
                  {isTr ? "Toplam Potansiyel Kaçak" : "Total Potential Exposure"}
                </div>
                <div
                  className="text-lg font-bold text-slate-950 mt-0.5 tabular-nums"
                  translate="no"
                >
                  {formatMoney(report.totalPotential, activeCurrency)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {report.totalCount.toLocaleString(isTr ? "tr-TR" : "en-US")}{" "}
                  {isTr ? "bulgu" : "findings"}
                </div>
              </div>

              <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-3">
                <div className="text-[11px] text-rose-700 font-medium">
                  {isTr ? "Kritik / Yüksek Öncelik" : "Critical / High Priority"}
                </div>
                <div className="text-lg font-bold text-rose-800 mt-0.5 tabular-nums">
                  {report.criticalCount.toLocaleString(isTr ? "tr-TR" : "en-US")}
                  <span className="text-xs font-normal text-rose-600 ml-1.5">
                    (+{report.highCount.toLocaleString(isTr ? "tr-TR" : "en-US")}{" "}
                    {isTr ? "yüksek" : "high"})
                  </span>
                </div>
                <div className="text-[11px] text-rose-600 mt-0.5">
                  {isTr ? "Acil inceleme gerektirir" : "Immediate AP review"}
                </div>
              </div>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
                <div className="text-[11px] text-emerald-700 font-medium">
                  {isTr ? "Doğrulanmış Kaçak" : "Validated Leakage"}
                </div>
                <div
                  className="text-lg font-bold text-emerald-800 mt-0.5 tabular-nums"
                  translate="no"
                >
                  {formatMoney(report.totalValidated, activeCurrency)}
                </div>
                <div className="text-[11px] text-emerald-700 mt-0.5">
                  {isTr ? "Denetçi onaylı tutar" : "Auditor-confirmed"}
                </div>
              </div>

              <div className="rounded-lg border border-emerald-200 bg-white p-3">
                <div className="text-[11px] text-slate-500">
                  {isTr ? "Tahsil Edilen Tutar" : "Recovered Amount"}
                </div>
                <div
                  className="text-lg font-bold text-emerald-700 mt-0.5 tabular-nums"
                  translate="no"
                >
                  {formatMoney(report.totalRecovered, activeCurrency)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {isTr ? "Geri alınan nakit / alacak" : "Cash / credit realized"}
                </div>
              </div>
            </div>

            {/* Plain-language executive synthesis */}
            <div className="text-xs leading-relaxed text-slate-700 space-y-2 pt-1">
              <p>
                {isTr ? (
                  <>
                    Mevcut görünümde{" "}
                    <strong className="text-slate-900">
                      {report.totalCount.toLocaleString("tr-TR")} adet
                    </strong>{" "}
                    finansal kaçak bulgusu ve toplam{" "}
                    <strong className="text-slate-900" translate="no">
                      {formatMoney(report.totalPotential, activeCurrency)}
                    </strong>{" "}
                    potansiyel risk tespit edilmiştir.{" "}
                    {report.categories[0] && (
                      <>
                        En büyük risk payı{" "}
                        <strong className="text-slate-900">
                          %{report.categories[0].share.toFixed(1)}
                        </strong>{" "}
                        oranla{" "}
                        <strong className="text-slate-900">
                          {tFindingType(report.categories[0].type)}
                        </strong>{" "}
                        kategorisinde yoğunlaşmaktadır.
                      </>
                    )}
                  </>
                ) : (
                  <>
                    The current audit scope identifies{" "}
                    <strong className="text-slate-900">
                      {report.totalCount.toLocaleString()} findings
                    </strong>{" "}
                    totaling{" "}
                    <strong className="text-slate-900" translate="no">
                      {formatMoney(report.totalPotential, activeCurrency)}
                    </strong>{" "}
                    in potential exposure.{" "}
                    {report.categories[0] && (
                      <>
                        The largest concentration is{" "}
                        <strong className="text-slate-900">
                          {tFindingType(report.categories[0].type)}
                        </strong>{" "}
                        at{" "}
                        <strong className="text-slate-900">
                          {report.categories[0].share.toFixed(1)}%
                        </strong>{" "}
                        of total exposure.
                      </>
                    )}
                  </>
                )}
              </p>

              {report.totalValidated === 0 && report.totalPotential > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    {isTr ? (
                      <>
                        <strong>Neden Doğrulanmış ve Tahsil Edilen tutar 0?</strong>{" "}
                        Tüm bulgular henüz <em>Potansiyel</em> aşamasındadır. MoneyLeak Hunter,
                        finansal raporlama güvenilirliği gereği denetçi onayı olmayan hiçbir
                        tutarı kesin kayıp veya tahsilat olarak göstermez. Yüksek güven skorlu (≥%90)
                        kayıtlardan başlayarak <strong>Doğrula</strong> butonuna bastığınızda
                        tutarlar otomatik olarak doğrulanmış bütçeye aktarılır.
                      </>
                    ) : (
                      <>
                        <strong>Why are Validated and Recovered amounts 0?</strong>{" "}
                        All findings are currently in <em>Potential</em> status. To protect CFO
                        reporting integrity, MoneyLeak Hunter never books unverified alerts as
                        confirmed losses or recoveries until an auditor validates them.
                      </>
                    )}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* 2. CATEGORY-BY-CATEGORY NARRATIVE */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#0A1220]" />
              {isTr
                ? "2. Kaçak Türüne Göre Anlatımlı Bulgular"
                : "2. Category-by-Category Audit Narrative"}
            </h3>

            <div className="space-y-3">
              {report.categories.map((cat) => {
                const style = CATEGORY_STYLES[cat.type] || {
                  bar: "bg-slate-600",
                  badge: "bg-slate-100 text-slate-800 border-slate-200",
                  border: "border-l-slate-500",
                };
                return (
                  <div
                    key={cat.type}
                    className={`rounded-lg border border-slate-200 border-l-4 ${style.border} bg-white p-4 space-y-3`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge className={style.badge}>
                          {tFindingType(cat.type)}
                        </Badge>
                        <span className="text-xs font-semibold text-slate-600">
                          {cat.count.toLocaleString(isTr ? "tr-TR" : "en-US")}{" "}
                          {isTr ? "bulgu" : "findings"}
                        </span>
                        <span className="text-[11px] text-slate-400">•</span>
                        <span className="text-[11px] text-slate-500">
                          {isTr ? "Ort. Güven:" : "Avg. Confidence:"}{" "}
                          <strong>%{Math.round(cat.avgConfidence * 100)}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-medium text-slate-500">
                          %{cat.share.toFixed(1)}
                        </span>
                        <span
                          className="text-sm font-bold text-slate-950 tabular-nums"
                          translate="no"
                        >
                          {formatMoney(cat.amount, activeCurrency)}
                        </span>
                      </div>
                    </div>

                    {/* Visual share bar */}
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${style.bar}`}
                        style={{ width: `${Math.max(2, Math.min(100, cat.share))}%` }}
                      />
                    </div>

                    {/* Plain-language narrative */}
                    <p className="text-xs leading-relaxed text-slate-700">
                      {getCategoryNarrative(cat)}
                    </p>

                    {/* Top 3 concrete clickable examples */}
                    <div className="rounded-md bg-slate-50 border border-slate-200/80 divide-y divide-slate-200/70">
                      {cat.topItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <Link
                              href={`/findings/${item.id}`}
                              onClick={onClose}
                              className="font-mono font-semibold text-[#0A1220] hover:underline shrink-0"
                              translate="no"
                            >
                              {item.finding_code}
                            </Link>
                            <span className="text-slate-700 truncate">
                              {item.title}
                            </span>
                            <span className="text-slate-400 hidden sm:inline shrink-0">
                              ({item.supplier_name || item.supplier_id})
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span
                              className="font-semibold text-slate-900 tabular-nums"
                              translate="no"
                            >
                              {formatMoney(item.potential_amount, activeCurrency)}
                            </span>
                            <Link
                              href={`/findings/${item.id}`}
                              onClick={onClose}
                              className="inline-flex items-center gap-0.5 text-emerald-700 font-medium hover:underline"
                            >
                              {isTr ? "Kanıt" : "Evidence"}
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. TOP 5 RISKY SUPPLIERS */}
          {report.topSuppliers.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#0A1220]" />
                {isTr
                  ? "3. En Yüksek Riskli İlk 5 Tedarikçi"
                  : "3. Top 5 High-Risk Suppliers"}
              </h3>
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2 text-left font-semibold">
                        {isTr ? "Tedarikçi" : "Supplier"}
                      </th>
                      <th className="px-4 py-2 text-left font-semibold">
                        {isTr ? "Baskın Kaçak Türü" : "Primary Leakage Type"}
                      </th>
                      <th className="px-4 py-2 text-right font-semibold">
                        {isTr ? "Bulgu Sayısı" : "Findings"}
                      </th>
                      <th className="px-4 py-2 text-right font-semibold">
                        {isTr ? "Risk Payı" : "Share"}
                      </th>
                      <th className="px-4 py-2 text-right font-semibold">
                        {isTr ? "Potansiyel Tutar" : "Potential Exposure"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {report.topSuppliers.map((sup, idx) => (
                      <tr key={sup.key} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-700 mr-2">
                            {idx + 1}
                          </span>
                          {sup.name}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {sup.dominantType ? tFindingType(sup.dominantType) : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                          {sup.count.toLocaleString(isTr ? "tr-TR" : "en-US")}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                          %{sup.share.toFixed(1)}
                        </td>
                        <td
                          className="px-4 py-2.5 text-right font-bold text-slate-950 tabular-nums"
                          translate="no"
                        >
                          {formatMoney(sup.amount, activeCurrency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 4. PRIORITIZED AUDITOR ACTION PLAN */}
          <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-3">
            <h3 className="text-sm font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              {isTr
                ? "4. Denetim Ekibi İçin Önerilen Aksiyon Planı"
                : "4. Recommended Auditor Action Plan"}
            </h3>
            <ol className="space-y-2.5 text-xs text-slate-800 list-decimal list-inside">
              <li>
                {isTr ? (
                  <>
                    <strong>Hızlı Kazanım (Yüksek Güven Skorlu Bulgular):</strong>{" "}
                    %90 ve üzeri güven skoruna sahip{" "}
                    <strong>
                      {report.highConfidenceCount.toLocaleString("tr-TR")} adet
                    </strong>{" "}
                    (toplam{" "}
                    <strong translate="no">
                      {formatMoney(report.highConfidenceAmount, activeCurrency)}
                    </strong>
                    ) kesin eşleşmeden başlayın. Kanıt ekranında doğrulayıp{" "}
                    <strong>Doğrula</strong> butonuna basın.
                  </>
                ) : (
                  <>
                    <strong>Quick Wins (High-Confidence Alerts):</strong> Start with the{" "}
                    <strong>{report.highConfidenceCount.toLocaleString()} findings</strong>{" "}
                    (totaling{" "}
                    <strong translate="no">
                      {formatMoney(report.highConfidenceAmount, activeCurrency)}
                    </strong>
                    ) scoring ≥90% confidence, verify SAP source lines, and mark them{" "}
                    <strong>Validated</strong>.
                  </>
                )}
              </li>
              <li>
                {isTr ? (
                  <>
                    <strong>İlk 5 Tedarikçi Odaklı İnceleme:</strong>{" "}
                    {report.topSuppliers[0] ? (
                      <>
                        En yüksek riskli tedarikçi olan{" "}
                        <strong>{report.topSuppliers[0].name}</strong> (
                        <strong translate="no">
                          {formatMoney(report.topSuppliers[0].amount, activeCurrency)}
                        </strong>
                        ) başta olmak üzere en büyük 5 tedarikçinin SAP{" "}
                        <code>MIRO/MIGO</code> belgelerini çapraz kontrol edin.
                      </>
                    ) : (
                      <>En yüksek tutarlı bulguların SAP kaynak belgelerini kontrol edin.</>
                    )}
                  </>
                ) : (
                  <>
                    <strong>Top-5 Supplier Audit Focus:</strong>{" "}
                    {report.topSuppliers[0] ? (
                      <>
                        Cross-check SAP <code>MIRO/MIGO</code> documents starting with{" "}
                        <strong>{report.topSuppliers[0].name}</strong> (
                        <strong translate="no">
                          {formatMoney(report.topSuppliers[0].amount, activeCurrency)}
                        </strong>
                        ).
                      </>
                    ) : (
                      <>Cross-check top-exposure findings against SAP source documents.</>
                    )}
                  </>
                )}
              </li>
              <li>
                {isTr ? (
                  <>
                    <strong>Geri Kazanım ve Talep Dosyası (Claim Pack):</strong>{" "}
                    Doğrulanan bulgular için <strong>Geri Kazanım Vakası</strong> açın ve
                    tek tıkla tedarikçiye gönderilecek resmi{" "}
                    <strong>PDF Talep Dosyasını</strong> indirin.
                  </>
                ) : (
                  <>
                    <strong>Recovery &amp; Claim Pack:</strong> Open a{" "}
                    <strong>Recovery Case</strong> for validated items and export the
                    one-click <strong>Supplier Claim Pack PDF</strong> for vendor settlement.
                  </>
                )}
              </li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
