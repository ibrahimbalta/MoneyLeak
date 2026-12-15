"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDateTime } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorState,
} from "@/components/ui/primitives";

export default function UserManagementPage() {
  const { hasPermission, pushToast } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    email: "",
    full_name: "",
    title: "",
    password: "",
    role_code: "AP_ANALYST",
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const [uRes, rRes] = await Promise.all([
        apiFetch<{ items: any[] }>("/api/v1/admin/users"),
        apiFetch<{ items: any[] }>("/api/v1/admin/roles"),
      ]);
      setUsers(uRes.items);
      setRoles(rRes.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Access restricted to Organization Admins.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/users", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setForm({ email: "", full_name: "", title: "", password: "", role_code: "AP_ANALYST" });
      pushToast({ title: "User added to organization", variant: "success" });
      load();
    } catch (err) {
      pushToast({
        title: "Failed to create user",
        description: err instanceof ApiError ? err.detail : "Error",
        variant: "error",
      });
    }
  };

  const handleRoleChange = async (membershipId: string, role_code: string) => {
    try {
      await apiFetch(`/api/v1/admin/users/${membershipId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role_code }),
      });
      pushToast({ title: "User role updated", variant: "success" });
      load();
    } catch (err) {
      pushToast({
        title: "Failed to update role",
        description: err instanceof ApiError ? err.detail : "Error",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">User Management</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage organization memberships and RBAC role assignments. All changes are audit-logged.
        </p>
      </div>

      {error ? (
        <ErrorState title="Restricted Section" message={error} />
      ) : (
        <>
          {hasPermission("admin:users") && (
            <Card>
              <CardHeader>
                <CardTitle>Provision New Organization User</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="Corporate Email"
                    className="h-9 rounded-md border border-slate-300 px-3"
                  />
                  <input
                    required
                    value={form.full_name}
                    onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                    placeholder="Full Name"
                    className="h-9 rounded-md border border-slate-300 px-3"
                  />
                  <input
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Title (e.g., Controller)"
                    className="h-9 rounded-md border border-slate-300 px-3"
                  />
                  <input
                    required
                    type="password"
                    minLength={10}
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="Initial Password (10+ chars)"
                    className="h-9 rounded-md border border-slate-300 px-3"
                  />
                  <select
                    value={form.role_code}
                    onChange={(e) => setForm((f) => ({ ...f, role_code: e.target.value }))}
                    className="h-9 rounded-md border border-slate-300 bg-white px-2.5"
                  >
                    {roles.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <Button type="submit">Add User</Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">User</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Title</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Role</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Status</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Last Login</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.membership_id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{u.full_name}</div>
                        <div className="text-[11px] text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{u.title || "—"}</td>
                      <td className="px-4 py-3">
                        <select
                          value={u.role_code}
                          onChange={(e) => handleRoleChange(u.membership_id, e.target.value)}
                          className="h-7 rounded border border-slate-300 bg-white px-2 text-xs"
                        >
                          {roles.map((r) => (
                            <option key={r.code} value={r.code}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
                          {u.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{formatDateTime(u.last_login_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
