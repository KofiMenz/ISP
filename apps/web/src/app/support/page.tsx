"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/ui/card";

interface Ticket {
  id: string; subject: string; description: string; status: string; priority: string; createdAt: string;
  customer: { id: string; customerCode: string; fullName: string; phone?: string | null };
}
interface Customer { id: string; customerCode: string; fullName: string }
interface ListResp<T> { data: T[]; meta: { page: number; limit: number; total: number; totalPages: number } }

const STATUS_STYLE: Record<string, string> = {
  OPEN: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  IN_PROGRESS: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  RESOLVED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  CLOSED: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
};
const PRIORITY_STYLE: Record<string, string> = {
  LOW: "text-slate-500", NORMAL: "text-slate-700 dark:text-slate-300",
  HIGH: "text-amber-600", URGENT: "text-rose-600 font-semibold",
};

export default function SupportPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (status) params.set("status", status);
      if (search) params.set("search", search);
      const resp = await apiRequest<ListResp<Ticket>>(`/support/tickets?${params}`);
      setTickets(resp.data); setTotal(resp.meta.total); setError(null);
    } catch { setError("Failed to load tickets"); }
  }, [page, status, search]);

  useEffect(() => { if (!loading && !user) router.replace("/login"); if (user) void load(); }, [user, loading, router, load]);

  async function setTicketStatus(t: Ticket, s: string) {
    setBusy(t.id);
    try { await apiRequest(`/support/tickets/${t.id}`, { method: "PATCH", body: JSON.stringify({ status: s }) }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Update failed"); }
    finally { setBusy(null); }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Support</h1>
          <p className="text-sm text-slate-500">{total} tickets</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="rounded-lg bg-brand-teal-600 px-4 py-2 text-sm font-medium text-white">+ New ticket</button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder="Search subject or customer…" value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select className="input max-w-[10rem]" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
        </select>
      </div>

      {error && <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</Card>}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <tr><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Priority</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Created</th><th className="px-4 py-3"></th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {tickets.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3 font-medium">{t.subject}<div className="max-w-xs truncate text-xs font-normal text-slate-500">{t.description}</div></td>
                <td className="px-4 py-3">{t.customer.fullName}<div className="text-xs text-slate-500">{t.customer.customerCode}</div></td>
                <td className={`px-4 py-3 text-xs ${PRIORITY_STYLE[t.priority] ?? ""}`}>{t.priority}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[t.status] ?? ""}`}>{t.status.replace("_", " ")}</span></td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(t.createdAt).toLocaleDateString()}</td>
                <td className="px-4 py-3">
                  <select disabled={busy === t.id} value={t.status} onChange={(e) => setTicketStatus(t, e.target.value)}
                    className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                    {["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
                  </select>
                </td>
              </tr>
            ))}
            {tickets.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">No tickets</td></tr>}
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

      {showAdd && <NewTicketModal onClose={() => setShowAdd(false)} onCreated={() => { setShowAdd(false); void load(); }} />}
    </div>
  );
}

function NewTicketModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [form, setForm] = useState({ customerId: "", subject: "", description: "", priority: "NORMAL" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<ListResp<Customer>>("/customers?limit=100")
      .then((r) => setCustomers(r.data))
      .catch(() => setError("Could not load customers"));
  }, []);

  async function submit() {
    setBusy(true); setError(null);
    try {
      await apiRequest("/support/tickets", { method: "POST", body: JSON.stringify(form) });
      onCreated();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
    finally { setBusy(false); }
  }

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <Card className="w-full max-w-md p-5">
        <div onClick={(e) => e.stopPropagation()}>
          <h2 className="text-lg font-semibold">New support ticket</h2>
          <div className="mt-4 space-y-3">
            <select className={input} value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}>
              <option value="">Select customer…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.fullName} ({c.customerCode})</option>)}
            </select>
            <input className={input} placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
            <textarea className={input} rows={4} placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <select className={input} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {["LOW", "NORMAL", "HIGH", "URGENT"].map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <div className="flex gap-2">
              <button onClick={submit} disabled={busy || !form.customerId || !form.subject || !form.description} className="flex-1 rounded-lg bg-brand-teal-600 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? "Creating…" : "Create ticket"}</button>
              <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
