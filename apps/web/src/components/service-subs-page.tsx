"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/ui/card";

interface Sub {
  id: string; status: string; startsAt?: string | null; expiresAt?: string | null;
  dataUsedBytes: number; autoRenew: boolean;
  customer: { customerCode: string; fullName: string; phone?: string | null; status: string };
  package: { name: string; type: string; price: number; currency: string; serviceType: string };
}
interface ListResp<T> { data: T[]; meta: { page: number; limit: number; total: number; totalPages: number } }

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  PENDING: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  SUSPENDED: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  EXPIRED: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  CANCELLED: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
};

export function ServiceSubsPage({ service, title, description }: { service: "HOTSPOT" | "PPPOE"; title: string; description: string }) {
  const { user, loading } = useAuth();
  const [subs, setSubs] = useState<Sub[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (status) params.set("status", status);
      if (search) params.set("search", search);
      const resp = await apiRequest<ListResp<Sub>>(`/subscriptions?${params}`);
      const filtered = resp.data.filter((s) =>
        s.package.serviceType === service || s.package.serviceType === "BOTH");
      setSubs(filtered);
      setTotal(resp.meta.total);
      setError(null);
    } catch { setError("Failed to load subscriptions"); }
  }, [page, status, search, service]);

  useEffect(() => { if (user) void load(); }, [user, load]);
  useEffect(() => { if (!loading && !user) window.location.href = "/login"; }, [user, loading]);

  async function act(id: string, action: "activate" | "suspend" | "cancel" | "resume") {
    setBusy(id);
    try { await apiRequest(`/subscriptions/${id}/${action}`, { method: "POST" }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Action failed"); }
    finally { setBusy(null); }
  }

  const fmtBytes = (n: number) => {
    if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(0)} MB`;
    return `${n} B`;
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h1>
        <p className="text-sm text-slate-500">{description} — {subs.length} shown</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder="Search customer…" value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select className="input max-w-[10rem]" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {["PENDING", "ACTIVE", "SUSPENDED", "EXPIRED", "CANCELLED"].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {error && <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</Card>}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Package</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Expires</th><th className="px-4 py-3">Data used</th><th className="px-4 py-3"></th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {subs.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3">
                  <div className="font-medium">{s.customer.fullName}</div>
                  <div className="text-xs text-slate-500">{s.customer.customerCode} · {s.customer.phone ?? "—"}</div>
                </td>
                <td className="px-4 py-3">{s.package.name}<div className="text-xs text-slate-500">{s.package.type} · {s.package.currency} {Number(s.package.price).toFixed(2)}</div></td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[s.status] ?? ""}`}>{s.status}</span></td>
                <td className="px-4 py-3 text-xs text-slate-500">{s.expiresAt ? new Date(s.expiresAt).toLocaleDateString() : "—"}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{fmtBytes(Number(s.dataUsedBytes))}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    {s.status === "PENDING" && <button disabled={busy === s.id} onClick={() => act(s.id, "activate")} className="rounded bg-emerald-600 px-2 py-1 text-xs text-white">Activate</button>}
                    {s.status === "ACTIVE" && <button disabled={busy === s.id} onClick={() => act(s.id, "suspend")} className="rounded bg-amber-500 px-2 py-1 text-xs text-white">Suspend</button>}
                    {s.status === "SUSPENDED" && <button disabled={busy === s.id} onClick={() => act(s.id, "resume")} className="rounded bg-emerald-600 px-2 py-1 text-xs text-white">Resume</button>}
                    {["ACTIVE", "SUSPENDED", "PENDING"].includes(s.status) && <button disabled={busy === s.id} onClick={() => act(s.id, "cancel")} className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700">Cancel</button>}
                  </div>
                </td>
              </tr>
            ))}
            {subs.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">No {service === "HOTSPOT" ? "hotspot" : "PPPoE"} subscriptions</td></tr>}
          </tbody>
        </table>
      </Card>

      {total > 20 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">Page {page} of {Math.ceil(total / 20)}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border border-slate-300 px-3 py-1 dark:border-slate-700 disabled:opacity-40">Prev</button>
            <button disabled={page * 20 >= total} onClick={() => setPage(page + 1)} className="rounded border border-slate-300 px-3 py-1 dark:border-slate-700 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
