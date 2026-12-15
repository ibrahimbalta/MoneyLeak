"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, AuthSessionData, setStoredAccessToken } from "@/lib/api";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "warning" | "error";
}

interface AuthContextValue {
  session: AuthSessionData | null;
  loading: boolean;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = Math.random().toString(36).slice(2, 10);
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast]
  );

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiFetch<AuthSessionData>("/api/v1/auth/me");
      setSession(data);
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // ignore
    } finally {
      setStoredAccessToken(null);
      setSession(null);
    }
  }, []);

  const hasPermission = useCallback(
    (perm: string) => Boolean(session?.permissions.includes(perm)),
    [session]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        refreshSession,
        logout,
        hasPermission,
        pushToast,
        toasts,
        dismissToast,
      }}
    >
      {children}
      {/* Enterprise Toast Container */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg border px-4 py-3 shadow-lg bg-white text-sm transition-all ${
              t.variant === "error"
                ? "border-red-300 bg-red-50 text-red-950"
                : t.variant === "success"
                ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                : t.variant === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-slate-200 text-slate-900"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{t.title}</p>
                {t.description && (
                  <p className="text-xs opacity-85 mt-0.5">{t.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-xs opacity-60 hover:opacity-100 px-1"
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
