"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest } from "@/lib/auth-client";
import { Card } from "@/components/ui/card";
import { PERMISSIONS } from "@mindeye/shared";
import { Package as PackageIcon, Pencil, Plus, Search } from "lucide-react";

interface Pkg {
  id: string;
  name: string;
  type: string;
  price: string | number;
  currency: string;
  durationMinutes: number | null;
  dataLimitBytes: string | null;
  downloadKbps: number | null;
  uploadKbps: number | null;
  deviceLimit: number;
  serviceType: string;
  isActive: boolean;
  autoRenew: boolean;
  _count?: { subscriptions: number; vouchers: number };
}

interface ListResponse {
  data: Pkg[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

const TYPES = ["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL", "DATA_BASED", "UNLIMITED", "CUSTOM"];
const SERVICE_TYPES = ["HOTSPOT", "PPPOE", "BOTH"];

const emptyForm = {
  name: "", description: "", type: "MONTHLY", price: "", currency: "GHS",
  durationMinutes: "", dataLimitBytes: "", downloadKbps: "", uploadKbps: "",
  deviceLimit: "1", validityDays: "", serviceType: "HOTSPOT", autoRenew: false,
};

function fmtBytes(b: string | null): string {
  if (!b) return "∞";
  const n = Number(b);
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(0)} MB`;
  return `${n} B`;
}
function fmtDuration(min: number | null): string {
  if (!min) return "—";
  if (min % 1440 === 0) return `${min / 1440}d`;
  if (min % 60 === 0) return `${min / 60}h`;
  return `${min}m`;
}

export default function PackagesPage() {
  const { hasPermission, user } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.PACKAGES_WRITE);

  const [data, setData] = useState<Pkg[]>([]);
  const [meta, setMeta] = useState<ListResponse["meta"] | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Pkg | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "50" });
      if (search) params.set("search", search);
      if (serviceType) params.set("serviceType", serviceType);
      const res = await apiRequest<ListResponse>(`/packages?${params}`);
      setData(res.data);
      setMeta(res.meta);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load packages");
    } finally {
      setLoading(false);
    }
  }, [page, search, serviceType]);

  useEffect(() => {
    const t = setTimeout(load, search ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setShowForm(true);
  }
  function openEdit(p: Pkg) {
    setEditing(p);
    setForm({
      name: p.name, description: "", type: p.type, price: String(p.price), currency: p.currency,
      durationMinutes: p.durationMinutes?.toString() ?? "",
      dataLimitBytes: p.dataLimitBytes ?? "",
      downloadKbps: p.downloadKbps?.toString() ?? "",
      uploadKbps: p.uploadKbps?.toString() ?? "",
      deviceLimit: String(p.deviceLimit),
      validityDays: "", serviceType: p.serviceType, autoRenew: p.autoRenew,
    });
    setFormError(null);
    setShowForm(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const num = (v: string) => (v === "" ? undefined : Number(v));
    const payload = {
      name: form.name,
      description: form.description || undefined,
      type: form.type,
      price: Number(form.price),
      currency: form.currency,
      durationMinutes: num(form.durationMinutes),
      dataLimitBytes: form.dataLimitBytes ? Number(form.dataLimitBytes) : undefined,
      downloadKbps: num(form.downloadKbps),
      uploadKbps: num(form.uploadKbps),
      deviceLimit: num(form.deviceLimit),
      validityDays: num(form.validityDays),
      serviceType: form.serviceType,
      autoRenew: form.autoRenew,
    };
    try {
      if (editing) {
        await apiRequest(`/packages/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await apiRequest("/packages", { method: "POST", body: JSON.stringify(payload) });
      }
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(id: string) {
    if (!confirm("Deactivate this package? Existing subscriptions are unaffected.")) return;
    try {
      await apiRequest(`/packages/${id}/deactivate`, { method: "POST", body: "{}" });
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    }
  }

  if (!user) {
    return <Card className="p-8 text-center text-sm text-slate-500">Sign in to manage packages. <a className="text-brand-teal-600 underline" href="/login">Login</a></Card>;
  }

  const needsDuration = ["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL"].includes(form.type);
  const needsData = form.type === "DATA_BASED";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Packages</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{meta ? `${meta.total} packages` : ""}</p>
        </div>
        {canWrite && (
          <button className="btn-primary" onClick={openCreate}>
            <Plus className="h-4 w-4" /> New package
          </button>
        )}
      </div>

      {showForm && (
        <Card className="p-5">
          <h2 className="mb-4 text-base font-semibold">{editing ? "Edit package" : "Create package"}</h2>
          <form onSubmit={save} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input className="input sm:col-span-2" placeholder="Package name *" required value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className="input" type="number" step="0.01" min="0" placeholder="Price *" required value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })} />
            <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {TYPES.map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
            </select>
            <select className="input" value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value })}>
              {SERVICE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input className="input" placeholder="Currency" value={form.currency} maxLength={3}
              onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} />
            {needsDuration && (
              <input className="input" type="number" min="1" placeholder="Duration (minutes) *" required={needsDuration}
                value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} />
            )}
            {needsData && (
              <input className="input" type="number" min="1" placeholder="Data limit (bytes) *" required={needsData}
                value={form.dataLimitBytes} onChange={(e) => setForm({ ...form, dataLimitBytes: e.target.value })} />
            )}
            {!needsDuration && !needsData && form.type !== "UNLIMITED" && (
              <input className="input" type="number" min="1" placeholder="Duration (minutes, optional)"
                value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} />
            )}
            <input className="input" type="number" min="1" placeholder="Download Kbps" value={form.downloadKbps}
              onChange={(e) => setForm({ ...form, downloadKbps: e.target.value })} />
            <input className="input" type="number" min="1" placeholder="Upload Kbps" value={form.uploadKbps}
              onChange={(e) => setForm({ ...form, uploadKbps: e.target.value })} />
            <input className="input" type="number" min="1" placeholder="Device limit" value={form.deviceLimit}
              onChange={(e) => setForm({ ...form, deviceLimit: e.target.value })} />
            <input className="input" type="number" min="1" placeholder="Validity days (optional)" value={form.validityDays}
              onChange={(e) => setForm({ ...form, validityDays: e.target.value })} />
            <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={form.autoRenew}
                onChange={(e) => setForm({ ...form, autoRenew: e.target.checked })} />
              Auto-renew
            </label>
            <input className="input sm:col-span-3" placeholder="Description" value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
            {formError && <p className="text-sm text-rose-600 sm:col-span-3">{formError}</p>}
            <div className="flex gap-2 sm:col-span-3">
              <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save package"}</button>
              <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </form>
        </Card>
      )}

      <Card className="p-4">
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Search packages…" value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select className="input w-40" value={serviceType} onChange={(e) => { setServiceType(e.target.value); setPage(1); }}>
            <option value="">All services</option>
            {SERVICE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">Loading…</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-rose-600">{error}</p>
        ) : data.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">No packages yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-2 pr-4">Name</th>
                  <th className="pb-2 pr-4">Type</th>
                  <th className="pb-2 pr-4">Price</th>
                  <th className="pb-2 pr-4">Speed</th>
                  <th className="pb-2 pr-4">Data</th>
                  <th className="pb-2 pr-4">Devices</th>
                  <th className="pb-2 pr-4">Service</th>
                  <th className="pb-2 pr-4">Status</th>
                  {canWrite && <th className="pb-2" />}
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">{p.name}</td>
                    <td className="py-2.5 pr-4 text-slate-500">{p.type.replace("_", " ")}</td>
                    <td className="py-2.5 pr-4 font-medium">{Number(p.price).toFixed(2)} {p.currency}</td>
                    <td className="py-2.5 pr-4 text-slate-500">
                      {p.downloadKbps ? `${Math.round(p.downloadKbps / 1000)}M↓/${Math.round((p.uploadKbps ?? 0) / 1000)}M↑` : "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-500">{fmtBytes(p.dataLimitBytes)}</td>
                    <td className="py-2.5 pr-4 text-slate-500">{p.deviceLimit}</td>
                    <td className="py-2.5 pr-4 text-slate-500">{p.serviceType}</td>
                    <td className="py-2.5 pr-4">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${p.isActive ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-200 text-slate-500 dark:bg-slate-800"}`}>
                        {p.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    {canWrite && (
                      <td className="py-2.5 text-right">
                        <div className="flex justify-end gap-2">
                          <button className="text-slate-400 hover:text-brand-teal-600" onClick={() => openEdit(p)} title="Edit">
                            <Pencil className="h-4 w-4" />
                          </button>
                          {p.isActive && (
                            <button className="text-xs text-rose-500 hover:underline" onClick={() => deactivate(p.id)}>Deactivate</button>
                          )}
                        </div>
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
      <p className="flex items-center gap-1 text-xs text-slate-400"><PackageIcon className="h-3 w-3" /> Prices in package currency; GHS default.</p>
    </div>
  );
}
