"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/ui/card";

interface Notification {
  id: string; channel: string; recipient: string; subject?: string | null;
  body: string; templateKey?: string | null; status: string;
  providerRef?: string | null; error?: string | null; createdAt: string;
}

const STATUS_STYLE: Record<string, string> = {
  SENT: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  PENDING: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  FAILED: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

export default function NotificationsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<Notification[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: Notification[]; total: number }>(
        `/notifications?page=${page}${status ? `&status=${status}` : ""}`,
      );
      setItems(res.items);
      setTotal(res.total);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load notifications");
    }
  }, [page, status]);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (user) void load();
  }, [user, loading, router, load]);

  async function retry(id: string) {
    setBusy(id);
    try { await apiRequest(`/notifications/${id}/retry`, { method: "POST" }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Retry failed"); }
    finally { setBusy(null); }
  }

  const totalPages = Math.max(1, Math.ceil(total / 50));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Notifications</h1>
          <p className="text-sm text-slate-500">{total} messages</p>
        </div>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
          <option value="">All statuses</option>
          {["PENDING", "SENT", "FAILED", "CANCELLED"].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {error && <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</Card>}

      <div className="space-y-2">
        {items.map((n) => (
          <Card key={n.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold dark:bg-slate-800">{n.channel}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[n.status] ?? ""}`}>{n.status}</span>
                  {n.templateKey && <span className="text-xs text-slate-400">{n.templateKey}</span>}
                </div>
                <p className="mt-2 truncate text-sm font-medium text-slate-900 dark:text-white">{n.subject ?? n.recipient}</p>
                <p className="mt-1 line-clamp-2 text-sm text-slate-500">{n.body}</p>
                {n.error && <p className="mt-1 text-xs text-rose-600">{n.error}</p>}
                <p className="mt-1 text-xs text-slate-400">to {n.recipient} · {new Date(n.createdAt).toLocaleString()}</p>
              </div>
              {(n.status === "FAILED" || n.status === "PENDING") && (
                <button onClick={() => retry(n.id)} disabled={busy === n.id}
                  className="shrink-0 rounded bg-brand-teal-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
                  {busy === n.id ? "…" : "Retry"}
                </button>
              )}
            </div>
          </Card>
        ))}
        {items.length === 0 && <Card className="p-8 text-center text-sm text-slate-500">No notifications</Card>}
      </div>

      <div className="flex items-center justify-between text-sm">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700">← Prev</button>
        <span className="text-slate-500">Page {page} of {totalPages}</span>
        <button disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700">Next →</button>
      </div>
    </div>
  );
}
