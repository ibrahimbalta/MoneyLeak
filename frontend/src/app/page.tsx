"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  Copy,
  Database,
  FileBarChart2,
  FileCheck2,
  FileSpreadsheet,
  FileWarning,
  GitCompare,
  Globe2,
  Layers,
  Lock,
  Percent,
  Scale,
  Server,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { LanguageSwitcher, useI18n } from "@/lib/i18n";

const CONTENT = {
  en: {
    brandSub: "Financial Leakage Intelligence",
    nav: {
      engines: "Detection Engines",
      roi: "ROI Estimator",
      workflow: "How It Works",
      sap: "SAP ECC & S/4HANA",
      security: "Security",
    },
    hero: {
      badge: "Independent Financial Audit Platform for SAP ECC & SAP S/4HANA",
      headline: "Find the money your ERP missed.",
      sub: "MoneyLeak Hunter analyzes exported SAP purchasing, goods receipt, invoice, and payment data to uncover supplier overpayments, duplicate disbursements, price variances, and uncredited returns — with row-level audit evidence and zero access to your live SAP production database.",
      ctaPrimary: "Launch Audit Workspace",
      ctaDashboard: "Open Executive Dashboard",
      ctaSecondary: "Estimate Your Leakage",
      stat1Label: "Canonical SAP Data Categories",
      stat2Label: "Deterministic Leakage Engines",
      stat3Label: "Live SAP Production Writes",
      stat4Label: "Monetary Precision",
    },
    preview: {
      badge: "PRODUCT PREVIEW",
      tab1: "Executive Exposure",
      tab2: "5 Engines",
      tab3: "SAP Evidence Trail",
      title: "Financial Leakage Control Plane",
      status: "READ-ONLY SAP ARCHITECTURE",
      kpis: [
        { label: "Detected Exposure", value: "€482,910", tone: "text-white" },
        { label: "Audit Validated", value: "€314,450", tone: "text-emerald-400" },
        { label: "Critical Findings", value: "18", tone: "text-red-400" },
      ],
      sampleFindings: [
        {
          code: "DUP-PAY-002",
          title: "Fuzzy duplicate payment — Inv #INV-88412 vs #INV-88412-A",
          sap: "REGUP • BSAK",
          amount: "€48,500.00",
          sev: "CRITICAL",
        },
        {
          code: "PRC-VAR-001",
          title: "Invoiced unit price +14.2% above contracted PO rate",
          sap: "EKPO • RSEG",
          amount: "€31,240.00",
          sev: "HIGH",
        },
        {
          code: "GRIR-001",
          title: "Over-billed delivery after 102 Goods Receipt reversal",
          sap: "MATDOC • RSEG",
          amount: "€19,800.00",
          sev: "HIGH",
        },
      ],
      evidenceRows: [
        { table: "EKPO", doc: "PO 4500018422 / 00010", detail: "Contracted: 250 KG @ €194.00" },
        { table: "MATDOC", doc: "MBLNR 5000088101 (101)", detail: "Net Received: 250 KG (0 reversals)" },
        { table: "RSEG", doc: "BELNR 5105600201 / 0001", detail: "Invoiced: 250 KG @ €221.55 (+14.2%)" },
        { table: "REGUP", doc: "VBLNR 2000091001", detail: "Cleared full gross amount — overcharge €6,887.50" },
      ],
    },
    pillars: [
      {
        title: "Zero Live SAP Risk",
        desc: "100% read-only CSV, XLSX, and drop-zone ingestion. Never modifies SAP tables or requires ABAP transports.",
      },
      {
        title: "DECIMAL(18,4) Accuracy",
        desc: "Strict fixed-precision accounting arithmetic with zero floating-point drift and strict currency isolation.",
      },
      {
        title: "Audit-Ready Provenance",
        desc: "Every finding links directly to exact SAP document numbers, source files, and row numbers.",
      },
      {
        title: "Boardroom PDF & Claim Packs",
        desc: "Generate CFO executive reports and supplier recovery claim dossiers in English or Turkish in one click.",
      },
    ],
    roi: {
      eyebrow: "CFO Business Case",
      title: "Estimate your annual recoverable AP leakage.",
      sub: "Industry procurement audit benchmarks indicate 0.15% to 0.45% of annual manufacturing AP spend leaks through duplicate payments, price discrepancies, GR/IR gaps, and missed terms.",
      spendLabel: "Annual Accounts Payable (AP) Spend",
      conservative: "Conservative Recovery (0.15%)",
      expected: "Expected Addressable Leakage (0.30%)",
      highRisk: "High-Complexity ERP Benchmark (0.45%)",
      note: "Illustrative benchmark range based on manufacturing AP audit studies. Actual recovery depends on your exported SAP transaction records.",
      cta: "Audit Your Real SAP Data Now",
    },
    enginesSection: {
      eyebrow: "Deterministic Financial Intelligence",
      title: "Five specialized leakage detection engines built for enterprise AP.",
      sub: "No black-box guesswork. Every detection rule is transparent, configurable, currency-isolated, and accounts for SAP reversals and credit memo offsets.",
      engines: [
        {
          icon: Copy,
          code: "DUP-PAY-001 / 002",
          title: "Duplicate Payments",
          sap: "REGUP • BSAK • RBKP • ACDOCA",
          desc: "Detects exact and fuzzy duplicate vendor disbursements (OCR swaps, suffix edits, cross-module FI/MM postings) while excluding reversed documents.",
        },
        {
          icon: Scale,
          code: "PRC-VAR-001",
          title: "PO vs. Invoice Price Variance",
          sap: "EKPO • RSEG",
          desc: "Flags invoiced unit prices exceeding contracted purchase order rates beyond your configurable tolerance percentages and materiality floors.",
        },
        {
          icon: GitCompare,
          code: "GRIR-001",
          title: "GR/IR Quantity Mismatch",
          sap: "MATDOC • MKPF • MSEG • RSEG",
          desc: "Reconciles net goods receipts (movement 101 minus 102/122 reversals) against net invoiced quantities to expose over-billed partial deliveries.",
        },
        {
          icon: FileWarning,
          code: "MCN-001",
          title: "Missing Credit Notes",
          sap: "MATDOC (122/161) • RBKP (KG)",
          desc: "Tracks vendor returns aged past your threshold without an offsetting supplier credit memo so rejected goods never become silent losses.",
        },
        {
          icon: Percent,
          code: "MCD-001",
          title: "Missed Cash Discounts",
          sap: "T052 • REGUP • RBKP",
          desc: "Quantifies forgone early-payment discounts (2/10, 3/14 terms) when invoices are settled at full gross value past the cash discount cutoff.",
        },
        {
          icon: FileBarChart2,
          code: "FX-CONSOL • PDF",
          title: "Executive Recovery & FX Reporting",
          sap: "Audited FX Ledger • Claim Packs",
          desc: "Consolidates multi-currency exposures using audited corporate FX rates and generates board-ready CFO PDFs and supplier recovery dossiers.",
        },
      ],
    },
    workflow: {
      eyebrow: "Zero-IT Deployment Workflow",
      title: "From raw SAP exports to board-ready recovery claims in minutes.",
      steps: [
        {
          num: "01",
          title: "Export from SAP",
          desc: "Export standard CSV or XLSX tables from SAP ECC or S/4HANA — zero production database credentials required.",
        },
        {
          num: "02",
          title: "Smart Auto-Import",
          desc: "Drop all files at once. MoneyLeak Hunter auto-detects each SAP category, maps columns, validates every row, and blocks formula injection.",
        },
        {
          num: "03",
          title: "Run 5 Leakage Engines",
          desc: "Execute deterministic, idempotent scans across tens of thousands of POs, goods receipts, invoices, and payments in seconds.",
        },
        {
          num: "04",
          title: "Validate & Recover Cash",
          desc: "Review row-level SAP evidence, validate exposure in one click, open supplier recovery cases, and export CFO PDF & Excel reports.",
        },
      ],
    },
    sapSection: {
      eyebrow: "Dual-Generation SAP Architecture",
      title: "Built for SAP ECC 6.0 today and SAP S/4HANA tomorrow.",
      sub: "Our canonical financial data model decouples leakage analytics from underlying ERP table structures, supporting hybrid landscapes and S/4HANA migrations seamlessly.",
      eccTitle: "SAP ECC 6.0 Sources",
      s4Title: "SAP S/4HANA Sources",
      eccItems: [
        "FI / AP Ledger: BKPF, BSEG, BSIK, BSAK",
        "Payment Runs: REGUH, REGUP, T052",
        "Purchasing: EKKO, EKPO, EKBE",
        "Materials & Invoices: MKPF, MSEG, RBKP, RSEG",
        "Vendor Master: LFA1, LFB1",
      ],
      s4Items: [
        "Universal Journal: ACDOCA & BKPF",
        "Unified Material Ledger: MATDOC",
        "Business Partner Master: BUT000 & I_Supplier",
        "Purchasing & Invoices: I_PurchaseOrderAPI01, I_SupplierInvoiceAPI01",
        "Custom Z-Tables: Flexible column mapping & saved templates",
      ],
    },
    roles: {
      eyebrow: "Built for Enterprise Finance Teams",
      title: "Purpose-built clarity for every stakeholder in the audit cycle.",
      items: [
        {
          role: "CFO & Finance Directors",
          desc: "Board-ready FX-consolidated visibility into potential, validated, and recovered cash — never confusing unverified alerts with realized money.",
        },
        {
          role: "AP & Procurement Managers",
          desc: "Pinpoint recurring supplier overcharges, broken 3-way matches, and missed early-payment terms before cash leaves the building.",
        },
        {
          role: "Internal Audit & Controllers",
          desc: "100% deterministic, reproducible audit trail linking every finding to exact SAP document numbers, files, rows, and immutable audit logs.",
        },
        {
          role: "IT & SAP Security Teams",
          desc: "Zero live SAP writes, zero production DB connectors, strict multi-tenant isolation, Argon2id auth, 5-role RBAC, and GDPR/SOX retention controls.",
        },
      ],
    },
    security: {
      eyebrow: "Enterprise Security & Governance",
      title: "Engineered to pass corporate IT security and external audit review.",
      items: [
        "Strict Multi-Tenant Isolation on every database query",
        "Argon2id password hashing & 5-role RBAC enforcement",
        "Immutable Audit Log & SIEM JSON/CSV export",
        "Spreadsheet formula injection & MIME validation",
        "Explicit Data Retention & GDPR/SOX purge controls",
        "Enterprise SSO (OIDC / SAML 2.0) configuration ready",
      ],
    },
    finalCta: {
      title: "Ready to uncover what your ERP missed?",
      sub: "Sign in to the live MoneyLeak Hunter platform, drop your SAP CSV/XLSX extracts with Smart Auto-Import, and generate your first CFO Audit Report in minutes.",
      primary: "Open Audit Workspace",
      secondary: "Explore Detection Engines",
    },
    footer: {
      rights: "All rights reserved.",
      disclaimer: "Independent financial intelligence software. Not affiliated with or endorsed by SAP SE.",
    },
  },
  tr: {
    brandSub: "Finansal Kaçak İstihbaratı",
    nav: {
      engines: "Tespit Motorları",
      roi: "Tasarruf Hesaplayıcı",
      workflow: "Nasıl Çalışır",
      sap: "SAP ECC & S/4HANA",
      security: "Güvenlik",
    },
    hero: {
      badge: "SAP ECC ve SAP S/4HANA İçin Bağımsız Finansal Denetim Platformu",
      headline: "ERP'nizin kaçırdığı parayı bulun.",
      sub: "MoneyLeak Hunter; dışa aktarılan SAP satınalma, mal girişi, fatura ve ödeme verilerinizi analiz ederek tedarikçi fazla ödemelerini, çift ödemeleri, fiyat sapmalarını ve eksik alacak dekontlarını satır bazlı denetim kanıtıyla ortaya çıkarır — canlı SAP üretim veritabanınıza tek bir yazma yapmadan.",
      ctaPrimary: "Denetim Panelini Başlat",
      ctaDashboard: "Yönetici Paneline Git",
      ctaSecondary: "Kaçak Potansiyelini Hesapla",
      stat1Label: "Standart SAP Veri Kategorisi",
      stat2Label: "Deterministik Tespit Motoru",
      stat3Label: "Canlı SAP Yazma İşlemi",
      stat4Label: "Finansal Hesaplama Hassasiyeti",
    },
    preview: {
      badge: "ÜRÜN ÖNİZLEMESİ",
      tab1: "Yönetici Özeti",
      tab2: "5 Motor",
      tab3: "SAP Kanıt İzi",
      title: "Finansal Kaçak Kontrol Merkezi",
      status: "SALT OKUNUR SAP MİMARİSİ",
      kpis: [
        { label: "Tespit Edilen Risk", value: "€482.910", tone: "text-white" },
        { label: "Denetim Onaylı", value: "€314.450", tone: "text-emerald-400" },
        { label: "Kritik Bulgu", value: "18", tone: "text-red-400" },
      ],
      sampleFindings: [
        {
          code: "DUP-PAY-002",
          title: "Benzer çift ödeme — Fatura #INV-88412 ve #INV-88412-A",
          sap: "REGUP • BSAK",
          amount: "€48.500,00",
          sev: "KRİTİK",
        },
        {
          code: "PRC-VAR-001",
          title: "Fatura birim fiyatı sözleşmeli PO fiyatından %14,2 yüksek",
          sap: "EKPO • RSEG",
          amount: "€31.240,00",
          sev: "YÜKSEK",
        },
        {
          code: "GRIR-001",
          title: "102 Mal Girişi iptali sonrası fazla faturalanan teslimat",
          sap: "MATDOC • RSEG",
          amount: "€19.800,00",
          sev: "YÜKSEK",
        },
      ],
      evidenceRows: [
        { table: "EKPO", doc: "PO 4500018422 / 00010", detail: "Sözleşme: 250 KG @ €194,00" },
        { table: "MATDOC", doc: "MBLNR 5000088101 (101)", detail: "Net Mal Girişi: 250 KG (0 iptal)" },
        { table: "RSEG", doc: "BELNR 5105600201 / 0001", detail: "Faturalanan: 250 KG @ €221,55 (+%14,2)" },
        { table: "REGUP", doc: "VBLNR 2000091001", detail: "Tam brüt tutar ödendi — fazla ödeme €6.887,50" },
      ],
    },
    pillars: [
      {
        title: "Canlı SAP'ye Sıfır Risk",
        desc: "%100 salt okunur CSV, XLSX ve Drop-Zone aktarımı. Canlı SAP tablolarına asla yazmaz, ABAP kurulumu gerektirmez.",
      },
      {
        title: "DECIMAL(18,4) Hassasiyeti",
        desc: "Kayan nokta (float) hatası olmadan sabit hassasiyetli muhasebe matematiği ve sıkı para birimi izolasyonu.",
      },
      {
        title: "Satır Bazlı Kanıt İzi",
        desc: "Her bulgu doğrudan orijinal SAP belge numarasına, kaynak dosyaya ve satır numarasına bağlanır.",
      },
      {
        title: "CFO PDF & Talep Dosyaları",
        desc: "Tek tıkla Türkçe veya İngilizce yönetim kurulu denetim raporu ve tedarikçi iade talep dosyası oluşturun.",
      },
    ],
    roi: {
      eyebrow: "CFO İş Gerekçesi",
      title: "Yıllık geri kazanılabilir finansal kaçak potansiyelinizi hesaplayın.",
      sub: "Uluslararası üretim ve satınalma denetim araştırmalarına göre yıllık tedarikçi ödemelerinin %0,15 ile %0,45'i çift ödemeler, fiyat farkları, GR/IR uyumsuzlukları ve kaçırılan iskontolar nedeniyle sızmaktadır.",
      spendLabel: "Yıllık Tedarikçi Ödeme (AP) Hacmi",
      conservative: "Muhafazakâr Geri Kazanım (%0,15)",
      expected: "Beklenen Kaçak Potansiyeli (%0,30)",
      highRisk: "Yüksek Karmaşıklık ERP Eşiği (%0,45)",
      note: "Üretim sektörü AP denetim kıyaslamalarına dayalı tahmini aralıktır. Gerçek geri kazanım tutarı kendi SAP kayıtlarınızın analiziyle belirlenir.",
      cta: "Gerçek SAP Verinizle Analiz Edin",
    },
    enginesSection: {
      eyebrow: "Deterministik Finansal İstihbarat",
      title: "Kurumsal finans ve iç denetim için tasarlanmış 5 otomatik tespit motoru.",
      sub: "Kara kutu tahmin yok. Her kural şeffaf, eşik değerleri ayarlanabilir, para birimi izoleli ve SAP ters kayıtları (102/122/KG) dikkate alacak şekilde tasarlanmıştır.",
      engines: [
        {
          icon: Copy,
          code: "DUP-PAY-001 / 002",
          title: "Çift Ödemeler",
          sap: "REGUP • BSAK • RBKP • ACDOCA",
          desc: "Ters kayıtları hariç tutarak birebir ve benzer (OCR karakter kayması, ekli fatura no, FI/MM çift kayıt) mükerrer tedarikçi ödemelerini yakalar.",
        },
        {
          icon: Scale,
          code: "PRC-VAR-001",
          title: "PO – Fatura Fiyat Sapmaları",
          sap: "EKPO • RSEG",
          desc: "Faturalanan birim fiyatın sözleşmeli satınalma siparişi (PO) fiyatını tolerans ve önemlilik eşiğinizin üzerinde aştığı kalemleri tespit eder.",
        },
        {
          icon: GitCompare,
          code: "GRIR-001",
          title: "GR/IR Miktar Uyumsuzluğu",
          sap: "MATDOC • MKPF • MSEG • RSEG",
          desc: "Net mal girişlerini (101 hareketinden 102/122 iptalleri düşülerek) faturalanan miktarla karşılaştırıp fazla faturalanan teslimatları ortaya çıkarır.",
        },
        {
          icon: FileWarning,
          code: "MCN-001",
          title: "Eksik Alacak Dekontları",
          sap: "MATDOC (122/161) • RBKP (KG)",
          desc: "Kalite hatası veya hasar nedeniyle tedarikçiye iade edilen ancak belirlenen gün geçmesine rağmen alacak dekontu (credit memo) kesilmemiş iadeleri izler.",
        },
        {
          icon: Percent,
          code: "MCD-001",
          title: "Kaçırılan Erken Ödeme İskontosu",
          sap: "T052 • REGUP • RBKP",
          desc: "Erken ödeme indirimli (2/10, 3/14) faturaların indirim süresi kaçırılarak tam brüt tutardan ödenmesiyle kaybedilen nakdi hesaplar.",
        },
        {
          icon: FileBarChart2,
          code: "FX-CONSOL • PDF",
          title: "Yönetici Raporlaması ve Kur Konsolidasyonu",
          sap: "Denetlenmiş FX Tablosu • PDF Paketi",
          desc: "Çoklu para birimli riskleri denetlenmiş kurum kurlarıyla konsolide eder; Türkçe/İngilizce CFO PDF ve Excel çalışma kağıtları üretir.",
        },
      ],
    },
    workflow: {
      eyebrow: "Sıfır BT Bağımlılığı",
      title: "Ham SAP çıktılarından yönetim kurulu raporuna dakikalar içinde geçin.",
      steps: [
        {
          num: "01",
          title: "SAP'den Dışa Aktarın",
          desc: "SAP ECC veya S/4HANA'dan standart CSV/XLSX dökümlerinizi alın — canlı veritabanı bağlantısı gerekmez.",
        },
        {
          num: "02",
          title: "Akıllı Çoklu Yükleme",
          desc: "Tüm dosyaları tek seferde seçin. Sistem her SAP kategorisini otomatik algılar, kolonları eşleştirir, doğrular ve güvenli şekilde aktarır.",
        },
        {
          num: "03",
          title: "5 Motoru Çalıştırın",
          desc: "On binlerce sipariş, mal girişi, fatura ve ödeme kaydı üzerinde saniyeler içinde deterministik kaçak taraması yapın.",
        },
        {
          num: "04",
          title: "Doğrulayın ve Geri Kazanın",
          desc: "Satır bazlı SAP kanıtlarını inceleyin, tek tıkla doğrulayın, tedarikçi geri kazanım vakası açın ve CFO PDF raporunu indirin.",
        },
      ],
    },
    sapSection: {
      eyebrow: "Çift Nesil SAP Mimarisi",
      title: "Bugün SAP ECC 6.0, yarın SAP S/4HANA ile tam uyumlu.",
      sub: "Kanonik finansal veri modelimiz kaçak analitiğini ERP tablo yapısından bağımsızlaştırır; hibrit sistemleri ve S/4HANA geçiş süreçlerini kesintisiz destekler.",
      eccTitle: "SAP ECC 6.0 Veri Kaynakları",
      s4Title: "SAP S/4HANA Veri Kaynakları",
      eccItems: [
        "FI / AP Defteri: BKPF, BSEG, BSIK, BSAK",
        "Ödeme Programları: REGUH, REGUP, T052",
        "Satınalma: EKKO, EKPO, EKBE",
        "Malzeme & Fatura: MKPF, MSEG, RBKP, RSEG",
        "Satıcı Ana Verisi: LFA1, LFB1",
      ],
      s4Items: [
        "Evrensel Yevmiye: ACDOCA & BKPF",
        "Birleşik Malzeme Belgesi: MATDOC",
        "İş Ortağı Ana Verisi: BUT000 & I_Supplier",
        "Satınalma & Fatura API/CDS: I_PurchaseOrderAPI01, I_SupplierInvoiceAPI01",
        "Özel Z-Tabloları: Esnek kolon eşleştirme ve kayıtlı şablonlar",
      ],
    },
    roles: {
      eyebrow: "Kurumsal Finans Ekipleri İçin",
      title: "Denetim zincirindeki her rol için net, ölçülebilir değer.",
      items: [
        {
          role: "CFO ve Finans Direktörleri",
          desc: "Potansiyel, doğrulanmış ve gerçekten tahsil edilmiş nakit ayrımını net biçimde sunan kur konsolideli yönetim kurulu görünümü.",
        },
        {
          role: "AP ve Satınalma Yöneticileri",
          desc: "Tekrarlayan tedarikçi fiyat aşımlarını, bozuk 3'lü eşleşmeleri ve kaçırılan iskonto vadelerini nakit çıkmadan önce yakalayın.",
        },
        {
          role: "İç Denetim ve Kontrolörler",
          desc: "Her bulguyu orijinal SAP belge numarası, dosya, satır ve değiştirilemez denetim günlüğüne bağlayan %100 tekrarlanabilir kanıt zinciri.",
        },
        {
          role: "BT ve SAP Güvenlik Ekipleri",
          desc: "Canlı SAP'ye sıfır yazma, çoklu kiracı (multi-tenant) izolasyonu, Argon2id şifreleme, 5 rollü RBAC ve KVKK/GDPR/SOX saklama politikaları.",
        },
      ],
    },
    security: {
      eyebrow: "Kurumsal Güvenlik ve Yönetişim",
      title: "Kurumsal BT güvenlik incelemelerinden ve bağımsız denetimden geçecek şekilde tasarlandı.",
      items: [
        "Her veritabanı sorgusunda katı Multi-Tenant izolasyonu",
        "Argon2id parola şifreleme ve 5 rollü RBAC yetkilendirme",
        "Değiştirilemez Denetim Günlüğü ve SIEM JSON/CSV aktarımı",
        "Excel/CSV formül enjeksiyonu ve MIME güvenlik doğrulaması",
        "Veri saklama politikası ve GDPR/SOX güvenli silme kontrolleri",
        "Kurumsal SSO (OIDC / SAML 2.0) yapılandırmasına hazır altyapı",
      ],
    },
    finalCta: {
      title: "ERP'nizin kaçırdığı parayı bulmaya hazır mısınız?",
      sub: "Canlı MoneyLeak Hunter çalışma alanına giriş yapın, Akıllı Çoklu Yükleme ile SAP CSV/XLSX dosyalarınızı aktarın ve dakikalar içinde ilk CFO Denetim Raporunuzu oluşturun.",
      primary: "Denetim Panelini Aç",
      secondary: "Tespit Motorlarını İncele",
    },
    footer: {
      rights: "Tüm hakları saklıdır.",
      disclaimer: "Bağımsız finansal kaçak tespit platformudur. SAP SE ile bağlantılı değildir veya SAP SE tarafından onaylanmamıştır.",
    },
  },
} as const;

export default function LandingPage() {
  const { session } = useAuth();
  const { locale } = useI18n();
  const c = CONTENT[locale];

  const [previewTab, setPreviewTab] = useState<"overview" | "engines" | "evidence">("overview");
  const [annualSpendM, setAnnualSpendM] = useState<number>(150);

  const fmtEur = (millions: number, pct: number) => {
    const val = Math.round(millions * 1_000_000 * pct);
    return new Intl.NumberFormat(locale === "tr" ? "tr-TR" : "en-US", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col antialiased selection:bg-emerald-100 selection:text-emerald-950">
      {/* Sticky Enterprise Top Navigation */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 group">
            <span className="h-9 w-9 rounded-lg bg-[#071324] text-emerald-400 font-bold text-xs flex items-center justify-center tracking-tight shadow-sm ring-1 ring-slate-900/10">
              ML
            </span>
            <div>
              <div className="text-sm font-bold tracking-tight text-[#071324]">
                MoneyLeak Hunter
              </div>
              <div className="text-[10px] font-medium text-slate-500 leading-none mt-0.5">
                {c.brandSub}
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-xs font-medium text-slate-600">
            <a href="#engines" className="hover:text-[#071324] transition-colors">
              {c.nav.engines}
            </a>
            <a href="#roi" className="hover:text-[#071324] transition-colors">
              {c.nav.roi}
            </a>
            <a href="#workflow" className="hover:text-[#071324] transition-colors">
              {c.nav.workflow}
            </a>
            <a href="#sap" className="hover:text-[#071324] transition-colors">
              {c.nav.sap}
            </a>
            <a href="#security" className="hover:text-[#071324] transition-colors">
              {c.nav.security}
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher />
            {session ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-[#071324] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102542] transition-colors shadow-sm"
              >
                {c.hero.ctaDashboard}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex items-center rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {locale === "tr" ? "Giriş Yap" : "Sign In"}
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#071324] px-4 py-2 text-xs font-semibold text-white hover:bg-[#102542] transition-colors shadow-sm"
                >
                  {c.hero.ctaPrimary}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section — Institutional Deep Navy with Architectural Grid */}
      <section className="relative bg-[#071324] text-white border-b border-slate-800 overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
        <div className="relative max-w-7xl mx-auto px-6 py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1.5 text-[11px] font-semibold text-emerald-300 tracking-wide">
              <ShieldCheck className="h-3.5 w-3.5" />
              {c.hero.badge}
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight mt-6 leading-[1.06] text-white">
              {c.hero.headline}
            </h1>
            <p className="text-[15px] sm:text-base text-slate-300 mt-5 max-w-xl leading-relaxed">
              {c.hero.sub}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={session ? "/dashboard" : "/login"}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-6 py-3.5 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors shadow-sm"
              >
                {session ? c.hero.ctaDashboard : c.hero.ctaPrimary}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#roi"
                className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                <Calculator className="h-4 w-4 text-emerald-400" />
                {c.hero.ctaSecondary}
              </a>
            </div>

            <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-5 pt-8 border-t border-white/10">
              <div>
                <div className="text-2xl font-bold text-white tabular-nums">11</div>
                <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  {c.hero.stat1Label}
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold text-emerald-400 tabular-nums">5</div>
                <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  {c.hero.stat2Label}
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold text-white tabular-nums">0</div>
                <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  {c.hero.stat3Label}
                </div>
              </div>
              <div>
                <div className="text-lg font-bold text-white font-mono mt-1">18,4</div>
                <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  {c.hero.stat4Label}
                </div>
              </div>
            </div>
          </div>

          {/* Right Interactive Product Preview Frame */}
          <div className="lg:col-span-6">
            <div className="rounded-xl border border-white/15 bg-[#0D1E35] shadow-2xl overflow-hidden">
              {/* Window Top Bar */}
              <div className="flex items-center justify-between px-4 py-3 bg-[#091628] border-b border-white/10">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                  <span className="ml-2 text-[11px] font-semibold text-slate-300">
                    {c.preview.title}
                  </span>
                </div>
                <span className="rounded border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  {c.preview.badge}
                </span>
              </div>

              {/* Interactive Tabs */}
              <div className="flex items-center gap-1 px-4 pt-3 border-b border-white/10 text-[11px] font-semibold">
                {[
                  { id: "overview" as const, label: c.preview.tab1 },
                  { id: "engines" as const, label: c.preview.tab2 },
                  { id: "evidence" as const, label: c.preview.tab3 },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewTab(tab.id)}
                    className={`px-3 py-2 border-b-2 transition-colors ${
                      previewTab === tab.id
                        ? "border-emerald-400 text-white"
                        : "border-transparent text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Tab Content */}
              <div className="p-5 space-y-4">
                {previewTab === "overview" && (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      {c.preview.kpis.map((k) => (
                        <div
                          key={k.label}
                          className="rounded-lg bg-[#071324] border border-white/10 p-3"
                        >
                          <div className="text-[10px] text-slate-400">{k.label}</div>
                          <div
                            className={`text-lg font-bold tabular-nums mt-1 ${k.tone}`}
                            translate="no"
                          >
                            {k.value}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2">
                      {c.preview.sampleFindings.map((f) => (
                        <div
                          key={f.code}
                          className="flex items-center justify-between gap-3 rounded-lg bg-[#071324]/80 border border-white/10 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] font-semibold text-emerald-400">
                                {f.code}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                {f.sap}
                              </span>
                            </div>
                            <div className="text-slate-200 font-medium truncate mt-0.5">
                              {f.title}
                            </div>
                          </div>
                          <div className="text-right shrink-0" translate="no">
                            <div className="font-bold text-white tabular-nums">{f.amount}</div>
                            <span className="text-[9px] font-semibold text-amber-300">
                              {f.sev}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {previewTab === "engines" && (
                  <div className="space-y-2">
                    {c.enginesSection.engines.slice(0, 5).map((eng) => (
                      <div
                        key={eng.code}
                        className="flex items-center justify-between rounded-lg bg-[#071324]/80 border border-white/10 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-white">{eng.title}</div>
                          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                            {eng.sap}
                          </div>
                        </div>
                        <span className="rounded bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          ACTIVE
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {previewTab === "evidence" && (
                  <div className="space-y-2">
                    {c.preview.evidenceRows.map((ev) => (
                      <div
                        key={ev.doc}
                        className="flex items-start gap-3 rounded-lg bg-[#071324]/80 border border-white/10 px-3.5 py-2.5 text-xs"
                      >
                        <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 shrink-0">
                          {ev.table}
                        </span>
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-semibold text-white">
                            {ev.doc}
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5">{ev.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[10px] text-slate-400">
                  <span>{c.preview.status}</span>
                  <span className="font-mono text-emerald-400">DECIMAL(18,4) • MULTI-CURRENCY</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Architectural Assurance Pillars */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {c.pillars.map((p) => (
            <div key={p.title} className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#071324]">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                {p.title}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed pl-6">{p.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive CFO Leakage ROI Estimator */}
      <section id="roi" className="py-20 bg-[#F8FAFC] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
                {c.roi.eyebrow}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#071324] tracking-tight mt-2">
                {c.roi.title}
              </h2>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed">{c.roi.sub}</p>
              <div className="mt-6">
                <Link
                  href={session ? "/imports" : "/login"}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#071324] px-5 py-3 text-xs font-semibold text-white hover:bg-[#102542] transition-colors"
                >
                  {c.roi.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>{c.roi.spendLabel}</span>
                    <span className="text-lg font-bold text-[#071324] tabular-nums" translate="no">
                      €{annualSpendM}M
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={1000}
                    step={10}
                    value={annualSpendM}
                    onChange={(e) => setAnnualSpendM(Number(e.target.value))}
                    aria-label={c.roi.spendLabel}
                    className="w-full mt-3 accent-[#071324] cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 font-mono mt-1">
                    <span>€10M</span>
                    <span>€250M</span>
                    <span>€500M</span>
                    <span>€1,000M</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                    <div className="text-[11px] font-medium text-slate-500">
                      {c.roi.conservative}
                    </div>
                    <div
                      className="text-xl font-bold text-slate-900 mt-1.5 tabular-nums"
                      translate="no"
                    >
                      {fmtEur(annualSpendM, 0.0015)}
                    </div>
                  </div>
                  <div className="rounded-lg border-2 border-emerald-600 bg-emerald-50/40 p-4">
                    <div className="text-[11px] font-semibold text-emerald-800">
                      {c.roi.expected}
                    </div>
                    <div
                      className="text-2xl font-bold text-emerald-700 mt-1.5 tabular-nums"
                      translate="no"
                    >
                      {fmtEur(annualSpendM, 0.003)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                    <div className="text-[11px] font-medium text-slate-500">{c.roi.highRisk}</div>
                    <div
                      className="text-xl font-bold text-slate-900 mt-1.5 tabular-nums"
                      translate="no"
                    >
                      {fmtEur(annualSpendM, 0.0045)}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">{c.roi.note}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5 Automated Detection Engines + Executive Reporting */}
      <section id="engines" className="py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              {c.enginesSection.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#071324] tracking-tight mt-2">
              {c.enginesSection.title}
            </h2>
            <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">{c.enginesSection.sub}</p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {c.enginesSection.engines.map((eng) => {
              const Icon = eng.icon;
              return (
                <div
                  key={eng.code}
                  className="rounded-xl border border-slate-200 bg-white p-6 hover:border-slate-300 hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="h-10 w-10 rounded-lg bg-[#071324] text-emerald-400 flex items-center justify-center">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        {eng.code}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#071324] mt-4">{eng.title}</h3>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">{eng.desc}</p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-slate-100 text-[11px] font-mono text-slate-500">
                    {eng.sap}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4-Step Enterprise Workflow */}
      <section id="workflow" className="py-20 bg-[#F8FAFC] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              {c.workflow.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#071324] tracking-tight mt-2">
              {c.workflow.title}
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {c.workflow.steps.map((s) => (
              <div
                key={s.num}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-3"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-emerald-50 border border-emerald-200 font-mono text-xs font-bold text-emerald-800">
                  {s.num}
                </span>
                <h3 className="text-sm font-bold text-[#071324]">{s.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SAP ECC & S/4HANA Compatibility */}
      <section id="sap" className="py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              {c.sapSection.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#071324] tracking-tight mt-2">
              {c.sapSection.title}
            </h2>
            <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">{c.sapSection.sub}</p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-6">
              <div className="flex items-center gap-2.5 mb-4">
                <Database className="h-5 w-5 text-[#071324]" />
                <h3 className="text-base font-bold text-[#071324]">{c.sapSection.eccTitle}</h3>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-700">
                {c.sapSection.eccItems.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/20 p-6">
              <div className="flex items-center gap-2.5 mb-4">
                <Layers className="h-5 w-5 text-emerald-700" />
                <h3 className="text-base font-bold text-[#071324]">{c.sapSection.s4Title}</h3>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-700">
                {c.sapSection.s4Items.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Stakeholders */}
      <section className="py-20 bg-[#F8FAFC] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              {c.roles.eyebrow}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#071324] tracking-tight mt-2">
              {c.roles.title}
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {c.roles.items.map((r) => (
              <div
                key={r.role}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-2"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-[#071324]">
                  <Users className="h-4 w-4 text-emerald-700 shrink-0" />
                  {r.role}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{r.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Enterprise Security & Governance */}
      <section id="security" className="py-20 bg-[#071324] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-400">
              <Lock className="h-3.5 w-3.5" />
              {c.security.eyebrow}
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-2">
              {c.security.title}
            </h2>
          </div>
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {c.security.items.map((item) => (
              <div
                key={item}
                className="flex items-start gap-2.5 rounded-lg border border-white/10 bg-[#0D1E35] p-4 text-xs text-slate-200"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final Executive CTA */}
      <section className="py-20 bg-white">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#071324] tracking-tight">
            {c.finalCta.title}
          </h2>
          <p className="text-sm text-slate-600 mt-3 max-w-2xl mx-auto leading-relaxed">
            {c.finalCta.sub}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={session ? "/dashboard" : "/login"}
              className="inline-flex items-center gap-2 rounded-lg bg-[#071324] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#102542] transition-colors shadow-sm"
            >
              {c.finalCta.primary}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#engines"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {c.finalCta.secondary}
            </a>
          </div>
        </div>
      </section>

      {/* Global Institutional Footer */}
      <footer className="bg-slate-50 border-t border-slate-200 py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <span className="h-7 w-7 rounded bg-[#071324] text-emerald-400 font-bold text-[10px] flex items-center justify-center">
              ML
            </span>
            <span className="font-semibold text-slate-800">MoneyLeak Hunter</span>
            <span>© {new Date().getFullYear()} {c.footer.rights}</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-[11px] text-slate-400">{c.footer.disclaimer}</span>
            <LanguageSwitcher />
          </div>
        </div>
      </footer>
    </div>
  );
}
