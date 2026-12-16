"use client";

import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, CheckCircle2, FileSearch } from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";

const QUARTERLY_TREND = [
  { period: "Jan", detected: 68400, recovered: 19200 },
  { period: "Feb", detected: 124900, recovered: 54800 },
  { period: "Mar", detected: 198200, recovered: 108500 },
  { period: "Apr", detected: 274600, recovered: 171900 },
  { period: "May", detected: 369100, recovered: 249400 },
  { period: "Jun", detected: 482910, recovered: 342650 },
];

const QUARTERLY_TREND_TR = [
  { period: "Oca", detected: 68400, recovered: 19200 },
  { period: "Şub", detected: 124900, recovered: 54800 },
  { period: "Mar", detected: 198200, recovered: 108500 },
  { period: "Nis", detected: 274600, recovered: 171900 },
  { period: "May", detected: 369100, recovered: 249400 },
  { period: "Haz", detected: 482910, recovered: 342650 },
];

const HERO_CASES = {
  en: [
    {
      id: "DUP-PAY-002",
      tcode: "F110 / REGUP",
      title: "Fuzzy Duplicate Payment — #INV-88412 vs #INV-88412-A",
      vendor: "Krupp Precision Alloys GmbH (LIFNR 00104822)",
      amount: "€48,500",
      status: "VALIDATED",
      trace: "Cleared twice via FI run 2000091001 & 2000091418 within 4 days.",
    },
    {
      id: "PRC-VAR-001",
      tcode: "ME23N / MIRO",
      title: "Unit Price Overcharge +14.2% above PO 4500018422",
      vendor: "Nordic Industrial Bearings AB (LIFNR 00109114)",
      amount: "€31,240",
      status: "RECOVERED",
      trace: "EKPO net rate €194.00/KG vs RSEG invoiced €221.55/KG across 250 KG.",
    },
    {
      id: "GRIR-001",
      tcode: "MIGO 102 / RSEG",
      title: "Unreversed Invoice After Movement 102 GR Cancellation",
      vendor: "RheinMetal Components AG (LIFNR 00102091)",
      amount: "€19,800",
      status: "UNDER REVIEW",
      trace: "MATDOC 5000088190 reversed 90 EA, vendor invoice 5105600412 remained full.",
    },
  ],
  tr: [
    {
      id: "DUP-PAY-002",
      tcode: "F110 / REGUP",
      title: "Benzer Çift Ödeme — #INV-88412 ve #INV-88412-A",
      vendor: "Krupp Precision Alloys GmbH (LIFNR 00104822)",
      amount: "€48.500",
      status: "DOĞRULANDI",
      trace: "4 gün arayla 2000091001 ve 2000091418 FI ödeme koşumlarıyla iki kez ödendi.",
    },
    {
      id: "PRC-VAR-001",
      tcode: "ME23N / MIRO",
      title: "PO 4500018422 Üzerinde +%14,2 Birim Fiyat Aşımı",
      vendor: "Nordic Industrial Bearings AB (LIFNR 00109114)",
      amount: "€31.240",
      status: "TAHSİL EDİLDİ",
      trace: "EKPO sözleşme fiyatı €194,00/KG iken RSEG faturası €221,55/KG (250 KG).",
    },
    {
      id: "GRIR-001",
      tcode: "MIGO 102 / RSEG",
      title: "102 Mal Girişi İptali Sonrası Açık Kalan Fatura",
      vendor: "RheinMetal Components AG (LIFNR 00102091)",
      amount: "€19.800",
      status: "İNCELEMEDE",
      trace: "MATDOC 5000088190 ile 90 adet iptal edildi ancak 5105600412 tam faturalandı.",
    },
  ],
} as const;

export function HeroAuditVisual() {
  const { locale } = useI18n();
  const isTr = locale === "tr";
  const cases = HERO_CASES[locale];
  const [activeIdx, setActiveIdx] = useState(0);
  const trendData = isTr ? QUARTERLY_TREND_TR : QUARTERLY_TREND;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-[0_24px_60px_-15px_rgba(10,18,32,0.18)] overflow-hidden">
      {/* Subtle Top Ledger Bar */}
      <div className="px-5 py-3.5 bg-[#0A1220] text-white flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="text-xs font-semibold tracking-tight">
            {isTr ? "Canlı SAP Kaçak ve Tahsilat İzi" : "SAP Leakage & Recovery Ledger"}
          </span>
          <span className="hidden sm:inline font-mono text-[10px] text-slate-400">
            • CC 1000 / EUR
          </span>
        </div>
        <span className="font-mono text-[10px] text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 px-2 py-0.5 rounded">
          {isTr ? "ÖRNEK GÖRÜNÜM" : "LIVE WORKSPACE PREVIEW"}
        </span>
      </div>

      {/* Top Metrics Strip */}
      <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200 bg-[#FAF9F6]">
        <div className="p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {isTr ? "Tespit Edilen" : "Detected Exposure"}
          </div>
          <div className="text-lg sm:text-xl font-bold text-[#0A1220] tabular-nums mt-0.5" translate="no">
            €482,910
          </div>
        </div>
        <div className="p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {isTr ? "Tahsil Edilen" : "Verified Recovery"}
          </div>
          <div className="text-lg sm:text-xl font-bold text-emerald-700 tabular-nums mt-0.5" translate="no">
            €342,650
          </div>
        </div>
        <div className="p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {isTr ? "Kayıt / Motor" : "Scanned / Engines"}
          </div>
          <div className="text-lg sm:text-xl font-bold text-[#0A1220] tabular-nums mt-0.5">
            25.8K <span className="text-xs font-normal text-slate-500">/ 5</span>
          </div>
        </div>
      </div>

      {/* Real Recharts Area Chart */}
      <div className="px-5 pt-4 pb-2 bg-white">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold text-slate-700">
            {isTr
              ? "Kümülatif Tespit Edilen Risk vs. Tahsil Edilen Nakit (EUR)"
              : "Cumulative Detected Exposure vs. Realized Recovery (EUR)"}
          </span>
          <div className="flex items-center gap-3 text-[10px] font-medium text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#0A1220]" />
              {isTr ? "Tespit" : "Detected"}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-emerald-600" />
              {isTr ? "Tahsilat" : "Recovered"}
            </span>
          </div>
        </div>
        <div className="h-[155px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="mlhNavy" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0A1220" stopOpacity={0.14} />
                  <stop offset="95%" stopColor="#0A1220" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="mlhEmerald" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="period" tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fontSize: 10, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `€${Math.round(v / 1000)}k`}
              />
              <Tooltip
                contentStyle={{
                  fontSize: "11px",
                  borderRadius: "8px",
                  borderColor: "#CBD5E1",
                  boxShadow: "0 8px 20px rgba(10,18,32,0.08)",
                }}
                formatter={(value: any, name: any) => [
                  `€${Number(value).toLocaleString()}`,
                  name === "detected"
                    ? isTr
                      ? "Tespit Edilen"
                      : "Detected"
                    : isTr
                    ? "Tahsil Edilen"
                    : "Recovered",
                ]}
              />
              <Area
                type="monotone"
                dataKey="detected"
                stroke="#0A1220"
                strokeWidth={2}
                fill="url(#mlhNavy)"
              />
              <Area
                type="monotone"
                dataKey="recovered"
                stroke="#059669"
                strokeWidth={2}
                fill="url(#mlhEmerald)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Clickable SAP Audit Rows */}
      <div className="border-t border-slate-200 divide-y divide-slate-100 bg-white">
        {cases.map((item, idx) => {
          const selected = activeIdx === idx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`w-full text-left px-5 py-3 transition-colors ${
                selected ? "bg-[#FAF9F6]" : "hover:bg-slate-50/70"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold text-[#0A1220] bg-slate-200/70 px-1.5 py-0.5 rounded">
                      {item.id}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">{item.tcode}</span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 truncate mt-1">
                    {item.title}
                  </div>
                </div>
                <div className="text-right shrink-0" translate="no">
                  <div className="text-xs font-bold text-[#0A1220] tabular-nums">{item.amount}</div>
                  <div className="text-[9px] font-bold text-emerald-700">{item.status}</div>
                </div>
              </div>
              {selected && (
                <div className="mt-2 pt-2 border-t border-slate-200/80 flex items-start gap-2 text-[11px] text-slate-600">
                  <FileSearch className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-slate-800">{item.vendor}:</strong> {item.trace}
                  </span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function RoiRechartsEstimator({ isLoggedIn }: { isLoggedIn: boolean }) {
  const { locale } = useI18n();
  const isTr = locale === "tr";
  const [annualSpendM, setAnnualSpendM] = useState<number>(250);

  const chartData = useMemo(() => {
    const totalExpected = annualSpendM * 1_000_000 * 0.003; // 0.30% realistic manufacturing benchmark
    const rows = [
      {
        name: isTr ? "Çift Ödemeler" : "Duplicate Pay.",
        sap: "REGUP / BSAK",
        value: Math.round(totalExpected * 0.28),
        color: "#0A1220",
      },
      {
        name: isTr ? "Fiyat Sapması" : "Price Variance",
        sap: "EKPO / RSEG",
        value: Math.round(totalExpected * 0.26),
        color: "#1E3A5F",
      },
      {
        name: isTr ? "Kaçırılan İskonto" : "Missed Disc.",
        sap: "T052 / REGUP",
        value: Math.round(totalExpected * 0.21),
        color: "#059669",
      },
      {
        name: isTr ? "GR/IR Farkı" : "GR/IR Mismatch",
        sap: "MATDOC 101/102",
        value: Math.round(totalExpected * 0.15),
        color: "#D97706",
      },
      {
        name: isTr ? "Eksik Dekont" : "Missing Credits",
        sap: "122/161 -> KG",
        value: Math.round(totalExpected * 0.10),
        color: "#64748B",
      },
    ];
    return rows;
  }, [annualSpendM, isTr]);

  const fmtEur = (val: number) =>
    new Intl.NumberFormat(isTr ? "tr-TR" : "en-US", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(val);

  const conservative = Math.round(annualSpendM * 1_000_000 * 0.0015);
  const expected = Math.round(annualSpendM * 1_000_000 * 0.003);
  const upper = Math.round(annualSpendM * 1_000_000 * 0.0045);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-5 space-y-5">
          <div>
            <div className="flex items-baseline justify-between">
              <label
                htmlFor="ap-spend-slider"
                className="text-xs font-semibold uppercase tracking-wider text-slate-500"
              >
                {isTr ? "Yıllık Tedarikçi Ödeme (AP) Hacmi" : "Annual Accounts Payable Spend"}
              </label>
              <span className="text-2xl font-bold text-[#0A1220] tabular-nums" translate="no">
                €{annualSpendM}M
              </span>
            </div>
            <input
              id="ap-spend-slider"
              type="range"
              min={25}
              max={1000}
              step={25}
              value={annualSpendM}
              onChange={(e) => setAnnualSpendM(Number(e.target.value))}
              className="w-full mt-3 accent-[#0A1220] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1">
              <span>€25M</span>
              <span>€250M</span>
              <span>€500M</span>
              <span>€1B</span>
            </div>
          </div>

          <div className="rounded-lg border-2 border-emerald-600 bg-emerald-50/40 p-4">
            <div className="text-[11px] font-semibold text-emerald-900">
              {isTr
                ? "Tahmini Yıllık Geri Kazanılabilir Kaçak (%0,30)"
                : "Estimated Annual Addressable Leakage (0.30%)"}
            </div>
            <div className="text-3xl font-bold text-emerald-700 tabular-nums mt-1" translate="no">
              {fmtEur(expected)}
            </div>
            <div className="mt-2 pt-2 border-t border-emerald-200/70 flex justify-between text-[11px] text-slate-600">
              <span>
                {isTr ? "Muhafazakâr (%0,15):" : "Conservative (0.15%):"}{" "}
                <strong className="text-slate-900" translate="no">
                  {fmtEur(conservative)}
                </strong>
              </span>
              <span>
                {isTr ? "Üst Bant (%0,45):" : "Upper Band (0.45%):"}{" "}
                <strong className="text-slate-900" translate="no">
                  {fmtEur(upper)}
                </strong>
              </span>
            </div>
          </div>

          <div className="space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                {isTr
                  ? "İlk 90 günde kendini amorti eden salt okunur denetim modeli"
                  : "Read-only audit model engineered to pay back within the first 90 days"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                {isTr
                  ? "Kendi SAP CSV/XLSX verinizle 15 dakikada gerçek tutarı görün"
                  : "Verify your exact figure in 15 minutes with your own SAP CSV/XLSX exports"}
              </span>
            </div>
          </div>

          <Link
            href={isLoggedIn ? "/imports" : "/login"}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A1220] px-5 py-3 text-xs font-semibold text-white hover:bg-[#162338] transition-colors"
          >
            {isTr ? "Kendi SAP Verinizle Test Edin" : "Test With Your SAP Data"}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Live Animated Recharts Breakdown */}
        <div className="lg:col-span-7">
          <div className="text-xs font-semibold text-slate-700 mb-3">
            {isTr
              ? "5 SAP Tespit Motoruna Göre Tahmini Kaçak Dağılımı (EUR)"
              : "Estimated Leakage Breakdown Across 5 SAP Detection Engines (EUR)"}
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 10, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `€${Math.round(v / 1000)}k`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={105}
                  tick={{ fontSize: 11, fill: "#0F172A", fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#F8FAFC" }}
                  contentStyle={{
                    fontSize: "12px",
                    borderRadius: "8px",
                    borderColor: "#CBD5E1",
                  }}
                  formatter={(val: any) => [fmtEur(Number(val)), isTr ? "Tahmini Kaçak" : "Est. Leakage"]}
                />
                <Bar dataKey="value" radius={[0, 5, 5, 0]} barSize={24}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-slate-400 mt-2">
            {isTr
              ? "* Üretim sektörü AP denetim kıyaslamalarına dayalı tahmini dağılım. Gerçek sonuçlar ERP verinizin taranmasıyla oluşur."
              : "* Illustrative distribution based on manufacturing AP audit benchmarks. Actual figures come strictly from scanning your ERP exports."}
          </p>
        </div>
      </div>
    </div>
  );
}
