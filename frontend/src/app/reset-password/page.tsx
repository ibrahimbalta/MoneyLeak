"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, AlertCircle } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/primitives";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const [token, setToken] = useState(searchParams.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await apiFetch<{ message: string }>("/api/v1/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, new_password: newPassword }),
      });
      setSuccess(data.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Reset failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] p-6">
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-sm p-8">
        <div className="text-sm font-bold text-[#0B192C]">MoneyLeak Hunter</div>
        <h1 className="text-xl font-semibold text-slate-900 mt-3">Set new password</h1>
        <p className="text-xs text-slate-500 mt-1">
          Minimum 10 characters. All existing sessions will be revoked upon reset.
        </p>

        {error && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {success ? (
          <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Password Updated
            </div>
            <p>{success}</p>
            <Link href="/login" className="inline-block font-semibold underline pt-1">
              Sign in with new password →
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="token" className="block text-xs font-medium text-slate-700 mb-1.5">
                Reset Token
              </label>
              <input
                id="token"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full h-9 rounded-md border border-slate-300 px-3 text-xs font-mono focus:border-[#0B192C] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="newPassword" className="block text-xs font-medium text-slate-700 mb-1.5">
                New Password
              </label>
              <input
                id="newPassword"
                type="password"
                minLength={10}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-9 rounded-md border border-slate-300 px-3 text-sm focus:border-[#0B192C] focus:outline-none"
              />
            </div>
            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? "Updating…" : "Update Password"}
            </Button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-100">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F7FA]" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
