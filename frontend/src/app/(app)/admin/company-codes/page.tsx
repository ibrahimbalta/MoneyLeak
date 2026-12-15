"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DemoBadge,
} from "@/components/ui/primitives";

export default function CompanyCodesPage() {
  const { hasPermission, pushToast } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [country, setCountry] = useState("DE");
  const [currency, setCurrency] = useState("EUR");

  const load = useCallback(async () => {
    const res = await apiFetch<{ items: any[] }>("/api/v1/admin/company-codes");
    setItems(res.items);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/company-codes", {
        method: "POST",
        body: JSON.stringify({ code, name, country, currency, sap_system: "SAP_S4HANA" }),
      });
      setCode("");
      setName("");
      pushToast({ title: "Company code added", variant: "success" });
      load();
    } catch (err) {
      pushToast({
        title: "Failed to add company code",
        description: err instanceof ApiError ? err.detail : "Error",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">
          Company Codes & Manufacturing Plants
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          SAP BUKRS legal entities and WERKS manufacturing plants registered for this tenant.
        </p>
      </div>

      {hasPermission("admin:org") && (
        <Card>
          <CardHeader>
            <CardTitle>Register Company Code</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Code (e.g., 4000)"
                className="h-9 rounded-md border border-slate-300 px-3"
              />
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Entity Legal Name"
                className="h-9 rounded-md border border-slate-300 px-3 sm:col-span-2"
              />
              <input
                required
                maxLength={2}
                value={country}
                onChange={(e) => setCountry(e.target.value.toUpperCase())}
                placeholder="Country (DE)"
                className="h-9 rounded-md border border-slate-300 px-3"
              />
              <div className="flex gap-2">
                <input
                  required
                  maxLength={3}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  placeholder="EUR"
                  className="h-9 w-20 rounded-md border border-slate-300 px-3"
                />
                <Button type="submit" className="flex-1">
                  Add
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((cc) => (
          <Card key={cc.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#0B192C]">{cc.code}</span>
                  <Badge className="bg-slate-100 text-slate-700 border-slate-200">{cc.currency}</Badge>
                  {cc.is_demo && <DemoBadge />}
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{cc.name}</p>
              </div>
            </CardHeader>
            <CardContent className="text-xs space-y-2">
              <div className="flex justify-between text-slate-500">
                <span>SAP System: {cc.sap_system}</span>
                <span>Country: {cc.country}</span>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[11px] font-semibold text-slate-700 mb-1.5">
                  Plants ({cc.plants.length})
                </div>
                {cc.plants.length === 0 ? (
                  <p className="text-slate-400">No plants mapped.</p>
                ) : (
                  <ul className="space-y-1">
                    {cc.plants.map((p: any) => (
                      <li key={p.id} className="flex justify-between text-slate-700">
                        <span>
                          <span className="font-mono font-semibold">{p.code}</span> — {p.name}
                        </span>
                        <span className="text-slate-400">{p.city}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
