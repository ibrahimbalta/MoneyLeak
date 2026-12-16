"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Database,
  FileBarChart2,
  FileText,
  FileWarning,
  GitCompare,
  Globe,
  Lock,
  Percent,
  Scale,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { LanguageSwitcher, useI18n } from "@/lib/i18n";
import {
  HeroAuditVisual,
  RoiRechartsEstimator,
} from "@/components/landing/interactive-analytics";

const COPY = {
  en: {
    brandSub: "SAP Financial Leakage Intelligence",
    nav: {
      anatomy: "SAP Leak Anatomy",
      roi: "Impact Analysis",
      engines: "5 Engines",
      compare: "Why MoneyLeak",
      security: "Security",
    },
    hero: {
      kicker: "SAP ECC 6.0 & SAP S/4HANA  •  READ-ONLY AUDIT PLATFORM",
      headline: "Find the money your ERP missed.",
      sub: "Built for European and global manufacturing CFOs, AP Directors, and Internal Audit teams. Analyze exported SAP purchasing, goods receipt, invoice, and payment ledgers to recover supplier overpayments — with row-level SAP evidence and zero access to your live production database.",
      ctaPrimary: "Open Audit Workspace",
      ctaDashboard: "Go to Executive Dashboard",
      ctaSecondary: "Calculate Your Exposure",
      proof: [
        { val: "11", label: "SAP Canonical Tables" },
        { val: "5", label: "Deterministic Engines" },
        { val: "0", label: "Live SAP Writes" },
        { val: "15 min", label: "Time to First Audit" },
      ],
    },
    anatomy: {
      eyebrow: "Real SAP Anatomy",
      title: "How €11,737 quietly slips through a standard SAP 3-way match.",
      sub: "Standard ERP tolerance keys and split FI/MM postings routinely let subtle overcharges clear automatically. MoneyLeak Hunter reconstructs the entire document chain across tables.",
      photoCaption: "PRECISION MANUFACTURING AP AUDIT  •  EKKO → MATDOC → RSEG → REGUP",
      steps: [
        {
          step: "01",
          tcode: "ME23N • EKPO",
          title: "Contracted Purchase Order",
          detail: "PO 4500018422 / Item 00010 issued for 250 KG alloy at €194.00/KG (€48,500.00 net).",
          badge: "BASELINE",
          tone: "border-slate-200 bg-white",
        },
        {
          step: "02",
          tcode: "MIGO • MATDOC 101 / 102",
          title: "Partial Goods Receipt & 102 Reversal",
          detail: "250 KG received (101), then 25 KG reversed for quality defect (102). Net delivered: 225 KG (€43,650.00).",
          badge: "NET -25 KG",
          tone: "border-amber-200 bg-amber-50/40",
        },
        {
          step: "03",
          tcode: "MIRO • RBKP / RSEG",
          title: "Supplier Invoice Posted Above Contract",
          detail: "Vendor billed all 250 KG at €221.55/KG (+14.2% unit variance) for €55,387.50 net.",
          badge: "+14.2% PRICE",
          tone: "border-red-200 bg-red-50/40",
        },
        {
          step: "04",
          tcode: "F110 • REGUP / BSAK",
          title: "Automated Payment Cleared — Exposure Caught",
          detail: "MoneyLeak Hunter links all 4 SAP documents, flags €11,737.50 total overpayment, and generates the Supplier Claim Pack PDF.",
          badge: "€11,737 CAUGHT",
          tone: "border-emerald-300 bg-emerald-50/60",
        },
      ],
    },
    roiSection: {
      eyebrow: "Interactive Financial Impact",
      title: "Quantify your addressable recovery before spending a euro.",
      sub: "Adjust your annual Accounts Payable volume to model conservative and expected leakage across all five SAP detection engines.",
    },
    enginesSection: {
      eyebrow: "Five Deterministic Detection Engines",
      title: "Engineered for accounting precision — zero black-box AI guesswork.",
      sub: "Every finding is backed by fixed-precision DECIMAL(18,4) math, strict currency isolation, and exact SAP reversal handling.",
      featured: [
        {
          icon: Copy,
          code: "DUP-PAY-001 / 002",
          tcode: "F110 • REGUP • BSAK • ACDOCA",
          title: "Exact & Fuzzy Duplicate Payments",
          desc: "Catches identical disbursements as well as OCR digit swaps, invoice suffix edits (#INV-104 vs #INV-104-A), and cross-module FI/MM double postings while automatically excluding reversed documents (STBLG).",
          metric: "Typical share: ~28% of recovered cash",
        },
        {
          icon: Scale,
          code: "PRC-VAR-001",
          tcode: "ME23N • EKPO • MIRO • RSEG",
          title: "PO vs. Invoice Unit Price Variance",
          desc: "Compares contracted net unit prices in EKPO against invoiced line prices in RSEG across every material and plant, flagging silent vendor price creep beyond your configured tolerance and materiality thresholds.",
          metric: "Typical share: ~26% of recovered cash",
        },
      ],
      secondary: [
        {
          icon: GitCompare,
          code: "GRIR-001",
          tcode: "MIGO • MATDOC • MSEG • RSEG",
          title: "GR/IR Quantity Mismatch",
          desc: "Reconciles net goods receipts (101 minus 102/122 reversals) against invoiced quantities to expose over-billed partial deliveries.",
        },
        {
          icon: FileWarning,
          code: "MCN-001",
          tcode: "MATDOC (122/161) • RBKP (KG)",
          title: "Missing Credit Notes",
          desc: "Monitors aged return-to-vendor deliveries without an offsetting supplier credit memo so quality rejects never become silent write-offs.",
        },
        {
          icon: Percent,
          code: "MCD-001",
          tcode: "T052 • REGUP • RBKP",
          title: "Missed Cash Discounts",
          desc: "Quantifies forgone early-payment discounts (2/10, 3/14) when invoices are settled at full gross value past the discount cutoff.",
        },
      ],
    },
    compare: {
      eyebrow: "Built for Speed & Governance",
      title: "Why CFOs choose MoneyLeak Hunter over 9-month SAP consulting projects.",
      leftTitle: "Traditional Audit Firms & Custom ABAP",
      rightTitle: "MoneyLeak Hunter Platform",
      rows: [
        {
          label: "Deployment Time",
          old: "6–9 months + IT & Basis backlog",
          now: "15 minutes via Smart Auto-Import (CSV/XLSX)",
        },
        {
          label: "SAP Production Risk",
          old: "Requires ABAP transports or live RFC credentials",
          now: "Zero live SAP writes — 100% read-only architecture",
        },
        {
          label: "Audit Frequency",
          old: "One-off annual retrospective spreadsheet",
          now: "Continuous monthly or weekly repeatable scans",
        },
        {
          label: "Multi-Currency & Precision",
          old: "Error-prone Excel vlookups & float rounding",
          now: "DECIMAL(18,4) & audited FX board consolidation",
        },
        {
          label: "Board Deliverables",
          old: "Static slide decks weeks after close",
          now: "1-click Graphical PDF, Interactive HTML & Claim Packs",
        },
      ],
    },
    boardroom: {
      eyebrow: "Executive Deliverables & Enterprise Security",
      title: "Designed for the Friday morning CFO briefing — and the CISO review.",
      sub: "Every scan produces institutional artifacts ready for board packs, supplier negotiations, and external audit sign-off.",
      photoCaption: "BOARD-READY DELIVERABLES  •  PDF, INTERACTIVE SVG HTML & EXCEL LEDGERS",
      deliverables: [
        {
          icon: FileText,
          title: "Graphical CFO Audit PDF (EN / TR)",
          desc: "Embedded vector charts, FX-consolidated KPIs, 5-engine breakdown, top 10 risky suppliers, and top 20 findings.",
        },
        {
          icon: Globe,
          title: "Interactive Offline HTML5 Dossier",
          desc: "Self-contained HTML report with 3 vector SVG charts, live search/filter, and instant Print-to-PDF.",
        },
        {
          icon: FileBarChart2,
          title: "Supplier Claim Packs & Excel UTF-8",
          desc: "Per-finding vendor recovery dossiers and UTF-8 Excel ledgers tracing every euro to exact SAP rows.",
        },
      ],
      securityTags: [
        "Multi-Tenant Isolation",
        "Argon2id + 5-Role RBAC",
        "HSTS & Security Headers",
        "Immutable Audit Log",
        "Formula Injection Guard",
        "GDPR / SOX Retention",
      ],
    },
    cta: {
      title: "See what your SAP data is hiding — in 15 minutes.",
      sub: "Log in to the live MoneyLeak Hunter workspace, drop your exported SAP CSV/XLSX files with Smart Auto-Import, and download your first graphical CFO audit report.",
      primary: "Launch Audit Workspace",
      secondary: "Explore Detection Engines",
    },
    footer: {
      rights: "All rights reserved.",
      note: "Independent financial leakage intelligence platform. Not affiliated with or endorsed by SAP SE.",
    },
  },
  tr: {
    brandSub: "SAP Finansal Kaçak İstihbaratı",
    nav: {
      anatomy: "SAP Kaçak Anatomisi",
      roi: "Etki Analizi",
      engines: "5 Motor",
      compare: "Neden MoneyLeak",
      security: "Güvenlik",
    },
    hero: {
      kicker: "SAP ECC 6.0 & SAP S/4HANA  •  SALT OKUNUR FİNANSAL DENETİM",
      headline: "ERP'nizin kaçırdığı parayı bulun.",
      sub: "Üretim sektöründeki CFO'lar, Finans Direktörleri ve İç Denetim ekipleri için tasarlandı. Canlı SAP üretim veritabanınıza tek bir yazma yapmadan, dışa aktarılan satınalma, mal girişi, fatura ve ödeme kayıtlarınızı analiz ederek tedarikçi fazla ödemelerini satır bazlı kanıtla geri kazanın.",
      ctaPrimary: "Denetim Panelini Aç",
      ctaDashboard: "Yönetici Paneline Git",
      ctaSecondary: "Kaçak Etkinizi Hesaplayın",
      proof: [
        { val: "11", label: "Standart SAP Tablosu" },
        { val: "5", label: "Deterministik Motor" },
        { val: "0", label: "Canlı SAP Yazma" },
        { val: "15 dk", label: "İlk Denetim Süresi" },
      ],
    },
    anatomy: {
      eyebrow: "Gerçek SAP Anatomisi",
      title: "Standart bir SAP 3'lü eşleşmesinden €11.737 sessizce nasıl kaçar?",
      sub: "Standart ERP tolerans anahtarları ve bölünmüş FI/MM kayıtları, küçük görünen fiyat ve miktar sapmalarının otomatik ödenmesine yol açar. MoneyLeak Hunter tüm belge zincirini tablolar arası yeniden kurar.",
      photoCaption: "ÜRETİM SATINALMA & AP DENETİMİ  •  EKKO → MATDOC → RSEG → REGUP",
      steps: [
        {
          step: "01",
          tcode: "ME23N • EKPO",
          title: "Sözleşmeli Satınalma Siparişi (PO)",
          detail: "4500018422 / 00010 kalemi: 250 KG alaşım, €194,00/KG birim fiyatla (€48.500,00 net) onaylandı.",
          badge: "SÖZLEŞME",
          tone: "border-slate-200 bg-white",
        },
        {
          step: "02",
          tcode: "MIGO • MATDOC 101 / 102",
          title: "Mal Girişi ve 102 Kalite İptali",
          detail: "250 KG teslim alındı (101), ardından 25 KG kalite hatası nedeniyle iptal edildi (102). Net teslimat: 225 KG (€43.650,00).",
          badge: "NET -25 KG",
          tone: "border-amber-200 bg-amber-50/40",
        },
        {
          step: "03",
          tcode: "MIRO • RBKP / RSEG",
          title: "Sözleşme Üstü Tedarikçi Faturası",
          detail: "Tedarikçi 250 KG'nin tamamını €221,55/KG (+%14,2 birim fiyat farkı) ile €55.387,50 net olarak faturaladı.",
          badge: "+%14,2 FİYAT",
          tone: "border-red-200 bg-red-50/40",
        },
        {
          step: "04",
          tcode: "F110 • REGUP / BSAK",
          title: "Otomatik Ödeme Geçti — Kaçak Yakalandı",
          detail: "MoneyLeak Hunter 4 SAP belgesini eşleştirir, €11.737,50 toplam fazla ödemeyi işaretler ve Tedarikçi Talep Dosyası (PDF) üretir.",
          badge: "€11.737 YAKALANDI",
          tone: "border-emerald-300 bg-emerald-50/60",
        },
      ],
    },
    roiSection: {
      eyebrow: "İnteraktif Finansal Etki Analizi",
      title: "Tek bir kuruş harcamadan geri kazanım potansiyelinizi görün.",
      sub: "Yıllık tedarikçi ödeme (AP) hacminizi kaydırarak 5 SAP tespit motorundaki tahmini yıllık kaçak dağılımını canlı grafikle inceleyin.",
    },
    enginesSection: {
      eyebrow: "5 Deterministik Tespit Motoru",
      title: "Muhasebe hassasiyeti için mühendislik — kara kutu tahmin yok.",
      sub: "Her bulgu sabit hassasiyetli DECIMAL(18,4) hesaplaması, katı para birimi izolasyonu ve eksiksiz SAP ters kayıt (102/122/KG/STBLG) mantığıyla çalışır.",
      featured: [
        {
          icon: Copy,
          code: "DUP-PAY-001 / 002",
          tcode: "F110 • REGUP • BSAK • ACDOCA",
          title: "Birebir ve Benzer Çift Ödemeler",
          desc: "Aynı tutarlı mükerrer ödemelerin yanında OCR rakam kaymalarını, ekli fatura numaralarını (#INV-104 vs #INV-104-A) ve FI/MM çift kayıtlarını yakalar; ters kayıtlı belgeleri (STBLG) otomatik hariç tutar.",
          metric: "Tipik pay: Tahsil edilen nakdin ~%28'i",
        },
        {
          icon: Scale,
          code: "PRC-VAR-001",
          tcode: "ME23N • EKPO • MIRO • RSEG",
          title: "PO – Fatura Birim Fiyat Sapması",
          desc: "EKPO sözleşmeli net birim fiyatlarını her malzeme ve tesis bazında RSEG fatura satırlarıyla karşılaştırır; tolerans ve önemlilik eşiğinizin üzerindeki sessiz tedarikçi fiyat artışlarını yakalar.",
          metric: "Tipik pay: Tahsil edilen nakdin ~%26'sı",
        },
      ],
      secondary: [
        {
          icon: GitCompare,
          code: "GRIR-001",
          tcode: "MIGO • MATDOC • MSEG • RSEG",
          title: "GR/IR Miktar Uyumsuzluğu",
          desc: "Net mal girişlerini (101 eksi 102/122 iptalleri) faturalanan miktarla karşılaştırıp fazla faturalanan teslimatları ortaya çıkarır.",
        },
        {
          icon: FileWarning,
          code: "MCN-001",
          tcode: "MATDOC (122/161) • RBKP (KG)",
          title: "Eksik Alacak Dekontları",
          desc: "Kalite hatası veya hasar nedeniyle iade edilen ancak alacak dekontu (credit memo) kesilmemiş yaşlanan iadeleri takip eder.",
        },
        {
          icon: Percent,
          code: "MCD-001",
          tcode: "T052 • REGUP • RBKP",
          title: "Kaçırılan Erken Ödeme İskontosu",
          desc: "Erken ödeme indirimli (2/10, 3/14) faturaların süresi kaçırılarak tam brüt tutardan ödenmesiyle kaybedilen nakdi hesaplar.",
        },
      ],
    },
    compare: {
      eyebrow: "Hız ve Yönetişim Farkı",
      title: "CFO'lar neden 9 aylık SAP danışmanlığı yerine MoneyLeak Hunter'ı seçiyor?",
      leftTitle: "Geleneksel Denetim & Özel ABAP Projeleri",
      rightTitle: "MoneyLeak Hunter Platformu",
      rows: [
        {
          label: "Devreye Alma Süresi",
          old: "6–9 ay + BT ve Basis kuyruğu",
          now: "Akıllı Çoklu Yükleme (CSV/XLSX) ile 15 dakika",
        },
        {
          label: "Canlı SAP Riski",
          old: "ABAP transport veya canlı RFC erişimi gerektirir",
          now: "Sıfır canlı SAP yazma — %100 salt okunur mimari",
        },
        {
          label: "Denetim Sıklığı",
          old: "Yılda bir kez geriye dönük statik Excel",
          now: "Aylık veya haftalık tekrarlanabilir otomatik tarama",
        },
        {
          label: "Çoklu Para Birimi",
          old: "Hataya açık Excel düşeyara ve yuvarlama farkları",
          now: "DECIMAL(18,4) ve denetlenmiş FX konsolidasyonu",
        },
        {
          label: "Yönetim Kurulu Çıktısı",
          old: "Haftalar sonra hazırlanan statik sunumlar",
          now: "Tek tıkla Grafikli PDF, İnteraktif HTML ve Talep Dosyaları",
        },
      ],
    },
    boardroom: {
      eyebrow: "Yönetim Kurulu Çıktıları ve Kurumsal Güvenlik",
      title: "Cuma sabahı CFO brifingi ve BT güvenlik onayı için tasarlandı.",
      sub: "Her tarama; yönetim kurulu sunumu, tedarikçi müzakeresi ve bağımsız dış denetim için doğrudan kullanılabilir belgeler üretir.",
      photoCaption: "YÖNETİM KURULU ÇIKTILARI  •  GRAFİKLİ PDF, İNTERAKTİF HTML & EXCEL",
      deliverables: [
        {
          icon: FileText,
          title: "Grafikli CFO Denetim PDF'i (TR / EN)",
          desc: "Gömülü vektörel grafikler, kur konsolideli KPI'lar, 5 motor dağılımı, ilk 10 riskli tedarikçi ve ilk 20 bulgu.",
        },
        {
          icon: Globe,
          title: "İnteraktif Çevrimdışı HTML5 Dosyası",
          desc: "3 vektörel SVG grafik, canlı arama/filtreleme ve tek tıkla PDF yazdırma özellikli bağımsız yönetim kurulu dosyası.",
        },
        {
          icon: FileBarChart2,
          title: "Tedarikçi Talep Dosyaları & Excel UTF-8",
          desc: "Her bulgu için ayrı tedarikçi itiraz PDF'i ve her euro'yu orijinal SAP satırına bağlayan Excel çalışma kağıtları.",
        },
      ],
      securityTags: [
        "Multi-Tenant İzolasyon",
        "Argon2id + 5 Rollü RBAC",
        "HSTS & Güvenlik Başlıkları",
        "Değiştirilemez Audit Log",
        "Formül Enjeksiyon Kalkanı",
        "GDPR / SOX Veri Saklama",
      ],
    },
    cta: {
      title: "SAP verilerinizin neleri sakladığını 15 dakikada görün.",
      sub: "Canlı MoneyLeak Hunter çalışma alanına giriş yapın, Akıllı Çoklu Yükleme ile SAP CSV/XLSX dosyalarınızı bırakın ve ilk grafikli CFO denetim raporunuzu indirin.",
      primary: "Denetim Panelini Başlat",
      secondary: "5 Motoru İncele",
    },
    footer: {
      rights: "Tüm hakları saklıdır.",
      note: "Bağımsız finansal kaçak tespit platformudur. SAP SE ile bağlantılı değildir veya SAP SE tarafından onaylanmamıştır.",
    },
  },
} as const;

export default function LandingPage() {
  const { session } = useAuth();
  const { locale } = useI18n();
  const c = COPY[locale];

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0A1220] flex flex-col antialiased selection:bg-emerald-100 selection:text-emerald-950">
      {/* Minimalist Institutional Header */}
      <header className="sticky top-0 z-50 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <span className="h-9 w-9 rounded-lg bg-[#0A1220] text-emerald-400 font-bold text-xs flex items-center justify-center tracking-tight">
              ML
            </span>
            <div>
              <div className="text-sm font-bold tracking-tight text-[#0A1220]">
                MoneyLeak Hunter
              </div>
              <div className="text-[10px] font-medium text-slate-500 leading-none mt-0.5">
                {c.brandSub}
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-xs font-medium text-slate-600">
            <a href="#anatomy" className="hover:text-[#0A1220] transition-colors">
              {c.nav.anatomy}
            </a>
            <a href="#roi" className="hover:text-[#0A1220] transition-colors">
              {c.nav.roi}
            </a>
            <a href="#engines" className="hover:text-[#0A1220] transition-colors">
              {c.nav.engines}
            </a>
            <a href="#compare" className="hover:text-[#0A1220] transition-colors">
              {c.nav.compare}
            </a>
            <a href="#security" className="hover:text-[#0A1220] transition-colors">
              {c.nav.security}
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher />
            {session ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0A1220] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162338] transition-colors"
              >
                {c.hero.ctaDashboard}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex items-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {locale === "tr" ? "Giriş Yap" : "Sign In"}
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1220] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162338] transition-colors"
                >
                  {c.hero.ctaPrimary}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Editorial Split Hero — Warm Institutional Paper + Live Recharts Cockpit */}
      <section className="border-b border-slate-200 bg-[#FAF9F6]">
        <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              {c.hero.kicker}
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[58px] font-bold tracking-[-0.03em] text-[#0A1220] mt-5 leading-[1.04]">
              {c.hero.headline}
            </h1>

            <p className="text-[15px] sm:text-base text-slate-600 mt-6 max-w-xl leading-relaxed">
              {c.hero.sub}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={session ? "/dashboard" : "/login"}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0A1220] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#162338] transition-colors shadow-sm"
              >
                {session ? c.hero.ctaDashboard : c.hero.ctaPrimary}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#roi"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-[#0A1220] hover:bg-slate-50 transition-colors"
              >
                {c.hero.ctaSecondary}
                <ArrowUpRight className="h-4 w-4 text-emerald-700" />
              </a>
            </div>

            <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-6 pt-8 border-t border-slate-200/90">
              {c.hero.proof.map((item) => (
                <div key={item.label}>
                  <div className="text-2xl font-bold text-[#0A1220] tabular-nums tracking-tight">
                    {item.val}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 mt-0.5 leading-snug">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroAuditVisual />
          </div>
        </div>
      </section>

      {/* Editorial Visual + Real SAP 3-Way Match Leak Anatomy */}
      <section id="anatomy" className="py-20 lg:py-24 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-800">
              {c.anatomy.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0A1220] mt-2 leading-tight">
              {c.anatomy.title}
            </h2>
            <p className="text-sm sm:text-[15px] text-slate-600 mt-3 leading-relaxed">
              {c.anatomy.sub}
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Editorial Manufacturing Photograph */}
            <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-slate-200 min-h-[320px] flex flex-col justify-end bg-[#0A1220]">
              <img
                src="/images/manufacturing-editorial.jpg"
                alt="European Precision Manufacturing Facility"
                className="absolute inset-0 h-full w-full object-cover opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A1220]/90 via-[#0A1220]/25 to-transparent" />
              <div className="relative p-6 text-white space-y-2">
                <div className="font-mono text-[10px] font-semibold tracking-wider text-emerald-300">
                  {c.anatomy.photoCaption}
                </div>
                <p className="text-sm font-medium text-slate-100 leading-snug">
                  {locale === "tr"
                    ? "Yüksek hacimli üretim satınalmalarında her 1.000 faturadan ortalama 3–5 tanesi fark edilmeden fazla ödenir."
                    : "In high-volume manufacturing procurement, 3 to 5 out of every 1,000 invoices clear with undetected overcharges."}
                </p>
              </div>
            </div>

            {/* 4-Step SAP Document Chain Schematic */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {c.anatomy.steps.map((s) => (
                <div
                  key={s.step}
                  className={`rounded-xl border p-5 flex flex-col justify-between ${s.tone}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-500">
                        {s.step} • {s.tcode}
                      </span>
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#0A1220] text-white">
                        {s.badge}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#0A1220] mt-3">{s.title}</h3>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{s.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Recharts CFO ROI & 5-Engine Breakdown */}
      <section id="roi" className="py-20 lg:py-24 bg-[#FAF9F6] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 space-y-10">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-800">
              {c.roiSection.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0A1220] mt-2 leading-tight">
              {c.roiSection.title}
            </h2>
            <p className="text-sm sm:text-[15px] text-slate-600 mt-3 leading-relaxed">
              {c.roiSection.sub}
            </p>
          </div>

          <RoiRechartsEstimator isLoggedIn={Boolean(session)} />
        </div>
      </section>

      {/* Asymmetric Editorial Bento Grid — 5 Deterministic Engines */}
      <section id="engines" className="py-20 lg:py-24 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-800">
              {c.enginesSection.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0A1220] mt-2 leading-tight">
              {c.enginesSection.title}
            </h2>
            <p className="text-sm sm:text-[15px] text-slate-600 mt-3 leading-relaxed">
              {c.enginesSection.sub}
            </p>
          </div>

          {/* Top 2 Featured High-Impact Engines */}
          <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-5">
            {c.enginesSection.featured.map((eng) => {
              const Icon = eng.icon;
              return (
                <div
                  key={eng.code}
                  className="rounded-xl border border-slate-200 bg-[#FAF9F6] p-7 flex flex-col justify-between hover:border-slate-300 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-10 w-10 rounded-lg bg-[#0A1220] text-emerald-400 flex items-center justify-center">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                        {eng.tcode}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-[#0A1220] mt-5">{eng.title}</h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{eng.desc}</p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-slate-200/80 flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-slate-500">{eng.code}</span>
                    <span className="font-semibold text-emerald-800">{eng.metric}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom 3 Engines */}
          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-5">
            {c.enginesSection.secondary.map((eng) => {
              const Icon = eng.icon;
              return (
                <div
                  key={eng.code}
                  className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between hover:border-slate-300 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="h-9 w-9 rounded-lg bg-slate-100 text-[#0A1220] flex items-center justify-center">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        {eng.code}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#0A1220] mt-4">{eng.title}</h3>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">{eng.desc}</p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-slate-100 font-mono text-[11px] text-slate-500">
                    {eng.tcode}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Editorial Comparison: Traditional Consulting vs MoneyLeak Hunter */}
      <section id="compare" className="py-20 lg:py-24 bg-[#FAF9F6] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-800">
              {c.compare.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0A1220] mt-2 leading-tight">
              {c.compare.title}
            </h2>
          </div>

          <div className="mt-10 rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead className="border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-4 text-left font-semibold text-slate-500 bg-slate-50 w-1/4">
                      {locale === "tr" ? "Kriter" : "Dimension"}
                    </th>
                    <th className="px-6 py-4 text-left font-semibold text-slate-600 bg-slate-50 w-[37%]">
                      {c.compare.leftTitle}
                    </th>
                    <th className="px-6 py-4 text-left font-bold text-white bg-[#0A1220] w-[38%]">
                      {c.compare.rightTitle}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {c.compare.rows.map((row) => (
                    <tr key={row.label}>
                      <td className="px-6 py-4 font-semibold text-[#0A1220]">{row.label}</td>
                      <td className="px-6 py-4 text-slate-500">
                        <span className="inline-flex items-start gap-2">
                          <X className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                          <span>{row.old}</span>
                        </span>
                      </td>
                      <td className="px-6 py-4 font-medium text-[#0A1220] bg-emerald-50/30">
                        <span className="inline-flex items-start gap-2">
                          <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{row.now}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Boardroom Editorial Photograph + Executive Deliverables + Security */}
      <section id="security" className="py-20 lg:py-24 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-800">
                {c.boardroom.eyebrow}
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0A1220] mt-2 leading-tight">
                {c.boardroom.title}
              </h2>
              <p className="text-sm sm:text-[15px] text-slate-600 mt-3 leading-relaxed">
                {c.boardroom.sub}
              </p>
            </div>

            <div className="space-y-4">
              {c.boardroom.deliverables.map((d) => {
                const Icon = d.icon;
                return (
                  <div
                    key={d.title}
                    className="flex items-start gap-3.5 rounded-xl border border-slate-200 bg-[#FAF9F6] p-4"
                  >
                    <div className="h-9 w-9 rounded-lg bg-[#0A1220] text-emerald-400 flex items-center justify-center shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#0A1220]">{d.title}</div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{d.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 flex flex-wrap gap-2">
              {c.boardroom.securityTags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-xl overflow-hidden border border-slate-200 aspect-[16/11] bg-[#0A1220] shadow-lg flex flex-col justify-end">
              <img
                src="/images/boardroom-editorial.jpg"
                alt="European Corporate Finance Boardroom"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A1220]/85 via-[#0A1220]/15 to-transparent" />
              <div className="relative p-6 text-white">
                <div className="font-mono text-[10px] font-semibold tracking-wider text-emerald-300">
                  {c.boardroom.photoCaption}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Database className="h-3.5 w-3.5 text-emerald-400" />
                    SAP ECC &amp; S/4HANA
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-emerald-400" />
                    Read-Only Architecture
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* High-Authority Final CTA */}
      <section className="py-20 bg-[#0A1220] text-white">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-white">
            {c.cta.title}
          </h2>
          <p className="text-sm sm:text-base text-slate-300 mt-4 max-w-2xl mx-auto leading-relaxed">
            {c.cta.sub}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={session ? "/dashboard" : "/login"}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-6 py-3.5 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors shadow-sm"
            >
              {c.cta.primary}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#engines"
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
            >
              {c.cta.secondary}
            </a>
          </div>
        </div>
      </section>

      {/* Minimalist Global Footer */}
      <footer className="bg-[#FAF9F6] border-t border-slate-200 py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <span className="h-7 w-7 rounded bg-[#0A1220] text-emerald-400 font-bold text-[10px] flex items-center justify-center">
              ML
            </span>
            <span className="font-semibold text-[#0A1220]">MoneyLeak Hunter</span>
            <span>
              © {new Date().getFullYear()} {c.footer.rights}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-[11px] text-slate-400">{c.footer.note}</span>
            <LanguageSwitcher />
          </div>
        </div>
      </footer>
    </div>
  );
}
