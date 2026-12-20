"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertOctagon,
  Bell,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Copy,
  Database,
  FileBarChart2,
  FileSpreadsheet,
  FileWarning,
  GitCompare,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Percent,
  PlugZap,
  Scale,
  ScrollText,
  Search,
  Settings,
  Shield,
  Sliders,
  Upload,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { LanguageSwitcher, useI18n } from "@/lib/i18n";
import { DemoBadge } from "@/components/ui/primitives";

interface NavItem {
  labelKey: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  titleKey: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    titleKey: "sidebar.group.intel",
    items: [
      { labelKey: "sidebar.guide", href: "/guide", icon: Compass },
      { labelKey: "sidebar.dashboard", href: "/dashboard", icon: LayoutDashboard },
      { labelKey: "sidebar.findings", href: "/findings", icon: AlertOctagon },
      { labelKey: "sidebar.duplicate_payments", href: "/findings/duplicate-payments", icon: Copy },
      { labelKey: "sidebar.price_variance", href: "/findings/price-variance", icon: Scale },
      { labelKey: "sidebar.gr_ir", href: "/findings/gr-ir-mismatch", icon: GitCompare },
      { labelKey: "sidebar.missing_credits", href: "/findings/missing-credit-notes", icon: FileWarning },
      { labelKey: "sidebar.missed_discounts", href: "/findings/missed-cash-discounts", icon: Percent },
    ],
  },
  {
    titleKey: "sidebar.group.ops",
    items: [
      { labelKey: "sidebar.suppliers", href: "/suppliers", icon: Building2 },
      { labelKey: "sidebar.recovery_cases", href: "/recovery-cases", icon: Briefcase },
      { labelKey: "sidebar.analysis_runs", href: "/analysis-runs", icon: Activity },
      { labelKey: "sidebar.reports", href: "/reports", icon: FileBarChart2 },
    ],
  },
  {
    titleKey: "sidebar.group.data",
    items: [
      { labelKey: "sidebar.imports", href: "/imports", icon: Upload },
      { labelKey: "sidebar.import_history", href: "/imports/history", icon: History },
      { labelKey: "sidebar.data_mapping", href: "/imports/mapping", icon: FileSpreadsheet },
    ],
  },
  {
    titleKey: "sidebar.group.admin",
    items: [
      { labelKey: "sidebar.org_settings", href: "/admin/organization", icon: Settings },
      { labelKey: "sidebar.company_codes", href: "/admin/company-codes", icon: Database },
      { labelKey: "sidebar.users", href: "/admin/users", icon: Users },
      { labelKey: "sidebar.roles", href: "/admin/roles", icon: Shield },
      { labelKey: "sidebar.audit_logs", href: "/admin/audit-logs", icon: ScrollText },
      { labelKey: "sidebar.system", href: "/admin/system", icon: Sliders },
      { labelKey: "sidebar.sap_integration", href: "/admin/sap-integration", icon: PlugZap },
    ],
  },
];

const ROUTE_TITLE_KEYS: Record<string, string> = {
  guide: "sidebar.guide",
  dashboard: "sidebar.dashboard",
  findings: "sidebar.findings",
  "duplicate-payments": "sidebar.duplicate_payments",
  "price-variance": "sidebar.price_variance",
  "gr-ir-mismatch": "sidebar.gr_ir",
  "missing-credit-notes": "sidebar.missing_credits",
  "missed-cash-discounts": "sidebar.missed_discounts",
  suppliers: "sidebar.suppliers",
  "recovery-cases": "sidebar.recovery_cases",
  imports: "sidebar.imports",
  history: "sidebar.import_history",
  mapping: "sidebar.data_mapping",
  "analysis-runs": "sidebar.analysis_runs",
  reports: "sidebar.reports",
  admin: "sidebar.group.admin",
  organization: "sidebar.org_settings",
  "company-codes": "sidebar.company_codes",
  users: "sidebar.users",
  roles: "sidebar.roles",
  "audit-logs": "sidebar.audit_logs",
  system: "sidebar.system",
  "sap-integration": "sidebar.sap_integration",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { session, loading, logout } = useAuth();
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showNotif, setShowNotif] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  useEffect(() => {
    if (!loading && !session) {
      router.replace("/login");
    }
  }, [loading, session, router]);

  const breadcrumbs = useMemo(() => {
    const parts = pathname.split("/").filter(Boolean);
    return parts.map((seg, i) => ({
      label: ROUTE_TITLE_KEYS[seg] ? t(ROUTE_TITLE_KEYS[seg]) : seg,
      href: "/" + parts.slice(0, i + 1).join("/"),
    }));
  }, [pathname, t]);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    router.push(`/findings?search=${encodeURIComponent(q)}`);
  };

  if (loading || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA]">
        <div className="text-center">
          <div className="text-sm font-bold tracking-widest uppercase text-[#0B192C]">
            MoneyLeak Hunter
          </div>
          <p className="text-xs text-slate-500 mt-1">Verifying enterprise session…</p>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B192C] text-slate-200 select-none">
      {/* Brand Identity */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <Link href="/dashboard" className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-400 font-bold text-xs shrink-0">
              ML
            </span>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-white truncate">
                  MoneyLeak Hunter
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {t("brand.tagline")}
                </div>
              </div>
            )}
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:text-white hover:bg-white/10"
          aria-label="Toggle sidebar"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden h-7 w-7 flex items-center justify-center rounded text-slate-400 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto sidebar-scroll py-4 px-2.5 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.titleKey}>
            {!collapsed && (
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400/80">
                {t(group.titleKey)}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const label = t(item.labelKey);
                const active =
                  pathname === item.href ||
                  (item.href !== "/findings" &&
                    item.href !== "/imports" &&
                    pathname.startsWith(item.href + "/"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? label : undefined}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
                      active
                        ? "bg-white/12 text-white shadow-sm"
                        : "text-slate-300 hover:bg-white/6 hover:text-white"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-emerald-400" : "text-slate-400"
                      }`}
                    />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Tenant Footer */}
      {!collapsed && (
        <div className="p-3 border-t border-white/10 text-[11px] text-slate-400 bg-[#07111F]/60">
          <div className="font-medium text-slate-200 truncate">
            {session.organization.name}
          </div>
          <div className="flex items-center justify-between mt-1">
            <span>{session.organization.sap_system_type.replace("_", " ")}</span>
            <span className="font-mono text-[10px] text-emerald-400">
              {session.organization.default_currency}
            </span>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F7FA]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-md text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
              <Link href="/dashboard" className="hover:text-slate-900 font-medium">
                Workspace
              </Link>
              {breadcrumbs.map((b, idx) => (
                <React.Fragment key={b.href}>
                  <span>/</span>
                  <Link
                    href={b.href}
                    className={
                      idx === breadcrumbs.length - 1
                        ? "text-slate-900 font-semibold truncate"
                        : "hover:text-slate-900 truncate"
                    }
                  >
                    {b.label}
                  </Link>
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {/* Global Search */}
            <form onSubmit={handleGlobalSearch} className="hidden md:flex items-center relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search findings, vendors, docs…"
                className="h-8 w-60 lg:w-72 rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#0B192C] focus:outline-none"
              />
            </form>

            {session.organization.demo_mode_enabled && <DemoBadge />}
            <LanguageSwitcher />

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotif((v) => !v);
                  setShowProfile(false);
                }}
                className="h-8 w-8 rounded-md border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
              </button>
              {showNotif && (
                <div className="absolute right-0 mt-2 w-80 rounded-lg border border-slate-200 bg-white shadow-lg p-3 z-40">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-semibold text-slate-900">Audit & Import Alerts</span>
                    <span className="text-[10px] text-slate-400">Phase 1</span>
                  </div>
                  <div className="py-2 space-y-2 text-xs text-slate-600">
                    <div className="flex items-start gap-2">
                      <ClipboardCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-medium text-slate-800">SAP File Import Engine Ready</p>
                        <p className="text-[11px] text-slate-500">
                          11 canonical CSV/XLSX categories active with strict validation.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowProfile((v) => !v);
                  setShowNotif(false);
                }}
                className="flex items-center gap-2 rounded-md border border-slate-200 px-2.5 py-1.5 hover:bg-slate-50 text-left"
              >
                <div className="h-6 w-6 rounded-full bg-[#0B192C] text-white text-[11px] font-semibold flex items-center justify-center">
                  {session.user.full_name
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")}
                </div>
                <div className="hidden sm:block leading-tight">
                  <div className="text-xs font-semibold text-slate-900 max-w-[130px] truncate">
                    {session.user.full_name}
                  </div>
                  <div className="text-[10px] text-slate-500">{session.role.name}</div>
                </div>
              </button>
              {showProfile && (
                <div className="absolute right-0 mt-2 w-56 rounded-lg border border-slate-200 bg-white shadow-lg py-1.5 z-40">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900">{session.user.full_name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{session.user.email}</p>
                  </div>
                  <Link
                    href="/admin/organization"
                    onClick={() => setShowProfile(false)}
                    className="block px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    Organization Settings
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      router.replace("/login");
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-red-700 hover:bg-red-50 flex items-center gap-2"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
