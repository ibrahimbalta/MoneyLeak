"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock, ShieldCheck, ArrowRight, AlertCircle } from "lucide-react";
import { apiFetch, ApiError, setStoredAccessToken } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { LanguageSwitcher, useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/primitives";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid corporate email address."),
  password: z.string().min(1, "Password is required."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { refreshSession, pushToast } = useAuth();
  const { locale } = useI18n();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const loginRes = await apiFetch<{ access_token?: string }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });
      if (loginRes?.access_token) {
        setStoredAccessToken(loginRes.access_token);
      }
      await refreshSession();
      pushToast({
        title: "Signed in",
        description: "Secure enterprise session established.",
        variant: "success",
      });
      router.replace("/dashboard");
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.detail);
      } else {
        setServerError("Unable to reach authentication server.");
      }
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F5F7FA]">
      {/* Left Enterprise Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#0B192C] text-white flex-col justify-between p-10">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-400 font-bold text-sm">
              ML
            </span>
            <div>
              <div className="text-base font-bold tracking-tight">MoneyLeak Hunter</div>
              <div className="text-xs text-slate-400">
                Financial Leakage Detection & Recovery Intelligence
              </div>
            </div>
          </div>

          <div className="mt-16 max-w-md">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              SAP ECC & SAP S/4HANA Audit Intelligence
            </p>
            <h1 className="text-3xl font-semibold tracking-tight mt-3 leading-tight">
              Find the money your ERP missed.
            </h1>
            <p className="text-sm text-slate-300 mt-4 leading-relaxed">
              Independent financial leakage audit infrastructure for manufacturing
              CFOs, Financial Controllers, AP Managers, and Internal Audit teams.
            </p>
          </div>

          <div className="mt-12 space-y-4 border-t border-white/10 pt-8 max-w-md text-xs text-slate-300">
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Zero SAP Production Impact</p>
                <p className="text-slate-400 mt-0.5">
                  Read-only analysis on exported CSV/XLSX data. Never connects to or modifies live SAP databases.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-white">Multi-Tenant Isolation & Full Audit Trail</p>
                <p className="text-slate-400 mt-0.5">
                  Strict organization-level data boundaries, RBAC, Argon2id credentials, and immutable source provenance.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="text-[11px] text-slate-500">
          © {new Date().getFullYear()} MoneyLeak Hunter • Enterprise Financial Leakage Intelligence
        </div>
      </div>

      {/* Right Sign-in Form */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-sm p-8">
          <div className="flex items-center justify-between mb-4">
            <div className="lg:hidden">
              <div className="text-base font-bold text-[#0B192C]">MoneyLeak Hunter</div>
              <div className="text-xs text-slate-500">
                {locale === "tr" ? "ERP'nizin kaçırdığı parayı bulun." : "Find the money your ERP missed."}
              </div>
            </div>
            <div className="ml-auto">
              <LanguageSwitcher />
            </div>
          </div>

          <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
            {locale === "tr" ? "Çalışma alanınıza giriş yapın" : "Sign in to your workspace"}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {locale === "tr"
              ? "Finansal kaçak denetimlerine erişmek için kurumsal bilgilerinizi girin."
              : "Enter your corporate credentials to access financial leakage audits."}
          </p>

          {serverError && (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Corporate Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                {...register("email")}
                placeholder="cfo@rheinwerk-mfg.com"
                className="w-full h-9 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0B192C] focus:outline-none focus:ring-2 focus:ring-[#0B192C]/15"
              />
              {errors.email && (
                <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="text-xs font-medium text-slate-700">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-slate-600 hover:text-[#0B192C]"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                {...register("password")}
                placeholder="••••••••••••"
                className="w-full h-9 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0B192C] focus:outline-none focus:ring-2 focus:ring-[#0B192C]/15"
              />
              {errors.password && (
                <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full h-10">
              {isSubmitting ? "Signing in…" : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          {/* Demo Workspace Quick Fill (Development Only) */}
          <div className="mt-6 pt-5 border-t border-slate-100">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Evaluation Workspace Accounts
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "CFO (Org Admin)", email: "cfo@rheinwerk-mfg.com" },
                { label: "Finance Director", email: "finance@rheinwerk-mfg.com" },
                { label: "AP Analyst", email: "ap.analyst@rheinwerk-mfg.com" },
                { label: "Internal Auditor", email: "auditor@rheinwerk-mfg.com" },
              ].map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setValue("email", acc.email);
                    setValue("password", "MoneyLeak2026!");
                  }}
                  className="text-left rounded-md border border-slate-200 px-2.5 py-1.5 hover:bg-slate-50 transition-colors"
                >
                  <div className="text-[11px] font-semibold text-slate-800">{acc.label}</div>
                  <div className="text-[10px] text-slate-500 truncate">{acc.email}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
