"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/ui/card";

interface Agent {
  id: string; name: string; phone: string; email?: string | null;
  status: string; commissionRate?: number | null; createdAt: string;
}
interface Reseller { id: string; name: string; phone: string; businessName?: string | null; status: string }
interface Commission { id: string; amount: number; status: string; createdAt: string; agent?: { name: string } }

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  SUSPENDED: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  TERMINATED: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  PENDING: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  SETTLED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
};

export default function AgentsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<"agents" | "resellers" | "commissions">("agents");
  const [agents, setAgents] = useState<Agent[]>([]);
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, r, c] = await Promise.allSettled([
        apiRequest<Agent[]>("/agents"),
        apiRequest<Reseller[]>("/resellers"),
        apiRequest<Commission[]>("/commissions"),
      ]);
      if (a.status === "fulfilled") setAgents(a.value);
      if (r.status === "fulfilled") setResellers(r.value);
      if (c.status === "fulfilled") setCommissions(c.value);
      setError(a.status === "rejected" ? "Failed to load agents" : null);
    } catch { setError("Failed to load"); }
  }, []);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (user) void load();
  }, [user, loading, router, load]);

  async function settle(id: string) {
    setBusy(id);
    try { await apiRequest(`/commissions/${id}/settle`, { method: "POST" }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Settle failed"); }
    finally { setBusy(null); }
  }

  async function toggleStatus(agent: Agent) {
    const status = agent.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    try { await apiRequest(`/agents/${agent.id}`, { method: "PATCH", body: JSON.stringify({ status }) }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Update failed"); }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Agents & Resellers</h1>
          <p className="text-sm text-slate-500">{agents.length} agents · {resellers.length} resellers · {commissions.filter((c) => c.status === "PENDING").length} pending commissions</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="rounded-lg bg-brand-teal-600 px-4 py-2 text-sm font-medium text-white">+ Add agent</button>
      </div>

      <div className="flex gap-2">
        {(["agents", "resellers", "commissions"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`rounded-lg px-4 py-2 text-sm font-medium capitalize ${tab === t ? "bg-brand-navy-900 text-white dark:bg-brand-teal-600" : "bg-white text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300"}`}>
            {t}
          </button>
        ))}
      </div>

      {error && <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</Card>}

      {tab === "agents" && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Phone</th><th className="px-4 py-3">Commission</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {agents.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-medium">{a.name}</td>
                  <td className="px-4 py-3">{a.phone}</td>
                  <td className="px-4 py-3">{a.commissionRate != null ? `${a.commissionRate}%` : "default"}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[a.status] ?? ""}`}>{a.status}</span></td>
                  <td className="px-4 py-3">
                    <button onClick={() => toggleStatus(a)} className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700">
                      {a.status === "ACTIVE" ? "Suspend" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
              {agents.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">No agents</td></tr>}
            </tbody>
          </table>
        </Card>
      )}

      {tab === "resellers" && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Business</th><th className="px-4 py-3">Phone</th><th className="px-4 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {resellers.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium">{r.name}</td>
                  <td className="px-4 py-3">{r.businessName ?? "—"}</td>
                  <td className="px-4 py-3">{r.phone}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[r.status] ?? ""}`}>{r.status}</span></td>
                </tr>
              ))}
              {resellers.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">No resellers</td></tr>}
            </tbody>
          </table>
        </Card>
      )}

      {tab === "commissions" && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              <tr><th className="px-4 py-3">Agent</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Date</th><th className="px-4 py-3"></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {commissions.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3">{c.agent?.name ?? "—"}</td>
                  <td className="px-4 py-3 font-medium">GHS {Number(c.amount).toFixed(2)}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[c.status] ?? ""}`}>{c.status}</span></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(c.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    {c.status !== "SETTLED" && c.status !== "CANCELLED" && (
                      <button onClick={() => settle(c.id)} disabled={busy === c.id} className="rounded bg-brand-teal-600 px-2 py-1 text-xs text-white disabled:opacity-50">
                        {busy === c.id ? "…" : "Settle"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {commissions.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">No commissions</td></tr>}
            </tbody>
          </table>
        </Card>
      )}

      {showAdd && <AddAgentModal onClose={() => setShowAdd(false)} onCreated={() => { setShowAdd(false); void load(); }} />}
    </div>
  );
}

function AddAgentModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ name: "", phone: "", email: "", commissionRate: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      await apiRequest("/agents", {
        method: "POST",
        body: JSON.stringify({
          name: form.name, phone: form.phone,
          email: form.email || undefined,
          commissionRate: form.commissionRate ? Number(form.commissionRate) : undefined,
        }),
      });
      onCreated();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
    finally { setBusy(false); }
  }

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <Card className="w-full max-w-md p-5">
        <div onClick={(e) => e.stopPropagation()}>
          <h2 className="text-lg font-semibold">Add agent</h2>
          <div className="mt-4 space-y-3">
            <input className={input} placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className={input} placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <input className={input} placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <input className={input} type="number" step="0.01" placeholder="Commission % (optional — tenant default)" value={form.commissionRate} onChange={(e) => setForm({ ...form, commissionRate: e.target.value })} />
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <div className="flex gap-2">
              <button onClick={submit} disabled={busy || !form.name || form.phone.length < 10} className="flex-1 rounded-lg bg-brand-teal-600 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? "Saving…" : "Create"}</button>
              <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
