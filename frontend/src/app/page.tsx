"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Database,
  FileBarChart2,
  FileSpreadsheet,
  FileWarning,
  GitCompare,
  Lock,
  Percent,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { LanguageSwitcher, useI18n } from "@/lib/i18n";

const ENGINES = [
  {
    icon: Copy,
    code: "DUP-PAY-001 / 002",
    title: "Duplicate Payments",
    sap: "REGUP • BSAK • RBKP • ACDOCA",
    description:
      "Detects exact and fuzzy duplicate vendor disbursements (OCR digit swaps, suffix edits, cross-module FI/MM postings) while excluding reversed documents.",
  },
  {
    icon: Scale,
    code: "PRC-VAR-001",
    title: "PO vs. Invoice Price Variance",
    sap: "EKPO • RSEG",
    description:
      "Flags invoiced unit prices exceeding contracted purchase order rates beyond configurable tolerance percentages and materiality thresholds.",
  },
  {
    icon: GitCompare,
    code: "GRIR-001",
    title: "GR/IR Quantity Mismatch",
    sap: "MATDOC • MKPF • MSEG • RSEG",
    description:
      "Reconciles net goods receipts (movement 101 minus 102/122 reversals) against net invoiced quantities to expose over-billed partial deliveries.",
  },
  {
    icon: FileWarning,
    code: "MCN-001",
    title: "Missing Credit Notes",
    sap: "MATDOC (122/161) • RBKP (KG)",
    description:
      "Tracks quality-defect and transit-damage returns to vendors aged past your threshold without an offsetting supplier credit memo.",
  },
  {
    icon: Percent,
    code: "MCD-001",
    title: "Missed Cash Discounts",
    sap: "T052 • REGUP • RBKP",
    description:
      "Quantifies forgone early-payment discounts (2/10, 3/14 terms) when invoices are settled at full gross value past the discount cutoff.",
  },
];

export default function LandingPage() {
  const { session } = useAuth();
  const { t } = useI18n();

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded bg-[#0B192C] text-emerald-400 font-bold text-xs flex items-center justify-center tracking-tight">
              ML
            </span>
            <div>
              <div className="text-sm font-bold tracking-tight text-[#0B192C]">
                MoneyLeak Hunter
              </div>
              <div className="text-[10px] text-slate-500 leading-none">
                Financial Leakage Intelligence
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-slate-600">
            <a href="#engines" className="hover:text-[#0B192C] transition-colors">
              Detection Engines
            </a>
            <a href="#workflow" className="hover:text-[#0B192C] transition-colors">
              How It Works
            </a>
            <a href="#sap" className="hover:text-[#0B192C] transition-colors">
              SAP ECC & S/4HANA
            </a>
            <a href="#security" className="hover:text-[#0B192C] transition-colors">
              Security & Governance
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher />
            {session ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-md bg-[#0B192C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132947] transition-colors"
              >
                {t("nav.open_workspace")}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex items-center rounded-md border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {t("nav.sign_in")}
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0B192C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132947] transition-colors"
                >
                  {t("nav.launch_workspace")}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-[#0B192C] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              {t("hero.badge")}
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mt-5 leading-[1.1]">
              {t("brand.tagline")}
            </h1>
            <p className="text-base text-slate-300 mt-5 max-w-2xl leading-relaxed">
              {t("hero.subtitle")}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={session ? "/dashboard" : "/login"}
                className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors shadow-sm"
              >
                {session ? t("hero.cta_dashboard") : t("hero.cta_primary")}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#engines"
                className="inline-flex items-center gap-2 rounded-md border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                {t("hero.cta_secondary")}
              </a>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 pt-8 border-t border-white/10 max-w-xl">
              <div>
                <div className="text-xl font-bold text-white tabular-nums">11</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Canonical SAP Data Categories
                </div>
              </div>
              <div>
                <div className="text-xl font-bold text-emerald-400 tabular-nums">5</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Automated Leakage Engines
                </div>
              </div>
              <div>
                <div className="text-xl font-bold text-white tabular-nums">0</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Live SAP Production Writes
                </div>
              </div>
            </div>
          </div>

          {/* Right Institutional Architecture Card */}
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-white/15 bg-[#10233D] p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Financial Audit Control Plane
                </span>
                <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  READ-ONLY SAP MODEL
                </span>
              </div>

              <div className="space-y-3 text-xs">
                {[
                  {
                    label: "Fixed-Precision Monetary Engine",
                    detail: "DECIMAL(18, 4) everywhere — zero floating-point drift",
                  },
                  {
                    label: "Strict Multi-Currency Isolation",
                    detail: "Audited FX rate tables for board-level consolidation",
                  },
                  {
                    label: "Row-Level Source Provenance",
                    detail: "Every finding traces back to exact SAP doc, file & row",
                  },
                  {
                    label: "CFO Audit PDF & Claim Packs",
                    detail: "One-click executive summaries & supplier recovery dossiers",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-start gap-2.5 rounded-lg bg-[#0B192C]/70 border border-white/10 p-3"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-white">{item.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{item.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5 Automated Detection Engines */}
      <section id="engines" className="py-20 bg-[#F5F7FA] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              Deterministic Financial Intelligence
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-2">
              Five automated leakage detection engines built for manufacturing AP.
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              Every rule accounts for SAP reversals, credit memo offsets, currency boundaries, and configurable materiality thresholds.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {ENGINES.map((eng) => {
              const Icon = eng.icon;
              return (
                <div
                  key={eng.code}
                  className="rounded-lg border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="h-9 w-9 rounded-md bg-[#0B192C] text-emerald-400 flex items-center justify-center">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="font-mono text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        {eng.code}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-4">{eng.title}</h3>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      {eng.description}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 font-mono text-[10px] text-slate-500">
                    SAP Sources: {eng.sap}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3-Step Workflow */}
      <section id="workflow" className="py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
              Zero-Disruption Deployment
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-2">
              From SAP export to supplier recovery in three auditable steps.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: "01",
                icon: FileSpreadsheet,
                title: "Import SAP CSV / XLSX Extracts",
                desc: "Upload extracts across 11 canonical categories. Auto-map ECC/S4HANA columns, inspect row-level validation diagnostics, and confirm with full SHA-256 duplicate protection.",
              },
              {
                step: "02",
                icon: Database,
                title: "Run Deterministic Detection Engines",
                desc: "Execute targeted or full-scope leakage scans with custom organization tolerance thresholds. Idempotent fingerprinting guarantees zero duplicate findings on re-runs.",
              },
              {
                step: "03",
                icon: FileBarChart2,
                title: "Export CFO Audit & Claim Dossiers",
                desc: "Consolidate multi-currency exposure using audited treasury FX rates, generate board-ready PDF summaries, and issue evidence-backed supplier recovery claim packs.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-emerald-700">
                      STEP {item.step}
                    </span>
                    <Icon className="h-4 w-4 text-slate-500" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-3">{item.title}</h3>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SAP Compatibility & Security */}
      <section id="sap" className="py-20 bg-[#F5F7FA] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="rounded-xl border border-slate-200 bg-white p-8">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
              Canonical Source Adapter Layer
            </p>
            <h3 className="text-xl font-bold text-slate-900 mt-2">
              Native SAP ECC 6.0 & SAP S/4HANA Compatibility
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Our canonical financial model is completely decoupled from underlying SAP table layouts, supporting hybrid landscapes, custom Z-fields, and migration transitions seamlessly.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-4 text-xs">
              <div className="rounded-md bg-slate-50 border border-slate-200 p-3.5">
                <div className="font-bold text-slate-900">SAP ECC 6.0</div>
                <div className="font-mono text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                  BKPF, BSEG, BSIK, BSAK, EKKO, EKPO, EKBE, RBKP, RSEG, MKPF, MSEG, LFA1, LFB1, REGUH, REGUP, T052
                </div>
              </div>
              <div className="rounded-md bg-slate-50 border border-slate-200 p-3.5">
                <div className="font-bold text-slate-900">SAP S/4HANA</div>
                <div className="font-mono text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                  ACDOCA, MATDOC, BUT000, RBKP, RSEG, EKKO, EKPO, I_JournalEntryItem, I_SupplierInvoiceAPI01
                </div>
              </div>
            </div>
          </div>

          <div id="security" className="rounded-xl border border-slate-200 bg-white p-8">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              Enterprise Security & Governance
            </p>
            <h3 className="text-xl font-bold text-slate-900 mt-2">
              Engineered for Internal Audit & IT Security Approval
            </h3>
            <div className="mt-5 space-y-3 text-xs text-slate-700">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Strict Multi-Tenant Isolation:</strong> Backend-enforced organization boundaries on every API endpoint and database query.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Lock className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Argon2id & 5-Role RBAC:</strong> Granular permissions for Org Admin, Finance Manager, AP Analyst, Internal Auditor, and Read-only Viewer.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Formula & Macro Blocking:</strong> Uploaded spreadsheets are parsed safely without executing formulas, macros, or embedded scripts.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0B192C] text-slate-400 py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div>
            <span className="font-bold text-white">MoneyLeak Hunter</span> — Find the money your ERP missed.
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-white transition-colors">
              Sign In
            </Link>
            <Link href="/dashboard" className="hover:text-white transition-colors">
              Executive Dashboard
            </Link>
            <Link href="/imports" className="hover:text-white transition-colors">
              SAP Data Import Center
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
