"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";

export default function RolesPermissionsPage() {
  const [roles, setRoles] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<{ items: any[] }>("/api/v1/admin/roles")
      .then((res) => setRoles(res.items))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Roles & Permissions</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Server-side enforced Role-Based Access Control (RBAC) matrix across the 5 enterprise finance roles.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {roles.map((r) => (
          <Card key={r.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{r.name}</CardTitle>
                <Badge className="bg-slate-100 text-slate-700 border-slate-200 font-mono">
                  {r.code}
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-1">{r.description}</p>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-1.5">
                {r.permissions.map((p: string) => (
                  <Badge
                    key={p}
                    className="bg-emerald-50/70 text-emerald-900 border-emerald-200 font-mono text-[10px]"
                  >
                    {p}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
