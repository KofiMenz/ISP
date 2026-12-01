"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/ui/card";

interface Payment {
  id: string; amount: number; currency: string; method: string; status: string;
  provider?: string | null; providerRef?: string | null; paidAt?: string | null;
  createdAt: string;
  customer?: { fullName: string; customerCode: string; phone: string } | null;
}

const STATUS_STYLE: Record<string, string> = {
  SUCCESS: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  PENDING: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  PROCESSING: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  FAILED: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  REFUNDED: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
};

export default function PaymentsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<Payment[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: Payment[]; total: number }>(
        `/payments?page=${page}&pageSize=25${status ? `&status=${status}` : ""}`,
      );
      setItems(res.items);
      setTotal(res.total);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load payments");
    }
  }, [page, status]);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (user) void load();
  }, [user, loading, router, load]);

  async function verify(id: string) {
    setBusy(id);
    try { await apiRequest(`/payments/${id}/verify`, { method: "POST" }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Verify failed"); }
    finally { setBusy(null); }
  }

  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Payments</h1>
          <p className="text-sm text-slate-500">{total} records</p>
        </div>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
          <option value="">All statuses</option>
          {["PENDING", "PROCESSING", "SUCCESS", "FAILED", "REFUNDED", "CANCELLED"].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {error && <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</Card>}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Date</th><th className="px-4 py-3"></th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/50">
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900 dark:text-white">{p.customer?.fullName ?? "—"}</div>
                  <div className="text-xs text-slate-500">{p.customer?.customerCode}</div>
                </td>
                <td className="px-4 py-3 font-medium">{p.currency} {Number(p.amount).toFixed(2)}</td>
                <td className="px-4 py-3">{p.method}{p.provider ? ` · ${p.provider}` : ""}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[p.status] ?? ""}`}>{p.status}</span></td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.providerRef ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(p.paidAt ?? p.createdAt).toLocaleString()}</td>
                <td className="px-4 py-3">
                  {p.status === "PENDING" && p.provider && p.provider !== "manual" && (
                    <button onClick={() => verify(p.id)} disabled={busy === p.id}
                      className="rounded bg-brand-teal-600 px-2 py-1 text-xs font-medium text-white disabled:opacity-50">
                      {busy === p.id ? "…" : "Verify"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">No payments found</td></tr>}
          </tbody>
        </table>
      </Card>

      <div className="flex items-center justify-between text-sm">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700">← Prev</button>
        <span className="text-slate-500">Page {page} of {totalPages}</span>
        <button disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700">Next →</button>
      </div>
    </div>
  );
}
