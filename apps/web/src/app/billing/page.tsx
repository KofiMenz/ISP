"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest, downloadFile } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/ui/card";

interface Invoice {
  id: string; invoiceNumber: string; status: string; total: number; amountPaid: number;
  currency: string; dueDate?: string | null; createdAt: string;
  customer?: { fullName: string; customerCode: string; phone: string };
  items?: { id: string; description: string; quantity: number; unitPrice: number; amount: number }[];
}

const STATUS_STYLE: Record<string, string> = {
  DRAFT: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  ISSUED: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  PARTIALLY_PAID: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  PAID: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  VOID: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

export default function BillingPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<Invoice[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: Invoice[]; total: number }>(
        `/invoices?page=${page}&pageSize=25${status ? `&status=${status}` : ""}`,
      );
      setItems(res.items);
      setTotal(res.total);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load invoices");
    }
  }, [page, status]);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (user) void load();
  }, [user, loading, router, load]);

  async function act(id: string, action: "issue" | "void") {
    setBusy(id);
    try { await apiRequest(`/invoices/${id}/${action}`, { method: "POST" }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Action failed"); }
    finally { setBusy(null); }
  }

  const totalPages = Math.max(1, Math.ceil(total / 25));
  const outstanding = items.reduce((s, i) => s + (Number(i.total) - Number(i.amountPaid)), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Billing & Invoices</h1>
          <p className="text-sm text-slate-500">{total} invoices · {items.length > 0 ? `page outstanding ${outstanding.toFixed(2)} GHS` : ""}</p>
        </div>
        <div className="flex gap-2">
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
            <option value="">All statuses</option>
            {["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "VOID"].map((s) => <option key={s}>{s}</option>)}
          </select>
          <button onClick={() => setShowCreate(true)} className="rounded-lg bg-brand-teal-600 px-4 py-2 text-sm font-medium text-white">+ New invoice</button>
        </div>
      </div>

      {error && <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</Card>}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <tr><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Due</th><th className="px-4 py-3"></th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((inv) => (
              <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/50">
                <td className="px-4 py-3 font-mono text-xs font-semibold">{inv.invoiceNumber}</td>
                <td className="px-4 py-3">
                  <div className="font-medium">{inv.customer?.fullName ?? "—"}</div>
                  <div className="text-xs text-slate-500">{inv.customer?.customerCode}</div>
                </td>
                <td className="px-4 py-3 font-medium">{inv.currency} {Number(inv.total).toFixed(2)}</td>
                <td className="px-4 py-3">{inv.currency} {Number(inv.amountPaid).toFixed(2)}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[inv.status] ?? ""}`}>{inv.status}</span></td>
                <td className="px-4 py-3 text-xs text-slate-500">{inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : "—"}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => downloadFile(`/invoices/${inv.id}/pdf`, `invoice-${inv.invoiceNumber}.pdf`).catch((e) => alert(e.message))} className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700">PDF</button>
                    {inv.status === "DRAFT" && <button onClick={() => act(inv.id, "issue")} disabled={busy === inv.id} className="rounded bg-sky-600 px-2 py-1 text-xs text-white disabled:opacity-50">Issue</button>}
                    {inv.status !== "PAID" && inv.status !== "VOID" && <button onClick={() => act(inv.id, "void")} disabled={busy === inv.id} className="rounded bg-rose-600 px-2 py-1 text-xs text-white disabled:opacity-50">Void</button>}
                  </div>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">No invoices found</td></tr>}
          </tbody>
        </table>
      </Card>

      <div className="flex items-center justify-between text-sm">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700">← Prev</button>
        <span className="text-slate-500">Page {page} of {totalPages}</span>
        <button disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700">Next →</button>
      </div>

      {showCreate && <CreateInvoiceModal onClose={() => setShowCreate(false)} onCreated={() => { setShowCreate(false); void load(); }} />}
    </div>
  );
}

function CreateInvoiceModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [customerCode, setCustomerCode] = useState("");
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      // Resolve customer by code
      const customers = await apiRequest<{ items: { id: string; customerCode: string }[] }>(`/customers?search=${encodeURIComponent(customerCode)}&pageSize=5`);
      const customer = customers.items.find((c) => c.customerCode === customerCode);
      if (!customer) throw new Error("Customer code not found");
      await apiRequest("/invoices", {
        method: "POST",
        body: JSON.stringify({ customerId: customer.id, items: [{ description: desc || "Service", unitPrice: Number(amount) }] }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally { setBusy(false); }
  }

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <Card className="w-full max-w-md p-5" >
        <div onClick={(e) => e.stopPropagation()}>
          <h2 className="text-lg font-semibold">New invoice</h2>
          <div className="mt-4 space-y-3">
            <input className={input} placeholder="Customer code (e.g. CUST-000001)" value={customerCode} onChange={(e) => setCustomerCode(e.target.value)} />
            <input className={input} placeholder="Description" value={desc} onChange={(e) => setDesc(e.target.value)} />
            <input className={input} type="number" step="0.01" placeholder="Amount (GHS)" value={amount} onChange={(e) => setAmount(e.target.value)} />
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <div className="flex gap-2">
              <button onClick={submit} disabled={busy || !customerCode || !amount} className="flex-1 rounded-lg bg-brand-teal-600 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? "Creating…" : "Create draft"}</button>
              <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
