"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Locale = "en" | "tr";

const DICT: Record<Locale, Record<string, string>> = {
  en: {
    "brand.tagline": "Find the money your ERP missed.",
    "brand.category": "Financial Leakage Intelligence",
    "nav.sign_in": "Sign In",
    "nav.open_workspace": "Open Workspace",
    "nav.launch_workspace": "Launch Audit Workspace",
    "nav.engines": "Detection Engines",
    "nav.workflow": "How It Works",
    "nav.sap": "SAP ECC & S/4HANA",
    "nav.security": "Security & Governance",
    "hero.badge": "Built for Manufacturing CFOs, Controllers & Internal Audit",
    "hero.subtitle":
      "MoneyLeak Hunter is an independent financial leakage detection and recovery platform for companies running SAP ECC and SAP S/4HANA. Analyze exported purchasing, goods receipt, invoice, and payment data to uncover supplier overpayments with audit-ready evidence — without touching your live SAP production database.",
    "hero.cta_primary": "Access Evaluation Workspace",
    "hero.cta_dashboard": "Go to Executive Dashboard",
    "hero.cta_secondary": "Inspect 5 Detection Engines",
    "sidebar.group.intel": "Financial Intelligence",
    "sidebar.group.ops": "Operations & Recovery",
    "sidebar.group.data": "SAP Data Center",
    "sidebar.group.admin": "Administration",
    "sidebar.guide": "Getting Started",
    "sidebar.dashboard": "Dashboard",
    "sidebar.findings": "Financial Findings",
    "sidebar.duplicate_payments": "Duplicate Payments",
    "sidebar.price_variance": "Price Variance",
    "sidebar.gr_ir": "GR/IR Mismatch",
    "sidebar.missing_credits": "Missing Credit Notes",
    "sidebar.missed_discounts": "Missed Cash Discounts",
    "sidebar.suppliers": "Suppliers",
    "sidebar.recovery_cases": "Recovery Cases",
    "sidebar.analysis_runs": "Analysis Runs",
    "sidebar.reports": "Reports",
    "sidebar.imports": "Data Imports",
    "sidebar.import_history": "Import History",
    "sidebar.data_mapping": "Data Mapping",
    "sidebar.org_settings": "Organization Settings",
    "sidebar.company_codes": "Company Codes",
    "sidebar.users": "User Management",
    "sidebar.roles": "Roles & Permissions",
    "sidebar.audit_logs": "Audit Logs",
    "sidebar.system": "System Settings",
    "sidebar.sap_integration": "SAP Integration",
    "header.search_placeholder": "Search findings, vendors, docs…",
    "header.sign_out": "Sign Out",

    // Finding types
    "type.DUPLICATE_PAYMENT": "Duplicate Payments",
    "type.PRICE_VARIANCE": "Price Variance",
    "type.GR_IR_MISMATCH": "GR/IR Mismatch",
    "type.MISSING_CREDIT_NOTE": "Missing Credit Notes",
    "type.MISSED_CASH_DISCOUNT": "Missed Cash Discounts",

    // Finding statuses
    "status.POTENTIAL": "Potential",
    "status.UNDER_REVIEW": "Under Review",
    "status.VALIDATED": "Validated",
    "status.RECOVERY_REQUESTED": "Recovery Requested",
    "status.RECOVERED": "Recovered",
    "status.REJECTED": "Rejected",
    "status.CLOSED": "Closed",

    // Severities
    "severity.CRITICAL": "Critical",
    "severity.HIGH": "High",
    "severity.MEDIUM": "Medium",
    "severity.LOW": "Low",

    // Dashboard
    "dash.title": "Executive Financial Leakage Overview",
    "dash.subtitle": "Database-driven audit metrics strictly scoped by currency. Never aggregates unconverted multi-currency totals.",
    "dash.import_btn": "Import SAP Data",
    "dash.run_analysis_btn": "Run Analysis",
    "dash.demo_reset": "Reset / Reload Demo Data",
    "dash.demo_load": "Load Demo Data",
    "dash.filters_title": "Audit Scope & Filters",
    "dash.scope_all": "Scope: All Data",
    "dash.scope_real": "Real Imported Only",
    "dash.scope_demo": "Demo Data Only",
    "dash.currency": "Currency",
    "dash.all_company_codes": "All Company Codes",
    "dash.all_plants": "All Plants",
    "dash.all_suppliers": "All Suppliers",
    "dash.all_categories": "All Categories",
    "dash.all_statuses": "All Statuses",
    "dash.reset_filters": "Reset Filters",
    "dash.kpi.potential": "Potential Leakage",
    "dash.kpi.validated": "Validated Leakage",
    "dash.kpi.validated_sub": "Audit-confirmed exposure",
    "dash.kpi.recoverable": "Recoverable Amount",
    "dash.kpi.recoverable_sub": "Active claimable value",
    "dash.kpi.recovered": "Recovered Amount",
    "dash.kpi.recovered_sub": "Collected cash / credits",
    "dash.kpi.open": "Open Findings",
    "dash.kpi.critical": "Critical Findings",
    "dash.kpi.critical_sub": "Immediate AP attention",
    "dash.trends_title": "Monthly Leakage & Recovery Trend",
    "dash.trends_sub": "Detected potential exposure vs. realized recoveries",
    "dash.categories_title": "Financial Finding Categories",
    "dash.categories_sub": "Breakdown by leakage typology",
    "dash.view_all": "View All",
    "dash.top_findings_title": "Top Highest-Value Findings",
    "dash.top_findings_sub": "Priority financial exposures sorted by impact",
    "dash.latest_import": "Latest SAP Import",
    "dash.latest_run": "Latest Analysis Run",
    "dash.supplier_overview": "Supplier Risk Overview",
    "dash.recent_activity": "Recent Audit Activity",

    // Findings
    "findings.title": "Financial Findings Register",
    "findings.subtitle": "Audit-traceable financial leakage findings linked to SAP source records and recovery workflows.",
    "findings.search_placeholder": "Filter by code, title, or supplier…",
    "findings.all_statuses": "All Statuses",
    "findings.all_severities": "All Severities",
    "findings.all_currencies": "All Currencies",
    "findings.export_csv": "Export Excel CSV",
    "findings.run_engine": "Run Engine",
    "findings.col.id": "Finding ID",
    "findings.col.summary": "Summary & Supplier",
    "findings.col.severity": "Severity",
    "findings.col.status": "Status",
    "findings.col.potential": "Potential",
    "findings.col.recovered": "Recovered",
    "findings.col.detected": "Detected",
    "findings.evidence": "Evidence",
    "findings.quick_validate": "Validate",
    "findings.summary_count": "Matching Findings",
    "findings.summary_potential": "Filtered Potential Exposure",
    "findings.summary_validated": "Filtered Validated",
    "findings.summary_recovered": "Filtered Recovered",

    // Analysis Runs
    "runs.title": "Analysis Runs & Detection Engines",
    "runs.subtitle": "Execute deterministic, currency-isolated financial leakage detection across imported SAP records.",
    "runs.configure_rules": "Configure Rule Thresholds",
    "runs.refresh": "Refresh",
    "runs.launch_title": "Execute Automated Leakage Detection",
    "runs.run_name": "Audit Run Name",
    "runs.data_scope": "Data Scope",
    "runs.company_code": "Company Code (Optional)",
    "runs.all_companies": "All Company Codes",
    "runs.select_engines": "Active Detection Engines",
    "runs.start_btn": "Run Selected Engines",
    "runs.running_btn": "Scanning SAP Records…",
    "runs.history_title": "Analysis Run History",
    "runs.col.code": "Run Code",
    "runs.col.scope": "Name & Scope",
    "runs.col.status": "Status",
    "runs.col.scanned": "Records Scanned",
    "runs.col.generated": "New Findings",
    "runs.col.completed": "Completed",

    // Imports
    "imports.title": "SAP Data Import Center",
    "imports.subtitle": "Secure, read-only CSV & XLSX ingestion pipeline with automatic category detection, column mapping, and row-level provenance.",
    "imports.history": "Import History",
    "imports.mappings": "Saved Mappings",
    "imports.smart_title": "Smart Auto-Import (Multi-File) — Zero Manual Mapping",
    "imports.smart_sub": "Select 1 or multiple CSV/XLSX files at once. MoneyLeak Hunter automatically detects each SAP category, maps columns, validates, and imports all valid rows.",
    "imports.smart_drop": "Select CSV, TSV, XLSX, Parquet, JSON/JSONL, or XES (.xes/.xes.gz) files — auto-detected & imported",
    "imports.smart_selected": "file(s) selected — click to change",
    "imports.smart_btn": "Auto-Detect & Import All",
    "imports.smart_running": "Importing…",
    "imports.smart_run_analysis": "Run Leakage Analysis",
    "imports.col.file": "File",
    "imports.col.category": "Detected Category",
    "imports.col.rows": "Imported / Total",
    "imports.col.status": "Status",

    // Reports
    "reports.title": "Executive & Audit Reports",
    "reports.subtitle": "FX-consolidated CFO board reporting, downloadable PDF audit packs, and Excel-ready CSV ledgers.",
    "reports.consolidate_in": "Consolidate in",
    "reports.pdf_title": "CFO Executive Audit Report (PDF)",
    "reports.pdf_desc": "Board-ready executive summary with KPIs, 5-engine leakage breakdown, top risky suppliers, top findings, and FX methodology.",
    "reports.download_pdf_tr": "Download Turkish PDF",
    "reports.download_pdf_en": "Download English PDF",
    "reports.csv_title": "Audited Findings Register (Excel CSV)",
    "reports.csv_desc": "Complete UTF-8 Excel-compatible ledger of all financial findings, statuses, confidence scores, and SAP document references.",
    "reports.download_csv": "Download Excel CSV",
    "reports.fx_title": "Audited Exchange Rates (FX)",
    "reports.fx_sub": "Explicitly audited FX rates used solely for consolidated executive board reporting.",
  },
  tr: {
    "brand.tagline": "ERP'nizin kaçırdığı parayı bulun.",
    "brand.category": "Finansal Kaçak İstihbaratı",
    "nav.sign_in": "Giriş Yap",
    "nav.open_workspace": "Çalışma Alanını Aç",
    "nav.launch_workspace": "Denetim Panelini Başlat",
    "nav.engines": "Tespit Motorları",
    "nav.workflow": "Nasıl Çalışır",
    "nav.sap": "SAP ECC & S/4HANA",
    "nav.security": "Güvenlik & Yönetişim",
    "hero.badge": "Üretim CFO'ları, Finans Direktörleri ve İç Denetim Ekipleri İçin",
    "hero.subtitle":
      "MoneyLeak Hunter, SAP ECC ve SAP S/4HANA kullanan şirketler için bağımsız bir finansal kaçak tespit ve geri kazanım platformudur. Canlı SAP üretim veritabanınıza dokunmadan dışa aktarılan satınalma, mal girişi, fatura ve ödeme verilerini analiz ederek kanıta dayalı tedarikçi fazla ödemelerini ortaya çıkarır.",
    "hero.cta_primary": "Değerlendirme Paneline Gir",
    "hero.cta_dashboard": "Yönetici Paneline Git",
    "hero.cta_secondary": "5 Tespit Motorunu İncele",
    "sidebar.group.intel": "Finansal İstihbarat",
    "sidebar.group.ops": "Operasyon & Geri Kazanım",
    "sidebar.group.data": "SAP Veri Merkezi",
    "sidebar.group.admin": "Yönetim",
    "sidebar.guide": "Başlangıç Rehberi",
    "sidebar.dashboard": "Yönetici Özeti",
    "sidebar.findings": "Finansal Bulgular",
    "sidebar.duplicate_payments": "Çift Ödemeler",
    "sidebar.price_variance": "Fiyat Sapmaları",
    "sidebar.gr_ir": "GR/IR Uyumsuzluğu",
    "sidebar.missing_credits": "Eksik Alacak Dekontları",
    "sidebar.missed_discounts": "Kaçırılan İskontolar",
    "sidebar.suppliers": "Tedarikçiler",
    "sidebar.recovery_cases": "Geri Kazanım Vakaları",
    "sidebar.analysis_runs": "Analiz Çalıştırmaları",
    "sidebar.reports": "Raporlar & PDF",
    "sidebar.imports": "Veri Yükleme",
    "sidebar.import_history": "Yükleme Geçmişi",
    "sidebar.data_mapping": "Kolon Eşleştirme",
    "sidebar.org_settings": "Kurum Ayarları",
    "sidebar.company_codes": "Şirket Kodları",
    "sidebar.users": "Kullanıcı Yönetimi",
    "sidebar.roles": "Roller & Yetkiler",
    "sidebar.audit_logs": "Denetim Kayıtları",
    "sidebar.system": "Sistem & Kurallar",
    "sidebar.sap_integration": "SAP Entegrasyonu",
    "header.search_placeholder": "Bulgu, tedarikçi, belge ara…",
    "header.sign_out": "Çıkış Yap",

    // Finding types
    "type.DUPLICATE_PAYMENT": "Çift Ödemeler",
    "type.PRICE_VARIANCE": "Fiyat Sapmaları",
    "type.GR_IR_MISMATCH": "GR/IR Uyumsuzluğu",
    "type.MISSING_CREDIT_NOTE": "Eksik Alacak Dekontları",
    "type.MISSED_CASH_DISCOUNT": "Kaçırılan Erken Ödeme İskontosu",

    // Finding statuses
    "status.POTENTIAL": "Potansiyel",
    "status.UNDER_REVIEW": "İncelemede",
    "status.VALIDATED": "Doğrulandı",
    "status.RECOVERY_REQUESTED": "Tahsilat Talep Edildi",
    "status.RECOVERED": "Tahsil Edildi",
    "status.REJECTED": "Reddedildi",
    "status.CLOSED": "Kapatıldı",

    // Severities
    "severity.CRITICAL": "Kritik",
    "severity.HIGH": "Yüksek",
    "severity.MEDIUM": "Orta",
    "severity.LOW": "Düşük",

    // Dashboard
    "dash.title": "Yönetici Finansal Kaçak Özeti",
    "dash.subtitle": "Veritabanı tabanlı, para birimi izoleli canlı denetim metrikleri. Kur çevirisi yapılmadan farklı para birimleri asla toplanmaz.",
    "dash.import_btn": "SAP Verisi Yükle",
    "dash.run_analysis_btn": "Analiz Başlat",
    "dash.demo_reset": "Demo Verisini Sıfırla / Yükle",
    "dash.demo_load": "Demo Verisi Yükle",
    "dash.filters_title": "Denetim Kapsamı ve Filtreler",
    "dash.scope_all": "Kapsam: Tüm Veriler",
    "dash.scope_real": "Yalnızca Gerçek Veriler",
    "dash.scope_demo": "Yalnızca Demo Verisi",
    "dash.currency": "Para Birimi",
    "dash.all_company_codes": "Tüm Şirket Kodları",
    "dash.all_plants": "Tüm Tesisler (Plant)",
    "dash.all_suppliers": "Tüm Tedarikçiler",
    "dash.all_categories": "Tüm Kategoriler",
    "dash.all_statuses": "Tüm Durumlar",
    "dash.reset_filters": "Filtreleri Sıfırla",
    "dash.kpi.potential": "Potansiyel Kaçak",
    "dash.kpi.validated": "Doğrulanmış Kaçak",
    "dash.kpi.validated_sub": "Denetim tarafından onaylanan",
    "dash.kpi.recoverable": "Geri Kazanılabilir Tutar",
    "dash.kpi.recoverable_sub": "Aktif talep edilebilir değer",
    "dash.kpi.recovered": "Tahsil Edilen Tutar",
    "dash.kpi.recovered_sub": "Geri alınan nakit / alacak",
    "dash.kpi.open": "Açık Bulgular",
    "dash.kpi.critical": "Kritik Bulgular",
    "dash.kpi.critical_sub": "Acil AP aksiyonu gerekli",
    "dash.trends_title": "Aylık Kaçak ve Geri Kazanım Trendi",
    "dash.trends_sub": "Tespit edilen potansiyel risk ve tahsil edilen tutarlar",
    "dash.categories_title": "Finansal Kaçak Kategorileri",
    "dash.categories_sub": "Kaçak tipine göre tutar dağılımı",
    "dash.view_all": "Tümünü Gör",
    "dash.top_findings_title": "En Yüksek Tutarlı Bulgular",
    "dash.top_findings_sub": "Finansal etkiye göre öncelikli ilk 5 kaçak",
    "dash.latest_import": "Son SAP Veri Yüklemesi",
    "dash.latest_run": "Son Analiz Çalıştırması",
    "dash.supplier_overview": "Tedarikçi Risk Özeti",
    "dash.recent_activity": "Son Denetim Hareketleri",

    // Findings
    "findings.title": "Finansal Bulgular Kaydı",
    "findings.subtitle": "SAP kaynak belgelerine ve geri kazanım iş akışlarına bağlı, denetlenebilir finansal kaçak bulguları.",
    "findings.search_placeholder": "Bulgu kodu, başlık veya tedarikçi ara…",
    "findings.all_statuses": "Tüm Durumlar",
    "findings.all_severities": "Tüm Önem Dereceleri",
    "findings.all_currencies": "Tüm Para Birimleri",
    "findings.export_csv": "Excel CSV İndir",
    "findings.run_engine": "Motoru Çalıştır",
    "findings.col.id": "Bulgu Kodu",
    "findings.col.summary": "Özet ve Tedarikçi",
    "findings.col.severity": "Önem",
    "findings.col.status": "Durum",
    "findings.col.potential": "Potansiyel Tutar",
    "findings.col.recovered": "Tahsil Edilen",
    "findings.col.detected": "Tespit Tarihi",
    "findings.evidence": "Kanıt",
    "findings.quick_validate": "Doğrula",
    "findings.summary_count": "Eşleşen Bulgu",
    "findings.summary_potential": "Filtrelenen Potansiyel Kaçak",
    "findings.summary_validated": "Doğrulanmış Tutar",
    "findings.summary_recovered": "Tahsil Edilen Tutar",

    // Analysis Runs
    "runs.title": "Analiz Çalıştırmaları ve Tespit Motorları",
    "runs.subtitle": "Yüklenen SAP verileri üzerinde para birimi izoleli, deterministik 5 finansal kaçak motorunu çalıştırın.",
    "runs.configure_rules": "Kural Eşikleri",
    "runs.refresh": "Yenile",
    "runs.launch_title": "Otomatik Kaçak Tespitini Başlat",
    "runs.run_name": "Denetim Çalıştırma Adı",
    "runs.data_scope": "Veri Kapsamı",
    "runs.company_code": "Şirket Kodu (İsteğe Bağlı)",
    "runs.all_companies": "Tüm Şirket Kodları",
    "runs.select_engines": "Aktif Tespit Motorları",
    "runs.start_btn": "Seçili Motorları Çalıştır",
    "runs.running_btn": "SAP Kayıtları Taranıyor…",
    "runs.history_title": "Analiz Çalıştırma Geçmişi",
    "runs.col.code": "Çalıştırma Kodu",
    "runs.col.scope": "Ad ve Kapsam",
    "runs.col.status": "Durum",
    "runs.col.scanned": "Taranan Kayıt",
    "runs.col.generated": "Yeni Bulgu",
    "runs.col.completed": "Tamamlanma",

    // Imports
    "imports.title": "SAP Veri İçe Aktarma Merkezi",
    "imports.subtitle": "Otomatik kategori algılama, kolon eşleştirme ve satır bazlı kaynak izleme özellikli güvenli, salt okunur CSV/XLSX veri hattı.",
    "imports.history": "Yükleme Geçmişi",
    "imports.mappings": "Kayıtlı Eşleştirmeler",
    "imports.smart_title": "Akıllı Otomatik Yükleme (Çoklu Dosya) — Sıfır Manuel Eşleştirme",
    "imports.smart_sub": "1 veya tüm SAP CSV/XLSX dosyalarını aynı anda seçin. Sistem her dosyanın kategorisini otomatik algılar, sütunları eşleştirir, doğrular ve veritabanına aktarır.",
    "imports.smart_drop": "CSV, TSV, XLSX, Parquet, JSON/JSONL veya XES (.xes/.xes.gz) dosyalarını seçin — otomatik algılanıp aktarılır",
    "imports.smart_selected": "dosya seçildi — değiştirmek için tıklayın",
    "imports.smart_btn": "Tümünü Algıla ve Aktar",
    "imports.smart_running": "Aktarılıyor…",
    "imports.smart_run_analysis": "Kaçak Analizini Başlat",
    "imports.col.file": "Dosya",
    "imports.col.category": "Algılanan Kategori",
    "imports.col.rows": "Aktarılan / Toplam",
    "imports.col.status": "Durum",

    // Reports
    "reports.title": "Yönetici ve Denetim Raporları",
    "reports.subtitle": "Denetlenmiş kur çevirili CFO yönetim kurulu özetleri, indirilebilir PDF denetim paketleri ve Excel uyumlu CSV kayıtları.",
    "reports.consolidate_in": "Konsolidasyon Para Birimi",
    "reports.pdf_title": "CFO Yönetici Denetim Raporu (PDF)",
    "reports.pdf_desc": "Yönetim kurulu sunumuna hazır: KPI özetleri, 5 motor bazlı kaçak dağılımı, en riskli tedarikçiler, en büyük bulgular ve FX kur metodolojisi.",
    "reports.download_pdf_tr": "Türkçe PDF İndir",
    "reports.download_pdf_en": "İngilizce PDF İndir",
    "reports.csv_title": "Denetlenebilir Bulgu Kaydı (Excel CSV)",
    "reports.csv_desc": "Türkçe karakter uyumlu (UTF-8 BOM), Excel'de doğrudan açılabilen eksiksiz bulgu, tutar, durum ve SAP belge referans listesi.",
    "reports.download_csv": "Excel CSV İndir",
    "reports.fx_title": "Denetlenmiş Döviz Kurları (FX)",
    "reports.fx_sub": "Yalnızca konsolide yönetim kurulu raporlaması için kullanılan denetlenebilir kurlar.",
  },
};

interface I18nContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: (key: string) => string;
  tFindingType: (code: string) => string;
  tStatus: (code: string) => string;
  tSeverity: (code: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("tr");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("mlh_locale");
      if (saved === "tr" || saved === "en") {
        setLocaleState(saved);
      } else if (typeof navigator !== "undefined" && !navigator.language.toLowerCase().startsWith("tr")) {
        setLocaleState("en");
      }
    } catch {
      // ignore
    }
  }, []);

  const setLocale = useCallback((loc: Locale) => {
    setLocaleState(loc);
    try {
      window.localStorage.setItem("mlh_locale", loc);
    } catch {
      // ignore
    }
  }, []);

  const t = useCallback(
    (key: string) => DICT[locale][key] || DICT.en[key] || key,
    [locale]
  );

  const tFindingType = useCallback(
    (code: string) => DICT[locale][`type.${code}`] || DICT.en[`type.${code}`] || code,
    [locale]
  );

  const tStatus = useCallback(
    (code: string) => DICT[locale][`status.${code}`] || DICT.en[`status.${code}`] || code,
    [locale]
  );

  const tSeverity = useCallback(
    (code: string) => DICT[locale][`severity.${code}`] || DICT.en[`severity.${code}`] || code,
    [locale]
  );

  return (
    <I18nContext.Provider value={{ locale, setLocale, t, tFindingType, tStatus, tSeverity }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}

export function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { locale, setLocale } = useI18n();
  return (
    <div
      className={`inline-flex items-center rounded-md border p-0.5 text-[11px] font-semibold ${
        dark
          ? "border-white/20 bg-white/5 text-slate-300"
          : "border-slate-200 bg-slate-100 text-slate-600"
      }`}
      role="group"
      aria-label="Language selector"
    >
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={`px-2 py-0.5 rounded transition-colors ${
          locale === "en"
            ? dark
              ? "bg-white text-[#0B192C]"
              : "bg-white text-slate-900 shadow-sm"
            : ""
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLocale("tr")}
        className={`px-2 py-0.5 rounded transition-colors ${
          locale === "tr"
            ? dark
              ? "bg-white text-[#0B192C]"
              : "bg-white text-slate-900 shadow-sm"
            : ""
        }`}
      >
        TR
      </button>
    </div>
  );
}
