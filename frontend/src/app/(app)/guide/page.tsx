"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Compass,
  Copy,
  Database,
  FileBarChart2,
  FileSpreadsheet,
  FileWarning,
  GitCompare,
  LayoutDashboard,
  Lock,
  Percent,
  Play,
  Scale,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, CardContent } from "@/components/ui/primitives";

interface LiveWorkspaceStatus {
  hasImport: boolean;
  hasRun: boolean;
  openFindings: number;
  totalFindings: number;
  realFindings: number;
  demoFindings: number;
}

export default function GuidePage() {
  const { session } = useAuth();
  const user = session?.user;
  const organization = session?.organization;
  const { locale } = useI18n();
  const isTr = locale === "tr";

  const [status, setStatus] = useState<LiveWorkspaceStatus | null>(null);

  useEffect(() => {
    apiFetch<any>("/api/v1/dashboard?data_scope=all")
      .then((d) => {
        setStatus({
          hasImport: Boolean(d.latest_import),
          hasRun: Boolean(d.latest_analysis_run),
          openFindings: Number(d.kpis?.open_findings || 0),
          totalFindings: Number(d.kpis?.total_findings || 0),
          realFindings: Number(d.data_scope_counts?.real_findings || 0),
          demoFindings: Number(d.data_scope_counts?.demo_findings || 0),
        });
      })
      .catch(() => {});
  }, []);

  const steps = [
    {
      num: "01",
      title: isTr ? "SAP Satınalma Verilerini Yükleyin" : "Upload SAP Procure-to-Pay Data",
      desc: isTr
        ? "SAP ECC veya S/4HANA dışa aktarımlarınızı (CSV, XLSX, TSV, Parquet, JSON veya .XES) Akıllı Yükleme ekranına bırakın. Sistem kolonları otomatik algılar ve varsayılan olarak eski verileri temizleyerek yalnızca yeni dosyanızı gösterir."
        : "Drop your SAP ECC or S/4HANA exports (CSV, XLSX, TSV, Parquet, JSON, or .XES) into Smart Auto-Import. Columns are detected automatically, and previous data is cleared by default so datasets never mix.",
      href: "/imports",
      cta: isTr ? "Veri Yükleme Merkezi" : "Go to Data Imports",
      icon: Upload,
      done: status?.hasImport ?? false,
      accent: "bg-sky-50 text-sky-700 border-sky-200",
    },
    {
      num: "02",
      title: isTr ? "5 Kaçak Tespit Motorunu Çalıştırın" : "Run the 5 Leakage Detection Engines",
      desc: isTr
        ? "Yüklenen tedarikçi, sipariş (PO), mal girişi (GR), fatura ve ödeme kayıtlarını tek tıkla 5 bağımsız finansal denetim motorundan geçirin."
        : "Scan uploaded suppliers, purchase orders, goods receipts, invoices, and payments through 5 deterministic financial audit engines in one click.",
      href: "/analysis-runs",
      cta: isTr ? "Analiz Çalıştırmaları" : "Run Analysis",
      icon: Play,
      done: status?.hasRun ?? false,
      accent: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    {
      num: "03",
      title: isTr ? "Bulguları & Yönetici Özetini İnceleyin" : "Review Findings & Executive Brief",
      desc: isTr
        ? "Finansal Bulgular ekranında tüm kaçakları tutara göre sıralı görün. Sağ üstteki 'Analiz Raporu (Özet)' butonuyla tüm bulguların anlatımlı yönetici özetini anında açın."
        : "Inspect all detected anomalies sorted by financial impact. Click 'Executive Analysis Brief' at the top of Findings for an instant narrative audit summary.",
      href: "/findings",
      cta: isTr ? "Finansal Bulgulara Git" : "Open Financial Findings",
      icon: AlertOctagon,
      done: (status?.totalFindings ?? 0) > 0,
      accent: "bg-amber-50 text-amber-700 border-amber-200",
    },
    {
      num: "04",
      title: isTr ? "Kanıtı Doğrulayın & Geri Kazanım Açın" : "Validate Evidence & Open Recovery Cases",
      desc: isTr
        ? "Yüksek güven skorlu (%90+) bulguların SAP kaynak satırlarını Kanıt ekranında doğrulayın, 'Doğrula' butonuna basın ve tedarikçiden tahsilat için Geri Kazanım Vakası oluşturun."
        : "Verify SAP source line items on high-confidence (≥90%) findings, click Validate, and open a tracked Recovery Case to reclaim overpayments from suppliers.",
      href: "/recovery-cases",
      cta: isTr ? "Geri Kazanım Vakaları" : "Recovery Cases",
      icon: Briefcase,
      done: false,
      accent: "bg-indigo-50 text-indigo-700 border-indigo-200",
    },
    {
      num: "05",
      title: isTr ? "Grafikli CFO Raporu & Talep Dosyası İndirin" : "Export CFO Reports & Claim Packs",
      desc: isTr
        ? "Yönetim kurulu için grafikli PDF / interaktif HTML denetim raporu veya tedarikçiye doğrudan gönderebileceğiniz resmi PDF Talep Dosyası (Claim Pack) indirin."
        : "Download board-ready graphical PDF / interactive HTML executive audit reports or one-click Supplier Claim Pack PDFs for vendor settlement.",
      href: "/reports",
      cta: isTr ? "Raporlar & PDF" : "Reports & Exports",
      icon: FileBarChart2,
      done: false,
      accent: "bg-violet-50 text-violet-700 border-violet-200",
    },
  ];

  const engines = [
    {
      name: isTr ? "Çift Ödemeler" : "Duplicate Payments",
      tables: "REGUH / BSAK / RBKP",
      desc: isTr
        ? "Aynı tedarikçiye aynı fatura referansı (%98 kesin eşleşme) veya 14 gün içinde birebir aynı tutarla yapılan mükerrer ödemeleri yakalar."
        : "Flags exact duplicate payments (98% confidence) and identical-amount vendor payments within a 14-day window.",
      href: "/findings/duplicate-payments",
      icon: Copy,
      color: "text-rose-600 bg-rose-50 border-rose-200",
    },
    {
      name: isTr ? "Fiyat Sapmaları" : "Price Variance",
      tables: "EKPO vs. RSEG",
      desc: isTr
        ? "Fatura birim fiyatının Satınalma Siparişinde (PO) onaylanan sözleşme birim fiyatını aştığı kalemleri hesaplar."
        : "Detects invoice line items billed above the approved Purchase Order unit price.",
      href: "/findings/price-variance",
      icon: Scale,
      color: "text-amber-600 bg-amber-50 border-amber-200",
    },
    {
      name: isTr ? "GR/IR Uyumsuzluğu" : "GR/IR Mismatch",
      tables: "MSEG (MIGO) vs. RBKP (MIRO)",
      desc: isTr
        ? "Depoya giren net miktardan fazla faturalanan veya hiç mal girişi olmadan kesilen 3 yönlü eşleştirme hatalarını tespit eder."
        : "Identifies three-way match over-billing where invoiced quantities exceed net goods receipts.",
      href: "/findings/gr-ir-mismatch",
      icon: GitCompare,
      color: "text-indigo-600 bg-indigo-50 border-indigo-200",
    },
    {
      name: isTr ? "Eksik Alacak Dekontları" : "Missing Credit Notes",
      tables: "MSEG (122/161) vs. Credit Notes",
      desc: isTr
        ? "Tedarikçiye iade edilen mallara karşılık alacak dekontu (credit note) kesilmemiş veya mahsuplaşılmamış kayıtları bulur."
        : "Finds vendor goods returns (movement 122/161) missing corresponding credit memos.",
      href: "/findings/missing-credit-notes",
      icon: FileWarning,
      color: "text-violet-600 bg-violet-50 border-violet-200",
    },
    {
      name: isTr ? "Kaçırılan Erken Ödeme İskontoları" : "Missed Cash Discounts",
      tables: "T052 / BSAK",
      desc: isTr
        ? "Sözleşmede erken ödeme iskontosu (ör. %2 10 gün) varken vade penceresi kaçırılarak tam tutardan ödenen faturaları ortaya çıkarır."
        : "Quantifies cash discounts forfeited when invoices are paid past early-discount windows.",
      href: "/findings/missed-cash-discounts",
      icon: Percent,
      color: "text-emerald-600 bg-emerald-50 border-emerald-200",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Welcome & Purpose Hero */}
      <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0A1220] p-6 sm:p-8 text-white shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              <Compass className="h-3.5 w-3.5" />
              {isTr
                ? "SAP ECC & S/4HANA Bağımsız Finansal Kaçak Denetim Platformu"
                : "Independent SAP ECC & S/4HANA Financial Leakage Audit Platform"}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {isTr
                ? `Hoş geldiniz${user?.full_name ? `, ${user.full_name}` : ""}`
                : `Welcome${user?.full_name ? `, ${user.full_name}` : ""}`}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {isTr ? (
                <>
                  <strong className="text-white">MoneyLeak Hunter</strong>, SAP sistemlerinizden
                  dışa aktarılan satınalma ve ödeme verilerini analiz ederek ERP&apos;nin gözden
                  kaçırdığı{" "}
                  <strong className="text-emerald-300">
                    çift ödemeleri, fiyat farklarını, GR/IR uyumsuzluklarını, eksik alacak
                    dekontlarını ve kaçırılan nakit iskontolarını
                  </strong>{" "}
                  satır bazlı kanıtlarıyla ortaya çıkarır.
                </>
              ) : (
                <>
                  <strong className="text-white">MoneyLeak Hunter</strong> audits exported SAP
                  purchasing and accounts payable data to uncover{" "}
                  <strong className="text-emerald-300">
                    duplicate payments, price variances, GR/IR mismatches, missing credit notes,
                    and missed cash discounts
                  </strong>{" "}
                  with row-level source evidence.
                </>
              )}
            </p>
            {organization?.name && (
              <div className="text-xs text-slate-400">
                {isTr ? "Aktif Kurum Çalışma Alanı:" : "Active Organization Workspace:"}{" "}
                <span className="font-semibold text-slate-200">{organization.name}</span>
                {status && (
                  <span className="ml-2 text-slate-400">
                    • {status.realFindings.toLocaleString(isTr ? "tr-TR" : "en-US")}{" "}
                    {isTr ? "gerçek bulgu" : "real findings"}
                    {status.demoFindings > 0
                      ? ` / ${status.demoFindings} ${isTr ? "demo" : "demo"}`
                      : ""}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            <Link href="/imports">
              <Button className="w-full bg-emerald-600 hover:bg-emerald-500 text-white border-0 shadow-xs">
                <Upload className="h-4 w-4" />
                {isTr ? "1. Adım: SAP Verisi Yükle" : "Step 1: Upload SAP Data"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button
                variant="outline"
                className="w-full bg-white/10 border-white/20 text-white hover:bg-white/20 hover:text-white"
              >
                <LayoutDashboard className="h-4 w-4" />
                {isTr ? "Yönetici Paneline Git (Dashboard)" : "Go to Executive Dashboard"}
              </Button>
            </Link>
          </div>
        </div>

        {/* 3 Core Enterprise Principles */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-white/10 pt-5 text-xs">
          <div className="flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-white">
                {isTr ? "%100 Salt Okunur & Güvenli" : "100% Read-Only & Safe"}
              </div>
              <p className="text-slate-400 mt-0.5">
                {isTr
                  ? "Canlı SAP veritabanına doğrudan bağlanmaz, hiçbir SAP kaydını değiştirmez."
                  : "Never connects directly to live SAP production DB or modifies ERP postings."}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-white">
                {isTr ? "Denetim & Kur İzolasyonu" : "Audit & Currency Integrity"}
              </div>
              <p className="text-slate-400 mt-0.5">
                {isTr
                  ? "Farklı para birimleri asla toplanmaz; potansiyel bulgu onaylanmadan tahsilat sayılmaz."
                  : "Different currencies are never summed without FX; potential alerts are never booked as cash."}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Database className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-white">
                {isTr ? "İzole Kurum Verisi" : "Strict Multi-Tenant Isolation"}
              </div>
              <p className="text-slate-400 mt-0.5">
                {isTr
                  ? "Her kurum yalnızca kendi verilerini görür; yeni yüklemelerde eski veriler tek tıkla temizlenir."
                  : "Every organization is strictly isolated; each new upload can start from a clean slate."}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 5-Step Guided Workflow */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isTr
                ? "Adım Adım Nasıl Kullanılır? (5 Adımda Finansal Denetim)"
                : "Step-by-Step Audit Workflow (5 Steps to Cash Recovery)"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isTr
                ? "İlk kez kullanıyorsanız aşağıdaki sırayı takip ederek birkaç dakika içinde gerçek kaçak raporu alabilirsiniz."
                : "Follow these five steps in order to generate an audit-ready leakage report in minutes."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <Card
                key={s.num}
                className="flex flex-col justify-between border-slate-200 hover:border-slate-300 transition-colors"
              >
                <CardContent className="p-4 flex flex-col justify-between h-full space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${s.accent}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="flex items-center gap-1.5">
                        {s.done && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        )}
                        <span className="font-mono text-xs font-bold text-slate-400">
                          {s.num}
                        </span>
                      </div>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">
                      {s.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
                  </div>

                  <Link href={s.href} className="block pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-between text-xs font-semibold text-slate-800 hover:bg-slate-900 hover:text-white hover:border-slate-900"
                    >
                      <span>{s.cta}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 5 Automated Detection Engines */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {isTr
              ? "Sistem Hangi Finansal Kaçakları Yakalar? (5 Tespit Motoru)"
              : "What Does MoneyLeak Hunter Detect? (5 Audit Engines)"}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isTr
              ? "Her motor belirli SAP tablolarını çapraz kontrol ederek satır bazlı kanıt üretir."
              : "Each engine cross-checks specific SAP tables and produces traceable source evidence."}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {engines.map((eng) => {
            const Icon = eng.icon;
            return (
              <Link key={eng.href} href={eng.href} className="group block">
                <Card className="h-full border-slate-200 group-hover:border-slate-400 transition-colors">
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${eng.color}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="text-sm font-bold text-slate-900 group-hover:text-[#0A1220]">
                            {eng.name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">
                            SAP: {eng.tables}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-slate-700 transition-colors" />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{eng.desc}</p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Supported Files & SAP Scope Guide */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border-emerald-200/80">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                {isTr
                  ? "Hangi Dosya ve SAP Tabloları Yüklenir?"
                  : "Supported File Formats & SAP Tables"}
              </h3>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[".CSV", ".XLSX", ".TSV", ".PARQUET", ".JSON", ".JSONL", ".XES", ".XES.GZ"].map(
                (fmt) => (
                  <Badge
                    key={fmt}
                    className="bg-emerald-50 text-emerald-800 border-emerald-200 font-mono text-[10px]"
                  >
                    {fmt}
                  </Badge>
                )
              )}
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>{isTr ? "Tedarikçiler & Ödeme Koşulları:" : "Suppliers & Payment Terms:"}</strong>{" "}
                  <code>LFA1</code>, <code>LFB1</code>, <code>T052</code>
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>{isTr ? "Satınalma Siparişleri & Mal Girişleri:" : "Purchase Orders & Goods Receipts:"}</strong>{" "}
                  <code>EKKO</code>, <code>EKPO</code>, <code>MKPF</code>, <code>MSEG</code>
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>{isTr ? "Tedarikçi Faturaları, Ödemeler & İadeler:" : "Invoices, Payments & Returns:"}</strong>{" "}
                  <code>RBKP</code>, <code>RSEG</code>, <code>BKPF/BSEG</code>, <code>ACDOCA</code>,{" "}
                  <code>REGUH/BSAK</code>
                </span>
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card className="border-slate-200">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-slate-700" />
              <h3 className="text-sm font-bold text-slate-900">
                {isTr ? "Önemli Kullanım İpuçları" : "Important Usage Tips"}
              </h3>
            </div>
            <ul className="space-y-2 text-xs text-slate-700">
              <li className="flex items-start gap-2">
                <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5" />
                <span>
                  {isTr ? (
                    <>
                      <strong>Satınalma dışı tabloları yüklemeyin:</strong> Satış siparişleri (
                      <code>SalesOrders</code>), çalışan listeleri (<code>Employees</code>) veya
                      ürün katalogları (<code>Products</code>) satınalma ödeme denetimi kapsamı
                      dışındadır.
                    </>
                  ) : (
                    <>
                      <strong>Exclude non-Procure-to-Pay tables:</strong> Sales orders (
                      <code>SalesOrders</code>), HR/employees (<code>Employees</code>), and product
                      catalogs are outside AP/MM leakage scope.
                    </>
                  )}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  {isTr ? (
                    <>
                      <strong>Temiz Sayfa Yüklemesi:</strong> Veri Yükleme ekranındaki{" "}
                      <em>&ldquo;Yeni yükleme öncesi eski verileri temizle&rdquo;</em> seçeneği
                      açıksa her yeni veri setiniz öncekilerle karışmadan tertemiz analiz edilir.
                    </>
                  ) : (
                    <>
                      <strong>Clean-Slate Uploads:</strong> Keep{" "}
                      <em>&ldquo;Clear previous data before uploading&rdquo;</em> checked so every
                      new dataset is analyzed independently without mixing old files.
                    </>
                  )}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  {isTr ? (
                    <>
                      <strong>Hemen Denemek İsterseniz:</strong> Kendi SAP dosyanız yoksa{" "}
                      <Link href="/dashboard" className="underline font-semibold text-slate-900">
                        Yönetici Özeti
                      </Link>{" "}
                      ekranından tek tıkla <strong>Demo Yükle</strong> diyerek örnek fabrika
                      verisiyle tüm özellikleri test edebilirsiniz.
                    </>
                  ) : (
                    <>
                      <strong>Want to try immediately?</strong> Click <strong>Load Demo</strong> on
                      the{" "}
                      <Link href="/dashboard" className="underline font-semibold text-slate-900">
                        Executive Dashboard
                      </Link>{" "}
                      to test every workflow with realistic manufacturing sample data.
                    </>
                  )}
                </span>
              </li>
            </ul>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
