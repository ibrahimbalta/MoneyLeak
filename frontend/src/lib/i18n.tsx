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
  },
};

interface I18nContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("mlh_locale");
      if (saved === "tr" || saved === "en") {
        setLocaleState(saved);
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

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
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
