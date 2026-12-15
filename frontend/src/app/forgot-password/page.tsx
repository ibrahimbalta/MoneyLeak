"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/primitives";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ message: string; dev_reset_token?: string } | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await apiFetch("/api/v1/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setResult(data);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] p-6">
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-sm p-8">
        <div className="text-sm font-bold text-[#0B192C] tracking-tight">MoneyLeak Hunter</div>
        <h1 className="text-xl font-semibold text-slate-900 mt-3">Reset your password</h1>
        <p className="text-xs text-slate-500 mt-1">
          Enter your corporate email address to generate a time-limited password reset token.
        </p>

        {result ? (
          <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Request Processed
            </div>
            <p>{result.message}</p>
            {result.dev_reset_token && (
              <div className="pt-2 border-t border-emerald-200">
                <p className="font-semibold">Development Reset Token:</p>
                <code className="block mt-1 p-2 rounded bg-white border border-emerald-200 font-mono text-[11px] break-all">
                  {result.dev_reset_token}
                </code>
                <Link
                  href={`/reset-password?token=${encodeURIComponent(result.dev_reset_token)}`}
                  className="inline-block mt-2 font-semibold underline"
                >
                  Continue to Reset Password →
                </Link>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Corporate Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cfo@rheinwerk-mfg.com"
                className="w-full h-9 rounded-md border border-slate-300 px-3 text-sm focus:border-[#0B192C] focus:outline-none"
              />
            </div>
            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? "Requesting…" : "Send Reset Instructions"}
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
