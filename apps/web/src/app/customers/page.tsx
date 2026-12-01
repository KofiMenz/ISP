"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest } from "@/lib/auth-client";
import { Card } from "@/components/ui/card";
import { PERMISSIONS } from "@mindeye/shared";
import { Download, Plus, Search, UserCheck, UserX } from "lucide-react";

interface Customer {
  id: string;
  customerCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  category: string;
  status: string;
  createdAt: string;
  location?: { id: string; name: string } | null;
}

interface ListResponse {
  data: Customer[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

const STATUSES = ["", "ACTIVE", "SUSPENDED", "EXPIRED", "CLOSED"] as const;

export default function CustomersPage() {
  const { hasPermission, user } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.CUSTOMERS_WRITE);
  const canSuspend = hasPermission(PERMISSIONS.CUSTOMERS_SUSPEND);
  const canExport = hasPermission(PERMISSIONS.CUSTOMERS_EXPORT);

  const [data, setData] = useState<Customer[]>([]);
  const [meta, setMeta] = useState<ListResponse["meta"] | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ fullName: "", phone: "", email: "", address: "", category: "HOME", notes: "" });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search) params.set("search", search);
      if (status) params.set("status", status);
      const res = await apiRequest<ListResponse>(`/customers?${params}`);
      setData(res.data);
      setMeta(res.meta);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const t = setTimeout(load, search ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  async function createCustomer(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      await apiRequest("/customers", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          email: form.email || undefined,
          address: form.address || undefined,
          notes: form.notes || undefined,
        }),
      });
      setShowForm(false);
      setForm({ fullName: "", phone: "", email: "", address: "", category: "HOME", notes: "" });
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create customer");
    } finally {
      setSaving(false);
    }
  }

  async function setCustomerStatus(id: string, action: "suspend" | "reactivate") {
    try {
      await apiRequest(`/customers/${id}/${action}`, { method: "POST", body: JSON.stringify({}) });
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Action failed");
    }
  }

  function exportCsv() {
    // The API accepts the HttpOnly access_token cookie, so a plain navigation works.
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (status) params.set("status", status);
    window.open(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/v1/customers/export?${params}`,
      "_blank",
    );
  }

  const statusBadge = (s: string) =>
    ({
      ACTIVE: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
      SUSPENDED: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
      EXPIRED: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
      CLOSED: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    })[s] ?? "bg-slate-200 text-slate-600";

  if (!user) {
    return (
      <Card className="p-8 text-center text-sm text-slate-500">
        Sign in to manage customers. <a className="text-brand-teal-600 underline" href="/login">Go to login</a>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Customers</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {meta ? `${meta.total} total` : "Loading…"}
          </p>
        </div>
        <div className="flex gap-2">
          {canExport && (
            <button className="btn-secondary" onClick={exportCsv}>
              <Download className="h-4 w-4" /> Export CSV
            </button>
          )}
          {canWrite && (
            <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
              <Plus className="h-4 w-4" /> New customer
            </button>
          )}
        </div>
      </div>

      {showForm && canWrite && (
        <Card className="p-5">
          <h2 className="mb-4 text-base font-semibold">Register customer</h2>
          <form onSubmit={createCustomer} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input className="input" placeholder="Full name *" required value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            <input className="input" placeholder="Phone * (e.g. 0244123456)" required value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <input className="input" placeholder="Email" type="email" value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <select className="input" value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {["HOME", "BUSINESS", "RESIDENTIAL", "COMMERCIAL", "OTHER"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input className="input sm:col-span-2" placeholder="Address" value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <input className="input sm:col-span-2" placeholder="Notes" value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            {formError && <p className="text-sm text-rose-600 sm:col-span-2">{formError}</p>}
            <div className="flex gap-2 sm:col-span-2">
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Saving…" : "Create customer"}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </form>
        </Card>
      )}

      <Card className="p-4">
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Search name, phone, code…" value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select className="input w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            {STATUSES.map((s) => <option key={s} value={s}>{s || "All statuses"}</option>)}
          </select>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">Loading customers…</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-rose-600">{error}</p>
        ) : data.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">No customers found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-2 pr-4">Code</th>
                  <th className="pb-2 pr-4">Name</th>
                  <th className="pb-2 pr-4">Phone</th>
                  <th className="pb-2 pr-4">Category</th>
                  <th className="pb-2 pr-4">Status</th>
                  <th className="pb-2 pr-4">Joined</th>
                  {canSuspend && <th className="pb-2" />}
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">{c.customerCode}</td>
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">{c.fullName}</td>
                    <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">{c.phone}</td>
                    <td className="py-2.5 pr-4 text-slate-500">{c.category}</td>
                    <td className="py-2.5 pr-4">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge(c.status)}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-500">{new Date(c.createdAt).toLocaleDateString()}</td>
                    {canSuspend && (
                      <td className="py-2.5 text-right">
                        {c.status === "ACTIVE" ? (
                          <button className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
                            onClick={() => setCustomerStatus(c.id, "suspend")}>
                            <UserX className="h-3.5 w-3.5" /> Suspend
                          </button>
                        ) : c.status === "SUSPENDED" ? (
                          <button className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:underline"
                            onClick={() => setCustomerStatus(c.id, "reactivate")}>
                            <UserCheck className="h-3.5 w-3.5" /> Reactivate
                          </button>
                        ) : null}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {meta && meta.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
            <span>Page {meta.page} of {meta.totalPages}</span>
            <div className="flex gap-2">
              <button className="btn-secondary !px-3 !py-1 text-xs" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
              <button className="btn-secondary !px-3 !py-1 text-xs" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
