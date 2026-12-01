"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest } from "@/lib/auth-client";
import { Card } from "@/components/ui/card";
import { PERMISSIONS } from "@mindeye/shared";
import { Activity, Plus, Router as RouterIcon, Search } from "lucide-react";

interface Router {
  id: string;
  name: string;
  manufacturer: string;
  model: string | null;
  host: string;
  apiPort: number;
  status: string;
  lastSeenAt: string | null;
  firmware: string | null;
  location?: { id: string; name: string } | null;
  capability?: { supportsSessions: boolean; notes: string | null } | null;
}

interface RouterList {
  data: Router[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

interface Capability {
  manufacturer: string;
  capabilities: Record<string, boolean | string | undefined>;
}

const MFR_LABELS: Record<string, string> = {
  MIKROTIK: "MikroTik",
  UBNT_UNIFI: "Ubiquiti UniFi",
  TP_LINK_OMADA: "TP-Link Omada",
  RUIJIE_REYEE: "Ruijie/Reyee",
  GENERIC: "Generic",
};

const STATUS_COLORS: Record<string, string> = {
  ONLINE: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  OFFLINE: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  DEGRADED: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  UNKNOWN: "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
};

const emptyForm = {
  name: "", manufacturer: "MIKROTIK", model: "", host: "", apiPort: "8728",
  apiUsername: "", apiPassword: "", notes: "",
};

export default function RoutersPage() {
  const { hasPermission, user } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.ROUTERS_WRITE);

  const [data, setData] = useState<Router[]>([]);
  const [meta, setMeta] = useState<RouterList["meta"] | null>(null);
  const [caps, setCaps] = useState<Capability[]>([]);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [checking, setChecking] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "50" });
      if (search) params.set("search", search);
      const [res, cap] = await Promise.all([
        apiRequest<RouterList>(`/routers?${params}`),
        apiRequest<Capability[]>("/routers/capabilities").catch(() => [] as Capability[]),
      ]);
      setData(res.data);
      setMeta(res.meta);
      setCaps(cap);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load routers");
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    const t = setTimeout(load, search ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      await apiRequest("/routers", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          apiPort: Number(form.apiPort) || undefined,
          apiPassword: form.apiPassword,
        }),
      });
      setShowForm(false);
      setForm(emptyForm);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to add router");
    } finally {
      setSaving(false);
    }
  }

  async function check(id: string) {
    setChecking(id);
    try {
      await apiRequest(`/routers/${id}/check`, { method: "POST", body: "{}" });
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Check failed");
    } finally {
      setChecking(null);
    }
  }

  if (!user) {
    return <Card className="p-8 text-center text-sm text-slate-500">Sign in to manage routers. <a className="text-brand-teal-600 underline" href="/login">Login</a></Card>;
  }

  const capLabel = (c?: Record<string, boolean | string | undefined>, key?: string) => {
    const v = c?.[key ?? ""];
    return v === true ? "✓" : v === false ? "—" : "~";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Routers</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{meta ? `${meta.total} registered` : ""}</p>
        </div>
        {canWrite && (
          <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
            <Plus className="h-4 w-4" /> Add router
          </button>
        )}
      </div>

      {showForm && canWrite && (
        <Card className="p-5">
          <h2 className="mb-4 text-base font-semibold">Register router</h2>
          <form onSubmit={create} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input className="input" placeholder="Name *" required value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <select className="input" value={form.manufacturer}
              onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}>
              {Object.entries(MFR_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input className="input" placeholder="Model" value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })} />
            <input className="input" placeholder="Host / IP *" required value={form.host}
              onChange={(e) => setForm({ ...form, host: e.target.value })} />
            <input className="input" type="number" placeholder="API port" value={form.apiPort}
              onChange={(e) => setForm({ ...form, apiPort: e.target.value })} />
            <input className="input" placeholder="API username *" required value={form.apiUsername}
              onChange={(e) => setForm({ ...form, apiUsername: e.target.value })} />
            <input className="input sm:col-span-3" type="password" placeholder="API password * (stored encrypted)" required
              value={form.apiPassword} onChange={(e) => setForm({ ...form, apiPassword: e.target.value })} />
            <input className="input sm:col-span-3" placeholder="Notes" value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            {formError && <p className="text-sm text-rose-600 sm:col-span-3">{formError}</p>}
            <p className="text-xs text-slate-400 sm:col-span-3">
              Credentials are encrypted with AES-256-GCM and never returned by the API.
            </p>
            <div className="flex gap-2 sm:col-span-3">
              <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Register"}</button>
              <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </form>
        </Card>
      )}

      <Card className="p-4">
        <div className="mb-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Search routers…" value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">Loading…</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-rose-600">{error}</p>
        ) : data.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">No routers registered yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-2 pr-4">Name</th>
                  <th className="pb-2 pr-4">Vendor</th>
                  <th className="pb-2 pr-4">Host</th>
                  <th className="pb-2 pr-4">Status</th>
                  <th className="pb-2 pr-4">Last seen</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                    <td className="py-2.5 pr-4">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{r.name}</p>
                      <p className="text-xs text-slate-400">{r.model ?? "—"}{r.location ? ` · ${r.location.name}` : ""}</p>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-500">{MFR_LABELS[r.manufacturer] ?? r.manufacturer}</td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">{r.host}:{r.apiPort}</td>
                    <td className="py-2.5 pr-4">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[r.status] ?? STATUS_COLORS.UNKNOWN}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-500">
                      {r.lastSeenAt ? new Date(r.lastSeenAt).toLocaleString() : "never"}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        className="inline-flex items-center gap-1 text-xs text-brand-teal-600 hover:underline disabled:opacity-50"
                        disabled={checking === r.id}
                        onClick={() => check(r.id)}
                      >
                        <Activity className="h-3.5 w-3.5" />
                        {checking === r.id ? "Checking…" : "Check"}
                      </button>
                    </td>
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

      {caps.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
            <RouterIcon className="h-4 w-4" /> Vendor capability matrix
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-2 pr-4">Vendor</th>
                  {["supportsPPPoE", "supportsHotspot", "supportsVoucher", "supportsRadius", "supportsSessions", "supportsBandwidth", "supportsCaptivePortal", "supportsFirmware"].map((k) => (
                    <th key={k} className="pb-2 pr-3 text-center">{k.replace("supports", "")}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {caps.map((c) => (
                  <tr key={c.manufacturer} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                    <td className="py-2 pr-4 font-medium">{MFR_LABELS[c.manufacturer] ?? c.manufacturer}</td>
                    {["supportsPPPoE", "supportsHotspot", "supportsVoucher", "supportsRadius", "supportsSessions", "supportsBandwidth", "supportsCaptivePortal", "supportsFirmware"].map((k) => (
                      <td key={k} className="py-2 pr-3 text-center">
                        {capLabel(c.capabilities, k)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-400">✓ supported · — unavailable · partial support varies by firmware</p>
        </Card>
      )}
    </div>
  );
}
