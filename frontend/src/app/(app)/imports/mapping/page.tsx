"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components/ui/primitives";

export default function DataMappingPage() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<{ items: any[] }>("/api/v1/imports/mappings")
      .then((res) => setTemplates(res.items))
      .catch(() => {});
    apiFetch<{ categories: any[] }>("/api/v1/imports/categories")
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Canonical Data Mapping & Templates
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Reusable SAP ECC & S/4HANA column mappings decoupled from customer-specific Z-table layouts.
          </p>
        </div>
        <Link href="/imports">
          <Button size="sm">Create Mapping via Import</Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Saved Organization Mapping Templates ({templates.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {templates.length === 0 ? (
            <EmptyState
              title="No saved mapping templates yet"
              description="During Step 3 of the SAP Data Import Center, check 'Save as reusable organization mapping template' to store custom layouts."
            />
          ) : (
            <div className="space-y-3">
              {templates.map((t) => (
                <div
                  key={t.id}
                  className="rounded-md border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{t.template_name}</div>
                    <div className="text-slate-500 mt-0.5">
                      Category: <span className="font-mono">{t.data_category}</span> • Source:{" "}
                      <span className="font-mono">{t.sap_source_system}</span>
                    </div>
                  </div>
                  <div className="text-slate-500">{formatDateTime(t.created_at)}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Canonical Financial Model Reference (11 Entities)</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {categories.map((cat) => (
            <div key={cat.key} className="rounded-md border border-slate-200 p-3.5 text-xs">
              <div className="font-semibold text-slate-900">{cat.name}</div>
              <p className="text-[11px] text-slate-500 mt-1">{cat.description}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {cat.fields.slice(0, 6).map((f: any) => (
                  <Badge
                    key={f.name}
                    className="bg-slate-50 text-slate-700 border-slate-200 font-mono text-[10px]"
                  >
                    {f.name}
                  </Badge>
                ))}
                {cat.fields.length > 6 && (
                  <span className="text-[10px] text-slate-400 self-center">
                    +{cat.fields.length - 6} more
                  </span>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
